import { z } from "zod";
import { randomBytes } from "crypto";

export type LiveKitConfig = {
  wsUrl: string;
  httpUrl: string;
  apiKey: string;
  apiSecret: string;
  configured: boolean;
};

export type StorageConfig = {
  provider: "s3" | "r2";
  bucket: string;
  region: string;
  endpoint: string;
  accessKey: string;
  secretKey: string;
  forcePathStyle: boolean;
  configured: boolean;
};

export function getLiveKitConfig(): LiveKitConfig {
  const wsUrl = (process.env.LIVEKIT_URL || process.env.NEXT_PUBLIC_LIVEKIT_URL || "").trim();
  const apiKey = (process.env.LIVEKIT_API_KEY || "").trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || "").trim();
  const httpUrl = wsUrl.replace(/^wss:\/\//i, "https://").replace(/^ws:\/\//i, "http://");
  return {
    wsUrl,
    httpUrl,
    apiKey,
    apiSecret,
    configured: Boolean(wsUrl && apiKey && apiSecret),
  };
}

export function getStorageConfig(): StorageConfig {
  const rawProvider = (process.env.MEETING_STORAGE_PROVIDER || "s3").trim().toLowerCase();
  const provider: "s3" | "r2" = rawProvider === "r2" ? "r2" : "s3";
  const bucket = (process.env.MEETING_S3_BUCKET || process.env.AWS_S3_BUCKET || "").trim();
  const endpoint = (process.env.MEETING_S3_ENDPOINT || "").trim();
  const region =
    (process.env.MEETING_S3_REGION || process.env.AWS_REGION || (provider === "r2" ? "auto" : "ap-south-1")).trim();
  const accessKey = (process.env.MEETING_S3_ACCESS_KEY || process.env.AWS_ACCESS_KEY_ID || "").trim();
  const secretKey = (process.env.MEETING_S3_SECRET_KEY || process.env.AWS_SECRET_ACCESS_KEY || "").trim();
  const forcePathStyle =
    String(process.env.MEETING_S3_FORCE_PATH_STYLE || (provider === "r2" ? "true" : "false")).toLowerCase() === "true";

  return {
    provider,
    bucket,
    region,
    endpoint,
    accessKey,
    secretKey,
    forcePathStyle,
    configured: Boolean(bucket && accessKey && secretKey && (provider === "s3" || endpoint)),
  };
}

export function getDefaultRetentionDays(): number {
  const n = Number(process.env.MEETING_RECORDING_RETENTION_DAYS || 90);
  if (!Number.isFinite(n) || n < 1) return 90;
  return Math.min(3650, Math.round(n));
}

export function getAppBaseUrl(request?: Request): string {
  const envUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (envUrl) return envUrl;
  if (request) {
    const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
    const proto = request.headers.get("x-forwarded-proto") || (host?.includes("localhost") ? "http" : "https");
    if (host) return `${proto}://${host}`;
    try {
      return new URL(request.url).origin;
    } catch {
      // ignore
    }
  }
  return "http://localhost:3000";
}

export function getMeetingPublicBaseUrl(request?: Request): string {
  const envPublicUrl = (process.env.MEETING_PUBLIC_URL || process.env.NEXT_PUBLIC_MEETING_URL || "")
    .trim()
    .replace(/\/+$/, "");
  if (envPublicUrl) return envPublicUrl;
  return getAppBaseUrl(request);
}

export function getMeetingPublicBrandName(): string {
  const name = (process.env.MEETING_BRAND_NAME || "").trim();
  return name || "Video Meeting";
}

export function generateMeetingRoomName(): string {
  return `mtg-${Date.now().toString(36)}-${randomBytes(5).toString("hex")}`;
}

export function generateMeetingJoinToken(): string {
  return randomBytes(20).toString("base64url");
}

export const createMeetingSchema = z.object({
  title: z.string().trim().min(2, "Meeting title is required").max(200),
  description: z.string().trim().max(2000).optional(),
  meetingType: z.enum(["instant", "scheduled"]).default("instant"),
  clientId: z.string().trim().optional().nullable(),
  customerName: z.string().trim().min(1, "Customer name is required").max(160),
  customerMobile: z.string().trim().min(6, "Customer mobile number is required").max(40),
  customerEmail: z.string().trim().email("Invalid customer email").optional().or(z.literal("")),
  scheduledAt: z.string().optional().nullable(),
  linkValidityHours: z.coerce.number().min(1).max(720).optional(),
  retentionDays: z.coerce.number().min(1).max(3650).optional(),
});

export const updateMeetingSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(["Scheduled", "Waiting", "Live", "Completed", "Cancelled"]).optional(),
  scheduledAt: z.string().optional().nullable(),
  employeeRemarks: z.string().trim().max(3000).optional(),
  notes: z.string().trim().max(5000).optional(),
  regenerateLink: z.boolean().optional(),
  linkValidityHours: z.coerce.number().min(1).max(720).optional(),
});

export const customerJoinSchema = z.object({
  displayName: z.string().trim().min(1, "Please enter your name").max(120),
  consentGiven: z.literal(true, {
    error: "Recording consent is required to join the meeting",
  }),
  participantId: z.string().trim().optional(),
});
