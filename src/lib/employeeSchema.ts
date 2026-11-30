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
