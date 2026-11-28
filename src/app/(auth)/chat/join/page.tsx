"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, KeyRound, Lock, MessageCircle, ShieldCheck, Smartphone } from "lucide-react";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { clearSessionCache, seedSessionCache } from "@/lib/clientSession";

const DEVICE_TOKEN_KEY = "staffchat_device_token";
const DEVICE_SECRET_KEY = "staffchat_device_secret";

type JoinMeta = {
  displayName: string;
  chatCode: string;
  role: string;
  chatOnly: boolean;
  requiresPin: boolean;
  lockToDevice: boolean;
  lockedElsewhere: boolean;
};

function getOrCreateDeviceSecret(): string {
  if (typeof window === "undefined") return "";
  let existing = window.localStorage.getItem(DEVICE_SECRET_KEY);
  if (!existing) {
    existing =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID() + "-" + Math.random().toString(36).slice(2)
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(DEVICE_SECRET_KEY, existing);
  }
  return existing;
}

function JoinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() || "";
  const loggedOut = searchParams.get("loggedOut") === "1";
  const revoked = searchParams.get("revoked") === "1";

  const [status, setStatus] = useState<"loading" | "pin" | "success" | "error">("loading");
  const [message, setMessage] = useState("Verifying your private StaffChat link…");
  const [meta, setMeta] = useState<JoinMeta | null>(null);
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const completeJoin = useCallback(
    async (enteredPin?: string) => {
      if (!token) return;
      setSubmitting(true);
      try {
        const standalone =
          window.matchMedia("(display-mode: standalone)").matches ||
          (window.navigator as unknown as { standalone?: boolean }).standalone === true;
        const deviceKey = getOrCreateDeviceSecret();

        const res = await fetch("/api/chat/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            pin: enteredPin,
            deviceKey,
            pwaInstalled: standalone,
          }),
        });
        const data = await res.json();

        if (!res.ok || !data.ok) {
          if (data.requiresPin) {
            setStatus("pin");
            setMessage(data.error || "Enter your Security PIN to unlock chat.");
            return;
          }
          setStatus("error");
          setMessage(data.error || "Could not verify invite link.");
          return;
        }

        if (data.deviceKey) {
          window.localStorage.setItem(DEVICE_SECRET_KEY, data.deviceKey);
        }
        if (enteredPin) {
          // Do not persist invite token when PIN is enforced so PIN remains protected on manual sign-out
          window.localStorage.removeItem(DEVICE_TOKEN_KEY);
        } else {
          window.localStorage.setItem(DEVICE_TOKEN_KEY, token);
        }

        seedSessionCache({
          id: data.user.id,
          email: data.user.email,
          role: data.user.role,
          name: data.user.name,
          chatOnly: Boolean(data.user.chatOnly),
        });
        setStatus("success");
        setMessage(`Welcome ${data.user.name} (${data.user.chatCode})! Opening Secure Chat…`);
        window.setTimeout(() => {
          window.location.replace("/chat");
        }, 350);
      } catch {
        setStatus("error");
        setMessage("Network error while activating your chat link.");
      } finally {
        setSubmitting(false);
      }
    },
    [router, token],
  );

  useEffect(() => {
    if (!token) {
      clearSessionCache();
      setStatus("error");
      if (loggedOut) {
        setMessage("Aap secure StaffChat se logout ho chuke hain. Dubara join karne ke liye Admin ka invite link kholein.");
      } else if (revoked) {
        setMessage("Aapka chat session Admin dwara expire ya block kiya gaya hai. Naye link ke liye Admin se sampark karein.");
      } else {
        setMessage("Invite link missing. Please open the private StaffChat link shared by your Admin.");
      }
      return;
    }

    let active = true;
    const deviceKey = getOrCreateDeviceSecret();
    fetch(
      `/api/chat/join?token=${encodeURIComponent(token)}&deviceKey=${encodeURIComponent(deviceKey)}`,
      { cache: "no-store" },
    )
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.ok) {
          setStatus("error");
          setMessage(data.error || "Invalid or expired invite link.");
          return;
        }
        const profileMeta = data.profile as JoinMeta;
        setMeta(profileMeta);

        if (profileMeta.lockedElsewhere) {
          setStatus("error");
          setMessage("This invite link is locked to another phone/browser. Ask Admin to reset Device Lock.");
          return;
        }

        if (profileMeta.requiresPin) {
          setStatus("pin");
          setMessage(`Enter Security PIN for ${profileMeta.displayName} (${profileMeta.chatCode})`);
          return;
        }

        void completeJoin();
      })
      .catch(() => {
        if (!active) return;
        setStatus("error");
        setMessage("Network error while checking your chat link.");
      });

    return () => {
      active = false;
    };
  }, [completeJoin, loggedOut, revoked, token]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 px-4 py-8 text-white">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/10 p-7 text-center shadow-2xl backdrop-blur-xl">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/30">
          {status === "error" ? (
            <AlertCircle className="size-8" />
          ) : status === "pin" ? (
            <KeyRound className="size-8" />
          ) : status === "success" ? (
            <ShieldCheck className="size-8" />
          ) : (
            <MessageCircle className="size-8 animate-pulse" />
          )}
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight">StaffChat Secure Access</h1>
        {meta ? (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono font-bold text-cyan-300">
              {meta.chatCode}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-semibold text-emerald-200">
              <Lock className="size-3" /> Chat Only · Numbers Hidden
            </span>
            {meta.lockToDevice ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2.5 py-0.5 font-semibold text-indigo-200">
                <Smartphone className="size-3" /> Device Locked
              </span>
            ) : null}
          </div>
        ) : null}

        <p className="mt-3 text-sm text-slate-200">{message}</p>

        {status === "pin" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void completeJoin(pin);
            }}
            className="mt-5 space-y-3"
          >
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter Security PIN"
              className="w-full rounded-2xl border border-white/20 bg-slate-950/60 px-4 py-3 text-center font-mono text-lg tracking-widest text-white outline-none focus:border-emerald-400"
              required
            />
            <button
              type="submit"
              disabled={submitting || !pin.trim()}
              className="w-full rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting ? "Verifying PIN…" : "Unlock & Enter Chat"}
            </button>
          </form>
        ) : null}

        <div className="mt-6 flex flex-col items-center gap-3">
          {status === "success" ? (
            <Link
              href="/chat"
              className="w-full rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-emerald-400"
            >
              Open StaffChat Now
            </Link>
          ) : null}

          <PwaInstallPrompt />
        </div>
      </div>
    </div>
  );
}

export default function ChatJoinPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
          Opening StaffChat…
        </div>
      }
    >
      <JoinContent />
    </Suspense>
  );
}
