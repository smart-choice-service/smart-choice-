import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_COUNTRY, findCountryByCode } from '../data/countriesData';
import {
  TAXI_FLEET_CLASSES,
  TaxiClassOption,
} from '../data/servicesData';
import { creditSuperAppWalletAllowed } from './customerWalletLedger';
import type { PaymentMethodOption } from './serviceFinanceTypes';
import { subscribeSseEvent } from './sharedSseClient';
import {
  auth,
  saveOrderOrRequestToFirestore,
  updateOrderStatusInFirestore,
} from '../firebase';

export type TaxiRideStatus =
  | 'searching'
  | 'assigned'
  | 'arriving'
  | 'on_trip'
  | 'completed'
  | 'cancelled';

export interface TaxiRideRecord {
  id: string;
  bookingPin: string;
  countryCode: string;
  riderName?: string;
  riderPhone?: string;
  pickup: string;
  dropoff: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  distanceKm: number;
  durationMins: number;
  perKmRateAed?: number;
  taxiClassId: TaxiClassOption['id'];
  taxiClassName: string;
  taxiImageUrl: string;
  timingMode: 'now' | 'airport' | 'scheduled';
  scheduledAt?: string;
  flightNumber?: string;
  paymentMethod: PaymentMethodOption;
  promoCode?: string;
  baseFareAed: number;
  distanceFareAed: number;
  airportFeeAed: number;
  discountAed: number;
  vatPct?: number;
  vatAed: number;
  totalAed: number;
  status: TaxiRideStatus;
  captainName: string;
  captainPhone: string;
  captainRating: string;
  vehicleModel: string;
  plateNumber: string;
  createdAt: string;
  createdAtIso?: string;
  passengerRating?: number;
}

export type TaxiTimingMode = 'now' | 'scheduled';

export interface TaxiRideOptionConfig {
  id: TaxiTimingMode;
  label: string;
  icon: string;
  enabled: boolean;
}

export interface TaxiPaymentMethodConfig {
  id: PaymentMethodOption;
  label: string;
  enabled: boolean;
}

export const DEFAULT_TAXI_RIDE_OPTIONS: TaxiRideOptionConfig[] = [
  { id: 'now', label: 'Ride Now', icon: 'bolt', enabled: true },
  { id: 'scheduled', label: 'Schedule', icon: 'schedule', enabled: true },
];

export const DEFAULT_TAXI_PAYMENT_METHODS: TaxiPaymentMethodConfig[] = [
  { id: 'Cash', label: 'Cash', enabled: true },
  { id: 'Card', label: 'Card', enabled: true },
  { id: 'Apple Pay', label: 'Apple Pay', enabled: true },
  { id: 'Wallet', label: 'Wallet', enabled: true },
  { id: 'Mobile Pay', label: 'Mobile Payment', enabled: true },
];

export interface TaxiFleetClassRate extends TaxiClassOption {
  enabled: boolean;
}

export interface TaxiCountryRateConfig {
  countryCode: string;
  currencyCode: string;
  vatPct: number;
  classes: TaxiFleetClassRate[];
  updatedAt: string;
}

export interface TaxiFleetRatesConfig {
  airportFeeAed: number;
  vatPct: number;
  classes: TaxiFleetClassRate[];
  ratesByCountry?: Record<string, TaxiCountryRateConfig>;
  rideOptions: TaxiRideOptionConfig[];
  paymentMethods: TaxiPaymentMethodConfig[];
  updatedAt: string;
}

export interface TaxiReferralUserProfile {
  userKey: string;
  userName: string;
  userPhone: string;
  referralCode: string;
  referredByCode?: string;
  invitedCount: number;
  totalEarnedAed: number;
  withdrawnAed: number;
  availableBonusAed: number;
  createdAt: string;
  updatedAt: string;
}

export type TaxiReferralWithdrawMethod =
  | 'Smart Choice Wallet'
  | 'Bank Transfer'
  | 'Mobile Account';

export type TaxiReferralWithdrawStatus = 'Pending' | 'Approved' | 'Paid' | 'Rejected';

