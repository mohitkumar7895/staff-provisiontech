"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { isDeveloperDesignation } from "@/lib/employeeTrack";
import { fetchJsonCached, getCachedJson, invalidateCachedUrl } from "@/lib/clientDataCache";
import { Breadcrumb } from "@/components/modules/Breadcrumb";
import {
  StatusBadge,
  btnPrimary,
  btnSecondary,
  formInput,
  formSelect,
  formTextarea,
} from "@/components/modules/DataTable";

type TaskRow = {
  _id: string;
  title: string;
  description?: string;
  priority?: string;
  status?: string;
  progress?: number;
  dueDate?: string;
  employeeRemark?: string;
  estimatedTime?: string;
  actualTime?: string;
};

type EmployeeOption = {
  _id: string;
  name: string;
  designation?: string;
};

type SalesClientOption = {
  _id: string;
  name: string;
  companyName?: string;
  company?: string;
  totalAmount?: number;
  receivedAmount?: number;
  dueAmount?: number;
};

const statusOptions = ["Pending", "In Progress", "Completed"];

export default function EmployeeDashboardPage() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const employeeId = searchParams?.get("employeeId") || "";
  const canSwitchEmployee = user?.role === "Admin" || user?.role === "HR";

  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [onlineSeconds, setOnlineSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<TaskRow | null>(null);
  const [savingTask, setSavingTask] = useState(false);
  const [form, setForm] = useState({
    status: "In Progress",
    progress: "50",
    employeeRemark: "",
    estimatedTime: "",
    actualTime: "",
  });

  const loadTasks = useCallback(async () => {
    let url = "/api/tasks?limit=100";
    if (employeeId) url += `&staffId=${encodeURIComponent(employeeId)}`;
    const cached = getCachedJson<{ items?: TaskRow[] }>(url);
    if (cached?.items) {
      setTasks(cached.items);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const data = await fetchJsonCached<{ items?: TaskRow[] }>(url, { force: true });
      setTasks(data.items || []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  const loadOnline = useCallback(async () => {
    try {
      const data = await fetchJsonCached<{ totalSeconds?: number }>("/api/auth/online-today", {
        force: true,
      });
      setOnlineSeconds(data.totalSeconds || 0);
    } catch {
      // ignore background refresh errors
    }
  }, []);

  useEffect(() => {
    if (!canSwitchEmployee) return;
    fetchJsonCached<{ items?: Array<{ _id: string; name?: string; employeeName?: string; designation?: string; role?: string }> }>(
      "/api/employees?lite=1&limit=200",
    )
      .then((emps) => {
        if (emps.items) {
          setEmployees(
            emps.items.map((e) => ({
              _id: e._id,
              name: e.employeeName || e.name || "Employee",
              designation: e.designation || e.role || "",
            })),
          );
        }
      })
      .catch(() => {});
  }, [canSwitchEmployee]);

  useEffect(() => {
    loadTasks();
    if (!employeeId) {
      loadOnline();
      const onlineInterval = window.setInterval(loadOnline, 60_000);
      return () => window.clearInterval(onlineInterval);
    }
  }, [loadTasks, loadOnline, employeeId]);

  function openUpdate(task: TaskRow) {
    setEditing(task);
    setForm({
      status: task.status || "In Progress",
      progress: String(task.progress ?? 50),
      employeeRemark: task.employeeRemark || "",
      estimatedTime: task.estimatedTime || "",
      actualTime: task.actualTime || "",
    });
  }

  async function saveUpdate() {
    if (!editing) return;
    setSavingTask(true);
    try {
      const res = await fetch(`/api/tasks?id=${encodeURIComponent(editing._id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: form.status,
          progress: Math.min(100, Math.max(0, Number(form.progress || 0))),
          employeeRemark: form.employeeRemark,
          estimatedTime: form.estimatedTime,
          actualTime: form.actualTime,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Update failed");
        return;
      }
      toast.success("Task updated");
      setEditing(null);
      invalidateCachedUrl("/api/tasks");
      loadTasks();
    } catch {
      toast.error("Failed to update task");
    } finally {
      setSavingTask(false);
    }
  }

  const pending = tasks.filter((task) => task.status !== "Completed").length;
  const completed = tasks.filter((task) => task.status === "Completed").length;
  const activeEmployee = employees.find((e) => e._id === employeeId);
  const activeEmployeeName = activeEmployee?.name;

  const isDeveloper = isDeveloperDesignation(user?.designation);
  const targetIsDeveloper = employeeId
    ? isDeveloperDesignation(activeEmployee?.designation)
    : isDeveloper;

  return (
    <div className="min-h-screen overflow-x-hidden px-3 py-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Breadcrumb
            items={[
              { label: "Dashboard", href: isDeveloper ? "/developer/dashboard" : "/employee-dashboard" },
              { label: employeeId ? "Employee Dashboard" : "My Dashboard" },
            ]}
          />

          {canSwitchEmployee && (
            <select
              className={`${formSelect} w-full sm:w-64`}
              value={employeeId}
              onChange={(e) => {
                const val = e.target.value;
                if (val) router.push(`/employee-dashboard?employeeId=${val}`);
                else router.push("/employee-dashboard");
              }}
            >
              <option value="">Select an Employee…</option>
              {employees.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
                {isDeveloper ? "Developer & IT Portal" : "Employee Portal"}
              </p>
              <h1 className="mt-1.5 break-words text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
                {employeeId ? `${activeEmployeeName || "Employee"}'s Dashboard` : "My Dashboard"}
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {isDeveloper
                  ? "Track assigned tasks, submit daily work updates, and maintain pending/completed items."
                  : "Track assigned tasks, update work progress, and manage your sales leads, customers, and payments."}
              </p>
            </div>

            {!employeeId && (
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:shrink-0">
                {isDeveloper ? (
                  <>
                    <Link
                      href="/developer/dashboard"
                      className={`${btnPrimary} w-full justify-center text-center sm:w-auto`}
                    >
                      Developer Dashboard
                    </Link>
                    <Link
                      href="/meetings"
                      className={`${btnSecondary} w-full justify-center text-center sm:w-auto`}
                    >
                      Meetings
                    </Link>
                    <Link
                      href="/chat"
                      className={`${btnSecondary} w-full justify-center text-center sm:w-auto`}
                    >
                      Team Chat
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/sales/dashboard"
                      className={`${btnPrimary} w-full justify-center text-center sm:w-auto`}
                    >
                      Sales Dashboard
                    </Link>
                    <Link
                      href="/sales/leads"
                      className={`${btnSecondary} w-full justify-center text-center sm:w-auto`}
                    >
                      Sales Leads
                    </Link>
                    <Link
                      href="/clients"
                      className={`${btnSecondary} w-full justify-center text-center sm:w-auto`}
                    >
                      Customers
                    </Link>
                    <Link
                      href="/payments"
                      className={`${btnSecondary} w-full justify-center text-center sm:w-auto`}
                    >
                      Payments
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        </header>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard label="Total Tasks" value={tasks.length} />
          <StatCard label="Pending / Progress" value={pending} />
          <StatCard label="Completed" value={completed} />
          <StatCard label="Today Online" value={formatDuration(onlineSeconds)} />
        </div>

        <section className="space-y-3 sm:space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
              Assigned Tasks
            </h2>
            {tasks.length > 0 && (
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {tasks.length} task{tasks.length === 1 ? "" : "s"}
              </span>
            )}
          </div>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading tasks…
            </div>
          ) : tasks.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900 sm:p-8">
              <h3 className="font-bold text-slate-900 dark:text-white">No task assigned</h3>
              <p className="mt-1 text-sm text-slate-500">
                When Admin or TL assigns a task, it will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2">
              {tasks.map((task) => {
                const pct = Math.min(100, Math.max(0, Number(task.progress || 0)));
                return (
                  <article
                    key={task._id}
                    className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="min-w-0 flex-1 break-words text-base font-bold text-slate-900 dark:text-white">
                          {task.title}
                        </h3>
                        <StatusBadge status={task.status || "Pending"} />
                      </div>
                      <p className="mt-1.5 break-words text-sm text-slate-500 dark:text-slate-400">
                        {task.description || "No description"}
                      </p>

                      <div className="mt-3">
                        <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
                          <span>Progress</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {pct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all ${
                              task.status === "Completed" ? "bg-emerald-500" : "bg-cyan-500"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <p className="truncate">
                          Priority:{" "}
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {task.priority || "Medium"}
                          </span>
                        </p>
                        <p className="truncate">
                          ETA:{" "}
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {task.estimatedTime || "Not added"}
                          </span>
                        </p>
                        <p className="col-span-2 truncate">
                          Due:{" "}
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {task.dueDate
                              ? new Date(task.dueDate).toLocaleDateString("en-IN")
                              : "No due date"}
                          </span>
                        </p>
                      </div>

                      {task.employeeRemark ? (
                        <p className="mt-3 break-words rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-950/50 dark:text-slate-300 sm:text-sm">
                          {task.employeeRemark}
                        </p>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      onClick={() => openUpdate(task)}
                      className={`${btnPrimary} mt-4 w-full sm:w-auto`}
                    >
                      Update Task
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {user && !targetIsDeveloper && <SalesWidget employeeId={employeeId} />}
      </div>

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Update Task</h2>
                <p className="mt-1 break-words text-sm text-slate-500">{editing.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close modal"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Status
                </label>
                <select
                  className={formSelect}
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                >
                  {statusOptions.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Progress (%)
                  </label>
                  <input
                    className={formInput}
                    type="number"
                    min="0"
                    max="100"
                    value={form.progress}
                    onChange={(e) => setForm((p) => ({ ...p, progress: e.target.value }))}
                    placeholder="0 - 100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Estimated Time
                  </label>
                  <input
                    className={formInput}
                    value={form.estimatedTime}
                    onChange={(e) => setForm((p) => ({ ...p, estimatedTime: e.target.value }))}
                    placeholder="e.g. 2 hours / 1 day"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Actual Time Spent
                </label>
                <input
                  className={formInput}
                  value={form.actualTime}
                  onChange={(e) => setForm((p) => ({ ...p, actualTime: e.target.value }))}
                  placeholder="Actual time spent"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Remark / Progress Note
                </label>
                <textarea
                  className={formTextarea}
                  rows={3}
                  value={form.employeeRemark}
                  onChange={(e) => setForm((p) => ({ ...p, employeeRemark: e.target.value }))}
                  placeholder="Remark / progress note"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setEditing(null)}
                disabled={savingTask}
                className={`${btnSecondary} w-full sm:w-auto`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveUpdate}
                disabled={savingTask}
                className={`${btnPrimary} w-full sm:w-auto`}
              >
                {savingTask ? "Saving…" : "Save Update"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
      <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400 sm:text-xs">
        {label}
      </p>
      <p className="mt-1.5 truncate text-xl font-bold text-slate-900 dark:text-white sm:mt-2 sm:text-2xl">
        {value}
      </p>
    </div>
  );
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m`;
  return `${seconds}s`;
}

function SalesWidget({ employeeId }: { employeeId: string }) {
  const [data, setData] = useState<{
    activeLeads: number;
    customers: number;
    received: number;
    due: number;
  } | null>(null);
  const [clients, setClients] = useState<SalesClientOption[]>([]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  const loadSales = useCallback(async () => {
    try {
      let leadsUrl = "/api/sales/leads?limit=500";
      let clientsUrl = "/api/clients?limit=500";
      let perfUrl = "/api/sales/performance?scope=me";
      if (employeeId) {
        leadsUrl += `&assignedTo=${encodeURIComponent(employeeId)}`;
        clientsUrl += `&staffId=${encodeURIComponent(employeeId)}`;
        perfUrl += `&employeeId=${encodeURIComponent(employeeId)}`;
      }

      const [leadsRes, clientsRes, perfRes] = await Promise.all([
        fetch(leadsUrl),
        fetch(clientsUrl),
        fetch(perfUrl),
      ]);

      if (!leadsRes.ok && !clientsRes.ok) {
        return;
      }

      const leadsData = leadsRes.ok ? await leadsRes.json() : { items: [] };
      const clientsData = clientsRes.ok ? await clientsRes.json() : { items: [] };
      const perfData = perfRes.ok ? await perfRes.json() : null;

      const leadsList = leadsData.items || [];
      const clientsList = (clientsData.items || []) as SalesClientOption[];
      setClients(clientsList);

      const stats = perfData?.stats;
      setData({
        activeLeads: leadsList.length,
        customers: stats?.customers ?? clientsList.length,
        received: Number(stats?.paymentsReceived || 0),
        due: Number(stats?.paymentsDue || 0),
      });
    } catch {
      // ignore widget errors cleanly
    }
  }, [employeeId]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  if (!data) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
          My Sales Activity
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Live summary of leads, customers &amp; collections
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Active Leads" value={data.activeLeads} />
        <StatCard label="My Customers" value={data.customers} />
        <StatCard label="Received" value={`₹${data.received.toLocaleString("en-IN")}`} />
        <StatCard label="Balance Due" value={`₹${data.due.toLocaleString("en-IN")}`} />
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
        <Link href="/sales/leads" className={`${btnPrimary} w-full justify-center sm:w-auto`}>
          Go to Sales Leads
        </Link>
        <Link href="/clients" className={`${btnSecondary} w-full justify-center sm:w-auto`}>
          View My Customers
        </Link>
        <Link href="/payments" className={`${btnSecondary} w-full justify-center sm:w-auto`}>
          Customer Payments
        </Link>
        {clients.length > 0 && (
          <button
            type="button"
            onClick={() => setShowPaymentModal(true)}
            className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:bg-emerald-500 dark:hover:bg-emerald-400 sm:w-auto"
          >
            Quick Record Payment
          </button>
        )}
      </div>

      {showPaymentModal && (
        <RecordPaymentModal
          clients={clients}
          onSaved={() => {
            setShowPaymentModal(false);
            loadSales();
          }}
          onClose={() => setShowPaymentModal(false)}
        />
      )}
    </section>
  );
}

function RecordPaymentModal({
  clients,
  onSaved,
  onClose,
}: {
  clients: SalesClientOption[];
  onSaved: () => void;
  onClose: () => void;
}) {
  const firstClient = clients[0];
  const [form, setForm] = useState({
    clientId: firstClient?._id || "",
    totalAmount: firstClient?.totalAmount ? String(firstClient.totalAmount) : "",
    paidAmount: firstClient?.dueAmount && firstClient.dueAmount > 0 ? String(firstClient.dueAmount) : "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const selectedClient = clients.find((c) => c._id === form.clientId);

  function handleClientSelect(cid: string) {
    const c = clients.find((item) => item._id === cid);
    setForm((prev) => ({
      ...prev,
      clientId: cid,
      totalAmount: c?.totalAmount ? String(c.totalAmount) : "",
      paidAmount: c?.dueAmount && c.dueAmount > 0 ? String(c.dueAmount) : "",
    }));
  }

  async function submitPayment() {
    if (!form.clientId || !form.totalAmount || !form.paidAmount) {
      toast.error("Please select a customer and enter both amounts");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/sales/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: form.clientId,
          totalAmount: Number(form.totalAmount),
          paidAmount: Number(form.paidAmount),
          notes: form.notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to record payment");
      invalidateCachedUrl("/api/payments");
      invalidateCachedUrl("/api/clients");
      invalidateCachedUrl("/api/sales/performance");
      toast.success("Payment recorded successfully!");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record payment");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Record Customer Payment
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Log a payment for one of your customers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Customer
            </label>
            <select
              className={formSelect}
              value={form.clientId}
              onChange={(e) => handleClientSelect(e.target.value)}
            >
              {clients.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} {c.companyName || c.company ? `(${c.companyName || c.company})` : ""}
                </option>
              ))}
            </select>
          </div>

          {selectedClient &&
            (Number(selectedClient.totalAmount || 0) > 0 ||
              Number(selectedClient.receivedAmount || 0) > 0) && (
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-950/60">
                <div>
                  <span className="block text-slate-400">Finalized</span>
                  <strong className="text-slate-900 dark:text-white">
                    ₹{Number(selectedClient.totalAmount || 0).toLocaleString("en-IN")}
                  </strong>
                </div>
                <div>
                  <span className="block text-slate-400">Paid</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    ₹{Number(selectedClient.receivedAmount || 0).toLocaleString("en-IN")}
                  </strong>
                </div>
                <div>
                  <span className="block text-slate-400">Due</span>
                  <strong className="text-amber-600 dark:text-amber-400">
                    ₹{Number(selectedClient.dueAmount || 0).toLocaleString("en-IN")}
                  </strong>
                </div>
              </div>
            )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Total Deal Amount (₹)
              </label>
              <input
                type="number"
                className={formInput}
                value={form.totalAmount}
                onChange={(e) => setForm((p) => ({ ...p, totalAmount: e.target.value }))}
                placeholder="e.g. 15000"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Amount Received (₹)
              </label>
              <input
                type="number"
                className={formInput}
                value={form.paidAmount}
                onChange={(e) => setForm((p) => ({ ...p, paidAmount: e.target.value }))}
                placeholder="e.g. 5000"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Notes / Reference
            </label>
            <input
              type="text"
              className={formInput}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="UTR, cheque #, or remarks"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className={`${btnSecondary} w-full sm:w-auto`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submitPayment}
            disabled={saving}
            className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-60 sm:w-auto"
          >
            {saving ? "Saving…" : "Save Payment"}
          </button>
        </div>
      </div>
    </div>
  );
}
