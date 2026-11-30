"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { format } from "date-fns";
import { useAuth } from "@/components/AuthProvider";
import { fetchJsonCached, invalidateCachedUrl } from "@/lib/clientDataCache";
import { moduleBreadcrumbs, MODULE_REGISTRY } from "@/lib/navigation";
import { Breadcrumb } from "@/components/modules/Breadcrumb";
import { LEAD_SOURCES, LEAD_STATUSES } from "@/types/modules/constants";
import { LeadBoard, type LeadBoardItem } from "@/components/modules/sales/LeadBoard";
import { LeadDetailPanel } from "@/components/modules/sales/LeadDetailPanel";
import {
  btnPrimary,
  btnSecondary,
  formInput,
  formSelect,
  formTextarea,
} from "@/components/modules/DataTable";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";

const mod = MODULE_REGISTRY.leads;

type Lead = LeadBoardItem;
type ViewMode = "list" | "board";

const EMPTY_FORM = {
  name: "",
  phone: "",
  domainName: "",
  domainStatus: "",
  websitePlan: "",
  totalAmount: "",
  receivedAmount: "",
  dueAmount: "",
  workingDetails: "",
  email: "",
  company: "",
  source: "Website",
  status: "New",
  assignedTo: "",
  notes: "",
  convertToCustomer: false,
};

const PAGE_SIZE = 25;

