import { useEffect, useState } from 'react';

export interface GoogleMapsClientConfig {
  apiKey: string;
  quotaExceeded: boolean;
}

let cachedApiKey: string | null = null;
let pendingFetch: Promise<string> | null = null;

function readInitialApiKey(): string {
  const envKey = String(import.meta.env?.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (envKey) {
    cachedApiKey = envKey;
    return envKey;
  }
  return cachedApiKey || '';
}

function readQuotaFlag(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded);
}

export function notifyGmpQuotaExceeded(): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as { __gmpQuotaExceeded?: boolean };
  if (!win.__gmpQuotaExceeded) {
    win.__gmpQuotaExceeded = true;
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

async function fetchServerMapsKey(): Promise<string> {
  if (cachedApiKey !== null) return cachedApiKey;
  if (!pendingFetch) {
    pendingFetch = fetch('/api/config/maps')
      .then(async (res) => {
        if (!res.ok) return 'osm-free';
        const data = (await res.json().catch(() => ({}))) as { apiKey?: string };
        const key = String(data.apiKey || '').trim() || 'osm-free';
        cachedApiKey = key;
        return key;
      })
      .catch(() => {
        cachedApiKey = 'osm-free';
        return 'osm-free';
      })
      .finally(() => {
        pendingFetch = null;
      });
  }
  return pendingFetch;
}

export function useGoogleMapsClientConfig(): GoogleMapsClientConfig {
  const [apiKey, setApiKey] = useState<string>(() => readInitialApiKey());
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(() => readQuotaFlag());

  useEffect(() => {
    let active = true;
    if (!apiKey) {
      void fetchServerMapsKey().then((resolvedKey) => {
        if (active) setApiKey(resolvedKey);
      });
    }

    const onQuotaExceeded = () => {
      if (active) setQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    if (readQuotaFlag()) {
      setQuotaExceeded(true);
    }

    return () => {
      active = false;
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, [apiKey]);

  return { apiKey, quotaExceeded };
}
