import { useEffect, useState } from 'react';
import type { AppServiceId } from './serviceFinanceTypes';
import {
  DEFAULT_GLOBAL_SERVICE_RADIUS_KM,
  saveGlobalServiceRadiusToFirestore,
  subscribeGlobalServiceConfigFromFirestore,
} from '../firebase';
import {
  type AdminZoneRule,
  getDistanceKm,
  inferCountryIso,
  isSameCountry,
  normalizeCountryIso,
  resolveCityCoordinates,
} from './countryMatching';

export { getDistanceKm };

export type ZoneShapeType = 'circle' | 'polygon';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export type ZoneServiceId = AppServiceId | 'taxi' | 'delivery';

export const ZONE_SERVICE_IDS: ZoneServiceId[] = [
  'eats',
  'mart',
  'spa',
  'marketplace',
  'taxi',
  'delivery',
  'homeservices',
  'drive',
];

export interface ZoneServiceMeta {
  id: ZoneServiceId;
  label: string;
  shortName: string;
  icon: string;
  subtitle: string;
}

export const ZONE_SERVICE_META: ZoneServiceMeta[] = [
  { id: 'eats', label: 'EATS', shortName: 'EATS', icon: 'restaurant', subtitle: 'Restaurants, Kitchens & Food Delivery' },
  { id: 'mart', label: 'MART', shortName: 'MART', icon: 'shopping_cart', subtitle: 'Groceries, Daily Needs & Express Stores' },
  { id: 'spa', label: 'SPA CENTER', shortName: 'SPA CENTER', icon: 'spa', subtitle: 'Salons, Wellness & Home Spa Bookings' },
  { id: 'marketplace', label: 'MARKETPLACE', shortName: 'MARKETPLACE', icon: 'storefront', subtitle: 'Electronics, Shops & Classified Sellers' },
  { id: 'taxi', label: 'TAXI SERVICE', shortName: 'TAXI SERVICE', icon: 'local_taxi', subtitle: 'City Taxi, Bike Taxi & Captain Rides' },
  { id: 'delivery', label: 'DELIVERY BOY', shortName: 'DELIVERY BOY', icon: 'two_wheeler', subtitle: 'Express Riders & Parcel Dispatch' },
  { id: 'homeservices', label: 'HOME SERVICE', shortName: 'HOME SERVICE', icon: 'home_repair_service', subtitle: 'AC, Plumbing, Electrical & Home Pros' },
  { id: 'drive', label: 'SMART DRIVE', shortName: 'SMART DRIVE', icon: 'directions_car', subtitle: 'Vehicles, Pickups, Trucks & Recovery' },
];

export function normalizeZoneServiceId(raw?: string | null): ZoneServiceId {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[-_\s]+/g, '');
  if (s === 'eats' || s === 'smarteats' || s === 'food') return 'eats';
  if (s === 'mart' || s === 'grocery') return 'mart';
  if (s === 'spa' || s === 'spacenter' || s === 'spasalon') return 'spa';
  if (s === 'marketplace' || s === 'market') return 'marketplace';
  if (s === 'taxi' || s === 'taxiservice') return 'taxi';
  if (s === 'delivery' || s === 'deliveryboy' || s === 'deliveryboys') return 'delivery';
  if (s === 'homeservices' || s === 'homeservice') return 'homeservices';
  if (s === 'drive' || s === 'smartdrive') return 'drive';
  return 'eats';
}

export interface ServiceZone {
  id: string;
  name: string;
  city: string;
  countryCode: string;
  shape: ZoneShapeType;
  center: LatLngPoint;
  radiusKm: number;
  polygonPath: LatLngPoint[];
  color: string;
  enabled: boolean;
  enabledServices: Record<ZoneServiceId, boolean>;
  createdAt: string;
}

export type RiderStatusType = 'online' | 'offline' | 'busy';

export interface RiderUnitTelemetry {
  riderId: string;
  name: string;
  serviceId: ZoneServiceId;
  zoneId: string;
  countryCode?: string;
  lat: number;
  lng: number;
  status: RiderStatusType;
  vehicleLabel?: string;
  phone?: string;
  updatedAt: string;
}

export interface CustomerMapPin {
  id: string;
  name: string;
  city: string;
  countryCode?: string;
  lat: number;
  lng: number;
  activeService?: ZoneServiceId;
}

export interface DispatchCandidate {
  riderId: string;
  name: string;
  distanceKm: number;
  zoneId: string;
  status: RiderStatusType;
}

export interface DispatchOrderRequest {
  id: string;
  orderId: string;
  serviceId: ZoneServiceId;
  customerName: string;
  customerLat: number;
  customerLng: number;
  zoneId: string;
  zoneName: string;
  summary: string;
  amount: number;
  radiusLimitKm: number;
  candidates: DispatchCandidate[];
  currentIndex: number;
  expiresAtMs: number;
  status: 'searching' | 'accepted' | 'expired';
  acceptedByRiderId?: string;
  acceptedByRiderName?: string;
  createdAt: string;
}

export interface ZoneControlState {
  zones: ServiceZone[];
  maxServiceRadiusKm?: number;
  serviceRadiusKm: Record<ZoneServiceId, number>;
  riderTelemetry: Record<string, RiderUnitTelemetry>;
  customerPins: CustomerMapPin[];
  dispatches: DispatchOrderRequest[];
  regionalZonesVersion?: number;
  globalRadiusVersion?: number;
}

const ZONE_STORAGE_KEY = 'sc_zone_control_v1';
const ZONE_UPDATE_EVENT = 'sc-zone-control-updated';

export const DEFAULT_GLOBAL_RADIUS_KM = DEFAULT_GLOBAL_SERVICE_RADIUS_KM;

