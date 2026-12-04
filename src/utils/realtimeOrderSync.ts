import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  subscribeFirebaseAuthState,
} from '../firebase';
import {
  clearAuthSession,
  getAuthSession,
  getPartnerAccounts,
  savePartnerBinding,
  upsertCustomerAccountFromServer,
  upsertCustomerAccountsBatchFromServer,
  upsertPartnerAccountFromServer,
  upsertPartnerAccountsBatchFromServer,
  type ActivePartnerSession,
  type CustomerAccount,
  type CustomerApprovalStatus,
  type PartnerAccount,
  type PartnerApprovalStatus,
} from './authStorage';
import { removeCustomerAccountById } from './adminServicesStore';
import {
  type AdminZoneRule,
  coerceCoordsToCountry,
  type CountryMatchCandidate,
  extractPartnerVehicleType,
  getCountryDisplayName,
  getNoPartnerAvailableMessage,
  homeServiceSkillsMatch,
  inferCountryIso,
  isOrderWithinKmRange,
  isSameCountry,
  normalizeCanonicalVehicleType,
  normalizeCountryIso,
  normalizePartnerServiceKey,
  rankAndMatchPartnerCandidates,
  resolveCityCoordinates,
  servicesAreCompatible,
  vehiclesStrictlyMatch,
} from './countryMatching';
import {
  applyServerServiceRadiusKm,
  getServiceRadiusKm,
  hydrateServiceRadiusFromServer,
} from './zoneControlStore';
import { runBatchedFinanceSync, type ServiceFinanceOrderRecord } from './serviceFinanceStore';
import { subscribeSseEvents } from './sharedSseClient';
import { resetPartnerOrderRingStateForOrder } from './notificationSound';

export interface RealtimeServiceOrderEvent {
  type: 'created' | 'updated';
  order: ServiceFinanceOrderRecord;
  meta?: Record<string, unknown>;
}

export interface LiveFirestorePartner {
  id: string;
  partnerUid: string;
  serviceId: string;
  name: string;
  businessName?: string;
  countryCode: string;
  city?: string;
  area?: string;
  specialty?: string;
  vehicleType?: string;
  isOnline: boolean;
  approvalStatus: 'approved' | 'pending' | 'rejected' | 'suspended';
  updatedAtIso?: string;
}

type MergeHandler = (
  order: ServiceFinanceOrderRecord,
  meta?: Record<string, unknown>,
  options?: { isNewFromRemote?: boolean }
) => void;

type IncomingListener = (event: RealtimeServiceOrderEvent) => void;
type PartnersListener = (partners: LiveFirestorePartner[]) => void;

const BROADCAST_CHANNEL_NAME = 'sc_realtime_orders_v1';
const VALID_BOOKING_SERVICE_IDS = new Set([
  'mart',
  'eats',
  'marketplace',
  'drive',
  'homeservices',
  'spa',
  'taxi',
  'delivery',
]);

let initialized = false;
let broadcastChannel: BroadcastChannel | null = null;
let sseUnsub: (() => void) | null = null;
let authStateUnsub: (() => void) | null = null;
let visibilityHandler: (() => void) | null = null;
let lastVisibilitySyncAt = 0;
let mergeHandler: MergeHandler | null = null;
const listeners = new Set<IncomingListener>();
const partnerDirectoryListeners = new Set<PartnersListener>();
const recentlyEmittedIds = new Map<string, number>();
const knownServerOrderStates = new Map<string, string>();
const partnerAlertedOrderKeys = new Set<string>();
const knownServerCustomerIds = new Set<string>();
let liveFirestorePartners: LiveFirestorePartner[] = [];
let hasAttemptedInitialPartnerUpsert = false;

const MAX_CACHED_ORDER_KEYS = 500;
function trimSetOldest(set: Set<string>, max: number) {
  if (set.size <= max) return;
  const excess = set.size - max;
  let removed = 0;
  for (const k of set) {
    set.delete(k);
    removed++;
    if (removed >= excess) break;
  }
}
function trimMapOldest<V>(map: Map<string, V>, max: number) {
  if (map.size <= max) return;
  const excess = map.size - max;
  let removed = 0;
  for (const k of map.keys()) {
    map.delete(k);
    removed++;
    if (removed >= excess) break;
  }
}

function handleRemoteCustomerDeleted(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  knownServerCustomerIds.delete(userId);
  removeCustomerAccountById(userId);
  try {
    const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
    if (rawPanel) {
      const parsed = JSON.parse(rawPanel) as {
        userOverrides?: Record<string, unknown>;
        [k: string]: unknown;
      };
      if (parsed.userOverrides && userId in parsed.userOverrides) {
        const nextOverrides = { ...parsed.userOverrides };
        delete nextOverrides[userId];
        window.localStorage.setItem(
          'sc_super_admin_panel_v1',
          JSON.stringify({
            ...parsed,
            userOverrides: nextOverrides,
          })
        );
        window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
      }
    }
  } catch {
    // ignore storage read error
  }
  const sess = getAuthSession();
  if (sess.activeRole === 'customer' && sess.customer?.id === userId) {
    clearAuthSession();
  }
  window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));
}

export function buildPartnerAlertKey(partnerScopeKey: string, orderId: string): string {
  return `${partnerScopeKey}:${orderId}`;
}

export function hasPartnerOrderBeenAlerted(partnerScopeKey: string, orderId: string): boolean {
  return partnerAlertedOrderKeys.has(buildPartnerAlertKey(partnerScopeKey, orderId));
}

export function markPartnerOrderAlerted(partnerScopeKey: string, orderId: string): void {
  partnerAlertedOrderKeys.add(buildPartnerAlertKey(partnerScopeKey, orderId));
  trimSetOldest(partnerAlertedOrderKeys, MAX_CACHED_ORDER_KEYS);
}

export function clearPartnerAlertedCache(): void {
  partnerAlertedOrderKeys.clear();
}

export type PartnerKmLookupInput =
  | PartnerAccount
  | ActivePartnerSession
  | {
      id?: string;
      countryCode?: string;
      partnerCountry?: string;
      partnerCity?: string;
      currentLat?: number;
      currentLng?: number;
      registrationProfile?: PartnerAccount['registrationProfile'];
    };

export function getPartnerCoordinatesForKmCheck(
  partner?: PartnerKmLookupInput | null,
  countryCode?: string | null
): { lat: number; lng: number; city?: string; area?: string } | null {
  if (!partner) return null;
  const fullPartner =
    'registrationProfile' in partner
      ? partner
      : 'id' in partner && partner.id && typeof window !== 'undefined'
        ? getPartnerAccounts().find((p) => p.id === partner.id)
        : undefined;
  const rp =
    ('registrationProfile' in partner ? partner.registrationProfile : undefined) ??
    fullPartner?.registrationProfile;
  const iso = inferCountryIso({
    countryCode: countryCode || partner.countryCode || rp?.countryCode,
    country: partner.partnerCountry,
    city: partner.partnerCity || rp?.city,
  });
  const cityLabel = partner.partnerCity || rp?.city;
  const areaLabel = rp?.area;
  if (
    'currentLat' in partner &&
    typeof partner.currentLat === 'number' &&
    Number.isFinite(partner.currentLat) &&
    'currentLng' in partner &&
    typeof partner.currentLng === 'number' &&
    Number.isFinite(partner.currentLng)
  ) {
    const coerced = coerceCoordsToCountry(iso, partner.currentLat, partner.currentLng, areaLabel || cityLabel);
    if (coerced) {
      return { ...coerced, city: cityLabel, area: areaLabel };
    }
  }
  if (
    rp?.liveLocation &&
    typeof rp.liveLocation.lat === 'number' &&
    Number.isFinite(rp.liveLocation.lat) &&
    typeof rp.liveLocation.lng === 'number' &&
    Number.isFinite(rp.liveLocation.lng)
  ) {
    const coerced = coerceCoordsToCountry(iso, rp.liveLocation.lat, rp.liveLocation.lng, areaLabel || cityLabel);
    if (coerced) {
      return { ...coerced, city: cityLabel, area: areaLabel };
    }
  }
  if (
    rp?.mapPin &&
    typeof rp.mapPin.lat === 'number' &&
    Number.isFinite(rp.mapPin.lat) &&
    typeof rp.mapPin.lng === 'number' &&
    Number.isFinite(rp.mapPin.lng)
  ) {
    const coerced = coerceCoordsToCountry(iso, rp.mapPin.lat, rp.mapPin.lng, areaLabel || cityLabel);
    if (coerced) {
      return { ...coerced, city: cityLabel, area: areaLabel };
    }
  }
  const coords = iso
    ? resolveCityCoordinates(iso, areaLabel || cityLabel)
    : null;
  return coords
    ? { ...coords, city: cityLabel, area: areaLabel }
    : null;
}

const PLACEHOLDER_PARTNER_ID_PREFIXES = [
  'partner-',
  'prov-',
  'no-partner-',
  'SP-',
  'u_drv_',
  'taxi-captain-',
  'rest-',
  'store-',
  'shop-',
  'mart-',
  'eats-',
  'spa-',
  'hs-',
  'tech-',
];

