import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireModuleAuth } from "@/lib/modules/apiHelpers";
import { domainSchema } from "@/lib/modules/schemas";
import { ensureDomainSchema } from "@/lib/modules/domainSchema";
import { employeeOwnsClient } from "@/lib/modules/customerOwnership";
import { logAudit, getClientIp } from "@/lib/audit";
import Domain, { DomainHistory } from "@/models/modules/Domain";

async function canEmployeeAccessDomain(
  userId: string,
  domain: { employeeId?: unknown; createdBy?: unknown; clientId?: unknown },
): Promise<boolean> {
  if (String(domain.employeeId || "") === userId) return true;
  if (String(domain.createdBy || "") === userId) return true;
  if (domain.clientId) {
    return employeeOwnsClient(userId, String(domain.clientId));
  }
  return false;
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/sales/domains/[id]">) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    const body = await request.json();
    const parsed = domainSchema.partial().safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid domain update data", 400);
    }

    await ensureDomainSchema();
    const existing = await Domain.findOne({ _id: id, deletedAt: null }).lean();
    if (!existing) return jsonError("Domain record not found", 404);

    if (auth.user.role === "Employee") {
      const allowed = await canEmployeeAccessDomain(auth.user.userId, existing);
      if (!allowed) {
        return jsonError("You can only update your own domain records", 403);
      }
      if (parsed.data.clientId) {
        const ownsNext = await employeeOwnsClient(auth.user.userId, parsed.data.clientId);
        if (!ownsNext) {
          return jsonError("You can only assign domains to your own customers", 403);
        }
      }
    }

    const { recordStaffExpense: _ignore, ...rest } = parsed.data;
    const update: Record<string, unknown> = {
      ...rest,
      updatedBy: auth.user.userId,
    };
    if (rest.clientId !== undefined) update.clientId = rest.clientId || null;
    if (rest.projectId !== undefined) update.projectId = rest.projectId || null;

    const item = await Domain.findOneAndUpdate(
      { _id: id, deletedAt: null },
      update,
      { new: true, runValidators: true },
    ).lean();
    if (!item) return jsonError("Domain record not found", 404);

    await DomainHistory.create({
      domainId: id,
      action: "updated",
      details: `${item.domainName} updated`,
      changedBy: auth.user.userId,
    });

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "update",
      module: "sales",
      entityId: id,
      details: `Domain expense updated: ${item.domainName}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ item: { ...item, _id: String(item._id) } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/sales/domains/[id]">) {
  const auth = await requireModuleAuth("sales");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    await ensureDomainSchema();
    const existing = await Domain.findOne({ _id: id, deletedAt: null }).lean();
    if (!existing) return jsonError("Domain record not found", 404);

    if (auth.user.role === "Employee") {
      const allowed = await canEmployeeAccessDomain(auth.user.userId, existing);
      if (!allowed) {
        return jsonError("You can only delete your own domain records", 403);
      }
    }

    await Domain.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { deletedAt: new Date(), deletedBy: auth.user.userId, isActive: false },
      { new: true },
    );

    await DomainHistory.create({
      domainId: id,
      action: "deleted",
      details: `${existing.domainName} deleted`,
      changedBy: auth.user.userId,
    });

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "delete",
      module: "sales",
      entityId: id,
      details: `Domain record deleted: ${existing.domainName}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
