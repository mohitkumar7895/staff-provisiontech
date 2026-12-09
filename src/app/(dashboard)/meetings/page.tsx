"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Breadcrumb } from "@/components/modules/Breadcrumb";
import { ConfirmDialog } from "@/components/modules/ConfirmDialog";
import {
  PageShell,
  StatusBadge,
  btnPrimary,
  btnSecondary,
  formInput,
  formSelect,
  formTextarea,
} from "@/components/modules/DataTable";
import { EmptyState } from "@/components/modules/EmptyState";
import { moduleBreadcrumbs, MODULE_REGISTRY } from "@/lib/navigation";
import toast from "react-hot-toast";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  History,
  Link2,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Video,
  X,
} from "lucide-react";

const mod = MODULE_REGISTRY.meetings;

type RecordingSummary = {
  _id: string;
  status: string;
  durationSeconds: number;
  fileSizeBytes: number;
} | null;

type MeetingItem = {
  _id: string;
  employeeId: string;
  employeeName: string;
  clientId?: string | null;
  customerName: string;
  customerMobile: string;
  customerEmail?: string | null;
  title: string;
  description?: string | null;
  meetingType: "instant" | "scheduled";
  roomName: string;
  joinToken: string;
  joinUrl: string;
  linkExpiresAt?: string | null;
  status: "Scheduled" | "Waiting" | "Live" | "Completed" | "Cancelled";
  scheduledAt?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  durationSeconds: number;
  recordingConsent: boolean;
  recordingStatus: string;
  employeeRemarks?: string | null;
  waitingCount?: number;
  recording?: RecordingSummary;
  createdAt: string;
};

type ClientLite = {
  _id: string;
  name: string;
  mobileNumber?: string;
  email?: string;
};

