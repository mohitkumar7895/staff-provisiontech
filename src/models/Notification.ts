import { createMysqlModel } from "@/lib/mysqlModel";

export const NOTIFICATION_TYPES = [
  "pending_payment",
  "renewal_due",
  "domain_expiry",
  "staff_allocation",
  "new_customer",
  "project_completed",
  "salary_due",
  "maintenance_request",
  "task_assigned",
  "task_completed",
  "expense_approval",
  "general",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type INotification = {
  _id: string;
  userId?: string;
  targetRole?: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  link?: string;
  entityModule?: string;
  entityId?: string;
  createdAt: string;
  updatedAt: string;
};

const Notification = createMysqlModel<INotification>({
  name: "Notification",
  table: "notifications",
  timestamps: true,
  columns: {
    userId: { type: "string", default: null },
    targetRole: { type: "string", default: "Admin" },
    title: { type: "string", required: true },
    message: { type: "text", required: true },
    type: { type: "string", default: "general" },
    read: { type: "boolean", default: false },
    link: { type: "string", default: "" },
    entityModule: { type: "string", default: "" },
    entityId: { type: "string", default: "" },
  },
});

export default Notification;
