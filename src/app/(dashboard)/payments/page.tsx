"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { useAuth } from "@/components/AuthProvider";
import { Breadcrumb } from "@/components/modules/Breadcrumb";
import { ConfirmDialog } from "@/components/modules/ConfirmDialog";
import {
  DataTable,
  PageShell,
  SearchFilterBar,
  StatusBadge,
  btnPrimary,
  btnSecondary,
  formInput,
  formSelect,
  formTextarea,
  type Column,
} from "@/components/modules/DataTable";
import { FinanceFlowGuide } from "@/components/modules/FinanceFlowGuide";
import { FormActions, FormField, FormModal } from "@/components/ui/FormUi";
import {
  fetchJsonCached,
  getCachedJson,
  invalidateCachedUrl,
  isCachedStale,
} from "@/lib/clientDataCache";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { moduleBreadcrumbs, MODULE_REGISTRY } from "@/lib/navigation";
import { PAYMENT_STATUSES, PAYMENT_TYPES } from "@/types/modules/constants";

const mod = MODULE_REGISTRY.payments;
const MODULE_CACHE_TTL_MS = 120_000;
const MODULE_STALE_MS = 15_000;
const PAYMENT_MODES = [
  "Bank Transfer",
  "UPI",
  "Cash",
  "Card",
  "Cheque",
  "Online",
  "Sales Collection",
] as const;

type Payment = {
  _id: string;
  clientId?: string;
  clientName?: string;
  projectId?: string;
  projectName?: string;
  invoiceNumber?: string;
  paymentType: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: string;
  gstPercent?: number;
  discount?: number;
  dueDate?: string;
  notes?: string;
  createdAt?: string;
};

type PaymentHistoryEntry = {
  _id: string;
  paymentId?: string;
  amount: number;
  paymentMode?: string;
  transactionRef?: string;
  paidAt?: string;
  notes?: string;
};

type CustomerSummaryResponse = {
  client: {
    _id: string;
    name: string;
    mobileNumber: string;
    email: string;
    city: string;
    state: string;
    address: string;
    status: string;
    assignedStaffName: string;
    customerNotes: string;
    companyName: string;
    domainName: string;
    domainStatus: string;
    websitePlan: string;
    working: string;
    totalAmount: number;
    receivedAmount: number;
    dueAmount: number;
  };
  projects: Array<{ _id: string; name: string; status?: string; budget?: number }>;
  domains: Array<{
    _id: string;
    domainName: string;
    registrar?: string;
    status?: string;
    expiryDate?: string;
  }>;
  payments: Payment[];
  history: PaymentHistoryEntry[];
  summary: {
    finalizedAmount: number;
    discountAmount: number;
    paidAmount: number;
    dueAmount: number;
    hasPaymentRecord: boolean;
  };
};

type ModalActionMode = "record" | "create" | "edit";

function fmtRupees(val: number | undefined | null) {
  return `₹${Number(val || 0).toLocaleString("en-IN")}`;
}

