import { useEffect, useState } from 'react';
import {
  collection,
  doc,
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
  findPartnerAccountById,
  getAuthSession,
  getPartnerAccounts,
  updatePartnerAccountApproval,
  updatePartnerAccountFromAdmin,
  type PartnerAccount,
} from './authStorage';
import {
  getCountryDisplayName,
  haversineKm,
  inferCountryIso,
  isSameCountry,
  normalizeCountryIso,
  resolveCityCoordinates,
  vehiclesStrictlyMatch,
} from './countryMatching';
import {
  getLiveFirestorePartners,
  patchPartnerApprovalOnServer,
  patchServiceOrderOnServer,
  upsertPartnerDirectoryToFirestore,
} from './realtimeOrderSync';
import type { ServiceFinanceOrderRecord } from './serviceFinanceTypes';
import { ensureOrderGroupChatRoom, sendOrderGroupChatMessage } from './orderGroupChatStore';
import { subscribeSseEvents, subscribeSseReconnect } from './sharedSseClient';
import { getServiceRadiusKm } from './zoneControlStore';
import deliveryBoyBikeImg from '../assets/images/delivery_boy_rider_bike_1795948774983.jpg';

export type DeliveryCommissionMode = 'percentage' | 'fixed';

export type DeliverySosReason =
  | 'Accident'
  | 'Robbery'
  | 'Bike Breakdown'
  | 'Medical'
  | 'Other';

export interface DeliverySosAlert {
  id: string;
  riderId: string;
  riderUid?: string;
  riderName: string;
  riderIdNumber: string;
  riderMobile: string;
  countryCode: string;
  lat: number;
  lng: number;
  address: string;
  reason: DeliverySosReason;
  note?: string;
  status: 'Pending' | 'Resolved';
  resolvedBy?: string;
  resolvedAtIso?: string;
  createdAt: string;
  createdAtIso: string;
}

export interface DeliveryRiderReview {
  id: string;
  orderId: string;
  customerName: string;
  stars: number;
  comment: string;
  createdAt: string;
  createdAtIso: string;
}

export interface DeliveryShiftDaySummary {
  id: string;
  riderId: string;
  riderUid?: string;
  riderName: string;
  countryCode: string;
  dateKey: string; // YYYY-MM-DD
  onlineTimeIso?: string;
  offlineTimeIso?: string;
  totalDutySeconds: number;
  totalKm: number;
  totalOrders: number;
  updatedAtIso: string;
}

export interface DeliveryFraudAlert {
  id: string;
  riderId: string;
  riderUid?: string;
  riderName: string;
  countryCode: string;
  type: 'fake_gps' | 'pickup_geofence' | 'delivery_geofence';
  message: string;
  orderId?: string;
  lat?: number;
  lng?: number;
  distanceMeters?: number;
  createdAt: string;
  createdAtIso: string;
}

export interface DeliveryAccidentReport {
  id: string;
  riderId: string;
  riderUid?: string;
  riderName: string;
  riderIdNumber?: string;
  riderMobile: string;
  countryCode: string;
  lat: number;
  lng: number;
  locationText: string;
  description: string;
  photos: string[]; // up to 4 photos
  status: 'Pending' | 'Helped' | 'Insurance Claimed';
  insuranceClaimAmount: number;
  adminNotes?: string;
  createdAt: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface DeliveryAdminSettings {
  baseFare: number;
  perKmRate: number;
  minCharge: number;
  maxCharge: number;
  commissionType: DeliveryCommissionMode;
  commissionValue: number;
  cashLimit: number;
  // Emergency, Fraud/Geofence, Penalty, Incentive & Rating Thresholds
  emergencyPhone: string;
  geofenceRadiusMeters: number;
  rejectOrderFine: number;
  cancelAcceptedOrderFine: number;
  lateDeliveryFine: number;
  lateThresholdMinutes: number;
  dailyTargetOrders: number;
  dailyTargetBonus: number;
  weeklyTargetOrders: number;
  weeklyTargetBonus: number;
  nightRainBonusPerOrder: number;
  rainModeActive: boolean;
  weekendBonusPerOrder: number;
  lowRatingThreshold: number;
  // Batch Delivery Settings
  batchEnabled: boolean;
  maxBatchOrders: number;
  maxBatchDistanceKm: number;
  updatedAtIso?: string;
}

export interface DeliveryRiderProfile {
  id: string;
  idAccountNumber?: string;
  riderUid?: string;
  name: string;
  idNumber: string;
  mobile: string;
  whatsappNumber?: string;
  email?: string;
  photoUrl: string;
  countryCode: string;
  city: string;
  area: string;
  lat: number;
  lng: number;
  vehicleType: string;
  plateNumber?: string;
  isOnline: boolean;
  approvalStatus: 'approved' | 'pending' | 'rejected' | 'blocked';
  isAutoBlocked: boolean;
  blockedReason?: string;
  activeOrderId?: string;
  // Rating & Reviews
  averageRating?: number;
  ratingCount?: number;
  ratingSum?: number;
  reviews?: DeliveryRiderReview[];
  // Shift & Incentive counters
  currentShiftStartIso?: string;
  lastOnlineAtIso?: string;
  lastOfflineAtIso?: string;
  totalDutySecondsToday?: number;
  totalKmToday?: number;
  ordersToday?: number;
  dutyDateKey?: string;
  weeklyOrdersCount?: number;
  weeklyDateKey?: string;
  lastDailyBonusDateKey?: string;
  lastWeeklyBonusDateKey?: string;
  lastGpsFix?: {
    lat: number;
    lng: number;
    timestampMs: number;
    accuracy: number;
  };
  createdAtIso: string;
  updatedAtIso: string;
}

export interface DeliveryWalletAccount {
  riderId: string;
  riderUid?: string;
  riderName: string;
  riderIdNumber?: string;
  countryCode: string;
  cashInHand: number;
  totalCashCollected: number;
  myEarning: number;
  totalBonus: number;
  totalPenalties: number;
  cardEarnings: number;
  companyDue: number;
  totalPaidToCompany: number;
  totalAdjustedFromCard: number;
  lastAutoAdjustAmount?: number;
  lastAutoAdjustAtIso?: string;
  lastAutoAdjustMessage?: string;
  isBlocked: boolean;
  updatedAtIso: string;
}

export type DeliveryLedgerEntryType =
  | 'cash_collected'
  | 'card_earning'
  | 'card_auto_adjust'
  | 'bank_deposit_approved'
  | 'office_cash_drop'
  | 'bonus_earned'
  | 'penalty_fine';

export interface DeliveryCashLedgerEntry {
  id: string;
  riderId: string;
  riderName: string;
  countryCode: string;
  orderId?: string;
  sourceServiceId?: 'eats' | 'mart' | 'marketplace';
  type: DeliveryLedgerEntryType;
  cashAmount: number;
  riderEarning: number;
  companyDueDelta: number;
  adjustedAmount?: number;
  paymentMethod:
    | 'CASH'
    | 'CARD'
    | 'ONLINE'
    | 'Bank Transfer'
    | 'Cash Deposit'
    | 'Office Cash Drop'
    | 'Wallet Bonus'
    | 'Penalty Deduction';
  receiptPhotoUrl?: string;
  note: string;
  createdAt: string;
  createdAtIso: string;
}

export interface DeliveryDepositReceipt {
  id: string;
  riderId: string;
  riderName: string;
  riderIdNumber: string;
  countryCode: string;
  amount: number;
  paymentMethod: 'Bank Transfer' | 'Cash Deposit';
  bankAccountId?: string;
  bankAccountLabel?: string;
  receiptPhotoUrl: string;
  note?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  rejectReason?: string;
  reviewedBy?: string;
  reviewedAtIso?: string;
  createdAt: string;
  createdAtIso: string;
}

export type DeliveryDispatchOrderStage =
  | 'awaiting_store'
  | 'assigned'
  | 'picked_up'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface DeliveryDispatchOrder {
  id: string;
  sourceServiceId: 'eats' | 'mart' | 'marketplace';
  storePartnerId: string;
  storeName: string;
  storeAddress: string;
  storeLat: number;
  storeLng: number;
  customerName: string;
  customerPhone?: string;
  customerAddress: string;
  customerLat: number;
  customerLng: number;
  countryCode: string;
  summary: string;
  orderTotal: number;
  deliveryCharge: number;
  distanceKm: number;
  paymentMethod: string;
  isCashOrder: boolean;
  assignedRiderId: string;
  assignedRiderUid?: string;
  assignedRiderName: string;
  assignedRiderMobile?: string;
  assignedRiderPhoto?: string;
  assignedRiderVehicleType?: string;
  assignedRiderPlateNumber?: string;
  vehicleType?: string;
  stage: DeliveryDispatchOrderStage;
  status?: 'pending' | 'accepted' | 'picked_up' | 'out_for_delivery' | 'delivered' | 'cancelled';
  offeredRiderId?: string;
  offeredRiderUid?: string;
  offerExpiresAtIso?: string;
  rejectedRiderIds?: string[];
  timedOutRiderIds?: string[];
  needsAdminManualAssign?: boolean;
  cashCollectedRecorded?: boolean;
  cashCollectedAmount?: number;
  riderEarningAmount?: number;
  companyDueAdded?: number;
  cardAdjustedAmount?: number;
  assignedAtIso?: string;
  pickedUpAtIso?: string;
  deliveredAtIso?: string;
  batchId?: string;
  batchSequence?: number;
  createdAt: string;
  createdAtIso: string;
}

export interface DeliveryBatchOrderStop {
  id: string;
  orderId: string;
  kind: 'pickup' | 'drop';
  orderIndex: number;
  sequenceNumber: number;
  shortCode: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  completed: boolean;
  distanceFromPrevKm: number;
  cumulativeKm: number;
  phone?: string;
}

export interface DeliverySmartRoutePlan {
  riderId: string;
  riderName: string;
  originLat: number;
  originLng: number;
  stops: DeliveryBatchOrderStop[];
  remainingStops: DeliveryBatchOrderStop[];
  polyline: Array<{ lat: number; lng: number }>;
  totalDistanceKm: number;
  estimatedMinutes: number;
  nextStop: DeliveryBatchOrderStop | null;
  googleMapsUrl: string;
  summaryLabel: string;
}

export interface DeliveryBatchGroup {
  id: string;
  riderId: string;
  riderUid?: string;
  riderName: string;
  countryCode: string;
  orderIds: string[];
  status: 'active' | 'completed' | 'cancelled';
  totalDistanceKm: number;
  estimatedMinutes: number;
  totalRiderEarning: number;
  createdAt: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface DeliveryBoyStoreState {
  settings: DeliveryAdminSettings;
  riders: Record<string, DeliveryRiderProfile>;
  wallets: Record<string, DeliveryWalletAccount>;
  ledger: DeliveryCashLedgerEntry[];
  depositReceipts: DeliveryDepositReceipt[];
  dispatchOrders: Record<string, DeliveryDispatchOrder>;
  batches: Record<string, DeliveryBatchGroup>;
  sosAlerts: DeliverySosAlert[];
  accidentReports: DeliveryAccidentReport[];
  shiftLogs: DeliveryShiftDaySummary[];
  fraudAlerts: DeliveryFraudAlert[];
}

const STORAGE_KEY = 'sc_delivery_boy_store_v1';
const FINANCE_STORAGE_KEY = 'sc_service_finance_ledger_v1';
const ADMIN_PANEL_STORAGE_KEY = 'sc_super_admin_panel_v1';
const UPDATE_EVENT = 'sc-delivery-boy-store-updated';

export const DEFAULT_DELIVERY_SETTINGS: DeliveryAdminSettings = {
  baseFare: 8,
  perKmRate: 2.5,
  minCharge: 10,
  maxCharge: 60,
  commissionType: 'percentage',
  commissionValue: 20,
  cashLimit: 500,
  emergencyPhone: '+971 50 999 0000',
  geofenceRadiusMeters: 20000,
  rejectOrderFine: 5,
  cancelAcceptedOrderFine: 10,
  lateDeliveryFine: 5,
  lateThresholdMinutes: 30,
  dailyTargetOrders: 20,
  dailyTargetBonus: 50,
  weeklyTargetOrders: 100,
  weeklyTargetBonus: 200,
  nightRainBonusPerOrder: 3,
  rainModeActive: false,
  weekendBonusPerOrder: 2,
  lowRatingThreshold: 3.5,
  batchEnabled: true,
  maxBatchOrders: 3,
  maxBatchDistanceKm: 5,
};

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeEmergencyPhone(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^+\d\s\-()]/g, '').trim().slice(0, 32);
}

export function buildEmergencyTelHref(phone?: string | null): string {
  const cleaned = sanitizeEmergencyPhone(phone) || DEFAULT_DELIVERY_SETTINGS.emergencyPhone;
  const dialable = cleaned.replace(/[^+\d]/g, '');
  return dialable ? `tel:${dialable}` : 'tel:+971509990000';
}

function getIsoWeekKey(date = new Date()): string {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function isTestDeliveryOrder(input: {
  id?: string | null;
  orderId?: string | null;
  note?: string | null;
  summary?: string | null;
  customerName?: string | null;
  storeName?: string | null;
}): boolean {
  const id = String(input.orderId || input.id || '').trim();
  if (/^(TST|TEST|SMOKE|DEMO|MOCK)[-_]/i.test(id)) return true;
  const text = `${input.note || ''} ${input.summary || ''} ${input.customerName || ''} ${input.storeName || ''}`.toLowerCase();
  return /\b(smoke\s*test|test\s*order|test\s*delivery|debug\s*test|qa\s*test)\b/.test(text);
}

export function getRiderWalletTotalBalance(wallet: DeliveryWalletAccount): number {
  return roundMoney(
    (wallet.myEarning || 0) +
      (wallet.totalBonus || 0) -
      (wallet.totalPenalties || 0) -
      (wallet.companyDue || 0)
  );
}

function formatDisplayTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ADMIN_SYNC_EMAILS = new Set([
  'saminaqueen36@gmail.com',
  'muhammadfaisalshahzad4@gmail.com',
  'daralbathaa@gmail.com',
  'smartchoiceservice1@gmail.com',
]);

function isCurrentUserAdminEmail(): boolean {
  const u = auth.currentUser;
  return Boolean(u?.email && u.emailVerified && ADMIN_SYNC_EMAILS.has(u.email.toLowerCase()));
}

function deriveFallbackCustomerCoords(
  baseLat: number,
  baseLng: number,
  seed: string
): { lat: number; lng: number } {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const angle = ((h >>> 0) % 360) * (Math.PI / 180);
  const radiusDeg = 0.008 + (((h >>> 8) % 140) / 10000);
  return {
    lat: Number((baseLat + Math.cos(angle) * radiusDeg).toFixed(6)),
    lng: Number((baseLng + Math.sin(angle) * radiusDeg).toFixed(6)),
  };
}

function createInitialStoreState(): DeliveryBoyStoreState {
  const nowIso = new Date().toISOString();
  const todayKey = getLocalDateKey();
  const weekKey = getIsoWeekKey();
  const sampleRiderId = 'rider-ae-101';
  return {
    settings: { ...DEFAULT_DELIVERY_SETTINGS },
    riders: {
      [sampleRiderId]: {
        id: sampleRiderId,
        name: 'Bilal Ahmed Rider',
        idNumber: '784-1995-4421890-1',
        mobile: '+971 50 741 8820',
        email: 'bilal.rider@smartchoice.ae',
        photoUrl: deliveryBoyBikeImg,
        countryCode: 'AE',
        city: 'Dubai',
        area: 'Deira / Al Rigga',
        lat: 25.267,
        lng: 55.318,
        vehicleType: 'Delivery Bike',
        plateNumber: 'DXB-M-4481',
        isOnline: true,
        approvalStatus: 'approved',
        isAutoBlocked: false,
        averageRating: 4.9,
        ratingCount: 14,
        ratingSum: 68.6,
        reviews: [],
        currentShiftStartIso: nowIso,
        lastOnlineAtIso: nowIso,
        totalDutySecondsToday: 0,
        totalKmToday: 0,
        ordersToday: 0,
        dutyDateKey: todayKey,
        weeklyOrdersCount: 0,
        weeklyDateKey: weekKey,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      },
    },
    wallets: {
      [sampleRiderId]: {
        riderId: sampleRiderId,
        riderName: 'Bilal Ahmed Rider',
        riderIdNumber: '784-1995-4421890-1',
        countryCode: 'AE',
        cashInHand: 0,
        totalCashCollected: 0,
        myEarning: 0,
        totalBonus: 0,
        totalPenalties: 0,
        cardEarnings: 0,
        companyDue: 0,
        totalPaidToCompany: 0,
        totalAdjustedFromCard: 0,
        isBlocked: false,
        updatedAtIso: nowIso,
      },
    },
    ledger: [],
    depositReceipts: [],
    dispatchOrders: {},
    batches: {},
    sosAlerts: [],
    accidentReports: [],
    shiftLogs: [],
    fraudAlerts: [],
  };
}

function sanitizeSettings(raw?: Partial<DeliveryAdminSettings> | null): DeliveryAdminSettings {
  const baseFare = Math.max(0, roundMoney(Number(raw?.baseFare ?? DEFAULT_DELIVERY_SETTINGS.baseFare)));
  const perKmRate = Math.max(0, roundMoney(Number(raw?.perKmRate ?? DEFAULT_DELIVERY_SETTINGS.perKmRate)));
  const minCharge = Math.max(0, roundMoney(Number(raw?.minCharge ?? DEFAULT_DELIVERY_SETTINGS.minCharge)));
  const maxChargeRaw = Math.max(0, roundMoney(Number(raw?.maxCharge ?? DEFAULT_DELIVERY_SETTINGS.maxCharge)));
  const maxCharge = Math.max(minCharge, maxChargeRaw);
  const commissionType: DeliveryCommissionMode =
    raw?.commissionType === 'fixed' ? 'fixed' : 'percentage';
  const rawComm = Math.max(0, roundMoney(Number(raw?.commissionValue ?? DEFAULT_DELIVERY_SETTINGS.commissionValue)));
  const commissionValue = commissionType === 'percentage' ? Math.min(95, rawComm) : rawComm;
  const cashLimit = Math.max(0, roundMoney(Number(raw?.cashLimit ?? DEFAULT_DELIVERY_SETTINGS.cashLimit)));
  const cleanedEmergency = sanitizeEmergencyPhone(raw?.emergencyPhone);
  const emergencyPhone =
    cleanedEmergency.replace(/\D/g, '').length >= 5
      ? cleanedEmergency
      : DEFAULT_DELIVERY_SETTINGS.emergencyPhone;
  const parsedGeofence = Math.round(
    Number(raw?.geofenceRadiusMeters ?? DEFAULT_DELIVERY_SETTINGS.geofenceRadiusMeters)
  );
  const geofenceRadiusMeters = Math.max(
    25,
    parsedGeofence === 200 ? 20000 : parsedGeofence || 20000
  );
  const rejectOrderFine = Math.max(0, roundMoney(Number(raw?.rejectOrderFine ?? DEFAULT_DELIVERY_SETTINGS.rejectOrderFine)));
  const cancelAcceptedOrderFine = Math.max(0, roundMoney(Number(raw?.cancelAcceptedOrderFine ?? DEFAULT_DELIVERY_SETTINGS.cancelAcceptedOrderFine)));
  const lateDeliveryFine = Math.max(0, roundMoney(Number(raw?.lateDeliveryFine ?? DEFAULT_DELIVERY_SETTINGS.lateDeliveryFine)));
  const lateThresholdMinutes = Math.max(
    5,
    Math.round(Number(raw?.lateThresholdMinutes ?? DEFAULT_DELIVERY_SETTINGS.lateThresholdMinutes))
  );
  const dailyTargetOrders = Math.max(1, Math.round(Number(raw?.dailyTargetOrders ?? DEFAULT_DELIVERY_SETTINGS.dailyTargetOrders)));
  const dailyTargetBonus = Math.max(0, roundMoney(Number(raw?.dailyTargetBonus ?? DEFAULT_DELIVERY_SETTINGS.dailyTargetBonus)));
  const weeklyTargetOrders = Math.max(1, Math.round(Number(raw?.weeklyTargetOrders ?? DEFAULT_DELIVERY_SETTINGS.weeklyTargetOrders)));
  const weeklyTargetBonus = Math.max(0, roundMoney(Number(raw?.weeklyTargetBonus ?? DEFAULT_DELIVERY_SETTINGS.weeklyTargetBonus)));
  const nightRainBonusPerOrder = Math.max(0, roundMoney(Number(raw?.nightRainBonusPerOrder ?? DEFAULT_DELIVERY_SETTINGS.nightRainBonusPerOrder)));
  const rainModeActive = Boolean(raw?.rainModeActive ?? DEFAULT_DELIVERY_SETTINGS.rainModeActive);
  const weekendBonusPerOrder = Math.max(0, roundMoney(Number(raw?.weekendBonusPerOrder ?? DEFAULT_DELIVERY_SETTINGS.weekendBonusPerOrder)));
  const lowRatingThreshold = Math.min(
    4.9,
    Math.max(1, roundMoney(Number(raw?.lowRatingThreshold ?? DEFAULT_DELIVERY_SETTINGS.lowRatingThreshold)))
  );
  const batchEnabled =
    typeof raw?.batchEnabled === 'boolean'
      ? raw.batchEnabled
      : DEFAULT_DELIVERY_SETTINGS.batchEnabled;
  const maxBatchOrders = Math.min(
    6,
    Math.max(2, Math.round(Number(raw?.maxBatchOrders ?? DEFAULT_DELIVERY_SETTINGS.maxBatchOrders)))
  );
  const maxBatchDistanceKm = Math.min(
    50,
    Math.max(0.5, roundMoney(Number(raw?.maxBatchDistanceKm ?? DEFAULT_DELIVERY_SETTINGS.maxBatchDistanceKm)))
  );

  return {
    baseFare,
    perKmRate,
    minCharge,
    maxCharge,
    commissionType,
    commissionValue,
    cashLimit,
    emergencyPhone,
    geofenceRadiusMeters,
    rejectOrderFine,
    cancelAcceptedOrderFine,
    lateDeliveryFine,
    lateThresholdMinutes,
    dailyTargetOrders,
    dailyTargetBonus,
    weeklyTargetOrders,
    weeklyTargetBonus,
    nightRainBonusPerOrder,
    rainModeActive,
    weekendBonusPerOrder,
    lowRatingThreshold,
    batchEnabled,
    maxBatchOrders,
    maxBatchDistanceKm,
    ...(raw?.updatedAtIso ? { updatedAtIso: raw.updatedAtIso } : {}),
  };
}

function areDeliverySettingsDataEqual(
  a: DeliveryAdminSettings,
  b: DeliveryAdminSettings
): boolean {
  return (
    a.baseFare === b.baseFare &&
    a.perKmRate === b.perKmRate &&
    a.minCharge === b.minCharge &&
    a.maxCharge === b.maxCharge &&
    a.commissionType === b.commissionType &&
    a.commissionValue === b.commissionValue &&
    a.cashLimit === b.cashLimit &&
    a.emergencyPhone === b.emergencyPhone &&
    a.geofenceRadiusMeters === b.geofenceRadiusMeters &&
    a.rejectOrderFine === b.rejectOrderFine &&
    a.cancelAcceptedOrderFine === b.cancelAcceptedOrderFine &&
    a.lateDeliveryFine === b.lateDeliveryFine &&
    a.lateThresholdMinutes === b.lateThresholdMinutes &&
    a.dailyTargetOrders === b.dailyTargetOrders &&
    a.dailyTargetBonus === b.dailyTargetBonus &&
    a.weeklyTargetOrders === b.weeklyTargetOrders &&
    a.weeklyTargetBonus === b.weeklyTargetBonus &&
    a.nightRainBonusPerOrder === b.nightRainBonusPerOrder &&
    a.rainModeActive === b.rainModeActive &&
    a.weekendBonusPerOrder === b.weekendBonusPerOrder &&
    a.lowRatingThreshold === b.lowRatingThreshold &&
    a.batchEnabled === b.batchEnabled &&
    a.maxBatchOrders === b.maxBatchOrders &&
    a.maxBatchDistanceKm === b.maxBatchDistanceKm
  );
}

function isIncomingDeliverySettingsStale(
  localUpdatedAtIso?: string,
  incomingUpdatedAtIso?: string
): boolean {
  const localIso = typeof localUpdatedAtIso === 'string' ? localUpdatedAtIso.trim() : '';
  if (!localIso) return false;
  const incomingIso = typeof incomingUpdatedAtIso === 'string' ? incomingUpdatedAtIso.trim() : '';
  if (!incomingIso) return true;
  const localMs = Date.parse(localIso);
  const incomingMs = Date.parse(incomingIso);
  if (Number.isFinite(localMs) && Number.isFinite(incomingMs)) {
    return incomingMs < localMs;
  }
  return incomingIso < localIso;
}

function mergeIncomingDeliverySettings(
  prevSettings: DeliveryAdminSettings,
  incoming: Partial<DeliveryAdminSettings>
): DeliveryAdminSettings {
  if (isIncomingDeliverySettingsStale(prevSettings.updatedAtIso, incoming.updatedAtIso)) {
    return prevSettings;
  }
  const candidate = sanitizeSettings({
    ...prevSettings,
    ...incoming,
  });
  if (
    areDeliverySettingsDataEqual(prevSettings, candidate) &&
    (prevSettings.updatedAtIso || '') === (candidate.updatedAtIso || '')
  ) {
    return prevSettings;
  }
  return candidate;
}

let cachedDeliveryRaw: string | null = null;
let cachedDeliveryState: DeliveryBoyStoreState | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (!ev.key || ev.key === STORAGE_KEY) {
      cachedDeliveryRaw = null;
      cachedDeliveryState = null;
    }
  });
}

function safeReadStore(): DeliveryBoyStoreState {
  if (typeof window === 'undefined') return createInitialStoreState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const init = createInitialStoreState();
      const json = JSON.stringify(init);
      cachedDeliveryRaw = json;
      cachedDeliveryState = init;
      window.localStorage.setItem(STORAGE_KEY, json);
      return init;
    }
    if (cachedDeliveryState && cachedDeliveryRaw === raw) {
      return cachedDeliveryState;
    }
    const parsed = JSON.parse(raw) as Partial<DeliveryBoyStoreState>;
    const base = createInitialStoreState();
    const rawLedger = Array.isArray(parsed.ledger) ? parsed.ledger : [];
    const rawDispatch =
      parsed.dispatchOrders && typeof parsed.dispatchOrders === 'object'
        ? parsed.dispatchOrders
        : {};
    const rawWallets =
      parsed.wallets && typeof parsed.wallets === 'object' ? { ...parsed.wallets } : { ...base.wallets };

    // Remove test / smoke-test orders & ledger entries so real rider earnings stay accurate
    const cleanDispatchOrders: Record<string, DeliveryDispatchOrder> = {};
    const removedTestOrderIds = new Set<string>();
    const testOrderDeductionByRider: Record<string, { earning: number; cash: number; due: number }> = {};
    for (const [oid, ord] of Object.entries(rawDispatch)) {
      if (ord && isTestDeliveryOrder(ord)) {
        removedTestOrderIds.add(oid);
        const rid = ord.assignedRiderId;
        if (rid && ord.stage === 'delivered') {
          const acc = (testOrderDeductionByRider[rid] ||= { earning: 0, cash: 0, due: 0 });
          acc.earning += Number(ord.riderEarningAmount || 0);
          acc.cash += Number(ord.cashCollectedAmount || 0);
          acc.due += Number(ord.companyDueAdded || 0);
        }
        continue;
      }
      cleanDispatchOrders[oid] = ord;
    }

    const removedLedgerByRider = new Set<string>();
    const cleanLedger = rawLedger.filter((entry) => {
      if (!entry) return false;
      if (
        isTestDeliveryOrder({ orderId: entry.orderId, note: entry.note }) ||
        (entry.orderId && removedTestOrderIds.has(entry.orderId))
      ) {
        if (entry.riderId) {
          removedLedgerByRider.add(entry.riderId);
          const w = rawWallets[entry.riderId];
          if (w) {
            const nextW = { ...w };
            if (entry.type === 'bonus_earned') {
              nextW.totalBonus = Math.max(0, roundMoney((nextW.totalBonus || 0) - (entry.riderEarning || 0)));
            } else if (entry.type === 'penalty_fine') {
              nextW.totalPenalties = Math.max(0, roundMoney((nextW.totalPenalties || 0) - (entry.cashAmount || 0)));
            } else if (entry.type === 'cash_collected') {
              nextW.cashInHand = Math.max(0, roundMoney((nextW.cashInHand || 0) - (entry.cashAmount || 0)));
              nextW.totalCashCollected = Math.max(0, roundMoney((nextW.totalCashCollected || 0) - (entry.cashAmount || 0)));
              nextW.myEarning = Math.max(0, roundMoney((nextW.myEarning || 0) - (entry.riderEarning || 0)));
            } else if (entry.type === 'card_earning' || entry.type === 'card_auto_adjust') {
              nextW.myEarning = Math.max(0, roundMoney((nextW.myEarning || 0) - (entry.riderEarning || 0)));
              nextW.cardEarnings = Math.max(0, roundMoney((nextW.cardEarnings || 0) - (entry.riderEarning || 0)));
            }
            if (entry.companyDueDelta) {
              nextW.companyDue = Math.max(0, roundMoney((nextW.companyDue || 0) - entry.companyDueDelta));
            }
            rawWallets[entry.riderId] = nextW;
          }
        }
        return false;
      }
      return true;
    });

    // If test dispatch orders existed without matching ledger rows, subtract their earning/cash/due once
    for (const [rid, ded] of Object.entries(testOrderDeductionByRider)) {
      if (removedLedgerByRider.has(rid)) continue;
      const w = rawWallets[rid];
      if (!w) continue;
      rawWallets[rid] = {
        ...w,
        myEarning: Math.max(0, roundMoney((w.myEarning || 0) - ded.earning)),
        cashInHand: Math.max(0, roundMoney((w.cashInHand || 0) - ded.cash)),
        companyDue: Math.max(0, roundMoney((w.companyDue || 0) - ded.due)),
      };
    }

    const hydrated: DeliveryBoyStoreState = {
      settings: sanitizeSettings(parsed.settings),
      riders: parsed.riders && typeof parsed.riders === 'object' ? parsed.riders : base.riders,
      wallets: rawWallets,
      ledger: cleanLedger,
      depositReceipts: Array.isArray(parsed.depositReceipts) ? parsed.depositReceipts : [],
      dispatchOrders: cleanDispatchOrders,
      batches:
        parsed.batches && typeof parsed.batches === 'object'
          ? parsed.batches
          : {},
      sosAlerts: Array.isArray(parsed.sosAlerts) ? parsed.sosAlerts : [],
      accidentReports: Array.isArray(parsed.accidentReports) ? parsed.accidentReports : [],
      shiftLogs: Array.isArray(parsed.shiftLogs) ? parsed.shiftLogs : [],
      fraudAlerts: Array.isArray(parsed.fraudAlerts) ? parsed.fraudAlerts : [],
    };
    cachedDeliveryRaw = raw;
    cachedDeliveryState = hydrated;
    return hydrated;
  } catch {
    return createInitialStoreState();
  }
}

