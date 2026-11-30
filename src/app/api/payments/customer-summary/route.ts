import { NextResponse } from "next/server";
import connectDB from "@/lib/mysql";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireModuleAuth, mapDocs } from "@/lib/modules/apiHelpers";
import { employeeOwnsClient } from "@/lib/modules/customerOwnership";
import Client from "@/models/Client";
import Domain from "@/models/modules/Domain";
import Project from "@/models/modules/Project";
import MarketingPayment, { PaymentHistory } from "@/models/modules/MarketingPayment";

export async function GET(request: Request) {
  const auth = await requireModuleAuth("payment");
  if ("error" in auth) return auth.error;

  try {
    const url = new URL(request.url);
    const clientId = url.searchParams.get("clientId")?.trim();
    if (!clientId) return jsonError("clientId is required", 400);

    await connectDB();

    if (auth.user.role === "Employee") {
      const owns = await employeeOwnsClient(auth.user.userId, clientId);
      if (!owns) {
        return jsonError("You can only view details for your assigned customers", 403);
      }
    }

    const client = await Client.findOne({ _id: clientId, deletedAt: null }).lean();
    if (!client) return jsonError("Customer not found", 404);

    const [projects, domains, payments] = await Promise.all([
      Project.find({ clientId, deletedAt: null }).sort({ createdAt: -1 }).lean(),
      Domain.find({ clientId, deletedAt: null }).sort({ createdAt: -1 }).lean(),
      MarketingPayment.find({ clientId, deletedAt: null }).sort({ createdAt: -1 }).lean(),
    ]);

    const paymentIds = payments.map((p) => String(p._id)).filter(Boolean);
    const history =
      paymentIds.length > 0
        ? await PaymentHistory.find({ paymentId: { $in: paymentIds } })
            .sort({ paidAt: -1, createdAt: -1 })
            .limit(50)
            .lean()
        : [];

    const projectNameMap = Object.fromEntries(
      projects.map((p) => [String(p._id), String(p.name || "")]),
    );
    const domainDetails = ((client.domainDetails || {}) as Record<string, unknown>) || {};

    const hasPaymentRecord = payments.length > 0;
    const finalizedAmount = hasPaymentRecord
      ? payments.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0)
      : Number(domainDetails.totalAmount || 0);
    const discountAmount = hasPaymentRecord
      ? payments.reduce((sum, p) => sum + Number(p.discount || 0), 0)
      : 0;
    const paidAmount = hasPaymentRecord
      ? payments.reduce((sum, p) => sum + Number(p.paidAmount || 0), 0)
      : Number(domainDetails.receivedAmount || 0);
    const dueAmount = hasPaymentRecord
      ? payments.reduce((sum, p) => sum + Math.max(0, Number(p.dueAmount ?? 0)), 0)
      : Math.max(
          0,
          Number(
            domainDetails.dueAmount !== undefined && domainDetails.dueAmount !== null
              ? domainDetails.dueAmount
              : finalizedAmount - paidAmount,
          ),
        );

    return NextResponse.json({
      client: {
        _id: String(client._id),
        name: String(client.name || ""),
        mobileNumber: String(client.mobileNumber || ""),
        email: String(client.email || ""),
        city: String(client.city || ""),
        state: String(client.state || ""),
        address: String(client.address || ""),
        status: String(client.status || ""),
        assignedStaffName: String(client.assignedStaffName || ""),
        customerNotes: String(client.customerNotes || ""),
        companyName: String(domainDetails.businessName || ""),
        domainName: String(domainDetails.domainName || ""),
        domainStatus: String(domainDetails.domainStatus || ""),
        websitePlan: String(domainDetails.websitePlan || ""),
        working: String(domainDetails.working || ""),
        totalAmount: Number(domainDetails.totalAmount || 0),
        receivedAmount: Number(domainDetails.receivedAmount || 0),
        dueAmount: Number(domainDetails.dueAmount || 0),
      },
      projects: mapDocs(projects),
      domains: mapDocs(domains),
      payments: payments.map((p) => ({
        ...p,
        _id: String(p._id),
        projectName: p.projectId ? projectNameMap[String(p.projectId)] || "" : "",
      })),
      history: mapDocs(history),
      summary: {
        finalizedAmount,
        discountAmount,
        paidAmount,
        dueAmount,
        hasPaymentRecord,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
