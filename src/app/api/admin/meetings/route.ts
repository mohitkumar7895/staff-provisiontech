import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireAuth } from "@/lib/apiAuth";
import { buildSoftDeleteFilter, parseListQuery, paginated, skip } from "@/lib/modules/query";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import { processPendingMeetingJobs } from "@/lib/meetings/jobs";
import { getMeetingPublicBaseUrl } from "@/lib/meetings/config";
import Employee from "@/models/Employee";
import {
  Meeting,
  MeetingParticipant,
  MeetingRecording,
} from "@/models/meetings/MeetingModels";

export async function GET(request: Request) {
  const auth = await requireAuth(["Admin", "HR"]);
  if ("error" in auth) return auth.error;
  if (auth.user.chatOnly) return jsonError("Forbidden", 403);

  try {
    await ensureMeetingSchema();
    // Opportunistically process any due background retry/sync/retention jobs
    await processPendingMeetingJobs().catch(() => {});

    const url = new URL(request.url);
    const q = parseListQuery(request.url);
    const employeeId = url.searchParams.get("employeeId")?.trim() || "";
    const customer = url.searchParams.get("customer")?.trim() || "";
    const dateFrom = url.searchParams.get("dateFrom")?.trim() || "";
    const dateTo = url.searchParams.get("dateTo")?.trim() || "";
    const status = url.searchParams.get("status")?.trim() || "All";
    const baseUrl = getMeetingPublicBaseUrl(request);

    // Overall KPI stats
    const baseActive = buildSoftDeleteFilter(false);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const [
      totalMeetings,
      todayMeetings,
      liveMeetings,
      upcomingMeetings,
      completedMeetings,
      cancelledMeetings,
      employees,
    ] = await Promise.all([
      Meeting.countDocuments(baseActive),
      Meeting.countDocuments({
        ...baseActive,
        scheduledAt: { $gte: startOfToday, $lte: endOfToday },
      }),
      Meeting.countDocuments({ ...baseActive, status: { $in: ["Live", "Waiting"] } }),
      Meeting.countDocuments({ ...baseActive, status: "Scheduled" }),
      Meeting.countDocuments({ ...baseActive, status: "Completed" }),
      Meeting.countDocuments({ ...baseActive, status: "Cancelled" }),
      Employee.find({}).select("_id employeeName designation accessRole").sort({ employeeName: 1 }).lean(),
    ]);

    const filter: Record<string, unknown> = { ...baseActive };
    if (employeeId) filter.employeeId = employeeId;
    if (status && status !== "All") filter.status = status;

    if (customer) {
      const custRx = { $regex: customer, $options: "i" };
      filter.$and = [
        ...((filter.$and as unknown[]) || []),
        {
          $or: [{ customerName: custRx }, { customerMobile: custRx }, { customerEmail: custRx }],
        },
      ];
    }

    if (q.search?.trim()) {
      const rx = { $regex: q.search.trim(), $options: "i" };
      filter.$and = [
        ...((filter.$and as unknown[]) || []),
        {
          $or: [
            { title: rx },
            { employeeName: rx },
            { customerName: rx },
            { customerMobile: rx },
            { customerEmail: rx },
          ],
        },
      ];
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
      if (Object.keys(dateCond).length > 0) {
        filter.scheduledAt = dateCond;
      }
    }

    const total = await Meeting.countDocuments(filter);
    const meetings = await Meeting.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip(q.page, q.limit))
      .limit(q.limit)
      .lean();

    const meetingIds = meetings.map((m) => String(m._id));
    const [participants, recordings] = await Promise.all([
      meetingIds.length
        ? MeetingParticipant.find({ meetingId: { $in: meetingIds } }).sort({ createdAt: 1 }).lean()
        : [],
      meetingIds.length
        ? MeetingRecording.find({ meetingId: { $in: meetingIds }, deletedAt: null })
            .sort({ createdAt: -1 })
            .lean()
        : [],
    ]);

    const partsByMeeting = new Map<string, Array<Record<string, unknown>>>();
    for (const p of participants) {
      const mid = String(p.meetingId);
      const arr = partsByMeeting.get(mid) || [];
      arr.push({ ...p, _id: String(p._id) });
      partsByMeeting.set(mid, arr);
    }

    const recsByMeeting = new Map<string, Array<Record<string, unknown>>>();
    for (const r of recordings) {
      const mid = String(r.meetingId);
      const arr = recsByMeeting.get(mid) || [];
      arr.push({ ...r, _id: String(r._id) });
      recsByMeeting.set(mid, arr);
    }

    const items = meetings.map((m) => {
      const id = String(m._id);
      return {
        ...m,
        _id: id,
        joinUrl: `${baseUrl}/meet/${m.joinToken}`,
        participants: partsByMeeting.get(id) || [],
        recordings: recsByMeeting.get(id) || [],
      };
    });

    return NextResponse.json({
      ...paginated(items, q.page, q.limit, total),
      stats: {
        totalMeetings,
        todayMeetings,
        liveMeetings,
        upcomingMeetings,
        completedMeetings,
        cancelledMeetings,
      },
      employees: employees.map((e) => ({
        _id: String(e._id),
        employeeName: String(e.employeeName || ""),
        designation: String(e.designation || ""),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
