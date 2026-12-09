import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getStorageConfig } from "./config";

let cachedClientKey = "";
let cachedS3Client: S3Client | null = null;

function getS3Client(): { client: S3Client; bucket: string } | null {
  const cfg = getStorageConfig();
  if (!cfg.configured) return null;

  const key = `${cfg.provider}:${cfg.region}:${cfg.endpoint}:${cfg.bucket}:${cfg.accessKey}`;
  if (!cachedS3Client || cachedClientKey !== key) {
    cachedS3Client = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint || undefined,
      forcePathStyle: cfg.forcePathStyle,
      credentials: {
        accessKeyId: cfg.accessKey,
        secretAccessKey: cfg.secretKey,
      },
    });
    cachedClientKey = key;
  }

  return { client: cachedS3Client, bucket: cfg.bucket };
}

export function buildRecordingStorageKey(employeeId: string, meetingId: string, recordingId: string): string {
  const datePart = new Date().toISOString().slice(0, 10);
  const safeEmp = employeeId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeMtg = meetingId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeRec = recordingId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `meetings/${datePart}/${safeEmp}/${safeMtg}/${safeRec}.mp4`;
}

export async function getSignedRecordingUrl(
  storageKey: string,
  opts?: { expiresInSeconds?: number; downloadFilename?: string },
): Promise<string> {
  const ctx = getS3Client();
  if (!ctx) {
    throw new Error("Cloud recording storage (AWS S3 / Cloudflare R2) is not configured.");
  }
  if (!storageKey) {
    throw new Error("Recording storage key is missing.");
  }

  const command = new GetObjectCommand({
    Bucket: ctx.bucket,
    Key: storageKey,
    ...(opts?.downloadFilename
      ? {
          ResponseContentDisposition: `attachment; filename="${opts.downloadFilename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
        }
      : { ResponseContentDisposition: "inline" }),
  });

  return getSignedUrl(ctx.client, command, {
    expiresIn: opts?.expiresInSeconds ?? 300,
  });
}

export async function headRecordingObject(storageKey: string): Promise<{ size: number } | null> {
  const ctx = getS3Client();
  if (!ctx || !storageKey) return null;
  try {
    const res = await ctx.client.send(
      new HeadObjectCommand({ Bucket: ctx.bucket, Key: storageKey }),
    );
    return { size: Number(res.ContentLength || 0) };
  } catch {
    return null;
  }
}

export async function deleteRecordingObject(storageKey: string): Promise<void> {
  const ctx = getS3Client();
  if (!ctx || !storageKey) return;
  await ctx.client.send(
    new DeleteObjectCommand({
      Bucket: ctx.bucket,
      Key: storageKey,
    }),
  );
}
