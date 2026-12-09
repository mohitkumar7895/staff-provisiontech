import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireModuleAuth } from "@/lib/modules/apiHelpers";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import {
  startOrQueueMeetingRecording,
  stopMeetingRecordingIfActive,
} from "@/lib/meetings/jobs";
import { logAudit, getClientIp } from "@/lib/audit";
import { Meeting, MeetingParticipant } from "@/models/meetings/MeetingModels";

const recordingActionSchema = z.object({
  action: z.enum(["consent_and_start", "stop"]),
  consentGiven: z.boolean().optional(),
});

export async function POST(request: Request, ctx: RouteContext<"/api/meetings/[id]/recording">) {
  const auth = await requireModuleAuth("meeting");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    const parsed = recordingActionSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid recording action", 400);

    await ensureMeetingSchema();
    const meeting = await Meeting.findOne({ _id: id, deletedAt: null });
    if (!meeting) return jsonError("Meeting not found", 404);

    const isSuper = auth.user.role === "Admin" || auth.user.role === "HR";
    if (!isSuper && String(meeting.employeeId) !== auth.user.userId) {
      return jsonError("You can only control recording on your own meetings", 403);
    }

    if (parsed.data.action === "stop") {
      await stopMeetingRecordingIfActive(id);
      return NextResponse.json({ ok: true, recordingStatus: "processing" });
    }

    if (!parsed.data.consentGiven && !meeting.recordingConsent) {
      return jsonError("Participants must give recording consent before recording starts.", 400);
    }

    const now = new Date();
    if (!meeting.recordingConsent) {
      meeting.recordingConsent = true;
      meeting.recordingConsentAt = now;
      await meeting.save();
    }

    await MeetingParticipant.updateMany(
      { meetingId: id, identity: `host-${auth.user.userId}` },
      { consentGiven: true, consentAt: now },
    );

    const res = await startOrQueueMeetingRecording(id);

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "record",
      module: "meeting",
      entityId: id,
      details: `Recording started after participant consent for meeting: ${meeting.title}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({
      ok: true,
      recording: res.recording,
      alreadyStarted: res.alreadyStarted,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
