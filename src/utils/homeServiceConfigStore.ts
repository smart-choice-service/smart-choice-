import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { BOOKING_SERVICE_OPTIONS, HOME_SERVICE_CARDS } from '../components/homeservice/initialData';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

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
  isHidden?: boolean;
  isDeleted?: boolean;
  updatedAtIso?: string;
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

export interface CloudSyncResult {
  savedToCloud: boolean;
  error?: string;
}

const STORAGE_KEY = 'sc_homeservice_commission_and_others_v1';
const CONFIG_EVENT = 'sc-homeservice-config-updated';
const FIRESTORE_CATALOG_COLLECTION = 'home_service_catalog';
const MAX_FIRESTORE_IMAGE_CHARS = 240_000;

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
  isHidden: false,
  isDeleted: false,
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

function sanitizeFirestoreId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return (clean || `srv-${Date.now()}`).slice(0, 120);
}

function getInitialState(): HomeServiceConfigState {
  return {
    services: EXACT_20_DEFAULT_SERVICES.map((s) => ({ ...s })),
    others: { ...INITIAL_OTHERS_CONFIG },
    othersRequests: [],
    customerNotifications: [],
  };
}

function mergeServicesList(
  storedServices: HomeServiceCommissionItem[] | undefined,
): HomeServiceCommissionItem[] {
  const incoming = Array.isArray(storedServices) ? storedServices : [];
  const storedById = new Map(incoming.map((s) => [s.id, s]));

  const mergedBase = EXACT_20_DEFAULT_SERVICES.map((base) => {
    const saved = storedById.get(base.id);
    if (!saved) return { ...base };
    return {
      ...base,
      orderIndex:
        typeof saved.orderIndex === 'number' && Number.isFinite(saved.orderIndex) && saved.orderIndex >= 0
          ? saved.orderIndex
          : base.orderIndex,
      name: saved.name && saved.name.trim() ? saved.name.trim() : base.name,
      serviceCategory:
        saved.serviceCategory && saved.serviceCategory.trim()
          ? saved.serviceCategory.trim()
          : base.serviceCategory,
      priceAed:
        typeof saved.priceAed === 'number' && Number.isFinite(saved.priceAed) && saved.priceAed >= 0
          ? saved.priceAed
          : base.priceAed,
      priceUnitLabel:
        saved.priceUnitLabel !== undefined ? saved.priceUnitLabel : base.priceUnitLabel,
      commissionPct:
        typeof saved.commissionPct === 'number' && Number.isFinite(saved.commissionPct)
          ? Math.min(100, Math.max(0, saved.commissionPct))
          : 10,
      details: saved.details !== undefined ? saved.details : base.details,
      imageUrl: saved.imageUrl && saved.imageUrl.trim() ? saved.imageUrl : base.imageUrl,
      isHidden: Boolean(saved.isHidden),
      isDeleted: Boolean(saved.isDeleted),
      isDefault: true,
      isCustom: false,
      updatedAtIso: saved.updatedAtIso,
    };
  });

  const baseIds = new Set(EXACT_20_DEFAULT_SERVICES.map((b) => b.id));
  const customServices = incoming
    .filter((s) => s && !baseIds.has(s.id) && s.id !== 'others' && s.bookingKey !== 'others')
    .map((s, idx) => ({
      ...s,
      id: sanitizeFirestoreId(s.id),
      bookingKey: sanitizeFirestoreId(s.bookingKey || s.id),
      orderIndex:
        typeof s.orderIndex === 'number' && Number.isFinite(s.orderIndex) && s.orderIndex >= 0
          ? s.orderIndex
          : mergedBase.length + idx + 1,
      name: (s.name || 'Custom Service').trim(),
      serviceCategory: (s.serviceCategory || s.name || 'General').trim(),
      priceAed:
        typeof s.priceAed === 'number' && Number.isFinite(s.priceAed) && s.priceAed >= 0
          ? s.priceAed
          : 99,
      commissionPct:
        typeof s.commissionPct === 'number' && Number.isFinite(s.commissionPct)
          ? Math.min(100, Math.max(0, s.commissionPct))
          : 10,
      details: s.details || '',
      imageUrl: s.imageUrl || '',
      isDefault: false,
      isCustom: true,
      isHidden: Boolean(s.isHidden),
      isDeleted: Boolean(s.isDeleted),
    }));

  const combined = [...mergedBase, ...customServices].sort((a, b) => {
    if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
    return a.name.localeCompare(b.name);
  });

  return combined.map((s, idx) => ({ ...s, orderIndex: idx + 1 }));
}