export function isPlaceholderOrOpenPartnerId(pid?: string | null): boolean {
  const clean = String(pid || '').trim();
  if (!clean) return true;
  if (/^drv\d+$/i.test(clean)) return true;
  return PLACEHOLDER_PARTNER_ID_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

export function buildPartnerIdAliasSet(
  partnerId?: string | null,
  extraIds?: Array<string | null | undefined>
): Set<string> {
  const aliases = new Set<string>();
  const addId = (val?: string | null) => {
    const clean = String(val || '').trim();
    if (clean) aliases.add(clean);
  };
  addId(partnerId);
  addId(auth.currentUser?.uid);
  if (Array.isArray(extraIds)) {
    for (const id of extraIds) addId(id);
  }
  if (typeof window !== 'undefined' && aliases.size > 0) {
    try {
      const accounts = getPartnerAccounts();
      const matched = accounts.filter((acc) => aliases.has(acc.id));
      const phoneKeys = new Set(matched.map((m) => m.mobileKey).filter(Boolean));
      const emails = new Set(matched.map((m) => (m.email || '').trim().toLowerCase()).filter(Boolean));
      for (const acc of accounts) {
        if (
          (acc.mobileKey && phoneKeys.has(acc.mobileKey)) ||
          (acc.email && emails.has(acc.email.trim().toLowerCase()))
        ) {
          aliases.add(acc.id);
        }
      }
    } catch {
      // ignore localStorage read error
    }
  }
  return aliases;
}

export function doesPendingOrderMatchPartner(
  ord: ServiceFinanceOrderRecord,
  options: {
    serviceIds: string[];
    partnerCountryCode?: string | null;
    partnerId?: string | null;
    partnerAliases?: Array<string | null | undefined>;
    partnerVehicleType?: string | null;
    partnerSpecialty?: string | null;
    partnerSkills?: string[];
    partnerCoords?: { lat: number; lng: number; city?: string; area?: string } | null;
    partnerCity?: string | null;
    allowNonPending?: boolean;
  }
): boolean {
  if (!ord || !ord.id) return false;
  if (!options.allowNonPending) {
    if (ord.bookingStatus === 'cancelled' || ord.bookingStatus === 'completed') return false;
    if (ord.flowStageIndex !== 0) return false;
  }

  const normalizedTargets = new Set(options.serviceIds.map((s) => normalizePartnerServiceKey(s)));
  const effectiveOrdSvc = normalizePartnerServiceKey(ord.rawServiceId || ord.serviceId);
  const sid = normalizePartnerServiceKey(ord.serviceId);
  const matchesSvc =
    normalizedTargets.has(effectiveOrdSvc) ||
    (ord.rawServiceId ? false : normalizedTargets.has(sid));
  if (!matchesSvc) return false;

  const effectivePartnerIso = inferCountryIso({ countryCode: options.partnerCountryCode });
  if (effectivePartnerIso) {
    const ordIso = inferCountryIso({
      countryCode: ord.countryCode,
      country: ord.orderCountry,
      city: ord.orderCity,
      address: ord.customerAddress,
    });
    if (!ordIso || !isSameCountry(ordIso, effectivePartnerIso)) return false;
  }

  const aliasSet = buildPartnerIdAliasSet(options.partnerId, options.partnerAliases);
  if (
    Array.isArray(ord.rejectedPartnerIds) &&
    ord.rejectedPartnerIds.some((rid) => aliasSet.has(String(rid).trim()))
  ) {
    return false;
  }

  const ordPid = String(ord.partnerId || '').trim();
  if (ordPid && aliasSet.size > 0 && !isPlaceholderOrOpenPartnerId(ordPid) && !aliasSet.has(ordPid)) {
    return false;
  }

  if (effectiveOrdSvc === 'drive' || effectiveOrdSvc === 'taxi' || effectiveOrdSvc === 'delivery') {
    const inferredSummaryVeh =
      effectiveOrdSvc === 'taxi' ? normalizeCanonicalVehicleType(ord.summary) : '';
    const orderVeh = normalizeCanonicalVehicleType(
      ord.vehicleType || inferredSummaryVeh || (ord.rawServiceId === 'taxi' ? 'taxi' : '')
    );
    if (
      orderVeh &&
      !vehiclesStrictlyMatch(orderVeh, options.partnerVehicleType, effectiveOrdSvc, effectiveOrdSvc)
    ) {
      return false;
    }
  }

  if (effectiveOrdSvc === 'homeservices') {
    const partnerSkillsSource = [
      ...(Array.isArray(options.partnerSkills) ? options.partnerSkills : []),
      ...(options.partnerSpecialty ? [options.partnerSpecialty] : []),
    ];
    if (
      partnerSkillsSource.length > 0 &&
      !homeServiceSkillsMatch(partnerSkillsSource, `${ord.category || ''} ${ord.summary || ''}`.trim())
    ) {
      return false;
    }
  }

  const isPending =
    ord.flowStageIndex === 0 &&
    ord.bookingStatus !== 'cancelled' &&
    ord.bookingStatus !== 'completed';
  if (isPending) {
    const maxKm = getServiceRadiusKm(ord.rawServiceId || ord.serviceId);
    const withinKm = isOrderWithinKmRange({
      maxRadiusKm: maxKm,
      orderCountryCode: ord.countryCode || ord.orderCountry || effectivePartnerIso,
      orderCity: ord.orderCity,
      orderAddress: ord.customerAddress,
      orderLat: ord.customerLat,
      orderLng: ord.customerLng,
      orderDistanceKm: ord.distanceKm,
      partnerLat: options.partnerCoords?.lat,
      partnerLng: options.partnerCoords?.lng,
      partnerCity: options.partnerCity || options.partnerCoords?.city,
      partnerArea: options.partnerCoords?.area,
    });
    if (!withinKm.allowed) return false;
  }

  return true;
}

export function findLatestUnalertedPendingOrder(
  orders: ServiceFinanceOrderRecord[],
  serviceIds: string[],
  partnerScopeKey: string,
  partnerCountryCode?: string | null,
  partnerId?: string | null,
  partnerVehicleType?: string | null,
  partnerSpecialty?: string | null
): ServiceFinanceOrderRecord | null {
  const normalizedTargets = new Set(serviceIds.map((s) => normalizePartnerServiceKey(s)));
  const nowMs = Date.now();
  const activeUid = auth.currentUser?.uid || '';
  const session = typeof window !== 'undefined' ? getAuthSession() : null;
  const sessionPartner =
    session?.activeRole === 'partner'
      ? Object.values(session.partnersByService).find((p) =>
          normalizedTargets.has(normalizePartnerServiceKey(p.serviceId))
        )
      : undefined;

  const effectivePartnerIso = inferCountryIso({
    countryCode: partnerCountryCode || sessionPartner?.countryCode || sessionPartner?.partnerCountry,
  });
  const effectivePartnerId = (partnerId || sessionPartner?.id || activeUid || '').trim();
  const matchedAccount =
    typeof window !== 'undefined'
      ? getPartnerAccounts().find(
          (a) =>
            (effectivePartnerId && a.id === effectivePartnerId) ||
            (sessionPartner?.id && a.id === sessionPartner.id)
        )
      : undefined;
  const effectivePartnerVeh =
    partnerVehicleType ||
    extractPartnerVehicleType(matchedAccount) ||
    extractPartnerVehicleType(sessionPartner) ||
    '';
  const effectivePartnerSkills =
    matchedAccount?.registrationProfile?.homeServiceDetails?.skills || [];
  const effectivePartnerSpec =
    partnerSpecialty ||
    (effectivePartnerSkills.length > 0 ? effectivePartnerSkills.join(', ') : '') ||
    effectivePartnerVeh;
  const partnerCoords = getPartnerCoordinatesForKmCheck(sessionPartner, effectivePartnerIso);

  for (const ord of orders) {
    if (
      !doesPendingOrderMatchPartner(ord, {
        serviceIds,
        partnerCountryCode: effectivePartnerIso,
        partnerId: effectivePartnerId,
        partnerAliases: [sessionPartner?.id, activeUid],
        partnerVehicleType: effectivePartnerVeh,
        partnerSpecialty: effectivePartnerSpec,
        partnerSkills: effectivePartnerSkills,
        partnerCoords,
        partnerCity: partnerCoords?.city || sessionPartner?.partnerCity,
      })
    ) {
      continue;
    }

    if (hasPartnerOrderBeenAlerted(partnerScopeKey, ord.id)) continue;
    const createdMs = ord.createdAtIso ? Date.parse(ord.createdAtIso) : nowMs;
    if (!Number.isFinite(createdMs) || nowMs - createdMs <= 24 * 60 * 60 * 1000) {
      return ord;
    }
  }
  return null;
}

function buildOrderStateSignature(order: ServiceFinanceOrderRecord): string {
  const rejectedKey = Array.isArray(order.rejectedPartnerIds) ? order.rejectedPartnerIds.join(',') : '';
  return `${order.flowStageIndex}:${order.flowStageLabel || ''}:${order.bookingStatus || ''}:${order.partnerId || ''}:${rejectedKey}:${order.acceptDeadlineIso || ''}:${order.lastDispatchedAtIso || ''}:${order.acceptedAt || ''}:${order.cancelledAt || ''}:${order.collectedPaymentType || ''}:${order.paymentClearStatus || ''}:${order.collectedByPartnerName || ''}:${order.paymentCollectedAtIso || ''}:${order.paymentMethod || ''}:${order.commissionPct ?? ''}:${order.payoutStatus || ''}:${order.customerRating ?? ''}:${order.customerReview || ''}:${order.ratedAtIso || ''}:${order.companyCommissionPaid ? '1' : '0'}:${order.companyCommissionPaidAt || ''}:${order.assignedRiderId || ''}:${order.assignedRiderName || ''}:${order.assignedRiderMobile || ''}:${order.assignedRiderVehicleType || ''}:${order.assignedRiderPlateNumber || ''}:${order.deliveryDispatchStatus || ''}`;
}

function markLocallyEmitted(key: string) {
  const now = Date.now();
  recentlyEmittedIds.set(key, now);
  if (recentlyEmittedIds.size > 200) {
    for (const [k, ts] of recentlyEmittedIds.entries()) {
      if (now - ts > 15000) {
        recentlyEmittedIds.delete(k);
      }
    }
  }
}

function wasRecentlyEmittedLocally(key: string): boolean {
  const ts = recentlyEmittedIds.get(key);
  if (!ts) return false;
  if (Date.now() - ts < 10000) return true;
  recentlyEmittedIds.delete(key);
  return false;
}

export function registerRemoteOrderMergeHandler(handler: MergeHandler): void {
  mergeHandler = handler;
}

export function subscribeIncomingServiceOrders(
  listener: IncomingListener,
  options?: {
    partnerCountryCode?: string | null;
    partnerId?: string | null;
    serviceIds?: string[];
    partnerVehicleType?: string | null;
    partnerSpecialty?: string | null;
    partnerSkills?: string[];
    partnerLat?: number;
    partnerLng?: number;
    partnerCity?: string | null;
    partnerArea?: string | null;
  }
): () => void {
  const wrappedListener: IncomingListener = (event) => {
    if (options?.partnerCountryCode) {
      const ordIso = inferCountryIso({
        countryCode: event.order?.countryCode,
        country: event.order?.orderCountry,
        city: event.order?.orderCity,
        address: event.order?.customerAddress,
      });
      if (!ordIso || !isSameCountry(ordIso, options.partnerCountryCode)) {
        return;
      }
    }
    const effectiveOrdSvc = normalizePartnerServiceKey(
      event.order?.rawServiceId || event.order?.serviceId
    );
    if (options?.serviceIds && options.serviceIds.length > 0) {
      const targets = new Set(options.serviceIds.map((s) => normalizePartnerServiceKey(s)));
      if (!targets.has(effectiveOrdSvc)) return;
    }
    if (options?.partnerVehicleType !== undefined) {
      if (effectiveOrdSvc === 'drive' || effectiveOrdSvc === 'taxi' || effectiveOrdSvc === 'delivery') {
        const inferredSummaryVeh =
          effectiveOrdSvc === 'taxi' ? normalizeCanonicalVehicleType(event.order?.summary) : '';
        const orderVeh = normalizeCanonicalVehicleType(
          event.order?.vehicleType || inferredSummaryVeh || (effectiveOrdSvc === 'taxi' ? 'taxi' : '')
        );
        if (orderVeh && !vehiclesStrictlyMatch(orderVeh, options.partnerVehicleType, effectiveOrdSvc, effectiveOrdSvc)) {
          return;
        }
      }
    }
    if (effectiveOrdSvc === 'homeservices' && (options?.partnerSpecialty || options?.partnerSkills?.length)) {
      const partnerSkillsSource = [
        ...(Array.isArray(options?.partnerSkills) ? options.partnerSkills : []),
        ...(options?.partnerSpecialty ? [options.partnerSpecialty] : []),
      ];
      if (
        partnerSkillsSource.length > 0 &&
        !homeServiceSkillsMatch(
          partnerSkillsSource,
          `${event.order?.category || ''} ${event.order?.summary || ''}`.trim()
        )
      ) {
        return;
      }
    }
    if (options?.partnerCountryCode || options?.serviceIds?.length) {
      const sess = typeof window !== 'undefined' ? getAuthSession() : null;
      const sp =
        sess?.activeRole === 'partner'
          ? Object.values(sess.partnersByService).find(
              (p) => normalizePartnerServiceKey(p.serviceId) === effectiveOrdSvc
            )
          : undefined;
      const pCoords =
        typeof options?.partnerLat === 'number' && typeof options?.partnerLng === 'number'
          ? { lat: options.partnerLat, lng: options.partnerLng, city: options.partnerCity || undefined, area: options.partnerArea || undefined }
          : getPartnerCoordinatesForKmCheck(sp, options?.partnerCountryCode);
      const maxKm = getServiceRadiusKm(event.order?.rawServiceId || event.order?.serviceId);
      const withinKm = isOrderWithinKmRange({
        maxRadiusKm: maxKm,
        orderCountryCode: event.order?.countryCode || event.order?.orderCountry || options?.partnerCountryCode,
        orderCity: event.order?.orderCity,
        orderAddress: event.order?.customerAddress,
        orderLat: event.order?.customerLat,
        orderLng: event.order?.customerLng,
        orderDistanceKm: event.order?.distanceKm,
        partnerLat: pCoords?.lat,
        partnerLng: pCoords?.lng,
        partnerCity: options?.partnerCity || pCoords?.city,
        partnerArea: options?.partnerArea || pCoords?.area,
      });
      if (!withinKm.allowed) return;
    }
    listener(event);
  };
  listeners.add(wrappedListener);
  return () => {
    listeners.delete(wrappedListener);
  };
}

function dispatchIncomingEvent(
  type: 'created' | 'updated',
  order: ServiceFinanceOrderRecord,
  meta?: Record<string, unknown>,
  options?: { skipLocalDuplicateCheck?: boolean; notifyUi?: boolean }
) {
  if (!order || !order.id || !order.serviceId) return;
  const sig = buildOrderStateSignature(order);
  const dedupKey = `${type}:${order.id}:${sig}`;

  const prevSig = knownServerOrderStates.get(order.id);
  knownServerOrderStates.set(order.id, sig);
  trimMapOldest(knownServerOrderStates, MAX_CACHED_ORDER_KEYS);

  if (!options?.skipLocalDuplicateCheck && wasRecentlyEmittedLocally(dedupKey)) {
    return;
  }

  if (type === 'created') {
    markLocallyEmitted(dedupKey);
  } else if (
    prevSig !== undefined &&
    prevSig !== sig &&
    order.bookingStatus === 'pending' &&
    order.flowStageIndex === 0 &&
    typeof window !== 'undefined'
  ) {
    const sess = getAuthSession();
    if (sess.activeRole === 'partner') {
      const ordSvc = normalizePartnerServiceKey(order.rawServiceId || order.serviceId);
      const sp = Object.values(sess.partnersByService).find(
        (p) => normalizePartnerServiceKey(p.serviceId) === ordSvc
      );
      if (sp) {
        const aliases = buildPartnerIdAliasSet(sp.id);
        const isRejectedByMe =
          Array.isArray(order.rejectedPartnerIds) &&
          order.rejectedPartnerIds.some((rid) => aliases.has(String(rid).trim()));
        const ordPid = String(order.partnerId || '').trim();
        if (!isRejectedByMe && (!ordPid || aliases.has(ordPid))) {
          resetPartnerOrderRingStateForOrder(order.id);
        }
      }
    }
  }

  mergeHandler?.(order, meta, { isNewFromRemote: type === 'created' });

  if (options?.notifyUi !== false) {
    const payload: RealtimeServiceOrderEvent = { type, order, meta };
    for (const fn of listeners) {
      try {
        fn(payload);
      } catch {
        // isolate subscriber errors
      }
    }
  }
}

export function isVerifiedFirebaseUser(): boolean {
  const u = auth.currentUser;
  if (!u) return false;
  return Boolean(u.emailVerified || (u.phoneNumber && u.phoneNumber.length > 0));
}

function notifyPartnerDirectoryListeners() {
  for (const fn of partnerDirectoryListeners) {
    try {
      fn(liveFirestorePartners);
    } catch {
      // isolate subscriber errors
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sc-firestore-partners-updated'));
  }
}

export function getLiveFirestorePartners(serviceId?: string): LiveFirestorePartner[] {
  if (!serviceId) return liveFirestorePartners;
  return liveFirestorePartners.filter((p) => servicesAreCompatible(p.serviceId, serviceId));
}

export function subscribeLiveFirestorePartners(listener: PartnersListener): () => void {
  partnerDirectoryListeners.add(listener);
  listener(liveFirestorePartners);
  return () => {
    partnerDirectoryListeners.delete(listener);
  };
}

export function useLiveFirestorePartners(serviceId?: string): LiveFirestorePartner[] {
  const [partners, setPartners] = useState<LiveFirestorePartner[]>(() =>
    getLiveFirestorePartners(serviceId)
  );

  useEffect(() => {
    setPartners(getLiveFirestorePartners(serviceId));
    return subscribeLiveFirestorePartners(() => {
      setPartners(getLiveFirestorePartners(serviceId));
    });
  }, [serviceId]);

  return partners;
}

function readMatchingAdminState(): {
  adminProviders: Array<{
    id: string;
    serviceId?: string;
    name?: string;
    contactNumber?: string;
    countryCode?: string;
    city?: string;
    area?: string;
    lat?: number;
    lng?: number;
    status?: string;
    online?: boolean;
    rating?: number;
    skill?: string;
    vehicleModel?: string;
    featuredUntil?: string;
  }>;
  adminZones: AdminZoneRule[];
  shopOpenByKey: Record<string, boolean>;
} {
  if (typeof window === 'undefined') {
    return { adminProviders: [], adminZones: [], shopOpenByKey: {} };
  }
  let adminProviders: Array<{
    id: string;
    serviceId?: string;
    name?: string;
    contactNumber?: string;
    countryCode?: string;
    city?: string;
    area?: string;
    lat?: number;
    lng?: number;
    status?: string;
    online?: boolean;
    rating?: number;
    skill?: string;
    vehicleModel?: string;
    featuredUntil?: string;
  }> = [];
  const adminZones: AdminZoneRule[] = [];
  let shopOpenByKey: Record<string, boolean> = {};

  try {
    const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
    if (rawPanel) {
      const parsed = JSON.parse(rawPanel) as {
        providers?: typeof adminProviders;
        areas?: Array<{
          id: string;
          countryCode?: string;
          city?: string;
          areaName?: string;
          lat?: number;
          lng?: number;
          enabledServices?: Record<string, boolean>;
        }>;
      };
      if (Array.isArray(parsed.providers)) {
        adminProviders = parsed.providers;
      }
      if (Array.isArray(parsed.areas)) {
        for (const area of parsed.areas) {
          const areaIso = inferCountryIso({
            countryCode: area.countryCode,
            city: area.city,
            address: area.areaName,
          });
          if (!areaIso) continue;
          const coords =
            typeof area.lat === 'number' && typeof area.lng === 'number'
              ? { lat: area.lat, lng: area.lng }
              : resolveCityCoordinates(areaIso, area.city || area.areaName);
          if (!coords) continue;
          adminZones.push({
            id: area.id,
            name: `${area.city || ''} - ${area.areaName || ''}`.trim(),
            countryCode: areaIso,
            lat: coords.lat,
            lng: coords.lng,
            radiusKm: 35,
            enabled: true,
            enabledServices: area.enabledServices,
          });
        }
      }
    }
  } catch {
    // ignore storage read error
  }

  try {
    const rawZones = window.localStorage.getItem('sc_zone_control_v1');
    if (rawZones) {
      const parsed = JSON.parse(rawZones) as {
        zones?: Array<{
          id: string;
          name: string;
          countryCode: string;
          center?: { lat: number; lng: number };
          radiusKm?: number;
          enabled?: boolean;
          enabledServices?: Record<string, boolean>;
        }>;
      };
      if (Array.isArray(parsed.zones)) {
        for (const z of parsed.zones) {
          const zIso = normalizeCountryIso(z.countryCode);
          if (!zIso || !z.center) continue;
          adminZones.push({
            id: z.id,
            name: z.name,
            countryCode: zIso,
            lat: z.center.lat,
            lng: z.center.lng,
            radiusKm: Number(z.radiusKm ?? 15),
            enabled: z.enabled !== false,
            enabledServices: z.enabledServices,
          });
        }
      }
    }
  } catch {
    // ignore zone read error
  }

  try {
    const rawPortal = window.localStorage.getItem('sc_partner_portal_v1');
    if (rawPortal) {
      const parsed = JSON.parse(rawPortal) as { shopOpenByKey?: Record<string, boolean> };
      if (parsed.shopOpenByKey) {
        shopOpenByKey = parsed.shopOpenByKey;
      }
    }
  } catch {
    // ignore portal read error
  }

  return { adminProviders, adminZones, shopOpenByKey };
}

function readPortalOnlineFlag(
  shopOpenByKey: Record<string, boolean>,
  serviceId: string,
  partnerId: string
): boolean | undefined {
  const rawSvc = String(serviceId || '').toLowerCase();
  const mappedSvc = rawSvc === 'taxi' ? 'drive' : rawSvc;
  const keys = [
    `${rawSvc}::${partnerId}`,
    `${mappedSvc}::${partnerId}`,
    `${rawSvc}:${partnerId}`,
    `${mappedSvc}:${partnerId}`,
  ];
  for (const k of keys) {
    if (typeof shopOpenByKey[k] === 'boolean') {
      return shopOpenByKey[k];
    }
  }
  return undefined;
}

export function resolveAssignedPartner(params: {
  serviceId: string;
  preferredPartnerId?: string | null;
  preferredPartnerName?: string | null;
  countryCode?: string | null;
  orderCountry?: string | null;
  city?: string | null;
  address?: string | null;
  lat?: number;
  lng?: number;
  customerLat?: number;
  customerLng?: number;
  specialtyHint?: string;
  vehicleType?: string;
  excludedPartnerIds?: string[];
}): {
  matched: boolean;
  noPartnerAvailable: boolean;
  error?: string;
  partnerId: string;
  partnerName: string;
  partnerCity?: string;
  vehicleType?: string;
  plateNumber?: string;
  countryCode: string;
  orderCountry: string;
  matchTier?: string;
  isLiveFirestorePartner: boolean;
} {
  const sid = normalizePartnerServiceKey(params.serviceId || 'homeservices');
  const orderCountryIso = inferCountryIso({
    countryCode: params.countryCode || params.orderCountry,
    city: params.city,
    address: params.address,
  });
  const orderCountryName = orderCountryIso
    ? getCountryDisplayName(orderCountryIso)
    : getCountryDisplayName(params.orderCountry || params.countryCode);

  if (!orderCountryIso) {
    return {
      matched: false,
      noPartnerAvailable: true,
      error: getNoPartnerAvailableMessage(orderCountryName),
      partnerId: '',
      partnerName: '',
      countryCode: '',
      orderCountry: orderCountryName,
      isLiveFirestorePartner: false,
    };
  }

  const { adminProviders, adminZones, shopOpenByKey } = readMatchingAdminState();
  const providerById = new Map(adminProviders.map((p) => [p.id, p]));
  const candidates: CountryMatchCandidate[] = [];
  const seenIds = new Set<string>();

  // 1. Live Firestore partners
  for (const fp of getLiveFirestorePartners(sid)) {
    const candId = fp.partnerUid || fp.id;
    seenIds.add(candId);
    const adminOv = providerById.get(fp.id) || providerById.get(candId);
    const effectiveApproval = adminOv?.status || fp.approvalStatus || 'approved';
    const portalOnline = readPortalOnlineFlag(shopOpenByKey, fp.serviceId || sid, candId);
    const effectiveOnline =
      effectiveApproval === 'approved' &&
      Boolean(fp.isOnline && (portalOnline !== undefined ? portalOnline : true));
    candidates.push({
      id: fp.id,
      partnerUid: fp.partnerUid,
      name: fp.name,
      businessName: fp.businessName,
      serviceId: fp.serviceId,
      countryCode: normalizeCountryIso(fp.countryCode),
      city: fp.city || adminOv?.city,
      area: fp.area || adminOv?.area,
      specialty: fp.specialty || adminOv?.skill,
      vehicleType: fp.vehicleType || fp.specialty || adminOv?.vehicleModel,
      isOnline: Boolean(effectiveOnline),
      approvalStatus: effectiveApproval,
      lat: adminOv?.lat,
      lng: adminOv?.lng,
      rating: adminOv?.rating,
      featuredUntil: adminOv?.featuredUntil,
      source: 'firestore',
    });
  }

  // 2. Registered local / SQLite partner accounts (`sc_partner_accounts_v1`)
  if (typeof window !== 'undefined') {
    for (const pa of getPartnerAccounts()) {
      if (seenIds.has(pa.id)) continue;
      const adminOv = providerById.get(pa.id);
      const effectiveApproval = adminOv?.status || pa.approvalStatus || 'pending';
      const portalOnline = readPortalOnlineFlag(shopOpenByKey, pa.serviceId, pa.id);
      const accountOnlineFlag = (pa as unknown as { isOnline?: boolean }).isOnline;
      const baseOnline =
        portalOnline !== undefined
          ? portalOnline
          : typeof accountOnlineFlag === 'boolean'
            ? accountOnlineFlag
            : true;
      const effectiveOnline =
        effectiveApproval === 'approved' && Boolean(baseOnline);
      const iso = inferCountryIso({
        countryCode: pa.countryCode || pa.registrationProfile?.countryCode,
        country: pa.partnerCountry,
        phone: pa.mobile,
        city: pa.partnerCity || pa.registrationProfile?.city,
      });
      if (!iso) continue;
      seenIds.add(pa.id);
      const coords =
        pa.registrationProfile?.liveLocation ||
        pa.registrationProfile?.mapPin ||
        (adminOv?.lat && adminOv?.lng ? { lat: adminOv.lat, lng: adminOv.lng } : undefined);
      const paVeh =
        pa.vehicleDetails?.vehicleType ||
        pa.registrationProfile?.driveDetails?.vehicleType ||
        pa.registrationProfile?.taxiDetails?.carModel ||
        pa.registrationProfile?.deliveryDetails?.vehicleType ||
        '';
      const paPlate =
        pa.vehicleDetails?.vehicleNumberPlate ||
        pa.registrationProfile?.driveDetails?.plateNumber ||
        pa.registrationProfile?.taxiDetails?.plateNumber ||
        pa.registrationProfile?.deliveryDetails?.plateNumber ||
        '';
      const paSkills = pa.registrationProfile?.homeServiceDetails?.skills;
      candidates.push({
        id: pa.id,
        name: pa.registrationProfile?.businessName || pa.name,
        businessName: pa.registrationProfile?.businessName,
        serviceId: pa.serviceId,
        countryCode: iso,
        city: pa.partnerCity || pa.registrationProfile?.city || adminOv?.city,
        area: pa.registrationProfile?.area || adminOv?.area,
        specialty:
          (Array.isArray(paSkills) && paSkills.length > 0 ? paSkills.join(', ') : '') ||
          adminOv?.skill ||
          paVeh,
        vehicleType: paVeh,
        plateNumber: paPlate,
        isOnline: effectiveApproval === 'approved' && Boolean(effectiveOnline),
        approvalStatus: effectiveApproval,
        lat: coords?.lat,
        lng: coords?.lng,
        rating: adminOv?.rating ?? 4.9,
        featuredUntil: pa.featuredUntil || adminOv?.featuredUntil,
        source: 'local_account',
      });
    }
  }

  // 3. Super Admin directory providers (always strictly tagged with inferred country)
  for (const prov of adminProviders) {
    if (!prov?.id || seenIds.has(prov.id)) continue;
    const iso = inferCountryIso({
      countryCode: prov.countryCode,
      phone: prov.contactNumber,
      city: prov.city,
      address: prov.area,
    });
    if (!iso) continue;
    seenIds.add(prov.id);
    const provServiceId =
      (prov as { originalServiceId?: string }).originalServiceId || prov.serviceId || sid;
    const portalOnline = readPortalOnlineFlag(shopOpenByKey, provServiceId, prov.id);
    const effectiveProvOnline = portalOnline !== undefined ? portalOnline : prov.online !== false;
    candidates.push({
      id: prov.id,
      name: prov.name || 'Partner',
      serviceId: provServiceId,
      countryCode: iso,
      city: prov.city,
      area: prov.area,
      specialty: prov.skill || prov.vehicleModel,
      vehicleType: prov.vehicleModel || prov.skill,
      isOnline: (prov.status || 'approved') === 'approved' && Boolean(effectiveProvOnline),
      approvalStatus: prov.status || 'approved',
      lat: prov.lat,
      lng: prov.lng,
      rating: prov.rating,
      featuredUntil: prov.featuredUntil,
      source: 'admin_provider',
    });
  }

  const maxRadiusKm = getServiceRadiusKm(params.serviceId || sid);
  const matched = rankAndMatchPartnerCandidates({
    serviceId: sid,
    orderCountryCode: orderCountryIso,
    orderCity: params.city,
    orderAddress: params.address,
    orderLat: params.lat ?? params.customerLat,
    orderLng: params.lng ?? params.customerLng,
    preferredPartnerId: params.preferredPartnerId,
    preferredPartnerName: params.preferredPartnerName,
    specialtyHint: params.specialtyHint,
    vehicleType: params.vehicleType,
    excludedPartnerIds: params.excludedPartnerIds,
    candidates,
    adminZones,
    maxRadiusKm,
  });

  if (!matched.matched) {
    return {
      matched: false,
      noPartnerAvailable: true,
      error: matched.error || getNoPartnerAvailableMessage(orderCountryIso),
      partnerId: '',
      partnerName: '',
      countryCode: orderCountryIso,
      orderCountry: orderCountryName,
      isLiveFirestorePartner: false,
    };
  }

  return {
    matched: true,
    noPartnerAvailable: false,
    partnerId: matched.partnerId,
    partnerName: matched.partnerName,
    partnerCity: matched.partnerCity,
    vehicleType: matched.candidate?.vehicleType || matched.candidate?.specialty,
    plateNumber: matched.candidate?.plateNumber,
    countryCode: orderCountryIso,
    orderCountry: orderCountryName,
    matchTier: matched.matchTier,
    isLiveFirestorePartner: matched.candidate?.source === 'firestore',
  };
}

let firestoreUnsubs: Unsubscribe[] = [];
let activeFirestoreUid: string | null = null;

function sanitizeFirestoreBookingId(rawId: string): string {
  const cleaned = String(rawId || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .slice(0, 128);
  return cleaned || `SC-${Date.now()}`;
}

function normalizeBookingServiceId(raw?: string): string {
  const s = (raw || 'homeservices').toLowerCase();
  if (VALID_BOOKING_SERVICE_IDS.has(s)) return s;
  return 'eats';
}

function extractIsoTimestamp(val: unknown): string {
  if (typeof val === 'string' && val.trim()) return val;
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

function mapFirestoreBookingToServiceOrder(
  docId: string,
  data: Record<string, unknown>
): ServiceFinanceOrderRecord | null {
  const bookingId = typeof data.bookingId === 'string' && data.bookingId ? data.bookingId : docId;
  const rawSid = typeof data.rawServiceId === 'string' ? data.rawServiceId : undefined;
  const rawServiceField =
    typeof data.serviceId === 'string'
      ? data.serviceId
      : typeof data.serviceName === 'string'
        ? data.serviceName.toLowerCase()
        : 'homeservices';
  const normalizedServiceId = (rawServiceField === 'taxi'
    ? 'drive'
    : VALID_BOOKING_SERVICE_IDS.has(rawServiceField)
      ? rawServiceField
      : 'eats') as ServiceFinanceOrderRecord['serviceId'];

  const amount = typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : Number(data.amount || 0);
  const statusStr = typeof data.status === 'string' ? data.status : 'pending';
  const bookingStatus: ServiceFinanceOrderRecord['bookingStatus'] =
    statusStr === 'cancelled'
      ? 'cancelled'
      : statusStr === 'completed'
        ? 'completed'
        : statusStr === 'in_progress'
          ? 'in_progress'
          : statusStr === 'accepted'
            ? 'accepted'
            : 'pending';

  const flowStageIndex =
    typeof data.flowStageIndex === 'number' && Number.isFinite(data.flowStageIndex)
      ? data.flowStageIndex
      : bookingStatus === 'completed'
        ? 5
        : bookingStatus === 'in_progress'
          ? 2
          : bookingStatus === 'accepted'
            ? 1
            : 0;

  const createdAtIso = extractIsoTimestamp(data.createdAt);
  const dateStr = typeof data.date === 'string' ? data.date : '';
  const timeStr = typeof data.time === 'string' ? data.time : '';
  const displayCreated =
    dateStr && timeStr
      ? `${dateStr} · ${timeStr}`
      : timeStr || dateStr || new Date(createdAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const serviceName =
    typeof data.serviceName === 'string' && data.serviceName
      ? data.serviceName
      : typeof data.summary === 'string' && data.summary
        ? data.summary
        : 'Service Booking';

  const paymentMethodStr =
    typeof data.collectedPaymentType === 'string' && data.collectedPaymentType === 'CASH'
      ? 'Cash'
      : typeof data.collectedPaymentType === 'string' && data.collectedPaymentType === 'CARD'
        ? 'Card'
        : typeof data.collectedPaymentType === 'string' && data.collectedPaymentType === 'ONLINE'
          ? 'Wallet'
          : typeof data.payment === 'string'
            ? data.payment
            : 'Card';
  const collectedPaymentType =
    data.collectedPaymentType === 'CASH' ||
    data.collectedPaymentType === 'CARD' ||
    data.collectedPaymentType === 'ONLINE'
      ? data.collectedPaymentType
      : undefined;
  const isCash =
    collectedPaymentType === 'CASH' || /cash|cod/i.test(paymentMethodStr);
  const paymentClearStatus =
    typeof data.paymentClearStatus === 'string' &&
    ['Pending', 'Pending Cash Settlement', 'On Hold', 'Clear', 'Refunded'].includes(data.paymentClearStatus)
      ? (data.paymentClearStatus as ServiceFinanceOrderRecord['paymentClearStatus'])
      : bookingStatus === 'cancelled'
        ? 'Refunded'
        : bookingStatus === 'completed'
          ? isCash
            ? 'Pending Cash Settlement'
            : 'Clear'
          : undefined;

  return {
    id: bookingId,
    serviceId: normalizedServiceId,
    ...(rawSid
      ? { rawServiceId: rawSid }
      : rawServiceField === 'taxi'
        ? { rawServiceId: 'taxi' }
        : {}),
    customerName: typeof data.customerName === 'string' ? data.customerName : 'Customer',
    customerAddress: typeof data.address === 'string' ? data.address : undefined,
    partnerId: typeof data.partnerId === 'string' ? data.partnerId : '',
    partnerName: typeof data.partnerName === 'string' ? data.partnerName : '',
    summary: typeof data.summary === 'string' && data.summary ? data.summary : serviceName,
    amount,
    paymentMethod: paymentMethodStr as ServiceFinanceOrderRecord['paymentMethod'],
    ...(collectedPaymentType ? { collectedPaymentType } : {}),
    ...(paymentClearStatus ? { paymentClearStatus } : {}),
    ...(typeof data.collectedByPartnerName === 'string' && data.collectedByPartnerName
      ? { collectedByPartnerName: data.collectedByPartnerName }
      : {}),
    ...(typeof data.paymentCollectedAtIso === 'string' && data.paymentCollectedAtIso
      ? { paymentCollectedAtIso: data.paymentCollectedAtIso }
      : {}),
    advancePaidAmount: isCash ? 0 : amount,
    remainingDueAmount: isCash && bookingStatus !== 'completed' ? amount : 0,
    platformCollectedByEats: !isCash,
    collectionMode: isCash ? 'cash_in_hand' : 'online_to_eats',
    commissionPct: 10,
    eatsCommissionAmount: Math.round(amount * 0.1 * 100) / 100,
    partnerEarningAmount: Math.round(amount * 0.9 * 100) / 100,
    flowStageIndex,
    flowStageLabel:
      typeof data.flowStageLabel === 'string' && data.flowStageLabel
        ? data.flowStageLabel
        : bookingStatus === 'pending'
          ? 'Order Placed'
          : bookingStatus === 'accepted'
            ? 'Partner Assigned'
            : bookingStatus === 'in_progress'
              ? 'Partner On The Way'
              : bookingStatus === 'completed'
                ? 'Delivered / Completed'
                : 'Cancelled',
    bookingStatus,
    ...(data.fulfillmentType === 'delivery' || data.fulfillmentType === 'pickup'
      ? { fulfillmentType: data.fulfillmentType }
      : {}),
    ...(typeof data.deliveryCharge === 'number' ? { deliveryCharge: data.deliveryCharge } : {}),
    ...(typeof data.distanceKm === 'number' ? { distanceKm: data.distanceKm } : {}),
    ...(typeof data.assignedRiderId === 'string' && data.assignedRiderId
      ? { assignedRiderId: data.assignedRiderId }
      : {}),
    ...(typeof data.assignedRiderName === 'string' && data.assignedRiderName
      ? { assignedRiderName: data.assignedRiderName }
      : {}),
    ...(typeof data.assignedRiderMobile === 'string' && data.assignedRiderMobile
      ? { assignedRiderMobile: data.assignedRiderMobile }
      : {}),
    ...(typeof data.assignedRiderPhoto === 'string' && data.assignedRiderPhoto
      ? { assignedRiderPhoto: data.assignedRiderPhoto }
      : {}),
    ...(typeof data.assignedRiderVehicleType === 'string' && data.assignedRiderVehicleType
      ? { assignedRiderVehicleType: data.assignedRiderVehicleType }
      : {}),
    ...(typeof data.assignedRiderPlateNumber === 'string' && data.assignedRiderPlateNumber
      ? { assignedRiderPlateNumber: data.assignedRiderPlateNumber }
      : {}),
    ...(typeof data.deliveryDispatchStatus === 'string' && data.deliveryDispatchStatus
      ? { deliveryDispatchStatus: data.deliveryDispatchStatus }
      : {}),
    ...(typeof data.deliveryOtp === 'string' && data.deliveryOtp
      ? { deliveryOtp: data.deliveryOtp }
      : {}),
    ...(typeof data.orderPhoto === 'string' && data.orderPhoto
      ? { orderPhoto: data.orderPhoto }
      : {}),
    ...(typeof data.customerPhoto === 'string' && data.customerPhoto
      ? { customerPhoto: data.customerPhoto }
      : {}),
    ...(typeof data.customerRating === 'number' && data.customerRating >= 1 && data.customerRating <= 5
      ? { customerRating: Math.round(data.customerRating) }
      : {}),
    ...(typeof data.customerReview === 'string' && data.customerReview.trim()
      ? { customerReview: data.customerReview.trim() }
      : {}),
    ...(typeof data.ratedAtIso === 'string' && data.ratedAtIso.trim()
      ? { ratedAtIso: data.ratedAtIso.trim() }
      : {}),
    payoutStatus:
      bookingStatus === 'cancelled'
        ? 'Refunded'
        : bookingStatus === 'completed'
          ? isCash
            ? 'Cash Udhaar Recorded'
            : 'In Partner Wallet'
          : 'Pending Escrow',
    countryCode:
      inferCountryIso({
        countryCode: typeof data.countryCode === 'string' ? data.countryCode : '',
        city: typeof data.orderCity === 'string' ? data.orderCity : '',
        address: typeof data.address === 'string' ? data.address : '',
      }) || 'AE',
    orderCountry: getCountryDisplayName(
      inferCountryIso({
        countryCode: typeof data.countryCode === 'string' ? data.countryCode : '',
        city: typeof data.orderCity === 'string' ? data.orderCity : '',
        address: typeof data.address === 'string' ? data.address : '',
      }) || 'AE'
    ),
    ...(typeof data.orderCity === 'string' && data.orderCity ? { orderCity: data.orderCity } : {}),
    ...(typeof data.category === 'string' && data.category ? { category: data.category } : {}),
    ...(typeof data.vehicleType === 'string' && data.vehicleType ? { vehicleType: data.vehicleType } : {}),
    ...(typeof data.vehicleLabel === 'string' && data.vehicleLabel ? { vehicleLabel: data.vehicleLabel } : {}),
    ...(typeof data.plateNumber === 'string' && data.plateNumber ? { plateNumber: data.plateNumber } : {}),
    ...(typeof data.customerLat === 'number' && Number.isFinite(data.customerLat)
      ? { customerLat: data.customerLat }
      : {}),
    ...(typeof data.customerLng === 'number' && Number.isFinite(data.customerLng)
      ? { customerLng: data.customerLng }
      : {}),
    createdAt: displayCreated,
    createdAtIso,
    ...(typeof data.cancelledBy === 'string'
      ? { cancelledBy: data.cancelledBy as ServiceFinanceOrderRecord['cancelledBy'] }
      : {}),
    ...(typeof data.cancelReason === 'string' ? { cancelReason: data.cancelReason } : {}),
  };
}

function stopFirestoreOrderListeners() {
  for (const unsub of firestoreUnsubs) {
    try {
      unsub();
    } catch {
      // ignore unsubscribe error
    }
  }
  firestoreUnsubs = [];
  activeFirestoreUid = null;
}

function startFirestoreOrderListeners() {
  if (typeof window === 'undefined' || !isVerifiedFirebaseUser() || !auth.currentUser) {
    stopFirestoreOrderListeners();
    return;
  }
  const uid = auth.currentUser.uid;
  if (activeFirestoreUid === uid && firestoreUnsubs.length > 0) return;
  stopFirestoreOrderListeners();
  activeFirestoreUid = uid;

  // 1. Live Partner Directory Listener (`partners` collection)
  const partnersPath = 'partners';
  const partnersQuery = query(
    collection(db, partnersPath),
    where('approvalStatus', '==', 'approved')
  );
  const partnersUnsub = onSnapshot(
    partnersQuery,
    (snapshot) => {
      const nextPartners: LiveFirestorePartner[] = [];
      for (const docSnap of snapshot.docs) {
        const d = docSnap.data() as Record<string, unknown>;
        nextPartners.push({
          id: typeof d.id === 'string' ? d.id : docSnap.id,
          partnerUid: typeof d.partnerUid === 'string' ? d.partnerUid : docSnap.id,
          serviceId: typeof d.serviceId === 'string' ? d.serviceId : 'homeservices',
          name: typeof d.name === 'string' ? d.name : 'Partner',
          businessName: typeof d.businessName === 'string' ? d.businessName : undefined,
          countryCode: typeof d.countryCode === 'string' ? d.countryCode : 'AE',
          city: typeof d.city === 'string' ? d.city : undefined,
          area: typeof d.area === 'string' ? d.area : undefined,
          specialty: typeof d.specialty === 'string' ? d.specialty : undefined,
          vehicleType: typeof d.vehicleType === 'string' ? d.vehicleType : undefined,
          isOnline: d.isOnline !== false,
          approvalStatus:
            (d.approvalStatus as LiveFirestorePartner['approvalStatus']) || 'approved',
          updatedAtIso: extractIsoTimestamp(d.updatedAt),
        });
      }
      liveFirestorePartners = nextPartners;
      notifyPartnerDirectoryListeners();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, partnersPath);
      } catch {
        // surfaced cleanly via FirestoreErrorInfo logger
      }
    }
  );
  firestoreUnsubs.push(partnersUnsub);

  // 2. Realtime `bookings` Collection Listeners
  const bookingsPath = 'bookings';
  const colRef = collection(db, bookingsPath);

  const attachBookingsQuery = (
    qRef: ReturnType<typeof query>,
    mode: 'partner-pending' | 'partner-all' | 'customer-all'
  ) => {
    const unsub = onSnapshot(
      qRef,
      (snapshot) => {
        for (const change of snapshot.docChanges()) {
          if (change.type === 'removed') continue;
          const data = change.doc.data() as Record<string, unknown>;
          const mapped = mapFirestoreBookingToServiceOrder(change.doc.id, data);
          if (!mapped) continue;

          const meta: Record<string, unknown> = {
            firestoreBooking: {
              bookingId: mapped.id,
              customerId: typeof data.customerId === 'string' ? data.customerId : '',
              customerName: mapped.customerName,
              partnerId: mapped.partnerId,
              serviceName: typeof data.serviceName === 'string' ? data.serviceName : mapped.summary,
              status: mapped.bookingStatus,
              address: typeof data.address === 'string' ? data.address : mapped.customerAddress || '',
              date: typeof data.date === 'string' ? data.date : '',
              time: typeof data.time === 'string' ? data.time : '',
              payment: mapped.paymentMethod,
            },
          };

          const prevSig = knownServerOrderStates.get(mapped.id);
          const nextSig = buildOrderStateSignature(mapped);

          if (mode === 'partner-pending' && change.type === 'added' && mapped.bookingStatus === 'pending') {
            dispatchIncomingEvent('created', mapped, meta, {
              skipLocalDuplicateCheck: true,
              notifyUi: true,
            });
          } else if (prevSig === undefined) {
            dispatchIncomingEvent(
              mapped.bookingStatus === 'pending' && mapped.flowStageIndex === 0 ? 'created' : 'updated',
              mapped,
              meta,
              { notifyUi: true }
            );
          } else if (prevSig !== nextSig) {
            dispatchIncomingEvent('updated', mapped, meta, {
              skipLocalDuplicateCheck: true,
              notifyUi: true,
            });
          }
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, bookingsPath);
        } catch {
          // surfaced cleanly via FirestoreErrorInfo logger
        }
      }
    );
    firestoreUnsubs.push(unsub);
  };

  // Exact Partner pending realtime query required by architecture:
  // where partnerId == loggedInPartnerId AND status == "pending"
  attachBookingsQuery(
    query(colRef, where('partnerId', '==', uid), where('status', '==', 'pending')),
    'partner-pending'
  );
  attachBookingsQuery(query(colRef, where('partnerId', '==', uid)), 'partner-all');
  attachBookingsQuery(query(colRef, where('partnerUid', '==', uid)), 'partner-all');
  attachBookingsQuery(query(colRef, where('customerId', '==', uid)), 'customer-all');
}

export async function upsertPartnerDirectoryToFirestore(params: {
  partnerId?: string;
  serviceId: string;
  name: string;
  businessName?: string;
  countryCode: string;
  city?: string;
  area?: string;
  specialty?: string;
  vehicleType?: string;
  isOnline: boolean;
  approvalStatus?: 'approved' | 'pending' | 'rejected' | 'suspended';
}): Promise<boolean> {
  if (typeof window === 'undefined' || !isVerifiedFirebaseUser() || !auth.currentUser) {
    return false;
  }
  const uid = auth.currentUser.uid;
  const docRef = doc(db, 'partners', uid);
  const path = `partners/${uid}`;
  const sid = normalizeBookingServiceId(params.serviceId);

  try {
    const existing = await getDoc(docRef);
    const payload: Record<string, unknown> = {
      id: uid,
      partnerUid: uid,
      serviceId: sid,
      name: (params.name || 'Partner').slice(0, 80),
      ...(params.businessName ? { businessName: params.businessName.slice(0, 80) } : {}),
      countryCode: (params.countryCode || 'AE').toUpperCase().slice(0, 8),
      ...(params.city ? { city: params.city.slice(0, 64) } : {}),
      ...(params.area ? { area: params.area.slice(0, 80) } : {}),
      ...(params.specialty ? { specialty: params.specialty.slice(0, 80) } : {}),
      ...(params.vehicleType ? { vehicleType: params.vehicleType.slice(0, 48) } : {}),
      isOnline: Boolean(params.isOnline),
      approvalStatus: params.approvalStatus || 'approved',
      updatedAt: serverTimestamp(),
    };

    if (!existing.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, payload);
    }
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // logged cleanly via handleFirestoreError
    }
    return false;
  }
}

