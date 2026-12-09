import connectDB, { executeSql, queryRows } from "@/lib/mysql";
import Client from "@/models/Client";
import Lead from "@/models/modules/Lead";
import Domain from "@/models/modules/Domain";
import { ensureDomainSchema } from "@/lib/modules/domainSchema";
import MarketingPayment, { PaymentHistory } from "@/models/modules/MarketingPayment";
import { CustomerActivity } from "@/models/modules/CustomerActivity";
import { logAudit } from "@/lib/audit";
import type { AuthPayload } from "@/lib/auth";

export const AUTO_CONVERT_LEAD_STATUSES = new Set([
  "Approved",
  "In Progress",
  "Completed",
  "Closed",
]);

export function shouldAutoConvertLead(lead: {
  status?: string | null;
  receivedAmount?: number | string | null;
  workingDetails?: string | null;
  convertToCustomer?: boolean;
}): boolean {
  if (lead.convertToCustomer) return true;
  if (AUTO_CONVERT_LEAD_STATUSES.has(String(lead.status || ""))) return true;
  if (Number(lead.receivedAmount || 0) > 0) return true;
  if (String(lead.workingDetails || "").trim().length > 0) return true;
  return false;
}

let leadSchemaUpgraded = false;
let leadSchemaPromise: Promise<void> | null = null;

/**
 * Safely adds domain, website plan, working, and payment columns to existing `leads` tables.
 */
export async function ensureLeadSchema(): Promise<void> {
  await connectDB();
  if (leadSchemaUpgraded) return;
  if (!leadSchemaPromise) {
    leadSchemaPromise = (async () => {
      const cols = await queryRows<{ COLUMN_NAME: string }>(
        `SELECT COLUMN_NAME FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = 'leads'`,
      );
      const colSet = new Set(cols.map((c) => String(c.COLUMN_NAME).toLowerCase()));
      const additions: Array<[string, string]> = [
        ["domain_name", "ALTER TABLE `leads` ADD COLUMN `domain_name` VARCHAR(255) NOT NULL DEFAULT '' AFTER `notes`"],
        ["domain_status", "ALTER TABLE `leads` ADD COLUMN `domain_status` VARCHAR(150) NOT NULL DEFAULT '' AFTER `domain_name`"],
        ["website_plan", "ALTER TABLE `leads` ADD COLUMN `website_plan` VARCHAR(150) NOT NULL DEFAULT '' AFTER `domain_status`"],
        ["working_details", "ALTER TABLE `leads` ADD COLUMN `working_details` VARCHAR(255) NOT NULL DEFAULT '' AFTER `website_plan`"],
        ["total_amount", "ALTER TABLE `leads` ADD COLUMN `total_amount` DOUBLE NOT NULL DEFAULT 0 AFTER `expected_value`"],
        ["received_amount", "ALTER TABLE `leads` ADD COLUMN `received_amount` DOUBLE NOT NULL DEFAULT 0 AFTER `total_amount`"],
        ["due_amount", "ALTER TABLE `leads` ADD COLUMN `due_amount` DOUBLE NOT NULL DEFAULT 0 AFTER `received_amount`"],
      ];
      for (const [col, sql] of additions) {
        if (!colSet.has(col)) {
          try {
            await executeSql(sql);
          } catch {
            // Ignore duplicate column race across concurrent workers
          }
        }
      }
      leadSchemaUpgraded = true;
    })().catch((err) => {
      leadSchemaPromise = null;
      throw err;
    });
  }
  await leadSchemaPromise;
}

function mapClientStatusFromLead(leadStatus?: string, workingDetails?: string) {
  if (leadStatus === "Completed") return "Completed (Live)";
  if (leadStatus === "In Progress" || String(workingDetails || "").trim().length > 0) {
    return "Work in Progress";
  }
  return "Pending";
}

