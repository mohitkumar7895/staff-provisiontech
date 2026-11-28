import { cookies } from "next/headers";
import { DashboardShell } from "@/components/DashboardShell";
import { getCompanySettings } from "@/lib/companySettings";
import { getAuthFromCookies } from "@/lib/auth";
import type { SessionUser } from "@/lib/clientSession";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [cookieStore, branding, authPayload] = await Promise.all([
    cookies(),
    getCompanySettings(),
    getAuthFromCookies(),
  ]);
  const themeCookie = cookieStore.get("ems-theme")?.value;
  const initialTheme = themeCookie === "dark" || themeCookie === "light" ? themeCookie : "light";

  const initialUser: SessionUser | null = authPayload
    ? {
        id: authPayload.userId,
        email: authPayload.email,
        role: authPayload.role,
        name: authPayload.name,
        sessionId: authPayload.sessionId,
        chatOnly: Boolean(authPayload.chatOnly),
      }
    : null;

  return (
    <DashboardShell initialTheme={initialTheme} initialBranding={branding} initialUser={initialUser}>
      {children}
    </DashboardShell>
  );
}
