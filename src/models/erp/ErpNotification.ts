import { createMysqlModel } from "@/lib/mysqlModel";
import "@/models/erp/ErpUser";
import type { IErpNotification } from "@/types/erp";

export type IErpNotificationDocument = Omit<IErpNotification, "_id"> & { _id?: string };

const ErpNotification = createMysqlModel<IErpNotificationDocument>({
  name: "ErpNotification",
  table: "erp_notifications",
  timestamps: true,
  columns: {
    userId: { type: "string", ref: "ErpUser", default: null },
    role: { type: "string", default: null },
    title: { type: "string", required: true },
    message: { type: "text", required: true },
    read: { type: "boolean", default: false },
    type: { type: "string", default: "info" },
  },
});

export default ErpNotification;
