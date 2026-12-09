import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireModuleAuth } from "@/lib/modules/apiHelpers";
import { getLiveKitConfig, getMeetingPublicBaseUrl } from "@/lib/meetings/config";
import { createMeetingParticipantToken, ensureLiveKitRoom } from "@/lib/meetings/livekit";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import { logAudit, getClientIp } from "@/lib/audit";
import Employee from "@/models/Employee";
import { Meeting, MeetingParticipant } from "@/models/meetings/MeetingModels";

export async function POST(request: Request, ctx: RouteContext<"/api/meetings/[id]/join">) {
  const auth = await requireModuleAuth("meeting");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    await ensureMeetingSchema();

    const meeting = await Meeting.findOne({ _id: id, deletedAt: null });
    if (!meeting) return jsonError("Meeting not found", 404);

    const isSuper = auth.user.role === "Admin" || auth.user.role === "HR";
    if (!isSuper && String(meeting.employeeId) !== auth.user.userId) {
      return jsonError("You can only join your own meetings", 403);
    }

    if (meeting.status === "Completed" || meeting.status === "Cancelled") {
      return jsonError(`This meeting is already ${meeting.status}.`, 400);
    }

    const lk = getLiveKitConfig();
    if (!lk.configured) {
      return jsonError(
        "LiveKit server is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET in environment variables.",
        503,
      );
    }

    const emp = await Employee.findById(auth.user.userId)
      .select("employeeName")
      .lean()
      .catch(() => null);
    const displayName =
      (emp as { employeeName?: string } | null)?.employeeName ||
      auth.user.name ||
      auth.user.email ||
      "Host";
    const identity = `host-${auth.user.userId}`;

    await ensureLiveKitRoom(String(meeting.roomName), {
      meetingId: String(meeting._id),
      title: String(meeting.title),
    });

    const token = await createMeetingParticipantToken({
      roomName: String(meeting.roomName),
      identity,
      name: displayName,
      isHost: true,
      metadata: {
        role: isSuper ? "admin" : "employee",
        meetingId: String(meeting._id),
      },
    });

    const now = new Date();
    const existingPart = await MeetingParticipant.findOne({
      meetingId: id,
      identity,
    });
    if (existingPart) {
      existingPart.displayName = displayName;
      existingPart.waitingStatus = "approved";
      if (!existingPart.joinedAt) existingPart.joinedAt = now;
      existingPart.leftAt = null;
      existingPart.ipAddress = getClientIp(request);
      await existingPart.save();
    } else {
      await MeetingParticipant.create({
        meetingId: id,
        participantType: isSuper ? "admin" : "employee",
        identity,
        displayName,
        email: auth.user.email || "",
        waitingStatus: "approved",
        admittedBy: auth.user.userId,
        admittedAt: now,
        joinedAt: now,
        ipAddress: getClientIp(request),
      });
    }

    if (meeting.status === "Scheduled" || meeting.status === "Waiting") {
      meeting.status = "Live";
      if (!meeting.startedAt) meeting.startedAt = now;
      meeting.updatedBy = auth.user.userId;
      await meeting.save();
    }

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "join",
      module: "meeting",
      entityId: id,
      details: `${displayName} joined meeting room: ${meeting.title}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({
      token,
      wsUrl: lk.wsUrl,
      roomName: String(meeting.roomName),
      participantIdentity: identity,
      participantName: displayName,
      meeting: {
        ...meeting.toObject(),
        _id: String(meeting._id),
        joinUrl: `${getMeetingPublicBaseUrl(request)}/meet/${meeting.joinToken}`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
