import { useEffect, useState } from 'react';
import { AppServiceId } from './serviceFinanceStore';
import { createSevenDayWindow } from './newBusinessPromo';
import { subscribeSseEvent } from './sharedSseClient';

export type PartnerPortalLanguage = 'English' | 'Arabic' | 'Urdu';

export interface PartnerCatalogItem {
  id: string;
  serviceId: AppServiceId;
  rawServiceId?: string;
  countryCode?: string;
  name: string;
  price: number;
  stock?: number;
  discountPct?: number;
  commissionPct?: number;
  sellerCustomerId?: string;
  sellerName?: string;
  sellerPhone?: string;
  category?: string;
  wing?: 'Ladies' | 'Gents' | 'Unisex' | 'VIP & Couples';
  visitModes?: Array<'at-home' | 'in-center'>;
  vegType?: 'Veg' | 'Non-Veg';
  durationLabel?: string;
  serviceTime?: string;
  serviceDate?: string;
  serviceLocation?: string;
  offerText?: string;
  details?: string;
  photos: string[];
  available: boolean;
  createdAt?: string;
  featuredUntil?: string;
}

export interface PartnerSpaSlot {
  id: string;
  date: string;
  time: string;
  status: 'available' | 'booked';
  customerName?: string;
}

export interface PartnerSpaStaffMember {
  id: string;
  partnerId?: string;
  name: string;
  gender: 'Female' | 'Male' | 'Shemale / Other';
  role: string;
  experience: string;
  phone?: string;
  photoUrl?: string;
  available: boolean;
  createdAt: string;
}

export interface PartnerDriveVehicleInfo {
  vehicleName: string;
  model: string;
  plateNumber: string;
  vehiclePhoto: string;
  liveLat: number;
  liveLng: number;
  shareLiveLocation: boolean;
}

export interface PartnerReviewItem {
  id: string;
  serviceId: AppServiceId;
  customerName: string;
  rating: number;
  comment: string;
  date: string;
}

export interface PartnerPortalState {
  shopOpenByKey: Record<string, boolean>;
  notificationsByKey: Record<string, boolean>;
  languageByKey: Record<string, PartnerPortalLanguage>;
  catalogByService: Record<AppServiceId, PartnerCatalogItem[]>;
  driveVehicleByKey: Record<string, PartnerDriveVehicleInfo>;
  spaSlots: PartnerSpaSlot[];
  spaStaff: PartnerSpaStaffMember[];
  reviews: PartnerReviewItem[];
}

const PORTAL_STORAGE_KEY = 'sc_partner_portal_v1';
const PORTAL_UPDATE_EVENT = 'sc-partner-portal-updated';