export interface TaxiReferralWithdrawalRequest {
  id: string;
  userKey: string;
  userName: string;
  userPhone: string;
  userEmail?: string;
  userIdNumber?: string;
  referralCode: string;
  amountAed: number;
  method: TaxiReferralWithdrawMethod;
  accountDetail: string;
  status: TaxiReferralWithdrawStatus;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaxiReferralStoreState {
  rewardPerInviteAed: number;
  inviteeWelcomeBonusAed: number;
  minWithdrawAed: number;
  profiles: TaxiReferralUserProfile[];
  withdrawals: TaxiReferralWithdrawalRequest[];
}

export const TAXI_RIDES_STORAGE_KEY = 'sc_taxi_rides_v1';
export const TAXI_FLEET_RATES_KEY = 'sc_taxi_fleet_rates_v1';
export const TAXI_REFERRALS_KEY = 'sc_taxi_referrals_v1';
export const TAXI_STORE_UPDATED_EVENT = 'sc-taxi-store-updated';

const TAXI_RATES_BROADCAST_CHANNEL = 'sc_taxi_rates_sync_v1';
let taxiRatesChannel: BroadcastChannel | null = null;
let taxiRatesSseSubscribed = false;
let taxiRatesLastHydratedAt = 0;
let taxiRatesHydrateInFlight: Promise<TaxiFleetRatesConfig | null> | null = null;

function emitTaxiStoreUpdated(scope: 'rides' | 'rates' | 'referrals' | 'all' = 'all'): void {
  try {
    window.dispatchEvent(new CustomEvent(TAXI_STORE_UPDATED_EVENT, { detail: { scope } }));
  } catch {
    // ignore SSR/dispatch errors
  }
}

function sanitizeClassesList(
  incomingClasses: Partial<TaxiFleetClassRate>[] | undefined,
  fallbackClasses: TaxiFleetClassRate[]
): TaxiFleetClassRate[] {
  const incomingMap = new Map<string, Partial<TaxiFleetClassRate>>();
  if (Array.isArray(incomingClasses)) {
    for (const c of incomingClasses) {
      if (c && typeof c.id === 'string') {
        incomingMap.set(c.id, c);
      }
    }
  }
  const result = fallbackClasses.map((baseCls) => {
    const ov = incomingMap.get(baseCls.id);
    if (!ov) return { ...baseCls };
    return {
      ...baseCls,
      name: typeof ov.name === 'string' && ov.name.trim() ? ov.name.trim() : baseCls.name,
      tagline:
        typeof ov.tagline === 'string' && ov.tagline.trim() ? ov.tagline.trim() : baseCls.tagline,
      imageUrl:
        typeof ov.imageUrl === 'string' &&
        ov.imageUrl.trim() &&
        !(baseCls.id === 'bike-taxi' && ov.imageUrl.trim() === '/assets/aistudio/Bike_eca3edff.jpg')
          ? ov.imageUrl.trim()
          : baseCls.imageUrl,
      seats:
        typeof ov.seats === 'number' && Number.isFinite(ov.seats)
          ? Math.max(1, Math.round(ov.seats))
          : baseCls.seats,
      bags:
        typeof ov.bags === 'number' && Number.isFinite(ov.bags)
          ? Math.max(0, Math.round(ov.bags))
          : baseCls.bags,
      baseFareAed:
        typeof ov.baseFareAed === 'number' && Number.isFinite(ov.baseFareAed)
          ? Math.max(0, Math.round(ov.baseFareAed * 100) / 100)
          : baseCls.baseFareAed,
      perKmAed:
        typeof ov.perKmAed === 'number' && Number.isFinite(ov.perKmAed)
          ? Math.max(0, Math.round(ov.perKmAed * 100) / 100)
          : baseCls.perKmAed,
      etaMins:
        typeof ov.etaMins === 'number' && Number.isFinite(ov.etaMins)
          ? Math.max(1, Math.round(ov.etaMins))
          : baseCls.etaMins,
      enabled: typeof ov.enabled === 'boolean' ? ov.enabled : baseCls.enabled,
    };
  });
  if (!result.some((c) => c.enabled) && result[0]) {
    result[0].enabled = true;
  }
  return result;
}

export function getCountryDefaultCurrencyCode(countryCode?: string | null): string {
  const upper = (countryCode || '').trim().toUpperCase();
  if (!upper || upper === 'ALL') return DEFAULT_COUNTRY.currency;
  const found = findCountryByCode(upper);
  return (found?.currency || DEFAULT_COUNTRY.currency).toUpperCase();
}

export function getDefaultTaxiFleetRatesConfig(): TaxiFleetRatesConfig {
  return {
    airportFeeAed: 0,
    vatPct: 0,
    classes: TAXI_FLEET_CLASSES.map((c) => ({ ...c, enabled: true })),
    ratesByCountry: {},
    rideOptions: DEFAULT_TAXI_RIDE_OPTIONS.map((o) => ({ ...o })),
    paymentMethods: DEFAULT_TAXI_PAYMENT_METHODS.map((m) => ({ ...m })),
    updatedAt: '',
  };
}

function normalizeTaxiFleetRatesConfig(
  parsed: Partial<TaxiFleetRatesConfig> | null | undefined
): TaxiFleetRatesConfig {
  const def = getDefaultTaxiFleetRatesConfig();
  if (!parsed || typeof parsed !== 'object') return def;

  const savedRideMap = new Map<string, TaxiRideOptionConfig>();
  if (Array.isArray(parsed.rideOptions)) {
    for (const ro of parsed.rideOptions) {
      if (ro && (ro.id === 'now' || ro.id === 'scheduled')) {
        savedRideMap.set(ro.id, ro);
      }
    }
  }
  const savedPayMap = new Map<string, TaxiPaymentMethodConfig>();
  if (Array.isArray(parsed.paymentMethods)) {
    for (const pm of parsed.paymentMethods) {
      if (pm && typeof pm.id === 'string') {
        savedPayMap.set(pm.id, pm);
      }
    }
  }
  const safeVatPct =
    typeof parsed.vatPct === 'number' && Number.isFinite(parsed.vatPct)
      ? Math.min(100, Math.max(0, Math.round(parsed.vatPct * 100) / 100))
      : def.vatPct;

  const normalizedClasses = sanitizeClassesList(parsed.classes, def.classes);

  const normalizedRatesByCountry: Record<string, TaxiCountryRateConfig> = {};
  if (parsed.ratesByCountry && typeof parsed.ratesByCountry === 'object') {
    for (const [rawCode, entry] of Object.entries(parsed.ratesByCountry)) {
      const code = rawCode.trim().toUpperCase();
      if (!code || !entry || typeof entry !== 'object') continue;
      const entryVat =
        typeof entry.vatPct === 'number' && Number.isFinite(entry.vatPct)
          ? Math.min(100, Math.max(0, Math.round(entry.vatPct * 100) / 100))
          : safeVatPct;
      const entryCurrency =
        typeof entry.currencyCode === 'string' && entry.currencyCode.trim()
          ? entry.currencyCode.trim().toUpperCase()
          : getCountryDefaultCurrencyCode(code);
      normalizedRatesByCountry[code] = {
        countryCode: code,
        currencyCode: entryCurrency,
        vatPct: entryVat,
        classes: sanitizeClassesList(entry.classes, normalizedClasses),
        updatedAt:
          typeof entry.updatedAt === 'string'
            ? entry.updatedAt
            : typeof parsed.updatedAt === 'string'
              ? parsed.updatedAt
              : '',
      };
    }
  }

  const sanitizedRideOptions = def.rideOptions.map((baseRo) => {
    const ov = savedRideMap.get(baseRo.id);
    if (!ov) return baseRo;
    return {
      ...baseRo,
      label: typeof ov.label === 'string' && ov.label.trim() ? ov.label.trim() : baseRo.label,
      enabled: typeof ov.enabled === 'boolean' ? ov.enabled : baseRo.enabled,
    };
  });
  if (!sanitizedRideOptions.some((o) => o.enabled) && sanitizedRideOptions[0]) {
    sanitizedRideOptions[0].enabled = true;
  }

  const sanitizedPaymentMethods = def.paymentMethods.map((basePm) => {
    const ov = savedPayMap.get(basePm.id);
    if (!ov) return basePm;
    return {
      ...basePm,
      label: typeof ov.label === 'string' && ov.label.trim() ? ov.label.trim() : basePm.label,
      enabled: typeof ov.enabled === 'boolean' ? ov.enabled : basePm.enabled,
    };
  });
  if (!sanitizedPaymentMethods.some((m) => m.enabled) && sanitizedPaymentMethods[0]) {
    sanitizedPaymentMethods[0].enabled = true;
  }

  return {
    airportFeeAed: 0,
    vatPct: safeVatPct,
    classes: normalizedClasses,
    ratesByCountry: normalizedRatesByCountry,
    rideOptions: sanitizedRideOptions,
    paymentMethods: sanitizedPaymentMethods,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
  };
}

export function getTaxiFleetRatesConfig(): TaxiFleetRatesConfig {
  const def = getDefaultTaxiFleetRatesConfig();
  try {
    const raw = window.localStorage.getItem(TAXI_FLEET_RATES_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<TaxiFleetRatesConfig>;
    return normalizeTaxiFleetRatesConfig(parsed);
  } catch {
    return def;
  }
}

export function resolveTaxiRatesForCountry(
  config: TaxiFleetRatesConfig,
  countryCode?: string | null,
  fallbackCurrencyCode?: string | null
): {
  countryCode: string;
  currencyCode: string;
  vatPct: number;
  classes: TaxiFleetClassRate[];
  isCountryConfigured: boolean;
  updatedAt: string;
} {
  const upperCode = (countryCode || 'ALL').trim().toUpperCase() || 'ALL';
  const map = config.ratesByCountry ?? {};
  const specific = upperCode !== 'ALL' ? map[upperCode] : undefined;
  const globalOverride = map['ALL'];

  const fallbackCur = (
    fallbackCurrencyCode || getCountryDefaultCurrencyCode(upperCode)
  ).toUpperCase();

  if (specific) {
    return {
      countryCode: upperCode,
      currencyCode: (specific.currencyCode || fallbackCur).toUpperCase(),
      vatPct:
        typeof specific.vatPct === 'number' && Number.isFinite(specific.vatPct)
          ? specific.vatPct
          : config.vatPct,
      classes:
        Array.isArray(specific.classes) && specific.classes.length > 0
          ? specific.classes
          : config.classes,
      isCountryConfigured: true,
      updatedAt: specific.updatedAt || config.updatedAt,
    };
  }

  if (globalOverride && upperCode === 'ALL') {
    return {
      countryCode: 'ALL',
      currencyCode: (globalOverride.currencyCode || fallbackCur).toUpperCase(),
      vatPct:
        typeof globalOverride.vatPct === 'number' && Number.isFinite(globalOverride.vatPct)
          ? globalOverride.vatPct
          : config.vatPct,
      classes:
        Array.isArray(globalOverride.classes) && globalOverride.classes.length > 0
          ? globalOverride.classes
          : config.classes,
      isCountryConfigured: Boolean(globalOverride.updatedAt),
      updatedAt: globalOverride.updatedAt || config.updatedAt,
    };
  }

  const baseClasses =
    globalOverride && Array.isArray(globalOverride.classes) && globalOverride.classes.length > 0
      ? globalOverride.classes
      : config.classes;
  const baseVat =
    globalOverride && typeof globalOverride.vatPct === 'number' && Number.isFinite(globalOverride.vatPct)
      ? globalOverride.vatPct
      : config.vatPct;

  return {
    countryCode: upperCode,
    currencyCode: fallbackCur,
    vatPct: baseVat,
    classes: baseClasses,
    isCountryConfigured: false,
    updatedAt: globalOverride?.updatedAt || config.updatedAt,
  };
}

function applyRemoteTaxiFleetRates(rawConfig: Partial<TaxiFleetRatesConfig>): TaxiFleetRatesConfig {
  const normalized = normalizeTaxiFleetRatesConfig(rawConfig);
  const current = getTaxiFleetRatesConfig();
  if (
    current.updatedAt &&
    normalized.updatedAt &&
    current.updatedAt > normalized.updatedAt
  ) {
    return current;
  }
  if (current.updatedAt && !normalized.updatedAt) {
    return current;
  }
  if (JSON.stringify(current) === JSON.stringify(normalized)) {
    return current;
  }
  try {
    window.localStorage.setItem(TAXI_FLEET_RATES_KEY, JSON.stringify(normalized));
    emitTaxiStoreUpdated('rates');
  } catch {
    // ignore storage errors
  }
  return normalized;
}

function broadcastTaxiRatesLocally(config: TaxiFleetRatesConfig): void {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
  try {
    if (!taxiRatesChannel) {
      taxiRatesChannel = new BroadcastChannel(TAXI_RATES_BROADCAST_CHANNEL);
    }
    taxiRatesChannel.postMessage({ type: 'taxi:rates-updated', config });
  } catch {
    // ignore BroadcastChannel errors
  }
}

async function pushTaxiFleetRatesToServer(config: TaxiFleetRatesConfig): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const res = await fetch('/api/taxi/rates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config }),
    });
    if (res.ok) {
      const data = (await res.json()) as { config?: Partial<TaxiFleetRatesConfig> };
      if (data?.config) {
        applyRemoteTaxiFleetRates(data.config);
      }
    }
  } catch {
    // non-fatal offline fallback
  }
}

