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
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  ExternalLink,
  FolderGit2,
  ListTodo,
  Pencil,
  Plus,
  RefreshCw,
  Search,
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
  { id: "all", label: "All Work Logs" },
  { id: "pending_active", label: "Pending & In Progress" },
  { id: "completed", label: "Completed" },
  { id: "today", label: "Submitted Today" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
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
      qs.set("limit", "15");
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
    completedWork?: string;
    dueDate?: string;
  }) => {
    setEditingItem(null);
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
      completedWork: prefill?.completedWork || "",
      pendingWork: "",
      blockers: "",
      referenceLink: "",
      remarks: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (item: WorkLogItem) => {
    setEditingItem(item);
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
      toast.error("Task title and completed work summary are required");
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

      toast.success(editingItem ? "Work log updated" : "Daily work submitted successfully");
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

  return (
    <div className="min-h-screen overflow-x-hidden px-3 py-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Breadcrumb
            items={[
              { label: "Dashboard", href: "/developer/dashboard" },
              {
                label: selectedDeveloper
                  ? `${selectedDeveloper.name} — Developer Dashboard`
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
              <option value="">All Developers / Team View</option>
              {developers.map((dev) => (
                <option key={dev._id} value={dev._id}>
                  {dev.name} {dev.designation ? `(${dev.designation})` : ""}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Hero Header */}
        <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 rounded-full bg-cyan-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300">
                <Code2 className="h-3.5 w-3.5" />
                Developer & IT Workspace
              </div>
              <h1 className="mt-2 break-words text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
                {selectedDeveloper
                  ? `${selectedDeveloper.name}'s Work & Submissions`
                  : `Welcome, ${user?.name || "Developer"}`}
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Submit daily work with dates, track what you completed, monitor pending tasks &
                blockers, and maintain your complete development history.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0">
              <button
                type="button"
                onClick={() => openCreateModal()}
                className={btnPrimary}
              >
                <Plus className="h-4 w-4" />
                Submit Daily Work
              </button>
              <button type="button" onClick={handleExportCsv} className={btnSecondary}>
                <Download className="h-4 w-4" />
                Export CSV
              </button>
              <Link href="/meetings" className={btnSecondary}>
                Meetings
              </Link>
            </div>
          </div>
        </header>

        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Submitted Today
            </p>
            <p className="mt-1.5 text-2xl font-bold text-cyan-600">{stats.todaySubmitted}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {stats.todayHours.toFixed(1)} hrs logged today
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Completed Work
            </p>
            <p className="mt-1.5 text-2xl font-bold text-emerald-600">{stats.completedCount}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">Finished logs</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              In Progress / Review
            </p>
            <p className="mt-1.5 text-2xl font-bold text-blue-600">{stats.inProgressCount}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">Active builds & PRs</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pending / On Hold
            </p>
            <p className="mt-1.5 text-2xl font-bold text-amber-600">
              {stats.pendingCount + stats.onHoldCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {stats.assignedTasksPending} assigned tasks open
            </p>
          </div>
          <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:col-span-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Hours</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
              {stats.totalHours.toFixed(1)}h
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Across {stats.totalLogs} work logs
            </p>
          </div>
        </section>

        {/* Assigned Tasks Quick Tracker */}
        {assignedTasks.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ListTodo className="h-4 w-4 text-cyan-600" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white sm:text-base">
                  Assigned Tasks ({assignedTasks.length})
                </h2>
              </div>
              <Link
                href="/employee-dashboard"
                className="text-xs font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
              >
                Open Full Task Board
              </Link>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {assignedTasks.slice(0, 6).map((t) => (
                <div
                  key={t._id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={t.status || "Pending"} />
                      {t.dueDate && (
                        <span className="text-[11px] text-slate-500">
                          Due: {new Date(t.dueDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                      {t.title}
                    </h3>
                    {t.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {t.description}
                      </p>
                    )}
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
                    Submit Update for This Task
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Filter & Tabs Bar */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setPage(1);
                  }}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                    tab === t.id
                      ? "bg-cyan-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search project, task, completed or pending work..."
                className={`${formInput} pl-9`}
              />
            </div>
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
            <input
              type="date"
              value={dateFrom}
              disabled={tab === "today"}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="From submission date"
              className={formInput}
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={dateTo}
                disabled={tab === "today"}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                aria-label="To submission date"
                className={formInput}
              />
              {(search || categoryFilter !== "All" || dateFrom || dateTo || tab !== "all") && (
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
                  className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Work Logs Grid */}
        {loading && items.length === 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No developer work submissions found"
            description="Click 'Submit Daily Work' above to log what you worked on, the submission date, and any pending items."
          />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              {items.map((item) => (
                <article
                  key={item._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-cyan-300/80 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                          <Calendar className="h-3.5 w-3.5 text-cyan-600" />
                          {item.submissionDate}
                        </span>
                        <StatusBadge status={item.status} />
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                          {item.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                          <Clock className="h-3.5 w-3.5" />
                          {item.hoursSpent}h
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold dark:bg-slate-800">
                          {item.priority}
                        </span>
                      </div>
                    </div>

                    <div>
                      {item.projectName && (
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                          <FolderGit2 className="h-3.5 w-3.5" />
                          {item.projectName}
                        </p>
                      )}
                      <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                        {item.taskTitle}
                      </h3>
                      {(canSwitchDeveloper || selectedDeveloper) && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          By {item.employeeName}
                          {item.designation ? ` (${item.designation})` : ""}
                        </p>
                      )}
                    </div>

                    {/* Progress bar */}
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500">
                        <span>Progress</span>
                        <span>{item.progressPercent}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all ${
                            item.status === "Completed"
                              ? "bg-emerald-500"
                              : item.status === "On Hold"
                              ? "bg-amber-500"
                              : "bg-cyan-600"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, item.progressPercent))}%` }}
                        />
                      </div>
                    </div>

                    {/* Completed Work Box */}
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/25">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Work Done / Completed
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-xs text-slate-800 dark:text-slate-200">
                        {item.completedWork}
                      </p>
                    </div>

                    {/* Pending Work Box */}
                    {item.pendingWork && (
                      <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/25">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          Pending / Remaining Work
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-xs text-slate-800 dark:text-slate-200">
                          {item.pendingWork}
                        </p>
                      </div>
                    )}

                    {/* Blockers */}
                    {item.blockers && (
                      <div className="flex items-start gap-2 rounded-xl border border-rose-200/80 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/25 dark:text-rose-200">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <span className="font-bold">Blocker: </span>
                          {item.blockers}
                        </div>
                      </div>
                    )}

                    {(item.dueDate || item.referenceLink || item.remarks) && (
                      <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {item.dueDate && <p>Target / Due Date: {item.dueDate}</p>}
                        {item.remarks && <p>Remarks: {item.remarks}</p>}
                        {item.referenceLink && isSafeHttpUrl(item.referenceLink) && (
                          <a
                            href={item.referenceLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Open Commit / PR / Live Link
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    {item.status !== "Completed" ? (
                      <button
                        type="button"
                        onClick={() => handleQuickMarkCompleted(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Completed
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Completed
                      </span>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Update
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
                  </div>
                </article>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900">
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

      {/* Submit / Edit Daily Work Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setModalOpen(false)}
          />
          <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingItem ? "Update Developer Work Log" : "Submit Daily Work Update"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Project / Website / Client Name
                  </label>
                  <input
                    type="text"
                    list="dev-projects-datalist"
                    value={form.projectName}
                    onChange={(e) => setForm({ ...form, projectName: e.target.value })}
                    placeholder="Select or type project name"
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
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Task / Feature / Ticket Title *
                </label>
                <input
                  type="text"
                  required
                  value={form.taskTitle}
                  onChange={(e) => setForm({ ...form, taskTitle: e.target.value })}
                  placeholder="e.g. Payment gateway checkout API, Mobile responsive fixes..."
                  className={formInput}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Current Status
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
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Target / Due Date
                  </label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className={formInput}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Work Done / Completed Today *
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.completedWork}
                  onChange={(e) => setForm({ ...form, completedWork: e.target.value })}
                  placeholder="Describe exactly what you built, fixed, deployed, or tested..."
                  className={formTextarea}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Pending / Remaining Work
                </label>
                <textarea
                  rows={2}
                  value={form.pendingWork}
                  onChange={(e) => setForm({ ...form, pendingWork: e.target.value })}
                  placeholder="List remaining modules, pending testing, or next-day tasks (leave blank if fully completed)..."
                  className={formTextarea}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Blockers / Dependencies
                  </label>
                  <input
                    type="text"
                    value={form.blockers}
                    onChange={(e) => setForm({ ...form, blockers: e.target.value })}
                    placeholder="Waiting for API key, client feedback, server access..."
                    className={formInput}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    GitHub PR / Commit / Staging Link
                  </label>
                  <input
                    type="url"
                    value={form.referenceLink}
                    onChange={(e) => setForm({ ...form, referenceLink: e.target.value })}
                    placeholder="https://github.com/..."
                    className={formInput}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Remarks / Additional Notes
                </label>
                <input
                  type="text"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  placeholder="Optional deployment or QA notes"
                  className={formInput}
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
                <button type="submit" disabled={saving} className={btnPrimary}>
                  {saving ? "Saving..." : editingItem ? "Update Work Log" : "Submit Work"}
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
