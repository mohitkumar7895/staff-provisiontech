import { createMysqlModel } from "@/lib/mysqlModel";
import type { IErpFranchise } from "@/types/erp";

export type IErpFranchiseDocument = Omit<IErpFranchise, "_id"> & { _id?: string };

const ErpFranchise = createMysqlModel<IErpFranchiseDocument>({
  name: "ErpFranchise",
  table: "erp_franchises",
  timestamps: true,
  columns: {
    ownerName: { type: "string", required: true, trim: true },
    email: { type: "string", required: true, trim: true, lowercase: true },
    phone: { type: "string", required: true, trim: true },
    businessName: { type: "string", required: true, trim: true },
    location: { type: "string", required: true },
    status: { type: "string", default: "Active" },
    commissionPercentage: { type: "number", default: 10 },
  },
});

export default ErpFranchise;