export async function hydrateTaxiFleetRatesFromServer(
  force = false
): Promise<TaxiFleetRatesConfig | null> {
  if (typeof window === 'undefined') return null;
  if (!force && Date.now() - taxiRatesLastHydratedAt < 1200) {
    return getTaxiFleetRatesConfig();
  }
  if (taxiRatesHydrateInFlight) return taxiRatesHydrateInFlight;

  taxiRatesHydrateInFlight = (async () => {
    try {
      const res = await fetch('/api/taxi/rates', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        initialized?: boolean;
        config?: Partial<TaxiFleetRatesConfig> | null;
      };
      taxiRatesLastHydratedAt = Date.now();
      if (data.initialized && data.config) {
        return applyRemoteTaxiFleetRates(data.config);
      }
      return getTaxiFleetRatesConfig();
    } catch {
      return null;
    } finally {
      taxiRatesHydrateInFlight = null;
    }
  })();

  return taxiRatesHydrateInFlight;
}

export function ensureTaxiRatesRealtimeSync(): void {
  if (typeof window === 'undefined') return;

  if (!taxiRatesChannel && 'BroadcastChannel' in window) {
    try {
      taxiRatesChannel = new BroadcastChannel(TAXI_RATES_BROADCAST_CHANNEL);
      taxiRatesChannel.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as { type?: string; config?: Partial<TaxiFleetRatesConfig> };
        if (msg?.type === 'taxi:rates-updated' && msg.config) {
          applyRemoteTaxiFleetRates(msg.config);
        }
      };
    } catch {
      taxiRatesChannel = null;
    }
  }

  if (!taxiRatesSseSubscribed) {
    taxiRatesSseSubscribed = true;
    const unsubTaxiSse = subscribeSseEvent('taxi:rates-updated', (ev) => {
      try {
        const payload = JSON.parse(String(ev.data || '{}')) as {
          config?: Partial<TaxiFleetRatesConfig>;
        };
        if (payload?.config) {
          applyRemoteTaxiFleetRates(payload.config);
        } else {
          void hydrateTaxiFleetRatesFromServer(true);
        }
      } catch {
        void hydrateTaxiFleetRatesFromServer(true);
      }
    });
    window.addEventListener(
      'pagehide',
      () => {
        unsubTaxiSse();
        if (taxiRatesChannel) {
          try {
            taxiRatesChannel.close();
          } catch {
            // ignore
          }
          taxiRatesChannel = null;
        }
        taxiRatesSseSubscribed = false;
      },
      { once: true }
    );
  }
}

