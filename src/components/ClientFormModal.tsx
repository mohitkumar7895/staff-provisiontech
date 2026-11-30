"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { useAuth } from "@/components/AuthProvider";
import { IClient, ClientStatus } from "@/types/client";
import {
  FormActions,
  FormField,
  FormModal,
  formInput,
  formSelect,
  formTextarea,
} from "@/components/ui/FormUi";
import { fetchJsonCached, invalidateCachedUrl } from "@/lib/clientDataCache";

type FormState = {
  name: string;
  mobileNumber: string;
  email: string;
  companyName: string;
  domainName: string;
  domainStatus: string;
  websitePlan: string;
  working: string;
  totalAmount: string;
  receivedAmount: string;
  dueAmount: string;
  address: string;
  city: string;
  state: string;
  status: ClientStatus;
  customerNotes: string;
  assignedStaffKey: string;
  assignedStaffId: string;
  assignedStaffName: string;
};

const emptyForm: FormState = {
  name: "",
  mobileNumber: "",
  email: "",
  companyName: "",
  domainName: "",
  domainStatus: "",
  websitePlan: "",
  working: "",
  totalAmount: "",
  receivedAmount: "",
  dueAmount: "",
  address: "",
  city: "",
  state: "",
  status: "Pending",
  customerNotes: "",
  assignedStaffKey: "",
  assignedStaffId: "",
  assignedStaffName: "",
};

type EmployeeOption = { _id: string; employeeName: string; mobileNumber?: string };

interface Props {
  isOpen: boolean;
  onClose: () => void;
  client: IClient | null;
  onSaved: (client: IClient) => void;
}

function staffKey(emp: EmployeeOption) {
  return `${emp.employeeName}|${emp.mobileNumber || ""}`;
}

