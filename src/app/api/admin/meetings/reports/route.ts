import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireAuth } from "@/lib/apiAuth";
import { buildSoftDeleteFilter } from "@/lib/modules/query";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import { Meeting, MeetingRecording } from "@/models/meetings/MeetingModels";

function formatDurationHuman(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${rem}s`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
}

function fmtDateOnly(val: unknown): string {
  if (!val) return "";
  const d = new Date(val as string | Date);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function fmtTimeOnly(val: unknown): string {
  if (!val) return "";
  const d = new Date(val as string | Date);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function escapeCsvCell(v: unknown): string {
  const s = String(v ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const auth = await requireAuth(["Admin", "HR"]);
  if ("error" in auth) return auth.error;
  if (auth.user.chatOnly) return jsonError("Forbidden", 403);

  try {
    await ensureMeetingSchema();
    const url = new URL(request.url);
    const format = (url.searchParams.get("format") || "json").toLowerCase();
    const employeeId = url.searchParams.get("employeeId")?.trim() || "";
    const customer = url.searchParams.get("customer")?.trim() || "";
    const dateFrom = url.searchParams.get("dateFrom")?.trim() || "";
    const dateTo = url.searchParams.get("dateTo")?.trim() || "";
    const status = url.searchParams.get("status")?.trim() || "All";

    const filter: Record<string, unknown> = { ...buildSoftDeleteFilter(false) };
    if (employeeId) filter.employeeId = employeeId;
    if (status && status !== "All") filter.status = status;
    if (customer) {
      const rx = { $regex: customer, $options: "i" };
      filter.$or = [{ customerName: rx }, { customerMobile: rx }, { customerEmail: rx }];
    }
    if (dateFrom || dateTo) {
      const dateCond: Record<string, Date> = {};
      if (dateFrom) {
        const d = new Date(dateFrom);
        if (!Number.isNaN(d.getTime())) dateCond.$gte = d;
      }
      if (dateTo) {
        const d = new Date(dateTo);
        if (!Number.isNaN(d.getTime())) {
          d.setHours(23, 59, 59, 999);
          dateCond.$lte = d;
        }
      }
      if (Object.keys(dateCond).length > 0) filter.scheduledAt = dateCond;
    }

    const meetings = await Meeting.find(filter).sort({ createdAt: -1 }).limit(1000).lean();
    const meetingIds = meetings.map((m) => String(m._id));
    const recordings = meetingIds.length
      ? await MeetingRecording.find({ meetingId: { $in: meetingIds }, deletedAt: null }).lean()
      : [];

    const recMap = new Map<string, { status: string; duration: number }>();
    for (const r of recordings) {
      const mid = String(r.meetingId);
      const curr = recMap.get(mid);
      if (!curr || r.status === "completed") {
        recMap.set(mid, {
          status: String(r.status || "processing"),
          duration: Number(r.durationSeconds || 0),
        });
      }
    }

    const rows = meetings.map((m) => {
      const rec = recMap.get(String(m._id));
      const recordingAvailability =
        rec?.status === "completed"
          ? "Available"
          : rec?.status === "recording" || rec?.status === "processing"
            ? "Processing"
            : rec?.status === "failed"
              ? "Failed"
              : "Not Recorded";

      const durationSec = Number(m.durationSeconds || rec?.duration || 0);

      return {
        meetingId: String(m._id),
        employeeName: String(m.employeeName || ""),
        customerName: String(m.customerName || ""),
        customerMobile: String(m.customerMobile || ""),
        meetingDate: fmtDateOnly(m.scheduledAt || m.startedAt || m.createdAt),
        joiningTime: fmtTimeOnly(m.startedAt),
        endingTime: fmtTimeOnly(m.endedAt),
        totalDuration: formatDurationHuman(durationSec),
        meetingStatus: String(m.status || ""),
        recordingAvailability,
        employeeRemarks: String(m.employeeRemarks || m.notes || ""),
      };
    });

    if (format === "csv") {
      const headers = [
        "Employee Name",
        "Customer Name",
        "Customer Mobile Number",
        "Meeting Date",
        "Joining Time",
        "Ending Time",
        "Total Duration",
        "Meeting Status",
        "Recording Availability",
        "Employee Remarks",
      ];
      const csvLines = [
        headers.map(escapeCsvCell).join(","),
        ...rows.map((r) =>
          [
            r.employeeName,
            r.customerName,
            r.customerMobile,
            r.meetingDate,
            r.joiningTime,
            r.endingTime,
            r.totalDuration,
            r.meetingStatus,
            r.recordingAvailability,
            r.employeeRemarks,
          ]
            .map(escapeCsvCell)
            .join(","),
        ),
      ];

      return new NextResponse(csvLines.join("\r\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="meeting-report-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    if (format === "xlsx" || format === "excel") {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Meeting Report");
      sheet.columns = [
        { header: "Employee Name", key: "employeeName", width: 22 },
        { header: "Customer Name", key: "customerName", width: 22 },
        { header: "Customer Mobile Number", key: "customerMobile", width: 18 },
        { header: "Meeting Date", key: "meetingDate", width: 14 },
        { header: "Joining Time", key: "joiningTime", width: 15 },
        { header: "Ending Time", key: "endingTime", width: 15 },
        { header: "Total Duration", key: "totalDuration", width: 15 },
        { header: "Meeting Status", key: "meetingStatus", width: 15 },
        { header: "Recording Availability", key: "recordingAvailability", width: 20 },
        { header: "Employee Remarks", key: "employeeRemarks", width: 35 },
      ];

      sheet.getRow(1).font = { bold: true };
      rows.forEach((r) => sheet.addRow(r));

      const buffer = await workbook.xlsx.writeBuffer();
      return new NextResponse(buffer as ArrayBuffer, {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="meeting-report-${new Date().toISOString().slice(0, 10)}.xlsx"`,
        },
      });
    }

    return NextResponse.json({ items: rows });
  } catch (error) {
    return handleApiError(error);
  }
}
