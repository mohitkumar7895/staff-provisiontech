import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireModuleAuth, mapDocs } from "@/lib/modules/apiHelpers";
import { buildSoftDeleteFilter } from "@/lib/modules/query";
import { domainSchema } from "@/lib/modules/schemas";
import { ensureDomainSchema } from "@/lib/modules/domainSchema";
import { employeeOwnsClient, getEmployeeClientIds } from "@/lib/modules/customerOwnership";
import { createNotification } from "@/lib/notifications";
import { logAudit, getClientIp } from "@/lib/audit";
import Client from "@/models/Client";
import Employee from "@/models/Employee";
import Domain, { DomainHistory } from "@/models/modules/Domain";
import StaffExpense from "@/models/modules/StaffExpense";

function deriveDomainStatus(
  explicitStatus?: string,
  expiryDate?: Date | null,
  hostingExpiryDate?: Date | null,
): string {
  if (explicitStatus && explicitStatus.trim()) return explicitStatus.trim();
  const now = Date.now();
  const in30Days = now + 30 * 24 * 60 * 60 * 1000;
  const dates = [expiryDate, hostingExpiryDate]
    .filter((d): d is Date => d instanceof Date && !Number.isNaN(d.getTime()))
    .map((d) => d.getTime());

  if (dates.some((t) => t < now)) return "Expired";
  if (dates.some((t) => t <= in30Days)) return "Expiring Soon";
  return "Active";
}

function isExpiringOrExpired(dateVal: unknown): boolean {
  if (!dateVal) return false;
  const ms = new Date(dateVal as string | Date).getTime();
  if (Number.isNaN(ms)) return false;
  return ms <= Date.now() + 30 * 24 * 60 * 60 * 1000;
}