export function getVisibleSortedHomeServices(
  services: HomeServiceCommissionItem[],
): HomeServiceCommissionItem[] {
  return [...services]
    .filter((s) => !s.isHidden && !s.isDeleted)
    .sort((a, b) => a.orderIndex - b.orderIndex);
}

export function loadHomeServiceConfigState(): HomeServiceConfigState {
  if (typeof window === 'undefined') return getInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getInitialState();
    const parsed = JSON.parse(raw) as Partial<HomeServiceConfigState>;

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
      services: mergeServicesList(parsed.services),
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

export async function compressImageUrlForFirestore(
  imageUrl: string,
  maxDim = 560,
  targetMaxChars = MAX_FIRESTORE_IMAGE_CHARS,
): Promise<string> {
  const trimmed = (imageUrl || '').trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('data:image/')) {
    return trimmed.slice(0, targetMaxChars);
  }
  if (trimmed.length <= targetMaxChars) {
    return trimmed;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let dim = maxDim;
        let quality = 0.78;
        let output = trimmed;
        for (let attempt = 0; attempt < 5; attempt++) {
          const scale = Math.min(1, dim / Math.max(img.width || dim, img.height || dim));
          const w = Math.max(1, Math.round((img.width || dim) * scale));
          const h = Math.max(1, Math.round((img.height || dim) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) break;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          output = canvas.toDataURL('image/jpeg', quality);
          if (output.length <= targetMaxChars) break;
          dim = Math.round(dim * 0.8);
          quality = Math.max(0.45, quality - 0.1);
        }
        resolve(output);
      } catch {
        resolve(trimmed.slice(0, targetMaxChars));
      }
    };
    img.onerror = () => resolve('');
    img.src = trimmed;
  });
}

function toFirestoreCatalogPayload(
  item: HomeServiceCommissionItem,
  safeImageUrl: string,
): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  const payload: Record<string, unknown> = {
    id: sanitizeFirestoreId(item.id),
    orderIndex: Math.min(10000, Math.max(0, Math.round(item.orderIndex))),
    name: (item.name || 'Service').trim().slice(0, 120),
    bookingKey: sanitizeFirestoreId(item.bookingKey || item.id),
    serviceCategory: (item.serviceCategory || item.name || 'General').trim().slice(0, 120),
    priceAed: Math.min(1_000_000, Math.max(0, Number(item.priceAed) || 0)),
    commissionPct: Math.min(100, Math.max(0, Number(item.commissionPct) || 0)),
    details: (item.details || '').trim().slice(0, 1000),
    imageUrl: safeImageUrl.slice(0, MAX_FIRESTORE_IMAGE_CHARS),
    isHidden: Boolean(item.isHidden),
    isDeleted: Boolean(item.isDeleted),
    isDefault: Boolean(item.isDefault),
    isCustom: Boolean(item.isCustom),
    updatedAtIso: nowIso,
    updatedBy: (auth.currentUser?.email || auth.currentUser?.uid || 'admin').slice(0, 120),
    updatedAt: serverTimestamp(),
  };
  if (item.priceUnitLabel && item.priceUnitLabel.trim()) {
    payload.priceUnitLabel = item.priceUnitLabel.trim().slice(0, 80);
  }
  return payload;
}

