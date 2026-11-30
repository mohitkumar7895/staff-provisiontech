"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Eye,
  FileText,
  Lock,
  LogOut,
  Paperclip,
  Plus,
  Reply,
  Search,
  Send,
  Shield,
  Smile,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { AdminChatControlModal } from "@/components/chat/AdminChatControlModal";
import { ConfirmDialog } from "@/components/modules/ConfirmDialog";
import { fetchJsonCached, getCachedJson, setCachedJson } from "@/lib/clientDataCache";
import { clearSessionCache } from "@/lib/clientSession";
import type { PublicChatProfile } from "@/lib/chat";

type ChatConv = {
  id: string;
  type: "direct" | "group" | string;
  title: string;
  peerCode: string;
  peerOnline: boolean;
  avatarColor: string;
  participants: PublicChatProfile[];
  lastMessageText: string;
  lastMessageAt: string;
  lastSenderId: string | null;
  unreadCount: number;
  isMember: boolean;
};

type ChatMsg = {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderCode: string;
  avatarColor: string;
  body: string;
  attachmentUrl: string;
  attachmentName: string;
  attachmentMime: string;
  replyToId: string | null;
  replyPreview: string;
  deleted: boolean;
  createdAt: string;
};

type BootstrapData = {
  me: PublicChatProfile;
  directory: PublicChatProfile[];
  conversations: ChatConv[];
  unreadTotal: number;
  scope: "mine" | "all";
};

const QUICK_EMOJIS = ["👍", "✅", "🔥", "👋", "🙏", "🎉", "⚠️", "📎", "😊", "💼"];

function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDay(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return "Today";
  return d.toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" });
}

function playPopTone() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(920, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
  } catch {}
}

