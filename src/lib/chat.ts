import { randomBytes } from "crypto";
import connectDB, { queryRows, executeSql, generateId } from "@/lib/mysql";
import type { AuthPayload } from "@/lib/auth";
import type { AccessRole } from "@/types/employee";

const AVATAR_COLORS = [
  "#0891b2",
  "#059669",
  "#4f46e5",
  "#d97706",
  "#db2777",
  "#7c3aed",
  "#0284c7",
  "#dc2626",
];

export type PublicChatProfile = {
  id: string;
  chatCode: string;
  displayName: string;
  department: string;
  role: AccessRole;
  avatarColor: string;
  isActive: boolean;
  hasJoined: boolean;
  pwaInstalled: boolean;
  isOnline: boolean;
  lastSeenAt: string | null;
};

export type AdminChatProfile = PublicChatProfile & {
  employeeId: string | null;
  mobileNumber: string;
  email: string;
  inviteToken: string | null;
  chatOnly: boolean;
  joinedAt: string | null;
  createdAt: string;
};

export function pickAvatarColor(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) sum += seed.charCodeAt(i);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

export function generateInviteToken(): string {
  return randomBytes(18).toString("base64url");
}

export async function generateNextChatCode(prefix = "EMP"): Promise<string> {
  await connectDB();
  const rows = await queryRows<{ chat_code: string }>(
    "SELECT chat_code FROM chat_profiles WHERE chat_code LIKE ? ORDER BY LENGTH(chat_code) DESC, chat_code DESC LIMIT 25",
    [`${prefix}-%`],
  );
  let maxNum = 100;
  for (const r of rows) {
    const m = String(r.chat_code || "").match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${maxNum + 1}`;
}

export function toPublicChatProfile(row: Record<string, unknown>): PublicChatProfile {
  const lastSeen = row.last_seen_at ? new Date(row.last_seen_at as string | Date) : null;
  const isOnline = lastSeen ? Date.now() - lastSeen.getTime() < 90_000 : false;
  return {
    id: String(row.id),
    chatCode: String(row.chat_code || ""),
    displayName: String(row.display_name || ""),
    department: String(row.department || ""),
    role: (row.role as AccessRole) || "Employee",
    avatarColor: String(row.avatar_color || "#0891b2"),
    isActive: Boolean(row.is_active),
    hasJoined: Boolean(row.has_joined),
    pwaInstalled: Boolean(row.pwa_installed),
    isOnline,
    lastSeenAt: lastSeen && !Number.isNaN(lastSeen.getTime()) ? lastSeen.toISOString() : null,
  };
}

export function toAdminChatProfile(row: Record<string, unknown>): AdminChatProfile {
  const joined = row.joined_at ? new Date(row.joined_at as string | Date) : null;
  return {
    ...toPublicChatProfile(row),
    employeeId: row.employee_id ? String(row.employee_id) : null,
    mobileNumber: String(row.mobile_number || ""),
    email: String(row.email || ""),
    inviteToken: row.invite_token ? String(row.invite_token) : null,
    chatOnly: Boolean(row.chat_only),
    joinedAt: joined && !Number.isNaN(joined.getTime()) ? joined.toISOString() : null,
    createdAt: row.created_at ? new Date(row.created_at as string | Date).toISOString() : new Date().toISOString(),
  };
}

/**
 * Resolve or lazily provision a ChatProfile for the currently signed-in portal user.
 * Never exposes mobile/email to peers.
 */
export async function ensureChatProfileForUser(user: AuthPayload): Promise<PublicChatProfile | null> {
  await connectDB();

  // 1. Lookup by employee_id or email
  const rows = await queryRows<Record<string, unknown>>(
    "SELECT * FROM chat_profiles WHERE employee_id = ? OR (email != '' AND LOWER(email) = LOWER(?)) LIMIT 1",
    [user.userId, user.email],
  );

  if (rows.length > 0) {
    const existing = rows[0];
    if (!existing.is_active) return null;
    const now = new Date();
    const joinedAt = existing.joined_at || now;
    await executeSql(
      "UPDATE chat_profiles SET last_seen_at = ?, has_joined = 1, joined_at = COALESCE(joined_at, ?) WHERE id = ?",
      [now, now, String(existing.id)],
    );
    return toPublicChatProfile({ ...existing, has_joined: 1, joined_at: joinedAt, last_seen_at: now });
  }

  // 2. Check if user exists in employees table so we grab designation/mobile (kept private)
  const empRows = await queryRows<Record<string, unknown>>(
    "SELECT id, employee_name, mobile_number, email, designation, access_role FROM employees WHERE id = ? OR LOWER(email) = LOWER(?) LIMIT 1",
    [user.userId, user.email],
  );

  const emp = empRows[0];
  const role: AccessRole = (emp?.access_role as AccessRole) || user.role || "Employee";
  const prefix = role === "Admin" ? "ADM" : role === "HR" ? "HR" : role === "TL" ? "TL" : "EMP";
  const chatCode = await generateNextChatCode(prefix);
  const displayName = String(emp?.employee_name || user.name || user.email.split("@")[0] || "Staff");
  const id = generateId();
  const token = generateInviteToken();
  const now = new Date();
  const avatarColor = pickAvatarColor(chatCode + displayName);

  await executeSql(
    `INSERT INTO chat_profiles
      (id, employee_id, chat_code, display_name, department, role, mobile_number, email, invite_token, is_active, has_joined, joined_at, last_seen_at, avatar_color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?)`,
    [
      id,
      emp ? String(emp.id) : user.userId,
      chatCode,
      displayName,
      String(emp?.designation || role),
      role,
      String(emp?.mobile_number || ""),
      String(emp?.email || user.email || ""),
      token,
      now,
      now,
      avatarColor,
      now,
      now,
    ],
  );

  const created = await queryRows<Record<string, unknown>>(
    "SELECT * FROM chat_profiles WHERE id = ? LIMIT 1",
    [id],
  );
  return created[0] ? toPublicChatProfile(created[0]) : null;
}

export function makeDirectKey(a: string, b: string): string {
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}
