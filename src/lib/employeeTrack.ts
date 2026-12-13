import type { AccessRole } from "@/types/employee";

export type EmployeeTrack = "developer" | "sales" | "general";

const DEVELOPER_KEYWORDS = [
  "developer",
  "engineer",
  "programmer",
  "coder",
  "devops",
  "frontend",
  "backend",
  "full stack",
  "fullstack",
  "mern",
  "mean",
  "react",
  "node",
  "php",
  "flutter",
  "android",
  "ios",
  "python",
  "java",
  "ui/ux",
  "ui ux",
  "designer",
  "qa",
  "tester",
  "software",
  "web dev",
  "database admin",
  "system admin",
  "network",
  "helpdesk",
  "it support",
  "it manager",
  "it executive",
  "technical",
];

export function isDeveloperDesignation(designation?: string | null): boolean {
  const raw = (designation || "").trim().toLowerCase();
  if (!raw) return false;
  if (
    raw === "it" ||
    raw.startsWith("it ") ||
    raw.endsWith(" it") ||
    raw.includes("/it") ||
    raw.includes("it/")
  ) {
    return true;
  }
  return DEVELOPER_KEYWORDS.some((kw) => raw.includes(kw));
}

export function getEmployeeTrack(
  role: AccessRole | undefined,
  designation?: string | null,
): EmployeeTrack {
  if (!role || role === "Admin" || role === "HR") return "general";
  if (isDeveloperDesignation(designation)) return "developer";
  return "sales";
}