const INITIAL_CATALOG: Record<AppServiceId, PartnerCatalogItem[]> = {
  mart: [
    {
      id: 'mp-1',
      serviceId: 'mart',
      name: 'Super Kernel Basmati Rice 5kg',
      price: 55,
      stock: 42,
      discountPct: 10,
      category: 'Grocery',
      photos: ['/assets/services/svc_mart.jpg'],
      available: true,
    },
    {
      id: 'mp-2',
      serviceId: 'mart',
      name: 'Organic Farm Milk 1L + Fresh Eggs (12)',
      price: 28,
      stock: 60,
      discountPct: 0,
      category: 'Dairy',
      photos: ['/assets/services/svc_mart.jpg'],
      available: true,
    },
    {
      id: 'mp-3',
      serviceId: 'mart',
      name: 'Fresh Fruits & Produce Family Box',
      price: 68,
      stock: 30,
      discountPct: 5,
      category: 'Fresh Produce',
      photos: ['/assets/aistudio/Favorite-Grocery-Store-Has-Been-Revealed_GettyImages-1348854751_FT_69fd763e.jpg'],
      available: true,
    },
  ],
  eats: [
    {
      id: 'ep-1',
      serviceId: 'eats',
      name: 'Royal Chicken Dum Biryani + Raita',
      price: 42,
      stock: 50,
      discountPct: 10,
      vegType: 'Non-Veg',
      category: 'Main Course',
      photos: ['/assets/services/svc_eats.jpg'],
      available: true,
    },
    {
      id: 'ep-2',
      serviceId: 'eats',
      name: 'Al Baik Crispy Broast Family Platter',
      price: 54,
      stock: 35,
      discountPct: 5,
      vegType: 'Non-Veg',
      category: 'Combo Meal',
      photos: ['/assets/services/ad_eats.jpg'],
      available: true,
    },
    {
      id: 'ep-3',
      serviceId: 'eats',
      name: 'Paneer Tikka Masala & Garlic Naan',
      price: 36,
      stock: 28,
      discountPct: 0,
      vegType: 'Veg',
      category: 'Vegetarian',
      photos: ['/assets/services/svc_eats.jpg'],
      available: true,
    },
  ],
  marketplace: [
    {
      id: 'mkp-1',
      serviceId: 'marketplace',
      name: 'ANC Studio Wireless Headphones Pro',
      price: 299,
      stock: 18,
      discountPct: 15,
      category: 'Electronics',
      photos: ['/assets/services/svc_marketplace.jpg'],
      available: true,
    },
    {
      id: 'mkp-2',
      serviceId: 'marketplace',
      name: 'Smart Fitness Watch Series 9',
      price: 420,
      stock: 9,
      discountPct: 5,
      category: 'Wearables',
      photos: ['/assets/services/ad_marketplace.jpg'],
      available: true,
    },
    {
      id: 'mkp-3',
      serviceId: 'marketplace',
      name: 'Fast GaN 65W USB-C Travel Charger',
      price: 115,
      stock: 24,
      discountPct: 0,
      category: 'Accessories',
      photos: ['/assets/services/svc_marketplace.jpg'],
      available: true,
    },
  ],
  drive: [],
  homeservices: [
    {
      id: 'hsp-1',
      serviceId: 'homeservices',
      name: 'AC Repair & Gas Refill',
      price: 150,
      durationLabel: '60 mins',
      category: 'AC Technician',
      photos: ['/assets/services/svc_homeservices.jpg'],
      available: true,
    },
    {
      id: 'hsp-2',
      serviceId: 'homeservices',
      name: 'Plumber Visit & Leak Fix',
      price: 80,
      durationLabel: '45 mins',
      category: 'Plumber',
      photos: ['/assets/services/ad_homeservices.jpg'],
      available: true,
    },
    {
      id: 'hsp-3',
      serviceId: 'homeservices',
      name: 'Electrical Breaker & Wiring Check',
      price: 110,
      durationLabel: '45 mins',
      category: 'Electrician',
      photos: ['/assets/services/svc_homeservices.jpg'],
      available: true,
    },
    {
      id: 'hsp-4',
      serviceId: 'homeservices',
      name: 'Wall Plaster & Cement Putty',
      price: 18,
      durationLabel: 'Per Sq Ft / Per Room',
      category: 'Plaster',
      photos: ['/src/assets/images/wall_plaster_trowel_1795627855197.jpg'],
      available: true,
    },
  ],
  spa: [
    {
      id: 'spp-0',
      serviceId: 'spa',
      name: 'Hair Cut, Wash & Royal Styling',
      price: 95,
      durationLabel: '45 mins',
      category: 'Hair & Beard Grooming',
      photos: ['/src/assets/images/spa_salon_grooming_service_1795625505410.jpg'],
      available: true,
    },
    {
      id: 'spp-1',
      serviceId: 'spa',
      name: 'Moroccan Bath & Aromatherapy (60 min)',
      price: 280,
      durationLabel: '60 mins',
      category: 'Massage & Relaxation',
      photos: ['/src/assets/images/spa_hammam_service_1795625504543.jpg'],
      available: true,
    },
    {
      id: 'spp-2',
      serviceId: 'spa',
      name: 'HydraFacial Luxury Glow Suite',
      price: 340,
      durationLabel: '75 mins',
      category: 'Facial & Skincare',
      photos: ['/src/assets/images/spa_facial_service_1795625504465.jpg'],
      available: true,
    },
  ],
};

