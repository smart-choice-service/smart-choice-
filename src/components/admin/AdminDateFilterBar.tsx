import { useEffect, useState } from 'react';
import {
  clearAdminDateFilter,
  getAdminDatePresetDates,
  setAdminCustomDateRange,
  setAdminDateFilterPreset,
  setAdminMonthYearFilter,
  useAdminDateFilter,
  type AdminDateFilterMode,
} from '../../utils/adminDateFilter';

const MONTH_OPTIONS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

interface AdminDateFilterBarProps {
  compact?: boolean;
  className?: string;
}

export function AdminDateFilterBar({ compact = false, className = '' }: AdminDateFilterBarProps) {
  const { dateFilter, dateRange } = useAdminDateFilter();
  const [customExpanded, setCustomExpanded] = useState<boolean>(() => dateFilter.mode === 'custom');

  useEffect(() => {
    if (dateFilter.mode === 'custom') {
      setCustomExpanded(true);
    }
  }, [dateFilter.mode]);

  const now = new Date();
  const currentYear = now.getFullYear();
  const yearOptions: number[] = [];
  for (let y = currentYear + 1; y >= 2020; y -= 1) {
    yearOptions.push(y);
  }

  const parsedFromMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
    dateFilter.fromDate || dateRange.fromDate || ''
  );
  const selectedYear = parsedFromMatch ? Number(parsedFromMatch[1]) : currentYear;
  const selectedMonthIdx = parsedFromMatch ? Number(parsedFromMatch[2]) - 1 : now.getMonth();

  const presets: Array<{ id: AdminDateFilterMode; label: string }> = [
    { id: 'all', label: 'All Time' },
    { id: 'today', label: 'Today' },
    { id: '7d', label: 'Last 7 Days' },
    { id: 'month', label: 'This Month' },
  ];

  return (
    <section
      aria-label="Admin Date Filter"
      className={`bg-white border-b border-slate-200 px-3 sm:px-6 ${
        compact ? 'py-2' : 'py-2.5'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-700 mr-1">
            <span className="material-symbols-outlined text-[16px] text-orange-600">
              calendar_month
            </span>
            <span>Date Filter:</span>
          </span>

          {presets.map((p) => {
            const active = dateFilter.mode === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setAdminDateFilterPreset(p.id);
                  setCustomExpanded(false);
                }}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer transition-colors ${
                  active
                    ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                    : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {p.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              if (dateFilter.mode !== 'custom') {
                const defaultPreset = getAdminDatePresetDates('month');
                setAdminCustomDateRange(
                  dateFilter.fromDate || defaultPreset.fromDate,
                  dateFilter.toDate || defaultPreset.toDate
                );
                setCustomExpanded(true);
              } else {
                setCustomExpanded((prev) => !prev);
              }
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer transition-colors ${
              dateFilter.mode === 'custom'
                ? 'bg-orange-500 border-orange-600 text-white shadow-xs'
                : 'bg-orange-50 border-orange-300 text-orange-800 hover:bg-orange-100'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">date_range</span>
            <span>Custom Date</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold ${
              dateRange.active
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">
              {dateRange.active ? 'filter_alt' : 'all_inclusive'}
            </span>
            <span>
              {dateRange.active ? `Selected Days: ${dateRange.label}` : 'Showing: All Time'}
            </span>
          </div>

          {dateRange.active && (
            <button
              type="button"
              onClick={() => {
                clearAdminDateFilter();
                setCustomExpanded(false);
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 text-[11px] font-extrabold cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {(customExpanded || dateFilter.mode === 'custom') && (
        <div className="mt-2 pt-2 border-t border-slate-200 flex flex-wrap items-end gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600 block">
              From Date
            </span>
            <input
              type="date"
              aria-label="From Date"
              min="2020-01-01"
              max="2099-12-31"
              value={dateFilter.fromDate}
              onChange={(e) => {
                setAdminCustomDateRange(e.target.value, dateFilter.toDate);
              }}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600 block">
              To Date
            </span>
            <input
              type="date"
              aria-label="To Date"
              min="2020-01-01"
              max="2099-12-31"
              value={dateFilter.toDate}
              onChange={(e) => {
                setAdminCustomDateRange(dateFilter.fromDate, e.target.value);
              }}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600 block">
              Quick Month
            </span>
            <select
              aria-label="Select Month"
              value={selectedMonthIdx}
              onChange={(e) => {
                setAdminMonthYearFilter(selectedYear, Number(e.target.value));
              }}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              {MONTH_OPTIONS.map((mName, idx) => (
                <option key={mName} value={idx}>
                  {mName}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600 block">
              Quick Year
            </span>
            <select
              aria-label="Select Year"
              value={selectedYear}
              onChange={(e) => {
                setAdminMonthYearFilter(Number(e.target.value), selectedMonthIdx);
              }}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              const p = getAdminDatePresetDates('today');
              setAdminCustomDateRange(p.fromDate, p.toDate);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer"
          >
            Jump to Today
          </button>
        </div>
      )}
    </section>
  );
}