const DELIVERY_BROADCAST_CHANNEL = 'sc_delivery_sync_v1';
let deliveryBroadcastInstance: BroadcastChannel | null = null;
const notifiedAssignedOrderIds = new Set<string>();

function getDeliveryBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!deliveryBroadcastInstance) {
    try {
      deliveryBroadcastInstance = new BroadcastChannel(DELIVERY_BROADCAST_CHANNEL);
    } catch {
      return null;
    }
  }
  return deliveryBroadcastInstance;
}

function safeWriteStore(
  next: DeliveryBoyStoreState,
  options?: { skipBroadcast?: boolean }
): void {
  if (typeof window === 'undefined') return;
  try {
    const json = JSON.stringify(next);
    cachedDeliveryRaw = json;
    cachedDeliveryState = next;
    window.localStorage.setItem(STORAGE_KEY, json);
  } catch {
    cachedDeliveryRaw = null;
    cachedDeliveryState = next;
  }
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
  if (!options?.skipBroadcast) {
    try {
      getDeliveryBroadcastChannel()?.postMessage({
        type: 'delivery-store-sync',
        at: Date.now(),
      });
    } catch {
      // ignore broadcast errors
    }
  }
}

export function getDeliveryBoyStoreState(): DeliveryBoyStoreState {
  return safeReadStore();
}

export function updateDeliveryBoyStoreState(
  updater: (prev: DeliveryBoyStoreState) => DeliveryBoyStoreState
): DeliveryBoyStoreState {
  const prev = safeReadStore();
  const next = updater(prev);
  if (next === prev) return prev;
  safeWriteStore(next);
  return next;
}

