"use client";

import { useEffect, useState } from "react";
import { Download, Smartphone, CheckCircle2, X } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredPromptGlobal: BeforeInstallPromptEvent | null = null;
let swRegistered = false;

export function PwaInstallPrompt({ compact = false }: { compact?: boolean }) {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(deferredPromptGlobal);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!swRegistered && "serviceWorker" in navigator) {
      swRegistered = true;
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) {
      setInstalled(true);
      fetch("/api/chat/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pwaInstalled: true }),
      }).catch(() => {});
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const evt = e as BeforeInstallPromptEvent;
      deferredPromptGlobal = evt;
      setInstallEvent(evt);
    };

    const handleInstalled = () => {
      deferredPromptGlobal = null;
      setInstallEvent(null);
      setInstalled(true);
      fetch("/api/chat/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pwaInstalled: true }),
      }).catch(() => {});
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (installed) {
    if (compact) return null;
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="size-3.5" />
        App Installed
      </span>
    );
  }

  const handleInstall = async () => {
    if (installEvent) {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === "accepted") {
        deferredPromptGlobal = null;
        setInstallEvent(null);
        setInstalled(true);
      }
      return;
    }
    setShowIosGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstall}
        className={
          compact
            ? "inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 active:scale-[0.98]"
            : "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:from-emerald-500 hover:to-teal-500 active:scale-[0.98]"
        }
        title="Download & install StaffChat mobile/desktop PWA app"
      >
        <Download className="size-3.5 shrink-0" />
        <span>{compact ? "Install App" : "Download Mobile App (PWA)"}</span>
      </button>

      {showIosGuide ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex size-10 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Smartphone className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Install StaffChat App
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Mobile Home Screen Installation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              {isIos ? (
                <>
                  <p>1. Safari me neeche <strong>Share (↑)</strong> icon par tap karein.</p>
                  <p>2. <strong>&quot;Add to Home Screen&quot;</strong> select karein.</p>
                  <p>3. Top right par <strong>Add</strong> dabate hi app install ho jayega.</p>
                </>
              ) : (
                <>
                  <p>1. Chrome / Edge browser ke top-right <strong>⋮ Menu</strong> par tap karein.</p>
                  <p>2. <strong>&quot;Install app&quot;</strong> ya <strong>&quot;Add to Home screen&quot;</strong> select karein.</p>
                  <p className="text-[11px] text-slate-400">
                    Note: Production HTTPS ya <code>localhost</code> par 1-tap browser install prompt automatic aata hai.
                  </p>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-900"
            >
              Got it
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