export async function pushHomeServiceItemToFirestore(
  item: HomeServiceCommissionItem,
): Promise<CloudSyncResult> {
  try {
    const safeImg = await compressImageUrlForFirestore(item.imageUrl);
    const id = sanitizeFirestoreId(item.id);
    const ref = doc(db, FIRESTORE_CATALOG_COLLECTION, id);
    await setDoc(ref, toFirestoreCatalogPayload({ ...item, id }, safeImg), { merge: false });
    return { savedToCloud: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    try {
      handleFirestoreError(err, OperationType.WRITE, `${FIRESTORE_CATALOG_COLLECTION}/${item.id}`);
    } catch {
      // handled gracefully so Admin UI shows clear message instead of crashing
    }
    return { savedToCloud: false, error: msg };
  }
}

async function deleteHomeServiceDocFromFirestore(serviceId: string): Promise<CloudSyncResult> {
  const id = sanitizeFirestoreId(serviceId);
  try {
    await deleteDoc(doc(db, FIRESTORE_CATALOG_COLLECTION, id));
    return { savedToCloud: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    try {
      handleFirestoreError(err, OperationType.DELETE, `${FIRESTORE_CATALOG_COLLECTION}/${id}`);
    } catch {
      // handled gracefully
    }
    return { savedToCloud: false, error: msg };
  }
}

async function pushReorderBatchToFirestore(
  items: HomeServiceCommissionItem[],
): Promise<CloudSyncResult> {
  try {
    const batch = writeBatch(db);
    for (const item of items) {
      const safeImg = await compressImageUrlForFirestore(item.imageUrl);
      const id = sanitizeFirestoreId(item.id);
      const ref = doc(db, FIRESTORE_CATALOG_COLLECTION, id);
      batch.set(ref, toFirestoreCatalogPayload({ ...item, id }, safeImg), { merge: false });
    }
    await batch.commit();
    return { savedToCloud: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    try {
      handleFirestoreError(err, OperationType.WRITE, FIRESTORE_CATALOG_COLLECTION);
    } catch {
      // handled gracefully
    }
    return { savedToCloud: false, error: msg };
  }
}

// Singleton live Firestore listener shared by all mounted hooks
let firestoreCatalogUnsub: (() => void) | null = null;
let firestoreCatalogRefCount = 0;

function attachFirestoreCatalogListener(): () => void {
  firestoreCatalogRefCount += 1;
  if (!firestoreCatalogUnsub && typeof window !== 'undefined') {
    const q = query(collection(db, FIRESTORE_CATALOG_COLLECTION), limit(200));
    firestoreCatalogUnsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) return;
        const remoteItems: HomeServiceCommissionItem[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<HomeServiceCommissionItem>;
          if (!data || !data.id) return;
          remoteItems.push({
            id: String(data.id),
            orderIndex: typeof data.orderIndex === 'number' ? data.orderIndex : 999,
            name: String(data.name || ''),
            bookingKey: String(data.bookingKey || data.id),
            serviceCategory: String(data.serviceCategory || data.name || 'General'),
            priceAed: typeof data.priceAed === 'number' ? data.priceAed : 99,
            priceUnitLabel: typeof data.priceUnitLabel === 'string' ? data.priceUnitLabel : undefined,
            commissionPct: typeof data.commissionPct === 'number' ? data.commissionPct : 10,
            details: typeof data.details === 'string' ? data.details : '',
            imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
            isDefault: Boolean(data.isDefault),
            isCustom: Boolean(data.isCustom),
            isHidden: Boolean(data.isHidden),
            isDeleted: Boolean(data.isDeleted),
            updatedAtIso: typeof data.updatedAtIso === 'string' ? data.updatedAtIso : undefined,
          });
        });

        if (remoteItems.length === 0) return;

        updateHomeServiceConfigState((prev) => {
          const remoteById = new Map(remoteItems.map((r) => [r.id, r]));
          const baseAndCustom = prev.services.map((local) => {
            const remote = remoteById.get(local.id);
            return remote ? { ...local, ...remote } : local;
          });
          const localIds = new Set(prev.services.map((l) => l.id));
          const brandNewRemote = remoteItems.filter((r) => !localIds.has(r.id));
          return {
            ...prev,
            services: mergeServicesList([...baseAndCustom, ...brandNewRemote]),
          };
        });
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, FIRESTORE_CATALOG_COLLECTION);
        } catch {
          // do not crash app UI if rules/offline deny listener
        }
      },
    );
  }

  return () => {
    firestoreCatalogRefCount = Math.max(0, firestoreCatalogRefCount - 1);
    if (firestoreCatalogRefCount === 0 && firestoreCatalogUnsub) {
      firestoreCatalogUnsub();
      firestoreCatalogUnsub = null;
    }
  };
}

