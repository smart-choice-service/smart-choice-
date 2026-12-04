import { useEffect, useState } from 'react';
import {
  AD_SLIDES,
  AdSlide,
  DEFAULT_SERVICE_APP_BANNERS,
  DELIVERY_BOY_SERVICE_ITEM,
  OfferItem,
  SERVICE_ITEMS,
  ServiceAppBannerConfig,
  ServiceCatalogItem,
  ServiceItem,
  SMART_DRIVE_VEHICLES,
  SmartDriveVehicleOption,
  SPECIAL_OFFERS,
  TAXI_SERVICE_ITEM,
} from '../data/servicesData';
import type { CustomerAccount, PartnerAccount } from './authStorage';
import { subscribeSseEvent } from './sharedSseClient';

export interface ManagedServiceItem extends ServiceItem {
  enabled: boolean;
  commissionPct: number;
  maintenanceNote?: string;
  isCustom?: boolean;
}

export interface AdminStoredServiceOrder {
  id: string;
  serviceId: string;
  serviceTitle: string;
  itemsSummary: string;
  address: string;
  total: number;
  originalTotal?: number;
  workerShare?: number;
  paidAmount?: number;
  remainingAmount?: number;
  paymentHistory?: Array<{
    id: string;
    date: string;
    originalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    note?: string;
  }>;
  timestamp: string;
  status?: 'Pending' | 'Confirmed' | 'In Progress' | 'Completed' | 'Cancelled';
  cancelledBy?: 'customer' | 'partner' | 'admin';
  cancelReason?: string;
}

export interface AdminSessionInfo {
  username: string;
  loggedInAt: string;
}

interface AdminPlatformConfig {
  services: Record<string, Partial<ManagedServiceItem>>;
  customServices: ManagedServiceItem[];
  offers: OfferItem[] | null;
  adSlides: AdSlide[] | null;
  driveVehicles: SmartDriveVehicleOption[] | null;
  serviceBanners: Record<string, Partial<ServiceAppBannerConfig>>;
}

const ADMIN_CONFIG_STORAGE_KEY = 'sc_admin_services_config_v1';
const SERVICE_ENABLED_FLAGS_KEY = 'sc_service_enabled_flags_v1';
const ADMIN_SESSION_STORAGE_KEY = 'sc_admin_session_v1';
const SERVICE_ORDERS_KEY = 'sc_service_orders_v1';
const CUSTOMERS_STORAGE_KEY = 'sc_customer_accounts_v1';
const PARTNERS_STORAGE_KEY = 'sc_partner_accounts_v1';
const SPLASH_IMAGE_STORAGE_KEY = 'sc_splash_image_url_v1';
const SPLASH_DURATION_STORAGE_KEY = 'sc_splash_duration_sec_v1';
const UPDATE_EVENT = 'sc-admin-config-updated';

export const DEFAULT_SPLASH_IMAGE_URL =
  '/assets/aistudio/WhatsApp_Image_2026-11-29_at_1.31.20_PM_ad2f74ce.jpeg';
export const DEFAULT_SPLASH_DURATION_SECONDS = 2;
export const MIN_SPLASH_DURATION_SECONDS = 1;
export const MAX_SPLASH_DURATION_SECONDS = 15;

const EMPTY_CONFIG: AdminPlatformConfig = {
  services: {},
  customServices: [],
  offers: null,
  adSlides: null,
  driveVehicles: null,
  serviceBanners: {},
};

const jsonReadCache = new Map<string, { raw: string; parsed: unknown }>();
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (!ev.key) {
      jsonReadCache.clear();
    } else {
      jsonReadCache.delete(ev.key);
    }
  });
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      jsonReadCache.delete(key);
      return fallback;
    }
    const cached = jsonReadCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.parsed as T;
    }
    const parsed = JSON.parse(raw) as T;
    jsonReadCache.set(key, { raw, parsed });
    return parsed;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    const json = JSON.stringify(value);
    jsonReadCache.set(key, { raw: json, parsed: value });
    window.localStorage.setItem(key, json);
  } catch {
    // ignore storage errors
  }
}

function notifyConfigUpdated() {
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
}

let adminSessionMemory: AdminSessionInfo | null = null;

if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getAdminSession(): AdminSessionInfo | null {
  return adminSessionMemory;
}

export function saveAdminSession(username: string): AdminSessionInfo {
  const session: AdminSessionInfo = {
    username: username.trim() || 'Admin',
    loggedInAt: new Date().toISOString(),
  };
  adminSessionMemory = session;
  notifyConfigUpdated();
  return session;
}

