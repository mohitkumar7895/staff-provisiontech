"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  Copy,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Share2,
  Shield,
  Smartphone,
  Trash2,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import type { AdminChatProfile } from "@/lib/chat";
import { btnPrimary, btnSecondary, formInput, formSelect } from "@/components/ui/FormUi";

type Props = {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
};

type StatusFilter = "all" | "installed" | "joined" | "pending";

export function AdminChatControlModal({ open, onClose, onChanged }: Props) {
  const [profiles, setProfiles] = useState<AdminChatProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [displayName, setDisplayName] = useState("");
  const [chatCode, setChatCode] = useState("");
  const [role, setRole] = useState<"Employee" | "TL" | "HR" | "Admin">("Employee");
  const [department, setDepartment] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [chatOnly, setChatOnly] = useState(true);
  const [latestCreated, setLatestCreated] = useState<AdminChatProfile | null>(null);

  const loadProfiles = useCallback(async (sync = false) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/chat/admin${sync ? "?sync=1" : ""}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load chat accounts");
      setProfiles(data.profiles || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setLatestCreated(null);
      loadProfiles(true);
    }
  }, [open, loadProfiles]);

  if (!open) return null;

  const getJoinUrl = (token: string | null) => {
    if (!token || typeof window === "undefined") return "";
    return `${window.location.origin}/chat/join?token=${encodeURIComponent(token)}`;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return toast.error("Name / ID label required");
    setSaving(true);
    try {
      const res = await fetch("/api/chat/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          displayName,
          chatCode,
          role,
          department,
          mobileNumber,
          email,
          chatOnly,
          alsoCreateEmployee: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create chat ID");
      toast.success(`ID ${data.profile.chatCode} ready! Share link below.`);
      setProfiles((prev) => [data.profile, ...prev]);
      setLatestCreated(data.profile);
      setDisplayName("");
      setChatCode("");
      setDepartment("");
      setMobileNumber("");
      setEmail("");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/chat/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_employees" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      setProfiles(data.profiles || []);
      toast.success(data.synced > 0 ? `Synced ${data.synced} new employees` : "All employees already synced");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const toggleActive = async (p: AdminChatProfile) => {
    const next = !p.isActive;
    setProfiles((prev) => prev.map((x) => (x.id === p.id ? { ...x, isActive: next } : x)));
    try {
      const res = await fetch("/api/chat/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id, isActive: next }),
      });
      if (!res.ok) throw new Error("Update failed");
      toast.success(`${p.chatCode} ${next ? "enabled" : "blocked"}`);
      onChanged();
    } catch {
      setProfiles((prev) => prev.map((x) => (x.id === p.id ? { ...x, isActive: !next } : x)));
      toast.error("Status update failed");
    }
  };

  const regenerateToken = async (p: AdminChatProfile) => {
    try {
      const res = await fetch("/api/chat/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id, action: "regenerate_token" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      if (data.profile) {
        setProfiles((prev) => prev.map((x) => (x.id === p.id ? data.profile : x)));
        if (latestCreated?.id === p.id) setLatestCreated(data.profile);
      }
      toast.success("New invite link generated (old link revoked)");
    } catch {
      toast.error("Could not regenerate link");
    }
  };

  const removeProfile = async (p: AdminChatProfile) => {
    if (!window.confirm(`Remove ${p.displayName} (${p.chatCode}) from StaffChat?`)) return;
    const prev = profiles;
    setProfiles((curr) => curr.filter((x) => x.id !== p.id));
    try {
      const res = await fetch(`/api/chat/admin?id=${p.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      toast.success("Removed from StaffChat");
      onChanged();
    } catch {
      setProfiles(prev);
      toast.error("Remove failed");
    }
  };

  const copyInvite = async (p: AdminChatProfile) => {
    const link = getJoinUrl(p.inviteToken);
    if (!link) return toast.error("No invite token — click New Link");
    await navigator.clipboard.writeText(link);
    toast.success(`Link copied for ${p.chatCode}`);
  };

  const shareNative = async (p: AdminChatProfile) => {
    const link = getJoinUrl(p.inviteToken);
    if (!link) return toast.error("Generate link first");
    if (navigator.share) {
      try {
        await navigator.share({
          title: `StaffChat ID: ${p.chatCode}`,
          text: `Hi ${p.displayName}, click this link to open StaffChat (${p.chatCode}) & install the mobile app. Your mobile number stays hidden.`,
          url: link,
        });
        return;
      } catch {
        // Fallback to clipboard if user cancels or share fails
      }
    }
    await copyInvite(p);
  };

  const sendWhatsApp = (p: AdminChatProfile) => {
    const link = getJoinUrl(p.inviteToken);
    if (!link) return toast.error("Generate link first");
    const digits = (p.mobileNumber || "").replace(/\D/g, "");
    const phone = digits.length === 10 ? `91${digits}` : digits;
    const text = encodeURIComponent(
      `Hi ${p.displayName}, aapka private StaffChat ID *${p.chatCode}* ready hai.\nIs link par click karke chat shuru karein aur mobile app install karein:\n${link}\n(Aapka mobile number kisi ko nahi dikhega.)`,
    );
    window.open(phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`, "_blank");
  };

  const sendSms = (p: AdminChatProfile) => {
    const link = getJoinUrl(p.inviteToken);
    if (!link) return toast.error("Generate link first");
    const body = encodeURIComponent(`StaffChat ID: ${p.chatCode}. Join & Install App: ${link}`);
    window.location.href = `sms:${p.mobileNumber || ""}?body=${body}`;
  };

  const sendMail = (p: AdminChatProfile) => {
    const link = getJoinUrl(p.inviteToken);
    if (!link) return toast.error("Generate link first");
    const subject = encodeURIComponent(`Your StaffChat Access (${p.chatCode})`);
    const body = encodeURIComponent(
      `Hi ${p.displayName},\n\nYour StaffChat ID is: ${p.chatCode}\n\nOpen this link on mobile/desktop to join chat directly & install the app:\n${link}\n\nNote: Your phone number stays completely private from other users.`,
    );
    const to = p.email && !p.email.endsWith("@staffchat.local") ? p.email : "";
    window.open(
      `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${subject}&body=${body}`,
      "_blank",
    );
  };

  const counts = {
    all: profiles.length,
    installed: profiles.filter((p) => p.pwaInstalled).length,
    joined: profiles.filter((p) => p.hasJoined).length,
    pending: profiles.filter((p) => !p.hasJoined).length,
  };

  const filtered = profiles.filter((p) => {
    if (statusFilter === "installed" && !p.pwaInstalled) return false;
    if (statusFilter === "joined" && !p.hasJoined) return false;
    if (statusFilter === "pending" && p.hasJoined) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.displayName.toLowerCase().includes(q) ||
      p.chatCode.toLowerCase().includes(q) ||
      p.mobileNumber.includes(q) ||
      p.email.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950 sm:h-auto sm:max-h-[92dvh] sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-cyan-600/10 text-cyan-600 dark:text-cyan-400 sm:size-10">
              <Shield className="size-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                Admin Chat Control &amp; Links
              </h2>
              <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                Kisi bhi naam/ID se account banayein, link bhejein — click karte hi chat + mobile app install. Number kisi ko nahi dikhega.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3.5 sm:space-y-5 sm:p-5">
          {/* Add Any Custom ID */}
          <form
            onSubmit={handleCreate}
            className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                + Create Any Chat ID &amp; Instant Join Link
              </p>
              <button type="button" onClick={handleSync} disabled={syncing} className={btnSecondary}>
                <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing..." : "Sync Existing Employees"}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <input
                className={formInput}
                placeholder="Name * (e.g. Rahul)"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
              <input
                className={formInput}
                placeholder="Any ID (e.g. RAHUL-01)"
                value={chatCode}
                onChange={(e) => setChatCode(e.target.value.toUpperCase())}
              />
              <input
                className={formInput}
                placeholder="Mobile (optional, private)"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
              />
              <input
                className={formInput}
                type="email"
                placeholder="Email (optional, private)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <select
                className={formSelect}
                value={role}
                onChange={(e) => setRole(e.target.value as "Employee" | "TL" | "HR" | "Admin")}
              >
                <option value="Employee">Employee</option>
                <option value="TL">TL</option>
                <option value="HR">HR</option>
                <option value="Admin">Admin</option>
              </select>
              <button type="submit" disabled={saving} className={btnPrimary}>
                <Plus className="size-4" />
                {saving ? "Creating..." : "Create ID"}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4">
              <input
                className={`${formInput} sm:max-w-xs`}
                placeholder="Department / Team (optional)"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={chatOnly}
                  onChange={(e) => setChatOnly(e.target.checked)}
                  className="size-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                />
                Chat App Only (Sirf Team Chat dikhega, baaki ERP menus hide rahenge)
              </label>
            </div>

            {/* Instant Link Banner after Creation */}
            {latestCreated ? (
              <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/30 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Link Ready for {latestCreated.displayName} ({latestCreated.chatCode})
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-emerald-700 dark:text-emerald-200">
                    {getJoinUrl(latestCreated.inviteToken)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyInvite(latestCreated)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 shadow-xs hover:bg-slate-100"
                  >
                    <Copy className="size-3.5" /> Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => shareNative(latestCreated)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white"
                  >
                    <Share2 className="size-3.5" /> Share
                  </button>
                  <button
                    type="button"
                    onClick={() => sendWhatsApp(latestCreated)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    <MessageSquare className="size-3.5" /> WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => sendMail(latestCreated)}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
                  >
                    <Mail className="size-3.5" /> Mail
                  </button>
                </div>
              </div>
            ) : null}
          </form>

          {/* Status Filter Tabs & Search */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", `All (${counts.all})`],
                    ["installed", `📱 App Installed (${counts.installed})`],
                    ["joined", `✅ Joined (${counts.joined})`],
                    ["pending", `⏳ Pending (${counts.pending})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                      statusFilter === key
                        ? "bg-cyan-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                className={`${formInput} sm:max-w-xs`}
                placeholder="Search ID, name, mobile, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {loading ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading chat accounts…</p>
            ) : (
              <>
                {/* Mobile Stacked Cards (Zero horizontal scrolling on phones) */}
                <div className="space-y-3 md:hidden">
                  {filtered.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                            style={{ backgroundColor: p.avatarColor }}
                          >
                            {p.displayName.charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                              {p.displayName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">
                                {p.chatCode}
                              </span>{" "}
                              · {p.role} {p.chatOnly ? "· Chat Only" : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleActive(p)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                              p.isActive
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {p.isActive ? <UserCheck className="size-3" /> : <UserX className="size-3" />}
                            {p.isActive ? "Active" : "Blocked"}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeProfile(p)}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 dark:border-rose-900/50"
                            title="Remove"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                        {p.isOnline ? (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                            🟢 Online
                          </span>
                        ) : null}
                        {p.pwaInstalled ? (
                          <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-bold text-indigo-700 dark:text-indigo-300">
                            📱 App Installed
                          </span>
                        ) : p.hasJoined ? (
                          <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-bold text-cyan-700 dark:text-cyan-300">
                            ✅ Joined Web
                          </span>
                        ) : (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-bold text-amber-700 dark:text-amber-300">
                            ⏳ Link Pending
                          </span>
                        )}
                        {p.mobileNumber ? (
                          <span className="text-slate-500">· {p.mobileNumber}</span>
                        ) : null}
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                        <button
                          type="button"
                          onClick={() => copyInvite(p)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 py-1.5 text-[11px] font-semibold dark:border-slate-700"
                        >
                          <Copy className="size-3" /> Copy
                        </button>
                        <button
                          type="button"
                          onClick={() => shareNative(p)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-800 py-1.5 text-[11px] font-semibold text-white"
                        >
                          <Share2 className="size-3" /> Share
                        </button>
                        <button
                          type="button"
                          onClick={() => sendWhatsApp(p)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-1.5 text-[11px] font-semibold text-white"
                        >
                          <MessageSquare className="size-3" /> WA
                        </button>
                        <button
                          type="button"
                          onClick={() => sendSms(p)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl bg-cyan-600 py-1.5 text-[11px] font-semibold text-white"
                        >
                          <Smartphone className="size-3" /> SMS
                        </button>
                        <button
                          type="button"
                          onClick={() => sendMail(p)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 py-1.5 text-[11px] font-semibold text-white"
                        >
                          <Mail className="size-3" /> Mail
                        </button>
                        <button
                          type="button"
                          onClick={() => regenerateToken(p)}
                          className="inline-flex items-center justify-center rounded-xl border border-slate-200 py-1.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                        >
                          New Link
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 md:block">
                  <table className="w-full min-w-[820px] text-left text-xs sm:text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                    <tr>
                      <th className="px-4 py-3">Chat ID &amp; Status</th>
                      <th className="px-4 py-3">Name &amp; Role</th>
                      <th className="px-4 py-3">Private Contact (Admin Only)</th>
                      <th className="px-4 py-3">Send Link</th>
                      <th className="px-4 py-3 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filtered.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">
                              {p.chatCode}
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {p.isOnline ? (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  🟢 Online
                                </span>
                              ) : null}
                              {p.pwaInstalled ? (
                                <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                  📱 App Installed
                                </span>
                              ) : p.hasJoined ? (
                                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                                  ✅ Joined Web
                                </span>
                              ) : (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  ⏳ Link Pending
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                              style={{ backgroundColor: p.avatarColor }}
                            >
                              {p.displayName.charAt(0).toUpperCase()}
                            </span>
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white">{p.displayName}</p>
                              <p className="text-[11px] text-slate-500">
                                {p.role} {p.chatOnly ? "· Chat Only" : ""} {p.department ? `· ${p.department}` : ""}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <p>{p.mobileNumber || "No mobile"}</p>
                          <p className="text-[11px] text-slate-400">{p.email || "No email"}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyInvite(p)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              <Copy className="size-3" /> Copy
                            </button>
                            <button
                              type="button"
                              onClick={() => shareNative(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-700"
                            >
                              <Share2 className="size-3" /> Share
                            </button>
                            <button
                              type="button"
                              onClick={() => sendWhatsApp(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                            >
                              <MessageSquare className="size-3" /> WA
                            </button>
                            <button
                              type="button"
                              onClick={() => sendSms(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-cyan-500"
                            >
                              <Smartphone className="size-3" /> SMS
                            </button>
                            <button
                              type="button"
                              onClick={() => sendMail(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                            >
                              <Mail className="size-3" /> Mail
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => regenerateToken(p)}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                              title="Revoke old link & create new link"
                            >
                              New Link
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleActive(p)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                                p.isActive
                                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                  : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              }`}
                            >
                              {p.isActive ? <UserCheck className="size-3" /> : <UserX className="size-3" />}
                              {p.isActive ? "Active" : "Blocked"}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeProfile(p)}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:hover:bg-rose-950/30"
                              title="Remove from chat"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