const INITIAL_DRIVE_VEHICLE_BY_KEY: Record<string, PartnerDriveVehicleInfo> = {
  'drive::prov-drive-1': {
    vehicleName: 'Toyota Camry Hybrid',
    model: '2025 Sedan · Comfort',
    plateNumber: 'DXB K-48219',
    vehiclePhoto: '/assets/aistudio/Car_fb9ee617.jpg',
    liveLat: 25.197,
    liveLng: 55.274,
    shareLiveLocation: true,
  },
};

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildInitialSlots(): PartnerSpaSlot[] {
  const now = new Date();
  const today = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const tomorrow = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  return [
    { id: 'slot-1', date: today, time: '10:00 AM', status: 'booked', customerName: 'Sara Al Mansoor' },
    { id: 'slot-2', date: today, time: '12:00 PM', status: 'available' },
    { id: 'slot-3', date: today, time: '03:00 PM', status: 'booked', customerName: 'Amna Khalid' },
    { id: 'slot-4', date: today, time: '06:00 PM', status: 'available' },
    { id: 'slot-5', date: tomorrow, time: '11:00 AM', status: 'available' },
    { id: 'slot-6', date: tomorrow, time: '04:00 PM', status: 'available' },
  ];
}

const INITIAL_REVIEWS: PartnerReviewItem[] = [
  {
    id: 'rev-m1',
    serviceId: 'mart',
    customerName: 'Zainab Tariq',
    rating: 5,
    comment: 'Super fast 25-min grocery delivery, fresh vegetables and sealed packing.',
    date: '2026-11-23',
  },
  {
    id: 'rev-e1',
    serviceId: 'eats',
    customerName: 'Ayesha Khan',
    rating: 5,
    comment: 'Biryani arrived piping hot with smooth OTP handoff.',
    date: '2026-11-23',
  },
  {
    id: 'rev-mk1',
    serviceId: 'marketplace',
    customerName: 'Salman Malik',
    rating: 5,
    comment: 'Original sealed product and transparent 3-day return guarantee.',
    date: '2026-11-22',
  },
  {
    id: 'rev-d1',
    serviceId: 'drive',
    customerName: 'Sana Mir',
    rating: 5,
    comment: 'Clean car, polite driver, reached Airport Terminal 3 ahead of time.',
    date: '2026-11-24',
  },
  {
    id: 'rev-h1',
    serviceId: 'homeservices',
    customerName: 'Faisal Mahmood',
    rating: 5,
    comment: 'Leak fixed neatly in 30 minutes. 50/50 split payment felt super safe.',
    date: '2026-11-23',
  },
  {
    id: 'rev-s1',
    serviceId: 'spa',
    customerName: 'Sara Al Mansoor',
    rating: 5,
    comment: 'Calm ambiance, punctual slot start, top-class therapist.',
    date: '2026-11-23',
  },
];

const INITIAL_SPA_STAFF: PartnerSpaStaffMember[] = [
  {
    id: 'staff-amina',
    name: 'Amina Al-Mansoor',
    gender: 'Female',
    role: 'Senior Holistic & Facial Therapist',
    experience: '8 Years Exp.',
    photoUrl: '/src/assets/images/amina_therapist_1795793267228.jpg',
    available: true,
    createdAt: '2026-11-01',
  },
  {
    id: 'staff-zara',
    name: 'Zara Khan',
    gender: 'Female',
    role: 'Master Hair Stylist & Salon Artist',
    experience: '7 Years Exp.',
    photoUrl: '/src/assets/images/zara_therapist_1795793267371.jpg',
    available: true,
    createdAt: '2026-11-01',
  },
  {
    id: 'staff-tariq',
    name: 'Tariq Mahmood',
    gender: 'Male',
    role: 'Sports Recovery & Grooming Specialist',
    experience: '9 Years Exp.',
    photoUrl: '/src/assets/images/tariq_therapist_1795793267227.jpg',
    available: true,
    createdAt: '2026-11-01',
  },
];