export function clearAdminSession(): void {
  adminSessionMemory = null;
  try {
    window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
  notifyConfigUpdated();
}

let inMemoryConfig: AdminPlatformConfig | null = null;
let lastConfigWriteFailed = false;

function readRawConfig(): AdminPlatformConfig {
  const baseCfg =
    lastConfigWriteFailed && inMemoryConfig
      ? inMemoryConfig
      : safeRead<AdminPlatformConfig>(ADMIN_CONFIG_STORAGE_KEY, EMPTY_CONFIG);
  const enabledFlags = safeRead<Record<string, boolean>>(SERVICE_ENABLED_FLAGS_KEY, {});
  const mergedServices: Record<string, Partial<ManagedServiceItem>> = {
    ...(baseCfg.services ?? {}),
  };
  Object.entries(enabledFlags).forEach(([id, flag]) => {
    if (typeof flag === 'boolean') {
      mergedServices[id] = {
        ...(mergedServices[id] ?? {}),
        enabled: flag,
      };
    }
  });
  return {
    services: mergedServices,
    customServices: Array.isArray(baseCfg.customServices) ? baseCfg.customServices : [],
    offers: baseCfg.offers ?? null,
    adSlides: baseCfg.adSlides ?? null,
    driveVehicles: baseCfg.driveVehicles ?? null,
    serviceBanners: baseCfg.serviceBanners ?? {},
  };
}

function writeRawConfig(next: AdminPlatformConfig): void {
  inMemoryConfig = next;
  const enabledFlags: Record<string, boolean> = {};
  Object.entries(next.services ?? {}).forEach(([id, svc]) => {
    if (typeof svc?.enabled === 'boolean') {
      enabledFlags[id] = svc.enabled;
    }
  });
  (next.customServices ?? []).forEach((cs) => {
    if (typeof cs?.enabled === 'boolean') {
      enabledFlags[cs.id] = cs.enabled;
    }
  });
  safeWrite(SERVICE_ENABLED_FLAGS_KEY, enabledFlags);
  try {
    window.localStorage.setItem(ADMIN_CONFIG_STORAGE_KEY, JSON.stringify(next));
    lastConfigWriteFailed = false;
  } catch {
    lastConfigWriteFailed = true;
  }
  notifyConfigUpdated();
}

const DEFAULT_SERVICE_COMMISSION_PCT: Record<string, number> = {
  eats: 25,
  mart: 15,
  marketplace: 10,
  drive: 20,
  homeservices: 10,
  spa: 20,
};

export function getManagedServices(): ManagedServiceItem[] {
  const cfg = readRawConfig();
  const builtIn = SERVICE_ITEMS.map((base) => {
    const override = cfg.services[base.id] ?? {};
    const normalizedTitle =
      base.id === 'mart' &&
      typeof override.title === 'string' &&
      /eats|grocery/i.test(override.title)
        ? 'MART'
        : (override.title ?? base.title);
    const normalizedIcon =
      base.id === 'mart' &&
      typeof override.iconName === 'string' &&
      /restaurant|fastfood|dining/i.test(override.iconName)
        ? 'shopping_cart'
        : (override.iconName ?? base.iconName);
    const normalizedImageUrl =
      base.id === 'drive' &&
      (!override.imageUrl ||
        override.imageUrl === '/assets/services/svc_drive.jpg' ||
        override.imageUrl === '/assets/services/svc_drive_logo.jpg' ||
        override.imageUrl === '/assets/aistudio/WhatsApp_Image_2026-11-17_at_4.56.51_PM_3638a8c1.jpeg' ||
        override.imageUrl === '/assets/aistudio/smart_choice_44444444_80bd4da0.png')
        ? base.imageUrl
        : (override.imageUrl ?? base.imageUrl);
    let resolvedCatalog = Array.isArray(override.catalog) ? override.catalog : base.catalog;
    if (base.id === 'spa' && Array.isArray(override.catalog)) {
      const existingNames = new Set(
        override.catalog.map((c) => c.name.trim().toLowerCase())
      );
      const missingSpaDefaults = base.catalog.filter(
        (c) => !existingNames.has(c.name.trim().toLowerCase())
      );
      if (missingSpaDefaults.length > 0) {
        resolvedCatalog = [...missingSpaDefaults, ...override.catalog];
      }
    }
    return {
      ...base,
      ...override,
      isCustom: false,
      title: normalizedTitle,
      iconName: normalizedIcon,
      imageUrl: normalizedImageUrl,
      highlights: Array.isArray(override.highlights) ? override.highlights : base.highlights,
      catalog: resolvedCatalog,
      enabled: override.enabled !== undefined ? Boolean(override.enabled) : true,
      commissionPct:
        typeof override.commissionPct === 'number' && Number.isFinite(override.commissionPct)
          ? override.commissionPct
          : DEFAULT_SERVICE_COMMISSION_PCT[base.id] ?? 20,
      maintenanceNote: override.maintenanceNote ?? '',
    };
  });

  const builtInIds = new Set(builtIn.map((s) => s.id));
  const custom = (cfg.customServices ?? [])
    .filter(
      (item) =>
        item &&
        item.id &&
        !builtInIds.has(item.id) &&
        item.id !== TAXI_SERVICE_ITEM.id &&
        item.id !== DELIVERY_BOY_SERVICE_ITEM.id
    )
    .map((base) => {
      const override = cfg.services[base.id] ?? {};
      return {
        ...base,
        ...override,
        id: base.id,
        isCustom: true,
        title: (override.title ?? base.title ?? 'NEW SERVICE').trim() || 'NEW SERVICE',
        subtitle: override.subtitle ?? base.subtitle ?? 'Custom Service',
        alt: override.alt ?? base.alt ?? base.title ?? 'Custom Service',
        imageUrl: override.imageUrl ?? base.imageUrl ?? '',
        iconName: override.iconName ?? base.iconName ?? 'category',
        fallbackGradient:
          override.fallbackGradient ?? base.fallbackGradient ?? 'from-orange-500/20 to-amber-500/20',
        description: override.description ?? base.description ?? '',
        highlights: Array.isArray(override.highlights)
          ? override.highlights
          : Array.isArray(base.highlights) && base.highlights.length > 0
            ? base.highlights
            : ['Featured'],
        eta: override.eta ?? base.eta ?? '30 mins',
        basePricePkr:
          typeof override.basePricePkr === 'number'
            ? override.basePricePkr
            : base.basePricePkr ?? 500,
        catalog: Array.isArray(override.catalog)
          ? override.catalog
          : Array.isArray(base.catalog)
            ? base.catalog
            : [],
        enabled:
          override.enabled !== undefined
            ? Boolean(override.enabled)
            : base.enabled !== undefined
              ? Boolean(base.enabled)
              : true,
        commissionPct:
          typeof override.commissionPct === 'number' && Number.isFinite(override.commissionPct)
            ? override.commissionPct
            : typeof base.commissionPct === 'number' && Number.isFinite(base.commissionPct)
              ? base.commissionPct
              : 15,
        maintenanceNote: override.maintenanceNote ?? base.maintenanceNote ?? '',
      };
    });

  return [...builtIn, ...custom];
}

export function getManagedTaxiService(): ManagedServiceItem {
  const cfg = readRawConfig();
  const override = cfg.services[TAXI_SERVICE_ITEM.id] ?? {};
  return {
    ...TAXI_SERVICE_ITEM,
    ...override,
    isCustom: false,
    title: override.title ?? TAXI_SERVICE_ITEM.title,
    subtitle: override.subtitle ?? TAXI_SERVICE_ITEM.subtitle,
    iconName: override.iconName ?? TAXI_SERVICE_ITEM.iconName,
    imageUrl: override.imageUrl ?? TAXI_SERVICE_ITEM.imageUrl,
    highlights: Array.isArray(override.highlights) ? override.highlights : TAXI_SERVICE_ITEM.highlights,
    catalog: Array.isArray(override.catalog) ? override.catalog : TAXI_SERVICE_ITEM.catalog,
    enabled: override.enabled !== undefined ? Boolean(override.enabled) : true,
    commissionPct:
      typeof override.commissionPct === 'number' && Number.isFinite(override.commissionPct)
        ? override.commissionPct
        : 20,
    maintenanceNote: override.maintenanceNote ?? '',
  };
}

export function getAllManagedServicesWithTaxi(): ManagedServiceItem[] {
  return [...getManagedServices(), getManagedTaxiService()];
}

export function getManagedDeliveryService(): ManagedServiceItem {
  const cfg = readRawConfig();
  const override = cfg.services[DELIVERY_BOY_SERVICE_ITEM.id] ?? {};
  return {
    ...DELIVERY_BOY_SERVICE_ITEM,
    ...override,
    isCustom: false,
    title: override.title ?? DELIVERY_BOY_SERVICE_ITEM.title,
    subtitle: override.subtitle ?? DELIVERY_BOY_SERVICE_ITEM.subtitle,
    iconName: override.iconName ?? DELIVERY_BOY_SERVICE_ITEM.iconName,
    imageUrl: override.imageUrl ?? DELIVERY_BOY_SERVICE_ITEM.imageUrl,
    highlights: Array.isArray(override.highlights)
      ? override.highlights
      : DELIVERY_BOY_SERVICE_ITEM.highlights,
    catalog: Array.isArray(override.catalog) ? override.catalog : DELIVERY_BOY_SERVICE_ITEM.catalog,
    enabled: override.enabled !== undefined ? Boolean(override.enabled) : true,
    commissionPct:
      typeof override.commissionPct === 'number' && Number.isFinite(override.commissionPct)
        ? override.commissionPct
        : 20,
    maintenanceNote: override.maintenanceNote ?? '',
  };
}

export function getAllManagedServicesWithTaxiAndDelivery(): ManagedServiceItem[] {
  return [...getManagedServices(), getManagedTaxiService(), getManagedDeliveryService()];
}

export interface CreateCustomServiceInput {
  title: string;
  subtitle?: string;
  description?: string;
  eta?: string;
  imageUrl?: string;
  iconName?: string;
  fallbackGradient?: string;
  commissionPct?: number;
  basePricePkr?: number;
  highlights?: string[];
  enabled?: boolean;
  initialItem?: {
    name: string;
    category?: string;
    priceAmount: number;
    description?: string;
  } | null;
}

export function createCustomService(input: CreateCustomServiceInput): ManagedServiceItem {
  const cfg = readRawConfig();
  const cleanTitle = input.title.trim() || 'NEW SERVICE';
  const slug =
    cleanTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 20) || 'service';
  const uniqueId = `svc-${slug}-${Date.now().toString(36).slice(-4)}`;
  const cleanHighlights =
    Array.isArray(input.highlights) && input.highlights.length > 0
      ? input.highlights.map((h) => h.trim()).filter(Boolean)
      : ['Featured', 'Express Service'];
  const safeComm =
    typeof input.commissionPct === 'number' && Number.isFinite(input.commissionPct)
      ? Math.min(100, Math.max(0, Math.round(input.commissionPct * 100) / 100))
      : 15;
  const cleanIcon = input.iconName?.trim() || 'category';
  const initialCatalog: ServiceCatalogItem[] =
    input.initialItem && input.initialItem.name.trim()
      ? [
          {
            id: `${uniqueId}-item-1`,
            category: input.initialItem.category?.trim() || cleanHighlights[0] || 'Featured',
            name: input.initialItem.name.trim(),
            description:
              input.initialItem.description?.trim() || `${cleanTitle} service package`,
            eta: input.eta?.trim() || '30 mins',
            rating: '4.9',
            priceAmount: Math.max(0, Number(input.initialItem.priceAmount) || 0),
            iconName: cleanIcon,
          },
        ]
      : [];

  const created: ManagedServiceItem = {
    id: uniqueId,
    isCustom: true,
    title: cleanTitle,
    subtitle: input.subtitle?.trim() || '24/7 On-Demand Service',
    alt: `${cleanTitle} — Smart Choice Service`,
    imageUrl: input.imageUrl?.trim() || '',
    iconName: cleanIcon,
    fallbackGradient: input.fallbackGradient || 'from-orange-500/20 to-amber-500/20',
    description:
      input.description?.trim() ||
      `Book verified ${cleanTitle} specialists with live tracking and transparent pricing.`,
    highlights: cleanHighlights,
    eta: input.eta?.trim() || '30–45 mins',
    basePricePkr: typeof input.basePricePkr === 'number' ? input.basePricePkr : 500,
    catalog: initialCatalog,
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : true,
    commissionPct: safeComm,
    maintenanceNote: '',
  };

  const next: AdminPlatformConfig = {
    ...cfg,
    customServices: [...(cfg.customServices ?? []), created],
    services: {
      ...cfg.services,
      [uniqueId]: {
        title: created.title,
        subtitle: created.subtitle,
        alt: created.alt,
        imageUrl: created.imageUrl,
        iconName: created.iconName,
        fallbackGradient: created.fallbackGradient,
        description: created.description,
        highlights: created.highlights,
        eta: created.eta,
        catalog: created.catalog,
        enabled: created.enabled,
        commissionPct: created.commissionPct,
      },
    },
  };
  writeRawConfig(next);
  return created;
}