export async function hydrateSavedPartnerBindingFromFirebase(
  uid?: string | null
): Promise<{ partnerService: string; partnerId: string } | null> {
  if (typeof window === 'undefined') return null;
  const targetUid = (uid || auth.currentUser?.uid || '').trim();
  if (!targetUid || !isVerifiedFirebaseUser()) return null;
  try {
    const snap = await getDoc(doc(db, 'partners', targetUid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const rawService = typeof d.serviceId === 'string' ? d.serviceId.trim().toLowerCase() : '';
    const pid = typeof d.id === 'string' && d.id ? d.id : targetUid;
    if (!rawService || rawService === 'marketplace') return null;
    savePartnerBinding({
      partnerService: rawService,
      partnerId: pid,
      partnerName: typeof d.name === 'string' ? d.name : undefined,
      countryCode: typeof d.countryCode === 'string' ? d.countryCode : undefined,
    });
    return { partnerService: rawService, partnerId: pid };
  } catch {
    return null;
  }
}

async function mirrorCreateBookingToFirestore(
  order: ServiceFinanceOrderRecord,
  meta?: Record<string, unknown>
): Promise<void> {
  if (!isVerifiedFirebaseUser() || !auth.currentUser) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('sc-firestore-auth-required', {
          detail: {
            bookingId: order.id,
            serviceId: order.rawServiceId || order.serviceId,
          },
        })
      );
    }
    console.warn(
      '[Firestore Bookings] Cannot sync booking across devices because Firebase user is not signed in:',
      order.id
    );
    return;
  }

  const bookingId = sanitizeFirestoreBookingId(order.id);
  const path = `bookings/${bookingId}`;
  const bookingMeta = (meta?.homeBooking || {}) as Record<string, unknown>;

  const now = new Date();
  const dateStr =
    typeof meta?.date === 'string' && meta.date.trim()
      ? meta.date.trim()
      : typeof bookingMeta.scheduledDate === 'string' && bookingMeta.scheduledDate.trim()
        ? bookingMeta.scheduledDate.trim()
        : now.toISOString().slice(0, 10);
  const timeStr =
    typeof meta?.time === 'string' && meta.time.trim()
      ? meta.time.trim()
      : typeof bookingMeta.scheduledTime === 'string' && bookingMeta.scheduledTime.trim()
        ? bookingMeta.scheduledTime.trim()
        : now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const resolvedPartner = resolveAssignedPartner({
    serviceId: order.rawServiceId || order.serviceId,
    preferredPartnerId: isPlaceholderOrOpenPartnerId(order.partnerId) ? undefined : order.partnerId,
    preferredPartnerName: order.partnerName,
    countryCode: order.countryCode,
    orderCountry: order.orderCountry,
    city: order.orderCity,
    address: order.customerAddress,
    lat: order.customerLat,
    lng: order.customerLng,
    specialtyHint: order.vehicleType || order.category || order.summary,
    vehicleType: order.vehicleType,
  });

  if (!resolvedPartner.matched || !resolvedPartner.partnerId) {
    console.warn(
      '[Firestore Bookings] Blocked cross-country / unavailable partner booking:',
      order.id,
      resolvedPartner.error
    );
    return;
  }

  const assignedPartnerId = resolvedPartner.partnerId.slice(0, 128);
  const assignedPartnerName = (resolvedPartner.partnerName || order.partnerName || 'Partner').slice(0, 80);
  const validServiceId = normalizeBookingServiceId(order.serviceId);
  const serviceName = (
    (typeof meta?.serviceName === 'string' && meta.serviceName) ||
    order.summary ||
    `${validServiceId.toUpperCase()} Service`
  ).slice(0, 100);
  const address = (
    (typeof meta?.address === 'string' && meta.address) ||
    order.customerAddress ||
    order.countryCode ||
    'Service Location'
  ).slice(0, 200);

  const cleanOrderPhoto =
    typeof order.orderPhoto === 'string' && order.orderPhoto.trim().length > 0 && order.orderPhoto.trim().length <= 95000
      ? order.orderPhoto.trim()
      : undefined;
  const cleanCustomerPhoto =
    typeof order.customerPhoto === 'string' &&
    order.customerPhoto.trim().length > 0 &&
    order.customerPhoto.trim().length <= 95000
      ? order.customerPhoto.trim()
      : undefined;

  const safePayload: Record<string, unknown> = {
    bookingId,
    customerId: auth.currentUser.uid,
    customerName: (order.customerName || 'Customer').slice(0, 80),
    partnerId: assignedPartnerId,
    partnerUid: assignedPartnerId,
    partnerName: assignedPartnerName,
    serviceId: validServiceId,
    ...(order.rawServiceId ? { rawServiceId: order.rawServiceId.slice(0, 32) } : {}),
    serviceName,
    summary: (order.summary || serviceName).slice(0, 200),
    amount: Number(order.amount || 0),
    countryCode: (order.countryCode || 'AE').toUpperCase().slice(0, 8),
    status: 'pending',
    address,
    date: dateStr.slice(0, 32),
    time: timeStr.slice(0, 32),
    payment: (order.paymentMethod || 'Card').slice(0, 32),
    flowStageIndex: Number.isInteger(order.flowStageIndex) ? order.flowStageIndex : 0,
    flowStageLabel: (order.flowStageLabel || 'Order Placed').slice(0, 64),
    ...(order.vehicleType ? { vehicleType: order.vehicleType.slice(0, 48) } : {}),
    ...(order.vehicleLabel ? { vehicleLabel: order.vehicleLabel.slice(0, 64) } : {}),
    ...(order.plateNumber ? { plateNumber: order.plateNumber.slice(0, 32) } : {}),
    ...(order.orderCity ? { orderCity: order.orderCity.slice(0, 64) } : {}),
    ...(order.category ? { category: order.category.slice(0, 80) } : {}),
    ...(typeof order.customerLat === 'number' && Number.isFinite(order.customerLat)
      ? { customerLat: order.customerLat }
      : {}),
    ...(typeof order.customerLng === 'number' && Number.isFinite(order.customerLng)
      ? { customerLng: order.customerLng }
      : {}),
    ...(order.collectedPaymentType ? { collectedPaymentType: order.collectedPaymentType } : {}),
    ...(order.paymentClearStatus ? { paymentClearStatus: order.paymentClearStatus } : {}),
    ...(order.collectedByPartnerName
      ? { collectedByPartnerName: order.collectedByPartnerName.slice(0, 80) }
      : {}),
    ...(order.paymentCollectedAtIso
      ? { paymentCollectedAtIso: order.paymentCollectedAtIso.slice(0, 48) }
      : {}),
    ...(order.deliveryOtp ? { deliveryOtp: String(order.deliveryOtp).slice(0, 16) } : {}),
    ...(cleanOrderPhoto ? { orderPhoto: cleanOrderPhoto } : {}),
    ...(cleanCustomerPhoto ? { customerPhoto: cleanCustomerPhoto } : {}),
    ...(typeof order.customerRating === 'number' && order.customerRating >= 1 && order.customerRating <= 5
      ? { customerRating: Math.round(order.customerRating) }
      : {}),
    ...(typeof order.customerReview === 'string' && order.customerReview.trim()
      ? { customerReview: order.customerReview.trim().slice(0, 500) }
      : {}),
    ...(typeof order.ratedAtIso === 'string' && order.ratedAtIso.trim()
      ? { ratedAtIso: order.ratedAtIso.trim().slice(0, 48) }
      : {}),
    ...(order.fulfillmentType ? { fulfillmentType: order.fulfillmentType } : {}),
    ...(typeof order.deliveryCharge === 'number' ? { deliveryCharge: order.deliveryCharge } : {}),
    ...(typeof order.distanceKm === 'number' ? { distanceKm: order.distanceKm } : {}),
    ...(order.assignedRiderId ? { assignedRiderId: order.assignedRiderId.slice(0, 128) } : {}),
    ...(order.assignedRiderName ? { assignedRiderName: order.assignedRiderName.slice(0, 80) } : {}),
    ...(order.assignedRiderMobile ? { assignedRiderMobile: order.assignedRiderMobile.slice(0, 32) } : {}),
    ...(order.assignedRiderVehicleType ? { assignedRiderVehicleType: order.assignedRiderVehicleType.slice(0, 48) } : {}),
    ...(order.assignedRiderPlateNumber ? { assignedRiderPlateNumber: order.assignedRiderPlateNumber.slice(0, 32) } : {}),
    ...(order.deliveryDispatchStatus ? { deliveryDispatchStatus: order.deliveryDispatchStatus.slice(0, 40) } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'bookings', bookingId), safePayload);
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      // logged in structured FirestoreErrorInfo format
    }
  }
}

