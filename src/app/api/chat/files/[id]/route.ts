import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import { ensureChatProfileForUser } from "@/lib/chat";
import { queryRows } from "@/lib/mysql";
import Upload from "@/models/Upload";

const SAFE_INLINE_IMAGES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const me = await ensureChatProfileForUser(auth);
    if (!me) {
      return new NextResponse("Forbidden", { status: 403 });
    }

    const { id } = await context.params;
    if (!id || id === "undefined") {
      return new NextResponse("Not Found", { status: 404 });
    }

    const isPortalAdmin = auth.role === "Admin" && !auth.chatOnly;

    if (!isPortalAdmin) {
      // Only allow access if user is a participant of a non-deleted message referencing this attachment
      const msgRows = await queryRows<{ id: string }>(
        `SELECT m.id
         FROM chat_messages m
         INNER JOIN chat_participants p ON p.conversation_id = m.conversation_id AND p.profile_id = ?
         WHERE m.deleted_at IS NULL
           AND (m.attachment_url = ? OR m.attachment_url = ?)
         LIMIT 1`,
        [me.id, `/api/chat/files/${id}`, `/api/files/${id}`],
      );
      if (msgRows.length === 0) {
        return new NextResponse("Forbidden", { status: 403 });
      }
    }

    const file = await Upload.findById(id);
    if (!file || !file.data) {
      return new NextResponse("Not Found", { status: 404 });
    }

    const mime = String(file.mimeType || "application/octet-stream").toLowerCase();
    const isSafeImage = SAFE_INLINE_IMAGES.has(mime);
    const safeFileName = encodeURIComponent(String(file.originalName || "attachment"));

    const headers = new Headers();
    headers.set("Content-Type", isSafeImage ? mime : "application/octet-stream");
    headers.set(
      "Content-Disposition",
      `${isSafeImage ? "inline" : "attachment"}; filename="${safeFileName}"`,
    );
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cache-Control", "private, no-store, max-age=0");

    return new NextResponse(new Uint8Array(file.data), {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("Error fetching private chat file:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
