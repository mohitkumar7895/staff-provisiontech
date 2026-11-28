import { createMysqlModel } from "@/lib/mysqlModel";

const User = createMysqlModel({
  name: "User",
  table: "users",
  timestamps: true,
  columns: {
    name: { type: "string", required: true, trim: true },
    email: { type: "string", required: true, trim: true, lowercase: true },
    passwordHash: { type: "string", required: true },
    role: { type: "string", required: true, default: "Admin" },
  },
});

export default User;
