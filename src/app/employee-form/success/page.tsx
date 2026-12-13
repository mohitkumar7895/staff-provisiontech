"use client";

import { useState } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";

export default function EmployeeFormSuccessPage() {
  const [closeHint, setCloseHint] = useState(false);

  const handleClose = () => {
    window.close();
    setCloseHint(true);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-cyan-50/60 to-emerald-50/50 px-4 py-10 dark:from-slate-950 dark:via-slate-900 dark:to-slate-900">
      <div className="w-full max-w-lg rounded-3xl border border-emerald-200/80 bg-white/95 p-8 text-center shadow-2xl shadow-cyan-950/5 backdrop-blur dark:border-emerald-900/50 dark:bg-slate-900/95 sm:p-10">
        <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 ring-8 ring-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-950/30">
          <CheckCircle2 className="h-11 w-11" />
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-50 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-cyan-700 ring-1 ring-cyan-200/80 dark:bg-cyan-950/60 dark:text-cyan-300 dark:ring-cyan-800/60">
          ProvisioningTech
        </span>

        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Thank You!
        </h1>
        <p className="mt-1 text-base font-semibold text-emerald-700 dark:text-emerald-400">
          Welcome to ProvisioningTech
        </p>

        <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Your employee registration details have been submitted successfully. Our HR team has
          received your information and will reach out to you shortly with the next steps.
        </p>

        <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>Submission confirmed and securely saved with ProvisioningTech HR</span>
        </div>

        <div className="mt-7">
          <button
            type="button"
            onClick={handleClose}
            className="w-full rounded-xl bg-cyan-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-700/20 transition hover:bg-cyan-500 sm:w-auto"
          >
            Close Window
          </button>
          {closeHint && (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              You can now safely close this browser tab.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
