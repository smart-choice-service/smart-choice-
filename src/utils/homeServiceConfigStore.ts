import { useEffect, useState } from 'react';
import { BOOKING_SERVICE_OPTIONS, HOME_SERVICE_CARDS } from '../components/homeservice/initialData';

export interface HomeServiceCommissionItem {
  id: string; // e.g. 'srv-cctv' or custom 'srv-custom-123'
  orderIndex: number;
  name: string;
  bookingKey: string;
  serviceCategory: string;
  priceAed: number;
  priceUnitLabel?: string;
  commissionPct: number; // default 10%
  details: string;
  imageUrl: string;
  isDefault?: boolean;
  isCustom?: boolean;
}

export interface OthersCategoryConfig {
  id: 'others';
  title: string;
  cardTitle: string;
  priceLabel: string;
  enabled: boolean;
  canDelete: false; // MUST NEVER be deletable
  commissionPct: number; // default 10%
}

export type OthersRequestStatus =
  | 'Pending'
  | 'Priced'
  | 'Approved'
  | 'Rejected'
  | 'Completed';

export interface OthersRequestRecord {
  id: string;
  bookingId?: string;
  otpCode?: string;
  serviceName: string;
  details: string;
  photoUrl?: string;
  budgetAed: number;
  locationLabel: string;
  lat: number;
  lng: number;
  preferredDate: string;
  preferredTime: string;
  customerName: string;
  customerPhone: string;
  countryIso: string;
  status: OthersRequestStatus;
  finalPriceAed?: number;
  assignedPartnerId?: string | null;
  assignedPartnerName?: string | null;
  assignedPartnerPhone?: string | null;
  assignedPartnerPhoto?: string | null;
  rejectionReason?: string;
  customerNotification?: string;
  commissionSettled?: boolean;
  createdAt: string;
  updatedAtIso: string;
}

export interface CustomerHomeServiceNotification {
  id: string;
  requestId?: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  tone: 'success' | 'info' | 'error';
}

export interface HomeServiceConfigState {
  services: HomeServiceCommissionItem[];
  others: OthersCategoryConfig;
  othersRequests: OthersRequestRecord[];
  customerNotifications: CustomerHomeServiceNotification[];
}

const STORAGE_KEY = 'sc_homeservice_commission_and_others_v1';
const CONFIG_EVENT = 'sc-homeservice-config-updated';

const DEFAULT_20_PRICES_BY_KEY: Record<string, number> = Object.fromEntries(
  BOOKING_SERVICE_OPTIONS.map((opt) => [opt.key, opt.baseFeeAed]),
);

const EXACT_20_DEFAULT_SERVICES: HomeServiceCommissionItem[] = HOME_SERVICE_CARDS.map((card, idx) => ({
  id: card.id,
  orderIndex: idx + 1,
  name: card.title,
  bookingKey: card.bookingKey,
  serviceCategory: card.serviceCategory,
  priceAed: DEFAULT_20_PRICES_BY_KEY[card.bookingKey] ?? 99,
  priceUnitLabel: card.priceUnitLabel,
  commissionPct: 10,
  details: card.subtitle
    ? `${card.title} — ${card.subtitle}${card.priceUnitLabel ? ` · ${card.priceUnitLabel}` : ''}`
    : `${card.title} — Verified Smart Choice Home Service`,
  imageUrl: card.imageUrl,
  isDefault: true,
  isCustom: false,
}));

const INITIAL_OTHERS_CONFIG: OthersCategoryConfig = {
  id: 'others',
  title: 'OTHERS - Other Service',
  cardTitle: 'OTHERS - Other Service',
  priceLabel: 'Others - AED - Price On Request',
  enabled: true,
  canDelete: false,
  commissionPct: 10,
};

function getInitialState(): HomeServiceConfigState {
  return {
    services: EXACT_20_DEFAULT_SERVICES.map((s) => ({ ...s })),
    others: { ...INITIAL_OTHERS_CONFIG },
    othersRequests: [],
    customerNotifications: [],
  };
}