async function mirrorUpdateBookingToFirestore(order: ServiceFinanceOrderRecord): Promise<void> {
  if (!isVerifiedFirebaseUser() || !auth.currentUser) return;
  const bookingId = sanitizeFirestoreBookingId(order.id);
  const docRef = doc(db, 'bookings', bookingId);
  const path = `bookings/${bookingId}`;

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const prevData = snap.data() as Record<string, unknown>;
    const prevStatus = typeof prevData.status === 'string' ? prevData.status : 'pending';
    const nextStatus = order.bookingStatus || 'accepted';

    // Customer post-completion rating update: keep affectedKeys strictly within Firestore rule allowlist
    if (
      prevStatus === 'completed' &&
      nextStatus === 'completed' &&
      typeof order.customerRating === 'number' &&
      order.customerRating >= 1 &&
      order.customerRating <= 5 &&
      prevData.customerId === auth.currentUser.uid &&
      (!order.paymentClearStatus || prevData.paymentClearStatus === order.paymentClearStatus)
    ) {
      const ratingPatch: Record<string, unknown> = {
        customerRating: Math.round(order.customerRating),
        ratedAtIso: (order.ratedAtIso || new Date().toISOString()).slice(0, 48),
        updatedAt: serverTimestamp(),
      };
      if (typeof order.customerReview === 'string' && order.customerReview.trim()) {
        ratingPatch.customerReview = order.customerReview.trim().slice(0, 500);
      }
      await updateDoc(docRef, ratingPatch);
      return;
    }

    const patch: Record<string, unknown> = {
      status: nextStatus,
      flowStageIndex: Number.isInteger(order.flowStageIndex) ? order.flowStageIndex : 1,
      flowStageLabel: (order.flowStageLabel || 'Updated').slice(0, 64),
      updatedAt: serverTimestamp(),
    };
    if (order.collectedPaymentType) {
      patch.collectedPaymentType = order.collectedPaymentType;
    }
    if (order.paymentClearStatus) {
      patch.paymentClearStatus = order.paymentClearStatus;
    }
    if (order.collectedByPartnerName) {
      patch.collectedByPartnerName = order.collectedByPartnerName.slice(0, 80);
    }
    if (order.paymentCollectedAtIso) {
      patch.paymentCollectedAtIso = order.paymentCollectedAtIso.slice(0, 48);
    }
    if (
      typeof order.customerRating === 'number' &&
      order.customerRating >= 1 &&
      order.customerRating <= 5
    ) {
      patch.customerRating = Math.round(order.customerRating);
      if (typeof order.customerReview === 'string' && order.customerReview.trim()) {
        patch.customerReview = order.customerReview.trim().slice(0, 500);
      }
      if (order.ratedAtIso) {
        patch.ratedAtIso = order.ratedAtIso.slice(0, 48);
      }
    }
    if (order.assignedRiderId !== undefined) {
      patch.assignedRiderId = order.assignedRiderId.slice(0, 128);
    }
    if (order.assignedRiderName !== undefined) {
      patch.assignedRiderName = order.assignedRiderName.slice(0, 80);
    }
    if (order.assignedRiderMobile !== undefined) {
      patch.assignedRiderMobile = order.assignedRiderMobile.slice(0, 32);
    }
    if (order.assignedRiderVehicleType !== undefined) {
      patch.assignedRiderVehicleType = order.assignedRiderVehicleType.slice(0, 48);
    }
    if (order.assignedRiderPlateNumber !== undefined) {
      patch.assignedRiderPlateNumber = order.assignedRiderPlateNumber.slice(0, 32);
    }
    if (order.deliveryDispatchStatus) {
      patch.deliveryDispatchStatus = order.deliveryDispatchStatus.slice(0, 40);
    }

    if (prevStatus === 'pending' && nextStatus === 'accepted') {
      const uid = auth.currentUser.uid;
      patch.partnerId = uid;
      patch.partnerUid = uid;
      if (order.partnerName) {
        patch.partnerName = order.partnerName.slice(0, 80);
      }
    } else if (nextStatus === 'cancelled') {
      if (order.cancelledBy) patch.cancelledBy = order.cancelledBy;
      if (order.cancelReason) patch.cancelReason = order.cancelReason.slice(0, 160);
    }

    await updateDoc(docRef, patch);
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      // logged in structured FirestoreErrorInfo format
    }
  }
}

