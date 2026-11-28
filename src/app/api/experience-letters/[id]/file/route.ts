import { NextResponse } from "next/server";
import connectDB, { isValidId } from "@/lib/mysql";
import SavedExperienceLetter from "@/lib/models/SavedExperienceLetter";
import { documentPdfToBuffer } from "@/lib/pdfBuffer";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: RouteCtx) {
  const { id } = await ctx.params;
  if (!isValidId(id)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const format = new URL(req.url).searchParams.get("format");

  try {
    await connectDB();
    if (format === "json") {
      const doc = await SavedExperienceLetter.findById(id)
        .select("-pdfBuffer")
        .lean();
      if (!doc) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      return NextResponse.json(doc);
    }

    const doc = await SavedExperienceLetter.findById(id)
      .select("pdfBuffer employeeName refNo")
      .lean();
    if (!doc?.pdfBuffer) {
      return new NextResponse("Not found", { status: 404 });
    }

    const buf = documentPdfToBuffer(doc.pdfBuffer);
    const name = `Experience_Letter_${(doc.employeeName || "document").replace(/[^\w\s.-]+/g, "_").slice(0, 80)}.pdf`;

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(name)}"`,
      },
    });
  } catch {
    return new NextResponse("Error", { status: 500 });
  }
}
