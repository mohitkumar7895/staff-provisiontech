import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const SALARY_STATUSES = ["Draft", "Processed", "Paid", "Cancelled"] as const;

const SalaryRecord = createMysqlModel({
  name: "SalaryRecord",
  table: "salary_records",
  timestamps: true,
  columns: {
    employeeId: { type: "string", ref: "Employee", required: true },
    employeeName: { type: "string", required: true },
    month: { type: "number", required: true },
    year: { type: "number", required: true },
    baseSalary: { type: "number", default: 0 },
    bonus: { type: "number", default: 0 },
    incentive: { type: "number", default: 0 },
    deduction: { type: "number", default: 0 },
    advanceSalary: { type: "number", default: 0 },
    netSalary: { type: "number", default: 0 },
    status: { type: "string", default: "Draft" },
    paymentDate: { type: "date", default: null },
    slipUrl: { type: "string", default: "" },
    notes: { type: "text", default: "" },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export default SalaryRecord;
