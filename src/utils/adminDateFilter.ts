import { useEffect, useState } from 'react';

export type AdminDateFilterMode = 'all' | 'today' | '7d' | 'month' | 'custom';

export interface AdminDateFilterState {
  mode: AdminDateFilterMode;
  fromDate: string; // YYYY-MM-DD (local calendar date)
  toDate: string; // YYYY-MM-DD (local calendar date)
}

export interface ResolvedAdminDateRange {
  active: boolean;
  mode: AdminDateFilterMode;
  fromDate: string;
  toDate: string;
  startMs: number | null;
  endMs: number | null;
  label: string;
}

const STORAGE_KEY = 'sc_admin_date_filter_v1';
const UPDATE_EVENT = 'sc-admin-date-filter-updated';

const DEFAULT_FILTER: AdminDateFilterState = {
  mode: 'all',
  fromDate: '',
  toDate: '',
};

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthRangeYmd(
  year: number,
  monthIndex0: number
): { fromDate: string; toDate: string } {
  const first = new Date(year, monthIndex0, 1);
  const last = new Date(year, monthIndex0 + 1, 0);
  return {
    fromDate: toLocalYmd(first),
    toDate: toLocalYmd(last),
  };
}

export function getAdminDatePresetDates(
  mode: AdminDateFilterMode,
  ref = new Date()
): { fromDate: string; toDate: string } {
  const today = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  if (mode === 'today') {
    const ymd = toLocalYmd(today);
    return { fromDate: ymd, toDate: ymd };
  }
  if (mode === '7d') {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    return { fromDate: toLocalYmd(start), toDate: toLocalYmd(today) };
  }
  if (mode === 'month') {
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    return { fromDate: toLocalYmd(first), toDate: toLocalYmd(today) };
  }
  return { fromDate: '', toDate: '' };
}

