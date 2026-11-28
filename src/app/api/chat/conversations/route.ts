import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import { executeSql, generateId, queryRows } from "@/lib/mysql";
import {
  canPairDirectChat,
  ensureChatProfileForUser,
  ensureChatSchema,
  getContactPermissionMap,
  makeDirectKey,
  toPublicChatProfile,
} from "@/lib/chat";
import { handleApiError, jsonError } from "@/lib/apiResponse";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) return jsonError("Unauthorized", 401);

    await ensureChatSchema();
    const me = await ensureChatProfileForUser(auth);
    if (!me) return jsonError("Chat access disabled or session revoked", 401);

    const isPortalAdmin = auth.role === "Admin" && !auth.chatOnly;
    const permMap = await getContactPermissionMap();

    const body = (await req.json()) as {
      type?: "direct" | "group";
      targetProfileId?: string;
      targetChatCode?: string;
      title?: string;
      participantIds?: string[];
    };

    const type = body.type === "group" ? "group" : "direct";

    if (type === "direct") {
      let targetId = body.targetProfileId?.trim() || "";
      if (!targetId && body.targetChatCode) {
        const codeRows = await queryRows<{ id: string }>(
          "SELECT id FROM chat_profiles WHERE UPPER(chat_code) = UPPER(?) AND is_active = 1 LIMIT 1",
          [body.targetChatCode.trim()],
        );
        targetId = codeRows[0]?.id || "";
      }
      if (!targetId) return jsonError("Select a colleague or enter valid Employee Chat ID", 400);
      if (targetId === me.id) return jsonError("Cannot start a chat with yourself", 400);

      const targetRows = await queryRows<Record<string, unknown>>(
        "SELECT * FROM chat_profiles WHERE id = ? AND is_active = 1 LIMIT 1",
        [targetId],
      );
      if (!targetRows.length) return jsonError("Employee chat profile not found or inactive", 404);

      const target = toPublicChatProfile(targetRows[0]);
      if (!isPortalAdmin && !canPairDirectChat(me, target, permMap)) {
        return jsonError("Admin has restricted messaging with this person", 403);
      }

      const directKey = makeDirectKey(me.id, targetId);
      const existing = await queryRows<{ id: string }>(
        "SELECT id FROM chat_conversations WHERE direct_key = ? LIMIT 1",
        [directKey],
      );

      if (existing.length > 0) {
        return NextResponse.json({ conversationId: existing[0].id, existing: true });
      }

      const convId = generateId();
      const now = new Date();
      await executeSql(
        `INSERT INTO chat_conversations (id, type, title, direct_key, created_by, last_message_text, last_message_at, created_at, updated_at)
         VALUES (?, 'direct', '', ?, ?, '', ?, ?, ?)`,
        [convId, directKey, me.id, now, now, now],
      );

      await executeSql(
        `INSERT INTO chat_participants (id, conversation_id, profile_id, is_admin, last_read_at, joined_at, created_at, updated_at)
         VALUES (?, ?, ?, 0, ?, ?, ?, ?), (?, ?, ?, 0, ?, ?, ?, ?)`,
        [
          generateId(), convId, me.id, now, now, now, now,
          generateId(), convId, targetId, null, now, now, now,
        ],
      );

      return NextResponse.json({ conversationId: convId, existing: false }, { status: 201 });
    }

    // Group creation
    if (!isPortalAdmin && !me.canCreateGroup) {
      return jsonError("Admin has disabled group creation for your account", 403);
    }

    const title = (body.title || "").trim();
    if (!title) return jsonError("Group title is required", 400);

    const requestedIds = Array.from(
      new Set((Array.isArray(body.participantIds) ? body.participantIds : []).map(String)),
    ).filter((pid) => pid && pid !== me.id);

    let validatedPeers: string[] = requestedIds;
    if (!isPortalAdmin && requestedIds.length > 0) {
      const rows = await queryRows<Record<string, unknown>>(
        `SELECT * FROM chat_profiles WHERE id IN (${requestedIds.map(() => "?").join(", ")}) AND is_active = 1`,
        requestedIds,
      );
      validatedPeers = rows
        .map(toPublicChatProfile)
        .filter((peer) => canPairDirectChat(me, peer, permMap))
        .map((peer) => peer.id);
    }

    const memberIds = Array.from(new Set([me.id, ...validatedPeers]));
    if (memberIds.length < 2) {
      return jsonError("Select at least 1 allowed employee for a group", 400);
    }

    const convId = generateId();
    const now = new Date();
    await executeSql(
      `INSERT INTO chat_conversations (id, type, title, direct_key, created_by, last_message_text, last_message_at, created_at, updated_at)
       VALUES (?, 'group', ?, NULL, ?, 'Group created', ?, ?, ?)`,
      [convId, title, me.id, now, now, now],
    );

    for (const pid of memberIds) {
      await executeSql(
        `INSERT IGNORE INTO chat_participants (id, conversation_id, profile_id, is_admin, last_read_at, joined_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [generateId(), convId, pid, pid === me.id ? 1 : 0, pid === me.id ? now : null, now, now, now],
      );
    }

    return NextResponse.json({ conversationId: convId }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth || auth.chatOnly) return jsonError("Forbidden", 403);
    if (auth.role !== "Admin" && auth.role !== "HR") {
      return jsonError("Only Admin/HR can manage conversation participants", 403);
    }

    await ensureChatSchema();
    const body = (await req.json()) as {
      conversationId?: string;
      action?: "add_member" | "remove_member" | "rename";
      profileId?: string;
      title?: string;
    };

    const convId = body.conversationId?.trim();
    if (!convId) return jsonError("conversationId required", 400);

    if (body.action === "rename" && body.title?.trim()) {
      await executeSql("UPDATE chat_conversations SET title = ?, updated_at = ? WHERE id = ?", [
        body.title.trim(),
        new Date(),
        convId,
      ]);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "add_member" && body.profileId) {
      const now = new Date();
      await executeSql(
        `INSERT IGNORE INTO chat_participants (id, conversation_id, profile_id, is_admin, last_read_at, joined_at, created_at, updated_at)
         VALUES (?, ?, ?, 0, NULL, ?, ?, ?)`,
        [generateId(), convId, body.profileId, now, now, now],
      );
      return NextResponse.json({ ok: true });
    }

    if (body.action === "remove_member" && body.profileId) {
      await executeSql(
        "DELETE FROM chat_participants WHERE conversation_id = ? AND profile_id = ?",
        [convId, body.profileId],
      );
      return NextResponse.json({ ok: true });
    }

    return jsonError("Invalid action", 400);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth || auth.chatOnly || auth.role !== "Admin") {
      return jsonError("Only Portal Admin can delete conversations", 403);
    }

    const url = new URL(req.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) return jsonError("Conversation id required", 400);

    await ensureChatSchema();
    await executeSql("DELETE FROM chat_messages WHERE conversation_id = ?", [id]);
    await executeSql("DELETE FROM chat_participants WHERE conversation_id = ?", [id]);
    await executeSql("DELETE FROM chat_conversations WHERE id = ?", [id]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
