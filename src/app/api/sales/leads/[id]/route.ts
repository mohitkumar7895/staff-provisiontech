import { NextResponse } from "next/server";
import connectDB from "@/lib/mysql";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireModuleAuth } from "@/lib/modules/apiHelpers";
import { leadUpdateSchema } from "@/lib/modules/schemas";
import { logAudit, getClientIp } from "@/lib/audit";
import {
  ensureLeadConvertedToClient,
  ensureLeadSchema,
  shouldAutoConvertLead,
} from "@/lib/modules/leadConversion";
import Lead, { LeadFollowUp } from "@/models/modules/Lead";

export async function GET(_req: Request, ctx: RouteContext<"/api/sales/leads/[id]">) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    await ensureLeadSchema();
    const item = await Lead.findOne({ _id: id, deletedAt: null }).lean();
    if (!item) return jsonError("Lead not found", 404);
    if (auth.user.role === "Employee" && String(item.assignedTo || "") !== auth.user.userId) {
      return jsonError("You can only view your assigned leads", 403);
    }

    const followUps = await LeadFollowUp.find({ leadId: id }).sort({ createdAt: -1 }).lean();
    return NextResponse.json({
      item: { ...item, _id: String(item._id) },
      followUps: followUps.map((f) => ({ ...f, _id: String(f._id), leadId: String(f.leadId) })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/sales/leads/[id]">) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    const body = await request.json();
    const parsed = leadUpdateSchema.safeParse(body);
    if (!parsed.success) return jsonError("Invalid update data", 400);

    await ensureLeadSchema();
    const existing = await Lead.findOne({ _id: id, deletedAt: null }).select("assignedTo totalAmount expectedValue receivedAmount").lean();
    if (!existing) return jsonError("Lead not found", 404);
    if (auth.user.role === "Employee" && String(existing.assignedTo || "") !== auth.user.userId) {
      return jsonError("You can only update your assigned leads", 403);
    }

    const nextPayload: Record<string, unknown> = { ...parsed.data, updatedBy: auth.user.userId };
    if (
      parsed.data.totalAmount !== undefined ||
      parsed.data.expectedValue !== undefined ||
      parsed.data.receivedAmount !== undefined ||
      parsed.data.dueAmount !== undefined
    ) {
      const totalAmt = Number(
        parsed.data.totalAmount ?? parsed.data.expectedValue ?? existing.totalAmount ?? existing.expectedValue ?? 0,
      );
      const receivedAmt = Number(parsed.data.receivedAmount ?? existing.receivedAmount ?? 0);
      const dueAmt =
        parsed.data.dueAmount !== undefined
          ? Math.max(0, Number(parsed.data.dueAmount))
          : Math.max(0, totalAmt - receivedAmt);
      nextPayload.totalAmount = totalAmt;
      nextPayload.expectedValue = totalAmt;
      nextPayload.receivedAmount = receivedAmt;
      nextPayload.dueAmount = dueAmt;
    }

    const item = await Lead.findOneAndUpdate(
      { _id: id, deletedAt: null },
      nextPayload,
      { new: true, runValidators: true },
    ).lean();
    if (!item) return jsonError("Lead not found", 404);

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "update",
      module: "sales",
      entityId: id,
      details: `Lead updated: ${item.name}`,
      ipAddress: getClientIp(request),
    });

    const nextStatus = parsed.data.status || String(item.status || "");
    if (
      shouldAutoConvertLead({
        status: nextStatus,
        receivedAmount: item.receivedAmount,
        workingDetails: item.workingDetails,
        convertToCustomer: Boolean(body.convertToCustomer),
      })
    ) {
      const converted = await ensureLeadConvertedToClient(id, auth.user, {
        markClosed: true,
        ipAddress: getClientIp(request),
      });
      if (converted) {
        return NextResponse.json({
          item: { ...converted.lead.toObject(), _id: String(converted.lead._id) },
          client: { ...converted.client.toObject(), _id: String(converted.client._id) },
          convertedNow: converted.convertedNow,
        });
      }
    }

    return NextResponse.json({ item: { ...item, _id: String(item._id) } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/sales/leads/[id]">) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    await connectDB();
    const existing = await Lead.findOne({ _id: id, deletedAt: null }).select("assignedTo").lean();
    if (!existing) return jsonError("Lead not found", 404);
    if (auth.user.role === "Employee" && String(existing.assignedTo || "") !== auth.user.userId) {
      return jsonError("You can only delete your assigned leads", 403);
    }

    const item = await Lead.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { deletedAt: new Date(), deletedBy: auth.user.userId, isActive: false },
      { new: true },
    ).lean();
    if (!item) return jsonError("Lead not found", 404);

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "delete",
      module: "sales",
      entityId: id,
      details: `Lead soft deleted: ${item.name}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ message: "Lead deleted" });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request, ctx: RouteContext<"/api/sales/leads/[id]">) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    const url = new URL(request.url);
    const action = url.searchParams.get("action");

    await connectDB();
    const existing = await Lead.findOne({ _id: id }).select("assignedTo").lean();
    if (!existing) return jsonError("Lead not found", 404);
    if (auth.user.role === "Employee" && String(existing.assignedTo || "") !== auth.user.userId) {
      return jsonError("You can only manage your assigned leads", 403);
    }

    if (action === "restore") {
      const item = await Lead.findOneAndUpdate(
        { _id: id },
        { deletedAt: null, deletedBy: null, isActive: true, updatedBy: auth.user.userId },
        { new: true },
      ).lean();
      if (!item) return jsonError("Lead not found", 404);
      return NextResponse.json({ item: { ...item, _id: String(item._id) } });
    }

    if (action === "convert") {
      const result = await ensureLeadConvertedToClient(id, auth.user, {
        markClosed: true,
        ipAddress: getClientIp(request),
      });
      if (!result) return jsonError("Lead not found", 404);

      return NextResponse.json({
        lead: { ...result.lead.toObject(), _id: String(result.lead._id) },
        client: { ...result.client.toObject(), _id: String(result.client._id) },
        convertedNow: result.convertedNow,
      });
    }

    return jsonError("Invalid action", 400);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, ctx: RouteContext<"/api/sales/leads/[id]">) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    const body = await request.json();

    if (!body.note) {
      return jsonError("Note is required", 400);
    }

    await connectDB();
    const lead = await Lead.findOne({ _id: id, deletedAt: null });
    if (!lead) return jsonError("Lead not found", 404);
    if (auth.user.role === "Employee" && String(lead.assignedTo || "") !== auth.user.userId) {
      return jsonError("You can only update your assigned leads", 403);
    }

    const followUp = await LeadFollowUp.create({
      leadId: lead._id,
      note: body.note,
      followUpDate: body.followUpDate ? new Date(body.followUpDate) : new Date(),
      status: body.status || lead.status,
      createdBy: auth.user.userId,
      createdByName: auth.user.name,
    });

    lead.status = body.status || lead.status;
    if (body.nextFollowUpDate) {
      lead.nextFollowUpDate = new Date(body.nextFollowUpDate);
    }
    await lead.save();

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "create",
      module: "sales",
      entityId: id,
      details: `Lead follow-up added: ${lead.name}`,
      ipAddress: getClientIp(request),
    });

    if (
      shouldAutoConvertLead({
        status: String(lead.status || ""),
        receivedAmount: lead.receivedAmount,
        workingDetails: lead.workingDetails,
      })
    ) {
      const converted = await ensureLeadConvertedToClient(id, auth.user, {
        markClosed: true,
        ipAddress: getClientIp(request),
      });
      if (converted) {
        return NextResponse.json({
          followUp: { ...followUp.toObject(), _id: String(followUp._id) },
          item: { ...converted.lead.toObject(), _id: String(converted.lead._id) },
          convertedNow: converted.convertedNow,
        });
      }
    }

    return NextResponse.json({
      followUp: { ...followUp.toObject(), _id: String(followUp._id) },
      item: { ...lead.toObject(), _id: String(lead._id) },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
