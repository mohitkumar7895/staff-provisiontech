import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const SERVICE_TYPES = ["Monthly Service", "One Time Service", "Maintenance Request"] as const;
export const SERVICE_STATUSES = ["Active", "Pending", "Completed", "Expired", "Cancelled"] as const;

const MaintenanceService = createMysqlModel({
  name: "MaintenanceService",
  table: "maintenance_services",
  timestamps: true,
  columns: {
    clientId: { type: "string", ref: "Client", required: true },
    projectId: { type: "string", ref: "Project", default: null },
    serviceType: { type: "string", default: "Maintenance Request" },
    title: { type: "string", required: true, trim: true },
    description: { type: "text", default: "" },
    status: { type: "string", default: "Pending" },
    startDate: { type: "date", default: null },
    expiryDate: { type: "date", default: null },
    renewalDate: { type: "date", default: null },
    assignedStaffId: { type: "string", ref: "Employee", default: null },
    assignedStaffName: { type: "string", default: "" },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export const ServiceHistory = createMysqlModel({
  name: "ServiceHistory",
  table: "service_histories",
  timestamps: "createdOnly",
  columns: {
    serviceId: { type: "string", ref: "MaintenanceService", default: null },
    action: { type: "string", required: true },
    details: { type: "text", default: "" },
    changedBy: { type: "string", default: "" },
  },
});

export default MaintenanceService;
