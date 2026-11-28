import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import { executeSql, generateId, queryRows } from "@/lib/mysql";
import {
  canPairDirectChat,
  ensureChatProfileForUser,
  ensureChatSchema,
  getContactPermissionMap,
  toPublicChatProfile,
} from "@/lib/chat";
import { handleApiError, jsonError } from "@/lib/apiResponse";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) return jsonError("Unauthorized", 401);

    await ensureChatSchema();
    const me = await ensureChatProfileForUser(auth);
    if (!me) return jsonError("Chat access disabled or session revoked", 401);

    const url = new URL(req.url);
    const conversationId = url.searchParams.get("conversationId")?.trim();
    if (!conversationId) return jsonError("conversationId required", 400);

    const membership = await queryRows<{ id: string }>(
      "SELECT id FROM chat_participants WHERE conversation_id = ? AND profile_id = ? LIMIT 1",
      [conversationId, me.id],
    );

    const isPortalAdmin = auth.role === "Admin" && !auth.chatOnly;
    if (!membership.length && !isPortalAdmin) {
      return jsonError("Forbidden", 403);
    }

    const after = url.searchParams.get("after");
    let rows: Array<Record<string, unknown>>;
    if (after) {
      const afterDate = new Date(after);
      rows = await queryRows<Record<string, unknown>>(
        `SELECT m.*, p.avatar_color
         FROM chat_messages m
         LEFT JOIN chat_profiles p ON p.id = m.sender_id
         WHERE m.conversation_id = ? AND m.created_at > ?
         ORDER BY m.created_at ASC
         LIMIT 200`,
        [conversationId, afterDate],
      );
    } else {
      rows = await queryRows<Record<string, unknown>>(
        `SELECT m.*, p.avatar_color
         FROM chat_messages m
         LEFT JOIN chat_profiles p ON p.id = m.sender_id
         WHERE m.conversation_id = ?
         ORDER BY m.created_at DESC
         LIMIT 150`,
        [conversationId],
      );
      rows.reverse();
    }

    if (membership.length) {
      await executeSql(
        "UPDATE chat_participants SET last_read_at = ? WHERE conversation_id = ? AND profile_id = ?",
        [new Date(), conversationId, me.id],
      );
    }

    const messages = rows.map((m) => ({
      id: String(m.id),
      conversationId: String(m.conversation_id),
      senderId: String(m.sender_id),
      senderName: String(m.sender_name || ""),
      senderCode: String(m.sender_code || ""),
      avatarColor: String(m.avatar_color || "#0891b2"),
      body: m.deleted_at ? "This message was removed" : String(m.body || ""),
      attachmentUrl: m.deleted_at ? "" : String(m.attachment_url || ""),
      attachmentName: m.deleted_at ? "" : String(m.attachment_name || ""),
      attachmentMime: m.deleted_at ? "" : String(m.attachment_mime || ""),
      replyToId: m.reply_to_id ? String(m.reply_to_id) : null,
      replyPreview: String(m.reply_preview || ""),
      deleted: Boolean(m.deleted_at),
      createdAt: new Date(m.created_at as string | Date).toISOString(),
    }));

    return NextResponse.json({ messages });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) return jsonError("Unauthorized", 401);

    await ensureChatSchema();
    const me = await ensureChatProfileForUser(auth);
    if (!me) return jsonError("Chat access disabled or session revoked", 401);

    const payload = (await req.json()) as {
      conversationId?: string;
      body?: string;
      attachmentUrl?: string;
      attachmentName?: string;
      attachmentMime?: string;
      replyToId?: string | null;
      replyPreview?: string;
    };

    const conversationId = payload.conversationId?.trim();
    const bodyText = (payload.body || "").trim();
    const attachmentUrl = (payload.attachmentUrl || "").trim();
    if (!conversationId) return jsonError("conversationId required", 400);
    if (!bodyText && !attachmentUrl) return jsonError("Message cannot be empty", 400);

    const isPortalAdmin = auth.role === "Admin" && !auth.chatOnly;
    if (attachmentUrl && !isPortalAdmin && !me.canUploadFiles) {
      return jsonError("File sharing is disabled for your account", 403);
    }

    const [convRows, membership] = await Promise.all([
      queryRows<{ id: string; type: string }>(
        "SELECT id, type FROM chat_conversations WHERE id = ? LIMIT 1",
        [conversationId],
      ),
      queryRows<{ id: string }>(
        "SELECT id FROM chat_participants WHERE conversation_id = ? AND profile_id = ? LIMIT 1",
        [conversationId, me.id],
      ),
    ]);

    if (!convRows.length) return jsonError("Conversation not found", 404);
    if (!membership.length && !isPortalAdmin) {
      return jsonError("You are not a participant of this chat", 403);
    }

    // Re-verify contact allowlist rules on 1-on-1 messages so Admin restrictions apply instantaneously
    if (!isPortalAdmin && convRows[0].type === "direct") {
      const peerRows = await queryRows<Record<string, unknown>>(
        `SELECT cp.* FROM chat_participants p
         INNER JOIN chat_profiles cp ON cp.id = p.profile_id
         WHERE p.conversation_id = ? AND p.profile_id != ? LIMIT 1`,
        [conversationId, me.id],
      );
      if (peerRows.length > 0) {
        const permMap = await getContactPermissionMap();
        const peer = toPublicChatProfile(peerRows[0]);
        if (!canPairDirectChat(me, peer, permMap)) {
          return jsonError("Admin has restricted messaging with this person", 403);
        }
      }
    }

    const now = new Date();
    if (!membership.length && isPortalAdmin) {
      await executeSql(
        `INSERT IGNORE INTO chat_participants (id, conversation_id, profile_id, is_admin, last_read_at, joined_at, created_at, updated_at)
         VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
        [generateId(), conversationId, me.id, now, now, now, now],
      );
    }

    const msgId = generateId();
    const previewText = bodyText || (payload.attachmentName ? `Attachment: ${payload.attachmentName}` : "Attachment");

    await executeSql(
      `INSERT INTO chat_messages
        (id, conversation_id, sender_id, sender_name, sender_code, body, attachment_url, attachment_name, attachment_mime, reply_to_id, reply_preview, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        msgId,
        conversationId,
        me.id,
        me.displayName,
        me.chatCode,
        bodyText,
        attachmentUrl,
        (payload.attachmentName || "").trim(),
        (payload.attachmentMime || "").trim(),
        payload.replyToId || null,
        (payload.replyPreview || "").slice(0, 200),
        now,
        now,
      ],
    );

    await executeSql(
      "UPDATE chat_conversations SET last_message_text = ?, last_message_at = ?, last_sender_id = ?, updated_at = ? WHERE id = ?",
      [previewText.slice(0, 300), now, me.id, now, conversationId],
    );

    await executeSql(
      "UPDATE chat_participants SET last_read_at = ? WHERE conversation_id = ? AND profile_id = ?",
      [now, conversationId, me.id],
    );

    return NextResponse.json(
      {
        message: {
          id: msgId,
          conversationId,
          senderId: me.id,
          senderName: me.displayName,
          senderCode: me.chatCode,
          avatarColor: me.avatarColor,
          body: bodyText,
          attachmentUrl,
          attachmentName: (payload.attachmentName || "").trim(),
          attachmentMime: (payload.attachmentMime || "").trim(),
          replyToId: payload.replyToId || null,
          replyPreview: (payload.replyPreview || "").slice(0, 200),
          deleted: false,
          createdAt: now.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) return jsonError("Unauthorized", 401);

    await ensureChatSchema();
    const me = await ensureChatProfileForUser(auth);
    if (!me) return jsonError("Chat access disabled or session revoked", 401);

    const url = new URL(req.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) return jsonError("Message id required", 400);

    const rows = await queryRows<{ sender_id: string }>(
      "SELECT sender_id FROM chat_messages WHERE id = ? LIMIT 1",
      [id],
    );
    if (!rows.length) return jsonError("Message not found", 404);
    const isPortalAdmin = auth.role === "Admin" && !auth.chatOnly;
    if (rows[0].sender_id !== me.id && !isPortalAdmin) {
      return jsonError("Forbidden", 403);
    }

    await executeSql(
      "UPDATE chat_messages SET deleted_at = ?, deleted_by = ?, body = '', attachment_url = '', attachment_name = '' WHERE id = ?",
      [new Date(), me.id, id],
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
