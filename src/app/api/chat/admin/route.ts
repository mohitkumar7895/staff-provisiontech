import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import { executeSql, generateId, queryRows } from "@/lib/mysql";
import {
  ensureChatSchema,
  generateInviteToken,
  generateNextChatCode,
  getContactPermissionMap,
  makeDirectKey,
  pickAvatarColor,
  toAdminChatProfile,
  type ContactMode,
} from "@/lib/chat";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import type { AccessRole } from "@/types/employee";

export const dynamic = "force-dynamic";

async function getNextCodeSeedByPrefix(): Promise<Record<string, number>> {
  const rows = await queryRows<{ chat_code: string }>("SELECT chat_code FROM chat_profiles");
  const maxByPrefix: Record<string, number> = { ADM: 100, HR: 100, TL: 100, EMP: 100 };
  for (const r of rows) {
    const code = String(r.chat_code || "");
    const m = code.match(/^([A-Z]+)-(\d+)$/);
    if (m) {
      const prefix = m[1];
      const num = Number(m[2]);
      if (Number.isFinite(num) && num > (maxByPrefix[prefix] ?? 100)) {
        maxByPrefix[prefix] = num;
      }
    }
  }
  return maxByPrefix;
}

async function syncAllEmployeesToChat(): Promise<number> {
  const [employees, existingProfiles, maxByPrefix] = await Promise.all([
    queryRows<Record<string, unknown>>(
      "SELECT id, employee_name, mobile_number, email, designation, access_role FROM employees",
    ),
    queryRows<{ employee_id: string | null; email: string }>(
      "SELECT employee_id, email FROM chat_profiles",
    ),
    getNextCodeSeedByPrefix(),
  ]);

  const existingEmpIds = new Set(
    existingProfiles.map((p) => String(p.employee_id || "")).filter(Boolean),
  );
  const existingEmails = new Set(
    existingProfiles.map((p) => String(p.email || "").trim().toLowerCase()).filter(Boolean),
  );

  let createdCount = 0;
  const now = new Date();

  for (const emp of employees) {
    const empId = String(emp.id);
    const email = String(emp.email || "").trim().toLowerCase();
    if (existingEmpIds.has(empId) || (email && existingEmails.has(email))) continue;

    const role = (emp.access_role as AccessRole) || "Employee";
    const prefix = role === "Admin" ? "ADM" : role === "HR" ? "HR" : role === "TL" ? "TL" : "EMP";
    const nextNum = (maxByPrefix[prefix] ?? 100) + 1;
    maxByPrefix[prefix] = nextNum;
    const chatCode = `${prefix}-${nextNum}`;
    const displayName = String(emp.employee_name || "Employee");

    await executeSql(
      `INSERT INTO chat_profiles
        (id, employee_id, chat_code, display_name, department, role, mobile_number, email, invite_token, is_active, chat_only, avatar_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?)`,
      [
        generateId(),
        empId,
        chatCode,
        displayName,
        String(emp.designation || role),
        role,
        String(emp.mobile_number || ""),
        email,
        generateInviteToken(),
        pickAvatarColor(chatCode + displayName),
        now,
        now,
      ],
    );
    existingEmpIds.add(empId);
    if (email) existingEmails.add(email);
    createdCount++;
  }
  return createdCount;
}

async function replaceProfilePermissions(
  ownerId: string,
  targetIds: string[],
  createdBy: string,
  makeMutual = true,
) {
  const cleanTargets = Array.from(new Set(targetIds.map(String))).filter(
    (tid) => tid && tid !== ownerId,
  );

  await executeSql("DELETE FROM chat_contact_permissions WHERE owner_profile_id = ?", [ownerId]);
  const now = new Date();
  for (const targetId of cleanTargets) {
    await executeSql(
      `INSERT IGNORE INTO chat_contact_permissions (id, owner_profile_id, target_profile_id, created_by, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [generateId(), ownerId, targetId, createdBy, now],
    );
    if (makeMutual) {
      await executeSql(
        `INSERT IGNORE INTO chat_contact_permissions (id, owner_profile_id, target_profile_id, created_by, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [generateId(), targetId, ownerId, createdBy, now],
      );
    }
  }
}