export function useDeliveryBoyStore(): DeliveryBoyStoreState {
  const [state, setState] = useState<DeliveryBoyStoreState>(() => safeReadStore());
  useEffect(() => {
    const refresh = () => setState(safeReadStore());
    window.addEventListener(UPDATE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(UPDATE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return state;
}

export function getDeliveryAdminSettings(): DeliveryAdminSettings {
  return safeReadStore().settings;
}

export function calculateDeliveryCharge(
  distanceKm: number,
  settingsOverride?: DeliveryAdminSettings
): number {
  const cfg = settingsOverride ?? getDeliveryAdminSettings();
  const safeKm = Math.max(0.5, Number.isFinite(distanceKm) ? distanceKm : 3);
  const raw = cfg.baseFare + safeKm * cfg.perKmRate;
  const clamped = Math.min(cfg.maxCharge, Math.max(cfg.minCharge, raw));
  return roundMoney(clamped);
}

/**
 * Hidden Commission Calculation:
 * NEVER expose commission % or fixed deduction to Rider or Customer UI.
 */
export function calculateRiderDeliveryEarning(
  deliveryCharge: number,
  settingsOverride?: DeliveryAdminSettings
): number {
  const cfg = settingsOverride ?? getDeliveryAdminSettings();
  const safeFee = Math.max(0, roundMoney(deliveryCharge));
  if (safeFee <= 0) return 0;
  const hiddenCommission =
    cfg.commissionType === 'fixed'
      ? Math.min(safeFee, cfg.commissionValue)
      : roundMoney((safeFee * cfg.commissionValue) / 100);
  return roundMoney(Math.max(0, safeFee - hiddenCommission));
}

function isRiderBlockedByDue(companyDue: number, cashLimit: number): boolean {
  if (cashLimit <= 0) return false;
  return roundMoney(companyDue) >= roundMoney(cashLimit);
}

function ensureWallet(
  wallets: Record<string, DeliveryWalletAccount>,
  rider: { id: string; name: string; idNumber?: string; countryCode: string },
  settings: DeliveryAdminSettings
): DeliveryWalletAccount {
  const existing = wallets[rider.id];
  if (existing) {
    return {
      ...existing,
      totalBonus: existing.totalBonus ?? 0,
      totalPenalties: existing.totalPenalties ?? 0,
    };
  }
  return {
    riderId: rider.id,
    riderName: rider.name || 'Delivery Rider',
    riderIdNumber: rider.idNumber || '',
    countryCode: normalizeCountryIso(rider.countryCode) || 'AE',
    cashInHand: 0,
    totalCashCollected: 0,
    myEarning: 0,
    totalBonus: 0,
    totalPenalties: 0,
    cardEarnings: 0,
    companyDue: 0,
    totalPaidToCompany: 0,
    totalAdjustedFromCard: 0,
    isBlocked: isRiderBlockedByDue(0, settings.cashLimit),
    updatedAtIso: new Date().toISOString(),
  };
}

export function getRiderWallet(riderId: string): DeliveryWalletAccount {
  const state = safeReadStore();
  if (state.wallets[riderId]) return state.wallets[riderId];
  const rider = state.riders[riderId];
  return ensureWallet(
    state.wallets,
    {
      id: riderId,
      name: rider?.name || 'Delivery Rider',
      idNumber: rider?.idNumber,
      countryCode: rider?.countryCode || 'AE',
    },
    state.settings
  );
}

function pushDeliveryDocToFirestore(
  colName: string,
  docId: string,
  data: Record<string, unknown>,
  options?: { skipOwnerUidStamp?: boolean; partialUpdateOnly?: boolean }
) {
  if (typeof window === 'undefined' || !auth.currentUser) return;
  const u = auth.currentUser;
  if (!u.emailVerified && !(u.phoneNumber && u.phoneNumber.length > 0)) return;
  const safeId = String(docId || '').replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  if (!safeId) return;
  const path = `${colName}/${safeId}`;
  const enriched: Record<string, unknown> = { ...data, updatedAt: serverTimestamp() };
  if (!options?.skipOwnerUidStamp) {
    const isAdminCaller = isCurrentUserAdminEmail();
    const storeSnapshot = safeReadStore();
    if (
      (colName === 'delivery_riders' ||
        colName === 'delivery_wallets' ||
        colName === 'delivery_cash_ledger' ||
        colName === 'delivery_deposit_receipts' ||
        colName === 'delivery_sos_alerts' ||
        colName === 'delivery_accident_reports' ||
        colName === 'delivery_shift_logs' ||
        colName === 'delivery_fraud_alerts' ||
        colName === 'delivery_batches') &&
      !enriched.riderUid
    ) {
      const targetRiderId =
        typeof enriched.riderId === 'string' && enriched.riderId
          ? enriched.riderId
          : safeId;
      const knownUid = storeSnapshot.riders[targetRiderId]?.riderUid;
      if (knownUid) {
        enriched.riderUid = knownUid;
      } else if (!isAdminCaller) {
        enriched.riderUid = u.uid;
      } else {
        enriched.riderUid = targetRiderId;
      }
    }
    if (colName === 'delivery_batches' && !enriched.createdByUid) {
      enriched.createdByUid = u.uid;
    }
    if (colName === 'delivery_dispatch_orders') {
      if (!enriched.createdByUid) {
        enriched.createdByUid = u.uid;
      }
      if (!enriched.assignedRiderUid) {
        const targetRiderId =
          typeof enriched.assignedRiderId === 'string' ? enriched.assignedRiderId : '';
        const knownUid = targetRiderId ? storeSnapshot.riders[targetRiderId]?.riderUid : undefined;
        if (knownUid) {
          enriched.assignedRiderUid = knownUid;
        } else if (!targetRiderId) {
          enriched.assignedRiderUid = 'unassigned';
        } else {
          enriched.assignedRiderUid = targetRiderId.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
        }
      }
    }
  }
  const writePromise = options?.partialUpdateOnly
    ? updateDoc(doc(db, colName, safeId), enriched)
    : setDoc(doc(db, colName, safeId), enriched, { merge: true });
  void writePromise.catch((err) => {
    const code = (err as { code?: string })?.code || '';
    if (options?.partialUpdateOnly && code.includes('not-found')) {
      return;
    }
    try {
      handleFirestoreError(err, options?.partialUpdateOnly ? OperationType.UPDATE : OperationType.WRITE, path);
    } catch {
      // handled gracefully
    }
  });
}

const notifiedOfferOrderIds = new Set<string>();

function stampDispatchAssignmentOnFinanceStorage(ord: Partial<DeliveryDispatchOrder> & { id: string }): void {
  if (typeof window === 'undefined') return;
  try {
    const rawFin = window.localStorage.getItem(FINANCE_STORAGE_KEY);
    if (!rawFin) return;
    const parsed = JSON.parse(rawFin) as { orders?: ServiceFinanceOrderRecord[] };
    if (!Array.isArray(parsed.orders)) return;
    let changed = false;
    const isAcceptedByRider = Boolean(ord.assignedRiderId) && ord.stage !== 'awaiting_store';
    const nextOrders = parsed.orders.map((finOrd) => {
      if (finOrd.id !== ord.id) return finOrd;
      const nextStageIndex =
        ord.stage === 'delivered'
          ? Math.max(finOrd.flowStageIndex || 0, 5)
          : ord.stage === 'out_for_delivery'
            ? Math.max(finOrd.flowStageIndex || 0, 4)
            : ord.stage === 'picked_up'
              ? Math.max(finOrd.flowStageIndex || 0, 3)
              : isAcceptedByRider
                ? Math.max(finOrd.flowStageIndex || 0, 2)
                : finOrd.flowStageIndex;
      const nextFlowLabel =
        isAcceptedByRider && ord.stage === 'assigned'
          ? 'Rider Assigned - Rider is on the way'
          : ord.stage === 'picked_up'
            ? 'Rider Picked Up Order'
            : ord.stage === 'out_for_delivery'
              ? 'Rider is on the way'
              : ord.stage === 'delivered'
                ? 'Delivered / Completed'
                : finOrd.flowStageLabel;
      const nextBookingStatus =
        ord.stage === 'delivered'
          ? ('completed' as const)
          : ord.stage === 'cancelled'
            ? ('cancelled' as const)
            : isAcceptedByRider
              ? ('in_progress' as const)
              : finOrd.bookingStatus;
      const desiredAssignedId = isAcceptedByRider ? (ord.assignedRiderId || '') : '';
      const desiredPhoto = isAcceptedByRider ? (ord.assignedRiderPhoto || finOrd.assignedRiderPhoto || '') : '';
      const desiredVeh = isAcceptedByRider ? (ord.assignedRiderVehicleType || finOrd.assignedRiderVehicleType || '') : '';
      const desiredPlate = isAcceptedByRider ? (ord.assignedRiderPlateNumber || finOrd.assignedRiderPlateNumber || '') : '';
      const same =
        (finOrd.assignedRiderId || '') === desiredAssignedId &&
        (finOrd.assignedRiderPhoto || '') === desiredPhoto &&
        (finOrd.assignedRiderVehicleType || '') === desiredVeh &&
        (finOrd.assignedRiderPlateNumber || '') === desiredPlate &&
        finOrd.deliveryDispatchStatus === ord.stage &&
        finOrd.flowStageIndex === nextStageIndex &&
        finOrd.flowStageLabel === nextFlowLabel;
      if (same) return finOrd;
      changed = true;
      return {
        ...finOrd,
        fulfillmentType: 'delivery' as const,
        ...(typeof ord.deliveryCharge === 'number' && ord.deliveryCharge > 0
          ? { deliveryCharge: ord.deliveryCharge }
          : {}),
        ...(typeof ord.distanceKm === 'number' && ord.distanceKm > 0
          ? { distanceKm: ord.distanceKm }
          : {}),
        ...(isAcceptedByRider
          ? {
              assignedRiderId: ord.assignedRiderId,
              assignedRiderName: ord.assignedRiderName || finOrd.assignedRiderName,
              assignedRiderMobile: ord.assignedRiderMobile || finOrd.assignedRiderMobile,
              assignedRiderPhoto: desiredPhoto,
              assignedRiderVehicleType: desiredVeh,
              assignedRiderPlateNumber: desiredPlate,
              flowStageLabel: nextFlowLabel,
              bookingStatus: nextBookingStatus,
            }
          : {
              assignedRiderId: '',
              assignedRiderName: '',
              assignedRiderMobile: '',
              assignedRiderPhoto: '',
              assignedRiderVehicleType: '',
              assignedRiderPlateNumber: '',
            }),
        ...(ord.stage ? { deliveryDispatchStatus: ord.stage } : {}),
        ...(nextStageIndex !== finOrd.flowStageIndex ? { flowStageIndex: nextStageIndex } : {}),
      };
    });
    if (changed) {
      window.localStorage.setItem(
        FINANCE_STORAGE_KEY,
        JSON.stringify({ ...parsed, orders: nextOrders })
      );
      window.dispatchEvent(new CustomEvent('sc-service-finance-updated'));
    }
    if (isAcceptedByRider || ord.stage === 'delivered' || ord.stage === 'cancelled') {
      const mappedSvcStatus =
        ord.stage === 'delivered'
          ? 'Completed'
          : ord.stage === 'cancelled'
            ? 'Cancelled'
            : 'In Progress';
      try {
        const rawSvc = window.localStorage.getItem('sc_service_orders_v1');
        if (rawSvc) {
          const svcList = JSON.parse(rawSvc) as Array<Record<string, unknown>>;
          if (Array.isArray(svcList) && svcList.some((x) => x.id === ord.id)) {
            window.localStorage.setItem(
              'sc_service_orders_v1',
              JSON.stringify(
                svcList.map((x) =>
                  x.id === ord.id ? { ...x, status: mappedSvcStatus } : x
                )
              )
            );
          }
        }
      } catch {
        // ignore
      }
      try {
        const rawMart = window.localStorage.getItem('sc_mart_orders_v1');
        if (rawMart) {
          const martList = JSON.parse(rawMart) as Array<Record<string, unknown>>;
          const mappedMartStatus =
            ord.stage === 'delivered'
              ? 'delivered'
              : ord.stage === 'out_for_delivery' || ord.stage === 'picked_up'
                ? 'out_for_delivery'
                : ord.stage === 'assigned'
                  ? 'dispatched'
                  : ord.stage === 'cancelled'
                    ? 'cancelled'
                    : undefined;
          if (
            mappedMartStatus &&
            Array.isArray(martList) &&
            martList.some((x) => x.id === ord.id && x.status !== mappedMartStatus)
          ) {
            window.localStorage.setItem(
              'sc_mart_orders_v1',
              JSON.stringify(
                martList.map((x) =>
                  x.id === ord.id ? { ...x, status: mappedMartStatus } : x
                )
              )
            );
          }
        }
      } catch {
        // ignore
      }
      window.dispatchEvent(new CustomEvent('sc-bookings-synced'));
    }
  } catch {
    // ignore storage sync errors
  }
}

function notifyDeliveryAssignmentIfForCurrentSession(dispatchOrder: DeliveryDispatchOrder): void {
  if (typeof window === 'undefined') return;
  if (dispatchOrder.stage === 'delivered' || dispatchOrder.stage === 'cancelled') return;

  const session = getAuthSession();
  const sessionRiderId = session?.partnersByService?.delivery?.id;
  const uid = auth.currentUser?.uid;

  // 1. Incoming 30s offer popup notification (only notify if within Admin's Delivery KM range)
  if (dispatchOrder.stage === 'awaiting_store' && dispatchOrder.offeredRiderId) {
    const isOfferedToMe =
      (sessionRiderId && dispatchOrder.offeredRiderId === sessionRiderId) ||
      (uid && dispatchOrder.offeredRiderUid === uid);
    const rejectedList = Array.isArray(dispatchOrder.rejectedRiderIds)
      ? dispatchOrder.rejectedRiderIds
      : [];
    const maxDelivKm = getServiceRadiusKm('delivery');
    const sessRiderObj = sessionRiderId ? safeReadStore().riders[sessionRiderId] : undefined;
    const riderDistOk =
      !sessRiderObj ||
      (haversineKm(dispatchOrder.storeLat, dispatchOrder.storeLng, sessRiderObj.lat, sessRiderObj.lng) <= maxDelivKm &&
        (Number(dispatchOrder.distanceKm) || 0) <= maxDelivKm);
    const riderCountryOk =
      !sessRiderObj || isSameCountry(dispatchOrder.countryCode, sessRiderObj.countryCode);
    const riderVehOk =
      !sessRiderObj ||
      !dispatchOrder.vehicleType ||
      vehiclesStrictlyMatch(dispatchOrder.vehicleType, sessRiderObj.vehicleType, 'delivery');
    if (
      isOfferedToMe &&
      riderDistOk &&
      riderCountryOk &&
      riderVehOk &&
      (!sessionRiderId || !rejectedList.includes(sessionRiderId))
    ) {
      const offerKey = `${dispatchOrder.id}:${dispatchOrder.offeredRiderId}:${dispatchOrder.offerExpiresAtIso || ''}`;
      if (!notifiedOfferOrderIds.has(offerKey)) {
        notifiedOfferOrderIds.add(offerKey);
        playRiderDispatchAlertTone();
        window.dispatchEvent(
          new CustomEvent('sc-delivery-offer-received', {
            detail: { dispatchOrder },
          })
        );
      }
    }
    return;
  }

  // 2. Confirmed assignment notification
  if (!dispatchOrder.assignedRiderId) return;
  const dedupeKey = `${dispatchOrder.id}:${dispatchOrder.assignedRiderId}`;
  if (notifiedAssignedOrderIds.has(dedupeKey)) return;

  const isMine =
    (sessionRiderId && dispatchOrder.assignedRiderId === sessionRiderId) ||
    (uid && dispatchOrder.assignedRiderUid === uid);
  if (!isMine) return;

  notifiedAssignedOrderIds.add(dedupeKey);
  playRiderDispatchAlertTone();
  window.dispatchEvent(
    new CustomEvent('sc-delivery-rider-assigned', {
      detail: { dispatchOrder },
    })
  );
}

function mergeRemoteDeliveryRiderIntoStore(raw: Partial<DeliveryRiderProfile> & { id: string }): void {
  if (!raw || !raw.id) return;
  updateDeliveryBoyStoreState((prev) => {
    const existing = prev.riders[raw.id];
    const incomingTime = Date.parse(raw.updatedAtIso || '') || 0;
    const existingTime = Date.parse(existing?.updatedAtIso || '') || 0;
    const preferIncoming = !existing || incomingTime >= existingTime;
    const stableUpdatedAt =
      incomingTime >= existingTime
        ? raw.updatedAtIso || existing?.updatedAtIso || new Date().toISOString()
        : existing?.updatedAtIso || new Date().toISOString();
    const merged: DeliveryRiderProfile = {
      ...(existing || ({} as DeliveryRiderProfile)),
      ...(preferIncoming ? raw : {}),
      id: raw.id,
      name: (preferIncoming ? raw.name : existing?.name) || raw.name || 'Delivery Rider',
      idNumber: (preferIncoming ? raw.idNumber : existing?.idNumber) || existing?.idNumber || raw.idNumber || '',
      mobile: (preferIncoming ? raw.mobile : existing?.mobile) || existing?.mobile || raw.mobile || '',
      photoUrl: (preferIncoming ? raw.photoUrl : existing?.photoUrl) || existing?.photoUrl || raw.photoUrl || deliveryBoyBikeImg,
      countryCode: normalizeCountryIso((preferIncoming ? raw.countryCode : existing?.countryCode) || raw.countryCode) || 'AE',
      city: (preferIncoming ? raw.city : existing?.city) || raw.city || 'Dubai',
      area: (preferIncoming ? raw.area : existing?.area) || raw.area || 'Main Area',
      lat: typeof (preferIncoming ? raw.lat : existing?.lat) === 'number' ? Number(preferIncoming ? raw.lat : existing?.lat) : 25.2048,
      lng: typeof (preferIncoming ? raw.lng : existing?.lng) === 'number' ? Number(preferIncoming ? raw.lng : existing?.lng) : 55.2708,
      vehicleType: (preferIncoming ? raw.vehicleType : existing?.vehicleType) || raw.vehicleType || 'Bike',
      isOnline:
        typeof (preferIncoming ? raw.isOnline : existing?.isOnline) === 'boolean'
          ? Boolean(preferIncoming ? raw.isOnline : existing?.isOnline)
          : false,
      approvalStatus:
        ((preferIncoming ? raw.approvalStatus : existing?.approvalStatus) as DeliveryRiderProfile['approvalStatus']) ||
        existing?.approvalStatus ||
        'approved',
      isAutoBlocked: Boolean(preferIncoming ? raw.isAutoBlocked ?? existing?.isAutoBlocked : existing?.isAutoBlocked),
      createdAtIso: existing?.createdAtIso || raw.createdAtIso || stableUpdatedAt,
      updatedAtIso: stableUpdatedAt,
    };
    if (existing && JSON.stringify(existing) === JSON.stringify(merged)) {
      return prev;
    }
    return {
      ...prev,
      riders: {
        ...prev.riders,
        [raw.id]: merged,
      },
    };
  });
}

function mergeRemoteDispatchOrderIntoStore(raw: Partial<DeliveryDispatchOrder> & { id: string }): void {
  if (!raw || !raw.id) return;
  let mergedResult: DeliveryDispatchOrder | undefined;
  updateDeliveryBoyStoreState((prev) => {
    const existing = prev.dispatchOrders[raw.id];
    const incomingStage = raw.stage;
    const merged: DeliveryDispatchOrder = {
      ...(existing || ({} as DeliveryDispatchOrder)),
      ...raw,
      id: raw.id,
      sourceServiceId:
        raw.sourceServiceId === 'eats' || raw.sourceServiceId === 'mart' || raw.sourceServiceId === 'marketplace'
          ? raw.sourceServiceId
          : existing?.sourceServiceId || 'eats',
      storePartnerId: raw.storePartnerId || existing?.storePartnerId || '',
      storeName: raw.storeName || existing?.storeName || 'Partner Store',
      storeAddress: raw.storeAddress || existing?.storeAddress || '',
      storeLat: typeof raw.storeLat === 'number' ? raw.storeLat : existing?.storeLat ?? 25.2048,
      storeLng: typeof raw.storeLng === 'number' ? raw.storeLng : existing?.storeLng ?? 55.2708,
      customerName: raw.customerName || existing?.customerName || 'Customer',
      customerAddress: raw.customerAddress || existing?.customerAddress || '',
      customerLat: typeof raw.customerLat === 'number' ? raw.customerLat : existing?.customerLat ?? 25.2148,
      customerLng: typeof raw.customerLng === 'number' ? raw.customerLng : existing?.customerLng ?? 55.2808,
      countryCode: normalizeCountryIso(raw.countryCode || existing?.countryCode) || 'AE',
      summary: raw.summary || existing?.summary || 'Delivery Order',
      orderTotal: typeof raw.orderTotal === 'number' ? raw.orderTotal : existing?.orderTotal ?? 0,
      deliveryCharge: typeof raw.deliveryCharge === 'number' ? raw.deliveryCharge : existing?.deliveryCharge ?? 8,
      distanceKm: typeof raw.distanceKm === 'number' ? raw.distanceKm : existing?.distanceKm ?? 3,
      paymentMethod: raw.paymentMethod || existing?.paymentMethod || 'Card',
      isCashOrder:
        typeof raw.isCashOrder === 'boolean'
          ? raw.isCashOrder
          : /cash|cod/i.test(raw.paymentMethod || existing?.paymentMethod || ''),
      assignedRiderId:
        typeof raw.assignedRiderId === 'string'
          ? raw.assignedRiderId
          : existing?.assignedRiderId || '',
      assignedRiderName:
        typeof raw.assignedRiderName === 'string'
          ? raw.assignedRiderName
          : existing?.assignedRiderName || '',
      assignedRiderMobile:
        raw.assignedRiderId === ''
          ? ''
          : typeof raw.assignedRiderMobile === 'string'
            ? raw.assignedRiderMobile
            : existing?.assignedRiderMobile || '',
      assignedRiderPhoto:
        raw.assignedRiderId === ''
          ? ''
          : typeof raw.assignedRiderPhoto === 'string'
            ? raw.assignedRiderPhoto
            : existing?.assignedRiderPhoto || '',
      assignedRiderVehicleType:
        raw.assignedRiderId === ''
          ? ''
          : typeof raw.assignedRiderVehicleType === 'string'
            ? raw.assignedRiderVehicleType
            : existing?.assignedRiderVehicleType || '',
      assignedRiderPlateNumber:
        raw.assignedRiderId === ''
          ? ''
          : typeof raw.assignedRiderPlateNumber === 'string'
            ? raw.assignedRiderPlateNumber
            : existing?.assignedRiderPlateNumber || '',
      ...(typeof raw.vehicleType === 'string' && raw.vehicleType
        ? { vehicleType: raw.vehicleType }
        : existing?.vehicleType
          ? { vehicleType: existing.vehicleType }
          : {}),
      stage:
        incomingStage &&
        !(
          existing &&
          (existing.stage === 'delivered' || existing.stage === 'cancelled') &&
          incomingStage !== 'delivered' &&
          incomingStage !== 'cancelled'
        )
          ? incomingStage
          : existing?.stage || 'awaiting_store',
      status:
        raw.status ||
        existing?.status ||
        (incomingStage === 'delivered' ||
        incomingStage === 'picked_up' ||
        incomingStage === 'out_for_delivery' ||
        incomingStage === 'cancelled'
          ? incomingStage
          : incomingStage === 'assigned'
            ? 'accepted'
            : 'pending'),
      offeredRiderId:
        typeof raw.offeredRiderId === 'string'
          ? raw.offeredRiderId
          : existing?.offeredRiderId || '',
      offeredRiderUid:
        typeof raw.offeredRiderUid === 'string'
          ? raw.offeredRiderUid
          : existing?.offeredRiderUid || '',
      offerExpiresAtIso:
        typeof raw.offerExpiresAtIso === 'string'
          ? raw.offerExpiresAtIso
          : existing?.offerExpiresAtIso || '',
      rejectedRiderIds: Array.isArray(raw.rejectedRiderIds)
        ? raw.rejectedRiderIds
        : existing?.rejectedRiderIds || [],
      timedOutRiderIds: Array.isArray(raw.timedOutRiderIds)
        ? raw.timedOutRiderIds
        : existing?.timedOutRiderIds || [],
      needsAdminManualAssign:
        typeof raw.needsAdminManualAssign === 'boolean'
          ? raw.needsAdminManualAssign
          : existing?.needsAdminManualAssign ?? false,
      createdAt: raw.createdAt || existing?.createdAt || formatDisplayTime(raw.createdAtIso || existing?.createdAtIso || new Date().toISOString()),
      createdAtIso: raw.createdAtIso || existing?.createdAtIso || new Date().toISOString(),
    };
    if (existing && JSON.stringify(existing) === JSON.stringify(merged)) {
      return prev;
    }
    mergedResult = merged;
    return {
      ...prev,
      dispatchOrders: {
        ...prev.dispatchOrders,
        [raw.id]: merged,
      },
    };
  });
  if (mergedResult) {
    stampDispatchAssignmentOnFinanceStorage(mergedResult);
    notifyDeliveryAssignmentIfForCurrentSession(mergedResult);
  }
}

function mergeRemoteBatchIntoStore(raw: Partial<DeliveryBatchGroup> & { id: string }): void {
  if (!raw || !raw.id) return;
  updateDeliveryBoyStoreState((prev) => {
    const existing = prev.batches[raw.id];
    const merged: DeliveryBatchGroup = {
      ...(existing || ({} as DeliveryBatchGroup)),
      ...raw,
      id: raw.id,
    };
    if (existing && JSON.stringify(existing) === JSON.stringify(merged)) {
      return prev;
    }
    return {
      ...prev,
      batches: {
        ...prev.batches,
        [raw.id]: merged,
      },
    };
  });
}

async function pushDeliveryRiderToServer(rider: DeliveryRiderProfile): Promise<void> {
  if (typeof window === 'undefined' || !rider?.id) return;
  try {
    const res = await fetch('/api/delivery/riders/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rider }),
    });
    if (!res.ok) return;
    const data = (await res.json().catch(() => null)) as {
      claimedOrders?: Array<Partial<DeliveryDispatchOrder> & { id: string }>;
    } | null;
    if (Array.isArray(data?.claimedOrders)) {
      data.claimedOrders.forEach((ord) => mergeRemoteDispatchOrderIntoStore(ord));
    }
  } catch {
    // non-fatal network sync
  }
}

async function pushDeliveryDispatchToServer(
  order: DeliveryDispatchOrder,
  options?: { autoAssign?: boolean }
): Promise<DeliveryDispatchOrder | null> {
  if (typeof window === 'undefined' || !order?.id) return null;
  try {
    const res = await fetch('/api/delivery/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order,
        autoAssign: options?.autoAssign ?? true,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      order?: DeliveryDispatchOrder;
    } | null;
    if (data?.order?.id) {
      mergeRemoteDispatchOrderIntoStore(data.order);
      if (data.order.assignedRiderId) {
        pushDeliveryDocToFirestore('delivery_dispatch_orders', data.order.id, {
          ...data.order,
        });
      }
      return data.order;
    }
    return null;
  } catch {
    return null;
  }
}

function patchDeliveryDispatchOnServer(order: Partial<DeliveryDispatchOrder> & { id: string }): void {
  if (typeof window === 'undefined' || !order?.id) return;
  fetch(`/api/delivery/dispatch/${encodeURIComponent(order.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ order }),
  })
    .then(async (res) => {
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as {
        order?: DeliveryDispatchOrder;
      } | null;
      if (data?.order?.id) {
        mergeRemoteDispatchOrderIntoStore(data.order);
      }
    })
    .catch(() => {
      // non-fatal server sync
    });
}

function pushDeliveryBatchToServer(batch: DeliveryBatchGroup): void {
  if (typeof window === 'undefined' || !batch?.id) return;
  fetch('/api/delivery/batches/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ batch }),
  }).catch(() => {
    // non-fatal server sync
  });
}

function pushDeliverySettingsToServer(settings: DeliveryAdminSettings): void {
  if (typeof window === 'undefined') return;
  const { commissionType: _ct, commissionValue: _cv, ...safeSettings } = settings;
  void _ct;
  void _cv;
  fetch('/api/delivery/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ settings: safeSettings }),
  }).catch(() => {
    // non-fatal server sync
  });
}

let deliveryHydrationInFlight: Promise<void> | null = null;
export async function hydrateDeliveryStateFromServer(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (deliveryHydrationInFlight) return deliveryHydrationInFlight;
  deliveryHydrationInFlight = (async () => {
    try {
      const res = await fetch('/api/delivery/state');
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        riders?: Array<Partial<DeliveryRiderProfile> & { id: string }>;
        dispatchOrders?: Array<Partial<DeliveryDispatchOrder> & { id: string }>;
        batches?: Array<Partial<DeliveryBatchGroup> & { id: string }>;
        settings?: Partial<DeliveryAdminSettings>;
      } | null;
      if (!data?.ok) return;

      if (data.settings) {
        updateDeliveryBoyStoreState((prev) => {
          const nextSettings = mergeIncomingDeliverySettings(prev.settings, data.settings!);
          if (nextSettings === prev.settings) return prev;
          return {
            ...prev,
            settings: nextSettings,
          };
        });
      }
      if (Array.isArray(data.riders)) {
        data.riders.forEach((r) => mergeRemoteDeliveryRiderIntoStore(r));
      }
      if (Array.isArray(data.batches)) {
        data.batches.forEach((b) => mergeRemoteBatchIntoStore(b));
      }
      if (Array.isArray(data.dispatchOrders)) {
        data.dispatchOrders.forEach((ord) => mergeRemoteDispatchOrderIntoStore(ord));
      }
    } catch {
      // non-fatal hydration error
    } finally {
      deliveryHydrationInFlight = null;
    }
  })();
  return deliveryHydrationInFlight;
}

let deliveryServerSyncInitialized = false;
let deliverySseUnsub: (() => void) | null = null;
let deliverySseReconnectUnsub: (() => void) | null = null;
let deliveryVisibilityHandler: (() => void) | null = null;
let deliveryOnlineHandler: (() => void) | null = null;
let deliveryPollTimer: number | null = null;
export function initDeliveryRealtimeServerSync(): void {
  if (typeof window === 'undefined' || deliveryServerSyncInitialized) return;
  deliveryServerSyncInitialized = true;

  const ch = getDeliveryBroadcastChannel();
  if (ch) {
    ch.onmessage = () => {
      window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
    };
  }

  void hydrateDeliveryStateFromServer();

  // If a Delivery Boy partner is already logged in on this browser, ensure server mirrors their live profile
  const syncLoggedInRiderIfPresent = () => {
    const sess = getAuthSession();
    const dp = sess?.partnersByService?.delivery;
    if (!dp?.id) return;
    const localRider = safeReadStore().riders[dp.id];
    const fullAcc = findPartnerAccountById(dp.id);
    if (localRider) {
      void pushDeliveryRiderToServer(localRider);
    } else if (fullAcc) {
      syncDeliveryRiderFromPartnerAccount(fullAcc);
    }
  };
  syncLoggedInRiderIfPresent();

  deliverySseUnsub?.();
  deliverySseUnsub = subscribeSseEvents({
    'delivery:rider-updated': (ev) => {
      try {
        const parsed = JSON.parse(ev.data || '{}') as {
          rider?: Partial<DeliveryRiderProfile> & { id: string };
        };
        if (parsed.rider?.id) mergeRemoteDeliveryRiderIntoStore(parsed.rider);
      } catch {
        // ignore parse error
      }
    },
    'delivery:dispatch-updated': (ev) => {
      try {
        const parsed = JSON.parse(ev.data || '{}') as {
          order?: Partial<DeliveryDispatchOrder> & { id: string };
        };
        if (parsed.order?.id) mergeRemoteDispatchOrderIntoStore(parsed.order);
      } catch {
        // ignore parse error
      }
    },
    'delivery:batch-updated': (ev) => {
      try {
        const parsed = JSON.parse(ev.data || '{}') as {
          batch?: Partial<DeliveryBatchGroup> & { id: string };
        };
        if (parsed.batch?.id) mergeRemoteBatchIntoStore(parsed.batch);
      } catch {
        // ignore parse error
      }
    },
    'delivery:settings-updated': (ev) => {
      try {
        const parsed = JSON.parse(ev.data || '{}') as {
          settings?: Partial<DeliveryAdminSettings>;
        };
        if (parsed.settings) {
          updateDeliveryBoyStoreState((prev) => {
            const nextSettings = mergeIncomingDeliverySettings(prev.settings, parsed.settings!);
            if (nextSettings === prev.settings) return prev;
            return {
              ...prev,
              settings: nextSettings,
            };
          });
        }
      } catch {
        // ignore parse error
      }
    },
  });

  deliverySseReconnectUnsub?.();
  deliverySseReconnectUnsub = subscribeSseReconnect(() => {
    void hydrateDeliveryStateFromServer();
    syncLoggedInRiderIfPresent();
  });

  let lastDelVisSyncAt = Date.now();
  if (deliveryVisibilityHandler) {
    document.removeEventListener('visibilitychange', deliveryVisibilityHandler);
  }
  deliveryVisibilityHandler = () => {
    if (document.hidden) return;
    const now = Date.now();
    if (now - lastDelVisSyncAt < 5_000) return;
    lastDelVisSyncAt = now;
    void hydrateDeliveryStateFromServer();
  };
  document.addEventListener('visibilitychange', deliveryVisibilityHandler);

  if (deliveryOnlineHandler) {
    window.removeEventListener('online', deliveryOnlineHandler);
  }
  deliveryOnlineHandler = () => {
    lastDelVisSyncAt = Date.now();
    void hydrateDeliveryStateFromServer();
    syncLoggedInRiderIfPresent();
  };
  window.addEventListener('online', deliveryOnlineHandler);

  if (deliveryPollTimer !== null) {
    window.clearInterval(deliveryPollTimer);
    deliveryPollTimer = null;
  }
  deliveryPollTimer = window.setInterval(() => {
    if (document.hidden) return;
    const sess = getAuthSession();
    if (sess.activeRole === 'partner' && sess.partnersByService?.delivery?.id) {
      void hydrateDeliveryStateFromServer();
    }
  }, 6_000);

  const cleanupDeliverySync = () => {
    deliverySseUnsub?.();
    deliverySseUnsub = null;
    deliverySseReconnectUnsub?.();
    deliverySseReconnectUnsub = null;
    if (deliveryPollTimer !== null) {
      window.clearInterval(deliveryPollTimer);
      deliveryPollTimer = null;
    }
    if (deliveryVisibilityHandler) {
      document.removeEventListener('visibilitychange', deliveryVisibilityHandler);
      deliveryVisibilityHandler = null;
    }
    if (deliveryOnlineHandler) {
      window.removeEventListener('online', deliveryOnlineHandler);
      deliveryOnlineHandler = null;
    }
    if (deliveryBroadcastInstance) {
      try {
        deliveryBroadcastInstance.close();
      } catch {
        // ignore
      }
      deliveryBroadcastInstance = null;
    }
    deliveryServerSyncInitialized = false;
  };
  window.addEventListener('pagehide', cleanupDeliverySync, { once: true });
}

export function updateDeliveryAdminSettings(
  patch: Partial<DeliveryAdminSettings>
): DeliveryAdminSettings {
  const nowIso = new Date().toISOString();
  let updatedSettings = { ...DEFAULT_DELIVERY_SETTINGS };

  updateDeliveryBoyStoreState((prev) => {
    updatedSettings = sanitizeSettings({ ...prev.settings, ...patch, updatedAtIso: nowIso });
    const nextWallets: Record<string, DeliveryWalletAccount> = { ...prev.wallets };
    const nextRiders: Record<string, DeliveryRiderProfile> = { ...prev.riders };

    for (const [riderId, wallet] of Object.entries(nextWallets)) {
      const blocked = isRiderBlockedByDue(wallet.companyDue, updatedSettings.cashLimit);
      nextWallets[riderId] = { ...wallet, isBlocked: blocked, updatedAtIso: nowIso };
      if (nextRiders[riderId]) {
        nextRiders[riderId] = {
          ...nextRiders[riderId],
          isAutoBlocked: blocked,
          isOnline: blocked ? false : nextRiders[riderId].isOnline,
          blockedReason: blocked
            ? `Your Due is ${wallet.companyDue}. Pay to Company to get new orders.`
            : undefined,
          updatedAtIso: nowIso,
        };
      }
    }

    return {
      ...prev,
      settings: updatedSettings,
      wallets: nextWallets,
      riders: nextRiders,
    };
  });

  // Public delivery charge & incentive/geofence parameters (never contains commission rate)
  pushDeliveryDocToFirestore('delivery_settings', 'global', {
    baseFare: updatedSettings.baseFare,
    perKmRate: updatedSettings.perKmRate,
    minCharge: updatedSettings.minCharge,
    maxCharge: updatedSettings.maxCharge,
    cashLimit: updatedSettings.cashLimit,
    emergencyPhone: updatedSettings.emergencyPhone,
    geofenceRadiusMeters: updatedSettings.geofenceRadiusMeters,
    rejectOrderFine: updatedSettings.rejectOrderFine,
    cancelAcceptedOrderFine: updatedSettings.cancelAcceptedOrderFine,
    lateDeliveryFine: updatedSettings.lateDeliveryFine,
    lateThresholdMinutes: updatedSettings.lateThresholdMinutes,
    dailyTargetOrders: updatedSettings.dailyTargetOrders,
    dailyTargetBonus: updatedSettings.dailyTargetBonus,
    weeklyTargetOrders: updatedSettings.weeklyTargetOrders,
    weeklyTargetBonus: updatedSettings.weeklyTargetBonus,
    nightRainBonusPerOrder: updatedSettings.nightRainBonusPerOrder,
    rainModeActive: updatedSettings.rainModeActive,
    weekendBonusPerOrder: updatedSettings.weekendBonusPerOrder,
    lowRatingThreshold: updatedSettings.lowRatingThreshold,
    batchEnabled: updatedSettings.batchEnabled,
    maxBatchOrders: updatedSettings.maxBatchOrders,
    maxBatchDistanceKm: updatedSettings.maxBatchDistanceKm,
    updatedAtIso: nowIso,
  });
  // Admin-only hidden commission parameters
  pushDeliveryDocToFirestore('delivery_settings', 'commission', {
    commissionType: updatedSettings.commissionType,
    commissionValue: updatedSettings.commissionValue,
    updatedAtIso: nowIso,
  });
  pushDeliverySettingsToServer(updatedSettings);
  return updatedSettings;
}

export type DeliveryPartnerSyncInput =
  | PartnerAccount
  | {
      id: string;
      serviceId?: string;
      name: string;
      mobile?: string;
      whatsappNumber?: string;
      email?: string;
      photoUrl?: string;
      countryCode?: string;
      partnerCity?: string;
      approvalStatus?: string;
      isOnline?: boolean;
      registrationProfile?: PartnerAccount['registrationProfile'];
      vehicleDetails?: PartnerAccount['vehicleDetails'];
      createdAt?: string;
    };

export function syncDeliveryRiderFromPartnerAccount(account: DeliveryPartnerSyncInput): DeliveryRiderProfile | null {
  if (!account || (account.serviceId || 'delivery').toLowerCase() !== 'delivery') return null;
  const nowIso = new Date().toISOString();
  const rp = account.registrationProfile;
  const cc = normalizeCountryIso(account.countryCode || rp?.countryCode) || 'AE';
  const city = rp?.city || account.partnerCity || 'Dubai';
  const coords =
    rp?.liveLocation ||
    rp?.mapPin ||
    resolveCityCoordinates(cc, city) || { lat: 25.2048, lng: 55.2708 };

  const approval: DeliveryRiderProfile['approvalStatus'] =
    account.approvalStatus === 'rejected'
      ? 'rejected'
      : account.approvalStatus === 'blocked' || account.approvalStatus === 'suspended'
        ? 'blocked'
        : 'approved';

  let savedRider: DeliveryRiderProfile | null = null;
  updateDeliveryBoyStoreState((prev) => {
    const existing = prev.riders[account.id];
    const wallet = ensureWallet(
      prev.wallets,
      {
        id: account.id,
        name: account.name,
        idNumber: rp?.idNumber || account.vehicleDetails?.idNumber || '',
        countryCode: cc,
      },
      prev.settings
    );
    const isAutoBlocked = isRiderBlockedByDue(wallet.companyDue, prev.settings.cashLimit);
    const resolvedRiderUid =
      existing?.riderUid ||
      (!isCurrentUserAdminEmail() && auth.currentUser?.uid ? auth.currentUser.uid : undefined);
    const explicitOnline =
      'isOnline' in account && typeof account.isOnline === 'boolean' ? account.isOnline : undefined;
    savedRider = {
      id: account.id,
      ...(resolvedRiderUid ? { riderUid: resolvedRiderUid } : {}),
      name: account.name || existing?.name || 'Delivery Rider',
      idNumber: rp?.idNumber || account.vehicleDetails?.idNumber || existing?.idNumber || `RD-${account.id.slice(-5).toUpperCase()}`,
      mobile: account.mobile || existing?.mobile || '',
      whatsappNumber:
        account.whatsappNumber ||
        rp?.whatsappNumber ||
        existing?.whatsappNumber ||
        account.mobile ||
        existing?.mobile ||
        '',
      email: account.email || rp?.email || existing?.email,
      photoUrl: account.photoUrl || existing?.photoUrl || deliveryBoyBikeImg,
      countryCode: cc,
      city,
      area: rp?.area || existing?.area || 'City Center',
      lat: typeof coords.lat === 'number' ? coords.lat : 25.2048,
      lng: typeof coords.lng === 'number' ? coords.lng : 55.2708,
      vehicleType:
        rp?.deliveryDetails?.vehicleType ||
        account.vehicleDetails?.vehicleType ||
        rp?.driveDetails?.vehicleType ||
        existing?.vehicleType ||
        'Bike',
      plateNumber:
        rp?.deliveryDetails?.plateNumber ??
        (account.vehicleDetails?.vehicleNumberPlate &&
        account.vehicleDetails.vehicleNumberPlate !== 'PENDING-PLATE'
          ? account.vehicleDetails.vehicleNumberPlate
          : undefined) ??
        rp?.driveDetails?.plateNumber ??
        existing?.plateNumber ??
        '',
      isOnline: isAutoBlocked
        ? false
        : explicitOnline !== undefined
          ? explicitOnline
          : existing
            ? existing.isOnline
            : approval === 'approved',
      approvalStatus: approval,
      isAutoBlocked,
      blockedReason: isAutoBlocked
        ? `Your Due is ${wallet.companyDue}. Pay to Company to get new orders.`
        : undefined,
      activeOrderId: existing?.activeOrderId,
      createdAtIso: existing?.createdAtIso || account.createdAt || nowIso,
      updatedAtIso: nowIso,
    };

    return {
      ...prev,
      riders: {
        ...prev.riders,
        [account.id]: savedRider,
      },
      wallets: {
        ...prev.wallets,
        [account.id]: {
          ...wallet,
          ...(resolvedRiderUid ? { riderUid: resolvedRiderUid } : {}),
          riderName: savedRider.name,
          riderIdNumber: savedRider.idNumber,
          countryCode: cc,
          isBlocked: isAutoBlocked,
        },
      },
    };
  });

  if (savedRider) {
    const r: DeliveryRiderProfile = savedRider;
    pushDeliveryDocToFirestore('delivery_riders', r.id, {
      id: r.id,
      ...(r.riderUid ? { riderUid: r.riderUid } : {}),
      name: r.name,
      idNumber: r.idNumber,
      mobile: r.mobile,
      countryCode: r.countryCode,
      city: r.city,
      area: r.area,
      lat: r.lat,
      lng: r.lng,
      vehicleType: r.vehicleType,
      isOnline: r.isOnline,
      approvalStatus: r.approvalStatus,
      isAutoBlocked: r.isAutoBlocked,
      updatedAtIso: nowIso,
    });
    void pushDeliveryRiderToServer(r);
  }
  return savedRider;
}

export function getAllDeliveryRidersMerged(countryCode?: string): DeliveryRiderProfile[] {
  const state = safeReadStore();
  const byId = new Map<string, DeliveryRiderProfile>();

  for (const r of Object.values(state.riders)) {
    byId.set(r.id, r);
  }

  // Merge any registered PartnerAccount for serviceId === 'delivery'
  if (typeof window !== 'undefined') {
    for (const acc of getPartnerAccounts()) {
      if ((acc.serviceId || '').toLowerCase() !== 'delivery') continue;
      const existing = byId.get(acc.id);
      const rp = acc.registrationProfile;
      const cc = normalizeCountryIso(acc.countryCode || rp?.countryCode) || 'AE';
      const city = rp?.city || acc.partnerCity || 'Dubai';
      const coords =
        rp?.liveLocation ||
        rp?.mapPin ||
        resolveCityCoordinates(cc, city) || { lat: 25.2048, lng: 55.2708 };
      const wallet = state.wallets[acc.id];
      const blocked = isRiderBlockedByDue(wallet?.companyDue ?? 0, state.settings.cashLimit);
      const approval: DeliveryRiderProfile['approvalStatus'] =
        acc.approvalStatus === 'rejected'
          ? 'rejected'
          : acc.approvalStatus === 'blocked' || acc.approvalStatus === 'suspended'
            ? 'blocked'
            : 'approved';
      byId.set(acc.id, {
        id: acc.id,
        ...(existing?.riderUid ? { riderUid: existing.riderUid } : {}),
        name: existing?.name || acc.name,
        idNumber: existing?.idNumber || rp?.idNumber || acc.vehicleDetails?.idNumber || `RD-${acc.id.slice(-5).toUpperCase()}`,
        mobile: existing?.mobile || acc.mobile,
        email: existing?.email || acc.email || rp?.email,
        photoUrl: existing?.photoUrl || acc.photoUrl || deliveryBoyBikeImg,
        countryCode: cc,
        city,
        area: existing?.area || rp?.area || 'Main Area',
        lat: existing?.lat ?? coords.lat,
        lng: existing?.lng ?? coords.lng,
        vehicleType:
          rp?.deliveryDetails?.vehicleType ||
          acc.vehicleDetails?.vehicleType ||
          existing?.vehicleType ||
          'Bike',
        plateNumber:
          rp?.deliveryDetails?.plateNumber ||
          (acc.vehicleDetails?.vehicleNumberPlate &&
          acc.vehicleDetails.vehicleNumberPlate !== 'PENDING-PLATE'
            ? acc.vehicleDetails.vehicleNumberPlate
            : '') ||
          existing?.plateNumber ||
          '',
        isOnline: blocked ? false : existing ? existing.isOnline : approval === 'approved',
        approvalStatus: approval,
        isAutoBlocked: blocked,
        blockedReason: blocked ? `Your Due is ${wallet?.companyDue ?? 0}. Pay to Company to get new orders.` : undefined,
        activeOrderId: existing?.activeOrderId,
        createdAtIso: existing?.createdAtIso || acc.createdAt || new Date().toISOString(),
        updatedAtIso: existing?.updatedAtIso || new Date().toISOString(),
      });
    }

    // Also merge live cross-device Firestore directory partners for delivery
    for (const lp of getLiveFirestorePartners('delivery')) {
      const existing = byId.get(lp.id);
      const cc = normalizeCountryIso(lp.countryCode || existing?.countryCode) || 'AE';
      const city = lp.city || existing?.city || 'Dubai';
      const coords = resolveCityCoordinates(cc, city) || { lat: 25.2048, lng: 55.2708 };
      const wallet = state.wallets[lp.id];
      const blocked = isRiderBlockedByDue(wallet?.companyDue ?? 0, state.settings.cashLimit);
      const approval: DeliveryRiderProfile['approvalStatus'] =
        lp.approvalStatus === 'rejected'
          ? 'rejected'
          : lp.approvalStatus === 'suspended'
            ? 'blocked'
            : 'approved';
      byId.set(lp.id, {
        ...(existing || ({} as DeliveryRiderProfile)),
        id: lp.id,
        ...(lp.partnerUid ? { riderUid: lp.partnerUid } : existing?.riderUid ? { riderUid: existing.riderUid } : {}),
        name: existing?.name || lp.name || 'Delivery Rider',
        idNumber: existing?.idNumber || `RD-${lp.id.slice(-5).toUpperCase()}`,
        mobile: existing?.mobile || '',
        photoUrl: existing?.photoUrl || deliveryBoyBikeImg,
        countryCode: cc,
        city,
        area: existing?.area || lp.area || 'Main Area',
        lat: existing?.lat ?? coords.lat,
        lng: existing?.lng ?? coords.lng,
        vehicleType: existing?.vehicleType || lp.specialty || 'Bike',
        isOnline: blocked ? false : existing ? existing.isOnline : Boolean(lp.isOnline),
        approvalStatus: approval,
        isAutoBlocked: blocked,
        createdAtIso: existing?.createdAtIso || new Date().toISOString(),
        updatedAtIso: existing?.updatedAtIso || new Date().toISOString(),
      });
    }
  }

  const all = Array.from(byId.values());
  if (!countryCode || countryCode === 'ALL') return all;
  return all.filter((r) => isSameCountry(r.countryCode, countryCode));
}

export function toggleDeliveryRiderOnline(
  riderId: string,
  nextOnline: boolean,
  coords?: { lat: number; lng: number; accuracy?: number }
): { ok: boolean; error?: string; rider?: DeliveryRiderProfile; fakeGpsDetected?: boolean } {
  const state = safeReadStore();
  const wallet = getRiderWallet(riderId);
  if (nextOnline && isRiderBlockedByDue(wallet.companyDue, state.settings.cashLimit)) {
    return {
      ok: false,
      error: `Your Due is ${wallet.companyDue}. Pay to Company to get new orders.`,
    };
  }
  const acc = typeof window !== 'undefined' ? findPartnerAccountById(riderId) : undefined;
  if (
    acc &&
    (acc.approvalStatus === 'rejected' ||
      acc.approvalStatus === 'cancelled' ||
      acc.approvalStatus === 'blocked' ||
      acc.approvalStatus === 'suspended')
  ) {
    return {
      ok: false,
      error: `Your partner account is ${acc.approvalStatus}. Please contact Admin.`,
    };
  }

  const existingPreview =
    state.riders[riderId] || getAllDeliveryRidersMerged().find((r) => r.id === riderId);
  if (nextOnline && existingPreview?.approvalStatus === 'blocked') {
    return {
      ok: false,
      error: 'Account blocked by Admin due to low rating or policy violation.',
    };
  }

  // Fake GPS check if coords provided on going Online
  if (nextOnline && coords) {
    const anomaly = detectFakeGpsFromReading(existingPreview, coords.lat, coords.lng, coords.accuracy ?? 25);
    if (anomaly) {
      logFraudAlertInternal({
        riderId,
        riderName: existingPreview?.name || 'Delivery Rider',
        countryCode: existingPreview?.countryCode || 'AE',
        type: 'fake_gps',
        message: anomaly,
        lat: coords.lat,
        lng: coords.lng,
      });
      return {
        ok: false,
        fakeGpsDetected: true,
        error: 'Fake Location Detected, Cannot Go Online',
      };
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const todayKey = getLocalDateKey(now);
  let updated: DeliveryRiderProfile | undefined;
  let updatedShift: DeliveryShiftDaySummary | undefined;

  updateDeliveryBoyStoreState((prev) => {
    const existing =
      prev.riders[riderId] ||
      getAllDeliveryRidersMerged().find((r) => r.id === riderId);
    if (!existing) return prev;

    const sameDay = existing.dutyDateKey === todayKey;
    let dutySecondsToday = sameDay ? existing.totalDutySecondsToday ?? 0 : 0;
    const kmToday = sameDay ? existing.totalKmToday ?? 0 : 0;
    const ordersToday = sameDay ? existing.ordersToday ?? 0 : 0;

    let nextShiftStart = existing.currentShiftStartIso;
    let nextOnlineAt = existing.lastOnlineAtIso;
    let nextOfflineAt = existing.lastOfflineAtIso;

    if (nextOnline) {
      nextOnlineAt = nowIso;
      nextShiftStart = nowIso;
    } else {
      nextOfflineAt = nowIso;
      if (existing.currentShiftStartIso) {
        const startMs = Date.parse(existing.currentShiftStartIso) || now.getTime();
        const elapsedSec = Math.max(0, Math.round((now.getTime() - startMs) / 1000));
        dutySecondsToday += elapsedSec;
      }
      nextShiftStart = undefined;
    }

    updated = {
      ...existing,
      isOnline: nextOnline,
      ...(coords
        ? {
            lat: coords.lat,
            lng: coords.lng,
            lastGpsFix: {
              lat: coords.lat,
              lng: coords.lng,
              timestampMs: now.getTime(),
              accuracy: coords.accuracy ?? 20,
            },
          }
        : {}),
      currentShiftStartIso: nextShiftStart,
      lastOnlineAtIso: nextOnlineAt,
      lastOfflineAtIso: nextOfflineAt,
      totalDutySecondsToday: dutySecondsToday,
      totalKmToday: kmToday,
      ordersToday,
      dutyDateKey: todayKey,
      updatedAtIso: nowIso,
    };

    const shiftId = `${riderId}-${todayKey}`;
    const prevShift = prev.shiftLogs.find((s) => s.id === shiftId);
    updatedShift = {
      id: shiftId,
      riderId,
      riderName: updated.name,
      countryCode: updated.countryCode,
      dateKey: todayKey,
      onlineTimeIso: prevShift?.onlineTimeIso || nextOnlineAt || nowIso,
      offlineTimeIso: nextOnline ? prevShift?.offlineTimeIso : nextOfflineAt,
      totalDutySeconds: dutySecondsToday,
      totalKm: kmToday,
      totalOrders: ordersToday,
      updatedAtIso: nowIso,
    };
    const nextShiftLogs = prevShift
      ? prev.shiftLogs.map((s) => (s.id === shiftId ? updatedShift! : s))
      : [updatedShift, ...prev.shiftLogs];

    return {
      ...prev,
      riders: {
        ...prev.riders,
        [riderId]: updated,
      },
      shiftLogs: nextShiftLogs,
    };
  });

  if (updated) {
    const r = updated;
    pushDeliveryDocToFirestore('delivery_riders', r.id, {
      id: r.id,
      name: r.name,
      countryCode: r.countryCode,
      isOnline: r.isOnline,
      lat: r.lat,
      lng: r.lng,
      averageRating: r.averageRating ?? 5,
      ratingCount: r.ratingCount ?? 0,
      updatedAtIso: nowIso,
    });
    if (updatedShift) {
      pushDeliveryDocToFirestore('delivery_shift_logs', updatedShift.id, { ...updatedShift });
    }
    void upsertPartnerDirectoryToFirestore({
      partnerId: r.id,
      serviceId: 'delivery',
      name: r.name,
      countryCode: r.countryCode,
      city: r.city,
      area: r.area,
      specialty: r.vehicleType,
      isOnline: r.isOnline,
      approvalStatus: r.approvalStatus === 'blocked' ? 'suspended' : r.approvalStatus,
    });
    void pushDeliveryRiderToServer(r);
    if (r.isOnline && r.approvalStatus === 'approved' && !r.isAutoBlocked) {
      claimWaitingDeliveryOrdersForRider(r.id);
    }
  }

  return { ok: true, rider: updated };
}

export function setDeliveryRiderAdminApproval(
  riderId: string,
  status: 'approved' | 'pending' | 'rejected' | 'blocked'
): void {
  const nowIso = new Date().toISOString();
  updatePartnerAccountApproval(riderId, status);
  updatePartnerAccountFromAdmin(riderId, {
    approvalStatus: status,
    rejectReason: status === 'rejected' ? 'Rejected by Admin' : '',
    ...(status === 'approved' ? { moreDocsRequestNote: '', requestedDocs: [] } : {}),
  });

  let updatedRider: DeliveryRiderProfile | null = null;
  updateDeliveryBoyStoreState((prev) => {
    const existing = prev.riders[riderId];
    if (!existing) return prev;
    const nextOnline = status === 'approved' && !existing.isAutoBlocked ? existing.isOnline : false;
    updatedRider = {
      ...existing,
      approvalStatus: status,
      isOnline: nextOnline,
      updatedAtIso: nowIso,
    };
    return {
      ...prev,
      riders: {
        ...prev.riders,
        [riderId]: updatedRider,
      },
    };
  });

  if (typeof window !== 'undefined') {
    try {
      const rawPanel = window.localStorage.getItem(ADMIN_PANEL_STORAGE_KEY);
      if (rawPanel) {
        const parsed = JSON.parse(rawPanel) as {
          providers?: Array<Record<string, unknown>>;
        };
        if (Array.isArray(parsed.providers)) {
          let found = false;
          const nextProviders = parsed.providers.map((p) => {
            if (p.id !== riderId) return p;
            found = true;
            return {
              ...p,
              status,
              online: status === 'approved',
              ...(status === 'approved' ? { rejectionReason: '' } : {}),
            };
          });
          if (!found && updatedRider) {
            const r = updatedRider as DeliveryRiderProfile;
            nextProviders.push({
              id: r.id,
              name: r.name,
              serviceId: 'delivery',
              serviceTitle: 'Delivery Boy',
              city: r.city || 'Dubai',
              countryCode: r.countryCode || 'AE',
              mobile: r.mobile,
              email: r.email || '',
              status,
              online: status === 'approved',
              rating: r.averageRating || 5,
            });
          }
          window.localStorage.setItem(
            ADMIN_PANEL_STORAGE_KEY,
            JSON.stringify({ ...parsed, providers: nextProviders })
          );
          window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
        }
      }
    } catch {
      // ignore admin panel storage errors
    }
  }

  if (updatedRider) {
    void pushDeliveryRiderToServer(updatedRider);
  }
  pushDeliveryDocToFirestore(
    'delivery_riders',
    riderId,
    {
      approvalStatus: status,
      isOnline: status === 'approved',
      updatedAtIso: nowIso,
    },
    { skipOwnerUidStamp: true, partialUpdateOnly: true }
  );
  void patchPartnerApprovalOnServer({
    partnerId: riderId,
    approvalStatus: status,
    rejectReason: status === 'rejected' ? 'Rejected by Admin' : '',
  });
}

function playRiderDispatchAlertTone() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [740, 988, 1174].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const start = ctx.currentTime + i * 0.11;
      osc.start(start);
      osc.stop(start + 0.14);
    });
  } catch {
    // ignore audio block
  }
}

export function dispatchOrderToNearestDeliveryBoy(params: {
  orderId: string;
  sourceServiceId: 'eats' | 'mart' | 'marketplace';
  storePartnerId: string;
  storeName: string;
  storeAddress?: string;
  storeLat?: number;
  storeLng?: number;
  customerName: string;
  customerPhone?: string;
  customerAddress: string;
  customerLat?: number;
  customerLng?: number;
  countryCode: string;
  summary: string;
  orderTotal: number;
  deliveryCharge?: number;
  distanceKm?: number;
  paymentMethod: string;
  vehicleType?: string;
}): {
  dispatched: boolean;
  dispatchOrder?: DeliveryDispatchOrder;
  assignedRider?: DeliveryRiderProfile;
  offeredRider?: DeliveryRiderProfile;
  error?: string;
} {
  const state = safeReadStore();
  const cc = normalizeCountryIso(params.countryCode) || 'AE';
  const fallbackCoords = resolveCityCoordinates(cc, params.customerAddress) || {
    lat: 25.2048,
    lng: 55.2708,
  };
  const sLat = params.storeLat ?? fallbackCoords.lat;
  const sLng = params.storeLng ?? fallbackCoords.lng;
  const derivedCust = deriveFallbackCustomerCoords(
    fallbackCoords.lat,
    fallbackCoords.lng,
    `${params.orderId}|${params.customerAddress}`
  );
  const cLat = params.customerLat ?? derivedCust.lat;
  const cLng = params.customerLng ?? derivedCust.lng;

  const deliveryMaxKm = getServiceRadiusKm('delivery');
  const distKm =
    typeof params.distanceKm === 'number' && Number.isFinite(params.distanceKm)
      ? Math.max(0.5, roundMoney(params.distanceKm))
      : Math.max(1.5, roundMoney(haversineKm(sLat, sLng, cLat, cLng) || 3));

  if (distKm > deliveryMaxKm) {
    return {
      dispatched: false,
      error: `Delivery distance (${distKm.toFixed(1)} KM) exceeds Admin's ${deliveryMaxKm} KM range for Delivery Boy.`,
    };
  }

  // Find ALL Riders in same country where status = ONLINE, isApproved = true, isActive = true, strict vehicleType match, within Delivery KM range
  const riders = getAllDeliveryRidersMerged(cc);
  const eligibleRiders = riders.filter((r) => {
    if (r.approvalStatus !== 'approved' || !r.isOnline || r.isAutoBlocked) return false;
    if (!isSameCountry(r.countryCode, cc)) return false;
    if (params.vehicleType && !vehiclesStrictlyMatch(params.vehicleType, r.vehicleType, 'delivery')) {
      return false;
    }
    const wallet = state.wallets[r.id];
    if (isRiderBlockedByDue(wallet?.companyDue ?? 0, state.settings.cashLimit)) return false;
    return haversineKm(sLat, sLng, r.lat, r.lng) <= deliveryMaxKm;
  });

  const activeOrdersByRider = new Map<string, DeliveryDispatchOrder[]>();
  for (const ord of Object.values(state.dispatchOrders)) {
    if (ord.id === params.orderId) continue;
    if (ord.stage === 'delivered' || ord.stage === 'cancelled' || !ord.assignedRiderId) continue;
    const list = activeOrdersByRider.get(ord.assignedRiderId) || [];
    list.push(ord);
    activeOrdersByRider.set(ord.assignedRiderId, list);
  }

  // Single-Order Lock: ONLY match IDLE online riders in same country within Delivery KM range
  const idleRanked = eligibleRiders
    .filter((r) => (activeOrdersByRider.get(r.id) || []).length === 0)
    .sort((a, b) => haversineKm(sLat, sLng, a.lat, a.lng) - haversineKm(sLat, sLng, b.lat, b.lng));
  const chosenRider = idleRanked[0];

  const deliveryFee =
    typeof params.deliveryCharge === 'number' && Number.isFinite(params.deliveryCharge) && params.deliveryCharge > 0
      ? roundMoney(params.deliveryCharge)
      : calculateDeliveryCharge(distKm, state.settings);

  const isCash = /cash|cod/i.test(params.paymentMethod || '');
  const nowIso = new Date().toISOString();
  const offerExpiresAtIso = chosenRider ? new Date(Date.now() + 30_000).toISOString() : '';

  const dispatchOrder: DeliveryDispatchOrder = {
    id: params.orderId,
    sourceServiceId: params.sourceServiceId,
    storePartnerId: params.storePartnerId,
    storeName: params.storeName,
    storeAddress: params.storeAddress || params.customerAddress,
    storeLat: sLat,
    storeLng: sLng,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    customerAddress: params.customerAddress,
    customerLat: cLat,
    customerLng: cLng,
    countryCode: cc,
    summary: params.summary,
    orderTotal: roundMoney(params.orderTotal),
    deliveryCharge: deliveryFee,
    distanceKm: distKm,
    paymentMethod: params.paymentMethod,
    ...(params.vehicleType ? { vehicleType: params.vehicleType } : {}),
    isCashOrder: isCash,
    assignedRiderId: '',
    assignedRiderName: chosenRider
      ? `Offering to ${chosenRider.name}...`
      : 'Waiting for Rider / Admin Assign',
    stage: 'awaiting_store',
    status: 'pending',
    offeredRiderId: chosenRider?.id || '',
    offeredRiderUid: chosenRider?.riderUid || '',
    offerExpiresAtIso,
    rejectedRiderIds: [],
    needsAdminManualAssign: !chosenRider,
    createdAt: formatDisplayTime(nowIso),
    createdAtIso: nowIso,
  };

  updateDeliveryBoyStoreState((prev) => ({
    ...prev,
    dispatchOrders: {
      ...prev.dispatchOrders,
      [params.orderId]: dispatchOrder,
    },
  }));
  stampDispatchAssignmentOnFinanceStorage(dispatchOrder);

  pushDeliveryDocToFirestore('delivery_dispatch_orders', dispatchOrder.id, {
    ...dispatchOrder,
    assignedRiderUid: 'unassigned',
  });
  void pushDeliveryDispatchToServer(dispatchOrder, { autoAssign: true });

  if (chosenRider) {
    notifyDeliveryAssignmentIfForCurrentSession(dispatchOrder);
    return {
      dispatched: true,
      dispatchOrder,
      offeredRider: chosenRider,
    };
  }

  return {
    dispatched: false,
    dispatchOrder,
    error: `Queued in ${getCountryDisplayName(cc)} Pending Orders (no online Rider yet; checking server & Admin Assign).`,
  };
}

export function ensureDispatchOrderSyncedFromFinanceOrder(
  finOrd: ServiceFinanceOrderRecord
): DeliveryDispatchOrder | null {
  if (!finOrd?.id) return null;
  const svc = (finOrd.serviceId || '').toLowerCase();
  if (svc !== 'eats' && svc !== 'mart' && svc !== 'marketplace') return null;
  if (finOrd.fulfillmentType === 'pickup') return null;
  if (finOrd.bookingStatus === 'completed' || finOrd.bookingStatus === 'cancelled') return null;

  const state = safeReadStore();
  if (state.dispatchOrders[finOrd.id]) {
    return state.dispatchOrders[finOrd.id];
  }

  const srcSvc: 'eats' | 'mart' | 'marketplace' =
    svc === 'eats' ? 'eats' : svc === 'mart' ? 'mart' : 'marketplace';
  const cc = normalizeCountryIso(finOrd.countryCode) || 'AE';
  const storeCoords = getStoreCoordsForOrder(srcSvc, finOrd.partnerId, finOrd.partnerName, cc);
  const baseCust = resolveCityCoordinates(cc, finOrd.customerAddress) || storeCoords;
  const fallback = deriveFallbackCustomerCoords(
    baseCust.lat,
    baseCust.lng,
    `${finOrd.id}|${finOrd.customerAddress || ''}`
  );
  const cLat = finOrd.customerLat ?? fallback.lat;
  const cLng = finOrd.customerLng ?? fallback.lng;
  const distKm =
    typeof finOrd.distanceKm === 'number' && Number.isFinite(finOrd.distanceKm)
      ? Math.max(0.5, roundMoney(finOrd.distanceKm))
      : Math.max(1.5, roundMoney(haversineKm(storeCoords.lat, storeCoords.lng, cLat, cLng) || 3));
  const deliveryFee =
    typeof finOrd.deliveryCharge === 'number' && finOrd.deliveryCharge > 0
      ? roundMoney(finOrd.deliveryCharge)
      : calculateDeliveryCharge(distKm, state.settings);
  const nowIso = new Date().toISOString();

  const created: DeliveryDispatchOrder = {
    id: finOrd.id,
    sourceServiceId: srcSvc,
    storePartnerId: finOrd.partnerId,
    storeName: finOrd.partnerName,
    storeAddress: finOrd.orderCity || finOrd.customerAddress || cc,
    storeLat: storeCoords.lat,
    storeLng: storeCoords.lng,
    customerName: finOrd.customerName,
    customerPhone: finOrd.customerPhone,
    customerAddress: finOrd.customerAddress || finOrd.orderCity || cc,
    customerLat: cLat,
    customerLng: cLng,
    countryCode: cc,
    summary: finOrd.summary,
    orderTotal: roundMoney(finOrd.amount),
    deliveryCharge: deliveryFee,
    distanceKm: distKm,
    paymentMethod: finOrd.paymentMethod,
    ...(finOrd.vehicleType ? { vehicleType: finOrd.vehicleType } : {}),
    isCashOrder: /cash|cod/i.test(finOrd.paymentMethod || ''),
    assignedRiderId: finOrd.assignedRiderId || '',
    assignedRiderName: finOrd.assignedRiderName || 'Waiting for Rider / Admin Assign',
    assignedRiderMobile: finOrd.assignedRiderMobile || '',
    stage: finOrd.assignedRiderId ? 'assigned' : 'awaiting_store',
    status: finOrd.assignedRiderId ? 'accepted' : 'pending',
    rejectedRiderIds: [],
    ...(finOrd.assignedRiderId ? { assignedAtIso: nowIso } : {}),
    createdAt: finOrd.createdAt || formatDisplayTime(nowIso),
    createdAtIso: finOrd.createdAtIso || nowIso,
  };

  updateDeliveryBoyStoreState((prev) => ({
    ...prev,
    dispatchOrders: {
      ...prev.dispatchOrders,
      [created.id]: prev.dispatchOrders[created.id] || created,
    },
  }));
  void pushDeliveryDispatchToServer(created, { autoAssign: !created.assignedRiderId });
  return created;
}

export function connectOrderToAvailableDeliveryBoys(params: {
  orderId: string;
  sourceServiceId?: 'eats' | 'mart' | 'marketplace';
  storePartnerId?: string;
  storeName?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  countryCode?: string;
  summary?: string;
  orderTotal?: number;
  paymentMethod?: string;
  vehicleType?: string;
}): {
  ok: boolean;
  alreadyAssigned?: boolean;
  riderName?: string;
  riderMobile?: string;
  availableRidersCount: number;
  message: string;
} {
  const cleanOrderId = String(params.orderId || '').trim();
  if (!cleanOrderId) {
    return {
      ok: false,
      availableRidersCount: 0,
      message: 'Order ID missing for Delivery Boy connection.',
    };
  }

  let state = safeReadStore();
  let ord = state.dispatchOrders[cleanOrderId];

  if (!ord) {
    const res = dispatchOrderToNearestDeliveryBoy({
      orderId: cleanOrderId,
      sourceServiceId: params.sourceServiceId || 'marketplace',
      storePartnerId: params.storePartnerId || 'marketplace-seller',
      storeName: params.storeName || 'Marketplace Seller',
      customerName: params.customerName || 'Customer',
      customerPhone: params.customerPhone,
      customerAddress: params.customerAddress || 'Customer Address',
      countryCode: params.countryCode || 'AE',
      summary: params.summary || `Marketplace Order #${cleanOrderId}`,
      orderTotal: Number(params.orderTotal || 0) || 1,
      paymentMethod: params.paymentMethod || 'Card',
      vehicleType: params.vehicleType,
    });
    state = safeReadStore();
    ord = res.dispatchOrder || state.dispatchOrders[cleanOrderId];
  }

  if (!ord) {
    return {
      ok: false,
      availableRidersCount: 0,
      message: 'Could not prepare Delivery Boy request for this order.',
    };
  }

  if (
    ord.assignedRiderId &&
    ord.stage !== 'awaiting_store' &&
    ord.stage !== 'delivered' &&
    ord.stage !== 'cancelled'
  ) {
    return {
      ok: true,
      alreadyAssigned: true,
      riderName: ord.assignedRiderName,
      riderMobile: ord.assignedRiderMobile,
      availableRidersCount: 1,
      message: `Delivery Boy ${ord.assignedRiderName} is already connected to Order #${cleanOrderId}.`,
    };
  }

  const cc = normalizeCountryIso(ord.countryCode || params.countryCode) || 'AE';
  const deliveryMaxKm = getServiceRadiusKm('delivery');
  if ((Number(ord.distanceKm) || 0) > deliveryMaxKm) {
    return {
      ok: false,
      availableRidersCount: 0,
      message: `Delivery distance (${Number(ord.distanceKm).toFixed(1)} KM) exceeds Admin's ${deliveryMaxKm} KM Delivery limit.`,
    };
  }
  const riders = getAllDeliveryRidersMerged(cc);
  const activeOrdersByRider = new Map<string, number>();
  for (const item of Object.values(state.dispatchOrders)) {
    if (item.id === cleanOrderId) continue;
    if (!item.assignedRiderId || item.stage === 'delivered' || item.stage === 'cancelled') continue;
    activeOrdersByRider.set(item.assignedRiderId, (activeOrdersByRider.get(item.assignedRiderId) || 0) + 1);
  }
  const rejected = new Set(Array.isArray(ord.rejectedRiderIds) ? ord.rejectedRiderIds : []);
  const reqVehicle = ord.vehicleType || params.vehicleType;

  const availableRiders = riders
    .filter((r) => {
      if (r.approvalStatus !== 'approved' || !r.isOnline || r.isAutoBlocked) return false;
      if (!isSameCountry(r.countryCode, cc)) return false;
      if (reqVehicle && !vehiclesStrictlyMatch(reqVehicle, r.vehicleType, 'delivery')) return false;
      const wallet = state.wallets[r.id];
      if (isRiderBlockedByDue(wallet?.companyDue ?? 0, state.settings.cashLimit)) return false;
      if ((activeOrdersByRider.get(r.id) || 0) > 0) return false;
      if (rejected.has(r.id)) return false;
      return haversineKm(ord!.storeLat, ord!.storeLng, r.lat, r.lng) <= deliveryMaxKm;
    })
    .sort(
      (a, b) =>
        haversineKm(ord!.storeLat, ord!.storeLng, a.lat, a.lng) -
        haversineKm(ord!.storeLat, ord!.storeLng, b.lat, b.lng)
    );

  const chosenRider = availableRiders[0];
  const offerExpiresAtIso = chosenRider ? new Date(Date.now() + 30_000).toISOString() : '';

  const updated: DeliveryDispatchOrder = {
    ...ord,
    offeredRiderId: chosenRider?.id || '',
    offeredRiderUid: chosenRider?.riderUid || '',
    offerExpiresAtIso,
    timedOutRiderIds: [],
    needsAdminManualAssign: !chosenRider,
    assignedRiderId: '',
    assignedRiderName: chosenRider
      ? `Offering to ${chosenRider.name}...`
      : 'Waiting for Available Delivery Boy...',
  };

  updateDeliveryBoyStoreState((prev) => ({
    ...prev,
    dispatchOrders: {
      ...prev.dispatchOrders,
      [cleanOrderId]: updated,
    },
  }));
  stampDispatchAssignmentOnFinanceStorage(updated);
  patchDeliveryDispatchOnServer(updated);
  void pushDeliveryDispatchToServer(updated, { autoAssign: true });
  pushDeliveryDocToFirestore('delivery_dispatch_orders', updated.id, {
    ...updated,
    assignedRiderUid: 'unassigned',
  });

  ensureOrderGroupChatRoom({
    orderId: updated.id,
    serviceId: updated.sourceServiceId,
    customerName: updated.customerName,
    customerPhone: updated.customerPhone,
    partnerId: updated.storePartnerId,
    partnerName: updated.storeName,
    riderId: '',
    riderName: '',
    orderSummary: updated.summary,
    orderStatus: 'Waiting for Delivery Boy',
    countryCode: cc,
  });

  sendOrderGroupChatMessage({
    orderId: updated.id,
    senderRole: 'customer',
    senderId: params.customerId || '',
    senderName: params.customerName || updated.customerName || 'Customer',
    msgType: 'text',
    text: `🚚 Delivery Boy Request: Order #${updated.id} (${updated.summary}) is ready for pickup at ${updated.storeName} → ${updated.customerAddress}. Available Delivery Boys, please connect & accept!`,
    roomMeta: {
      serviceId: updated.sourceServiceId,
      customerName: updated.customerName,
      customerPhone: updated.customerPhone,
      partnerId: updated.storePartnerId,
      partnerName: updated.storeName,
      orderSummary: updated.summary,
      countryCode: cc,
    },
  });

  if (chosenRider) {
    notifyDeliveryAssignmentIfForCurrentSession(updated);
    return {
      ok: true,
      riderName: chosenRider.name,
      availableRidersCount: availableRiders.length,
      message: `Connected & sent delivery alert to ${availableRiders.length} available Delivery Boy(s) (Offering to ${chosenRider.name}).`,
    };
  }

  return {
    ok: true,
    availableRidersCount: 0,
    message: `Order #${updated.id} posted to Delivery Boy open queue & Group Chat — next available rider will be alerted automatically.`,
  };
}

export function getActiveIncompleteOrdersForRider(
  riderId: string,
  stateOverride?: DeliveryBoyStoreState,
  excludeOrderId?: string
): DeliveryDispatchOrder[] {
  const cleanId = String(riderId || '').trim();
  if (!cleanId) return [];
  const state = stateOverride || safeReadStore();
  return Object.values(state.dispatchOrders).filter(
    (o) =>
      o.assignedRiderId === cleanId &&
      (!excludeOrderId || o.id !== excludeOrderId) &&
      o.stage !== 'delivered' &&
      o.stage !== 'cancelled'
  );
}

export function claimWaitingDeliveryOrdersForRider(riderId: string): DeliveryDispatchOrder[] {
  const state = safeReadStore();
  const rider =
    state.riders[riderId] || getAllDeliveryRidersMerged().find((r) => r.id === riderId);
  if (!rider || !rider.isOnline || rider.approvalStatus !== 'approved' || rider.isAutoBlocked) {
    return [];
  }
  const wallet = state.wallets[rider.id];
  if (isRiderBlockedByDue(wallet?.companyDue ?? 0, state.settings.cashLimit)) {
    return [];
  }
  // Single-Order Lock: do NOT offer/claim any new order until active order is completed
  if (getActiveIncompleteOrdersForRider(rider.id, state).length > 0) {
    return [];
  }

  const nowMs = Date.now();
  const deliveryMaxKm = getServiceRadiusKm('delivery');
  const waiting = Object.values(state.dispatchOrders)
    .filter((o) => {
      if (o.stage !== 'awaiting_store') return false;
      if (o.assignedRiderId) return false;
      if (!isSameCountry(o.countryCode, rider.countryCode)) return false;
      if (o.vehicleType && !vehiclesStrictlyMatch(o.vehicleType, rider.vehicleType, 'delivery')) {
        return false;
      }
      if ((Number(o.distanceKm) || 0) > deliveryMaxKm) return false;
      if (haversineKm(o.storeLat, o.storeLng, rider.lat, rider.lng) > deliveryMaxKm) return false;
      const rejected = Array.isArray(o.rejectedRiderIds) ? o.rejectedRiderIds : [];
      if (rejected.includes(rider.id)) return false;
      const timedOut = Array.isArray(o.timedOutRiderIds) ? o.timedOutRiderIds : [];
      if (timedOut.includes(rider.id)) return false;
      if (o.offeredRiderId && o.offeredRiderId !== rider.id) {
        const exp = Date.parse(o.offerExpiresAtIso || '') || 0;
        if (exp > nowMs) return false;
      }
      if (o.offeredRiderId === rider.id) {
        const exp = Date.parse(o.offerExpiresAtIso || '') || 0;
        if (exp > nowMs) return false;
      }
      return true;
    })
    .sort((a, b) => Date.parse(a.createdAtIso || '') - Date.parse(b.createdAtIso || ''))
    .slice(0, 1);

  if (waiting.length === 0) return [];

  const offerExpiryIso = new Date(nowMs + 30_000).toISOString();
  const offeredResults: DeliveryDispatchOrder[] = [];

  updateDeliveryBoyStoreState((prev) => {
    const nextDispatch = { ...prev.dispatchOrders };
    for (const w of waiting) {
      const updated: DeliveryDispatchOrder = {
        ...w,
        offeredRiderId: rider.id,
        offeredRiderUid: rider.riderUid || '',
        offerExpiresAtIso: offerExpiryIso,
        needsAdminManualAssign: false,
        assignedRiderName: `Offering to ${rider.name}...`,
      };
      nextDispatch[w.id] = updated;
      offeredResults.push(updated);
    }
    return {
      ...prev,
      dispatchOrders: nextDispatch,
    };
  });

  for (const ord of offeredResults) {
    patchDeliveryDispatchOnServer(ord);
    pushDeliveryDocToFirestore(
      'delivery_dispatch_orders',
      ord.id,
      {
        offeredRiderId: ord.offeredRiderId,
        offeredRiderUid: ord.offeredRiderUid || '',
        offerExpiresAtIso: ord.offerExpiresAtIso,
        needsAdminManualAssign: false,
        assignedRiderName: ord.assignedRiderName,
      },
      { skipOwnerUidStamp: true, partialUpdateOnly: true }
    );
    notifyDeliveryAssignmentIfForCurrentSession(ord);
  }

  return offeredResults;
}

export function acceptOpenDeliveryOrder(
  orderId: string,
  riderId: string
): { ok: boolean; error?: string; order?: DeliveryDispatchOrder } {
  const state = safeReadStore();
  const rider =
    state.riders[riderId] || getAllDeliveryRidersMerged().find((r) => r.id === riderId);
  if (!rider) return { ok: false, error: 'Rider profile not found.' };
  if (rider.approvalStatus !== 'approved') {
    return { ok: false, error: 'Your rider account is awaiting Admin approval.' };
  }
  const acc = typeof window !== 'undefined' ? findPartnerAccountById(riderId) : undefined;
  if (
    acc &&
    (acc.approvalStatus === 'rejected' ||
      acc.approvalStatus === 'cancelled' ||
      acc.approvalStatus === 'blocked' ||
      acc.approvalStatus === 'suspended')
  ) {
    return {
      ok: false,
      error: acc.rejectReason || `Your partner account is currently ${acc.approvalStatus}.`,
    };
  }
  if (!rider.isOnline) {
    return { ok: false, error: 'Go ONLINE first to accept delivery orders.' };
  }
  const wallet = getRiderWallet(riderId);
  if (rider.isAutoBlocked || isRiderBlockedByDue(wallet.companyDue, state.settings.cashLimit)) {
    return { ok: false, error: 'Your account is blocked due to unpaid company cash due.' };
  }

  const activeIncomplete = getActiveIncompleteOrdersForRider(rider.id, state, orderId);
  if (activeIncomplete.length > 0) {
    return {
      ok: false,
      error: `Complete your active order (#${activeIncomplete[0].id}) first before accepting a new order.`,
    };
  }

  const ord = state.dispatchOrders[orderId];
  if (!ord) return { ok: false, error: 'Order not found.' };
  if (!isSameCountry(ord.countryCode, rider.countryCode)) {
    return {
      ok: false,
      error: `This order belongs to ${getCountryDisplayName(ord.countryCode)} only.`,
    };
  }
  if (ord.vehicleType && !vehiclesStrictlyMatch(ord.vehicleType, rider.vehicleType, 'delivery')) {
    return {
      ok: false,
      error: `This order requires ${ord.vehicleType} (your registered vehicle is ${rider.vehicleType}).`,
    };
  }
  if (ord.assignedRiderId && ord.assignedRiderId !== riderId && ord.stage !== 'awaiting_store') {
    return { ok: false, error: 'This order was already accepted by another Rider.' };
  }
  const deliveryMaxKm = getServiceRadiusKm('delivery');
  const distToStore = haversineKm(ord.storeLat, ord.storeLng, rider.lat, rider.lng);
  if (distToStore > deliveryMaxKm || (Number(ord.distanceKm) || 0) > deliveryMaxKm) {
    return {
      ok: false,
      error: `This order is outside Admin's ${deliveryMaxKm} KM range for Delivery Boy.`,
    };
  }

  const nowIso = new Date().toISOString();
  let updatedOrder: DeliveryDispatchOrder | undefined;

  updateDeliveryBoyStoreState((prev) => {
    const target = prev.dispatchOrders[orderId];
    if (!target) return prev;
    updatedOrder = {
      ...target,
      assignedRiderId: rider.id,
      ...(rider.riderUid ? { assignedRiderUid: rider.riderUid } : {}),
      assignedRiderName: rider.name,
      assignedRiderMobile: rider.mobile,
      assignedRiderPhoto: rider.photoUrl,
      assignedRiderVehicleType: rider.vehicleType,
      assignedRiderPlateNumber: rider.plateNumber,
      stage: target.stage === 'awaiting_store' ? 'assigned' : target.stage,
      status: target.stage === 'awaiting_store' ? 'accepted' : target.status || 'accepted',
      offeredRiderId: '',
      offeredRiderUid: '',
      offerExpiresAtIso: '',
      needsAdminManualAssign: false,
      assignedAtIso: target.assignedAtIso || nowIso,
    };
    const nextDispatch = {
      ...prev.dispatchOrders,
      [orderId]: updatedOrder,
    };

    return {
      ...prev,
      riders: {
        ...prev.riders,
        [rider.id]: {
          ...rider,
          activeOrderId: orderId,
          updatedAtIso: nowIso,
        },
      },
      dispatchOrders: nextDispatch,
    };
  });

  if (!updatedOrder) return { ok: false, error: 'Could not accept order.' };
  stampDispatchAssignmentOnFinanceStorage(updatedOrder);
  ensureOrderGroupChatRoom({
    orderId: updatedOrder.id,
    serviceId: updatedOrder.sourceServiceId,
    customerName: updatedOrder.customerName,
    customerPhone: updatedOrder.customerPhone,
    partnerId: updatedOrder.storePartnerId,
    partnerName: updatedOrder.storeName,
    riderId: updatedOrder.assignedRiderId,
    riderName: updatedOrder.assignedRiderName,
    riderMobile: updatedOrder.assignedRiderMobile,
    orderSummary: updatedOrder.summary,
    orderStatus: 'Rider Assigned - Rider is on the way',
    countryCode: updatedOrder.countryCode,
  });
  if (typeof window !== 'undefined') {
    fetch(`/api/delivery/dispatch/${encodeURIComponent(updatedOrder.id)}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'accept',
        riderId: rider.id,
        riderName: rider.name,
        riderMobile: rider.mobile,
        riderPhoto: rider.photoUrl,
        riderUid: rider.riderUid || '',
      }),
    }).catch(() => {
      patchDeliveryDispatchOnServer(updatedOrder!);
    });
  }
  pushDeliveryDocToFirestore('delivery_dispatch_orders', updatedOrder.id, {
    ...updatedOrder,
    ...(rider.riderUid ? { assignedRiderUid: rider.riderUid } : {}),
  });
  notifyDeliveryAssignmentIfForCurrentSession(updatedOrder);

  return { ok: true, order: updatedOrder };
}

export function respondToDeliveryOffer(
  orderId: string,
  riderId: string,
  action: 'accept' | 'reject' | 'timeout'
): {
  ok: boolean;
  error?: string;
  order?: DeliveryDispatchOrder;
  reassignedTo?: string;
  needsAdminManualAssign?: boolean;
} {
  if (action === 'accept') {
    return acceptOpenDeliveryOrder(orderId, riderId);
  }

  const state = safeReadStore();
  const ord = state.dispatchOrders[orderId];
  if (!ord) return { ok: false, error: 'Order not found.' };

  const rejectedSet = new Set(Array.isArray(ord.rejectedRiderIds) ? ord.rejectedRiderIds : []);
  const timedOutSet = new Set(Array.isArray(ord.timedOutRiderIds) ? ord.timedOutRiderIds : []);
  if (riderId) {
    if (action === 'reject') {
      rejectedSet.add(riderId);
    } else {
      // Keep order in rider's Open / New Orders list on 30s timeout (do NOT add to rejectedRiderIds)
      timedOutSet.add(riderId);
    }
  }
  const rejectedRiderIds = Array.from(rejectedSet);
  const timedOutRiderIds = Array.from(timedOutSet);

  const candidates = getAllDeliveryRidersMerged(ord.countryCode)
    .filter((r) => {
      if (rejectedSet.has(r.id) || timedOutSet.has(r.id)) return false;
      if (!isSameCountry(r.countryCode, ord.countryCode)) return false;
      if (ord.vehicleType && !vehiclesStrictlyMatch(ord.vehicleType, r.vehicleType, 'delivery')) {
        return false;
      }
      if (r.approvalStatus !== 'approved' || !r.isOnline || r.isAutoBlocked) return false;
      if (getActiveIncompleteOrdersForRider(r.id, state, orderId).length > 0) return false;
      const w = state.wallets[r.id];
      return !isRiderBlockedByDue(w?.companyDue ?? 0, state.settings.cashLimit);
    })
    .sort(
      (a, b) =>
        haversineKm(ord.storeLat, ord.storeLng, a.lat, a.lng) -
        haversineKm(ord.storeLat, ord.storeLng, b.lat, b.lng)
    );

  const nextRider = candidates[0];
  const nextExpiry = nextRider ? new Date(Date.now() + 30_000).toISOString() : '';

  let updatedOrder: DeliveryDispatchOrder | undefined;
  updateDeliveryBoyStoreState((prev) => {
    const target = prev.dispatchOrders[orderId];
    if (!target) return prev;
    updatedOrder = {
      ...target,
      stage: 'awaiting_store',
      status: 'pending',
      assignedRiderId: '',
      assignedRiderMobile: '',
      assignedRiderPhoto: '',
      assignedRiderVehicleType: '',
      assignedRiderPlateNumber: '',
      offeredRiderId: nextRider?.id || '',
      offeredRiderUid: nextRider?.riderUid || '',
      offerExpiresAtIso: nextExpiry,
      rejectedRiderIds,
      timedOutRiderIds,
      needsAdminManualAssign: !nextRider,
      assignedRiderName: nextRider
        ? `Offering to ${nextRider.name}...`
        : 'Open in New Orders List',
    };
    return {
      ...prev,
      dispatchOrders: {
        ...prev.dispatchOrders,
        [orderId]: updatedOrder,
      },
    };
  });

  if (updatedOrder) {
    stampDispatchAssignmentOnFinanceStorage(updatedOrder);
    if (typeof window !== 'undefined') {
      fetch(`/api/delivery/dispatch/${encodeURIComponent(orderId)}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, riderId }),
      }).catch(() => {
        patchDeliveryDispatchOnServer(updatedOrder!);
      });
    }
    pushDeliveryDocToFirestore(
      'delivery_dispatch_orders',
      orderId,
      {
        stage: 'awaiting_store',
        status: 'pending',
        assignedRiderId: '',
        offeredRiderId: updatedOrder.offeredRiderId,
        offeredRiderUid: updatedOrder.offeredRiderUid || '',
        offerExpiresAtIso: updatedOrder.offerExpiresAtIso,
        rejectedRiderIds: updatedOrder.rejectedRiderIds,
        timedOutRiderIds: updatedOrder.timedOutRiderIds || [],
        needsAdminManualAssign: updatedOrder.needsAdminManualAssign,
        assignedRiderName: updatedOrder.assignedRiderName,
      },
      { skipOwnerUidStamp: true, partialUpdateOnly: true }
    );
    if (nextRider) {
      notifyDeliveryAssignmentIfForCurrentSession(updatedOrder);
    }
  }

  return {
    ok: true,
    order: updatedOrder,
    reassignedTo: nextRider?.name,
    needsAdminManualAssign: !nextRider,
  };
}

