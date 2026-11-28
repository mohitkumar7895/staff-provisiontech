import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const PROJECT_STATUSES = [
  "Draft",
  "Pending Allocation",
  "Staff Assigned",
  "In Progress",
  "On Hold",
  "Completed",
  "Cancelled",
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

const Project = createMysqlModel({
  name: "Project",
  table: "projects",
  timestamps: true,
  columns: {
    name: { type: "string", required: true, trim: true },
    description: { type: "text", default: "" },
    clientId: { type: "string", ref: "Client", required: true },
    leadId: { type: "string", ref: "Lead", default: null },
    budget: { type: "number", default: 0 },
    status: { type: "string", default: "Draft" },
    startDate: { type: "date", default: null },
    endDate: { type: "date", default: null },
    completionPercent: { type: "number", default: 0 },
    assignedStaffIds: { type: "jsonArray", default: () => [] },
    projectManagerId: { type: "string", default: "" },
    projectManagerName: { type: "string", default: "" },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export default Project;
