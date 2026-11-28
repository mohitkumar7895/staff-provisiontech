import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import connectDB, { queryRows } from "@/lib/mysql";
import {
  ensureChatProfileForUser,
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

    await connectDB();
    const me = await ensureChatProfileForUser(auth);
    if (!me) {
      return NextResponse.json(
        { error: "Your chat access has been disabled by Admin." },
        { status: 403 },
      );
    }

    const url = new URL(req.url);
    const scope = url.searchParams.get("scope") === "all" && auth.role === "Admin" ? "all" : "mine";

    // Directory never includes mobile_number or email (strict privacy)
    const dirRows = await queryRows<Record<string, unknown>>(
      "SELECT id, chat_code, display_name, department, role, avatar_color, is_active, has_joined, pwa_installed, last_seen_at FROM chat_profiles WHERE is_active = 1 ORDER BY display_name ASC",
    );
    const directory: PublicChatProfile[] = dirRows.map(toPublicChatProfile);
    const profileMap = new Map(directory.map((p) => [p.id, p]));

    // Include inactive profiles in lookup map for historical conversation titles
    const allProfRows = await queryRows<Record<string, unknown>>(
      "SELECT id, chat_code, display_name, department, role, avatar_color, is_active, has_joined, pwa_installed, last_seen_at FROM chat_profiles",
    );
    for (const r of allProfRows) {
      const p = toPublicChatProfile(r);
      if (!profileMap.has(p.id)) profileMap.set(p.id, p);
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

    const conversations = convRows.map((c) => {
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
        unreadCount: scope === "all" && !participants.some((p) => p.id === me.id)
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