export function adminManualAssignDeliveryRider(
  orderId: string,
  riderId: string
): { ok: boolean; error?: string; order?: DeliveryDispatchOrder; rider?: DeliveryRiderProfile } {
  const state = safeReadStore();
  const rider =
    state.riders[riderId] || getAllDeliveryRidersMerged().find((r) => r.id === riderId);
  if (!rider) return { ok: false, error: 'Selected Rider not found.' };
  if (rider.approvalStatus !== 'approved') {
    return { ok: false, error: 'Selected Rider is not approved yet.' };
  }
  const activeIncomplete = getActiveIncompleteOrdersForRider(rider.id, state, orderId);
  if (activeIncomplete.length > 0) {
    return {
      ok: false,
      error: `${rider.name} is currently delivering #${activeIncomplete[0].id}. Assign after completion.`,
    };
  }

  let target: DeliveryDispatchOrder | undefined = state.dispatchOrders[orderId];
  if (!target && typeof window !== 'undefined') {
    try {
      const rawFin = window.localStorage.getItem(FINANCE_STORAGE_KEY);
      if (rawFin) {
        const parsed = JSON.parse(rawFin) as { orders?: ServiceFinanceOrderRecord[] };
        const finOrd = (parsed.orders || []).find((f) => f.id === orderId);
        if (finOrd) {
          target = ensureDispatchOrderSyncedFromFinanceOrder(finOrd) || undefined;
        }
      }
    } catch {
      // ignore
    }
  }
  if (!target) return { ok: false, error: 'Order dispatch record not found.' };

  const nowIso = new Date().toISOString();
  let updatedOrder: DeliveryDispatchOrder | undefined;

  updateDeliveryBoyStoreState((prev) => {
    const existing = prev.dispatchOrders[orderId] || target!;
    updatedOrder = {
      ...existing,
      assignedRiderId: rider.id,
      ...(rider.riderUid ? { assignedRiderUid: rider.riderUid } : {}),
      assignedRiderName: rider.name,
      assignedRiderMobile: rider.mobile,
      assignedRiderPhoto: rider.photoUrl,
      assignedRiderVehicleType: rider.vehicleType,
      assignedRiderPlateNumber: rider.plateNumber,
      stage:
        existing.stage === 'awaiting_store' || existing.stage === 'cancelled'
          ? 'assigned'
          : existing.stage,
      status: 'accepted',
      offeredRiderId: '',
      offeredRiderUid: '',
      offerExpiresAtIso: '',
      needsAdminManualAssign: false,
      assignedAtIso: nowIso,
    };
    return {
      ...prev,
      riders: {
        ...prev.riders,
        [rider.id]: {
          ...rider,
          activeOrderId: orderId,
          updatedAtIso: nowIso,
        },
      },
      dispatchOrders: {
        ...prev.dispatchOrders,
        [orderId]: updatedOrder,
      },
    };
  });

  if (!updatedOrder) return { ok: false, error: 'Could not assign Rider.' };
  stampDispatchAssignmentOnFinanceStorage(updatedOrder);
  ensureOrderGroupChatRoom({
    orderId: updatedOrder.id,
    serviceId: updatedOrder.sourceServiceId,
    customerName: updatedOrder.customerName,
    customerPhone: updatedOrder.customerPhone,
    partnerId: updatedOrder.storePartnerId,
    partnerName: updatedOrder.storeName,
    riderId: updatedOrder.assignedRiderId,
    riderName: updatedOrder.assignedRiderName,
    riderMobile: updatedOrder.assignedRiderMobile,
    orderSummary: updatedOrder.summary,
    orderStatus: 'Rider Assigned - Rider is on the way',
    countryCode: updatedOrder.countryCode,
  });
  if (typeof window !== 'undefined') {
    fetch(`/api/delivery/dispatch/${encodeURIComponent(updatedOrder.id)}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'admin_assign',
        riderId: rider.id,
        riderName: rider.name,
        riderMobile: rider.mobile,
        riderPhoto: rider.photoUrl,
        riderUid: rider.riderUid || '',
      }),
    }).catch(() => {
      patchDeliveryDispatchOnServer(updatedOrder!);
    });
  }
  pushDeliveryDocToFirestore('delivery_dispatch_orders', orderId, {
    ...updatedOrder,
    ...(rider.riderUid ? { assignedRiderUid: rider.riderUid } : {}),
  });
  notifyDeliveryAssignmentIfForCurrentSession(updatedOrder);

  return { ok: true, order: updatedOrder, rider };
}

export function advanceDeliveryDispatchStage(
  orderId: string,
  nextStage: DeliveryDispatchOrderStage
): { ok: boolean; order?: DeliveryDispatchOrder } {
  const nowIso = new Date().toISOString();
  let updatedOrder: DeliveryDispatchOrder | undefined;
  let updatedBatchToSync: DeliveryBatchGroup | undefined;

  updateDeliveryBoyStoreState((prev) => {
    const existing = prev.dispatchOrders[orderId];
    if (!existing) return prev;
    updatedOrder = {
      ...existing,
      stage: nextStage,
      ...(nextStage === 'picked_up' ? { pickedUpAtIso: nowIso } : {}),
      ...(nextStage === 'delivered' ? { deliveredAtIso: nowIso } : {}),
    };
    const nextDispatch = {
      ...prev.dispatchOrders,
      [orderId]: updatedOrder,
    };
    const nextRiders = { ...prev.riders };
    if (
      (nextStage === 'delivered' || nextStage === 'cancelled') &&
      nextRiders[existing.assignedRiderId]?.activeOrderId === orderId
    ) {
      const nextActiveForRider = Object.values(nextDispatch).find(
        (o) =>
          o.assignedRiderId === existing.assignedRiderId &&
          o.stage !== 'delivered' &&
          o.stage !== 'cancelled'
      );
      nextRiders[existing.assignedRiderId] = {
        ...nextRiders[existing.assignedRiderId],
        activeOrderId: nextActiveForRider?.id,
        updatedAtIso: nowIso,
      };
    }

    const nextBatches = { ...prev.batches };
    if (existing.batchId && nextBatches[existing.batchId]) {
      const batch = nextBatches[existing.batchId];
      const batchOrders = batch.orderIds.map((oid) => nextDispatch[oid]).filter(Boolean);
      const anyRemaining = batchOrders.some(
        (o) => o.stage !== 'delivered' && o.stage !== 'cancelled'
      );
      const riderObj = nextRiders[batch.riderId];
      const routePlan = riderObj
        ? buildSmartRoutePlanFromOrders(riderObj, batchOrders)
        : null;
      updatedBatchToSync = {
        ...batch,
        status: anyRemaining ? 'active' : 'completed',
        ...(routePlan
          ? {
              totalDistanceKm: routePlan.totalDistanceKm,
              estimatedMinutes: routePlan.estimatedMinutes,
            }
          : {}),
        updatedAtIso: nowIso,
      };
      nextBatches[batch.id] = updatedBatchToSync;
    }

    return {
      ...prev,
      riders: nextRiders,
      dispatchOrders: nextDispatch,
      batches: nextBatches,
    };
  });

  if (!updatedOrder) return { ok: false };
  if (updatedBatchToSync) {
    pushDeliveryDocToFirestore(
      'delivery_batches',
      updatedBatchToSync.id,
      {
        status: updatedBatchToSync.status,
        totalDistanceKm: updatedBatchToSync.totalDistanceKm,
        estimatedMinutes: updatedBatchToSync.estimatedMinutes,
        updatedAtIso: updatedBatchToSync.updatedAtIso,
      },
      { skipOwnerUidStamp: true, partialUpdateOnly: true }
    );
  }

  // Sync stage onto serviceFinanceStore order in localStorage
  try {
    const rawFin = window.localStorage.getItem(FINANCE_STORAGE_KEY);
    if (rawFin) {
      const parsed = JSON.parse(rawFin) as { orders?: ServiceFinanceOrderRecord[] };
      if (Array.isArray(parsed.orders)) {
        const nextStageIndex =
          nextStage === 'delivered'
            ? 5
            : nextStage === 'out_for_delivery'
              ? 4
              : nextStage === 'picked_up'
                ? 3
                : 2;
        const nextStageLabel =
          nextStage === 'delivered'
            ? 'Delivered / Completed'
            : nextStage === 'out_for_delivery'
              ? 'On Delivery'
              : nextStage === 'picked_up'
                ? 'Picked Up'
                : 'Partner On The Way';
        const nextOrders = parsed.orders.map((ord) =>
          ord.id === orderId
            ? {
                ...ord,
                flowStageIndex: Math.max(ord.flowStageIndex, nextStageIndex),
                flowStageLabel: nextStageLabel,
                deliveryDispatchStatus: nextStage,
                bookingStatus:
                  nextStage === 'delivered'
                    ? ('completed' as const)
                    : nextStage === 'cancelled'
                      ? ('cancelled' as const)
                      : ('in_progress' as const),
              }
            : ord
        );
        window.localStorage.setItem(
          FINANCE_STORAGE_KEY,
          JSON.stringify({ ...parsed, orders: nextOrders })
        );
        window.dispatchEvent(new CustomEvent('sc-service-finance-updated'));
      }
    }
  } catch {
    // ignore storage sync errors
  }

  if (updatedBatchToSync) {
    pushDeliveryBatchToServer(updatedBatchToSync);
  }
  pushDeliveryDocToFirestore('delivery_dispatch_orders', orderId, { ...updatedOrder });
  patchDeliveryDispatchOnServer(updatedOrder);
  const statusLabel =
    nextStage === 'delivered'
      ? 'Delivered / Completed'
      : nextStage === 'out_for_delivery'
        ? 'On Delivery'
        : nextStage === 'picked_up'
          ? 'Picked Up'
          : nextStage === 'cancelled'
            ? 'Cancelled'
            : 'Rider Assigned';
  ensureOrderGroupChatRoom({
    orderId: updatedOrder.id,
    serviceId: updatedOrder.sourceServiceId,
    customerName: updatedOrder.customerName,
    customerPhone: updatedOrder.customerPhone,
    partnerId: updatedOrder.storePartnerId,
    partnerName: updatedOrder.storeName,
    riderId: updatedOrder.assignedRiderId,
    riderName: updatedOrder.assignedRiderName,
    riderMobile: updatedOrder.assignedRiderMobile,
    orderSummary: updatedOrder.summary,
    orderStatus: statusLabel,
    countryCode: updatedOrder.countryCode,
  });
  return { ok: true, order: updatedOrder };
}

export function recordRiderCashCollection(params: {
  orderId: string;
  riderId: string;
  riderName: string;
  countryCode: string;
  totalCashCollected: number;
  deliveryCharge: number;
  sourceServiceId?: 'eats' | 'mart' | 'marketplace';
}): {
  ok: boolean;
  alreadyRecorded?: boolean;
  totalCashCollected: number;
  riderEarning: number;
  companyDueAdded: number;
  wallet: DeliveryWalletAccount;
  isNowBlocked: boolean;
} {
  const nowIso = new Date().toISOString();
  const state = safeReadStore();
  const existingOrder = state.dispatchOrders[params.orderId];
  if (existingOrder?.cashCollectedRecorded) {
    return {
      ok: true,
      alreadyRecorded: true,
      totalCashCollected: existingOrder.cashCollectedAmount ?? params.totalCashCollected,
      riderEarning: existingOrder.riderEarningAmount ?? 0,
      companyDueAdded: existingOrder.companyDueAdded ?? 0,
      wallet: getRiderWallet(params.riderId),
      isNowBlocked: getRiderWallet(params.riderId).isBlocked,
    };
  }

  const cashAmt = Math.max(0, roundMoney(params.totalCashCollected));
  const riderEarning = calculateRiderDeliveryEarning(params.deliveryCharge, state.settings);
  const companyDueAdded = Math.max(0, roundMoney(cashAmt - riderEarning));

  let nextWallet!: DeliveryWalletAccount;
  let ledgerEntry!: DeliveryCashLedgerEntry;
  let isNowBlocked = false;

  updateDeliveryBoyStoreState((prev) => {
    const riderRec = prev.riders[params.riderId];
    const wallet = ensureWallet(
      prev.wallets,
      {
        id: params.riderId,
        name: params.riderName || riderRec?.name || 'Delivery Rider',
        idNumber: riderRec?.idNumber,
        countryCode: params.countryCode,
      },
      prev.settings
    );

    const nextDue = roundMoney(wallet.companyDue + companyDueAdded);
    isNowBlocked = isRiderBlockedByDue(nextDue, prev.settings.cashLimit);

    nextWallet = {
      ...wallet,
      riderName: params.riderName || wallet.riderName,
      cashInHand: roundMoney(wallet.cashInHand + cashAmt),
      totalCashCollected: roundMoney(wallet.totalCashCollected + cashAmt),
      myEarning: roundMoney(wallet.myEarning + riderEarning),
      companyDue: nextDue,
      isBlocked: isNowBlocked,
      updatedAtIso: nowIso,
    };

    ledgerEntry = {
      id: `DLC-${params.orderId}-${Date.now().toString().slice(-5)}`,
      riderId: params.riderId,
      riderName: nextWallet.riderName,
      countryCode: normalizeCountryIso(params.countryCode) || 'AE',
      orderId: params.orderId,
      sourceServiceId: params.sourceServiceId || existingOrder?.sourceServiceId,
      type: 'cash_collected',
      cashAmount: cashAmt,
      riderEarning,
      companyDueDelta: companyDueAdded,
      paymentMethod: 'CASH',
      note: `Cash Collected on #${params.orderId} · Due to Company: ${companyDueAdded}`,
      createdAt: formatDisplayTime(nowIso),
      createdAtIso: nowIso,
    };

    const nextDispatch = { ...prev.dispatchOrders };
    const existingDispatch = nextDispatch[params.orderId];
    if (existingDispatch) {
      nextDispatch[params.orderId] = {
        ...existingDispatch,
        stage: 'delivered',
        cashCollectedRecorded: true,
        cashCollectedAmount: cashAmt,
        riderEarningAmount: riderEarning,
        companyDueAdded,
        deliveredAtIso: nowIso,
      };
    }

    const nextRiders = { ...prev.riders };
    if (nextRiders[params.riderId]) {
      const nextActive = Object.values(nextDispatch).find(
        (o) =>
          o.assignedRiderId === params.riderId &&
          o.stage !== 'delivered' &&
          o.stage !== 'cancelled'
      );
      nextRiders[params.riderId] = {
        ...nextRiders[params.riderId],
        isAutoBlocked: isNowBlocked,
        isOnline: isNowBlocked ? false : nextRiders[params.riderId].isOnline,
        blockedReason: isNowBlocked
          ? `Your Due is ${nextDue}. Pay to Company to get new orders.`
          : undefined,
        activeOrderId:
          nextRiders[params.riderId].activeOrderId === params.orderId
            ? nextActive?.id
            : nextRiders[params.riderId].activeOrderId,
        updatedAtIso: nowIso,
      };
    }

    const nextBatches = { ...prev.batches };
    if (existingDispatch?.batchId && nextBatches[existingDispatch.batchId]) {
      const batch = nextBatches[existingDispatch.batchId];
      const batchOrders = batch.orderIds.map((oid) => nextDispatch[oid]).filter(Boolean);
      const anyRemaining = batchOrders.some(
        (o) => o.stage !== 'delivered' && o.stage !== 'cancelled'
      );
      const routePlan = nextRiders[batch.riderId]
        ? buildSmartRoutePlanFromOrders(nextRiders[batch.riderId], batchOrders)
        : null;
      nextBatches[batch.id] = {
        ...batch,
        status: anyRemaining ? 'active' : 'completed',
        ...(routePlan
          ? {
              totalDistanceKm: routePlan.totalDistanceKm,
              estimatedMinutes: routePlan.estimatedMinutes,
            }
          : {}),
        updatedAtIso: nowIso,
      };
    }

    return {
      ...prev,
      riders: nextRiders,
      wallets: {
        ...prev.wallets,
        [params.riderId]: nextWallet,
      },
      ledger: [ledgerEntry, ...prev.ledger],
      dispatchOrders: nextDispatch,
      batches: nextBatches,
    };
  });

  // Update Finance order status
  try {
    const rawFin = window.localStorage.getItem(FINANCE_STORAGE_KEY);
    if (rawFin) {
      const parsed = JSON.parse(rawFin) as { orders?: ServiceFinanceOrderRecord[] };
      if (Array.isArray(parsed.orders)) {
        const nextOrders = parsed.orders.map((ord) => {
          if (ord.id !== params.orderId) return ord;
          const updated: ServiceFinanceOrderRecord = {
            ...ord,
            flowStageIndex: 5,
            flowStageLabel: 'Delivered / Completed',
            bookingStatus: 'completed',
            collectedPaymentType: 'CASH',
            paymentClearStatus: 'Pending Cash Settlement',
            paymentCollectedAtIso: nowIso,
            collectedByPartnerName: nextWallet.riderName,
            deliveredAt: nowIso.slice(0, 10),
            deliveryDispatchStatus: 'delivered',
          };
          patchServiceOrderOnServer(updated);
          return updated;
        });
        window.localStorage.setItem(
          FINANCE_STORAGE_KEY,
          JSON.stringify({ ...parsed, orders: nextOrders })
        );
        window.dispatchEvent(new CustomEvent('sc-service-finance-updated'));
      }
    }
  } catch {
    // ignore
  }

  pushDeliveryDocToFirestore('delivery_wallets', nextWallet.riderId, { ...nextWallet });
  pushDeliveryDocToFirestore('delivery_cash_ledger', ledgerEntry.id, { ...ledgerEntry });
  if (existingOrder) {
    const latest = safeReadStore();
    const freshDispatch = latest.dispatchOrders[params.orderId];
    if (freshDispatch) {
      pushDeliveryDocToFirestore('delivery_dispatch_orders', params.orderId, {
        ...freshDispatch,
      });
      patchDeliveryDispatchOnServer(freshDispatch);
    }
    if (existingOrder.batchId && latest.batches[existingOrder.batchId]) {
      const b = latest.batches[existingOrder.batchId];
      pushDeliveryBatchToServer(b);
      pushDeliveryDocToFirestore(
        'delivery_batches',
        b.id,
        {
          status: b.status,
          totalDistanceKm: b.totalDistanceKm,
          estimatedMinutes: b.estimatedMinutes,
          updatedAtIso: b.updatedAtIso,
        },
        { skipOwnerUidStamp: true, partialUpdateOnly: true }
      );
    }
  }
  if (isNowBlocked) {
    pushDeliveryDocToFirestore(
      'delivery_riders',
      params.riderId,
      {
        isAutoBlocked: true,
        isOnline: false,
        updatedAtIso: nowIso,
      },
      { skipOwnerUidStamp: true, partialUpdateOnly: true }
    );
  }

  const postHook = applyPostDeliveryHooks({
    riderId: params.riderId,
    riderName: nextWallet.riderName,
    countryCode: params.countryCode,
    orderId: params.orderId,
    sourceServiceId: params.sourceServiceId || existingOrder?.sourceServiceId,
    distanceKm: existingOrder?.distanceKm ?? 3,
    assignedAtIso: existingOrder?.assignedAtIso || existingOrder?.createdAtIso,
  });

  return {
    ok: true,
    totalCashCollected: cashAmt,
    riderEarning,
    companyDueAdded,
    wallet: postHook.wallet,
    isNowBlocked,
  };
}