export const DEFAULT_SERVICE_RADIUS_KM: Record<ZoneServiceId, number> = {
  eats: DEFAULT_GLOBAL_RADIUS_KM,
  mart: DEFAULT_GLOBAL_RADIUS_KM,
  marketplace: DEFAULT_GLOBAL_RADIUS_KM,
  drive: DEFAULT_GLOBAL_RADIUS_KM,
  homeservices: DEFAULT_GLOBAL_RADIUS_KM,
  spa: DEFAULT_GLOBAL_RADIUS_KM,
  taxi: DEFAULT_GLOBAL_RADIUS_KM,
  delivery: DEFAULT_GLOBAL_RADIUS_KM,
};

export const INITIAL_SERVICE_ZONES: ServiceZone[] = [
  {
    id: 'zone-dubai-jumeirah',
    name: 'Dubai Jumeirah Zone',
    city: 'Dubai',
    countryCode: 'AE',
    shape: 'circle',
    center: { lat: 25.1972, lng: 55.2544 },
    radiusKm: 6,
    polygonPath: [
      { lat: 25.225, lng: 55.23 },
      { lat: 25.225, lng: 55.28 },
      { lat: 25.165, lng: 55.275 },
      { lat: 25.165, lng: 55.225 },
    ],
    color: '#22C55E',
    enabled: true,
    enabledServices: {
      eats: true,
      mart: true,
      marketplace: true,
      drive: true,
      homeservices: true,
      spa: true,
      taxi: true,
      delivery: true,
    },
    createdAt: '2026-11-20',
  },
  {
    id: 'zone-dubai-deira',
    name: 'Dubai Deira Zone',
    city: 'Dubai',
    countryCode: 'AE',
    shape: 'polygon',
    center: { lat: 25.2712, lng: 55.3248 },
    radiusKm: 5,
    polygonPath: [
      { lat: 25.295, lng: 55.29 },
      { lat: 25.298, lng: 55.365 },
      { lat: 25.245, lng: 55.362 },
      { lat: 25.248, lng: 55.292 },
    ],
    color: '#2563EB',
    enabled: true,
    enabledServices: {
      eats: true,
      mart: true,
      marketplace: true,
      drive: true,
      homeservices: true,
      spa: true,
      taxi: true,
      delivery: true,
    },
    createdAt: '2026-11-20',
  },
  {
    id: 'zone-dubai-marina',
    name: 'Dubai Marina & JBR Zone',
    city: 'Dubai',
    countryCode: 'AE',
    shape: 'circle',
    center: { lat: 25.0805, lng: 55.1403 },
    radiusKm: 7,
    polygonPath: [
      { lat: 25.115, lng: 55.11 },
      { lat: 25.115, lng: 55.175 },
      { lat: 25.045, lng: 55.175 },
      { lat: 25.045, lng: 55.11 },
    ],
    color: '#06B6D4',
    enabled: true,
    enabledServices: {
      eats: true,
      mart: true,
      marketplace: true,
      drive: true,
      homeservices: true,
      spa: true,
      taxi: true,
      delivery: true,
    },
    createdAt: '2026-11-20',
  },
  {
    id: 'zone-sharjah-majaz',
    name: 'Sharjah Al Majaz Zone',
    city: 'Sharjah',
    countryCode: 'AE',
    shape: 'circle',
    center: { lat: 25.3289, lng: 55.3886 },
    radiusKm: 8,
    polygonPath: [
      { lat: 25.365, lng: 55.35 },
      { lat: 25.365, lng: 55.43 },
      { lat: 25.295, lng: 55.43 },
      { lat: 25.295, lng: 55.35 },
    ],
    color: '#F97316',
    enabled: true,
    enabledServices: {
      eats: true,
      mart: true,
      marketplace: true,
      drive: true,
      homeservices: true,
      spa: true,
      taxi: true,
      delivery: true,
    },
    createdAt: '2026-11-21',
  },
  {
    id: 'zone-abudhabi-khalidiyah',
    name: 'Abu Dhabi Al Khalidiyah Zone',
    city: 'Abu Dhabi',
    countryCode: 'AE',
    shape: 'circle',
    center: { lat: 24.4672, lng: 54.349 },
    radiusKm: 10,
    polygonPath: [
      { lat: 24.51, lng: 54.3 },
      { lat: 24.51, lng: 54.4 },
      { lat: 24.42, lng: 54.4 },
      { lat: 24.42, lng: 54.3 },
    ],
    color: '#7C3AED',
    enabled: true,
    enabledServices: {
      eats: true,
      mart: true,
      marketplace: true,
      drive: true,
      homeservices: true,
      spa: true,
      taxi: true,
      delivery: true,
    },
    createdAt: '2026-11-22',
  },
  {
    id: 'zone-lahore-dha',
    name: 'Lahore DHA & Gulberg Zone',
    city: 'Lahore',
    countryCode: 'PK',
    shape: 'circle',
    center: { lat: 31.491, lng: 74.376 },
    radiusKm: 9,
    polygonPath: [],
    color: '#22C55E',
    enabled: true,
    enabledServices: { eats: true, mart: true, marketplace: true, drive: true, homeservices: true, spa: true, taxi: true, delivery: true },
    createdAt: '2026-11-24',
  },
  {
    id: 'zone-karachi-clifton',
    name: 'Karachi Clifton & DHA Zone',
    city: 'Karachi',
    countryCode: 'PK',
    shape: 'circle',
    center: { lat: 24.809, lng: 67.047 },
    radiusKm: 9,
    polygonPath: [],
    color: '#2563EB',
    enabled: true,
    enabledServices: { eats: true, mart: true, marketplace: true, drive: true, homeservices: true, spa: true, taxi: true, delivery: true },
    createdAt: '2026-11-24',
  },
  {
    id: 'zone-islamabad-f10',
    name: 'Islamabad F-10 & Blue Area Zone',
    city: 'Islamabad',
    countryCode: 'PK',
    shape: 'circle',
    center: { lat: 33.6941, lng: 73.0114 },
    radiusKm: 10,
    polygonPath: [],
    color: '#F97316',
    enabled: true,
    enabledServices: { eats: true, mart: true, marketplace: true, drive: true, homeservices: true, spa: true, taxi: true, delivery: true },
    createdAt: '2026-11-24',
  },
  {
    id: 'zone-mumbai-andheri',
    name: 'Mumbai Andheri Zone',
    city: 'Mumbai',
    countryCode: 'IN',
    shape: 'circle',
    center: { lat: 19.1136, lng: 72.8697 },
    radiusKm: 7,
    polygonPath: [],
    color: '#7C3AED',
    enabled: true,
    enabledServices: { eats: true, mart: true, marketplace: true, drive: true, homeservices: true, spa: true, taxi: true, delivery: true },
    createdAt: '2026-11-24',
  },
  {
    id: 'zone-riyadh-olaya',
    name: 'Riyadh Al Olaya Zone',
    city: 'Riyadh',
    countryCode: 'SA',
    shape: 'circle',
    center: { lat: 24.6993, lng: 46.6837 },
    radiusKm: 8,
    polygonPath: [],
    color: '#06B6D4',
    enabled: true,
    enabledServices: { eats: true, mart: true, marketplace: true, drive: true, homeservices: true, spa: true, taxi: true, delivery: true },
    createdAt: '2026-11-24',
  },
];

