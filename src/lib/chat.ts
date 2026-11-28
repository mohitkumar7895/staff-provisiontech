import { createHash, randomBytes } from "crypto";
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

export type ContactMode = "all" | "restricted";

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
  chatOnly: boolean;
  contactMode: ContactMode;
  canCreateGroup: boolean;
  canUploadFiles: boolean;
};

export type AdminChatProfile = PublicChatProfile & {
  employeeId: string | null;
  mobileNumber: string;
  email: string;
  inviteToken: string | null;
  allowedContactIds: string[];
  lockToDevice: boolean;
  hasDeviceBound: boolean;
  hasPin: boolean;
  tokenVersion: number;
  joinedAt: string | null;
  createdAt: string;
};

let chatUpgradePromise: Promise<void> | null = null;
let chatUpgradeDone = false;

/**
 * Idempotently upgrades existing MySQL `chat_profiles` & creates `chat_contact_permissions`
 * so live production databases never fail when new security columns are introduced.
 */
export async function ensureChatSchema(): Promise<void> {
  await connectDB();
  if (chatUpgradeDone) return;
  if (!chatUpgradePromise) {
    chatUpgradePromise = (async () => {
      await executeSql(`
        CREATE TABLE IF NOT EXISTS \`chat_contact_permissions\` (
          \`id\` VARCHAR(64) NOT NULL,
          \`owner_profile_id\` VARCHAR(64) NOT NULL,
          \`target_profile_id\` VARCHAR(64) NOT NULL,
          \`created_by\` VARCHAR(64) NOT NULL DEFAULT '',
          \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          UNIQUE KEY \`uq_chat_perm_pair\` (\`owner_profile_id\`, \`target_profile_id\`),
          KEY \`idx_chat_perm_owner\` (\`owner_profile_id\`),
          KEY \`idx_chat_perm_target\` (\`target_profile_id\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      const existingCols = await queryRows<{ COLUMN_NAME: string }>(
        `SELECT COLUMN_NAME FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = 'chat_profiles'`,
      );
      const colSet = new Set(existingCols.map((c) => String(c.COLUMN_NAME).toLowerCase()));

      const needed: Array<[string, string]> = [
        ["contact_mode", "ALTER TABLE `chat_profiles` ADD COLUMN `contact_mode` VARCHAR(20) NOT NULL DEFAULT 'all' AFTER `chat_only`"],
        ["can_create_group", "ALTER TABLE `chat_profiles` ADD COLUMN `can_create_group` TINYINT(1) NOT NULL DEFAULT 1 AFTER `contact_mode`"],
        ["can_upload_files", "ALTER TABLE `chat_profiles` ADD COLUMN `can_upload_files` TINYINT(1) NOT NULL DEFAULT 1 AFTER `can_create_group`"],
        ["token_version", "ALTER TABLE `chat_profiles` ADD COLUMN `token_version` INT NOT NULL DEFAULT 1 AFTER `can_upload_files`"],
        ["lock_to_device", "ALTER TABLE `chat_profiles` ADD COLUMN `lock_to_device` TINYINT(1) NOT NULL DEFAULT 0 AFTER `token_version`"],
        ["bound_device_hash", "ALTER TABLE `chat_profiles` ADD COLUMN `bound_device_hash` VARCHAR(128) NULL DEFAULT NULL AFTER `lock_to_device`"],
        ["access_pin_hash", "ALTER TABLE `chat_profiles` ADD COLUMN `access_pin_hash` VARCHAR(255) NULL DEFAULT NULL AFTER `bound_device_hash`"],
      ];

      for (const [col, sql] of needed) {
        if (!colSet.has(col)) {
          try {
            await executeSql(sql);
          } catch {
            // Ignore duplicate column races across concurrent workers
          }
        }
      }

      chatUpgradeDone = true;
    })().catch((err) => {
      chatUpgradePromise = null;
      throw err;
    });
  }
  await chatUpgradePromise;
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function pickAvatarColor(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) sum += seed.charCodeAt(i);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

export function generateInviteToken(): string {
  return randomBytes(24).toString("base64url");
}

export async function generateNextChatCode(prefix = "EMP"): Promise<string> {
  await ensureChatSchema();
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
    chatOnly: Boolean(row.chat_only),
    contactMode: row.contact_mode === "restricted" ? "restricted" : "all",
    canCreateGroup: row.can_create_group === undefined ? true : Boolean(row.can_create_group),
    canUploadFiles: row.can_upload_files === undefined ? true : Boolean(row.can_upload_files),
  };
}

export function toAdminChatProfile(
  row: Record<string, unknown>,
  allowedContactIds: string[] = [],
): AdminChatProfile {
  const joined = row.joined_at ? new Date(row.joined_at as string | Date) : null;
  return {
    ...toPublicChatProfile(row),
    employeeId: row.employee_id ? String(row.employee_id) : null,
    mobileNumber: String(row.mobile_number || ""),
    email: String(row.email || ""),
    inviteToken: row.invite_token ? String(row.invite_token) : null,
    allowedContactIds,
    lockToDevice: Boolean(row.lock_to_device),
    hasDeviceBound: Boolean(row.bound_device_hash),
    hasPin: Boolean(row.access_pin_hash),
    tokenVersion: Number(row.token_version || 1),
    joinedAt: joined && !Number.isNaN(joined.getTime()) ? joined.toISOString() : null,
    createdAt: row.created_at ? new Date(row.created_at as string | Date).toISOString() : new Date().toISOString(),
  };
}

export async function getContactPermissionMap(): Promise<Map<string, Set<string>>> {
  await ensureChatSchema();
  const rows = await queryRows<{ owner_profile_id: string; target_profile_id: string }>(
    "SELECT owner_profile_id, target_profile_id FROM chat_contact_permissions",
  );
  const map = new Map<string, Set<string>>();
  for (const r of rows) {
    const owner = String(r.owner_profile_id);
    const target = String(r.target_profile_id);
    let set = map.get(owner);
    if (!set) {
      set = new Set<string>();
      map.set(owner, set);
    }
    set.add(target);
  }
  return map;
}

/**
 * Checks whether `viewer` can view & exchange 1-on-1 messages with `peer`.
 * - Full ERP Admin (`role === "Admin" && !chat_only`) acting as Admin is never blocked by directory limits,
 *   unless `viewer` itself was set to restricted.
 * - Any `restricted` profile ONLY talks to IDs in its allowlist, AND nobody else can bypass that restriction
 *   to reach a `restricted` profile unless they are in its allowlist (or full ERP Admin).
 */
export function canPairDirectChat(
  viewer: { id: string; role: string; chatOnly: boolean; contactMode: ContactMode; isActive: boolean },
  peer: { id: string; role: string; chatOnly: boolean; contactMode: ContactMode; isActive: boolean },
  permMap: Map<string, Set<string>>,
): boolean {
  if (viewer.id === peer.id) return false;
  if (!viewer.isActive || !peer.isActive) return false;

  const viewerIsPortalAdmin = viewer.role === "Admin" && !viewer.chatOnly;
  const peerIsPortalAdmin = peer.role === "Admin" && !peer.chatOnly;

  // If viewer is restricted, peer must explicitly be in viewer's allowlist
  if (viewer.contactMode === "restricted") {
    const viewerAllowed = permMap.get(viewer.id);
    if (!viewerAllowed?.has(peer.id)) {
      return false;
    }
  }

  // If peer is restricted, non-admin callers must also be in peer's allowlist (prevents unsolicited bypass)
  if (peer.contactMode === "restricted" && !viewerIsPortalAdmin) {
    const peerAllowed = permMap.get(peer.id);
    if (!peerAllowed?.has(viewer.id)) {
      return false;
    }
  }

  return true;
}

/**
 * Resolve & verify the active ChatProfile for the currently signed-in session.
 * Rejects blocked profiles OR revoked `tokenVersion` sessions immediately.
 */
export async function ensureChatProfileForUser(user: AuthPayload): Promise<PublicChatProfile | null> {
  await ensureChatSchema();

  let rows: Array<Record<string, unknown>> = [];
  if (user.chatProfileId) {
    rows = await queryRows<Record<string, unknown>>(
      "SELECT * FROM chat_profiles WHERE id = ? LIMIT 1",
      [user.chatProfileId],
    );
  }
  if (rows.length === 0) {
    rows = await queryRows<Record<string, unknown>>(
      "SELECT * FROM chat_profiles WHERE employee_id = ? OR (email != '' AND LOWER(email) = LOWER(?)) LIMIT 1",
      [user.userId, user.email],
    );
  }

  if (rows.length > 0) {
    const existing = rows[0];
    if (!existing.is_active) return null;

    // Strict live revocation check for invite/chat sessions
    if (
      user.tokenVersion !== undefined &&
      Number(existing.token_version || 1) !== Number(user.tokenVersion)
    ) {
      return null;
    }

    const now = new Date();
    const joinedAt = existing.joined_at || now;
    await executeSql(
      "UPDATE chat_profiles SET last_seen_at = ?, has_joined = 1, joined_at = COALESCE(joined_at, ?) WHERE id = ?",
      [now, now, String(existing.id)],
    );
    return toPublicChatProfile({ ...existing, has_joined: 1, joined_at: joinedAt, last_seen_at: now });
  }

  // Never auto-provision unknown chatOnly accounts
  if (user.chatOnly) {
    return null;
  }

  // Regular ERP user logging into chat for the first time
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
