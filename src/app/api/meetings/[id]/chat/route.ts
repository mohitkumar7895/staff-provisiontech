import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { getAuthFromCookies } from "@/lib/auth";
import { mapDocs } from "@/lib/modules/apiHelpers";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import { Meeting, MeetingChatMessage, MeetingParticipant } from "@/models/meetings/MeetingModels";

const chatMsgSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  participantId: z.string().optional(),
  joinToken: z.string().optional(),
});

async function resolveChatActor(request: Request, meetingId: string, bodyToken?: string, bodyParticipantId?: string) {
  const auth = await getAuthFromCookies();
  if (auth && !auth.chatOnly) {
    const meeting = await Meeting.findOne({ _id: meetingId, deletedAt: null }).lean();
    if (!meeting) return { error: jsonError("Meeting not found", 404) };
    const isSuper = auth.role === "Admin" || auth.role === "HR";
    if (!isSuper && String(meeting.employeeId) !== auth.userId) {
      return { error: jsonError("Forbidden", 403) };
    }
    return {
      identity: `host-${auth.userId}`,
      name: auth.name || auth.email || "Host",
      role: isSuper ? "admin" : "employee",
    };
  }

  const url = new URL(request.url);
  const joinToken = bodyToken || request.headers.get("x-meeting-token") || url.searchParams.get("token") || "";
  const participantId =
    bodyParticipantId || request.headers.get("x-meeting-participant") || url.searchParams.get("participantId") || "";

  if (!joinToken || !participantId) {
    return { error: jsonError("Unauthorized", 401) };
  }

  const meeting = await Meeting.findOne({ _id: meetingId, joinToken, deletedAt: null }).lean();
  if (!meeting) return { error: jsonError("Invalid meeting token", 403) };

  const participant = await MeetingParticipant.findOne({
    _id: participantId,
    meetingId,
    waitingStatus: "approved",
  }).lean();
  if (!participant) return { error: jsonError("Not admitted to this meeting", 403) };

  return {
    identity: String(participant.identity),
    name: String(participant.displayName),
    role: "customer",
  };
}

export async function GET(request: Request, ctx: RouteContext<"/api/meetings/[id]/chat">) {
  try {
    const { id } = await ctx.params;
    await ensureMeetingSchema();

    const actor = await resolveChatActor(request, id);
    if ("error" in actor) return actor.error;

    const messages = await MeetingChatMessage.find({ meetingId: id })
      .sort({ createdAt: 1 })
      .limit(250)
      .lean();

    return NextResponse.json({ items: mapDocs(messages) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, ctx: RouteContext<"/api/meetings/[id]/chat">) {
  try {
    const { id } = await ctx.params;
    const body = await request.json();
    const parsed = chatMsgSchema.safeParse(body);
    if (!parsed.success) return jsonError("Message is required", 400);

    await ensureMeetingSchema();

    const actor = await resolveChatActor(
      request,
      id,
      parsed.data.joinToken,
      parsed.data.participantId,
    );
    if ("error" in actor) return actor.error;

    const msg = await MeetingChatMessage.create({
      meetingId: id,
      senderIdentity: actor.identity,
      senderName: actor.name,
      senderRole: actor.role,
      message: parsed.data.message,
    });

    return NextResponse.json(
      { item: { ...msg.toObject(), _id: String(msg._id) } },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
