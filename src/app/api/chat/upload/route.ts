import { NextResponse } from "next/server";
import { getAuthFromCookies } from "@/lib/auth";
import { saveUploadedFile } from "@/utils/upload";
import { handleApiError, jsonError } from "@/lib/apiResponse";

export async function POST(req: Request) {
  try {
    const auth = await getAuthFromCookies();
    if (!auth) return jsonError("Unauthorized", 401);

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return jsonError("File is required", 400);
    }
    if (file.size > 15 * 1024 * 1024) {
      return jsonError("Max attachment size is 15MB", 400);
    }

    const uploaded = await saveUploadedFile(file, auth.userId, "chat");
    return NextResponse.json({
      url: uploaded.url,
      fileName: uploaded.fileName,
      originalName: uploaded.originalName,
      mimeType: uploaded.mimeType,
      size: uploaded.size,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