function parseLocalYmdParts(ymd: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((ymd || '').trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

export function parseLocalYmdStartMs(ymd: string): number | null {
  const parts = parseLocalYmdParts(ymd);
  if (!parts) return null;
  return new Date(parts.y, parts.m - 1, parts.d, 0, 0, 0, 0).getTime();
}

export function parseLocalYmdEndMs(ymd: string): number | null {
  const parts = parseLocalYmdParts(ymd);
  if (!parts) return null;
  return new Date(parts.y, parts.m - 1, parts.d, 23, 59, 59, 999).getTime();
}

function formatYmdDisplay(ymd: string): string {
  const parts = parseLocalYmdParts(ymd);
  if (!parts) return ymd;
  const monthLabel = MONTH_SHORT_NAMES[parts.m - 1] || String(parts.m);
  return `${String(parts.d).padStart(2, '0')} ${monthLabel} ${parts.y}`;
}

export function resolveAdminDateRange(state: AdminDateFilterState): ResolvedAdminDateRange {
  if (state.mode === 'all') {
    return {
      active: false,
      mode: 'all',
      fromDate: '',
      toDate: '',
      startMs: null,
      endMs: null,
      label: 'All Time',
    };
  }

  let rawFrom = state.fromDate;
  let rawTo = state.toDate;
  if (state.mode === 'today' || state.mode === '7d' || state.mode === 'month') {
    const preset = getAdminDatePresetDates(state.mode);
    rawFrom = preset.fromDate;
    rawTo = preset.toDate;
  }

  let fromDate = parseLocalYmdParts(rawFrom) ? rawFrom.trim() : '';
  let toDate = parseLocalYmdParts(rawTo) ? rawTo.trim() : '';

  if (!fromDate && !toDate) {
    return {
      active: false,
      mode: state.mode,
      fromDate: '',
      toDate: '',
      startMs: null,
      endMs: null,
      label: 'All Time',
    };
  }

  if (fromDate && toDate && fromDate > toDate) {
    const tmp = fromDate;
    fromDate = toDate;
    toDate = tmp;
  }

  const startMs = fromDate ? parseLocalYmdStartMs(fromDate) : null;
  const endMs = toDate ? parseLocalYmdEndMs(toDate) : null;

  let label = 'All Time';
  if (fromDate && toDate) {
    label =
      fromDate === toDate
        ? formatYmdDisplay(fromDate)
        : `${formatYmdDisplay(fromDate)} – ${formatYmdDisplay(toDate)}`;
  } else if (fromDate) {
    label = `From ${formatYmdDisplay(fromDate)}`;
  } else if (toDate) {
    label = `Up to ${formatYmdDisplay(toDate)}`;
  }

  return {
    active: startMs !== null || endMs !== null,
    mode: state.mode,
    fromDate,
    toDate,
    startMs,
    endMs,
    label,
  };
}

function parseSingleTimestampValue(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.getTime();
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    if (val <= 0) return null;
    // Handle unix seconds vs milliseconds
    return val < 1e12 ? val * 1000 : val;
  }
  if (typeof val === 'object') {
    const ts = val as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof ts.toDate === 'function') {
      try {
        const d = ts.toDate();
        if (d instanceof Date && !Number.isNaN(d.getTime())) return d.getTime();
      } catch {
        // ignore
      }
    }
    const secs = typeof ts.seconds === 'number' ? ts.seconds : ts._seconds;
    if (typeof secs === 'number' && Number.isFinite(secs)) {
      return secs * 1000;
    }
    return null;
  }
  if (typeof val !== 'string') return null;

  const raw = val.trim();
  if (!raw || raw === '—' || raw === '-') return null;
  const lower = raw.toLowerCase();

  const now = new Date();
  if (
    lower === 'today' ||
    lower === 'just now' ||
    lower === 'recent' ||
    lower.startsWith('today')
  ) {
    return now.getTime();
  }
  if (lower === 'yesterday' || lower.startsWith('yesterday')) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12, 0, 0).getTime();
  }

  const agoMatch = /^(\d+)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)\s+ago$/i.exec(
    lower
  );
  if (agoMatch) {
    const num = Number(agoMatch[1]) || 0;
    const unit = agoMatch[2][0];
    const mult =
      unit === 's'
        ? 1000
        : unit === 'm'
          ? 60 * 1000
          : unit === 'h'
            ? 3600 * 1000
            : 24 * 3600 * 1000;
    return now.getTime() - num * mult;
  }

  // Pure YYYY-MM-DD should resolve in local calendar day so timezone offsets never shift day
  const ymdParts = parseLocalYmdParts(raw);
  if (ymdParts) {
    return new Date(ymdParts.y, ymdParts.m - 1, ymdParts.d, 12, 0, 0, 0).getTime();
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(raw);
  if (dmy) {
    const day = Number(dmy[1]);
    const mon = Number(dmy[2]);
    const yr = Number(dmy[3]);
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      return new Date(yr, mon - 1, day, 12, 0, 0, 0).getTime();
    }
  }

  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    // If string has month name + day without year (e.g. "14 Nov, 09:20 PM"), JS defaults year to 2001.
    // Re-anchor to current year (or prior year if strictly in the future by >2 days).
    if (!/\b(19|20)\d{2}\b/.test(raw)) {
      const temp = new Date(parsed);
      let candidate = new Date(
        now.getFullYear(),
        temp.getMonth(),
        temp.getDate(),
        temp.getHours(),
        temp.getMinutes(),
        temp.getSeconds()
      );
      if (candidate.getTime() > now.getTime() + 2 * 24 * 3600 * 1000) {
        candidate = new Date(
          now.getFullYear() - 1,
          temp.getMonth(),
          temp.getDate(),
          temp.getHours(),
          temp.getMinutes(),
          temp.getSeconds()
        );
      }
      return candidate.getTime();
    }
    return parsed;
  }

  return null;
}

const DATE_CANDIDATE_KEYS = [
  'createdAtIso',
  'createdAt',
  'dateIso',
  'timestamp',
  'date',
  'paidAt',
  'updatedAt',
  'createdAtLabel',
  'dateLabel',
  'lastLoginAt',
  'time',
] as const;

