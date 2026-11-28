import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns } from "@/lib/modules/softDelete";

const StaffAllocation = createMysqlModel({
  name: "StaffAllocation",
  table: "staff_allocations",
  timestamps: true,
  columns: {
    employeeId: { type: "string", ref: "Employee", required: true },
    employeeName: { type: "string", required: true },
    projectId: { type: "string", ref: "Project", required: true },
    projectName: { type: "string", default: "" },
    role: { type: "string", default: "Member" },
    allocationPercent: { type: "number", default: 100 },
    startDate: { type: "date", default: () => new Date() },
    endDate: { type: "date", default: null },
    isActive: { type: "boolean", default: true },
    notes: { type: "text", default: "" },
    ...actorColumns,
  },
});

export const StaffAllocationHistory = createMysqlModel({
  name: "StaffAllocationHistory",
  table: "staff_allocation_histories",
  timestamps: "createdOnly",
  columns: {
    allocationId: { type: "string", ref: "StaffAllocation", default: null },
    employeeId: { type: "string", ref: "Employee", default: null },
    projectId: { type: "string", ref: "Project", default: null },
    action: { type: "string", required: true },
    details: { type: "text", default: "" },
    changedBy: { type: "string", default: "" },
  },
});

export default StaffAllocation;