export function StaffChatClient() {
  const { user } = useAuth();
  const isChatOnly = Boolean(user?.chatOnly);
  const isAdmin = user?.role === "Admin" && !isChatOnly;

  const [scope, setScope] = useState<"mine" | "all">("mine");
  const bootstrapUrl = `/api/chat/bootstrap?scope=${scope}`;

  const [me, setMe] = useState<PublicChatProfile | null>(
    () => getCachedJson<BootstrapData>(bootstrapUrl)?.me ?? null,
  );
  const [directory, setDirectory] = useState<PublicChatProfile[]>(
    () => getCachedJson<BootstrapData>(bootstrapUrl)?.directory ?? [],
  );
  const [conversations, setConversations] = useState<ChatConv[]>(
    () => getCachedJson<BootstrapData>(bootstrapUrl)?.conversations ?? [],
  );
  const [loading, setLoading] = useState(() => !getCachedJson<BootstrapData>(bootstrapUrl));

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [sidebarTab, setSidebarTab] = useState<"all" | "chats" | "employees">("all");
  const [composer, setComposer] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMsg | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);

  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatMode, setNewChatMode] = useState<"direct" | "group">("direct");
  const [groupTitle, setGroupTitle] = useState("");
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<
    { type: "message" | "conversation"; id: string } | null
  >(null);
  const [soundOn, setSoundOn] = useState(true);
  const prevUnreadRef = useRef<number>(0);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleRevokedOrLogout = useCallback(async (mode: "loggedOut" | "revoked") => {
    clearSessionCache();
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("staffchat_device_token");
    }
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = isChatOnly || mode === "revoked" ? `/chat/join?${mode}=1` : "/login";
  }, [isChatOnly]);

  const loadBootstrap = useCallback(
    async (opts?: { force?: boolean; silent?: boolean }) => {
      const url = `/api/chat/bootstrap?scope=${scope}`;
      if (!opts?.silent && !getCachedJson(url)) setLoading(true);
      try {
        const data = await fetchJsonCached<BootstrapData>(url, {
          ttlMs: 10_000,
          force: opts?.force,
        });
        if (soundOn && opts?.silent && data.unreadTotal > prevUnreadRef.current) {
          playPopTone();
        }
        prevUnreadRef.current = data.unreadTotal;
        setMe(data.me);
        setDirectory(data.directory || []);
        setConversations(data.conversations || []);
        setCachedJson(url, data);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not load chat";
        if (msg.toLowerCase().includes("revoked") || msg.toLowerCase().includes("disabled") || msg.toLowerCase().includes("unauthorized")) {
          void handleRevokedOrLogout("revoked");
          return;
        }
        if (!opts?.silent) {
          toast.error(msg);
        }
      } finally {
        setLoading(false);
      }
    },
    [handleRevokedOrLogout, scope, soundOn],
  );

  const loadMessages = useCallback(async (convId: string, silent = false) => {
    if (!silent) setMsgLoading(true);
    try {
      const res = await fetch(`/api/chat/messages?conversationId=${encodeURIComponent(convId)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load messages");
      setMessages(data.messages || []);
    } catch (err) {
      if (!silent) toast.error(err instanceof Error ? err.message : "Failed to load messages");
    } finally {
      setMsgLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap({ force: true });
  }, [loadBootstrap]);

  // Live presence + PWA installed reporting every 20s
  useEffect(() => {
    const pingPresence = () => {
      if (document.visibilityState !== "visible") return;
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      fetch("/api/chat/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pwaInstalled: standalone }),
      }).catch(() => {});
    };
    pingPresence();
    const id = window.setInterval(pingPresence, 20_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    loadMessages(activeConvId);
  }, [activeConvId, loadMessages]);

  // Smooth smart polling (2.5s when tab is visible) for WhatsApp-like real-time updates
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      void loadBootstrap({ force: true, silent: true });
      if (activeConvId) {
        void loadMessages(activeConvId, true);
      }
    };
    const interval = window.setInterval(tick, 2500);
    const onFocus = () => tick();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [activeConvId, loadBootstrap, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeConvId]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId],
  );

  const startDirectChat = async (target: PublicChatProfile) => {
    const existing = conversations.find(
      (c) =>
        c.type === "direct" &&
        c.isMember &&
        c.participants.some((p) => p.id === target.id),
    );
    if (existing) {
      setShowNewChat(false);
      setActiveConvId(existing.id);
      return;
    }
    try {
      const res = await fetch("/api/chat/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "direct", targetProfileId: target.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to open chat");
      setShowNewChat(false);
      setActiveConvId(data.conversationId);
      await loadBootstrap({ force: true, silent: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open chat");
    }
  };

  const createGroupChat = async () => {
    if (!groupTitle.trim()) return toast.error("Group name required");
    if (groupMembers.length === 0) return toast.error("Select at least 1 employee");
    try {
      const res = await fetch("/api/chat/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "group",
          title: groupTitle,
          participantIds: groupMembers,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create group");
      toast.success("Group created");
      setGroupTitle("");
      setGroupMembers([]);
      setShowNewChat(false);
      await loadBootstrap({ force: true, silent: true });
      setActiveConvId(data.conversationId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Group create failed");
    }
  };

  const sendMessage = async (attachment?: {
    url: string;
    originalName: string;
    mimeType: string;
  }) => {
    if (!activeConvId || !me) return;
    const text = composer.trim();
    if (!text && !attachment) return;

    const tempId = `temp-${Date.now()}`;
    const optimistic: ChatMsg = {
      id: tempId,
      conversationId: activeConvId,
      senderId: me.id,
      senderName: me.displayName,
      senderCode: me.chatCode,
      avatarColor: me.avatarColor,
      body: text,
      attachmentUrl: attachment?.url || "",
      attachmentName: attachment?.originalName || "",
      attachmentMime: attachment?.mimeType || "",
      replyToId: replyTo?.id || null,
      replyPreview: replyTo ? `${replyTo.senderCode}: ${replyTo.body || replyTo.attachmentName}` : "",
      deleted: false,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimistic]);
    setComposer("");
    const currentReply = replyTo;
    setReplyTo(null);
    setShowEmoji(false);
    setSending(true);

    try {
      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeConvId,
          body: text,
          attachmentUrl: attachment?.url || "",
          attachmentName: attachment?.originalName || "",
          attachmentMime: attachment?.mimeType || "",
          replyToId: currentReply?.id || null,
          replyPreview: currentReply
            ? `${currentReply.senderCode}: ${currentReply.body || currentReply.attachmentName}`
            : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send");
      setMessages((prev) => prev.map((m) => (m.id === tempId ? data.message : m)));
      void loadBootstrap({ force: true, silent: true });
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      toast.error(err instanceof Error ? err.message : "Message failed");
    } finally {
      setSending(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/chat/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      await sendMessage({
        url: data.url,
        originalName: data.originalName,
        mimeType: data.mimeType,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const performDeleteMessage = async (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, deleted: true, body: "This message was removed", attachmentUrl: "" } : m)),
    );
    try {
      const res = await fetch(`/api/chat/messages?id=${encodeURIComponent(msgId)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      void loadBootstrap({ force: true, silent: true });
    } catch {
      toast.error("Could not delete message");
      if (activeConvId) void loadMessages(activeConvId, true);
    }
  };

  const performDeleteConversation = async (convId: string) => {
    if (!isAdmin) return;
    try {
      const res = await fetch(`/api/chat/conversations?id=${encodeURIComponent(convId)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed");
      toast.success("Conversation deleted");
      if (activeConvId === convId) setActiveConvId(null);
      void loadBootstrap({ force: true, silent: true });
    } catch {
      toast.error("Failed to delete conversation");
    }
  };

  const confirmDeleteAction = async () => {
    const target = confirmDelete;
    setConfirmDelete(null);
    if (!target) return;
    if (target.type === "message") {
      await performDeleteMessage(target.id);
    } else {
      await performDeleteConversation(target.id);
    }
  };

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.peerCode.toLowerCase().includes(q) ||
        c.participants.some((p) => p.chatCode.toLowerCase().includes(q) || p.displayName.toLowerCase().includes(q)),
    );
  }, [conversations, search]);

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return directory.filter((p) => {
      if (p.id === me?.id) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.chatCode.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q)
      );
    });
  }, [directory, me?.id, search]);

  const directConvPeerIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of conversations) {
      if (c.type === "direct" && c.isMember) {
        for (const p of c.participants) {
          if (p.id !== me?.id) ids.add(p.id);
        }
      }
    }
    return ids;
  }, [conversations, me?.id]);

  const remainingDirectory = useMemo(
    () => filteredDirectory.filter((p) => !directConvPeerIds.has(p.id)),
    [filteredDirectory, directConvPeerIds],
  );

  const canCreateGroup = isAdmin || (me?.canCreateGroup ?? true);
  const canUploadFiles = isAdmin || (me?.canUploadFiles ?? true);

  return (
    <div
      className={`flex flex-col bg-slate-100 dark:bg-slate-950 ${
        isChatOnly ? "h-dvh" : "h-[calc(100dvh-3.5rem)] lg:h-dvh"
      }`}
    >
      <div className="mx-auto flex h-full w-full max-w-[1600px] overflow-hidden border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:my-3 lg:h-[calc(100dvh-1.5rem)] lg:rounded-3xl lg:border">
        {/* LEFT PANE — Conversations & Employee ID Directory */}
        <aside
          className={`${
            activeConvId ? "hidden md:flex" : "flex"
          } w-full min-w-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:w-[300px] lg:w-[350px] xl:w-[390px]`}
        >
          {/* WhatsApp Header */}
          <div className="flex flex-col gap-2.5 border-b border-slate-200 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-slate-950/70 sm:gap-3 sm:p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div
                  className="flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm sm:size-10"
                  style={{ backgroundColor: me?.avatarColor || "#0891b2" }}
                >
                  {me?.displayName?.charAt(0).toUpperCase() || "C"}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h1 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {me?.displayName || "StaffChat"}
                    </h1>
                    {me?.chatCode ? (
                      <span className="shrink-0 rounded-md bg-cyan-600/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                        {me.chatCode}
                      </span>
                    ) : null}
                  </div>
                  <p className="flex items-center gap-1 truncate text-[11px] text-emerald-600 dark:text-emerald-400">
                    <Lock className="size-3 shrink-0" />{" "}
                    {me?.contactMode === "restricted"
                      ? "Private Chat · Approved contacts"
                      : "Numbers hidden · ID-only chat"}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <PwaInstallPrompt compact />
                <button
                  type="button"
                  onClick={() => setSoundOn((s) => !s)}
                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  title={soundOn ? "Mute notification sound" : "Unmute notification sound"}
                >
                  {soundOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewChatMode("direct");
                    setShowNewChat(true);
                  }}
                  className="rounded-xl bg-cyan-600 p-2 text-white shadow-sm hover:bg-cyan-500"
                  title="New chat or group"
                >
                  <Plus className="size-4" />
                </button>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => setShowAdminModal(true)}
                    className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    title="Admin Controls & Invite Links"
                  >
                    <Shield className="size-4" />
                  </button>
                ) : null}
                {isChatOnly ? (
                  <button
                    type="button"
                    onClick={() => void handleRevokedOrLogout("loggedOut")}
                    className="rounded-xl border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:bg-slate-800 dark:text-rose-400"
                    title="Logout from Secure Chat"
                  >
                    <LogOut className="size-4" />
                  </button>
                ) : null}
              </div>
            </div>

            {isAdmin ? (
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => setScope("mine")}
                  className={`rounded-lg py-1.5 text-xs font-bold transition ${
                    scope === "mine"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  My Chats
                </button>
                <button
                  type="button"
                  onClick={() => setScope("all")}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold transition ${
                    scope === "all"
                      ? "bg-cyan-600 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <Eye className="size-3.5" />
                  All Chats (Monitor)
                </button>
              </div>
            ) : null}

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Employee ID (EMP-101) or Name…"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setSidebarTab("all")}
                className={`rounded-lg py-1 text-[11px] font-bold transition ${
                  sidebarTab === "all"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab("chats")}
                className={`rounded-lg py-1 text-[11px] font-bold transition ${
                  sidebarTab === "chats"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Chats ({conversations.length})
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab("employees")}
                className={`rounded-lg py-1 text-[11px] font-bold transition ${
                  sidebarTab === "employees"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Employees ({directory.filter((p) => p.id !== me?.id).length})
              </button>
            </div>
          </div>

          {/* Conversation List + Complete Employee Directory */}
          <div className="custom-scrollbar flex-1 overflow-y-auto">
            {loading ? (
              <div className="space-y-2 p-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
                ))}
              </div>
            ) : sidebarTab === "employees" ? (
              filteredDirectory.length > 0 ? (
                <div className="p-2.5 space-y-1">
                  <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    All Employees ({filteredDirectory.length})
                  </p>
                  {filteredDirectory.map((p) => {
                    const hasChat = directConvPeerIds.has(p.id);
                    const isActivePeer = activeConv?.participants.some((pt) => pt.id === p.id) && activeConv.type === "direct";
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => void startDirectChat(p)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left transition ${
                          isActivePeer
                            ? "bg-cyan-50/90 dark:bg-cyan-950/30"
                            : "hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="relative shrink-0">
                            <span
                              className="flex size-9 items-center justify-center rounded-full text-xs font-bold text-white"
                              style={{ backgroundColor: p.avatarColor }}
                            >
                              {p.displayName.charAt(0).toUpperCase()}
                            </span>
                            {p.isOnline ? (
                              <span className="absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                              {p.displayName}
                            </p>
                            <p className="truncate text-[10px] text-slate-500">
                              {p.chatCode} · {p.department || p.role}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                            hasChat
                              ? "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"
                              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          {hasChat ? "Open" : "Chat"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  No matching employees found.
                </div>
              )
            ) : (
              <>
                {filteredConversations.length > 0 ? (
                  <div>
                    <p className="border-b border-slate-100 bg-slate-50/60 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800/70 dark:bg-slate-950/40">
                      Recent Chats ({filteredConversations.length})
                    </p>
                    {filteredConversations.map((c) => {
                      const active = c.id === activeConvId;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setActiveConvId(c.id)}
                          className={`flex w-full items-center gap-3 border-b border-slate-100 px-3.5 py-3 text-left transition dark:border-slate-800/70 ${
                            active
                              ? "bg-cyan-50/90 dark:bg-cyan-950/30"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <div className="relative shrink-0">
                            <div
                              className="flex size-11 items-center justify-center rounded-full text-sm font-bold text-white"
                              style={{ backgroundColor: c.avatarColor }}
                            >
                              {c.type === "group" ? (
                                <Users className="size-5" />
                              ) : (
                                c.title.charAt(0).toUpperCase()
                              )}
                            </div>
                            {c.peerOnline ? (
                              <span className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                            ) : null}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                  {c.title}
                                </span>
                                {c.peerCode ? (
                                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {c.peerCode}
                                  </span>
                                ) : null}
                              </div>
                              <span className="shrink-0 text-[10px] text-slate-400">
                                {formatTime(c.lastMessageAt)}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-2">
                              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                {c.lastMessageText || "Tap to start chatting"}
                              </p>
                              {c.unreadCount > 0 ? (
                                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">
                                  {c.unreadCount}
                                </span>
                              ) : null}
                            </div>
                            {scope === "all" && !c.isMember ? (
                              <p className="mt-0.5 text-[10px] font-semibold text-cyan-600 dark:text-cyan-400">
                                {c.participants.map((p) => p.chatCode).join(" ↔ ")}
                              </p>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {/* Always show all remaining employees so clicking one never hides the rest */}
                {sidebarTab === "all" && remainingDirectory.length > 0 ? (
                  <div className="p-2.5">
                    <p className="mb-1.5 px-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      All Employees ({remainingDirectory.length})
                    </p>
                    <div className="space-y-1">
                      {remainingDirectory.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => void startDirectChat(p)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="relative shrink-0">
                              <span
                                className="flex size-8 items-center justify-center rounded-full text-xs font-bold text-white"
                                style={{ backgroundColor: p.avatarColor }}
                              >
                                {p.displayName.charAt(0).toUpperCase()}
                              </span>
                              {p.isOnline ? (
                                <span className="absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
                              ) : null}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                {p.displayName}
                              </p>
                              <p className="truncate text-[10px] text-slate-500">
                                {p.chatCode} · {p.department || p.role}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-lg bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            Chat
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {filteredConversations.length === 0 &&
                (sidebarTab === "chats" || remainingDirectory.length === 0) ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    {sidebarTab === "chats"
                      ? "No conversations yet. Switch to All or Employees to start chatting."
                      : "No colleagues found yet."}{" "}
                    {isAdmin ? "Click the Shield icon above to add employees & send links." : ""}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </aside>

        {/* RIGHT PANE — Active WhatsApp-Style Chat Window */}
        <section
          className={`${
            activeConvId ? "flex" : "hidden md:flex"
          } relative flex-1 flex-col bg-[#efeae2] dark:bg-[#0b141a]`}
        >
          {!activeConv ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex size-20 items-center justify-center rounded-3xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Lock className="size-10" />
              </div>
              <h2 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">
                Private StaffChat Workspace
              </h2>
              <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
                Select a conversation or click <strong>+ New Chat</strong> to message any colleague using their{" "}
                <strong>Employee ID</strong>. Mobile numbers are never shared between employees.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowNewChat(true)}
                  className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-500"
                >
                  + Start New Chat
                </button>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => setShowAdminModal(true)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Admin Controls &amp; Invite Links
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              {/* Active Chat Top Bar */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveConvId(null)}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 md:hidden"
                  >
                    <ArrowLeft className="size-5" />
                  </button>
                  <div
                    className="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: activeConv.avatarColor }}
                  >
                    {activeConv.type === "group" ? (
                      <Users className="size-5" />
                    ) : (
                      activeConv.title.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {activeConv.title}
                      </h2>
                      {activeConv.peerCode ? (
                        <span className="rounded bg-cyan-600/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                          {activeConv.peerCode}
                        </span>
                      ) : null}
                      {isAdmin && !activeConv.isMember ? (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          Admin Monitor
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {activeConv.type === "group"
                        ? activeConv.participants.map((p) => `${p.displayName} (${p.chatCode})`).join(", ")
                        : activeConv.peerOnline
                          ? "Online · Number protected"
                          : "Employee ID chat · Number protected"}
                    </p>
                  </div>
                </div>

                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete({ type: "conversation", id: activeConv.id })}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:hover:bg-rose-950/30"
                    title="Admin: Delete entire conversation"
                  >
                    <Trash2 className="size-3.5" />
                    <span className="hidden sm:inline">Delete Chat</span>
                  </button>
                ) : null}
              </div>

              {/* Messages Feed */}
              <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto px-3 py-4 sm:px-6">
                {msgLoading && messages.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-500">Loading messages…</p>
                ) : messages.length === 0 ? (
                  <div className="mx-auto my-8 max-w-xs rounded-2xl bg-white/80 px-4 py-3 text-center text-xs text-slate-600 shadow-xs dark:bg-slate-800/80 dark:text-slate-300">
                    Say hello to start chatting.
                  </div>
                ) : (
                  messages.map((m, idx) => {
                    const mine = m.senderId === me?.id;
                    const prev = messages[idx - 1];
                    const showDay =
                      !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
                    const isImage = m.attachmentMime?.startsWith("image/");

                    return (
                      <div key={m.id}>
                        {showDay ? (
                          <div className="my-3 flex justify-center">
                            <span className="rounded-full bg-white/85 px-3 py-0.5 text-[10px] font-semibold text-slate-600 shadow-xs dark:bg-slate-800 dark:text-slate-300">
                              {formatDay(m.createdAt)}
                            </span>
                          </div>
                        ) : null}

                        <div className={`group flex ${mine ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`relative max-w-[82%] rounded-2xl px-3.5 py-2 shadow-xs sm:max-w-[68%] ${
                              mine
                                ? "rounded-tr-xs bg-[#d9fdd3] text-slate-900 dark:bg-[#005c4b] dark:text-white"
                                : "rounded-tl-xs bg-white text-slate-900 dark:bg-[#202c33] dark:text-slate-100"
                            }`}
                          >
                            {!mine ? (
                              <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-bold text-cyan-700 dark:text-cyan-300">
                                <span>{m.senderName}</span>
                                <span className="font-mono text-[10px] opacity-80">({m.senderCode})</span>
                              </div>
                            ) : null}

                            {m.replyPreview ? (
                              <div className="mb-1.5 rounded-lg border-l-4 border-emerald-600 bg-black/5 px-2.5 py-1 text-[11px] text-slate-600 dark:bg-black/20 dark:text-slate-300">
                                {m.replyPreview}
                              </div>
                            ) : null}

                            {m.attachmentUrl ? (
                              <div className="mb-1.5">
                                {isImage ? (
                                  <a href={m.attachmentUrl} target="_blank" rel="noopener noreferrer">
                                    <img
                                      src={m.attachmentUrl}
                                      alt={m.attachmentName || "Image"}
                                      className="max-h-60 rounded-xl object-cover"
                                    />
                                  </a>
                                ) : (
                                  <a
                                    href={m.attachmentUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 rounded-xl bg-black/5 px-3 py-2 text-xs font-semibold hover:bg-black/10 dark:bg-white/10"
                                  >
                                    <FileText className="size-4 shrink-0" />
                                    <span className="truncate max-w-[180px]">{m.attachmentName || "Download file"}</span>
                                  </a>
                                )}
                              </div>
                            ) : null}

                            {m.body ? (
                              <p className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${m.deleted ? "italic opacity-60" : ""}`}>
                                {m.body}
                              </p>
                            ) : null}

                            <div className="mt-1 flex items-center justify-end gap-2 text-[10px]">
                              {!m.deleted ? (
                                <span className="flex items-center gap-1 opacity-75 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                                  <button
                                    type="button"
                                    onClick={() => setReplyTo(m)}
                                    className="rounded p-0.5 text-slate-600 hover:bg-black/10 hover:text-cyan-700 dark:text-slate-300"
                                    title="Reply"
                                  >
                                    <Reply className="size-3.5" />
                                  </button>
                                  {mine || isAdmin ? (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDelete({ type: "message", id: m.id })}
                                      className="rounded p-0.5 text-slate-600 hover:bg-black/10 hover:text-rose-600 dark:text-slate-300"
                                      title="Delete message"
                                    >
                                      <Trash2 className="size-3.5" />
                                    </button>
                                  ) : null}
                                </span>
                              ) : null}
                              <span className="opacity-65">{formatTime(m.createdAt)}</span>
                              {mine ? (
                                m.id.startsWith("temp-") ? (
                                  <Check className="size-3 opacity-65" />
                                ) : (
                                  <CheckCheck className="size-3 text-sky-600 dark:text-sky-300" />
                                )
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply Preview + Emoji Bar */}
              {replyTo ? (
                <div className="flex items-center justify-between border-t border-slate-200 bg-white/95 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="min-w-0 border-l-4 border-emerald-500 pl-2.5">
                    <p className="font-bold text-emerald-700 dark:text-emerald-400">
                      Replying to {replyTo.senderName} ({replyTo.senderCode})
                    </p>
                    <p className="truncate text-slate-500">{replyTo.body || replyTo.attachmentName}</p>
                  </div>
                  <button type="button" onClick={() => setReplyTo(null)} className="p-1 text-slate-400">
                    <X className="size-4" />
                  </button>
                </div>
              ) : null}

              {showEmoji ? (
                <div className="flex flex-wrap gap-1.5 border-t border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setComposer((c) => `${c}${em}`)}
                      className="rounded-lg px-2 py-1 text-base hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              ) : null}

              {/* Message Composer */}
              <div className="flex items-center gap-1.5 border-t border-slate-200 bg-slate-50 px-2.5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900 sm:gap-2 sm:px-3">
                <button
                  type="button"
                  onClick={() => setShowEmoji((p) => !p)}
                  className="shrink-0 rounded-xl p-2 text-slate-500 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                  title="Emojis"
                >
                  <Smile className="size-5" />
                </button>
                {canUploadFiles ? (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileUpload(f);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="shrink-0 rounded-xl p-2 text-slate-500 hover:bg-slate-200/70 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
                      title="Attach file or image"
                    >
                      <Paperclip className="size-5" />
                    </button>
                  </>
                ) : null}

                <input
                  value={composer}
                  onChange={(e) => setComposer(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder={uploading ? "Uploading file…" : "Type a message…"}
                  className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:px-4"
                />

                <button
                  type="button"
                  disabled={sending || uploading || !composer.trim()}
                  onClick={() => void sendMessage()}
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-40"
                  title="Send"
                >
                  <Send className="size-4" />
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {/* New Chat / Group Modal */}
      {showNewChat ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">New Conversation</h3>
              <button type="button" onClick={() => setShowNewChat(false)} className="p-1 text-slate-400">
                <X className="size-5" />
              </button>
            </div>

            <div className="p-4">
              {canCreateGroup ? (
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setNewChatMode("direct")}
                    className={`rounded-lg py-1.5 text-xs font-bold ${
                      newChatMode === "direct" ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white" : "text-slate-500"
                    }`}
                  >
                    1-on-1 by Employee ID
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewChatMode("group")}
                    className={`rounded-lg py-1.5 text-xs font-bold ${
                      newChatMode === "group" ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white" : "text-slate-500"
                    }`}
                  >
                    Create Group
                  </button>
                </div>
              ) : (
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Select an Admin-approved contact to start a private chat:
                </p>
              )}

              {newChatMode === "group" ? (
                <input
                  className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  placeholder="Group Name (e.g. Sales Team)"
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                />
              ) : null}
            </div>

            <div className="custom-scrollbar flex-1 space-y-1 overflow-y-auto px-4 pb-4">
              {directory
                .filter((p) => p.id !== me?.id)
                .map((p) => {
                  const selected = groupMembers.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        if (newChatMode === "direct") {
                          void startDirectChat(p);
                        } else {
                          setGroupMembers((prev) =>
                            prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                          );
                        }
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                        selected
                          ? "bg-cyan-50 ring-1 ring-cyan-500 dark:bg-cyan-950/40"
                          : "hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="flex size-9 items-center justify-center rounded-full text-xs font-bold text-white"
                          style={{ backgroundColor: p.avatarColor }}
                        >
                          {p.displayName.charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {p.displayName}
                          </p>
                          <p className="text-xs text-slate-500">
                            ID: <span className="font-mono font-bold">{p.chatCode}</span> · {p.role}
                          </p>
                        </div>
                      </div>
                      {newChatMode === "group" ? (
                        <span className="text-xs font-bold text-cyan-600">
                          {selected ? "Selected ✓" : "Select"}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
            </div>

            {newChatMode === "group" ? (
              <div className="border-t border-slate-200 p-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={createGroupChat}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
                >
                  Create Group ({groupMembers.length} selected)
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {isAdmin ? (
        <AdminChatControlModal
          open={showAdminModal}
          onClose={() => setShowAdminModal(false)}
          onChanged={() => void loadBootstrap({ force: true, silent: true })}
        />
      ) : null}

      <ConfirmDialog
        open={!!confirmDelete}
        title="Are you sure you want to delete?"
        message={
          confirmDelete?.type === "conversation"
            ? "This will delete the entire conversation for everyone."
            : "This will permanently remove this message from the chat."
        }
        danger
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => void confirmDeleteAction()}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