export function recordRiderCardOrderEarning(params: {
  orderId: string;
  riderId: string;
  riderName: string;
  countryCode: string;
  deliveryCharge: number;
  paymentMethod?: 'CARD' | 'ONLINE';
  sourceServiceId?: 'eats' | 'mart' | 'marketplace';
}): {
  ok: boolean;
  riderEarning: number;
  adjustedFromDue: number;
  netCreditedToRider: number;
  wallet: DeliveryWalletAccount;
} {
  const nowIso = new Date().toISOString();
  const state = safeReadStore();
  const existingOrder = state.dispatchOrders[params.orderId];
  const riderEarning = calculateRiderDeliveryEarning(params.deliveryCharge, state.settings);

  if (existingOrder?.cashCollectedRecorded) {
    return {
      ok: true,
      riderEarning: existingOrder.riderEarningAmount ?? riderEarning,
      adjustedFromDue: existingOrder.cardAdjustedAmount ?? 0,
      netCreditedToRider: Math.max(
        0,
        roundMoney((existingOrder.riderEarningAmount ?? riderEarning) - (existingOrder.cardAdjustedAmount ?? 0))
      ),
      wallet: getRiderWallet(params.riderId),
    };
  }

  let nextWallet!: DeliveryWalletAccount;
  let adjusted = 0;
  let netCredited = riderEarning;
  const createdEntries: DeliveryCashLedgerEntry[] = [];

  updateDeliveryBoyStoreState((prev) => {
    const riderRec = prev.riders[params.riderId];
    const wallet = ensureWallet(
      prev.wallets,
      {
        id: params.riderId,
        name: params.riderName || riderRec?.name || 'Delivery Rider',
        idNumber: riderRec?.idNumber,
        countryCode: params.countryCode,
      },
      prev.settings
    );

    const prevDue = Math.max(0, roundMoney(wallet.companyDue));
    adjusted = prevDue > 0 ? roundMoney(Math.min(prevDue, riderEarning)) : 0;
    const nextDue = roundMoney(Math.max(0, prevDue - adjusted));
    netCredited = roundMoney(Math.max(0, riderEarning - adjusted));
    const stillBlocked = nextDue > 0 && isRiderBlockedByDue(nextDue, prev.settings.cashLimit);

    nextWallet = {
      ...wallet,
      riderName: params.riderName || wallet.riderName,
      myEarning: roundMoney(wallet.myEarning + riderEarning),
      cardEarnings: roundMoney(wallet.cardEarnings + netCredited),
      companyDue: nextDue,
      cashInHand: roundMoney(Math.max(0, wallet.cashInHand - adjusted)),
      totalAdjustedFromCard: roundMoney(wallet.totalAdjustedFromCard + adjusted),
      ...(adjusted > 0
        ? {
            lastAutoAdjustAmount: adjusted,
            lastAutoAdjustAtIso: nowIso,
            lastAutoAdjustMessage: `${adjusted} Adjusted from your Card Earnings`,
          }
        : {}),
      isBlocked: stillBlocked,
      updatedAtIso: nowIso,
    };

    createdEntries.push({
      id: `DLC-CARD-${params.orderId}-${Date.now().toString().slice(-4)}`,
      riderId: params.riderId,
      riderName: nextWallet.riderName,
      countryCode: normalizeCountryIso(params.countryCode) || 'AE',
      orderId: params.orderId,
      sourceServiceId: params.sourceServiceId || existingOrder?.sourceServiceId,
      type: adjusted > 0 ? 'card_auto_adjust' : 'card_earning',
      cashAmount: 0,
      riderEarning,
      companyDueDelta: -adjusted,
      adjustedAmount: adjusted,
      paymentMethod: params.paymentMethod === 'ONLINE' ? 'ONLINE' : 'CARD',
      note:
        adjusted > 0
          ? `Order #${params.orderId} Card Earning ${riderEarning} · ${adjusted} Auto-Adjusted against Company Due`
          : `Order #${params.orderId} Card/Online Earning credited to Wallet`,
      createdAt: formatDisplayTime(nowIso),
      createdAtIso: nowIso,
    });

    const nextDispatch = { ...prev.dispatchOrders };
    const existingDispatch = nextDispatch[params.orderId];
    if (existingDispatch) {
      nextDispatch[params.orderId] = {
        ...existingDispatch,
        stage: 'delivered',
        cashCollectedRecorded: true,
        riderEarningAmount: riderEarning,
        cardAdjustedAmount: adjusted,
        deliveredAtIso: nowIso,
      };
    }

    const nextRiders = { ...prev.riders };
    if (nextRiders[params.riderId]) {
      const unblockNow = nextDue <= 0;
      const nextActive = Object.values(nextDispatch).find(
        (o) =>
          o.assignedRiderId === params.riderId &&
          o.stage !== 'delivered' &&
          o.stage !== 'cancelled'
      );
      nextRiders[params.riderId] = {
        ...nextRiders[params.riderId],
        isAutoBlocked: unblockNow ? false : stillBlocked,
        blockedReason: unblockNow
          ? undefined
          : stillBlocked
            ? `Your Due is ${nextDue}. Pay to Company to get new orders.`
            : undefined,
        activeOrderId:
          nextRiders[params.riderId].activeOrderId === params.orderId
            ? nextActive?.id
            : nextRiders[params.riderId].activeOrderId,
        updatedAtIso: nowIso,
      };
    }

    const nextBatches = { ...prev.batches };
    if (existingDispatch?.batchId && nextBatches[existingDispatch.batchId]) {
      const batch = nextBatches[existingDispatch.batchId];
      const batchOrders = batch.orderIds.map((oid) => nextDispatch[oid]).filter(Boolean);
      const anyRemaining = batchOrders.some(
        (o) => o.stage !== 'delivered' && o.stage !== 'cancelled'
      );
      const routePlan = nextRiders[batch.riderId]
        ? buildSmartRoutePlanFromOrders(nextRiders[batch.riderId], batchOrders)
        : null;
      nextBatches[batch.id] = {
        ...batch,
        status: anyRemaining ? 'active' : 'completed',
        ...(routePlan
          ? {
              totalDistanceKm: routePlan.totalDistanceKm,
              estimatedMinutes: routePlan.estimatedMinutes,
            }
          : {}),
        updatedAtIso: nowIso,
      };
    }

    return {
      ...prev,
      riders: nextRiders,
      wallets: {
        ...prev.wallets,
        [params.riderId]: nextWallet,
      },
      ledger: [...createdEntries, ...prev.ledger],
      dispatchOrders: nextDispatch,
      batches: nextBatches,
    };
  });

  try {
    const rawFin = window.localStorage.getItem(FINANCE_STORAGE_KEY);
    if (rawFin) {
      const parsed = JSON.parse(rawFin) as { orders?: ServiceFinanceOrderRecord[] };
      if (Array.isArray(parsed.orders)) {
        const nextOrders = parsed.orders.map((ord) => {
          if (ord.id !== params.orderId) return ord;
          const updated: ServiceFinanceOrderRecord = {
            ...ord,
            flowStageIndex: 5,
            flowStageLabel: 'Delivered / Completed',
            bookingStatus: 'completed',
            collectedPaymentType: params.paymentMethod === 'ONLINE' ? 'ONLINE' : 'CARD',
            paymentClearStatus: 'Clear',
            paymentCollectedAtIso: nowIso,
            collectedByPartnerName: nextWallet.riderName,
            deliveredAt: nowIso.slice(0, 10),
            deliveryDispatchStatus: 'delivered',
          };
          patchServiceOrderOnServer(updated);
          return updated;
        });
        window.localStorage.setItem(
          FINANCE_STORAGE_KEY,
          JSON.stringify({ ...parsed, orders: nextOrders })
        );
        window.dispatchEvent(new CustomEvent('sc-service-finance-updated'));
      }
    }
  } catch {
    // ignore
  }

  pushDeliveryDocToFirestore('delivery_wallets', nextWallet.riderId, { ...nextWallet });
  for (const entry of createdEntries) {
    pushDeliveryDocToFirestore('delivery_cash_ledger', entry.id, { ...entry });
  }
  if (existingOrder) {
    const latest = safeReadStore();
    const freshDispatch = latest.dispatchOrders[params.orderId];
    if (freshDispatch) {
      pushDeliveryDocToFirestore('delivery_dispatch_orders', params.orderId, {
        ...freshDispatch,
      });
      patchDeliveryDispatchOnServer(freshDispatch);
    }
    if (existingOrder.batchId && latest.batches[existingOrder.batchId]) {
      const b = latest.batches[existingOrder.batchId];
      pushDeliveryBatchToServer(b);
      pushDeliveryDocToFirestore(
        'delivery_batches',
        b.id,
        {
          status: b.status,
          totalDistanceKm: b.totalDistanceKm,
          estimatedMinutes: b.estimatedMinutes,
          updatedAtIso: b.updatedAtIso,
        },
        { skipOwnerUidStamp: true, partialUpdateOnly: true }
      );
    }
  }

  const postHook = applyPostDeliveryHooks({
    riderId: params.riderId,
    riderName: nextWallet.riderName,
    countryCode: params.countryCode,
    orderId: params.orderId,
    sourceServiceId: params.sourceServiceId || existingOrder?.sourceServiceId,
    distanceKm: existingOrder?.distanceKm ?? 3,
    assignedAtIso: existingOrder?.assignedAtIso || existingOrder?.createdAtIso,
  });

  return {
    ok: true,
    riderEarning,
    adjustedFromDue: adjusted,
    netCreditedToRider: netCredited,
    wallet: postHook.wallet,
  };
}

export function submitRiderDepositReceipt(params: {
  riderId: string;
  riderName: string;
  riderIdNumber?: string;
  countryCode: string;
  amount: number;
  paymentMethod?: 'Bank Transfer' | 'Cash Deposit';
  bankAccountId?: string;
  bankAccountLabel?: string;
  receiptPhotoUrl: string;
  note?: string;
}): DeliveryDepositReceipt {
  const nowIso = new Date().toISOString();
  const receipt: DeliveryDepositReceipt = {
    id: `DRCP-${Date.now().toString().slice(-6)}`,
    riderId: params.riderId,
    riderName: params.riderName,
    riderIdNumber: params.riderIdNumber || '',
    countryCode: normalizeCountryIso(params.countryCode) || 'AE',
    amount: Math.max(0, roundMoney(params.amount)),
    paymentMethod: params.paymentMethod === 'Cash Deposit' ? 'Cash Deposit' : 'Bank Transfer',
    bankAccountId: params.bankAccountId,
    bankAccountLabel: params.bankAccountLabel,
    receiptPhotoUrl: params.receiptPhotoUrl,
    note: params.note?.trim() || 'Rider Cash Settlement Transfer Receipt',
    status: 'Pending',
    createdAt: formatDisplayTime(nowIso),
    createdAtIso: nowIso,
  };

  updateDeliveryBoyStoreState((prev) => ({
    ...prev,
    depositReceipts: [receipt, ...prev.depositReceipts],
  }));

  pushDeliveryDocToFirestore('delivery_deposit_receipts', receipt.id, { ...receipt });
  return receipt;
}

