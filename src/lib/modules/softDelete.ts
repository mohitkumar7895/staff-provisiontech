import type { ColumnDef } from "@/lib/mysqlModel";

export const softDeleteColumns: Record<string, ColumnDef> = {
  deletedAt: { type: "date", default: null },
  deletedBy: { type: "string", default: null },
  isActive: { type: "boolean", default: true },
};

export const actorColumns: Record<string, ColumnDef> = {
  createdBy: { type: "string", default: "" },
  updatedBy: { type: "string", default: "" },
};

// Backwards-compatible aliases
export const softDeleteFields = softDeleteColumns;
export const actorFields = actorColumns;
