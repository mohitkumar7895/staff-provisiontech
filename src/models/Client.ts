import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";
import type { IClient } from "@/types/client";

export type IClientDocument = Omit<IClient, "_id"> & { _id?: string };

const Client = createMysqlModel<IClientDocument>({
  name: "Client",
  table: "clients",
  timestamps: true,
  columns: {
    name: { type: "string", required: true, trim: true },
    mobileNumber: { type: "string", required: true, trim: true },
    email: { type: "string", trim: true, default: "" },
    address: { type: "text", trim: true, default: "" },
    city: { type: "string", trim: true, default: "" },
    state: { type: "string", trim: true, default: "" },
    domainDetails: { type: "json", default: () => ({}) },
    status: { type: "string", default: "Pending" },
    leadId: { type: "string", ref: "Lead", default: null },
    assignedStaffId: { type: "string", ref: "Employee", default: null },
    assignedStaffName: { type: "string", trim: true, default: "" },
    customerNotes: { type: "text", trim: true, default: "" },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export default Client;