function safeReadPortal(): PartnerPortalState {
  try {
    const raw = window.localStorage.getItem(PORTAL_STORAGE_KEY);
    if (!raw) {
      return {
        shopOpenByKey: {},
        notificationsByKey: {},
        languageByKey: {},
        catalogByService: INITIAL_CATALOG,
        driveVehicleByKey: INITIAL_DRIVE_VEHICLE_BY_KEY,
        spaSlots: buildInitialSlots(),
        spaStaff: INITIAL_SPA_STAFF,
        reviews: INITIAL_REVIEWS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PartnerPortalState>;
    const baseHomeCatalog = parsed.catalogByService?.homeservices ?? INITIAL_CATALOG.homeservices;
    let mergedHomeCatalog = baseHomeCatalog;
    if (
      typeof window !== 'undefined' &&
      window.localStorage.getItem('sc_partner_plaster_seed_v1') !== '1'
    ) {
      const ids = new Set(baseHomeCatalog.map((item) => item.id));
      const missingPlaster = INITIAL_CATALOG.homeservices.filter(
        (item) => item.category === 'Plaster' && !ids.has(item.id),
      );
      if (missingPlaster.length > 0) {
        mergedHomeCatalog = [...baseHomeCatalog, ...missingPlaster];
      }
      try {
        window.localStorage.setItem('sc_partner_plaster_seed_v1', '1');
      } catch {
        // ignore storage errors
      }
    }
    const mergedCatalog: Record<AppServiceId, PartnerCatalogItem[]> = {
      mart: parsed.catalogByService?.mart ?? INITIAL_CATALOG.mart,
      eats: parsed.catalogByService?.eats ?? INITIAL_CATALOG.eats,
      marketplace: parsed.catalogByService?.marketplace ?? INITIAL_CATALOG.marketplace,
      drive: parsed.catalogByService?.drive ?? INITIAL_CATALOG.drive,
      homeservices: mergedHomeCatalog,
      spa: parsed.catalogByService?.spa ?? INITIAL_CATALOG.spa,
    };
    return {
      shopOpenByKey: parsed.shopOpenByKey ?? {},
      notificationsByKey: parsed.notificationsByKey ?? {},
      languageByKey: parsed.languageByKey ?? {},
      catalogByService: mergedCatalog,
      driveVehicleByKey: {
        ...INITIAL_DRIVE_VEHICLE_BY_KEY,
        ...(parsed.driveVehicleByKey ?? {}),
      },
      spaSlots:
        Array.isArray(parsed.spaSlots) && parsed.spaSlots.length > 0
          ? parsed.spaSlots
          : buildInitialSlots(),
      spaStaff:
        Array.isArray(parsed.spaStaff)
          ? parsed.spaStaff
          : INITIAL_SPA_STAFF,
      reviews:
        Array.isArray(parsed.reviews) && parsed.reviews.length > 0
          ? parsed.reviews
          : INITIAL_REVIEWS,
    };
  } catch {
    return {
      shopOpenByKey: {},
      notificationsByKey: {},
      languageByKey: {},
      catalogByService: INITIAL_CATALOG,
      driveVehicleByKey: INITIAL_DRIVE_VEHICLE_BY_KEY,
      spaSlots: buildInitialSlots(),
      spaStaff: INITIAL_SPA_STAFF,
      reviews: INITIAL_REVIEWS,
    };
  }
}

function safeWritePortal(next: PartnerPortalState): void {
  try {
    window.localStorage.setItem(PORTAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(PORTAL_UPDATE_EVENT));
}

function postPortalApi(url: string, method: 'POST' | 'PATCH' | 'DELETE', payload?: unknown): void {
  if (typeof fetch === 'undefined') return;
  void fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
  }).catch(() => {
    // non-blocking optimistic sync
  });
}

let hydratePromise: Promise<void> | null = null;
let lastHydratedAt = 0;

export async function hydratePartnerPortalFromServer(force = false): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  const now = Date.now();
  if (!force && now - lastHydratedAt < 2000) return;
  if (hydratePromise) return hydratePromise;

  hydratePromise = (async () => {
    try {
      const res = await fetch('/api/partner-portal/state');
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        items?: PartnerCatalogItem[];
        spaSlots?: PartnerSpaSlot[];
        kv?: Record<string, unknown>;
      };
      if (!data.ok) return;

      const serverItems = Array.isArray(data.items) ? data.items : [];
      const serverSlots = Array.isArray(data.spaSlots) ? data.spaSlots : [];
      const kv = data.kv || {};
      const deletedSet = new Set(
        Array.isArray(kv.deleted_item_ids)
          ? (kv.deleted_item_ids as unknown[]).map((x) => String(x))
          : []
      );

      const prev = safeReadPortal();
      const nextCatalog: Record<AppServiceId, PartnerCatalogItem[]> = {
        mart: [],
        eats: [],
        marketplace: [],
        drive: [],
        homeservices: [],
        spa: [],
      };

      const services: AppServiceId[] = ['mart', 'eats', 'marketplace', 'drive', 'homeservices', 'spa'];
      for (const svc of services) {
        const fromServer = serverItems.filter((it) => it && it.serviceId === svc && !deletedSet.has(it.id));
        const serverIds = new Set(fromServer.map((it) => it.id));
        const localRemaining = (prev.catalogByService[svc] || []).filter(
          (it) => !serverIds.has(it.id) && !deletedSet.has(it.id)
        );
        nextCatalog[svc] = [...fromServer, ...localRemaining];
      }

      const serverSlotIds = new Set(serverSlots.map((s) => s.id));
      const mergedSlots = [
        ...serverSlots,
        ...prev.spaSlots.filter((s) => !serverSlotIds.has(s.id)),
      ];

      const serverShopOpen =
        kv.shopOpenByKey && typeof kv.shopOpenByKey === 'object'
          ? (kv.shopOpenByKey as Record<string, boolean>)
          : {};
      const serverNotifications =
        kv.notificationsByKey && typeof kv.notificationsByKey === 'object'
          ? (kv.notificationsByKey as Record<string, boolean>)
          : {};
      const serverDriveVehicles =
        kv.driveVehicleByKey && typeof kv.driveVehicleByKey === 'object'
          ? (kv.driveVehicleByKey as Record<string, PartnerDriveVehicleInfo>)
          : {};
      const serverSpaStaff = Array.isArray(kv.spaStaff)
        ? (kv.spaStaff as PartnerSpaStaffMember[])
        : null;

      safeWritePortal({
        ...prev,
        shopOpenByKey: { ...prev.shopOpenByKey, ...serverShopOpen },
        notificationsByKey: { ...prev.notificationsByKey, ...serverNotifications },
        driveVehicleByKey: { ...prev.driveVehicleByKey, ...serverDriveVehicles },
        catalogByService: nextCatalog,
        spaSlots: mergedSlots,
        spaStaff: serverSpaStaff ?? prev.spaStaff,
      });
      lastHydratedAt = Date.now();
    } catch {
      // keep local state if offline
    } finally {
      hydratePromise = null;
    }
  })();

  return hydratePromise;
}

