import { createMysqlModel } from "@/lib/mysqlModel";

const JobRole = createMysqlModel({
  name: "JobRole",
  table: "job_roles",
  timestamps: true,
  columns: {
    name: { type: "string", required: true, trim: true },
    description: { type: "text", trim: true, default: "" },
    order: { type: "number", default: 0 },
  },
});

export default JobRole;
