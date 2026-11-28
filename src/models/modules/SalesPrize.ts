import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const PRIZE_METRICS = [
  "customers",
  "leads",
  "converted_leads",
  "sales_value",
  "payments_received",
] as const;

export type PrizeMetric = (typeof PRIZE_METRICS)[number];

export const PRIZE_PERIODS = ["all_time", "monthly"] as const;
export type PrizePeriod = (typeof PRIZE_PERIODS)[number];

export const PRIZE_METRIC_LABELS: Record<PrizeMetric, string> = {
  customers: "Customers closed",
  leads: "Leads created",
  converted_leads: "Leads converted",
  sales_value: "Total sales value (₹)",
  payments_received: "Payment received (₹)",
};

const SalesPrize = createMysqlModel({
  name: "SalesPrize",
  table: "sales_prizes",
  timestamps: true,
  columns: {
    title: { type: "string", required: true, trim: true },
    description: { type: "text", default: "", trim: true },
    reward: { type: "string", required: true, trim: true },
    metric: { type: "string", required: true },
    targetValue: { type: "number", required: true },
    period: { type: "string", default: "all_time" },
    sortOrder: { type: "number", default: 0 },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export default SalesPrize;