export default function SalesLeadsPage() {
  const { user } = useAuth();
  const isEmployee = user?.role === "Employee";
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [employees, setEmployees] = useState<{ value: string; label: string }[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [view, setView] = useState<ViewMode>("list");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [savingStatusId, setSavingStatusId] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      invalidateCachedUrl("/api/sales/leads");
      const data = await fetchJsonCached<{ items: Lead[] }>("/api/sales/leads?limit=1000", {
        force: true,
      });
      setLeads(data.items || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load leads");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeads();
    if (isEmployee) return;
    fetch("/api/employees?lite=1")
      .then((res) => res.json())
      .then((data) => {
        if (data.items) {
          setEmployees(
            data.items.map((e: { _id: string; name?: string; employeeName?: string }) => ({
              value: e._id,
              label: e.employeeName || e.name || "Employee",
            })),
          );
        }
      })
      .catch(() => {});
  }, [isEmployee, loadLeads]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return leads.filter((lead) => {
      if (statusFilter !== "All" && lead.status !== statusFilter) return false;
      if (sourceFilter !== "All" && lead.source !== sourceFilter) return false;
      if (!q) return true;
      const hay = [
        lead.name,
        lead.phone,
        lead.domainName,
        lead.domainStatus,
        lead.websitePlan,
        lead.workingDetails,
        lead.company,
        lead.email,
        lead.assignedToName,
        lead.notes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [leads, debouncedSearch, statusFilter, sourceFilter]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, sourceFilter, view]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    if (view === "board") return filtered;
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage, view]);

  const stats = useMemo(() => {
    const open = leads.filter(
      (l) => l.status !== "Closed" && l.status !== "Cancelled" && l.status !== "Archived",
    ).length;
    const converted = leads.filter((l) => Boolean(l.convertedClientId)).length;
    const total = leads.reduce((s, l) => s + (Number(l.totalAmount ?? l.expectedValue) || 0), 0);
    const received = leads.reduce((s, l) => s + (Number(l.receivedAmount) || 0), 0);
    return { totalCount: leads.length, open, converted, total, received, shown: filtered.length };
  }, [leads, filtered.length]);

  function updateAmounts(nextTotal: string, nextReceived: string) {
    const t = Number(nextTotal || 0);
    const r = Number(nextReceived || 0);
    const computedDue = Number.isFinite(t) && Number.isFinite(r) ? Math.max(0, t - r) : 0;
    setForm((prev) => ({
      ...prev,
      totalAmount: nextTotal,
      receivedAmount: nextReceived,
      dueAmount: nextTotal || nextReceived ? String(computedDue) : "",
    }));
  }

  async function handleCreateLead(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      return toast.error("Name and Contact number are required");
    }

    const totalNum = form.totalAmount ? Number(form.totalAmount) : 0;
    const receivedNum = form.receivedAmount ? Number(form.receivedAmount) : 0;
    const dueNum = form.dueAmount ? Number(form.dueAmount) : Math.max(0, totalNum - receivedNum);

    try {
      const res = await fetch("/api/sales/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          domainName: form.domainName,
          domainStatus: form.domainStatus,
          websitePlan: form.websitePlan,
          workingDetails: form.workingDetails,
          expectedValue: totalNum,
          totalAmount: totalNum,
          receivedAmount: receivedNum,
          dueAmount: dueNum,
          email: form.email,
          company: form.company,
          source: form.source,
          status: form.status,
          assignedTo: form.assignedTo,
          notes: form.notes,
          convertToCustomer: form.convertToCustomer,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create lead");

      const movedToCustomer = Boolean(
        data.convertedNow || data.client || data.item?.convertedClientId,
      );
      toast.success(
        movedToCustomer
          ? "Saved & moved to Customers! Removed from Sales Leads."
          : "Lead created successfully",
      );
      invalidateCachedUrl("/api/sales/leads");
      invalidateCachedUrl("/api/clients");
      invalidateCachedUrl("/api/payments");
      invalidateCachedUrl("/api/sales/performance");
      setShowNewModal(false);
      setForm(EMPTY_FORM);
      loadLeads();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    }
  }

  async function quickStatusChange(leadId: string, status: string) {
    setSavingStatusId(leadId);
    try {
      const res = await fetch(`/api/sales/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Status update failed");
      const movedToCustomer = Boolean(
        data.convertedNow || data.client || data.item?.convertedClientId,
      );
      if (movedToCustomer) {
        setLeads((prev) => prev.filter((l) => l._id !== leadId));
        if (selectedLeadId === leadId) setSelectedLeadId(null);
        invalidateCachedUrl("/api/sales/leads");
        invalidateCachedUrl("/api/clients");
        invalidateCachedUrl("/api/payments");
        invalidateCachedUrl("/api/sales/performance");
        toast.success("Moved to Customers & removed from Sales Leads!");
      } else {
        setLeads((prev) =>
          prev.map((l) =>
            l._id === leadId
              ? {
                  ...l,
                  status: data.item?.status || status,
                  convertedClientId: data.item?.convertedClientId ?? l.convertedClientId,
                }
              : l,
          ),
        );
        toast.success("Status updated");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingStatusId(null);
    }
  }

  async function quickConvertToCustomer(leadId: string) {
    setSavingStatusId(leadId);
    try {
      const res = await fetch(`/api/sales/leads/${leadId}?action=convert`, {
        method: "PUT",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Conversion failed");
      setLeads((prev) => prev.filter((l) => l._id !== leadId));
      if (selectedLeadId === leadId) setSelectedLeadId(null);
      invalidateCachedUrl("/api/clients");
      invalidateCachedUrl("/api/payments");
      invalidateCachedUrl("/api/sales/leads");
      invalidateCachedUrl("/api/sales/performance");
      toast.success("Moved to Customers & removed from Sales Leads!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Conversion failed");
    } finally {
      setSavingStatusId(null);
    }
  }

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Breadcrumb items={moduleBreadcrumbs(mod.route)} />
            <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{mod.title}</h1>
            <p className="mt-1 text-sm text-slate-500">
              As soon as any payment is received, work details are entered, or status changes to Approved / In Progress / Completed / Closed, the lead moves to Customers and disappears from this list.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/clients" className={btnSecondary}>
              View Customers
            </Link>
            <button type="button" onClick={loadLeads} className={btnSecondary}>
              Refresh
            </button>
            <button type="button" onClick={() => setShowNewModal(true)} className={btnPrimary}>
              + New Lead / Entry
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Active Sales Leads" value={String(stats.totalCount)} />
          <Stat label="Open Pipeline" value={String(stats.open)} />
          <Stat label="Quoted Amount" value={`₹${stats.total.toLocaleString("en-IN")}`} />
          <Stat label="Showing" value={String(stats.shown)} />
        </div>

        {/* Filters + view toggle */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-sm sm:col-span-2 lg:col-span-2">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Search</span>
                <input
                  className={formInput}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name, contact, domain name, plan, working..."
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Status</span>
                <select className={formSelect} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="All">All statuses</option>
                  {LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Source</span>
                <select className={formSelect} value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
                  <option value="All">All sources</option>
                  {LEAD_SOURCES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">{stats.shown} shown</span>
              <div className="inline-flex rounded-xl border border-slate-200 p-0.5 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setView("list")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    view === "list"
                      ? "bg-cyan-600 text-white"
                      : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setView("board")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    view === "board"
                      ? "bg-cyan-600 text-white"
                      : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  Board
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">Loading leads…</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center">
              <p className="font-semibold text-slate-700 dark:text-slate-200">No leads match</p>
              <p className="mt-1 text-sm text-slate-500">
                {leads.length === 0 ? "Create your first lead to get started." : "Try clearing search or filters."}
              </p>
              {leads.length === 0 && (
                <button type="button" onClick={() => setShowNewModal(true)} className={`${btnPrimary} mt-4`}>
                  + New Lead
                </button>
              )}
            </div>
          ) : view === "board" ? (
            <div className="p-3">
              <LeadBoard leads={pageItems} onLeadClick={setSelectedLeadId} />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1020px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/80 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/40">
                      <th className="px-4 py-3">Name &amp; Contact</th>
                      <th className="px-4 py-3">Domain Name &amp; Domain</th>
                      <th className="px-4 py-3">Website Plan &amp; Working</th>
                      <th className="px-4 py-3">Total / Received / Due</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Added</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pageItems.map((lead) => {
                      const totalAmt = Number(lead.totalAmount ?? lead.expectedValue ?? 0);
                      const recAmt = Number(lead.receivedAmount ?? 0);
                      const dueAmt = Number(lead.dueAmount ?? Math.max(0, totalAmt - recAmt));
                      return (
                        <tr key={lead._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-950/30">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setSelectedLeadId(lead._id)}
                              className="text-left"
                            >
                              <p className="font-semibold text-slate-900 hover:text-cyan-600 dark:text-white dark:hover:text-cyan-400">
                                {lead.name}
                              </p>
                              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                                {lead.phone || "—"}
                              </p>
                              {lead.company ? (
                                <p className="text-[11px] text-slate-400">{lead.company}</p>
                              ) : null}
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              {lead.domainName || "—"}
                            </p>
                            {lead.domainStatus ? (
                              <p className="text-xs text-slate-500">{lead.domainStatus}</p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              {lead.websitePlan || "—"}
                            </p>
                            {lead.workingDetails ? (
                              <p className="text-xs text-cyan-700 dark:text-cyan-400">{lead.workingDetails}</p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-bold text-slate-900 dark:text-white">
                              Total: ₹{totalAmt.toLocaleString("en-IN")}
                            </p>
                            <p className="text-emerald-600 dark:text-emerald-400">
                              Recv: ₹{recAmt.toLocaleString("en-IN")}
                            </p>
                            <p className={dueAmt > 0 ? "font-semibold text-amber-600 dark:text-amber-400" : "text-slate-400"}>
                              Due: ₹{dueAmt.toLocaleString("en-IN")}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              className="max-w-36 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
                              value={lead.status || "New"}
                              disabled={savingStatusId === lead._id}
                              onChange={(e) => quickStatusChange(lead._id, e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {LEAD_STATUSES.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {lead.createdAt ? format(new Date(lead.createdAt), "dd MMM yyyy") : "—"}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {lead.convertedClientId ? (
                                <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                  ✓ Customer
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={savingStatusId === lead._id}
                                  onClick={() => quickConvertToCustomer(lead._id)}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                                  title="Convert lead to Customer"
                                >
                                  Make Customer
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedLeadId(lead._id)}
                                className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700"
                              >
                                Open
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                  <p className="text-xs text-slate-500">
                    Page {currentPage} of {totalPages} · {filtered.length} leads
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className={`${btnSecondary} disabled:opacity-40`}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className={`${btnSecondary} disabled:opacity-40`}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <LeadDetailPanel
        leadId={selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
        onUpdate={loadLeads}
      />

      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-lg font-bold text-slate-900 dark:text-white">
              Add Sales Lead / Client Work Details
            </h2>
            <form onSubmit={handleCreateLead} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Name *
                  </label>
                  <input
                    required
                    className={formInput}
                    placeholder="Client / Lead Name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Contact Number *
                  </label>
                  <input
                    required
                    className={formInput}
                    placeholder="Mobile / WhatsApp number"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Domain Name
                  </label>
                  <input
                    className={formInput}
                    placeholder="e.g. mycompany.com"
                    value={form.domainName}
                    onChange={(e) => setForm({ ...form, domainName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Domain
                  </label>
                  <input
                    className={formInput}
                    list="domain-options"
                    placeholder="e.g. Purchased / GoDaddy / Hostinger / Pending"
                    value={form.domainStatus}
                    onChange={(e) => setForm({ ...form, domainStatus: e.target.value })}
                  />
                  <datalist id="domain-options">
                    <option value="Purchased" />
                    <option value="Pending" />
                    <option value="Client Existing" />
                    <option value="GoDaddy" />
                    <option value="Hostinger" />
                  </datalist>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Website Plan
                  </label>
                  <input
                    className={formInput}
                    list="website-plan-options"
                    placeholder="e.g. Basic / Business / E-commerce"
                    value={form.websitePlan}
                    onChange={(e) => setForm({ ...form, websitePlan: e.target.value })}
                  />
                  <datalist id="website-plan-options">
                    <option value="Basic Website" />
                    <option value="Business Website" />
                    <option value="E-commerce Website" />
                    <option value="Custom Web App" />
                    <option value="SEO & Marketing" />
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Working
                  </label>
                  <input
                    className={formInput}
                    list="working-options"
                    placeholder="e.g. Designing / Development / Live / Pending"
                    value={form.workingDetails}
                    onChange={(e) => setForm({ ...form, workingDetails: e.target.value })}
                  />
                  <datalist id="working-options">
                    <option value="Pending" />
                    <option value="Design Started" />
                    <option value="Development In Progress" />
                    <option value="Testing" />
                    <option value="Live / Completed" />
                  </datalist>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:col-span-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Total Amount (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      className={formInput}
                      placeholder="15000"
                      value={form.totalAmount}
                      onChange={(e) => updateAmounts(e.target.value, form.receivedAmount)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      Received (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      className={formInput}
                      placeholder="5000"
                      value={form.receivedAmount}
                      onChange={(e) => updateAmounts(form.totalAmount, e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-amber-700 dark:text-amber-400">
                      Due (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      className={formInput}
                      placeholder="10000"
                      value={form.dueAmount}
                      onChange={(e) => setForm({ ...form, dueAmount: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Business / Company
                  </label>
                  <input
                    className={formInput}
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    className={formInput}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Source
                  </label>
                  <select className={formSelect} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                    {LEAD_SOURCES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Status
                  </label>
                  <select className={formSelect} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    {LEAD_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    <input
                      type="checkbox"
                      checked={form.convertToCustomer}
                      onChange={(e) => setForm({ ...form, convertToCustomer: e.target.checked })}
                      className="size-4 rounded border-slate-300 text-emerald-600"
                    />
                    Move to Customers (auto-triggered when payment &gt; ₹0 or Working is entered)
                  </label>
                  {isEmployee ? (
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Assigned: {user?.name || "You"}
                    </span>
                  ) : (
                    <select
                      className={`${formSelect} max-w-xs`}
                      value={form.assignedTo}
                      onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                    >
                      <option value="">Assign To (Unassigned / Self)</option>
                      {employees.map((e) => (
                        <option key={e.value} value={e.value}>{e.label}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Notes
                  </label>
                  <textarea
                    className={formTextarea}
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>
              </div>
              <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button type="button" onClick={() => setShowNewModal(false)} className={btnSecondary}>
                  Cancel
                </button>
                <button type="submit" className={btnPrimary}>
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{value}</p>
    </div>
  );
}