function fmtDate(val: string | undefined | null) {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function PaymentsPage() {
  const { user } = useAuth();
  const isSalesUser = user?.role === "Employee" || user?.role === "TL";

  const [clients, setClients] = useState<{ value: string; label: string }[]>([]);
  const [clientsLoaded, setClientsLoaded] = useState(false);

  // Table state
  const [items, setItems] = useState<Payment[]>([]);
  const [initialLoad, setInitialLoad] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 180);
  const [statusFilter, setStatusFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const abortRef = useRef<AbortController | null>(null);
  const isFirstLoadRef = useRef(true);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Payment | null>(null);
  const [actionMode, setActionMode] = useState<ModalActionMode>("create");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [selectedPaymentId, setSelectedPaymentId] = useState("");
  const [customerSummary, setCustomerSummary] = useState<CustomerSummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const summaryReqRef = useRef(0);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Payment | null>(null);

  // Form fields for Record Installment (existing record)
  const [recordAmount, setRecordAmount] = useState("");
  const [recordMode, setRecordMode] = useState<string>("Bank Transfer");
  const [recordRef, setRecordRef] = useState("");
  const [recordFinalTotal, setRecordFinalTotal] = useState("");
  const [recordDiscount, setRecordDiscount] = useState("0");
  const [recordDueDate, setRecordDueDate] = useState("");
  const [recordNotes, setRecordNotes] = useState("");

  // Form fields for Create / Edit full payment record
  const [projectId, setProjectId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [paymentType, setPaymentType] = useState("One Time");
  const [totalAmount, setTotalAmount] = useState("");
  const [paidAmount, setPaidAmount] = useState("0");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [gstPercent, setGstPercent] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    fetchJsonCached<{ items?: Array<{ _id: string; name: string }> }>("/api/clients?lite=1", {
      force: true,
    })
      .then((data) => {
        setClients((data.items || []).map((c) => ({ value: c._id, label: c.name })));
      })
      .catch(() => {})
      .finally(() => setClientsLoaded(true));
  }, []);

  const load = useCallback(
    async (opts?: { silent?: boolean; force?: boolean }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        search: debouncedSearch,
      });
      if (statusFilter !== "All") params.set("status", statusFilter);
      const requestUrl = `${mod.api}?${params}`;
      type ListPayload = {
        items: Payment[];
        pagination: { page: number; totalPages: number; total: number };
      };

      const cached = opts?.force
        ? undefined
        : getCachedJson<ListPayload>(requestUrl, MODULE_CACHE_TTL_MS);
      if (cached) {
        setItems(cached.items || []);
        setPagination(cached.pagination || { page: 1, totalPages: 1, total: 0 });
        setInitialLoad(false);
        isFirstLoadRef.current = false;
        if (!isCachedStale(requestUrl, MODULE_STALE_MS)) {
          setRefreshing(false);
          return;
        }
      }

      const silent = opts?.silent ?? (Boolean(cached) || !isFirstLoadRef.current);
      if (!silent) setInitialLoad(true);
      else if (!cached) setRefreshing(true);

      try {
        const data = await fetchJsonCached<ListPayload>(requestUrl, {
          ttlMs: MODULE_CACHE_TTL_MS,
          force: opts?.force || Boolean(cached),
          init: { signal: controller.signal },
        });
        if (controller.signal.aborted) return;
        setItems(data.items || []);
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        if (controller.signal.aborted) return;
        if (!cached) toast.error(err instanceof Error ? err.message : "Failed to load payments");
      } finally {
        if (!controller.signal.aborted) {
          isFirstLoadRef.current = false;
          setInitialLoad(false);
          setRefreshing(false);
        }
      }
    },
    [page, debouncedSearch, statusFilter],
  );

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    load({ silent: !isFirstLoadRef.current });
    return () => abortRef.current?.abort();
  }, [load]);

  const reload = useCallback(() => {
    invalidateCachedUrl(mod.api);
    invalidateCachedUrl("/api/clients");
    invalidateCachedUrl("/api/sales/performance");
    load({ silent: true, force: true });
  }, [load]);

  const applySelectedRecordFields = useCallback((rec: Payment | undefined) => {
    if (!rec) return;
    setSelectedPaymentId(rec._id);
    setRecordFinalTotal(String(rec.totalAmount ?? 0));
    setRecordDiscount(String(rec.discount ?? 0));
    setRecordDueDate(rec.dueDate ? String(rec.dueDate).slice(0, 10) : "");
    setRecordAmount(rec.dueAmount > 0 ? String(rec.dueAmount) : "");
    setRecordNotes("");
    setRecordRef("");
  }, []);

  const fetchCustomerSummary = useCallback(
    async (
      clientId: string,
      opts?: { preferMode?: ModalActionMode; preferPaymentId?: string },
    ) => {
      if (!clientId) {
        setCustomerSummary(null);
        return;
      }
      const reqId = ++summaryReqRef.current;
      setSummaryLoading(true);
      try {
        const res = await fetch(
          `/api/payments/customer-summary?clientId=${encodeURIComponent(clientId)}`,
          { cache: "no-store" },
        );
        const data = (await res.json()) as CustomerSummaryResponse & { error?: string };
        if (reqId !== summaryReqRef.current) return;
        if (!res.ok) {
          toast.error(data.error || "Could not load customer details");
          setCustomerSummary(null);
          return;
        }
        setCustomerSummary(data);

        // Auto-link project for Create mode
        const primaryProject = data.projects[0];
        if (primaryProject) {
          setProjectId(primaryProject._id);
          setProjectName(primaryProject.name);
        } else {
          setProjectId("");
          setProjectName(isSalesUser ? "Direct Sale (No Project)" : "");
        }

        if (opts?.preferMode === "edit") {
          setActionMode("edit");
          return;
        }

        if (data.payments.length > 0 && opts?.preferMode !== "create") {
          const target =
            (opts?.preferPaymentId
              ? data.payments.find((p) => p._id === opts.preferPaymentId)
              : undefined) ||
            data.payments.find((p) => p.dueAmount > 0) ||
            data.payments[0];
          setActionMode("record");
          applySelectedRecordFields(target);
        } else {
          setActionMode("create");
          setSelectedPaymentId("");
          if (!editingRow) {
            const clientTotal = Number(data.client.totalAmount || 0);
            const clientPaid = Number(data.client.receivedAmount || 0);
            setTotalAmount(clientTotal > 0 ? String(clientTotal) : "");
            setPaidAmount(clientPaid > 0 ? String(clientPaid) : "0");
            const descParts = [
              data.client.websitePlan ? `Plan: ${data.client.websitePlan}` : "",
              data.client.domainName ? `Domain: ${data.client.domainName}` : "",
              data.client.working ? `Working: ${data.client.working}` : "",
            ].filter(Boolean);
            setNotes(descParts.join(" | "));
          }
        }
      } catch {
        if (reqId === summaryReqRef.current) {
          toast.error("Failed to fetch customer summary");
        }
      } finally {
        if (reqId === summaryReqRef.current) {
          setSummaryLoading(false);
        }
      }
    },
    [applySelectedRecordFields, editingRow, isSalesUser],
  );

  const resetFormState = () => {
    setEditingRow(null);
    setSelectedClientId("");
    setSelectedPaymentId("");
    setCustomerSummary(null);
    setActionMode("create");
    setRecordAmount("");
    setRecordMode("Bank Transfer");
    setRecordRef("");
    setRecordFinalTotal("");
    setRecordDiscount("0");
    setRecordDueDate("");
    setRecordNotes("");
    setProjectId("");
    setProjectName("");
    setPaymentType("One Time");
    setTotalAmount("");
    setPaidAmount("0");
    setInvoiceNumber("");
    setGstPercent("0");
    setDiscount("0");
    setDueDate("");
    setNotes("");
  };

  const openAddModal = () => {
    resetFormState();
    setModalOpen(true);
  };

  const openRecordForRow = (row: Payment) => {
    resetFormState();
    const cid = String(row.clientId || "");
    setSelectedClientId(cid);
    setActionMode("record");
    setModalOpen(true);
    if (cid) {
      fetchCustomerSummary(cid, { preferMode: "record", preferPaymentId: row._id });
    }
  };

  const openEditModal = (row: Payment) => {
    resetFormState();
    setEditingRow(row);
    setActionMode("edit");
    const cid = String(row.clientId || "");
    setSelectedClientId(cid);
    setProjectId(String(row.projectId || ""));
    setProjectName(row.projectName || "");
    setPaymentType(row.paymentType || "One Time");
    setTotalAmount(String(row.totalAmount ?? ""));
    setPaidAmount(String(row.paidAmount ?? "0"));
    setInvoiceNumber(row.invoiceNumber || "");
    setGstPercent(String(row.gstPercent ?? "0"));
    setDiscount(String(row.discount ?? "0"));
    setDueDate(row.dueDate ? String(row.dueDate).slice(0, 10) : "");
    setNotes(row.notes || "");
    setModalOpen(true);
    if (cid) {
      fetchCustomerSummary(cid, { preferMode: "edit", preferPaymentId: row._id });
    }
  };

  const handleCustomerChange = (cid: string) => {
    setSelectedClientId(cid);
    setSelectedPaymentId("");
    setTotalAmount("");
    setPaidAmount("0");
    setNotes("");
    if (!cid) {
      setCustomerSummary(null);
      setActionMode("create");
      return;
    }
    fetchCustomerSummary(cid);
  };

  const activeRecord = useMemo(() => {
    if (!customerSummary?.payments.length) return undefined;
    return (
      customerSummary.payments.find((p) => p._id === selectedPaymentId) ||
      customerSummary.payments[0]
    );
  }, [customerSummary, selectedPaymentId]);

  const createDuePreview = useMemo(() => {
    const t = Number(totalAmount || 0);
    const p = Number(paidAmount || 0);
    const d = Number(discount || 0);
    return Math.max(0, t - d - p);
  }, [totalAmount, paidAmount, discount]);

  const recordAfterPreview = useMemo(() => {
    if (!activeRecord) return { total: 0, paid: 0, due: 0 };
    const t = Number(recordFinalTotal || activeRecord.totalAmount || 0);
    const d = Number(recordDiscount || 0);
    const add = Number(recordAmount || 0);
    const nextPaid = Number(activeRecord.paidAmount || 0) + (Number.isFinite(add) && add > 0 ? add : 0);
    const nextDue = Math.max(0, t - d - nextPaid);
    return { total: t, paid: nextPaid, due: nextDue };
  }, [activeRecord, recordFinalTotal, recordDiscount, recordAmount]);

  const handleSubmit = async () => {
    if (!selectedClientId) {
      toast.error("Please select a customer first");
      return;
    }

    setSaving(true);
    try {
      if (actionMode === "record" && activeRecord) {
        const addVal = recordAmount.trim() === "" ? 0 : Number(recordAmount);
        if (recordAmount.trim() !== "" && (!Number.isFinite(addVal) || addVal < 0)) {
          toast.error("Enter a valid payment amount");
          setSaving(false);
          return;
        }

        const nextTotal = Number(recordFinalTotal || 0);
        const nextDiscount = Number(recordDiscount || 0);
        if (!Number.isFinite(nextTotal) || nextTotal < 0) {
          toast.error("Enter a valid finalized amount");
          setSaving(false);
          return;
        }

        const existingDueDate = activeRecord.dueDate
          ? String(activeRecord.dueDate).slice(0, 10)
          : "";
        const metadataChanged =
          nextTotal !== Number(activeRecord.totalAmount || 0) ||
          nextDiscount !== Number(activeRecord.discount || 0) ||
          recordDueDate !== existingDueDate;

        if (!metadataChanged && addVal <= 0) {
          toast.error("Enter the payment amount received now or update the finalized total");
          setSaving(false);
          return;
        }

        if (metadataChanged) {
          const patchRes = await fetch(`${mod.api}/${activeRecord._id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              totalAmount: nextTotal,
              discount: nextDiscount,
              dueDate: recordDueDate || null,
            }),
          });
          const patchData = await patchRes.json();
          if (!patchRes.ok) {
            throw new Error(patchData.error || "Failed to update payment total");
          }
        }

        if (addVal > 0) {
          const putRes = await fetch(`${mod.api}?id=${encodeURIComponent(activeRecord._id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              amount: addVal,
              paymentMode: recordMode,
              transactionRef: recordRef.trim() || undefined,
              notes:
                recordNotes.trim() ||
                (isSalesUser ? "Received by sales" : "Recorded from customer payments"),
            }),
          });
          const putData = await putRes.json();
          if (!putRes.ok) {
            throw new Error(putData.error || "Failed to record payment");
          }
        }

        toast.success(
          addVal > 0
            ? `Added payment of ${fmtRupees(addVal)}`
            : "Finalized payment details updated",
        );
        setModalOpen(false);
        reload();
        return;
      }

      // Create or Edit full payment record
      const totalVal = Number(totalAmount);
      if (totalAmount.trim() === "" || !Number.isFinite(totalVal) || totalVal < 0) {
        toast.error("Finalized Total Amount is required");
        setSaving(false);
        return;
      }

      const payload: Record<string, unknown> = {
        clientId: selectedClientId,
        paymentType,
        totalAmount: totalVal,
        paidAmount: paidAmount.trim() === "" ? 0 : Number(paidAmount),
        gstPercent: gstPercent.trim() === "" ? 0 : Number(gstPercent),
        discount: discount.trim() === "" ? 0 : Number(discount),
        invoiceNumber: invoiceNumber.trim(),
        dueDate: dueDate || null,
        notes: notes.trim(),
      };
      if (projectId && projectName !== "Direct Sale (No Project)") {
        payload.projectId = projectId;
      }

      const isEdit = actionMode === "edit" && editingRow;
      const res = await fetch(isEdit ? `${mod.api}/${editingRow._id}` : mod.api, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");

      toast.success(isEdit ? "Payment record updated" : "Customer payment created");
      setModalOpen(false);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save payment");
    } finally {
      setSaving(false);
    }
  };

  const removeRow = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget._id;
    const prevItems = items;
    setItems((curr) => curr.filter((r) => r._id !== targetId));
    setDeleteTarget(null);
    try {
      const res = await fetch(`${mod.api}/${targetId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      toast.success("Payment record deleted");
      reload();
    } catch {
      setItems(prevItems);
      toast.error("Failed to delete payment record");
    }
  };

  const columns: Column<Payment>[] = [
    { key: "clientName", label: "Customer", render: (r) => r.clientName || "—" },
    { key: "projectName", label: "Project", render: (r) => r.projectName || "Direct Sale" },
    { key: "totalAmount", label: "Finalized Total", render: (r) => fmtRupees(r.totalAmount) },
    { key: "paidAmount", label: "Received", render: (r) => fmtRupees(r.paidAmount) },
    {
      key: "dueAmount",
      label: "Remaining Due",
      render: (r) => (
        <span className={r.dueAmount > 0 ? "font-semibold text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}>
          {fmtRupees(r.dueAmount)}
        </span>
      ),
    },
    { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
  ];

  const modalTitle =
    actionMode === "edit" && editingRow
      ? `Edit Payment — ${editingRow.clientName || "Customer"}`
      : actionMode === "record" && customerSummary
        ? `Customer Payment — ${customerSummary.client.name}`
        : `Add ${mod.title}`;

  return (
    <PageShell
      title={mod.title}
      subtitle={
        isSalesUser
          ? "Select a customer to inspect full deal details, paid balance, remaining due, and add payments"
          : "Record finalized customer amounts, track installments received, and manage remaining balances"
      }
      breadcrumbs={<Breadcrumb items={moduleBreadcrumbs(mod.route)} />}
      action={
        <button type="button" onClick={openAddModal} className={btnPrimary}>
          + Add New
        </button>
      }
      headerExtra={
        isSalesUser ? (
          clientsLoaded && clients.length === 0 ? (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <span>
                Add at least one <strong>Customer</strong> first (or convert a Sales Lead to Customer) to record payments here.
              </span>
              <Link
                href="/clients"
                className="rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-500"
              >
                + Go to Customers
              </Link>
            </div>
          ) : undefined
        ) : (
          <FinanceFlowGuide page="payments" />
        )
      }
    >
      <SearchFilterBar
        search={search}
        onSearchChange={setSearch}
        status={statusFilter}
        onStatusChange={setStatusFilter}
        statusOptions={[
          { value: "All", label: "All" },
          ...PAYMENT_STATUSES.map((s) => ({ value: s, label: s })),
        ]}
        onRefresh={reload}
        refreshing={refreshing}
      />

      <DataTable
        columns={columns}
        data={items}
        loading={initialLoad}
        rowKey={(r) => r._id}
        pagination={{
          page: pagination.page,
          totalPages: pagination.totalPages,
          total: pagination.total,
          onPageChange: setPage,
        }}
        actions={(row) => (
          <div className="flex flex-wrap gap-2">
            {row.dueAmount > 0 && (
              <button
                type="button"
                onClick={() => openRecordForRow(row)}
                className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Add Payment
              </button>
            )}
            <button type="button" onClick={() => openEditModal(row)} className={btnSecondary}>
              Edit
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(row)}
              className="rounded-xl border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-950/30"
            >
              Delete
            </button>
            {!isSalesUser && (
              <Link
                href="/payment-ledger"
                className="rounded-xl border border-cyan-300 px-3 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:border-cyan-700 dark:text-cyan-300"
              >
                Summary
              </Link>
            )}
          </div>
        )}
      />

      <FormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={modalTitle}
        subtitle="Select a customer to view full deal details, paid amount, remaining balance, and record payment"
        size="xl"
        footer={
          <FormActions
            onCancel={() => setModalOpen(false)}
            onSubmit={handleSubmit}
            loading={saving || summaryLoading}
            submitLabel={
              actionMode === "record"
                ? "Save Payment"
                : actionMode === "edit"
                  ? "Update Payment"
                  : "Create Payment"
            }
          />
        }
      >
        <div className="space-y-5">
          {/* Customer Selection */}
          <FormField
            label={isSalesUser ? "Your Customer" : "Select Customer"}
            required
          >
            <select
              className={formSelect}
              value={selectedClientId}
              disabled={actionMode === "edit"}
              onChange={(e) => handleCustomerChange(e.target.value)}
            >
              <option value="">Choose a customer…</option>
              {clients.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </FormField>

          {/* Loading Indicator */}
          {summaryLoading && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              Loading customer details &amp; payment history…
            </div>
          )}

          {/* Full Customer + Payment Details Panel */}
          {!summaryLoading && customerSummary && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              {/* Customer Header & Profile */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {customerSummary.client.name}
                    </h3>
                    {customerSummary.client.status && (
                      <StatusBadge status={customerSummary.client.status} />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {[
                      customerSummary.client.mobileNumber,
                      customerSummary.client.companyName,
                      customerSummary.client.email,
                      [customerSummary.client.city, customerSummary.client.state]
                        .filter(Boolean)
                        .join(", "),
                    ]
                      .filter(Boolean)
                      .join(" • ") || "No contact info"}
                  </p>
                </div>
                {customerSummary.client.assignedStaffName && (
                  <span className="rounded-xl bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 dark:bg-slate-950 dark:text-slate-300 dark:ring-slate-700">
                    Staff: {customerSummary.client.assignedStaffName}
                  </span>
                )}
              </div>

              {/* Work / Domain / Plan Details */}
              <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                <div className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:ring-slate-800">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Domain Name
                  </span>
                  <span className="mt-0.5 block truncate font-semibold text-slate-800 dark:text-slate-200">
                    {customerSummary.client.domainName ||
                      customerSummary.domains[0]?.domainName ||
                      "—"}
                  </span>
                </div>
                <div className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:ring-slate-800">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Domain Status
                  </span>
                  <span className="mt-0.5 block truncate font-semibold text-slate-800 dark:text-slate-200">
                    {customerSummary.client.domainStatus ||
                      customerSummary.domains[0]?.registrar ||
                      "—"}
                  </span>
                </div>
                <div className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:ring-slate-800">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Website Plan
                  </span>
                  <span className="mt-0.5 block truncate font-semibold text-slate-800 dark:text-slate-200">
                    {customerSummary.client.websitePlan || "—"}
                  </span>
                </div>
                <div className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:ring-slate-800">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Working
                  </span>
                  <span className="mt-0.5 block truncate font-semibold text-slate-800 dark:text-slate-200">
                    {customerSummary.client.working || "—"}
                  </span>
                </div>
              </div>

              {customerSummary.client.customerNotes && (
                <p className="rounded-xl bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:text-slate-300 dark:ring-slate-800">
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    Notes:
                  </strong>{" "}
                  {customerSummary.client.customerNotes}
                </p>
              )}

              {/* Financial Summary Cards */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/30">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                    Finalized Deal Amount
                  </span>
                  <span className="mt-1 block text-lg font-bold text-indigo-950 dark:text-indigo-100">
                    {fmtRupees(customerSummary.summary.finalizedAmount)}
                  </span>
                  {customerSummary.summary.discountAmount > 0 && (
                    <span className="mt-0.5 block text-[11px] text-indigo-700 dark:text-indigo-300">
                      Discount: {fmtRupees(customerSummary.summary.discountAmount)}
                    </span>
                  )}
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                    Total Paid / Received
                  </span>
                  <span className="mt-1 block text-lg font-bold text-emerald-900 dark:text-emerald-100">
                    {fmtRupees(customerSummary.summary.paidAmount)}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-emerald-700 dark:text-emerald-300">
                    {customerSummary.history.length} transaction
                    {customerSummary.history.length === 1 ? "" : "s"} recorded
                  </span>
                </div>

                <div
                  className={`rounded-xl border p-3 ${
                    customerSummary.summary.dueAmount > 0
                      ? "border-amber-200 bg-amber-50/90 dark:border-amber-900/50 dark:bg-amber-950/30"
                      : "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/40 dark:bg-emerald-950/20"
                  }`}
                >
                  <span
                    className={`block text-[11px] font-semibold uppercase tracking-wide ${
                      customerSummary.summary.dueAmount > 0
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    Balance Remaining
                  </span>
                  <span
                    className={`mt-1 block text-lg font-bold ${
                      customerSummary.summary.dueAmount > 0
                        ? "text-amber-900 dark:text-amber-100"
                        : "text-emerald-900 dark:text-emerald-100"
                    }`}
                  >
                    {fmtRupees(customerSummary.summary.dueAmount)}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-slate-400">
                    {customerSummary.summary.hasPaymentRecord
                      ? customerSummary.summary.dueAmount <= 0
                        ? "Fully paid"
                        : "Pending collection"
                      : "No payment entry yet"}
                  </span>
                </div>
              </div>

              {/* Payment History */}
              {customerSummary.history.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Previous Payment History
                  </p>
                  <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {customerSummary.history.map((h) => (
                      <div
                        key={h._id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-slate-200/80 dark:bg-slate-950/70 dark:ring-slate-800"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            +{fmtRupees(h.amount)}
                          </span>
                          {h.paymentMode && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {h.paymentMode}
                            </span>
                          )}
                          {h.transactionRef && (
                            <span className="text-slate-500 dark:text-slate-400">
                              Ref: {h.transactionRef}
                            </span>
                          )}
                          {h.notes && (
                            <span className="text-slate-600 dark:text-slate-400">
                              • {h.notes}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {fmtDate(h.paidAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Mode Switcher when customer already has payment records (and not in Edit mode) */}
              {actionMode !== "edit" && customerSummary.payments.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActionMode("record");
                      const rec =
                        customerSummary.payments.find((p) => p._id === selectedPaymentId) ||
                        customerSummary.payments.find((p) => p.dueAmount > 0) ||
                        customerSummary.payments[0];
                      applySelectedRecordFields(rec);
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      actionMode === "record"
                        ? "bg-cyan-600 text-white shadow-sm"
                        : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-300 dark:ring-slate-700"
                    }`}
                  >
                    Add Payment to Existing Record
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionMode("create");
                      setTotalAmount("");
                      setPaidAmount("0");
                      setDiscount("0");
                      setInvoiceNumber("");
                      setDueDate("");
                      setNotes("");
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      actionMode === "create"
                        ? "bg-cyan-600 text-white shadow-sm"
                        : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-300 dark:ring-slate-700"
                    }`}
                  >
                    + Create Separate Payment Record
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Action Form Section: Record Payment on Existing Record */}
          {selectedClientId && !summaryLoading && actionMode === "record" && activeRecord && (
            <div className="space-y-4 rounded-2xl border border-cyan-200/80 bg-cyan-50/30 p-4 dark:border-cyan-900/50 dark:bg-cyan-950/15">
              {customerSummary && customerSummary.payments.length > 1 && (
                <FormField label="Select Payment Record">
                  <select
                    className={formSelect}
                    value={activeRecord._id}
                    onChange={(e) => {
                      const found = customerSummary.payments.find(
                        (p) => p._id === e.target.value,
                      );
                      applySelectedRecordFields(found);
                    }}
                  >
                    {customerSummary.payments.map((p, idx) => (
                      <option key={p._id} value={p._id}>
                        Record #{idx + 1}: Final {fmtRupees(p.totalAmount)} | Paid{" "}
                        {fmtRupees(p.paidAmount)} | Due {fmtRupees(p.dueAmount)} ({p.status})
                      </option>
                    ))}
                  </select>
                </FormField>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  label="Add Payment Received Now (₹)"
                  hint={
                    activeRecord.dueAmount > 0
                      ? `Remaining balance: ${fmtRupees(activeRecord.dueAmount)}`
                      : "This payment record is settled; you can still record extra or adjust finalized total."
                  }
                >
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Enter amount received now"
                    className={formInput}
                    value={recordAmount}
                    onChange={(e) => setRecordAmount(e.target.value)}
                  />
                  {activeRecord.dueAmount > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRecordAmount(String(activeRecord.dueAmount))}
                        className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300"
                      >
                        Full Remaining ({fmtRupees(activeRecord.dueAmount)})
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRecordAmount(String(Math.round(activeRecord.dueAmount / 2)))
                        }
                        className="rounded-lg bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300"
                      >
                        Half ({fmtRupees(Math.round(activeRecord.dueAmount / 2))})
                      </button>
                    </div>
                  )}
                </FormField>

                <FormField label="Payment Mode">
                  <select
                    className={formSelect}
                    value={recordMode}
                    onChange={(e) => setRecordMode(e.target.value)}
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Finalized Deal Total (₹)">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={formInput}
                    value={recordFinalTotal}
                    onChange={(e) => setRecordFinalTotal(e.target.value)}
                  />
                </FormField>

                <FormField label="Discount (₹)">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={formInput}
                    value={recordDiscount}
                    onChange={(e) => setRecordDiscount(e.target.value)}
                  />
                </FormField>

                <FormField label="Transaction Ref / UTR">
                  <input
                    type="text"
                    placeholder="UTR / Cheque / Receipt No."
                    className={formInput}
                    value={recordRef}
                    onChange={(e) => setRecordRef(e.target.value)}
                  />
                </FormField>

                <FormField label="Due Date">
                  <input
                    type="date"
                    className={formInput}
                    value={recordDueDate}
                    onChange={(e) => setRecordDueDate(e.target.value)}
                  />
                </FormField>

                <FormField label="Notes" className="sm:col-span-2">
                  <textarea
                    rows={2}
                    placeholder="Payment notes or remarks…"
                    className={formTextarea}
                    value={recordNotes}
                    onChange={(e) => setRecordNotes(e.target.value)}
                  />
                </FormField>
              </div>

              {/* After-save Preview */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-xs ring-1 ring-cyan-200 dark:bg-slate-950 dark:ring-cyan-900/50">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  After Saving:
                </span>
                <div className="flex flex-wrap gap-4">
                  <span>
                    Final Total:{" "}
                    <strong className="text-slate-900 dark:text-white">
                      {fmtRupees(recordAfterPreview.total)}
                    </strong>
                  </span>
                  <span>
                    Total Paid:{" "}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {fmtRupees(recordAfterPreview.paid)}
                    </strong>
                  </span>
                  <span>
                    New Balance Due:{" "}
                    <strong
                      className={
                        recordAfterPreview.due > 0
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }
                    >
                      {fmtRupees(recordAfterPreview.due)}
                    </strong>
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Action Form Section: Create New or Edit Full Record */}
          {selectedClientId &&
            !summaryLoading &&
            (actionMode === "create" || actionMode === "edit") && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {!isSalesUser && (
                    <FormField label="Project (auto)">
                      <input
                        type="text"
                        readOnly
                        className={`${formInput} cursor-not-allowed bg-slate-50 dark:bg-slate-900/50`}
                        value={projectName || "Direct Sale"}
                      />
                    </FormField>
                  )}

                  <FormField label="Payment Type">
                    <select
                      className={formSelect}
                      value={paymentType}
                      onChange={(e) => setPaymentType(e.target.value)}
                    >
                      {PAYMENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField label="Finalized Total Amount (₹)" required>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Enter finalized amount"
                      className={formInput}
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                    />
                  </FormField>

                  <FormField label="Received Amount (₹)">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className={formInput}
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                    />
                  </FormField>

                  <FormField label="Discount (₹)">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className={formInput}
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                    />
                  </FormField>

                  <FormField label="GST %">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className={formInput}
                      value={gstPercent}
                      onChange={(e) => setGstPercent(e.target.value)}
                    />
                  </FormField>

                  <FormField label="Invoice / Bill No.">
                    <input
                      type="text"
                      className={formInput}
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                    />
                  </FormField>

                  <FormField label="Due Date">
                    <input
                      type="date"
                      className={formInput}
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                  </FormField>

                  <FormField label="Notes / Payment Mode / Ref" className="sm:col-span-2">
                    <textarea
                      rows={3}
                      className={formTextarea}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100/80 px-3.5 py-2.5 text-xs dark:bg-slate-900">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Calculated Balance Remaining:
                  </span>
                  <strong
                    className={
                      createDuePreview > 0
                        ? "text-sm text-amber-600 dark:text-amber-400"
                        : "text-sm text-emerald-600 dark:text-emerald-400"
                    }
                  >
                    {fmtRupees(createDuePreview)}
                  </strong>
                </div>
              </div>
            )}
        </div>
      </FormModal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Are you sure you want to delete?"
        message="This will soft-delete the payment record."
        danger
        confirmLabel="Delete"
        onConfirm={removeRow}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageShell>
  );
}
