import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import connectDB, { executeSql, generateId, queryRows } from "@/lib/mysql";
import { ensureChatProfileForUser, makeDirectKey } from "@/lib/chat";
import { handleApiError, jsonError } from "@/lib/apiResponse";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) return jsonError("Unauthorized", 401);

    await connectDB();
    const me = await ensureChatProfileForUser(auth);
    if (!me) return jsonError("Chat access disabled", 403);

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

      const targetRows = await queryRows<{ id: string }>(
        "SELECT id FROM chat_profiles WHERE id = ? AND is_active = 1 LIMIT 1",
        [targetId],
      );
      if (!targetRows.length) return jsonError("Employee chat profile not found or inactive", 404);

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

    // Group creation (Admin / HR / TL or any employee creating a team group)
    const title = (body.title || "").trim();
    if (!title) return jsonError("Group title is required", 400);

    const memberIds = Array.from(
      new Set([me.id, ...(Array.isArray(body.participantIds) ? body.participantIds.map(String) : [])]),
    ).filter(Boolean);

    if (memberIds.length < 2) {
      return jsonError("Select at least 1 other employee for a group", 400);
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
    if (!auth) return jsonError("Unauthorized", 401);
    if (auth.role !== "Admin" && auth.role !== "HR") {
      return jsonError("Only Admin/HR can manage conversation participants", 403);
    }

    await connectDB();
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
    if (!auth || auth.role !== "Admin") {
      return jsonError("Only Admin can delete conversations", 403);
    }

    const url = new URL(req.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) return jsonError("Conversation id required", 400);

    await connectDB();
    await executeSql("DELETE FROM chat_messages WHERE conversation_id = ?", [id]);
    await executeSql("DELETE FROM chat_participants WHERE conversation_id = ?", [id]);
    await executeSql("DELETE FROM chat_conversations WHERE id = ?", [id]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
