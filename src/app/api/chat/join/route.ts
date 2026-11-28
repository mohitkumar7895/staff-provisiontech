import { NextResponse } from "next/server";
import connectDB, { executeSql, queryRows } from "@/lib/mysql";
import { getAuthCookieName, signAuthToken } from "@/lib/auth";
import LoginSession from "@/models/LoginSession";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import type { AccessRole } from "@/types/employee";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { token?: string; pwaInstalled?: boolean };
    const token = (body.token || "").trim();
    if (!token) return jsonError("Invite token is required", 400);

    await connectDB();
    const rows = await queryRows<Record<string, unknown>>(
      "SELECT * FROM chat_profiles WHERE invite_token = ? LIMIT 1",
      [token],
    );

    const profile = rows[0];
    if (!profile) {
      return jsonError("Invalid or expired invite link. Ask Admin for a new link.", 404);
    }
    if (!profile.is_active) {
      return jsonError("Your chat access is currently disabled by Admin.", 403);
    }

    const role: AccessRole =
      profile.role === "Admin" || profile.role === "HR" || profile.role === "TL"
        ? profile.role
        : "Employee";
    const userId = String(profile.employee_id || profile.id);
    const email = String(profile.email || `${String(profile.chat_code).toLowerCase()}@staffchat.local`);
    const name = String(profile.display_name || "Staff");
    const chatOnly = Boolean(profile.chat_only);
    const now = new Date();

    const session = await LoginSession.create({
      userId,
      name,
      email,
      mobileNumber: String(profile.mobile_number || ""),
      role,
      ipAddress: req.headers.get("x-forwarded-for") || "",
      userAgent: req.headers.get("user-agent") || "",
    });

    await executeSql(
      `UPDATE chat_profiles
       SET last_seen_at = ?, has_joined = 1, joined_at = COALESCE(joined_at, ?),
           pwa_installed = CASE WHEN ? = 1 THEN 1 ELSE pwa_installed END
       WHERE id = ?`,
      [now, now, body.pwaInstalled ? 1 : 0, String(profile.id)],
    );

    // 30-day persistent token so installed mobile PWA stays logged in seamlessly
    const authToken = signAuthToken(
      {
        userId,
        email,
        role,
        name,
        sessionId: String(session._id),
        chatOnly,
      },
      "30d",
    );

    const res = NextResponse.json({
      ok: true,
      redirectTo: "/chat",
      user: {
        id: userId,
        email,
        role,
        name,
        chatOnly,
        chatCode: String(profile.chat_code),
      },
    });

    res.cookies.set({
      name: getAuthCookieName(),
      value: authToken,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