export function deleteCustomService(serviceId: string): ManagedServiceItem[] {
  const cfg = readRawConfig();
  const nextCustom = (cfg.customServices ?? []).filter((s) => s.id !== serviceId);
  const nextServices = { ...cfg.services };
  delete nextServices[serviceId];
  const nextBanners = { ...(cfg.serviceBanners ?? {}) };
  delete nextBanners[serviceId];
  writeRawConfig({
    ...cfg,
    customServices: nextCustom,
    services: nextServices,
    serviceBanners: nextBanners,
  });
  return getManagedServices();
}

export function saveManagedService(
  serviceId: string,
  patch: Partial<ManagedServiceItem>
): ManagedServiceItem[] {
  const cfg = readRawConfig();
  const prev = cfg.services[serviceId] ?? {};
  const nextCustom = (cfg.customServices ?? []).map((cs) =>
    cs.id === serviceId ? { ...cs, ...patch, id: cs.id, isCustom: true } : cs
  );
  const next: AdminPlatformConfig = {
    ...cfg,
    customServices: nextCustom,
    services: {
      ...cfg.services,
      [serviceId]: {
        ...prev,
        ...patch,
      },
    },
  };
  writeRawConfig(next);
  return getManagedServices();
}

export function saveMultipleManagedServicesEnabled(
  serviceIds: string[],
  enabled: boolean
): ManagedServiceItem[] {
  const cfg = readRawConfig();
  const idSet = new Set(serviceIds);
  const nextServices = { ...cfg.services };
  serviceIds.forEach((id) => {
    nextServices[id] = {
      ...(nextServices[id] ?? {}),
      enabled,
    };
  });
  const nextCustom = (cfg.customServices ?? []).map((cs) =>
    idSet.has(cs.id) ? { ...cs, enabled } : cs
  );
  writeRawConfig({
    ...cfg,
    customServices: nextCustom,
    services: nextServices,
  });
  return getManagedServices();
}

