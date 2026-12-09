"use client";

import { useCallback, useEffect, useState } from "react";
import { Breadcrumb } from "@/components/modules/Breadcrumb";
import { ConfirmDialog } from "@/components/modules/ConfirmDialog";
import {
  DataTable,
  PageShell,
  StatusBadge,
  btnPrimary,
  btnSecondary,
  formInput,
  formSelect,
  type Column,
} from "@/components/modules/DataTable";
import { moduleBreadcrumbs, MODULE_REGISTRY } from "@/lib/navigation";
import toast from "react-hot-toast";
import {
  Calendar,
  Download,
  Eye,
  FileSpreadsheet,
  Film,
  Play,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";

const mod = MODULE_REGISTRY.adminMeetings;

type AdminParticipant = {
  _id: string;
  displayName: string;
  participantType: string;
  waitingStatus: string;
  consentGiven: boolean;
  joinedAt?: string | null;
  leftAt?: string | null;
};

type AdminRecording = {
  _id: string;
  status: string;
  fileSizeBytes?: number;
  durationSeconds?: number;
  storageKey?: string | null;
  lastError?: string | null;
  retryCount?: number;
};

type AdminMeetingRow = {
  _id: string;
  employeeId: string;
  employeeName: string;
  customerName: string;
  customerMobile: string;
  customerEmail?: string | null;
  title: string;
  description?: string | null;
  meetingType: string;
  status: string;
  scheduledAt?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  durationSeconds: number;
  notes?: string | null;
  employeeRemarks?: string | null;
  recordingStatus: string;
  participants: AdminParticipant[];
  recording: AdminRecording | null;
  createdAt: string;
};

type Stats = {
  totalMeetings: number;
  todayMeetings: number;
  liveMeetings: number;
  upcomingMeetings: number;
  completedMeetings: number;
  cancelledMeetings: number;
};

type EmployeeOption = {
  _id: string;
  name: string;
  email: string;
};

function formatDuration(seconds?: number): string {
  const s = Number(seconds || 0);
  if (s <= 0) return "—";
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
}

function formatBytes(bytes?: number): string {
  const b = Number(bytes || 0);
  if (b <= 0) return "";
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AdminMeetingManagementPage() {
  const [items, setItems] = useState<AdminMeetingRow[]>([]);
  const [stats, setStats] = useState<Stats>({
    totalMeetings: 0,
    todayMeetings: 0,
    liveMeetings: 0,
    upcomingMeetings: 0,
    completedMeetings: 0,
    cancelledMeetings: 0,
  });
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [employeeId, setEmployeeId] = useState("");
  const [customer, setCustomer] = useState("");
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [detailRow, setDetailRow] = useState<AdminMeetingRow | null>(null);
  const [playerModal, setPlayerModal] = useState<{
    open: boolean;
    title: string;
    url: string;
    loading: boolean;
  }>({ open: false, title: "", url: "", loading: false });

  const [deleteRecConfirm, setDeleteRecConfirm] = useState<{
    open: boolean;
    recordingId: string | null;
    title: string;
  }>({ open: false, recordingId: null, title: "" });

  const buildFilterQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (employeeId) qs.set("employeeId", employeeId);
    if (customer.trim()) qs.set("customer", customer.trim());
    if (status) qs.set("status", status);
    if (dateFrom) qs.set("dateFrom", dateFrom);
    if (dateTo) qs.set("dateTo", dateTo);
    if (search.trim()) qs.set("search", search.trim());
    return qs;
  }, [employeeId, customer, status, dateFrom, dateTo, search]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildFilterQuery();
      qs.set("page", String(page));
      qs.set("limit", "15");
      const res = await fetch(`/api/admin/meetings?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to load meeting management data");
        return;
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      if (data.stats) setStats(data.stats);
      if (Array.isArray(data.employees)) setEmployees(data.employees);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } catch {
      toast.error("Error loading meetings");
    } finally {
      setLoading(false);
    }
  }, [buildFilterQuery, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const id = setInterval(() => {
      loadData();
    }, 20000);
    return () => clearInterval(id);
  }, [loadData]);

  const handlePlayRecording = async (row: AdminMeetingRow) => {
    if (!row.recording?._id) return;
    setPlayerModal({ open: true, title: `${row.title} — ${row.customerName}`, url: "", loading: true });
    try {
      const res = await fetch(`/api/admin/meetings/recordings/${row.recording._id}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Unable to fetch signed video URL");
        setPlayerModal({ open: false, title: "", url: "", loading: false });
        return;
      }
      setPlayerModal({
        open: true,
        title: `${row.title} — ${row.customerName}`,
        url: data.url,
        loading: false,
      });
    } catch {
      toast.error("Failed to load video stream");
      setPlayerModal({ open: false, title: "", url: "", loading: false });
    }
  };

  const handleDownloadRecording = async (recordingId: string) => {
    try {
      const res = await fetch(`/api/admin/meetings/recordings/${recordingId}?download=1`);
      const data = await res.json();
      if (!res.ok || !data.url) {
        toast.error(data.error || "Download URL unavailable");
        return;
      }
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Failed to generate recording download link");
    }
  };

  const handleRetrySyncRecording = async (recordingId: string) => {
    try {
      const res = await fetch(`/api/admin/meetings/recordings/${recordingId}`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to retry/sync recording");
        return;
      }
      toast.success("Recording status synchronized / upload retried");
      await loadData();
    } catch {
      toast.error("Error retrying recording job");
    }
  };

  const handleDeleteRecording = async () => {
    if (!deleteRecConfirm.recordingId) return;
    try {
      const res = await fetch(
        `/api/admin/meetings/recordings/${deleteRecConfirm.recordingId}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to delete recording");
        return;
      }
      toast.success("Recording permanently deleted");
      setDeleteRecConfirm({ open: false, recordingId: null, title: "" });
      await loadData();
    } catch {
      toast.error("Delete request failed");
    }
  };

  const triggerExport = (format: "xlsx" | "csv") => {
    const qs = buildFilterQuery();
    qs.set("format", format);
    window.location.href = `/api/admin/meetings/reports?${qs.toString()}`;
  };

  const resetFilters = () => {
    setEmployeeId("");
    setCustomer("");
    setStatus("");
    setDateFrom("");
    setDateTo("");
    setSearch("");
    setPage(1);
  };

  const columns: Column<AdminMeetingRow>[] = [
    {
      key: "title",
      label: "Meeting",
      render: (r) => (
        <div className="min-w-[170px]">
          <p className="font-semibold text-slate-900 dark:text-white">{r.title}</p>
          <p className="text-xs text-slate-500">
            Host: {r.employeeName} • <span className="capitalize">{r.meetingType}</span>
          </p>
        </div>
      ),
    },
    {
      key: "customerName",
      label: "Customer",
      render: (r) => (
        <div className="min-w-[150px]">
          <p className="font-medium text-slate-800 dark:text-slate-100">{r.customerName}</p>
          <p className="font-mono text-xs text-slate-500">{r.customerMobile}</p>
        </div>
      ),
    },
    {
      key: "timing",
      label: "Start / End & Duration",
      render: (r) => (
        <div className="min-w-[170px] text-xs">
          <p className="text-slate-700 dark:text-slate-300">
            Start: {r.startedAt ? new Date(r.startedAt).toLocaleString() : r.scheduledAt ? new Date(r.scheduledAt).toLocaleString() : "—"}
          </p>
          <p className="text-slate-500">
            End: {r.endedAt ? new Date(r.endedAt).toLocaleString() : "—"}
          </p>
          <p className="mt-0.5 font-semibold text-cyan-700 dark:text-cyan-400">
            Duration: {formatDuration(r.durationSeconds)}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "participants",
      label: "Participants",
      render: (r) => (
        <button
          type="button"
          onClick={() => setDetailRow(r)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
        >
          <Users className="h-3.5 w-3.5 text-cyan-600" />
          {r.participants.length}
        </button>
      ),
    },
    {
      key: "recordingStatus",
      label: "Recording",
      render: (r) => {
        const rec = r.recording;
        const st = rec?.status || r.recordingStatus || "not_started";
        const sizeLabel = formatBytes(rec?.fileSizeBytes);
        return (
          <div className="min-w-[140px]">
            <StatusBadge
              status={st}
              colorMap={{
                completed: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
                recording: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300",
                starting: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300",
                processing: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
                uploading: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
                retrying: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
                failed: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300",
                not_started: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
              }}
            />
            {sizeLabel && <p className="mt-0.5 text-[11px] text-slate-500">{sizeLabel}</p>}
            {rec?.lastError && (
              <p className="mt-0.5 line-clamp-1 text-[11px] text-rose-600" title={rec.lastError}>
                {rec.lastError}
              </p>
            )}
          </div>
        );
      },
    },
  ];

  const statCards = [
    { label: "Total Meetings", value: stats.totalMeetings, accent: "text-slate-900 dark:text-white" },
    { label: "Today's Meetings", value: stats.todayMeetings, accent: "text-cyan-600" },
    { label: "Live Now", value: stats.liveMeetings, accent: "text-emerald-600" },
    { label: "Upcoming", value: stats.upcomingMeetings, accent: "text-indigo-600" },
    { label: "Completed", value: stats.completedMeetings, accent: "text-blue-600" },
    { label: "Cancelled", value: stats.cancelledMeetings, accent: "text-rose-600" },
  ];

  return (
    <PageShell
      title={mod.title}
      subtitle="Super Admin overview of all employee-customer meetings, live status, cloud recordings, audit-logged playback, and Excel/CSV reports."
      breadcrumbs={<Breadcrumb items={moduleBreadcrumbs("adminMeetings")} />}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => triggerExport("csv")} className={btnSecondary}>
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button type="button" onClick={() => triggerExport("xlsx")} className={btnPrimary}>
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel (.xlsx)
          </button>
        </div>
      }
      headerExtra={
        <div className="mb-6 space-y-4">
          {/* KPI Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {statCards.map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </p>
                <p className={`mt-1.5 text-2xl font-bold ${card.accent}`}>{card.value}</p>
              </div>
            ))}
          </div>

          {/* Filter Bar */}
          <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Employee
              </label>
              <select
                value={employeeId}
                onChange={(e) => {
                  setEmployeeId(e.target.value);
                  setPage(1);
                }}
                className={formSelect}
              >
                <option value="">All Employees</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Customer
              </label>
              <input
                type="text"
                value={customer}
                onChange={(e) => {
                  setCustomer(e.target.value);
                  setPage(1);
                }}
                placeholder="Name / phone / email"
                className={formInput}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className={formSelect}
              >
                <option value="">All Statuses</option>
                <option value="Live">Live</option>
                <option value="Waiting">Waiting</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                From Date
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className={formInput}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                To Date
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className={formInput}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Search
              </label>
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Title or remarks..."
                    className={`${formInput} pl-8`}
                  />
                </div>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  title="Reset filters"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>
        </div>
      }
    >
      <DataTable
        columns={columns}
        data={items}
        loading={loading}
        rowKey={(r) => r._id}
        pagination={{
          page,
          totalPages,
          total,
          onPageChange: setPage,
        }}
        emptyTitle="No meetings match the current filters"
        emptyDescription="Try clearing filters or wait for employees to schedule or launch customer meetings."
        actions={(r) => {
          const rec = r.recording;
          const isReady = rec?.status === "completed" && Boolean(rec?.storageKey);
          const canRetry =
            rec && (rec.status === "failed" || rec.status === "retrying" || rec.status === "recording");

          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDetailRow(r)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                title="View participants, notes & remarks"
              >
                <Eye className="h-3.5 w-3.5" /> Details
              </button>

              {isReady && rec && (
                <>
                  <button
                    type="button"
                    onClick={() => handlePlayRecording(r)}
                    className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700"
                    title="Play recording in browser"
                  >
                    <Play className="h-3.5 w-3.5" /> Play
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadRecording(rec._id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    title="Download recording via temporary signed URL"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </>
              )}

              {canRetry && rec && (
                <button
                  type="button"
                  onClick={() => handleRetrySyncRecording(rec._id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300"
                  title="Sync LiveKit Egress status or retry recording"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Sync
                </button>
              )}

              {rec && (
                <button
                  type="button"
                  onClick={() =>
                    setDeleteRecConfirm({
                      open: true,
                      recordingId: rec._id,
                      title: `${r.title} (${r.customerName})`,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-900/20 dark:text-rose-300"
                  title="Delete recording from storage and audit log"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        }}
      />

      {/* Details & Participant Drawer/Modal */}
      {detailRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setDetailRow(null)}
          />
          <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {detailRow.title}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Employee: <strong>{detailRow.employeeName}</strong> • Customer:{" "}
                  <strong>{detailRow.customerName}</strong> ({detailRow.customerMobile})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="grid gap-3 rounded-xl bg-slate-50 p-4 text-xs dark:bg-slate-950/60 sm:grid-cols-2">
                <div>
                  <span className="text-slate-500">Status:</span>{" "}
                  <strong className="text-slate-900 dark:text-white">{detailRow.status}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Duration:</span>{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {formatDuration(detailRow.durationSeconds)}
                  </strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    Started:{" "}
                    {detailRow.startedAt ? new Date(detailRow.startedAt).toLocaleString() : "—"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Radio className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    Recording:{" "}
                    {detailRow.recording?.status || detailRow.recordingStatus || "not_started"}
                  </span>
                </div>
              </div>

              {(detailRow.description || detailRow.employeeRemarks || detailRow.notes) && (
                <div className="space-y-2 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
                  {detailRow.description && (
                    <p>
                      <strong className="text-slate-700 dark:text-slate-200">Agenda:</strong>{" "}
                      <span className="text-slate-600 dark:text-slate-300">
                        {detailRow.description}
                      </span>
                    </p>
                  )}
                  {detailRow.employeeRemarks && (
                    <p>
                      <strong className="text-slate-700 dark:text-slate-200">
                        Employee Remarks:
                      </strong>{" "}
                      <span className="text-slate-600 dark:text-slate-300">
                        {detailRow.employeeRemarks}
                      </span>
                    </p>
                  )}
                  {detailRow.notes && (
                    <p>
                      <strong className="text-slate-700 dark:text-slate-200">Notes:</strong>{" "}
                      <span className="text-slate-600 dark:text-slate-300">{detailRow.notes}</span>
                    </p>
                  )}
                </div>
              )}

              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Participant History ({detailRow.participants.length})
                </h3>
                {detailRow.participants.length === 0 ? (
                  <p className="text-xs text-slate-400">No participant join events logged yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detailRow.participants.map((p) => (
                      <div
                        key={p._id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800"
                      >
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {p.displayName}{" "}
                            <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {p.participantType}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Joined: {p.joinedAt ? new Date(p.joinedAt).toLocaleString() : "—"}
                            {p.leftAt ? ` • Left: ${new Date(p.leftAt).toLocaleString()}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              p.consentGiven
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                                : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                            }`}
                          >
                            {p.consentGiven ? "Consented" : "No Consent"}
                          </span>
                          <StatusBadge status={p.waitingStatus} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Signed Video Player Modal */}
      {playerModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            onClick={() => setPlayerModal({ open: false, title: "", url: "", loading: false })}
          />
          <div className="relative w-full max-w-4xl rounded-2xl border border-slate-700 bg-slate-950 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Film className="h-5 w-5 text-cyan-400" />
                <h3 className="truncate text-base font-bold">{playerModal.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPlayerModal({ open: false, title: "", url: "", loading: false })}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {playerModal.loading ? (
              <div className="flex h-72 items-center justify-center text-sm text-slate-300">
                Generating temporary signed playback URL...
              </div>
            ) : playerModal.url ? (
              <video
                controls
                autoPlay
                playsInline
                src={playerModal.url}
                className="max-h-[70vh] w-full rounded-xl bg-black"
              />
            ) : null}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteRecConfirm.open}
        title="Are you sure you want to delete?"
        message={`This will permanently delete the cloud recording for "${deleteRecConfirm.title}" and log the deletion in the audit trail.`}
        confirmLabel="Delete Recording"
        danger
        onConfirm={handleDeleteRecording}
        onCancel={() => setDeleteRecConfirm({ open: false, recordingId: null, title: "" })}
      />
    </PageShell>
  );
}