export async function saveFullHomeServiceEdit(
  serviceId: string,
  patch: {
    name: string;
    priceAed: number;
    serviceCategory: string;
    details: string;
    imageUrl: string;
    priceUnitLabel?: string;
    commissionPct?: number;
    isHidden?: boolean;
  },
): Promise<{ state: HomeServiceConfigState; sync: CloudSyncResult }> {
  const safeImg = await compressImageUrlForFirestore(patch.imageUrl);
  let updatedItem: HomeServiceCommissionItem | null = null;
  const next = updateHomeServiceConfigState((prev) => ({
    ...prev,
    services: prev.services.map((s) => {
      if (s.id !== serviceId) return s;
      const comm =
        patch.commissionPct === undefined || Number.isNaN(patch.commissionPct)
          ? s.commissionPct
          : Math.min(100, Math.max(0, patch.commissionPct));
      const price =
        Number.isFinite(patch.priceAed) && patch.priceAed >= 0 ? patch.priceAed : s.priceAed;
      updatedItem = {
        ...s,
        name: patch.name.trim() || s.name,
        priceAed: price,
        serviceCategory: patch.serviceCategory.trim() || s.serviceCategory,
        details: patch.details.trim(),
        imageUrl: safeImg || s.imageUrl,
        priceUnitLabel: patch.priceUnitLabel?.trim() || undefined,
        commissionPct: comm,
        isHidden: patch.isHidden !== undefined ? patch.isHidden : Boolean(s.isHidden),
        updatedAtIso: new Date().toISOString(),
      };
      return updatedItem;
    }),
  }));

  if (!updatedItem) {
    return { state: next, sync: { savedToCloud: false, error: 'Service not found' } };
  }
  const sync = await pushHomeServiceItemToFirestore(updatedItem);
  return { state: next, sync };
}

export function saveSingleHomeServiceRow(
  serviceId: string,
  patch: {
    priceAed?: number;
    commissionPct?: number;
    name?: string;
    details?: string;
    imageUrl?: string;
    serviceCategory?: string;
    isHidden?: boolean;
  },
): HomeServiceConfigState {
  let updatedItem: HomeServiceCommissionItem | null = null;
  const next = updateHomeServiceConfigState((prev) => ({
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
      updatedItem = {
        ...s,
        name: patch.name !== undefined ? patch.name : s.name,
        priceAed: price,
        commissionPct: comm,
        details: patch.details !== undefined ? patch.details : s.details,
        imageUrl: patch.imageUrl !== undefined ? patch.imageUrl : s.imageUrl,
        serviceCategory:
          patch.serviceCategory !== undefined ? patch.serviceCategory : s.serviceCategory,
        isHidden: patch.isHidden !== undefined ? patch.isHidden : s.isHidden,
        updatedAtIso: new Date().toISOString(),
      };
      return updatedItem;
    }),
  }));
  if (updatedItem) {
    void pushHomeServiceItemToFirestore(updatedItem);
  }
  return next;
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

