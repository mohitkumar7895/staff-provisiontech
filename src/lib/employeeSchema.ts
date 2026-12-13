import { z } from "zod";
import { WORKING_MODES, WORKING_TYPES, MARITAL_STATUSES, RELATION_TYPES } from "@/types/employee";

export const employeeSchema = z.object({
  employeeName: z.string().trim().min(1, "Employee name is required"),
  mobileNumber: z.string().trim().min(1, "Mobile number is required"),
  alternateNumber: z.string().trim().optional().or(z.literal("")).default(""),
  email: z.string().trim().optional().or(z.literal("")).default(""),
  dob: z.string().trim().optional().or(z.literal("")).default(""),
  maritalStatus: z.enum(MARITAL_STATUSES).optional().default("Single"),
  bloodGroup: z.string().trim().optional().or(z.literal("")).default(""),
  offeredSalary: z.coerce.number().optional().default(0),
  interviewDate: z.string().trim().optional().or(z.literal("")).default(""),
  joiningDate: z.string().trim().optional().or(z.literal("")).default(""),
  relationType: z.enum(RELATION_TYPES).optional().default("Father"),
  relativeName: z.string().trim().optional().or(z.literal("")).default(""),
  designation: z.string().trim().optional().or(z.literal("")).default(""),
  role: z.string().trim().optional().or(z.literal("")).default("Employee"),
  accessRole: z.string().trim().optional().or(z.literal("")).default("Employee"),
  workingType: z.enum(WORKING_TYPES).optional().default("Full Time"),
  workingMode: z.enum(WORKING_MODES).optional().default("Work From Home"),
  officeLocation: z.string().trim().optional().or(z.literal("")).default(""),
  currentAddress: z.string().trim().optional().or(z.literal("")).default(""),
  permanentAddress: z.string().trim().optional().or(z.literal("")).default(""),
  accountHolderName: z.string().trim().optional().or(z.literal("")).default(""),
  accountNumber: z.string().trim().optional().or(z.literal("")).default(""),
  ifscCode: z.string().trim().toUpperCase().optional().or(z.literal("")).default(""),
  bankName: z.string().trim().optional().or(z.literal("")).default(""),
  upiId: z.string().trim().optional().or(z.literal("")).default(""),
  upiHolderName: z.string().trim().optional().or(z.literal("")).default(""),
  aadharNumber: z.string().trim().optional().or(z.literal("")).default(""),
  panNumber: z.string().trim().toUpperCase().optional().or(z.literal("")).default(""),
  reportingTLId: z.string().optional().or(z.literal("")).default(""),
  reportingTLName: z.string().optional().or(z.literal("")).default(""),
  reportingTLEmail: z.string().optional().or(z.literal("")).default(""),
});

export type EmployeeFormValues = z.infer<typeof employeeSchema>;

export const employeePublicFormSchema = z
  .object({
    employeeName: z.string().trim().min(2, "Employee name is required"),
    mobileNumber: z
      .string()
      .trim()
      .regex(/^\d{10}$/, "Enter a valid 10-digit mobile number"),
    alternateNumber: z
      .string()
      .trim()
      .refine((v) => v === "" || /^\d{10}$/.test(v), "Enter a valid 10-digit alternate number")
      .default(""),
    email: z.string().trim().email("Valid email address is required"),
    dob: z.string().trim().min(1, "Date of birth is required"),
    maritalStatus: z.enum(MARITAL_STATUSES, { message: "Marital status is required" }),
    bloodGroup: z.string().trim().min(1, "Blood group is required"),
    offeredSalary: z.coerce.number().optional().default(0),
    interviewDate: z.string().trim().min(1, "Interview date is required"),
    joiningDate: z.string().trim().min(1, "Joining date is required"),
    relationType: z.enum(RELATION_TYPES, { message: "Relation type is required" }),
    relativeName: z.string().trim().min(2, "Relative name is required"),
    designation: z.string().trim().min(2, "Designation is required"),
    role: z.string().trim().optional().default("Employee"),
    accessRole: z.string().trim().min(1, "Access role is required"),
    workingType: z.enum(WORKING_TYPES, { message: "Working type is required" }),
    workingMode: z.enum(WORKING_MODES, { message: "Working mode is required" }),
    officeLocation: z.string().trim().optional().default(""),
    currentAddress: z.string().trim().min(5, "Current address is required"),
    permanentAddress: z.string().trim().min(5, "Permanent address is required"),
    accountHolderName: z.string().trim().optional().default(""),
    accountNumber: z.string().trim().optional().default(""),
    ifscCode: z.string().trim().toUpperCase().optional().default(""),
    bankName: z.string().trim().optional().default(""),
    upiId: z.string().trim().optional().default(""),
    upiHolderName: z.string().trim().optional().default(""),
    aadharNumber: z
      .string()
      .trim()
      .refine((v) => v === "" || /^\d{12}$/.test(v), "Enter a valid 12-digit Aadhar number")
      .default(""),
    panNumber: z
      .string()
      .trim()
      .toUpperCase()
      .refine(
        (v) => v === "" || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v),
        "Enter a valid PAN number (e.g. ABCDE1234F)",
      )
      .default(""),
    reportingTLId: z.string().optional().default(""),
    reportingTLName: z.string().optional().default(""),
    reportingTLEmail: z.string().optional().default(""),
  })
  .superRefine((val, ctx) => {
    if (val.workingMode === "Office" && !val.officeLocation.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["officeLocation"],
        message: "Office name / location is required when working from office",
      });
    }
    if (!val.aadharNumber.trim() && !val.panNumber.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["aadharNumber"],
        message: "Provide at least Aadhar number or PAN number",
      });
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["panNumber"],
        message: "Provide at least Aadhar number or PAN number",
      });
    }
  });

export type EmployeePublicFormValues = z.infer<typeof employeePublicFormSchema>;
