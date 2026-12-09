import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireModuleAuth, mapDocs } from "@/lib/modules/apiHelpers";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import { startOrQueueMeetingRecording } from "@/lib/meetings/jobs";
import { removeLiveKitParticipant } from "@/lib/meetings/livekit";
import { logAudit, getClientIp } from "@/lib/audit";
import { Meeting, MeetingParticipant, MeetingRecording } from "@/models/meetings/MeetingModels";

const waitingActionSchema = z.object({
  participantId: z.string().min(1),
  action: z.enum(["approve", "reject"]),
});

export async function GET(_request: Request, ctx: RouteContext<"/api/meetings/[id]/waiting-room">) {
  const auth = await requireModuleAuth("meeting");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    await ensureMeetingSchema();

    const meeting = await Meeting.findOne({ _id: id, deletedAt: null }).lean();
    if (!meeting) return jsonError("Meeting not found", 404);

    const isSuper = auth.user.role === "Admin" || auth.user.role === "HR";
    if (!isSuper && String(meeting.employeeId) !== auth.user.userId) {
      return jsonError("Forbidden", 403);
    }

    const [participants, recording] = await Promise.all([
      MeetingParticipant.find({ meetingId: id }).sort({ createdAt: 1 }).lean(),
      MeetingRecording.findOne({ meetingId: id, deletedAt: null })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const mapped = mapDocs(participants);
    return NextResponse.json({
      waiting: mapped.filter((p) => p.waitingStatus === "waiting"),
      admitted: mapped.filter((p) => p.waitingStatus === "approved" && !p.leftAt),
      allParticipants: mapped,
      meetingStatus: meeting.status,
      recordingConsent: Boolean(meeting.recordingConsent),
      recordingStatus: recording?.status || meeting.recordingStatus || "not_started",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, ctx: RouteContext<"/api/meetings/[id]/waiting-room">) {
  const auth = await requireModuleAuth("meeting");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    const parsed = waitingActionSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid waiting room action", 400);

    await ensureMeetingSchema();
    const meeting = await Meeting.findOne({ _id: id, deletedAt: null });
    if (!meeting) return jsonError("Meeting not found", 404);

    const isSuper = auth.user.role === "Admin" || auth.user.role === "HR";
    if (!isSuper && String(meeting.employeeId) !== auth.user.userId) {
      return jsonError("Forbidden", 403);
    }

    const participant = await MeetingParticipant.findOne({
      _id: parsed.data.participantId,
      meetingId: id,
    });
    if (!participant) return jsonError("Participant not found", 404);

    const now = new Date();
    if (parsed.data.action === "approve") {
      participant.waitingStatus = "approved";
      participant.admittedBy = auth.user.userId;
      participant.admittedAt = now;
      await participant.save();

      if (meeting.status === "Scheduled" || meeting.status === "Waiting") {
        meeting.status = "Live";
        if (!meeting.startedAt) meeting.startedAt = now;
        await meeting.save();
      }

      if (meeting.recordingConsent && participant.consentGiven) {
        try {
          await startOrQueueMeetingRecording(id);
        } catch {
          // Recording errors are tracked asynchronously in meeting_recordings
        }
      }
    } else {
      participant.waitingStatus = "rejected";
      participant.leftAt = now;
      await participant.save();
      await removeLiveKitParticipant(String(meeting.roomName), String(participant.identity));
    }

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: parsed.data.action === "approve" ? "approve" : "reject",
      module: "meeting",
      entityId: id,
      details: `${parsed.data.action === "approve" ? "Admitted" : "Rejected"} participant ${participant.displayName}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({
      participant: { ...participant.toObject(), _id: String(participant._id) },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
