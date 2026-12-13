"use client";

import { memo, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { defaultRouteForRole, isPathAllowedForRole } from "@/lib/navigation";
import { clearSessionCache, seedSessionCache } from "@/lib/clientSession";

const DEVICE_TOKEN_KEY = "staffchat_device_token";
const DEVICE_SECRET_KEY = "staffchat_device_secret";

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
    pathname === "/login" ||
    pathname === "/register" ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/chat/join");

  useEffect(() => {
    if (isAuthRoute || loading) return;

    if (!user) {
      const savedToken =
        typeof window !== "undefined" ? window.localStorage.getItem(DEVICE_TOKEN_KEY) : null;
      const savedSecret =
        typeof window !== "undefined" ? window.localStorage.getItem(DEVICE_SECRET_KEY) : null;

      if (savedToken && !reconnecting) {
        setReconnecting(true);
        const standalone =
          window.matchMedia("(display-mode: standalone)").matches ||
          (window.navigator as unknown as { standalone?: boolean }).standalone === true;

        fetch("/api/chat/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: savedToken,
            deviceKey: savedSecret || undefined,
            pwaInstalled: standalone,
          }),
        })
          .then(async (res) => {
            const data = await res.json();
            if (res.ok && data.ok) {
              if (data.deviceKey) {
                window.localStorage.setItem(DEVICE_SECRET_KEY, data.deviceKey);
              }
              seedSessionCache(data.user);
              await refresh();
              return;
            }
            window.localStorage.removeItem(DEVICE_TOKEN_KEY);
            clearSessionCache();
            router.replace(pathname.startsWith("/chat") ? "/chat/join?revoked=1" : "/login");
          })
          .catch(() => {
            router.replace(pathname.startsWith("/chat") ? "/chat/join?revoked=1" : "/login");
          })
          .finally(() => setReconnecting(false));
        return;
      }

      if (!savedToken) {
        router.replace(pathname.startsWith("/chat") ? "/chat/join" : "/login");
      }
      return;
    }

    if (user.chatOnly && !pathname.startsWith("/chat")) {
      router.replace("/chat");
      return;
    }

    if (!isPathAllowedForRole(pathname, user.role, user.designation)) {
      router.replace(defaultRouteForRole(user.role, user.designation));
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

  if (!isPathAllowedForRole(pathname, user.role, user.designation)) {
    return <ContentSpinner />;
  }

  return <>{children}</>;
});
