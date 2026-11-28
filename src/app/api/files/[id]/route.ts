import { NextResponse } from "next/server";
import connectDB from "@/lib/mysql";
import { getAuthFromCookies } from "@/lib/auth";
import Upload from "@/models/Upload";

export async function GET(
  _req: Request,
  context: RouteContext<"/api/files/[id]">,
) {
  try {
    await connectDB();

    const resolvedParams = await context.params;
    const id = resolvedParams.id;

    if (!id || id === "undefined") {
      return new NextResponse("Not Found", { status: 404 });
    }

    const file = await Upload.findById(id);

    if (!file || !file.data) {
      return new NextResponse("Not Found", { status: 404 });
    }

    // Legacy chat-* files must require authentication (never public)
    if (String(file.fileName || "").startsWith("chat-")) {
      const auth = await getAuthFromCookies();
      if (!auth) {
        return new NextResponse("Unauthorized", { status: 401 });
      }
    }

    const headers = new Headers();
    headers.set("Content-Type", file.mimeType || "application/octet-stream");
    headers.set("Content-Disposition", `inline; filename="${file.originalName}"`);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cache-Control", String(file.fileName || "").startsWith("chat-") ? "private, no-store" : "public, max-age=31536000, immutable");

    return new NextResponse(new Uint8Array(file.data), {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("Error fetching file:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
