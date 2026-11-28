import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

const SalaryCalculation = createMysqlModel({
  name: "SalaryCalculation",
  table: "salary_calculations",
  timestamps: true,
  columns: {
    employeeId: { type: "string", ref: "Employee", default: null },
    employeeName: { type: "string", required: true, trim: true },
    monthLabel: { type: "string", required: true, trim: true },
    monthlySalary: { type: "number", default: 0 },
    monthDays: { type: "number", default: 30 },
    unpaidLeaves: { type: "number", default: 0 },
    bonusAmount: { type: "number", default: 0 },
    bonusDays: { type: "number", default: 0 },
    deductionAmount: { type: "number", default: 0 },
    deductionDays: { type: "number", default: 0 },
    perDaySalary: { type: "number", default: 0 },
    payableDays: { type: "number", default: 0 },
    earnedSalary: { type: "number", default: 0 },
    bonusFromDays: { type: "number", default: 0 },
    totalBonus: { type: "number", default: 0 },
    deductionFromDays: { type: "number", default: 0 },
    totalDeductions: { type: "number", default: 0 },
    netSalary: { type: "number", default: 0 },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export default SalaryCalculation;