export async function ensureLeadConvertedToClient(
  leadId: string,
  user: AuthPayload,
  opts?: { markClosed?: boolean; ipAddress?: string },
) {
  await ensureLeadSchema();
  const lead = await Lead.findOne({ _id: leadId, deletedAt: null });
  if (!lead) return null;

  const totalAmt = Number(lead.totalAmount || lead.expectedValue || 0);
  const receivedAmt = Number(lead.receivedAmount || 0);
  const dueAmt = Number(lead.dueAmount ?? Math.max(0, totalAmt - receivedAmt));

  const domainDetailsPayload = {
    businessName: lead.company || "",
    domainName: lead.domainName || "",
    domainStatus: lead.domainStatus || "",
    websitePlan: lead.websitePlan || "",
    working: lead.workingDetails || "",
    totalAmount: totalAmt,
    receivedAmount: receivedAmt,
    dueAmount: dueAmt,
  };

  let client = lead.convertedClientId
    ? await Client.findOne({ _id: String(lead.convertedClientId), deletedAt: null })
    : null;

  if (!client) {
    client = await Client.findOne({ leadId: lead._id, deletedAt: null });
  }

  let convertedNow = false;

  if (!client) {
    const staffId =
      user.role === "Employee" ? user.userId : lead.assignedTo || user.userId;
    const staffName =
      user.role === "Employee"
        ? user.name || user.email || ""
        : lead.assignedToName || user.name || user.email || "";

    client = await Client.create({
      name: lead.name,
      mobileNumber: lead.phone,
      email: lead.email || "",
      status: mapClientStatusFromLead(lead.status, lead.workingDetails),
      domainDetails: domainDetailsPayload,
      customerNotes: lead.notes || "",
      leadId: lead._id,
      assignedStaffId: staffId || null,
      assignedStaffName: staffName,
      createdBy: user.userId,
      updatedBy: user.userId,
    });
    convertedNow = true;

    await CustomerActivity.create({
      clientId: client._id,
      action: "converted_from_lead",
      details: `Converted from lead: ${lead.name}`,
      module: "sales",
      entityId: String(lead._id),
      changedBy: user.userId,
    });

    await logAudit({
      userId: user.userId,
      userEmail: user.email,
      action: "convert",
      module: "sales",
      entityId: String(lead._id),
      details: `Lead converted to customer: ${lead.name}`,
      ipAddress: opts?.ipAddress || "",
    });
  } else {
    // Sync latest domain/plan/working info onto the customer record
    client.domainDetails = {
      ...(client.domainDetails || {}),
      ...domainDetailsPayload,
    };
    if (lead.workingDetails || lead.status === "In Progress" || lead.status === "Completed") {
      client.status = mapClientStatusFromLead(lead.status, lead.workingDetails);
    }
    client.updatedBy = user.userId;
    await client.save();
  }

  lead.convertedClientId = client._id;
  if (!lead.convertedAt) lead.convertedAt = new Date();
  if (opts?.markClosed !== false) {
    lead.status = "Closed";
  }
  lead.updatedBy = user.userId;
  await lead.save();

  // Auto-create initial Customer Payment entry if total/received amounts were entered in the Lead
  if (totalAmt > 0 || receivedAmt > 0) {
    const existingPayment = await MarketingPayment.findOne({
      clientId: client._id,
      deletedAt: null,
    }).lean();
    if (!existingPayment) {
      const safeTotal = Math.max(totalAmt, receivedAmt);
      const paymentDueAmt = Math.max(0, safeTotal - receivedAmt);
      const paymentStatus = paymentDueAmt <= 0 ? "Paid" : receivedAmt > 0 ? "Partial" : "Pending";
      const summaryNote = [
        lead.websitePlan ? `Plan: ${lead.websitePlan}` : "",
        lead.domainName ? `Domain: ${lead.domainName}` : "",
        lead.workingDetails ? `Working: ${lead.workingDetails}` : "",
      ]
        .filter(Boolean)
        .join(" | ");

      const paymentDoc = await MarketingPayment.create({
        clientId: client._id,
        paymentType: paymentDueAmt <= 0 ? "One Time" : receivedAmt > 0 ? "Advance" : "One Time",
        totalAmount: safeTotal,
        paidAmount: receivedAmt,
        dueAmount: paymentDueAmt,
        gstPercent: 0,
        discount: 0,
        status: paymentStatus,
        notes: summaryNote || lead.notes || "Created from Sales Lead",
        createdBy: user.userId,
        updatedBy: user.userId,
      });

      if (receivedAmt > 0) {
        await PaymentHistory.create({
          paymentId: paymentDoc._id,
          amount: receivedAmt,
          paymentMode: "Sales Collection",
          notes: summaryNote || "Initial payment from Sales Lead",
          recordedBy: user.userId,
        });
      }
    }
  }

  // Auto-register Domain record if domainName was entered
  if (lead.domainName && String(lead.domainName).trim()) {
    await ensureDomainSchema();
    const existingDomain = await Domain.findOne({
      clientId: client._id,
      domainName: String(lead.domainName).trim(),
      deletedAt: null,
    }).lean();
    if (!existingDomain) {
      await Domain.create({
        clientId: client._id,
        employeeId: client.assignedStaffId || user.userId,
        employeeName: client.assignedStaffName || user.name || "",
        domainName: String(lead.domainName).trim(),
        registrar: lead.domainStatus || "",
        status: "Active",
        notes: [lead.websitePlan, lead.workingDetails].filter(Boolean).join(" | "),
        createdBy: user.userId,
        updatedBy: user.userId,
      });
    }
  }

  return { lead, client, convertedNow };
}
