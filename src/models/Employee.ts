import { createMysqlModel } from "@/lib/mysqlModel";

const Employee = createMysqlModel({
  name: "Employee",
  table: "employees",
  timestamps: true,
  columns: {
    employeeName: { type: "string", required: true, trim: true },
    mobileNumber: { type: "string", required: true, trim: true },
    alternateNumber: { type: "string", default: "", trim: true },
    email: { type: "string", required: true, trim: true, lowercase: true },
    designation: { type: "string", required: true, trim: true },
    role: { type: "string", required: true, default: "Employee" },
    accessRole: { type: "string", required: true, default: "Employee" },
    workingType: { type: "string", required: true, default: "Full Time" },
    workingMode: { type: "string", required: true, default: "Work From Home" },
    officeLocation: { type: "string", default: "", trim: true },
    dob: { type: "string", required: true, trim: true },
    maritalStatus: { type: "string", required: true, default: "Single" },
    bloodGroup: { type: "string", default: "", trim: true },
    offeredSalary: { type: "number", default: 0 },
    interviewDate: { type: "string", default: "", trim: true },
    joiningDate: { type: "string", required: true, trim: true },
    relationType: { type: "string", required: true, default: "Father" },
    relativeName: { type: "string", required: true, trim: true },
    address: { type: "json", default: () => ({ currentAddress: "", permanentAddress: "" }) },
    accountDetails: {
      type: "json",
      default: () => ({
        accountHolderName: "",
        accountNumber: "",
        ifscCode: "",
        bankName: "",
        upiId: "",
        upiHolderName: "",
      }),
    },
    reportingTL: { type: "json", default: null },
    documents: {
      type: "json",
      default: () => ({ aadharNumber: "", panNumber: "", academicDocuments: [] }),
    },
  },
});

export default Employee;
