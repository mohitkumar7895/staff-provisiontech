import { EgressStatus, type EgressInfo } from "livekit-server-sdk";
import { createNotification } from "@/lib/notifications";
import { getDefaultRetentionDays, getLiveKitConfig, getStorageConfig } from "./config";
import { ensureMeetingSchema } from "./schema";
import { buildRecordingStorageKey, deleteRecordingObject, headRecordingObject } from "./storage";
import {
  fetchLiveKitEgressInfo,
  mapEgressStatus,
  startCompositeRecording,
  stopCompositeRecording,
} from "./livekit";
import { Meeting, MeetingJob, MeetingRecording } from "@/models/meetings/MeetingModels";

export async function enqueueMeetingJob(params: {
  meetingId: string;
  recordingId?: string | null;
  jobType: "egress_start" | "egress_retry" | "egress_sync" | "retention_cleanup";
  delaySeconds?: number;
  maxAttempts?: number;
  payload?: Record<string, unknown>;
}) {
  await ensureMeetingSchema();
  const runAfter = new Date(Date.now() + (params.delaySeconds ?? 0) * 1000);
  return MeetingJob.create({
    meetingId: params.meetingId,
    recordingId: params.recordingId || null,
    jobType: params.jobType,
    status: "pending",
    attempts: 0,
    maxAttempts: params.maxAttempts ?? 3,
    runAfter,
    payload: params.payload || {},
  });
}

export async function startOrQueueMeetingRecording(meetingId: string) {
  await ensureMeetingSchema();
  const meeting = await Meeting.findOne({ _id: meetingId, deletedAt: null });
  if (!meeting) throw new Error("Meeting not found");
  if (!meeting.recordingConsent) {
    throw new Error("Recording consent must be provided before starting recording.");
  }

  // Prevent duplicate active recording if one is already processing/recording
  const activeExisting = await MeetingRecording.findOne({
    meetingId,
    deletedAt: null,
    status: { $in: ["processing", "recording", "completed"] },
  }).lean();
  if (activeExisting) {
    return { recording: { ...activeExisting, _id: String(activeExisting._id) }, alreadyStarted: true };
  }

  const storage = getStorageConfig();
  const lk = getLiveKitConfig();
  const retentionDays = Number(meeting.retentionDays || getDefaultRetentionDays());
  const retentionExpiresAt = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);

  const rec = await MeetingRecording.create({
    meetingId,
    employeeId: String(meeting.employeeId),
    clientId: meeting.clientId || null,
    customerName: String(meeting.customerName || ""),
    storageProvider: storage.provider,
    storageBucket: storage.bucket || "",
    storageKey: "",
    status: "processing",
    retryCount: 0,
    maxRetries: 3,
    startedAt: new Date(),
    retentionExpiresAt,
  });

  const storageKey = buildRecordingStorageKey(String(meeting.employeeId), meetingId, String(rec._id));
  rec.storageKey = storageKey;

  if (!lk.configured || !storage.configured) {
    const missingMsg = !lk.configured
      ? "LiveKit credentials are not configured on the server."
      : "AWS S3 / Cloudflare R2 recording storage is not configured on the server.";
    rec.status = "failed";
    rec.errorMessage = missingMsg;
    await rec.save();
    meeting.recordingStatus = "failed";
    await meeting.save();
    throw new Error(missingMsg);
  }

  try {
    const info = await startCompositeRecording({
      roomName: String(meeting.roomName),
      storageKey,
    });
    rec.egressId = info.egressId || "";
    rec.status = mapEgressStatus(info.status);
    await rec.save();

    meeting.recordingStatus = rec.status;
    await meeting.save();

    // Enqueue background sync safety check in 60s
    await enqueueMeetingJob({
      meetingId,
      recordingId: String(rec._id),
      jobType: "egress_sync",
      delaySeconds: 60,
    });

    return { recording: { ...rec.toObject(), _id: String(rec._id) }, alreadyStarted: false };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Failed to start LiveKit Egress recording";
    rec.status = "failed";
    rec.errorMessage = errMsg;
    rec.nextRetryAt = new Date(Date.now() + 15_000);
    await rec.save();

    meeting.recordingStatus = "failed";
    await meeting.save();

    await enqueueMeetingJob({
      meetingId,
      recordingId: String(rec._id),
      jobType: "egress_retry",
      delaySeconds: 15,
      maxAttempts: 3,
    });

    throw new Error(errMsg);
  }
}

