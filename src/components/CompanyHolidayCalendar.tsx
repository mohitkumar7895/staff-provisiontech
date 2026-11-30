"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Sparkles, X } from "lucide-react";
import { fetchJsonCached, getCachedJson } from "@/lib/clientDataCache";

type HolidayItem = {
  date: string; // YYYY-MM-DD
  name: string;
};

const MAJOR_HOLIDAYS: HolidayItem[] = [
  // 2026 Major Holidays
  { date: "2026-01-26", name: "Republic Day" },
  { date: "2026-03-04", name: "Holi" },
  { date: "2026-08-15", name: "Independence Day" },
  { date: "2026-10-02", name: "Gandhi Jayanti" },
  { date: "2026-10-20", name: "Dussehra" },
  { date: "2026-11-08", name: "Diwali" },
  { date: "2026-12-25", name: "Christmas Day" },

  // 2027 Major Holidays
  { date: "2027-01-26", name: "Republic Day" },
  { date: "2027-03-23", name: "Holi" },
  { date: "2027-08-15", name: "Independence Day" },
  { date: "2027-10-02", name: "Gandhi Jayanti" },
  { date: "2027-10-09", name: "Dussehra" },
  { date: "2027-10-29", name: "Diwali" },
  { date: "2027-12-25", name: "Christmas Day" },
];

const HOLIDAY_MAP = new Map(MAJOR_HOLIDAYS.map((h) => [h.date, h]));

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type CompanySettingsPayload = {
  companyName?: string;
  companyLogo?: { url?: string };
};

type YearSelection = 2026 | 2027 | "both";

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function formatHolidayDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function buildMonthCells(year: number, month: number) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<{
    day: number | null;
    iso: string | null;
    isSunday: boolean;
    holiday?: HolidayItem;
  }> = [];

  for (let i = 0; i < firstDay; i++) {
    cells.push({ day: null, iso: null, isSunday: i % 7 === 0 });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const colIdx = (firstDay + d - 1) % 7;
    const iso = `${year}-${pad2(month + 1)}-${pad2(d)}`;
    cells.push({
      day: d,
      iso,
      isSunday: colIdx === 0,
      holiday: HOLIDAY_MAP.get(iso),
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, iso: null, isSunday: false });
  }
  return cells;
}