export function saveServiceCatalogItem(
  serviceId: string,
  item: ServiceCatalogItem
): ManagedServiceItem[] {
  const services = getAllManagedServicesWithTaxi();
  const target = services.find((s) => s.id === serviceId);
  if (!target) return getManagedServices();
  const exists = target.catalog.some((c) => c.id === item.id);
  const nextCatalog = exists
    ? target.catalog.map((c) => (c.id === item.id ? item : c))
    : [...target.catalog, item];
  return saveManagedService(serviceId, { catalog: nextCatalog });
}

export function deleteServiceCatalogItem(
  serviceId: string,
  itemId: string
): ManagedServiceItem[] {
  const services = getAllManagedServicesWithTaxi();
  const target = services.find((s) => s.id === serviceId);
  if (!target) return getManagedServices();
  return saveManagedService(serviceId, {
    catalog: target.catalog.filter((c) => c.id !== itemId),
  });
}

export function getManagedOffers(): OfferItem[] {
  const cfg = readRawConfig();
  return Array.isArray(cfg.offers) ? cfg.offers : SPECIAL_OFFERS;
}

export function saveManagedOffers(offers: OfferItem[]): void {
  const cfg = readRawConfig();
  writeRawConfig({ ...cfg, offers });
}

export function getManagedAdSlides(): AdSlide[] {
  const cfg = readRawConfig();
  return Array.isArray(cfg.adSlides) ? cfg.adSlides : AD_SLIDES;
}

