"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { useAuth } from "@/components/AuthProvider";
import { Breadcrumb } from "@/components/modules/Breadcrumb";
import { ConfirmDialog } from "@/components/modules/ConfirmDialog";
import {
  StatusBadge,
  btnPrimary,
  btnSecondary,
  formInput,
  formSelect,
  formTextarea,
} from "@/components/modules/DataTable";
import { EmptyState } from "@/components/modules/EmptyState";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Download,
  ExternalLink,
  FolderGit2,
  ListTodo,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";

type WorkLogItem = {
  _id: string;
  employeeId: string;
  employeeName: string;
  designation: string;
  submissionDate: string;
  projectName: string;
  taskTitle: string;
  category: string;
  completedWork: string;
  pendingWork: string;
  status: "Pending" | "In Progress" | "In Review" | "Completed" | "On Hold";
  priority: "Low" | "Medium" | "High" | "Urgent";
  hoursSpent: number;
  progressPercent: number;
  dueDate: string | null;
  referenceLink: string;
  blockers: string;
  remarks: string;
  createdAt: string;
};

type AssignedTaskItem = {
  _id: string;
  title: string;
  description?: string;
  status?: string;
  priority?: string;
  progress?: number;
  dueDate?: string;
};

type ProjectOption = {
  _id: string;
  name: string;
  status: string;
};

type DeveloperOption = {
  _id: string;
  name: string;
  designation: string;
};

type DevStats = {
  totalLogs: number;
  todaySubmitted: number;
  todayHours: number;
  completedCount: number;
  inProgressCount: number;
  pendingCount: number;
  onHoldCount: number;
  totalHours: number;
  assignedTasksPending: number;
  assignedTasksCompleted: number;
};

const CATEGORIES = [
  "Development",
  "Bug Fix",
  "UI/UX",
  "API / Backend",
  "Database",
  "Deployment / DevOps",
  "Testing / QA",
  "IT Support",
  "Maintenance",
  "Other",
] as const;

const STATUSES = ["Pending", "In Progress", "In Review", "Completed", "On Hold"] as const;
const PRIORITIES = ["Low", "Medium", "High", "Urgent"] as const;