export async function addNewManagedHomeService(payload: {
  name: string;
  priceAed: number;
  serviceCategory: string;
  details: string;
  photoUrl: string;
  priceUnitLabel?: string;
  commissionPct?: number;
}): Promise<{ state: HomeServiceConfigState; item: HomeServiceCommissionItem; sync: CloudSyncResult }> {
  const cleanName = payload.name.trim();
  const slug =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'service';
  const id = sanitizeFirestoreId(`srv-custom-${slug}-${Date.now()}`);
  const bookingKey = sanitizeFirestoreId(`custom-${slug}-${Date.now().toString().slice(-4)}`);
  const safeImg = await compressImageUrlForFirestore(payload.photoUrl);

  let createdItem: HomeServiceCommissionItem | null = null;
  const state = updateHomeServiceConfigState((prev) => {
    const nextItem: HomeServiceCommissionItem = {
      id,
      orderIndex: prev.services.length + 1,
      name: cleanName,
      bookingKey,
      serviceCategory: payload.serviceCategory.trim() || cleanName,
      priceAed: Math.max(0, Number(payload.priceAed) || 0),
      priceUnitLabel: payload.priceUnitLabel?.trim() || undefined,
      commissionPct:
        typeof payload.commissionPct === 'number' && Number.isFinite(payload.commissionPct)
          ? Math.min(100, Math.max(0, payload.commissionPct))
          : 10,
      details: payload.details.trim() || `${cleanName} — Managed Home Service`,
      imageUrl: safeImg,
      isDefault: false,
      isCustom: true,
      isHidden: false,
      isDeleted: false,
      updatedAtIso: new Date().toISOString(),
    };
    createdItem = nextItem;
    return {
      ...prev,
      services: [...prev.services, nextItem],
    };
  });

  const item = createdItem!;
  const sync = await pushHomeServiceItemToFirestore(item);
  return { state, item, sync };
}

export function addCustomHomeService(payload: {
  name: string;
  priceAed: number;
  details: string;
  photoUrl: string;
  commissionPct?: number;
  serviceCategory?: string;
}): HomeServiceConfigState {
  const cleanName = payload.name.trim();
  const slug =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'service';
  const id = sanitizeFirestoreId(`srv-custom-${slug}-${Date.now()}`);
  const bookingKey = sanitizeFirestoreId(`custom-${slug}-${Date.now().toString().slice(-4)}`);
  let createdItem: HomeServiceCommissionItem | null = null;

  const state = updateHomeServiceConfigState((prev) => {
    const nextItem: HomeServiceCommissionItem = {
      id,
      orderIndex: prev.services.length + 1,
      name: cleanName,
      bookingKey,
      serviceCategory: payload.serviceCategory?.trim() || cleanName,
      priceAed: Math.max(1, Number(payload.priceAed) || 99),
      commissionPct:
        typeof payload.commissionPct === 'number' && Number.isFinite(payload.commissionPct)
          ? Math.min(100, Math.max(0, payload.commissionPct))
          : 10,
      details: payload.details.trim() || `${cleanName} — Managed Home Service`,
      imageUrl: payload.photoUrl,
      isDefault: false,
      isCustom: true,
      isHidden: false,
      isDeleted: false,
      updatedAtIso: new Date().toISOString(),
    };
    createdItem = nextItem;
    return {
      ...prev,
      services: [...prev.services, nextItem],
    };
  });
  if (createdItem) {
    void pushHomeServiceItemToFirestore(createdItem);
  }
  return state;
}

export async function toggleHideHomeService(
  serviceId: string,
): Promise<{ state: HomeServiceConfigState; isHidden: boolean; sync: CloudSyncResult }> {
  let updatedItem: HomeServiceCommissionItem | null = null;
  let nextHidden = false;
  const state = updateHomeServiceConfigState((prev) => ({
    ...prev,
    services: prev.services.map((s) => {
      if (s.id !== serviceId) return s;
      nextHidden = !s.isHidden;
      updatedItem = {
        ...s,
        isHidden: nextHidden,
        updatedAtIso: new Date().toISOString(),
      };
      return updatedItem;
    }),
  }));
  if (!updatedItem) {
    return { state, isHidden: false, sync: { savedToCloud: false, error: 'Service not found' } };
  }
  const sync = await pushHomeServiceItemToFirestore(updatedItem);
  return { state, isHidden: nextHidden, sync };
}

