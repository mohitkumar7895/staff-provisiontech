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

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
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