const TABS = [
  { id: "all", label: "All Meetings" },
  { id: "upcoming", label: "Upcoming & Live" },
  { id: "completed", label: "Completed" },
  { id: "history", label: "History" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function formatDurationText(seconds?: number): string {
  const s = Number(seconds || 0);
  if (s <= 0) return "—";
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return `${rem}s`;
  return `${mins}m ${rem}s`;
}

function recordingBadgeLabel(status?: string): string {
  switch (status) {
    case "starting":
      return "Starting Rec";
    case "recording":
      return "Recording";
    case "uploading":
      return "Uploading";
    case "processing":
      return "Processing";
    case "completed":
      return "Recorded";
    case "retrying":
      return "Retrying Upload";
    case "failed":
      return "Rec Failed";
    default:
      return "No Recording";
  }
}

function buildWhatsAppShareUrl(m: MeetingItem): string {
  const cleanDigits = String(m.customerMobile || "").replace(/\D+/g, "");
  const scheduleNote = m.scheduledAt
    ? `\nScheduled: ${new Date(m.scheduledAt).toLocaleString()}`
    : "";
  const message = `Hello ${m.customerName},\nYou are invited to our video meeting: "${m.title}".${scheduleNote}\n\nJoin directly from your browser (no login or app needed):\n${m.joinUrl}`;
  return cleanDigits.length >= 8
    ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export default function EmployeeMeetingsPage() {
  const [items, setItems] = useState<MeetingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabId>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [clients, setClients] = useState<ClientLite[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdMeeting, setCreatedMeeting] = useState<MeetingItem | null>(null);

  const [form, setForm] = useState({
    meetingType: "instant" as "instant" | "scheduled",
    clientId: "",
    customerName: "",
    customerMobile: "",
    customerEmail: "",
    title: "",
    description: "",
    scheduledAt: "",
    linkValidityHours: "72",
  });

  const [remarksTarget, setRemarksTarget] = useState<MeetingItem | null>(null);
  const [remarksText, setRemarksText] = useState("");
  const [savingRemarks, setSavingRemarks] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    mode: "delete" | "cancel";
    meeting: MeetingItem | null;
  }>({ open: false, mode: "cancel", meeting: null });

  const loadMeetings = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        tab,
        page: String(page),
        limit: "12",
      });
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/meetings?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to load meetings");
        return;
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } catch {
      toast.error("Failed to fetch meetings");
    } finally {
      setLoading(false);
    }
  }, [tab, page, search]);

  useEffect(() => {
    loadMeetings();
  }, [loadMeetings]);

  // Poll silently every 15s for waiting room badges / live status updates
  useEffect(() => {
    const id = setInterval(() => {
      loadMeetings();
    }, 15000);
    return () => clearInterval(id);
  }, [loadMeetings]);

  useEffect(() => {
    fetch("/api/clients?lite=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.items)) setClients(d.items);
      })
      .catch(() => {});
  }, []);

  const openCreateModal = (type: "instant" | "scheduled") => {
    setCreatedMeeting(null);
    setForm({
      meetingType: type,
      clientId: "",
      customerName: "",
      customerMobile: "",
      customerEmail: "",
      title: "",
      description: "",
      scheduledAt:
        type === "scheduled"
          ? new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16)
          : "",
      linkValidityHours: "72",
    });
    setModalOpen(true);
  };

  const handleSelectClient = (clientId: string) => {
    const found = clients.find((c) => c._id === clientId);
    setForm((prev) => ({
      ...prev,
      clientId,
      customerName: found ? found.name : prev.customerName,
      customerMobile: found?.mobileNumber ? found.mobileNumber : prev.customerMobile,
      customerEmail: found?.email ? found.email : prev.customerEmail,
    }));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.customerName.trim() || !form.customerMobile.trim()) {
      toast.error("Meeting title, customer name, and mobile number are required");
      return;
    }
    if (form.meetingType === "scheduled" && !form.scheduledAt) {
      toast.error("Please select a scheduled date and time");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meetingType: form.meetingType,
          clientId: form.clientId || null,
          customerName: form.customerName.trim(),
          customerMobile: form.customerMobile.trim(),
          customerEmail: form.customerEmail.trim() || null,
          title: form.title.trim(),
          description: form.description.trim() || null,
          scheduledAt:
            form.meetingType === "scheduled" && form.scheduledAt
              ? new Date(form.scheduledAt).toISOString()
              : null,
          linkValidityHours: Number(form.linkValidityHours) || 72,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to create meeting");
        return;
      }
      toast.success(
        form.meetingType === "instant"
          ? "Instant meeting created and link ready"
          : "Meeting scheduled and invite link generated"
      );
      setCreatedMeeting(data.item);
      await loadMeetings();
    } catch {
      toast.error("Error creating meeting");
    } finally {
      setSubmitting(false);
    }
  };

  const copyMeetingLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Meeting link copied to clipboard");
    } catch {
      toast.error("Unable to copy link");
    }
  };

  const handleRegenerateLink = async (meeting: MeetingItem) => {
    try {
      const res = await fetch(`/api/meetings/${meeting._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerateLink: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to regenerate link");
        return;
      }
      toast.success("Fresh expiring meeting link generated");
      await loadMeetings();
    } catch {
      toast.error("Unable to regenerate link");
    }
  };

  const handleSaveRemarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarksTarget) return;
    setSavingRemarks(true);
    try {
      const res = await fetch(`/api/meetings/${remarksTarget._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeRemarks: remarksText }),
      });
      if (!res.ok) {
        const d = await res.json();
        toast.error(d.error || "Failed to update remarks");
        return;
      }
      toast.success("Meeting remarks saved");
      setRemarksTarget(null);
      await loadMeetings();
    } catch {
      toast.error("Unable to save remarks");
    } finally {
      setSavingRemarks(false);
    }
  };

  const handleConfirmAction = async () => {
    const target = confirmState.meeting;
    if (!target) return;
    try {
      const res =
        confirmState.mode === "delete"
          ? await fetch(`/api/meetings/${target._id}`, { method: "DELETE" })
          : await fetch(`/api/meetings/${target._id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: "Cancelled" }),
            });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Action failed");
        return;
      }
      toast.success(
        confirmState.mode === "delete" ? "Meeting deleted" : "Meeting marked as cancelled"
      );
      setConfirmState({ open: false, mode: "cancel", meeting: null });
      await loadMeetings();
    } catch {
      toast.error("Request failed");
    }
  };

  return (
    <PageShell
      title={mod.title}
      subtitle="Create instant or scheduled customer video calls, share invite links, admit guests from the waiting room, and track automatic cloud recordings."
      breadcrumbs={<Breadcrumb items={moduleBreadcrumbs("meetings")} />}
      action={
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openCreateModal("scheduled")}
            className={btnSecondary}
          >
            <Calendar className="h-4 w-4 text-cyan-600" />
            Schedule Meeting
          </button>
          <button
            type="button"
            onClick={() => openCreateModal("instant")}
            className={btnPrimary}
          >
            <Plus className="h-4 w-4" />
            Instant Meeting
          </button>
        </div>
      }
      headerExtra={
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  tab === t.id
                    ? "bg-cyan-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {t.id === "upcoming" && <Clock className="h-3.5 w-3.5" />}
                {t.id === "completed" && <CheckCircle2 className="h-3.5 w-3.5" />}
                {t.id === "history" && <History className="h-3.5 w-3.5" />}
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title, customer, mobile..."
                className={`${formInput} pl-9`}
              />
            </div>
            <button
              type="button"
              onClick={loadMeetings}
              className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Refresh meetings"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>
      }
    >
      {loading && items.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No meetings found"
          description="Create an instant video meeting or schedule one with a customer to generate a secure browser meeting link."
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((m) => {
              const recStatus = m.recording?.status || m.recordingStatus;
              const hasRecording = Boolean(
                m.recording && m.recording.status !== "not_started"
              );
              const isClosed = m.status === "Completed" || m.status === "Cancelled";
              return (
                <article
                  key={m._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-cyan-300/70 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            status={m.status}
                            colorMap={{
                              Live: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
                              Waiting:
                                "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
                              Scheduled:
                                "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300",
                              Completed:
                                "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
                              Cancelled:
                                "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
                            }}
                          />
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {m.meetingType}
                          </span>
                          {(m.waitingCount || 0) > 0 && (
                            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-slate-950">
                              {m.waitingCount} waiting
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 truncate text-base font-bold text-slate-900 dark:text-white">
                          {m.title}
                        </h3>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          recStatus === "completed"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                            : recStatus === "recording" || recStatus === "starting"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                            : recStatus === "failed"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                        title="Recording files can only be managed by Super Admin"
                      >
                        {recordingBadgeLabel(recStatus)}
                      </span>
                    </div>

                    {m.description && (
                      <p className="mt-1.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {m.description}
                      </p>
                    )}

                    <div className="mt-4 space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-950/60">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Customer</span>
                        <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                          {m.customerName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Phone className="h-3 w-3" /> Mobile
                        </span>
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {m.customerMobile}
                        </span>
                      </div>
                      {m.customerEmail && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Email</span>
                          <span className="truncate text-slate-700 dark:text-slate-300">
                            {m.customerEmail}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">
                          {m.scheduledAt ? "Scheduled" : "Created"}
                        </span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {new Date(m.scheduledAt || m.createdAt).toLocaleString()}
                        </span>
                      </div>
                      {m.durationSeconds > 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Duration</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {formatDurationText(m.durationSeconds)}
                          </span>
                        </div>
                      )}
                    </div>

                    {m.employeeRemarks && (
                      <div className="mt-2.5 rounded-xl border border-slate-200/80 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Remarks:{" "}
                        </span>
                        {m.employeeRemarks}
                      </div>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                    <div className="flex flex-wrap gap-2">
                      {!isClosed && (
                        <Link
                          href={`/meetings/room/${m._id}`}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-cyan-700"
                        >
                          <Video className="h-3.5 w-3.5" />
                          Join Meeting
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => copyMeetingLink(m.joinUrl)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        title="Copy customer meeting link"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy Link
                      </button>
                      <a
                        href={buildWhatsAppShareUrl(m)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-900/20 dark:text-emerald-300"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setRemarksTarget(m);
                          setRemarksText(m.employeeRemarks || "");
                        }}
                        className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-cyan-600 dark:text-slate-400"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {m.employeeRemarks ? "Edit Remarks" : "Add Remarks"}
                      </button>

                      <div className="flex items-center gap-3">
                        {!isClosed && (
                          <button
                            type="button"
                            onClick={() => handleRegenerateLink(m)}
                            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-cyan-600 dark:text-slate-400"
                            title="Generate a fresh meeting link and invalidate old token"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            New Link
                          </button>
                        )}
                        {!isClosed && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({ open: true, mode: "cancel", meeting: m })
                            }
                            className="font-medium text-amber-600 hover:underline dark:text-amber-400"
                          >
                            Cancel
                          </button>
                        )}
                        {!hasRecording && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({ open: true, mode: "delete", meeting: m })
                            }
                            className="inline-flex items-center gap-1 font-medium text-rose-600 hover:underline dark:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900">
              <span className="text-slate-500">
                Page {page} of {totalPages} ({total} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className={btnSecondary}
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className={btnSecondary}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create Instant / Scheduled Meeting Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setModalOpen(false)}
          />
          <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {createdMeeting
                  ? "Meeting Link Generated"
                  : form.meetingType === "instant"
                  ? "Create Instant Meeting"
                  : "Schedule Customer Meeting"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {createdMeeting ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800/50 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Share this unique meeting link with {createdMeeting.customerName}
                  </p>
                  <p className="mt-2 break-all rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-800 ring-1 ring-emerald-200 dark:bg-slate-950 dark:text-slate-100 dark:ring-emerald-900">
                    {createdMeeting.joinUrl}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Link
                    href={`/meetings/room/${createdMeeting._id}`}
                    className={`${btnPrimary} flex-1`}
                  >
                    <Video className="h-4 w-4" />
                    Join Meeting Room Now
                  </Link>
                  <button
                    type="button"
                    onClick={() => copyMeetingLink(createdMeeting.joinUrl)}
                    className={btnSecondary}
                  >
                    <Copy className="h-4 w-4" />
                    Copy Link
                  </button>
                  <a
                    href={buildWhatsAppShareUrl(createdMeeting)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Share via WhatsApp
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                  {(["instant", "scheduled"] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, meetingType: type }))}
                      className={`rounded-lg py-2 text-xs font-bold capitalize transition ${
                        form.meetingType === type
                          ? "bg-white text-cyan-700 shadow-sm dark:bg-slate-900 dark:text-cyan-300"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {type === "instant" ? "Instant Meeting" : "Schedule Later"}
                    </button>
                  ))}
                </div>

                {clients.length > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Prefill from Existing Customer (Optional)
                    </label>
                    <select
                      value={form.clientId}
                      onChange={(e) => handleSelectClient(e.target.value)}
                      className={formSelect}
                    >
                      <option value="">-- Enter customer details manually --</option>
                      {clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name} {c.mobileNumber ? `(${c.mobileNumber})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.customerName}
                      onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                      placeholder="Full name"
                      className={formInput}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Customer Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={form.customerMobile}
                      onChange={(e) => setForm({ ...form, customerMobile: e.target.value })}
                      placeholder="+91 98XXXXXXXX"
                      className={formInput}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Customer Email
                    </label>
                    <input
                      type="email"
                      value={form.customerEmail}
                      onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                      placeholder="customer@company.com"
                      className={formInput}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Link Expiry
                    </label>
                    <select
                      value={form.linkValidityHours}
                      onChange={(e) =>
                        setForm({ ...form, linkValidityHours: e.target.value })
                      }
                      className={formSelect}
                    >
                      <option value="24">24 Hours</option>
                      <option value="72">3 Days (72 Hours)</option>
                      <option value="168">7 Days</option>
                      <option value="720">30 Days</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Meeting Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Website requirement discussion / Demo call"
                    className={formInput}
                  />
                </div>

                {form.meetingType === "scheduled" && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Scheduled Date & Time *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={form.scheduledAt}
                      onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                      className={formInput}
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Description / Agenda
                  </label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Meeting topics, onboarding checklist, or notes..."
                    className={formTextarea}
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className={btnSecondary}
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className={btnPrimary}>
                    {submitting
                      ? "Creating..."
                      : form.meetingType === "instant"
                      ? "Create Instant Link"
                      : "Schedule Meeting"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Remarks Modal */}
      {remarksTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setRemarksTarget(null)}
          />
          <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Meeting Remarks
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {remarksTarget.title} — {remarksTarget.customerName}
            </p>
            <form onSubmit={handleSaveRemarks} className="mt-4 space-y-4">
              <textarea
                rows={4}
                value={remarksText}
                onChange={(e) => setRemarksText(e.target.value)}
                placeholder="Enter discussion summary, next steps, or client feedback..."
                className={formTextarea}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRemarksTarget(null)}
                  className={btnSecondary}
                >
                  Cancel
                </button>
                <button type="submit" disabled={savingRemarks} className={btnPrimary}>
                  {savingRemarks ? "Saving..." : "Save Remarks"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmState.open}
        title="Are you sure you want to delete?"
        message={
          confirmState.mode === "delete"
            ? `This will permanently remove "${confirmState.meeting?.title}".`
            : `Are you sure you want to cancel "${confirmState.meeting?.title}"? The customer join link will be disabled.`
        }
        confirmLabel={confirmState.mode === "delete" ? "Delete" : "Cancel Meeting"}
        danger
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState({ open: false, mode: "cancel", meeting: null })}
      />
    </PageShell>
  );
}