export async function deleteManagedHomeService(
  serviceId: string,
): Promise<{ state: HomeServiceConfigState; sync: CloudSyncResult }> {
  if (serviceId === 'others') {
    return {
      state: loadHomeServiceConfigState(),
      sync: { savedToCloud: false, error: 'Cannot delete Others category.' },
    };
  }
  const current = loadHomeServiceConfigState().services.find((s) => s.id === serviceId);
  if (!current) {
    return {
      state: loadHomeServiceConfigState(),
      sync: { savedToCloud: false, error: 'Service not found.' },
    };
  }

  if (current.isCustom) {
    const state = updateHomeServiceConfigState((prev) => ({
      ...prev,
      services: prev.services
        .filter((s) => s.id !== serviceId)
        .map((s, idx) => ({ ...s, orderIndex: idx + 1 })),
    }));
    const sync = await deleteHomeServiceDocFromFirestore(serviceId);
    return { state, sync };
  }

  // Default service: soft-delete in Firestore so it stays deleted for all live customers
  let deletedItem: HomeServiceCommissionItem | null = null;
  const state = updateHomeServiceConfigState((prev) => ({
    ...prev,
    services: prev.services.map((s) => {
      if (s.id !== serviceId) return s;
      deletedItem = {
        ...s,
        isDeleted: true,
        isHidden: true,
        updatedAtIso: new Date().toISOString(),
      };
      return deletedItem;
    }),
  }));
  const sync = deletedItem
    ? await pushHomeServiceItemToFirestore(deletedItem)
    : { savedToCloud: false };
  return { state, sync };
}

export async function restoreManagedHomeService(
  serviceId: string,
): Promise<{ state: HomeServiceConfigState; sync: CloudSyncResult }> {
  let restoredItem: HomeServiceCommissionItem | null = null;
  const state = updateHomeServiceConfigState((prev) => ({
    ...prev,
    services: prev.services.map((s) => {
      if (s.id !== serviceId) return s;
      restoredItem = {
        ...s,
        isDeleted: false,
        isHidden: false,
        updatedAtIso: new Date().toISOString(),
      };
      return restoredItem;
    }),
  }));
  if (!restoredItem) {
    return { state, sync: { savedToCloud: false, error: 'Service not found' } };
  }
  const sync = await pushHomeServiceItemToFirestore(restoredItem);
  return { state, sync };
}

export async function reorderManagedHomeServices(
  orderedIds: string[],
): Promise<{ state: HomeServiceConfigState; sync: CloudSyncResult }> {
  const prev = loadHomeServiceConfigState();
  const prevOrderById = new Map(prev.services.map((s) => [s.id, s.orderIndex]));
  const byId = new Map(prev.services.map((s) => [s.id, s]));

  const reordered: HomeServiceCommissionItem[] = [];
  orderedIds.forEach((id) => {
    const found = byId.get(id);
    if (found) {
      reordered.push(found);
      byId.delete(id);
    }
  });
  byId.forEach((remaining) => reordered.push(remaining));

  const normalized = reordered.map((s, idx) => ({
    ...s,
    orderIndex: idx + 1,
  }));

  const state = updateHomeServiceConfigState((cur) => ({
    ...cur,
    services: normalized,
  }));

  const changedItems = normalized.filter(
    (item) => prevOrderById.get(item.id) !== item.orderIndex,
  );
  if (changedItems.length === 0) {
    return { state, sync: { savedToCloud: true } };
  }
  const sync = await pushReorderBatchToFirestore(changedItems);
  return { state, sync };
}

export function deleteCustomHomeService(serviceId: string): HomeServiceConfigState {
  if (serviceId === 'others') return loadHomeServiceConfigState();
  const next = updateHomeServiceConfigState((prev) => ({
    ...prev,
    services: prev.services
      .filter((s) => !(s.id === serviceId && s.isCustom))
      .map((s, idx) => ({ ...s, orderIndex: idx + 1 })),
  }));
  void deleteHomeServiceDocFromFirestore(serviceId);
  return next;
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

  if (
    q === 'others' ||
    q.startsWith('others ') ||
    q.startsWith('others:') ||
    q.startsWith('others -') ||
    q.includes('other service')
  ) {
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
    const detachFirestore = attachFirestoreCatalogListener();
    return () => {
      window.removeEventListener(CONFIG_EVENT, sync);
      window.removeEventListener('storage', sync);
      detachFirestore();
    };
  }, []);

  return state;
}
