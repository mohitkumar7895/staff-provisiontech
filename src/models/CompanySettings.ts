import { createMysqlModel } from "@/lib/mysqlModel";

const CompanySettings = createMysqlModel({
  name: "CompanySettings",
  table: "company_settings",
  timestamps: true,
  columns: {
    companyName: { type: "string", default: "" },
    companyEmail: { type: "string", default: "" },
    companyMobile: { type: "string", default: "" },
    companyWebsite: { type: "string", default: "" },
    companyAddress: { type: "text", default: "" },
    companyLogo: { type: "json", default: () => ({ url: "", fileName: "" }) },
    directorSignature: { type: "json", default: () => ({ url: "", fileName: "" }) },
    seniorHrSignature: { type: "json", default: () => ({ url: "", fileName: "" }) },
  },
});

export default CompanySettings;
