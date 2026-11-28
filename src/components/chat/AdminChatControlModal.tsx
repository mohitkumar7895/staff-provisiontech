"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Copy,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Share2,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react";
import type { AdminChatProfile, ContactMode } from "@/lib/chat";
import { btnPrimary, btnSecondary, formInput, formSelect } from "@/components/ui/FormUi";

type Props = {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
};

type StatusFilter = "all" | "chatonly" | "restricted" | "installed" | "pending";

export function AdminChatControlModal({ open, onClose, onChanged }: Props) {
  const [profiles, setProfiles] = useState<AdminChatProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  // Create form state
  const [displayName, setDisplayName] = useState("");
  const [chatCode, setChatCode] = useState("");
  const [role, setRole] = useState<"Employee" | "TL" | "HR" | "Admin">("Employee");
  const [department, setDepartment] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [chatOnly, setChatOnly] = useState(true);
  const [contactMode, setContactMode] = useState<ContactMode>("restricted");
  const [allowedIds, setAllowedIds] = useState<string[]>([]);
  const [makeMutual, setMakeMutual] = useState(true);
  const [canCreateGroup, setCanCreateGroup] = useState(false);
  const [canUploadFiles, setCanUploadFiles] = useState(true);
  const [lockToDevice, setLockToDevice] = useState(true);
  const [accessPin, setAccessPin] = useState("");
  const [latestCreated, setLatestCreated] = useState<AdminChatProfile | null>(null);

  // Quick room connector
  const [showRoomBuilder, setShowRoomBuilder] = useState(false);
  const [roomTitle, setRoomTitle] = useState("");
  const [roomParticipants, setRoomParticipants] = useState<string[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Edit Permissions & Security Drawer for existing profile
  const [editing, setEditing] = useState<AdminChatProfile | null>(null);
  const [editChatOnly, setEditChatOnly] = useState(true);
  const [editContactMode, setEditContactMode] = useState<ContactMode>("all");
  const [editAllowedIds, setEditAllowedIds] = useState<string[]>([]);
  const [editMakeMutual, setEditMakeMutual] = useState(true);
  const [editCanCreateGroup, setEditCanCreateGroup] = useState(true);
  const [editCanUploadFiles, setEditCanUploadFiles] = useState(true);
  const [editLockToDevice, setEditLockToDevice] = useState(false);
  const [editPin, setEditPin] = useState("");
  const [editClearPin, setEditClearPin] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadProfiles = useCallback(async (sync = false) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/chat/admin${sync ? "?sync=1" : ""}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load chat accounts");
      const list = (data.profiles || []) as AdminChatProfile[];
      setProfiles(list);
      // Pre-check portal Admin by default when creating a restricted user
      setAllowedIds((prev) => {
        if (prev.length > 0) return prev;
        const adminIds = list.filter((p) => p.role === "Admin" && !p.chatOnly).map((p) => p.id);
        return adminIds;
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setLatestCreated(null);
      setEditing(null);
      loadProfiles(true);
    }
  }, [open, loadProfiles]);

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  if (!open) return null;

  const getJoinUrl = (token: string | null) => {
    if (!token || typeof window === "undefined") return "";
    return `${window.location.origin}/chat/join?token=${encodeURIComponent(token)}`;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return toast.error("Display name / label required");
    if (contactMode === "restricted" && allowedIds.length === 0) {
      return toast.error("Select at least 1 person they can talk to (or switch to Everyone)");
    }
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
          alsoCreateEmployee: !chatOnly,
          contactMode,
          allowedContactIds: contactMode === "restricted" ? allowedIds : [],
          makeMutual,
          canCreateGroup,
          canUploadFiles,
          lockToDevice,
          accessPin: accessPin.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create chat ID");
      toast.success(`Secure ID ${data.profile.chatCode} created!`);
      await loadProfiles(false);
      setLatestCreated(data.profile);
      setDisplayName("");
      setChatCode("");
      setDepartment("");
      setMobileNumber("");
      setEmail("");
      setAccessPin("");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSaving(false);
    }
  };

  const openEditor = (p: AdminChatProfile) => {
    setEditing(p);
    setEditChatOnly(p.chatOnly);
    setEditContactMode(p.contactMode);
    setEditAllowedIds(p.allowedContactIds || []);
    setEditMakeMutual(true);
    setEditCanCreateGroup(p.canCreateGroup);
    setEditCanUploadFiles(p.canUploadFiles);
    setEditLockToDevice(p.lockToDevice);
    setEditPin("");
    setEditClearPin(false);
  };

  const saveEditor = async () => {
    if (!editing) return;
    if (editContactMode === "restricted" && editAllowedIds.length === 0) {
      return toast.error("Select at least 1 allowed person or choose Everyone");
    }
    setSavingEdit(true);
    try {
      const payload: Record<string, unknown> = {
        id: editing.id,
        action: "set_permissions",
        chatOnly: editChatOnly,
        contactMode: editContactMode,
        allowedContactIds: editContactMode === "restricted" ? editAllowedIds : [],
        makeMutual: editMakeMutual,
        canCreateGroup: editCanCreateGroup,
        canUploadFiles: editCanUploadFiles,
        lockToDevice: editLockToDevice,
      };
      if (editClearPin) {
        payload.accessPin = "";
      } else if (editPin.trim()) {
        payload.accessPin = editPin.trim();
      }

      const res = await fetch("/api/chat/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update permissions");
      toast.success(`Security & contacts updated for ${editing.chatCode}`);
      setEditing(null);
      await loadProfiles(false);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingEdit(false);
    }
  };

  const runProfileAction = async (
    p: AdminChatProfile,
    action: "regenerate_token" | "force_logout" | "reset_device",
    successMsg: string,
  ) => {
    try {
      const res = await fetch("/api/chat/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: p.id, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      if (data.profile) {
        setProfiles((prev) => prev.map((x) => (x.id === p.id ? data.profile : x)));
        if (latestCreated?.id === p.id) setLatestCreated(data.profile);
        if (editing?.id === p.id) setEditing(data.profile);
      }
      toast.success(successMsg);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    }
  };

  const createAdminRoom = async () => {
    if (roomParticipants.length < 2) return toast.error("Select at least 2 chat IDs");
    setCreatingRoom(true);
    try {
      const res = await fetch("/api/chat/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_room",
          title: roomTitle.trim() || undefined,
          participantIds: roomParticipants,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to connect room");
      toast.success(roomParticipants.length === 2 && !roomTitle.trim() ? "Users connected for 1-on-1 chat!" : "Group room created!");
      setRoomTitle("");
      setRoomParticipants([]);
      setShowRoomBuilder(false);
      await loadProfiles(false);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create room");
    } finally {
      setCreatingRoom(false);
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
      toast.success(`${p.chatCode} ${next ? "enabled" : "blocked & logged out"}`);
      onChanged();
    } catch {
      setProfiles((prev) => prev.map((x) => (x.id === p.id ? { ...x, isActive: !next } : x)));
      toast.error("Status update failed");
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
          text: `Hi ${p.displayName}, click this private link to open StaffChat (${p.chatCode}). No panel access, phone number stays hidden.`,
          url: link,
        });
        return;
      } catch {
        // Fallback to copy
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
      `Hi ${p.displayName}, aapka private StaffChat ID *${p.chatCode}* ready hai.\nIs link par click karke sirf chat app kholein aur install karein:\n${link}\n(Aapka number kisi ko nahi dikhega.)`,
    );
    window.open(phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`, "_blank");
  };

  const sendSms = (p: AdminChatProfile) => {
    const link = getJoinUrl(p.inviteToken);
    if (!link) return toast.error("Generate link first");
    const body = encodeURIComponent(`StaffChat ID: ${p.chatCode}. Join Secure Chat: ${link}`);
    window.location.href = `sms:${p.mobileNumber || ""}?body=${body}`;
  };

  const sendMail = (p: AdminChatProfile) => {
    const link = getJoinUrl(p.inviteToken);
    if (!link) return toast.error("Generate link first");
    const subject = encodeURIComponent(`Your Private StaffChat Access (${p.chatCode})`);
    const body = encodeURIComponent(
      `Hi ${p.displayName},\n\nYour StaffChat ID is: ${p.chatCode}\n\nOpen this private link to access StaffChat:\n${link}\n\nNote: This opens only your private chat app.`,
    );
    const to = p.email && !p.email.endsWith("@staffchat.local") ? p.email : "";
    window.open(
      `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${subject}&body=${body}`,
      "_blank",
    );
  };

  const counts = {
    all: profiles.length,
    chatonly: profiles.filter((p) => p.chatOnly).length,
    restricted: profiles.filter((p) => p.contactMode === "restricted").length,
    installed: profiles.filter((p) => p.pwaInstalled).length,
    pending: profiles.filter((p) => !p.hasJoined).length,
  };

  const filtered = profiles.filter((p) => {
    if (statusFilter === "chatonly" && !p.chatOnly) return false;
    if (statusFilter === "restricted" && p.contactMode !== "restricted") return false;
    if (statusFilter === "installed" && !p.pwaInstalled) return false;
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

  const allowedNamesLabel = (ids: string[]) => {
    if (!ids.length) return "No contacts set";
    return ids
      .slice(0, 3)
      .map((id) => profileMap.get(id)?.chatCode || "ID")
      .join(", ") + (ids.length > 3 ? ` +${ids.length - 3}` : "");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950 sm:h-auto sm:max-h-[92dvh] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-cyan-600/10 text-cyan-600 dark:text-cyan-400 sm:size-10">
              <Shield className="size-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                Admin Secure Chat Control &amp; Access Rules
              </h2>
              <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                Chat-Only IDs banayein (0% panel access), set karein kaun kisse baat kar sakta hai, PIN &amp; Device Lock lagayein.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRoomBuilder((v) => !v)}
              className="hidden items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300 sm:inline-flex"
            >
              <Users className="size-3.5" />
              Connect Users
            </button>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3.5 sm:space-y-5 sm:p-5">
          {/* Quick Room / Pair Connector */}
          {showRoomBuilder ? (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-bold text-indigo-900 dark:text-indigo-200">
                  Connect Specific People Directly (1-on-1 or Private Group)
                </p>
                <button type="button" onClick={() => setShowRoomBuilder(false)} className="text-xs text-slate-500">
                  Close
                </button>
              </div>
              <div className="mb-3 flex flex-wrap gap-2">
                <input
                  className={`${formInput} sm:max-w-xs`}
                  placeholder="Group Name (blank for 2-person direct chat)"
                  value={roomTitle}
                  onChange={(e) => setRoomTitle(e.target.value)}
                />
                <button
                  type="button"
                  disabled={creatingRoom || roomParticipants.length < 2}
                  onClick={createAdminRoom}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {creatingRoom ? "Connecting..." : `Connect Selected (${roomParticipants.length})`}
                </button>
              </div>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                {profiles.filter((p) => p.isActive).map((p) => {
                  const picked = roomParticipants.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setRoomParticipants((prev) =>
                          prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                        )
                      }
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        picked
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      }`}
                    >
                      {p.displayName} ({p.chatCode})
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Create Secure Chat ID Form */}
          <form
            onSubmit={handleCreate}
            className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                + Create Secure Chat ID &amp; Instant Link
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowRoomBuilder((v) => !v)}
                  className={`${btnSecondary} sm:hidden`}
                >
                  <Users className="size-3.5" />
                  Connect Users
                </button>
                <button type="button" onClick={handleSync} disabled={syncing} className={btnSecondary}>
                  <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
                  {syncing ? "Syncing..." : "Sync Existing Employees"}
                </button>
              </div>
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
                type="password"
                inputMode="numeric"
                placeholder="Secret PIN (optional)"
                value={accessPin}
                onChange={(e) => setAccessPin(e.target.value)}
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
                {saving ? "Creating..." : "Create Secure ID"}
              </button>
            </div>

            {/* Security Toggles */}
            <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-white/80 p-3 dark:border-slate-800 dark:bg-slate-950/60 lg:grid-cols-2">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Isolation &amp; Device Security
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={chatOnly}
                      onChange={(e) => setChatOnly(e.target.checked)}
                      className="size-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                    />
                    <Lock className="size-3.5 text-emerald-600" />
                    Chat-Only (0% ERP Panel Access)
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={lockToDevice}
                      onChange={(e) => setLockToDevice(e.target.checked)}
                      className="size-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                    />
                    <Smartphone className="size-3.5 text-indigo-600" />
                    1-Device Lock
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={canCreateGroup}
                      onChange={(e) => setCanCreateGroup(e.target.checked)}
                      className="size-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                    />
                    Allow Create Groups
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={canUploadFiles}
                      onChange={(e) => setCanUploadFiles(e.target.checked)}
                      className="size-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                    />
                    Allow Attachments
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                  <input
                    className={formInput}
                    placeholder="Department / Label (optional)"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                  />
                  <input
                    className={formInput}
                    type="email"
                    placeholder="Email (optional, private)"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              {/* Who can they chat with? */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Yeh Insaan Kisse Baat Kar Sakta Hai?
                  </p>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setContactMode("restricted")}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                        contactMode === "restricted"
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      Only Selected People
                    </button>
                    <button
                      type="button"
                      onClick={() => setContactMode("all")}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                        contactMode === "all"
                          ? "bg-cyan-600 text-white"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      Everyone
                    </button>
                  </div>
                </div>

                {contactMode === "restricted" ? (
                  <div className="space-y-2">
                    <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-800">
                      {profiles.length === 0 ? (
                        <span className="text-xs text-slate-400">No profiles yet</span>
                      ) : (
                        profiles.map((p) => {
                          const picked = allowedIds.includes(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() =>
                                setAllowedIds((prev) =>
                                  prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                                )
                              }
                              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                                picked
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {p.displayName} ({p.chatCode})
                            </button>
                          );
                        })
                      )}
                    </div>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <input
                        type="checkbox"
                        checked={makeMutual}
                        onChange={(e) => setMakeMutual(e.target.checked)}
                        className="size-3.5 rounded"
                      />
                      Also allow selected people to reply back (2-way)
                    </label>
                  </div>
                ) : (
                  <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    Can message any active team member (unless that colleague is restricted by Admin).
                  </p>
                )}
              </div>
            </div>

            {/* Instant Link Banner after Creation */}
            {latestCreated ? (
              <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/30 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Secure Chat-Only Link Ready for {latestCreated.displayName} ({latestCreated.chatCode})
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
                    ["chatonly", `🔒 Chat-Only (${counts.chatonly})`],
                    ["restricted", `🎯 Curated Contacts (${counts.restricted})`],
                    ["installed", `📱 App Installed (${counts.installed})`],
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
                {/* Mobile Stacked Cards */}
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
                              · {p.role}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditor(p)}
                            className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2 py-1 text-[11px] font-bold text-white"
                          >
                            <SlidersHorizontal className="size-3" /> Rules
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
                        {p.chatOnly ? (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                            🔒 Chat-Only (No Panel)
                          </span>
                        ) : (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            ERP + Chat
                          </span>
                        )}
                        {p.contactMode === "restricted" ? (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-bold text-amber-700 dark:text-amber-300">
                            🎯 {allowedNamesLabel(p.allowedContactIds)}
                          </span>
                        ) : (
                          <span className="rounded bg-cyan-500/10 px-1.5 py-0.5 font-semibold text-cyan-700 dark:text-cyan-300">
                            Everyone
                          </span>
                        )}
                        {p.hasPin ? (
                          <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-bold text-indigo-700 dark:text-indigo-300">
                            🔑 PIN
                          </span>
                        ) : null}
                        {p.lockToDevice ? (
                          <span className="rounded bg-purple-500/15 px-1.5 py-0.5 font-bold text-purple-700 dark:text-purple-300">
                            📱 {p.hasDeviceBound ? "Device Bound" : "1-Device Lock"}
                          </span>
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
                          onClick={() =>
                            void runProfileAction(p, "regenerate_token", "New invite link created (old revoked)")
                          }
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
                  <table className="w-full min-w-[920px] text-left text-xs sm:text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                      <tr>
                        <th className="px-4 py-3">Chat ID &amp; Security</th>
                        <th className="px-4 py-3">Name &amp; Who They Talk To</th>
                        <th className="px-4 py-3">Send Invite Link</th>
                        <th className="px-4 py-3 text-right">Controls &amp; Permissions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filtered.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                          <td className="px-4 py-3">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">
                                  {p.chatCode}
                                </span>
                                {p.isOnline ? (
                                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                    Online
                                  </span>
                                ) : null}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {p.chatOnly ? (
                                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                    🔒 Chat Only
                                  </span>
                                ) : (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    ERP + Chat
                                  </span>
                                )}
                                {p.hasPin ? (
                                  <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                    🔑 PIN
                                  </span>
                                ) : null}
                                {p.lockToDevice ? (
                                  <span className="rounded bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                                    {p.hasDeviceBound ? "📱 Bound" : "📱 1-Device"}
                                  </span>
                                ) : null}
                                {p.pwaInstalled ? (
                                  <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                                    📲 App
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                                style={{ backgroundColor: p.avatarColor }}
                              >
                                {p.displayName.charAt(0).toUpperCase()}
                              </span>
                              <div>
                                <p className="font-semibold text-slate-900 dark:text-white">
                                  {p.displayName}{" "}
                                  <span className="text-[11px] font-normal text-slate-400">· {p.role}</span>
                                </p>
                                <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                  {p.contactMode === "restricted" ? (
                                    <span className="text-amber-700 dark:text-amber-300">
                                      🎯 Talks only to: {allowedNamesLabel(p.allowedContactIds)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-500">Everyone (All active IDs)</span>
                                  )}
                                </p>
                                {p.mobileNumber ? (
                                  <p className="text-[10px] text-slate-400">Private: {p.mobileNumber}</p>
                                ) : null}
                              </div>
                            </div>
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
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditor(p)}
                                className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-cyan-500"
                                title="Set who they can talk to, PIN, Chat-Only, and Device Lock"
                              >
                                <SlidersHorizontal className="size-3" /> Set Contacts &amp; Security
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void runProfileAction(
                                    p,
                                    "regenerate_token",
                                    "New link generated (old link & sessions revoked)",
                                  )
                                }
                                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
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

      {/* Sub-modal: Edit Permissions, Allowed Contacts & Security */}
      {editing ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs">
          <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Security &amp; Contact Rules — {editing.displayName}
                </h3>
                <p className="font-mono text-xs text-cyan-600 dark:text-cyan-400">{editing.chatCode}</p>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-400">
                <X className="size-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-800">
                <p className="font-bold uppercase tracking-wider text-slate-500">Panel &amp; Chat Permissions</p>
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={editChatOnly}
                    onChange={(e) => setEditChatOnly(e.target.checked)}
                    className="size-4 rounded"
                  />
                  Chat-Only Mode (Sirf chat dikhega — ERP panel 100% block)
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={editCanCreateGroup}
                    onChange={(e) => setEditCanCreateGroup(e.target.checked)}
                    className="size-4 rounded"
                  />
                  Allow Creating Groups
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={editCanUploadFiles}
                    onChange={(e) => setEditCanUploadFiles(e.target.checked)}
                    className="size-4 rounded"
                  />
                  Allow Sending Files &amp; Images
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={editLockToDevice}
                    onChange={(e) => setEditLockToDevice(e.target.checked)}
                    className="size-4 rounded"
                  />
                  1-Device Lock (Link sirf ek phone/browser par chalega)
                </label>
              </div>

              {/* Allowed Contacts */}
              <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold uppercase tracking-wider text-slate-500">
                    Yeh Insaan Kisse Baat Kar Sakta Hai?
                  </p>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setEditContactMode("restricted")}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                        editContactMode === "restricted" ? "bg-emerald-600 text-white" : "text-slate-500"
                      }`}
                    >
                      Selected Only
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditContactMode("all")}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                        editContactMode === "all" ? "bg-cyan-600 text-white" : "text-slate-500"
                      }`}
                    >
                      Everyone
                    </button>
                  </div>
                </div>

                {editContactMode === "restricted" ? (
                  <>
                    <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pt-1">
                      {profiles
                        .filter((x) => x.id !== editing.id)
                        .map((x) => {
                          const picked = editAllowedIds.includes(x.id);
                          return (
                            <button
                              key={x.id}
                              type="button"
                              onClick={() =>
                                setEditAllowedIds((prev) =>
                                  prev.includes(x.id) ? prev.filter((k) => k !== x.id) : [...prev, x.id],
                                )
                              }
                              className={`rounded-full px-3 py-1 font-semibold transition ${
                                picked
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {x.displayName} ({x.chatCode})
                            </button>
                          );
                        })}
                    </div>
                    <label className="flex cursor-pointer items-center gap-1.5 pt-1 font-semibold text-slate-600 dark:text-slate-400">
                      <input
                        type="checkbox"
                        checked={editMakeMutual}
                        onChange={(e) => setEditMakeMutual(e.target.checked)}
                        className="size-3.5 rounded"
                      />
                      2-way mutual (checked contacts bhi inse chat kar sakein)
                    </label>
                  </>
                ) : (
                  <p className="text-slate-500">All non-restricted active users can chat with this profile.</p>
                )}
              </div>

              {/* PIN & Device / Session Kill Actions */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-800">
                <p className="font-bold uppercase tracking-wider text-slate-500">
                  <KeyRound className="mr-1 inline size-3.5" /> Security PIN &amp; Session Control
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    className={`${formInput} flex-1`}
                    placeholder={editing.hasPin ? "Enter new PIN to change..." : "Set optional 4-6 digit PIN"}
                    value={editPin}
                    onChange={(e) => {
                      setEditPin(e.target.value);
                      setEditClearPin(false);
                    }}
                  />
                  {editing.hasPin ? (
                    <label className="flex cursor-pointer items-center gap-1 font-semibold text-rose-600">
                      <input
                        type="checkbox"
                        checked={editClearPin}
                        onChange={(e) => {
                          setEditClearPin(e.target.checked);
                          if (e.target.checked) setEditPin("");
                        }}
                      />
                      Remove PIN
                    </label>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      void runProfileAction(editing, "force_logout", "All open sessions logged out immediately")
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
                  >
                    <LogOut className="size-3.5" /> Force Logout
                  </button>
                  {editing.hasDeviceBound ? (
                    <button
                      type="button"
                      onClick={() =>
                        void runProfileAction(editing, "reset_device", "Device lock cleared — ready for new phone")
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-1.5 font-bold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-300"
                    >
                      <Unlock className="size-3.5" /> Reset Device Lock
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <button type="button" onClick={() => setEditing(null)} className={btnSecondary}>
                Cancel
              </button>
              <button type="button" onClick={saveEditor} disabled={savingEdit} className={btnPrimary}>
                {savingEdit ? "Saving…" : "Save Rules & Security"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
