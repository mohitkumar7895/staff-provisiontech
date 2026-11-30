"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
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

function clampInitialYearMonth(): { year: 2026 | 2027; month: number } {
  const now = new Date();
  const y = now.getFullYear();
  if (y < 2026) return { year: 2026, month: 0 };
  if (y > 2027) return { year: 2027, month: 11 };
  return { year: y === 2027 ? 2027 : 2026, month: now.getMonth() };
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function formatHolidayDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function CompanyHolidayCalendar({ compact = false }: { compact?: boolean }) {
  const initial = useMemo(() => clampInitialYearMonth(), []);
  const [year, setYear] = useState<2026 | 2027>(initial.year);
  const [month, setMonth] = useState<number>(initial.month);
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

  const cells = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const list: Array<{ day: number | null; iso: string | null; holiday?: HolidayItem }> = [];

    for (let i = 0; i < firstDay; i++) {
      list.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${pad2(month + 1)}-${pad2(d)}`;
      list.push({ day: d, iso, holiday: HOLIDAY_MAP.get(iso) });
    }
    while (list.length % 7 !== 0) {
      list.push({ day: null, iso: null });
    }
    return list;
  }, [year, month]);

  const yearHolidays = useMemo(
    () => MAJOR_HOLIDAYS.filter((h) => h.date.startsWith(String(year))),
    [year],
  );

  const monthHolidays = useMemo(
    () =>
      MAJOR_HOLIDAYS.filter((h) => h.date.startsWith(`${year}-${pad2(month + 1)}-`)),
    [year, month],
  );

  const canGoPrev = year > 2026 || month > 0;
  const canGoNext = year < 2027 || month < 11;

  function goPrev() {
    if (!canGoPrev) return;
    if (month === 0) {
      setYear(2026);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
    setSelectedHoliday(null);
  }

  function goNext() {
    if (!canGoNext) return;
    if (month === 11) {
      setYear(2027);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
    setSelectedHoliday(null);
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          {companyLogo ? (
            <img
              src={companyLogo}
              alt={companyName}
              className="size-9 shrink-0 rounded-xl border border-slate-200 object-contain p-1 dark:border-slate-700"
            />
          ) : (
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-red-600/10 text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <CalendarDays className="size-5" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-white sm:text-lg">
              {companyName} Calendar (2026–2027)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Major company holidays highlighted in red
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {([2026, 2027] as const).map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => {
                  setYear(y);
                  setSelectedHoliday(null);
                }}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                  year === y
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {y}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={goPrev}
              disabled={!canGoPrev}
              aria-label="Previous month"
              className="rounded-xl border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="size-4" />
            </button>
            <select
              aria-label="Select month"
              value={month}
              onChange={(e) => {
                setMonth(Number(e.target.value));
                setSelectedHoliday(null);
              }}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {MONTHS.map((mName, idx) => (
                <option key={mName} value={idx}>
                  {mName} {year}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={goNext}
              disabled={!canGoNext}
              aria-label="Next month"
              className="rounded-xl border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: Calendar Grid + Major Holidays Key */}
      <div className={`mt-4 grid grid-cols-1 gap-4 ${compact ? "lg:grid-cols-12" : "lg:grid-cols-12"}`}>
        <div className="lg:col-span-8">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              {MONTHS[month]} {year}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400">
              <span className="inline-block size-2.5 rounded-full bg-red-600" />
              Main Holiday
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase tracking-wide text-slate-400 sm:gap-1.5">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1 sm:gap-1.5">
            {cells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} className="h-10 rounded-xl sm:h-12" />;
              }

              const isToday = cell.iso === todayIso;
              const isHoliday = Boolean(cell.holiday);
              const isSelected = selectedHoliday?.date === cell.iso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  title={cell.holiday ? `${cell.holiday.name} (${formatHolidayDate(cell.iso)})` : cell.iso}
                  onClick={() => {
                    if (cell.holiday) setSelectedHoliday(cell.holiday);
                    else setSelectedHoliday(null);
                  }}
                  className={`flex h-10 flex-col items-center justify-center rounded-xl text-xs font-semibold transition sm:h-12 ${
                    isHoliday
                      ? `bg-red-600 text-white shadow-sm hover:bg-red-700 ${
                          isSelected ? "ring-2 ring-red-400 ring-offset-2 dark:ring-offset-slate-900" : ""
                        }`
                      : isToday
                        ? "border-2 border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200"
                        : "border border-slate-100 bg-slate-50/70 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  <span>{cell.day}</span>
                  {cell.holiday ? (
                    <span className="hidden max-w-full truncate px-1 text-[9px] font-bold leading-tight text-red-100 sm:block">
                      {cell.holiday.name}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {selectedHoliday || monthHolidays.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50/80 px-3 py-2 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
              {selectedHoliday ? (
                <span>
                  <strong>{selectedHoliday.name}</strong> — {formatHolidayDate(selectedHoliday.date)}
                </span>
              ) : (
                <span>
                  This month:{" "}
                  {monthHolidays
                    .map((h) => `${h.name} (${formatHolidayDate(h.date)})`)
                    .join(" • ")}
                </span>
              )}
            </div>
          ) : null}
        </div>

        {/* Major Holidays List for Selected Year */}
        <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50 lg:col-span-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Major Holidays ({year})
          </p>
          <div className="mt-2.5 space-y-1.5">
            {yearHolidays.map((h) => {
              const mIdx = Number(h.date.slice(5, 7)) - 1;
              const isCurrentMonth = mIdx === month;
              return (
                <button
                  key={h.date}
                  type="button"
                  onClick={() => {
                    setMonth(mIdx);
                    setSelectedHoliday(h);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                    isCurrentMonth
                      ? "bg-red-600 text-white shadow-xs"
                      : "bg-white text-slate-700 ring-1 ring-slate-200/80 hover:bg-red-50 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-800 dark:hover:bg-red-950/30"
                  }`}
                >
                  <span className="truncate font-semibold">{h.name}</span>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      isCurrentMonth
                        ? "bg-red-700 text-white"
                        : "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                    }`}
                  >
                    {formatHolidayDate(h.date)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