export function loadHomeServiceConfigState(): HomeServiceConfigState {
  if (typeof window === 'undefined') return getInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getInitialState();
    const parsed = JSON.parse(raw) as Partial<HomeServiceConfigState>;

    // Ensure all 20 base services exist and preserve stored edits
    const storedById = new Map((parsed.services || []).map((s) => [s.id, s]));
    const mergedBase = EXACT_20_DEFAULT_SERVICES.map((base) => {
      const saved = storedById.get(base.id);
      if (!saved) return { ...base };
      return {
        ...base,
        name: saved.name || base.name,
        priceAed:
          typeof saved.priceAed === 'number' && Number.isFinite(saved.priceAed) && saved.priceAed >= 0
            ? saved.priceAed
            : base.priceAed,
        priceUnitLabel: saved.priceUnitLabel || base.priceUnitLabel,
        commissionPct:
          typeof saved.commissionPct === 'number' && Number.isFinite(saved.commissionPct)
            ? Math.min(100, Math.max(0, saved.commissionPct))
            : 10,
        details: saved.details || base.details,
        imageUrl: saved.imageUrl || base.imageUrl,
      };
    });

    const baseIds = new Set(EXACT_20_DEFAULT_SERVICES.map((b) => b.id));
    const customServices = (parsed.services || [])
      .filter((s) => !baseIds.has(s.id) && s.id !== 'others' && s.bookingKey !== 'others')
      .map((s, idx) => ({
        ...s,
        orderIndex: mergedBase.length + idx + 1,
        commissionPct:
          typeof s.commissionPct === 'number' && Number.isFinite(s.commissionPct)
            ? Math.min(100, Math.max(0, s.commissionPct))
            : 10,
        isCustom: true,
      }));

    const storedOthers = parsed.others;
    const mergedOthers: OthersCategoryConfig = {
      ...INITIAL_OTHERS_CONFIG,
      enabled: storedOthers?.enabled !== undefined ? Boolean(storedOthers.enabled) : true,
      canDelete: false,
      commissionPct:
        typeof storedOthers?.commissionPct === 'number' && Number.isFinite(storedOthers.commissionPct)
          ? Math.min(100, Math.max(0, storedOthers.commissionPct))
          : 10,
    };

    return {
      services: [...mergedBase, ...customServices],
      others: mergedOthers,
      othersRequests: Array.isArray(parsed.othersRequests) ? parsed.othersRequests : [],
      customerNotifications: Array.isArray(parsed.customerNotifications)
        ? parsed.customerNotifications
        : [],
    };
  } catch {
    return getInitialState();
  }
}

export function saveHomeServiceConfigState(state: HomeServiceConfigState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
  window.dispatchEvent(new CustomEvent(CONFIG_EVENT));
}

export function updateHomeServiceConfigState(
  updater: (prev: HomeServiceConfigState) => HomeServiceConfigState,
): HomeServiceConfigState {
  const prev = loadHomeServiceConfigState();
  const next = updater(prev);
  saveHomeServiceConfigState(next);
  return next;
}

export function saveSingleHomeServiceRow(
  serviceId: string,
  patch: { priceAed?: number; commissionPct?: number; name?: string; details?: string; imageUrl?: string },
): HomeServiceConfigState {
  return updateHomeServiceConfigState((prev) => ({
    ...prev,
    services: prev.services.map((s) => {
      if (s.id !== serviceId) return s;
      const comm =
        patch.commissionPct === undefined || Number.isNaN(patch.commissionPct)
          ? s.commissionPct
          : Math.min(100, Math.max(0, patch.commissionPct));
      const price =
        patch.priceAed === undefined || Number.isNaN(patch.priceAed) || patch.priceAed < 0
          ? s.priceAed
          : patch.priceAed;
      return {
        ...s,
        name: patch.name !== undefined ? patch.name : s.name,
        priceAed: price,
        commissionPct: comm,
        details: patch.details !== undefined ? patch.details : s.details,
        imageUrl: patch.imageUrl !== undefined ? patch.imageUrl : s.imageUrl,
      };
    }),
  }));
}

export function saveOthersCategorySettings(patch: {
  enabled?: boolean;
  commissionPct?: number;
}): HomeServiceConfigState {
  return updateHomeServiceConfigState((prev) => ({
    ...prev,
    others: {
      ...prev.others,
      canDelete: false,
      enabled: patch.enabled !== undefined ? patch.enabled : prev.others.enabled,
      commissionPct:
        patch.commissionPct !== undefined && Number.isFinite(patch.commissionPct)
          ? Math.min(100, Math.max(0, patch.commissionPct))
          : prev.others.commissionPct,
    },
  }));
}

export function addCustomHomeService(payload: {
  name: string;
  priceAed: number;
  details: string;
  photoUrl: string;
  commissionPct?: number;
}): HomeServiceConfigState {
  const cleanName = payload.name.trim();
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'service';
  const id = `srv-custom-${slug}-${Date.now()}`;
  const bookingKey = `custom-${slug}-${Date.now().toString().slice(-4)}`;

  return updateHomeServiceConfigState((prev) => {
    const nextItem: HomeServiceCommissionItem = {
      id,
      orderIndex: prev.services.length + 1,
      name: cleanName,
      bookingKey,
      serviceCategory: cleanName,
      priceAed: Math.max(1, Number(payload.priceAed) || 99),
      commissionPct:
        typeof payload.commissionPct === 'number' && Number.isFinite(payload.commissionPct)
          ? Math.min(100, Math.max(0, payload.commissionPct))
          : 10,
      details: payload.details.trim() || `${cleanName} — Managed Home Service`,
      imageUrl: payload.photoUrl,
      isDefault: false,
      isCustom: true,
    };
    return {
      ...prev,
      services: [...prev.services, nextItem],
    };
  });
}