export function ClientFormModal({ isOpen, onClose, client, onSaved }: Props) {
  const { user } = useAuth();
  const isEmployee = user?.role === "Employee";
  const [form, setForm] = useState<FormState>(emptyForm);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || isEmployee) return;
    fetchJsonCached<{ items?: EmployeeOption[] }>("/api/employees?lite=1&limit=200")
      .then((data) => setEmployees(data.items || []))
      .catch(() => setEmployees([]));
  }, [isEmployee, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (client) {
      const cRaw = client as unknown as Record<string, unknown>;
      const dd = (client.domainDetails || {}) as Record<string, unknown>;
      const total = Number(dd.totalAmount ?? cRaw.totalAmount ?? 0);
      const recv = Number(dd.receivedAmount ?? cRaw.receivedAmount ?? 0);
      const rawDue = dd.dueAmount ?? cRaw.dueAmount;
      const due = Number(rawDue !== undefined && rawDue !== null ? rawDue : Math.max(0, total - recv));
      const validStatuses: ClientStatus[] = [
        "Pending",
        "Work in Progress",
        "Completed (Live)",
        "Expired / Not Working",
      ];
      const safeStatus = validStatuses.includes(client.status) ? client.status : "Pending";
      setForm({
        name: client.name || "",
        mobileNumber: client.mobileNumber || "",
        email: client.email || "",
        companyName: String(dd.businessName ?? cRaw.companyName ?? ""),
        domainName: String(dd.domainName ?? cRaw.domainName ?? ""),
        domainStatus: String(dd.domainStatus ?? cRaw.domainStatus ?? ""),
        websitePlan: String(dd.websitePlan ?? cRaw.websitePlan ?? ""),
        working: String(dd.working ?? cRaw.working ?? ""),
        totalAmount: total > 0 ? String(total) : "",
        receivedAmount: recv > 0 ? String(recv) : "",
        dueAmount: total > 0 || recv > 0 ? String(due) : "",
        address: client.address || "",
        city: client.city || "",
        state: client.state || "",
        status: safeStatus,
        customerNotes: client.customerNotes || "",
        assignedStaffKey: "",
        assignedStaffId: isEmployee ? user?.id || "" : client.assignedStaffId || "",
        assignedStaffName: isEmployee ? user?.name || "" : client.assignedStaffName || "",
      });
    } else {
      setForm({
        ...emptyForm,
        assignedStaffId: isEmployee ? user?.id || "" : "",
        assignedStaffName: isEmployee ? user?.name || "" : "",
      });
    }
    setError(null);
  }, [client, isEmployee, isOpen, user?.id, user?.name]);

  useEffect(() => {
    if (!isOpen || !client || employees.length === 0) return;
    const emp =
      employees.find((e) => e._id === client.assignedStaffId) ??
      employees.find((e) => e.employeeName === client.assignedStaffName);
    if (emp) {
      setForm((prev) => ({
        ...prev,
        assignedStaffKey: staffKey(emp),
        assignedStaffId: emp._id,
        assignedStaffName: emp.employeeName,
      }));
    }
  }, [client, isOpen, employees]);

  const update = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const updateAmounts = (nextTotal: string, nextReceived: string) => {
    const t = Number(nextTotal || 0);
    const r = Number(nextReceived || 0);
    const computedDue = Number.isFinite(t) && Number.isFinite(r) ? Math.max(0, t - r) : 0;
    setForm((prev) => ({
      ...prev,
      totalAmount: nextTotal,
      receivedAmount: nextReceived,
      dueAmount: nextTotal || nextReceived ? String(computedDue) : "",
    }));
  };

  const selectStaff = (key: string) => {
    if (!key) {
      setForm((prev) => ({
        ...prev,
        assignedStaffKey: "",
        assignedStaffId: "",
        assignedStaffName: "",
      }));
      return;
    }
    const emp = employees.find((e) => staffKey(e) === key);
    setForm((prev) => ({
      ...prev,
      assignedStaffKey: key,
      assignedStaffId: emp?._id || "",
      assignedStaffName: emp?.employeeName || "",
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      const msg = "Name is required";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (!form.mobileNumber.trim()) {
      const msg = "Contact number is required";
      setError(msg);
      toast.error(msg);
      return;
    }
    setLoading(true);
    setError(null);

    const totalNum = form.totalAmount ? Number(form.totalAmount) : 0;
    const recNum = form.receivedAmount ? Number(form.receivedAmount) : 0;
    const dueNum = form.dueAmount ? Number(form.dueAmount) : Math.max(0, totalNum - recNum);

    const payload = {
      name: form.name.trim(),
      mobileNumber: form.mobileNumber.trim(),
      email: form.email.trim(),
      companyName: form.companyName.trim(),
      domainName: form.domainName.trim(),
      domainStatus: form.domainStatus.trim(),
      websitePlan: form.websitePlan.trim(),
      working: form.working.trim(),
      totalAmount: totalNum,
      receivedAmount: recNum,
      dueAmount: dueNum,
      address: form.address.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      status: form.status,
      customerNotes: form.customerNotes.trim(),
      assignedStaffId: isEmployee ? user?.id || "" : form.assignedStaffId || "",
      assignedStaffName: isEmployee ? user?.name || "" : form.assignedStaffName || "",
    };

    try {
      const url = client ? `/api/clients/${client._id}` : "/api/clients";
      const res = await fetch(url, {
        method: client ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      invalidateCachedUrl("/api/clients");
      invalidateCachedUrl("/api/payments");
      invalidateCachedUrl("/api/sales/performance");
      toast.success(client ? "Customer updated" : "Customer added");
      onSaved(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Save failed";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <FormModal
      open={isOpen}
      onClose={onClose}
      title={client ? "Edit Customer" : "Add Customer"}
      subtitle="Client details, domain, website plan, working progress, and payment summary."
      size="lg"
      footer={
        <FormActions
          onCancel={onClose}
          onSubmit={() => handleSubmit({ preventDefault: () => {} } as React.FormEvent)}
          loading={loading}
          submitLabel={client ? "Update" : "Save"}
        />
      }
    >
      {error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label="Name" required>
          <input
            className={formInput}
            placeholder="Client / Customer Name"
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            required
          />
        </FormField>
        <FormField label="Contact Number" required>
          <input
            className={formInput}
            placeholder="Mobile / WhatsApp number"
            value={form.mobileNumber}
            onChange={(e) => update("mobileNumber", e.target.value)}
            required
          />
        </FormField>

        <FormField label="Domain Name">
          <input
            className={formInput}
            placeholder="e.g. mybusiness.com"
            value={form.domainName}
            onChange={(e) => update("domainName", e.target.value)}
          />
        </FormField>
        <FormField label="Domain">
          <input
            className={formInput}
            list="customer-domain-options"
            placeholder="e.g. Purchased / GoDaddy / Hostinger / Pending"
            value={form.domainStatus}
            onChange={(e) => update("domainStatus", e.target.value)}
          />
          <datalist id="customer-domain-options">
            <option value="Purchased" />
            <option value="Pending" />
            <option value="Client Existing" />
            <option value="GoDaddy" />
            <option value="Hostinger" />
          </datalist>
        </FormField>

        <FormField label="Website Plan">
          <input
            className={formInput}
            list="customer-website-plan-options"
            placeholder="e.g. Basic Website / Business / E-commerce"
            value={form.websitePlan}
            onChange={(e) => update("websitePlan", e.target.value)}
          />
          <datalist id="customer-website-plan-options">
            <option value="Basic Website" />
            <option value="Business Website" />
            <option value="E-commerce Website" />
            <option value="Custom Web App" />
            <option value="SEO & Marketing" />
          </datalist>
        </FormField>
        <FormField label="Working">
          <input
            className={formInput}
            list="customer-working-options"
            placeholder="e.g. Pending / Design Started / Live"
            value={form.working}
            onChange={(e) => update("working", e.target.value)}
          />
          <datalist id="customer-working-options">
            <option value="Pending" />
            <option value="Design Started" />
            <option value="Development In Progress" />
            <option value="Testing" />
            <option value="Live / Completed" />
          </datalist>
        </FormField>

        <div className="grid grid-cols-3 gap-2.5 sm:col-span-2">
          <FormField label="Total Amount (₹)">
            <input
              type="number"
              min="0"
              className={formInput}
              placeholder="15000"
              value={form.totalAmount}
              onChange={(e) => updateAmounts(e.target.value, form.receivedAmount)}
            />
          </FormField>
          <FormField label="Received (₹)">
            <input
              type="number"
              min="0"
              className={formInput}
              placeholder="5000"
              value={form.receivedAmount}
              onChange={(e) => updateAmounts(form.totalAmount, e.target.value)}
            />
          </FormField>
          <FormField label="Due (₹)">
            <input
              type="number"
              min="0"
              className={formInput}
              placeholder="10000"
              value={form.dueAmount}
              onChange={(e) => update("dueAmount", e.target.value)}
            />
          </FormField>
        </div>

        <FormField label="Company / Business Name">
          <input className={formInput} value={form.companyName} onChange={(e) => update("companyName", e.target.value)} />
        </FormField>
        <FormField label="Email">
          <input type="email" className={formInput} value={form.email} onChange={(e) => update("email", e.target.value)} />
        </FormField>

        <FormField label="City">
          <input className={formInput} value={form.city} onChange={(e) => update("city", e.target.value)} />
        </FormField>
        <FormField label="State">
          <input className={formInput} value={form.state} onChange={(e) => update("state", e.target.value)} />
        </FormField>
        <FormField label="Address" className="sm:col-span-2">
          <input className={formInput} value={form.address} onChange={(e) => update("address", e.target.value)} />
        </FormField>

        <FormField label="Status">
          <select className={formSelect} value={form.status} onChange={(e) => update("status", e.target.value)}>
            <option value="Pending">Pending</option>
            <option value="Work in Progress">Work in Progress</option>
            <option value="Completed (Live)">Completed (Live)</option>
            <option value="Expired / Not Working">Expired / Not Working</option>
          </select>
        </FormField>
        <FormField label="Assigned Staff" hint={isEmployee ? "Automatically assigned to you" : "Which staff member will manage this customer"}>
          {isEmployee ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              {user?.name || "Your Account"} (Self)
            </div>
          ) : (
            <>
              <select
                className={formSelect}
                value={form.assignedStaffKey}
                onChange={(e) => selectStaff(e.target.value)}
              >
                <option value="">Not Assigned</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={staffKey(emp)}>
                    {emp.employeeName}
                  </option>
                ))}
              </select>
              {form.assignedStaffName ? (
                <p className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
                  Will be assigned under {form.assignedStaffName}
                </p>
              ) : null}
            </>
          )}
        </FormField>
        <FormField label="Notes" className="sm:col-span-2">
          <textarea
            className={formTextarea}
            rows={2}
            value={form.customerNotes}
            onChange={(e) => update("customerNotes", e.target.value)}
            placeholder="Follow-up, requirements, payment notes..."
          />
        </FormField>
      </div>

      {!isEmployee ? (
        <p className="mt-4 text-xs text-slate-500">
          For domain and hosting records, use the{" "}
          <Link href="/domains" className="font-semibold text-cyan-600 hover:underline">
            Domains
          </Link>{" "}
          or{" "}
          <Link href="/projects" className="font-semibold text-cyan-600 hover:underline">
            Projects
          </Link>{" "}
          module.
        </p>
      ) : null}
    </FormModal>
  );
}
