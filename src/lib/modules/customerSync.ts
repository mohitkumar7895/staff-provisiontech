import Client from "@/models/Client";
import Domain from "@/models/modules/Domain";
import { ensureDomainSchema } from "@/lib/modules/domainSchema";
import MarketingPayment, { PaymentHistory } from "@/models/modules/MarketingPayment";

/**
 * Aggregates active MarketingPayment records for a customer and writes
 * the finalized total, received, and due totals back to Client.domainDetails.
 */
export async function syncPaymentToClient(clientId: string, userId?: string) {
  if (!clientId) return;
  const payments = await MarketingPayment.find({ clientId, deletedAt: null }).lean();

  let totalAmount = 0;
  let receivedAmount = 0;
  let dueAmount = 0;
  for (const p of payments) {
    totalAmount += Number(p.totalAmount || 0);
    receivedAmount += Number(p.paidAmount || 0);
    dueAmount += Math.max(0, Number(p.dueAmount ?? 0));
  }

  const existingClient = await Client.findOne({ _id: clientId, deletedAt: null }).lean();
  if (!existingClient) return;

  const existingDomain =
    existingClient.domainDetails && typeof existingClient.domainDetails === "object"
      ? (existingClient.domainDetails as Record<string, unknown>)
      : {};

  const update: Record<string, unknown> = {
    domainDetails: {
      ...existingDomain,
      totalAmount,
      receivedAmount,
      dueAmount,
    },
  };
  if (userId) update.updatedBy = userId;

  await Client.findOneAndUpdate({ _id: clientId, deletedAt: null }, update);
}

/**
 * Keeps Customer payment and domain records synchronized when a Customer is
 * created or updated with domain/plan/amount fields.
 */
export async function syncClientPaymentAndDomain(
  clientId: string,
  userId: string,
  opts: {
    domainName?: string;
    domainStatus?: string;
    websitePlan?: string;
    working?: string;
    totalAmount?: number;
    receivedAmount?: number;
    dueAmount?: number;
    notes?: string;
  },
) {
  const totalAmt = Number(opts.totalAmount || 0);
  const receivedAmt = Number(opts.receivedAmount || 0);

  if (totalAmt > 0 || receivedAmt > 0) {
    const safeTotal = Math.max(totalAmt, receivedAmt);
    const dueAmt =
      opts.dueAmount !== undefined && opts.dueAmount !== null
        ? Math.max(0, Number(opts.dueAmount))
        : Math.max(0, safeTotal - receivedAmt);
    const paymentStatus = dueAmt <= 0 ? "Paid" : receivedAmt > 0 ? "Partial" : "Pending";
    const summaryNote = [
      opts.websitePlan ? `Plan: ${opts.websitePlan}` : "",
      opts.domainName ? `Domain: ${opts.domainName}` : "",
      opts.working ? `Working: ${opts.working}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    const existingPayment = await MarketingPayment.findOne({
      clientId,
      deletedAt: null,
    });

    if (!existingPayment) {
      const paymentDoc = await MarketingPayment.create({
        clientId,
        paymentType: dueAmt <= 0 ? "One Time" : receivedAmt > 0 ? "Advance" : "One Time",
        totalAmount: safeTotal,
        paidAmount: receivedAmt,
        dueAmount: dueAmt,
        gstPercent: 0,
        discount: 0,
        status: paymentStatus,
        notes: summaryNote || opts.notes || "Customer payment record",
        createdBy: userId,
        updatedBy: userId,
      });

      if (receivedAmt > 0) {
        await PaymentHistory.create({
          paymentId: paymentDoc._id,
          amount: receivedAmt,
          paymentMode: "Sales Collection",
          notes: summaryNote || "Initial payment from Customer form",
          recordedBy: userId,
        });
      }
    } else {
      existingPayment.totalAmount = safeTotal;
      existingPayment.paidAmount = receivedAmt;
      existingPayment.dueAmount = dueAmt;
      existingPayment.status = paymentStatus;
      if (summaryNote) existingPayment.notes = summaryNote;
      existingPayment.updatedBy = userId;
      await existingPayment.save();
    }
  }

  const cleanDomain = (opts.domainName || "").trim();
  if (cleanDomain) {
    await ensureDomainSchema();
    const existingDomain = await Domain.findOne({
      clientId,
      domainName: cleanDomain,
      deletedAt: null,
    }).lean();
    if (!existingDomain) {
      await Domain.create({
        clientId,
        domainName: cleanDomain,
        registrar: opts.domainStatus || "",
        status: "Active",
        notes: [opts.websitePlan, opts.working].filter(Boolean).join(" | "),
        createdBy: userId,
        updatedBy: userId,
      });
    }
  }
}
