import { createMysqlModel } from "@/lib/mysqlModel";
import { actorColumns, softDeleteColumns } from "@/lib/modules/softDelete";

export const MEETING_STATUSES = [
  "Scheduled",
  "Waiting",
  "Live",
  "Completed",
  "Cancelled",
] as const;

export const MEETING_RECORDING_STATUSES = [
  "not_started",
  "processing",
  "recording",
  "completed",
  "failed",
] as const;

export const Meeting = createMysqlModel({
  name: "Meeting",
  table: "meetings",
  timestamps: true,
  columns: {
    employeeId: { type: "string", ref: "Employee", required: true },
    employeeName: { type: "string", default: "", trim: true },
    clientId: { type: "string", ref: "Client", default: null },
    customerName: { type: "string", required: true, trim: true },
    customerMobile: { type: "string", required: true, trim: true },
    customerEmail: { type: "string", default: "", trim: true, lowercase: true },
    title: { type: "string", required: true, trim: true },
    description: { type: "text", default: "" },
    meetingType: { type: "string", default: "instant" },
    status: { type: "string", default: "Scheduled" },
    roomName: { type: "string", required: true, trim: true },
    joinToken: { type: "string", required: true, trim: true },
    linkExpiresAt: { type: "date", required: true },
    scheduledAt: { type: "date", default: null },
    startedAt: { type: "date", default: null },
    endedAt: { type: "date", default: null },
    durationSeconds: { type: "number", default: 0 },
    recordingConsent: { type: "boolean", default: false },
    recordingConsentAt: { type: "date", default: null },
    recordingStatus: { type: "string", default: "not_started" },
    employeeRemarks: { type: "text", default: "" },
    notes: { type: "text", default: "" },
    retentionDays: { type: "number", default: 90 },
    ...softDeleteColumns,
    ...actorColumns,
  },
});

export const MeetingParticipant = createMysqlModel({
  name: "MeetingParticipant",
  table: "meeting_participants",
  timestamps: true,
  columns: {
    meetingId: { type: "string", ref: "Meeting", required: true },
    participantType: { type: "string", default: "customer" },
    identity: { type: "string", required: true },
    displayName: { type: "string", required: true, trim: true },
    email: { type: "string", default: "", trim: true },
    mobile: { type: "string", default: "", trim: true },
    waitingStatus: { type: "string", default: "waiting" },
    consentGiven: { type: "boolean", default: false },
    consentAt: { type: "date", default: null },
    admittedBy: { type: "string", default: null },
    admittedAt: { type: "date", default: null },
    joinedAt: { type: "date", default: null },
    leftAt: { type: "date", default: null },
    ipAddress: { type: "string", default: "" },
    userAgent: { type: "string", default: "" },
  },
});

export const MeetingRecording = createMysqlModel({
  name: "MeetingRecording",
  table: "meeting_recordings",
  timestamps: true,
  columns: {
    meetingId: { type: "string", ref: "Meeting", required: true },
    employeeId: { type: "string", ref: "Employee", required: true },
    clientId: { type: "string", ref: "Client", default: null },
    customerName: { type: "string", default: "", trim: true },
    egressId: { type: "string", default: "" },
    storageProvider: { type: "string", default: "s3" },
    storageBucket: { type: "string", default: "" },
    storageKey: { type: "string", default: "" },
    mimeType: { type: "string", default: "video/mp4" },
    fileSizeBytes: { type: "number", default: 0 },
    durationSeconds: { type: "number", default: 0 },
    status: { type: "string", default: "processing" },
    retryCount: { type: "number", default: 0 },
    maxRetries: { type: "number", default: 3 },
    nextRetryAt: { type: "date", default: null },
    errorMessage: { type: "text", default: "" },
    retentionExpiresAt: { type: "date", default: null },
    startedAt: { type: "date", default: null },
    completedAt: { type: "date", default: null },
    deletedAt: { type: "date", default: null },
    deletedBy: { type: "string", default: null },
  },
});

export const MeetingChatMessage = createMysqlModel({
  name: "MeetingChatMessage",
  table: "meeting_chat_messages",
  timestamps: "createdOnly",
  columns: {
    meetingId: { type: "string", ref: "Meeting", required: true },
    senderIdentity: { type: "string", required: true },
    senderName: { type: "string", required: true },
    senderRole: { type: "string", default: "customer" },
    message: { type: "text", required: true },
  },
});

export const MeetingJob = createMysqlModel({
  name: "MeetingJob",
  table: "meeting_jobs",
  timestamps: true,
  columns: {
    meetingId: { type: "string", ref: "Meeting", required: true },
    recordingId: { type: "string", default: null },
    jobType: { type: "string", required: true },
    status: { type: "string", default: "pending" },
    attempts: { type: "number", default: 0 },
    maxAttempts: { type: "number", default: 3 },
    runAfter: { type: "date", default: () => new Date() },
    payload: { type: "json", default: () => ({}) },
    lastError: { type: "text", default: "" },
  },
});
