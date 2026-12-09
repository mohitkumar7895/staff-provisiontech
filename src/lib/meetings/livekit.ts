import {
  AccessToken,
  EgressClient,
  EgressStatus,
  EncodedFileOutput,
  EncodedFileType,
  EncodingOptionsPreset,
  RoomServiceClient,
  S3Upload,
  WebhookReceiver,
  type EgressInfo,
} from "livekit-server-sdk";
import { getLiveKitConfig, getStorageConfig } from "./config";

export function getLiveKitClients() {
  const lk = getLiveKitConfig();
  if (!lk.configured) {
    throw new Error("LiveKit server environment variables (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET) are not configured.");
  }

  return {
    wsUrl: lk.wsUrl,
    roomService: new RoomServiceClient(lk.httpUrl, lk.apiKey, lk.apiSecret),
    egressClient: new EgressClient(lk.httpUrl, lk.apiKey, lk.apiSecret),
    webhookReceiver: new WebhookReceiver(lk.apiKey, lk.apiSecret),
  };
}

export async function createMeetingParticipantToken(params: {
  roomName: string;
  identity: string;
  name: string;
  isHost: boolean;
  metadata?: Record<string, unknown>;
  ttl?: string | number;
}): Promise<string> {
  const lk = getLiveKitConfig();
  if (!lk.configured) {
    throw new Error("LiveKit server is not configured.");
  }

  const token = new AccessToken(lk.apiKey, lk.apiSecret, {
    identity: params.identity,
    name: params.name,
    ttl: params.ttl ?? "6h",
    metadata: params.metadata ? JSON.stringify(params.metadata) : undefined,
  });

  token.addGrant({
    room: params.roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    roomAdmin: params.isHost,
    roomRecord: params.isHost,
  });

  return token.toJwt();
}

export async function ensureLiveKitRoom(roomName: string, metadata?: Record<string, unknown>) {
  const lk = getLiveKitConfig();
  if (!lk.configured) return null;
  const { roomService } = getLiveKitClients();
  return roomService.createRoom({
    name: roomName,
    emptyTimeout: 600,
    departureTimeout: 120,
    maxParticipants: 25,
    metadata: metadata ? JSON.stringify(metadata) : undefined,
  });
}

export async function startCompositeRecording(params: {
  roomName: string;
  storageKey: string;
}): Promise<EgressInfo> {
  const storage = getStorageConfig();
  if (!storage.configured) {
    throw new Error("Cloud recording storage (S3 / Cloudflare R2) is not configured.");
  }

  const { egressClient } = getLiveKitClients();
  const s3Upload = new S3Upload({
    accessKey: storage.accessKey,
    secret: storage.secretKey,
    region: storage.region,
    endpoint: storage.endpoint || "",
    bucket: storage.bucket,
    forcePathStyle: storage.forcePathStyle,
  });

  const fileOutput = new EncodedFileOutput({
    fileType: EncodedFileType.MP4,
    filepath: params.storageKey,
    disableManifest: true,
    output: {
      case: "s3",
      value: s3Upload,
    },
  });

  return egressClient.startRoomCompositeEgress(
    params.roomName,
    { file: fileOutput },
    {
      layout: "grid",
      encodingOptions: EncodingOptionsPreset.H264_720P_30,
    },
  );
}

export async function stopCompositeRecording(egressId: string): Promise<EgressInfo | null> {
  if (!egressId) return null;
  const lk = getLiveKitConfig();
  if (!lk.configured) return null;
  const { egressClient } = getLiveKitClients();
  try {
    return await egressClient.stopEgress(egressId);
  } catch {
    return null;
  }
}

export async function fetchLiveKitEgressInfo(egressId: string): Promise<EgressInfo | null> {
  if (!egressId) return null;
  const lk = getLiveKitConfig();
  if (!lk.configured) return null;
  const { egressClient } = getLiveKitClients();
  const list = await egressClient.listEgress({ egressId });
  return list[0] || null;
}

export async function removeLiveKitParticipant(roomName: string, identity: string): Promise<void> {
  const lk = getLiveKitConfig();
  if (!lk.configured) return;
  const { roomService } = getLiveKitClients();
  await roomService.removeParticipant(roomName, identity).catch(() => {});
}

export async function closeLiveKitRoom(roomName: string): Promise<void> {
  const lk = getLiveKitConfig();
  if (!lk.configured) return;
  const { roomService } = getLiveKitClients();
  await roomService.deleteRoom(roomName).catch(() => {});
}

export function mapEgressStatus(status: EgressStatus | number | undefined): "processing" | "recording" | "completed" | "failed" {
  switch (status) {
    case EgressStatus.EGRESS_STARTING:
      return "processing";
    case EgressStatus.EGRESS_ACTIVE:
    case EgressStatus.EGRESS_ENDING:
      return "recording";
    case EgressStatus.EGRESS_COMPLETE:
      return "completed";
    case EgressStatus.EGRESS_FAILED:
    case EgressStatus.EGRESS_ABORTED:
    case EgressStatus.EGRESS_LIMIT_REACHED:
      return "failed";
    default:
      return "processing";
  }
}

export async function verifyLiveKitWebhook(rawBody: string, authHeader: string) {
  const { webhookReceiver } = getLiveKitClients();
  return webhookReceiver.receive(rawBody, authHeader);
}