export function saveManagedAdSlides(adSlides: AdSlide[]): void {
  const cfg = readRawConfig();
  writeRawConfig({ ...cfg, adSlides });
}

export function getManagedServiceBanners(): Record<string, ServiceAppBannerConfig> {
  const cfg = readRawConfig();
  const overrides = cfg.serviceBanners ?? {};
  const result: Record<string, ServiceAppBannerConfig> = {};
  const allServices = getAllManagedServicesWithTaxi();

  for (const svc of allServices) {
    const base = DEFAULT_SERVICE_APP_BANNERS[svc.id] ?? {
      serviceId: svc.id,
      serviceTitle: svc.title,
      enabled: true,
      mediaType: 'photo' as const,
      imageUrl: svc.imageUrl,
      videoUrl: '',
      title: svc.title,
      subtitle: svc.subtitle,
      badgeLabel: `${svc.title} PROMO`,
      displaySeconds: 6,
      updatedAt: '',
    };
    const ov = overrides[svc.id] ?? {};
    result[svc.id] = {
      ...base,
      ...ov,
      serviceId: svc.id,
      serviceTitle: ov.serviceTitle ?? base.serviceTitle,
      enabled: ov.enabled !== undefined ? Boolean(ov.enabled) : base.enabled,
      mediaType: ov.mediaType === 'video' ? 'video' : ov.mediaType === 'photo' ? 'photo' : base.mediaType,
      imageUrl: ov.imageUrl !== undefined ? ov.imageUrl : base.imageUrl,
      videoUrl: ov.videoUrl !== undefined ? ov.videoUrl : base.videoUrl,
    };
  }
  return result;
}

