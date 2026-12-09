"use client";

import { useCallback, useEffect, useState, Fragment } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { useAuth } from "@/components/AuthProvider";
import { SalesDomainExpensePanel } from "@/components/modules/sales/SalesDomainExpensePanel";
import { Breadcrumb } from "@/components/modules/Breadcrumb";
import { StatusBadge, btnPrimary, btnSecondary, formSelect } from "@/components/modules/DataTable";
import { fetchJsonCached, getCachedJson } from "@/lib/clientDataCache";

type SalesStats = {
  customers: number;
  leads: number;
  activeLeads?: number;
  convertedLeads: number;
  salesValue: number;
  paymentsReceived: number;
  paymentsDue: number;
};

type PrizeProgress = {
  _id: string;
  title: string;
  description: string;
  reward: string;
  metric: string;
  metricLabel: string;
  targetValue: number;
  period: string;
  currentValue: number;
  remaining: number;
  progressPercent: number;
  achieved: boolean;
};

type AssignedCustomerItem = {
  _id: string;
  name: string;
  mobileNumber: string;
  domainName?: string;
  websitePlan?: string;
  working?: string;
  totalAmount?: number;
  receivedAmount?: number;
  dueAmount?: number;
  status: string;
};

type ActiveLeadItem = {
  _id: string;
  name: string;
  phone: string;
  domainName?: string;
  websitePlan?: string;
  workingDetails?: string;
  totalAmount?: number;
  status: string;
};

type TeamRow = {
  employeeId: string;
  employeeName: string;
  stats: SalesStats;
  prizesAchieved: number;
  prizesTotal: number;
  nextPrize: PrizeProgress | null;
  prizes: PrizeProgress[];
};

type MeData = {
  scope: "me";
  employeeId: string;
  employeeName: string;
  designation?: string;
  stats: SalesStats;
  monthlyStats: SalesStats;
  prizes: PrizeProgress[];
  prizesAchieved: number;
  prizesTotal: number;
  nextPrize: PrizeProgress | null;
  customers?: AssignedCustomerItem[];
  activeLeads?: ActiveLeadItem[];
};

type TeamData = {
  scope: "team";
  team: TeamRow[];
  summary: {
    people: number;
    totalCustomers: number;
    totalPaymentsReceived: number;
    totalSalesValue: number;
    totalDue: number;
    totalPrizesAchieved: number;
  };
};

function money(n: number | undefined) {
  return `₹${Number(n || 0).toLocaleString("en-IN")}`;
}

function formatMetric(metric: string, value: number) {
  if (metric === "sales_value" || metric === "payments_received") return money(value);
  return String(value);
}

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-4">
      <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">
        {label}
      </p>
      <p className="mt-1.5 truncate text-xl font-bold text-slate-900 dark:text-white sm:mt-2 sm:text-2xl">
        {value}
      </p>
      {hint ? <p className="mt-1 truncate text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}

function PrizeCard({ prize }: { prize: PrizeProgress }) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        prize.achieved
          ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
          : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {prize.period === "monthly" ? "This month" : "All time"} · {prize.metricLabel}
          </p>
          <h3 className="mt-1 font-bold text-slate-900 dark:text-white">{prize.title}</h3>
          <p className="mt-1 text-sm text-cyan-700 dark:text-cyan-300">
            Reward: <span className="font-semibold">{prize.reward}</span>
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
            prize.achieved
              ? "bg-emerald-600 text-white"
              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          {prize.achieved ? "Unlocked" : "In progress"}
        </span>
      </div>
      {prize.description ? <p className="mt-2 text-xs text-slate-500">{prize.description}</p> : null}
      <div className="mt-3">
        <div className="mb-1 flex justify-between text-xs text-slate-500">
          <span>
            {formatMetric(prize.metric, prize.currentValue)} /{" "}
            {formatMetric(prize.metric, prize.targetValue)}
          </span>
          <span>{prize.progressPercent}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className={`h-full rounded-full transition-all ${prize.achieved ? "bg-emerald-500" : "bg-cyan-500"}`}
            style={{ width: `${prize.progressPercent}%` }}
          />
        </div>
        {!prize.achieved ? (
          <p className="mt-2 text-xs text-slate-500">
            Remaining: {formatMetric(prize.metric, prize.remaining)}
          </p>
        ) : (
          <p className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            Target achieved!
          </p>
        )}
      </div>
    </div>
  );
}

