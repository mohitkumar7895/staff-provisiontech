"use client";

import { memo, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { defaultRouteForRole, isPathAllowedForRole } from "@/lib/navigation";
import { seedSessionCache } from "@/lib/clientSession";

const DEVICE_TOKEN_KEY = "staffchat_device_token";

function ContentSpinner() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div
        className="size-8 animate-spin rounded-full border-2 border-cyan-600 border-t-transparent"
        aria-label="Loading"
      />
    </div>
  );
}

export const AuthGuard = memo(function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, refresh } = useAuth();
  const [reconnecting, setReconnecting] = useState(false);

  const isAuthRoute =
    pathname === "/login" || pathname === "/register" || pathname.startsWith("/auth");

  useEffect(() => {
    if (isAuthRoute || loading) return;

    if (!user) {
      // Auto-reconnect installed PWA / mobile chat session using persisted invite token
      const savedToken =
        typeof window !== "undefined" ? window.localStorage.getItem(DEVICE_TOKEN_KEY) : null;
      if (savedToken && !reconnecting) {
        setReconnecting(true);
        const standalone =
          window.matchMedia("(display-mode: standalone)").matches ||
          (window.navigator as unknown as { standalone?: boolean }).standalone === true;
        fetch("/api/chat/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: savedToken, pwaInstalled: standalone }),
        })
          .then(async (res) => {
            const data = await res.json();
            if (res.ok && data.ok) {
              seedSessionCache(data.user);
              await refresh();
              return;
            }
            window.localStorage.removeItem(DEVICE_TOKEN_KEY);
            router.replace("/login");
          })
          .catch(() => {
            router.replace("/login");
          })
          .finally(() => setReconnecting(false));
        return;
      }

      if (!savedToken) {
        router.replace("/login");
      }
      return;
    }

    if (user.chatOnly && !pathname.startsWith("/chat")) {
      router.replace("/chat");
      return;
    }

    if (!isPathAllowedForRole(pathname, user.role)) {
      router.replace(defaultRouteForRole(user.role));
    }
  }, [isAuthRoute, loading, pathname, reconnecting, refresh, router, user]);

  if (isAuthRoute) {
    return <>{children}</>;
  }

  if ((loading || reconnecting) && !user) {
    return <ContentSpinner />;
  }

  if (!user) {
    return null;
  }

  if (user.chatOnly && !pathname.startsWith("/chat")) {
    return <ContentSpinner />;
  }

  if (!isPathAllowedForRole(pathname, user.role)) {
    return <ContentSpinner />;
  }

  return <>{children}</>;
});
