import { NextResponse } from "next/server";
import connectDB, { isValidId } from "@/lib/mysql";
import SavedOtherDocument from "@/lib/models/SavedOtherDocument";
import { documentPdfToBuffer } from "@/lib/pdfBuffer";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: RouteCtx) {
  const { id } = await ctx.params;
  if (!isValidId(id)) {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    await connectDB();
    const doc = await SavedOtherDocument.findById(id)
      .select("pdfBuffer title issuedToName")
      .lean();
    if (!doc?.pdfBuffer) {
      return new NextResponse("Not found", { status: 404 });
    }

    const buf = documentPdfToBuffer(doc.pdfBuffer);
    const fileName = (doc.issuedToName || doc.title || "document").replace(/[^\w\s.-]+/g, "_");

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(fileName)}.pdf"`,
      },
    });
  } catch {
    return new NextResponse("Error", { status: 500 });
  }
}