export function deleteCustomHomeService(serviceId: string): HomeServiceConfigState {
  // Never allow deleting default 20 services or 'others'
  if (serviceId === 'others') return loadHomeServiceConfigState();
  return updateHomeServiceConfigState((prev) => ({
    ...prev,
    services: prev.services
      .filter((s) => !(s.id === serviceId && s.isCustom))
      .map((s, idx) => ({ ...s, orderIndex: idx + 1 })),
  }));
}

export function createOthersServiceRequest(payload: {
  serviceName: string;
  details: string;
  photoUrl?: string;
  budgetAed: number;
  locationLabel: string;
  lat: number;
  lng: number;
  preferredDate: string;
  preferredTime: string;
  customerName: string;
  customerPhone: string;
  countryIso: string;
}): OthersRequestRecord {
  const nowIso = new Date().toISOString();
  const rec: OthersRequestRecord = {
    id: `OTH-${Date.now().toString().slice(-5)}`,
    serviceName: payload.serviceName.trim(),
    details: payload.details.trim(),
    photoUrl: payload.photoUrl || undefined,
    budgetAed: Math.max(0, Number(payload.budgetAed) || 0),
    locationLabel: payload.locationLabel,
    lat: payload.lat,
    lng: payload.lng,
    preferredDate: payload.preferredDate,
    preferredTime: payload.preferredTime,
    customerName: payload.customerName,
    customerPhone: payload.customerPhone,
    countryIso: payload.countryIso || 'AE',
    status: 'Pending',
    createdAt: new Date().toLocaleString([], {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }),
    updatedAtIso: nowIso,
  };

  updateHomeServiceConfigState((prev) => ({
    ...prev,
    othersRequests: [rec, ...prev.othersRequests],
  }));

  return rec;
}

export function updateOthersServiceRequest(
  requestId: string,
  patch: Partial<OthersRequestRecord>,
  notification?: { title: string; message: string; tone: 'success' | 'info' | 'error' },
): HomeServiceConfigState {
  return updateHomeServiceConfigState((prev) => {
    const nextRequests = prev.othersRequests.map((r) =>
      r.id === requestId
        ? { ...r, ...patch, updatedAtIso: new Date().toISOString() }
        : r,
    );
    const nextNotifications = notification
      ? [
          {
            id: `NOTIF-${Date.now()}`,
            requestId,
            title: notification.title,
            message: notification.message,
            createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            read: false,
            tone: notification.tone,
          },
          ...prev.customerNotifications,
        ]
      : prev.customerNotifications;
    return {
      ...prev,
      othersRequests: nextRequests,
      customerNotifications: nextNotifications,
    };
  });
}

export function markAllCustomerNotificationsRead(): void {
  updateHomeServiceConfigState((prev) => ({
    ...prev,
    customerNotifications: prev.customerNotifications.map((n) => ({ ...n, read: true })),
  }));
}

export function getHomeServiceCommissionPct(serviceNameOrKey?: string): number {
  const state = loadHomeServiceConfigState();
  const q = (serviceNameOrKey || '').trim().toLowerCase();
  if (!q) return 10;

  if (q === 'others' || q.startsWith('others ') || q.startsWith('others:') || q.startsWith('others -') || q.includes('other service')) {
    return state.others.commissionPct ?? 10;
  }

  const matched = state.services.find((s) => {
    const sName = s.name.toLowerCase();
    const sKey = s.bookingKey.toLowerCase();
    const sCat = s.serviceCategory.toLowerCase();
    return (
      q === sName ||
      q === sKey ||
      q === sCat ||
      q.includes(sName) ||
      sName.includes(q) ||
      q.startsWith(sKey)
    );
  });

  if (matched && typeof matched.commissionPct === 'number' && Number.isFinite(matched.commissionPct)) {
    return Math.min(100, Math.max(0, matched.commissionPct));
  }
  return 10;
}

export function useHomeServiceConfig(): HomeServiceConfigState {
  const [state, setState] = useState<HomeServiceConfigState>(loadHomeServiceConfigState);

  useEffect(() => {
    const sync = () => setState(loadHomeServiceConfigState());
    window.addEventListener(CONFIG_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CONFIG_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return state;
}