let eventsSubscribed = false;
let partnerPortalSseUnsub: (() => void) | null = null;
function ensurePartnerPortalRealtimeSubscription(): void {
  if (eventsSubscribed || typeof window === 'undefined') return;
  eventsSubscribed = true;
  partnerPortalSseUnsub?.();
  partnerPortalSseUnsub = subscribeSseEvent('partner-portal:updated', () => {
    void hydratePartnerPortalFromServer(true);
  });
  window.addEventListener(
    'pagehide',
    () => {
      partnerPortalSseUnsub?.();
      partnerPortalSseUnsub = null;
      eventsSubscribed = false;
    },
    { once: true }
  );
}

export function updatePartnerPortalState(
  updater: (prev: PartnerPortalState) => PartnerPortalState
): PartnerPortalState {
  const prev = safeReadPortal();
  const next = updater(prev);
  safeWritePortal(next);
  return next;
}

export function getPartnerKey(serviceId: AppServiceId | string, partnerId?: string): string {
  return `${serviceId}::${partnerId || `default-${serviceId}`}`;
}

export function isPartnerOnline(
  state: PartnerPortalState,
  serviceId: AppServiceId,
  partnerId?: string
): boolean {
  const key = getPartnerKey(serviceId, partnerId);
  return state.shopOpenByKey[key] ?? true;
}

