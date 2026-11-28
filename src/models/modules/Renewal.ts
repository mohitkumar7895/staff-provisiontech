import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const RENEWAL_STATUSES = ["Upcoming", "Due", "Paid", "Overdue", "Cancelled"] as const;

const Renewal = createMysqlModel({
  name: "Renewal",
  table: "renewals",
  timestamps: true,
  columns: {
    clientId: { type: "string", ref: "Client", default: null },
    domainId: { type: "string", ref: "Domain", default: null },
    serviceId: { type: "string", ref: "MaintenanceService", default: null },
    title: { type: "string", required: true, trim: true },
    renewalDate: { type: "date", required: true },
    amount: { type: "number", default: 0 },
    paymentStatus: { type: "string", default: "Upcoming" },
    reminderSent: { type: "boolean", default: false },
    reminderDate: { type: "date", default: null },
    notes: { type: "text", default: "" },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export const RenewalHistory = createMysqlModel({
  name: "RenewalHistory",
  table: "renewal_histories",
  timestamps: "createdOnly",
  columns: {
    renewalId: { type: "string", ref: "Renewal", default: null },
    action: { type: "string", required: true },
    details: { type: "text", default: "" },
    changedBy: { type: "string", default: "" },
  },
});

export default Renewal;
