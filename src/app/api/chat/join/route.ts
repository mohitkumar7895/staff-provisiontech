import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ensureChatSchema, sha256Hex } from "@/lib/chat";
import { executeSql, queryRows } from "@/lib/mysql";
import { getAuthCookieName, signAuthToken } from "@/lib/auth";
import LoginSession from "@/models/LoginSession";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import type { AccessRole } from "@/types/employee";

export const dynamic = "force-dynamic";

const DEVICE_COOKIE = "staffchat_dev";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const token = (url.searchParams.get("token") || "").trim();
    if (!token) return jsonError("Invite token is required", 400);

    await ensureChatSchema();
    const rows = await queryRows<Record<string, unknown>>(
      `SELECT id, chat_code, display_name, role, is_active, chat_only,
              lock_to_device, bound_device_hash, access_pin_hash
       FROM chat_profiles WHERE invite_token = ? LIMIT 1`,
      [token],
    );

    const profile = rows[0];
    if (!profile) {
      return jsonError("Invalid or expired invite link. Ask Admin for a new link.", 404);
    }
    if (!profile.is_active) {
      return jsonError("Your chat access is currently disabled by Admin.", 403);
    }

    const cookieStore = await cookies();
    const cookieDevice = cookieStore.get(DEVICE_COOKIE)?.value || "";
    const clientDevice = (url.searchParams.get("deviceKey") || "").trim();
    const activeDeviceKey = cookieDevice || clientDevice;
    const lockedElsewhere =
      Boolean(profile.lock_to_device) &&
      Boolean(profile.bound_device_hash) &&
      (!activeDeviceKey || sha256Hex(activeDeviceKey) !== String(profile.bound_device_hash));

    return NextResponse.json({
      ok: true,
      profile: {
        displayName: String(profile.display_name || "Staff"),
        chatCode: String(profile.chat_code || ""),
        role: String(profile.role || "Employee"),
        chatOnly: Boolean(profile.chat_only),
        requiresPin: Boolean(profile.access_pin_hash),
        lockToDevice: Boolean(profile.lock_to_device),
        lockedElsewhere,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      token?: string;
      pin?: string;
      deviceKey?: string;
      pwaInstalled?: boolean;
    };
    const token = (body.token || "").trim();
    if (!token) return jsonError("Invite token is required", 400);

    await ensureChatSchema();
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

    // 1. Optional Security PIN verification
    const pinHash = profile.access_pin_hash ? String(profile.access_pin_hash) : "";
    if (pinHash) {
      const providedPin = (body.pin || "").trim();
      if (!providedPin) {
        return NextResponse.json(
          { error: "Security PIN required to open this chat", requiresPin: true },
          { status: 401 },
        );
      }
      const pinOk = await bcrypt.compare(providedPin, pinHash);
      if (!pinOk) {
        return NextResponse.json(
          { error: "Incorrect Security PIN. Ask Admin for your PIN.", requiresPin: true },
          { status: 401 },
        );
      }
    }

    // 2. Optional 1-Device Lock verification / binding
    const cookieStore = await cookies();
    const cookieDevice = cookieStore.get(DEVICE_COOKIE)?.value || "";
    const clientDevice = (body.deviceKey || "").trim();
    let deviceKey = cookieDevice || clientDevice;
    if (!deviceKey) {
      deviceKey = randomBytes(24).toString("base64url");
    }
    const deviceHash = sha256Hex(deviceKey);

    if (profile.lock_to_device) {
      const existingBound = profile.bound_device_hash ? String(profile.bound_device_hash) : "";
      if (existingBound && existingBound !== deviceHash) {
        return NextResponse.json(
          {
            error:
              "This invite link is already locked to another device. Ask Admin to reset Device Lock.",
            deviceLocked: true,
          },
          { status: 403 },
        );
      }
      if (!existingBound) {
        await executeSql(
          "UPDATE chat_profiles SET bound_device_hash = ?, updated_at = ? WHERE id = ?",
          [deviceHash, new Date(), String(profile.id)],
        );
      }
    }

    const displayRole: AccessRole =
      profile.role === "Admin" || profile.role === "HR" || profile.role === "TL"
        ? profile.role
        : "Employee";
    const chatOnly = Boolean(profile.chat_only);
    // Defense in depth: chatOnly JWT NEVER carries privileged ERP Admin/HR/TL role
    const jwtRole: AccessRole = chatOnly ? "Employee" : displayRole;
    const userId = String(profile.employee_id || profile.id);
    const email = String(profile.email || `${String(profile.chat_code).toLowerCase()}@staffchat.local`);
    const name = String(profile.display_name || "Staff");
    const chatProfileId = String(profile.id);
    const tokenVersion = Number(profile.token_version || 1);
    const now = new Date();

    const session = await LoginSession.create({
      userId,
      name,
      email,
      mobileNumber: String(profile.mobile_number || ""),
      role: jwtRole,
      ipAddress: req.headers.get("x-forwarded-for") || "",
      userAgent: req.headers.get("user-agent") || "",
    });

    await executeSql(
      `UPDATE chat_profiles
       SET last_seen_at = ?, has_joined = 1, joined_at = COALESCE(joined_at, ?),
           pwa_installed = CASE WHEN ? = 1 THEN 1 ELSE pwa_installed END
       WHERE id = ?`,
      [now, now, body.pwaInstalled ? 1 : 0, chatProfileId],
    );

    const authToken = signAuthToken(
      {
        userId,
        email,
        role: jwtRole,
        name,
        sessionId: String(session._id),
        chatOnly,
        chatProfileId,
        tokenVersion,
      },
      "30d",
    );

    const res = NextResponse.json({
      ok: true,
      redirectTo: "/chat",
      deviceKey,
      user: {
        id: userId,
        email,
        role: jwtRole,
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

    res.cookies.set({
      name: DEVICE_COOKIE,
      value: deviceKey,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });

    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