export async function hydrateServiceOrdersFromServer(options?: {
  notifyNew?: boolean;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  if (isVerifiedFirebaseUser()) {
    startFirestoreOrderListeners();
  }
  try {
    const res = await fetch('/api/service-orders');
    if (!res.ok) return;
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      items?: Array<{ order?: ServiceFinanceOrderRecord; meta?: Record<string, unknown> }>;
    } | null;
    if (Array.isArray(data?.items)) {
      let changedCount = 0;
      runBatchedFinanceSync(() => {
        for (const item of data.items!) {
          if (!item?.order?.id || !item.order.serviceId) continue;
          const nextSig = buildOrderStateSignature(item.order);
          const prevSig = knownServerOrderStates.get(item.order.id);
          if (prevSig === nextSig) continue;
          changedCount++;
          const type: 'created' | 'updated' = prevSig !== undefined ? 'updated' : 'created';
          dispatchIncomingEvent(type, item.order, item.meta, {
            notifyUi: options?.notifyNew ?? false,
          });
        }
      });
      if (changedCount > 0) {
        window.dispatchEvent(new CustomEvent('sc-bookings-synced'));
      }
    }
  } catch {
    // non-fatal local server hydration
  }
}

export function initRealtimeOrderSync(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  authStateUnsub?.();
  authStateUnsub = subscribeFirebaseAuthState((user) => {
    if (user && (user.emailVerified || Boolean(user.phoneNumber))) {
      startFirestoreOrderListeners();
      void hydrateSavedPartnerBindingFromFirebase(user.uid);
      // If active local partner session matches, auto-publish online presence to Firestore directory
      if (!hasAttemptedInitialPartnerUpsert) {
        hasAttemptedInitialPartnerUpsert = true;
        try {
          const rawSess = window.localStorage.getItem('sc_auth_session_v1');
          if (rawSess) {
            const parsed = JSON.parse(rawSess) as {
              activeRole?: string | null;
              partnersByService?: Record<string, { id?: string; serviceId?: string; name?: string; countryCode?: string }>;
            };
            if (parsed.activeRole === 'partner' && parsed.partnersByService) {
              const first = Object.values(parsed.partnersByService)[0];
              if (first?.serviceId && first?.name) {
                const matchedAcc = getPartnerAccounts().find((a) => a.id === first.id);
                const accSkills = matchedAcc?.registrationProfile?.homeServiceDetails?.skills;
                const accVehicleType =
                  extractPartnerVehicleType(matchedAcc) ||
                  extractPartnerVehicleType(first as ActivePartnerSession);
                void upsertPartnerDirectoryToFirestore({
                  partnerId: user.uid,
                  serviceId: first.serviceId,
                  name: first.name,
                  businessName: matchedAcc?.registrationProfile?.businessName || first.name,
                  countryCode: first.countryCode || matchedAcc?.countryCode || 'AE',
                  city:
                    matchedAcc?.partnerCity ||
                    matchedAcc?.registrationProfile?.city ||
                    undefined,
                  area: matchedAcc?.registrationProfile?.area || undefined,
                  specialty:
                    (Array.isArray(accSkills) && accSkills.length > 0 ? accSkills.join(', ') : '') ||
                    accVehicleType ||
                    undefined,
                  vehicleType: accVehicleType || undefined,
                  isOnline: matchedAcc?.isOnline ?? true,
                  approvalStatus:
                    matchedAcc?.approvalStatus === 'pending' ||
                    matchedAcc?.approvalStatus === 'rejected' ||
                    matchedAcc?.approvalStatus === 'suspended'
                      ? matchedAcc.approvalStatus
                      : 'approved',
                });
              }
            }
          }
        } catch {
          // ignore storage read error
        }
      }
    } else {
      hasAttemptedInitialPartnerUpsert = false;
      liveFirestorePartners = [];
      notifyPartnerDirectoryListeners();
      stopFirestoreOrderListeners();
    }
  });

  if (isVerifiedFirebaseUser()) {
    startFirestoreOrderListeners();
  }

  // Always hydrate service orders, customers & summary partner registrations so Admin, Partner & Customer stay in sync without transferring large base64 images on boot
  void hydrateServiceOrdersFromServer({ notifyNew: false });
  void hydrateCustomersFromServer();
  void hydratePartnerRegistrationsFromServer({ summary: true });
  void hydrateServiceRadiusFromServer();

  if ('BroadcastChannel' in window) {
    try {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      broadcastChannel.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as {
          eventName?: string;
          order?: ServiceFinanceOrderRecord;
          meta?: Record<string, unknown>;
        };
        if (!msg?.order) return;
        const type = msg.eventName === 'service-order:created' ? 'created' : 'updated';
        dispatchIncomingEvent(type, msg.order, msg.meta, { skipLocalDuplicateCheck: true });
      };
    } catch {
      broadcastChannel = null;
    }
  }

  const handleServerServiceOrder = (type: 'created' | 'updated') => (ev: MessageEvent) => {
    try {
      const parsed = JSON.parse(ev.data) as {
        order?: ServiceFinanceOrderRecord;
        meta?: Record<string, unknown>;
      };
      if (!parsed?.order?.id || !parsed.order.serviceId) return;
      dispatchIncomingEvent(type, parsed.order, parsed.meta, { notifyUi: true });
      window.dispatchEvent(new CustomEvent('sc-bookings-synced'));
    } catch {
      // ignore malformed SSE payload
    }
  };
  const handleSmartDriveOrderSse = () => {
    window.dispatchEvent(new CustomEvent('sc-bookings-synced'));
    window.dispatchEvent(new CustomEvent('sc-service-finance-updated'));
  };
  const handleCustomerEvent = (ev: MessageEvent) => {
    try {
      const parsed = JSON.parse(ev.data) as {
        customer?: Partial<CustomerAccount> & { id?: string; name?: string };
        user?: Partial<CustomerAccount> & { id?: string; name?: string; phone?: string };
      };
      const rec = parsed?.customer ?? parsed?.user;
      if (rec?.id && rec?.name) {
        upsertCustomerAccountFromServer({
          ...rec,
          id: rec.id,
          name: rec.name,
        });
      }
    } catch {
      // ignore malformed SSE payload
    }
  };
  const handlePartnerEvent = (ev: MessageEvent) => {
    try {
      const parsed = JSON.parse(ev.data) as {
        partner?: Partial<PartnerAccount> & { id?: string; serviceId?: string; name?: string };
      };
      const rec = parsed?.partner;
      if (rec?.id && rec?.name) {
        upsertPartnerAccountFromServer({
          ...rec,
          id: rec.id,
          serviceId: rec.serviceId || 'drive',
          name: rec.name,
        });
      }
    } catch {
      // ignore malformed SSE payload
    }
  };
  const handleCustomerDeletedEvent = (ev: MessageEvent) => {
    try {
      const parsed = JSON.parse(ev.data) as { userId?: string };
      if (parsed?.userId) {
        handleRemoteCustomerDeleted(parsed.userId);
      }
    } catch {
      // ignore malformed SSE payload
    }
  };
  const handleServiceRadiusEvent = (ev: MessageEvent) => {
    try {
      const parsed = JSON.parse(ev.data) as {
        serviceRadiusKm?: Record<string, number>;
      };
      if (parsed?.serviceRadiusKm) {
        applyServerServiceRadiusKm(parsed.serviceRadiusKm);
      }
    } catch {
      // ignore malformed SSE payload
    }
  };

  sseUnsub?.();
  sseUnsub = subscribeSseEvents({
    'service-order:created': handleServerServiceOrder('created'),
    'service-order:updated': handleServerServiceOrder('updated'),
    'order:created': handleSmartDriveOrderSse,
    'order:updated': handleSmartDriveOrderSse,
    'order:dispatched': handleSmartDriveOrderSse,
    'customer:registered': handleCustomerEvent,
    'customer:approval-updated': handleCustomerEvent,
    'customer:deleted': handleCustomerDeletedEvent,
    'partner:registered': handlePartnerEvent,
    'partner:approval-updated': handlePartnerEvent,
    'settings:service-radius-updated': handleServiceRadiusEvent,
  });

  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler);
  }
  visibilityHandler = () => {
    if (document.hidden) return;
    const now = Date.now();
    if (now - lastVisibilitySyncAt < 25_000) return;
    const sess = getAuthSession();
    if (sess.activeRole === 'partner') {
      lastVisibilitySyncAt = now;
      void hydrateServiceOrdersFromServer({ notifyNew: true });
    } else if (sess.activeRole === 'customer') {
      lastVisibilitySyncAt = now;
      void hydrateServiceOrdersFromServer({ notifyNew: false });
      void hydratePartnerRegistrationsFromServer({ summary: true });
      void hydrateCustomersFromServer();
    }
  };
  document.addEventListener('visibilitychange', visibilityHandler);

  window.addEventListener(
    'pagehide',
    () => {
      sseUnsub?.();
      sseUnsub = null;
      authStateUnsub?.();
      authStateUnsub = null;
      if (visibilityHandler) {
        document.removeEventListener('visibilitychange', visibilityHandler);
        visibilityHandler = null;
      }
      if (broadcastChannel) {
        try {
          broadcastChannel.close();
        } catch {
          // ignore
        }
        broadcastChannel = null;
      }
      stopFirestoreOrderListeners();
      initialized = false;
    },
    { once: true }
  );
}

