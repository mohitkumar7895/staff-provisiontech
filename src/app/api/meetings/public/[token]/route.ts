import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import {
  customerJoinSchema,
  getLiveKitConfig,
  getMeetingPublicBrandName,
} from "@/lib/meetings/config";
import { createMeetingParticipantToken, ensureLiveKitRoom } from "@/lib/meetings/livekit";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import { createNotification } from "@/lib/notifications";
import { getClientIp } from "@/lib/audit";
import { Meeting, MeetingParticipant, MeetingRecording } from "@/models/meetings/MeetingModels";

export async function GET(request: Request, ctx: RouteContext<"/api/meetings/public/[token]">) {
  try {
    const { token } = await ctx.params;
    await ensureMeetingSchema();

    const meeting = await Meeting.findOne({ joinToken: token, deletedAt: null }).lean();
    if (!meeting) {
      return jsonError("This meeting link is invalid or no longer exists.", 404);
    }

    const now = Date.now();
    const expired = new Date(meeting.linkExpiresAt as string | Date).getTime() < now;
    if (expired && meeting.status !== "Live") {
      return jsonError("This meeting link has expired. Please request a new link.", 410);
    }

    const url = new URL(request.url);
    const participantId = url.searchParams.get("participantId")?.trim();

    const latestRec = await MeetingRecording.findOne({
      meetingId: String(meeting._id),
      deletedAt: null,
    })
      .sort({ createdAt: -1 })
      .lean();

    const lk = getLiveKitConfig();
    const recordingStatus = latestRec?.status || meeting.recordingStatus || "not_started";
    const publicBrandName = getMeetingPublicBrandName();

    const basePayload = {
      meeting: {
        _id: String(meeting._id),
        title: String(meeting.title || ""),
        description: String(meeting.description || ""),
        employeeName: String(meeting.employeeName || "Host"),
        customerName: String(meeting.customerName || ""),
        status: String(meeting.status || "Scheduled"),
        scheduledAt: meeting.scheduledAt,
        recordingConsent: Boolean(meeting.recordingConsent),
        recordingStatus,
      },
      company: {
        name: publicBrandName,
        logo: null,
      },
      livekitConfigured: lk.configured,
    };

    if (!participantId) {
      return NextResponse.json(basePayload);
    }

    const participant = await MeetingParticipant.findOne({
      _id: participantId,
      meetingId: String(meeting._id),
    }).lean();

    if (!participant) {
      return NextResponse.json({
        ...basePayload,
        participant: null,
      });
    }

    if (
      participant.waitingStatus === "approved" &&
      meeting.status !== "Completed" &&
      meeting.status !== "Cancelled"
    ) {
      if (!lk.configured) {
        return jsonError(
          "Video meeting server is not configured yet. Please contact the host.",
          503,
        );
      }

      await ensureLiveKitRoom(String(meeting.roomName), {
        meetingId: String(meeting._id),
        title: String(meeting.title),
      });

      const lkToken = await createMeetingParticipantToken({
        roomName: String(meeting.roomName),
        identity: String(participant.identity),
        name: String(participant.displayName),
        isHost: false,
        metadata: {
          role: "customer",
          meetingId: String(meeting._id),
        },
      });

      return NextResponse.json({
        ...basePayload,
        participant: {
          _id: String(participant._id),
          waitingStatus: participant.waitingStatus,
          displayName: participant.displayName,
          identity: participant.identity,
          consentGiven: Boolean(participant.consentGiven),
        },
        roomAccess: {
          token: lkToken,
          wsUrl: lk.wsUrl,
          roomName: String(meeting.roomName),
        },
      });
    }

    return NextResponse.json({
      ...basePayload,
      participant: {
        _id: String(participant._id),
        waitingStatus: participant.waitingStatus,
        displayName: participant.displayName,
        identity: participant.identity,
        consentGiven: Boolean(participant.consentGiven),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, ctx: RouteContext<"/api/meetings/public/[token]">) {
  try {
    const { token } = await ctx.params;
    const body = await request.json();
    const parsed = customerJoinSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid join request", 400);
    }

    await ensureMeetingSchema();
    const meeting = await Meeting.findOne({ joinToken: token, deletedAt: null });
    if (!meeting) {
      return jsonError("Invalid meeting link.", 404);
    }

    if (meeting.status === "Completed" || meeting.status === "Cancelled") {
      return jsonError(`This meeting is ${meeting.status.toLowerCase()}.`, 400);
    }

    if (new Date(meeting.linkExpiresAt as string | Date).getTime() < Date.now() && meeting.status !== "Live") {
      return jsonError("This meeting link has expired.", 410);
    }

    const lk = getLiveKitConfig();
    if (!lk.configured) {
      return jsonError(
        "LiveKit video server is not configured yet. Please contact the meeting host.",
        503,
      );
    }

    const now = new Date();
    const ua = (request.headers.get("user-agent") || "").slice(0, 240);
    const ip = getClientIp(request);

    let participant = parsed.data.participantId
      ? await MeetingParticipant.findOne({
          _id: parsed.data.participantId,
          meetingId: String(meeting._id),
        })
      : null;

    if (!participant) {
      const identity = `cust-${randomBytes(6).toString("hex")}`;
      participant = await MeetingParticipant.create({
        meetingId: meeting._id,
        participantType: "customer",
        identity,
        displayName: parsed.data.displayName,
        email: String(meeting.customerEmail || ""),
        mobile: String(meeting.customerMobile || ""),
        waitingStatus: "waiting",
        consentGiven: true,
        consentAt: now,
        ipAddress: ip,
        userAgent: ua,
      });

      if (meeting.status === "Scheduled") {
        meeting.status = "Waiting";
        await meeting.save();
      }

      await createNotification({
        title: "Customer in Waiting Room",
        message: `${parsed.data.displayName} is waiting to join "${meeting.title}".`,
        type: "general",
        link: `/meetings/room/${String(meeting._id)}`,
        entityModule: "meeting",
        entityId: String(meeting._id),
      });
    } else {
      participant.displayName = parsed.data.displayName;
      participant.consentGiven = true;
      participant.consentAt = participant.consentAt || now;
      if (participant.waitingStatus === "rejected") {
        participant.waitingStatus = "waiting";
      }
      participant.leftAt = null;
      participant.ipAddress = ip;
      participant.userAgent = ua;
      await participant.save();
    }

    let roomAccess: { token: string; wsUrl: string; roomName: string } | undefined;
    if (participant.waitingStatus === "approved") {
      await ensureLiveKitRoom(String(meeting.roomName), {
        meetingId: String(meeting._id),
        title: String(meeting.title),
      });
      const lkToken = await createMeetingParticipantToken({
        roomName: String(meeting.roomName),
        identity: String(participant.identity),
        name: String(participant.displayName),
        isHost: false,
        metadata: {
          role: "customer",
          meetingId: String(meeting._id),
        },
      });
      roomAccess = {
        token: lkToken,
        wsUrl: lk.wsUrl,
        roomName: String(meeting.roomName),
      };
    }

    return NextResponse.json({
      participant: {
        _id: String(participant._id),
        waitingStatus: participant.waitingStatus,
        displayName: participant.displayName,
        identity: participant.identity,
        consentGiven: Boolean(participant.consentGiven),
      },
      roomAccess,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
