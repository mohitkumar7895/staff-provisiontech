"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { MeetingRoomClient } from "@/components/meetings/MeetingRoomClient";
import { AlertTriangle, ArrowLeft, Loader2, Video } from "lucide-react";

type JoinPayload = {
  meeting: {
    _id: string;
    title: string;
    employeeName: string;
    customerName: string;
    status: string;
    recordingConsent: boolean;
    recordingStatus: string;
  };
  token: string;
  wsUrl: string;
};

export default function HostMeetingRoomPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const meetingId = params?.id;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<JoinPayload | null>(null);

  useEffect(() => {
    if (!meetingId) return;
    let active = true;

    async function joinRoom() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/meetings/${meetingId}/join`, {
          method: "POST",
        });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          if (active) setError(data.error || "Unable to join meeting room");
          return;
        }
        if (active) setPayload(data);
      } catch {
        if (active) setError("Network error while connecting to meeting service");
      } finally {
        if (active) setLoading(false);
      }
    }

    joinRoom();
    return () => {
      active = false;
    };
  }, [meetingId, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-white">
        <Loader2 className="h-10 w-10 animate-spin text-cyan-400" />
        <p className="mt-4 text-sm font-medium text-slate-300">
          Preparing secure HD meeting room...
        </p>
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-white">
        <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
          <div className="flex items-center gap-3 text-rose-400">
            <AlertTriangle className="h-7 w-7 shrink-0" />
            <h1 className="text-xl font-bold">Unable to Enter Meeting Room</h1>
          </div>
          <p className="mt-3 text-sm text-slate-300">
            {error || "Meeting token could not be issued."}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/meetings"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Meetings
            </Link>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-700"
            >
              <Video className="h-4 w-4" />
              Retry Connection
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <MeetingRoomClient
      mode="host"
      meetingId={payload.meeting._id}
      roomTitle={payload.meeting.title}
      hostName={payload.meeting.employeeName}
      customerName={payload.meeting.customerName}
      token={payload.token}
      wsUrl={payload.wsUrl}
      initialStatus={payload.meeting.status}
      initialRecordingConsent={Boolean(payload.meeting.recordingConsent)}
      initialRecordingStatus={payload.meeting.recordingStatus || "not_started"}
      onLeaveRedirectUrl="/meetings"
    />
  );
}
