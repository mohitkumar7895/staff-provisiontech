import { NextResponse } from "next/server";
import { verifyLiveKitWebhook } from "@/lib/meetings/livekit";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import {
  stopMeetingRecordingIfActive,
  syncRecordingFromEgressInfo,
} from "@/lib/meetings/jobs";
import { Meeting, MeetingParticipant } from "@/models/meetings/MeetingModels";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const authHeader =
      request.headers.get("authorization") || request.headers.get("Authorization") || "";

    if (!authHeader) {
      return NextResponse.json({ error: "Missing Authorization header" }, { status: 401 });
    }

    const event = await verifyLiveKitWebhook(rawBody, authHeader);
    await ensureMeetingSchema();

    const roomName = event.room?.name || "";
    const now = new Date();

    if (event.event === "room_started" && roomName) {
      await Meeting.findOneAndUpdate(
        { roomName, deletedAt: null, status: { $in: ["Scheduled", "Waiting"] } },
        { status: "Live", startedAt: now },
      );
    } else if (event.event === "participant_joined" && roomName && event.participant?.identity) {
      const meeting = await Meeting.findOne({ roomName, deletedAt: null }).lean();
      if (meeting) {
        await MeetingParticipant.findOneAndUpdate(
          { meetingId: String(meeting._id), identity: event.participant.identity },
          { joinedAt: now, leftAt: null },
        );
      }
    } else if (event.event === "participant_left" && roomName && event.participant?.identity) {
      const meeting = await Meeting.findOne({ roomName, deletedAt: null }).lean();
      if (meeting) {
        await MeetingParticipant.findOneAndUpdate(
          { meetingId: String(meeting._id), identity: event.participant.identity },
          { leftAt: now },
        );
      }
    } else if (event.event === "room_finished" && roomName) {
      const meeting = await Meeting.findOne({ roomName, deletedAt: null });
      if (meeting && meeting.status !== "Cancelled" && meeting.status !== "Completed") {
        meeting.status = "Completed";
        meeting.endedAt = now;
        if (meeting.startedAt) {
          meeting.durationSeconds = Math.max(
            0,
            Math.round((now.getTime() - new Date(meeting.startedAt).getTime()) / 1000),
          );
        }
        await meeting.save();
        await stopMeetingRecordingIfActive(String(meeting._id));
      }
    } else if (
      (event.event === "egress_started" ||
        event.event === "egress_updated" ||
        event.event === "egress_ended") &&
      event.egressInfo
    ) {
      await syncRecordingFromEgressInfo(event.egressInfo);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Webhook verification failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
