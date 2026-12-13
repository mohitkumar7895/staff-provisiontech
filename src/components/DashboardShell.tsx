"use client";

import { memo, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { AuthGuard } from "@/components/AuthGuard";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import type { CompanyBranding } from "@/lib/companySettings";
import type { SessionUser } from "@/lib/clientSession";

type Theme = "light" | "dark";

let brandingCache: CompanyBranding | null = null;

export function setBrandingCache(branding: CompanyBranding) {
  brandingCache = branding;
}

function DashboardShellInner({
  children,
  initialTheme,
  initialBranding,
}: {
  children: React.ReactNode;
  initialTheme: Theme;
  initialBranding: CompanyBranding;
}) {
  const { user } = useAuth();
  const [branding, setBranding] = useState<CompanyBranding>(() => brandingCache ?? initialBranding);

  useEffect(() => {
    brandingCache = initialBranding;
    setBranding(initialBranding);
  }, [initialBranding]);

  if (user?.chatOnly) {
    return (
      <AuthGuard>
        <div className="min-h-dvh bg-slate-100 dark:bg-slate-950">{children}</div>
      </AuthGuard>
    );
  }

  return (
    <AppShell
      initialTheme={initialTheme}
      userRole={user?.role}
      userDesignation={user?.designation}
      chatOnly={user?.chatOnly}
      companyName={branding.companyName}
      companyLogo={branding.companyLogo}
    >
      <AuthGuard>{children}</AuthGuard>
    </AppShell>
  );
}

const MemoDashboardShellInner = memo(DashboardShellInner);

export const DashboardShell = memo(function DashboardShell({
  children,
  initialTheme,
  initialBranding,
  initialUser,
}: {
  children: React.ReactNode;
  initialTheme: Theme;
  initialBranding: CompanyBranding;
  initialUser?: SessionUser | null;
}) {
  return (
    <AuthProvider initialUser={initialUser}>
      <MemoDashboardShellInner initialTheme={initialTheme} initialBranding={initialBranding}>
        {children}
      </MemoDashboardShellInner>
    </AuthProvider>
  );
});