export function getManagedServiceBanner(serviceId: string): ServiceAppBannerConfig {
  const all = getManagedServiceBanners();
  if (all[serviceId]) return all[serviceId];
  return (
    DEFAULT_SERVICE_APP_BANNERS[serviceId] ?? {
      serviceId,
      serviceTitle: serviceId.toUpperCase(),
      enabled: true,
      mediaType: 'photo',
      imageUrl: '',
      videoUrl: '',
      title: serviceId.toUpperCase(),
      subtitle: 'Smart Choice Service',
      badgeLabel: 'PROMO',
      displaySeconds: 6,
      updatedAt: '',
    }
  );
}

export function saveManagedServiceBanner(
  serviceId: string,
  patch: Partial<ServiceAppBannerConfig>
): Record<string, ServiceAppBannerConfig> {
  const cfg = readRawConfig();
  const prev = cfg.serviceBanners?.[serviceId] ?? {};
  const next: AdminPlatformConfig = {
    ...cfg,
    serviceBanners: {
      ...cfg.serviceBanners,
      [serviceId]: {
        ...prev,
        ...patch,
        serviceId,
        updatedAt: new Date().toISOString(),
      },
    },
  };
  writeRawConfig(next);
  return getManagedServiceBanners();
}

export function toggleManagedServiceBanner(
  serviceId: string,
  enabled: boolean
): Record<string, ServiceAppBannerConfig> {
  return saveManagedServiceBanner(serviceId, { enabled });
}

export function resetManagedServiceBanner(
  serviceId: string
): Record<string, ServiceAppBannerConfig> {
  const cfg = readRawConfig();
  const nextBanners = { ...(cfg.serviceBanners ?? {}) };
  delete nextBanners[serviceId];
  writeRawConfig({ ...cfg, serviceBanners: nextBanners });
  return getManagedServiceBanners();
}

export function getManagedDriveVehicles(): SmartDriveVehicleOption[] {
  const cfg = readRawConfig();
  return Array.isArray(cfg.driveVehicles) ? cfg.driveVehicles : SMART_DRIVE_VEHICLES;
}

export function saveManagedDriveVehicles(driveVehicles: SmartDriveVehicleOption[]): void {
  const cfg = readRawConfig();
  writeRawConfig({ ...cfg, driveVehicles });
}

export function resetAllAdminOverrides(): void {
  inMemoryConfig = null;
  lastConfigWriteFailed = false;
  try {
    window.localStorage.removeItem(ADMIN_CONFIG_STORAGE_KEY);
    window.localStorage.removeItem(SERVICE_ENABLED_FLAGS_KEY);
  } catch {
    // ignore
  }
  notifyConfigUpdated();
}

export function getAdminServiceOrders(): AdminStoredServiceOrder[] {
  return safeRead<AdminStoredServiceOrder[]>(SERVICE_ORDERS_KEY, []);
}

export function updateAdminServiceOrderStatus(
  orderId: string,
  status: NonNullable<AdminStoredServiceOrder['status']>,
  meta?: { cancelledBy?: 'customer' | 'partner' | 'admin'; cancelReason?: string }
): AdminStoredServiceOrder[] {
  const orders = getAdminServiceOrders();
  const updated = orders.map((o) =>
    o.id === orderId
      ? {
          ...o,
          status,
          ...(meta?.cancelledBy ? { cancelledBy: meta.cancelledBy } : {}),
          ...(meta?.cancelReason ? { cancelReason: meta.cancelReason } : {}),
        }
      : o
  );
  safeWrite(SERVICE_ORDERS_KEY, updated);
  notifyConfigUpdated();
  window.dispatchEvent(new CustomEvent('sc-bookings-synced'));
  return updated;
}

export function updateAdminServiceOrderAmounts(
  orderId: string,
  patch: Partial<
    Pick<
      AdminStoredServiceOrder,
      'total' | 'originalTotal' | 'workerShare' | 'paidAmount' | 'remainingAmount' | 'paymentHistory' | 'status'
    >
  >
): AdminStoredServiceOrder[] {
  const orders = getAdminServiceOrders();
  const updated = orders.map((o) => (o.id === orderId ? { ...o, ...patch } : o));
  safeWrite(SERVICE_ORDERS_KEY, updated);
  notifyConfigUpdated();
  return updated;
}

