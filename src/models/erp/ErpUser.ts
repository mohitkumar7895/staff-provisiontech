import { createMysqlModel } from "@/lib/mysqlModel";
import "@/models/erp/ErpFranchise";
import type { IErpUser } from "@/types/erp";

export type IErpUserDocument = Omit<IErpUser, "_id"> & { _id?: string };

const ErpUser = createMysqlModel<IErpUserDocument>({
  name: "ErpUser",
  table: "erp_users",
  timestamps: true,
  columns: {
    name: { type: "string", required: true, trim: true },
    email: { type: "string", required: true, trim: true, lowercase: true },
    passwordHash: { type: "string", required: true },
    role: { type: "string", required: true },
    franchiseId: { type: "string", ref: "ErpFranchise", default: null },
    isActive: { type: "boolean", default: true },
  },
});

export default ErpUser;