export async function stopMeetingRecordingIfActive(meetingId: string) {
  await ensureMeetingSchema();
  const active = await MeetingRecording.find({
    meetingId,
    deletedAt: null,
    status: { $in: ["processing", "recording"] },
  });

  for (const rec of active) {
    if (rec.egressId) {
      await stopCompositeRecording(String(rec.egressId));
    }
    if (rec.status === "recording") {
      rec.status = "processing";
      await rec.save();
    }
    await enqueueMeetingJob({
      meetingId,
      recordingId: String(rec._id),
      jobType: "egress_sync",
      delaySeconds: 10,
    });
  }

  if (active.length > 0) {
    await Meeting.findOneAndUpdate(
      { _id: meetingId, deletedAt: null },
      { recordingStatus: "processing" },
    );
  }
}

export async function syncRecordingFromEgressInfo(info: EgressInfo) {
  await ensureMeetingSchema();
  const egressId = info.egressId;
  if (!egressId) return null;

  const rec = await MeetingRecording.findOne({ egressId, deletedAt: null });
  if (!rec) return null;

  const nextStatus = mapEgressStatus(info.status);
  rec.status = nextStatus;

  const fileRes = info.fileResults?.[0];
  if (fileRes) {
    if (fileRes.filename) rec.storageKey = fileRes.filename;
    if (fileRes.size) rec.fileSizeBytes = Number(fileRes.size);
    if (fileRes.duration) {
      // LiveKit Egress duration is in nanoseconds
      rec.durationSeconds = Math.max(0, Math.round(Number(fileRes.duration) / 1_000_000_000));
    }
  }

  if (nextStatus === "completed") {
    rec.completedAt = new Date();
    rec.errorMessage = "";
    if (!rec.fileSizeBytes && rec.storageKey) {
      const head = await headRecordingObject(String(rec.storageKey));
      if (head?.size) rec.fileSizeBytes = head.size;
    }
    await rec.save();
    await Meeting.findOneAndUpdate(
      { _id: rec.meetingId, deletedAt: null },
      { recordingStatus: "completed" },
    );
    await createNotification({
      title: "Meeting Recording Ready",
      message: `Recording completed for ${rec.customerName || "meeting"}.`,
      type: "general",
      link: "/admin/meetings",
      entityModule: "meeting",
      entityId: String(rec.meetingId),
    });
  } else if (nextStatus === "failed") {
    rec.errorMessage = info.error || "Recording egress failed";
    if (Number(rec.retryCount || 0) < Number(rec.maxRetries || 3)) {
      rec.nextRetryAt = new Date(Date.now() + 20_000 * (Number(rec.retryCount || 0) + 1));
      await enqueueMeetingJob({
        meetingId: String(rec.meetingId),
        recordingId: String(rec._id),
        jobType: "egress_retry",
        delaySeconds: 20 * (Number(rec.retryCount || 0) + 1),
      });
    }
    await rec.save();
    await Meeting.findOneAndUpdate(
      { _id: rec.meetingId, deletedAt: null },
      { recordingStatus: "failed" },
    );
  } else {
    await rec.save();
    await Meeting.findOneAndUpdate(
      { _id: rec.meetingId, deletedAt: null },
      { recordingStatus: nextStatus },
    );
  }

  return rec;
}