export function CompanyHolidayCalendar({ compact = false }: { compact?: boolean }) {
  const defaultYear: 2026 | 2027 = new Date().getFullYear() === 2027 ? 2027 : 2026;
  const [selectedYear, setSelectedYear] = useState<YearSelection>(defaultYear);
  const [selectedHoliday, setSelectedHoliday] = useState<HolidayItem | null>(null);

  const [companyName, setCompanyName] = useState<string>(
    () => getCachedJson<CompanySettingsPayload>("/api/settings/company")?.companyName || "Company",
  );
  const [companyLogo, setCompanyLogo] = useState<string>(
    () => getCachedJson<CompanySettingsPayload>("/api/settings/company")?.companyLogo?.url || "",
  );

  useEffect(() => {
    fetchJsonCached<CompanySettingsPayload>("/api/settings/company", { ttlMs: 300_000 })
      .then((res) => {
        if (res?.companyName) setCompanyName(res.companyName);
        if (res?.companyLogo?.url) setCompanyLogo(res.companyLogo.url);
      })
      .catch(() => {});
  }, []);

  const todayIso = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }, []);

  const currentYearMonth = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  }, []);

  const yearsToRender = useMemo<number[]>(
    () => (selectedYear === "both" ? [2026, 2027] : [selectedYear]),
    [selectedYear],
  );

  const gridCols = compact
    ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200/90 bg-slate-50/70 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
      {/* Sleek Branded Banner Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950 px-5 py-5 text-white sm:px-6 sm:py-6">
        <div
          className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full bg-cyan-500/20 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-rose-500/15 blur-3xl"
          aria-hidden
        />

        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            {companyLogo ? (
              <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/95 p-1.5 shadow-lg ring-1 ring-white/20">
                <img
                  src={companyLogo}
                  alt={companyName}
                  className="size-full object-contain"
                />
              </div>
            ) : (
              <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-cyan-600 text-white shadow-lg shadow-cyan-500/30 ring-1 ring-white/20">
                <CalendarDays className="size-6" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-cyan-300 ring-1 ring-white/15">
                  <Sparkles className="size-3" />
                  Annual Calendar
                </span>
                <span className="rounded-full bg-red-500/20 px-2.5 py-0.5 text-[10px] font-bold text-red-200 ring-1 ring-red-400/30">
                  Red = Major Holiday
                </span>
              </div>
              <h2 className="mt-1.5 truncate text-lg font-extrabold tracking-tight text-white sm:text-xl">
                {companyName} Calendar (2026–2027)
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-2xl bg-white/10 p-1 backdrop-blur-sm ring-1 ring-white/15">
              {([
                { id: 2026 as const, label: "2026" },
                { id: 2027 as const, label: "2027" },
                { id: "both" as const, label: "2026–2027" },
              ]).map((opt) => (
                <button
                  key={String(opt.id)}
                  type="button"
                  onClick={() => {
                    setSelectedYear(opt.id);
                    setSelectedHoliday(null);
                  }}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                    selectedYear === opt.id
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Selected Holiday Detail Bar */}
      {selectedHoliday ? (
        <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-2.5 text-xs text-red-900 shadow-xs dark:border-red-900/50 dark:from-red-950/50 dark:to-rose-950/30 dark:text-red-100 sm:mx-6">
          <div className="flex items-center gap-2.5">
            <span className="size-2.5 shrink-0 rounded-full bg-red-600 shadow-xs shadow-red-600/50" />
            <span>
              <strong className="font-bold">{selectedHoliday.name}</strong>
              <span className="mx-1.5 text-red-400">·</span>
              {formatHolidayDate(selectedHoliday.date)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedHoliday(null)}
            aria-label="Dismiss selected holiday"
            className="rounded-lg p-1 text-red-500 transition hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-900/40"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {/* Full Multi-Month Grid */}
      <div className="space-y-7 p-4 sm:p-6">
        {yearsToRender.map((yr) => (
          <div key={yr} className="space-y-4">
            {selectedYear === "both" ? (
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-gradient-to-r from-slate-900 to-cyan-900 px-3.5 py-1 text-xs font-extrabold tracking-wider text-white shadow-xs dark:from-cyan-500 dark:to-blue-600">
                  {yr}
                </span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>
            ) : null}

            <div className={`grid gap-4 ${gridCols}`}>
              {MONTHS.map((mName, mIdx) => {
                const cells = buildMonthCells(yr, mIdx);
                const ymKey = `${yr}-${pad2(mIdx + 1)}`;
                const isCurrentMonth = ymKey === currentYearMonth;
                const monthHolidays = MAJOR_HOLIDAYS.filter((h) => h.date.startsWith(`${ymKey}-`));

                return (
                  <article
                    key={ymKey}
                    className={`group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900 ${
                      isCurrentMonth
                        ? "border-cyan-400/80 ring-2 ring-cyan-500/20 dark:border-cyan-500/60"
                        : "border-slate-200/85 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    }`}
                  >
                    {/* Stylish Month Card Header */}
                    <div
                      className={`relative flex items-center justify-between border-b px-4 py-3 ${
                        isCurrentMonth
                          ? "border-cyan-100 bg-gradient-to-r from-cyan-500/12 via-cyan-50/70 to-white dark:border-cyan-900/50 dark:from-cyan-950/50 dark:via-slate-900 dark:to-slate-900"
                          : "border-slate-100 bg-gradient-to-r from-slate-50 via-white to-slate-50/70 dark:border-slate-800 dark:from-slate-800/40 dark:via-slate-900 dark:to-slate-900"
                      }`}
                    >
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-[11px] font-bold text-slate-300 dark:text-slate-600">
                          {pad2(mIdx + 1)}
                        </span>
                        <h3 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                          {mName}
                        </h3>
                        <span className="text-[11px] font-semibold text-slate-400">
                          {yr}
                        </span>
                      </div>

                      {isCurrentMonth ? (
                        <span className="rounded-full bg-cyan-600 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                          Now
                        </span>
                      ) : monthHolidays.length > 0 ? (
                        <span
                          className="size-2 rounded-full bg-red-600 ring-4 ring-red-500/15"
                          title={monthHolidays.map((h) => h.name).join(", ")}
                        />
                      ) : null}
                    </div>

                    {/* Calendar Matrix */}
                    <div className="flex-1 p-3.5">
                      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-wider">
                        {WEEKDAYS.map((w, idx) => (
                          <div
                            key={w}
                            className={`pb-1.5 ${
                              idx === 0
                                ? "text-rose-400 dark:text-rose-400/80"
                                : "text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            {w.slice(0, 2)}
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-7 gap-1 tabular-nums">
                        {cells.map((cell, cIdx) => {
                          if (!cell.day || !cell.iso) {
                            return <div key={`e-${cIdx}`} className="h-8" />;
                          }
                          const isHoliday = Boolean(cell.holiday);
                          const isToday = cell.iso === todayIso;
                          const isSelected = selectedHoliday?.date === cell.iso;

                          return (
                            <button
                              key={cell.iso}
                              type="button"
                              title={
                                cell.holiday
                                  ? `${cell.holiday.name} (${formatHolidayDate(cell.iso)})`
                                  : cell.iso
                              }
                              onClick={() => {
                                if (cell.holiday) setSelectedHoliday(cell.holiday);
                                else setSelectedHoliday(null);
                              }}
                              className={`flex h-8 w-full items-center justify-center rounded-xl text-xs transition ${
                                isHoliday
                                  ? `bg-gradient-to-br from-rose-500 to-red-600 font-bold text-white shadow-sm shadow-red-600/25 hover:scale-105 hover:from-rose-600 hover:to-red-700 ${
                                      isSelected
                                        ? "ring-2 ring-red-400 ring-offset-2 dark:ring-offset-slate-900"
                                        : ""
                                    }`
                                  : isToday
                                    ? "bg-cyan-50 font-extrabold text-cyan-700 ring-2 ring-cyan-500 shadow-xs dark:bg-cyan-950/60 dark:text-cyan-300"
                                    : cell.isSunday
                                      ? "font-medium text-rose-500/80 hover:bg-rose-50/70 dark:text-rose-400/80 dark:hover:bg-slate-800/80"
                                      : "font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                              }`}
                            >
                              {cell.day}
                            </button>
                          );
                        })}
                      </div>

                      {monthHolidays.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
                          {monthHolidays.map((h) => (
                            <button
                              key={h.date}
                              type="button"
                              onClick={() => setSelectedHoliday(h)}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 ring-1 ring-red-200/70 transition hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300 dark:ring-red-900/60"
                            >
                              <span className="size-1.5 rounded-full bg-red-600" />
                              <span>{Number(h.date.slice(8, 10))}</span>
                              <span>{h.name}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
