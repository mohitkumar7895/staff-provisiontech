"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useDeferredValue } from "react";
import type { Employee } from "@/types/employee";
import toast from "react-hot-toast";
import { ConfirmDialog } from "@/components/modules/ConfirmDialog";
import { TableSkeleton } from "@/components/SkeletonLoader";
import { fetchJsonCached, getCachedJson, invalidateCachedUrl } from "@/lib/clientDataCache";
import { isDeveloperDesignation } from "@/lib/employeeTrack";

type EmployeeResponse = { items?: Employee[]; error?: string };

export default function EmployeesPage() {
  const router = useRouter();
  const [items, setItems] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [showUnassigned, setShowUnassigned] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [generatingLink, setGeneratingLink] = useState(false);

  const load = useCallback(async () => {
    const url = showUnassigned
      ? "/api/employees?filter=unassigned&lite=1"
      : "/api/employees?lite=1";
    const cached = getCachedJson<EmployeeResponse>(url);
    if (cached?.items) {
      setItems(cached.items);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const data = await fetchJsonCached<EmployeeResponse>(url);
      setItems(data.items || []);
      setError(data.error || null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load employees");
    } finally {
      setLoading(false);
    }
  }, [router, showUnassigned]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      return (
        item.employeeName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.designation.toLowerCase().includes(q) ||
        item.accessRole.toLowerCase().includes(q)
      );
    });
  }, [items, deferredQuery]);

  const roleStats = useMemo(() => {
    return items.reduce(
      (acc, item) => {
        acc[item.accessRole] = (acc[item.accessRole] || 0) + 1;
        return acc;
      },
      { Admin: 0, HR: 0, TL: 0, Employee: 0 } as Record<string, number>,
    );
  }, [items]);

  function onDelete(id: string) {
    setDeleteTargetId(id);
  }

  async function confirmDelete() {
    const id = deleteTargetId;
    if (!id) return;
    setDeleteTargetId(null);

    const res = await fetch(`/api/employees/${id}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      toast.error(data.error || "Delete failed");
      return;
    }

    toast.success("Employee deleted");
    setItems((prev) => prev.filter((item) => item._id !== id));
    invalidateCachedUrl("/api/employees");
  }

  async function generateFormLink() {
    setGeneratingLink(true);
    try {
      const res = await fetch("/api/employee-form-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expiresInHours: 24 }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to generate link");
        return;
      }

      await navigator.clipboard.writeText(data.formUrl);
      toast.success("Form link copied to clipboard!");
    } catch (error) {
      toast.error("Failed to generate link");
    } finally {
      setGeneratingLink(false);
    }
  }

  return (
    <div className="min-h-screen p-3 sm:p-5 md:p-6 lg:p-7 xl:p-8">
      <div className="mx-auto w-full max-w-7xl space-y-4 sm:space-y-5 md:space-y-6">
        <header className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/70 sm:p-6">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_0%_0%,rgba(14,165,233,0.15),transparent_36%),radial-gradient(circle_at_80%_0%,rgba(20,184,166,0.12),transparent_34%)]"
            aria-hidden
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative z-10">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-700 dark:text-cyan-300">
                Employee Management
              </p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                Employees
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Manage team profiles, roles, and account details.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={generateFormLink}
                disabled={generatingLink}
                className="relative z-10 rounded-xl border border-cyan-600 bg-cyan-50 px-4 py-2 text-sm font-semibold text-cyan-700 shadow-lg shadow-cyan-700/20 hover:bg-cyan-100 dark:border-cyan-400 dark:bg-cyan-950/30 dark:text-cyan-300 dark:hover:bg-cyan-950/50 disabled:opacity-50"
              >
                {generatingLink ? "Generating..." : "Generate Form Link"}
              </button>
              <Link
                href="/employees/new"
                className="relative z-10 rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-cyan-700/20 hover:bg-cyan-500"
              >
                Add Employee
              </Link>
            </div>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          <KpiCard label="Total Employees" value={items.length} />
          <KpiCard label="Admin" value={roleStats.Admin} />
          <KpiCard label="HR" value={roleStats.HR} />
          <KpiCard label="TL" value={roleStats.TL} />
          <KpiCard label="Employee" value={roleStats.Employee} />
        </section>

        <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200/80 bg-white/85 p-4 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/70">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, role, email..."
            className="flex-1 min-w-[200px] rounded-xl border border-slate-300/80 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-100 dark:border-slate-600 dark:bg-slate-800"
          />
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showUnassigned}
              onChange={(e) => setShowUnassigned(e.target.checked)}
              className="size-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
            />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Only Show Unassigned
            </span>
          </label>
        </section>

        {loading ? <TableSkeleton columns={6} rows={5} /> : null}
        {error ? <p className="text-sm text-red-700 dark:text-red-300">{error}</p> : null}

        {!loading && !error ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm dark:border-slate-700 dark:bg-slate-900/80">
            <div className="w-full overflow-x-auto">
            <table className="min-w-[760px] w-full text-left text-xs sm:text-sm md:text-base">
              <thead className="bg-slate-100/90 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <tr>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Designation</th>
                  <th className="px-3 py-2">Access Role</th>
                  <th className="px-3 py-2">Reporting TL</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr
                    key={item._id}
                    className="border-t border-slate-200 transition hover:bg-slate-50/70 dark:border-slate-700 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{item.employeeName}</td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300 break-all">{item.email}</td>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{item.designation}</td>
                    <td className="px-3 py-2">
                      <span className="rounded-full bg-cyan-500/10 px-2 py-1 text-xs font-semibold text-cyan-800 dark:text-cyan-300">
                        {item.accessRole}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {item.reportingTL?.employeeName ? (
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {item.reportingTL.employeeName}
                          </span>
                          <span className="text-[10px] text-slate-500">{item.reportingTL.email}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2 flex-wrap">
                        {isDeveloperDesignation(item.designation) ? (
                          <Link
                            href={`/developer/dashboard?employeeId=${item._id}`}
                            className="rounded-md border border-cyan-300 bg-cyan-50 px-2 py-1 text-xs font-semibold text-cyan-700 hover:bg-cyan-100 dark:border-cyan-600/50 dark:bg-cyan-950/30 dark:text-cyan-300 dark:hover:bg-cyan-950/50 transition-colors"
                          >
                            Dev Dashboard
                          </Link>
                        ) : (
                          <Link
                            href={`/sales/dashboard?employeeId=${item._id}`}
                            className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-600/50 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/50 transition-colors"
                          >
                            Sales Dashboard
                          </Link>
                        )}
                        <Link
                          href={`/employee-dashboard?employeeId=${item._id}`}
                          className="rounded-md border border-indigo-300 bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-600/50 dark:bg-indigo-950/30 dark:text-indigo-300 dark:hover:bg-indigo-950/50 transition-colors"
                        >
                          Tasks
                        </Link>
                        <Link
                          href={`/employees/${item._id}/view`}
                          className="rounded-md border border-cyan-300 px-2 py-1 text-xs font-medium text-cyan-700 hover:bg-cyan-50 dark:border-cyan-600 dark:text-cyan-300 dark:hover:bg-cyan-950/20"
                        >
                          View
                        </Link>
                        <Link
                          href={`/employees/${item._id}/edit`}
                          className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          onClick={() => onDelete(item._id)}
                          className="rounded-md border border-red-300 px-2 py-1 text-xs text-red-700 hover:bg-red-50 dark:border-red-700 dark:text-red-300 dark:hover:bg-red-950/20"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={!!deleteTargetId}
        title="Are you sure you want to delete?"
        message="This will permanently remove this employee record."
        danger
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-3 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/70">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{value}</p>
    </div>
  );
}
