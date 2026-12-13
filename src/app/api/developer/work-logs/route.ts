import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireAuth } from "@/lib/apiAuth";
import { executeSql, generateId, queryRows } from "@/lib/mysql";
import { ensureDeveloperSchema } from "@/lib/developer/schema";
import { isDeveloperDesignation } from "@/lib/employeeTrack";
import { logAudit, getClientIp } from "@/lib/audit";
import Employee from "@/models/Employee";
import Project from "@/models/modules/Project";
import Task from "@/models/modules/Task";

export const DEV_WORK_STATUSES = [
  "Pending",
  "In Progress",
  "In Review",
  "Completed",
  "On Hold",
] as const;

export const DEV_WORK_CATEGORIES = [
  "Development",
  "Bug Fix",
  "UI/UX",
  "API / Backend",
  "Database",
  "Deployment / DevOps",
  "Testing / QA",
  "IT Support",
  "Maintenance",
  "Other",
] as const;

const createWorkLogSchema = z.object({
  submissionDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Submission date must be YYYY-MM-DD"),
  projectName: z.string().trim().max(255).optional().default(""),
  taskTitle: z.string().trim().min(2, "Task / work title is required").max(255),
  category: z.enum(DEV_WORK_CATEGORIES).optional().default("Development"),
  completedWork: z.string().trim().min(2, "Please describe the work done / submitted").max(5000),
  pendingWork: z.string().trim().max(5000).optional().default(""),
  status: z.enum(DEV_WORK_STATUSES).optional().default("In Progress"),
  priority: z.enum(["Low", "Medium", "High", "Urgent"]).optional().default("Medium"),
  hoursSpent: z.coerce.number().min(0).max(24).optional().default(0),
  progressPercent: z.coerce.number().min(0).max(100).optional().default(0),
  dueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal(""))
    .default(""),
  referenceLink: z.string().trim().max(500).optional().default(""),
  blockers: z.string().trim().max(2000).optional().default(""),
  remarks: z.string().trim().max(2000).optional().default(""),
  targetEmployeeId: z.string().trim().optional(),
});

type WorkLogRow = {
  id: string;
  employee_id: string;
  employee_name: string;
  designation: string;
  submission_date: string;
  project_name: string;
  task_title: string;
  category: string;
  completed_work: string;
  pending_work: string | null;
  status: string;
  priority: string;
  hours_spent: number;
  progress_percent: number;
  due_date: string | null;
  reference_link: string;
  blockers: string | null;
  remarks: string | null;
  created_at: string;
  updated_at: string;
};

