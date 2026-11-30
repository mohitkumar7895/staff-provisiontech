"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  CheckSquare,
  Copy,
  Download,
  KeyRound,
  Layers,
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
  Square,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react";
import type { AdminChatProfile, ContactMode } from "@/lib/chat";
import { ConfirmDialog } from "@/components/modules/ConfirmDialog";
import { btnPrimary, btnSecondary, formInput, formSelect } from "@/components/ui/FormUi";

type Props = {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
};

type StatusFilter = "all" | "chatonly" | "restricted" | "installed" | "pending";
type CreateTab = "single" | "bulk" | "closed";

export function AdminChatControlModal({ open, onClose, onChanged }: Props) {
  const [profiles, setProfiles] = useState<AdminChatProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [createTab, setCreateTab] = useState<CreateTab>("bulk");

  // Single Create state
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

  // Bulk Add (50+ staff at once) state
  const [bulkText, setBulkText] = useState("");
  const [bulkDept, setBulkDept] = useState("Team");
  const [bulkRole, setBulkRole] = useState<"Employee" | "TL" | "HR" | "Admin">("Employee");
  const [bulkRule, setBulkRule] = useState<"mesh" | "leaders_only" | "everyone">("mesh");
  const [bulkLeaderIds, setBulkLeaderIds] = useState<string[]>([]);
  const [bulkGroupTitle, setBulkGroupTitle] = useState("");
  const [bulkLockDevice, setBulkLockDevice] = useState(true);
  const [bulkPin, setBulkPin] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [lastBatchIds, setLastBatchIds] = useState<string[]>([]);

  // Multi-select checkboxes for 50+ bulk connect actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkLeaderModal, setBulkLeaderModal] = useState<"team_mesh" | "hub_only" | null>(null);
  const [hubLeaders, setHubLeaders] = useState<string[]>([]);
  const [hubGroupName, setHubGroupName] = useState("");
  const [applyingBulk, setApplyingBulk] = useState(false);

  // Quick room connector
  const [showRoomBuilder, setShowRoomBuilder] = useState(false);
  const [roomTitle, setRoomTitle] = useState("");
  const [roomParticipants, setRoomParticipants] = useState<string[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Edit Permissions Drawer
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
  const [removeTarget, setRemoveTarget] = useState<AdminChatProfile | null>(null);

  const loadProfiles = useCallback(async (sync = false) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/chat/admin${sync ? "?sync=1" : ""}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load chat accounts");
      const list = (data.profiles || []) as AdminChatProfile[];
      setProfiles(list);
      const adminIds = list.filter((p) => p.role === "Admin" && !p.chatOnly).map((p) => p.id);
      setAllowedIds((prev) => (prev.length > 0 ? prev : adminIds));
      setBulkLeaderIds((prev) => (prev.length > 0 ? prev : adminIds));
      setHubLeaders((prev) => (prev.length > 0 ? prev : adminIds));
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
      setLastBatchIds([]);
      setSelectedIds([]);
      loadProfiles(true);
    }
  }, [open, loadProfiles]);

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const p of profiles) {
      if (p.department?.trim()) set.add(p.department.trim());
    }
    return Array.from(set).sort();
  }, [profiles]);

  const counts = useMemo(
    () => ({
      all: profiles.length,
      chatonly: profiles.filter((p) => p.chatOnly).length,
      restricted: profiles.filter((p) => p.contactMode === "restricted").length,
      installed: profiles.filter((p) => p.pwaInstalled).length,
      pending: profiles.filter((p) => !p.hasJoined).length,
    }),
    [profiles],
  );

  const filtered = useMemo(() => {
    return profiles.filter((p) => {
      if (deptFilter !== "ALL" && p.department.trim() !== deptFilter) return false;
      if (statusFilter === "chatonly" && !p.chatOnly) return false;
      if (statusFilter === "restricted" && p.contactMode !== "restricted") return false;
      if (statusFilter === "installed" && !p.pwaInstalled) return false;
      if (statusFilter === "pending" && p.hasJoined) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.chatCode.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        p.mobileNumber.includes(q) ||
        p.email.toLowerCase().includes(q)
      );
    });
  }, [deptFilter, profiles, search, statusFilter]);

  if (!open) return null;

  const getJoinUrl = (token: string | null) => {
    if (!token || typeof window === "undefined") return "";
    return `${window.location.origin}/chat/join?token=${encodeURIComponent(token)}`;
  };

  const parseBulkEntries = (text: string) => {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(/[,\t|]+/).map((s) => s.trim());
        return {
          displayName: parts[0] || "",
          mobileNumber: parts[1] || "",
          department: parts[2] || bulkDept.trim() || bulkRole,
          role:
            parts[3] && ["Employee", "TL", "HR", "Admin"].includes(parts[3])
              ? (parts[3] as "Employee" | "TL" | "HR" | "Admin")
              : bulkRole,
        };
      })
      .filter((e) => e.displayName);
  };

  const parsedBulkCount = parseBulkEntries(bulkText).length;

  const handleBulkCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const entries = parseBulkEntries(bulkText);
    if (entries.length === 0) {
      return toast.error("Paste at least 1 employee name (one name per line)");
    }
    setBulkSaving(true);
    try {
      const res = await fetch("/api/chat/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk_create",
          entries,
          department: bulkDept.trim(),
          role: bulkRole,
          chatOnly: true,
          contactMode: bulkRule === "everyone" ? "all" : "restricted",
          connectBatchPeers: bulkRule === "mesh",
          leaderIds: bulkLeaderIds,
          createGroupTitle: bulkGroupTitle.trim() || undefined,
          canCreateGroup: false,
          canUploadFiles: true,
          lockToDevice: bulkLockDevice,
          accessPin: bulkPin.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bulk create failed");
      toast.success(`${data.createdCount} Secure Chat IDs created & connected!`);
      setProfiles(data.profiles || []);
      setLastBatchIds(data.createdIds || []);
      setBulkText("");
      setBulkGroupTitle("");
      setBulkPin("");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk create failed");
    } finally {
      setBulkSaving(false);
    }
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

  const applyBulkPreset = async (
    preset:
      | "everyone"
      | "team_mesh"
      | "hub_only"
      | "lock_device"
      | "unlock_device"
      | "chat_only"
      | "block"
      | "unblock"
      | "force_logout",
    targetIds = selectedIds,
  ) => {
    if (targetIds.length === 0) return toast.error("Select at least 1 employee first");
    setApplyingBulk(true);
    try {
      const res = await fetch("/api/chat/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk_permissions",
          profileIds: targetIds,
          preset,
          hubIds: hubLeaders,
          createGroupTitle: hubGroupName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bulk update failed");
      setProfiles(data.profiles || []);
      setBulkLeaderModal(null);
      setHubGroupName("");
      toast.success(`Updated ${data.updatedCount} employees cleanly!`);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk update failed");
    } finally {
      setApplyingBulk(false);
    }
  };

  const copyBulkLinks = async (list: AdminChatProfile[]) => {
    if (list.length === 0) return toast.error("No links to copy");
    const lines = list
      .filter((p) => p.inviteToken)
      .map((p) => `${p.displayName} (${p.chatCode}) -> ${getJoinUrl(p.inviteToken)}`);
    await navigator.clipboard.writeText(lines.join("\n"));
    toast.success(`Copied ${lines.length} invite links to clipboard!`);
  };

  const downloadLinksCsv = (list: AdminChatProfile[]) => {
    if (list.length === 0) return toast.error("No accounts to export");
    const esc = (v: string) => `"${String(v || "").replace(/"/g, '""')}"`;
    const rows = [
      ["Chat ID", "Name", "Department", "Role", "Mode", "Visibility", "Mobile", "Email", "Invite Link"].join(","),
      ...list.map((p) =>
        [
          esc(p.chatCode),
          esc(p.displayName),
          esc(p.department),
          esc(p.role),
          esc(p.chatOnly ? "Chat-Only" : "ERP+Chat"),
          esc(p.contactMode === "restricted" ? "Selected Only" : "Everyone"),
          esc(p.mobileNumber),
          esc(p.email),
          esc(getJoinUrl(p.inviteToken)),
        ].join(","),
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `staffchat-links-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${list.length} employee links CSV`);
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
      toast.success(
        roomParticipants.length === 2 && !roomTitle.trim()
          ? "Users connected for 1-on-1 chat!"
          : "Group room created!",
      );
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
      toast.success(data.synced > 0 ? `Synced ${data.synced} employees!` : "All employees already synced");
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

  const removeProfile = (p: AdminChatProfile) => {
    setRemoveTarget(p);
  };

  const confirmRemoveProfile = async () => {
    const p = removeTarget;
    if (!p) return;
    setRemoveTarget(null);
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
        // fallback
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
      `Hi ${p.displayName}, your private StaffChat ID *${p.chatCode}* is ready.\nClick this link to open the chat app and install it on your device:\n${link}\n(Your phone number remains completely private.)`,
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

  const toggleSelectAllFiltered = () => {
    const filteredIds = filtered.map((p) => p.id);
    const allSelected = filteredIds.length > 0 && filteredIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allowedNamesLabel = (ids: string[]) => {
    if (!ids.length) return "No contacts set";
    return (
      ids
        .slice(0, 3)
        .map((id) => profileMap.get(id)?.chatCode || "ID")
        .join(", ") + (ids.length > 3 ? ` +${ids.length - 3}` : "")
    );
  };

  const lastBatchProfiles = profiles.filter((p) => lastBatchIds.includes(p.id));
  const filteredExportList =
    selectedIds.length > 0 ? profiles.filter((p) => selectedIds.includes(p.id)) : filtered;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950 sm:h-auto sm:max-h-[92dvh] sm:rounded-3xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-cyan-600/10 text-cyan-600 dark:text-cyan-400 sm:size-10">
              <Shield className="size-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                Admin Secure Chat Hub (50+ Staff Ready)
              </h2>
              <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                Add or sync 50+ employees in one click, connect teams cleanly, and export/copy all invite links at once.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={handleSync} disabled={syncing} className={btnSecondary}>
              <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync ERP Staff"}
            </button>
            <button
              type="button"
              onClick={() => setShowRoomBuilder((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300"
            >
              <Users className="size-3.5" />
              Connect Room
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
          {/* Quick Room Connector */}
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
                  placeholder="Group Name (blank for 2-person chat)"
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

          {/* Mode Tabs: Bulk Add 50+ | Single ID | Collapse */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setCreateTab(createTab === "bulk" ? "closed" : "bulk")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  createTab === "bulk"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <Layers className="size-3.5" />
                Bulk Add 50+ Staff
              </button>
              <button
                type="button"
                onClick={() => setCreateTab(createTab === "single" ? "closed" : "single")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  createTab === "single"
                    ? "bg-cyan-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <Plus className="size-3.5" />
                Single ID
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void copyBulkLinks(filteredExportList)}
                className={btnSecondary}
              >
                <Copy className="size-3.5" />
                Copy {selectedIds.length > 0 ? `Selected (${selectedIds.length})` : `All (${filtered.length})`} Links
              </button>
              <button
                type="button"
                onClick={() => downloadLinksCsv(filteredExportList)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <Download className="size-3.5" />
                Export Links CSV
              </button>
            </div>
          </div>

          {/* PANEL A: BULK ADD 50+ EMPLOYEES */}
          {createTab === "bulk" ? (
            <form
              onSubmit={handleBulkCreate}
              className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 dark:border-emerald-900/40 dark:bg-slate-900/70"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    ⚡ Bulk Add &amp; Connect Employees (50+)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Enter one name per line (optional: <code>Name, Mobile, Dept, Role</code>) — Chat-Only IDs and links are generated automatically.
                  </p>
                </div>
                <span className="rounded-full bg-emerald-600/15 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {parsedBulkCount} Staff Detected
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <textarea
                    rows={6}
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    placeholder={`Rahul Sharma\nPriya Verma, 9876543210, Sales\nAmit Kumar, 9876543211, Support\n... (paste up to 250 names)`}
                    className="w-full rounded-2xl border border-slate-300 bg-white p-3 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div className="space-y-3 lg:col-span-7">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <input
                      className={formInput}
                      placeholder="Team / Dept (e.g. Sales)"
                      value={bulkDept}
                      onChange={(e) => setBulkDept(e.target.value)}
                    />
                    <select
                      className={formSelect}
                      value={bulkRole}
                      onChange={(e) => setBulkRole(e.target.value as "Employee" | "TL" | "HR" | "Admin")}
                    >
                      <option value="Employee">Default: Employee</option>
                      <option value="TL">Default: TL</option>
                      <option value="HR">Default: HR</option>
                    </select>
                    <input
                      className={formInput}
                      type="password"
                      inputMode="numeric"
                      placeholder="Common PIN (optional)"
                      value={bulkPin}
                      onChange={(e) => setBulkPin(e.target.value)}
                    />
                  </div>

                  {/* Connection Preset for all 50 */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Who Can These Users Chat With?
                    </p>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => setBulkRule("mesh")}
                        className={`rounded-xl border p-2 text-left text-[11px] transition ${
                          bulkRule === "mesh"
                            ? "border-emerald-500 bg-emerald-50 font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                            : "border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300"
                        }`}
                      >
                        <div>🤝 Team Only Mesh</div>
                        <div className="mt-0.5 font-normal opacity-80">Chat within team + Leaders</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkRule("leaders_only")}
                        className={`rounded-xl border p-2 text-left text-[11px] transition ${
                          bulkRule === "leaders_only"
                            ? "border-amber-500 bg-amber-50 font-bold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                            : "border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300"
                        }`}
                      >
                        <div>🎯 Leaders / Admin Only</div>
                        <div className="mt-0.5 font-normal opacity-80">Admin/TL only, no peer chat</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkRule("everyone")}
                        className={`rounded-xl border p-2 text-left text-[11px] transition ${
                          bulkRule === "everyone"
                            ? "border-cyan-500 bg-cyan-50 font-bold text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200"
                            : "border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300"
                        }`}
                      >
                        <div>🌐 Everyone</div>
                        <div className="mt-0.5 font-normal opacity-80">Open company-wide chat</div>
                      </button>
                    </div>

                    {bulkRule !== "everyone" ? (
                      <div className="mt-2.5">
                        <p className="mb-1 text-[10px] font-bold uppercase text-slate-400">
                          Included Leaders / Admin:
                        </p>
                        <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
                          {profiles
                            .filter((p) => p.role === "Admin" || p.role === "HR" || p.role === "TL")
                            .map((p) => {
                              const picked = bulkLeaderIds.includes(p.id);
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() =>
                                    setBulkLeaderIds((prev) =>
                                      prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                                    )
                                  }
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    picked
                                      ? "bg-emerald-600 text-white"
                                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                  }`}
                                >
                                  {p.displayName} ({p.chatCode})
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      className={`${formInput} flex-1`}
                      placeholder="Auto-Create Group Name (e.g. Sales 50 Team)"
                      value={bulkGroupTitle}
                      onChange={(e) => setBulkGroupTitle(e.target.value)}
                    />
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={bulkLockDevice}
                        onChange={(e) => setBulkLockDevice(e.target.checked)}
                        className="size-4 rounded"
                      />
                      1-Device Lock
                    </label>
                    <button
                      type="submit"
                      disabled={bulkSaving || parsedBulkCount === 0}
                      className={btnPrimary}
                    >
                      <Plus className="size-4" />
                      {bulkSaving ? "Creating..." : `Create All (${parsedBulkCount})`}
                    </button>
                  </div>
                </div>
              </div>

              {lastBatchProfiles.length > 0 ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-100/80 p-3 dark:border-emerald-800 dark:bg-emerald-950/50">
                  <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    ✅ {lastBatchProfiles.length} Secure Chat IDs Ready! Copy all links or download CSV:
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void copyBulkLinks(lastBatchProfiles)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-xs"
                    >
                      <Copy className="size-3.5" /> Copy All ({lastBatchProfiles.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadLinksCsv(lastBatchProfiles)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Download className="size-3.5" /> Download CSV
                    </button>
                  </div>
                </div>
              ) : null}
            </form>
          ) : null}

          {/* PANEL B: SINGLE CREATE FORM */}
          {createTab === "single" ? (
            <form
              onSubmit={handleCreate}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <p className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                + Create Single Secure Chat ID
              </p>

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
                  {saving ? "Creating..." : "Create ID"}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-white/80 p-3 dark:border-slate-800 dark:bg-slate-950/60 lg:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={chatOnly}
                        onChange={(e) => setChatOnly(e.target.checked)}
                        className="size-4 rounded"
                      />
                      <Lock className="size-3.5 text-emerald-600" />
                      Chat-Only (0% Panel)
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={lockToDevice}
                        onChange={(e) => setLockToDevice(e.target.checked)}
                        className="size-4 rounded"
                      />
                      <Smartphone className="size-3.5 text-indigo-600" />
                      1-Device Lock
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={canCreateGroup}
                        onChange={(e) => setCanCreateGroup(e.target.checked)}
                        className="size-4 rounded"
                      />
                      Create Groups
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={canUploadFiles}
                        onChange={(e) => setCanUploadFiles(e.target.checked)}
                        className="size-4 rounded"
                      />
                      Files
                    </label>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      className={formInput}
                      placeholder="Department / Team"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                    />
                    <input
                      className={formInput}
                      type="email"
                      placeholder="Email (optional)"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Allowed Contacts
                    </p>
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setContactMode("restricted")}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                          contactMode === "restricted" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        Selected People
                      </button>
                      <button
                        type="button"
                        onClick={() => setContactMode("all")}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                          contactMode === "all" ? "bg-cyan-600 text-white" : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        Everyone
                      </button>
                    </div>
                  </div>
                  {contactMode === "restricted" ? (
                    <div className="space-y-1.5">
                      <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
                        {profiles.slice(0, 40).map((p) => {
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
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                picked
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {p.displayName} ({p.chatCode})
                            </button>
                          );
                        })}
                      </div>
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        <input
                          type="checkbox"
                          checked={makeMutual}
                          onChange={(e) => setMakeMutual(e.target.checked)}
                          className="size-3.5 rounded"
                        />
                        2-way mutual
                      </label>
                    </div>
                  ) : null}
                </div>
              </div>

              {latestCreated ? (
                <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      Link Ready: {latestCreated.displayName} ({latestCreated.chatCode})
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-emerald-700 dark:text-emerald-200">
                      {getJoinUrl(latestCreated.inviteToken)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => copyInvite(latestCreated)} className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 shadow-xs">
                      Copy
                    </button>
                    <button type="button" onClick={() => sendWhatsApp(latestCreated)} className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white">
                      WhatsApp
                    </button>
                    <button type="button" onClick={() => sendMail(latestCreated)} className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-bold text-white">
                      Mail
                    </button>
                  </div>
                </div>
              ) : null}
            </form>
          ) : null}

          {/* MULTI-SELECT BULK ACTION BAR (For 50+ employees in 1 click) */}
          {selectedIds.length > 0 ? (
            <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-300 bg-cyan-50/95 p-3 shadow-md backdrop-blur dark:border-cyan-800 dark:bg-cyan-950/90">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-cyan-600 px-2.5 py-0.5 text-xs font-bold text-white">
                  {selectedIds.length} Selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-semibold text-slate-600 underline dark:text-slate-300"
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={applyingBulk}
                  onClick={() => void applyBulkPreset("everyone")}
                  className="rounded-xl bg-cyan-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-cyan-500"
                >
                  🌐 Set Everyone Can Chat
                </button>
                <button
                  type="button"
                  disabled={applyingBulk}
                  onClick={() => setBulkLeaderModal("team_mesh")}
                  className="rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                >
                  🤝 Connect Team + Group
                </button>
                <button
                  type="button"
                  disabled={applyingBulk}
                  onClick={() => setBulkLeaderModal("hub_only")}
                  className="rounded-xl bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-amber-500"
                >
                  🎯 Leaders Only (No Peer Chat)
                </button>
                <button
                  type="button"
                  disabled={applyingBulk}
                  onClick={() => void applyBulkPreset("lock_device")}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  📱 Lock Devices
                </button>
                <button
                  type="button"
                  disabled={applyingBulk}
                  onClick={() => void applyBulkPreset("force_logout")}
                  className="rounded-xl border border-rose-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-600 dark:border-rose-800 dark:bg-slate-900"
                >
                  Force Logout
                </button>
              </div>
            </div>
          ) : null}

          {/* Filters & Search */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {filtered.length > 0 && filtered.every((p) => selectedIds.includes(p.id)) ? (
                  <CheckSquare className="size-3.5 text-cyan-600" />
                ) : (
                  <Square className="size-3.5" />
                )}
                Select All ({filtered.length})
              </button>

              {(
                [
                  ["all", `All (${counts.all})`],
                  ["chatonly", `🔒 Chat-Only (${counts.chatonly})`],
                  ["restricted", `🎯 Curated (${counts.restricted})`],
                  ["installed", `📱 Installed (${counts.installed})`],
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

            <div className="flex flex-wrap items-center gap-2">
              {departments.length > 0 ? (
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="ALL">All Teams / Depts</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              ) : null}
              <input
                type="search"
                className={`${formInput} sm:w-56`}
                placeholder="Search ID, name, team..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading chat accounts…</p>
          ) : (
            <>
              {/* Mobile Stacked Cards */}
              <div className="space-y-3 md:hidden">
                {filtered.map((p) => {
                  const checked = selectedIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      className={`rounded-2xl border p-3.5 shadow-xs ${
                        checked
                          ? "border-cyan-500 bg-cyan-50/40 dark:bg-cyan-950/20"
                          : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOne(p.id)}
                            className="size-4 shrink-0 rounded"
                          />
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
                              · {p.department || p.role}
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
                            🔒 Chat-Only
                          </span>
                        ) : null}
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
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                        <button type="button" onClick={() => copyInvite(p)} className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 py-1.5 text-[11px] font-semibold dark:border-slate-700">
                          <Copy className="size-3" /> Copy
                        </button>
                        <button type="button" onClick={() => shareNative(p)} className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-800 py-1.5 text-[11px] font-semibold text-white">
                          <Share2 className="size-3" /> Share
                        </button>
                        <button type="button" onClick={() => sendWhatsApp(p)} className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-1.5 text-[11px] font-semibold text-white">
                          <MessageSquare className="size-3" /> WA
                        </button>
                        <button type="button" onClick={() => sendSms(p)} className="inline-flex items-center justify-center gap-1 rounded-xl bg-cyan-600 py-1.5 text-[11px] font-semibold text-white">
                          <Smartphone className="size-3" /> SMS
                        </button>
                        <button type="button" onClick={() => sendMail(p)} className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 py-1.5 text-[11px] font-semibold text-white">
                          <Mail className="size-3" /> Mail
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runProfileAction(p, "regenerate_token", "New invite link created")
                          }
                          className="inline-flex items-center justify-center rounded-xl border border-slate-200 py-1.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                        >
                          New Link
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 md:block">
                <table className="w-full min-w-[940px] text-left text-xs sm:text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                    <tr>
                      <th className="w-10 px-3 py-3">
                        <input
                          type="checkbox"
                          checked={filtered.length > 0 && filtered.every((p) => selectedIds.includes(p.id))}
                          onChange={toggleSelectAllFiltered}
                          className="size-4 rounded"
                        />
                      </th>
                      <th className="px-3 py-3">Chat ID &amp; Security</th>
                      <th className="px-3 py-3">Name, Dept &amp; Who They Talk To</th>
                      <th className="px-3 py-3">Send Link</th>
                      <th className="px-3 py-3 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filtered.map((p) => {
                      const checked = selectedIds.includes(p.id);
                      return (
                        <tr
                          key={p.id}
                          className={
                            checked
                              ? "bg-cyan-50/50 dark:bg-cyan-950/20"
                              : "hover:bg-slate-50/70 dark:hover:bg-slate-900/40"
                          }
                        >
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleOne(p.id)}
                              className="size-4 rounded"
                            />
                          </td>
                          <td className="px-3 py-3">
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
                                ) : null}
                                {p.hasPin ? (
                                  <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                    🔑 PIN
                                  </span>
                                ) : null}
                                {p.lockToDevice ? (
                                  <span className="rounded bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                                    {p.hasDeviceBound ? "📱 Bound" : "📱 Lock"}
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
                          <td className="px-3 py-3">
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
                                  <span className="text-[11px] font-normal text-slate-400">
                                    · {p.department || p.role}
                                  </span>
                                </p>
                                <p className="mt-0.5 text-[11px] font-medium">
                                  {p.contactMode === "restricted" ? (
                                    <span className="text-amber-700 dark:text-amber-300">
                                      🎯 Talks only to: {allowedNamesLabel(p.allowedContactIds)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-500">Everyone</span>
                                  )}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1">
                              <button type="button" onClick={() => copyInvite(p)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:border-slate-700">
                                <Copy className="size-3" /> Copy
                              </button>
                              <button type="button" onClick={() => sendWhatsApp(p)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white">
                                <MessageSquare className="size-3" /> WA
                              </button>
                              <button type="button" onClick={() => sendMail(p)} className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white">
                                <Mail className="size-3" /> Mail
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditor(p)}
                                className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-cyan-500"
                              >
                                <SlidersHorizontal className="size-3" /> Rules
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void runProfileAction(p, "regenerate_token", "New link generated")
                                }
                                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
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
                                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50"
                                title="Remove"
                              >
                                <Trash2 className="size-3.5" />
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
        </div>
      </div>

      {/* Sub-modal: Bulk Connect Selected 50 Employees to Team / Leaders */}
      {bulkLeaderModal ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {bulkLeaderModal === "team_mesh"
                  ? `Connect ${selectedIds.length} Staff Together (+ Group)`
                  : `Connect ${selectedIds.length} Staff to Leaders Only`}
              </h3>
              <button type="button" onClick={() => setBulkLeaderModal(null)} className="p-1 text-slate-400">
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                {bulkLeaderModal === "team_mesh"
                  ? "Selected employees will be able to chat with each other and the selected Leaders/Admin below (blocked from outsiders)."
                  : "Selected employees will only be able to chat with the selected Leaders/Admin below (peer-to-peer messaging disabled)."}
              </p>

              {bulkLeaderModal === "team_mesh" ? (
                <input
                  className={formInput}
                  placeholder="Optional Group Name (e.g. Sales 50 Team)"
                  value={hubGroupName}
                  onChange={(e) => setHubGroupName(e.target.value)}
                />
              ) : null}

              <div>
                <p className="mb-1.5 font-bold uppercase text-slate-500">Select Admin / TL / Leaders:</p>
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                  {profiles.map((p) => {
                    const picked = hubLeaders.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setHubLeaders((prev) =>
                            prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                          )
                        }
                        className={`rounded-full px-3 py-1 font-semibold ${
                          picked
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {p.displayName} ({p.chatCode})
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setBulkLeaderModal(null)} className={btnSecondary}>
                Cancel
              </button>
              <button
                type="button"
                disabled={applyingBulk}
                onClick={() => void applyBulkPreset(bulkLeaderModal)}
                className={btnPrimary}
              >
                {applyingBulk ? "Applying…" : "Apply to All Selected"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Sub-modal: Single Profile Security & Contact Editor */}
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
                  Chat-Only Mode (Chat app only — ERP panel completely blocked)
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
                  1-Device Lock
                </label>
              </div>

              <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold uppercase tracking-wider text-slate-500">
                    Allowed Contacts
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
                      2-way mutual
                    </label>
                  </>
                ) : (
                  <p className="text-slate-500">All non-restricted active users can chat with this profile.</p>
                )}
              </div>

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
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 font-bold text-amber-800"
                  >
                    <LogOut className="size-3.5" /> Force Logout
                  </button>
                  {editing.hasDeviceBound ? (
                    <button
                      type="button"
                      onClick={() =>
                        void runProfileAction(editing, "reset_device", "Device lock cleared")
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-1.5 font-bold text-indigo-800"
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

      <ConfirmDialog
        open={!!removeTarget}
        title="Are you sure you want to delete?"
        message={
          removeTarget
            ? `Remove ${removeTarget.displayName} (${removeTarget.chatCode}) from StaffChat?`
            : ""
        }
        danger
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => void confirmRemoveProfile()}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
