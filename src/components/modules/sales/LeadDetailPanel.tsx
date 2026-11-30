"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { format } from "date-fns";
import { fetchJsonCached, invalidateCachedUrl } from "@/lib/clientDataCache";
import { LEAD_STATUSES } from "@/types/modules/constants";
import { formInput, formSelect, formTextarea, btnPrimary, btnSecondary } from "@/components/modules/DataTable";

export function LeadDetailPanel({
  leadId,
  onClose,
  onUpdate,
}: {
  leadId: string | null;
  onClose: () => void;
  onUpdate: () => void;
}) {
  const [data, setData] = useState<{ item: any; followUps: any[] } | null>(null);
  const [loading, setLoading] = useState(false);

  // Quick edit mode for Domain, Plan, Working & Amounts
  const [editingDetails, setEditingDetails] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    phone: "",
    domainName: "",
    domainStatus: "",
    websitePlan: "",
    workingDetails: "",
    totalAmount: "",
    receivedAmount: "",
    dueAmount: "",
  });

  // Follow-up Form State
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const [nextDate, setNextDate] = useState("");
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  useEffect(() => {
    if (!leadId) {
      setData(null);
      setEditingDetails(false);
      return;
    }
    setLoading(true);
    setEditingDetails(false);
    fetchJsonCached<{ item: any; followUps: any[] }>(`/api/sales/leads/${leadId}`, { force: true })
      .then((res) => {
        setData(res);
        setStatus(res.item.status);
        const total = Number(res.item.totalAmount ?? res.item.expectedValue ?? 0);
        const recv = Number(res.item.receivedAmount ?? 0);
        const due = Number(res.item.dueAmount ?? Math.max(0, total - recv));
        setEditForm({
          name: res.item.name || "",
          phone: res.item.phone || "",
          domainName: res.item.domainName || "",
          domainStatus: res.item.domainStatus || "",
          websitePlan: res.item.websitePlan || "",
          workingDetails: res.item.workingDetails || "",
          totalAmount: total ? String(total) : "",
          receivedAmount: recv ? String(recv) : "",
          dueAmount: total || recv ? String(due) : "",
        });
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [leadId]);

  if (!leadId) return null;

  async function handleSaveDetails() {
    if (!editForm.name.trim() || !editForm.phone.trim()) {
      return toast.error("Name and Contact number are required");
    }
    setSavingDetails(true);
    try {
      const totalAmt = editForm.totalAmount ? Number(editForm.totalAmount) : 0;
      const receivedAmt = editForm.receivedAmount ? Number(editForm.receivedAmount) : 0;
      const dueAmt = editForm.dueAmount ? Number(editForm.dueAmount) : Math.max(0, totalAmt - receivedAmt);

      const res = await fetch(`/api/sales/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name,
          phone: editForm.phone,
          domainName: editForm.domainName,
          domainStatus: editForm.domainStatus,
          websitePlan: editForm.websitePlan,
          workingDetails: editForm.workingDetails,
          totalAmount: totalAmt,
          expectedValue: totalAmt,
          receivedAmount: receivedAmt,
          dueAmount: dueAmt,
        }),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || "Failed to save details");
      setEditingDetails(false);
      invalidateCachedUrl(`/api/sales/leads/${leadId}`);
      invalidateCachedUrl("/api/sales/leads");
      invalidateCachedUrl("/api/clients");
      invalidateCachedUrl("/api/payments");
      invalidateCachedUrl("/api/sales/performance");
      const movedToCustomer = Boolean(
        resData.convertedNow || resData.client || resData.item?.convertedClientId,
      );
      if (movedToCustomer) {
        toast.success("Moved to Customers & removed from Sales Leads!");
        onUpdate();
        onClose();
        return;
      }
      toast.success("Details updated!");
      if (resData.item) {
        setData((prev) => (prev ? { ...prev, item: resData.item } : prev));
      }
      onUpdate();
    } catch (err: any) {
      toast.error(err.message || "Update failed");
    } finally {
      setSavingDetails(false);
    }
  }

  async function handleLogCall() {
    if (!note) return toast.error("Please add a note for the call");

    try {
      const res = await fetch(`/api/sales/leads/${leadId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          note,
          status,
          nextFollowUpDate: nextDate || undefined,
        }),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || "Failed to log call");

      toast.success("Call logged successfully!");
      setNote("");
      setNextDate("");

      invalidateCachedUrl(`/api/sales/leads/${leadId}`);
      invalidateCachedUrl("/api/sales/leads");
      invalidateCachedUrl("/api/clients");
      invalidateCachedUrl("/api/payments");
      invalidateCachedUrl("/api/sales/performance");
      if (resData.convertedNow || resData.item?.convertedClientId) {
        toast.success("Moved to Customers & removed from Sales Leads!");
        onUpdate();
        onClose();
        return;
      }
      const updated = await fetchJsonCached<{ item: any; followUps: any[] }>(`/api/sales/leads/${leadId}`, {
        force: true,
      });
      setData(updated);
      onUpdate();
    } catch (err: any) {
      toast.error(err.message);
    }
  }

  async function handleConvert() {
    if (!confirm("Convert this lead to Customer?")) return;
    try {
      const res = await fetch(`/api/sales/leads/${leadId}?action=convert`, { method: "PUT" });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || "Conversion failed");
      toast.success("Moved to Customers & removed from Sales Leads!");
      invalidateCachedUrl(`/api/sales/leads/${leadId}`);
      invalidateCachedUrl("/api/sales/leads");
      invalidateCachedUrl("/api/clients");
      invalidateCachedUrl("/api/payments");
      invalidateCachedUrl("/api/sales/performance");
      onUpdate();
      onClose();
    } catch (err: any) {
      toast.error(err.message);
    }
  }

  const totalDisplay = Number(data?.item?.totalAmount ?? data?.item?.expectedValue ?? 0);
  const receivedDisplay = Number(data?.item?.receivedAmount ?? 0);
  const dueDisplay = Number(data?.item?.dueAmount ?? Math.max(0, totalDisplay - receivedDisplay));

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl transition-transform duration-300 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Lead &amp; Project Details</h2>
          <div className="flex items-center gap-2">
            {data && !editingDetails ? (
              <button
                type="button"
                onClick={() => setEditingDetails(true)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
              >
                Edit Info
              </button>
            ) : null}
            <button
              onClick={onClose}
              className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              ✕
            </button>
          </div>
        </div>

        {loading || !data ? (
          <div className="flex h-full items-center justify-center p-8 text-center text-slate-500">
            Loading lead information...
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            <div className="border-b border-slate-100 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950/50">
              {editingDetails ? (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500">Name *</label>
                      <input
                        className={formInput}
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500">Contact *</label>
                      <input
                        className={formInput}
                        value={editForm.phone}
                        onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500">Domain Name</label>
                      <input
                        className={formInput}
                        value={editForm.domainName}
                        onChange={(e) => setEditForm({ ...editForm, domainName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500">Domain</label>
                      <input
                        className={formInput}
                        value={editForm.domainStatus}
                        onChange={(e) => setEditForm({ ...editForm, domainStatus: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500">Website Plan</label>
                      <input
                        className={formInput}
                        value={editForm.websitePlan}
                        onChange={(e) => setEditForm({ ...editForm, websitePlan: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500">Working</label>
                      <input
                        className={formInput}
                        value={editForm.workingDetails}
                        onChange={(e) => setEditForm({ ...editForm, workingDetails: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500">Total (₹)</label>
                      <input
                        type="number"
                        className={formInput}
                        value={editForm.totalAmount}
                        onChange={(e) => {
                          const t = e.target.value;
                          const due = Math.max(0, Number(t || 0) - Number(editForm.receivedAmount || 0));
                          setEditForm({ ...editForm, totalAmount: t, dueAmount: String(due) });
                        }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500">Received (₹)</label>
                      <input
                        type="number"
                        className={formInput}
                        value={editForm.receivedAmount}
                        onChange={(e) => {
                          const r = e.target.value;
                          const due = Math.max(0, Number(editForm.totalAmount || 0) - Number(r || 0));
                          setEditForm({ ...editForm, receivedAmount: r, dueAmount: String(due) });
                        }}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500">Due (₹)</label>
                      <input
                        type="number"
                        className={formInput}
                        value={editForm.dueAmount}
                        onChange={(e) => setEditForm({ ...editForm, dueAmount: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setEditingDetails(false)} className={btnSecondary}>
                      Cancel
                    </button>
                    <button type="button" disabled={savingDetails} onClick={handleSaveDetails} className={btnPrimary}>
                      {savingDetails ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-xl font-bold text-slate-900 dark:text-white">{data.item.name}</h3>
                      <p className="text-sm font-medium text-slate-500">{data.item.company || data.item.source || "Lead"}</p>
                    </div>
                    <span className="rounded-full border border-blue-200 bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700 shadow-sm dark:border-blue-800/50 dark:bg-blue-900/30 dark:text-blue-400">
                      {data.item.status}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-white p-4 text-sm shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Contact Number</p>
                      <p className="mt-0.5 font-medium text-slate-700 dark:text-slate-300">{data.item.phone}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Domain Name</p>
                      <p className="mt-0.5 truncate font-medium text-slate-700 dark:text-slate-300">
                        {data.item.domainName || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Domain</p>
                      <p className="mt-0.5 font-medium text-slate-700 dark:text-slate-300">
                        {data.item.domainStatus || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Website Plan</p>
                      <p className="mt-0.5 font-medium text-slate-700 dark:text-slate-300">
                        {data.item.websitePlan || "—"}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Working</p>
                      <p className="mt-0.5 font-medium text-cyan-700 dark:text-cyan-400">
                        {data.item.workingDetails || "—"}
                      </p>
                    </div>
                    <div className="col-span-2 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Amount</p>
                        <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                          ₹{totalDisplay.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Received</p>
                        <p className="mt-0.5 font-bold text-emerald-600 dark:text-emerald-400">
                          ₹{receivedDisplay.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Due</p>
                        <p className="mt-0.5 font-bold text-amber-600 dark:text-amber-400">
                          ₹{dueDisplay.toLocaleString("en-IN")}
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {!data.item.convertedClientId ? (
                <div className="mt-5">
                  <button
                    onClick={handleConvert}
                    className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-500/20 transition-all hover:bg-emerald-700 active:scale-[0.98]"
                  >
                    ✓ Make Customer (Convert Now)
                  </button>
                </div>
              ) : (
                <div className="mt-5 space-y-2">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-xs font-bold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                    ✓ Customer Added in Customers List
                  </div>
                  <button
                    onClick={() => setShowPaymentModal(true)}
                    className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-500/20 transition-all hover:bg-emerald-700 active:scale-[0.98]"
                  >
                    ₹ Record Payment
                  </button>
                </div>
              )}
            </div>

            {/* Log Call Form */}
            <div className="border-b border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h4 className="mb-4 flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <svg className="h-4 w-4 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                  />
                </svg>
                Log a Call / Follow-up
              </h4>
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-500">Call Notes</label>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="What was discussed?"
                    className={formTextarea + " min-h-[100px]"}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-500">Update Status</label>
                    <select value={status} onChange={(e) => setStatus(e.target.value)} className={formSelect}>
                      {LEAD_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-500">Next Follow-up</label>
                    <input
                      type="date"
                      value={nextDate}
                      onChange={(e) => setNextDate(e.target.value)}
                      className={formInput}
                    />
                  </div>
                </div>
                <button onClick={handleLogCall} className={btnPrimary + " mt-2 w-full"}>
                  Save Call Log
                </button>
              </div>
            </div>

            {/* Timeline */}
            <div className="p-5">
              <h4 className="mb-5 flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Activity Timeline
              </h4>
              {data.followUps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center dark:border-slate-800">
                  <p className="text-sm text-slate-500">No follow-ups logged yet.</p>
                </div>
              ) : (
                <div className="space-y-5">
                  {data.followUps.map((f, i) => (
                    <div key={f._id} className="relative pl-6">
                      <div className="absolute top-2 left-[3px] h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-500 shadow-sm dark:border-slate-900" />
                      {i !== data.followUps.length - 1 && (
                        <div className="absolute top-5 left-[7px] h-[calc(100%+8px)] w-px bg-slate-200 dark:bg-slate-700" />
                      )}
                      <div className="rounded-xl border border-slate-100 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-800/50">
                        <p className="whitespace-pre-wrap text-sm leading-relaxed font-medium text-slate-700 dark:text-slate-200">
                          {f.note}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500">
                          <span>{format(new Date(f.createdAt), "MMM d, yyyy h:mm a")}</span>
                          {f.status && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                              Changed to: {f.status}
                            </span>
                          )}
                          <span>by {f.createdByName}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {showPaymentModal && data?.item?.convertedClientId && (
        <LeadPaymentModal
          clientId={data.item.convertedClientId}
          clientName={data.item.name}
          onClose={() => setShowPaymentModal(false)}
        />
      )}
    </>
  );
}

function LeadPaymentModal({
  clientId,
  clientName,
  onClose,
}: {
  clientId: string;
  clientName: string;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    totalAmount: "",
    paidAmount: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  async function submitPayment() {
    if (!form.totalAmount) return toast.error("Total Invoice amount is required");
    const totalVal = Number(form.totalAmount);
    const paidVal = form.paidAmount ? Number(form.paidAmount) : 0;
    if (!Number.isFinite(totalVal) || totalVal < 0) return toast.error("Enter a valid Total Invoice amount");
    if (!Number.isFinite(paidVal) || paidVal < 0) return toast.error("Enter a valid Collected amount");
    setSaving(true);
    try {
      const res = await fetch("/api/sales/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          totalAmount: totalVal,
          paidAmount: paidVal,
          notes: form.notes,
        }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(resData.error || "Could not record payment");
      invalidateCachedUrl("/api/payments");
      invalidateCachedUrl("/api/sales/performance");
      toast.success("Payment recorded successfully!");
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to record payment");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-100 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Record Payment</h2>
        <p className="mt-1 text-sm text-slate-500">
          For customer: <span className="font-semibold text-slate-700 dark:text-slate-300">{clientName}</span>
        </p>

        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">Total Invoice (₹)</label>
              <input
                type="number"
                className={formInput}
                value={form.totalAmount}
                onChange={(e) => setForm((p) => ({ ...p, totalAmount: e.target.value }))}
                placeholder="50000"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">Amount Collected (₹)</label>
              <input
                type="number"
                className={formInput}
                value={form.paidAmount}
                onChange={(e) => setForm((p) => ({ ...p, paidAmount: e.target.value }))}
                placeholder="10000"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Notes / Reference</label>
            <input
              type="text"
              className={formInput}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Advance payment, UPI, Cheque #, etc"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={saving} className={btnSecondary}>
            Cancel
          </button>
          <button
            type="button"
            onClick={submitPayment}
            disabled={saving}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition-all hover:bg-emerald-500 active:scale-95 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Payment"}
          </button>
        </div>
      </div>
    </div>
  );
}