export function saveTaxiFleetRatesConfig(next: TaxiFleetRatesConfig): TaxiFleetRatesConfig {
  const sanitized = normalizeTaxiFleetRatesConfig({
    ...next,
    updatedAt: new Date().toISOString(),
  });
  try {
    window.localStorage.setItem(TAXI_FLEET_RATES_KEY, JSON.stringify(sanitized));
    emitTaxiStoreUpdated('rates');
  } catch {
    // ignore storage errors
  }
  broadcastTaxiRatesLocally(sanitized);
  void pushTaxiFleetRatesToServer(sanitized);
  return sanitized;
}

export function saveTaxiCountryRates(params: {
  countryCode: string;
  currencyCode: string;
  vatPct: number;
  classes: TaxiFleetClassRate[];
  rideOptions?: TaxiRideOptionConfig[];
  paymentMethods?: TaxiPaymentMethodConfig[];
}): TaxiFleetRatesConfig {
  const current = getTaxiFleetRatesConfig();
  const upperCode = (params.countryCode || 'ALL').trim().toUpperCase() || 'ALL';
  const cleanCurrency = (
    params.currencyCode || getCountryDefaultCurrencyCode(upperCode)
  )
    .trim()
    .toUpperCase();
  const safeVat = Math.min(
    100,
    Math.max(0, Math.round((Number(params.vatPct) || 0) * 100) / 100)
  );
  const sanitizedClasses = sanitizeClassesList(params.classes, current.classes);
  const nowIso = new Date().toISOString();

  const nextRatesByCountry: Record<string, TaxiCountryRateConfig> = {
    ...(current.ratesByCountry ?? {}),
    [upperCode]: {
      countryCode: upperCode,
      currencyCode: cleanCurrency,
      vatPct: safeVat,
      classes: sanitizedClasses,
      updatedAt: nowIso,
    },
  };

  const nextConfig: TaxiFleetRatesConfig = {
    ...current,
    vatPct: upperCode === 'ALL' ? safeVat : current.vatPct,
    classes: upperCode === 'ALL' ? sanitizedClasses : current.classes,
    ratesByCountry: nextRatesByCountry,
    ...(params.rideOptions ? { rideOptions: params.rideOptions } : {}),
    ...(params.paymentMethods ? { paymentMethods: params.paymentMethods } : {}),
    updatedAt: nowIso,
  };

  return saveTaxiFleetRatesConfig(nextConfig);
}

export function updateTaxiVatPct(vatPct: number, countryCode?: string): TaxiFleetRatesConfig {
  const current = getTaxiFleetRatesConfig();
  const safeVat = Number.isFinite(vatPct)
    ? Math.min(100, Math.max(0, Math.round(vatPct * 100) / 100))
    : current.vatPct;
  const upperCode = (countryCode || 'ALL').trim().toUpperCase();
  if (upperCode && upperCode !== 'ALL') {
    const resolved = resolveTaxiRatesForCountry(current, upperCode);
    return saveTaxiCountryRates({
      countryCode: upperCode,
      currencyCode: resolved.currencyCode,
      vatPct: safeVat,
      classes: resolved.classes,
    });
  }
  return saveTaxiFleetRatesConfig({
    ...current,
    vatPct: safeVat,
  });
}

export function resetTaxiFleetRatesConfig(): TaxiFleetRatesConfig {
  const def = {
    ...getDefaultTaxiFleetRatesConfig(),
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(TAXI_FLEET_RATES_KEY, JSON.stringify(def));
    emitTaxiStoreUpdated('rates');
  } catch {
    // ignore
  }
  broadcastTaxiRatesLocally(def);
  void pushTaxiFleetRatesToServer(def);
  return def;
}

export function parseCleanTaxiSummary(rawSummary?: string, rawAddress?: string): {
  pickup: string;
  dropoff: string;
  taxiClassName?: string;
  distanceKm?: number;
} {
  let summary = (rawSummary || '').trim();
  const address = (rawAddress || '').trim();

  let taxiClassName: string | undefined;
  const classMatch = summary.match(/^Taxi\s*\(([^)]+)\)\s*:?\s*/i);
  if (classMatch) {
    taxiClassName = classMatch[1].trim();
    summary = summary.slice(classMatch[0].length).trim();
  }

  let distanceKm: number | undefined;
  const kmMatch = summary.match(/\((\d+(?:\.\d+)?)\s*km\)\s*$/i);
  if (kmMatch) {
    const parsedKm = Number(kmMatch[1]);
    if (Number.isFinite(parsedKm) && parsedKm > 0) {
      distanceKm = parsedKm;
    }
    summary = summary.slice(0, kmMatch.index).trim();
  }

  const routeCandidate =
    address.includes('→') || address.includes('->')
      ? address
      : summary.includes('→') || summary.includes('->')
        ? summary
        : '';

  if (routeCandidate) {
    const parts = routeCandidate
      .replace(/^Taxi\s*\([^)]+\)\s*:?\s*/i, '')
      .replace(/\s*\(\d+(?:\.\d+)?\s*km\)\s*$/i, '')
      .split(/\s*(?:→|->)\s*/);
    const p = (parts[0] || '').trim();
    const d = (parts.slice(1).join(' → ') || '').trim();
    if (p && d) {
      return { pickup: p, dropoff: d, taxiClassName, distanceKm };
    }
  }

  return {
    pickup: address || 'Customer Pickup',
    dropoff: summary || 'Destination',
    taxiClassName,
    distanceKm,
  };
}

