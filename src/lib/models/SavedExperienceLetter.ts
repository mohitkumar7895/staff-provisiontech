import { createMysqlModel } from "@/lib/mysqlModel";

const SavedExperienceLetter = createMysqlModel({
  name: "SavedExperienceLetter",
  table: "saved_experience_letters",
  timestamps: true,
  columns: {
    refNo: { type: "string", default: "" },
    employeeName: { type: "string", default: "" },
    companyName: { type: "string", default: "" },
    role: { type: "string", default: "" },
    joiningDate: { type: "string", default: "" },
    endingDate: { type: "string", default: "" },
    performance: { type: "text", default: "" },
    remarks: { type: "text", default: "" },
    template: { type: "string", default: "professional" },
    logo: { type: "text", default: "" },
    signature: { type: "text", default: "" },
    email: { type: "string", default: "" },
    pdfBuffer: { type: "buffer", default: null },
  },
});

export default SavedExperienceLetter;
