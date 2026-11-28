import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const PURCHASE_STATUSES = ["Pending", "Approved", "Rejected", "Ordered", "Received"] as const;

const PurchaseRequest = createMysqlModel({
  name: "PurchaseRequest",
  table: "purchase_requests",
  timestamps: true,
  columns: {
    title: { type: "string", required: true, trim: true },
    vendor: { type: "string", required: true, trim: true },
    assetType: { type: "string", default: "Other" },
    quantity: { type: "number", default: 1 },
    unitCost: { type: "number", required: true },
    totalCost: { type: "number", default: 0 },
    status: { type: "string", default: "Pending" },
    invoiceUrl: { type: "string", default: "" },
    notes: { type: "text", default: "" },
    approvedBy: { type: "string", default: "" },
    approvedAt: { type: "date", default: null },
    assetCreated: { type: "boolean", default: false },
    assetId: { type: "string", ref: "CompanyAsset", default: null },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export default PurchaseRequest;
