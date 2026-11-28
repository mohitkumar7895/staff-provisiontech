import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const DOMAIN_STATUSES = ["Active", "Expiring Soon", "Expired", "Transferred"] as const;

const Domain = createMysqlModel({
  name: "Domain",
  table: "domains",
  timestamps: true,
  columns: {
    clientId: { type: "string", ref: "Client", default: null },
    projectId: { type: "string", ref: "Project", default: null },
    domainName: { type: "string", required: true, trim: true },
    registrar: { type: "string", default: "", trim: true },
    purchaseDate: { type: "date", default: null },
    expiryDate: { type: "date", default: null },
    renewalReminderDate: { type: "date", default: null },
    autoNotify: { type: "boolean", default: true },
    status: { type: "string", default: "Active" },
    hostingProvider: { type: "string", default: "" },
    notes: { type: "text", default: "" },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export const DomainHistory = createMysqlModel({
  name: "DomainHistory",
  table: "domain_histories",
  timestamps: "createdOnly",
  columns: {
    domainId: { type: "string", ref: "Domain", default: null },
    action: { type: "string", required: true },
    details: { type: "text", default: "" },
    changedBy: { type: "string", default: "" },
  },
});

export default Domain;
