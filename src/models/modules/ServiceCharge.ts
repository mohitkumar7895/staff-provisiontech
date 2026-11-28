import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const CHARGE_TYPES = [
  "Activation Charge",
  "Support Charge",
  "Monthly Charge",
  "One Time Charge",
  "Custom Charge",
] as const;

const ServiceCharge = createMysqlModel({
  name: "ServiceCharge",
  table: "service_charges",
  timestamps: true,
  columns: {
    clientId: { type: "string", ref: "Client", default: null },
    projectId: { type: "string", ref: "Project", default: null },
    chargeType: { type: "string", required: true },
    description: { type: "text", default: "" },
    amount: { type: "number", required: true },
    gstPercent: { type: "number", default: 18 },
    discount: { type: "number", default: 0 },
    totalAmount: { type: "number", default: 0 },
    isRecurring: { type: "boolean", default: false },
    frequency: { type: "string", default: "One Time" },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export default ServiceCharge;
