import { createMysqlModel } from "@/lib/mysqlModel";
import "@/models/erp/ErpFranchise";
import type { IErpClient } from "@/types/erp";

export type IErpClientDocument = Omit<IErpClient, "_id"> & { _id?: string };

const ErpClient = createMysqlModel<IErpClientDocument>({
  name: "ErpClient",
  table: "erp_clients",
  timestamps: true,
  columns: {
    franchiseId: { type: "string", ref: "ErpFranchise", required: true },
    name: { type: "string", required: true, trim: true },
    email: { type: "string", required: true, trim: true, lowercase: true },
    phone: { type: "string", required: true, trim: true },
    address: { type: "text", trim: true, default: "" },
  },
});

export default ErpClient;