export function togglePartnerOnline(serviceId: AppServiceId, partnerId?: string): boolean {
  const key = getPartnerKey(serviceId, partnerId);
  let nextVal = true;
  const nextState = updatePartnerPortalState((prev) => {
    const curr = prev.shopOpenByKey[key] ?? true;
    nextVal = !curr;
    return {
      ...prev,
      shopOpenByKey: {
        ...prev.shopOpenByKey,
        [key]: nextVal,
      },
    };
  });
  postPortalApi('/api/partner-portal/kv', 'POST', {
    key: 'shopOpenByKey',
    value: nextState.shopOpenByKey,
  });
  return nextVal;
}

export function setPartnerOnlineStatus(
  serviceId: AppServiceId,
  partnerId: string | undefined,
  online: boolean
): void {
  const key = getPartnerKey(serviceId, partnerId);
  const nextState = updatePartnerPortalState((prev) => ({
    ...prev,
    shopOpenByKey: {
      ...prev.shopOpenByKey,
      [key]: online,
    },
  }));
  postPortalApi('/api/partner-portal/kv', 'POST', {
    key: 'shopOpenByKey',
    value: nextState.shopOpenByKey,
  });
}

export function isPartnerNotificationsEnabled(
  state: PartnerPortalState,
  serviceId: AppServiceId | string,
  partnerId?: string
): boolean {
  const key = getPartnerKey(serviceId, partnerId);
  return state.notificationsByKey[key] ?? true;
}

export function setPartnerNotificationsEnabled(
  serviceId: AppServiceId | string,
  partnerId: string | undefined,
  enabled: boolean
): void {
  const key = getPartnerKey(serviceId, partnerId);
  const nextState = updatePartnerPortalState((prev) => {
    if (prev.notificationsByKey[key] === enabled) return prev;
    return {
      ...prev,
      notificationsByKey: {
        ...prev.notificationsByKey,
        [key]: enabled,
      },
    };
  });
  postPortalApi('/api/partner-portal/kv', 'POST', {
    key: 'notificationsByKey',
    value: nextState.notificationsByKey,
  });
}

export function addPartnerCatalogItem(item: Omit<PartnerCatalogItem, 'id'>): PartnerCatalogItem {
  const promoWindow = createSevenDayWindow();
  const created: PartnerCatalogItem = {
    ...item,
    id: `cat-${item.serviceId}-${Date.now()}`,
    createdAt: item.createdAt || promoWindow.createdAt,
    featuredUntil: item.featuredUntil || promoWindow.featuredUntil,
  };
  updatePartnerPortalState((prev) => ({
    ...prev,
    catalogByService: {
      ...prev.catalogByService,
      [item.serviceId]: [created, ...(prev.catalogByService[item.serviceId] || [])],
    },
  }));
  postPortalApi('/api/partner-portal/items', 'POST', { item: created });
  return created;
}

export function togglePartnerCatalogAvailability(
  serviceId: AppServiceId,
  itemId: string
): void {
  let updatedItem: PartnerCatalogItem | undefined;
  updatePartnerPortalState((prev) => ({
    ...prev,
    catalogByService: {
      ...prev.catalogByService,
      [serviceId]: (prev.catalogByService[serviceId] || []).map((x) => {
        if (x.id !== itemId) return x;
        updatedItem = { ...x, available: !x.available };
        return updatedItem;
      }),
    },
  }));
  if (updatedItem) {
    postPortalApi('/api/partner-portal/items', 'POST', { item: updatedItem });
  }
}

export function updatePartnerCatalogItem(
  serviceId: AppServiceId,
  itemId: string,
  patch: Partial<PartnerCatalogItem>
): void {
  let updatedItem: PartnerCatalogItem | undefined;
  updatePartnerPortalState((prev) => ({
    ...prev,
    catalogByService: {
      ...prev.catalogByService,
      [serviceId]: (prev.catalogByService[serviceId] || []).map((x) => {
        if (x.id !== itemId) return x;
        updatedItem = { ...x, ...patch };
        return updatedItem;
      }),
    },
  }));
  if (updatedItem) {
    postPortalApi('/api/partner-portal/items', 'POST', { item: updatedItem });
  } else {
    postPortalApi(`/api/partner-portal/items/${encodeURIComponent(itemId)}`, 'PATCH', {
      serviceId,
      patch,
    });
  }
}