export function normalizeTaxiRideRecord(ride: TaxiRideRecord): TaxiRideRecord {
  const cleanClass =
    (ride.taxiClassName || 'City Taxi')
      .replace(/^Taxi\s*\(([^)]+)\)\s*:?$/i, '$1')
      .trim() || 'City Taxi';

  let pickup = (ride.pickup || '').trim();
  let dropoff = (ride.dropoff || '').trim();
  let distanceKm = ride.distanceKm;

  const isLegacyCorrupted =
    /^Taxi\s*\(/i.test(dropoff) ||
    dropoff.includes('→') ||
    dropoff.includes('->') ||
    pickup.includes('→') ||
    pickup.includes('->');

  if (isLegacyCorrupted) {
    const parsed = parseCleanTaxiSummary(dropoff, pickup);
    pickup = parsed.pickup;
    dropoff = parsed.dropoff;
    if (parsed.distanceKm && (!distanceKm || distanceKm === 5)) {
      distanceKm = parsed.distanceKm;
    }
  }

  return {
    ...ride,
    pickup,
    dropoff,
    distanceKm,
    taxiClassName: cleanClass,
  };
}

function taxiRideQualityScore(r: TaxiRideRecord): number {
  let score = 0;
  if (r.pickup && !r.pickup.includes('→') && !r.pickup.includes('->')) score += 4;
  if (
    r.dropoff &&
    !/^Taxi\s*\(/i.test(r.dropoff) &&
    !r.dropoff.includes('→') &&
    !r.dropoff.includes('->')
  ) {
    score += 4;
  }
  if (r.bookingPin && r.bookingPin !== '0000') score += 2;
  if (r.captainName && r.captainName !== 'Taxi Captain') score += 1;
  return score;
}

export function dedupeTaxiRides(rides: TaxiRideRecord[]): TaxiRideRecord[] {
  const indexById = new Map<string, number>();
  const indexByFingerprint = new Map<string, number>();
  const result: TaxiRideRecord[] = [];
  for (const raw of rides) {
    if (!raw || !raw.id) continue;
    const rawNormalizedId = String(raw.id).trim().replace(/^#+/, '');
    if (!rawNormalizedId) continue;
    const cleaned = normalizeTaxiRideRecord({ ...raw, id: rawNormalizedId });
    const normIdKey = rawNormalizedId.toUpperCase();
    const minuteStamp = cleaned.createdAtIso
      ? cleaned.createdAtIso.slice(0, 16)
      : (cleaned.createdAt || '').trim().toLowerCase();
    const fpKey = `${(cleaned.pickup || '').trim().toLowerCase()}|${(cleaned.dropoff || '').trim().toLowerCase()}|${(cleaned.taxiClassName || '').trim().toLowerCase()}|${Number(cleaned.totalAed || 0).toFixed(2)}|${minuteStamp}`;
    const existingIdx =
      indexById.get(normIdKey) ?? (minuteStamp ? indexByFingerprint.get(fpKey) : undefined);
    if (existingIdx === undefined) {
      const nextIdx = result.length;
      indexById.set(normIdKey, nextIdx);
      if (minuteStamp) indexByFingerprint.set(fpKey, nextIdx);
      result.push(cleaned);
    } else {
      const existing = result[existingIdx];
      const best =
        taxiRideQualityScore(cleaned) > taxiRideQualityScore(existing)
          ? {
              ...cleaned,
              status: existing.status !== 'searching' ? existing.status : cleaned.status,
              passengerRating: existing.passengerRating ?? cleaned.passengerRating,
            }
          : {
              ...existing,
              status: cleaned.status !== 'searching' ? cleaned.status : existing.status,
              passengerRating: cleaned.passengerRating ?? existing.passengerRating,
            };
      result[existingIdx] = best;
    }
  }
  return result;
}

export function getTaxiRides(): TaxiRideRecord[] {
  try {
    const raw = window.localStorage.getItem(TAXI_RIDES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return dedupeTaxiRides(parsed as TaxiRideRecord[]);
  } catch {
    return [];
  }
}

export function saveTaxiRides(rides: TaxiRideRecord[]): void {
  try {
    const deduped = dedupeTaxiRides(rides).slice(0, 60);
    window.localStorage.setItem(TAXI_RIDES_STORAGE_KEY, JSON.stringify(deduped));
    emitTaxiStoreUpdated('rides');
  } catch {
    // ignore
  }
}

export function updateTaxiRideStatusAdmin(rideId: string, status: TaxiRideStatus): TaxiRideRecord[] {
  const current = getTaxiRides();
  const next = dedupeTaxiRides(current.map((r) => (r.id === rideId ? { ...r, status } : r)));
  saveTaxiRides(next);
  return next;
}

function normalizeUserKey(rawKey: string, userPhone?: string): string {
  const clean = (rawKey || userPhone || 'guest-rider').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  return clean || 'guestrider';
}

function buildDeterministicReferralCode(userName: string, userPhone: string, userKey: string): string {
  const digits = (userPhone || '').replace(/\D/g, '').slice(-4);
  const nameChars = (userName || 'SC')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3)
    .padEnd(2, 'X');
  let hash = 0;
  for (let i = 0; i < userKey.length; i += 1) {
    hash = (hash * 31 + userKey.charCodeAt(i)) % 9000;
  }
  const suffix = digits.length >= 4 ? digits : String(1000 + hash);
  return `TX-${nameChars}${suffix}`;
}

function getDefaultReferralStoreState(): TaxiReferralStoreState {
  const nowIso = new Date().toISOString();
  return {
    rewardPerInviteAed: 15,
    inviteeWelcomeBonusAed: 10,
    minWithdrawAed: 10,
    profiles: [
      {
        userKey: 'demoambassador01',
        userName: 'Bilal Ahmed',
        userPhone: '+971 50 778 4412',
        referralCode: 'TX-BI4412',
        invitedCount: 2,
        totalEarnedAed: 30,
        withdrawnAed: 0,
        availableBonusAed: 30,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    withdrawals: [],
  };
}

export function getTaxiReferralStoreState(): TaxiReferralStoreState {
  const def = getDefaultReferralStoreState();
  try {
    const raw = window.localStorage.getItem(TAXI_REFERRALS_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<TaxiReferralStoreState>;
    return {
      rewardPerInviteAed:
        typeof parsed.rewardPerInviteAed === 'number' && Number.isFinite(parsed.rewardPerInviteAed)
          ? Math.max(0, Math.round(parsed.rewardPerInviteAed * 100) / 100)
          : def.rewardPerInviteAed,
      inviteeWelcomeBonusAed:
        typeof parsed.inviteeWelcomeBonusAed === 'number' &&
        Number.isFinite(parsed.inviteeWelcomeBonusAed)
          ? Math.max(0, Math.round(parsed.inviteeWelcomeBonusAed * 100) / 100)
          : def.inviteeWelcomeBonusAed,
      minWithdrawAed:
        typeof parsed.minWithdrawAed === 'number' && Number.isFinite(parsed.minWithdrawAed)
          ? Math.max(1, Math.round(parsed.minWithdrawAed * 100) / 100)
          : def.minWithdrawAed,
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : def.profiles,
      withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : [],
    };
  } catch {
    return def;
  }
}

export function saveTaxiReferralStoreState(next: TaxiReferralStoreState): void {
  try {
    window.localStorage.setItem(TAXI_REFERRALS_KEY, JSON.stringify(next));
    emitTaxiStoreUpdated('referrals');
  } catch {
    // ignore storage errors
  }
}

export function ensureTaxiReferralProfile(params: {
  userId?: string;
  userName?: string;
  userPhone?: string;
}): TaxiReferralUserProfile {
  const userName = (params.userName || 'Smart Choice Rider').trim();
  const userPhone = (params.userPhone || 'Verified Rider').trim();
  const userKey = normalizeUserKey(params.userId || params.userPhone || userName, userPhone);
  const store = getTaxiReferralStoreState();
  const existing = store.profiles.find((p) => p.userKey === userKey);

  if (existing) {
    if (existing.userName !== userName || existing.userPhone !== userPhone) {
      const updated = { ...existing, userName, userPhone, updatedAt: new Date().toISOString() };
      saveTaxiReferralStoreState({
        ...store,
        profiles: store.profiles.map((p) => (p.userKey === userKey ? updated : p)),
      });
      return updated;
    }
    return existing;
  }

  let candidateCode = buildDeterministicReferralCode(userName, userPhone, userKey);
  if (store.profiles.some((p) => p.referralCode === candidateCode)) {
    candidateCode = `TX-${Math.floor(100000 + Math.random() * 899999)}`;
  }

  const nowIso = new Date().toISOString();
  const created: TaxiReferralUserProfile = {
    userKey,
    userName,
    userPhone,
    referralCode: candidateCode,
    invitedCount: 0,
    totalEarnedAed: 20, // starter referral welcome credit so user can test/withdraw right away too
    withdrawnAed: 0,
    availableBonusAed: 20,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  saveTaxiReferralStoreState({
    ...store,
    profiles: [created, ...store.profiles],
  });
  return created;
}

export function applyTaxiFriendReferralCode(params: {
  userKey: string;
  friendCode: string;
}): { ok: boolean; message: string } {
  const cleanCode = params.friendCode.trim().toUpperCase();
  if (!cleanCode || cleanCode.length < 4) {
    return { ok: false, message: 'Enter a valid referral code.' };
  }

  const store = getTaxiReferralStoreState();
  const myProfile = store.profiles.find((p) => p.userKey === params.userKey);
  if (!myProfile) {
    return { ok: false, message: 'Rider referral profile not found.' };
  }
  if (myProfile.referredByCode) {
    return { ok: false, message: `Referral code ${myProfile.referredByCode} already applied.` };
  }
  if (myProfile.referralCode.toUpperCase() === cleanCode) {
    return { ok: false, message: 'You cannot apply your own referral code.' };
  }

  const nowIso = new Date().toISOString();
  const matchedInviter = store.profiles.find(
    (p) => p.referralCode.toUpperCase() === cleanCode
  );
  const inviteeBonus = Math.max(0, Number(store.inviteeWelcomeBonusAed ?? 0));
  const inviterReward = Math.max(0, Number(store.rewardPerInviteAed ?? 0));

  const nextProfiles = store.profiles.map((p) => {
    if (p.userKey === myProfile.userKey) {
      return {
        ...p,
        referredByCode: cleanCode,
        totalEarnedAed: Math.round((p.totalEarnedAed + inviteeBonus) * 100) / 100,
        availableBonusAed: Math.round((p.availableBonusAed + inviteeBonus) * 100) / 100,
        updatedAt: nowIso,
      };
    }
    if (matchedInviter && p.userKey === matchedInviter.userKey) {
      return {
        ...p,
        invitedCount: p.invitedCount + 1,
        totalEarnedAed: Math.round((p.totalEarnedAed + inviterReward) * 100) / 100,
        availableBonusAed: Math.round((p.availableBonusAed + inviterReward) * 100) / 100,
        updatedAt: nowIso,
      };
    }
    return p;
  });

  saveTaxiReferralStoreState({
    ...store,
    profiles: nextProfiles,
  });

  return {
    ok: true,
    message:
      inviteeBonus > 0
        ? `Referral code ${cleanCode} applied! +${inviteeBonus} referral bonus added.`
        : `Referral code ${cleanCode} applied successfully!`,
  };
}

export function requestTaxiReferralWithdrawal(params: {
  userKey: string;
  amountAed: number;
  method: TaxiReferralWithdrawMethod;
  accountDetail: string;
  userEmail?: string;
  userIdNumber?: string;
}): { ok: boolean; message: string; request?: TaxiReferralWithdrawalRequest } {
  const store = getTaxiReferralStoreState();
  const profile = store.profiles.find((p) => p.userKey === params.userKey);
  if (!profile) {
    return { ok: false, message: 'Referral profile not initialized.' };
  }

  const amt = Math.round((Number(params.amountAed) || 0) * 100) / 100;
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, message: 'Please enter a valid withdrawal amount.' };
  }
  if (amt < store.minWithdrawAed) {
    return {
      ok: false,
      message: `Minimum referral withdrawal amount is ${store.minWithdrawAed}.`,
    };
  }
  if (amt > profile.availableBonusAed) {
    return {
      ok: false,
      message: `Amount exceeds your available referral bonus (${profile.availableBonusAed.toFixed(2)}).`,
    };
  }

  const detail = params.accountDetail.trim();
  if (params.method !== 'Smart Choice Wallet' && detail.length < 4) {
    return { ok: false, message: 'Please enter your Bank IBAN or Mobile Account number.' };
  }

  const nowIso = new Date().toISOString();
  const reqId = `TXWD-${Date.now().toString().slice(-6)}`;
  const newReq: TaxiReferralWithdrawalRequest = {
    id: reqId,
    userKey: profile.userKey,
    userName: profile.userName,
    userPhone: profile.userPhone,
    ...(params.userEmail?.trim() ? { userEmail: params.userEmail.trim() } : {}),
    ...(params.userIdNumber?.trim() ? { userIdNumber: params.userIdNumber.trim() } : {}),
    referralCode: profile.referralCode,
    amountAed: amt,
    method: params.method,
    accountDetail:
      params.method === 'Smart Choice Wallet'
        ? detail || `Smart Choice Wallet (${profile.userPhone})`
        : detail,
    status: 'Pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextProfiles = store.profiles.map((p) =>
    p.userKey === profile.userKey
      ? {
          ...p,
          availableBonusAed: Math.max(0, Math.round((p.availableBonusAed - amt) * 100) / 100),
          withdrawnAed: Math.round((p.withdrawnAed + amt) * 100) / 100,
          updatedAt: nowIso,
        }
      : p
  );

  saveTaxiReferralStoreState({
    ...store,
    profiles: nextProfiles,
    withdrawals: [newReq, ...store.withdrawals].slice(0, 80),
  });

  void saveOrderOrRequestToFirestore({
    orderId: newReq.id,
    userRole: 'customer',
    orderType: 'withdrawal',
    userName: newReq.userName,
    userMobile: (newReq.userPhone || auth.currentUser?.phoneNumber || '').trim(),
    userEmail: newReq.userEmail || auth.currentUser?.email || undefined,
    ...(newReq.userIdNumber ? { idNumber: newReq.userIdNumber } : {}),
    amount: newReq.amountAed,
    status: 'Pending',
    time: newReq.createdAt,
    serviceId: 'taxi',
    rawServiceId: 'taxi',
    serviceName: `Taxi Referral Withdraw (${newReq.method})`,
    summary: `Referral Withdraw · ${newReq.method} (${newReq.accountDetail})`,
    paymentMethod: newReq.method,
    withdrawScope: 'taxi_referral',
    destinationType: newReq.method,
    providerName: newReq.method,
    accountDetail: newReq.accountDetail,
    referralCode: newReq.referralCode,
    paidAmount: 0,
    remainingAmount: newReq.amountAed,
    createdAtIso: newReq.createdAt,
    updatedAtIso: newReq.updatedAt,
  });

  return {
    ok: true,
    message: `Referral withdraw request #${reqId} submitted to Admin for approval.`,
    request: newReq,
  };
}

export function mergeFirestoreTaxiReferralWithdrawals(
  remoteRequests: TaxiReferralWithdrawalRequest[]
): number {
  if (typeof window === 'undefined' || !Array.isArray(remoteRequests) || remoteRequests.length === 0) {
    return 0;
  }
  const store = getTaxiReferralStoreState();
  const byId = new Map<string, TaxiReferralWithdrawalRequest>();
  for (const w of store.withdrawals) {
    if (w?.id) byId.set(w.id, w);
  }
  let mergedCount = 0;
  for (const rw of remoteRequests) {
    if (!rw?.id) continue;
    const prev = byId.get(rw.id);
    const nextItem: TaxiReferralWithdrawalRequest = prev ? { ...prev, ...rw } : rw;
    if (!prev || prev.status !== nextItem.status || prev.amountAed !== nextItem.amountAed) {
      mergedCount += 1;
    }
    byId.set(rw.id, nextItem);
  }
  if (mergedCount > 0) {
    const sorted = Array.from(byId.values()).sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
    saveTaxiReferralStoreState({
      ...store,
      withdrawals: sorted.slice(0, 120),
    });
  }
  return mergedCount;
}

export function adminUpdateTaxiReferralWithdrawal(params: {
  requestId: string;
  nextStatus: TaxiReferralWithdrawStatus;
  adminNote?: string;
}): { ok: boolean; message: string } {
  const store = getTaxiReferralStoreState();
  const target = store.withdrawals.find((w) => w.id === params.requestId);
  if (!target) {
    return { ok: false, message: 'Withdrawal request not found.' };
  }
  if (target.status === 'Paid' || target.status === 'Rejected') {
    return { ok: false, message: `Request #${target.id} is already ${target.status}.` };
  }

  const nowIso = new Date().toISOString();
  let nextProfiles = store.profiles;

  // If rejected, refund the reserved referral bonus back to the rider
  if (params.nextStatus === 'Rejected') {
    nextProfiles = store.profiles.map((p) =>
      p.userKey === target.userKey
        ? {
            ...p,
            availableBonusAed: Math.round((p.availableBonusAed + target.amountAed) * 100) / 100,
            withdrawnAed: Math.max(0, Math.round((p.withdrawnAed - target.amountAed) * 100) / 100),
            updatedAt: nowIso,
          }
        : p
    );
  }

  // If marked Paid to Smart Choice Wallet, credit customer's wallet automatically
  if (params.nextStatus === 'Paid' && target.method === 'Smart Choice Wallet') {
    creditSuperAppWalletAllowed({
      category: 'bonus',
      amount: target.amountAed,
      subtitle: `Taxi Referral Withdraw #${target.id} (${target.referralCode})`,
    });
  }

  const nextWithdrawals = store.withdrawals.map((w) =>
    w.id === params.requestId
      ? {
          ...w,
          status: params.nextStatus,
          adminNote: params.adminNote ?? w.adminNote,
          updatedAt: nowIso,
        }
      : w
  );

  saveTaxiReferralStoreState({
    ...store,
    profiles: nextProfiles,
    withdrawals: nextWithdrawals,
  });

  void updateOrderStatusInFirestore(params.requestId, {
    status: params.nextStatus,
    ...(params.adminNote ? { adminNote: params.adminNote } : {}),
    updatedAtIso: nowIso,
  });

  return {
    ok: true,
    message:
      params.nextStatus === 'Paid' && target.method === 'Smart Choice Wallet'
        ? `Marked #${target.id} as Paid & credited to Smart Choice Wallet.`
        : `Referral withdrawal #${target.id} updated to ${params.nextStatus}.`,
  };
}

export function adminGrantTaxiReferralBonus(params: {
  userKey: string;
  amountAed: number;
  countAsInvite?: boolean;
}): { ok: boolean; message: string } {
  const amt = Math.round((Number(params.amountAed) || 0) * 100) / 100;
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, message: 'Enter a valid bonus amount.' };
  }
  const store = getTaxiReferralStoreState();
  const exists = store.profiles.some((p) => p.userKey === params.userKey);
  if (!exists) return { ok: false, message: 'Referral user not found.' };

  const nowIso = new Date().toISOString();
  saveTaxiReferralStoreState({
    ...store,
    profiles: store.profiles.map((p) =>
      p.userKey === params.userKey
        ? {
            ...p,
            invitedCount: params.countAsInvite ? p.invitedCount + 1 : p.invitedCount,
            totalEarnedAed: Math.round((p.totalEarnedAed + amt) * 100) / 100,
            availableBonusAed: Math.round((p.availableBonusAed + amt) * 100) / 100,
            updatedAt: nowIso,
          }
        : p
    ),
  });
  return { ok: true, message: `Added +${amt} referral bonus.` };
}

export function adminUpdateTaxiReferralSettings(params: {
  rewardPerInviteAed: number;
  inviteeWelcomeBonusAed: number;
  minWithdrawAed: number;
}): void {
  const store = getTaxiReferralStoreState();
  const nextReward = Number(params.rewardPerInviteAed);
  const nextWelcome = Number(params.inviteeWelcomeBonusAed);
  const nextMinWithdraw = Number(params.minWithdrawAed);
  saveTaxiReferralStoreState({
    ...store,
    rewardPerInviteAed: Number.isFinite(nextReward)
      ? Math.max(0, Math.round(nextReward * 100) / 100)
      : store.rewardPerInviteAed,
    inviteeWelcomeBonusAed: Number.isFinite(nextWelcome)
      ? Math.max(0, Math.round(nextWelcome * 100) / 100)
      : store.inviteeWelcomeBonusAed,
    minWithdrawAed: Number.isFinite(nextMinWithdraw)
      ? Math.max(1, Math.round(nextMinWithdraw * 100) / 100)
      : store.minWithdrawAed,
  });
}

export function useTaxiFleetRates() {
  const [config, setConfig] = useState<TaxiFleetRatesConfig>(() => getTaxiFleetRatesConfig());

  useEffect(() => {
    ensureTaxiRatesRealtimeSync();
    void hydrateTaxiFleetRatesFromServer();
    const sync = (ev?: Event) => {
      if (ev instanceof CustomEvent) {
        const scope = (ev.detail as { scope?: string } | undefined)?.scope;
        if (scope === 'rides' || scope === 'referrals') return;
      }
      const next = getTaxiFleetRatesConfig();
      setConfig((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    const onFocus = () => {
      void hydrateTaxiFleetRatesFromServer(true);
    };
    window.addEventListener(TAXI_STORE_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener(TAXI_STORE_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  return config;
}

export function useTaxiRidesStore() {
  const [rides, setRides] = useState<TaxiRideRecord[]>(() => getTaxiRides());

  useEffect(() => {
    const sync = () => setRides(getTaxiRides());
    window.addEventListener(TAXI_STORE_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TAXI_STORE_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return rides;
}

export function useTaxiReferralUser(params: {
  userId?: string;
  userName?: string;
  userPhone?: string;
}) {
  const [store, setStore] = useState<TaxiReferralStoreState>(() => getTaxiReferralStoreState());

  const userKey = useMemo(
    () =>
      normalizeUserKey(
        params.userId || params.userPhone || params.userName || 'guest-rider',
        params.userPhone
      ),
    [params.userId, params.userPhone, params.userName]
  );

  useEffect(() => {
    ensureTaxiReferralProfile(params);
    setStore(getTaxiReferralStoreState());
    const sync = () => setStore(getTaxiReferralStoreState());
    window.addEventListener(TAXI_STORE_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TAXI_STORE_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [userKey, params.userName, params.userPhone]);

  const profile = useMemo<TaxiReferralUserProfile>(() => {
    const found = store.profiles.find((p) => p.userKey === userKey);
    if (found) return found;
    const fallbackName = (params.userName || 'Smart Choice Rider').trim();
    const fallbackPhone = (params.userPhone || 'Verified Rider').trim();
    const nowIso = new Date().toISOString();
    return {
      userKey,
      userName: fallbackName,
      userPhone: fallbackPhone,
      referralCode: buildDeterministicReferralCode(fallbackName, fallbackPhone, userKey),
      invitedCount: 0,
      totalEarnedAed: 20,
      withdrawnAed: 0,
      availableBonusAed: 20,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }, [store.profiles, userKey, params.userName, params.userPhone]);

  const myWithdrawals = useMemo(
    () => store.withdrawals.filter((w) => w.userKey === userKey),
    [store.withdrawals, userKey]
  );

  return {
    profile,
    withdrawals: myWithdrawals,
    config: {
      rewardPerInviteAed: store.rewardPerInviteAed,
      inviteeWelcomeBonusAed: store.inviteeWelcomeBonusAed,
      minWithdrawAed: store.minWithdrawAed,
    },
  };
}

export function useAllTaxiReferralAdminData(): TaxiReferralStoreState {
  const [store, setStore] = useState<TaxiReferralStoreState>(() => getTaxiReferralStoreState());

  useEffect(() => {
    const sync = () => setStore(getTaxiReferralStoreState());
    window.addEventListener(TAXI_STORE_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TAXI_STORE_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return store;
}
