import { createMysqlModel } from "@/lib/mysqlModel";

const Employee = createMysqlModel({
  name: "Employee",
  table: "employees",
  timestamps: true,
  columns: {
    employeeName: { type: "string", required: true, trim: true },
    mobileNumber: { type: "string", required: true, trim: true },
    alternateNumber: { type: "string", default: "", trim: true },
    email: { type: "string", default: "", trim: true, lowercase: true },
    designation: { type: "string", default: "Employee", trim: true },
    role: { type: "string", default: "Employee" },
    accessRole: { type: "string", default: "Employee" },
    workingType: { type: "string", default: "Full Time" },
    workingMode: { type: "string", default: "Work From Home" },
    officeLocation: { type: "string", default: "", trim: true },
    dob: { type: "string", default: "", trim: true },
    maritalStatus: { type: "string", default: "Single" },
    bloodGroup: { type: "string", default: "", trim: true },
    offeredSalary: { type: "number", default: 0 },
    interviewDate: { type: "string", default: "", trim: true },
    joiningDate: { type: "string", default: "", trim: true },
    relationType: { type: "string", default: "Father" },
    relativeName: { type: "string", default: "", trim: true },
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
