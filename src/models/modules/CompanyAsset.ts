import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const ASSET_TYPES = ["Laptop", "Desktop", "Printer", "Furniture", "Vehicle", "Mobile", "AC", "Other"] as const;
export const ASSET_STATUSES = ["Available", "Assigned", "Under Repair", "Retired"] as const;

const CompanyAsset = createMysqlModel({
  name: "CompanyAsset",
  table: "company_assets",
  timestamps: true,
  columns: {
    assetType: { type: "string", required: true },
    name: { type: "string", required: true, trim: true },
    serialNumber: { type: "string", trim: true, default: "" },
    purchaseCost: { type: "number", default: 0 },
    purchaseDate: { type: "date", default: null },
    warrantyExpiry: { type: "date", default: null },
    assignedToId: { type: "string", ref: "Employee", default: null },
    assignedToName: { type: "string", default: "" },
    status: { type: "string", default: "Available" },
    location: { type: "string", default: "" },
    notes: { type: "text", default: "" },
    purchaseRequestId: { type: "string", ref: "PurchaseRequest", default: null },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export const AssetHistory = createMysqlModel({
  name: "AssetHistory",
  table: "asset_histories",
  timestamps: "createdOnly",
  columns: {
    assetId: { type: "string", ref: "CompanyAsset", default: null },
    action: { type: "string", required: true },
    details: { type: "text", default: "" },
    changedBy: { type: "string", default: "" },
  },
});

export default CompanyAsset;
