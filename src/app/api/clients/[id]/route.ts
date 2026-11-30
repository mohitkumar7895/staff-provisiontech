import { NextResponse } from "next/server";
import connectDB from "@/lib/mysql";
import Client from "@/models/Client";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireAuth } from "@/lib/apiAuth";
import { requireModuleAuth } from "@/lib/modules/apiHelpers";
import { clientPayloadSchema, mapClientDetail } from "@/lib/clients";
import { syncClientPaymentAndDomain } from "@/lib/modules/customerSync";

const updateClientSchema = clientPayloadSchema.partial().refine((payload) => Object.keys(payload).length > 0, {
  message: "At least one field is required.",
});

export async function GET(_request: Request, ctx: RouteContext<"/api/clients/[id]">) {
  const auth = await requireAuth(["Admin", "HR", "TL", "Employee"]);
  if ("error" in auth) return auth.error;

  try {
    await connectDB();
    const { id } = await ctx.params;
    const client = await Client.findOne({ _id: id, deletedAt: null }).lean();
    if (!client) return jsonError("Customer not found", 404);
    if (auth.user.role === "Employee" && String(client.assignedStaffId || "") !== auth.user.userId) {
      return jsonError("You can only view your assigned customers", 403);
    }
    return NextResponse.json(mapClientDetail(client as Record<string, unknown>));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request, ctx: RouteContext<"/api/clients/[id]">) {
  const auth = await requireModuleAuth("customer");
  if ("error" in auth) return auth.error;

  try {
    const data = await request.json();
    const parsed = updateClientSchema.safeParse(data);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid customer data", 400);
    }

    const { id } = await ctx.params;
    await connectDB();

    const existingClient = await Client.findOne({ _id: id, deletedAt: null }).lean();
    if (!existingClient) return jsonError("Customer not found", 404);

    if (
      auth.user.role === "Employee" &&
      String(existingClient.assignedStaffId || "") !== auth.user.userId
    ) {
      return jsonError("You can only update your assigned customers", 403);
    }

    const update: Record<string, unknown> = {
      updatedBy: auth.user.userId,
    };

    if (parsed.data.name !== undefined) update.name = parsed.data.name;
    if (parsed.data.mobileNumber !== undefined) update.mobileNumber = parsed.data.mobileNumber;
    if (parsed.data.email !== undefined) update.email = parsed.data.email || "";
    if (parsed.data.address !== undefined) update.address = parsed.data.address || "";
    if (parsed.data.city !== undefined) update.city = parsed.data.city || "";
    if (parsed.data.state !== undefined) update.state = parsed.data.state || "";
    if (parsed.data.status !== undefined) update.status = parsed.data.status;
    if (parsed.data.customerNotes !== undefined) update.customerNotes = parsed.data.customerNotes || "";
    if (auth.user.role === "Employee") {
      update.assignedStaffId = auth.user.userId;
      update.assignedStaffName = auth.user.name || auth.user.email || "";
    } else {
      if (parsed.data.assignedStaffId !== undefined) update.assignedStaffId = parsed.data.assignedStaffId || null;
      if (parsed.data.assignedStaffName !== undefined) update.assignedStaffName = parsed.data.assignedStaffName || "";
    }

    const prevDomain =
      existingClient.domainDetails && typeof existingClient.domainDetails === "object"
        ? { ...(existingClient.domainDetails as Record<string, unknown>) }
        : {};
    let domainTouched = false;

    if (parsed.data.companyName !== undefined) {
      prevDomain.businessName = parsed.data.companyName || "";
      domainTouched = true;
    }
    if (parsed.data.domainName !== undefined) {
      prevDomain.domainName = parsed.data.domainName || "";
      domainTouched = true;
    }
    if (parsed.data.domainStatus !== undefined) {
      prevDomain.domainStatus = parsed.data.domainStatus || "";
      domainTouched = true;
    }
    if (parsed.data.websitePlan !== undefined) {
      prevDomain.websitePlan = parsed.data.websitePlan || "";
      domainTouched = true;
    }
    if (parsed.data.working !== undefined) {
      prevDomain.working = parsed.data.working || "";
      domainTouched = true;
    }
    if (parsed.data.totalAmount !== undefined) {
      prevDomain.totalAmount = Number(parsed.data.totalAmount || 0);
      domainTouched = true;
    }
    if (parsed.data.receivedAmount !== undefined) {
      prevDomain.receivedAmount = Number(parsed.data.receivedAmount || 0);
      domainTouched = true;
    }
    if (parsed.data.dueAmount !== undefined) {
      prevDomain.dueAmount = Math.max(0, Number(parsed.data.dueAmount || 0));
      domainTouched = true;
    }
    if (domainTouched) {
      update.domainDetails = prevDomain;
    }

    const updatedClient = await Client.findOneAndUpdate({ _id: id, deletedAt: null }, update, {
      new: true,
      runValidators: true,
      lean: true,
    });
    if (!updatedClient) return jsonError("Customer not found", 404);

    if (
      parsed.data.totalAmount !== undefined ||
      parsed.data.receivedAmount !== undefined ||
      parsed.data.dueAmount !== undefined ||
      parsed.data.domainName !== undefined ||
      parsed.data.domainStatus !== undefined ||
      parsed.data.websitePlan !== undefined ||
      parsed.data.working !== undefined
    ) {
      const domainObj = (updatedClient.domainDetails || {}) as Record<string, unknown>;
      await syncClientPaymentAndDomain(id, auth.user.userId, {
        domainName: String(domainObj.domainName || ""),
        domainStatus: String(domainObj.domainStatus || ""),
        websitePlan: String(domainObj.websitePlan || ""),
        working: String(domainObj.working || ""),
        totalAmount: Number(domainObj.totalAmount || 0),
        receivedAmount: Number(domainObj.receivedAmount || 0),
        dueAmount:
          domainObj.dueAmount !== undefined ? Number(domainObj.dueAmount) : undefined,
        notes: String(updatedClient.customerNotes || ""),
      });
    }

    return NextResponse.json(mapClientDetail(updatedClient as Record<string, unknown>));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/clients/[id]">) {
  const auth = await requireModuleAuth("customer");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    await connectDB();
    if (auth.user.role === "Employee") {
      const existing = await Client.findOne({ _id: id, deletedAt: null }).select("assignedStaffId").lean();
      if (!existing) return jsonError("Customer not found", 404);
      if (String(existing.assignedStaffId || "") !== auth.user.userId) {
        return jsonError("You can only delete your assigned customers", 403);
      }
    }
    const deletedClient = await Client.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { deletedAt: new Date(), deletedBy: auth.user.userId, isActive: false },
      { new: true, lean: true },
    );
    if (!deletedClient) return jsonError("Customer not found", 404);
    return NextResponse.json({ message: "Customer deleted" });
  } catch (error) {
    return handleApiError(error);
  }
}
