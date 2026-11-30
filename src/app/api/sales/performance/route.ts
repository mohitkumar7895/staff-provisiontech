import { NextResponse } from "next/server";
import connectDB from "@/lib/mysql";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireAuth } from "@/lib/apiAuth";
import Employee from "@/models/Employee";
import Client from "@/models/Client";
import Lead from "@/models/modules/Lead";
import { mapClientListItem } from "@/lib/clients";
import {
  buildPrizeProgress,
  buildTeamPerformance,
  computeSalesStats,
} from "@/lib/modules/salesPerformance";

export async function GET(request: Request) {
  const auth = await requireAuth(["Admin", "HR", "TL", "Employee"]);
  if ("error" in auth) return auth.error;

  try {
    await connectDB();
    const url = new URL(request.url);
    const requestedEmployeeId = url.searchParams.get("employeeId");
    const scope = url.searchParams.get("scope") || "me"; // me | team

    const isManager = auth.user.role === "Admin" || auth.user.role === "HR" || auth.user.role === "TL";

    if (scope === "team") {
      if (!isManager) return jsonError("Forbidden", 403);
      const team = await buildTeamPerformance();
      return NextResponse.json({
        scope: "team",
        team,
        summary: {
          people: team.length,
          totalCustomers: team.reduce((s, r) => s + r.stats.customers, 0),
          totalPaymentsReceived: team.reduce((s, r) => s + r.stats.paymentsReceived, 0),
          totalSalesValue: team.reduce((s, r) => s + r.stats.salesValue, 0),
          totalDue: team.reduce((s, r) => s + r.stats.paymentsDue, 0),
          totalPrizesAchieved: team.reduce((s, r) => s + r.prizesAchieved, 0),
        },
      });
    }

    // personal / single employee
    let employeeId = auth.user.userId;
    if (requestedEmployeeId) {
      if (!isManager && requestedEmployeeId !== auth.user.userId) {
        return jsonError("You can only view your own sales performance", 403);
      }
      employeeId = requestedEmployeeId;
    }

    const [stats, prizes, monthlyStats, empDoc, assignedClients, assignedLeads] = await Promise.all([
      computeSalesStats(employeeId, "all_time"),
      buildPrizeProgress(employeeId),
      computeSalesStats(employeeId, "monthly"),
      Employee.findById(employeeId).select("employeeName designation accessRole").lean().catch(() => null),
      Client.find({ assignedStaffId: employeeId, deletedAt: null })
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean(),
      Lead.find({ assignedTo: employeeId, deletedAt: null, convertedClientId: { $in: [null, ""] } })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);

    const resolvedName =
      (empDoc as { employeeName?: string } | null)?.employeeName ||
      (employeeId === auth.user.userId ? auth.user.name || auth.user.email || "" : "Sales Employee");

    return NextResponse.json({
      scope: "me",
      employeeId,
      employeeName: resolvedName,
      designation: (empDoc as { designation?: string } | null)?.designation || "",
      stats,
      monthlyStats,
      prizes,
      prizesAchieved: prizes.filter((p) => p.achieved).length,
      prizesTotal: prizes.length,
      nextPrize: prizes.find((p) => !p.achieved) || null,
      customers: assignedClients.map((c) => mapClientListItem(c as Record<string, unknown>)),
      activeLeads: assignedLeads.map((l) => ({
        _id: String(l._id),
        name: String(l.name || ""),
        phone: String(l.phone || ""),
        domainName: String(l.domainName || ""),
        websitePlan: String(l.websitePlan || ""),
        workingDetails: String(l.workingDetails || ""),
        totalAmount: Number(l.totalAmount ?? l.expectedValue ?? 0),
        status: String(l.status || "New"),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
