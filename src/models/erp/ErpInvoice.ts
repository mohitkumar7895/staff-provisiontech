import { createMysqlModel } from "@/lib/mysqlModel";
import "@/models/erp/ErpFranchise";
import "@/models/erp/ErpClient";
import "@/models/erp/ErpProject";
import type { IErpInvoice } from "@/types/erp";

export type IErpInvoiceDocument = Omit<IErpInvoice, "_id"> & { _id?: string };

const ErpInvoice = createMysqlModel<IErpInvoiceDocument>({
  name: "ErpInvoice",
  table: "erp_invoices",
  timestamps: true,
  columns: {
    projectId: { type: "string", ref: "ErpProject", required: true },
    clientId: { type: "string", ref: "ErpClient", required: true },
    franchiseId: { type: "string", ref: "ErpFranchise", required: true },
    invoiceNumber: { type: "string", required: true },
    amount: { type: "number", required: true },
    tax: { type: "number", default: 0 },
    total: { type: "number", required: true },
    dueDate: { type: "date", required: true },
    status: { type: "string", default: "Draft" },
    isLocked: { type: "boolean", default: false },
  },
});

export default ErpInvoice;