export function pushServiceOrderToServer(
  order: ServiceFinanceOrderRecord,
  meta?: Record<string, unknown>
): void {
  if (typeof window === 'undefined') return;
  const sig = buildOrderStateSignature(order);
  knownServerOrderStates.set(order.id, sig);
  trimMapOldest(knownServerOrderStates, MAX_CACHED_ORDER_KEYS);
  markLocallyEmitted(`created:${order.id}:${sig}`);
  markLocallyEmitted(`updated:${order.id}:${sig}`);

  try {
    broadcastChannel?.postMessage({ eventName: 'service-order:created', order, meta });
  } catch {
    // ignore broadcast error
  }

  fetch('/api/service-orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ order, meta }),
  })
    .then(async (res) => {
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        order?: ServiceFinanceOrderRecord;
      } | null;
      if (data?.ok && data.order?.id && data.order.serviceId) {
        const nextSig = buildOrderStateSignature(data.order);
        knownServerOrderStates.set(data.order.id, nextSig);
        if (nextSig !== sig) {
          mergeHandler?.(data.order, meta, { isNewFromRemote: false });
        }
      }
    })
    .catch(() => {
      // non-fatal server sync
    });

  void mirrorCreateBookingToFirestore(order, meta);
}

export function patchServiceOrderOnServer(
  order: ServiceFinanceOrderRecord,
  meta?: Record<string, unknown>
): void {
  if (typeof window === 'undefined') return;
  const sig = buildOrderStateSignature(order);
  knownServerOrderStates.set(order.id, sig);
  markLocallyEmitted(`updated:${order.id}:${sig}`);

  try {
    broadcastChannel?.postMessage({ eventName: 'service-order:updated', order, meta });
  } catch {
    // ignore broadcast error
  }

  fetch(`/api/service-orders/${encodeURIComponent(order.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ order, meta }),
  }).catch(() => {
    // non-fatal server sync
  });

  void mirrorUpdateBookingToFirestore(order);
}

export function syncPartnerAccountToServer(account: {
  id: string;
  serviceId: string;
  name: string;
  phone?: string;
  mobile?: string;
  email?: string;
  photoUrl?: string;
  countryCode?: string;
  city?: string;
  address?: string;
  vehicleType?: string;
  vehicleLabel?: string;
  plateNumber?: string;
  currentLat?: number;
  currentLng?: number;
  vehicleDetails?: PartnerAccount['vehicleDetails'];
  registrationProfile?: PartnerAccount['registrationProfile'];
  approvalStatus?: string;
  isOnline?: boolean;
}): void {
  if (typeof window === 'undefined') return;
  const sid = (account.serviceId || 'homeservices').toLowerCase();
  const rp = account.registrationProfile;
  const city = account.city || rp?.city || rp?.driveDetails?.drivingCityArea || '';
  const area = rp?.area || account.address || '';
  const specialty =
    rp?.deliveryDetails?.vehicleType ||
    account.vehicleType ||
    (Array.isArray(rp?.homeServiceDetails?.skills) && rp.homeServiceDetails.skills.length > 0
      ? rp.homeServiceDetails.skills.join(', ')
      : '') ||
    rp?.taxiDetails?.carModel ||
    rp?.driveDetails?.vehicleType ||
    account.vehicleDetails?.vehicleType ||
    '';
  const extractedVeh = extractPartnerVehicleType(account);

  const validApprovalStatuses = new Set([
    'pending',
    'approved',
    'rejected',
    'cancelled',
    'blocked',
    'suspended',
    'more_docs_requested',
  ]);
  const rawStatus = String(account.approvalStatus || '').toLowerCase();
  const approvalNormalized = (
    validApprovalStatuses.has(rawStatus) ? rawStatus : 'pending'
  ) as PartnerApprovalStatus;

  const firestoreStatus: LiveFirestorePartner['approvalStatus'] =
    approvalNormalized === 'pending' ||
    approvalNormalized === 'rejected' ||
    approvalNormalized === 'suspended'
      ? approvalNormalized
      : approvalNormalized === 'approved'
        ? 'approved'
        : 'suspended';

  void upsertPartnerDirectoryToFirestore({
    partnerId: auth.currentUser?.uid || account.id,
    serviceId: sid,
    name: account.name,
    businessName: rp?.businessName || account.name,
    countryCode: account.countryCode || rp?.countryCode || 'AE',
    city,
    area,
    specialty,
    vehicleType: extractedVeh || undefined,
    isOnline: account.isOnline ?? approvalNormalized === 'approved',
    approvalStatus: firestoreStatus,
  });

  const plate =
    account.plateNumber ||
    rp?.deliveryDetails?.plateNumber ||
    rp?.taxiDetails?.plateNumber ||
    rp?.driveDetails?.plateNumber ||
    account.vehicleDetails?.vehicleNumberPlate ||
    '';
  const rawVehicleCandidate =
    rp?.deliveryDetails?.vehicleType ||
    account.vehicleType ||
    account.vehicleDetails?.vehicleType ||
    rp?.driveDetails?.vehicleType ||
    rp?.taxiDetails?.carModel ||
    (sid === 'taxi' ? 'taxi' : '');
  const vehicleType =
    sid === 'delivery'
      ? rawVehicleCandidate.trim()
      : normalizeCanonicalVehicleType(rawVehicleCandidate) ||
        (sid === 'taxi' ? 'taxi' : sid === 'drive' ? 'pickup1ton' : rawVehicleCandidate);

  fetch('/api/partners/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: account.id,
      serviceId: sid,
      name: account.name,
      phone: account.phone || account.mobile,
      email: account.email || rp?.email,
      photoUrl: account.photoUrl,
      countryCode: account.countryCode || rp?.countryCode || 'ae',
      vehicleType,
      vehicleLabel: account.vehicleLabel,
      plateNumber: plate,
      vehicleDetails: account.vehicleDetails,
      registrationProfile: account.registrationProfile,
      approvalStatus: approvalNormalized,
      isOnline: account.isOnline ?? approvalNormalized === 'approved',
      city,
      area,
      currentLat: account.currentLat ?? rp?.liveLocation?.lat ?? rp?.mapPin?.lat,
      currentLng: account.currentLng ?? rp?.liveLocation?.lng ?? rp?.mapPin?.lng,
    }),
  }).catch(() => {
    // non-fatal local server sync
  });
}

export async function patchPartnerApprovalOnServer(params: {
  partnerId: string;
  approvalStatus: PartnerApprovalStatus;
  rejectReason?: string;
  moreDocsRequestNote?: string;
  requestedDocs?: string[];
}): Promise<void> {
  if (typeof window === 'undefined' || !params.partnerId) return;
  try {
    await fetch(`/api/partners/${encodeURIComponent(params.partnerId)}/approval`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        approvalStatus: params.approvalStatus,
        rejectReason: params.rejectReason,
        rejectionReason: params.rejectReason,
        moreDocsRequestNote: params.moreDocsRequestNote,
        requestedDocs: params.requestedDocs,
      }),
    });
  } catch {
    // non-fatal server sync
  }
}

export async function syncCustomerAccountToServer(account: {
  id: string;
  name: string;
  mobile?: string;
  phone?: string;
  email?: string;
  photoUrl?: string;
  countryCode?: string;
  approvalStatus?: CustomerApprovalStatus;
  autoVerified?: boolean;
  otpVerified?: boolean;
  source?: string;
  rejectReason?: string;
  createdAt?: string;
}): Promise<Partial<CustomerAccount> | null> {
  if (typeof window === 'undefined' || !account.id) return null;
  try {
    const res = await fetch('/api/customers/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(account),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      customer?: Partial<CustomerAccount> & { id?: string; name?: string };
    } | null;
    if (data?.customer?.id && data.customer.name) {
      return upsertCustomerAccountFromServer({
        ...data.customer,
        id: data.customer.id,
        name: data.customer.name,
      });
    }
    return null;
  } catch {
    // non-fatal server sync
    return null;
  }
}

export async function patchCustomerApprovalOnServer(params: {
  customerId: string;
  approvalStatus: CustomerApprovalStatus;
  rejectionReason?: string;
}): Promise<void> {
  if (typeof window === 'undefined' || !params.customerId) return;
  try {
    await fetch(`/api/admin/users/${encodeURIComponent(params.customerId)}/approval`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        approvalStatus: params.approvalStatus,
        rejectionReason: params.rejectionReason,
      }),
    });
  } catch {
    // non-fatal server sync
  }
}

export async function deleteCustomerAccountOnServer(customerId: string): Promise<boolean> {
  if (typeof window === 'undefined' || !customerId) return false;
  knownServerCustomerIds.delete(customerId);
  try {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(customerId)}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deletePartnerAccountOnServer(partnerId: string): Promise<boolean> {
  if (typeof window === 'undefined' || !partnerId) return false;
  try {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(partnerId)}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function hydrateCustomersFromServer(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const res = await fetch('/api/customers');
    if (!res.ok) return;
    const data = (await res.json()) as {
      ok?: boolean;
      items?: Array<Partial<CustomerAccount> & { id: string; name: string }>;
    };
    if (Array.isArray(data.items)) {
      const activeSess = getAuthSession();
      const activeCustomerId =
        activeSess.activeRole === 'customer' ? activeSess.customer?.id : undefined;
      const wasKnownOnServer = Boolean(activeCustomerId && knownServerCustomerIds.has(activeCustomerId));
      const returnedIds = new Set<string>();

      const batchItems: Array<Partial<CustomerAccount> & { id: string; name: string }> = [];
      data.items.forEach((item) => {
        if (item.id && item.name) {
          knownServerCustomerIds.add(item.id);
          returnedIds.add(item.id);
          batchItems.push(item);
        }
      });
      if (batchItems.length > 0) {
        upsertCustomerAccountsBatchFromServer(batchItems);
      }

      if (activeCustomerId && wasKnownOnServer && !returnedIds.has(activeCustomerId)) {
        handleRemoteCustomerDeleted(activeCustomerId);
      }
    }
  } catch {
    // non-fatal hydration error
  }
}

export async function hydratePartnerRegistrationsFromServer(options?: {
  summary?: boolean;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const url = options?.summary
      ? '/api/partners/registrations?summary=1'
      : '/api/partners/registrations';
    const res = await fetch(url);
    if (!res.ok) return;
    const data = (await res.json()) as {
      ok?: boolean;
      items?: Array<Partial<PartnerAccount> & { id: string; serviceId?: string; name: string }>;
    };
    if (Array.isArray(data.items)) {
      const batchItems = data.items
        .filter((item) => Boolean(item.id && item.name && item.serviceId !== 'marketplace'))
        .map((item) => ({
          ...item,
          serviceId: item.serviceId || 'drive',
        }));
      if (batchItems.length > 0) {
        upsertPartnerAccountsBatchFromServer(batchItems);
      }
    }
  } catch {
    // non-fatal hydration error
  }
}
