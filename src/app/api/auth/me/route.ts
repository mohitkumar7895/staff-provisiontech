import { NextResponse } from "next/server";
import { getAuthCookieName, getAuthFromCookies } from "@/lib/auth";
import { ensureChatSchema } from "@/lib/chat";
import { queryRows } from "@/lib/mysql";

export async function GET() {
  const cookieUser = await getAuthFromCookies();
  if (!cookieUser) {
    return NextResponse.json(
      { user: null },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
    );
  }

  let liveChatOnly = Boolean(cookieUser.chatOnly);

  if (cookieUser.chatOnly || cookieUser.chatProfileId) {
    try {
      await ensureChatSchema();
      const rows = await queryRows<{
        is_active: number;
        token_version: number;
        chat_only: number;
      }>(
        cookieUser.chatProfileId
          ? "SELECT is_active, token_version, chat_only FROM chat_profiles WHERE id = ? LIMIT 1"
          : "SELECT is_active, token_version, chat_only FROM chat_profiles WHERE employee_id = ? OR LOWER(email) = LOWER(?) LIMIT 1",
        cookieUser.chatProfileId ? [cookieUser.chatProfileId] : [cookieUser.userId, cookieUser.email],
      );

      const profile = rows[0];
      const versionMismatch =
        cookieUser.tokenVersion !== undefined &&
        profile &&
        Number(profile.token_version || 1) !== Number(cookieUser.tokenVersion);

      if (!profile || !profile.is_active || versionMismatch) {
        const res = NextResponse.json(
          { user: null, revoked: true },
          { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
        );
        res.cookies.set({
          name: getAuthCookieName(),
          value: "",
          httpOnly: true,
          path: "/",
          maxAge: 0,
        });
        return res;
      }

      liveChatOnly = Boolean(profile.chat_only || cookieUser.chatOnly);
    } catch {
      // Fall back cleanly if DB query momentarily fails
    }
  }

  let liveDesignation = cookieUser.designation || "";
  if (!liveDesignation && (cookieUser.role === "Employee" || cookieUser.role === "TL")) {
    try {
      const empRows = await queryRows<{ designation: string; role: string }>(
        "SELECT designation, role FROM employees WHERE id = ? OR LOWER(email) = LOWER(?) LIMIT 1",
        [cookieUser.userId, cookieUser.email],
      );
      if (empRows[0]) {
        liveDesignation = String(empRows[0].designation || empRows[0].role || "");
      }
    } catch {
      // ignore fallback error
    }
  }

  const user = {
    id: cookieUser.userId,
    email: cookieUser.email,
    role: cookieUser.role,
    name: cookieUser.name,
    designation: liveDesignation,
    sessionId: cookieUser.sessionId,
    chatOnly: liveChatOnly,
  };

  return NextResponse.json(
    { user },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
  );
}
