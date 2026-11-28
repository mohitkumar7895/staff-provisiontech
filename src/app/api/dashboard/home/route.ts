import { NextResponse } from "next/server";
import connectDB, { getDatabaseIssue } from "@/lib/mysql";
import SavedPdf from "@/lib/models/SavedPdf";
import type { DashboardItem } from "@/lib/dashboardTypes";
import { normalizeDocumentKind } from "@/lib/formTypes";
import Employee from "@/models/Employee";
import { getAuthFromCookies } from "@/lib/auth";

const HOME_CACHE_TTL_MS = 10_000;
const homeCache = new Map<string, { payload: unknown; expiresAt: number }>();

export async function GET() {
  const auth = await getAuthFromCookies();
  const cacheKey = auth?.role === "TL" ? `TL:${auth.email}` : "ALL";
  const now = Date.now();
  const hit = homeCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return NextResponse.json(hit.payload, {
      headers: { "Cache-Control": "private, max-age=10" },
    });
  }

  try {
    await connectDB();

    const rows = await SavedPdf.find()
      .sort({ createdAt: -1 })
      .limit(25)
      .select("-pdfBuffer")
      .lean();

    const items: DashboardItem[] = rows.map((r) => ({
      id: String(r._id),
      title: r.title,
      documentKind: normalizeDocumentKind(r.documentKind),
      storage: "remote",
      refNo: r.form?.refNo,
      name: r.form?.name,
      createdAt:
        r.createdAt instanceof Date
          ? r.createdAt.toISOString()
          : String(r.createdAt),
      mailSentAt:
        r.mailSentAt instanceof Date
          ? r.mailSentAt.toISOString()
          : r.mailSentAt
            ? String(r.mailSentAt)
            : undefined,
      mailError: r.mailError || undefined,
      lastMailTo: r.lastMailTo || undefined,
    }));

    const filter: Record<string, unknown> = {};
    if (auth?.role === "TL") {
      filter["reportingTL.email"] = auth.email;
    }

    const roleCounts = { Admin: 0, Employee: 0, TL: 0, HR: 0 };

    const [employeeTotal, roleRaw, recentRows] = await Promise.all([
      Employee.countDocuments(filter),
      Employee.aggregate([
        { $match: filter },
        { $group: { _id: "$accessRole", count: { $sum: 1 } } },
      ]),
      Employee.find(filter)
        .sort({ createdAt: -1 })
        .limit(5)
        .select("employeeName accessRole designation")
        .lean(),
    ]);

    for (const row of roleRaw) {
      if (row._id in roleCounts) {
        roleCounts[row._id as keyof typeof roleCounts] = row.count;
      }
    }

    const recentEmployees = recentRows.map((emp) => ({
      id: String(emp._id),
      name: emp.employeeName,
      role: emp.accessRole,
      designation: emp.designation,
    }));

    const payload = {
      items,
      error: null,
      employeeTotal,
      roleCounts,
      recentEmployees,
    };
    homeCache.set(cacheKey, { payload, expiresAt: Date.now() + HOME_CACHE_TTL_MS });

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "private, max-age=10" },
    });
  } catch (cause) {
    return NextResponse.json({
      items: [] as DashboardItem[],
      error: getDatabaseIssue(cause).message,
      employeeTotal: 0,
      roleCounts: { Admin: 0, Employee: 0, TL: 0, HR: 0 },
      recentEmployees: [],
    });
  }
}
