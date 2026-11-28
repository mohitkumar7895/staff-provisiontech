import { createMysqlModel } from "@/lib/mysqlModel";
import "@/models/erp/ErpFranchise";
import "@/models/erp/ErpProject";
import "@/models/erp/ErpInvoice";
import "@/models/erp/ErpUser";
import type { IErpPayment } from "@/types/erp";

export type IErpPaymentDocument = Omit<IErpPayment, "_id"> & { _id?: string };

const ErpPayment = createMysqlModel<IErpPaymentDocument>({
  name: "ErpPayment",
  table: "erp_payments",
  timestamps: true,
  columns: {
    projectId: { type: "string", ref: "ErpProject", required: true },
    franchiseId: { type: "string", ref: "ErpFranchise", required: true },
    invoiceId: { type: "string", ref: "ErpInvoice", default: null },
    amount: { type: "number", required: true },
    paymentMode: { type: "string", required: true },
    transactionId: { type: "string", required: true },
    proofUrl: { type: "string", default: null },
    status: { type: "string", default: "Pending" },
    adminRemarks: { type: "text", default: null },
    verifiedAt: { type: "date", default: null },
    verifiedBy: { type: "string", ref: "ErpUser", default: null },
  },
});

export default ErpPayment;
