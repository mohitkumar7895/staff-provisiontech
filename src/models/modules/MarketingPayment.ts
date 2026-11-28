import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const PAYMENT_TYPES = ["One Time", "Advance", "Partial", "Remaining"] as const;
export const PAYMENT_STATUSES = ["Pending", "Partial", "Paid", "Overdue", "Cancelled"] as const;

const MarketingPayment = createMysqlModel({
  name: "MarketingPayment",
  table: "marketing_payments",
  timestamps: true,
  columns: {
    clientId: { type: "string", ref: "Client", required: true },
    projectId: { type: "string", ref: "Project", default: null },
    invoiceNumber: { type: "string", trim: true, default: "" },
    paymentType: { type: "string", default: "One Time" },
    totalAmount: { type: "number", required: true },
    paidAmount: { type: "number", default: 0 },
    dueAmount: { type: "number", default: 0 },
    gstPercent: { type: "number", default: 18 },
    discount: { type: "number", default: 0 },
    status: { type: "string", default: "Pending" },
    dueDate: { type: "date", default: null },
    receiptUrl: { type: "string", default: "" },
    notes: { type: "text", default: "" },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export const PaymentHistory = createMysqlModel({
  name: "PaymentHistory",
  table: "payment_histories",
  timestamps: "createdOnly",
  columns: {
    paymentId: { type: "string", ref: "MarketingPayment", default: null },
    amount: { type: "number", required: true },
    paymentMode: { type: "string", default: "Bank Transfer" },
    transactionRef: { type: "string", default: "" },
    paidAt: { type: "date", default: () => new Date() },
    receiptUrl: { type: "string", default: "" },
    notes: { type: "text", default: "" },
    recordedBy: { type: "string", default: "" },
  },
});

export default MarketingPayment;