export function parseAdminRecordTimestampMs(recordOrValue: unknown): number | null {
  if (recordOrValue === null || recordOrValue === undefined) return null;
  if (
    typeof recordOrValue === 'string' ||
    typeof recordOrValue === 'number' ||
    recordOrValue instanceof Date
  ) {
    return parseSingleTimestampValue(recordOrValue);
  }
  if (typeof recordOrValue === 'object') {
    const direct = parseSingleTimestampValue(recordOrValue);
    if (direct !== null) return direct;
    const obj = recordOrValue as Record<string, unknown>;
    for (const key of DATE_CANDIDATE_KEYS) {
      if (obj[key] !== undefined && obj[key] !== null) {
        const ms = parseSingleTimestampValue(obj[key]);
        if (ms !== null) return ms;
      }
    }
    if (typeof obj.sortTimeMs === 'number' && Number.isFinite(obj.sortTimeMs) && obj.sortTimeMs > 0) {
      return obj.sortTimeMs;
    }
  }
  return null;
}

export function matchesAdminDateFilter(
  recordOrValue: unknown,
  filterOrRange: AdminDateFilterState | ResolvedAdminDateRange
): boolean {
  const range =
    'startMs' in filterOrRange ? filterOrRange : resolveAdminDateRange(filterOrRange);
  if (!range.active) return true;
  const ts = parseAdminRecordTimestampMs(recordOrValue);
  if (ts === null) return false;
  if (range.startMs !== null && ts < range.startMs) return false;
  if (range.endMs !== null && ts > range.endMs) return false;
  return true;
}

export function readAdminDateFilterState(): AdminDateFilterState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FILTER;
    const parsed = JSON.parse(raw) as Partial<AdminDateFilterState>;
    const mode: AdminDateFilterMode =
      parsed.mode === 'today' ||
      parsed.mode === '7d' ||
      parsed.mode === 'month' ||
      parsed.mode === 'custom'
        ? parsed.mode
        : 'all';
    return {
      mode,
      fromDate: typeof parsed.fromDate === 'string' ? parsed.fromDate : '',
      toDate: typeof parsed.toDate === 'string' ? parsed.toDate : '',
    };
  } catch {
    return DEFAULT_FILTER;
  }
}

function writeAdminDateFilterState(next: AdminDateFilterState): AdminDateFilterState {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: next }));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function setAdminDateFilterPreset(mode: AdminDateFilterMode): AdminDateFilterState {
  if (mode === 'all') {
    return writeAdminDateFilterState({ mode: 'all', fromDate: '', toDate: '' });
  }
  if (mode === 'custom') {
    const current = readAdminDateFilterState();
    const todayPreset = getAdminDatePresetDates('month');
    const fromDate = current.fromDate || todayPreset.fromDate;
    const toDate = current.toDate || todayPreset.toDate;
    return writeAdminDateFilterState({ mode: 'custom', fromDate, toDate });
  }
  const preset = getAdminDatePresetDates(mode);
  return writeAdminDateFilterState({
    mode,
    fromDate: preset.fromDate,
    toDate: preset.toDate,
  });
}

export function setAdminCustomDateRange(fromDate: string, toDate: string): AdminDateFilterState {
  return writeAdminDateFilterState({
    mode: 'custom',
    fromDate: (fromDate || '').trim(),
    toDate: (toDate || '').trim(),
  });
}

export function setAdminMonthYearFilter(year: number, monthIndex0: number): AdminDateFilterState {
  const { fromDate, toDate } = getMonthRangeYmd(year, monthIndex0);
  return writeAdminDateFilterState({
    mode: 'custom',
    fromDate,
    toDate,
  });
}

export function clearAdminDateFilter(): AdminDateFilterState {
  return writeAdminDateFilterState({ mode: 'all', fromDate: '', toDate: '' });
}

export function useAdminDateFilter(): {
  dateFilter: AdminDateFilterState;
  dateRange: ResolvedAdminDateRange;
} {
  const [dateFilter, setDateFilter] = useState<AdminDateFilterState>(() =>
    readAdminDateFilterState()
  );

  useEffect(() => {
    const sync = () => setDateFilter(readAdminDateFilterState());
    window.addEventListener(UPDATE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(UPDATE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const dateRange = resolveAdminDateRange(dateFilter);
  return { dateFilter, dateRange };
}
