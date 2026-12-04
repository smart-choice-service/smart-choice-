// Deduplicated `/api/bootstrap` client so concurrent boot hydrations
// share a single HTTP request instead of fetching 180 KB multiple times.

let inFlightBootstrapPromise: Promise<Record<string, unknown> | null> | null = null;
let cachedBootstrapPayload: Record<string, unknown> | null = null;
let cachedBootstrapAt = 0;

export async function fetchSharedBootstrapData(options?: {
  force?: boolean;
  maxAgeMs?: number;
}): Promise<Record<string, unknown> | null> {
  if (typeof window === 'undefined') return null;
  const maxAgeMs = options?.maxAgeMs ?? 12_000;
  const now = Date.now();
  if (!options?.force && cachedBootstrapPayload && now - cachedBootstrapAt < maxAgeMs) {
    return cachedBootstrapPayload;
  }
  if (inFlightBootstrapPromise) {
    return inFlightBootstrapPromise;
  }

  inFlightBootstrapPromise = (async () => {
    try {
      const res = await fetch('/api/bootstrap', { credentials: 'include' });
      if (!res.ok) return null;
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (data && typeof data === 'object') {
        cachedBootstrapPayload = data;
        cachedBootstrapAt = Date.now();
        return data;
      }
      return null;
    } catch {
      return null;
    } finally {
      inFlightBootstrapPromise = null;
    }
  })();

  return inFlightBootstrapPromise;
}

export function invalidateSharedBootstrapCache(): void {
  cachedBootstrapAt = 0;
  cachedBootstrapPayload = null;
}
