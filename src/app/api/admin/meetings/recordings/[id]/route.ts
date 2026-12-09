import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireAuth } from "@/lib/apiAuth";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import { deleteRecordingObject, getSignedRecordingUrl } from "@/lib/meetings/storage";
import { retryRecordingNow } from "@/lib/meetings/jobs";
import { logAudit, getClientIp } from "@/lib/audit";
import { Meeting, MeetingRecording } from "@/models/meetings/MeetingModels";

export async function GET(request: Request, ctx: RouteContext<"/api/admin/meetings/recordings/[id]">) {
  const auth = await requireAuth(["Admin", "HR"]);
  if ("error" in auth) return auth.error;
  if (auth.user.chatOnly) return jsonError("Forbidden", 403);

  try {
    const { id } = await ctx.params;
    const url = new URL(request.url);
    const isDownload = url.searchParams.get("download") === "1";

    await ensureMeetingSchema();
    const recording = await MeetingRecording.findOne({ _id: id, deletedAt: null }).lean();
    if (!recording) return jsonError("Recording not found", 404);
    if (recording.status !== "completed" || !recording.storageKey) {
      return jsonError("Recording file is not ready yet.", 400);
    }

    const signedUrl = await getSignedRecordingUrl(String(recording.storageKey), {
      expiresInSeconds: 300,
      downloadFilename: isDownload
        ? `meeting-${String(recording.customerName || recording.meetingId).replace(/\s+/g, "-")}-${String(recording._id).slice(-6)}.mp4`
        : undefined,
    });

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: isDownload ? "download" : "view",
      module: "meeting",
      entityId: id,
      details: `${isDownload ? "Downloaded" : "Played"} recording for ${recording.customerName || recording.meetingId}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({
      url: signedUrl,
      expiresInSeconds: 300,
      mimeType: recording.mimeType || "video/mp4",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/admin/meetings/recordings/[id]">) {
  const auth = await requireAuth(["Admin", "HR"]);
  if ("error" in auth) return auth.error;
  if (auth.user.chatOnly) return jsonError("Forbidden", 403);

  try {
    const { id } = await ctx.params;
    await ensureMeetingSchema();

    const recording = await MeetingRecording.findOne({ _id: id, deletedAt: null });
    if (!recording) return jsonError("Recording not found", 404);

    if (recording.storageKey) {
      await deleteRecordingObject(String(recording.storageKey)).catch(() => {});
    }

    recording.deletedAt = new Date();
    recording.deletedBy = auth.user.userId;
    await recording.save();

    await Meeting.findOneAndUpdate(
      { _id: recording.meetingId, deletedAt: null },
      { recordingStatus: "not_started" },
    );

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "delete",
      module: "meeting",
      entityId: id,
      details: `Deleted recording for ${recording.customerName || recording.meetingId}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, ctx: RouteContext<"/api/admin/meetings/recordings/[id]">) {
  const auth = await requireAuth(["Admin", "HR"]);
  if ("error" in auth) return auth.error;
  if (auth.user.chatOnly) return jsonError("Forbidden", 403);

  try {
    const { id } = await ctx.params;
    const result = await retryRecordingNow(id);

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "update",
      module: "meeting",
      entityId: id,
      details: `Recording retry/sync triggered (${result.action})`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
