export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface NewBusinessTimestamps {
  id?: string;
  createdAt?: string;
  approvedAt?: string;
  featuredUntil?: string;
  joinedDate?: string;
}

export interface NewBusinessPromoStatus {
  isFeatured: boolean;
  sortTimestampMs: number;
  expiresAtMs: number;
  daysRemaining: number;
  badgeLabel: string;
}

export function createSevenDayWindow(nowMs = Date.now()): {
  createdAt: string;
  approvedAt: string;
  featuredUntil: string;
} {
  return {
    createdAt: new Date(nowMs).toISOString(),
    approvedAt: new Date(nowMs).toISOString(),
    featuredUntil: new Date(nowMs + SEVEN_DAYS_MS).toISOString(),
  };
}

function parseTimestampMs(raw?: string): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function extractEpochFromGeneratedId(id?: string): number | null {
  if (!id || typeof id !== 'string') return null;
  // Matches runtime-generated IDs containing a 13-digit ms epoch (e.g. cat-mart-1795..., part_spa_1795..., mart-custom-1795...)
  const match = id.match(/(?:^|[-_])(1[6-9]\d{11}|2\d{12})(?:[-_]|$)/);
  if (!match) return null;
  const epoch = Number(match[1]);
  return Number.isFinite(epoch) ? epoch : null;
}

export function getNewBusinessPromoStatus(
  record?: NewBusinessTimestamps | null,
  nowMs = Date.now()
): NewBusinessPromoStatus {
  if (!record) {
    return {
      isFeatured: false,
      sortTimestampMs: 0,
      expiresAtMs: 0,
      daysRemaining: 0,
      badgeLabel: '',
    };
  }

  const featuredUntilMs = parseTimestampMs(record.featuredUntil);
  const approvedAtMs = parseTimestampMs(record.approvedAt);
  const createdAtMs = parseTimestampMs(record.createdAt);
  const joinedDateMs = parseTimestampMs(record.joinedDate);
  const idEpochMs = extractEpochFromGeneratedId(record.id);

  // Primary reference timestamp: approval > creation > recent joinedDate > runtime ID epoch
  const startMs =
    approvedAtMs ??
    createdAtMs ??
    (joinedDateMs !== null && nowMs - joinedDateMs <= SEVEN_DAYS_MS ? joinedDateMs : null) ??
    idEpochMs;

  let expiresAtMs: number | null = featuredUntilMs;
  if (expiresAtMs === null && startMs !== null) {
    expiresAtMs = startMs + SEVEN_DAYS_MS;
  }

  if (expiresAtMs === null) {
    return {
      isFeatured: false,
      sortTimestampMs: 0,
      expiresAtMs: 0,
      daysRemaining: 0,
      badgeLabel: '',
    };
  }

  // Must not be expired and must have started reasonably (guards corrupt far-future timestamps)
  const effectiveStart = startMs ?? expiresAtMs - SEVEN_DAYS_MS;
  const isFeatured = nowMs <= expiresAtMs && expiresAtMs - nowMs <= SEVEN_DAYS_MS + ONE_DAY_MS;

  if (!isFeatured) {
    return {
      isFeatured: false,
      sortTimestampMs: effectiveStart,
      expiresAtMs,
      daysRemaining: 0,
      badgeLabel: '',
    };
  }

  const remainingMs = Math.max(0, expiresAtMs - nowMs);
  const daysRemaining = Math.max(1, Math.min(7, Math.ceil(remainingMs / ONE_DAY_MS)));

  return {
    isFeatured: true,
    sortTimestampMs: effectiveStart,
    expiresAtMs,
    daysRemaining,
    badgeLabel: `NEW · ${daysRemaining}d Top`,
  };
}

/**
 * Keeps all businesses/items currently inside their 7-day launch window at the very top
 * (newest first), while preserving original relative order for older/seeded entries below.
 */
export function sortWithSevenDayTop<T>(
  items: readonly T[],
  getMeta: (item: T) => NewBusinessTimestamps | null | undefined,
  nowMs = Date.now()
): T[] {
  const decorated = items.map((item, idx) => ({
    item,
    idx,
    promo: getNewBusinessPromoStatus(getMeta(item), nowMs),
  }));

  decorated.sort((a, b) => {
    if (a.promo.isFeatured !== b.promo.isFeatured) {
      return a.promo.isFeatured ? -1 : 1;
    }
    if (a.promo.isFeatured && b.promo.isFeatured) {
      if (b.promo.sortTimestampMs !== a.promo.sortTimestampMs) {
        return b.promo.sortTimestampMs - a.promo.sortTimestampMs;
      }
    }
    return a.idx - b.idx;
  });

  return decorated.map((d) => d.item);
}
