import { cookies } from "next/headers";
import { DashboardShell } from "@/components/DashboardShell";
import { AuthProvider } from "@/components/AuthProvider";
import { AuthGuard } from "@/components/AuthGuard";
import { getCompanySettings } from "@/lib/companySettings";
import { getAuthFromCookies } from "@/lib/auth";
import type { SessionUser } from "@/lib/clientSession";

export const dynamic = "force-dynamic";

export default async function ChatLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [cookieStore, authPayload] = await Promise.all([
    cookies(),
    getAuthFromCookies(),
  ]);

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

  // Standalone Pure Chat mode for chatOnly users and invite-link reconnects:
  // Never renders AppShell, AppSidebar, or mobile menu button.
  if (!initialUser || initialUser.chatOnly) {
    return (
      <AuthProvider initialUser={initialUser}>
        <AuthGuard>
          <div className="min-h-dvh bg-slate-100 dark:bg-slate-950">{children}</div>
        </AuthGuard>
      </AuthProvider>
    );
  }

  const themeCookie = cookieStore.get("ems-theme")?.value;
  const initialTheme = themeCookie === "dark" || themeCookie === "light" ? themeCookie : "light";
  const branding = await getCompanySettings();

  return (
    <DashboardShell initialTheme={initialTheme} initialBranding={branding} initialUser={initialUser}>
      {children}
    </DashboardShell>
  );
}
