export default function EmployeeFormSuccessPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-cyan-50 dark:from-slate-900 dark:to-slate-800 py-8 px-4">
      <div className="text-center p-8 rounded-2xl border border-emerald-200 bg-white shadow-lg dark:border-emerald-800 dark:bg-slate-800 max-w-md">
        <div className="text-6xl mb-4">✅</div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Thank You!</h1>
        <p className="text-slate-600 dark:text-slate-400 mb-6">
          Your employee details have been submitted successfully. The HR team will review your information.
        </p>
        <button
          onClick={() => window.close()}
          className="rounded-xl bg-cyan-600 px-6 py-2 text-sm font-semibold text-white shadow-lg shadow-cyan-700/20 hover:bg-cyan-500"
        >
          Close Window
        </button>
      </div>
    </div>
  );
}
