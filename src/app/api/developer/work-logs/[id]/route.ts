import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireAuth } from "@/lib/apiAuth";
import { executeSql, queryRows } from "@/lib/mysql";
import { ensureDeveloperSchema } from "@/lib/developer/schema";
import { logAudit, getClientIp } from "@/lib/audit";
import { DEV_WORK_CATEGORIES, DEV_WORK_STATUSES } from "../route";

const updateWorkLogSchema = z.object({
  submissionDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  projectName: z.string().trim().max(255).optional(),
  taskTitle: z.string().trim().min(2).max(255).optional(),
  category: z.enum(DEV_WORK_CATEGORIES).optional(),
  completedWork: z.string().trim().min(1).max(5000).optional(),
  pendingWork: z.string().trim().max(5000).optional(),
  status: z.enum(DEV_WORK_STATUSES).optional(),
  priority: z.enum(["Low", "Medium", "High", "Urgent"]).optional(),
  hoursSpent: z.coerce.number().min(0).max(24).optional(),
  progressPercent: z.coerce.number().min(0).max(100).optional(),
  dueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal(""))
    .nullable(),
  referenceLink: z.string().trim().max(500).optional(),
  blockers: z.string().trim().max(2000).optional(),
  remarks: z.string().trim().max(2000).optional(),
});

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/developer/work-logs/[id]">,
) {
  const auth = await requireAuth(["Admin", "HR", "TL", "Employee"]);
  if ("error" in auth) return auth.error;
  if (auth.user.chatOnly) return jsonError("Forbidden", 403);

  try {
    const { id } = await ctx.params;
    const parsed = updateWorkLogSchema.safeParse(await request.json());
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid update payload", 400);
    }

    await ensureDeveloperSchema();

    const rows = await queryRows<{ id: string; employee_id: string; task_title: string }>(
      "SELECT id, employee_id, task_title FROM developer_work_logs WHERE id = ? AND deleted_at IS NULL LIMIT 1",
      [id],
    );
    const existing = rows[0];
    if (!existing) return jsonError("Work log not found", 404);

    const isAdminOrHR = auth.user.role === "Admin" || auth.user.role === "HR";
    if (!isAdminOrHR && existing.employee_id !== auth.user.userId) {
      return jsonError("Forbidden: you can only update your own work logs", 403);
    }

    const updates: string[] = [];
    const values: unknown[] = [];
    const d = parsed.data;

    if (d.submissionDate !== undefined) {
      updates.push("submission_date = ?");
      values.push(d.submissionDate);
    }
    if (d.projectName !== undefined) {
      updates.push("project_name = ?");
      values.push(d.projectName);
    }
    if (d.taskTitle !== undefined) {
      updates.push("task_title = ?");
      values.push(d.taskTitle);
    }
    if (d.category !== undefined) {
      updates.push("category = ?");
      values.push(d.category);
    }
    if (d.completedWork !== undefined) {
      updates.push("completed_work = ?");
      values.push(d.completedWork);
    }
    if (d.pendingWork !== undefined) {
      updates.push("pending_work = ?");
      values.push(d.pendingWork);
    }
    if (d.status !== undefined) {
      updates.push("status = ?");
      values.push(d.status);
      if (d.status === "Completed" && d.progressPercent === undefined) {
        updates.push("progress_percent = ?");
        values.push(100);
      }
    }
    if (d.priority !== undefined) {
      updates.push("priority = ?");
      values.push(d.priority);
    }
    if (d.hoursSpent !== undefined) {
      updates.push("hours_spent = ?");
      values.push(d.hoursSpent);
    }
    if (d.progressPercent !== undefined) {
      updates.push("progress_percent = ?");
      values.push(d.progressPercent);
    }
    if (d.dueDate !== undefined) {
      updates.push("due_date = ?");
      values.push(d.dueDate || null);
    }
    if (d.referenceLink !== undefined) {
      updates.push("reference_link = ?");
      values.push(d.referenceLink);
    }
    if (d.blockers !== undefined) {
      updates.push("blockers = ?");
      values.push(d.blockers);
    }
    if (d.remarks !== undefined) {
      updates.push("remarks = ?");
      values.push(d.remarks);
    }

    if (updates.length > 0) {
      updates.push("updated_by = ?");
      values.push(auth.user.userId);
      values.push(id);
      await executeSql(
        `UPDATE developer_work_logs SET ${updates.join(", ")} WHERE id = ?`,
        values,
      );
    }

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: d.status ? "status_change" : "update",
      module: "task",
      entityId: id,
      details: `Updated work log: ${d.taskTitle || existing.task_title}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  ctx: RouteContext<"/api/developer/work-logs/[id]">,
) {
  const auth = await requireAuth(["Admin", "HR", "TL", "Employee"]);
  if ("error" in auth) return auth.error;
  if (auth.user.chatOnly) return jsonError("Forbidden", 403);

  try {
    const { id } = await ctx.params;
    await ensureDeveloperSchema();

    const rows = await queryRows<{ id: string; employee_id: string; task_title: string }>(
      "SELECT id, employee_id, task_title FROM developer_work_logs WHERE id = ? AND deleted_at IS NULL LIMIT 1",
      [id],
    );
    const existing = rows[0];
    if (!existing) return jsonError("Work log not found", 404);

    const isAdminOrHR = auth.user.role === "Admin" || auth.user.role === "HR";
    if (!isAdminOrHR && existing.employee_id !== auth.user.userId) {
      return jsonError("Forbidden: you can only delete your own work logs", 403);
    }

    await executeSql(
      "UPDATE developer_work_logs SET deleted_at = NOW(3), deleted_by = ? WHERE id = ?",
      [auth.user.userId, id],
    );

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "delete",
      module: "task",
      entityId: id,
      details: `Deleted developer work log: ${existing.task_title}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