async function insertPermissionPairs(
  pairs: Array<[string, string]>,
  createdBy: string,
) {
  if (pairs.length === 0) return;
  const now = new Date();
  const chunkSize = 150;
  for (let i = 0; i < pairs.length; i += chunkSize) {
    const slice = pairs.slice(i, i + chunkSize);
    const placeholders = slice.map(() => "(?, ?, ?, ?, ?)").join(", ");
    const params: unknown[] = [];
    for (const [owner, target] of slice) {
      params.push(generateId(), owner, target, createdBy, now);
    }
    await executeSql(
      `INSERT IGNORE INTO chat_contact_permissions (id, owner_profile_id, target_profile_id, created_by, created_at)
       VALUES ${placeholders}`,
      params,
    );
  }
}

async function fetchAdminProfiles() {
  const [rows, permMap] = await Promise.all([
    queryRows<Record<string, unknown>>("SELECT * FROM chat_profiles ORDER BY created_at DESC"),
    getContactPermissionMap(),
  ]);
  return rows.map((r) => toAdminChatProfile(r, Array.from(permMap.get(String(r.id)) || [])));
}

export async function GET(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth || auth.chatOnly || (auth.role !== "Admin" && auth.role !== "HR")) {
      return jsonError("Unauthorized", 401);
    }

    await ensureChatSchema();
    const url = new URL(req.url);
    if (url.searchParams.get("sync") === "1") {
      await syncAllEmployeesToChat();
    }

    return NextResponse.json({
      profiles: await fetchAdminProfiles(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth || auth.chatOnly || (auth.role !== "Admin" && auth.role !== "HR")) {
      return jsonError("Unauthorized", 401);
    }

    await ensureChatSchema();
    const body = (await req.json()) as {
      action?: "sync_employees" | "create" | "bulk_create" | "create_room" | "bulk_permissions";
      displayName?: string;
      chatCode?: string;
      department?: string;
      role?: AccessRole;
      mobileNumber?: string;
      email?: string;
      alsoCreateEmployee?: boolean;
      chatOnly?: boolean;
      contactMode?: ContactMode;
      allowedContactIds?: string[];
      makeMutual?: boolean;
      canCreateGroup?: boolean;
      canUploadFiles?: boolean;
      lockToDevice?: boolean;
      accessPin?: string;
      // bulk_create
      entries?: Array<{
        displayName: string;
        chatCode?: string;
        department?: string;
        role?: AccessRole;
        mobileNumber?: string;
        email?: string;
      }>;
      connectBatchPeers?: boolean;
      leaderIds?: string[];
      createGroupTitle?: string;
      // create_room
      title?: string;
      participantIds?: string[];
      // bulk_permissions
      profileIds?: string[];
      preset?:
        | "everyone"
        | "team_mesh"
        | "hub_only"
        | "lock_device"
        | "unlock_device"
        | "chat_only"
        | "block"
        | "unblock"
        | "force_logout";
      hubIds?: string[];
    };

    if (body.action === "sync_employees") {
      const synced = await syncAllEmployeesToChat();
      return NextResponse.json({ synced, profiles: await fetchAdminProfiles() });
    }

    if (body.action === "bulk_permissions") {
      const ids = Array.from(new Set((body.profileIds || []).map(String))).filter(Boolean);
      if (ids.length === 0) return jsonError("Select at least 1 chat account", 400);

      const placeholders = ids.map(() => "?").join(", ");
      const now = new Date();
      const preset = body.preset;

      if (preset === "everyone") {
        await executeSql(
          `UPDATE chat_profiles SET contact_mode = 'all', updated_at = ? WHERE id IN (${placeholders})`,
          [now, ...ids],
        );
      } else if (preset === "team_mesh") {
        const hubIds = Array.from(new Set((body.hubIds || []).map(String))).filter(Boolean);
        const allParticipants = Array.from(new Set([...ids, ...hubIds]));
        await executeSql(
          `UPDATE chat_profiles SET contact_mode = 'restricted', updated_at = ? WHERE id IN (${placeholders})`,
          [now, ...ids],
        );
        await executeSql(
          `DELETE FROM chat_contact_permissions WHERE owner_profile_id IN (${placeholders})`,
          ids,
        );
        const pairs: Array<[string, string]> = [];
        for (const owner of ids) {
          for (const target of allParticipants) {
            if (owner !== target) {
              pairs.push([owner, target]);
              pairs.push([target, owner]);
            }
          }
        }
        await insertPermissionPairs(pairs, auth.userId);

        if (body.createGroupTitle?.trim() && allParticipants.length >= 2) {
          const convId = generateId();
          await executeSql(
            `INSERT INTO chat_conversations (id, type, title, direct_key, created_by, last_message_text, last_message_at, created_at, updated_at)
             VALUES (?, 'group', ?, NULL, ?, 'Admin connected team group', ?, ?, ?)`,
            [convId, body.createGroupTitle.trim(), auth.userId, now, now, now],
          );
          for (const pid of allParticipants) {
            await executeSql(
              `INSERT IGNORE INTO chat_participants (id, conversation_id, profile_id, is_admin, last_read_at, joined_at, created_at, updated_at)
               VALUES (?, ?, ?, 0, NULL, ?, ?, ?)`,
              [generateId(), convId, pid, now, now, now],
            );
          }
        }
      } else if (preset === "hub_only") {
        const hubIds = Array.from(new Set((body.hubIds || []).map(String))).filter(Boolean);
        if (hubIds.length === 0) {
          return jsonError("Select at least 1 Leader / Admin to connect these employees to", 400);
        }
        await executeSql(
          `UPDATE chat_profiles SET contact_mode = 'restricted', updated_at = ? WHERE id IN (${placeholders})`,
          [now, ...ids],
        );
        await executeSql(
          `DELETE FROM chat_contact_permissions WHERE owner_profile_id IN (${placeholders})`,
          ids,
        );
        const pairs: Array<[string, string]> = [];
        for (const empId of ids) {
          for (const hubId of hubIds) {
            if (empId !== hubId) {
              pairs.push([empId, hubId]);
              pairs.push([hubId, empId]);
            }
          }
        }
        await insertPermissionPairs(pairs, auth.userId);
      } else if (preset === "lock_device") {
        await executeSql(
          `UPDATE chat_profiles SET lock_to_device = 1, updated_at = ? WHERE id IN (${placeholders})`,
          [now, ...ids],
        );
      } else if (preset === "unlock_device") {
        await executeSql(
          `UPDATE chat_profiles SET lock_to_device = 0, bound_device_hash = NULL, updated_at = ? WHERE id IN (${placeholders})`,
          [now, ...ids],
        );
      } else if (preset === "chat_only") {
        await executeSql(
          `UPDATE chat_profiles SET chat_only = 1, token_version = token_version + 1, updated_at = ? WHERE id IN (${placeholders})`,
          [now, ...ids],
        );
      } else if (preset === "block") {
        await executeSql(
          `UPDATE chat_profiles SET is_active = 0, token_version = token_version + 1, updated_at = ? WHERE id IN (${placeholders})`,
          [now, ...ids],
        );
      } else if (preset === "unblock") {
        await executeSql(
          `UPDATE chat_profiles SET is_active = 1, updated_at = ? WHERE id IN (${placeholders})`,
          [now, ...ids],
        );
      } else if (preset === "force_logout") {
        await executeSql(
          `UPDATE chat_profiles SET token_version = token_version + 1, updated_at = ? WHERE id IN (${placeholders})`,
          [now, ...ids],
        );
      } else {
        return jsonError("Invalid bulk action preset", 400);
      }

      return NextResponse.json({
        ok: true,
        updatedCount: ids.length,
        profiles: await fetchAdminProfiles(),
      });
    }

    if (body.action === "bulk_create") {
      const entries = (Array.isArray(body.entries) ? body.entries : []).filter(
        (e) => e && String(e.displayName || "").trim(),
      );
      if (entries.length === 0) {
        return jsonError("Add at least 1 employee name", 400);
      }
      if (entries.length > 250) {
        return jsonError("Maximum 250 employees per batch", 400);
      }

      const maxByPrefix = await getNextCodeSeedByPrefix();
      const defaultRole: AccessRole =
        body.role && ["Admin", "HR", "TL", "Employee"].includes(body.role) ? body.role : "Employee";
      const defaultDept = (body.department || "").trim();
      const chatOnly = body.chatOnly !== false;
      const contactMode: ContactMode = body.contactMode === "restricted" ? "restricted" : "all";
      const canCreateGroup = body.canCreateGroup === undefined ? !chatOnly : Boolean(body.canCreateGroup);
      const canUploadFiles = body.canUploadFiles === undefined ? true : Boolean(body.canUploadFiles);
      const lockToDevice = Boolean(body.lockToDevice);
      const cleanPin = (body.accessPin || "").trim();
      const accessPinHash = cleanPin ? await bcrypt.hash(cleanPin, 8) : null;

      const existingCodeRows = await queryRows<{ chat_code: string }>(
        "SELECT chat_code FROM chat_profiles",
      );
      const usedCodes = new Set(existingCodeRows.map((r) => String(r.chat_code || "").toUpperCase()));

      const now = new Date();
      const createdIds: string[] = [];

      for (const item of entries) {
        const displayName = String(item.displayName).trim();
        const role: AccessRole =
          item.role && ["Admin", "HR", "TL", "Employee"].includes(item.role) ? item.role : defaultRole;
        const prefix = role === "Admin" ? "ADM" : role === "HR" ? "HR" : role === "TL" ? "TL" : "EMP";

        let chatCode = (item.chatCode || "").trim().toUpperCase();
        if (!chatCode || usedCodes.has(chatCode)) {
          let nextNum = (maxByPrefix[prefix] ?? 100) + 1;
          while (usedCodes.has(`${prefix}-${nextNum}`)) nextNum++;
          maxByPrefix[prefix] = nextNum;
          chatCode = `${prefix}-${nextNum}`;
        }
        usedCodes.add(chatCode);

        const mobileRaw = String(item.mobileNumber || "").trim();
        const digits = mobileRaw.replace(/\D/g, "");
        const mobileNumber = digits.length >= 10 ? digits.slice(-10) : mobileRaw;
        const email =
          String(item.email || "").trim().toLowerCase() || `${chatCode.toLowerCase()}@staffchat.local`;
        const dept = String(item.department || defaultDept || role).trim();
        const id = generateId();
        createdIds.push(id);

        await executeSql(
          `INSERT INTO chat_profiles
            (id, employee_id, chat_code, display_name, department, role, mobile_number, email, invite_token,
             is_active, chat_only, contact_mode, can_create_group, can_upload_files, token_version, lock_to_device, access_pin_hash,
             avatar_color, created_at, updated_at)
           VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
          [
            id,
            chatCode,
            displayName,
            dept,
            role,
            mobileNumber,
            email,
            generateInviteToken(),
            chatOnly ? 1 : 0,
            contactMode,
            canCreateGroup ? 1 : 0,
            canUploadFiles ? 1 : 0,
            lockToDevice ? 1 : 0,
            accessPinHash,
            pickAvatarColor(chatCode + displayName),
            now,
            now,
          ],
        );
      }

      const leaderIds = Array.from(new Set((body.leaderIds || []).map(String))).filter(Boolean);
      if (contactMode === "restricted") {
        const pairs: Array<[string, string]> = [];
        for (const cid of createdIds) {
          for (const lid of leaderIds) {
            if (cid !== lid) {
              pairs.push([cid, lid]);
              pairs.push([lid, cid]);
            }
          }
          if (body.connectBatchPeers !== false) {
            for (const other of createdIds) {
              if (cid !== other) {
                pairs.push([cid, other]);
              }
            }
          }
        }
        await insertPermissionPairs(pairs, auth.userId);
      }

      if (body.createGroupTitle?.trim() && createdIds.length > 0) {
        const groupMembers = Array.from(new Set([...createdIds, ...leaderIds]));
        const convId = generateId();
        await executeSql(
          `INSERT INTO chat_conversations (id, type, title, direct_key, created_by, last_message_text, last_message_at, created_at, updated_at)
           VALUES (?, 'group', ?, NULL, ?, 'Admin created team group', ?, ?, ?)`,
          [convId, body.createGroupTitle.trim(), auth.userId, now, now, now],
        );
        for (const pid of groupMembers) {
          await executeSql(
            `INSERT IGNORE INTO chat_participants (id, conversation_id, profile_id, is_admin, last_read_at, joined_at, created_at, updated_at)
             VALUES (?, ?, ?, 0, NULL, ?, ?, ?)`,
            [generateId(), convId, pid, now, now, now],
          );
        }
      }

      return NextResponse.json(
        {
          createdCount: createdIds.length,
          createdIds,
          profiles: await fetchAdminProfiles(),
        },
        { status: 201 },
      );
    }

    if (body.action === "create_room") {
      const ids = Array.from(new Set((body.participantIds || []).map(String))).filter(Boolean);
      if (ids.length < 2) {
        return jsonError("Select at least 2 chat users to connect", 400);
      }

      const now = new Date();
      if (ids.length === 2 && !body.title?.trim()) {
        const [a, b] = ids;
        const directKey = makeDirectKey(a, b);
        const existing = await queryRows<{ id: string }>(
          "SELECT id FROM chat_conversations WHERE direct_key = ? LIMIT 1",
          [directKey],
        );
        if (existing.length > 0) {
          await insertPermissionPairs([[a, b], [b, a]], auth.userId);
          return NextResponse.json({ conversationId: existing[0].id, existing: true });
        }
        const convId = generateId();
        await executeSql(
          `INSERT INTO chat_conversations (id, type, title, direct_key, created_by, last_message_text, last_message_at, created_at, updated_at)
           VALUES (?, 'direct', '', ?, ?, 'Admin connected this chat', ?, ?, ?)`,
          [convId, directKey, auth.userId, now, now, now],
        );
        for (const pid of [a, b]) {
          await executeSql(
            `INSERT IGNORE INTO chat_participants (id, conversation_id, profile_id, is_admin, last_read_at, joined_at, created_at, updated_at)
             VALUES (?, ?, ?, 0, NULL, ?, ?, ?)`,
            [generateId(), convId, pid, now, now, now],
          );
        }
        await insertPermissionPairs([[a, b], [b, a]], auth.userId);
        return NextResponse.json({ conversationId: convId, existing: false }, { status: 201 });
      }

      const title = (body.title || "Private Group").trim();
      const convId = generateId();
      await executeSql(
        `INSERT INTO chat_conversations (id, type, title, direct_key, created_by, last_message_text, last_message_at, created_at, updated_at)
         VALUES (?, 'group', ?, NULL, ?, 'Admin created group', ?, ?, ?)`,
        [convId, title, auth.userId, now, now, now],
      );
      for (const pid of ids) {
        await executeSql(
          `INSERT IGNORE INTO chat_participants (id, conversation_id, profile_id, is_admin, last_read_at, joined_at, created_at, updated_at)
           VALUES (?, ?, ?, 0, NULL, ?, ?, ?)`,
          [generateId(), convId, pid, now, now, now],
        );
      }
      return NextResponse.json({ conversationId: convId }, { status: 201 });
    }

    const displayName = (body.displayName || "").trim();
    if (!displayName) return jsonError("Display name is required", 400);

    const role: AccessRole =
      body.role && ["Admin", "HR", "TL", "Employee"].includes(body.role) ? body.role : "Employee";
    const prefix = role === "Admin" ? "ADM" : role === "HR" ? "HR" : role === "TL" ? "TL" : "EMP";
    const chatCode = (body.chatCode || "").trim().toUpperCase() || (await generateNextChatCode(prefix));
    const mobileRaw = (body.mobileNumber || "").trim();
    const digits = mobileRaw.replace(/\D/g, "");
    const mobileNumber = digits.length >= 10 ? digits.slice(-10) : mobileRaw;
    const email = (body.email || "").trim().toLowerCase() || `${chatCode.toLowerCase()}@staffchat.local`;
    const department = (body.department || role).trim();
    const chatOnly = body.chatOnly !== false;
    const contactMode: ContactMode = body.contactMode === "restricted" ? "restricted" : "all";
    const canCreateGroup = body.canCreateGroup === undefined ? !chatOnly : Boolean(body.canCreateGroup);
    const canUploadFiles = body.canUploadFiles === undefined ? true : Boolean(body.canUploadFiles);
    const lockToDevice = Boolean(body.lockToDevice);
    const cleanPin = (body.accessPin || "").trim();
    const accessPinHash = cleanPin ? await bcrypt.hash(cleanPin, 8) : null;

    let employeeId: string | null = null;

    if (!chatOnly && body.alsoCreateEmployee === true && mobileNumber.length === 10) {
      const existingEmp = await queryRows<{ id: string }>(
        "SELECT id FROM employees WHERE mobile_number = ? OR LOWER(email) = ? LIMIT 1",
        [mobileNumber, email],
      );
      if (existingEmp.length > 0) {
        employeeId = existingEmp[0].id;
      } else {
        employeeId = generateId();
        const now = new Date();
        await executeSql(
          `INSERT INTO employees
            (id, employee_name, mobile_number, alternate_number, email, designation, role, access_role, working_type, working_mode, dob, marital_status, joining_date, relation_type, relative_name, address, account_details, documents, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, ?, ?, ?, 'Full Time', 'Work From Home', '1998-01-01', 'Single', ?, 'Father', 'N/A', ?, ?, ?, ?, ?)`,
          [
            employeeId,
            displayName,
            mobileNumber,
            email,
            department || role,
            role,
            role,
            now.toISOString().slice(0, 10),
            JSON.stringify({ currentAddress: "N/A", permanentAddress: "N/A" }),
            JSON.stringify({
              accountHolderName: displayName,
              accountNumber: "0000000000",
              ifscCode: "SBIN0000001",
              bankName: "N/A",
            }),
            JSON.stringify({ aadharNumber: "000000000000", panNumber: "", academicDocuments: [] }),
            now,
            now,
          ],
        );
      }
    }

    const id = generateId();
    const inviteToken = generateInviteToken();
    const now = new Date();
    const avatarColor = pickAvatarColor(chatCode + displayName);

    await executeSql(
      `INSERT INTO chat_profiles
        (id, employee_id, chat_code, display_name, department, role, mobile_number, email, invite_token,
         is_active, chat_only, contact_mode, can_create_group, can_upload_files, token_version, lock_to_device, access_pin_hash,
         avatar_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
      [
        id,
        employeeId,
        chatCode,
        displayName,
        department,
        role,
        mobileNumber,
        email,
        inviteToken,
        chatOnly ? 1 : 0,
        contactMode,
        canCreateGroup ? 1 : 0,
        canUploadFiles ? 1 : 0,
        lockToDevice ? 1 : 0,
        accessPinHash,
        avatarColor,
        now,
        now,
      ],
    );

    if (contactMode === "restricted" && Array.isArray(body.allowedContactIds)) {
      await replaceProfilePermissions(
        id,
        body.allowedContactIds,
        auth.userId,
        body.makeMutual !== false,
      );
    }

    const createdRows = await queryRows<Record<string, unknown>>(
      "SELECT * FROM chat_profiles WHERE id = ? LIMIT 1",
      [id],
    );
    const permMap = await getContactPermissionMap();

    return NextResponse.json(
      {
        profile: toAdminChatProfile(createdRows[0], Array.from(permMap.get(id) || [])),
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth || auth.chatOnly || (auth.role !== "Admin" && auth.role !== "HR")) {
      return jsonError("Unauthorized", 401);
    }

    await ensureChatSchema();
    const body = (await req.json()) as {
      id?: string;
      action?: "regenerate_token" | "force_logout" | "reset_device" | "set_permissions" | "update";
      displayName?: string;
      chatCode?: string;
      department?: string;
      role?: AccessRole;
      mobileNumber?: string;
      email?: string;
      isActive?: boolean;
      chatOnly?: boolean;
      contactMode?: ContactMode;
      allowedContactIds?: string[];
      makeMutual?: boolean;
      canCreateGroup?: boolean;
      canUploadFiles?: boolean;
      lockToDevice?: boolean;
      accessPin?: string | null;
    };

    const id = body.id?.trim();
    if (!id) return jsonError("Profile id required", 400);

    const now = new Date();

    if (body.action === "regenerate_token") {
      const nextToken = generateInviteToken();
      await executeSql(
        `UPDATE chat_profiles
         SET invite_token = ?, bound_device_hash = NULL, token_version = token_version + 1, updated_at = ?
         WHERE id = ?`,
        [nextToken, now, id],
      );
    } else if (body.action === "force_logout") {
      await executeSql(
        "UPDATE chat_profiles SET token_version = token_version + 1, updated_at = ? WHERE id = ?",
        [now, id],
      );
    } else if (body.action === "reset_device") {
      await executeSql(
        "UPDATE chat_profiles SET bound_device_hash = NULL, token_version = token_version + 1, updated_at = ? WHERE id = ?",
        [now, id],
      );
    } else {
      const sets: string[] = [];
      const params: unknown[] = [];
      let bumpSession = false;

      if (typeof body.displayName === "string" && body.displayName.trim()) {
        sets.push("display_name = ?");
        params.push(body.displayName.trim());
      }
      if (typeof body.chatCode === "string" && body.chatCode.trim()) {
        sets.push("chat_code = ?");
        params.push(body.chatCode.trim().toUpperCase());
      }
      if (typeof body.department === "string") {
        sets.push("department = ?");
        params.push(body.department.trim());
      }
      if (typeof body.role === "string" && ["Admin", "HR", "TL", "Employee"].includes(body.role)) {
        sets.push("role = ?");
        params.push(body.role);
      }
      if (typeof body.mobileNumber === "string") {
        sets.push("mobile_number = ?");
        params.push(body.mobileNumber.trim());
      }
      if (typeof body.email === "string") {
        sets.push("email = ?");
        params.push(body.email.trim().toLowerCase());
      }
      if (typeof body.isActive === "boolean") {
        sets.push("is_active = ?");
        params.push(body.isActive ? 1 : 0);
        if (!body.isActive) bumpSession = true;
      }
      if (typeof body.chatOnly === "boolean") {
        sets.push("chat_only = ?");
        params.push(body.chatOnly ? 1 : 0);
        bumpSession = true;
      }
      if (body.contactMode === "all" || body.contactMode === "restricted") {
        sets.push("contact_mode = ?");
        params.push(body.contactMode);
      }
      if (typeof body.canCreateGroup === "boolean") {
        sets.push("can_create_group = ?");
        params.push(body.canCreateGroup ? 1 : 0);
      }
      if (typeof body.canUploadFiles === "boolean") {
        sets.push("can_upload_files = ?");
        params.push(body.canUploadFiles ? 1 : 0);
      }
      if (typeof body.lockToDevice === "boolean") {
        sets.push("lock_to_device = ?");
        params.push(body.lockToDevice ? 1 : 0);
        if (!body.lockToDevice) {
          sets.push("bound_device_hash = NULL");
        }
      }
      if (body.accessPin !== undefined) {
        if (body.accessPin === null || body.accessPin.trim() === "") {
          sets.push("access_pin_hash = NULL");
        } else {
          sets.push("access_pin_hash = ?");
          params.push(await bcrypt.hash(body.accessPin.trim(), 8));
        }
        bumpSession = true;
      }

      if (bumpSession) {
        sets.push("token_version = token_version + 1");
      }

      if (sets.length > 0) {
        sets.push("updated_at = ?");
        params.push(now, id);
        await executeSql(`UPDATE chat_profiles SET ${sets.join(", ")} WHERE id = ?`, params);
      }

      if (Array.isArray(body.allowedContactIds)) {
        await replaceProfilePermissions(
          id,
          body.allowedContactIds,
          auth.userId,
          body.makeMutual !== false,
        );
      }
    }

    const [rows, permMap] = await Promise.all([
      queryRows<Record<string, unknown>>("SELECT * FROM chat_profiles WHERE id = ? LIMIT 1", [id]),
      getContactPermissionMap(),
    ]);
    if (!rows.length) return jsonError("Profile not found", 404);
    return NextResponse.json({
      profile: toAdminChatProfile(rows[0], Array.from(permMap.get(id) || [])),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth || auth.chatOnly || (auth.role !== "Admin" && auth.role !== "HR")) {
      return jsonError("Unauthorized", 401);
    }

    const url = new URL(req.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) return jsonError("Profile id required", 400);

    await ensureChatSchema();
    await executeSql(
      "DELETE FROM chat_contact_permissions WHERE owner_profile_id = ? OR target_profile_id = ?",
      [id, id],
    );
    await executeSql("DELETE FROM chat_participants WHERE profile_id = ?", [id]);
    await executeSql("DELETE FROM chat_profiles WHERE id = ?", [id]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