export const INITIAL_RIDER_TELEMETRY: Record<string, RiderUnitTelemetry> = {
  'prov-drive-1': {
    riderId: 'prov-drive-1',
    name: 'Kamran Al Mansoori',
    serviceId: 'drive',
    zoneId: 'zone-dubai-jumeirah',
    countryCode: 'AE',
    lat: 25.202,
    lng: 55.261,
    status: 'online',
    vehicleLabel: 'Toyota Camry Hybrid · DXB A 48291',
    phone: '+971 55 812 3409',
    updatedAt: 'Live',
  },
  'rider-1': {
    riderId: 'rider-1',
    name: 'Salman Delivery',
    serviceId: 'eats',
    zoneId: 'zone-dubai-jumeirah',
    countryCode: 'AE',
    lat: 25.193,
    lng: 55.249,
    status: 'busy',
    vehicleLabel: 'Eats Bike #12',
    phone: '+971 52 990 1201',
    updatedAt: 'Live',
  },
  'rider-eats-deira': {
    riderId: 'rider-eats-deira',
    name: 'Raza Quick Rider',
    serviceId: 'eats',
    zoneId: 'zone-dubai-deira',
    countryCode: 'AE',
    lat: 25.274,
    lng: 55.321,
    status: 'online',
    vehicleLabel: 'Eats Express Bike',
    phone: '+971 50 441 8810',
    updatedAt: 'Live',
  },
  'rider-mart-1': {
    riderId: 'rider-mart-1',
    name: 'Asif Mart Rider',
    serviceId: 'mart',
    zoneId: 'zone-dubai-jumeirah',
    countryCode: 'AE',
    lat: 25.199,
    lng: 55.252,
    status: 'online',
    vehicleLabel: 'Mart Cooler Van',
    phone: '+971 54 321 7744',
    updatedAt: 'Live',
  },
  'prov-hs-1': {
    riderId: 'prov-hs-1',
    name: 'Tariq HVAC & Electricals',
    serviceId: 'homeservices',
    zoneId: 'zone-sharjah-majaz',
    countryCode: 'AE',
    lat: 25.325,
    lng: 55.389,
    status: 'online',
    vehicleLabel: 'Home Service Van',
    phone: '+971 50 778 2310',
    updatedAt: 'Live',
  },
  'rider-2': {
    riderId: 'rider-2',
    name: 'Usman Express',
    serviceId: 'drive',
    zoneId: 'zone-sharjah-majaz',
    countryCode: 'AE',
    lat: 25.331,
    lng: 55.392,
    status: 'offline',
    vehicleLabel: 'Delivery Van',
    phone: '+971 56 441 7822',
    updatedAt: 'Offline',
  },
  'rider-pk-1': {
    riderId: 'rider-pk-1',
    name: 'Bilal Delivery (Lahore)',
    serviceId: 'mart',
    zoneId: 'zone-lahore-dha',
    countryCode: 'PK',
    lat: 31.482,
    lng: 74.389,
    status: 'online',
    vehicleLabel: 'Honda CG 125 · LHR 9021',
    phone: '+92 302 441 9088',
    updatedAt: 'Live',
  },
  'rider-pk-2': {
    riderId: 'rider-pk-2',
    name: 'Hamza Quick Rider (Karachi)',
    serviceId: 'eats',
    zoneId: 'zone-karachi-clifton',
    countryCode: 'PK',
    lat: 24.812,
    lng: 67.035,
    status: 'online',
    vehicleLabel: 'Honda CD 70 · KHI 4418',
    phone: '+92 334 221 7740',
    updatedAt: 'Live',
  },
  'prov-drive-pk-1': {
    riderId: 'prov-drive-pk-1',
    name: 'Zeeshan Tariq (Islamabad)',
    serviceId: 'drive',
    zoneId: 'zone-islamabad-f10',
    countryCode: 'PK',
    lat: 33.696,
    lng: 73.015,
    status: 'online',
    vehicleLabel: 'Toyota Corolla Altis · ICT-AZ-412',
    phone: '+92 333 512 9044',
    updatedAt: 'Live',
  },
  'rider-in-1': {
    riderId: 'rider-in-1',
    name: 'Vikram Singh (Mumbai)',
    serviceId: 'mart',
    zoneId: 'zone-mumbai-andheri',
    countryCode: 'IN',
    lat: 19.112,
    lng: 72.868,
    status: 'online',
    vehicleLabel: 'Hero Splendor · MH02 4491',
    phone: '+91 98112 33409',
    updatedAt: 'Live',
  },
  'rider-sa-1': {
    riderId: 'rider-sa-1',
    name: 'Fahad Al-Qahtani (Riyadh)',
    serviceId: 'eats',
    zoneId: 'zone-riyadh-olaya',
    countryCode: 'SA',
    lat: 24.702,
    lng: 46.685,
    status: 'online',
    vehicleLabel: 'Yamaha YBR · RUH 7721',
    phone: '+966 55 812 3301',
    updatedAt: 'Live',
  },
};