export function approveRiderDepositReceipt(
  receiptId: string,
  adminName = 'Admin'
): { ok: boolean; error?: string; wallet?: DeliveryWalletAccount } {
  const state = safeReadStore();
  const receipt = state.depositReceipts.find((r) => r.id === receiptId);
  if (!receipt) return { ok: false, error: 'Deposit receipt not found.' };
  if (receipt.status === 'Approved') {
    return { ok: true, wallet: getRiderWallet(receipt.riderId) };
  }

  const nowIso = new Date().toISOString();
  let updatedWallet!: DeliveryWalletAccount;
  let ledgerEntry!: DeliveryCashLedgerEntry;

  updateDeliveryBoyStoreState((prev) => {
    const wallet = ensureWallet(
      prev.wallets,
      {
        id: receipt.riderId,
        name: receipt.riderName,
        idNumber: receipt.riderIdNumber,
        countryCode: receipt.countryCode,
      },
      prev.settings
    );
    const paid = roundMoney(Math.min(wallet.companyDue, receipt.amount));
    const effectiveCleared = paid > 0 ? paid : receipt.amount;
    const nextDue = roundMoney(Math.max(0, wallet.companyDue - effectiveCleared));
    const nextCashInHand = roundMoney(Math.max(0, wallet.cashInHand - effectiveCleared));
    const unblocked = nextDue <= 0;

    updatedWallet = {
      ...wallet,
      companyDue: nextDue,
      cashInHand: nextCashInHand,
      totalPaidToCompany: roundMoney(wallet.totalPaidToCompany + receipt.amount),
      isBlocked: unblocked ? false : isRiderBlockedByDue(nextDue, prev.settings.cashLimit),
      updatedAtIso: nowIso,
    };

    ledgerEntry = {
      id: `DLC-DEP-${receipt.id}`,
      riderId: receipt.riderId,
      riderName: receipt.riderName,
      countryCode: receipt.countryCode,
      type: 'bank_deposit_approved',
      cashAmount: receipt.amount,
      riderEarning: 0,
      companyDueDelta: -effectiveCleared,
      paymentMethod: receipt.paymentMethod,
      receiptPhotoUrl: receipt.receiptPhotoUrl,
      note: `Receipt Approved by ${adminName}${receipt.bankAccountLabel ? ` (${receipt.bankAccountLabel})` : ''}`,
      createdAt: formatDisplayTime(nowIso),
      createdAtIso: nowIso,
    };

    const nextRiders = { ...prev.riders };
    if (nextRiders[receipt.riderId]) {
      nextRiders[receipt.riderId] = {
        ...nextRiders[receipt.riderId],
        isAutoBlocked: updatedWallet.isBlocked,
        blockedReason: updatedWallet.isBlocked
          ? `Your Due is ${nextDue}. Pay to Company to get new orders.`
          : undefined,
        updatedAtIso: nowIso,
      };
    }

    return {
      ...prev,
      riders: nextRiders,
      wallets: {
        ...prev.wallets,
        [receipt.riderId]: updatedWallet,
      },
      ledger: [ledgerEntry, ...prev.ledger],
      depositReceipts: prev.depositReceipts.map((r) =>
        r.id === receiptId
          ? { ...r, status: 'Approved' as const, reviewedBy: adminName, reviewedAtIso: nowIso }
          : r
      ),
    };
  });

  const knownRiderUid =
    (receipt as DeliveryDepositReceipt & { riderUid?: string }).riderUid ||
    updatedWallet.riderUid ||
    safeReadStore().riders[receipt.riderId]?.riderUid;
  pushDeliveryDocToFirestore(
    'delivery_wallets',
    updatedWallet.riderId,
    { ...updatedWallet },
    { skipOwnerUidStamp: true, partialUpdateOnly: true }
  );
  pushDeliveryDocToFirestore('delivery_cash_ledger', ledgerEntry.id, {
    ...ledgerEntry,
    ...(knownRiderUid ? { riderUid: knownRiderUid } : {}),
  });
  pushDeliveryDocToFirestore(
    'delivery_deposit_receipts',
    receiptId,
    {
      status: 'Approved',
      reviewedBy: adminName,
      reviewedAtIso: nowIso,
    },
    { skipOwnerUidStamp: true, partialUpdateOnly: true }
  );
  return { ok: true, wallet: updatedWallet };
}

export function rejectRiderDepositReceipt(
  receiptId: string,
  adminName = 'Admin',
  reason = 'Receipt unclear or payment not received.'
): void {
  const nowIso = new Date().toISOString();
  updateDeliveryBoyStoreState((prev) => ({
    ...prev,
    depositReceipts: prev.depositReceipts.map((r) =>
      r.id === receiptId
        ? {
            ...r,
            status: 'Rejected' as const,
            rejectReason: reason,
            reviewedBy: adminName,
            reviewedAtIso: nowIso,
          }
        : r
    ),
  }));
  pushDeliveryDocToFirestore(
    'delivery_deposit_receipts',
    receiptId,
    {
      status: 'Rejected',
      rejectReason: reason,
      reviewedBy: adminName,
      reviewedAtIso: nowIso,
    },
    { skipOwnerUidStamp: true, partialUpdateOnly: true }
  );
}

export function markRiderCashReceivedAtOffice(params: {
  riderId: string;
  amount?: number;
  adminName?: string;
  note?: string;
}): { ok: boolean; clearedAmount: number; wallet: DeliveryWalletAccount } {
  const nowIso = new Date().toISOString();
  let updatedWallet!: DeliveryWalletAccount;
  let ledgerEntry!: DeliveryCashLedgerEntry;
  let clearedAmount = 0;

  updateDeliveryBoyStoreState((prev) => {
    const riderRec = prev.riders[params.riderId];
    const wallet = ensureWallet(
      prev.wallets,
      {
        id: params.riderId,
        name: riderRec?.name || 'Delivery Rider',
        idNumber: riderRec?.idNumber,
        countryCode: riderRec?.countryCode || 'AE',
      },
      prev.settings
    );
    const currentDue = Math.max(0, roundMoney(wallet.companyDue));
    clearedAmount =
      typeof params.amount === 'number' && params.amount > 0
        ? roundMoney(Math.min(currentDue, params.amount))
        : currentDue;
    const nextDue = roundMoney(Math.max(0, currentDue - clearedAmount));
    const unblocked = nextDue <= 0;

    updatedWallet = {
      ...wallet,
      companyDue: nextDue,
      cashInHand: roundMoney(Math.max(0, wallet.cashInHand - clearedAmount)),
      totalPaidToCompany: roundMoney(wallet.totalPaidToCompany + clearedAmount),
      isBlocked: unblocked ? false : isRiderBlockedByDue(nextDue, prev.settings.cashLimit),
      updatedAtIso: nowIso,
    };

    ledgerEntry = {
      id: `DLC-OFF-${Date.now().toString().slice(-6)}`,
      riderId: params.riderId,
      riderName: wallet.riderName,
      countryCode: wallet.countryCode,
      type: 'office_cash_drop',
      cashAmount: clearedAmount,
      riderEarning: 0,
      companyDueDelta: -clearedAmount,
      paymentMethod: 'Office Cash Drop',
      note:
        params.note?.trim() ||
        `Cash Received at Office by ${params.adminName || 'Admin'} (${clearedAmount})`,
      createdAt: formatDisplayTime(nowIso),
      createdAtIso: nowIso,
    };

    const nextRiders = { ...prev.riders };
    if (nextRiders[params.riderId]) {
      nextRiders[params.riderId] = {
        ...nextRiders[params.riderId],
        isAutoBlocked: updatedWallet.isBlocked,
        blockedReason: updatedWallet.isBlocked
          ? `Your Due is ${nextDue}. Pay to Company to get new orders.`
          : undefined,
        updatedAtIso: nowIso,
      };
    }

    return {
      ...prev,
      riders: nextRiders,
      wallets: {
        ...prev.wallets,
        [params.riderId]: updatedWallet,
      },
      ledger: clearedAmount > 0 ? [ledgerEntry, ...prev.ledger] : prev.ledger,
    };
  });

    const latestState = safeReadStore();
    const updatedRiderRec = latestState.riders[params.riderId];
    if (updatedRiderRec) {
      void pushDeliveryRiderToServer(updatedRiderRec);
    }
    if (clearedAmount > 0) {
      const knownRiderUid =
        updatedWallet.riderUid || updatedRiderRec?.riderUid;
      pushDeliveryDocToFirestore(
        'delivery_wallets',
        updatedWallet.riderId,
        { ...updatedWallet },
        { skipOwnerUidStamp: true, partialUpdateOnly: true }
      );
      pushDeliveryDocToFirestore('delivery_cash_ledger', ledgerEntry.id, {
        ...ledgerEntry,
        ...(knownRiderUid ? { riderUid: knownRiderUid } : {}),
      });
    }
    return { ok: true, clearedAmount, wallet: updatedWallet };
  }

export function clearRiderCompanyDueByAdmin(
  riderId: string,
  adminName = 'Admin',
  note = 'Cleared by Company 48h Settlement Control'
): { ok: boolean; clearedAmount: number; wallet: DeliveryWalletAccount } {
  return markRiderCashReceivedAtOffice({
    riderId,
    adminName,
    note,
  });
}

let deliveryFirestoreUnsubs: Unsubscribe[] = [];
let deliveryAuthUnsub: Unsubscribe | null = null;
let deliverySyncInitialized = false;
let deliveryFirestoreUiActivated = false;
let startDeliveryListenersFn: (() => void) | null = null;

export function activateDeliveryBoyFirestoreSync(): void {
  deliveryFirestoreUiActivated = true;
  startDeliveryListenersFn?.();
}

export function initDeliveryBoyFirestoreSync(): void {
  if (typeof window === 'undefined' || deliverySyncInitialized) return;
  deliverySyncInitialized = true;

  // Always initialize Express/SSE + BroadcastChannel real-time delivery sync (works for Mobile+Password AND Firebase Auth logins)
  initDeliveryRealtimeServerSync();

  const stopAll = () => {
    for (const unsub of deliveryFirestoreUnsubs) {
      try {
        unsub();
      } catch {
        // ignore
      }
    }
    deliveryFirestoreUnsubs = [];
  };

  const startListeners = () => {
    stopAll();
    const u = auth.currentUser;
    if (!u || (!u.emailVerified && !(u.phoneNumber && u.phoneNumber.length > 0))) return;
    const isAdminAccount = Boolean(
      u.email && u.emailVerified && ADMIN_SYNC_EMAILS.has(u.email.toLowerCase())
    );
    const sess = getAuthSession();
    const isDeliverySession = Boolean(
      sess?.activeRole === 'partner' && sess?.partnersByService?.delivery
    );
    // Avoid attaching 10 Firestore collection listeners eagerly unless Admin, Delivery partner, or Delivery/Admin screen activated
    if (!isAdminAccount && !isDeliverySession && !deliveryFirestoreUiActivated) {
      return;
    }

    const addCollectionListener = (
      colName: string,
      qRef: ReturnType<typeof collection> | ReturnType<typeof query>,
      onSnap: (docs: Array<{ id: string; data: Record<string, unknown> }>) => void
    ) => {
      const unsub = onSnapshot(
        qRef,
        (snap) => {
          onSnap(snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> })));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, colName);
          } catch {
            // isolated gracefully
          }
        }
      );
      deliveryFirestoreUnsubs.push(unsub);
    };

    // Single public settings document (get only for non-admins; zero hidden commission exposure)
    const unsubGlobalSettings = onSnapshot(
      doc(db, 'delivery_settings', 'global'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Partial<DeliveryAdminSettings>;
        updateDeliveryBoyStoreState((prev) => {
          const nextSettings = mergeIncomingDeliverySettings(prev.settings, data);
          if (nextSettings === prev.settings) return prev;
          return {
            ...prev,
            settings: nextSettings,
          };
        });
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, 'delivery_settings/global');
        } catch {
          // isolated gracefully
        }
      }
    );
    deliveryFirestoreUnsubs.push(unsubGlobalSettings);

    if (isAdminAccount) {
      const unsubCommission = onSnapshot(
        doc(db, 'delivery_settings', 'commission'),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as Partial<DeliveryAdminSettings>;
          updateDeliveryBoyStoreState((prev) => {
            const nextSettings = mergeIncomingDeliverySettings(prev.settings, {
              commissionType: data.commissionType ?? prev.settings.commissionType,
              commissionValue: data.commissionValue ?? prev.settings.commissionValue,
              updatedAtIso: data.updatedAtIso,
            });
            if (nextSettings === prev.settings) return prev;
            return {
              ...prev,
              settings: nextSettings,
            };
          });
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'delivery_settings/commission');
          } catch {
            // isolated gracefully
          }
        }
      );
      deliveryFirestoreUnsubs.push(unsubCommission);
    }

    const ridersRef = isAdminAccount
      ? collection(db, 'delivery_riders')
      : query(collection(db, 'delivery_riders'), where('riderUid', '==', u.uid));
    addCollectionListener('delivery_riders', ridersRef, (docs) => {
      if (docs.length === 0) return;
      updateDeliveryBoyStoreState((prev) => {
        const nextRiders = { ...prev.riders };
        for (const { id, data } of docs) {
          const existing = nextRiders[id];
          nextRiders[id] = {
            ...(existing || ({} as DeliveryRiderProfile)),
            id,
            ...(typeof data.riderUid === 'string'
              ? { riderUid: data.riderUid }
              : existing?.riderUid
                ? { riderUid: existing.riderUid }
                : {}),
            name: typeof data.name === 'string' ? data.name : existing?.name || 'Delivery Rider',
            idNumber: typeof data.idNumber === 'string' ? data.idNumber : existing?.idNumber || '',
            mobile: typeof data.mobile === 'string' ? data.mobile : existing?.mobile || '',
            photoUrl:
              typeof data.photoUrl === 'string' && data.photoUrl
                ? data.photoUrl
                : existing?.photoUrl || deliveryBoyBikeImg,
            countryCode: typeof data.countryCode === 'string' ? data.countryCode : existing?.countryCode || 'AE',
            city: typeof data.city === 'string' ? data.city : existing?.city || 'Dubai',
            area: typeof data.area === 'string' ? data.area : existing?.area || 'Main Area',
            lat: typeof data.lat === 'number' ? data.lat : existing?.lat ?? 25.2048,
            lng: typeof data.lng === 'number' ? data.lng : existing?.lng ?? 55.2708,
            vehicleType: typeof data.vehicleType === 'string' ? data.vehicleType : existing?.vehicleType || 'Bike',
            isOnline: typeof data.isOnline === 'boolean' ? data.isOnline : existing?.isOnline ?? false,
            approvalStatus:
              (data.approvalStatus as DeliveryRiderProfile['approvalStatus']) ||
              existing?.approvalStatus ||
              'approved',
            isAutoBlocked:
              typeof data.isAutoBlocked === 'boolean' ? data.isAutoBlocked : existing?.isAutoBlocked ?? false,
            averageRating:
              typeof data.averageRating === 'number' ? data.averageRating : existing?.averageRating ?? 5,
            ratingCount:
              typeof data.ratingCount === 'number' ? data.ratingCount : existing?.ratingCount ?? 0,
            createdAtIso: existing?.createdAtIso || new Date().toISOString(),
            updatedAtIso:
              typeof data.updatedAtIso === 'string' ? data.updatedAtIso : new Date().toISOString(),
          };
        }
        return JSON.stringify(prev.riders) === JSON.stringify(nextRiders)
          ? prev
          : { ...prev, riders: nextRiders };
      });
    });

    const walletsRef = isAdminAccount
      ? collection(db, 'delivery_wallets')
      : query(collection(db, 'delivery_wallets'), where('riderUid', '==', u.uid));
    addCollectionListener('delivery_wallets', walletsRef, (docs) => {
      if (docs.length === 0) return;
      updateDeliveryBoyStoreState((prev) => {
        const nextWallets = { ...prev.wallets };
        for (const { id, data } of docs) {
          nextWallets[id] = {
            ...(nextWallets[id] || ({} as DeliveryWalletAccount)),
            ...(data as unknown as Partial<DeliveryWalletAccount>),
            riderId: id,
          };
        }
        return JSON.stringify(prev.wallets) === JSON.stringify(nextWallets)
          ? prev
          : { ...prev, wallets: nextWallets };
      });
    });

    const receiptsRef = isAdminAccount
      ? collection(db, 'delivery_deposit_receipts')
      : query(collection(db, 'delivery_deposit_receipts'), where('riderUid', '==', u.uid));
    addCollectionListener('delivery_deposit_receipts', receiptsRef, (docs) => {
      if (docs.length === 0) return;
      updateDeliveryBoyStoreState((prev) => {
        const map = new Map(prev.depositReceipts.map((r) => [r.id, r]));
        for (const { id, data } of docs) {
          map.set(id, {
            ...(map.get(id) || ({} as DeliveryDepositReceipt)),
            ...(data as unknown as Partial<DeliveryDepositReceipt>),
            id,
          });
        }
        const merged = Array.from(map.values()).sort(
          (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
        );
        return JSON.stringify(prev.depositReceipts) === JSON.stringify(merged)
          ? prev
          : { ...prev, depositReceipts: merged };
      });
    });

    const dispatchRef = isAdminAccount
      ? collection(db, 'delivery_dispatch_orders')
      : query(collection(db, 'delivery_dispatch_orders'), where('assignedRiderUid', '==', u.uid));
    addCollectionListener('delivery_dispatch_orders', dispatchRef, (docs) => {
      if (docs.length === 0) return;
      for (const { id, data } of docs) {
        mergeRemoteDispatchOrderIntoStore({
          ...(data as unknown as Partial<DeliveryDispatchOrder>),
          id,
        });
      }
    });

    if (!isAdminAccount) {
      const openWaitingRef = query(
        collection(db, 'delivery_dispatch_orders'),
        where('stage', '==', 'awaiting_store')
      );
      addCollectionListener('delivery_dispatch_orders_waiting', openWaitingRef, (docs) => {
        if (docs.length === 0) return;
        for (const { id, data } of docs) {
          mergeRemoteDispatchOrderIntoStore({
            ...(data as unknown as Partial<DeliveryDispatchOrder>),
            id,
          });
        }
      });

      const pendingStatusRef = query(
        collection(db, 'delivery_dispatch_orders'),
        where('status', '==', 'pending')
      );
      addCollectionListener('delivery_dispatch_orders_pending_status', pendingStatusRef, (docs) => {
        if (docs.length === 0) return;
        for (const { id, data } of docs) {
          mergeRemoteDispatchOrderIntoStore({
            ...(data as unknown as Partial<DeliveryDispatchOrder>),
            id,
          });
        }
      });
    }

    const sosRef = isAdminAccount
      ? collection(db, 'delivery_sos_alerts')
      : query(collection(db, 'delivery_sos_alerts'), where('riderUid', '==', u.uid));
    addCollectionListener('delivery_sos_alerts', sosRef, (docs) => {
      if (docs.length === 0) return;
      updateDeliveryBoyStoreState((prev) => {
        const map = new Map(prev.sosAlerts.map((a) => [a.id, a]));
        for (const { id, data } of docs) {
          map.set(id, {
            ...(map.get(id) || ({} as DeliverySosAlert)),
            ...(data as unknown as Partial<DeliverySosAlert>),
            id,
          });
        }
        const merged = Array.from(map.values()).sort(
          (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
        );
        return JSON.stringify(prev.sosAlerts) === JSON.stringify(merged)
          ? prev
          : { ...prev, sosAlerts: merged };
      });
    });

    const accidentsRef = isAdminAccount
      ? collection(db, 'delivery_accident_reports')
      : query(collection(db, 'delivery_accident_reports'), where('riderUid', '==', u.uid));
    addCollectionListener('delivery_accident_reports', accidentsRef, (docs) => {
      if (docs.length === 0) return;
      updateDeliveryBoyStoreState((prev) => {
        const map = new Map(prev.accidentReports.map((a) => [a.id, a]));
        for (const { id, data } of docs) {
          map.set(id, {
            ...(map.get(id) || ({} as DeliveryAccidentReport)),
            ...(data as unknown as Partial<DeliveryAccidentReport>),
            id,
          });
        }
        const merged = Array.from(map.values()).sort(
          (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
        );
        return JSON.stringify(prev.accidentReports) === JSON.stringify(merged)
          ? prev
          : { ...prev, accidentReports: merged };
      });
    });

    const shiftRef = isAdminAccount
      ? collection(db, 'delivery_shift_logs')
      : query(collection(db, 'delivery_shift_logs'), where('riderUid', '==', u.uid));
    addCollectionListener('delivery_shift_logs', shiftRef, (docs) => {
      if (docs.length === 0) return;
      updateDeliveryBoyStoreState((prev) => {
        const map = new Map(prev.shiftLogs.map((s) => [s.id, s]));
        for (const { id, data } of docs) {
          map.set(id, {
            ...(map.get(id) || ({} as DeliveryShiftDaySummary)),
            ...(data as unknown as Partial<DeliveryShiftDaySummary>),
            id,
          });
        }
        const merged = Array.from(map.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        return JSON.stringify(prev.shiftLogs) === JSON.stringify(merged)
          ? prev
          : { ...prev, shiftLogs: merged };
      });
    });

    const fraudRef = isAdminAccount
      ? collection(db, 'delivery_fraud_alerts')
      : query(collection(db, 'delivery_fraud_alerts'), where('riderUid', '==', u.uid));
    addCollectionListener('delivery_fraud_alerts', fraudRef, (docs) => {
      if (docs.length === 0) return;
      updateDeliveryBoyStoreState((prev) => {
        const map = new Map(prev.fraudAlerts.map((f) => [f.id, f]));
        for (const { id, data } of docs) {
          map.set(id, {
            ...(map.get(id) || ({} as DeliveryFraudAlert)),
            ...(data as unknown as Partial<DeliveryFraudAlert>),
            id,
          });
        }
        const merged = Array.from(map.values()).sort(
          (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
        );
        return JSON.stringify(prev.fraudAlerts) === JSON.stringify(merged)
          ? prev
          : { ...prev, fraudAlerts: merged };
      });
    });

    const batchesRef = isAdminAccount
      ? collection(db, 'delivery_batches')
      : query(collection(db, 'delivery_batches'), where('riderUid', '==', u.uid));
    addCollectionListener('delivery_batches', batchesRef, (docs) => {
      if (docs.length === 0) return;
      updateDeliveryBoyStoreState((prev) => {
        const nextBatches = { ...prev.batches };
        for (const { id, data } of docs) {
          nextBatches[id] = {
            ...(nextBatches[id] || ({} as DeliveryBatchGroup)),
            ...(data as unknown as Partial<DeliveryBatchGroup>),
            id,
          };
        }
        return JSON.stringify(prev.batches) === JSON.stringify(nextBatches)
          ? prev
          : { ...prev, batches: nextBatches };
      });
    });
  };

  startDeliveryListenersFn = startListeners;
  deliveryAuthUnsub?.();
  deliveryAuthUnsub = subscribeFirebaseAuthState(() => {
    startListeners();
  });
  startListeners();

  window.addEventListener(
    'pagehide',
    () => {
      stopAll();
      deliveryAuthUnsub?.();
      deliveryAuthUnsub = null;
      startDeliveryListenersFn = null;
      deliverySyncInitialized = false;
    },
    { once: true }
  );
}

export function getStoreCoordsForOrder(
  serviceId: 'eats' | 'mart' | 'marketplace',
  partnerId?: string,
  partnerName?: string,
  countryCode?: string
): { lat: number; lng: number } {
  const cc = normalizeCountryIso(countryCode) || 'AE';
  const fallback = resolveCityCoordinates(cc, partnerName) || { lat: 25.2048, lng: 55.2708 };
  try {
    const rawPanel = window.localStorage.getItem(ADMIN_PANEL_STORAGE_KEY);
    if (rawPanel) {
      const parsed = JSON.parse(rawPanel) as {
        providers?: Array<{
          id?: string;
          serviceId?: string;
          name?: string;
          lat?: number;
          lng?: number;
        }>;
      };
      const match = (parsed.providers || []).find(
        (p) =>
          (partnerId && p.id === partnerId) ||
          (partnerName &&
            p.serviceId === serviceId &&
            p.name?.trim().toLowerCase() === partnerName.trim().toLowerCase())
      );
      if (match && typeof match.lat === 'number' && typeof match.lng === 'number') {
        return { lat: match.lat, lng: match.lng };
      }
    }
  } catch {
    // ignore
  }
  return fallback;
}

/* ============================================================================
 * ADVANCED RIDER FEATURES:
 * 1. SOS Emergency + Siren
 * 2. Fake GPS & Geofence Fraud Protection
 * 3. Shift / Duty Tracking
 * 4. Incentives / Bonus Progress & Auto-Payout
 * 5. Rating + Penalties (Reject / Cancel / Late > 30 mins)
 * 6. Accident / Insurance Reports
 * ========================================================================== */

export function detectFakeGpsFromReading(
  rider: DeliveryRiderProfile | undefined,
  lat: number,
  lng: number,
  accuracy: number
): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return 'Invalid GPS coordinates received.';
  }
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) {
    return 'Null Island (0,0) spoofed GPS coordinates detected.';
  }
  if (!Number.isFinite(accuracy) || accuracy <= 0) {
    return 'Mock/synthetic GPS accuracy (<= 0m) detected.';
  }
  if (rider?.lastGpsFix) {
    const dtHours = (Date.now() - rider.lastGpsFix.timestampMs) / 3_600_000;
    if (dtHours > 0 && dtHours < 1 / 30) {
      const jumpKm = haversineKm(rider.lastGpsFix.lat, rider.lastGpsFix.lng, lat, lng);
      const speedKmh = jumpKm / dtHours;
      if (jumpKm > 3 && speedKmh > 180) {
        return `Impossible GPS teleportation (${Math.round(jumpKm)} km in ${Math.round(
          dtHours * 3600
        )}s).`;
      }
    }
  }
  return null;
}

function logFraudAlertInternal(params: {
  riderId: string;
  riderName: string;
  countryCode: string;
  type: DeliveryFraudAlert['type'];
  message: string;
  orderId?: string;
  lat?: number;
  lng?: number;
  distanceMeters?: number;
}): DeliveryFraudAlert {
  const nowIso = new Date().toISOString();
  const alert: DeliveryFraudAlert = {
    id: `FRD-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    riderId: params.riderId,
    riderName: params.riderName,
    countryCode: normalizeCountryIso(params.countryCode) || 'AE',
    type: params.type,
    message: params.message,
    ...(params.orderId ? { orderId: params.orderId } : {}),
    ...(typeof params.lat === 'number' ? { lat: params.lat } : {}),
    ...(typeof params.lng === 'number' ? { lng: params.lng } : {}),
    ...(typeof params.distanceMeters === 'number'
      ? { distanceMeters: Math.round(params.distanceMeters) }
      : {}),
    createdAt: formatDisplayTime(nowIso),
    createdAtIso: nowIso,
  };
  updateDeliveryBoyStoreState((prev) => ({
    ...prev,
    fraudAlerts: [alert, ...prev.fraudAlerts].slice(0, 120),
  }));
  pushDeliveryDocToFirestore('delivery_fraud_alerts', alert.id, { ...alert });
  return alert;
}

export function updateRiderLiveLocation(
  riderId: string,
  lat: number,
  lng: number,
  accuracy = 18
): { ok: boolean; error?: string } {
  const state = safeReadStore();
  const rider = state.riders[riderId];
  const anomaly = detectFakeGpsFromReading(rider, lat, lng, accuracy);
  if (anomaly) {
    logFraudAlertInternal({
      riderId,
      riderName: rider?.name || 'Delivery Rider',
      countryCode: rider?.countryCode || 'AE',
      type: 'fake_gps',
      message: anomaly,
      lat,
      lng,
    });
    return { ok: false, error: 'Fake Location Detected, Cannot Go Online' };
  }
  const nowIso = new Date().toISOString();
  updateDeliveryBoyStoreState((prev) => {
    const existing = prev.riders[riderId];
    if (!existing) return prev;
    return {
      ...prev,
      riders: {
        ...prev.riders,
        [riderId]: {
          ...existing,
          lat,
          lng,
          lastGpsFix: {
            lat,
            lng,
            timestampMs: Date.now(),
            accuracy,
          },
          updatedAtIso: nowIso,
        },
      },
    };
  });
  pushDeliveryDocToFirestore('delivery_riders', riderId, {
    id: riderId,
    name: rider?.name || 'Delivery Rider',
    ...(rider?.riderUid ? { riderUid: rider.riderUid } : {}),
    lat,
    lng,
    updatedAtIso: nowIso,
  });
  const latestRider = safeReadStore().riders[riderId];
  if (latestRider) {
    void pushDeliveryRiderToServer(latestRider);
  }
  return { ok: true };
}

export function verifyRiderGeofenceAction(params: {
  riderId: string;
  action: 'pickup' | 'delivery';
  orderId: string;
  targetLat: number;
  targetLng: number;
  currentCoords?: { lat: number; lng: number; accuracy?: number };
}): { ok: boolean; distanceMeters: number; maxMeters: number; warning?: string; error?: string } {
  const state = safeReadStore();
  const rider =
    state.riders[params.riderId] || getAllDeliveryRidersMerged().find((r) => r.id === params.riderId);
  const maxMeters = Math.max(20000, state.settings.geofenceRadiusMeters || 20000);
  const riderLat = params.currentCoords?.lat ?? rider?.lat ?? params.targetLat;
  const riderLng = params.currentCoords?.lng ?? rider?.lng ?? params.targetLng;

  const distanceMeters = Math.round(haversineKm(riderLat, riderLng, params.targetLat, params.targetLng) * 1000);
  if (distanceMeters > maxMeters) {
    const warnMsg = `You are far (${distanceMeters}m away from ${params.action === 'pickup' ? 'Pickup' : 'Customer'} Location)`;
    return {
      ok: true,
      distanceMeters,
      maxMeters,
      warning: warnMsg,
    };
  }

  return { ok: true, distanceMeters, maxMeters };
}

export async function captureAndVerifyRiderGps(
  riderId: string,
  action: 'online' | 'pickup' | 'delivery',
  target?: { orderId: string; lat: number; lng: number }
): Promise<{
  ok: boolean;
  coords?: { lat: number; lng: number; accuracy: number };
  distanceMeters?: number;
  warning?: string;
  error?: string;
}> {
  const state = safeReadStore();
  const rider =
    state.riders[riderId] || getAllDeliveryRidersMerged().find((r) => r.id === riderId);

  const readBrowserGps = (): Promise<{ lat: number; lng: number; accuracy: number } | null> =>
    new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracy: pos.coords.accuracy,
          });
        },
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 4500, maximumAge: 10000 }
      );
    });

  const live = await readBrowserGps();
  const effectiveCoords = live || {
    lat: rider?.lat ?? 25.2048,
    lng: rider?.lng ?? 55.2708,
    accuracy: 25,
  };

  if (live) {
    if (action === 'online') {
      const fakeErr = detectFakeGpsFromReading(rider, live.lat, live.lng, live.accuracy);
      if (fakeErr) {
        logFraudAlertInternal({
          riderId,
          riderName: rider?.name || 'Delivery Rider',
          countryCode: rider?.countryCode || 'AE',
          type: 'fake_gps',
          message: fakeErr,
          orderId: target?.orderId,
          lat: live.lat,
          lng: live.lng,
        });
        return { ok: false, error: 'Fake Location Detected, Cannot Go Online' };
      }
    }
    updateRiderLiveLocation(riderId, live.lat, live.lng, live.accuracy);
  }

  if ((action === 'pickup' || action === 'delivery') && target) {
    const geoCheck = verifyRiderGeofenceAction({
      riderId,
      action,
      orderId: target.orderId,
      targetLat: target.lat,
      targetLng: target.lng,
      currentCoords: effectiveCoords,
    });
    return {
      ok: true,
      coords: effectiveCoords,
      distanceMeters: geoCheck.distanceMeters,
      ...(geoCheck.warning ? { warning: geoCheck.warning } : {}),
    };
  }

  return { ok: true, coords: effectiveCoords };
}

export function playAdminSosAlarmSound(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [880, 660, 880, 660, 988, 740].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      gain.gain.value = 0.14;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const start = ctx.currentTime + i * 0.16;
      osc.start(start);
      osc.stop(start + 0.14);
    });
  } catch {
    // ignore audio block
  }
}

export function triggerRiderSosAlert(params: {
  riderId: string;
  reason: DeliverySosReason;
  note?: string;
  lat?: number;
  lng?: number;
  address?: string;
}): DeliverySosAlert {
  const state = safeReadStore();
  const rider =
    state.riders[params.riderId] || getAllDeliveryRidersMerged().find((r) => r.id === params.riderId);
  const nowIso = new Date().toISOString();
  const lat = params.lat ?? rider?.lat ?? 25.2048;
  const lng = params.lng ?? rider?.lng ?? 55.2708;

  const alert: DeliverySosAlert = {
    id: `SOS-${Date.now().toString().slice(-6)}`,
    riderId: params.riderId,
    riderName: rider?.name || 'Delivery Rider',
    riderIdNumber: rider?.idNumber || params.riderId,
    riderMobile: rider?.mobile || '',
    countryCode: rider?.countryCode || 'AE',
    lat,
    lng,
    address:
      params.address?.trim() ||
      `${rider?.area ? `${rider.area}, ` : ''}${rider?.city || 'City'} (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    reason: params.reason,
    ...(params.note?.trim() ? { note: params.note.trim().slice(0, 240) } : {}),
    status: 'Pending',
    createdAt: formatDisplayTime(nowIso),
    createdAtIso: nowIso,
  };

  updateDeliveryBoyStoreState((prev) => ({
    ...prev,
    sosAlerts: [alert, ...prev.sosAlerts],
  }));

  pushDeliveryDocToFirestore('delivery_sos_alerts', alert.id, { ...alert });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sc-delivery-sos-alert', { detail: alert }));
  }
  return alert;
}

