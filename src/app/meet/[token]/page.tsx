"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { MeetingRoomClient } from "@/components/meetings/MeetingRoomClient";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldCheck,
  UserCheck,
  Video,
  XCircle,
} from "lucide-react";

type PublicMeetingInfo = {
  _id: string;
  title: string;
  description?: string | null;
  customerName: string;
  employeeName: string;
  status: string;
  scheduledAt?: string | null;
  recordingConsent: boolean;
  recordingStatus: string;
};

type PublicParticipant = {
  _id: string;
  displayName: string;
  waitingStatus: "waiting" | "approved" | "rejected";
  consentGiven: boolean;
};

type RoomAccess = {
  token: string;
  wsUrl: string;
  roomName: string;
};

export default function CustomerMeetingJoinPage() {
  const params = useParams<{ token: string }>();
  const joinToken = params?.token || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("Meeting Portal");
  const [livekitConfigured, setLivekitConfigured] = useState(true);
  const [meeting, setMeeting] = useState<PublicMeetingInfo | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [joining, setJoining] = useState(false);

  const [participant, setParticipant] = useState<PublicParticipant | null>(null);
  const [roomAccess, setRoomAccess] = useState<RoomAccess | null>(null);

  const loadInitialInfo = useCallback(async () => {
    if (!joinToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/meetings/public/${encodeURIComponent(joinToken)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid or expired meeting link");
        return;
      }
      setMeeting(data.meeting);
      setCompanyName(data.company?.name || "Video Consultation");
      setLivekitConfigured(Boolean(data.livekitConfigured));
      setDisplayName(data.meeting?.customerName || "");
    } catch {
      setError("Unable to reach the meeting server. Please check your internet connection.");
    } finally {
      setLoading(false);
    }
  }, [joinToken]);

  useEffect(() => {
    loadInitialInfo();
  }, [loadInitialInfo]);

  // Waiting room polling once participant is submitted
  useEffect(() => {
    if (!participant || participant.waitingStatus !== "waiting" || roomAccess) return;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/meetings/public/${encodeURIComponent(joinToken)}?participantId=${encodeURIComponent(
            participant._id
          )}`
        );
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Meeting ended or link expired");
          return;
        }
        if (data.meeting) setMeeting(data.meeting);
        if (data.participant) setParticipant(data.participant);
        if (data.roomAccess) setRoomAccess(data.roomAccess);
      } catch {
        // retry next tick
      }
    }, 2500);

    return () => clearInterval(timer);
  }, [joinToken, participant, roomAccess]);

  const handleRequestJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError("Please enter your name to join");
      return;
    }
    if (!consentGiven) {
      setError("Please confirm recording consent to proceed into the meeting.");
      return;
    }

    setJoining(true);
    setError(null);
    try {
      const res = await fetch(`/api/meetings/public/${encodeURIComponent(joinToken)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          consentGiven,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to join waiting room");
        return;
      }
      setParticipant(data.participant);
      if (data.roomAccess) {
        setRoomAccess(data.roomAccess);
      }
    } catch {
      setError("Network error while joining meeting");
    } finally {
      setJoining(false);
    }
  };

  // Connected & Admitted -> Launch full browser WebRTC room
  if (meeting && participant && participant.waitingStatus === "approved" && roomAccess) {
    return (
      <MeetingRoomClient
        mode="customer"
        meetingId={meeting._id}
        roomTitle={meeting.title}
        hostName={meeting.employeeName}
        customerName={participant.displayName}
        token={roomAccess.token}
        wsUrl={roomAccess.wsUrl}
        initialStatus={meeting.status}
        initialRecordingConsent={Boolean(meeting.recordingConsent)}
        initialRecordingStatus={meeting.recordingStatus || "not_started"}
        joinToken={joinToken}
        participantId={participant._id}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950 p-4 text-white">
      <div className="w-full max-w-lg rounded-3xl border border-slate-800 bg-slate-900/95 p-6 shadow-2xl backdrop-blur sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-600 text-white shadow-lg shadow-cyan-600/30">
            <Video className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-400">
              {companyName}
            </p>
            <h1 className="text-xl font-bold text-white">Secure Video Meeting</h1>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-14 text-slate-300">
            <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
            <p className="mt-3 text-sm">Verifying meeting invitation...</p>
          </div>
        ) : error && !meeting ? (
          <div className="mt-6 rounded-2xl border border-rose-500/30 bg-rose-950/30 p-5 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-rose-400" />
            <h2 className="mt-3 text-base font-bold text-white">Meeting Unavailable</h2>
            <p className="mt-1.5 text-sm text-rose-200">{error}</p>
          </div>
        ) : meeting && participant?.waitingStatus === "rejected" ? (
          <div className="mt-6 rounded-2xl border border-rose-500/30 bg-rose-950/30 p-6 text-center">
            <XCircle className="mx-auto h-12 w-12 text-rose-400" />
            <h2 className="mt-3 text-lg font-bold text-white">Join Request Declined</h2>
            <p className="mt-2 text-sm text-slate-300">
              The host ({meeting.employeeName}) declined entry to this session. Please contact them
              for a new meeting invitation if needed.
            </p>
          </div>
        ) : meeting && participant?.waitingStatus === "waiting" ? (
          <div className="mt-6 space-y-5">
            <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/30 p-6 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-cyan-500/20 text-cyan-300">
                <Clock className="h-7 w-7 animate-pulse" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-white">You are in the Waiting Room</h2>
              <p className="mt-2 text-sm text-slate-300">
                Waiting for <strong>{meeting.employeeName}</strong> to approve your request. Your
                video room will launch automatically once admitted.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-slate-800/80 px-3.5 py-1.5 text-xs text-slate-300">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                Signed in as {participant.displayName} (No registration needed)
              </div>
            </div>
          </div>
        ) : meeting ? (
          <form onSubmit={handleRequestJoin} className="mt-6 space-y-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <h2 className="text-lg font-bold text-white">{meeting.title}</h2>
              {meeting.description && (
                <p className="mt-1 text-xs text-slate-400">{meeting.description}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Host: {meeting.employeeName}
                </span>
                {meeting.scheduledAt && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-cyan-400" />
                    {new Date(meeting.scheduledAt).toLocaleString()}
                  </span>
                )}
              </div>
            </div>

            {!livekitConfigured && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/40 p-3 text-xs text-amber-200">
                Video server credentials are not configured yet on this deployment. Please notify
                the host.
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/40 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                Your Display Name *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => setConsentGiven(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-600 accent-cyan-500"
              />
              <span>
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <ShieldCheck className="h-4 w-4 text-cyan-400" />
                  Recording & Privacy Consent
                </span>
                <span className="mt-1 block text-slate-400">
                  I agree that this consultation (audio, video, and screen sharing) may be
                  automatically recorded and securely stored by {companyName} for service delivery
                  and quality assurance.
                </span>
              </span>
            </label>

            <button
              type="submit"
              disabled={joining || !livekitConfigured}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-cyan-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-600/25 transition hover:bg-cyan-700 disabled:opacity-50"
            >
              {joining ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Joining Waiting Room...
                </>
              ) : (
                <>
                  <Video className="h-4 w-4" /> Ask to Join Meeting
                </>
              )}
            </button>

            <p className="text-center text-[11px] text-slate-500">
              Runs directly in your browser on desktop, tablet, and mobile. No account required.
            </p>
          </form>
        ) : null}
      </div>
    </div>
  );
}
