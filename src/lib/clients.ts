import { z } from "zod";

export const CLIENT_STATUSES = [
  "Work in Progress",
  "Pending",
  "Completed (Live)",
  "Expired / Not Working",
] as const;

export const clientPayloadSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  mobileNumber: z.string().trim().min(1, "Mobile number is required"),
  email: z.string().trim().optional().or(z.literal("")).nullable(),
  address: z.string().trim().optional().or(z.literal("")).nullable(),
  city: z.string().trim().optional().or(z.literal("")).nullable(),
  state: z.string().trim().optional().or(z.literal("")).nullable(),
  status: z.enum(CLIENT_STATUSES).default("Pending"),
  companyName: z.string().trim().optional().or(z.literal("")).nullable(),
  domainName: z.string().trim().optional().or(z.literal("")).nullable(),
  domainStatus: z.string().trim().optional().or(z.literal("")).nullable(),
  websitePlan: z.string().trim().optional().or(z.literal("")).nullable(),
  working: z.string().trim().optional().or(z.literal("")).nullable(),
  totalAmount: z.coerce.number().optional(),
  receivedAmount: z.coerce.number().optional(),
  dueAmount: z.coerce.number().optional(),
  customerNotes: z.string().trim().optional().or(z.literal("")).nullable(),
  assignedStaffId: z.string().trim().optional().or(z.literal("")).nullable(),
  assignedStaffName: z.string().trim().optional().or(z.literal("")).nullable(),
});

export function mapClientPayload(data: z.infer<typeof clientPayloadSchema>) {
  const {
    companyName,
    domainName,
    domainStatus,
    websitePlan,
    working,
    totalAmount,
    receivedAmount,
    dueAmount,
    ...rest
  } = data;

  const totalAmt = Number(totalAmount || 0);
  const recAmt = Number(receivedAmount || 0);
  const dueAmt =
    dueAmount !== undefined ? Math.max(0, Number(dueAmount)) : Math.max(0, totalAmt - recAmt);

  const domainDetails: Record<string, string | number> = {};
  if (companyName) domainDetails.businessName = companyName;
  if (domainName) domainDetails.domainName = domainName;
  if (domainStatus) domainDetails.domainStatus = domainStatus;
  if (websitePlan) domainDetails.websitePlan = websitePlan;
  if (working) domainDetails.working = working;
  if (totalAmt > 0 || recAmt > 0 || dueAmt > 0) {
    domainDetails.totalAmount = totalAmt;
    domainDetails.receivedAmount = recAmt;
    domainDetails.dueAmount = dueAmt;
  }

  return {
    ...rest,
    email: rest.email || "",
    address: rest.address || "",
    city: rest.city || "",
    state: rest.state || "",
    customerNotes: rest.customerNotes || "",
    assignedStaffId: rest.assignedStaffId || null,
    assignedStaffName: rest.assignedStaffName || "",
    domainDetails,
  };
}

type DomainObj = {
  businessName?: string;
  domainName?: string;
  domainStatus?: string;
  websitePlan?: string;
  working?: string;
  totalAmount?: number;
  receivedAmount?: number;
  dueAmount?: number;
};

export function mapClientListItem(doc: Record<string, unknown>) {
  const domain = (doc.domainDetails || {}) as DomainObj;
  const totalAmount = Number(domain.totalAmount || 0);
  const receivedAmount = Number(domain.receivedAmount || 0);
  const dueAmount = Number(
    domain.dueAmount !== undefined ? domain.dueAmount : Math.max(0, totalAmount - receivedAmount),
  );
  return {
    _id: String(doc._id),
    name: doc.name,
    mobileNumber: doc.mobileNumber,
    email: doc.email || "",
    city: doc.city || "",
    state: doc.state || "",
    address: doc.address || "",
    status: doc.status,
    companyName: domain.businessName || "",
    domainName: domain.domainName || "",
    domainStatus: domain.domainStatus || "",
    websitePlan: domain.websitePlan || "",
    working: domain.working || "",
    totalAmount,
    receivedAmount,
    dueAmount,
    customerNotes: doc.customerNotes || "",
    assignedStaffId: doc.assignedStaffId ? String(doc.assignedStaffId) : "",
    assignedStaffName: doc.assignedStaffName || "",
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function mapClientDetail(doc: Record<string, unknown>) {
  const domain = (doc.domainDetails || {}) as DomainObj;
  return {
    ...mapClientListItem(doc),
    assignedStaffId: doc.assignedStaffId ? String(doc.assignedStaffId) : "",
    domainDetails: doc.domainDetails,
    companyName: domain.businessName || "",
  };
}