export const INITIAL_CUSTOMER_PINS: CustomerMapPin[] = [
  {
    id: 'cust-pin-1',
    name: 'Ayesha Khan',
    city: 'Dubai Jumeirah',
    countryCode: 'AE',
    lat: 25.196,
    lng: 55.258,
    activeService: 'eats',
  },
  {
    id: 'cust-pin-2',
    name: 'Omar Farooq',
    city: 'Dubai Marina',
    countryCode: 'AE',
    lat: 25.082,
    lng: 55.144,
    activeService: 'drive',
  },
  {
    id: 'cust-pin-3',
    name: 'Bilal Ahmed',
    city: 'Dubai Deira',
    countryCode: 'AE',
    lat: 25.27,
    lng: 55.328,
    activeService: 'mart',
  },
  {
    id: 'cust-pin-4',
    name: 'Mariam Al Nuaimi',
    city: 'Sharjah Al Majaz',
    countryCode: 'AE',
    lat: 25.326,
    lng: 55.387,
    activeService: 'homeservices',
  },
  {
    id: 'cust-pin-pk-1',
    name: 'Ali Raza',
    city: 'Lahore - DHA',
    countryCode: 'PK',
    lat: 31.474,
    lng: 74.405,
    activeService: 'mart',
  },
  {
    id: 'cust-pin-pk-2',
    name: 'Sana Tariq',
    city: 'Karachi - Clifton',
    countryCode: 'PK',
    lat: 24.815,
    lng: 67.031,
    activeService: 'eats',
  },
  {
    id: 'cust-pin-in-1',
    name: 'Rohan Mehta',
    city: 'Mumbai - Andheri',
    countryCode: 'IN',
    lat: 19.115,
    lng: 72.871,
    activeService: 'mart',
  },
  {
    id: 'cust-pin-sa-1',
    name: 'Noura Al-Harbi',
    city: 'Riyadh - Olaya',
    countryCode: 'SA',
    lat: 24.697,
    lng: 46.681,
    activeService: 'spa',
  },
];

function createDefaultState(): ZoneControlState {
  return {
    zones: INITIAL_SERVICE_ZONES,
    maxServiceRadiusKm: DEFAULT_GLOBAL_RADIUS_KM,
    serviceRadiusKm: { ...DEFAULT_SERVICE_RADIUS_KM },
    riderTelemetry: { ...INITIAL_RIDER_TELEMETRY },
    customerPins: [...INITIAL_CUSTOMER_PINS],
    dispatches: [],
    regionalZonesVersion: 1,
    globalRadiusVersion: 2,
  };
}