export async function retryRecordingNow(recordingId: string) {
  await ensureMeetingSchema();
  const rec = await MeetingRecording.findOne({ _id: recordingId, deletedAt: null });
  if (!rec) throw new Error("Recording not found");

  // First check if the original egress actually finished on LiveKit
  if (rec.egressId) {
    const info = await fetchLiveKitEgressInfo(String(rec.egressId)).catch(() => null);
    if (info && info.status === EgressStatus.EGRESS_COMPLETE) {
      await syncRecordingFromEgressInfo(info);
      return { action: "synced_completed" };
    }
  }

  // If the file actually made it to S3/R2, verify and mark completed
  if (rec.storageKey) {
    const head = await headRecordingObject(String(rec.storageKey));
    if (head && head.size > 0) {
      rec.fileSizeBytes = head.size;
      rec.status = "completed";
      rec.completedAt = new Date();
      rec.errorMessage = "";
      await rec.save();
      await Meeting.findOneAndUpdate(
        { _id: rec.meetingId, deletedAt: null },
        { recordingStatus: "completed" },
      );
      return { action: "verified_in_storage" };
    }
  }

  const meeting = await Meeting.findOne({ _id: rec.meetingId, deletedAt: null }).lean();
  if (!meeting) throw new Error("Parent meeting not found");
  if (meeting.status !== "Live" && meeting.status !== "Waiting") {
    throw new Error("Cannot restart capture because the meeting room is no longer live and no partial recording was found in cloud storage.");
  }

  const nextKey = buildRecordingStorageKey(String(rec.employeeId), String(rec.meetingId), String(rec._id));
  const info = await startCompositeRecording({
    roomName: String(meeting.roomName),
    storageKey: nextKey,
  });

  rec.retryCount = Number(rec.retryCount || 0) + 1;
  rec.egressId = info.egressId || "";
  rec.storageKey = nextKey;
  rec.status = mapEgressStatus(info.status);
  rec.errorMessage = "";
  await rec.save();

  await Meeting.findOneAndUpdate(
    { _id: rec.meetingId, deletedAt: null },
    { recordingStatus: rec.status },
  );

  return { action: "restarted_egress", egressId: rec.egressId };
}

export async function processPendingMeetingJobs(): Promise<{
  processed: number;
  purgedExpired: number;
}> {
  await ensureMeetingSchema();
  const now = new Date();

  const dueJobs = await MeetingJob.find({
    status: "pending",
    runAfter: { $lte: now },
  })
    .limit(20)
    .lean();

  let processed = 0;

  for (const j of dueJobs) {
    const job = await MeetingJob.findById(String(j._id));
    if (!job || job.status !== "pending") continue;

    job.status = "running";
    job.attempts = Number(job.attempts || 0) + 1;
    await job.save();

    try {
      if (job.jobType === "egress_sync" && job.recordingId) {
        const rec = await MeetingRecording.findOne({ _id: job.recordingId, deletedAt: null }).lean();
        if (rec?.egressId && (rec.status === "processing" || rec.status === "recording")) {
          const info = await fetchLiveKitEgressInfo(String(rec.egressId));
          if (info) await syncRecordingFromEgressInfo(info);
        }
      } else if (job.jobType === "egress_retry" && job.recordingId) {
        await retryRecordingNow(String(job.recordingId));
      }
      job.status = "completed";
      job.lastError = "";
      await job.save();
      processed += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Job execution failed";
      job.lastError = msg;
      if (Number(job.attempts) < Number(job.maxAttempts || 3)) {
        job.status = "pending";
        job.runAfter = new Date(Date.now() + 60_000 * Number(job.attempts));
      } else {
        job.status = "failed";
      }
      await job.save();
    }
  }

  // Retention cleanup for expired recordings past retention_expires_at
  const expiredRecordings = await MeetingRecording.find({
    deletedAt: null,
    retentionExpiresAt: { $lte: now },
  })
    .limit(25)
    .lean();

  let purgedExpired = 0;
  for (const exp of expiredRecordings) {
    if (exp.storageKey) {
      await deleteRecordingObject(String(exp.storageKey)).catch(() => {});
    }
    await MeetingRecording.findOneAndUpdate(
      { _id: exp._id, deletedAt: null },
      { deletedAt: now, deletedBy: "system_retention" },
    );
    purgedExpired += 1;
  }

  return { processed, purgedExpired };
}
