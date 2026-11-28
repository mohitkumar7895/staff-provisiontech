import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const MILESTONE_STATUSES = ["Pending", "In Progress", "Completed", "Overdue"] as const;

const ProjectMilestone = createMysqlModel({
  name: "ProjectMilestone",
  table: "project_milestones",
  timestamps: true,
  columns: {
    projectId: { type: "string", ref: "Project", required: true },
    title: { type: "string", required: true, trim: true },
    description: { type: "text", default: "" },
    deadline: { type: "date", required: true },
    progress: { type: "number", default: 0 },
    status: { type: "string", default: "Pending" },
    completedAt: { type: "date", default: null },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export const MilestoneHistory = createMysqlModel({
  name: "MilestoneHistory",
  table: "milestone_histories",
  timestamps: "createdOnly",
  columns: {
    milestoneId: { type: "string", ref: "ProjectMilestone", default: null },
    action: { type: "string", required: true },
    progress: { type: "number", default: 0 },
    details: { type: "text", default: "" },
    changedBy: { type: "string", default: "" },
  },
});

export default ProjectMilestone;