function safeReadZoneState(): ZoneControlState {
  try {
    const raw = window.localStorage.getItem(ZONE_STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<ZoneControlState>;
    const needsRegionalUpgrade = (parsed.regionalZonesVersion ?? 0) < 1;
    const needsGlobalRadiusUpgrade = (parsed.globalRadiusVersion ?? 0) < 2;

    const existingZones =
      Array.isArray(parsed.zones) && parsed.zones.length > 0 ? parsed.zones : INITIAL_SERVICE_ZONES;
    const existingZoneIds = new Set(existingZones.map((z) => z.id));
    const mergedZones = (
      needsRegionalUpgrade
        ? [...existingZones, ...INITIAL_SERVICE_ZONES.filter((z) => !existingZoneIds.has(z.id))]
        : existingZones
    ).map((z) => ({
      ...z,
      enabledServices: {
        ...z.enabledServices,
        taxi: z.enabledServices?.taxi ?? true,
        delivery: z.enabledServices?.delivery ?? true,
      },
    }));

    const existingTelemetry =
      parsed.riderTelemetry && Object.keys(parsed.riderTelemetry).length > 0
        ? parsed.riderTelemetry
        : { ...INITIAL_RIDER_TELEMETRY };
    const mergedTelemetry = needsRegionalUpgrade
      ? { ...INITIAL_RIDER_TELEMETRY, ...existingTelemetry }
      : existingTelemetry;

    const existingPins =
      Array.isArray(parsed.customerPins) && parsed.customerPins.length > 0
        ? parsed.customerPins
        : INITIAL_CUSTOMER_PINS;
    const existingPinIds = new Set(existingPins.map((p) => p.id));
    const mergedPins = needsRegionalUpgrade
      ? [...existingPins, ...INITIAL_CUSTOMER_PINS.filter((p) => !existingPinIds.has(p.id))]
      : existingPins;

    const upgradedRadius: Record<ZoneServiceId, number> = { ...DEFAULT_SERVICE_RADIUS_KM };
    if (!needsGlobalRadiusUpgrade && parsed.serviceRadiusKm) {
      for (const sid of ZONE_SERVICE_IDS) {
        const val = Number(parsed.serviceRadiusKm[sid]);
        if (Number.isFinite(val) && val > 0) {
          upgradedRadius[sid] = Math.max(1, Math.min(5000, Math.round(val)));
        }
      }
    }
    const maxRadiusKm = needsGlobalRadiusUpgrade
      ? DEFAULT_GLOBAL_RADIUS_KM
      : clampServiceRadiusKm(parsed.maxServiceRadiusKm, DEFAULT_GLOBAL_RADIUS_KM);

    const nextState: ZoneControlState = {
      zones: mergedZones,
      maxServiceRadiusKm: maxRadiusKm,
      serviceRadiusKm: upgradedRadius,
      riderTelemetry: mergedTelemetry,
      customerPins: mergedPins,
      dispatches: Array.isArray(parsed.dispatches) ? parsed.dispatches : [],
      regionalZonesVersion: 1,
      globalRadiusVersion: 2,
    };
    if (needsGlobalRadiusUpgrade) {
      try {
        window.localStorage.setItem(ZONE_STORAGE_KEY, JSON.stringify(nextState));
      } catch {
        // ignore storage upgrade write error
      }
    }
    return nextState;
  } catch {
    return createDefaultState();
  }
}

function safeWriteZoneState(next: ZoneControlState): void {
  try {
    window.localStorage.setItem(
      ZONE_STORAGE_KEY,
      JSON.stringify({ ...next, globalRadiusVersion: 2 })
    );
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(ZONE_UPDATE_EVENT));
}

let liveFirestoreMaxRadiusKm: number | null = null;
let globalServiceConfigUnsub: (() => void) | null = null;

export function getZoneControlState(): ZoneControlState {
  ensureGlobalServiceConfigListener();
  return safeReadZoneState();
}

export function updateZoneControlState(
  updater: (prev: ZoneControlState) => ZoneControlState
): ZoneControlState {
  const prev = safeReadZoneState();
  const next = updater(prev);
  safeWriteZoneState(next);
  return next;
}

export function haversineDistanceKm(a: LatLngPoint, b: LatLngPoint): number {
  return Math.round(getDistanceKm(a.lat, a.lng, b.lat, b.lng) * 100) / 100;
}

export function isPointInPolygon(point: LatLngPoint, polygon: LatLngPoint[]): boolean {
  if (!polygon || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;
    const intersect =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInsideZone(point: LatLngPoint, zone: ServiceZone): boolean {
  if (zone.shape === 'polygon' && zone.polygonPath.length >= 3) {
    return isPointInPolygon(point, zone.polygonPath);
  }
  return haversineDistanceKm(point, zone.center) <= Math.max(0.2, zone.radiusKm);
}

export function getCustomerDemoCoordsForAddress(
  address?: string,
  countryCode?: string
): LatLngPoint {
  const low = (address || '').toLowerCase();
  if (low.includes('deira')) return { lat: 25.271, lng: 55.324 };
  if (low.includes('marina') || low.includes('jbr')) return { lat: 25.081, lng: 55.141 };
  if (low.includes('sharjah') || low.includes('majaz') || low.includes('nahda'))
    return { lat: 25.328, lng: 55.388 };
  if (low.includes('abu dhabi') || low.includes('khalidiyah'))
    return { lat: 24.468, lng: 54.35 };
  if (low.includes('outside') || low.includes('desert') || low.includes('liwa'))
    return { lat: 23.133, lng: 53.775 };
  const inferredCountry = inferCountryIso({ countryCode, address, fallback: 'AE' });
  const cityCoords = resolveCityCoordinates(inferredCountry, address);
  if (cityCoords) return cityCoords;
  return { lat: 25.1972, lng: 55.2544 };
}

export interface ZoneAvailabilityResult {
  allowed: boolean;
  zone: ServiceZone | null;
  reason?: 'outside_all_zones' | 'zone_off' | 'service_disabled_in_zone';
  message?: string;
}

export function getAdminZoneRulesForMatching(): AdminZoneRule[] {
  const state = getZoneControlState();
  return state.zones.map((z) => ({
    id: z.id,
    name: z.name,
    countryCode: normalizeCountryIso(z.countryCode),
    lat: z.center.lat,
    lng: z.center.lng,
    radiusKm: z.radiusKm,
    enabled: z.enabled,
    enabledServices: z.enabledServices,
  }));
}

export function evaluateCustomerLocationForService(
  lat: number,
  lng: number,
  serviceId: ZoneServiceId,
  countryCode?: string
): ZoneAvailabilityResult {
  const state = getZoneControlState();
  const pt = { lat, lng };
  const targetIso = normalizeCountryIso(countryCode);
  const countryFilteredZones = targetIso
    ? state.zones.filter((z) => isSameCountry(z.countryCode, targetIso))
    : state.zones;
  const matchingZones = countryFilteredZones.filter((z) => isPointInsideZone(pt, z));

  if (matchingZones.length === 0) {
    return {
      allowed: false,
      zone: null,
      reason: 'outside_all_zones',
      message: "Sorry, We Don't Serve In Your Area Yet",
    };
  }

  const activeZone = matchingZones.find((z) => z.enabled && (z.enabledServices[serviceId] ?? true));
  if (activeZone) {
    return { allowed: true, zone: activeZone };
  }

  const disabledZone = matchingZones[0];
  return {
    allowed: false,
    zone: disabledZone,
    reason: !disabledZone.enabled ? 'zone_off' : 'service_disabled_in_zone',
    message: 'Service Not Available In Your Area',
  };
}

export function isRiderInAssignedZone(
  riderId: string,
  lat: number,
  lng: number
): { inZone: boolean; assignedZone: ServiceZone | null } {
  const state = getZoneControlState();
  const unit = state.riderTelemetry[riderId];
  const zone = unit ? state.zones.find((z) => z.id === unit.zoneId) ?? null : null;
  if (!zone) return { inZone: true, assignedZone: null };
  return {
    inZone: isPointInsideZone({ lat, lng }, zone),
    assignedZone: zone,
  };
}

export function updateRiderTelemetry(params: {
  riderId: string;
  name?: string;
  serviceId?: ZoneServiceId;
  zoneId?: string;
  countryCode?: string;
  lat?: number;
  lng?: number;
  status?: RiderStatusType;
  phone?: string;
  vehicleLabel?: string;
}): ZoneControlState {
  return updateZoneControlState((prev) => {
    const existing = prev.riderTelemetry[params.riderId];
    const targetIso = normalizeCountryIso(params.countryCode || existing?.countryCode);
    const fallbackZone =
      (targetIso ? prev.zones.find((z) => isSameCountry(z.countryCode, targetIso)) : undefined) ||
      prev.zones[0];
    const resolvedZoneId = params.zoneId || existing?.zoneId || fallbackZone?.id || 'zone-dubai-jumeirah';
    const nextUnit: RiderUnitTelemetry = {
      riderId: params.riderId,
      name: params.name || existing?.name || 'Smart Choice Rider',
      serviceId: params.serviceId || existing?.serviceId || 'drive',
      zoneId: resolvedZoneId,
      ...(targetIso ? { countryCode: targetIso } : existing?.countryCode ? { countryCode: existing.countryCode } : {}),
      lat: params.lat ?? existing?.lat ?? fallbackZone?.center.lat ?? 25.1972,
      lng: params.lng ?? existing?.lng ?? fallbackZone?.center.lng ?? 55.2544,
      status: params.status || existing?.status || 'online',
      vehicleLabel: params.vehicleLabel ?? existing?.vehicleLabel,
      phone: params.phone ?? existing?.phone,
      updatedAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
    return {
      ...prev,
      riderTelemetry: {
        ...prev.riderTelemetry,
        [params.riderId]: nextUnit,
      },
    };
  });
}

export function reassignRiderZone(riderId: string, zoneId: string): ZoneControlState {
  return updateZoneControlState((prev) => {
    const zone = prev.zones.find((z) => z.id === zoneId);
    const existing = prev.riderTelemetry[riderId];
    if (!zone || !existing) return prev;
    return {
      ...prev,
      riderTelemetry: {
        ...prev.riderTelemetry,
        [riderId]: {
          ...existing,
          zoneId: zone.id,
          lat: zone.center.lat,
          lng: zone.center.lng,
          updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      },
    };
  });
}

export function saveServiceZone(zone: ServiceZone): ZoneControlState {
  return updateZoneControlState((prev) => {
    const exists = prev.zones.some((z) => z.id === zone.id);
    const nextZones = exists
      ? prev.zones.map((z) => (z.id === zone.id ? zone : z))
      : [zone, ...prev.zones];
    return {
      ...prev,
      zones: nextZones,
    };
  });
}

export function toggleServiceZoneEnabled(zoneId: string): ZoneControlState {
  return updateZoneControlState((prev) => ({
    ...prev,
    zones: prev.zones.map((z) => (z.id === zoneId ? { ...z, enabled: !z.enabled } : z)),
  }));
}

export function deleteServiceZone(zoneId: string): ZoneControlState {
  return updateZoneControlState((prev) => ({
    ...prev,
    zones: prev.zones.filter((z) => z.id !== zoneId),
  }));
}

export function ensureGlobalServiceConfigListener(): void {
  if (typeof window === 'undefined' || globalServiceConfigUnsub) return;
  try {
    globalServiceConfigUnsub = subscribeGlobalServiceConfigFromFirestore(
      (cfg) => {
        const globalMax = clampServiceRadiusKm(cfg.maxServiceRadiusKm, DEFAULT_GLOBAL_RADIUS_KM);
        liveFirestoreMaxRadiusKm = globalMax;
        const prev = safeReadZoneState();
        const nextRadius: Record<ZoneServiceId, number> = { ...prev.serviceRadiusKm };
        let changed = prev.maxServiceRadiusKm !== globalMax;
        for (const sid of ZONE_SERVICE_IDS) {
          const nextVal = cfg.serviceRadiusKm?.[sid]
            ? clampServiceRadiusKm(cfg.serviceRadiusKm[sid], globalMax)
            : globalMax;
          if (nextRadius[sid] !== nextVal) {
            nextRadius[sid] = nextVal;
            changed = true;
          }
        }
        if (changed) {
          safeWriteZoneState({
            ...prev,
            maxServiceRadiusKm: globalMax,
            serviceRadiusKm: nextRadius,
            globalRadiusVersion: 2,
          });
        }
      },
      () => {
        // fallback cleanly to local/cached value when offline
      }
    );
  } catch {
    globalServiceConfigUnsub = null;
  }
}

export function clampServiceRadiusKm(km: unknown, fallback = DEFAULT_GLOBAL_RADIUS_KM): number {
  const parsed = Number(km);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.max(1, Math.min(5000, Math.round(parsed)));
}

export function getGlobalServiceRadiusKm(): number {
  ensureGlobalServiceConfigListener();
  if (
    typeof liveFirestoreMaxRadiusKm === 'number' &&
    Number.isFinite(liveFirestoreMaxRadiusKm) &&
    liveFirestoreMaxRadiusKm > 0
  ) {
    return liveFirestoreMaxRadiusKm;
  }
  const state = safeReadZoneState();
  return clampServiceRadiusKm(state.maxServiceRadiusKm, DEFAULT_GLOBAL_RADIUS_KM);
}

export function getServiceRadiusKm(serviceId: ZoneServiceId | string): number {
  ensureGlobalServiceConfigListener();
  const normalized = normalizeZoneServiceId(serviceId);
  const state = safeReadZoneState();
  const globalFallback = getGlobalServiceRadiusKm();
  return clampServiceRadiusKm(
    state.serviceRadiusKm?.[normalized],
    globalFallback
  );
}

export function applyServerServiceRadiusKm(
  incoming?: Partial<Record<string, number>> | null,
  maxServiceRadiusKm?: number
): ZoneControlState {
  if (!incoming || typeof incoming !== 'object') return safeReadZoneState();
  const prev = safeReadZoneState();
  const fallbackMax = clampServiceRadiusKm(
    maxServiceRadiusKm ?? prev.maxServiceRadiusKm,
    DEFAULT_GLOBAL_RADIUS_KM
  );
  const nextRadius: Record<ZoneServiceId, number> = { ...prev.serviceRadiusKm };
  let changed = prev.maxServiceRadiusKm !== fallbackMax;
  for (const sid of ZONE_SERVICE_IDS) {
    if (incoming[sid] !== undefined && incoming[sid] !== null) {
      const clamped = clampServiceRadiusKm(incoming[sid], fallbackMax);
      if (nextRadius[sid] !== clamped) {
        nextRadius[sid] = clamped;
        changed = true;
      }
    }
  }
  if (!changed) return prev;
  const next: ZoneControlState = {
    ...prev,
    maxServiceRadiusKm: fallbackMax,
    serviceRadiusKm: nextRadius,
    globalRadiusVersion: 2,
  };
  safeWriteZoneState(next);
  return next;
}

export function syncServiceRadiusToServer(
  radiusMap: Partial<Record<ZoneServiceId, number>>,
  globalMaxKm?: number
): void {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  const resolvedGlobalMax = clampServiceRadiusKm(
    globalMaxKm ?? getGlobalServiceRadiusKm(),
    DEFAULT_GLOBAL_RADIUS_KM
  );
  const fullState = safeReadZoneState();
  const fullMap: Record<ZoneServiceId, number> = {
    ...fullState.serviceRadiusKm,
    ...radiusMap,
  };
  void saveGlobalServiceRadiusToFirestore(resolvedGlobalMax, fullMap);
  void fetch('/api/admin/service-radius', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ serviceRadiusKm: radiusMap, maxServiceRadiusKm: resolvedGlobalMax }),
  }).catch(() => {
    // offline fallback kept in localStorage
  });
}

export async function hydrateServiceRadiusFromServer(): Promise<ZoneControlState> {
  ensureGlobalServiceConfigListener();
  try {
    const res = await fetch('/api/admin/service-radius');
    if (res.ok) {
      const data = (await res.json()) as {
        serviceRadiusKm?: Record<string, number>;
        maxServiceRadiusKm?: number;
      };
      if (data?.serviceRadiusKm) {
        return applyServerServiceRadiusKm(data.serviceRadiusKm, data.maxServiceRadiusKm);
      }
    }
  } catch {
    // ignore transient offline error
  }
  return safeReadZoneState();
}

export function updateGlobalServiceRadiusKm(
  km: number,
  options?: { syncServer?: boolean }
): ZoneControlState {
  const safeKm = clampServiceRadiusKm(km, DEFAULT_GLOBAL_RADIUS_KM);
  liveFirestoreMaxRadiusKm = safeKm;
  const allMap: Record<ZoneServiceId, number> = {
    eats: safeKm,
    mart: safeKm,
    marketplace: safeKm,
    drive: safeKm,
    homeservices: safeKm,
    spa: safeKm,
    taxi: safeKm,
    delivery: safeKm,
  };
  const nextState = updateZoneControlState((prev) => ({
    ...prev,
    maxServiceRadiusKm: safeKm,
    serviceRadiusKm: allMap,
    globalRadiusVersion: 2,
  }));
  if (options?.syncServer !== false) {
    syncServiceRadiusToServer(allMap, safeKm);
  }
  return nextState;
}

export function updateServiceRadiusKm(
  serviceId: ZoneServiceId,
  km: number,
  options?: { syncServer?: boolean }
): ZoneControlState {
  const safeKm = clampServiceRadiusKm(km, getGlobalServiceRadiusKm());
  const nextState = updateZoneControlState((prev) => ({
    ...prev,
    serviceRadiusKm: {
      ...prev.serviceRadiusKm,
      [serviceId]: safeKm,
    },
    globalRadiusVersion: 2,
  }));
  if (options?.syncServer !== false) {
    syncServiceRadiusToServer({ [serviceId]: safeKm }, nextState.maxServiceRadiusKm);
  }
  return nextState;
}

export function updateAllServiceRadiusKm(
  nextMap: Partial<Record<ZoneServiceId, number>>,
  options?: { syncServer?: boolean; maxServiceRadiusKm?: number }
): ZoneControlState {
  const globalMax = clampServiceRadiusKm(
    options?.maxServiceRadiusKm ??
      Math.max(
        DEFAULT_GLOBAL_RADIUS_KM,
        ...Object.values(nextMap).map((v) => Number(v) || 0)
      ),
    DEFAULT_GLOBAL_RADIUS_KM
  );
  liveFirestoreMaxRadiusKm = globalMax;
  const sanitized: Partial<Record<ZoneServiceId, number>> = {};
  for (const sid of ZONE_SERVICE_IDS) {
    if (nextMap[sid] !== undefined) {
      sanitized[sid] = clampServiceRadiusKm(nextMap[sid], globalMax);
    }
  }
  const nextState = updateZoneControlState((prev) => ({
    ...prev,
    maxServiceRadiusKm: globalMax,
    serviceRadiusKm: {
      ...prev.serviceRadiusKm,
      ...sanitized,
    },
    globalRadiusVersion: 2,
  }));
  if (options?.syncServer !== false && Object.keys(sanitized).length > 0) {
    syncServiceRadiusToServer(sanitized, globalMax);
  }
  return nextState;
}

export function createDispatchRequest(params: {
  orderId: string;
  serviceId: ZoneServiceId;
  customerName: string;
  customerLat: number;
  customerLng: number;
  countryCode?: string;
  summary: string;
  amount: number;
}): { ok: boolean; error?: string; dispatch?: DispatchOrderRequest } {
  const check = evaluateCustomerLocationForService(
    params.customerLat,
    params.customerLng,
    params.serviceId,
    params.countryCode
  );
  if (!check.allowed || !check.zone) {
    return {
      ok: false,
      error: check.message || 'Service Not Available In Your Area',
    };
  }

  const state = getZoneControlState();
  const radiusLimitKm = state.serviceRadiusKm[params.serviceId] ?? DEFAULT_SERVICE_RADIUS_KM[params.serviceId];
  const zone = check.zone;

  // Match online units strictly inside the same country + zone and within service KM radius
  const candidates: DispatchCandidate[] = Object.values(state.riderTelemetry)
    .filter((unit) => {
      if (unit.zoneId !== zone.id || unit.status !== 'online') return false;
      if (params.countryCode && unit.countryCode && !isSameCountry(unit.countryCode, params.countryCode)) {
        return false;
      }
      return true;
    })
    .map((unit) => ({
      riderId: unit.riderId,
      name: unit.name,
      distanceKm: haversineDistanceKm(
        { lat: params.customerLat, lng: params.customerLng },
        { lat: unit.lat, lng: unit.lng }
      ),
      zoneId: unit.zoneId,
      status: unit.status,
    }))
    .filter((c) => c.distanceKm <= radiusLimitKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const req: DispatchOrderRequest = {
    id: `DSP-${Date.now().toString().slice(-5)}`,
    orderId: params.orderId,
    serviceId: params.serviceId,
    customerName: params.customerName,
    customerLat: params.customerLat,
    customerLng: params.customerLng,
    zoneId: zone.id,
    zoneName: zone.name,
    summary: params.summary,
    amount: params.amount,
    radiusLimitKm,
    candidates,
    currentIndex: 0,
    expiresAtMs: Date.now() + 30_000,
    status: candidates.length > 0 ? 'searching' : 'expired',
    createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };

  updateZoneControlState((prev) => ({
    ...prev,
    dispatches: [req, ...prev.dispatches.slice(0, 29)],
  }));

  return { ok: true, dispatch: req };
}

export function tickDispatchTimers(): void {
  const now = Date.now();
  const state = getZoneControlState();
  let changed = false;
  const nextDispatches = state.dispatches.map((d) => {
    if (d.status !== 'searching') return d;
    if (now < d.expiresAtMs) return d;
    changed = true;
    const nextIdx = d.currentIndex + 1;
    if (nextIdx >= d.candidates.length) {
      return { ...d, status: 'expired' as const };
    }
    return {
      ...d,
      currentIndex: nextIdx,
      expiresAtMs: now + 30_000,
    };
  });
  if (changed) {
    safeWriteZoneState({ ...state, dispatches: nextDispatches });
  }
}

export function acceptDispatchRequest(dispatchId: string, riderId: string): void {
  updateZoneControlState((prev) => {
    const unit = prev.riderTelemetry[riderId];
    return {
      ...prev,
      dispatches: prev.dispatches.map((d) =>
        d.id === dispatchId
          ? {
              ...d,
              status: 'accepted',
              acceptedByRiderId: riderId,
              acceptedByRiderName: unit?.name || riderId,
            }
          : d
      ),
      riderTelemetry: unit
        ? {
            ...prev.riderTelemetry,
            [riderId]: { ...unit, status: 'busy' },
          }
        : prev.riderTelemetry,
    };
  });
}

export function rejectDispatchRequest(dispatchId: string): void {
  const now = Date.now();
  updateZoneControlState((prev) => ({
    ...prev,
    dispatches: prev.dispatches.map((d) => {
      if (d.id !== dispatchId || d.status !== 'searching') return d;
      const nextIdx = d.currentIndex + 1;
      if (nextIdx >= d.candidates.length) {
        return { ...d, status: 'expired' };
      }
      return {
        ...d,
        currentIndex: nextIdx,
        expiresAtMs: now + 30_000,
      };
    }),
  }));
}

export function useZoneControl() {
  ensureGlobalServiceConfigListener();
  const [zoneState, setZoneState] = useState<ZoneControlState>(() => safeReadZoneState());

  useEffect(() => {
    ensureGlobalServiceConfigListener();
    const sync = () => setZoneState(safeReadZoneState());
    window.addEventListener(ZONE_UPDATE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(ZONE_UPDATE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    const searching = zoneState.dispatches.filter((d) => d.status === 'searching');
    if (searching.length === 0) return;
    const earliestExpiry = Math.min(...searching.map((d) => d.expiresAtMs || Date.now() + 1000));
    const delayMs = Math.max(250, Math.min(30_000, earliestExpiry - Date.now() + 50));
    const timeoutId = window.setTimeout(() => {
      tickDispatchTimers();
    }, delayMs);
    return () => window.clearTimeout(timeoutId);
  }, [zoneState.dispatches]);

  return zoneState;
}

export function useGlobalServiceRadiusKm(serviceId?: ZoneServiceId | string): number {
  const zoneState = useZoneControl();
  if (serviceId) {
    const normalized = normalizeZoneServiceId(serviceId);
    return clampServiceRadiusKm(
      zoneState.serviceRadiusKm?.[normalized],
      clampServiceRadiusKm(zoneState.maxServiceRadiusKm, DEFAULT_GLOBAL_RADIUS_KM)
    );
  }
  return clampServiceRadiusKm(zoneState.maxServiceRadiusKm, DEFAULT_GLOBAL_RADIUS_KM);
}

