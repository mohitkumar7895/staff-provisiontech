"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Copy, Eye, EyeOff, Globe, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/modules/ConfirmDialog";
import { StatusBadge } from "@/components/modules/DataTable";
import {
  FormActions,
  FormCheckbox,
  FormField,
  FormModal,
  btnPrimary,
  btnSecondary,
  formInput,
  formSelect,
  formTextarea,
} from "@/components/ui/FormUi";
import { fetchJsonCached, invalidateCachedUrl } from "@/lib/clientDataCache";

const DOMAIN_STATUSES = ["Active", "Expiring Soon", "Expired", "Transferred"] as const;
const DOMAIN_PAID_BY_OPTIONS = ["Company", "Client"] as const;

export type SalesDomainRecord = {
  _id: string;
  clientId?: string | null;
  clientName?: string;
  clientPhone?: string;
  employeeId?: string | null;
  employeeName?: string;
  domainName: string;
  registrar?: string;
  accountEmail?: string;
  accountPassword?: string;
  cost?: number;
  purchasedBy?: string;
  purchaseDate?: string | null;
  expiryDate?: string | null;
  hostingExpiryDate?: string | null;
  hostingProvider?: string;
  status: string;
  notes?: string;
};

type Summary = {
  totalDomains: number;
  totalCost: number;
  companyPaidCost: number;
  clientPaidCost: number;
  expiringSoonCount: number;
};

type ClientOption = { _id: string; name: string };

type FormState = {
  clientId: string;
  domainName: string;
  registrar: string;
  purchasedBy: "Company" | "Client";
  cost: string;
  accountEmail: string;
  accountPassword: string;
  purchaseDate: string;
  expiryDate: string;
  hostingExpiryDate: string;
  hostingProvider: string;
  status: string;
  notes: string;
  recordStaffExpense: boolean;
};

const EMPTY_FORM: FormState = {
  clientId: "",
  domainName: "",
  registrar: "",
  purchasedBy: "Company",
  cost: "",
  accountEmail: "",
  accountPassword: "",
  purchaseDate: "",
  expiryDate: "",
  hostingExpiryDate: "",
  hostingProvider: "",
  status: "Active",
  notes: "",
  recordStaffExpense: false,
};

function fmtMoney(n: number | undefined) {
  return `₹${Number(n || 0).toLocaleString("en-IN")}`;
}

