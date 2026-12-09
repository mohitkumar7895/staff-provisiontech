import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getAuthCookieName, verifyAuthToken } from "@/lib/auth";

const CHAT_ONLY_API_PREFIXES = [
  "/api/chat/bootstrap",
  "/api/chat/conversations",
  "/api/chat/messages",
  "/api/chat/presence",
  "/api/chat/upload",
  "/api/chat/files",
  "/api/chat/join",
  "/api/auth/me",
  "/api/auth/logout",
];

const PUBLIC_ASSET_PREFIXES = [
  "/_next",
  "/manifest.webmanifest",
  "/manifest.json",
  "/sw.js",
  "/logo.png",
  "/favicon.ico",
  "/file.svg",
];

function isAllowedChatOnlyPage(pathname: string): boolean {
  return pathname === "/chat" || pathname.startsWith("/chat/");
}

function isAllowedChatOnlyApi(pathname: string): boolean {
  return CHAT_ONLY_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function parseHostname(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    return new URL(trimmed).hostname.toLowerCase();
  } catch {
    return trimmed.split(":")[0].toLowerCase();
  }
}

function getIsolatedMeetingHosts(): Set<string> {
  const hosts = new Set<string>();
  const erpHost = parseHostname(process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "");

  const explicitUrls = [
    process.env.MEETING_PUBLIC_URL || "",
    process.env.NEXT_PUBLIC_MEETING_URL || "",
  ];
  for (const raw of explicitUrls) {
    const h = parseHostname(raw);
    if (h && h !== erpHost) hosts.add(h);
  }

  const list = (process.env.MEETING_PUBLIC_HOSTS || "").split(",");
  for (const item of list) {
    const h = parseHostname(item);
    if (h) hosts.add(h);
  }

  return hosts;
}

function isIsolatedMeetingPage(pathname: string): boolean {
  return pathname === "/meet" || pathname.startsWith("/meet/");
}

function isIsolatedMeetingApi(pathname: string): boolean {
  return (
    pathname.startsWith("/api/meetings/public/") ||
    /^\/api\/meetings\/[^/]+\/chat$/.test(pathname)
  );
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  // Isolate dedicated public meeting domain (e.g. meet.yourdomain.com) from ERP/login routes
  const requestHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(":")[0]
    .toLowerCase();
  const isolatedHosts = getIsolatedMeetingHosts();
  if (requestHost && isolatedHosts.has(requestHost)) {
    if (pathname.startsWith("/api/")) {
      if (!isIsolatedMeetingApi(pathname)) {
        return NextResponse.json(
          { error: "Not available on the public meeting domain" },
          { status: 403 },
        );
      }
      return NextResponse.next();
    }

    if (pathname === "/") {
      return NextResponse.redirect(new URL("/meet", request.url));
    }
    if (!isIsolatedMeetingPage(pathname)) {
      return NextResponse.rewrite(new URL("/meet", request.url), { status: 404 });
    }
    return NextResponse.next();
  }

  const token = request.cookies.get(getAuthCookieName())?.value;
  if (!token) {
    return NextResponse.next();
  }

  const payload = verifyAuthToken(token);
  if (!payload || !payload.chatOnly) {
    return NextResponse.next();
  }

  // Strictly lock chatOnly sessions to /chat UI and /api/chat/* endpoints
  if (pathname.startsWith("/api/")) {
    if (!isAllowedChatOnlyApi(pathname)) {
      return NextResponse.json(
        { error: "Forbidden: Chat-only access cannot access ERP APIs" },
        { status: 403 },
      );
    }
    return NextResponse.next();
  }

  if (!isAllowedChatOnlyPage(pathname)) {
    return NextResponse.redirect(new URL("/chat", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
