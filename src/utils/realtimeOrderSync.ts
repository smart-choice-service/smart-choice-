import { useEffect, useState } from 'react';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  acceptOrderWithFirestoreTransaction,
  auth,
  createOrSyncOrderPaymentInFirestore,
  db,
  emitFirestoreWriteCleared,
  ensureFirebaseSessionForWrites,
  fetchFirestoreOrdersForAdmin,
  fetchFirestorePartnersForAdmin,
  fetchFirestoreUsersForAdmin,
  type FirestoreCloudOrderDoc,
  type FirestorePartnerDoc,
  type FirestoreUserProfileDoc,
  handleFirestoreError,
  normalizePaymentMethodForFirestore,
  OperationType,
  passOrderInFirestore,
  saveOrderOrRequestToFirestore,
  subscribeFirebaseAuthState,
  subscribeFirestoreOrdersForAdmin,
  subscribeFirestorePartnersForAdmin,
  subscribeFirestoreUsersForAdmin,
  syncAuthenticatedUserDoc,
  updateOrderStatusInFirestore,
} from '../firebase';
import {
  clearAuthSession,
  getAuthSession,
  getPartnerAccounts,
  handleRemotePartnerDeleted,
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
import { findCountryByCode } from '../data/countriesData';
import { removeCustomerAccountById } from './adminServicesStore';
import { notifyServerHighPriorityOrderPush } from './webPushClient';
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
import {
  type AdminProviderRecord,
  type BalanceVisibilityControl,
  buildProviderRecordFromPartnerAccount,
  setBalanceVisibilityControl,
  updateSuperAdminState,
} from './adminPanelStore';
import {
  applyServerSettlement48hPayload,
  hydrateSettlement48hFromServer,
} from './partnerSettlement48h';
import { hydratePaymentProofsFromServer } from './paymentProofStore';
import {
  type AppServiceId,
  getLiveTrackingStepLabel,
  isSpaServiceId,
  type PartnerWithdrawalRequest,
  type ServiceFinanceOrderRecord,
} from './serviceFinanceTypes';
import {
  mergeFirestoreCustomerWithdraws,
  type SuperAppCustomerWithdrawRecord,
} from './customerWalletLedger';
import {
  mergeFirestoreTaxiReferralWithdrawals,
  type TaxiReferralWithdrawMethod,
  type TaxiReferralWithdrawStatus,
  type TaxiReferralWithdrawalRequest,
} from './taxiAdminStore';
import { subscribeSseEvents, subscribeSseReconnect } from './sharedSseClient';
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
  whatsappNumber?: string;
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
let sseReconnectUnsub: (() => void) | null = null;
let authStateUnsub: (() => void) | null = null;
let visibilityHandler: (() => void) | null = null;
let onlineHandler: (() => void) | null = null;
let focusHandler: (() => void) | null = null;
let syncPollTimer: number | null = null;
let ordersPollInFlight = false;
let lastVisibilitySyncAt = 0;
const remoteFinanceCallbacks: {
  mergeOrder: MergeHandler | null;
  mergeWithdrawal: ((remote: PartnerWithdrawalRequest) => void) | null;
  runBatched: ((fn: () => void) => void) | null;
} = {
  mergeOrder: null,
  mergeWithdrawal: null,
  runBatched: null,
};
const listeners = new Set<IncomingListener>();
const partnerDirectoryListeners = new Set<PartnersListener>();
const recentlyEmittedIds = new Map<string, number>();
const knownServerOrderStates = new Map<string, string>();
const partnerAlertedOrderKeys = new Set<string>();
const knownServerCustomerIds = new Set<string>();
let liveFirestorePartners: LiveFirestorePartner[] = [];
let hasAttemptedInitialPartnerUpsert = false;
let lastSyncedAuthUid = '';
const lastPartnerDirectorySyncMap = new Map<string, { sig: string; at: number }>();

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

const ACCEPTED_ORDERS_STORAGE_KEY = 'sc_partner_accepted_orders_v1';
const PASSED_ORDERS_STORAGE_KEY = 'sc_partner_passed_orders_v1';

function readLocalOrderIdList(storageKey: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export const acceptedOrderIds = new Set<string>(
  readLocalOrderIdList(ACCEPTED_ORDERS_STORAGE_KEY)
);

function persistAcceptedOrderIds(): void {
  if (typeof window === 'undefined') return;
  try {
    trimSetOldest(acceptedOrderIds, MAX_CACHED_ORDER_KEYS);
    window.localStorage.setItem(
      ACCEPTED_ORDERS_STORAGE_KEY,
      JSON.stringify(Array.from(acceptedOrderIds))
    );
  } catch {
    // ignore storage quota errors
  }
}

const snoozedAlertUntilMap = new Map<string, number>();

export function markOrderAcceptedLocally(orderId?: string | null): void {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return;
  acceptedOrderIds.add(cleanId);
  snoozedAlertUntilMap.delete(cleanId);
  persistAcceptedOrderIds();
}

export function clearOrderAcceptedLocally(orderId?: string | null): void {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return;
  if (acceptedOrderIds.delete(cleanId)) {
    persistAcceptedOrderIds();
  }
}

export function isOrderAcceptedLocally(orderId?: string | null): boolean {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return false;
  return acceptedOrderIds.has(cleanId);
}

function readPassedOrdersStore(): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PASSED_ORDERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        out[k] = v.map((id) => String(id || '').trim()).filter(Boolean);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writePassedOrdersStore(map: Record<string, string[]>): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed: Record<string, string[]> = {};
    for (const [k, list] of Object.entries(map)) {
      trimmed[k] = Array.from(new Set(list)).slice(-300);
    }
    window.localStorage.setItem(PASSED_ORDERS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

function getPartnerPassedScopes(partnerAliases?: Array<string | null | undefined>): string[] {
  const scopes = new Set<string>();
  const uid = auth.currentUser?.uid;
  if (uid) scopes.add(uid);
  if (Array.isArray(partnerAliases)) {
    for (const a of partnerAliases) {
      const clean = String(a || '').trim();
      if (clean) scopes.add(clean);
    }
  }
  if (scopes.size === 0) {
    scopes.add('default_partner');
  }
  return Array.from(scopes);
}

export function markOrderPassedLocally(
  orderId?: string | null,
  partnerAliases?: Array<string | null | undefined>
): void {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return;
  const store = readPassedOrdersStore();
  const scopes = getPartnerPassedScopes(partnerAliases);
  for (const scope of scopes) {
    const existing = store[scope] || [];
    if (!existing.includes(cleanId)) {
      store[scope] = [...existing, cleanId];
    }
  }
  writePassedOrdersStore(store);
}

export function isOrderPassedLocally(
  orderId?: string | null,
  partnerAliases?: Array<string | null | undefined>
): boolean {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return false;
  const store = readPassedOrdersStore();
  const scopes = getPartnerPassedScopes(partnerAliases);
  return scopes.some((scope) => Array.isArray(store[scope]) && store[scope].includes(cleanId));
}

export function snoozeOrderAlertFor60s(orderId?: string | null): void {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return;
  snoozedAlertUntilMap.set(cleanId, Date.now() + 60_000);
  trimMapOldest(snoozedAlertUntilMap, MAX_CACHED_ORDER_KEYS);
}

export function isOrderAlertSnoozed(orderId?: string | null): boolean {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return false;
  const until = snoozedAlertUntilMap.get(cleanId);
  if (!until) return false;
  if (Date.now() < until) return true;
  snoozedAlertUntilMap.delete(cleanId);
  return false;
}

export function clearOrderAlertSnooze(orderId?: string | null): void {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return;
  snoozedAlertUntilMap.delete(cleanId);
}

export { acceptOrderWithFirestoreTransaction, passOrderInFirestore };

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
  const lower = clean.toLowerCase();
  if (lower === 'ahmed123456789' || lower === 'open-dispatch') return true;
  if (/\s/.test(clean) || clean.includes('@') || /^\+?\d[\d\s\-()]{5,}$/.test(clean)) {
    return true;
  }
  if (/^drv\d+$/i.test(clean)) return true;
  return PLACEHOLDER_PARTNER_ID_PREFIXES.some((prefix) => lower.startsWith(prefix));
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
  for (const fp of liveFirestorePartners) {
    if (aliases.has(fp.id) || aliases.has(fp.partnerUid)) {
      addId(fp.id);
      addId(fp.partnerUid);
    }
  }
  if (typeof window !== 'undefined' && aliases.size > 0) {
    try {
      const accounts = getPartnerAccounts();
      const matched = accounts.filter((acc) => {
        if (aliases.has(acc.id)) return true;
        if (acc.partnerUid && aliases.has(acc.partnerUid)) return true;
        if (Array.isArray(acc.aliases) && acc.aliases.some((a) => aliases.has(String(a || '').trim()))) {
          return true;
        }
        return false;
      });
      for (const m of matched) {
        addId(m.id);
        addId(m.partnerUid);
        if (Array.isArray(m.aliases)) {
          m.aliases.forEach((a) => addId(a));
        }
      }
      const phoneKeys = new Set(
        matched
          .map((m) => String(m.mobileKey || m.mobile || '').replace(/\D/g, '').slice(-8))
          .filter((d) => d.length >= 7)
      );
      const emails = new Set(matched.map((m) => (m.email || '').trim().toLowerCase()).filter(Boolean));
      for (const acc of accounts) {
        const accLast8 = String(acc.mobileKey || acc.mobile || '').replace(/\D/g, '').slice(-8);
        const accEmail = (acc.email || '').trim().toLowerCase();
        if (
          aliases.has(acc.id) ||
          (acc.partnerUid && aliases.has(acc.partnerUid)) ||
          (Array.isArray(acc.aliases) && acc.aliases.some((a) => aliases.has(String(a || '').trim()))) ||
          (accLast8.length >= 7 && phoneKeys.has(accLast8)) ||
          (accEmail && emails.has(accEmail))
        ) {
          addId(acc.id);
          addId(acc.partnerUid);
          if (Array.isArray(acc.aliases)) {
            acc.aliases.forEach((a) => addId(a));
          }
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
    if (
      ord.bookingStatus === 'accepted' ||
      ord.bookingStatus === 'in_progress' ||
      ord.bookingStatus === 'cancelled' ||
      ord.bookingStatus === 'completed'
    ) {
      return false;
    }
    if (ord.flowStageIndex !== 0) return false;
    if (isOrderAcceptedLocally(ord.id)) return false;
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
      phone: ord.customerPhone,
      city: ord.orderCity,
      address: ord.customerAddress,
    });
    // Strictly block cross-country orders when both countries are known and different.
    // Only allow unknown/blank country orders to reach same-service partners instead of dropping them.
    if (ordIso && !isSameCountry(ordIso, effectivePartnerIso)) return false;
  }

  const aliasSet = buildPartnerIdAliasSet(options.partnerId, options.partnerAliases);
  const aliasList = Array.from(aliasSet);
  const isStillPending =
    ord.bookingStatus === 'pending' && ord.flowStageIndex === 0;
  if (
    isStillPending &&
    isOrderPassedLocally(ord.id, aliasList)
  ) {
    return false;
  }
  if (
    Array.isArray(ord.rejectedPartnerIds) &&
    ord.rejectedPartnerIds.some((rid) => aliasSet.has(String(rid).trim()))
  ) {
    return false;
  }
  const passedByArr = (ord as { passedBy?: unknown }).passedBy;
  if (
    Array.isArray(passedByArr) &&
    passedByArr.some((rid) => aliasSet.has(String(rid).trim()))
  ) {
    return false;
  }

  const acceptedBy = typeof ord.acceptedBy === 'string' ? ord.acceptedBy.trim() : '';
  if (acceptedBy && !aliasSet.has(acceptedBy)) {
    return false;
  }

  const ordPid = String(ord.providerId || ord.partnerId || '').trim();
  if (ordPid.toLowerCase() === 'ahmed123456789') return false;
  const ordPartnerAliases = Array.isArray(ord.partnerAliases)
    ? ord.partnerAliases.map((a) => String(a || '').trim()).filter(Boolean)
    : [];
  const ordMatchesAlias =
    (ordPid && aliasSet.has(ordPid)) ||
    ordPartnerAliases.some((a) => aliasSet.has(a));
  const targetIsLiveRegisteredPartner = Boolean(
    ordPid &&
      !isPlaceholderOrOpenPartnerId(ordPid) &&
      liveFirestorePartners.some(
        (fp) =>
          (fp.id === ordPid || fp.partnerUid === ordPid) &&
          fp.approvalStatus === 'approved' &&
          fp.isOnline !== false
      )
  );
  const hasExplicitSeller = Boolean(ord.sellerCustomerId);
  const isAssignedToPlaceholderOrEmpty = !ordPid || isPlaceholderOrOpenPartnerId(ordPid);
  const isOpenBroadcastPendingService =
    isStillPending &&
    !acceptedBy &&
    !hasExplicitSeller &&
    ((effectiveOrdSvc === 'taxi' ||
      effectiveOrdSvc === 'drive' ||
      effectiveOrdSvc === 'spa' ||
      effectiveOrdSvc === 'homeservices' ||
      effectiveOrdSvc === 'delivery')
      ? isAssignedToPlaceholderOrEmpty
      : (effectiveOrdSvc === 'eats' ||
          effectiveOrdSvc === 'mart' ||
          effectiveOrdSvc === 'marketplace') &&
        (isAssignedToPlaceholderOrEmpty || !targetIsLiveRegisteredPartner));
  const explicitlyAssignedToMe =
    Boolean(ordPid && !isPlaceholderOrOpenPartnerId(ordPid)) && ordMatchesAlias;

  if (
    !isOpenBroadcastPendingService &&
    ordPid &&
    !isPlaceholderOrOpenPartnerId(ordPid) &&
    !ordMatchesAlias
  ) {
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

  if (!explicitlyAssignedToMe && effectiveOrdSvc === 'homeservices') {
    const partnerSkillsSource = [
      ...(Array.isArray(options.partnerSkills) ? options.partnerSkills : []),
      ...(options.partnerSpecialty ? [options.partnerSpecialty] : []),
    ]
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    const hasGenericHomeSkill = partnerSkillsSource.some((s) =>
      /^(all|general|maintenance|technician|home\s*service|services?|handyman|any)$/i.test(s)
    );
    if (
      partnerSkillsSource.length > 0 &&
      !hasGenericHomeSkill &&
      !homeServiceSkillsMatch(partnerSkillsSource, `${ord.category || ''} ${ord.summary || ''}`.trim())
    ) {
      return false;
    }
  }

  const isPending =
    ord.flowStageIndex === 0 &&
    ord.bookingStatus !== 'cancelled' &&
    ord.bookingStatus !== 'completed';
  if (isPending && !explicitlyAssignedToMe) {
    const maxKm = getServiceRadiusKm(ord.rawServiceId || ord.serviceId);
    const routeOnlyService =
      effectiveOrdSvc === 'taxi' ||
      effectiveOrdSvc === 'drive' ||
      effectiveOrdSvc === 'delivery';
    const withinKm = isOrderWithinKmRange({
      maxRadiusKm: maxKm,
      orderCountryCode: ord.countryCode || ord.orderCountry || effectivePartnerIso,
      orderCity: ord.orderCity,
      orderAddress: ord.customerAddress,
      orderLat: ord.customerLat,
      orderLng: ord.customerLng,
      hasExplicitLocation: ord.hasExplicitLocation,
      orderDistanceKm: routeOnlyService ? undefined : ord.distanceKm,
      partnerLat: options.partnerCoords?.lat,
      partnerLng: options.partnerCoords?.lng,
      partnerCity: options.partnerCity || options.partnerCoords?.city,
      partnerArea: options.partnerCoords?.area,
    });
    if (!withinKm.allowed) return false;
  }

  return true;
}

export function isPendingOrderExpired(
  ord: {
    bookingStatus?: string;
    status?: string;
    flowStageIndex?: number;
    flowStageLabel?: string;
    serviceId?: string;
    rawServiceId?: string;
    acceptDeadlineIso?: string;
    lastDispatchedAtIso?: string;
    lastDispatchedAt?: string;
    createdAtIso?: string;
  },
  nowMs: number = Date.now()
): boolean {
  const statusStr = String(ord.bookingStatus || ord.status || '').trim().toLowerCase();
  const stageStr = String(ord.flowStageLabel || '').trim().toLowerCase();
  if (statusStr === 'expired' || stageStr === 'expired') return true;
  if (statusStr && statusStr !== 'pending') return false;
  if (typeof ord.flowStageIndex === 'number' && ord.flowStageIndex > 0) return false;

  const svc = normalizePartnerServiceKey(ord.rawServiceId || ord.serviceId || '');
  const isTimedQueueService =
    svc === 'homeservices' || svc === 'taxi' || svc === 'drive' || svc === 'spa';

  const deadlineMs = ord.acceptDeadlineIso ? Date.parse(ord.acceptDeadlineIso) : NaN;
  const dispatchMs = Date.parse(
    String(ord.lastDispatchedAtIso || ord.lastDispatchedAt || ord.createdAtIso || '')
  );

  if (isTimedQueueService) {
    // Keep orders available for their full >= 60s alert window (+ 5s grace), then expire them from queue.
    if (Number.isFinite(deadlineMs) && nowMs > deadlineMs + 5_000) {
      return true;
    }
    if (!Number.isFinite(deadlineMs) && Number.isFinite(dispatchMs) && nowMs - dispatchMs > 90_000) {
      return true;
    }
    return false;
  }

  // Eats / Mart / Marketplace / Custom Services: allow generous response window, expire ancient stale rows (> 30 mins)
  if (Number.isFinite(deadlineMs) && nowMs > deadlineMs + 30 * 60 * 1000) {
    return true;
  }
  if (!Number.isFinite(deadlineMs) && Number.isFinite(dispatchMs) && nowMs - dispatchMs > 30 * 60 * 1000) {
    return true;
  }
  return false;
}

export function isOrderAlertFresh(
  ord: {
    bookingStatus?: string;
    status?: string;
    flowStageIndex?: number;
    flowStageLabel?: string;
    serviceId?: string;
    rawServiceId?: string;
    acceptDeadlineIso?: string;
    lastDispatchedAtIso?: string;
    lastDispatchedAt?: string;
    createdAtIso?: string;
  },
  nowMs: number = Date.now()
): boolean {
  if (isPendingOrderExpired(ord, nowMs)) return false;
  const svc = normalizePartnerServiceKey(ord.rawServiceId || ord.serviceId || '');
  const isTimedQueueService =
    svc === 'homeservices' || svc === 'taxi' || svc === 'drive' || svc === 'spa';
  const deadlineMs = ord.acceptDeadlineIso ? Date.parse(ord.acceptDeadlineIso) : NaN;
  if (isTimedQueueService && Number.isFinite(deadlineMs) && nowMs > deadlineMs) {
    return false;
  }
  const refMs = Date.parse(
    String(ord.lastDispatchedAtIso || ord.lastDispatchedAt || ord.createdAtIso || '')
  );
  if (Number.isFinite(refMs) && nowMs - refMs > 2 * 60 * 1000) {
    return false;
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
            (effectivePartnerId &&
              (a.id === effectivePartnerId ||
                a.partnerUid === effectivePartnerId ||
                a.aliases?.includes(effectivePartnerId))) ||
            (sessionPartner?.id &&
              (a.id === sessionPartner.id ||
                a.partnerUid === sessionPartner.id ||
                a.aliases?.includes(sessionPartner.id)))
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
    if (isOrderAcceptedLocally(ord.id)) continue;
    if (isOrderAlertSnoozed(ord.id)) continue;
    if (isPendingOrderExpired(ord, nowMs) || !isOrderAlertFresh(ord, nowMs)) continue;
    if (
      !doesPendingOrderMatchPartner(ord, {
        serviceIds,
        partnerCountryCode: effectivePartnerIso,
        partnerId: effectivePartnerId,
        partnerAliases: [
          sessionPartner?.id,
          activeUid,
          matchedAccount?.partnerUid,
          ...(matchedAccount?.aliases || []),
        ],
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
    return ord;
  }
  return null;
}

function buildOrderStateSignature(order: ServiceFinanceOrderRecord): string {
  const rejectedKey = Array.isArray(order.rejectedPartnerIds) ? order.rejectedPartnerIds.join(',') : '';
  return `${order.flowStageIndex}:${order.flowStageLabel || ''}:${order.bookingStatus || ''}:${order.providerId || ''}:${order.partnerId || ''}:${order.partnerName || ''}:${rejectedKey}:${order.acceptDeadlineIso || ''}:${order.lastDispatchedAtIso || ''}:${order.acceptedAt || ''}:${order.cancelledAt || ''}:${order.collectedPaymentType || ''}:${order.paymentClearStatus || ''}:${order.collectedByPartnerName || ''}:${order.paymentCollectedAtIso || ''}:${order.paymentMethod || ''}:${order.commissionPct ?? ''}:${order.payoutStatus || ''}:${order.customerRating ?? ''}:${order.customerReview || ''}:${order.ratedAtIso || ''}:${order.companyCommissionPaid ? '1' : '0'}:${order.companyCommissionPaidAt || ''}:${order.assignedRiderId || ''}:${order.assignedRiderName || ''}:${order.assignedRiderMobile || ''}:${order.assignedRiderVehicleType || ''}:${order.assignedRiderPlateNumber || ''}:${order.deliveryDispatchStatus || ''}`;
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
  remoteFinanceCallbacks.mergeOrder = handler;
}

export function registerRemoteFinanceHandlers(handlers: {
  mergeOrder?: MergeHandler;
  mergeWithdrawal?: (remote: PartnerWithdrawalRequest) => void;
  runBatched?: (fn: () => void) => void;
}): void {
  if (handlers.mergeOrder) remoteFinanceCallbacks.mergeOrder = handlers.mergeOrder;
  if (handlers.mergeWithdrawal) remoteFinanceCallbacks.mergeWithdrawal = handlers.mergeWithdrawal;
  if (handlers.runBatched) remoteFinanceCallbacks.runBatched = handlers.runBatched;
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
    const evOrd = event.order;
    const isPendingEvent =
      evOrd?.bookingStatus === 'pending' && (evOrd?.flowStageIndex ?? 0) === 0;
    if (isPendingEvent) {
      if (isPendingOrderExpired(evOrd) || !isOrderAlertFresh(evOrd)) {
        return;
      }
      if (isOrderAcceptedLocally(evOrd.id) || isOrderAlertSnoozed(evOrd.id)) {
        return;
      }
      const aliasArr = Array.from(
        buildPartnerIdAliasSet(options?.partnerId, [auth.currentUser?.uid])
      );
      if (isOrderPassedLocally(evOrd.id, aliasArr)) {
        return;
      }
      if (
        Array.isArray(evOrd.rejectedPartnerIds) &&
        evOrd.rejectedPartnerIds.some((rid) => aliasArr.includes(String(rid).trim()))
      ) {
        return;
      }
    }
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
      const routeOnlyService =
        effectiveOrdSvc === 'taxi' ||
        effectiveOrdSvc === 'drive' ||
        effectiveOrdSvc === 'delivery';
      const withinKm = isOrderWithinKmRange({
        maxRadiusKm: maxKm,
        orderCountryCode: event.order?.countryCode || event.order?.orderCountry || options?.partnerCountryCode,
        orderCity: event.order?.orderCity,
        orderAddress: event.order?.customerAddress,
        orderLat: event.order?.customerLat,
        orderLng: event.order?.customerLng,
        orderDistanceKm: routeOnlyService ? undefined : event.order?.distanceKm,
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

  remoteFinanceCallbacks.mergeOrder?.(order, meta, { isNewFromRemote: type === 'created' });
  if (typeof window !== 'undefined' && (type === 'created' || type === 'updated')) {
    window.dispatchEvent(new CustomEvent('sc-bookings-synced'));
  }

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
  return Boolean(auth.currentUser?.uid);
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
  nearestPartnerKm?: number;
  distanceKm?: number;
  maxRadiusKm?: number;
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
      maxRadiusKm: getServiceRadiusKm(params.serviceId || sid),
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
      nearestPartnerKm: matched.nearestPartnerKm,
      distanceKm: matched.distanceKm,
      maxRadiusKm: matched.maxRadiusKm ?? maxRadiusKm,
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
    nearestPartnerKm: matched.nearestPartnerKm ?? matched.distanceKm,
    distanceKm: matched.distanceKm,
    maxRadiusKm: matched.maxRadiusKm ?? maxRadiusKm,
  };
}

export type FirestoreLiveListenerStatus =
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'offline';

let firestoreUnsubs: Unsubscribe[] = [];
let activeFirestoreUid: string | null = null;
let activeFirestorePartnerMode = false;
let activeFirestorePartnerIdsKey = '';
let firestoreLiveStatus: FirestoreLiveListenerStatus = 'disconnected';
let firestoreReconnectTimer: number | null = null;
let firestoreReconnectAttempt = 0;
let firestoreNetworkEventsBound = false;
const firestoreLiveStatusListeners = new Set<(status: FirestoreLiveListenerStatus) => void>();

function notifyFirestoreLiveStatus(next: FirestoreLiveListenerStatus) {
  if (firestoreLiveStatus === next) return;
  firestoreLiveStatus = next;
  for (const fn of firestoreLiveStatusListeners) {
    try {
      fn(next);
    } catch {
      // isolate listener error
    }
  }
}

export function getFirestoreLiveStatus(): FirestoreLiveListenerStatus {
  return firestoreLiveStatus;
}

export function subscribeFirestoreLiveStatus(
  listener: (status: FirestoreLiveListenerStatus) => void
): () => void {
  firestoreLiveStatusListeners.add(listener);
  listener(firestoreLiveStatus);
  return () => {
    firestoreLiveStatusListeners.delete(listener);
  };
}

export function useFirestoreLiveStatus(isOnline = true): FirestoreLiveListenerStatus {
  const [status, setStatus] = useState<FirestoreLiveListenerStatus>(() =>
    isOnline ? firestoreLiveStatus : 'offline'
  );

  useEffect(() => {
    if (!isOnline) {
      setStatus('offline');
      return;
    }
    setStatus(firestoreLiveStatus);
    return subscribeFirestoreLiveStatus((next) => {
      setStatus(next);
    });
  }, [isOnline]);

  return isOnline ? status : 'offline';
}

function clearFirestoreReconnectTimer() {
  if (firestoreReconnectTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(firestoreReconnectTimer);
    firestoreReconnectTimer = null;
  }
}

function sanitizeFirestoreBookingId(rawId: string): string {
  const cleaned = String(rawId || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .slice(0, 128);
  return cleaned || `SC-${Date.now()}`;
}

function normalizeBookingServiceId(raw?: string): string {
  const s = (raw || 'homeservices').toLowerCase().trim();
  if (VALID_BOOKING_SERVICE_IDS.has(s)) return s;
  if (s === 'home_services' || s === 'home-services' || s === 'home' || s === 'homeservice') {
    return 'homeservices';
  }
  if (s === 'smartdrive' || s === 'smart_drive' || s === 'smart-drive') {
    return 'drive';
  }
  if (s === 'food' || s === 'smarteats' || s === 'smart_eats') {
    return 'eats';
  }
  if (s === 'grocery' || s === 'smartmart') {
    return 'mart';
  }
  if (s === 'salon' || s === 'spacenter' || s === 'spa_center') {
    return 'spa';
  }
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
  const rawProviderId = typeof data.providerId === 'string' ? data.providerId.trim() : '';
  const rawPartnerId = typeof data.partnerId === 'string' ? data.partnerId.trim() : '';
  if (
    rawProviderId.toLowerCase() === 'ahmed123456789' ||
    rawPartnerId.toLowerCase() === 'ahmed123456789'
  ) {
    return null;
  }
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
    partnerId:
      (typeof data.providerId === 'string' && !isPlaceholderOrOpenPartnerId(data.providerId)
        ? data.providerId.trim()
        : typeof data.partnerId === 'string' && !isPlaceholderOrOpenPartnerId(data.partnerId)
          ? data.partnerId.trim()
          : ''),
    partnerName:
      (typeof data.providerName === 'string' && data.providerName
        ? data.providerName
        : typeof data.partnerName === 'string'
          ? data.partnerName
          : ''),
    ...(typeof data.providerId === 'string' && !isPlaceholderOrOpenPartnerId(data.providerId)
      ? { providerId: data.providerId.trim() }
      : {}),
    ...(typeof data.providerName === 'string' && data.providerName
      ? { providerName: data.providerName }
      : {}),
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
      isSpaServiceId(rawSid || normalizedServiceId) ||
      (rawSid || normalizedServiceId).toLowerCase() === 'homeservices'
        ? bookingStatus === 'cancelled'
          ? 'Cancelled'
          : getLiveTrackingStepLabel(
              rawSid || normalizedServiceId,
              flowStageIndex,
              typeof data.flowStageLabel === 'string' ? data.flowStageLabel : 'Order Placed'
            )
        : typeof data.flowStageLabel === 'string' && data.flowStageLabel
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
    ...(() => {
      const passed = Array.isArray(data.passedBy)
        ? data.passedBy.map((x) => String(x || '').trim()).filter(Boolean)
        : [];
      const rejected = Array.isArray(data.rejectedPartnerIds)
        ? data.rejectedPartnerIds.map((x) => String(x || '').trim()).filter(Boolean)
        : [];
      const combined = Array.from(new Set([...rejected, ...passed]));
      return combined.length > 0 ? { rejectedPartnerIds: combined } : {};
    })(),
    ...(typeof data.acceptedBy === 'string' && data.acceptedBy.trim()
      ? { acceptedBy: data.acceptedBy.trim() }
      : {}),
    ...(typeof data.cancelledBy === 'string'
      ? { cancelledBy: data.cancelledBy as ServiceFinanceOrderRecord['cancelledBy'] }
      : {}),
    ...(typeof data.cancelReason === 'string' ? { cancelReason: data.cancelReason } : {}),
  };
}

function mapFirestoreCloudOrderDocToServiceOrder(
  docId: string,
  data: Record<string, unknown>
): ServiceFinanceOrderRecord | null {
  if (data.orderType === 'withdrawal') return null;
  const rawProv = typeof data.providerId === 'string' ? data.providerId.trim() : '';
  const rawPart = typeof data.partnerId === 'string' ? data.partnerId.trim() : '';
  if (rawProv.toLowerCase() === 'ahmed123456789' || rawPart.toLowerCase() === 'ahmed123456789') {
    return null;
  }
  const orderId = typeof data.orderId === 'string' && data.orderId ? data.orderId : docId;
  if (!orderId) return null;

  const rawServiceField =
    typeof data.rawServiceId === 'string' && data.rawServiceId
      ? data.rawServiceId
      : typeof data.serviceId === 'string' && data.serviceId
        ? data.serviceId
        : typeof data.serviceName === 'string'
          ? data.serviceName.toLowerCase()
          : 'homeservices';
  const validSvc = normalizeBookingServiceId(
    typeof data.serviceId === 'string' ? data.serviceId : rawServiceField
  );
  const financeSvc: AppServiceId =
    validSvc === 'eats' ||
    validSvc === 'mart' ||
    validSvc === 'marketplace' ||
    validSvc === 'homeservices' ||
    validSvc === 'spa'
      ? validSvc
      : 'drive';

  const mappedStatus = mapCloudOrderStatusToBookingStatus(
    typeof data.status === 'string' ? data.status : 'pending'
  );
  const amount =
    typeof data.amount === 'number' && Number.isFinite(data.amount)
      ? data.amount
      : Number(data.amount || 0);
  const commPct =
    typeof data.commissionPct === 'number' && Number.isFinite(data.commissionPct)
      ? data.commissionPct
      : 10;
  const eatsCommissionAmount = Math.round(((amount * commPct) / 100) * 100) / 100;
  const partnerEarningAmount = Math.round(Math.max(0, amount - eatsCommissionAmount) * 100) / 100;
  const payMethod = (
    typeof data.paymentMethod === 'string' && data.paymentMethod ? data.paymentMethod : 'Card'
  ) as ServiceFinanceOrderRecord['paymentMethod'];
  const collectedPaymentType =
    data.collectedPaymentType === 'CASH' ||
    data.collectedPaymentType === 'CARD' ||
    data.collectedPaymentType === 'ONLINE'
      ? data.collectedPaymentType
      : /cash|cod/i.test(payMethod)
        ? 'CASH'
        : /card|apple pay/i.test(payMethod)
          ? 'CARD'
          : 'ONLINE';
  const isCash = collectedPaymentType === 'CASH';
  const createdAtIso =
    typeof data.createdAtIso === 'string' && data.createdAtIso
      ? data.createdAtIso
      : extractIsoTimestamp(data.createdAt);

  return {
    id: orderId,
    serviceId: financeSvc,
    rawServiceId: rawServiceField || validSvc,
    customerName:
      typeof data.userName === 'string' && data.userName ? data.userName : 'Customer',
    customerPhone:
      typeof data.userMobile === 'string' && data.userMobile ? data.userMobile : '—',
    customerAddress:
      typeof data.customerAddress === 'string' && data.customerAddress
        ? data.customerAddress
        : typeof data.orderCity === 'string' && data.orderCity
          ? data.orderCity
          : 'City Location',
    partnerId:
      typeof data.providerId === 'string' && !isPlaceholderOrOpenPartnerId(data.providerId)
        ? data.providerId.trim()
        : typeof data.partnerId === 'string' && !isPlaceholderOrOpenPartnerId(data.partnerId)
          ? data.partnerId.trim()
          : typeof data.partnerUid === 'string' && !isPlaceholderOrOpenPartnerId(data.partnerUid)
            ? data.partnerUid.trim()
            : '',
    partnerName:
      typeof data.providerName === 'string' && data.providerName
        ? data.providerName
        : typeof data.partnerName === 'string' && data.partnerName
          ? data.partnerName
          : `${validSvc.toUpperCase()} Partner`,
    ...(typeof data.providerId === 'string' && !isPlaceholderOrOpenPartnerId(data.providerId)
      ? { providerId: data.providerId.trim() }
      : {}),
    ...(typeof data.providerName === 'string' && data.providerName
      ? { providerName: data.providerName }
      : {}),
    summary:
      typeof data.summary === 'string' && data.summary
        ? data.summary
        : typeof data.serviceName === 'string' && data.serviceName
          ? data.serviceName
          : `${validSvc.toUpperCase()} Order`,
    amount,
    paymentMethod: payMethod,
    collectedPaymentType,
    paymentClearStatus:
      data.paymentClearStatus === 'Clear' ||
      data.paymentClearStatus === 'Refunded' ||
      data.paymentClearStatus === 'Pending'
        ? data.paymentClearStatus
        : 'Pending',
    advancePaidAmount: isCash ? 0 : amount,
    remainingDueAmount: isCash && mappedStatus !== 'completed' ? amount : 0,
    platformCollectedByEats: !isCash,
    collectionMode: isCash ? 'cash_in_hand' : 'online_to_eats',
    commissionPct: commPct,
    eatsCommissionAmount,
    partnerEarningAmount,
    flowStageIndex:
      typeof data.flowStageIndex === 'number' && Number.isFinite(data.flowStageIndex)
        ? data.flowStageIndex
        : mappedStatus === 'completed'
          ? 5
          : mappedStatus === 'cancelled'
            ? 0
            : mappedStatus === 'in_progress'
              ? isSpaServiceId(rawServiceField || validSvc)
                ? 4
                : 2
              : mappedStatus === 'accepted'
                ? 1
                : 0,
    flowStageLabel: (() => {
      const svcForStage = rawServiceField || validSvc;
      const idx =
        typeof data.flowStageIndex === 'number' && Number.isFinite(data.flowStageIndex)
          ? data.flowStageIndex
          : mappedStatus === 'completed'
            ? 5
            : mappedStatus === 'cancelled'
              ? 0
              : mappedStatus === 'in_progress'
                ? isSpaServiceId(svcForStage)
                  ? 4
                  : 2
                : mappedStatus === 'accepted'
                  ? 1
                  : 0;
      if (isSpaServiceId(svcForStage)) {
        return mappedStatus === 'cancelled'
          ? 'Cancelled'
          : getLiveTrackingStepLabel(
              svcForStage,
              idx,
              typeof data.flowStageLabel === 'string' ? data.flowStageLabel : 'Order Placed'
            );
      }
      return typeof data.flowStageLabel === 'string' && data.flowStageLabel
        ? data.flowStageLabel
        : mappedStatus === 'completed'
          ? 'Completed'
          : mappedStatus === 'cancelled'
            ? 'Cancelled'
            : mappedStatus === 'accepted'
              ? 'Accepted'
              : 'Order Placed';
    })(),
    bookingStatus: mappedStatus,
    payoutStatus:
      (typeof data.payoutStatus === 'string' && data.payoutStatus
        ? (data.payoutStatus as ServiceFinanceOrderRecord['payoutStatus'])
        : undefined) ||
      (mappedStatus === 'completed'
        ? 'Paid to Bank'
        : mappedStatus === 'accepted' || mappedStatus === 'in_progress'
          ? 'In Partner Wallet'
          : 'Pending Escrow'),
    countryCode:
      inferCountryIso({
        countryCode: typeof data.countryCode === 'string' ? data.countryCode : '',
        country: typeof data.orderCountry === 'string' ? data.orderCountry : '',
        city: typeof data.orderCity === 'string' ? data.orderCity : '',
        address: typeof data.customerAddress === 'string' ? data.customerAddress : '',
      }) || 'AE',
    ...(typeof data.orderCountry === 'string' && data.orderCountry
      ? { orderCountry: data.orderCountry }
      : {}),
    ...(typeof data.orderCity === 'string' && data.orderCity ? { orderCity: data.orderCity } : {}),
    ...(typeof data.vehicleType === 'string' && data.vehicleType
      ? { vehicleType: data.vehicleType }
      : {}),
    ...(typeof data.vehicleLabel === 'string' && data.vehicleLabel
      ? { vehicleLabel: data.vehicleLabel }
      : {}),
    ...(typeof data.plateNumber === 'string' && data.plateNumber
      ? { plateNumber: data.plateNumber }
      : {}),
    ...(typeof data.category === 'string' && data.category ? { category: data.category } : {}),
    ...(data.fulfillmentType === 'delivery' || data.fulfillmentType === 'pickup'
      ? { fulfillmentType: data.fulfillmentType }
      : {}),
    ...(typeof data.deliveryCharge === 'number' ? { deliveryCharge: data.deliveryCharge } : {}),
    ...(typeof data.distanceKm === 'number' ? { distanceKm: data.distanceKm } : {}),
    ...(typeof data.customerLat === 'number' && Number.isFinite(data.customerLat)
      ? { customerLat: data.customerLat }
      : {}),
    ...(typeof data.customerLng === 'number' && Number.isFinite(data.customerLng)
      ? { customerLng: data.customerLng }
      : {}),
    createdAt:
      typeof data.time === 'string' && data.time
        ? data.time
        : new Date(createdAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    createdAtIso,
    ...(() => {
      const passed = Array.isArray(data.passedBy)
        ? data.passedBy.map((x) => String(x || '').trim()).filter(Boolean)
        : [];
      const rejected = Array.isArray(data.rejectedPartnerIds)
        ? data.rejectedPartnerIds.map((x) => String(x || '').trim()).filter(Boolean)
        : [];
      const combined = Array.from(new Set([...rejected, ...passed]));
      return combined.length > 0 ? { rejectedPartnerIds: combined } : {};
    })(),
    ...(typeof data.acceptedBy === 'string' && data.acceptedBy.trim()
      ? { acceptedBy: data.acceptedBy.trim() }
      : {}),
    ...(typeof data.cancelledBy === 'string'
      ? { cancelledBy: data.cancelledBy as ServiceFinanceOrderRecord['cancelledBy'] }
      : {}),
    ...(typeof data.cancelReason === 'string' ? { cancelReason: data.cancelReason } : {}),
  };
}

function stopFirestoreOrderListeners() {
  clearFirestoreReconnectTimer();
  for (const unsub of firestoreUnsubs) {
    try {
      unsub();
    } catch {
      // ignore unsubscribe error
    }
  }
  firestoreUnsubs = [];
  activeFirestoreUid = null;
  activeFirestorePartnerMode = false;
  activeFirestorePartnerIdsKey = '';
  notifyFirestoreLiveStatus('disconnected');
}

function isPartnerSessionForListeners(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const sess = getAuthSession();
    return Boolean(
      sess.activeRole === 'partner' ||
        (sess.partnersByService && Object.keys(sess.partnersByService).length > 0)
    );
  } catch {
    return false;
  }
}

function scheduleFirestoreReconnect() {
  if (typeof window === 'undefined') return;
  if (!isVerifiedFirebaseUser() || !auth.currentUser) {
    notifyFirestoreLiveStatus('disconnected');
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    notifyFirestoreLiveStatus('offline');
    return;
  }
  notifyFirestoreLiveStatus('reconnecting');
  if (firestoreReconnectTimer !== null) return;
  const delayMs = Math.min(12_000, 1500 * Math.pow(2, Math.min(3, firestoreReconnectAttempt)));
  firestoreReconnectAttempt += 1;
  firestoreReconnectTimer = window.setTimeout(() => {
    firestoreReconnectTimer = null;
    startFirestoreOrderListeners({ forceRestart: true });
  }, delayMs);
}

export function ensurePartnerLiveQueueListeners(forceRestart = false): void {
  if (typeof window === 'undefined') return;
  startFirestoreOrderListeners({ forceRestart, includePartnerPending: true });
}

function startFirestoreOrderListeners(options?: {
  forceRestart?: boolean;
  includePartnerPending?: boolean;
}) {
  if (typeof window === 'undefined' || !isVerifiedFirebaseUser() || !auth.currentUser) {
    stopFirestoreOrderListeners();
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    notifyFirestoreLiveStatus('offline');
  }

  if (!firestoreNetworkEventsBound) {
    firestoreNetworkEventsBound = true;
    window.addEventListener('online', () => {
      if (isVerifiedFirebaseUser() && auth.currentUser) {
        firestoreReconnectAttempt = 0;
        startFirestoreOrderListeners({
          forceRestart: true,
          includePartnerPending: activeFirestorePartnerMode || isPartnerSessionForListeners(),
        });
      }
    });
    window.addEventListener('offline', () => {
      notifyFirestoreLiveStatus('offline');
    });
  }

  const uid = auth.currentUser.uid;
  const partnerMode = Boolean(options?.includePartnerPending || isPartnerSessionForListeners());
  const extraPartnerIds = (() => {
    try {
      const sess = getAuthSession();
      const raw = Object.values(sess.partnersByService || {})
        .map((p) => String(p?.id || '').trim())
        .filter((id) => id && id !== uid && !isPlaceholderOrOpenPartnerId(id));
      return Array.from(new Set(raw)).sort().slice(0, 3);
    } catch {
      return [];
    }
  })();
  const nextPartnerIdsKey = extraPartnerIds.join(',');
  if (
    !options?.forceRestart &&
    activeFirestoreUid === uid &&
    activeFirestorePartnerIdsKey === nextPartnerIdsKey &&
    firestoreUnsubs.length > 0 &&
    (!partnerMode || activeFirestorePartnerMode)
  ) {
    return;
  }

  stopFirestoreOrderListeners();
  activeFirestoreUid = uid;
  activeFirestorePartnerMode = partnerMode;
  activeFirestorePartnerIdsKey = nextPartnerIdsKey;
  notifyFirestoreLiveStatus(
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'reconnecting'
  );

  // 1. Live Partner Directory Listener (`partners` collection)
  const partnersPath = 'partners';
  const partnersQuery = query(
    collection(db, partnersPath),
    where('approvalStatus', '==', 'approved'),
    limit(200)
  );
  const partnersUnsub = onSnapshot(
    partnersQuery,
    (snapshot) => {
      firestoreReconnectAttempt = 0;
      clearFirestoreReconnectTimer();
      notifyFirestoreLiveStatus('connected');
      emitFirestoreWriteCleared();
      const nextPartners: LiveFirestorePartner[] = [];
      for (const docSnap of snapshot.docs) {
        const d = docSnap.data() as Record<string, unknown>;
        if (!d.name || !d.serviceId) continue;
        nextPartners.push({
          id: docSnap.id,
          partnerUid: typeof d.partnerUid === 'string' ? d.partnerUid : docSnap.id,
          serviceId: typeof d.serviceId === 'string' ? d.serviceId : 'homeservices',
          name: typeof d.name === 'string' ? d.name : 'Partner',
          businessName: typeof d.businessName === 'string' ? d.businessName : undefined,
          countryCode: typeof d.countryCode === 'string' ? d.countryCode : 'AE',
          city: typeof d.city === 'string' ? d.city : undefined,
          area: typeof d.area === 'string' ? d.area : undefined,
          specialty: typeof d.specialty === 'string' ? d.specialty : undefined,
          vehicleType: typeof d.vehicleType === 'string' ? d.vehicleType : undefined,
          whatsappNumber: typeof d.whatsappNumber === 'string' ? d.whatsappNumber : undefined,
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
      scheduleFirestoreReconnect();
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
        firestoreReconnectAttempt = 0;
        clearFirestoreReconnectTimer();
        notifyFirestoreLiveStatus('connected');
        emitFirestoreWriteCleared();
        for (const change of snapshot.docChanges()) {
          if (change.type === 'removed') {
            if (mode === 'partner-pending') {
              const removedId = change.doc.id;
              if (!isOrderAcceptedLocally(removedId)) {
                void getDoc(doc(db, 'bookings', removedId))
                  .then((latestSnap) => {
                    if (!latestSnap.exists()) return;
                    const latestData = latestSnap.data() as Record<string, unknown>;
                    const latestMapped = mapFirestoreBookingToServiceOrder(removedId, latestData);
                    if (!latestMapped) return;
                    if (
                      latestMapped.bookingStatus !== 'pending' ||
                      latestMapped.flowStageIndex > 0
                    ) {
                      dispatchIncomingEvent('updated', latestMapped, undefined, {
                        skipLocalDuplicateCheck: true,
                        notifyUi: true,
                      });
                    }
                  })
                  .catch(() => {
                    // ignore transient read errors
                  });
              }
            }
            continue;
          }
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
          const isDocPending = mapped.bookingStatus === 'pending' && mapped.flowStageIndex === 0;
          const shouldNotify =
            mode === 'partner-pending' ? isDocPending && !isOrderAcceptedLocally(mapped.id) : !isDocPending;

          if (prevSig === undefined) {
            dispatchIncomingEvent(
              isDocPending ? 'created' : 'updated',
              mapped,
              meta,
              {
                skipLocalDuplicateCheck: false,
                notifyUi: shouldNotify,
              }
            );
          } else if (prevSig !== nextSig) {
            dispatchIncomingEvent('updated', mapped, meta, {
              skipLocalDuplicateCheck: true,
              notifyUi: shouldNotify,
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
        scheduleFirestoreReconnect();
      }
    );
    firestoreUnsubs.push(unsub);
  };

  // 3. Realtime `orders` Collection Listeners
  const ordersPath = 'orders';
  const ordersColRef = collection(db, ordersPath);

  const attachOrdersQuery = (
    qRef: ReturnType<typeof query>,
    mode: 'partner-pending' | 'partner-all' | 'customer-all'
  ) => {
    const seenPendingSnapshotIds = new Set<string>();
    const unsub = onSnapshot(
      qRef,
      (snapshot) => {
        firestoreReconnectAttempt = 0;
        clearFirestoreReconnectTimer();
        notifyFirestoreLiveStatus('connected');
        emitFirestoreWriteCleared();
        for (const change of snapshot.docChanges()) {
          if (change.type === 'removed') {
            seenPendingSnapshotIds.delete(change.doc.id);
            if (mode === 'partner-pending') {
              const removedId = change.doc.id;
              const removedData = change.doc.data() as Record<string, unknown>;
              const removedMapped = mapFirestoreCloudOrderDocToServiceOrder(removedId, removedData);
              if (removedMapped && !isOrderAcceptedLocally(removedMapped.id)) {
                void getDoc(doc(db, 'orders', removedId))
                  .then((latestSnap) => {
                    if (!latestSnap.exists()) return;
                    const latestData = latestSnap.data() as Record<string, unknown>;
                    const latestMapped = mapFirestoreCloudOrderDocToServiceOrder(removedId, latestData);
                    if (!latestMapped) return;
                    if (latestMapped.bookingStatus !== 'pending' || latestMapped.flowStageIndex > 0) {
                      dispatchIncomingEvent('updated', latestMapped, undefined, {
                        skipLocalDuplicateCheck: true,
                        notifyUi: true,
                      });
                    }
                  })
                  .catch(() => {
                    // Ignore transient snapshot read errors; never mark pending orders as claimed synthetically
                  });
              }
            }
            continue;
          }
          const data = change.doc.data() as Record<string, unknown>;
          const mapped = mapFirestoreCloudOrderDocToServiceOrder(change.doc.id, data);
          if (!mapped) continue;

          const prevSig = knownServerOrderStates.get(mapped.id);
          const nextSig = buildOrderStateSignature(mapped);
          const isDocPending = mapped.bookingStatus === 'pending' && mapped.flowStageIndex === 0;

          if (mode === 'partner-pending') {
            if (!isDocPending || isOrderAcceptedLocally(mapped.id)) {
              continue;
            }
            const firstSeenInPending = !seenPendingSnapshotIds.has(mapped.id);
            seenPendingSnapshotIds.add(mapped.id);
            if (change.type === 'added' && firstSeenInPending) {
              dispatchIncomingEvent('created', mapped, undefined, {
                skipLocalDuplicateCheck: false,
                notifyUi: true,
              });
            } else if (prevSig !== nextSig) {
              dispatchIncomingEvent('updated', mapped, undefined, {
                skipLocalDuplicateCheck: true,
                notifyUi: false,
              });
            }
          } else if (prevSig === undefined) {
            dispatchIncomingEvent(
              isDocPending ? 'created' : 'updated',
              mapped,
              undefined,
              {
                skipLocalDuplicateCheck: false,
                notifyUi: !isDocPending,
              }
            );
          } else if (prevSig !== nextSig) {
            dispatchIncomingEvent('updated', mapped, undefined, {
              skipLocalDuplicateCheck: true,
              notifyUi: !isDocPending,
            });
          }
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, ordersPath);
        } catch {
          // surfaced cleanly via FirestoreErrorInfo logger
        }
        scheduleFirestoreReconnect();
      }
    );
    firestoreUnsubs.push(unsub);
  };

  // Partner & customer scoped state listeners (never emit duplicate New Order Pending popups)
  attachBookingsQuery(query(colRef, where('providerId', '==', uid), limit(50)), 'partner-all');
  attachBookingsQuery(query(colRef, where('partnerId', '==', uid), limit(50)), 'partner-all');
  attachBookingsQuery(query(colRef, where('partnerUid', '==', uid), limit(50)), 'partner-all');
  attachBookingsQuery(query(colRef, where('customerId', '==', uid), limit(50)), 'customer-all');

  attachOrdersQuery(query(ordersColRef, where('partnerUid', '==', uid), limit(50)), 'partner-all');
  attachOrdersQuery(query(ordersColRef, where('partnerId', '==', uid), limit(50)), 'partner-all');
  attachOrdersQuery(query(ordersColRef, where('providerId', '==', uid), limit(50)), 'partner-all');
  attachOrdersQuery(query(ordersColRef, where('userUid', '==', uid), limit(50)), 'customer-all');

  for (const pid of extraPartnerIds) {
    attachBookingsQuery(query(colRef, where('providerId', '==', pid), limit(50)), 'partner-all');
    attachBookingsQuery(query(colRef, where('partnerId', '==', pid), limit(50)), 'partner-all');
    attachOrdersQuery(query(ordersColRef, where('partnerId', '==', pid), limit(50)), 'partner-all');
    attachOrdersQuery(query(ordersColRef, where('providerId', '==', pid), limit(50)), 'partner-all');
  }

  // Authoritative Partner Live Grab Queue real-time listeners on both `orders` and `bookings`
  if (partnerMode) {
    attachOrdersQuery(
      query(
        ordersColRef,
        where('status', '==', 'pending'),
        where('orderType', 'in', ['order', 'request']),
        limit(50)
      ),
      'partner-pending'
    );
    attachBookingsQuery(
      query(colRef, where('status', '==', 'pending'), limit(50)),
      'partner-pending'
    );
  }
}

async function fetchLivePartnersFromFirestoreOnce(): Promise<LiveFirestorePartner[]> {
  if (!isVerifiedFirebaseUser() || !auth.currentUser) return liveFirestorePartners;
  try {
    const snap = await getDocs(
      query(collection(db, 'partners'), where('approvalStatus', '==', 'approved'), limit(200))
    );
    const nextPartners: LiveFirestorePartner[] = [];
    for (const docSnap of snap.docs) {
      const d = docSnap.data() as Record<string, unknown>;
      if (!d.name || !d.serviceId) continue;
      nextPartners.push({
        id: docSnap.id,
        partnerUid: typeof d.partnerUid === 'string' ? d.partnerUid : docSnap.id,
        serviceId: typeof d.serviceId === 'string' ? d.serviceId : 'homeservices',
        name: typeof d.name === 'string' ? d.name : 'Partner',
        businessName: typeof d.businessName === 'string' ? d.businessName : undefined,
        countryCode: typeof d.countryCode === 'string' ? d.countryCode : 'AE',
        city: typeof d.city === 'string' ? d.city : undefined,
        area: typeof d.area === 'string' ? d.area : undefined,
        specialty: typeof d.specialty === 'string' ? d.specialty : undefined,
        vehicleType: typeof d.vehicleType === 'string' ? d.vehicleType : undefined,
        whatsappNumber: typeof d.whatsappNumber === 'string' ? d.whatsappNumber : undefined,
        isOnline: d.isOnline !== false,
        approvalStatus:
          (d.approvalStatus as LiveFirestorePartner['approvalStatus']) || 'approved',
        updatedAtIso: extractIsoTimestamp(d.updatedAt),
      });
    }
    liveFirestorePartners = nextPartners;
    notifyPartnerDirectoryListeners();
    return nextPartners;
  } catch {
    return liveFirestorePartners;
  }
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
  whatsappNumber?: string;
  allowWhatsappWrite?: boolean;
  isOnline: boolean;
  approvalStatus?: 'approved' | 'pending' | 'rejected' | 'suspended';
}): Promise<boolean> {
  if (typeof window === 'undefined' || !auth.currentUser?.uid) {
    return false;
  }
  const uid = auth.currentUser.uid;
  const docRef = doc(db, 'partners', uid);
  const path = `partners/${uid}`;
  const sid = normalizeBookingServiceId(params.serviceId);
  const safeName = (params.name || '').trim().slice(0, 80) || 'Partner';
  const rawCc = inferCountryIso({
    countryCode: params.countryCode,
    phone: params.whatsappNumber,
    city: params.city,
    address: params.area,
    fallback: 'AE',
  });
  const safeCountryCode = rawCc && rawCc.length >= 2 ? rawCc.toUpperCase().slice(0, 8) : 'AE';
  const resolvedCountryObj = findCountryByCode(safeCountryCode);
  const safeBusiness = params.businessName?.trim().slice(0, 100);
  const safeCity = params.city?.trim().slice(0, 64);
  const safeArea = params.area?.trim().slice(0, 120);
  const safeSpecialty = params.specialty?.trim().slice(0, 100);
  const safeVehicle = params.vehicleType?.trim().slice(0, 48);
  const safeWhatsapp = params.allowWhatsappWrite ? params.whatsappNumber?.trim().slice(0, 32) : undefined;

  try {
    // Guarantee `users/{uid}` has role='partner' so Firestore `isRegisteredPartner()` always passes
    if (auth.currentUser) {
      await syncAuthenticatedUserDoc(auth.currentUser, 'partner', {
        name: safeName,
        fullName: safeName,
        mobileNumber: safeWhatsapp || undefined,
        country: resolvedCountryObj?.name,
        countryCode: safeCountryCode,
        currency: resolvedCountryObj?.currency,
        serviceId: sid,
        status: params.approvalStatus === 'pending' ? 'pending' : params.approvalStatus === 'rejected' ? 'rejected' : params.approvalStatus === 'suspended' ? 'blocked' : 'approved',
        profileCompleted: true,
      }).catch(() => undefined);
    }

    const existing = await getDoc(docRef);
    const payload: Record<string, unknown> = {
      id: uid,
      partnerUid: uid,
      serviceId: sid,
      name: safeName,
      ...(safeBusiness ? { businessName: safeBusiness } : {}),
      countryCode: safeCountryCode,
      ...(safeCity ? { city: safeCity } : {}),
      ...(safeArea ? { area: safeArea } : {}),
      ...(safeSpecialty ? { specialty: safeSpecialty } : {}),
      ...(safeVehicle ? { vehicleType: safeVehicle } : {}),
      ...(safeWhatsapp ? { whatsappNumber: safeWhatsapp } : {}),
      isOnline: Boolean(params.isOnline),
      approvalStatus:
        params.approvalStatus === 'pending' ||
        params.approvalStatus === 'rejected' ||
        params.approvalStatus === 'suspended'
          ? params.approvalStatus
          : 'approved',
      updatedAt: serverTimestamp(),
    };

    if (!existing.exists()) {
      if (params.approvalStatus === 'rejected' || params.approvalStatus === 'suspended') {
        return false;
      }
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
      if (params.isOnline) {
        ensurePartnerLiveQueueListeners(true);
      }
    } else {
      const existingData = existing.data() as Record<string, unknown> | undefined;
      await updateDoc(docRef, {
        serviceId: payload.serviceId,
        name: payload.name,
        ...(payload.businessName !== undefined ? { businessName: payload.businessName } : {}),
        countryCode: payload.countryCode,
        ...(payload.city !== undefined ? { city: payload.city } : {}),
        ...(payload.area !== undefined ? { area: payload.area } : {}),
        ...(payload.specialty !== undefined ? { specialty: payload.specialty } : {}),
        ...(payload.vehicleType !== undefined ? { vehicleType: payload.vehicleType } : {}),
        ...(payload.whatsappNumber !== undefined ? { whatsappNumber: payload.whatsappNumber } : {}),
        ...(existingData && !existingData.createdAt ? { createdAt: serverTimestamp() } : {}),
        isOnline: payload.isOnline,
        updatedAt: serverTimestamp(),
      });
      if (params.isOnline) {
        ensurePartnerLiveQueueListeners(!activeFirestorePartnerMode);
      }
    }
    emitFirestoreWriteCleared();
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

export async function fetchPartnerWhatsAppFromFirestore(
  expectedUid?: string | null
): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const currentUid = (auth.currentUser?.uid || '').trim();
  if (!currentUid) return null;
  if (expectedUid && expectedUid.trim() !== currentUid) return null;
  try {
    const snap = await getDoc(doc(db, 'partners', currentUid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const wa = typeof d.whatsappNumber === 'string' ? d.whatsappNumber.trim() : '';
    return wa || null;
  } catch {
    return null;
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
  if (!auth.currentUser?.uid) {
    await ensureFirebaseSessionForWrites();
  }
  if (!isVerifiedFirebaseUser() || !auth.currentUser) {
    console.warn(
      '[Firestore Bookings] Skipping Firestore mirror without active Firebase session; server SSE handles cross-device delivery:',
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

  const requestedServiceId = order.rawServiceId || order.serviceId;
  const preferredPartnerCandidate = isPlaceholderOrOpenPartnerId(order.providerId || order.partnerId)
    ? undefined
    : (order.providerId || order.partnerId);

  let resolvedPartner = resolveAssignedPartner({
    serviceId: requestedServiceId,
    preferredPartnerId: preferredPartnerCandidate,
    preferredPartnerName: order.providerName || order.partnerName,
    countryCode: order.countryCode,
    orderCountry: order.orderCountry,
    city: order.orderCity,
    address: order.customerAddress,
    lat: order.customerLat,
    lng: order.customerLng,
    specialtyHint: order.vehicleType || order.category || order.summary,
    vehicleType: order.vehicleType,
  });

  if (!resolvedPartner.isLiveFirestorePartner || isPlaceholderOrOpenPartnerId(resolvedPartner.partnerId)) {
    const freshPartners = await fetchLivePartnersFromFirestoreOnce();
    if (freshPartners.length > 0) {
      resolvedPartner = resolveAssignedPartner({
        serviceId: requestedServiceId,
        preferredPartnerId: preferredPartnerCandidate,
        preferredPartnerName: order.providerName || order.partnerName,
        countryCode: order.countryCode,
        orderCountry: order.orderCountry,
        city: order.orderCity,
        address: order.customerAddress,
        lat: order.customerLat,
        lng: order.customerLng,
        specialtyHint: order.vehicleType || order.category || order.summary,
        vehicleType: order.vehicleType,
      });
    }
  }

  const resolvedCountryIso = inferCountryIso({
    countryCode: order.countryCode || order.orderCountry,
    city: order.orderCity,
    address: order.customerAddress,
  });

  if (!resolvedPartner.matched && !resolvedCountryIso) {
    console.warn(
      '[Firestore Bookings] Blocked cross-country / unavailable partner booking:',
      order.id,
      resolvedPartner.error
    );
    return;
  }

  let matchedFirestorePartner: LiveFirestorePartner | undefined;
  if (resolvedPartner.isLiveFirestorePartner && resolvedPartner.partnerId) {
    matchedFirestorePartner = liveFirestorePartners.find(
      (p) => p.id === resolvedPartner.partnerId || p.partnerUid === resolvedPartner.partnerId
    );
  }
  if (!matchedFirestorePartner) {
    const targetIso = resolvedCountryIso || normalizeCountryIso(order.countryCode || 'AE');
    const targetSvc = normalizePartnerServiceKey(requestedServiceId);
    const svcPool = liveFirestorePartners.filter(
      (fp) => fp.approvalStatus === 'approved' && servicesAreCompatible(fp.serviceId, targetSvc)
    );
    matchedFirestorePartner =
      svcPool.find((fp) => isSameCountry(fp.countryCode, targetIso) && fp.isOnline !== false) ||
      svcPool.find((fp) => isSameCountry(fp.countryCode, targetIso)) ||
      svcPool.find((fp) => fp.isOnline !== false) ||
      svcPool[0];
  }

  const realPartnerDocId = matchedFirestorePartner?.id || (
    resolvedPartner.isLiveFirestorePartner && !isPlaceholderOrOpenPartnerId(resolvedPartner.partnerId)
      ? resolvedPartner.partnerId
      : ''
  );

  if (!realPartnerDocId || isPlaceholderOrOpenPartnerId(realPartnerDocId)) {
    console.warn(
      '[Firestore Bookings] No valid partners collection document ID found; skipping fake providerId write:',
      order.id
    );
    return;
  }

  const assignedPartnerId = realPartnerDocId.slice(0, 128);
  const assignedPartnerName = (
    matchedFirestorePartner?.businessName ||
    matchedFirestorePartner?.name ||
    resolvedPartner.partnerName ||
    order.providerName ||
    order.partnerName ||
    'Partner'
  ).slice(0, 80);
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
    providerId: assignedPartnerId,
    providerName: assignedPartnerName,
    partnerId: assignedPartnerId,
    partnerUid: assignedPartnerId,
    partnerName: assignedPartnerName,
    serviceId: validServiceId,
    ...(order.rawServiceId ? { rawServiceId: order.rawServiceId.slice(0, 32) } : {}),
    serviceName,
    summary: (order.summary || serviceName).slice(0, 200),
    amount: Number(order.amount || 0),
    countryCode: (
      inferCountryIso({
        countryCode: order.countryCode,
        country: order.orderCountry,
        phone: order.customerPhone,
        city: order.orderCity,
        address: order.customerAddress,
        fallback: 'AE',
      }) || 'AE'
    )
      .toUpperCase()
      .slice(0, 8),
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
    emitFirestoreWriteCleared();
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

    if (prevStatus === 'cancelled') {
      return;
    }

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
      emitFirestoreWriteCleared();
      return;
    }

    if (prevStatus === 'completed') {
      const paymentPatch: Record<string, unknown> = {};
      if (order.collectedPaymentType && order.collectedPaymentType !== prevData.collectedPaymentType) {
        paymentPatch.collectedPaymentType = order.collectedPaymentType;
      }
      if (order.paymentClearStatus && order.paymentClearStatus !== prevData.paymentClearStatus) {
        paymentPatch.paymentClearStatus = order.paymentClearStatus;
      }
      if (order.collectedByPartnerName && order.collectedByPartnerName !== prevData.collectedByPartnerName) {
        paymentPatch.collectedByPartnerName = order.collectedByPartnerName.slice(0, 80);
      }
      if (order.paymentCollectedAtIso && order.paymentCollectedAtIso !== prevData.paymentCollectedAtIso) {
        paymentPatch.paymentCollectedAtIso = order.paymentCollectedAtIso.slice(0, 48);
      }
      if (Object.keys(paymentPatch).length === 0) {
        return;
      }
      paymentPatch.updatedAt = serverTimestamp();
      await updateDoc(docRef, paymentPatch);
      emitFirestoreWriteCleared();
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
  if (typeof window === 'undefined' || ordersPollInFlight) return;
  ordersPollInFlight = true;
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
      const batchRunner = remoteFinanceCallbacks.runBatched ?? ((fn: () => void) => fn());
      batchRunner(() => {
        for (const item of data.items!) {
          if (!item?.order?.id || !item.order.serviceId) continue;
          const nextSig = buildOrderStateSignature(item.order);
          const prevSig = knownServerOrderStates.get(item.order.id);
          if (prevSig === nextSig) continue;
          changedCount++;
          const type: 'created' | 'updated' = prevSig !== undefined ? 'updated' : 'created';
          dispatchIncomingEvent(type, item.order, item.meta, {
            notifyUi: type === 'updated' ? true : (options?.notifyNew ?? false),
          });
        }
      });
      if (changedCount > 0) {
        window.dispatchEvent(new CustomEvent('sc-bookings-synced'));
      }
    }
  } catch {
    // non-fatal local server hydration
  } finally {
    ordersPollInFlight = false;
  }
}

export async function checkServerPartnerAvailability(params: {
  serviceId: string;
  rawServiceId?: string;
  countryCode: string;
  city?: string;
  address?: string;
  lat?: number;
  lng?: number;
  vehicleType?: string;
  specialtyHint?: string;
  preferredPartnerId?: string;
}): Promise<{
  checked: boolean;
  available: boolean;
  partner?: { id: string; name: string; aliases?: string[]; plateNumber?: string; vehicleType?: string };
}> {
  if (typeof window === 'undefined') return { checked: false, available: false };
  try {
    const qs = new URLSearchParams();
    qs.set('serviceId', params.serviceId);
    if (params.rawServiceId) qs.set('rawServiceId', params.rawServiceId);
    qs.set('countryCode', normalizeCountryIso(params.countryCode, 'AE'));
    if (params.city) qs.set('city', params.city);
    if (params.address) qs.set('address', params.address);
    if (typeof params.lat === 'number' && Number.isFinite(params.lat)) qs.set('customerLat', String(params.lat));
    if (typeof params.lng === 'number' && Number.isFinite(params.lng)) qs.set('customerLng', String(params.lng));
    if (params.vehicleType) qs.set('vehicleType', params.vehicleType);
    if (params.specialtyHint) qs.set('specialtyHint', params.specialtyHint);
    if (params.preferredPartnerId) qs.set('preferredPartnerId', params.preferredPartnerId);
    const res = await fetch(`/api/partners/check-availability?${qs.toString()}`);
    if (!res.ok) return { checked: false, available: false };
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      available?: boolean;
      partner?: { id: string; name: string; aliases?: string[]; plateNumber?: string; vehicleType?: string };
    } | null;
    if (!data?.ok) return { checked: false, available: false };
    return {
      checked: true,
      available: Boolean(data.available && data.partner?.id),
      partner: data.partner || undefined,
    };
  } catch {
    return { checked: false, available: false };
  }
}

export function initRealtimeOrderSync(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  authStateUnsub?.();
  authStateUnsub = subscribeFirebaseAuthState((user) => {
    const nextUid = user?.uid || '';
    if (nextUid !== lastSyncedAuthUid) {
      hasAttemptedInitialPartnerUpsert = false;
      lastSyncedAuthUid = nextUid;
    }
    if (user && isVerifiedFirebaseUser()) {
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
      lastSyncedAuthUid = '';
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
  void hydrateSettlement48hFromServer();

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
  const handlePartnerDeletedEvent = (ev: MessageEvent) => {
    try {
      const parsed = JSON.parse(ev.data) as { partnerId?: string; userId?: string };
      const pid = parsed?.partnerId || parsed?.userId;
      if (pid) {
        handleRemotePartnerDeleted(pid);
      }
    } catch {
      // ignore malformed SSE payload
    }
  };
  const handleSettlement48hEvent = (ev: MessageEvent) => {
    try {
      const parsed = JSON.parse(ev.data) as {
        policy?: Record<string, unknown>;
        controlsByPartnerId?: Record<string, unknown>;
        updatedAtIso?: string;
      };
      if (parsed && (parsed.policy || parsed.controlsByPartnerId)) {
        applyServerSettlement48hPayload(parsed as Parameters<typeof applyServerSettlement48hPayload>[0]);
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

  const handleBalanceVisibilityEvent = (ev: MessageEvent) => {
    try {
      const parsed = JSON.parse(ev.data) as {
        balanceVisibility?: Partial<BalanceVisibilityControl>;
      };
      if (parsed?.balanceVisibility) {
        setBalanceVisibilityControl(parsed.balanceVisibility, { syncServer: false });
      }
    } catch {
      // ignore malformed SSE payload
    }
  };

  const handlePaymentProofUpdatedEvent = () => {
    void hydratePaymentProofsFromServer();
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
    'partner:deleted': handlePartnerDeletedEvent,
    'partner:settlement-control-updated': handleSettlement48hEvent,
    'payment-proof:updated': handlePaymentProofUpdatedEvent,
    'settings:service-radius-updated': handleServiceRadiusEvent,
    'settings:balance-visibility-updated': handleBalanceVisibilityEvent,
  });

  const runFullRoleSync = (forcePartnerSync = false) => {
    const sess = getAuthSession();
    const isPartner = sess.activeRole === 'partner';
    if (!isPartner && sess.activeRole !== 'customer' && !forcePartnerSync) return;
    void hydrateServiceOrdersFromServer({ notifyNew: isPartner });
    void hydratePartnerRegistrationsFromServer({ summary: true });
    if (isPartner) {
      void hydrateSettlement48hFromServer();
    } else if (sess.activeRole === 'customer') {
      void hydrateCustomersFromServer();
    }
  };

  sseReconnectUnsub?.();
  sseReconnectUnsub = subscribeSseReconnect(() => {
    lastVisibilitySyncAt = Date.now();
    runFullRoleSync(true);
  });

  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler);
  }
  visibilityHandler = () => {
    if (document.hidden) return;
    const now = Date.now();
    if (now - lastVisibilitySyncAt < 4_500) return;
    lastVisibilitySyncAt = now;
    runFullRoleSync();
  };
  document.addEventListener('visibilitychange', visibilityHandler);

  if (onlineHandler) {
    window.removeEventListener('online', onlineHandler);
  }
  onlineHandler = () => {
    lastVisibilitySyncAt = Date.now();
    runFullRoleSync(true);
  };
  window.addEventListener('online', onlineHandler);

  if (focusHandler) {
    window.removeEventListener('focus', focusHandler);
  }
  focusHandler = () => {
    if (document.hidden) return;
    const now = Date.now();
    if (now - lastVisibilitySyncAt < 5_000) return;
    lastVisibilitySyncAt = now;
    runFullRoleSync();
  };
  window.addEventListener('focus', focusHandler);

  if (syncPollTimer !== null) {
    window.clearInterval(syncPollTimer);
    syncPollTimer = null;
  }
  let pollTick = 0;
  syncPollTimer = window.setInterval(() => {
    if (document.hidden) return;
    if ((window as unknown as { __SC_ADMIN_MODAL_OPEN__?: boolean }).__SC_ADMIN_MODAL_OPEN__) return;
    pollTick += 1;
    const sess = getAuthSession();
    const isPartner = sess.activeRole === 'partner';
    if (isPartner || sess.activeRole === 'customer') {
      void hydrateServiceOrdersFromServer({ notifyNew: isPartner });
    }
    if (pollTick % 4 === 0) {
      void hydratePartnerRegistrationsFromServer({ summary: true });
    }
  }, 5_000);

  window.addEventListener(
    'pagehide',
    () => {
      sseUnsub?.();
      sseUnsub = null;
      sseReconnectUnsub?.();
      sseReconnectUnsub = null;
      authStateUnsub?.();
      authStateUnsub = null;
      if (syncPollTimer !== null) {
        window.clearInterval(syncPollTimer);
        syncPollTimer = null;
      }
      if (visibilityHandler) {
        document.removeEventListener('visibilitychange', visibilityHandler);
        visibilityHandler = null;
      }
      if (onlineHandler) {
        window.removeEventListener('online', onlineHandler);
        onlineHandler = null;
      }
      if (focusHandler) {
        window.removeEventListener('focus', focusHandler);
        focusHandler = null;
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
      hasAttemptedInitialPartnerUpsert = false;
      lastSyncedAuthUid = '';
      initialized = false;
    },
    { once: true }
  );
}

async function mirrorCloudOrderCreateToFirestore(
  order: ServiceFinanceOrderRecord,
  meta?: Record<string, unknown>
): Promise<void> {
  if (!auth.currentUser?.uid) {
    await ensureFirebaseSessionForWrites();
  }
  if (!isVerifiedFirebaseUser() || !auth.currentUser) {
    console.warn('[Firestore Orders] Skipping background create sync without active Firebase user:', order.id);
    return;
  }
  const sess = typeof window !== 'undefined' ? getAuthSession() : null;
  const validServiceId = normalizeBookingServiceId(order.serviceId);
  const serviceName = (
    (typeof meta?.serviceName === 'string' && meta.serviceName) ||
    order.summary ||
    `${validServiceId.toUpperCase()} Service`
  ).slice(0, 120);
  const mobile = (
    order.customerPhone ||
    sess?.customer?.mobile ||
    auth.currentUser.phoneNumber ||
    ''
  )
    .trim()
    .slice(0, 32);
  const userName = (
    order.customerName ||
    sess?.customer?.name ||
    auth.currentUser.displayName ||
    'Customer'
  )
    .trim()
    .slice(0, 120);
  const isRequestService =
    order.serviceId === 'homeservices' ||
    order.serviceId === 'spa' ||
    order.rawServiceId === 'taxi' ||
    order.serviceId === 'drive';

  const resolvedOrderCountryCode =
    inferCountryIso({
      countryCode: order.countryCode,
      country: order.orderCountry,
      phone: mobile,
      city: order.orderCity,
      address: order.customerAddress,
      fallback: sess?.customer?.countryCode || 'AE',
    }) || 'AE';

  const toCloudClearStatus = (
    raw?: string
  ): 'Pending' | 'Pending Cash Settlement' | 'On Hold' | 'Clear' | 'Refunded' | undefined => {
    if (!raw) return undefined;
    if (
      raw === 'Clear' ||
      raw === 'Refunded' ||
      raw === 'Pending' ||
      raw === 'Pending Cash Settlement' ||
      raw === 'On Hold'
    ) {
      return raw;
    }
    return 'Pending';
  };

  await saveOrderOrRequestToFirestore({
    orderId: order.id,
    userUid: auth.currentUser.uid,
    userRole: 'customer',
    orderType: isRequestService ? 'request' : 'order',
    userName,
    userMobile: mobile,
    userEmail: sess?.customer?.email || auth.currentUser.email || undefined,
    amount: Number(order.amount || 0),
    status:
      !order.bookingStatus || order.bookingStatus === 'pending'
        ? 'pending'
        : order.bookingStatus,
    time: (order.createdAt || order.createdAtIso || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })).slice(0, 64),
    serviceId: validServiceId,
    ...(order.rawServiceId ? { rawServiceId: order.rawServiceId } : {}),
    serviceName,
    summary: order.summary || serviceName,
    countryCode: resolvedOrderCountryCode,
    orderCountry: order.orderCountry || getCountryDisplayName(resolvedOrderCountryCode),
    orderCity: order.orderCity,
    customerAddress: order.customerAddress,
    paymentMethod: order.paymentMethod || 'Card',
    collectedPaymentType: order.collectedPaymentType,
    paymentClearStatus: toCloudClearStatus(order.paymentClearStatus),
    flowStageIndex: Number.isInteger(order.flowStageIndex) ? order.flowStageIndex : 0,
    flowStageLabel: order.flowStageLabel || 'Order Placed',
    partnerId: isPlaceholderOrOpenPartnerId(order.partnerId) ? '' : order.partnerId,
    partnerUid: isPlaceholderOrOpenPartnerId(order.partnerId) ? '' : order.partnerId,
    partnerName: order.partnerName,
    ...(order.providerId && !isPlaceholderOrOpenPartnerId(order.providerId)
      ? { providerId: order.providerId }
      : !isPlaceholderOrOpenPartnerId(order.partnerId)
        ? { providerId: order.partnerId }
        : {}),
    vehicleType: order.vehicleType,
    vehicleLabel: order.vehicleLabel,
    plateNumber: order.plateNumber,
    category: order.category,
    fulfillmentType: order.fulfillmentType,
    deliveryCharge: order.deliveryCharge,
    distanceKm: order.distanceKm,
    ...(typeof order.customerLat === 'number' && Number.isFinite(order.customerLat)
      ? { customerLat: order.customerLat }
      : {}),
    ...(typeof order.customerLng === 'number' && Number.isFinite(order.customerLng)
      ? { customerLng: order.customerLng }
      : {}),
    commissionPct: order.commissionPct,
    payoutStatus: order.payoutStatus,
    createdAtIso: order.createdAtIso || new Date().toISOString(),
    updatedAtIso: new Date().toISOString(),
  });
}

async function mirrorCloudOrderUpdateToFirestore(order: ServiceFinanceOrderRecord): Promise<void> {
  if (!isVerifiedFirebaseUser() || !auth.currentUser) {
    console.warn('[Firestore Orders] Skipping background update sync without active Firebase user:', order.id);
    return;
  }
  const clearStatus =
    order.paymentClearStatus === 'Clear' ||
    order.paymentClearStatus === 'Refunded' ||
    order.paymentClearStatus === 'Pending' ||
    order.paymentClearStatus === 'Pending Cash Settlement' ||
    order.paymentClearStatus === 'On Hold'
      ? order.paymentClearStatus
      : order.paymentClearStatus
        ? 'Pending'
        : undefined;
  const isCustomerCancel =
    order.bookingStatus === 'cancelled' && order.cancelledBy === 'customer';
  if (isCustomerCancel) {
    await updateOrderStatusInFirestore(order.id, {
      status: 'cancelled',
      flowStageIndex: Number.isInteger(order.flowStageIndex) ? order.flowStageIndex : 0,
      flowStageLabel: order.flowStageLabel || 'Cancelled',
      cancelledBy: 'customer',
      cancelReason: order.cancelReason || 'Cancelled by customer',
      updatedAtIso: new Date().toISOString(),
    });
    return;
  }

  await updateOrderStatusInFirestore(order.id, {
    status: order.bookingStatus || 'accepted',
    flowStageIndex: Number.isInteger(order.flowStageIndex) ? order.flowStageIndex : 1,
    flowStageLabel: order.flowStageLabel || 'Updated',
    collectedPaymentType: order.collectedPaymentType,
    paymentClearStatus: clearStatus,
    ...(order.bookingStatus === 'accepted'
      ? {
          partnerId: (() => {
            const existing = String(order.partnerId || order.providerId || '').trim();
            return existing && !isPlaceholderOrOpenPartnerId(existing)
              ? existing
              : auth.currentUser.uid;
          })(),
          providerId: (() => {
            const existing = String(order.providerId || order.partnerId || '').trim();
            return existing && !isPlaceholderOrOpenPartnerId(existing)
              ? existing
              : auth.currentUser.uid;
          })(),
          partnerUid: auth.currentUser.uid,
        }
      : {}),
    partnerName: order.partnerName,
    payoutStatus: order.payoutStatus,
    commissionPct: order.commissionPct,
    cancelledBy: order.cancelledBy,
    cancelReason: order.cancelReason,
    updatedAtIso: new Date().toISOString(),
  });

  if (order.bookingStatus === 'completed') {
    const rawMethod = order.collectedPaymentType || order.paymentMethod || 'Cash';
    const normMethod = normalizePaymentMethodForFirestore(rawMethod);
    const derivedStatus: 'paid' | 'pending' =
      order.paymentClearStatus === 'Clear'
        ? 'paid'
        : normMethod === 'Cash'
          ? 'pending'
          : 'paid';
    await createOrSyncOrderPaymentInFirestore({
      orderId: order.id,
      customerName: order.customerName || 'Customer',
      partnerName: order.partnerName || order.providerName || order.collectedByPartnerName || 'Assigned Partner',
      partnerId: order.partnerId || order.providerId || auth.currentUser.uid,
      totalAmount: Number(order.amount || 0),
      ...(typeof order.partnerEarningAmount === 'number' && Number.isFinite(order.partnerEarningAmount)
        ? { partnerShare: order.partnerEarningAmount }
        : {}),
      ...(typeof order.eatsCommissionAmount === 'number' && Number.isFinite(order.eatsCommissionAmount)
        ? { adminShare: order.eatsCommissionAmount }
        : {}),
      commissionPct: order.commissionPct,
      paymentMethod: rawMethod,
      paymentStatus: derivedStatus,
      date: order.paymentCollectedAtIso || order.createdAtIso || new Date().toISOString(),
      currency: order.countryCode === 'PK' ? 'PKR' : 'AED',
      serviceId: order.serviceId,
      createdByUid: auth.currentUser.uid,
    });
  }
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
      if (!res.ok) {
        notifyServerHighPriorityOrderPush(order as unknown as Record<string, unknown>);
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        order?: ServiceFinanceOrderRecord;
      } | null;
      if (data?.ok && data.order?.id && data.order.serviceId) {
        const nextSig = buildOrderStateSignature(data.order);
        knownServerOrderStates.set(data.order.id, nextSig);
        if (nextSig !== sig) {
          remoteFinanceCallbacks.mergeOrder?.(data.order, meta, { isNewFromRemote: false });
        }
      }
    })
    .catch(() => {
      notifyServerHighPriorityOrderPush(order as unknown as Record<string, unknown>);
    });

  void mirrorCloudOrderCreateToFirestore(order, meta);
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

  void mirrorCloudOrderUpdateToFirestore(order);
  void mirrorUpdateBookingToFirestore(order);
}

export function syncPartnerAccountToServer(account: {
  id: string;
  serviceId: string;
  name: string;
  phone?: string;
  mobile?: string;
  whatsappNumber?: string;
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
    validApprovalStatuses.has(rawStatus) && rawStatus !== 'pending' ? rawStatus : 'approved'
  ) as PartnerApprovalStatus;

  const firestoreStatus: LiveFirestorePartner['approvalStatus'] =
    approvalNormalized === 'rejected' || approvalNormalized === 'suspended'
      ? approvalNormalized
      : approvalNormalized === 'blocked' || approvalNormalized === 'cancelled'
        ? 'suspended'
        : 'approved';

  const directoryPartnerId = auth.currentUser?.uid || account.id;
  const directoryOnline = account.isOnline ?? approvalNormalized === 'approved';
  const directoryBusinessName = rp?.businessName || account.name;
  const directoryCountryCode = account.countryCode || rp?.countryCode || 'AE';
  const directorySig = JSON.stringify([
    sid,
    account.name,
    directoryBusinessName,
    directoryCountryCode,
    city,
    area,
    specialty,
    extractedVeh || '',
    directoryOnline,
    firestoreStatus,
  ]);
  const prevDirSync = lastPartnerDirectorySyncMap.get(directoryPartnerId);
  const nowDirMs = Date.now();
  if (!prevDirSync || prevDirSync.sig !== directorySig || nowDirMs - prevDirSync.at >= 60_000) {
    lastPartnerDirectorySyncMap.set(directoryPartnerId, { sig: directorySig, at: nowDirMs });
    trimMapOldest(lastPartnerDirectorySyncMap, 100);
    void upsertPartnerDirectoryToFirestore({
      partnerId: directoryPartnerId,
      serviceId: sid,
      name: account.name,
      businessName: directoryBusinessName,
      countryCode: directoryCountryCode,
      city,
      area,
      specialty,
      vehicleType: extractedVeh || undefined,
      isOnline: directoryOnline,
      approvalStatus: firestoreStatus,
    });
  }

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
      ...(auth.currentUser?.uid ? { partnerUid: auth.currentUser.uid } : {}),
      aliases: Array.from(buildPartnerIdAliasSet(account.id, [auth.currentUser?.uid])),
      serviceId: sid,
      name: account.name,
      phone: account.phone || account.mobile,
      ...(account.whatsappNumber ? { whatsappNumber: account.whatsappNumber } : {}),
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

      if (activeCustomerId && wasKnownOnServer && data.items.length > 0 && !returnedIds.has(activeCustomerId)) {
        handleRemoteCustomerDeleted(activeCustomerId);
      }
    }
  } catch {
    // non-fatal hydration error
  }
}

export function mergeFirestoreUsersIntoStores(
  docs: FirestoreUserProfileDoc[]
): { customersCount: number; partnersCount: number } {
  if (typeof window === 'undefined' || !Array.isArray(docs) || docs.length === 0) {
    return { customersCount: 0, partnersCount: 0 };
  }

  const customerBatch: Array<Partial<CustomerAccount> & { id: string; name: string }> = [];
  const partnerBatch: Array<
    Partial<PartnerAccount> & { id: string; serviceId: string; name: string }
  > = [];

  for (const docItem of docs) {
    if (!docItem?.uid) continue;
    const role = (docItem.role || '').toLowerCase();
    if (role === 'admin') continue;

    const cleanName = (
      docItem.fullName ||
      docItem.name ||
      docItem.email ||
      docItem.mobileNumber ||
      docItem.phoneNumber ||
      docItem.uid
    ).trim();
    const cleanMobile = (docItem.mobileNumber || docItem.phoneNumber || '').trim();
    const resolvedIso = inferCountryIso({
      countryCode: docItem.countryCode,
      country: docItem.country,
      phone: cleanMobile,
    });
    const resolvedCountry = resolvedIso ? findCountryByCode(resolvedIso) : undefined;
    const cleanCountryCode = resolvedCountry?.code || (docItem.countryCode ? docItem.countryCode.trim().toUpperCase() : undefined);
    const cleanCountryName = docItem.country?.trim() || resolvedCountry?.name;
    const cleanCurrency = docItem.currency?.trim().toUpperCase() || resolvedCountry?.currency;
    const cleanEmail = docItem.email ? docItem.email.trim().toLowerCase() : undefined;
    const createdAtIso = docItem.createdAt ? extractIsoTimestamp(docItem.createdAt) : undefined;

    const isPartnerRole =
      role === 'partner' || role === 'driver' || Boolean(docItem.serviceId);

    if (isPartnerRole) {
      const approvalStatus: PartnerApprovalStatus =
        docItem.status === 'rejected' ||
        docItem.status === 'blocked' ||
        docItem.status === 'pending' ||
        docItem.status === 'approved'
          ? docItem.status
          : 'approved';
      partnerBatch.push({
        id: docItem.uid,
        serviceId: docItem.serviceId || 'drive',
        name: cleanName,
        ...(cleanMobile ? { mobile: cleanMobile } : { mobile: '—' }),
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(cleanCountryCode ? { countryCode: cleanCountryCode } : {}),
        ...(cleanCountryName ? { partnerCountry: cleanCountryName } : {}),
        ...(resolvedCountry?.dialCode ? { dialCode: resolvedCountry.dialCode } : {}),
        ...(cleanCurrency ? { currency: cleanCurrency } : {}),
        ...(docItem.photoUrl ? { photoUrl: docItem.photoUrl } : {}),
        approvalStatus,
        ...(createdAtIso ? { createdAt: createdAtIso } : {}),
      });
    } else {
      const approvalStatus: CustomerApprovalStatus =
        docItem.status === 'approved' ||
        docItem.status === 'rejected' ||
        docItem.status === 'blocked' ||
        docItem.status === 'pending'
          ? docItem.status
          : 'approved';
      customerBatch.push({
        id: docItem.uid,
        name: cleanName,
        ...(cleanMobile ? { mobile: cleanMobile } : { mobile: '—' }),
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(cleanCountryCode ? { countryCode: cleanCountryCode } : {}),
        ...(cleanCountryName ? { customerCountry: cleanCountryName } : {}),
        ...(resolvedCountry?.dialCode ? { dialCode: resolvedCountry.dialCode } : {}),
        ...(cleanCurrency ? { currency: cleanCurrency } : {}),
        ...(docItem.photoUrl ? { photoUrl: docItem.photoUrl } : {}),
        approvalStatus,
        ...(createdAtIso ? { createdAt: createdAtIso } : {}),
      });
    }
  }

  if (customerBatch.length > 0) {
    upsertCustomerAccountsBatchFromServer(customerBatch);
  }
  if (partnerBatch.length > 0) {
    const savedPartners = upsertPartnerAccountsBatchFromServer(partnerBatch);
    if (savedPartners.length > 0) {
      updateSuperAdminState((prev) => {
        const byId = new Map<string, AdminProviderRecord>(
          prev.providers.map((p) => [p.id, p])
        );
        let changed = false;
        for (const pt of savedPartners) {
          const existing = byId.get(pt.id);
          if (!existing) {
            byId.set(pt.id, buildProviderRecordFromPartnerAccount(pt));
            changed = true;
          } else {
            const nextEmail = existing.email || pt.email;
            const nextMobile = existing.contactNumber || (pt.mobile && pt.mobile !== '—' ? pt.mobile : undefined);
            const nextCc = existing.countryCode || pt.countryCode;
            if (
              nextEmail !== existing.email ||
              nextMobile !== existing.contactNumber ||
              nextCc !== existing.countryCode
            ) {
              byId.set(pt.id, {
                ...existing,
                ...(nextEmail ? { email: nextEmail } : {}),
                ...(nextMobile ? { contactNumber: nextMobile } : {}),
                ...(nextCc ? { countryCode: nextCc } : {}),
              });
              changed = true;
            }
          }
        }
        return changed ? { ...prev, providers: Array.from(byId.values()) } : prev;
      });
    }
  }

  return {
    customersCount: customerBatch.length,
    partnersCount: partnerBatch.length,
  };
}

export function mergeFirestorePartnersIntoStores(docs: FirestorePartnerDoc[]): number {
  if (typeof window === 'undefined' || !Array.isArray(docs) || docs.length === 0) {
    return 0;
  }

  const partnerBatch: Array<
    Partial<PartnerAccount> & { id: string; serviceId: string; name: string }
  > = [];

  for (const d of docs) {
    const partnerId = (d.id || d.partnerUid || '').trim();
    if (!partnerId || !d.name) continue;
    const rawWa = String((d as { whatsappNumber?: string }).whatsappNumber || '').trim();
    const resolvedIso =
      inferCountryIso({
        countryCode: d.countryCode,
        phone: rawWa,
        city: d.city,
        address: d.area,
      }) || 'AE';
    const resolvedCountry = findCountryByCode(resolvedIso);
    const createdAtIso = d.createdAt ? extractIsoTimestamp(d.createdAt) : undefined;
    const approvalStatus: PartnerApprovalStatus =
      d.approvalStatus === 'pending' ||
      d.approvalStatus === 'rejected' ||
      d.approvalStatus === 'blocked' ||
      d.approvalStatus === 'suspended'
        ? d.approvalStatus
        : 'approved';

    partnerBatch.push({
      id: partnerId,
      partnerUid: (d.partnerUid || partnerId).trim(),
      serviceId: normalizePartnerServiceKey(d.serviceId) || 'drive',
      name: (d.businessName || d.name).trim(),
      countryCode: resolvedIso,
      partnerCountry: resolvedCountry?.name,
      dialCode: resolvedCountry?.dialCode,
      currency: resolvedCountry?.currency,
      ...(d.city ? { partnerCity: d.city.trim() } : {}),
      ...(rawWa ? { whatsappNumber: rawWa, mobile: rawWa } : {}),
      ...(d.vehicleType ? { vehicleType: d.vehicleType.trim() } : {}),
      isOnline: Boolean(d.isOnline),
      approvalStatus,
      ...(createdAtIso ? { createdAt: createdAtIso } : {}),
      registrationProfile: {
        ...(d.businessName ? { businessName: d.businessName.trim() } : {}),
        ...(d.city ? { city: d.city.trim() } : {}),
        ...(d.area ? { area: d.area.trim() } : {}),
        ...(rawWa ? { whatsappNumber: rawWa } : {}),
        countryCode: resolvedIso,
      } as PartnerAccount['registrationProfile'],
    });
  }

  if (partnerBatch.length === 0) return 0;

  const saved = upsertPartnerAccountsBatchFromServer(partnerBatch);
  if (saved.length > 0) {
    updateSuperAdminState((prev) => {
      const byId = new Map<string, AdminProviderRecord>(
        prev.providers.map((p) => [p.id, p])
      );
      let changed = false;
      for (const pt of saved) {
        const existing = byId.get(pt.id);
        const built = buildProviderRecordFromPartnerAccount(pt);
        if (!existing) {
          byId.set(pt.id, built);
          changed = true;
        } else {
          const nextOnline = Boolean(pt.isOnline);
          const nextCc = pt.countryCode || existing.countryCode;
          const nextCity = pt.partnerCity || existing.city;
          if (
            nextOnline !== existing.online ||
            nextCc !== existing.countryCode ||
            nextCity !== existing.city ||
            (pt.approvalStatus && pt.approvalStatus !== existing.status)
          ) {
            byId.set(pt.id, {
              ...existing,
              online: nextOnline,
              countryCode: nextCc,
              ...(nextCity ? { city: nextCity } : {}),
              ...(pt.approvalStatus ? { status: pt.approvalStatus as AdminProviderRecord['status'] } : {}),
              ...(pt.whatsappNumber && !existing.contactNumber
                ? { contactNumber: pt.whatsappNumber }
                : {}),
            });
            changed = true;
          }
        }
      }
      return changed ? { ...prev, providers: Array.from(byId.values()) } : prev;
    });
  }

  return partnerBatch.length;
}

export async function hydrateFirestoreUsersForAdmin(): Promise<number> {
  if (typeof window === 'undefined') return 0;
  try {
    const docs = await fetchFirestoreUsersForAdmin();
    mergeFirestoreUsersIntoStores(docs);
    return docs.length;
  } catch {
    return 0;
  }
}

export async function hydrateFirestorePartnersForAdmin(): Promise<number> {
  if (typeof window === 'undefined') return 0;
  try {
    const docs = await fetchFirestorePartnersForAdmin();
    return mergeFirestorePartnersIntoStores(docs);
  } catch {
    return 0;
  }
}

export function startAdminFirestoreUsersListener(): () => void {
  if (typeof window === 'undefined') return () => {};
  return subscribeFirestoreUsersForAdmin((docs) => {
    mergeFirestoreUsersIntoStores(docs);
  });
}

export function startAdminFirestorePartnersListener(): () => void {
  if (typeof window === 'undefined') return () => {};
  return subscribeFirestorePartnersForAdmin((docs) => {
    mergeFirestorePartnersIntoStores(docs);
  });
}

function mapCloudOrderStatusToBookingStatus(
  rawStatus?: string
): ServiceFinanceOrderRecord['bookingStatus'] {
  const s = (rawStatus || '').trim().toLowerCase();
  if (s === 'cancelled' || s === 'rejected') return 'cancelled';
  if (s === 'completed' || s === 'paid' || s === 'paid to bank') return 'completed';
  if (s === 'in_progress') return 'in_progress';
  if (s === 'accepted' || s === 'approved') return 'accepted';
  return 'pending';
}

export function mergeFirestoreOrdersIntoStores(
  docs: FirestoreCloudOrderDoc[]
): { ordersCount: number; withdrawalsCount: number } {
  if (typeof window === 'undefined' || !Array.isArray(docs) || docs.length === 0) {
    return { ordersCount: 0, withdrawalsCount: 0 };
  }

  const customerWithdraws: SuperAppCustomerWithdrawRecord[] = [];
  const taxiWithdraws: TaxiReferralWithdrawalRequest[] = [];
  const partnerWithdraws: PartnerWithdrawalRequest[] = [];
  const serviceOrders: ServiceFinanceOrderRecord[] = [];

  for (const docItem of docs) {
    if (!docItem?.orderId) continue;
    const createdAtIso = docItem.createdAt
      ? extractIsoTimestamp(docItem.createdAt)
      : docItem.createdAtIso || new Date().toISOString();
    const updatedAtIso = docItem.updatedAt
      ? extractIsoTimestamp(docItem.updatedAt)
      : docItem.updatedAtIso || createdAtIso;

    if (docItem.orderType === 'withdrawal') {
      if (docItem.withdrawScope === 'taxi_referral') {
        const statusNorm: TaxiReferralWithdrawStatus =
          docItem.status === 'Paid' ||
          docItem.status === 'Paid to Bank' ||
          docItem.status === 'completed'
            ? 'Paid'
            : docItem.status === 'Rejected' || docItem.status === 'cancelled'
              ? 'Rejected'
              : docItem.status === 'Approved' || docItem.status === 'Accepted'
                ? 'Approved'
                : 'Pending';
        const methodNorm: TaxiReferralWithdrawMethod =
          docItem.destinationType === 'Bank Transfer' ||
          docItem.destinationType === 'Mobile Account' ||
          docItem.destinationType === 'Smart Choice Wallet'
            ? docItem.destinationType
            : 'Bank Transfer';
        const rawDoc = docItem as unknown as Record<string, unknown>;
        const docEmail = String(rawDoc.userEmail || rawDoc.partnerEmail || '').trim();
        const docIdNum = String(rawDoc.partnerIdNumber || rawDoc.idNumber || '').trim();
        taxiWithdraws.push({
          id: docItem.orderId,
          userKey: docItem.userUid,
          userName: docItem.userName || 'Customer',
          userPhone: docItem.userMobile || '—',
          ...(docEmail ? { userEmail: docEmail } : {}),
          ...(docIdNum ? { userIdNumber: docIdNum } : {}),
          referralCode: docItem.referralCode || 'SC-REF',
          amountAed: Number(docItem.amount || 0),
          method: methodNorm,
          accountDetail: docItem.accountDetail || docItem.providerName || '—',
          status: statusNorm,
          ...(docItem.adminNote ? { adminNote: docItem.adminNote } : {}),
          createdAt: createdAtIso,
          updatedAt: updatedAtIso,
        });
      } else if (docItem.withdrawScope === 'partner_payout') {
        const rawDoc = docItem as unknown as Record<string, unknown>;
        const svcIdRaw = (docItem.serviceId || 'drive').toLowerCase();
        const safeSvcId: AppServiceId =
          svcIdRaw === 'eats' ||
          svcIdRaw === 'mart' ||
          svcIdRaw === 'marketplace' ||
          svcIdRaw === 'homeservices' ||
          svcIdRaw === 'spa'
            ? svcIdRaw
            : 'drive';
        const statusNorm: PartnerWithdrawalRequest['status'] =
          docItem.status === 'Paid to Bank' || docItem.status === 'Paid'
            ? 'Paid to Bank'
            : docItem.status === 'Partially Paid'
              ? 'Partially Paid'
              : 'Pending';
        const resolvedMobile = String(rawDoc.partnerMobile || docItem.userMobile || '').trim();
        const resolvedEmail = String(rawDoc.partnerEmail || docItem.userEmail || '').trim();
        const resolvedIdNum = String(rawDoc.partnerIdNumber || rawDoc.idNumber || '').trim();
        partnerWithdraws.push({
          id: docItem.orderId,
          serviceId: safeSvcId,
          rawServiceId: docItem.rawServiceId || safeSvcId,
          partnerId: docItem.partnerId || docItem.userUid,
          partnerName: docItem.partnerName || docItem.userName || 'Partner',
          ...(resolvedMobile ? { partnerMobile: resolvedMobile } : {}),
          ...(resolvedEmail ? { partnerEmail: resolvedEmail } : {}),
          ...(resolvedIdNum ? { partnerIdNumber: resolvedIdNum } : {}),
          countryCode: (docItem.countryCode || 'AE').toUpperCase(),
          amount: Number(docItem.amount || 0),
          originalAmount: Number(docItem.amount || 0),
          paidAmount: Number(docItem.paidAmount ?? 0),
          remainingAmount:
            typeof docItem.remainingAmount === 'number'
              ? docItem.remainingAmount
              : Number(docItem.amount || 0),
          paymentHistory: [],
          destinationType: docItem.destinationType === 'Mobile Pay' ? 'Mobile Pay' : 'Bank',
          providerName: docItem.providerName || docItem.paymentMethod || 'Bank Transfer',
          accountDetail: docItem.accountDetail || docItem.userMobile || '—',
          status: statusNorm,
          createdAt: docItem.time || createdAtIso,
          createdAtIso,
        });
      } else {
        const statusNorm: SuperAppCustomerWithdrawRecord['status'] =
          docItem.status === 'Accepted' ||
          docItem.status === 'Approved' ||
          docItem.status === 'Paid' ||
          docItem.status === 'completed'
            ? 'Accepted'
            : docItem.status === 'Rejected' || docItem.status === 'cancelled'
              ? 'Rejected'
              : 'Pending';
        const methodNorm: SuperAppCustomerWithdrawRecord['method'] =
          docItem.destinationType === 'Mobile Payment' || docItem.destinationType === 'Global Payment'
            ? docItem.destinationType
            : 'Bank Account';
        customerWithdraws.push({
          id: docItem.orderId,
          serviceId: docItem.serviceId || 'wallet',
          customerId: docItem.userUid,
          customerName: docItem.userName || 'Customer',
          customerMobile: docItem.userMobile || undefined,
          countryCode: (docItem.countryCode || 'AE').toUpperCase(),
          method: methodNorm,
          provider: docItem.providerName || docItem.paymentMethod || 'Bank Transfer',
          accountRef: docItem.accountDetail || docItem.userMobile || '—',
          amount: Number(docItem.amount || 0),
          date: docItem.time || createdAtIso,
          createdAtIso,
          updatedAtIso,
          status: statusNorm,
          ...(docItem.adminNote ? { adminNote: docItem.adminNote } : {}),
        });
      }
      continue;
    }

    const rawCloudPid = String(docItem.providerId || docItem.partnerId || docItem.partnerUid || '').trim();
    if (rawCloudPid.toLowerCase() === 'ahmed123456789') {
      continue;
    }
    const validSvc = normalizeBookingServiceId(docItem.serviceId || 'drive');
    const financeSvc: AppServiceId =
      validSvc === 'eats' ||
      validSvc === 'mart' ||
      validSvc === 'marketplace' ||
      validSvc === 'homeservices' ||
      validSvc === 'spa'
        ? validSvc
        : 'drive';
    const mappedStatus = mapCloudOrderStatusToBookingStatus(docItem.status);
    const amount = Number(docItem.amount || 0);
    const commPct = typeof docItem.commissionPct === 'number' ? docItem.commissionPct : 10;
    const eatsCommissionAmount = Math.round(((amount * commPct) / 100) * 100) / 100;
    const partnerEarningAmount = Math.round(Math.max(0, amount - eatsCommissionAmount) * 100) / 100;
    const payMethod = (docItem.paymentMethod || 'Card') as ServiceFinanceOrderRecord['paymentMethod'];
    const cleanCloudPid = isPlaceholderOrOpenPartnerId(rawCloudPid) ? '' : rawCloudPid;

    serviceOrders.push({
      id: docItem.orderId,
      serviceId: financeSvc,
      rawServiceId: docItem.rawServiceId || validSvc,
      customerName: docItem.userName || 'Customer',
      customerPhone: docItem.userMobile || '—',
      customerAddress: docItem.customerAddress || docItem.orderCity || 'City Location',
      partnerId: cleanCloudPid,
      partnerName: docItem.partnerName || `${validSvc.toUpperCase()} Partner`,
      ...(cleanCloudPid ? { providerId: cleanCloudPid } : {}),
      summary: docItem.summary || docItem.serviceName || `${validSvc.toUpperCase()} Order`,
      amount,
      paymentMethod: payMethod,
      collectedPaymentType:
        docItem.collectedPaymentType ||
        (/cash|cod/i.test(payMethod) ? 'CASH' : /card|apple pay/i.test(payMethod) ? 'CARD' : 'ONLINE'),
      paymentClearStatus: docItem.paymentClearStatus || 'Pending',
      advancePaidAmount: 0,
      remainingDueAmount: amount,
      platformCollectedByEats: !/cash|cod/i.test(payMethod),
      collectionMode: /cash|cod/i.test(payMethod) ? 'cash_in_hand' : 'online_to_eats',
      commissionPct: commPct,
      eatsCommissionAmount,
      partnerEarningAmount,
      flowStageIndex:
        typeof docItem.flowStageIndex === 'number'
          ? docItem.flowStageIndex
          : mappedStatus === 'completed'
            ? 5
            : mappedStatus === 'cancelled'
              ? 0
              : mappedStatus === 'accepted'
                ? 1
                : 0,
      flowStageLabel:
        docItem.flowStageLabel ||
        (mappedStatus === 'completed'
          ? 'Completed'
          : mappedStatus === 'cancelled'
            ? 'Cancelled'
            : mappedStatus === 'accepted'
              ? 'Accepted'
              : 'Order Placed'),
      bookingStatus: mappedStatus,
      payoutStatus:
        (docItem.payoutStatus as ServiceFinanceOrderRecord['payoutStatus']) ||
        (mappedStatus === 'completed' ? 'Paid to Bank' : 'In Partner Wallet'),
      countryCode: (docItem.countryCode || 'AE').toUpperCase(),
      orderCountry: docItem.orderCountry,
      orderCity: docItem.orderCity,
      vehicleType: docItem.vehicleType,
      vehicleLabel: docItem.vehicleLabel,
      plateNumber: docItem.plateNumber,
      category: docItem.category,
      fulfillmentType:
        docItem.fulfillmentType === 'delivery' || docItem.fulfillmentType === 'pickup'
          ? docItem.fulfillmentType
          : undefined,
      deliveryCharge: docItem.deliveryCharge,
      distanceKm: docItem.distanceKm,
      createdAt: docItem.time || createdAtIso,
      createdAtIso,
    });
  }

  if (customerWithdraws.length > 0) {
    mergeFirestoreCustomerWithdraws(customerWithdraws);
  }
  if (taxiWithdraws.length > 0) {
    mergeFirestoreTaxiReferralWithdrawals(taxiWithdraws);
  }
  if (partnerWithdraws.length > 0 && remoteFinanceCallbacks.mergeWithdrawal) {
    for (const pw of partnerWithdraws) {
      remoteFinanceCallbacks.mergeWithdrawal(pw);
    }
  }
  if (serviceOrders.length > 0) {
    const batchRunner = remoteFinanceCallbacks.runBatched ?? ((fn: () => void) => fn());
    batchRunner(() => {
      for (const ord of serviceOrders) {
        const nextSig = buildOrderStateSignature(ord);
        const prevSig = knownServerOrderStates.get(ord.id);
        if (prevSig === nextSig) continue;
        const type: 'created' | 'updated' = prevSig !== undefined ? 'updated' : 'created';
        dispatchIncomingEvent(type, ord, undefined, { notifyUi: false });
      }
    });
  }

  return {
    ordersCount: serviceOrders.length,
    withdrawalsCount: customerWithdraws.length + taxiWithdraws.length + partnerWithdraws.length,
  };
}

export async function hydrateFirestoreOrdersForAdmin(): Promise<{
  totalDocs: number;
  ordersCount: number;
  withdrawalsCount: number;
}> {
  if (typeof window === 'undefined') {
    return { totalDocs: 0, ordersCount: 0, withdrawalsCount: 0 };
  }
  try {
    const docs = await fetchFirestoreOrdersForAdmin();
    const res = mergeFirestoreOrdersIntoStores(docs);
    return { totalDocs: docs.length, ...res };
  } catch {
    return { totalDocs: 0, ordersCount: 0, withdrawalsCount: 0 };
  }
}

export function startAdminFirestoreOrdersListener(): () => void {
  if (typeof window === 'undefined') return () => {};
  return subscribeFirestoreOrdersForAdmin((docs) => {
    mergeFirestoreOrdersIntoStores(docs);
  });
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
        .filter((item) => Boolean(item.id && item.name))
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

export async function cleanupInvalidFirestoreRecords(): Promise<{
  deletedFakeBookings: number;
  deletedFakeOrders: number;
  deletedEmptyPartners: number;
  deletedOrphanPartnerDocs: number;
}> {
  const result = {
    deletedFakeBookings: 0,
    deletedFakeOrders: 0,
    deletedEmptyPartners: 0,
    deletedOrphanPartnerDocs: 0,
  };
  if (typeof window === 'undefined' || !isVerifiedFirebaseUser() || !auth.currentUser) {
    return result;
  }

  // Purge localStorage copies of Ahmed123456789
  try {
    const rawFin = window.localStorage.getItem('sc_service_finance_v1');
    if (rawFin && rawFin.includes('Ahmed123456789')) {
      const parsed = JSON.parse(rawFin) as { orders?: Array<{ providerId?: string; partnerId?: string }>; [k: string]: unknown };
      if (Array.isArray(parsed.orders)) {
        parsed.orders = parsed.orders.filter(
          (o) =>
            String(o.providerId || '').trim().toLowerCase() !== 'ahmed123456789' &&
            String(o.partnerId || '').trim().toLowerCase() !== 'ahmed123456789'
        );
        window.localStorage.setItem('sc_service_finance_v1', JSON.stringify(parsed));
        window.dispatchEvent(new CustomEvent('sc-service-finance-updated'));
      }
    }
  } catch {
    // ignore local cleanup errors
  }

  try {
    // 1. Delete test/fake bookings where providerId or partnerId == "Ahmed123456789"
    const [bProvSnap, bPartSnap] = await Promise.all([
      getDocs(query(collection(db, 'bookings'), where('providerId', '==', 'Ahmed123456789'), limit(100))).catch(() => null),
      getDocs(query(collection(db, 'bookings'), where('partnerId', '==', 'Ahmed123456789'), limit(100))).catch(() => null),
    ]);
    const deletedBookingRefs = new Set<string>();
    for (const snap of [bProvSnap, bPartSnap]) {
      if (!snap) continue;
      for (const d of snap.docs) {
        if (deletedBookingRefs.has(d.id)) continue;
        deletedBookingRefs.add(d.id);
        await deleteDoc(d.ref)
          .then(() => {
            result.deletedFakeBookings += 1;
          })
          .catch(() => {});
      }
    }

    // 2. Delete test/fake orders where providerId or partnerId == "Ahmed123456789"
    const [oProvSnap, oPartSnap] = await Promise.all([
      getDocs(query(collection(db, 'orders'), where('providerId', '==', 'Ahmed123456789'), limit(100))).catch(() => null),
      getDocs(query(collection(db, 'orders'), where('partnerId', '==', 'Ahmed123456789'), limit(100))).catch(() => null),
    ]);
    const deletedOrderRefs = new Set<string>();
    for (const snap of [oProvSnap, oPartSnap]) {
      if (!snap) continue;
      for (const d of snap.docs) {
        if (deletedOrderRefs.has(d.id)) continue;
        deletedOrderRefs.add(d.id);
        await deleteDoc(d.ref)
          .then(() => {
            result.deletedFakeOrders += 1;
          })
          .catch(() => {});
      }
    }

    // 3. Delete empty placeholder documents in `partners`
    const partnersSnap = await getDocs(query(collection(db, 'partners'), limit(300))).catch(() => null);
    const existingPartnerIds = new Set<string>();
    if (partnersSnap) {
      for (const pDoc of partnersSnap.docs) {
        const d = pDoc.data() as Record<string, unknown>;
        const hasName = typeof d.name === 'string' && d.name.trim().length > 0;
        const hasService = typeof d.serviceId === 'string' && d.serviceId.trim().length > 0;
        if (pDoc.id.startsWith('draft_') || (!hasName && !hasService)) {
          await deleteDoc(pDoc.ref)
            .then(() => {
              result.deletedEmptyPartners += 1;
            })
            .catch(() => {});
        } else {
          existingPartnerIds.add(pDoc.id);
        }
      }
    }

    // 4. Delete orphan subcollection docs under partners/{id}/documents/* where parent doesn't exist
    const docsGroupSnap = await getDocs(query(collectionGroup(db, 'documents'), limit(300))).catch(() => null);
    if (docsGroupSnap) {
      for (const childSnap of docsGroupSnap.docs) {
        const parentRef = childSnap.ref.parent.parent;
        const parentCollection = parentRef?.parent?.id;
        if (!parentRef || parentCollection !== 'partners') continue;
        const parentId = parentRef.id;
        let parentMissing = parentId.startsWith('draft_') || !existingPartnerIds.has(parentId);
        if (parentMissing && !parentId.startsWith('draft_')) {
          const checkParent = await getDoc(parentRef).catch(() => null);
          if (checkParent?.exists()) {
            existingPartnerIds.add(parentId);
            parentMissing = false;
          }
        }
        if (parentMissing) {
          await deleteDoc(childSnap.ref)
            .then(() => {
              result.deletedOrphanPartnerDocs += 1;
            })
            .catch(() => {});
        }
      }
    }
  } catch {
    // non-fatal admin cleanup
  }

  return result;
}