export function resolveSosAlert(alertId: string, adminName = 'Admin'): void {
  const nowIso = new Date().toISOString();
  updateDeliveryBoyStoreState((prev) => ({
    ...prev,
    sosAlerts: prev.sosAlerts.map((a) =>
      a.id === alertId
        ? { ...a, status: 'Resolved' as const, resolvedBy: adminName, resolvedAtIso: nowIso }
        : a
    ),
  }));
  pushDeliveryDocToFirestore(
    'delivery_sos_alerts',
    alertId,
    {
      status: 'Resolved',
      resolvedBy: adminName,
      resolvedAtIso: nowIso,
    },
    { skipOwnerUidStamp: true, partialUpdateOnly: true }
  );
}

export function submitRiderAccidentReport(params: {
  riderId: string;
  description: string;
  photos: string[];
  lat?: number;
  lng?: number;
  locationText?: string;
}): DeliveryAccidentReport {
  const state = safeReadStore();
  const rider =
    state.riders[params.riderId] || getAllDeliveryRidersMerged().find((r) => r.id === params.riderId);
  const nowIso = new Date().toISOString();
  const lat = params.lat ?? rider?.lat ?? 25.2048;
  const lng = params.lng ?? rider?.lng ?? 55.2708;

  const report: DeliveryAccidentReport = {
    id: `ACC-${Date.now().toString().slice(-6)}`,
    riderId: params.riderId,
    riderName: rider?.name || 'Delivery Rider',
    riderIdNumber: rider?.idNumber || '',
    riderMobile: rider?.mobile || '',
    countryCode: rider?.countryCode || 'AE',
    lat,
    lng,
    locationText:
      params.locationText?.trim() ||
      `${rider?.area ? `${rider.area}, ` : ''}${rider?.city || 'City'} (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
    description: params.description.trim().slice(0, 500),
    photos: params.photos.slice(0, 4),
    status: 'Pending',
    insuranceClaimAmount: 0,
    createdAt: formatDisplayTime(nowIso),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  updateDeliveryBoyStoreState((prev) => ({
    ...prev,
    accidentReports: [report, ...prev.accidentReports],
  }));
  pushDeliveryDocToFirestore('delivery_accident_reports', report.id, { ...report });
  return report;
}

export function updateAccidentReportAdmin(params: {
  reportId: string;
  status: DeliveryAccidentReport['status'];
  insuranceClaimAmount: number;
  adminNotes?: string;
}): void {
  const nowIso = new Date().toISOString();
  const cleanClaim = Math.max(0, roundMoney(Number(params.insuranceClaimAmount) || 0));
  updateDeliveryBoyStoreState((prev) => ({
    ...prev,
    accidentReports: prev.accidentReports.map((rep) =>
      rep.id === params.reportId
        ? {
            ...rep,
            status: params.status,
            insuranceClaimAmount: cleanClaim,
            ...(params.adminNotes !== undefined ? { adminNotes: params.adminNotes.trim() } : {}),
            updatedAtIso: nowIso,
          }
        : rep
    ),
  }));
  pushDeliveryDocToFirestore(
    'delivery_accident_reports',
    params.reportId,
    {
      status: params.status,
      insuranceClaimAmount: cleanClaim,
      ...(params.adminNotes !== undefined ? { adminNotes: params.adminNotes.trim() } : {}),
      updatedAtIso: nowIso,
    },
    { skipOwnerUidStamp: true, partialUpdateOnly: true }
  );
}

export function applyRiderPenaltyFine(params: {
  riderId: string;
  amount: number;
  reason: string;
  orderId?: string;
}): { wallet: DeliveryWalletAccount; fineAmount: number } {
  const nowIso = new Date().toISOString();
  const fineAmount = Math.max(0, roundMoney(params.amount));
  let updatedWallet = getRiderWallet(params.riderId);
  if (fineAmount <= 0) {
    return { wallet: updatedWallet, fineAmount: 0 };
  }

  let ledgerEntry!: DeliveryCashLedgerEntry;
  updateDeliveryBoyStoreState((prev) => {
    const rider = prev.riders[params.riderId];
    const wallet = ensureWallet(
      prev.wallets,
      {
        id: params.riderId,
        name: rider?.name || 'Delivery Rider',
        idNumber: rider?.idNumber,
        countryCode: rider?.countryCode || 'AE',
      },
      prev.settings
    );
    updatedWallet = {
      ...wallet,
      totalPenalties: roundMoney((wallet.totalPenalties || 0) + fineAmount),
      updatedAtIso: nowIso,
    };
    ledgerEntry = {
      id: `DLC-FINE-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 4)}`,
      riderId: params.riderId,
      riderName: wallet.riderName,
      countryCode: wallet.countryCode,
      orderId: params.orderId,
      type: 'penalty_fine',
      cashAmount: fineAmount,
      riderEarning: 0,
      companyDueDelta: 0,
      paymentMethod: 'Penalty Deduction',
      note: params.reason,
      createdAt: formatDisplayTime(nowIso),
      createdAtIso: nowIso,
    };
    return {
      ...prev,
      wallets: {
        ...prev.wallets,
        [params.riderId]: updatedWallet,
      },
      ledger: [ledgerEntry, ...prev.ledger],
    };
  });

  pushDeliveryDocToFirestore('delivery_wallets', params.riderId, { ...updatedWallet });
  if (ledgerEntry) {
    pushDeliveryDocToFirestore('delivery_cash_ledger', ledgerEntry.id, { ...ledgerEntry });
  }
  return { wallet: updatedWallet, fineAmount };
}

export function riderRejectOrCancelOrder(
  orderId: string,
  riderId: string,
  mode: 'reject' | 'cancel'
): { ok: boolean; fineCharged: number; reassignedTo?: string; error?: string } {
  const state = safeReadStore();
  const ord = state.dispatchOrders[orderId];
  if (!ord) return { ok: false, fineCharged: 0, error: 'Order not found.' };

  const fineAmount =
    mode === 'reject' ? state.settings.rejectOrderFine : state.settings.cancelAcceptedOrderFine;
  const label =
    mode === 'reject'
      ? `Penalty Fine: Rejected assigned order #${orderId}`
      : `Penalty Fine: Cancelled accepted order #${orderId}`;

  applyRiderPenaltyFine({
    riderId,
    amount: fineAmount,
    reason: label,
    orderId,
  });

  const nowIso = new Date().toISOString();
  // Try re-dispatching to another online rider in same country
  const candidates = getAllDeliveryRidersMerged(ord.countryCode)
    .filter((r) => {
      if (r.id === riderId) return false;
      if (r.approvalStatus !== 'approved' || !r.isOnline || r.isAutoBlocked) return false;
      const w = state.wallets[r.id];
      return !isRiderBlockedByDue(w?.companyDue ?? 0, state.settings.cashLimit);
    })
    .sort((a, b) => haversineKm(ord.storeLat, ord.storeLng, a.lat, a.lng) - haversineKm(ord.storeLat, ord.storeLng, b.lat, b.lng));

  const nextRider = candidates[0];

  let updatedBatchToPush: DeliveryBatchGroup | null = null;

  updateDeliveryBoyStoreState((prev) => {
    const nextRiders = { ...prev.riders };
    const nextDispatch = { ...prev.dispatchOrders };
    const nextBatches = { ...prev.batches };

    const updatedOrder: DeliveryDispatchOrder = nextRider
      ? {
          ...ord,
          stage: 'assigned',
          assignedRiderId: nextRider.id,
          assignedRiderName: nextRider.name,
          assignedRiderMobile: nextRider.mobile,
          assignedRiderPhoto: nextRider.photoUrl,
          assignedAtIso: nowIso,
          batchId: undefined,
          batchSequence: undefined,
        }
      : {
          ...ord,
          stage: 'awaiting_store',
          assignedRiderId: '',
          assignedRiderName: 'Unassigned (Waiting for Rider)',
          assignedRiderMobile: '',
          batchId: undefined,
          batchSequence: undefined,
        };
    nextDispatch[orderId] = updatedOrder;

    if (ord.batchId && nextBatches[ord.batchId]) {
      const prevBatch = nextBatches[ord.batchId];
      const remainingOrderIds = prevBatch.orderIds.filter((id) => id !== orderId);
      const remainingOrders = remainingOrderIds
        .map((id) => nextDispatch[id])
        .filter((o): o is DeliveryDispatchOrder => Boolean(o));
      const nextStatus: DeliveryBatchGroup['status'] =
        remainingOrders.length === 0
          ? 'cancelled'
          : remainingOrders.every((o) => o.stage === 'delivered' || o.stage === 'cancelled')
            ? 'completed'
            : 'active';
      const batchRider = nextRiders[prevBatch.riderId];
      const routePlan =
        batchRider && remainingOrders.length > 0
          ? buildSmartRoutePlanFromOrders(batchRider, remainingOrders)
          : null;
      const totalEarning = roundMoney(
        remainingOrders.reduce(
          (sum, o) => sum + calculateRiderDeliveryEarning(o.deliveryCharge, prev.settings),
          0
        )
      );
      const patchedBatch: DeliveryBatchGroup = {
        ...prevBatch,
        orderIds: remainingOrderIds,
        status: nextStatus,
        totalDistanceKm: routePlan ? routePlan.totalDistanceKm : 0,
        estimatedMinutes: routePlan ? routePlan.estimatedMinutes : 0,
        totalRiderEarning: totalEarning,
        updatedAtIso: nowIso,
      };
      nextBatches[ord.batchId] = patchedBatch;
      updatedBatchToPush = patchedBatch;
    }

    if (nextRiders[riderId]) {
      const nextActiveForOldRider = Object.values(nextDispatch).find(
        (o) =>
          o.assignedRiderId === riderId &&
          o.stage !== 'delivered' &&
          o.stage !== 'cancelled'
      );
      nextRiders[riderId] = {
        ...nextRiders[riderId],
        activeOrderId: nextActiveForOldRider?.id,
        updatedAtIso: nowIso,
      };
    }
    if (nextRider && nextRiders[nextRider.id]) {
      nextRiders[nextRider.id] = {
        ...nextRiders[nextRider.id],
        activeOrderId: nextRiders[nextRider.id].activeOrderId || orderId,
        updatedAtIso: nowIso,
      };
    }

    return {
      ...prev,
      riders: nextRiders,
      dispatchOrders: nextDispatch,
      batches: nextBatches,
    };
  });

  const pushedDispatch = safeReadStore().dispatchOrders[orderId];
  if (pushedDispatch) {
    patchDeliveryDispatchOnServer(pushedDispatch);
  }
  pushDeliveryDocToFirestore(
    'delivery_dispatch_orders',
    orderId,
    {
      ...pushedDispatch,
      ...(nextRider?.riderUid ? { assignedRiderUid: nextRider.riderUid } : {}),
    },
    { skipOwnerUidStamp: true, partialUpdateOnly: true }
  );
  if (updatedBatchToPush) {
    const b: DeliveryBatchGroup = updatedBatchToPush;
    pushDeliveryBatchToServer(b);
    pushDeliveryDocToFirestore(
      'delivery_batches',
      b.id,
      {
        orderIds: b.orderIds,
        status: b.status,
        totalDistanceKm: b.totalDistanceKm,
        estimatedMinutes: b.estimatedMinutes,
        totalRiderEarning: b.totalRiderEarning,
        updatedAtIso: b.updatedAtIso,
      },
      { skipOwnerUidStamp: true, partialUpdateOnly: true }
    );
  }

  return {
    ok: true,
    fineCharged: fineAmount,
    reassignedTo: nextRider?.name,
  };
}

function applyPostDeliveryHooks(params: {
  riderId: string;
  riderName: string;
  countryCode: string;
  orderId: string;
  sourceServiceId?: 'eats' | 'mart' | 'marketplace';
  distanceKm: number;
  assignedAtIso?: string;
}): { wallet: DeliveryWalletAccount; bonusAdded: number; lateFineAdded: number } {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayKey = getLocalDateKey(now);
  const weekKey = getIsoWeekKey(now);
  const state = safeReadStore();
  const cfg = state.settings;

  const bonusBreakdowns: Array<{ amount: number; label: string }> = [];
  const hour = now.getHours();
  const isNight = hour >= 22 || hour < 2;
  if ((cfg.rainModeActive || isNight) && cfg.nightRainBonusPerOrder > 0) {
    bonusBreakdowns.push({
      amount: cfg.nightRainBonusPerOrder,
      label: cfg.rainModeActive ? 'Rain Bonus' : 'Night Bonus (10 PM–2 AM)',
    });
  }
  const dayOfWeek = now.getDay();
  if ((dayOfWeek === 0 || dayOfWeek === 6) && cfg.weekendBonusPerOrder > 0) {
    bonusBreakdowns.push({
      amount: cfg.weekendBonusPerOrder,
      label: 'Weekend Bonus (Sat–Sun)',
    });
  }

  let updatedWallet = getRiderWallet(params.riderId);
  let totalBonusThisOrder = 0;
  let lateFine = 0;
  const newLedgerEntries: DeliveryCashLedgerEntry[] = [];
  let updatedShiftLog: DeliveryShiftDaySummary | undefined;

  // Check Late Delivery (> lateThresholdMinutes)
  if (params.assignedAtIso && cfg.lateDeliveryFine > 0) {
    const assignedMs = Date.parse(params.assignedAtIso);
    if (Number.isFinite(assignedMs)) {
      const elapsedMins = (now.getTime() - assignedMs) / 60_000;
      if (elapsedMins > cfg.lateThresholdMinutes) {
        lateFine = cfg.lateDeliveryFine;
      }
    }
  }

  updateDeliveryBoyStoreState((prev) => {
    const existingRider =
      prev.riders[params.riderId] || getAllDeliveryRidersMerged().find((r) => r.id === params.riderId);
    const sameDay = existingRider?.dutyDateKey === todayKey;
    const sameWeek = existingRider?.weeklyDateKey === weekKey;

    const nextOrdersToday = (sameDay ? existingRider?.ordersToday ?? 0 : 0) + 1;
    const nextKmToday = roundMoney((sameDay ? existingRider?.totalKmToday ?? 0 : 0) + Math.max(0.5, params.distanceKm || 0));
    const nextWeeklyOrders = (sameWeek ? existingRider?.weeklyOrdersCount ?? 0 : 0) + 1;

    let lastDailyBonusDateKey = existingRider?.lastDailyBonusDateKey;
    let lastWeeklyBonusDateKey = existingRider?.lastWeeklyBonusDateKey;

    if (
      cfg.dailyTargetBonus > 0 &&
      nextOrdersToday >= cfg.dailyTargetOrders &&
      lastDailyBonusDateKey !== todayKey
    ) {
      bonusBreakdowns.push({
        amount: cfg.dailyTargetBonus,
        label: `Daily Target Bonus (${cfg.dailyTargetOrders} Orders)`,
      });
      lastDailyBonusDateKey = todayKey;
    }
    if (
      cfg.weeklyTargetBonus > 0 &&
      nextWeeklyOrders >= cfg.weeklyTargetOrders &&
      lastWeeklyBonusDateKey !== weekKey
    ) {
      bonusBreakdowns.push({
        amount: cfg.weeklyTargetBonus,
        label: `Weekly Target Bonus (${cfg.weeklyTargetOrders} Orders)`,
      });
      lastWeeklyBonusDateKey = weekKey;
    }

    totalBonusThisOrder = roundMoney(bonusBreakdowns.reduce((s, b) => s + b.amount, 0));

    const wallet = ensureWallet(
      prev.wallets,
      {
        id: params.riderId,
        name: params.riderName,
        idNumber: existingRider?.idNumber,
        countryCode: params.countryCode,
      },
      prev.settings
    );

    updatedWallet = {
      ...wallet,
      totalBonus: roundMoney((wallet.totalBonus || 0) + totalBonusThisOrder),
      totalPenalties: roundMoney((wallet.totalPenalties || 0) + lateFine),
      updatedAtIso: nowIso,
    };

    if (totalBonusThisOrder > 0) {
      newLedgerEntries.push({
        id: `DLC-BON-${params.orderId}-${Date.now().toString().slice(-4)}`,
        riderId: params.riderId,
        riderName: wallet.riderName,
        countryCode: normalizeCountryIso(params.countryCode) || 'AE',
        orderId: params.orderId,
        sourceServiceId: params.sourceServiceId,
        type: 'bonus_earned',
        cashAmount: totalBonusThisOrder,
        riderEarning: totalBonusThisOrder,
        companyDueDelta: 0,
        paymentMethod: 'Wallet Bonus',
        note: `Bonus Earned on #${params.orderId}: ${bonusBreakdowns.map((b) => `${b.label} (+${b.amount})`).join(', ')}`,
        createdAt: formatDisplayTime(nowIso),
        createdAtIso: nowIso,
      });
    }

    if (lateFine > 0) {
      newLedgerEntries.push({
        id: `DLC-LATE-${params.orderId}-${Date.now().toString().slice(-4)}`,
        riderId: params.riderId,
        riderName: wallet.riderName,
        countryCode: normalizeCountryIso(params.countryCode) || 'AE',
        orderId: params.orderId,
        sourceServiceId: params.sourceServiceId,
        type: 'penalty_fine',
        cashAmount: lateFine,
        riderEarning: 0,
        companyDueDelta: 0,
        paymentMethod: 'Penalty Deduction',
        note: `Late Delivery Fine (> ${cfg.lateThresholdMinutes} mins) on #${params.orderId}`,
        createdAt: formatDisplayTime(nowIso),
        createdAtIso: nowIso,
      });
    }

    const nextRiders = { ...prev.riders };
    if (existingRider) {
      nextRiders[params.riderId] = {
        ...existingRider,
        dutyDateKey: todayKey,
        ordersToday: nextOrdersToday,
        totalKmToday: nextKmToday,
        weeklyDateKey: weekKey,
        weeklyOrdersCount: nextWeeklyOrders,
        lastDailyBonusDateKey,
        lastWeeklyBonusDateKey,
        updatedAtIso: nowIso,
      };
    }

    const shiftId = `${params.riderId}-${todayKey}`;
    const prevShift = prev.shiftLogs.find((s) => s.id === shiftId);
    const liveDutySeconds =
      (sameDay ? existingRider?.totalDutySecondsToday ?? 0 : 0) +
      (existingRider?.isOnline && existingRider?.currentShiftStartIso
        ? Math.max(0, Math.round((now.getTime() - (Date.parse(existingRider.currentShiftStartIso) || now.getTime())) / 1000))
        : 0);
    updatedShiftLog = {
      id: shiftId,
      riderId: params.riderId,
      riderName: params.riderName,
      countryCode: normalizeCountryIso(params.countryCode) || 'AE',
      dateKey: todayKey,
      onlineTimeIso: prevShift?.onlineTimeIso || existingRider?.lastOnlineAtIso || nowIso,
      offlineTimeIso: prevShift?.offlineTimeIso,
      totalDutySeconds: liveDutySeconds,
      totalKm: nextKmToday,
      totalOrders: nextOrdersToday,
      updatedAtIso: nowIso,
    };
    const nextShiftLogs = prevShift
      ? prev.shiftLogs.map((s) => (s.id === shiftId ? updatedShiftLog! : s))
      : [updatedShiftLog, ...prev.shiftLogs];

    return {
      ...prev,
      riders: nextRiders,
      wallets: {
        ...prev.wallets,
        [params.riderId]: updatedWallet,
      },
      ledger: [...newLedgerEntries, ...prev.ledger],
      shiftLogs: nextShiftLogs,
    };
  });

  if (totalBonusThisOrder > 0 || lateFine > 0) {
    pushDeliveryDocToFirestore('delivery_wallets', params.riderId, { ...updatedWallet });
  }
  for (const entry of newLedgerEntries) {
    pushDeliveryDocToFirestore('delivery_cash_ledger', entry.id, { ...entry });
  }
  if (updatedShiftLog) {
    pushDeliveryDocToFirestore('delivery_shift_logs', updatedShiftLog.id, { ...updatedShiftLog });
  }

  return {
    wallet: updatedWallet,
    bonusAdded: totalBonusThisOrder,
    lateFineAdded: lateFine,
  };
}

export function recordRiderRatingFromCustomer(params: {
  riderId: string;
  orderId: string;
  customerName: string;
  stars: number;
  comment?: string;
}): DeliveryRiderProfile | null {
  const cleanStars = Math.max(1, Math.min(5, Math.round(params.stars)));
  const nowIso = new Date().toISOString();
  let updatedRider: DeliveryRiderProfile | null = null;

  updateDeliveryBoyStoreState((prev) => {
    const existing =
      prev.riders[params.riderId] || getAllDeliveryRidersMerged().find((r) => r.id === params.riderId);
    if (!existing) return prev;

    const existingReviews = Array.isArray(existing.reviews) ? existing.reviews : [];
    const alreadyForOrder = existingReviews.find((r) => r.orderId === params.orderId);
    let nextReviews: DeliveryRiderReview[];
    let nextSum = existing.ratingSum ?? (existing.ratingCount ? (existing.averageRating ?? 5) * existing.ratingCount : 0);
    let nextCount = existing.ratingCount ?? 0;

    if (alreadyForOrder) {
      nextSum = nextSum - alreadyForOrder.stars + cleanStars;
      nextReviews = existingReviews.map((r) =>
        r.orderId === params.orderId
          ? { ...r, stars: cleanStars, comment: params.comment?.trim() || '', createdAtIso: nowIso, createdAt: formatDisplayTime(nowIso) }
          : r
      );
    } else {
      nextSum += cleanStars;
      nextCount += 1;
      nextReviews = [
        {
          id: `REV-${params.orderId}`,
          orderId: params.orderId,
          customerName: params.customerName || 'Customer',
          stars: cleanStars,
          comment: params.comment?.trim() || '',
          createdAt: formatDisplayTime(nowIso),
          createdAtIso: nowIso,
        },
        ...existingReviews,
      ].slice(0, 50);
    }

    const avg = nextCount > 0 ? Math.round((nextSum / nextCount) * 10) / 10 : 5.0;
    updatedRider = {
      ...existing,
      averageRating: avg,
      ratingCount: nextCount,
      ratingSum: roundMoney(nextSum),
      reviews: nextReviews,
      updatedAtIso: nowIso,
    };

    return {
      ...prev,
      riders: {
        ...prev.riders,
        [params.riderId]: updatedRider,
      },
    };
  });

  if (updatedRider) {
    const ur = updatedRider as DeliveryRiderProfile;
    pushDeliveryDocToFirestore(
      'delivery_riders',
      params.riderId,
      {
        averageRating: ur.averageRating,
        ratingCount: ur.ratingCount,
        updatedAtIso: nowIso,
      },
      { skipOwnerUidStamp: true, partialUpdateOnly: true }
    );
  }
  return updatedRider;
}

export function getRiderShiftTodayLive(riderId: string): {
  dutyHours: number;
  dutyLabel: string;
  totalKm: number;
  ordersToday: number;
  onlineTimeLabel: string;
  offlineTimeLabel: string;
} {
  const state = safeReadStore();
  const rider = state.riders[riderId] || getAllDeliveryRidersMerged().find((r) => r.id === riderId);
  const todayKey = getLocalDateKey();
  const sameDay = rider?.dutyDateKey === todayKey;
  const shiftTodayRow = state.shiftLogs.find((s) => s.riderId === riderId && s.dateKey === todayKey);
  let totalSec = Math.max(
    sameDay ? rider?.totalDutySecondsToday ?? 0 : 0,
    shiftTodayRow?.totalDutySeconds ?? 0
  );
  const effectiveOnlineIso = rider?.isOnline
    ? rider.lastOnlineAtIso || rider.currentShiftStartIso || rider.updatedAtIso || new Date().toISOString()
    : rider?.lastOnlineAtIso || shiftTodayRow?.onlineTimeIso;
  if (rider?.isOnline) {
    const startIso = rider.currentShiftStartIso || effectiveOnlineIso;
    const startMs = startIso ? Date.parse(startIso) : NaN;
    if (Number.isFinite(startMs)) {
      totalSec += Math.max(0, Math.round((Date.now() - startMs) / 1000));
    }
  }
  const deliveredTodayCount = Object.values(state.dispatchOrders).filter((o) => {
    if (!o || o.assignedRiderId !== riderId || o.stage !== 'delivered') return false;
    if (isTestDeliveryOrder(o)) return false;
    const dt = o.deliveredAtIso || o.assignedAtIso || o.createdAtIso;
    if (!dt) return false;
    const d = new Date(dt);
    return !Number.isNaN(d.getTime()) && getLocalDateKey(d) === todayKey;
  }).length;
  const deliveredTodayKm = roundMoney(
    Object.values(state.dispatchOrders).reduce((sum, o) => {
      if (!o || o.assignedRiderId !== riderId || o.stage !== 'delivered') return sum;
      if (isTestDeliveryOrder(o)) return sum;
      const dt = o.deliveredAtIso || o.assignedAtIso || o.createdAtIso;
      if (!dt) return sum;
      const d = new Date(dt);
      if (Number.isNaN(d.getTime()) || getLocalDateKey(d) !== todayKey) return sum;
      return sum + (Number(o.distanceKm) || 0);
    }, 0)
  );
  const ordersToday = Math.max(
    sameDay ? rider?.ordersToday ?? 0 : 0,
    shiftTodayRow?.totalOrders ?? 0,
    deliveredTodayCount
  );
  const totalKm = Math.max(
    sameDay ? roundMoney(rider?.totalKmToday ?? 0) : 0,
    roundMoney(shiftTodayRow?.totalKm ?? 0),
    deliveredTodayKm
  );
  const hours = Math.round((totalSec / 3600) * 10) / 10;
  const hrsInt = Math.floor(totalSec / 3600);
  const minsInt = Math.floor((totalSec % 3600) / 60);
  const secsInt = totalSec % 60;
  const dutyLabel =
    hrsInt > 0
      ? `${hrsInt}h ${minsInt}m`
      : minsInt > 0
        ? `${minsInt}m ${String(secsInt).padStart(2, '0')}s`
        : `${secsInt}s`;
  return {
    dutyHours: hours,
    dutyLabel,
    totalKm,
    ordersToday,
    onlineTimeLabel: effectiveOnlineIso ? formatDisplayTime(effectiveOnlineIso) : 'Just now',
    offlineTimeLabel: rider?.isOnline
      ? 'Active'
      : rider?.lastOfflineAtIso
        ? formatDisplayTime(rider.lastOfflineAtIso)
        : 'Offline',
  };
}

