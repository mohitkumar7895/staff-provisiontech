import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import { queryRows } from "@/lib/mysql";
import {
  canPairDirectChat,
  ensureChatProfileForUser,
  ensureChatSchema,
  getContactPermissionMap,
  toPublicChatProfile,
  type PublicChatProfile,
} from "@/lib/chat";
import { handleApiError } from "@/lib/apiResponse";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureChatSchema();
    const me = await ensureChatProfileForUser(auth);
    if (!me) {
      return NextResponse.json(
        { error: "Your chat session has been disabled or revoked by Admin." },
        { status: 401 },
      );
    }

    const isPortalAdmin = auth.role === "Admin" && !auth.chatOnly;
    const url = new URL(req.url);
    const scope = url.searchParams.get("scope") === "all" && isPortalAdmin ? "all" : "mine";

    const [dirRows, allProfRows, permMap] = await Promise.all([
      queryRows<Record<string, unknown>>(
        `SELECT id, chat_code, display_name, department, role, avatar_color, is_active, has_joined,
                pwa_installed, last_seen_at, chat_only, contact_mode, can_create_group, can_upload_files
         FROM chat_profiles WHERE is_active = 1 ORDER BY display_name ASC`,
      ),
      queryRows<Record<string, unknown>>(
        `SELECT id, chat_code, display_name, department, role, avatar_color, is_active, has_joined,
                pwa_installed, last_seen_at, chat_only, contact_mode, can_create_group, can_upload_files
         FROM chat_profiles`,
      ),
      getContactPermissionMap(),
    ]);

    const allActivePublic: PublicChatProfile[] = dirRows.map(toPublicChatProfile);
    // Directory only shows peers that Admin has allowed `me` to chat with (and vice-versa)
    const directory: PublicChatProfile[] = isPortalAdmin
      ? allActivePublic
      : allActivePublic.filter((peer) => canPairDirectChat(me, peer, permMap));

    const profileMap = new Map<string, PublicChatProfile>();
    for (const r of allProfRows) {
      const p = toPublicChatProfile(r);
      profileMap.set(p.id, p);
    }

    let convRows: Array<Record<string, unknown>>;
    if (scope === "all") {
      convRows = await queryRows<Record<string, unknown>>(
        `SELECT c.*, p.last_read_at,
                (SELECT COUNT(*) FROM chat_messages m
                 WHERE m.conversation_id = c.id
                   AND m.deleted_at IS NULL
                   AND m.sender_id != ?
                   AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at)) AS unread_count
         FROM chat_conversations c
         LEFT JOIN chat_participants p ON p.conversation_id = c.id AND p.profile_id = ?
         WHERE c.is_archived = 0
         ORDER BY COALESCE(c.last_message_at, c.created_at) DESC
         LIMIT 200`,
        [me.id, me.id],
      );
    } else {
      convRows = await queryRows<Record<string, unknown>>(
        `SELECT c.*, p.last_read_at,
                (SELECT COUNT(*) FROM chat_messages m
                 WHERE m.conversation_id = c.id
                   AND m.deleted_at IS NULL
                   AND m.sender_id != ?
                   AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at)) AS unread_count
         FROM chat_conversations c
         INNER JOIN chat_participants p ON p.conversation_id = c.id AND p.profile_id = ?
         WHERE c.is_archived = 0
         ORDER BY COALESCE(c.last_message_at, c.created_at) DESC
         LIMIT 200`,
        [me.id, me.id],
      );
    }

    const convIds = convRows.map((c) => String(c.id));
    const participantsByConv = new Map<string, PublicChatProfile[]>();

    if (convIds.length > 0) {
      const partRows = await queryRows<{ conversation_id: string; profile_id: string }>(
        `SELECT conversation_id, profile_id FROM chat_participants WHERE conversation_id IN (${convIds.map(() => "?").join(", ")})`,
        convIds,
      );
      for (const pr of partRows) {
        const list = participantsByConv.get(pr.conversation_id) || [];
        const prof = profileMap.get(pr.profile_id);
        if (prof) list.push(prof);
        participantsByConv.set(pr.conversation_id, list);
      }
    }

    const conversations = convRows
      .filter((c) => {
        if (scope === "all" || isPortalAdmin) return true;
        if (String(c.type || "direct") === "group") return true;
        const participants = participantsByConv.get(String(c.id)) || [];
        const peer = participants.find((p) => p.id !== me.id) || null;
        if (!peer) return false;
        return canPairDirectChat(me, peer, permMap);
      })
      .map((c) => {
        const id = String(c.id);
        const participants = participantsByConv.get(id) || [];
        const peer = c.type === "direct" ? participants.find((p) => p.id !== me.id) || participants[0] || null : null;
        const displayTitle =
          c.type === "group"
            ? String(c.title || "Group Chat")
            : peer
              ? peer.displayName
              : participants.map((p) => p.displayName).join(" ↔ ") || "Direct Chat";

        return {
          id,
          type: String(c.type || "direct"),
          title: displayTitle,
          peerCode: peer?.chatCode || "",
          peerOnline: peer?.isOnline || false,
          avatarColor: peer?.avatarColor || "#4f46e5",
          participants,
          lastMessageText: String(c.last_message_text || ""),
          lastMessageAt: c.last_message_at
            ? new Date(c.last_message_at as string | Date).toISOString()
            : new Date(c.created_at as string | Date).toISOString(),
          lastSenderId: c.last_sender_id ? String(c.last_sender_id) : null,
          unreadCount:
            scope === "all" && !participants.some((p) => p.id === me.id)
              ? 0
              : Number(c.unread_count || 0),
          isMember: participants.some((p) => p.id === me.id),
        };
      });

    const unreadTotal = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

    return NextResponse.json({
      me,
      directory,
      conversations,
      unreadTotal,
      scope,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