function mapWorkLog(row: WorkLogRow) {
  return {
    _id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    designation: row.designation,
    submissionDate: row.submission_date,
    projectName: row.project_name || "",
    taskTitle: row.task_title,
    category: row.category || "Development",
    completedWork: row.completed_work,
    pendingWork: row.pending_work || "",
    status: row.status,
    priority: row.priority || "Medium",
    hoursSpent: Number(row.hours_spent || 0),
    progressPercent: Number(row.progress_percent || 0),
    dueDate: row.due_date || null,
    referenceLink: row.reference_link || "",
    blockers: row.blockers || "",
    remarks: row.remarks || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function escapeCsvCell(v: unknown): string {
  const s = String(v ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const auth = await requireAuth(["Admin", "HR", "TL", "Employee"]);
  if ("error" in auth) return auth.error;
  if (auth.user.chatOnly) return jsonError("Forbidden", 403);

  try {
    await ensureDeveloperSchema();

    const url = new URL(request.url);
    const isAdminOrHR = auth.user.role === "Admin" || auth.user.role === "HR";
    const isTL = auth.user.role === "TL";
    const requestedEmpId = url.searchParams.get("employeeId")?.trim() || "";
    const status = url.searchParams.get("status")?.trim() || "";
    const category = url.searchParams.get("category")?.trim() || "";
    const dateFrom = url.searchParams.get("dateFrom")?.trim() || "";
    const dateTo = url.searchParams.get("dateTo")?.trim() || "";
    const search = url.searchParams.get("search")?.trim() || "";
    const exportType = url.searchParams.get("export")?.trim() || "";
    const page = Math.max(1, Number(url.searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 20)));

    // Resolve developer employees list for Admin/HR switcher & TL team scope
    const allEmployees = await Employee.find({})
      .select("_id employeeName designation email accessRole reportingTL")
      .sort({ employeeName: 1 })
      .lean();

    let teamIds: string[] = [];
    if (isTL) {
      teamIds = allEmployees
        .filter((emp: Record<string, unknown>) => {
          const rtl = emp.reportingTL as { id?: string; email?: string } | undefined;
          return (
            String(emp._id) === auth.user.userId ||
            rtl?.id === auth.user.userId ||
            (rtl?.email && rtl.email.toLowerCase() === auth.user.email.toLowerCase())
          );
        })
        .map((emp: Record<string, unknown>) => String(emp._id));
      if (!teamIds.includes(auth.user.userId)) teamIds.push(auth.user.userId);
    }

    const whereClauses: string[] = ["deleted_at IS NULL"];
    const params: unknown[] = [];

    let scopedEmployeeId = auth.user.userId;
    if (isAdminOrHR) {
      if (requestedEmpId) {
        whereClauses.push("employee_id = ?");
        params.push(requestedEmpId);
        scopedEmployeeId = requestedEmpId;
      } else {
        scopedEmployeeId = "";
      }
    } else if (isTL) {
      if (requestedEmpId && teamIds.includes(requestedEmpId)) {
        whereClauses.push("employee_id = ?");
        params.push(requestedEmpId);
        scopedEmployeeId = requestedEmpId;
      } else {
        const placeholders = teamIds.map(() => "?").join(", ");
        whereClauses.push(`employee_id IN (${placeholders})`);
        params.push(...teamIds);
        scopedEmployeeId = auth.user.userId;
      }
    } else {
      whereClauses.push("employee_id = ?");
      params.push(auth.user.userId);
      scopedEmployeeId = auth.user.userId;
    }

    const baseWhereSql = whereClauses.join(" AND ");
    const baseParams = [...params];

    if (status && status !== "All") {
      if (status === "ActivePending") {
        whereClauses.push("status IN ('Pending', 'In Progress', 'In Review', 'On Hold')");
      } else {
        whereClauses.push("status = ?");
        params.push(status);
      }
    }
    if (category && category !== "All") {
      whereClauses.push("category = ?");
      params.push(category);
    }
    if (dateFrom) {
      whereClauses.push("submission_date >= ?");
      params.push(dateFrom);
    }
    if (dateTo) {
      whereClauses.push("submission_date <= ?");
      params.push(dateTo);
    }
    if (search) {
      whereClauses.push(
        "(task_title LIKE ? OR project_name LIKE ? OR completed_work LIKE ? OR pending_work LIKE ? OR blockers LIKE ? OR employee_name LIKE ?)",
      );
      const qLike = `%${search}%`;
      params.push(qLike, qLike, qLike, qLike, qLike, qLike);
    }

    const fullWhereSql = whereClauses.join(" AND ");
    const todayIso = new Date().toISOString().slice(0, 10);

    const selectCols = `
      id, employee_id, employee_name, designation,
      DATE_FORMAT(submission_date, '%Y-%m-%d') AS submission_date,
      project_name, task_title, category, completed_work, pending_work,
      status, priority, hours_spent, progress_percent,
      DATE_FORMAT(due_date, '%Y-%m-%d') AS due_date,
      reference_link, blockers, remarks, created_at, updated_at
    `;

    if (exportType === "csv") {
      const exportRows = await queryRows<WorkLogRow>(
        `SELECT ${selectCols} FROM developer_work_logs WHERE ${fullWhereSql} ORDER BY submission_date DESC, created_at DESC LIMIT 2000`,
        params,
      );
      const header = [
        "Submission Date",
        "Developer Name",
        "Designation",
        "Project",
        "Task Title",
        "Category",
        "Status",
        "Priority",
        "Hours Spent",
        "Progress (%)",
        "Completed Work",
        "Pending Work",
        "Blockers",
        "Due Date",
        "Reference Link",
        "Remarks",
      ];
      const csvLines = [
        header.map(escapeCsvCell).join(","),
        ...exportRows.map((r) =>
          [
            r.submission_date,
            r.employee_name,
            r.designation,
            r.project_name,
            r.task_title,
            r.category,
            r.status,
            r.priority,
            r.hours_spent,
            r.progress_percent,
            r.completed_work,
            r.pending_work || "",
            r.blockers || "",
            r.due_date || "",
            r.reference_link || "",
            r.remarks || "",
          ]
            .map(escapeCsvCell)
            .join(","),
        ),
      ];
      return new NextResponse(csvLines.join("\r\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="developer-work-logs-${todayIso}.csv"`,
        },
      });
    }

    const offset = (page - 1) * limit;

    const [countRows, rows, statRows, projects, assignedTasks] = await Promise.all([
      queryRows<{ total: number }>(
        `SELECT COUNT(*) AS total FROM developer_work_logs WHERE ${fullWhereSql}`,
        params,
      ),
      queryRows<WorkLogRow>(
        `SELECT ${selectCols} FROM developer_work_logs WHERE ${fullWhereSql} ORDER BY submission_date DESC, created_at DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset],
      ),
      queryRows<{
        totalLogs: number;
        todaySubmitted: number;
        todayHours: number;
        completedCount: number;
        inProgressCount: number;
        pendingCount: number;
        onHoldCount: number;
        totalHours: number;
      }>(
        `SELECT
          COUNT(*) AS totalLogs,
          SUM(CASE WHEN submission_date = ? THEN 1 ELSE 0 END) AS todaySubmitted,
          COALESCE(SUM(CASE WHEN submission_date = ? THEN hours_spent ELSE 0 END), 0) AS todayHours,
          SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completedCount,
          SUM(CASE WHEN status IN ('In Progress', 'In Review') THEN 1 ELSE 0 END) AS inProgressCount,
          SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pendingCount,
          SUM(CASE WHEN status = 'On Hold' THEN 1 ELSE 0 END) AS onHoldCount,
          COALESCE(SUM(hours_spent), 0) AS totalHours
        FROM developer_work_logs
        WHERE ${baseWhereSql}`,
        [todayIso, todayIso, ...baseParams],
      ),
      Project.find({ deletedAt: null })
        .select("_id name status")
        .sort({ name: 1 })
        .limit(100)
        .lean()
        .catch(() => []),
      Task.find({
        deletedAt: null,
        ...(scopedEmployeeId ? { assignedStaffIds: scopedEmployeeId } : {}),
      })
        .select("_id title description status priority progress dueDate estimatedTime actualTime employeeRemark")
        .sort({ dueDate: 1 })
        .limit(50)
        .lean()
        .catch(() => []),
    ]);

    const total = Number(countRows[0]?.total || 0);
    const st = statRows[0] || {
      totalLogs: 0,
      todaySubmitted: 0,
      todayHours: 0,
      completedCount: 0,
      inProgressCount: 0,
      pendingCount: 0,
      onHoldCount: 0,
      totalHours: 0,
    };

    const devEmployees = allEmployees
      .filter((e: Record<string, unknown>) =>
        isTL
          ? teamIds.includes(String(e._id))
          : isDeveloperDesignation(String(e.designation || "")),
      )
      .map((e: Record<string, unknown>) => ({
        _id: String(e._id),
        name: String(e.employeeName || ""),
        designation: String(e.designation || ""),
      }));

    // Fallback: if no employees explicitly match dev keywords yet, list all employees for Admin/HR dropdown
    const developerOptions =
      devEmployees.length > 0 || isTL
        ? devEmployees
        : allEmployees.map((e: Record<string, unknown>) => ({
            _id: String(e._id),
            name: String(e.employeeName || ""),
            designation: String(e.designation || ""),
          }));

    const taskList = assignedTasks.map((t: Record<string, unknown>) => ({
      ...t,
      _id: String(t._id),
      status: String(t.status || "Pending"),
    }));

    return NextResponse.json({
      items: rows.map(mapWorkLog),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      stats: {
        totalLogs: Number(st.totalLogs || 0),
        todaySubmitted: Number(st.todaySubmitted || 0),
        todayHours: Number(st.todayHours || 0),
        completedCount: Number(st.completedCount || 0),
        inProgressCount: Number(st.inProgressCount || 0),
        pendingCount: Number(st.pendingCount || 0),
        onHoldCount: Number(st.onHoldCount || 0),
        totalHours: Number(st.totalHours || 0),
        assignedTasksPending: taskList.filter((t) => t.status !== "Completed").length,
        assignedTasksCompleted: taskList.filter((t) => t.status === "Completed").length,
      },
      projects: projects.map((p: Record<string, unknown>) => ({
        _id: String(p._id),
        name: String(p.name || ""),
        status: String(p.status || ""),
      })),
      assignedTasks: taskList,
      developers: developerOptions,
      viewerScope: isAdminOrHR ? "admin" : isTL ? "tl" : "self",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth(["Admin", "HR", "TL", "Employee"]);
  if ("error" in auth) return auth.error;
  if (auth.user.chatOnly) return jsonError("Forbidden", 403);

  try {
    const parsed = createWorkLogSchema.safeParse(await request.json());
    if (!parsed.success) {
      const firstMsg = parsed.error.issues[0]?.message || "Invalid work log data";
      return jsonError(firstMsg, 400);
    }

    await ensureDeveloperSchema();

    const data = parsed.data;
    const isAdminOrHR = auth.user.role === "Admin" || auth.user.role === "HR";
    let employeeId = auth.user.userId;
    let employeeName = auth.user.name || auth.user.email;
    let designation = auth.user.designation || "Developer";

    if (isAdminOrHR && data.targetEmployeeId) {
      const emp = await Employee.findById(data.targetEmployeeId)
        .select("_id employeeName designation")
        .lean();
      if (emp) {
        employeeId = String(emp._id);
        employeeName = String(emp.employeeName || employeeName);
        designation = String(emp.designation || designation);
      }
    } else if (!auth.user.designation) {
      const emp = await Employee.findById(auth.user.userId)
        .select("employeeName designation")
        .lean();
      if (emp) {
        employeeName = String(emp.employeeName || employeeName);
        designation = String(emp.designation || designation);
      }
    }

    const id = generateId();
    const progressValue =
      data.status === "Completed" ? 100 : Math.min(100, Math.max(0, data.progressPercent));

    await executeSql(
      `INSERT INTO developer_work_logs (
        id, employee_id, employee_name, designation, submission_date,
        project_name, task_title, category, completed_work, pending_work,
        status, priority, hours_spent, progress_percent, due_date,
        reference_link, blockers, remarks, created_by, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        employeeId,
        employeeName,
        designation,
        data.submissionDate,
        data.projectName,
        data.taskTitle,
        data.category,
        data.completedWork,
        data.pendingWork || "",
        data.status,
        data.priority,
        data.hoursSpent,
        progressValue,
        data.dueDate || null,
        data.referenceLink,
        data.blockers || "",
        data.remarks || "",
        auth.user.userId,
        auth.user.userId,
      ],
    );

    const createdRows = await queryRows<WorkLogRow>(
      `SELECT
        id, employee_id, employee_name, designation,
        DATE_FORMAT(submission_date, '%Y-%m-%d') AS submission_date,
        project_name, task_title, category, completed_work, pending_work,
        status, priority, hours_spent, progress_percent,
        DATE_FORMAT(due_date, '%Y-%m-%d') AS due_date,
        reference_link, blockers, remarks, created_at, updated_at
      FROM developer_work_logs WHERE id = ? LIMIT 1`,
      [id],
    );

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "create",
      module: "task",
      entityId: id,
      details: `Developer work submitted (${data.submissionDate}): ${data.taskTitle} [${data.status}]`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(
      { item: createdRows[0] ? mapWorkLog(createdRows[0]) : null },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
