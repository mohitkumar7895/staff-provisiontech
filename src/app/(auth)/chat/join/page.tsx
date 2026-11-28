"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { MessageCircle, ShieldCheck, AlertCircle } from "lucide-react";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { seedSessionCache } from "@/lib/clientSession";

const DEVICE_TOKEN_KEY = "staffchat_device_token";

function JoinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() || "";
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Verifying your private StaffChat link…");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Invite token missing. Ask your Admin for a valid chat link.");
      return;
    }

    let active = true;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    fetch("/api/chat/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, pwaInstalled: standalone }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.ok) {
          setStatus("error");
          setMessage(data.error || "Could not verify invite link.");
          return;
        }
        window.localStorage.setItem(DEVICE_TOKEN_KEY, token);
        seedSessionCache({
          id: data.user.id,
          email: data.user.email,
          role: data.user.role,
          name: data.user.name,
          chatOnly: Boolean(data.user.chatOnly),
        });
        setStatus("success");
        setMessage(`Welcome ${data.user.name} (${data.user.chatCode})! Opening WhatsApp-style Chat…`);
        window.setTimeout(() => {
          router.replace("/chat");
        }, 450);
      })
      .catch(() => {
        if (!active) return;
        setStatus("error");
        setMessage("Network error while activating your chat link.");
      });

    return () => {
      active = false;
    };
  }, [router, token]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 px-4 py-8 text-white">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/10 p-7 text-center shadow-2xl backdrop-blur-xl">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/30">
          {status === "error" ? (
            <AlertCircle className="size-8" />
          ) : status === "success" ? (
            <ShieldCheck className="size-8" />
          ) : (
            <MessageCircle className="size-8 animate-pulse" />
          )}
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight">StaffChat Secure Access</h1>
        <p className="mt-2 text-sm text-slate-200">{message}</p>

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

          {status === "error" ? (
            <Link
              href="/employee-login"
              className="text-xs font-semibold text-cyan-300 underline underline-offset-2"
            >
              Go to Employee Login
            </Link>
          ) : null}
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
