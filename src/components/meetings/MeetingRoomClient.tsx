"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ConnectionState,
  Participant,
  Room,
  RoomEvent,
  Track,
  VideoQuality,
  type LocalParticipant,
  type LocalTrackPublication,
  type RemoteParticipant,
  type RemoteTrackPublication,
} from "livekit-client";
import toast from "react-hot-toast";
import {
  Check,
  Clock,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";

type ChatMsg = {
  _id: string;
  senderName: string;
  senderType: "employee" | "customer" | "system";
  message: string;
  createdAt: string;
};

type WaitingParticipant = {
  _id: string;
  displayName: string;
  customerEmail?: string;
  customerMobile?: string;
  waitingStatus: string;
  consentGiven: boolean;
  joinedAt?: string;
};

type TileItem = {
  key: string;
  participant: Participant;
  isLocal: boolean;
  isScreenShare: boolean;
  videoTrack?: Track;
  displayName: string;
  roleLabel: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  isSpeaking: boolean;
};

export type MeetingRoomClientProps = {
  mode: "host" | "customer";
  meetingId: string;
  roomTitle: string;
  hostName: string;
  customerName: string;
  token: string;
  wsUrl: string;
  initialStatus: string;
  initialRecordingConsent: boolean;
  initialRecordingStatus: string;
  joinToken?: string;
  participantId?: string;
  onLeaveRedirectUrl?: string;
};

function MediaTrackVideo({
  track,
  muted,
  mirror,
  contain,
}: {
  track?: Track;
  muted?: boolean;
  mirror?: boolean;
  contain?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !track) return;
    track.attach(el);
    if (muted) el.muted = true;
    return () => {
      track.detach(el);
    };
  }, [track, muted]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={`h-full w-full ${contain ? "object-contain bg-slate-950" : "object-cover"} ${
        mirror ? "-scale-x-100" : ""
      }`}
    />
  );
}

function RemoteAudioRenderer({ track }: { track: Track }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);

  return <audio ref={audioRef} autoPlay playsInline />;
}

function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function extractTiles(room: Room | null, activeSpeakerIds: Set<string>): TileItem[] {
  if (!room) return [];
  const list: TileItem[] = [];
  const allParticipants: Participant[] = [
    room.localParticipant,
    ...Array.from(room.remoteParticipants.values()),
  ];

  for (const participant of allParticipants) {
    const isLocal = participant === room.localParticipant;
    let roleLabel = isLocal ? "You" : "Participant";
    try {
      const parsed = participant.metadata ? JSON.parse(participant.metadata) : null;
      if (parsed?.role === "host") roleLabel = isLocal ? "You (Host)" : "Host";
      else if (parsed?.role === "customer") roleLabel = isLocal ? "You (Guest)" : "Guest";
    } catch {
      // ignore invalid metadata
    }

    const displayName = participant.name || participant.identity || "Participant";
    const camPub = participant.getTrackPublication(Track.Source.Camera);
    const micPub = participant.getTrackPublication(Track.Source.Microphone);
    const screenPub = participant.getTrackPublication(Track.Source.ScreenShare);

    const camTrack = camPub && !camPub.isMuted ? camPub.track : undefined;
    const isSpeaking = activeSpeakerIds.has(participant.sid);

    list.push({
      key: `cam-${participant.sid}`,
      participant,
      isLocal,
      isScreenShare: false,
      videoTrack: camTrack,
      displayName,
      roleLabel,
      audioEnabled: Boolean(micPub && !micPub.isMuted),
      videoEnabled: Boolean(camTrack),
      isSpeaking,
    });

    if (screenPub?.track && !screenPub.isMuted) {
      list.push({
        key: `screen-${participant.sid}`,
        participant,
        isLocal,
        isScreenShare: true,
        videoTrack: screenPub.track,
        displayName: `${displayName} (Screen)`,
        roleLabel: "Screen Share",
        audioEnabled: true,
        videoEnabled: true,
        isSpeaking: false,
      });
    }
  }

  return list;
}

