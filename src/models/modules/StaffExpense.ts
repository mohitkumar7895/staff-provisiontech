import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const EXPENSE_CATEGORIES = ["Travel", "Food", "Fuel", "Internet", "Other"] as const;
export const EXPENSE_STATUSES = ["Pending", "Approved", "Rejected", "Paid"] as const;

const StaffExpense = createMysqlModel({
  name: "StaffExpense",
  table: "staff_expenses",
  timestamps: true,
  columns: {
    employeeId: { type: "string", ref: "Employee", required: true },
    employeeName: { type: "string", required: true },
    category: { type: "string", required: true },
    amount: { type: "number", required: true },
    expenseDate: { type: "date", default: () => new Date() },
    description: { type: "text", default: "" },
    status: { type: "string", default: "Pending" },
    attachment: { type: "json", default: null },
    approvedBy: { type: "string", default: "" },
    approvedAt: { type: "date", default: null },
    rejectionReason: { type: "text", default: "" },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export default StaffExpense;
