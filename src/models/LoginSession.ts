import { createMysqlModel } from "@/lib/mysqlModel";

const LoginSession = createMysqlModel({
  name: "LoginSession",
  table: "login_sessions",
  timestamps: true,
  columns: {
    userId: { type: "string", required: true },
    name: { type: "string", default: "" },
    email: { type: "string", default: "" },
    mobileNumber: { type: "string", default: "" },
    role: { type: "string", required: true },
    loginAt: { type: "date", required: true, default: () => new Date() },
    logoutAt: { type: "date", default: null },
    lastSeenAt: { type: "date", required: true, default: () => new Date() },
    durationSeconds: { type: "number", default: 0 },
    ipAddress: { type: "string", default: "" },
    userAgent: { type: "text", default: "" },
    active: { type: "boolean", default: true },
  },
});

export default LoginSession;
