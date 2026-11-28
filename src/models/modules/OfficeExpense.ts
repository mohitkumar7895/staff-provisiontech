import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const OFFICE_EXPENSE_CATEGORIES = [
  "Rent",
  "Electricity",
  "Internet",
  "Stationery",
  "Office Supplies",
  "Miscellaneous",
] as const;

const OfficeExpense = createMysqlModel({
  name: "OfficeExpense",
  table: "office_expenses",
  timestamps: true,
  columns: {
    category: { type: "string", required: true },
    title: { type: "string", required: true, trim: true },
    amount: { type: "number", required: true },
    expenseDate: { type: "date", default: () => new Date() },
    vendor: { type: "string", default: "" },
    description: { type: "text", default: "" },
    receiptUrl: { type: "string", default: "" },
    month: { type: "number", default: null },
    year: { type: "number", default: null },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export default OfficeExpense;
