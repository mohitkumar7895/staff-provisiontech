import { createMysqlModel } from "@/lib/mysqlModel";

const SavedOtherDocument = createMysqlModel({
  name: "SavedOtherDocument",
  table: "saved_other_documents",
  timestamps: true,
  columns: {
    refNo: { type: "string", default: "" },
    title: { type: "string", default: "" },
    issuedToName: { type: "string", default: "" },
    issuedToEmail: { type: "string", default: "" },
    content: { type: "text", default: "" },
    letterheadImage: { type: "text", default: "" },
    pdfBuffer: { type: "buffer", default: null },
  },
});

export default SavedOtherDocument;
