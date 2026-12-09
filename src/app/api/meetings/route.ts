import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireModuleAuth, mapDocs } from "@/lib/modules/apiHelpers";
import { buildSoftDeleteFilter, parseListQuery, paginated, skip } from "@/lib/modules/query";
import {
  createMeetingSchema,
  generateMeetingJoinToken,
  generateMeetingRoomName,
  getDefaultRetentionDays,
  getMeetingPublicBaseUrl,
} from "@/lib/meetings/config";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import { logAudit, getClientIp } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";
import Employee from "@/models/Employee";
import {
  Meeting,
  MeetingParticipant,
  MeetingRecording,
} from "@/models/meetings/MeetingModels";

export async function GET(request: Request) {
  const auth = await requireModuleAuth("meeting");
  if ("error" in auth) return auth.error;

  try {
    await ensureMeetingSchema();
    const q = parseListQuery(request.url);
    const url = new URL(request.url);
    const tab = url.searchParams.get("tab") || "all"; // upcoming | completed | history | all
    const baseUrl = getMeetingPublicBaseUrl(request);

    const filter: Record<string, unknown> = {
      ...buildSoftDeleteFilter(false),
    };

    // Employees & TLs only access their own meetings
    const isSuper = auth.user.role === "Admin" || auth.user.role === "HR";
    const scope = url.searchParams.get("scope");
    if (!isSuper || scope !== "all") {
      filter.employeeId = auth.user.userId;
    }

    if (tab === "upcoming") {
      filter.status = { $in: ["Scheduled", "Waiting", "Live"] };
    } else if (tab === "completed") {
      filter.status = "Completed";
    } else if (tab === "history") {
      filter.status = { $in: ["Completed", "Cancelled"] };
    } else if (q.status && q.status !== "All") {
      filter.status = q.status;
    }

    if (q.search?.trim()) {
      const rx = { $regex: q.search.trim(), $options: "i" };
      filter.$or = [
        { title: rx },
        { customerName: rx },
        { customerMobile: rx },
        { customerEmail: rx },
        { employeeName: rx },
      ];
    }

    const total = await Meeting.countDocuments(filter);
    const rawItems = await Meeting.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip(q.page, q.limit))
      .limit(q.limit)
      .lean();

    const meetingIds = rawItems.map((m) => String(m._id));
    const [recordings, waitingParts] = await Promise.all([
      meetingIds.length
        ? MeetingRecording.find({ meetingId: { $in: meetingIds }, deletedAt: null })
            .sort({ createdAt: -1 })
            .lean()
        : [],
      meetingIds.length
        ? MeetingParticipant.find({
            meetingId: { $in: meetingIds },
            waitingStatus: "waiting",
          })
            .select("meetingId")
            .lean()
        : [],
    ]);

    const recByMeeting = new Map<string, Record<string, unknown>>();
    for (const r of recordings) {
      const mid = String(r.meetingId);
      if (!recByMeeting.has(mid)) {
        recByMeeting.set(mid, {
          _id: String(r._id),
          status: r.status,
          durationSeconds: Number(r.durationSeconds || 0),
          fileSizeBytes: Number(r.fileSizeBytes || 0),
        });
      }
    }

    const waitingCountByMeeting = new Map<string, number>();
    for (const p of waitingParts) {
      const mid = String(p.meetingId);
      waitingCountByMeeting.set(mid, (waitingCountByMeeting.get(mid) || 0) + 1);
    }

    const items = mapDocs(rawItems).map((m) => ({
      ...m,
      joinUrl: `${baseUrl}/meet/${m.joinToken}`,
      waitingCount: waitingCountByMeeting.get(m._id) || 0,
      recording: recByMeeting.get(m._id) || null,
    }));

    return NextResponse.json(paginated(items, q.page, q.limit, total));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const auth = await requireModuleAuth("meeting");
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = createMeetingSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid meeting data", 400);
    }

    await ensureMeetingSchema();

    const emp = await Employee.findById(auth.user.userId)
      .select("employeeName")
      .lean()
      .catch(() => null);
    const employeeName =
      (emp as { employeeName?: string } | null)?.employeeName ||
      auth.user.name ||
      auth.user.email ||
      "Employee";

    const roomName = generateMeetingRoomName();
    const joinToken = generateMeetingJoinToken();
    const now = new Date();
    const scheduledAt =
      parsed.data.meetingType === "scheduled" && parsed.data.scheduledAt
        ? new Date(parsed.data.scheduledAt)
        : now;

    if (Number.isNaN(scheduledAt.getTime())) {
      return jsonError("Invalid scheduled date/time", 400);
    }

    const validityHours = parsed.data.linkValidityHours ?? (parsed.data.meetingType === "instant" ? 24 : 72);
    const anchorTime = Math.max(now.getTime(), scheduledAt.getTime());
    const linkExpiresAt = new Date(anchorTime + validityHours * 60 * 60 * 1000);
    const retentionDays = parsed.data.retentionDays ?? getDefaultRetentionDays();

    const meeting = await Meeting.create({
      employeeId: auth.user.userId,
      employeeName,
      clientId: parsed.data.clientId || null,
      customerName: parsed.data.customerName,
      customerMobile: parsed.data.customerMobile,
      customerEmail: parsed.data.customerEmail || "",
      title: parsed.data.title,
      description: parsed.data.description || "",
      meetingType: parsed.data.meetingType,
      status: "Scheduled",
      roomName,
      joinToken,
      linkExpiresAt,
      scheduledAt,
      retentionDays,
      createdBy: auth.user.userId,
      updatedBy: auth.user.userId,
    });

    await MeetingParticipant.create({
      meetingId: meeting._id,
      participantType: auth.user.role === "Admin" || auth.user.role === "HR" ? "admin" : "employee",
      identity: `host-${auth.user.userId}`,
      displayName: employeeName,
      email: auth.user.email || "",
      waitingStatus: "approved",
      consentGiven: false,
    });

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "create",
      module: "meeting",
      entityId: String(meeting._id),
      details: `${parsed.data.meetingType === "instant" ? "Instant" : "Scheduled"} meeting created: ${meeting.title} (${meeting.customerName})`,
      ipAddress: getClientIp(request),
    });

    await createNotification({
      title: "New Meeting Created",
      message: `${employeeName} created a meeting with ${meeting.customerName}: ${meeting.title}`,
      type: "general",
      link: "/meetings",
      entityModule: "meeting",
      entityId: String(meeting._id),
    });

    const baseUrl = getMeetingPublicBaseUrl(request);
    return NextResponse.json(
      {
        item: {
          ...meeting.toObject(),
          _id: String(meeting._id),
          joinUrl: `${baseUrl}/meet/${meeting.joinToken}`,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
