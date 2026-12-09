import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/apiResponse";
import { requireModuleAuth, mapDocs } from "@/lib/modules/apiHelpers";
import {
  generateMeetingJoinToken,
  getLiveKitConfig,
  getMeetingPublicBaseUrl,
  getStorageConfig,
  updateMeetingSchema,
} from "@/lib/meetings/config";
import { ensureMeetingSchema } from "@/lib/meetings/schema";
import { stopMeetingRecordingIfActive } from "@/lib/meetings/jobs";
import { closeLiveKitRoom } from "@/lib/meetings/livekit";
import { logAudit, getClientIp } from "@/lib/audit";
import {
  Meeting,
  MeetingParticipant,
  MeetingRecording,
} from "@/models/meetings/MeetingModels";

function canAccessMeeting(role: string, userId: string, employeeId: string): boolean {
  if (role === "Admin" || role === "HR") return true;
  return employeeId === userId;
}

export async function GET(request: Request, ctx: RouteContext<"/api/meetings/[id]">) {
  const auth = await requireModuleAuth("meeting");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    await ensureMeetingSchema();

    const meeting = await Meeting.findOne({ _id: id, deletedAt: null }).lean();
    if (!meeting) return jsonError("Meeting not found", 404);

    if (!canAccessMeeting(auth.user.role, auth.user.userId, String(meeting.employeeId))) {
      return jsonError("You can only view your own meetings", 403);
    }

    const [participants, recordings] = await Promise.all([
      MeetingParticipant.find({ meetingId: id }).sort({ createdAt: 1 }).lean(),
      MeetingRecording.find({ meetingId: id, deletedAt: null }).sort({ createdAt: -1 }).lean(),
    ]);

    const baseUrl = getMeetingPublicBaseUrl(request);
    const lk = getLiveKitConfig();
    const storage = getStorageConfig();

    return NextResponse.json({
      item: {
        ...meeting,
        _id: String(meeting._id),
        joinUrl: `${baseUrl}/meet/${meeting.joinToken}`,
      },
      participants: mapDocs(participants),
      // Employees only see recording status/duration metadata — never raw storage keys or delete controls
      recordings: mapDocs(recordings).map((r) => ({
        _id: r._id,
        status: r.status,
        durationSeconds: Number(r.durationSeconds || 0),
        fileSizeBytes: Number(r.fileSizeBytes || 0),
        startedAt: r.startedAt,
        completedAt: r.completedAt,
        errorMessage: r.errorMessage || "",
      })),
      capabilities: {
        livekitConfigured: lk.configured,
        storageConfigured: storage.configured,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/meetings/[id]">) {
  const auth = await requireModuleAuth("meeting");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    const body = await request.json();
    const parsed = updateMeetingSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || "Invalid update data", 400);
    }

    await ensureMeetingSchema();
    const existing = await Meeting.findOne({ _id: id, deletedAt: null });
    if (!existing) return jsonError("Meeting not found", 404);

    if (!canAccessMeeting(auth.user.role, auth.user.userId, String(existing.employeeId))) {
      return jsonError("You can only update your own meetings", 403);
    }

    if (parsed.data.title !== undefined) existing.title = parsed.data.title;
    if (parsed.data.description !== undefined) existing.description = parsed.data.description;
    if (parsed.data.employeeRemarks !== undefined) existing.employeeRemarks = parsed.data.employeeRemarks;
    if (parsed.data.notes !== undefined) existing.notes = parsed.data.notes;

    if (parsed.data.scheduledAt !== undefined) {
      existing.scheduledAt = parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : null;
    }

    if (parsed.data.regenerateLink) {
      existing.joinToken = generateMeetingJoinToken();
      const hours = parsed.data.linkValidityHours ?? 48;
      existing.linkExpiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
    }

    const nextStatus = parsed.data.status;
    if (nextStatus && nextStatus !== existing.status) {
      existing.status = nextStatus;
      if (nextStatus === "Live" && !existing.startedAt) {
        existing.startedAt = new Date();
      }
      if (nextStatus === "Completed" || nextStatus === "Cancelled") {
        const now = new Date();
        if (!existing.endedAt) existing.endedAt = now;
        if (existing.startedAt) {
          existing.durationSeconds = Math.max(
            0,
            Math.round((now.getTime() - new Date(existing.startedAt).getTime()) / 1000),
          );
        }
        await stopMeetingRecordingIfActive(id);
        await closeLiveKitRoom(String(existing.roomName));
        await MeetingParticipant.updateMany(
          { meetingId: id, leftAt: null },
          { leftAt: now },
        );
      }
    }

    existing.updatedBy = auth.user.userId;
    await existing.save();

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: nextStatus ? "status_change" : "update",
      module: "meeting",
      entityId: id,
      details: `Meeting updated: ${existing.title} (${existing.status})`,
      ipAddress: getClientIp(request),
    });

    const baseUrl = getMeetingPublicBaseUrl(request);
    return NextResponse.json({
      item: {
        ...existing.toObject(),
        _id: String(existing._id),
        joinUrl: `${baseUrl}/meet/${existing.joinToken}`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/meetings/[id]">) {
  const auth = await requireModuleAuth("meeting");
  if ("error" in auth) return auth.error;

  try {
    const { id } = await ctx.params;
    await ensureMeetingSchema();

    const existing = await Meeting.findOne({ _id: id, deletedAt: null });
    if (!existing) return jsonError("Meeting not found", 404);

    if (!canAccessMeeting(auth.user.role, auth.user.userId, String(existing.employeeId))) {
      return jsonError("You can only cancel/remove your own meetings", 403);
    }

    // Employees may never delete or tamper with completed meeting recordings
    const hasRecording = await MeetingRecording.findOne({
      meetingId: id,
      deletedAt: null,
    })
      .select("_id")
      .lean();
    if (hasRecording && auth.user.role !== "Admin" && auth.user.role !== "HR") {
      return jsonError(
        "Meetings with recordings cannot be deleted by employees. Mark as Completed or Cancelled instead.",
        403,
      );
    }

    await stopMeetingRecordingIfActive(id);
    await closeLiveKitRoom(String(existing.roomName));

    existing.deletedAt = new Date();
    existing.deletedBy = auth.user.userId;
    existing.isActive = false;
    await existing.save();

    await logAudit({
      userId: auth.user.userId,
      userEmail: auth.user.email,
      action: "delete",
      module: "meeting",
      entityId: id,
      details: `Meeting deleted: ${existing.title}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