export function removeAdminServiceOrder(orderId: string): AdminStoredServiceOrder[] {
  const orders = getAdminServiceOrders();
  const updated = orders.filter((o) => o.id !== orderId);
  safeWrite(SERVICE_ORDERS_KEY, updated);
  notifyConfigUpdated();
  return updated;
}

export function removeCustomerAccountById(customerId: string): CustomerAccount[] {
  const list = safeRead<CustomerAccount[]>(CUSTOMERS_STORAGE_KEY, []);
  const next = list.filter((c) => c.id !== customerId);
  safeWrite(CUSTOMERS_STORAGE_KEY, next);
  notifyConfigUpdated();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));
  }
  return next;
}

export function removePartnerAccountById(partnerId: string): PartnerAccount[] {
  const list = safeRead<PartnerAccount[]>(PARTNERS_STORAGE_KEY, []);
  const next = list.filter((p) => p.id !== partnerId);
  safeWrite(PARTNERS_STORAGE_KEY, next);
  notifyConfigUpdated();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
  }
  return next;
}

export function useAdminPlatformData() {
  const [services, setServices] = useState<ManagedServiceItem[]>(() => getManagedServices());
  const [taxiService, setTaxiService] = useState<ManagedServiceItem>(() => getManagedTaxiService());
  const [deliveryService, setDeliveryService] = useState<ManagedServiceItem>(() =>
    getManagedDeliveryService()
  );
  const [offers, setOffers] = useState<OfferItem[]>(() => getManagedOffers());
  const [adSlides, setAdSlides] = useState<AdSlide[]>(() => getManagedAdSlides());
  const [driveVehicles, setDriveVehicles] = useState<SmartDriveVehicleOption[]>(() =>
    getManagedDriveVehicles()
  );
  const [serviceBanners, setServiceBanners] = useState<Record<string, ServiceAppBannerConfig>>(() =>
    getManagedServiceBanners()
  );
  const [adminSession, setAdminSession] = useState<AdminSessionInfo | null>(() =>
    getAdminSession()
  );

  useEffect(() => {
    const sync = () => {
      setServices(getManagedServices());
      setTaxiService(getManagedTaxiService());
      setDeliveryService(getManagedDeliveryService());
      setOffers(getManagedOffers());
      setAdSlides(getManagedAdSlides());
      setDriveVehicles(getManagedDriveVehicles());
      setServiceBanners(getManagedServiceBanners());
      setAdminSession(getAdminSession());
    };
    window.addEventListener(UPDATE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(UPDATE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return {
    services,
    taxiService,
    deliveryService,
    offers,
    adSlides,
    driveVehicles,
    serviceBanners,
    adminSession,
  };
}

export function useServiceAppBanner(serviceId: string): ServiceAppBannerConfig {
  const [banner, setBanner] = useState<ServiceAppBannerConfig>(() =>
    getManagedServiceBanner(serviceId)
  );

  useEffect(() => {
    const sync = () => setBanner(getManagedServiceBanner(serviceId));
    sync();
    window.addEventListener(UPDATE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(UPDATE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [serviceId]);

  return banner;
}

export interface SplashScreenConfig {
  imageUrl: string;
  durationSeconds: number;
}

export function clampSplashDurationSeconds(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return DEFAULT_SPLASH_DURATION_SECONDS;
  return Math.min(
    MAX_SPLASH_DURATION_SECONDS,
    Math.max(MIN_SPLASH_DURATION_SECONDS, Math.round(num))
  );
}

export function getSplashImageUrl(): string {
  try {
    const stored = window.localStorage.getItem(SPLASH_IMAGE_STORAGE_KEY);
    if (stored && stored.trim()) {
      return stored.trim();
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SPLASH_IMAGE_URL;
}

export function getSplashDurationSeconds(): number {
  try {
    const stored = window.localStorage.getItem(SPLASH_DURATION_STORAGE_KEY);
    if (stored !== null && stored.trim() !== '') {
      return clampSplashDurationSeconds(stored);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SPLASH_DURATION_SECONDS;
}

export function getSplashConfig(): SplashScreenConfig {
  return {
    imageUrl: getSplashImageUrl(),
    durationSeconds: getSplashDurationSeconds(),
  };
}

function setSplashImageUrlLocal(url: string, notify = true): string {
  const clean = url.trim() || DEFAULT_SPLASH_IMAGE_URL;
  try {
    if (clean === DEFAULT_SPLASH_IMAGE_URL) {
      window.localStorage.removeItem(SPLASH_IMAGE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SPLASH_IMAGE_STORAGE_KEY, clean);
    }
  } catch {
    // ignore storage quota errors
  }
  if (notify) notifyConfigUpdated();
  return clean;
}

function setSplashDurationSecondsLocal(durationSeconds: number, notify = true): number {
  const clean = clampSplashDurationSeconds(durationSeconds);
  try {
    if (clean === DEFAULT_SPLASH_DURATION_SECONDS) {
      window.localStorage.removeItem(SPLASH_DURATION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SPLASH_DURATION_STORAGE_KEY, String(clean));
    }
  } catch {
    // ignore storage quota errors
  }
  if (notify) notifyConfigUpdated();
  return clean;
}

export async function saveSplashConfig(patch: {
  imageUrl?: string;
  durationSeconds?: number;
}): Promise<SplashScreenConfig> {
  const nextUrl =
    patch.imageUrl !== undefined
      ? setSplashImageUrlLocal(patch.imageUrl, false)
      : getSplashImageUrl();
  const nextDuration =
    patch.durationSeconds !== undefined
      ? setSplashDurationSecondsLocal(patch.durationSeconds, false)
      : getSplashDurationSeconds();
  notifyConfigUpdated();

  try {
    await fetch('/api/splash-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageUrl: nextUrl,
        durationSeconds: nextDuration,
      }),
    });
  } catch {
    // local storage already updated
  }
  return { imageUrl: nextUrl, durationSeconds: nextDuration };
}

export async function saveSplashImageUrl(imageUrl: string): Promise<string> {
  const saved = await saveSplashConfig({ imageUrl });
  return saved.imageUrl;
}

export async function resetSplashImageUrl(): Promise<string> {
  return saveSplashImageUrl(DEFAULT_SPLASH_IMAGE_URL);
}

export async function resetSplashConfig(): Promise<SplashScreenConfig> {
  return saveSplashConfig({
    imageUrl: DEFAULT_SPLASH_IMAGE_URL,
    durationSeconds: DEFAULT_SPLASH_DURATION_SECONDS,
  });
}

export async function hydrateSplashConfigFromServer(): Promise<SplashScreenConfig> {
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tid = ctrl ? window.setTimeout(() => ctrl.abort(), 2500) : null;
    const res = await fetch('/api/splash-config', ctrl ? { signal: ctrl.signal } : undefined);
    if (tid !== null) window.clearTimeout(tid);
    if (!res.ok) return getSplashConfig();
    const data = (await res.json().catch(() => ({}))) as {
      imageUrl?: string;
      durationSeconds?: number;
    };
    const serverUrl = String(data.imageUrl || '').trim();
    const hasDuration = data.durationSeconds !== undefined && data.durationSeconds !== null;
    if (serverUrl) {
      setSplashImageUrlLocal(serverUrl, false);
    }
    if (hasDuration) {
      setSplashDurationSecondsLocal(data.durationSeconds as number, false);
    }
    if (serverUrl || hasDuration) {
      notifyConfigUpdated();
    }
  } catch {
    // keep local value
  }
  return getSplashConfig();
}

export function useSplashConfig(): SplashScreenConfig {
  const [config, setConfig] = useState<SplashScreenConfig>(() => getSplashConfig());

  useEffect(() => {
    const sync = () => setConfig(getSplashConfig());
    window.addEventListener(UPDATE_EVENT, sync);
    window.addEventListener('storage', sync);

    const unsubSse = subscribeSseEvent('splash_config_updated', (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as {
          imageUrl?: string;
          durationSeconds?: number;
        };
        let changed = false;
        if (parsed?.imageUrl) {
          setSplashImageUrlLocal(parsed.imageUrl, false);
          changed = true;
        }
        if (parsed?.durationSeconds !== undefined) {
          setSplashDurationSecondsLocal(parsed.durationSeconds, false);
          changed = true;
        }
        if (changed) {
          notifyConfigUpdated();
          setConfig(getSplashConfig());
        }
      } catch {
        // ignore malformed SSE event
      }
    });

    return () => {
      window.removeEventListener(UPDATE_EVENT, sync);
      window.removeEventListener('storage', sync);
      unsubSse();
    };
  }, []);

  return config;
}

export function useSplashImageUrl(): string {
  return useSplashConfig().imageUrl;
}

