import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import { ensureChatProfileForUser } from "@/lib/chat";
import { saveUploadedFile } from "@/utils/upload";
import { handleApiError, jsonError } from "@/lib/apiResponse";

export const dynamic = "force-dynamic";

const BLOCKED_MIME_PREFIXES = ["text/html", "image/svg+xml", "application/javascript", "text/javascript"];

export async function POST(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) return jsonError("Unauthorized", 401);

    const me = await ensureChatProfileForUser(auth);
    if (!me) return jsonError("Chat access disabled or session revoked", 403);

    const isPortalAdmin = auth.role === "Admin" && !auth.chatOnly;
    if (!isPortalAdmin && !me.canUploadFiles) {
      return jsonError("File sharing is disabled by Admin for your account", 403);
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return jsonError("File is required", 400);
    }
    if (file.size > 15 * 1024 * 1024) {
      return jsonError("Max attachment size is 15MB", 400);
    }

    const uploaded = await saveUploadedFile(file, auth.userId, "chat");
    const safeMime = BLOCKED_MIME_PREFIXES.some((b) => uploaded.mimeType.toLowerCase().includes(b))
      ? "application/octet-stream"
      : uploaded.mimeType;

    // Route chat attachments exclusively through authenticated private endpoint
    const privateUrl = uploaded.url.replace(/^\/api\/files\//, "/api/chat/files/");

    return NextResponse.json({
      url: privateUrl,
      fileName: uploaded.fileName,
      originalName: uploaded.originalName,
      mimeType: safeMime,
      size: uploaded.size,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
