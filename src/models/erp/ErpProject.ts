import { createMysqlModel } from "@/lib/mysqlModel";
import "@/models/erp/ErpFranchise";
import "@/models/erp/ErpClient";
import type { IErpProject } from "@/types/erp";

export type IErpProjectDocument = Omit<IErpProject, "_id"> & { _id?: string };

const ErpProject = createMysqlModel<IErpProjectDocument>({
  name: "ErpProject",
  table: "erp_projects",
  timestamps: true,
  columns: {
    franchiseId: { type: "string", ref: "ErpFranchise", required: true },
    clientId: { type: "string", ref: "ErpClient", required: true },
    name: { type: "string", required: true, trim: true },
    description: { type: "text", default: "" },
    budget: { type: "number", required: true },
    status: { type: "string", default: "Pending" },
    currentProgress: { type: "number", default: 0 },
    adminApproval: { type: "boolean", default: false },
    rejectionReason: { type: "text", default: null },
  },
});

export default ErpProject;
