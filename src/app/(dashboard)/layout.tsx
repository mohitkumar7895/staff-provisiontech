import { cookies } from "next/headers";
import { DashboardShell } from "@/components/DashboardShell";
import { AuthProvider } from "@/components/AuthProvider";
import { AuthGuard } from "@/components/AuthGuard";
import { getCompanySettings } from "@/lib/companySettings";
import { getAuthFromCookies } from "@/lib/auth";
import { queryRows } from "@/lib/mysql";
import type { SessionUser } from "@/lib/clientSession";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [cookieStore, authPayload] = await Promise.all([
    cookies(),
    getAuthFromCookies(),
  ]);
  const themeCookie = cookieStore.get("ems-theme")?.value;
  const initialTheme = themeCookie === "dark" || themeCookie === "light" ? themeCookie : "light";

  let resolvedDesignation = authPayload?.designation || "";
  if (authPayload && !resolvedDesignation && (authPayload.role === "Employee" || authPayload.role === "TL")) {
    try {
      const empRows = await queryRows<{ designation: string; role: string }>(
        "SELECT designation, role FROM employees WHERE id = ? OR LOWER(email) = LOWER(?) LIMIT 1",
        [authPayload.userId, authPayload.email],
      );
      if (empRows[0]) {
        resolvedDesignation = String(empRows[0].designation || empRows[0].role || "");
      }
    } catch {
      // ignore lookup failure
    }
  }

  const initialUser: SessionUser | null = authPayload
    ? {
        id: authPayload.userId,
        email: authPayload.email,
        role: authPayload.role,
        name: authPayload.name,
        designation: resolvedDesignation,
        sessionId: authPayload.sessionId,
        chatOnly: Boolean(authPayload.chatOnly),
      }
    : null;

  // Chat-only users receive ONLY the isolated standalone chat app — zero ERP sidebar or panel branding.
  if (initialUser?.chatOnly) {
    return (
      <AuthProvider initialUser={initialUser}>
        <AuthGuard>
          <div className="min-h-dvh bg-slate-100 dark:bg-slate-950">{children}</div>
        </AuthGuard>
      </AuthProvider>
    );
  }

  const branding = await getCompanySettings();

  return (
    <DashboardShell initialTheme={initialTheme} initialBranding={branding} initialUser={initialUser}>
      {children}
    </DashboardShell>
  );
}