export function deletePartnerCatalogItem(serviceId: AppServiceId, itemId: string): void {
  updatePartnerPortalState((prev) => ({
    ...prev,
    catalogByService: {
      ...prev.catalogByService,
      [serviceId]: (prev.catalogByService[serviceId] || []).filter((x) => x.id !== itemId),
    },
  }));
  postPortalApi(`/api/partner-portal/items/${encodeURIComponent(itemId)}`, 'DELETE');
}

export function upsertPartnerDriveVehicle(
  key: string,
  info: PartnerDriveVehicleInfo
): void {
  const nextState = updatePartnerPortalState((prev) => ({
    ...prev,
    driveVehicleByKey: {
      ...prev.driveVehicleByKey,
      [key]: info,
    },
  }));
  postPortalApi('/api/partner-portal/kv', 'POST', {
    key: 'driveVehicleByKey',
    value: nextState.driveVehicleByKey,
  });
}

export function addOrToggleSpaSlot(
  action: { type: 'add'; date: string; time: string } | { type: 'toggle'; slotId: string }
): void {
  let changedSlot: PartnerSpaSlot | undefined;
  updatePartnerPortalState((prev) => {
    if (action.type === 'add') {
      const slot: PartnerSpaSlot = {
        id: `slot-${Date.now()}`,
        date: action.date,
        time: action.time,
        status: 'available',
      };
      changedSlot = slot;
      return {
        ...prev,
        spaSlots: [slot, ...prev.spaSlots],
      };
    }
    return {
      ...prev,
      spaSlots: prev.spaSlots.map((s) => {
        if (s.id !== action.slotId) return s;
        changedSlot = {
          ...s,
          status: s.status === 'available' ? 'booked' : 'available',
          customerName: s.status === 'available' ? 'Reserved Slot' : undefined,
        };
        return changedSlot;
      }),
    };
  });
  if (changedSlot) {
    postPortalApi('/api/partner-portal/spa-slots', 'POST', { slot: changedSlot });
  }
}

export function upsertPartnerSpaStaff(staff: PartnerSpaStaffMember): void {
  const nextState = updatePartnerPortalState((prev) => {
    const exists = prev.spaStaff.some((s) => s.id === staff.id);
    return {
      ...prev,
      spaStaff: exists
        ? prev.spaStaff.map((s) => (s.id === staff.id ? staff : s))
        : [staff, ...prev.spaStaff],
    };
  });
  postPortalApi('/api/partner-portal/kv', 'POST', {
    key: 'spaStaff',
    value: nextState.spaStaff,
  });
}

export function togglePartnerSpaStaffAvailability(staffId: string): void {
  const nextState = updatePartnerPortalState((prev) => ({
    ...prev,
    spaStaff: prev.spaStaff.map((s) =>
      s.id === staffId ? { ...s, available: !s.available } : s
    ),
  }));
  postPortalApi('/api/partner-portal/kv', 'POST', {
    key: 'spaStaff',
    value: nextState.spaStaff,
  });
}

export function deletePartnerSpaStaff(staffId: string): void {
  const nextState = updatePartnerPortalState((prev) => ({
    ...prev,
    spaStaff: prev.spaStaff.filter((s) => s.id !== staffId),
  }));
  postPortalApi('/api/partner-portal/kv', 'POST', {
    key: 'spaStaff',
    value: nextState.spaStaff,
  });
}

export function usePartnerPortal(): PartnerPortalState {
  const [state, setState] = useState<PartnerPortalState>(() => safeReadPortal());
  useEffect(() => {
    ensurePartnerPortalRealtimeSubscription();
    void hydratePartnerPortalFromServer();
    const sync = () => setState(safeReadPortal());
    window.addEventListener(PORTAL_UPDATE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PORTAL_UPDATE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return state;
}
