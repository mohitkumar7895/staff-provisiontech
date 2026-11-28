import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const TASK_PRIORITIES = ["Low", "Medium", "High", "Urgent"] as const;
export const TASK_STATUSES = ["Pending", "In Progress", "Completed", "Overdue", "Cancelled"] as const;

const Task = createMysqlModel({
  name: "Task",
  table: "tasks",
  timestamps: true,
  columns: {
    title: { type: "string", required: true, trim: true },
    description: { type: "text", default: "" },
    priority: { type: "string", default: "Medium" },
    status: { type: "string", default: "Pending" },
    startDate: { type: "date", default: null },
    dueDate: { type: "date", default: null },
    progress: { type: "number", default: 0 },
    employeeRemark: { type: "text", default: "" },
    estimatedTime: { type: "string", default: "" },
    actualTime: { type: "string", default: "" },
    assignedStaffIds: { type: "jsonArray", default: () => [] },
    assignedStaffNames: { type: "jsonArray", default: () => [] },
    projectId: { type: "string", ref: "Project", default: null },
    attachments: { type: "jsonArray", default: () => [] },
    completedAt: { type: "date", default: null },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export const TaskComment = createMysqlModel({
  name: "TaskComment",
  table: "task_comments",
  timestamps: true,
  columns: {
    taskId: { type: "string", ref: "Task", required: true },
    comment: { type: "text", required: true },
    authorId: { type: "string", default: "" },
    authorName: { type: "string", default: "" },
  },
});

export const TaskHistory = createMysqlModel({
  name: "TaskHistory",
  table: "task_histories",
  timestamps: "createdOnly",
  columns: {
    taskId: { type: "string", ref: "Task", default: null },
    action: { type: "string", required: true },
    details: { type: "text", default: "" },
    changedBy: { type: "string", default: "" },
  },
});

export default Task;
