import { createMysqlModel } from "@/lib/mysqlModel";

const Department = createMysqlModel({
  name: "Department",
  table: "departments",
  timestamps: true,
  columns: {
    name: { type: "string", required: true, trim: true },
    order: { type: "number", default: 0 },
    roles: { type: "jsonArray", default: () => [] },
  },
});

export default Department;