export function getRiderDutyHistory(riderId: string): DeliveryShiftDaySummary[] {
  const state = safeReadStore();
  const todayKey = getLocalDateKey();
  const live = getRiderShiftTodayLive(riderId);
  const rows = state.shiftLogs.filter((s) => s.riderId === riderId);
  const hasToday = rows.some((r) => r.dateKey === todayKey);
  const rider = state.riders[riderId];
  const enriched = rows.map((r) =>
    r.dateKey === todayKey
      ? {
          ...r,
          totalDutySeconds: Math.max(r.totalDutySeconds || 0, Math.round(live.dutyHours * 3600)),
          totalKm: Math.max(r.totalKm || 0, live.totalKm),
          totalOrders: Math.max(r.totalOrders || 0, live.ordersToday),
        }
      : r
  );
  if (!hasToday && rider && (live.dutyHours > 0 || live.ordersToday > 0 || rider.isOnline)) {
    enriched.unshift({
      id: `${riderId}-${todayKey}`,
      riderId,
      riderName: rider.name,
      countryCode: rider.countryCode,
      dateKey: todayKey,
      onlineTimeIso: rider.lastOnlineAtIso || rider.currentShiftStartIso || new Date().toISOString(),
      offlineTimeIso: rider.isOnline ? undefined : rider.lastOfflineAtIso,
      totalDutySeconds: Math.round(live.dutyHours * 3600),
      totalKm: live.totalKm,
      totalOrders: live.ordersToday,
      updatedAtIso: new Date().toISOString(),
    });
  }
  return enriched.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export function getRiderBonusProgress(riderId: string): {
  dailyDone: number;
  dailyTarget: number;
  ordersRemainingDaily: number;
  dailyBonusAmount: number;
  dailyPct: number;
  weeklyDone: number;
  weeklyTarget: number;
  ordersRemainingWeekly: number;
  weeklyBonusAmount: number;
  weeklyPct: number;
  rainNightActive: boolean;
  rainNightAmount: number;
  weekendActive: boolean;
  weekendAmount: number;
} {
  const state = safeReadStore();
  const cfg = state.settings;
  const rider = state.riders[riderId] || getAllDeliveryRidersMerged().find((r) => r.id === riderId);
  const weekKey = getIsoWeekKey();
  const liveToday = getRiderShiftTodayLive(riderId);
  const dailyDone = liveToday.ordersToday;

  // Match Duty History totals across the last 7 rolling days so Weekly Progress never shows 0 when Duty History has orders
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setHours(0, 0, 0, 0);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const minDateKey = getLocalDateKey(sevenDaysAgo);

  const shiftOrdersLast7Days = getRiderDutyHistory(riderId)
    .filter((row) => row.dateKey >= minDateKey)
    .reduce((sum, row) => sum + Math.max(0, Number(row.totalOrders) || 0), 0);

  const deliveredOrdersLast7Days = Object.values(state.dispatchOrders).filter((o) => {
    if (!o || o.assignedRiderId !== riderId || o.stage !== 'delivered') return false;
    if (isTestDeliveryOrder(o)) return false;
    const dt = o.deliveredAtIso || o.assignedAtIso || o.createdAtIso;
    if (!dt) return false;
    const d = new Date(dt);
    return !Number.isNaN(d.getTime()) && getLocalDateKey(d) >= minDateKey;
  }).length;

  const weeklyDone = Math.max(
    rider?.weeklyDateKey === weekKey ? rider.weeklyOrdersCount ?? 0 : 0,
    shiftOrdersLast7Days,
    deliveredOrdersLast7Days,
    dailyDone
  );
  const now = new Date();
  const hour = now.getHours();
  const day = now.getDay();

  return {
    dailyDone,
    dailyTarget: cfg.dailyTargetOrders,
    ordersRemainingDaily: Math.max(0, cfg.dailyTargetOrders - dailyDone),
    dailyBonusAmount: cfg.dailyTargetBonus,
    dailyPct: Math.min(100, Math.round((dailyDone / Math.max(1, cfg.dailyTargetOrders)) * 100)),
    weeklyDone,
    weeklyTarget: cfg.weeklyTargetOrders,
    ordersRemainingWeekly: Math.max(0, cfg.weeklyTargetOrders - weeklyDone),
    weeklyBonusAmount: cfg.weeklyTargetBonus,
    weeklyPct: Math.min(100, Math.round((weeklyDone / Math.max(1, cfg.weeklyTargetOrders)) * 100)),
    rainNightActive: cfg.rainModeActive || hour >= 22 || hour < 2,
    rainNightAmount: cfg.nightRainBonusPerOrder,
    weekendActive: day === 0 || day === 6,
    weekendAmount: cfg.weekendBonusPerOrder,
  };
}

/* ============================================================================
 * BATCH DELIVERY + SMART ROUTE OPTIMIZATION (SABSE CHHOTA RASTA)
 * ========================================================================== */

interface RouteCandidateNode {
  id: string;
  orderId: string;
  kind: 'pickup' | 'drop';
  orderIndex: number;
  label: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
}

function optimizePrecedenceShortestPath(
  originLat: number,
  originLng: number,
  nodes: RouteCandidateNode[],
  alreadyPickedUpOrderIds: Set<string>
): RouteCandidateNode[] {
  if (nodes.length <= 1) return nodes;

  const isEligible = (node: RouteCandidateNode, visitedIds: Set<string>, visitedPickupOrders: Set<string>): boolean => {
    if (visitedIds.has(node.id)) return false;
    if (node.kind === 'pickup') return true;
    return alreadyPickedUpOrderIds.has(node.orderId) || visitedPickupOrders.has(node.orderId);
  };

  // Exact Branch-and-Bound for up to 8 stops (covers up to 4 batched orders = max 8 stops instantaneously)
  if (nodes.length <= 8) {
    let bestCost = Infinity;
    let bestOrder: RouteCandidateNode[] = [];
    const visitedIds = new Set<string>();
    const visitedPickupOrders = new Set<string>();
    const currentPath: RouteCandidateNode[] = [];

    const dfs = (curLat: number, curLng: number, accCost: number) => {
      if (accCost >= bestCost) return;
      if (currentPath.length === nodes.length) {
        bestCost = accCost;
        bestOrder = [...currentPath];
        return;
      }

      const candidates: Array<{ node: RouteCandidateNode; stepDist: number }> = [];
      for (const n of nodes) {
        if (!isEligible(n, visitedIds, visitedPickupOrders)) continue;
        candidates.push({
          node: n,
          stepDist: haversineKm(curLat, curLng, n.lat, n.lng),
        });
      }
      candidates.sort((a, b) => a.stepDist - b.stepDist);

      for (const { node, stepDist } of candidates) {
        visitedIds.add(node.id);
        const addedPickup = node.kind === 'pickup';
        if (addedPickup) visitedPickupOrders.add(node.orderId);
        currentPath.push(node);

        dfs(node.lat, node.lng, accCost + stepDist);

        currentPath.pop();
        if (addedPickup) visitedPickupOrders.delete(node.orderId);
        visitedIds.delete(node.id);
      }
    };

    dfs(originLat, originLng, 0);
    if (bestOrder.length === nodes.length) {
      return bestOrder;
    }
  }

  // Greedy nearest-feasible fallback for >8 stops
  const ordered: RouteCandidateNode[] = [];
  const visitedIds = new Set<string>();
  const visitedPickupOrders = new Set<string>();
  let curLat = originLat;
  let curLng = originLng;

  while (ordered.length < nodes.length) {
    let bestNode: RouteCandidateNode | null = null;
    let bestDist = Infinity;
    for (const n of nodes) {
      if (!isEligible(n, visitedIds, visitedPickupOrders)) continue;
      const d = haversineKm(curLat, curLng, n.lat, n.lng);
      if (d < bestDist) {
        bestDist = d;
        bestNode = n;
      }
    }
    if (!bestNode) break;
    ordered.push(bestNode);
    visitedIds.add(bestNode.id);
    if (bestNode.kind === 'pickup') visitedPickupOrders.add(bestNode.orderId);
    curLat = bestNode.lat;
    curLng = bestNode.lng;
  }
  return ordered;
}

export function buildSmartRoutePlanFromOrders(
  rider: { id: string; name: string; lat: number; lng: number },
  orders: DeliveryDispatchOrder[]
): DeliverySmartRoutePlan {
  const originLat = Number.isFinite(rider.lat) ? rider.lat : 25.2048;
  const originLng = Number.isFinite(rider.lng) ? rider.lng : 55.2708;

  const sortedOrders = [...orders].sort((a, b) => {
    const sa = a.batchSequence ?? 999;
    const sb = b.batchSequence ?? 999;
    if (sa !== sb) return sa - sb;
    return (Date.parse(a.createdAtIso || '') || 0) - (Date.parse(b.createdAtIso || '') || 0);
  });

  const activeOrders = sortedOrders.filter(
    (o) => o.stage !== 'delivered' && o.stage !== 'cancelled'
  );

  const alreadyPickedUpOrderIds = new Set<string>();
  const remainingNodes: RouteCandidateNode[] = [];
  const completedStops: DeliveryBatchOrderStop[] = [];

  sortedOrders.forEach((ord, idx) => {
    const orderNum = idx + 1;
    const pickedUp =
      ord.stage === 'picked_up' ||
      ord.stage === 'out_for_delivery' ||
      ord.stage === 'delivered';
    const dropped = ord.stage === 'delivered';

    if (pickedUp) {
      alreadyPickedUpOrderIds.add(ord.id);
      if (ord.stage !== 'delivered' && ord.stage !== 'cancelled') {
        completedStops.push({
          id: `${ord.id}-pickup`,
          orderId: ord.id,
          kind: 'pickup',
          orderIndex: orderNum,
          sequenceNumber: 0,
          shortCode: `P${orderNum}`,
          label: ord.storeName,
          address: ord.storeAddress,
          lat: ord.storeLat,
          lng: ord.storeLng,
          completed: true,
          distanceFromPrevKm: 0,
          cumulativeKm: 0,
        });
      }
    } else if (ord.stage !== 'cancelled') {
      remainingNodes.push({
        id: `${ord.id}-pickup`,
        orderId: ord.id,
        kind: 'pickup',
        orderIndex: orderNum,
        label: ord.storeName,
        address: ord.storeAddress,
        lat: ord.storeLat,
        lng: ord.storeLng,
      });
    }

    if (!dropped && ord.stage !== 'cancelled') {
      remainingNodes.push({
        id: `${ord.id}-drop`,
        orderId: ord.id,
        kind: 'drop',
        orderIndex: orderNum,
        label: ord.customerName,
        address: ord.customerAddress,
        lat: ord.customerLat,
        lng: ord.customerLng,
        phone: ord.customerPhone,
      });
    }
  });

  const optimizedNodes = optimizePrecedenceShortestPath(
    originLat,
    originLng,
    remainingNodes,
    alreadyPickedUpOrderIds
  );

  let prevLat = originLat;
  let prevLng = originLng;
  let cumulativeKm = 0;

  const remainingStops: DeliveryBatchOrderStop[] = optimizedNodes.map((node, i) => {
    const legKmRaw = haversineKm(prevLat, prevLng, node.lat, node.lng);
    const legKm = Math.max(0.1, Math.round(legKmRaw * 10) / 10);
    cumulativeKm = Math.round((cumulativeKm + legKm) * 10) / 10;
    prevLat = node.lat;
    prevLng = node.lng;
    return {
      id: node.id,
      orderId: node.orderId,
      kind: node.kind,
      orderIndex: node.orderIndex,
      sequenceNumber: i + 1,
      shortCode: `${node.kind === 'pickup' ? 'P' : 'D'}${node.orderIndex}`,
      label: node.label,
      address: node.address,
      lat: node.lat,
      lng: node.lng,
      completed: false,
      distanceFromPrevKm: legKm,
      cumulativeKm,
      phone: node.phone,
    };
  });

  const allStops = [...completedStops, ...remainingStops];
  const totalDistanceKm =
    remainingStops.length > 0 ? Math.max(0.5, remainingStops[remainingStops.length - 1].cumulativeKm) : 0;
  const estimatedMinutes =
    remainingStops.length > 0
      ? Math.max(5, Math.round((totalDistanceKm / 24) * 60 + remainingStops.length * 3))
      : 0;

  const polyline =
    remainingStops.length > 0
      ? [{ lat: originLat, lng: originLng }, ...remainingStops.map((s) => ({ lat: s.lat, lng: s.lng }))]
      : [];

  let googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${originLat},${originLng}`;
  if (remainingStops.length > 0) {
    const dest = remainingStops[remainingStops.length - 1];
    const waypoints = remainingStops
      .slice(0, -1)
      .map((s) => `${s.lat},${s.lng}`)
      .join('|');
    googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
      `${originLat},${originLng}`
    )}&destination=${encodeURIComponent(`${dest.lat},${dest.lng}`)}${
      waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : ''
    }&travelmode=driving`;
  }

  const nextStop = remainingStops[0] || null;
  const summaryLabel =
    activeOrders.length > 0
      ? `Smart Route: Total ${totalDistanceKm} KM, Estimated Time ${estimatedMinutes} Mins`
      : 'Smart Route: No pending stops';

  return {
    riderId: rider.id,
    riderName: rider.name,
    originLat,
    originLng,
    stops: allStops,
    remainingStops,
    polyline,
    totalDistanceKm,
    estimatedMinutes,
    nextStop,
    googleMapsUrl,
    summaryLabel,
  };
}

export function getRiderActiveBatchSummary(riderId: string): {
  batchId: string | null;
  batch: DeliveryBatchGroup | null;
  orders: DeliveryDispatchOrder[];
  totalOrders: number;
  pickedUpCount: number;
  deliveredCount: number;
  perOrderEarnings: Array<{
    orderId: string;
    orderNumber: number;
    storeName: string;
    customerName: string;
    stage: DeliveryDispatchOrderStage;
    earning: number;
  }>;
  totalBatchEarning: number;
} {
  const state = safeReadStore();
  const riderOrders = Object.values(state.dispatchOrders).filter(
    (o) => o.assignedRiderId === riderId && o.stage !== 'cancelled'
  );
  const activeOrders = riderOrders.filter((o) => o.stage !== 'delivered');

  // Prefer active DeliveryBatchGroup if one exists
  const activeBatch =
    Object.values(state.batches).find(
      (b) =>
        b.riderId === riderId &&
        b.status === 'active' &&
        b.orderIds.some((oid) => {
          const ord = state.dispatchOrders[oid];
          return ord && ord.stage !== 'delivered' && ord.stage !== 'cancelled';
        })
    ) || null;

  let batchOrders: DeliveryDispatchOrder[] = [];
  if (activeBatch) {
    batchOrders = activeBatch.orderIds
      .map((oid) => state.dispatchOrders[oid])
      .filter((o): o is DeliveryDispatchOrder => Boolean(o) && o.stage !== 'cancelled');
    // Include any extra active orders assigned to rider not yet listed in batch.orderIds
    for (const ao of activeOrders) {
      if (!batchOrders.some((b) => b.id === ao.id)) {
        batchOrders.push(ao);
      }
    }
  } else {
    batchOrders = [...activeOrders].sort(
      (a, b) => (Date.parse(a.createdAtIso || '') || 0) - (Date.parse(b.createdAtIso || '') || 0)
    );
  }

  const totalOrders = batchOrders.length;
  const pickedUpCount = batchOrders.filter(
    (o) =>
      o.stage === 'picked_up' ||
      o.stage === 'out_for_delivery' ||
      o.stage === 'delivered'
  ).length;
  const deliveredCount = batchOrders.filter((o) => o.stage === 'delivered').length;

  const perOrderEarnings = batchOrders.map((ord, idx) => ({
    orderId: ord.id,
    orderNumber: idx + 1,
    storeName: ord.storeName,
    customerName: ord.customerName,
    stage: ord.stage,
    earning:
      ord.riderEarningAmount ??
      calculateRiderDeliveryEarning(ord.deliveryCharge, state.settings),
  }));

  const totalBatchEarning = roundMoney(
    perOrderEarnings.reduce((sum, item) => sum + item.earning, 0)
  );

  return {
    batchId: activeBatch?.id || (totalOrders > 1 ? `BATCH-${riderId.slice(-4).toUpperCase()}` : null),
    batch: activeBatch,
    orders: batchOrders,
    totalOrders,
    pickedUpCount,
    deliveredCount,
    perOrderEarnings,
    totalBatchEarning,
  };
}

export function computeSmartRouteForRider(riderId: string): DeliverySmartRoutePlan | null {
  const state = safeReadStore();
  const rider =
    state.riders[riderId] || getAllDeliveryRidersMerged().find((r) => r.id === riderId);
  if (!rider) return null;
  const summary = getRiderActiveBatchSummary(riderId);
  const activeOrders = summary.orders.filter(
    (o) => o.stage !== 'delivered' && o.stage !== 'cancelled'
  );
  if (activeOrders.length === 0) return null;
  return buildSmartRoutePlanFromOrders(rider, summary.orders);
}

export function assignBatchOrdersToRider(params: {
  orderIds: string[];
  riderId: string;
}): {
  ok: boolean;
  batch?: DeliveryBatchGroup;
  routePlan?: DeliverySmartRoutePlan;
  error?: string;
} {
  const state = safeReadStore();
  if (!state.settings.batchEnabled && params.orderIds.length > 1) {
    return {
      ok: false,
      error: 'Batch Delivery is currently OFF in Delivery > Batch Settings.',
    };
  }
  const rider =
    state.riders[params.riderId] ||
    getAllDeliveryRidersMerged().find((r) => r.id === params.riderId);
  if (!rider) return { ok: false, error: 'Selected Delivery Boy not found.' };
  if (rider.approvalStatus !== 'approved') {
    return { ok: false, error: `${rider.name} is not approved.` };
  }
  const wallet = state.wallets[rider.id];
  if (rider.isAutoBlocked || isRiderBlockedByDue(wallet?.companyDue ?? 0, state.settings.cashLimit)) {
    return { ok: false, error: `${rider.name} is currently blocked.` };
  }

  const uniqueIds = Array.from(new Set(params.orderIds.filter(Boolean))).slice(
    0,
    Math.max(2, state.settings.maxBatchOrders || 3)
  );
  if (uniqueIds.length < 2) {
    return { ok: false, error: 'Select at least 2 orders to assign as a Batch.' };
  }

  const nowIso = new Date().toISOString();
  const batchId = `BAT-${Date.now().toString().slice(-6)}`;
  const rawFin = typeof window !== 'undefined' ? window.localStorage.getItem(FINANCE_STORAGE_KEY) : null;
  const financeOrders: ServiceFinanceOrderRecord[] = rawFin
    ? (JSON.parse(rawFin) as { orders?: ServiceFinanceOrderRecord[] }).orders || []
    : [];

  const updatedDispatchList: DeliveryDispatchOrder[] = [];

  updateDeliveryBoyStoreState((prev) => {
    const nextDispatch = { ...prev.dispatchOrders };
    const batchOrders: DeliveryDispatchOrder[] = [];

    uniqueIds.forEach((oid, idx) => {
      const existing = nextDispatch[oid];
      if (existing && existing.stage !== 'delivered' && existing.stage !== 'cancelled') {
        const patched: DeliveryDispatchOrder = {
          ...existing,
          assignedRiderId: rider.id,
          assignedRiderName: rider.name,
          assignedRiderMobile: rider.mobile,
          assignedRiderPhoto: rider.photoUrl,
          assignedRiderVehicleType: rider.vehicleType,
          assignedRiderPlateNumber: rider.plateNumber,
          stage: existing.stage === 'awaiting_store' ? 'assigned' : existing.stage,
          assignedAtIso: existing.assignedAtIso || nowIso,
          batchId,
          batchSequence: idx + 1,
        };
        nextDispatch[oid] = patched;
        batchOrders.push(patched);
        updatedDispatchList.push(patched);
        return;
      }

      const finOrd = financeOrders.find((f) => f.id === oid);
      if (finOrd) {
        const srcSvc: 'eats' | 'mart' | 'marketplace' =
          finOrd.serviceId === 'eats'
            ? 'eats'
            : finOrd.serviceId === 'mart'
              ? 'mart'
              : 'marketplace';
        const storeCoords = getStoreCoordsForOrder(
          srcSvc,
          finOrd.partnerId,
          finOrd.partnerName,
          finOrd.countryCode
        );
        const baseCust = resolveCityCoordinates(finOrd.countryCode, finOrd.customerAddress) || {
          lat: storeCoords.lat,
          lng: storeCoords.lng,
        };
        const fallback = deriveFallbackCustomerCoords(
          baseCust.lat,
          baseCust.lng,
          `${finOrd.id}|${finOrd.customerAddress || ''}`
        );
        const distKm = Math.max(1.5, roundMoney(finOrd.distanceKm ?? 3));
        const fee =
          typeof finOrd.deliveryCharge === 'number' && finOrd.deliveryCharge > 0
            ? roundMoney(finOrd.deliveryCharge)
            : calculateDeliveryCharge(distKm, prev.settings);

        const created: DeliveryDispatchOrder = {
          id: finOrd.id,
          sourceServiceId: srcSvc,
          storePartnerId: finOrd.partnerId,
          storeName: finOrd.partnerName,
          storeAddress: finOrd.orderCity || finOrd.customerAddress || finOrd.countryCode,
          storeLat: storeCoords.lat,
          storeLng: storeCoords.lng,
          customerName: finOrd.customerName,
          customerPhone: finOrd.customerPhone,
          customerAddress: finOrd.customerAddress || finOrd.orderCity || finOrd.countryCode,
          customerLat: finOrd.customerLat ?? fallback.lat,
          customerLng: finOrd.customerLng ?? fallback.lng,
          countryCode: normalizeCountryIso(finOrd.countryCode) || rider.countryCode,
          summary: finOrd.summary,
          orderTotal: roundMoney(finOrd.amount),
          deliveryCharge: fee,
          distanceKm: distKm,
          paymentMethod: finOrd.paymentMethod,
          isCashOrder: /cash|cod/i.test(finOrd.paymentMethod || ''),
          assignedRiderId: rider.id,
          assignedRiderName: rider.name,
          assignedRiderMobile: rider.mobile,
          assignedRiderPhoto: rider.photoUrl,
          assignedRiderVehicleType: rider.vehicleType,
          assignedRiderPlateNumber: rider.plateNumber,
          stage: 'assigned',
          assignedAtIso: nowIso,
          batchId,
          batchSequence: idx + 1,
          createdAt: finOrd.createdAt || formatDisplayTime(nowIso),
          createdAtIso: finOrd.createdAtIso || nowIso,
        };
        nextDispatch[oid] = created;
        batchOrders.push(created);
        updatedDispatchList.push(created);
      }
    });

    const routePlan = buildSmartRoutePlanFromOrders(rider, batchOrders);
    const totalEarning = roundMoney(
      batchOrders.reduce(
        (sum, o) => sum + calculateRiderDeliveryEarning(o.deliveryCharge, prev.settings),
        0
      )
    );
    const batchGroup: DeliveryBatchGroup = {
      id: batchId,
      riderId: rider.id,
      ...(rider.riderUid ? { riderUid: rider.riderUid } : {}),
      riderName: rider.name,
      countryCode: rider.countryCode,
      orderIds: batchOrders.map((o) => o.id),
      status: 'active',
      totalDistanceKm: routePlan.totalDistanceKm,
      estimatedMinutes: routePlan.estimatedMinutes,
      totalRiderEarning: totalEarning,
      createdAt: formatDisplayTime(nowIso),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    return {
      ...prev,
      riders: {
        ...prev.riders,
        [rider.id]: {
          ...rider,
          isOnline: true,
          activeOrderId: batchOrders[0]?.id || rider.activeOrderId,
          updatedAtIso: nowIso,
        },
      },
      dispatchOrders: nextDispatch,
      batches: {
        ...prev.batches,
        [batchId]: batchGroup,
      },
    };
  });

  // Update finance records cleanly
  try {
    if (rawFin) {
      const parsed = JSON.parse(rawFin) as { orders?: ServiceFinanceOrderRecord[] };
      if (Array.isArray(parsed.orders)) {
        const idSet = new Set(updatedDispatchList.map((d) => d.id));
        const nextOrders = parsed.orders.map((ord) =>
          idSet.has(ord.id)
            ? {
                ...ord,
                fulfillmentType: 'delivery' as const,
                assignedRiderId: rider.id,
                assignedRiderName: rider.name,
                assignedRiderMobile: rider.mobile,
                deliveryDispatchStatus: 'assigned',
              }
            : ord
        );
        window.localStorage.setItem(
          FINANCE_STORAGE_KEY,
          JSON.stringify({ ...parsed, orders: nextOrders })
        );
        window.dispatchEvent(new CustomEvent('sc-service-finance-updated'));
      }
    }
  } catch {
    // ignore
  }

  for (const d of updatedDispatchList) {
    pushDeliveryDocToFirestore('delivery_dispatch_orders', d.id, {
      ...d,
      ...(rider.riderUid ? { assignedRiderUid: rider.riderUid } : {}),
    });
    patchDeliveryDispatchOnServer(d);
  }
  const latestStore = safeReadStore();
  const createdBatch = latestStore.batches[batchId];
  if (createdBatch) {
    pushDeliveryDocToFirestore('delivery_batches', batchId, { ...createdBatch });
    pushDeliveryBatchToServer(createdBatch);
  }
  const routePlan = buildSmartRoutePlanFromOrders(rider, updatedDispatchList);

  if (typeof window !== 'undefined') {
    playRiderDispatchAlertTone();
  }

  return { ok: true, batch: createdBatch, routePlan };
}

export function autoBatchSameAreaOrders(countryCode?: string): {
  ok: boolean;
  batch?: DeliveryBatchGroup;
  error?: string;
} {
  const state = safeReadStore();
  if (!state.settings.batchEnabled) {
    return { ok: false, error: 'Batch Delivery is turned OFF in Batch Settings.' };
  }
  const cc = countryCode && countryCode !== 'ALL' ? normalizeCountryIso(countryCode) : undefined;
  const maxBatch = Math.max(2, state.settings.maxBatchOrders || 3);
  const maxDist = Math.max(0.5, state.settings.maxBatchDistanceKm || 5);

  const riders = getAllDeliveryRidersMerged(cc).filter((r) => {
    if (r.approvalStatus !== 'approved' || !r.isOnline || r.isAutoBlocked) return false;
    const w = state.wallets[r.id];
    return !isRiderBlockedByDue(w?.companyDue ?? 0, state.settings.cashLimit);
  });
  if (riders.length === 0) {
    return { ok: false, error: 'No Online approved Rider available for auto-batching.' };
  }

  const candidateOrders = Object.values(state.dispatchOrders).filter((o) => {
    if (cc && !isSameCountry(o.countryCode, cc)) return false;
    if (o.stage === 'delivered' || o.stage === 'cancelled') return false;
    if (o.batchId) return false;
    return o.stage === 'awaiting_store' || o.stage === 'assigned';
  });

  // Also inspect un-dispatched EATS/MART/Marketplace delivery orders in serviceFinanceStore
  if (typeof window !== 'undefined') {
    try {
      const rawFin = window.localStorage.getItem(FINANCE_STORAGE_KEY);
      if (rawFin) {
        const parsed = JSON.parse(rawFin) as { orders?: ServiceFinanceOrderRecord[] };
        for (const finOrd of parsed.orders || []) {
          if (
            (finOrd.serviceId !== 'eats' &&
              finOrd.serviceId !== 'mart' &&
              finOrd.serviceId !== 'marketplace') ||
            finOrd.fulfillmentType === 'pickup' ||
            finOrd.bookingStatus === 'completed' ||
            finOrd.bookingStatus === 'cancelled'
          ) {
            continue;
          }
          if (cc && !isSameCountry(finOrd.countryCode, cc)) continue;
          if (state.dispatchOrders[finOrd.id]) continue;
          const sCoords = getStoreCoordsForOrder(
            finOrd.serviceId,
            finOrd.partnerId,
            finOrd.partnerName,
            finOrd.countryCode
          );
          const baseCust = resolveCityCoordinates(finOrd.countryCode, finOrd.customerAddress) || {
            lat: sCoords.lat,
            lng: sCoords.lng,
          };
          const fallback = deriveFallbackCustomerCoords(
            baseCust.lat,
            baseCust.lng,
            `${finOrd.id}|${finOrd.customerAddress || ''}`
          );
          candidateOrders.push({
            id: finOrd.id,
            sourceServiceId: finOrd.serviceId,
            storePartnerId: finOrd.partnerId,
            storeName: finOrd.partnerName,
            storeAddress: finOrd.orderCity || finOrd.customerAddress || '',
            storeLat: sCoords.lat,
            storeLng: sCoords.lng,
            customerName: finOrd.customerName,
            customerPhone: finOrd.customerPhone,
            customerAddress: finOrd.customerAddress || finOrd.countryCode,
            customerLat: finOrd.customerLat ?? fallback.lat,
            customerLng: finOrd.customerLng ?? fallback.lng,
            countryCode: normalizeCountryIso(finOrd.countryCode) || 'AE',
            summary: finOrd.summary,
            orderTotal: finOrd.amount,
            deliveryCharge: finOrd.deliveryCharge ?? calculateDeliveryCharge(finOrd.distanceKm ?? 3, state.settings),
            distanceKm: finOrd.distanceKm ?? 3,
            paymentMethod: finOrd.paymentMethod,
            isCashOrder: /cash|cod/i.test(finOrd.paymentMethod || ''),
            assignedRiderId: '',
            assignedRiderName: '',
            stage: 'awaiting_store',
            createdAt: finOrd.createdAt,
            createdAtIso: finOrd.createdAtIso || new Date().toISOString(),
          });
        }
      }
    } catch {
      // ignore
    }
  }

  if (candidateOrders.length < 2) {
    return {
      ok: false,
      error: 'Need at least 2 active same-area orders to form a Batch.',
    };
  }

  // Pick largest same-area cluster within maxBatchDistanceKm
  let bestCluster: DeliveryDispatchOrder[] = [];
  for (const seed of candidateOrders) {
    const cluster = candidateOrders
      .filter(
        (other) =>
          isSameCountry(seed.countryCode, other.countryCode) &&
          haversineKm(seed.storeLat, seed.storeLng, other.storeLat, other.storeLng) <= maxDist &&
          haversineKm(seed.customerLat, seed.customerLng, other.customerLat, other.customerLng) <= maxDist * 1.6
      )
      .slice(0, maxBatch);
    if (cluster.length > bestCluster.length) {
      bestCluster = cluster;
    }
  }

  if (bestCluster.length < 2) {
    return {
      ok: false,
      error: `No 2+ pending orders found within ${maxDist} KM of each other.`,
    };
  }

  const targetRider = [...riders].sort(
    (a, b) =>
      haversineKm(bestCluster[0].storeLat, bestCluster[0].storeLng, a.lat, a.lng) -
      haversineKm(bestCluster[0].storeLat, bestCluster[0].storeLng, b.lat, b.lng)
  )[0];

  return assignBatchOrdersToRider({
    orderIds: bestCluster.map((o) => o.id),
    riderId: targetRider.id,
  });
}

// Keep unused imports referenced cleanly if needed
void inferCountryIso;