export async function GET(request: Request) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    await ensureDomainSchema();
    const url = new URL(request.url);
    const requestedEmployeeId = url.searchParams.get("employeeId")?.trim() || "";
    const clientId = url.searchParams.get("clientId")?.trim() || "";
    const search = url.searchParams.get("search")?.trim().toLowerCase() || "";

    const targetEmployeeId =
      auth.user.role === "Employee" ? auth.user.userId : requestedEmployeeId;

    const filter: Record<string, unknown> = {
      ...buildSoftDeleteFilter(false),
      ...(clientId ? { clientId } : {}),
    };

    if (targetEmployeeId) {
      const ownedClients = await getEmployeeClientIds(targetEmployeeId);
      filter.$or = [
        { employeeId: targetEmployeeId },
        { createdBy: targetEmployeeId },
        ...(ownedClients.length ? [{ clientId: { $in: ownedClients } }] : []),
      ];
    }

    const rawItems = await Domain.find(filter).sort({ createdAt: -1 }).limit(300).lean();
    const clientIds = [
      ...new Set(rawItems.map((d) => (d.clientId ? String(d.clientId) : "")).filter(Boolean)),
    ];
    const clients = clientIds.length
      ? await Client.find({ _id: { $in: clientIds } }).select("name mobileNumber").lean()
      : [];
    const clientMap = new Map(
      clients.map((c) => [
        String(c._id),
        { name: String(c.name || ""), mobileNumber: String(c.mobileNumber || "") },
      ]),
    );

    const enriched = mapDocs(rawItems).map((item) => {
      const cInfo = item.clientId ? clientMap.get(String(item.clientId)) : undefined;
      return {
        ...item,
        clientName: cInfo?.name || "",
        clientPhone: cInfo?.mobileNumber || "",
      };
    });

    const filtered = search
      ? enriched.filter((d) =>
          [
            d.domainName,
            d.registrar,
            d.accountEmail,
            d.hostingProvider,
            d.purchasedBy,
            d.clientName,
            d.employeeName,
            d.notes,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(search),
        )
      : enriched;

    let totalCost = 0;
    let companyPaidCost = 0;
    let clientPaidCost = 0;
    let expiringSoonCount = 0;

    for (const d of filtered) {
      const amt = Number(d.cost || 0);
      totalCost += amt;
      if (String(d.purchasedBy || "Company") === "Client") {
        clientPaidCost += amt;
      } else {
        companyPaidCost += amt;
      }
      if (isExpiringOrExpired(d.expiryDate) || isExpiringOrExpired(d.hostingExpiryDate)) {
        expiringSoonCount += 1;
      }
    }

    return NextResponse.json({
      items: filtered,
      summary: {
        totalDomains: filtered.length,
        totalCost,
        companyPaidCost,
        clientPaidCost,
        expiringSoonCount,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = domainSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid domain data", 400);
    }

    await ensureDomainSchema();

    const cleanClientId = parsed.data.clientId?.trim() || null;
    if (auth.user.role === "Employee" && cleanClientId) {
      const owns = await employeeOwnsClient(auth.user.userId, cleanClientId);
      if (!owns) {
        return jsonError("You can only link domains to your assigned customers", 403);
      }
    }

    const assignedEmployeeId =
      auth.user.role === "Employee"
        ? auth.user.userId
        : parsed.data.employeeId?.trim() || auth.user.userId;

    let assignedEmployeeName = parsed.data.employeeName?.trim() || "";
    if (!assignedEmployeeName) {
      if (assignedEmployeeId === auth.user.userId) {
        assignedEmployeeName = auth.user.name || auth.user.email || "";
      } else {
        const emp = await Employee.findById(assignedEmployeeId)
          .select("employeeName")
          .lean()
          .catch(() => null);
        assignedEmployeeName = (emp as { employeeName?: string } | null)?.employeeName || "";
      }
    }

    const { recordStaffExpense, ...restData } = parsed.data;
    const costNum = Number(restData.cost || 0);
    const paidBy = restData.purchasedBy || "Company";
    const status = deriveDomainStatus(
      restData.status,
      restData.expiryDate ?? null,
      restData.hostingExpiryDate ?? null,
    );

    const item = await Domain.create({
      ...restData,
      clientId: cleanClientId,
      projectId: restData.projectId?.trim() || null,
      employeeId: assignedEmployeeId,
      employeeName: assignedEmployeeName,
      cost: costNum,
      purchasedBy: paidBy,
      status,
      createdBy: auth.user.userId,
      updatedBy: auth.user.userId,
    });

    await DomainHistory.create({
      domainId: item._id,
      action: "created",
      details: `${item.domainName} (${paidBy}${costNum > 0 ? ` · ₹${costNum}` : ""})`,
      changedBy: auth.user.userId,
    });

    if (recordStaffExpense && costNum > 0) {
      await StaffExpense.create({
        employeeId: assignedEmployeeId,
        employeeName: assignedEmployeeName || "Sales Employee",
        category: "Domain & Hosting",
        amount: costNum,
        expenseDate: restData.purchaseDate || new Date(),
        description: [
          `Domain: ${item.domainName}`,
          item.registrar ? `Provider: ${item.registrar}` : "",
          `Paid by: ${paidBy}`,
          item.accountEmail ? `Email: ${item.accountEmail}` : "",
        ]
          .filter(Boolean)
          .join(" | "),
        status: "Pending",
        createdBy: auth.user.userId,
        updatedBy: auth.user.userId,
      });
    }

    if (item.expiryDate || item.hostingExpiryDate) {
      const expStr = item.hostingExpiryDate
        ? `Hosting until ${new Date(item.hostingExpiryDate).toLocaleDateString("en-IN")}`
        : `Domain expires ${new Date(item.expiryDate).toLocaleDateString("en-IN")}`;
      await createNotification({
        title: "Domain & Hosting Added",
        message: `${item.domainName} — ${expStr}`,
        type: "domain_expiry",
        link: "/sales/dashboard",
      });
    }

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "create",
      module: "sales",
      entityId: String(item._id),
      details: `Domain expense logged: ${item.domainName} (₹${costNum})`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(
      { item: { ...item.toObject(), _id: String(item._id) } },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
