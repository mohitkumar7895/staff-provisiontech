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
  "react native",
  "next.js",
  "nextjs",
  "angular",
  "vue",
  "node",
  "php",
  "laravel",
  "wordpress",
  "shopify",
  "flutter",
  "android",
  "ios",
  "kotlin",
  "swift",
  "dart",
  "mobile app",
  "app dev",
  "application",
  "python",
  "django",
  "java",
  ".net",
  "dotnet",
  "golang",
  "ui/ux",
  "ui ux",
  "designer",
  "figma",
  "qa",
  "tester",
  "software",
  "web dev",
  "cloud",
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
