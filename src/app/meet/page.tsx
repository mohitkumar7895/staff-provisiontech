import { Video } from "lucide-react";

export default function PublicMeetingIndexPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950 p-6 text-white">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/95 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-600 text-white shadow-lg shadow-cyan-600/25">
          <Video className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-white">Video Meeting Portal</h1>
        <p className="mt-2.5 text-sm text-slate-300">
          Please open the private meeting invite link sent to you via WhatsApp or email to join your
          video call.
        </p>
        <p className="mt-4 text-xs text-slate-500">
          No account, login, or application download is required.
        </p>
      </div>
    </div>
  );
}
