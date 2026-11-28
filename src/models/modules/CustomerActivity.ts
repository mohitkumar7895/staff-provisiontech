import { createMysqlModel } from "@/lib/mysqlModel";

export const CustomerActivity = createMysqlModel({
  name: "CustomerActivity",
  table: "customer_activities",
  timestamps: "createdOnly",
  columns: {
    clientId: { type: "string", ref: "Client", required: true },
    action: { type: "string", required: true },
    details: { type: "text", default: "" },
    module: { type: "string", default: "customer" },
    entityId: { type: "string", default: "" },
    changedBy: { type: "string", default: "" },
    changedByName: { type: "string", default: "" },
  },
});

export const CustomerNote = createMysqlModel({
  name: "CustomerNote",
  table: "customer_notes",
  timestamps: true,
  columns: {
    clientId: { type: "string", ref: "Client", required: true },
    note: { type: "text", required: true },
    createdBy: { type: "string", default: "" },
    createdByName: { type: "string", default: "" },
  },
});