export function MeetingRoomClient({
  mode,
  meetingId,
  roomTitle,
  hostName,
  customerName,
  token,
  wsUrl,
  initialStatus,
  initialRecordingConsent,
  initialRecordingStatus,
  joinToken,
  participantId,
  onLeaveRedirectUrl = "/meetings",
}: MeetingRoomClientProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const roomRef = useRef<Room | null>(null);

  const [connState, setConnState] = useState<ConnectionState>(ConnectionState.Connecting);
  const [renderTick, setRenderTick] = useState(0);
  const [activeSpeakerIds, setActiveSpeakerIds] = useState<Set<string>>(new Set());
  const [remoteAudioTracks, setRemoteAudioTracks] = useState<Array<{ sid: string; track: Track }>>([]);

  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [screenEnabled, setScreenEnabled] = useState(false);
  const [qualityMode, setQualityMode] = useState<"auto" | "high" | "medium" | "low">("auto");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [meetingStatus, setMeetingStatus] = useState(initialStatus);
  const [recordingConsent, setRecordingConsent] = useState(initialRecordingConsent);
  const [recordingStatus, setRecordingStatus] = useState(initialRecordingStatus);
  const [recordingBusy, setRecordingBusy] = useState(false);

  const [drawer, setDrawer] = useState<"none" | "chat" | "participants">("none");
  const [unreadChat, setUnreadChat] = useState(0);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  const [waitingList, setWaitingList] = useState<WaitingParticipant[]>([]);
  const [allDbParticipants, setAllDbParticipants] = useState<WaitingParticipant[]>([]);
  const [endDialogOpen, setEndDialogOpen] = useState(false);
  const [endRemarks, setEndRemarks] = useState("");
  const [endingMeeting, setEndingMeeting] = useState(false);
  const [endedNotice, setEndedNotice] = useState<string | null>(null);

  const bumpRender = useCallback(() => setRenderTick((n) => n + 1), []);

  // Load initial chat messages
  const loadChatHistory = useCallback(async () => {
    try {
      const qs =
        mode === "customer" && joinToken && participantId
          ? `?joinToken=${encodeURIComponent(joinToken)}&participantId=${encodeURIComponent(participantId)}`
          : "";
      const res = await fetch(`/api/meetings/${meetingId}/chat${qs}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.items)) {
        setChatMessages(data.items);
      }
    } catch {
      // ignore chat load error
    }
  }, [meetingId, mode, joinToken, participantId]);

  useEffect(() => {
    loadChatHistory();
  }, [loadChatHistory]);

  // Timer tick while connected
  useEffect(() => {
    if (connState !== ConnectionState.Connected || endedNotice) return;
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [connState, endedNotice]);

  // Connect to LiveKit Room
  useEffect(() => {
    let cancelled = false;
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      publishDefaults: {
        simulcast: true,
      },
    });
    roomRef.current = room;

    const refreshAudioTracks = () => {
      const audio: Array<{ sid: string; track: Track }> = [];
      for (const rp of room.remoteParticipants.values()) {
        for (const pub of rp.audioTrackPublications.values()) {
          if (pub.track && pub.isSubscribed) {
            audio.push({ sid: pub.trackSid, track: pub.track });
          }
        }
      }
      setRemoteAudioTracks(audio);
      bumpRender();
    };

    room
      .on(RoomEvent.ConnectionStateChanged, (state) => {
        setConnState(state);
        bumpRender();
      })
      .on(RoomEvent.Reconnecting, () => {
        setConnState(ConnectionState.Reconnecting);
        toast("Connection interrupted. Reconnecting automatically...", { id: "lk-reconn" });
      })
      .on(RoomEvent.Reconnected, () => {
        setConnState(ConnectionState.Connected);
        toast.success("Reconnected to meeting", { id: "lk-reconn" });
        bumpRender();
      })
      .on(RoomEvent.Disconnected, () => {
        setConnState(ConnectionState.Disconnected);
        bumpRender();
      })
      .on(RoomEvent.ParticipantConnected, () => bumpRender())
      .on(RoomEvent.ParticipantDisconnected, () => {
        refreshAudioTracks();
      })
      .on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) refreshAudioTracks();
        else bumpRender();
      })
      .on(RoomEvent.TrackUnsubscribed, () => {
        refreshAudioTracks();
      })
      .on(RoomEvent.TrackMuted, () => bumpRender())
      .on(RoomEvent.TrackUnmuted, () => bumpRender())
      .on(RoomEvent.LocalTrackPublished, (pub: LocalTrackPublication) => {
        if (pub.source === Track.Source.ScreenShare) setScreenEnabled(true);
        bumpRender();
      })
      .on(RoomEvent.LocalTrackUnpublished, (pub: LocalTrackPublication) => {
        if (pub.source === Track.Source.ScreenShare) setScreenEnabled(false);
        bumpRender();
      })
      .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        setActiveSpeakerIds(new Set(speakers.map((s) => s.sid)));
      })
      .on(RoomEvent.DataReceived, (payload) => {
        try {
          const text = new TextDecoder().decode(payload);
          const msg = JSON.parse(text);
          if (msg?.type === "chat" && msg.item) {
            setChatMessages((prev) => {
              if (prev.some((m) => m._id === msg.item._id)) return prev;
              return [...prev, msg.item];
            });
            setDrawer((cur) => {
              if (cur !== "chat") setUnreadChat((u) => u + 1);
              return cur;
            });
          } else if (msg?.type === "meeting_ended") {
            setEndedNotice("The host has ended this meeting.");
          }
        } catch {
          // ignore non-JSON packets
        }
      });

    async function connectRoom() {
      try {
        await room.connect(wsUrl, token);
        if (cancelled) {
          await room.disconnect();
          return;
        }
        setConnState(room.state);

        try {
          await room.localParticipant.setCameraEnabled(true);
          setCamEnabled(true);
        } catch {
          setCamEnabled(false);
          toast("Camera permission denied or unavailable. Joined with video off.");
        }

        try {
          await room.localParticipant.setMicrophoneEnabled(true);
          setMicEnabled(true);
        } catch {
          setMicEnabled(false);
          toast("Microphone permission denied or unavailable. Joined muted.");
        }

        bumpRender();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to connect to LiveKit room");
        setConnState(ConnectionState.Disconnected);
      }
    }

    connectRoom();

    return () => {
      cancelled = true;
      room.disconnect();
      roomRef.current = null;
    };
  }, [wsUrl, token, bumpRender]);

  // Apply quality preference across subscribed remote video tracks
  useEffect(() => {
    const room = roomRef.current;
    if (!room) return;
    const q =
      qualityMode === "low"
        ? VideoQuality.LOW
        : qualityMode === "medium"
        ? VideoQuality.MEDIUM
        : VideoQuality.HIGH;

    for (const rp of room.remoteParticipants.values() as Iterable<RemoteParticipant>) {
      for (const pub of rp.videoTrackPublications.values() as Iterable<RemoteTrackPublication>) {
        if (pub.isSubscribed) {
          pub.setVideoQuality(q);
        }
      }
    }
  }, [qualityMode, renderTick]);

  // Host waiting room & recording status polling
  const pollHostState = useCallback(async () => {
    if (mode !== "host") return;
    try {
      const res = await fetch(`/api/meetings/${meetingId}/waiting-room`);
      if (!res.ok) return;
      const data = await res.json();
      setWaitingList(Array.isArray(data.waiting) ? data.waiting : []);
      setAllDbParticipants(Array.isArray(data.allParticipants) ? data.allParticipants : []);
      if (data.meetingStatus) setMeetingStatus(data.meetingStatus);
      if (typeof data.recordingConsent === "boolean") setRecordingConsent(data.recordingConsent);
      if (data.recordingStatus) setRecordingStatus(data.recordingStatus);
    } catch {
      // ignore transient polling error
    }
  }, [mode, meetingId]);

  useEffect(() => {
    if (mode !== "host") return;
    pollHostState();
    const id = setInterval(pollHostState, 3000);
    return () => clearInterval(id);
  }, [mode, pollHostState]);

  // Customer status polling to keep recording badge / meeting ended synced
  useEffect(() => {
    if (mode !== "customer" || !joinToken || !participantId) return;
    const checkStatus = async () => {
      try {
        const res = await fetch(
          `/api/meetings/public/${encodeURIComponent(joinToken)}?participantId=${encodeURIComponent(participantId)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.meeting?.recordingStatus) setRecordingStatus(data.meeting.recordingStatus);
        if (typeof data.meeting?.recordingConsent === "boolean") {
          setRecordingConsent(data.meeting.recordingConsent);
        }
        if (data.meeting?.status === "Completed" || data.meeting?.status === "Cancelled") {
          setEndedNotice("This meeting has been ended by the host.");
        }
      } catch {
        // ignore polling error
      }
    };
    const id = setInterval(checkStatus, 4000);
    return () => clearInterval(id);
  }, [mode, joinToken, participantId]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleMic = async () => {
    const lp: LocalParticipant | undefined = roomRef.current?.localParticipant;
    if (!lp) return;
    try {
      const next = !micEnabled;
      await lp.setMicrophoneEnabled(next);
      setMicEnabled(next);
      bumpRender();
    } catch {
      toast.error("Unable to toggle microphone");
    }
  };

  const toggleCam = async () => {
    const lp = roomRef.current?.localParticipant;
    if (!lp) return;
    try {
      const next = !camEnabled;
      await lp.setCameraEnabled(next);
      setCamEnabled(next);
      bumpRender();
    } catch {
      toast.error("Unable to toggle camera");
    }
  };

  const toggleScreenShare = async () => {
    const lp = roomRef.current?.localParticipant;
    if (!lp) return;
    try {
      const next = !screenEnabled;
      await lp.setScreenShareEnabled(next, { audio: true });
      setScreenEnabled(next);
      bumpRender();
    } catch {
      toast.error("Screen sharing was cancelled or is unsupported on this device");
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await containerRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      toast.error("Fullscreen mode unavailable");
    }
  };

  const handleRecordingAction = async (action: "consent_and_start" | "stop") => {
    setRecordingBusy(true);
    try {
      const res = await fetch(`/api/meetings/${meetingId}/recording`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "consent_and_start"
            ? { action: "consent_and_start", consentGiven: true }
            : { action: "stop" }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Recording request failed");
        return;
      }
      setRecordingConsent(true);
      if (data.status) setRecordingStatus(data.status);
      toast.success(
        action === "consent_and_start"
          ? "Recording consent saved & cloud recording initiated"
          : "Stopping recording and queuing upload"
      );
      await pollHostState();
    } catch {
      toast.error("Failed to update recording state");
    } finally {
      setRecordingBusy(false);
    }
  };

  const handleWaitingAction = async (targetParticipantId: string, action: "approve" | "reject") => {
    try {
      const res = await fetch(`/api/meetings/${meetingId}/waiting-room`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId: targetParticipantId, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Unable to update participant");
        return;
      }
      toast.success(action === "approve" ? "Customer admitted to meeting" : "Request declined");
      await pollHostState();
    } catch {
      toast.error("Action failed");
    }
  };

  const sendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || sendingChat) return;
    setSendingChat(true);
    try {
      const res = await fetch(`/api/meetings/${meetingId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          joinToken: mode === "customer" ? joinToken : undefined,
          participantId: mode === "customer" ? participantId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to send message");
        return;
      }
      if (data.item) {
        setChatMessages((prev) =>
          prev.some((m) => m._id === data.item._id) ? prev : [...prev, data.item]
        );
        try {
          const room = roomRef.current;
          if (room && room.state === ConnectionState.Connected) {
            const payload = new TextEncoder().encode(
              JSON.stringify({ type: "chat", item: data.item })
            );
            await room.localParticipant.publishData(payload, { reliable: true });
          }
        } catch {
          // Persisted to DB already
        }
      }
      setChatInput("");
    } catch {
      toast.error("Failed to send chat message");
    } finally {
      setSendingChat(false);
    }
  };

  const handleEndMeeting = async () => {
    setEndingMeeting(true);
    try {
      const room = roomRef.current;
      if (room && room.state === ConnectionState.Connected) {
        try {
          const payload = new TextEncoder().encode(JSON.stringify({ type: "meeting_ended" }));
          await room.localParticipant.publishData(payload, { reliable: true });
        } catch {
          // ignore broadcast failure
        }
      }

      const res = await fetch(`/api/meetings/${meetingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "Completed",
          employeeRemarks: endRemarks.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        toast.error(d.error || "Failed to close meeting");
        setEndingMeeting(false);
        return;
      }

      await roomRef.current?.disconnect();
      toast.success("Meeting ended & recording finalized");
      window.location.href = onLeaveRedirectUrl;
    } catch {
      toast.error("Error ending meeting");
      setEndingMeeting(false);
    }
  };

  const handleLeaveCall = async () => {
    await roomRef.current?.disconnect();
    if (mode === "host") {
      window.location.href = onLeaveRedirectUrl;
    } else {
      setEndedNotice("You have left the meeting. You may safely close this browser tab.");
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tiles = useMemo(() => extractTiles(roomRef.current, activeSpeakerIds), [
    renderTick,
    activeSpeakerIds,
  ]);

  const screenTile = tiles.find((t) => t.isScreenShare);
  const participantTiles = tiles.filter((t) => !t.isScreenShare);

  const recordingActive =
    recordingStatus === "recording" || recordingStatus === "starting";

  if (endedNotice) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-white">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-400">
            <Video className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold">{roomTitle}</h1>
          <p className="mt-2 text-sm text-slate-300">{endedNotice}</p>
          {mode === "host" && (
            <a
              href={onLeaveRedirectUrl}
              className="mt-6 inline-flex items-center justify-center rounded-xl bg-cyan-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-cyan-700"
            >
              Return to Meetings
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="flex h-screen w-full flex-col overflow-hidden bg-slate-950 text-slate-100"
    >
      {/* Hidden remote audio renderers */}
      {remoteAudioTracks.map((item) => (
        <RemoteAudioRenderer key={item.sid} track={item.track} />
      ))}

      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 backdrop-blur">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-600 text-white shadow-sm">
            <Video className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold text-white sm:text-base">{roomTitle}</h1>
              {recordingActive && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/20 px-2.5 py-0.5 text-xs font-bold text-rose-400 ring-1 ring-rose-500/40">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                  REC
                </span>
              )}
              {!recordingActive && recordingStatus === "retrying" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                  <RefreshCw className="h-3 w-3 animate-spin" /> Retrying Rec
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-400">
              Host: {hostName} • Client: {customerName} • Status: {meetingStatus}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Connection Status */}
          <div className="hidden items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-xs sm:inline-flex">
            {connState === ConnectionState.Connected ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Connected</span>
              </>
            ) : connState === ConnectionState.Reconnecting ||
              connState === ConnectionState.Connecting ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-400" />
                <span className="text-amber-300">
                  {connState === ConnectionState.Reconnecting ? "Reconnecting" : "Connecting"}
                </span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-rose-400" />
                <span className="text-rose-300">Disconnected</span>
              </>
            )}
          </div>

          {/* Duration Timer */}
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 font-mono text-xs text-slate-200">
            <Clock className="h-3.5 w-3.5 text-cyan-400" />
            {formatDuration(elapsedSeconds)}
          </div>

          {/* Quality Selector */}
          <div className="hidden items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2 py-1 text-xs md:inline-flex">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Video Quality"
              value={qualityMode}
              onChange={(e) =>
                setQualityMode(e.target.value as "auto" | "high" | "medium" | "low")
              }
              className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none"
            >
              <option value="auto" className="bg-slate-900">
                Quality: Adaptive
              </option>
              <option value="high" className="bg-slate-900">
                Quality: High (HD)
              </option>
              <option value="medium" className="bg-slate-900">
                Quality: Medium
              </option>
              <option value="low" className="bg-slate-900">
                Quality: Low (Slow Net)
              </option>
            </select>
          </div>
        </div>
      </header>

      {/* Banners: Privacy / Consent + Waiting Room */}
      <div className="space-y-1.5 px-4 pt-2">
        {recordingActive && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3.5 py-2 text-xs text-rose-200">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 shrink-0 text-rose-400" />
              <span>
                This meeting (audio, video, and shared screens) is being recorded securely for
                quality and compliance.
              </span>
            </div>
            {mode === "host" && (
              <button
                type="button"
                disabled={recordingBusy}
                onClick={() => handleRecordingAction("stop")}
                className="shrink-0 rounded-lg border border-rose-500/40 bg-rose-600/20 px-2.5 py-1 font-semibold text-rose-200 hover:bg-rose-600/40 disabled:opacity-50"
              >
                Stop Recording
              </button>
            )}
          </div>
        )}

        {mode === "host" && !recordingConsent && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-950/40 px-3.5 py-2 text-xs text-amber-100">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Provide host recording consent to automatically capture video, audio, and screen
                share to private cloud storage.
              </span>
            </div>
            <button
              type="button"
              disabled={recordingBusy}
              onClick={() => handleRecordingAction("consent_and_start")}
              className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {recordingBusy ? "Starting..." : "Consent & Start Recording"}
            </button>
          </div>
        )}

        {mode === "host" && waitingList.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/40 bg-cyan-950/50 px-3.5 py-2 text-xs text-cyan-100">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 shrink-0 text-cyan-400" />
              <span>
                <strong>{waitingList[0].displayName}</strong>
                {waitingList.length > 1 ? ` and ${waitingList.length - 1} more` : ""} waiting to
                join this meeting
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleWaitingAction(waitingList[0]._id, "reject")}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 font-semibold text-slate-300 hover:bg-slate-700"
              >
                <X className="h-3.5 w-3.5" /> Decline
              </button>
              <button
                type="button"
                onClick={() => handleWaitingAction(waitingList[0]._id, "approve")}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white hover:bg-emerald-500"
              >
                <Check className="h-3.5 w-3.5" /> Admit
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Stage + Side Drawer */}
      <div className="flex min-h-0 flex-1 overflow-hidden p-3 sm:p-4">
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {screenTile ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
              <div className="relative min-h-[240px] flex-1 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                <MediaTrackVideo track={screenTile.videoTrack} contain />
                <div className="absolute bottom-3 left-3 rounded-lg bg-slate-950/75 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                  {screenTile.displayName}
                </div>
              </div>
              <div className="flex gap-2 overflow-x-auto lg:w-64 lg:flex-col lg:overflow-y-auto">
                {participantTiles.map((tile) => (
                  <div
                    key={tile.key}
                    className={`relative aspect-video w-48 shrink-0 overflow-hidden rounded-xl border bg-slate-900 lg:w-full ${
                      tile.isSpeaking ? "border-cyan-400 ring-2 ring-cyan-400/40" : "border-slate-800"
                    }`}
                  >
                    {tile.videoTrack ? (
                      <MediaTrackVideo
                        track={tile.videoTrack}
                        muted={tile.isLocal}
                        mirror={tile.isLocal}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-slate-800 text-2xl font-bold text-slate-300">
                        {tile.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="absolute inset-x-2 bottom-2 flex items-center justify-between rounded-lg bg-slate-950/70 px-2.5 py-1 text-xs">
                      <span className="truncate font-medium">
                        {tile.displayName} • {tile.roleLabel}
                      </span>
                      {tile.audioEnabled ? (
                        <Mic className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <MicOff className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div
              className={`grid min-h-0 flex-1 gap-3 ${
                participantTiles.length <= 1
                  ? "grid-cols-1"
                  : participantTiles.length === 2
                  ? "grid-cols-1 md:grid-cols-2"
                  : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              }`}
            >
              {participantTiles.map((tile) => (
                <div
                  key={tile.key}
                  className={`relative min-h-[200px] overflow-hidden rounded-2xl border bg-slate-900 ${
                    tile.isSpeaking
                      ? "border-cyan-400 ring-2 ring-cyan-400/50"
                      : "border-slate-800"
                  }`}
                >
                  {tile.videoTrack ? (
                    <MediaTrackVideo
                      track={tile.videoTrack}
                      muted={tile.isLocal}
                      mirror={tile.isLocal}
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-800 to-slate-900">
                      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-cyan-600/20 text-3xl font-bold text-cyan-300 ring-1 ring-cyan-500/30">
                        {tile.displayName.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-xs text-slate-400">Camera Off</span>
                    </div>
                  )}

                  <div className="absolute inset-x-3 bottom-3 flex items-center justify-between rounded-xl bg-slate-950/75 px-3 py-1.5 backdrop-blur">
                    <div className="min-w-0">
                      <span className="truncate text-xs font-semibold text-white sm:text-sm">
                        {tile.displayName}
                      </span>
                      <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                        {tile.roleLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {tile.audioEnabled ? (
                        <Mic className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <MicOff className="h-4 w-4 text-rose-400" />
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Side Drawer (Chat or Participants) */}
        {drawer !== "none" && (
          <aside className="ml-3 flex w-80 shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 sm:w-96">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <h2 className="text-sm font-bold text-white">
                {drawer === "chat" ? "In-Call Messages" : "Participants & Waiting Room"}
              </h2>
              <button
                type="button"
                onClick={() => setDrawer("none")}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {drawer === "chat" ? (
              <>
                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {chatMessages.length === 0 ? (
                    <p className="text-center text-xs text-slate-400">
                      No messages yet. Messages sent here are saved with the meeting record.
                    </p>
                  ) : (
                    chatMessages.map((msg) => (
                      <div
                        key={msg._id}
                        className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-cyan-300">{msg.senderName}</span>
                          <span className="text-slate-500">
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-xs text-slate-200">
                          {msg.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={sendChatMessage}
                  className="flex items-center gap-2 border-t border-slate-800 p-3"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Send a message..."
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingChat || !chatInput.trim()}
                    className="rounded-xl bg-cyan-600 p-2 text-white hover:bg-cyan-700 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
                {mode === "host" && waitingList.length > 0 && (
                  <div>
                    <h3 className="mb-2 font-bold uppercase tracking-wider text-amber-400">
                      Waiting Room ({waitingList.length})
                    </h3>
                    <div className="space-y-2">
                      {waitingList.map((w) => (
                        <div
                          key={w._id}
                          className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-950/30 p-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white">{w.displayName}</p>
                            <p className="text-[11px] text-slate-400">
                              {w.consentGiven ? "Recording consented" : "No recording consent"}
                            </p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleWaitingAction(w._id, "reject")}
                              className="rounded-lg bg-slate-800 p-1.5 text-rose-300 hover:bg-slate-700"
                              title="Decline"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleWaitingAction(w._id, "approve")}
                              className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-500"
                              title="Admit"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="mb-2 font-bold uppercase tracking-wider text-slate-400">
                    In Meeting ({participantTiles.length})
                  </h3>
                  <div className="space-y-2">
                    {participantTiles.map((tile) => (
                      <div
                        key={tile.key}
                        className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{tile.displayName}</p>
                          <p className="text-[11px] text-slate-400">{tile.roleLabel}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {tile.audioEnabled ? (
                            <Mic className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <MicOff className="h-3.5 w-3.5 text-rose-400" />
                          )}
                          {tile.videoEnabled ? (
                            <Video className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <VideoOff className="h-3.5 w-3.5 text-slate-500" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {mode === "host" && allDbParticipants.length > 0 && (
                  <div>
                    <h3 className="mb-2 font-bold uppercase tracking-wider text-slate-400">
                      Session History ({allDbParticipants.length})
                    </h3>
                    <div className="space-y-1.5">
                      {allDbParticipants.map((p) => (
                        <div
                          key={p._id}
                          className="flex items-center justify-between rounded-lg bg-slate-950/40 px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="truncate text-slate-300">{p.displayName}</span>
                          <span className="capitalize text-slate-400">{p.waitingStatus}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Controls */}
      <footer className="border-t border-slate-800 bg-slate-900/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={toggleMic}
            className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-semibold transition sm:text-sm ${
              micEnabled
                ? "bg-slate-800 text-white hover:bg-slate-700"
                : "bg-rose-600 text-white hover:bg-rose-700"
            }`}
          >
            {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            <span className="hidden sm:inline">{micEnabled ? "Mute" : "Unmute"}</span>
          </button>

          <button
            type="button"
            onClick={toggleCam}
            className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-semibold transition sm:text-sm ${
              camEnabled
                ? "bg-slate-800 text-white hover:bg-slate-700"
                : "bg-rose-600 text-white hover:bg-rose-700"
            }`}
          >
            {camEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            <span className="hidden sm:inline">{camEnabled ? "Camera On" : "Camera Off"}</span>
          </button>

          <button
            type="button"
            onClick={toggleScreenShare}
            className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-semibold transition sm:text-sm ${
              screenEnabled
                ? "bg-cyan-600 text-white hover:bg-cyan-700"
                : "bg-slate-800 text-white hover:bg-slate-700"
            }`}
          >
            {screenEnabled ? <MonitorOff className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}
            <span className="hidden sm:inline">
              {screenEnabled ? "Stop Share" : "Share Screen"}
            </span>
          </button>

          {mode === "host" && (
            <button
              type="button"
              disabled={recordingBusy}
              onClick={() =>
                handleRecordingAction(recordingActive ? "stop" : "consent_and_start")
              }
              className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-semibold transition sm:text-sm ${
                recordingActive
                  ? "bg-rose-600/20 text-rose-300 ring-1 ring-rose-500/40 hover:bg-rose-600/30"
                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              <Radio className={`h-4 w-4 ${recordingActive ? "animate-pulse text-rose-400" : ""}`} />
              <span className="hidden sm:inline">
                {recordingActive ? "Stop Rec" : "Record"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setDrawer((cur) => (cur === "chat" ? "none" : "chat"));
              setUnreadChat(0);
            }}
            className={`relative inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-semibold transition sm:text-sm ${
              drawer === "chat"
                ? "bg-cyan-600 text-white"
                : "bg-slate-800 text-white hover:bg-slate-700"
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span className="hidden sm:inline">Chat</span>
            {unreadChat > 0 && (
              <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {unreadChat}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setDrawer((cur) => (cur === "participants" ? "none" : "participants"))
            }
            className={`relative inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-semibold transition sm:text-sm ${
              drawer === "participants"
                ? "bg-cyan-600 text-white"
                : "bg-slate-800 text-white hover:bg-slate-700"
            }`}
          >
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">People ({participantTiles.length})</span>
            {mode === "host" && waitingList.length > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                {waitingList.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-slate-800 text-white hover:bg-slate-700"
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          {mode === "host" ? (
            <>
              <button
                type="button"
                onClick={handleLeaveCall}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-slate-700 px-4 text-xs font-semibold text-white hover:bg-slate-600 sm:text-sm"
              >
                Leave
              </button>
              <button
                type="button"
                onClick={() => setEndDialogOpen(true)}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-rose-600 px-5 text-xs font-bold text-white hover:bg-rose-700 sm:text-sm"
              >
                <PhoneOff className="h-4 w-4" />
                End Meeting
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleLeaveCall}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-rose-600 px-5 text-xs font-bold text-white hover:bg-rose-700 sm:text-sm"
            >
              <PhoneOff className="h-4 w-4" />
              Leave Call
            </button>
          )}
        </div>
      </footer>

      {/* End Meeting Dialog (Host Only) */}
      {endDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setEndDialogOpen(false)}
          />
          <div className="relative w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white">End Meeting for All?</h3>
            <p className="mt-1.5 text-xs text-slate-400">
              Ending the meeting will disconnect all participants, automatically stop any active
              recording, and queue upload to secure storage.
            </p>
            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                Employee Remarks / Call Outcome (Optional)
              </label>
              <textarea
                rows={3}
                value={endRemarks}
                onChange={(e) => setEndRemarks(e.target.value)}
                placeholder="Summarize client discussion, follow-up actions, or closure notes..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEndDialogOpen(false)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={endingMeeting}
                onClick={handleEndMeeting}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {endingMeeting ? "Ending..." : "End Meeting"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