function fmtDate(val: string | null | undefined) {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function toInputDate(val: string | null | undefined) {
  if (!val) return "";
  const s = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function getDateUrgency(val: string | null | undefined): "expired" | "soon" | "ok" | null {
  if (!val) return null;
  const ms = new Date(val).getTime();
  if (Number.isNaN(ms)) return null;
  const now = Date.now();
  if (ms < now) return "expired";
  if (ms <= now + 30 * 24 * 60 * 60 * 1000) return "soon";
  return "ok";
}

export function SalesDomainExpensePanel({
  employeeId,
  employeeName,
  showOwnerColumn = false,
}: {
  employeeId?: string;
  employeeName?: string;
  showOwnerColumn?: boolean;
}) {
  const [items, setItems] = useState<SalesDomainRecord[]>([]);
  const [summary, setSummary] = useState<Summary>({
    totalDomains: 0,
    totalCost: 0,
    companyPaidCost: 0,
    clientPaidCost: 0,
    expiringSoonCount: 0,
  });
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [paidByFilter, setPaidByFilter] = useState<"All" | "Company" | "Client">("All");
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SalesDomainRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SalesDomainRecord | null>(null);

  const apiUrl = employeeId
    ? `/api/sales/domains?employeeId=${encodeURIComponent(employeeId)}`
    : "/api/sales/domains";

  const loadDomains = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchJsonCached<{ items?: SalesDomainRecord[]; summary?: Summary }>(
        apiUrl,
        { force: true },
      );
      setItems(data.items || []);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load domain records");
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    loadDomains();
  }, [loadDomains]);

  useEffect(() => {
    fetchJsonCached<{ items?: ClientOption[] }>("/api/clients?lite=1", { force: true })
      .then((res) => setClients(res.items || []))
      .catch(() => {});
  }, []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (paidByFilter !== "All" && (item.purchasedBy || "Company") !== paidByFilter) {
        return false;
      }
      if (!q) return true;
      return [
        item.domainName,
        item.clientName,
        item.registrar,
        item.accountEmail,
        item.hostingProvider,
        item.purchasedBy,
        item.employeeName,
        item.notes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [items, search, paidByFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      purchaseDate: new Date().toISOString().slice(0, 10),
    });
    setShowFormPassword(false);
    setModalOpen(true);
  };

  const openEdit = (rec: SalesDomainRecord) => {
    setEditing(rec);
    setForm({
      clientId: rec.clientId ? String(rec.clientId) : "",
      domainName: rec.domainName || "",
      registrar: rec.registrar || "",
      purchasedBy: rec.purchasedBy === "Client" ? "Client" : "Company",
      cost: rec.cost ? String(rec.cost) : "",
      accountEmail: rec.accountEmail || "",
      accountPassword: rec.accountPassword || "",
      purchaseDate: toInputDate(rec.purchaseDate),
      expiryDate: toInputDate(rec.expiryDate),
      hostingExpiryDate: toInputDate(rec.hostingExpiryDate),
      hostingProvider: rec.hostingProvider || "",
      status: rec.status || "Active",
      notes: rec.notes || "",
      recordStaffExpense: false,
    });
    setShowFormPassword(false);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.domainName.trim()) {
      toast.error("Domain name is required");
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        clientId: form.clientId || null,
        domainName: form.domainName.trim(),
        registrar: form.registrar.trim(),
        purchasedBy: form.purchasedBy,
        cost: form.cost ? Number(form.cost) : 0,
        accountEmail: form.accountEmail.trim(),
        accountPassword: form.accountPassword,
        purchaseDate: form.purchaseDate || null,
        expiryDate: form.expiryDate || null,
        hostingExpiryDate: form.hostingExpiryDate || null,
        hostingProvider: form.hostingProvider.trim(),
        status: form.status,
        notes: form.notes.trim(),
      };
      if (!editing && employeeId) {
        payload.employeeId = employeeId;
        if (employeeName) payload.employeeName = employeeName;
      }
      if (!editing && form.recordStaffExpense) {
        payload.recordStaffExpense = true;
      }

      const url = editing ? `/api/sales/domains/${editing._id}` : "/api/sales/domains";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save record");

      toast.success(editing ? "Domain record updated" : "Domain & expense record saved");
      setModalOpen(false);
      invalidateCachedUrl("/api/sales/domains");
      invalidateCachedUrl("/api/domains");
      invalidateCachedUrl("/api/staff-expenses");
      loadDomains();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    const target = deleteTarget;
    if (!target) return;
    setDeleteTarget(null);
    const prev = items;
    setItems((curr) => curr.filter((x) => x._id !== target._id));
    try {
      const res = await fetch(`/api/sales/domains/${target._id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      toast.success("Domain record deleted");
      invalidateCachedUrl("/api/sales/domains");
      invalidateCachedUrl("/api/domains");
      loadDomains();
    } catch {
      setItems(prev);
      toast.error("Failed to delete record");
    }
  };

  const copyText = async (label: string, val: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Copy failed");
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-400">
            <Globe className="size-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white sm:text-lg">
              Domain, Hosting &amp; Expense Records
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Track domain name, provider, login email &amp; password, cost, company/client payment, domain date, and hosting validity.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className={`${btnPrimary} w-full shrink-0 sm:w-auto`}
        >
          <Plus className="size-4" />
          Add Domain / Expense
        </button>
      </div>

      {/* Key Summary Highlights */}
      <div className="grid grid-cols-2 gap-2.5 border-b border-slate-100 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40 sm:grid-cols-5 sm:gap-3 sm:px-5">
        <SummaryTile label="Domains" value={String(summary.totalDomains)} />
        <SummaryTile label="Total Cost" value={fmtMoney(summary.totalCost)} />
        <SummaryTile label="Company Paid" value={fmtMoney(summary.companyPaidCost)} tone="indigo" />
        <SummaryTile label="Client Paid" value={fmtMoney(summary.clientPaidCost)} tone="emerald" />
        <SummaryTile
          label="Expiring ≤30d"
          value={String(summary.expiringSoonCount)}
          tone={summary.expiringSoonCount > 0 ? "amber" : "default"}
        />
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-2.5 border-b border-slate-100 px-4 py-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <input
          type="search"
          placeholder="Search domain, customer, provider, email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${formInput} sm:max-w-xs`}
        />
        <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(["All", "Company", "Client"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setPaidByFilter(opt)}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                paidByFilter === opt
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              {opt === "All" ? "All Paid By" : `${opt} Paid`}
            </button>
          ))}
        </div>
      </div>

      {/* Records List */}
      {loading ? (
        <div className="p-6 text-center text-xs text-slate-500">Loading domain &amp; expense records…</div>
      ) : filteredItems.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            No domain or hosting records yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Click <strong>+ Add Domain / Expense</strong> to log domain provider, login email/password, cost, and hosting validity dates.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 lg:hidden">
            {filteredItems.map((rec) => {
              const revealed = Boolean(revealedIds[rec._id]);
              const hostingUrgency = getDateUrgency(rec.hostingExpiryDate);
              return (
                <div key={rec._id} className="space-y-2.5 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {rec.domainName}
                        </span>
                        <StatusBadge status={rec.status || "Active"} />
                      </div>
                      <p className="mt-0.5 text-slate-500">
                        {rec.clientName || "General / Unlinked"}
                        {rec.registrar ? ` · ${rec.registrar}` : ""}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {fmtMoney(rec.cost)}
                      </p>
                      <span
                        className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          rec.purchasedBy === "Client"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
                        }`}
                      >
                        {rec.purchasedBy || "Company"}
                      </span>
                    </div>
                  </div>

                  {(rec.accountEmail || rec.accountPassword) && (
                    <div className="space-y-1 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950/60">
                      {rec.accountEmail && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-slate-600 dark:text-slate-300">
                            Email: <strong>{rec.accountEmail}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyText("Email", rec.accountEmail || "")}
                            className="shrink-0 text-cyan-600"
                            title="Copy email"
                          >
                            <Copy className="size-3.5" />
                          </button>
                        </div>
                      )}
                      {rec.accountPassword && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-slate-600 dark:text-slate-300">
                            Pass:{" "}
                            <strong className="font-mono">
                              {revealed ? rec.accountPassword : "••••••••"}
                            </strong>
                          </span>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((p) => ({ ...p, [rec._id]: !p[rec._id] }))
                              }
                              className="text-slate-500"
                              title={revealed ? "Hide password" : "Show password"}
                            >
                              {revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyText("Password", rec.accountPassword || "")}
                              className="text-cyan-600"
                              title="Copy password"
                            >
                              <Copy className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 p-2.5 dark:border-slate-800">
                    <div>
                      <span className="block text-[10px] text-slate-400">Domain Date</span>
                      <strong className="text-slate-800 dark:text-slate-200">
                        {fmtDate(rec.purchaseDate)}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">Domain Expiry</span>
                      <strong className="text-slate-800 dark:text-slate-200">
                        {fmtDate(rec.expiryDate)}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">Hosting Until</span>
                      <strong
                        className={
                          hostingUrgency === "expired"
                            ? "text-rose-600"
                            : hostingUrgency === "soon"
                              ? "text-amber-600"
                              : "text-slate-800 dark:text-slate-200"
                        }
                      >
                        {fmtDate(rec.hostingExpiryDate)}
                      </strong>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEdit(rec)}
                      className={`${btnSecondary} flex-1 py-1.5 text-xs`}
                    >
                      <Pencil className="size-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(rec)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50"
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[960px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/40">
                  <th className="px-4 py-3">Domain &amp; Customer</th>
                  <th className="px-4 py-3">Provider &amp; Paid By</th>
                  <th className="px-4 py-3">Cost</th>
                  <th className="px-4 py-3">Login Email &amp; Password</th>
                  <th className="px-4 py-3">Domain &amp; Hosting Dates</th>
                  {showOwnerColumn && <th className="px-4 py-3">Logged By</th>}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredItems.map((rec) => {
                  const revealed = Boolean(revealedIds[rec._id]);
                  const hostingUrgency = getDateUrgency(rec.hostingExpiryDate);
                  return (
                    <tr key={rec._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/30">
                      <td className="px-4 py-3">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {rec.domainName}
                        </p>
                        <p className="text-slate-500">{rec.clientName || "General / Unlinked"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {rec.registrar || "—"}
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            rec.purchasedBy === "Client"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
                          }`}
                        >
                          Paid by {rec.purchasedBy || "Company"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {fmtMoney(rec.cost)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          {rec.accountEmail ? (
                            <div className="flex items-center gap-1.5">
                              <span className="max-w-[170px] truncate text-slate-700 dark:text-slate-300">
                                {rec.accountEmail}
                              </span>
                              <button
                                type="button"
                                onClick={() => void copyText("Email", rec.accountEmail || "")}
                                className="text-cyan-600 hover:text-cyan-700"
                                title="Copy email"
                              >
                                <Copy className="size-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                          {rec.accountPassword ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-slate-600 dark:text-slate-400">
                                {revealed ? rec.accountPassword : "••••••••"}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedIds((p) => ({ ...p, [rec._id]: !p[rec._id] }))
                                }
                                className="text-slate-500 hover:text-slate-700"
                                title={revealed ? "Hide password" : "Show password"}
                              >
                                {revealed ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyText("Password", rec.accountPassword || "")}
                                className="text-cyan-600 hover:text-cyan-700"
                                title="Copy password"
                              >
                                <Copy className="size-3" />
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-0.5 text-[11px]">
                          <p className="text-slate-600 dark:text-slate-300">
                            Domain: <strong>{fmtDate(rec.purchaseDate)}</strong>
                            {rec.expiryDate ? ` → ${fmtDate(rec.expiryDate)}` : ""}
                          </p>
                          <p
                            className={
                              hostingUrgency === "expired"
                                ? "font-semibold text-rose-600"
                                : hostingUrgency === "soon"
                                  ? "font-semibold text-amber-600"
                                  : "text-slate-500"
                            }
                          >
                            Hosting Until: <strong>{fmtDate(rec.hostingExpiryDate)}</strong>
                            {rec.hostingProvider ? ` (${rec.hostingProvider})` : ""}
                          </p>
                        </div>
                      </td>
                      {showOwnerColumn && (
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {rec.employeeName || "—"}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <StatusBadge status={rec.status || "Active"} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(rec)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            className="rounded-lg border border-rose-200 px-2.5 py-1 font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:hover:bg-rose-950/30"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Add / Edit Modal */}
      <FormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Domain — ${editing.domainName}` : "Add Domain, Hosting & Expense"}
        subtitle="Record where the domain was purchased, login email & password, amount, company/client payment, and hosting validity."
        size="xl"
        footer={
          <FormActions
            onCancel={() => setModalOpen(false)}
            onSubmit={handleSave}
            loading={saving}
            submitLabel={editing ? "Update Record" : "Save Record"}
          />
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Customer (optional)">
            <select
              className={formSelect}
              value={form.clientId}
              onChange={(e) => setForm((p) => ({ ...p, clientId: e.target.value }))}
            >
              <option value="">General / No customer selected</option>
              {clients.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Domain Name" required>
            <input
              type="text"
              placeholder="e.g. clientbusiness.com"
              className={formInput}
              value={form.domainName}
              onChange={(e) => setForm((p) => ({ ...p, domainName: e.target.value }))}
            />
          </FormField>

          <FormField label="Purchased From (Provider)">
            <input
              type="text"
              list="sales-domain-providers"
              placeholder="GoDaddy, Hostinger, Namecheap..."
              className={formInput}
              value={form.registrar}
              onChange={(e) => setForm((p) => ({ ...p, registrar: e.target.value }))}
            />
            <datalist id="sales-domain-providers">
              <option value="GoDaddy" />
              <option value="Hostinger" />
              <option value="Namecheap" />
              <option value="BigRock" />
              <option value="Cloudflare" />
              <option value="Bluehost" />
            </datalist>
          </FormField>

          <FormField label="Paid / Purchased By">
            <select
              className={formSelect}
              value={form.purchasedBy}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  purchasedBy: e.target.value === "Client" ? "Client" : "Company",
                }))
              }
            >
              {DOMAIN_PAID_BY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Domain / Hosting Cost (₹)">
            <input
              type="number"
              min="0"
              step="any"
              placeholder="e.g. 999"
              className={formInput}
              value={form.cost}
              onChange={(e) => setForm((p) => ({ ...p, cost: e.target.value }))}
            />
          </FormField>

          <FormField label="Status">
            <select
              className={formSelect}
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
            >
              {DOMAIN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Account Email ID">
            <input
              type="email"
              placeholder="Login email for domain panel"
              className={formInput}
              value={form.accountEmail}
              onChange={(e) => setForm((p) => ({ ...p, accountEmail: e.target.value }))}
            />
          </FormField>

          <FormField label="Account Password">
            <div className="relative">
              <input
                type={showFormPassword ? "text" : "password"}
                placeholder="Panel password"
                className={`${formInput} pr-10`}
                value={form.accountPassword}
                onChange={(e) => setForm((p) => ({ ...p, accountPassword: e.target.value }))}
              />
              <button
                type="button"
                onClick={() => setShowFormPassword((s) => !s)}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                title={showFormPassword ? "Hide password" : "Show password"}
              >
                {showFormPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </FormField>

          <FormField label="Domain Purchase Date">
            <input
              type="date"
              className={formInput}
              value={form.purchaseDate}
              onChange={(e) => setForm((p) => ({ ...p, purchaseDate: e.target.value }))}
            />
          </FormField>

          <FormField label="Domain Expiry Date">
            <input
              type="date"
              className={formInput}
              value={form.expiryDate}
              onChange={(e) => setForm((p) => ({ ...p, expiryDate: e.target.value }))}
            />
          </FormField>

          <FormField label="Hosting Valid Until (Website Hosting Date)">
            <input
              type="date"
              className={formInput}
              value={form.hostingExpiryDate}
              onChange={(e) => setForm((p) => ({ ...p, hostingExpiryDate: e.target.value }))}
            />
          </FormField>

          <FormField label="Hosting Provider (optional)">
            <input
              type="text"
              list="sales-hosting-providers"
              placeholder="Hostinger, AWS, Vercel, cPanel..."
              className={formInput}
              value={form.hostingProvider}
              onChange={(e) => setForm((p) => ({ ...p, hostingProvider: e.target.value }))}
            />
            <datalist id="sales-hosting-providers">
              <option value="Hostinger" />
              <option value="AWS" />
              <option value="DigitalOcean" />
              <option value="Vercel" />
              <option value="Bluehost" />
              <option value="SiteGround" />
            </datalist>
          </FormField>

          {!editing && (
            <div className="sm:col-span-2">
              <FormCheckbox
                label="Also submit in Staff Expenses"
                description="Automatically creates a matching Domain & Hosting expense entry in Staff Expenses if Cost > ₹0."
                checked={form.recordStaffExpense}
                onChange={(checked) => setForm((p) => ({ ...p, recordStaffExpense: checked }))}
              />
            </div>
          )}

          <FormField label="Notes" className="sm:col-span-2">
            <textarea
              rows={2}
              placeholder="Nameservers, renewal notes, or client remarks..."
              className={formTextarea}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </FormField>
        </div>
      </FormModal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Are you sure you want to delete?"
        message={
          deleteTarget
            ? `This will remove the domain record for ${deleteTarget.domainName}.`
            : "This will remove this domain record."
        }
        danger
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}

function SummaryTile({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "indigo" | "emerald" | "amber";
}) {
  const cls = {
    default: "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900",
    indigo: "border-indigo-200 bg-indigo-50/70 dark:border-indigo-900/50 dark:bg-indigo-950/30",
    emerald: "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/50 dark:bg-emerald-950/30",
    amber: "border-amber-300 bg-amber-50/90 dark:border-amber-900/60 dark:bg-amber-950/40",
  }[tone];

  return (
    <div className={`rounded-xl border px-3 py-2.5 ${cls}`}>
      <p className="truncate text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-1 truncate text-base font-extrabold text-slate-900 dark:text-white">
        {value}
      </p>
    </div>
  );
}
