import { createMysqlModel } from "@/lib/mysqlModel";
import "@/models/erp/ErpUser";
import type { IErpAuditLog } from "@/types/erp";

export type IErpAuditLogDocument = Omit<IErpAuditLog, "_id"> & { _id?: string };

const ErpAuditLog = createMysqlModel<IErpAuditLogDocument>({
  name: "ErpAuditLog",
  table: "erp_audit_logs",
  timestamps: "createdOnly",
  columns: {
    userId: { type: "string", ref: "ErpUser", required: true },
    action: { type: "string", required: true },
    module: { type: "string", required: true },
    details: { type: "text", required: true },
    ipAddress: { type: "string", default: null },
  },
});

export default ErpAuditLog;
