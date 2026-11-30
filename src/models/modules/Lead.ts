import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const LEAD_STATUSES = [
  "Draft",
  "New",
  "Pending",
  "In Review",
  "Approved",
  "Rejected",
  "Allocated",
  "In Progress",
  "On Hold",
  "Completed",
  "Cancelled",
  "Closed",
  "Archived",
] as const;
export const LEAD_SOURCES = [
  "Website",
  "Referral",
  "Social Media",
  "Cold Call",
  "Email",
  "Walk-in",
  "Other",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];
export type LeadSource = (typeof LEAD_SOURCES)[number];

const Lead = createMysqlModel({
  name: "Lead",
  table: "leads",
  timestamps: true,
  columns: {
    name: { type: "string", required: true, trim: true },
    email: { type: "string", trim: true, lowercase: true, default: "" },
    phone: { type: "string", required: true, trim: true },
    company: { type: "string", trim: true, default: "" },
    source: { type: "string", default: "Other" },
    status: { type: "string", default: "New" },
    assignedTo: { type: "string", default: "" },
    assignedToName: { type: "string", default: "" },
    notes: { type: "text", default: "" },
    domainName: { type: "string", trim: true, default: "" },
    domainStatus: { type: "string", trim: true, default: "" },
    websitePlan: { type: "string", trim: true, default: "" },
    workingDetails: { type: "string", trim: true, default: "" },
    expectedValue: { type: "number", default: 0 },
    totalAmount: { type: "number", default: 0 },
    receivedAmount: { type: "number", default: 0 },
    dueAmount: { type: "number", default: 0 },
    nextFollowUpDate: { type: "date", default: null },
    convertedClientId: { type: "string", ref: "Client", default: null },
    convertedAt: { type: "date", default: null },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export const LeadFollowUp = createMysqlModel({
  name: "LeadFollowUp",
  table: "lead_follow_ups",
  timestamps: true,
  columns: {
    leadId: { type: "string", ref: "Lead", required: true },
    note: { type: "text", required: true },
    followUpDate: { type: "date", default: () => new Date() },
    status: { type: "string", default: "New" },
    createdBy: { type: "string", default: "" },
    createdByName: { type: "string", default: "" },
  },
});

export default Lead;
