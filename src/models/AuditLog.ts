import { createMysqlModel } from "@/lib/mysqlModel";
import type { AuditAction, ModuleName } from "@/types/modules/common";

export type IAuditLog = {
  _id: string;
  userId: string;
  userEmail?: string;
  action: AuditAction;
  module: ModuleName;
  entityId?: string;
  details: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
};

const AuditLog = createMysqlModel<IAuditLog>({
  name: "AuditLog",
  table: "audit_logs",
  timestamps: "createdOnly",
  columns: {
    userId: { type: "string", required: true },
    userEmail: { type: "string", default: "" },
    action: { type: "string", required: true },
    module: { type: "string", required: true },
    entityId: { type: "string", default: null },
    details: { type: "text", required: true },
    metadata: { type: "json", default: () => ({}) },
    ipAddress: { type: "string", default: "unknown" },
  },
});

export default AuditLog;