export default function SalesDashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedEmployeeId = searchParams?.get("employeeId") || "";

  const isManager = user?.role === "Admin" || user?.role === "HR" || user?.role === "TL";
  const viewingSingleEmployee = !isManager || Boolean(requestedEmployeeId);

  const meUrl = requestedEmployeeId
    ? `/api/sales/performance?scope=me&employeeId=${encodeURIComponent(requestedEmployeeId)}`
    : "/api/sales/performance?scope=me";

  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<MeData | null>(() => getCachedJson<MeData>(meUrl) ?? null);
  const [team, setTeam] = useState<TeamData | null>(
    () => getCachedJson<TeamData>("/api/sales/performance?scope=team") ?? null,
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(
    async (force = false) => {
      const targetCached = viewingSingleEmployee
        ? getCachedJson<MeData>(meUrl)
        : getCachedJson<TeamData>("/api/sales/performance?scope=team");
      if (!targetCached || force) setLoading(!targetCached);

      try {
        if (isManager) {
          const teamPromise = fetchJsonCached<TeamData & { error?: string }>(
            "/api/sales/performance?scope=team",
            { force },
          );
          if (requestedEmployeeId) {
            const [meRes, teamRes] = await Promise.all([
              fetchJsonCached<MeData & { error?: string }>(meUrl, { force }),
              teamPromise,
            ]);
            if (meRes.error) throw new Error(meRes.error);
            if (teamRes.error) throw new Error(teamRes.error);
            setMe(meRes);
            setTeam(teamRes);
          } else {
            const teamRes = await teamPromise;
            if (teamRes.error) throw new Error(teamRes.error);
            setTeam(teamRes);
          }
        } else {
          const meRes = await fetchJsonCached<MeData & { error?: string }>(meUrl, { force });
          if (meRes.error) throw new Error(meRes.error);
          setMe(meRes);
          setTeam(null);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load sales dashboard");
      } finally {
        setLoading(false);
      }
    },
    [isManager, meUrl, requestedEmployeeId, viewingSingleEmployee],
  );

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const stats = me?.stats;
  const monthly = me?.monthlyStats;
  const customersList = me?.customers || [];
  const activeLeadsList = me?.activeLeads || [];

  const headerTitle = viewingSingleEmployee
    ? isManager && requestedEmployeeId
      ? `${me?.employeeName || "Employee"} — Sales Dashboard`
      : "My Sales Dashboard"
    : "Sales Dashboard";

  return (
    <div className="min-h-screen overflow-x-hidden px-3 py-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Breadcrumb
            items={[
              { label: "Dashboard", href: isManager ? "/dashboard" : "/employee-dashboard" },
              { label: "Sales & Customers" },
              { label: requestedEmployeeId ? `${me?.employeeName || "Employee"} Sales` : "Sales Dashboard" },
            ]}
          />

          {isManager && team?.team?.length ? (
            <select
              aria-label="Select sales employee dashboard"
              className={`${formSelect} w-full sm:w-72`}
              value={requestedEmployeeId}
              onChange={(e) => {
                const val = e.target.value;
                if (val) router.push(`/sales/dashboard?employeeId=${encodeURIComponent(val)}`);
                else router.push("/sales/dashboard");
              }}
            >
              <option value="">All Sales Team (Overview)</option>
              {team.team.map((row) => (
                <option key={row.employeeId} value={row.employeeId}>
                  {row.employeeName} ({row.stats.customers} customers · {money(row.stats.paymentsReceived)})
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <header className="rounded-2xl border border-slate-200 bg-linear-to-br from-cyan-50 to-white p-4 dark:border-slate-800 dark:from-cyan-950/40 dark:to-slate-900 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
                  Sales Performance
                </p>
                {me?.designation && viewingSingleEmployee ? (
                  <span className="rounded-full bg-cyan-600/10 px-2.5 py-0.5 text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                    {me.designation}
                  </span>
                ) : null}
              </div>
              <h1 className="mt-1 break-words text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
                {headerTitle}
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                {viewingSingleEmployee
                  ? isManager && requestedEmployeeId
                    ? "Viewing this assigned sales employee's customers, active leads, collections, and prize progress."
                    : "Your assigned customers, active leads, payments received, and prize unlock progress."
                  : "See every sales employee’s customers, payments, and prize progress. Click Open Dashboard on any employee to view their Sales Dashboard."}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:shrink-0">
              {isManager && requestedEmployeeId ? (
                <button
                  type="button"
                  onClick={() => router.push("/sales/dashboard")}
                  className={`${btnSecondary} w-full justify-center sm:w-auto`}
                >
                  ← All Team
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => load(true)}
                className={`${btnSecondary} w-full justify-center sm:w-auto`}
              >
                Refresh
              </button>
              <Link href="/sales/leads" className={`${btnSecondary} w-full justify-center sm:w-auto`}>
                Leads
              </Link>
              <Link href="/payments" className={`${btnSecondary} w-full justify-center sm:w-auto`}>
                Payments
              </Link>
              {isManager && requestedEmployeeId ? (
                <Link
                  href={`/employee-dashboard?employeeId=${encodeURIComponent(requestedEmployeeId)}`}
                  className={`${btnPrimary} w-full justify-center sm:w-auto`}
                >
                  Tasks View
                </Link>
              ) : isManager && user?.role !== "TL" ? (
                <Link href="/sales/prizes" className={`${btnPrimary} w-full justify-center sm:w-auto`}>
                  Set Prizes
                </Link>
              ) : null}
            </div>
          </div>
        </header>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            Loading sales data…
          </div>
        ) : (
          <>
            {/* Assigned Employee / Personal Sales Dashboard */}
            {viewingSingleEmployee && stats && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
                  <StatCard label="Assigned Customers" value={String(stats.customers)} />
                  <StatCard
                    label="Active Leads"
                    value={String(stats.activeLeads ?? stats.leads)}
                    hint={stats.convertedLeads > 0 ? `${stats.convertedLeads} moved to customers` : "Open leads"}
                  />
                  <StatCard label="Sales Value" value={money(stats.salesValue)} />
                  <StatCard label="Payment Received" value={money(stats.paymentsReceived)} />
                  <StatCard label="Payment Due" value={money(stats.paymentsDue)} />
                  <StatCard
                    label="Prizes Unlocked"
                    value={`${me?.prizesAchieved || 0}/${me?.prizesTotal || 0}`}
                    hint={monthly ? `This month received: ${money(monthly.paymentsReceived)}` : undefined}
                  />
                </div>

                {me?.nextPrize && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900 dark:bg-amber-950/30">
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      Next prize target
                    </p>
                    <p className="mt-1 font-bold text-slate-900 dark:text-white">
                      {me.nextPrize.title} — {me.nextPrize.reward}
                    </p>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      Need {formatMetric(me.nextPrize.metric, me.nextPrize.remaining)} more (
                      {me.nextPrize.metricLabel})
                    </p>
                  </div>
                )}

                {/* Assigned Customers + Active Leads */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <section className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
                      <div>
                        <h2 className="font-bold text-slate-900 dark:text-white">
                          Assigned Customers ({customersList.length})
                        </h2>
                        <p className="text-xs text-slate-500">Customers handled in this sales account</p>
                      </div>
                      <Link href="/clients" className="text-xs font-semibold text-cyan-600 hover:underline">
                        Open All →
                      </Link>
                    </div>
                    {customersList.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">
                        No customers assigned yet.
                      </p>
                    ) : (
                      <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                        {customersList.map((c) => (
                          <div key={c._id} className="flex flex-col gap-1.5 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-slate-900 dark:text-white">{c.name}</span>
                                <StatusBadge status={c.status} />
                              </div>
                              <p className="mt-0.5 truncate text-slate-500">
                                {[c.mobileNumber, c.domainName, c.websitePlan, c.working]
                                  .filter(Boolean)
                                  .join(" • ")}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-wrap gap-3 text-[11px] sm:text-right">
                              <span>
                                Total: <strong>{money(c.totalAmount)}</strong>
                              </span>
                              <span className="text-emerald-600 dark:text-emerald-400">
                                Paid: <strong>{money(c.receivedAmount)}</strong>
                              </span>
                              <span className={Number(c.dueAmount || 0) > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-400"}>
                                Due: <strong>{money(c.dueAmount)}</strong>
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
                      <div>
                        <h2 className="font-bold text-slate-900 dark:text-white">
                          Active Sales Leads ({activeLeadsList.length})
                        </h2>
                        <p className="text-xs text-slate-500">Open leads pending conversion to Customers</p>
                      </div>
                      <Link href="/sales/leads" className="text-xs font-semibold text-cyan-600 hover:underline">
                        Open All →
                      </Link>
                    </div>
                    {activeLeadsList.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">
                        No open leads pending.
                      </p>
                    ) : (
                      <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                        {activeLeadsList.map((lead) => (
                          <div key={lead._id} className="flex flex-col gap-1.5 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-slate-900 dark:text-white">{lead.name}</span>
                                <StatusBadge status={lead.status} />
                              </div>
                              <p className="mt-0.5 truncate text-slate-500">
                                {[lead.phone, lead.domainName, lead.websitePlan]
                                  .filter(Boolean)
                                  .join(" • ")}
                              </p>
                            </div>
                            <span className="shrink-0 font-bold text-slate-800 dark:text-slate-200">
                              {money(lead.totalAmount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>

                <SalesDomainExpensePanel
                  employeeId={requestedEmployeeId || undefined}
                  employeeName={me?.employeeName}
                />

                <section>
                  <h2 className="mb-3 text-lg font-bold text-slate-900 dark:text-white">Prize Ladder</h2>
                  {me?.prizes?.length ? (
                    <div className="grid gap-4 md:grid-cols-2">
                      {me.prizes.map((prize) => (
                        <PrizeCard key={prize._id} prize={prize} />
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
                      No prize rules yet. Admin will set targets and rewards soon.
                    </p>
                  )}
                </section>
              </>
            )}

            {/* Admin / HR / TL team overview */}
            {isManager && !requestedEmployeeId && team && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
                  <StatCard label="Sales People" value={String(team.summary.people)} />
                  <StatCard label="Total Customers" value={String(team.summary.totalCustomers)} />
                  <StatCard label="Total Sales Value" value={money(team.summary.totalSalesValue)} />
                  <StatCard label="Payments Received" value={money(team.summary.totalPaymentsReceived)} />
                  <StatCard label="Outstanding Due" value={money(team.summary.totalDue)} />
                </div>

                <section className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <div className="border-b border-slate-100 px-4 py-3.5 dark:border-slate-800 sm:px-5 sm:py-4">
                    <h2 className="font-bold text-slate-900 dark:text-white">Team sales performance</h2>
                    <p className="text-xs text-slate-500">
                      Click <strong>Open Dashboard</strong> on any assigned employee to view their Sales Dashboard.
                    </p>
                  </div>

                  {team.team.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500">
                      No sales employees found yet. Assign customers/leads or add employees with Employee role.
                    </p>
                  ) : (
                    <>
                      {/* Mobile Card View */}
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
                        {team.team.map((row) => {
                          const isExpanded = expandedId === row.employeeId;
                          return (
                            <div key={row.employeeId} className="p-4">
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  className="min-w-0 flex-1 text-left"
                                  onClick={() =>
                                    setExpandedId((id) => (id === row.employeeId ? null : row.employeeId))
                                  }
                                >
                                  <p className="font-bold text-slate-900 dark:text-white">
                                    {row.employeeName}
                                  </p>
                                  <p className="mt-0.5 text-xs text-slate-500">
                                    {row.stats.customers} customers · {row.stats.activeLeads ?? row.stats.leads} active leads ({row.stats.convertedLeads} conv.)
                                  </p>
                                </button>
                                <Link
                                  href={`/sales/dashboard?employeeId=${encodeURIComponent(row.employeeId)}`}
                                  className="shrink-0 rounded-xl bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700"
                                >
                                  Open Dashboard
                                </Link>
                              </div>
                              <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-950/60">
                                <div>
                                  <span className="block text-[10px] text-slate-400">Sales</span>
                                  <strong className="text-slate-900 dark:text-white">{money(row.stats.salesValue)}</strong>
                                </div>
                                <div>
                                  <span className="block text-[10px] text-slate-400">Received</span>
                                  <strong className="text-emerald-600 dark:text-emerald-400">{money(row.stats.paymentsReceived)}</strong>
                                </div>
                                <div>
                                  <span className="block text-[10px] text-slate-400">Due</span>
                                  <strong className="text-rose-600 dark:text-rose-400">{money(row.stats.paymentsDue)}</strong>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedId((id) => (id === row.employeeId ? null : row.employeeId))
                                }
                                className="mt-2 text-xs text-cyan-600 dark:text-cyan-400"
                              >
                                {isExpanded
                                  ? "Hide prize breakdown ▲"
                                  : `Prizes ${row.prizesAchieved}/${row.prizesTotal} · Tap to expand ▼`}
                              </button>
                              {isExpanded && (
                                <div className="mt-3 grid gap-2.5">
                                  {row.prizes.length === 0 ? (
                                    <p className="text-xs text-slate-500">No prize rules configured.</p>
                                  ) : (
                                    row.prizes.map((p) => <PrizeCard key={p._id} prize={p} />)
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop Table View */}
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full min-w-225 text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800">
                              <th className="px-4 py-3">Employee</th>
                              <th className="px-4 py-3">Customers</th>
                              <th className="px-4 py-3">Leads</th>
                              <th className="px-4 py-3">Sales Value</th>
                              <th className="px-4 py-3">Received</th>
                              <th className="px-4 py-3">Due</th>
                              <th className="px-4 py-3">Prizes</th>
                              <th className="px-4 py-3">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {team.team.map((row) => (
                              <Fragment key={row.employeeId}>
                                <tr
                                  className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-950/40"
                                  onClick={() =>
                                    setExpandedId((id) => (id === row.employeeId ? null : row.employeeId))
                                  }
                                >
                                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                                    {row.employeeName}
                                  </td>
                                  <td className="px-4 py-3">{row.stats.customers}</td>
                                  <td className="px-4 py-3">
                                    {row.stats.activeLeads ?? row.stats.leads}
                                    <span className="text-xs text-slate-400"> ({row.stats.convertedLeads} conv.)</span>
                                  </td>
                                  <td className="px-4 py-3">{money(row.stats.salesValue)}</td>
                                  <td className="px-4 py-3 font-semibold text-emerald-600">
                                    {money(row.stats.paymentsReceived)}
                                  </td>
                                  <td className="px-4 py-3 text-rose-600">{money(row.stats.paymentsDue)}</td>
                                  <td className="px-4 py-3">
                                    {row.prizesAchieved}/{row.prizesTotal}
                                  </td>
                                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                    <Link
                                      href={`/sales/dashboard?employeeId=${encodeURIComponent(row.employeeId)}`}
                                      className="inline-flex rounded-xl bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-cyan-700"
                                    >
                                      Open Dashboard
                                    </Link>
                                  </td>
                                </tr>
                                {expandedId === row.employeeId && (
                                  <tr>
                                    <td colSpan={8} className="bg-slate-50 px-4 py-4 dark:bg-slate-950/50">
                                      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                                        {row.prizes.length === 0 ? (
                                          <p className="text-sm text-slate-500">No prize rules configured.</p>
                                        ) : (
                                          row.prizes.map((p) => <PrizeCard key={p._id} prize={p} />)
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>

                <SalesDomainExpensePanel showOwnerColumn />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