const TABS = [
  { id: "all", label: "All Work" },
  { id: "pending_active", label: "Pending & Active" },
  { id: "completed", label: "Completed" },
  { id: "today", label: "Today" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatReadableDate(iso: string): string {
  if (!iso) return "—";
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

function DeveloperDashboardInner() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const employeeIdParam = searchParams?.get("employeeId") || "";

  const isAdminOrHR = user?.role === "Admin" || user?.role === "HR";
  const isTL = user?.role === "TL";
  const canSwitchDeveloper = isAdminOrHR || isTL;

  const [items, setItems] = useState<WorkLogItem[]>([]);
  const [stats, setStats] = useState<DevStats>({
    totalLogs: 0,
    todaySubmitted: 0,
    todayHours: 0,
    completedCount: 0,
    inProgressCount: 0,
    pendingCount: 0,
    onHoldCount: 0,
    totalHours: 0,
    assignedTasksPending: 0,
    assignedTasksCompleted: 0,
  });
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [assignedTasks, setAssignedTasks] = useState<AssignedTaskItem[]>([]);
  const [developers, setDevelopers] = useState<DeveloperOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<TabId>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [showMoreFormOptions, setShowMoreFormOptions] = useState(false);
  const [editingItem, setEditingItem] = useState<WorkLogItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WorkLogItem | null>(null);

  const [form, setForm] = useState({
    submissionDate: getTodayIso(),
    projectName: "",
    taskTitle: "",
    category: "Development" as (typeof CATEGORIES)[number],
    status: "In Progress" as (typeof STATUSES)[number],
    priority: "Medium" as (typeof PRIORITIES)[number],
    hoursSpent: "2",
    progressPercent: "50",
    dueDate: "",
    completedWork: "",
    pendingWork: "",
    blockers: "",
    referenceLink: "",
    remarks: "",
  });

  const buildFilterQs = useCallback(() => {
    const qs = new URLSearchParams();
    if (employeeIdParam) qs.set("employeeId", employeeIdParam);
    if (tab === "pending_active") qs.set("status", "ActivePending");
    else if (tab === "completed") qs.set("status", "Completed");
    if (tab === "today") {
      const today = getTodayIso();
      qs.set("dateFrom", today);
      qs.set("dateTo", today);
    } else {
      if (dateFrom) qs.set("dateFrom", dateFrom);
      if (dateTo) qs.set("dateTo", dateTo);
    }
    if (categoryFilter !== "All") qs.set("category", categoryFilter);
    if (search.trim()) qs.set("search", search.trim());
    return qs;
  }, [employeeIdParam, tab, dateFrom, dateTo, categoryFilter, search]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildFilterQs();
      qs.set("page", String(page));
      qs.set("limit", "12");
      const res = await fetch(`/api/developer/work-logs?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to load developer work logs");
        return;
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      if (data.stats) setStats(data.stats);
      if (Array.isArray(data.projects)) setProjects(data.projects);
      if (Array.isArray(data.assignedTasks)) setAssignedTasks(data.assignedTasks);
      if (Array.isArray(data.developers)) setDevelopers(data.developers);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } catch {
      toast.error("Unable to fetch developer work logs");
    } finally {
      setLoading(false);
    }
  }, [buildFilterQs, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = (prefill?: {
    projectName?: string;
    taskTitle?: string;
    dueDate?: string;
  }) => {
    setEditingItem(null);
    setShowMoreFormOptions(false);
    setForm({
      submissionDate: getTodayIso(),
      projectName: prefill?.projectName || "",
      taskTitle: prefill?.taskTitle || "",
      category: "Development",
      status: "In Progress",
      priority: "Medium",
      hoursSpent: "2",
      progressPercent: "50",
      dueDate: prefill?.dueDate ? String(prefill.dueDate).slice(0, 10) : "",
      completedWork: "",
      pendingWork: "",
      blockers: "",
      referenceLink: "",
      remarks: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (item: WorkLogItem) => {
    setEditingItem(item);
    setShowMoreFormOptions(
      Boolean(item.blockers || item.referenceLink || item.remarks || item.dueDate),
    );
    setForm({
      submissionDate: item.submissionDate || getTodayIso(),
      projectName: item.projectName || "",
      taskTitle: item.taskTitle,
      category: (CATEGORIES.includes(item.category as (typeof CATEGORIES)[number])
        ? item.category
        : "Development") as (typeof CATEGORIES)[number],
      status: item.status,
      priority: item.priority,
      hoursSpent: String(item.hoursSpent ?? 0),
      progressPercent: String(item.progressPercent ?? 0),
      dueDate: item.dueDate || "",
      completedWork: item.completedWork || "",
      pendingWork: item.pendingWork || "",
      blockers: item.blockers || "",
      referenceLink: item.referenceLink || "",
      remarks: item.remarks || "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.taskTitle.trim() || !form.completedWork.trim()) {
      toast.error("Please enter a task title and what work you completed.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        submissionDate: form.submissionDate,
        projectName: form.projectName.trim(),
        taskTitle: form.taskTitle.trim(),
        category: form.category,
        status: form.status,
        priority: form.priority,
        hoursSpent: Number(form.hoursSpent) || 0,
        progressPercent:
          form.status === "Completed"
            ? 100
            : Math.min(100, Math.max(0, Number(form.progressPercent) || 0)),
        dueDate: form.dueDate || "",
        completedWork: form.completedWork.trim(),
        pendingWork: form.pendingWork.trim(),
        blockers: form.blockers.trim(),
        referenceLink: form.referenceLink.trim(),
        remarks: form.remarks.trim(),
        targetEmployeeId: !editingItem && employeeIdParam ? employeeIdParam : undefined,
      };

      const res = editingItem
        ? await fetch(`/api/developer/work-logs/${editingItem._id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/developer/work-logs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save work log");
        return;
      }

      toast.success(editingItem ? "Work update saved" : "Daily work submitted!");
      setModalOpen(false);
      await loadData();
    } catch {
      toast.error("Error saving work log");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickMarkCompleted = async (item: WorkLogItem) => {
    try {
      const res = await fetch(`/api/developer/work-logs/${item._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "Completed",
          progressPercent: 100,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        toast.error(d.error || "Failed to update status");
        return;
      }
      toast.success(`Marked "${item.taskTitle}" as Completed`);
      await loadData();
    } catch {
      toast.error("Unable to update status");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/developer/work-logs/${deleteTarget._id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const d = await res.json();
        toast.error(d.error || "Delete failed");
        return;
      }
      toast.success("Work log deleted");
      setDeleteTarget(null);
      await loadData();
    } catch {
      toast.error("Unable to delete entry");
    }
  };

  const handleExportCsv = () => {
    const qs = buildFilterQs();
    qs.set("export", "csv");
    window.location.href = `/api/developer/work-logs?${qs.toString()}`;
  };

  const selectedDeveloper = developers.find((d) => d._id === employeeIdParam);
  const pendingTotal = stats.inProgressCount + stats.pendingCount + stats.onHoldCount;
  const hasExtraFilters = Boolean(categoryFilter !== "All" || dateFrom || dateTo);

  return (
    <div className="min-h-screen overflow-x-hidden px-4 py-5 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Navigation Row */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Breadcrumb
            items={[
              { label: "Home", href: "/developer/dashboard" },
              {
                label: selectedDeveloper
                  ? `${selectedDeveloper.name}'s Work`
                  : "Developer Dashboard",
              },
            ]}
          />

          {canSwitchDeveloper && developers.length > 0 && (
            <select
              className={`${formSelect} w-full sm:w-72`}
              value={employeeIdParam}
              onChange={(e) => {
                const val = e.target.value;
                setPage(1);
                if (val) router.push(`/developer/dashboard?employeeId=${val}`);
                else router.push("/developer/dashboard");
              }}
            >
              <option value="">All Developers</option>
              {developers.map((dev) => (
                <option key={dev._id} value={dev._id}>
                  {dev.name} {dev.designation ? `(${dev.designation})` : ""}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Clean Hero Header */}
        <header className="rounded-3xl border border-slate-200/90 bg-gradient-to-br from-white via-white to-cyan-50/40 p-6 shadow-sm dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-cyan-950/20">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-cyan-600 text-white shadow-md shadow-cyan-600/20 sm:flex">
                <Code2 className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                  Developer & IT Workspace
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {selectedDeveloper
                    ? `${selectedDeveloper.name}'s Work Log`
                    : `Hello, ${user?.name || "Developer"}`}
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Log what you worked on today, track pending items, and keep your project updates
                  organized by date.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
              <button
                type="button"
                onClick={() => openCreateModal()}
                className={`${btnPrimary} px-5 py-2.5`}
              >
                <Plus className="h-4 w-4" />
                Submit Daily Work
              </button>
              <button type="button" onClick={handleExportCsv} className={btnSecondary}>
                <Download className="h-4 w-4" />
                Export CSV
              </button>
            </div>
          </div>
        </header>

        {/* 4 Spacious KPI Cards */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Submitted Today
            </p>
            <p className="mt-2 text-3xl font-bold text-cyan-600">{stats.todaySubmitted}</p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.todayHours.toFixed(1)} hrs logged today
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Completed
            </p>
            <p className="mt-2 text-3xl font-bold text-emerald-600">{stats.completedCount}</p>
            <p className="mt-1 text-xs text-slate-500">Finished work items</p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Pending & Active
            </p>
            <p className="mt-2 text-3xl font-bold text-amber-600">{pendingTotal}</p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.inProgressCount} active • {stats.pendingCount + stats.onHoldCount} pending
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Total Hours
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">
              {stats.totalHours.toFixed(1)}h
            </p>
            <p className="mt-1 text-xs text-slate-500">Across {stats.totalLogs} work logs</p>
          </div>
        </section>

        {/* Assigned Tasks Strip (only if tasks are assigned) */}
        {assignedTasks.length > 0 && (
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ListTodo className="h-4 w-4 text-cyan-600" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Assigned Tasks ({assignedTasks.length})
                </h2>
              </div>
              <Link
                href="/employee-dashboard"
                className="text-xs font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
              >
                View All Tasks
              </Link>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {assignedTasks.slice(0, 3).map((t) => (
                <div
                  key={t._id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={t.status || "Pending"} />
                      {t.dueDate && (
                        <span className="text-[11px] text-slate-500">
                          Due {new Date(t.dueDate).toLocaleDateString("en-IN")}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                      {t.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      openCreateModal({
                        taskTitle: t.title,
                        dueDate: t.dueDate,
                      })
                    }
                    className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-200 bg-white px-3 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:border-cyan-800 dark:bg-slate-900 dark:text-cyan-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Log Work Update
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Clean Single-Row Filter Bar */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Simple View Tabs */}
            <div className="flex flex-wrap gap-1.5">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setPage(1);
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                    tab === t.id
                      ? "bg-cyan-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Search + Expandable Filters */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 md:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search task or project..."
                  className={`${formInput} pl-9`}
                />
              </div>

              <button
                type="button"
                onClick={() => setShowFilters((s) => !s)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  showFilters || hasExtraFilters
                    ? "border-cyan-500 bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Filters
              </button>
            </div>
          </div>

          {showFilters && (
            <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 dark:border-slate-800 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                  Category
                </label>
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  className={formSelect}
                >
                  <option value="All">All Categories</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                  From Date
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  disabled={tab === "today"}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  className={formInput}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                  To Date
                </label>
                <input
                  type="date"
                  value={dateTo}
                  disabled={tab === "today"}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  className={formInput}
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setTab("all");
                    setCategoryFilter("All");
                    setDateFrom("");
                    setDateTo("");
                    setSearch("");
                    setPage(1);
                  }}
                  className={`${btnSecondary} w-full justify-center`}
                >
                  Reset All Filters
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Work Submissions List */}
        {loading && items.length === 0 ? (
          <div className="grid gap-5 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-60 animate-pulse rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No work submissions yet"
            description="Click 'Submit Daily Work' to record today's date, what you completed, and any pending work."
          />
        ) : (
          <>
            <div className="grid gap-5 md:grid-cols-2">
              {items.map((item) => (
                <article
                  key={item._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm transition hover:border-cyan-300/80 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-4">
                    {/* Top Line: Date + Status */}
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <Calendar className="h-3.5 w-3.5 text-cyan-600" />
                        {formatReadableDate(item.submissionDate)}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>

                    {/* Title & Clean Metadata */}
                    <div>
                      <h3 className="text-lg font-bold leading-snug text-slate-900 dark:text-white">
                        {item.taskTitle}
                      </h3>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {item.projectName && (
                          <span className="inline-flex items-center gap-1 font-semibold text-cyan-700 dark:text-cyan-400">
                            <FolderGit2 className="h-3.5 w-3.5" />
                            {item.projectName}
                          </span>
                        )}
                        {item.projectName && <span>•</span>}
                        <span>{item.category}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                          <Clock className="h-3 w-3" />
                          {item.hoursSpent}h
                        </span>
                        <span>•</span>
                        <span>{item.progressPercent}% done</span>
                      </p>
                      {(canSwitchDeveloper || selectedDeveloper) && (
                        <p className="mt-1 text-xs text-slate-400">
                          Submitted by {item.employeeName}
                        </p>
                      )}
                    </div>

                    {/* Clear Work Done Section */}
                    <div className="rounded-xl border-l-4 border-emerald-500 bg-emerald-50/50 px-4 py-3 dark:bg-emerald-950/20">
                      <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        Work Completed
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                        {item.completedWork}
                      </p>
                    </div>

                    {/* Clear Pending Work Section */}
                    {item.pendingWork && (
                      <div className="rounded-xl border-l-4 border-amber-500 bg-amber-50/60 px-4 py-3 dark:bg-amber-950/20">
                        <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                          Pending / Next Step
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                          {item.pendingWork}
                        </p>
                      </div>
                    )}

                    {/* Blockers if any */}
                    {item.blockers && (
                      <div className="flex items-start gap-2 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-200">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                          <strong>Blocker:</strong> {item.blockers}
                        </span>
                      </div>
                    )}

                    {/* Optional Link / Due Date */}
                    {(item.dueDate || (item.referenceLink && isSafeHttpUrl(item.referenceLink))) && (
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                        {item.dueDate && <span>Due: {formatReadableDate(item.dueDate)}</span>}
                        {item.referenceLink && isSafeHttpUrl(item.referenceLink) && (
                          <a
                            href={item.referenceLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            View Link / PR
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Clean Card Actions */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                    {isAdminOrHR ? (
                      <>
                        {item.status !== "Completed" ? (
                          <button
                            type="button"
                            onClick={() => handleQuickMarkCompleted(item)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Mark Completed
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" />
                            Done
                          </span>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="text-xs font-medium text-slate-400">
                          {item.status === "Completed"
                            ? "Completed & Recorded"
                            : "Submitted Record"}
                        </span>
                        {item.status !== "Completed" && (
                          <button
                            type="button"
                            onClick={() =>
                              openCreateModal({
                                projectName: item.projectName,
                                taskTitle: item.taskTitle,
                                dueDate: item.dueDate || undefined,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50/70 px-3 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-100 dark:border-cyan-900/50 dark:bg-cyan-950/30 dark:text-cyan-300"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Submit New Update
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm dark:border-slate-800 dark:bg-slate-900">
                <span className="text-slate-500">
                  Page {page} of {totalPages} ({total} total logs)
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
      </div>

      {/* Streamlined Work Submission Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setModalOpen(false)}
          />
          <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingItem ? "Edit Work Update" : "Submit Daily Work"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Fill in your work date, what you completed, and anything still pending.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-5">
              {/* Step 1: Date & Task */}
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Submission Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={form.submissionDate}
                      onChange={(e) => setForm({ ...form, submissionDate: e.target.value })}
                      className={formInput}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Project / Website Name
                    </label>
                    <input
                      type="text"
                      list="dev-projects-datalist"
                      value={form.projectName}
                      onChange={(e) => setForm({ ...form, projectName: e.target.value })}
                      placeholder="e.g. Company CRM, Client Site"
                      className={formInput}
                    />
                    <datalist id="dev-projects-datalist">
                      {projects.map((p) => (
                        <option key={p._id} value={p.name} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Task / Feature Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.taskTitle}
                    onChange={(e) => setForm({ ...form, taskTitle: e.target.value })}
                    placeholder="Short title of the task or bug you worked on"
                    className={formInput}
                  />
                </div>
              </div>

              {/* Step 2: Done vs Pending */}
              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    What Work I Completed Today *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={form.completedWork}
                    onChange={(e) => setForm({ ...form, completedWork: e.target.value })}
                    placeholder="Write clearly what you built, fixed, or tested..."
                    className={formTextarea}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-amber-700 dark:text-amber-400">
                    What Work Is Pending (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={form.pendingWork}
                    onChange={(e) => setForm({ ...form, pendingWork: e.target.value })}
                    placeholder="Leave blank if fully done, or list remaining steps..."
                    className={formTextarea}
                  />
                </div>
              </div>

              {/* Step 3: Status & Hours */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as (typeof STATUSES)[number];
                      setForm((prev) => ({
                        ...prev,
                        status: nextStatus,
                        progressPercent:
                          nextStatus === "Completed" ? "100" : prev.progressPercent,
                      }));
                    }}
                    className={formSelect}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Hours Spent
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="24"
                    step="0.5"
                    value={form.hoursSpent}
                    onChange={(e) => setForm({ ...form, hoursSpent: e.target.value })}
                    className={formInput}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        category: e.target.value as (typeof CATEGORIES)[number],
                      })
                    }
                    className={formSelect}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Collapsible Optional Fields */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                <button
                  type="button"
                  onClick={() => setShowMoreFormOptions((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  <span>More Options (Progress %, Due Date, Blockers, PR Link)</span>
                  {showMoreFormOptions ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                {showMoreFormOptions && (
                  <div className="mt-3 grid gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-800 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Progress (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={form.progressPercent}
                        onChange={(e) => setForm({ ...form, progressPercent: e.target.value })}
                        className={formInput}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Priority
                      </label>
                      <select
                        value={form.priority}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            priority: e.target.value as (typeof PRIORITIES)[number],
                          })
                        }
                        className={formSelect}
                      >
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Due Date
                      </label>
                      <input
                        type="date"
                        value={form.dueDate}
                        onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                        className={formInput}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        PR / Staging Link
                      </label>
                      <input
                        type="url"
                        value={form.referenceLink}
                        onChange={(e) => setForm({ ...form, referenceLink: e.target.value })}
                        placeholder="https://github.com/..."
                        className={formInput}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Blockers / Dependencies
                      </label>
                      <input
                        type="text"
                        value={form.blockers}
                        onChange={(e) => setForm({ ...form, blockers: e.target.value })}
                        placeholder="Waiting for API key, server access, review..."
                        className={formInput}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className={btnSecondary}
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className={btnPrimary}>
                  {saving ? "Saving..." : editingItem ? "Save Changes" : "Submit Work"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Are you sure you want to delete?"
        message={`This will remove "${deleteTarget?.taskTitle}" (${deleteTarget?.submissionDate}) from your developer work logs.`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default function DeveloperDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="size-8 animate-spin rounded-full border-2 border-cyan-600 border-t-transparent" />
        </div>
      }
    >
      <DeveloperDashboardInner />
    </Suspense>
  );
}
