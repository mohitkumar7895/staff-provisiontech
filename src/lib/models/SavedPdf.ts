import { createMysqlModel } from "@/lib/mysqlModel";

const SavedPdf = createMysqlModel({
  name: "SavedPdf",
  table: "saved_pdfs",
  timestamps: true,
  columns: {
    title: { type: "string", required: true },
    documentKind: { type: "string", default: "offer" },
    form: { type: "json", required: true },
    offsetX: { type: "number", default: 0 },
    offsetY: { type: "number", default: 0 },
    pdfBuffer: { type: "buffer", required: true },
    notifyEmail: { type: "string", default: "" },
    lastMailTo: { type: "string", default: "" },
    mailSentAt: { type: "date", default: null },
    mailError: { type: "text", default: "" },
  },
});

export default SavedPdf;
