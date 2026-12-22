import { useEffect, useState } from 'react';
import { getServiceControlModes } from './adminPanelStore';
import { getManagedServices, saveManagedService } from './adminServicesStore';
import { getAuthSession, getPartnerAccounts } from './authStorage';
import {
  extractCityFromText,
  getCountryDisplayName,
  getNoPartnerAvailableMessage,
  homeServiceSkillsMatch,
  inferCountryIso,
  isPlaceholderPreferredPartnerId,
  normalizePartnerServiceKey,
  resolveCityCoordinates,
} from './countryMatching';
import { getServiceRadiusKm } from './zoneControlStore';
import { getHomeServiceCommissionPct } from './homeServiceConfigStore';
import { getCountryBankingConfig } from './i18nAndCurrency';
import { buildPartnerIdAccountNumber } from './partnerIdAccount';
import {
  buildPartnerIdAliasSet,
  checkServerPartnerAvailability,
  hydratePartnerRegistrationsFromServer,
  isPendingOrderExpired,
  markOrderAcceptedLocally,
  markOrderPassedLocally,
  patchServiceOrderOnServer,
  pushServiceOrderToServer,
  registerRemoteFinanceHandlers,
  resolveAssignedPartner,
} from './realtimeOrderSync';
import {
  dispatchOrderToNearestDeliveryBoy,
  ensureDispatchOrderSyncedFromFinanceOrder,
  getStoreCoordsForOrder,
  recordRiderRatingFromCustomer,
} from './deliveryBoyStore';
import { ensureOrderGroupChatRoom } from './orderGroupChatStore';
import { silencePartnerOrderRing } from './notificationSound';
import {
  acceptOrderWithFirestoreTransaction,
  auth,
  passOrderInFirestore,
  saveOrderOrRequestToFirestore,
  updateOrderStatusInFirestore,
} from '../firebase';

import {
  type AppServiceId,
  type BookingDecisionStatus,
  type CollectedPaymentType,
  type CommissionServiceKey,
  type CommissionTypeOption,
  type CustomerBookingStatusInfo,
  type OrderPayoutStatus,
  type PartnerUdhaarAccount,
  type PartnerWithdrawalRequest,
  type PaymentClearStatus,
  type PaymentMethodOption,
  type PaymentTimingRule,
  type PayoutPaymentHistoryEntry,
  type PayoutRuleType,
  type ServiceCommissionSetting,
  type ServiceFinanceOrderRecord,
  type ServiceFinanceState,
  type ServiceOrderItemPhoto,
  type ServiceRuleConfig,
  HOME_SERVICE_LIVE_TRACKING_STEPS,
  SPA_LIVE_TRACKING_STEPS,
  TAXI_LIVE_TRACKING_STEPS,
  type UdhaarLedgerEntry,
  UDHAAR_BLOCK_THRESHOLD,
  UNIFIED_LIVE_TRACKING_STEPS,
  getLiveTrackingStepLabel,
  getLiveTrackingStepsForService,
  isHomeServiceId,
  isSpaServiceId,
  isTaxiServiceId,
} from './serviceFinanceTypes';

export type {
  AppServiceId,
  BookingDecisionStatus,
  CollectedPaymentType,
  CommissionServiceKey,
  CommissionTypeOption,
  CustomerBookingStatusInfo,
  OrderPayoutStatus,
  PartnerUdhaarAccount,
  PartnerWithdrawalRequest,
  PaymentClearStatus,
  PaymentMethodOption,
  PaymentTimingRule,
  PayoutPaymentHistoryEntry,
  PayoutRuleType,
  ServiceCommissionSetting,
  ServiceFinanceOrderRecord,
  ServiceFinanceState,
  ServiceOrderItemPhoto,
  ServiceRuleConfig,
  UdhaarLedgerEntry,
};
export {
  getLiveTrackingStepLabel,
  getLiveTrackingStepsForService,
  HOME_SERVICE_LIVE_TRACKING_STEPS,
  isHomeServiceId,
  isSpaServiceId,
  isTaxiServiceId,
  SPA_LIVE_TRACKING_STEPS,
  TAXI_LIVE_TRACKING_STEPS,
  UDHAAR_BLOCK_THRESHOLD,
  UNIFIED_LIVE_TRACKING_STEPS,
};

export const ALL_SERVICE_IDS: AppServiceId[] = [
  'eats',
  'mart',
  'marketplace',
  'drive',
  'homeservices',
  'spa',
];

export const ALL_COMMISSION_SERVICE_KEYS: CommissionServiceKey[] = [
  'eats',
  'mart',
  'spa',
  'marketplace',
  'taxi',
  'delivery',
  'homeservices',
  'drive',
];

export const DEFAULT_COMMISSION_SETTINGS: Record<CommissionServiceKey, ServiceCommissionSetting> = {
  eats: {
    serviceKey: 'eats',
    serviceName: 'Eats',
    commissionType: 'percentage',
    commissionValue: 25,
    minCommission: 0,
    active: true,
  },
  mart: {
    serviceKey: 'mart',
    serviceName: 'Mart',
    commissionType: 'percentage',
    commissionValue: 15,
    minCommission: 0,
    active: true,
  },
  spa: {
    serviceKey: 'spa',
    serviceName: 'Spa Center',
    commissionType: 'percentage',
    commissionValue: 20,
    minCommission: 0,
    active: true,
  },
  marketplace: {
    serviceKey: 'marketplace',
    serviceName: 'Marketplace',
    commissionType: 'percentage',
    commissionValue: 10,
    minCommission: 0,
    active: true,
  },
  taxi: {
    serviceKey: 'taxi',
    serviceName: 'Taxi Service',
    commissionType: 'percentage',
    commissionValue: 20,
    minCommission: 0,
    active: true,
  },
  delivery: {
    serviceKey: 'delivery',
    serviceName: 'Delivery Boy',
    commissionType: 'percentage',
    commissionValue: 20,
    minCommission: 0,
    active: true,
  },
  homeservices: {
    serviceKey: 'homeservices',
    serviceName: 'Home Service',
    commissionType: 'percentage',
    commissionValue: 10,
    minCommission: 0,
    active: true,
  },
  drive: {
    serviceKey: 'drive',
    serviceName: 'Smart Drive',
    commissionType: 'percentage',
    commissionValue: 20,
    minCommission: 0,
    active: true,
  },
};

const FINANCE_STORAGE_KEY = 'sc_service_finance_v1';
export const FINANCE_UPDATE_EVENT = 'sc-service-finance-updated';
export const BOOKINGS_SYNCED_EVENT = 'sc-bookings-synced';
const CURRENT_FINANCE_SCHEMA_VERSION = 7;

export const DEFAULT_SERVICE_RULES: Record<AppServiceId, ServiceRuleConfig> = {
  eats: {
    serviceId: 'eats',
    serviceTitle: '1. EATS (Food Delivery)',
    partnerRoleLabel: 'Restaurant',
    flowSteps: [...UNIFIED_LIVE_TRACKING_STEPS],
    platformCommissionPct: 25,
    partnerSharePct: 75,
    vatPct: 5,
    codAllowed: true,
    allowedMethods: ['Card', 'Apple Pay', 'Wallet', 'COD', 'Bank Transfer', 'Mobile Pay', 'Global Bank'],
    paymentTimingRule: 'full_checkout',
    advancePct: 100,
    remainingPct: 0,
    payoutRuleType: 'weekly_monday_bank',
    holdDays: 0,
    payoutScheduleLabel: 'Weekly — Every Monday to Restaurant Bank',
    paymentRuleDescription:
      'Card / Apple Pay / Wallet / COD + Local Bank & Mobile Pay. OTP verified delivery.',
    escrowCollectionNote:
      'Online payment pehle EATS ke Main Wallet me aata hai, 25% commission kat ke 75% Restaurant ko jata hai. COD pe Restaurant/Partner pe Udhaar auto-add hota hai.',
  },
  mart: {
    serviceId: 'mart',
    serviceTitle: '2. MART (Grocery Delivery)',
    partnerRoleLabel: 'Partner',
    flowSteps: [...UNIFIED_LIVE_TRACKING_STEPS],
    platformCommissionPct: 15,
    partnerSharePct: 85,
    vatPct: 5,
    codAllowed: true,
    allowedMethods: ['Card', 'Apple Pay', 'Wallet', 'COD', 'Bank Transfer', 'Mobile Pay', 'Global Bank'],
    paymentTimingRule: 'full_checkout',
    advancePct: 100,
    remainingPct: 0,
    payoutRuleType: 'weekly_bank',
    holdDays: 0,
    payoutScheduleLabel: 'Weekly — Mart Partner Bank Account',
    paymentRuleDescription:
      'Card / Apple Pay / Wallet / COD + Local Bank & Mobile Pay. 30-Minute Grocery Delivery.',
    escrowCollectionNote:
      'Online payment pehle EATS ke Main Wallet me aata hai, 15% commission kat ke 85% Partner ko jata hai. COD pe Udhaar auto-add hota hai.',
  },
  marketplace: {
    serviceId: 'marketplace',
    serviceTitle: '3. MARKETPLACE (Products)',
    partnerRoleLabel: 'Seller',
    flowSteps: [...UNIFIED_LIVE_TRACKING_STEPS],
    platformCommissionPct: 10,
    partnerSharePct: 90,
    vatPct: 5,
    codAllowed: false,
    allowedMethods: ['Card', 'Apple Pay', 'Wallet', 'Bank Transfer', 'Mobile Pay', 'Global Bank'],
    paymentTimingRule: 'online_only_no_cod',
    advancePct: 100,
    remainingPct: 0,
    payoutRuleType: 'escrow_hold_3_days_bank',
    holdDays: 3,
    payoutScheduleLabel: '3 Days After Delivery (Return Protection Hold) → Seller',
    paymentRuleDescription:
      'SIRF Online Card / Apple Pay / Wallet / Bank / Mobile Pay — COD BAND hai fraud se bachne ke liye.',
    escrowCollectionNote:
      'Customer online pay karta hai (100% EATS me). Product deliver hone ke 3 din baad 10% kat ke 90% Seller ko milta hai.',
  },
  drive: {
    serviceId: 'drive',
    serviceTitle: '4. SMART DRIVE (Ride / Taxi)',
    partnerRoleLabel: 'Driver',
    flowSteps: [...UNIFIED_LIVE_TRACKING_STEPS],
    platformCommissionPct: 20,
    partnerSharePct: 80,
    vatPct: 5,
    codAllowed: true,
    allowedMethods: ['Card', 'Apple Pay', 'Wallet', 'Cash', 'Bank Transfer', 'Mobile Pay', 'Global Bank'],
    paymentTimingRule: 'driver_collect_or_online',
    advancePct: 100,
    remainingPct: 0,
    payoutRuleType: 'daily_wallet_withdraw_bank',
    holdDays: 0,
    payoutScheduleLabel: 'Daily Credit to Driver Wallet (Withdraw to Bank Anytime)',
    paymentRuleDescription:
      'Card / Apple Pay / Wallet / Cash (Driver ko) + Local Bank & Mobile Pay.',
    escrowCollectionNote:
      'Online ride pe 20% EATS kat ke 80% Driver Wallet me jata hai. Cash Ride pe Driver pe 20% Udhaar automatically chadhta hai aur agle online ride se kat-ta hai.',
  },
  homeservices: {
    serviceId: 'homeservices',
    serviceTitle: '5. HOME SERVICE (Plumber / Electrician / AC)',
    partnerRoleLabel: 'Worker',
    flowSteps: [...HOME_SERVICE_LIVE_TRACKING_STEPS],
    platformCommissionPct: 10,
    partnerSharePct: 90,
    vatPct: 5,
    codAllowed: true,
    allowedMethods: ['Card', 'Apple Pay', 'Wallet', 'Bank Transfer', 'Mobile Pay', 'Global Bank', 'COD', 'Cash'],
    paymentTimingRule: 'advance_100_online',
    advancePct: 100,
    remainingPct: 0,
    payoutRuleType: 'on_completion_wallet',
    holdDays: 3,
    payoutScheduleLabel: 'After Work Completion → Worker Wallet',
    paymentRuleDescription:
      '100% Advance Online (Admin 50% bhi kar sakta hai) + Hold Days 3 + Kaam Complete par OTP lazmi + COD/Cash Allowed.',
    escrowCollectionNote:
      'Paisa pehle EATS ke Main Wallet me aata hai. OTP verify karke Kaam Complete karne aur 3-Day Hold clear hone ke baad 10% EATS kat ke 90% Worker Wallet me jata hai. Cash pe 10% Udhaar auto-add hota hai.',
  },
  spa: {
    serviceId: 'spa',
    serviceTitle: '6. SPA CENTER + HOME',
    partnerRoleLabel: 'SPA',
    flowSteps: [...SPA_LIVE_TRACKING_STEPS],
    platformCommissionPct: 20,
    partnerSharePct: 80,
    vatPct: 5,
    codAllowed: true,
    allowedMethods: ['Card', 'Apple Pay', 'Wallet', 'Cash', 'Bank Transfer', 'Mobile Pay', 'Global Bank'],
    paymentTimingRule: 'advance_100_online',
    advancePct: 100,
    remainingPct: 0,
    payoutRuleType: 'weekly_bank',
    holdDays: 0,
    payoutScheduleLabel: 'Weekly → SPA Center Bank Account',
    paymentRuleDescription:
      'Card / Apple Pay / Wallet / Cash Payment (Pay After Service) + Local Bank & Mobile Pay.',
    escrowCollectionNote:
      'Online booking par 20% EATS commission kat ke 80% SPA ko jata hai. Cash booking par customer service ke baad Cash pay karta hai aur 20% commission Partner Udhaar ledger me sync hota hai.',
  },
};

function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export const SINGLE_ACTIVE_ORDER_LOCK_ERROR =
  'Pehle chal raha order complete karein! Ek waqt me sirf 1 order accept kar sakte hain.';

export function isSingleOrderRideServiceKey(serviceIdRaw?: string | null): boolean {
  const key = normalizePartnerServiceKey(serviceIdRaw);
  return key === 'taxi' || key === 'drive';
}

export function findActiveIncompleteRideOrder(
  orders: ServiceFinanceOrderRecord[],
  serviceIdRaw?: string | null,
  partnerId?: string | string[] | null,
  partnerName?: string | null,
  excludeOrderId?: string | null
): ServiceFinanceOrderRecord | null {
  if (serviceIdRaw && !isSingleOrderRideServiceKey(serviceIdRaw)) {
    return null;
  }
  const rawIdList = Array.isArray(partnerId) ? partnerId : [partnerId];
  const realPids = Array.from(
    new Set(
      rawIdList
        .map((id) => String(id || '').trim())
        .filter(
          (id) =>
            Boolean(id) &&
            !id.startsWith('partner-') &&
            !id.startsWith('prov-') &&
            !id.startsWith('no-partner-')
        )
    )
  );
  const cleanName = String(partnerName || '').trim().toLowerCase();

  for (const ord of orders) {
    if (!ord || !ord.id) continue;
    if (excludeOrderId && ord.id === excludeOrderId) continue;
    const ordSvc = normalizePartnerServiceKey(ord.rawServiceId || ord.serviceId);
    if (ordSvc !== 'taxi' && ordSvc !== 'drive') continue;
    const isActiveIncomplete =
      ord.bookingStatus === 'accepted' ||
      ord.bookingStatus === 'in_progress' ||
      (ord.flowStageIndex > 0 && ord.bookingStatus !== 'completed' && ord.bookingStatus !== 'cancelled');
    if (!isActiveIncomplete) continue;

    if (realPids.length > 0) {
      const ordPid = String(ord.partnerId || '').trim();
      if (ordPid && realPids.includes(ordPid)) return ord;
      if (
        (!ordPid ||
          ordPid.startsWith('partner-') ||
          ordPid.startsWith('prov-') ||
          ordPid.startsWith('no-partner-')) &&
        cleanName &&
        String(ord.partnerName || '').trim().toLowerCase() === cleanName
      ) {
        return ord;
      }
    } else if (cleanName) {
      if (String(ord.partnerName || '').trim().toLowerCase() === cleanName) return ord;
    } else {
      return ord;
    }
  }
  return null;
}

export function isCashPaymentMethod(method?: string): boolean {
  const m = (method || '').trim().toLowerCase();
  return m === 'cod' || m === 'cash' || m.includes('cash on');
}

export function buildPartnerUdhaarKey(
  serviceId: AppServiceId,
  partnerId?: string,
  partnerName?: string
): string {
  const cleanId = (partnerId || '').trim().toLowerCase();
  const cleanName = (partnerName || '').trim().toLowerCase();
  const token = (cleanId && !cleanId.startsWith('partner-') ? cleanId : cleanName || cleanId || `partner-${serviceId}`)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${serviceId}::${token || serviceId}`;
}

export function normalizeCommissionServiceKey(serviceIdRaw?: string | null): CommissionServiceKey {
  const norm = normalizePartnerServiceKey(serviceIdRaw);
  if (norm === 'spa') return 'spa';
  if (norm === 'mart') return 'mart';
  if (norm === 'taxi') return 'taxi';
  if (norm === 'drive') return 'drive';
  if (norm === 'delivery') return 'delivery';
  if (norm === 'homeservices') return 'homeservices';
  if (norm === 'marketplace') return 'marketplace';
  return 'eats';
}

export function mapCommissionKeyToAppServiceId(key: CommissionServiceKey): AppServiceId {
  if (key === 'taxi') return 'drive';
  if (key === 'delivery') return 'eats';
  return key;
}

export function calculateCommissionSplit(amount: number, commissionPct: number) {
  const safeAmount = Math.max(0, roundMoney(amount));
  const clampedPct = Math.min(95, Math.max(0, Number(commissionPct) || 0));
  const eatsCommissionAmount = roundMoney((safeAmount * clampedPct) / 100);
  const partnerEarningAmount = roundMoney(safeAmount - eatsCommissionAmount);
  return {
    totalAmount: safeAmount,
    commissionPct: clampedPct,
    partnerPct: roundMoney(100 - clampedPct),
    eatsCommissionAmount,
    partnerEarningAmount,
  };
}

export function calculateCommissionSplitFromSetting(
  amount: number,
  setting: Pick<ServiceCommissionSetting, 'commissionType' | 'commissionValue' | 'minCommission' | 'active'>,
  overridePct?: number
) {
  const safeAmount = Math.max(0, roundMoney(amount));
  if (!setting.active) {
    return {
      totalAmount: safeAmount,
      commissionPct: 0,
      partnerPct: 100,
      eatsCommissionAmount: 0,
      partnerEarningAmount: safeAmount,
    };
  }
  const minComm = Math.max(0, roundMoney(Number(setting.minCommission) || 0));
  if (setting.commissionType === 'fixed') {
    const rawCut = Math.max(0, roundMoney(Number(setting.commissionValue) || 0));
    const effectiveCut = roundMoney(Math.min(safeAmount, Math.max(rawCut, minComm)));
    const effectivePct = safeAmount > 0 ? roundMoney((effectiveCut / safeAmount) * 100) : 0;
    const partnerEarningAmount = roundMoney(Math.max(0, safeAmount - effectiveCut));
    return {
      totalAmount: safeAmount,
      commissionPct: effectivePct,
      partnerPct: roundMoney(Math.max(0, 100 - effectivePct)),
      eatsCommissionAmount: effectiveCut,
      partnerEarningAmount,
    };
  }
  const basePct =
    typeof overridePct === 'number' && Number.isFinite(overridePct)
      ? overridePct
      : Number(setting.commissionValue) || 0;
  const clampedPct = Math.min(95, Math.max(0, roundMoney(basePct)));
  const rawPctCut = roundMoney((safeAmount * clampedPct) / 100);
  const effectiveCut = roundMoney(
    Math.min(safeAmount, minComm > 0 ? Math.max(rawPctCut, minComm) : rawPctCut)
  );
  const effectivePct =
    safeAmount > 0 && minComm > rawPctCut
      ? roundMoney((effectiveCut / safeAmount) * 100)
      : clampedPct;
  const partnerEarningAmount = roundMoney(Math.max(0, safeAmount - effectiveCut));
  return {
    totalAmount: safeAmount,
    commissionPct: effectivePct,
    partnerPct: roundMoney(Math.max(0, 100 - effectivePct)),
    eatsCommissionAmount: effectiveCut,
    partnerEarningAmount,
  };
}

function isoDaysAgo(daysAgo: number, hour = 11, minute = 30): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function formatDisplayTimestamp(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toLocaleString();
  return d.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function createInitialOrders(): ServiceFinanceOrderRecord[] {
  const todayIso1 = isoDaysAgo(0, 10, 15);
  const todayIso2 = isoDaysAgo(0, 11, 45);
  const todayIso3 = isoDaysAgo(0, 13, 20);
  const yesterdayIso = isoDaysAgo(1, 16, 40);
  const threeDaysAgoIso = isoDaysAgo(3, 14, 10);
  const sixDaysAgoIso = isoDaysAgo(6, 18, 20);
  const tenDaysAgoIso = isoDaysAgo(10, 15, 0);

  return [
    // 1. EATS (25% EATS, 75% Restaurant)
    {
      id: 'EATS-9041',
      serviceId: 'eats',
      customerName: 'Ayesha Khan',
      partnerId: 'prov-eats-1',
      partnerName: 'Al Bait Restaurant',
      summary: '2x Chicken Biryani + Garlic Naan',
      amount: 160,
      paymentMethod: 'Apple Pay',
      advancePaidAmount: 160,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 25,
      eatsCommissionAmount: 40,
      partnerEarningAmount: 120,
      netPartnerCreditedAmount: 120,
      flowStageIndex: 5,
      flowStageLabel: 'Delivered / Completed',
      bookingStatus: 'completed',
      collectedPaymentType: 'CARD',
      paymentClearStatus: 'Clear',
      deliveryOtp: '4829',
      otpVerified: true,
      deliveredAt: todayIso1.slice(0, 10),
      payoutStatus: 'Scheduled Weekly Bank',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(todayIso1),
      createdAtIso: todayIso1,
    },
    {
      id: 'EATS-9042',
      serviceId: 'eats',
      customerName: 'Bilal Ahmed',
      partnerId: 'prov-eats-1',
      partnerName: 'Al Bait Restaurant',
      summary: 'Arabic Shawarma Family Platter',
      amount: 220,
      paymentMethod: 'COD',
      collectedPaymentType: 'CASH',
      paymentClearStatus: 'Pending',
      advancePaidAmount: 0,
      remainingDueAmount: 220,
      platformCollectedByEats: false,
      collectionMode: 'cash_in_hand',
      commissionPct: 25,
      eatsCommissionAmount: 55,
      partnerEarningAmount: 165,
      flowStageIndex: 4,
      flowStageLabel: 'On Delivery',
      bookingStatus: 'in_progress',
      deliveryOtp: '7194',
      payoutStatus: 'Pending Escrow',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(todayIso2),
      createdAtIso: todayIso2,
    },
    {
      id: 'EATS-9030',
      serviceId: 'eats',
      customerName: 'Omar Farooq',
      partnerId: 'prov-eats-1',
      partnerName: 'Al Bait Restaurant',
      summary: 'BBQ Mixed Grill Box',
      amount: 300,
      paymentMethod: 'Card',
      collectedPaymentType: 'CARD',
      paymentClearStatus: 'Clear',
      advancePaidAmount: 300,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 25,
      eatsCommissionAmount: 75,
      partnerEarningAmount: 225,
      netPartnerCreditedAmount: 225,
      flowStageIndex: 5,
      flowStageLabel: 'Delivered / Completed',
      bookingStatus: 'completed',
      deliveryOtp: '3052',
      otpVerified: true,
      deliveredAt: sixDaysAgoIso.slice(0, 10),
      payoutStatus: 'Paid to Bank',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(sixDaysAgoIso),
      createdAtIso: sixDaysAgoIso,
    },

    // 2. MART (15% EATS, 85% Partner)
    {
      id: 'MART-5512',
      serviceId: 'mart',
      customerName: 'Zainab Tariq',
      partnerId: 'prov-mart-1',
      partnerName: 'FreshCart Hyper Mart',
      summary: 'Basmati Rice 5kg + Cooking Oil + Fresh Milk',
      amount: 200,
      paymentMethod: 'Wallet',
      collectedPaymentType: 'ONLINE',
      paymentClearStatus: 'Clear',
      advancePaidAmount: 200,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 15,
      eatsCommissionAmount: 30,
      partnerEarningAmount: 170,
      netPartnerCreditedAmount: 170,
      flowStageIndex: 5,
      flowStageLabel: 'Delivered / Completed',
      bookingStatus: 'completed',
      deliveredAt: yesterdayIso.slice(0, 10),
      payoutStatus: 'Scheduled Weekly Bank',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(yesterdayIso),
      createdAtIso: yesterdayIso,
    },
    {
      id: 'MART-5518',
      serviceId: 'mart',
      customerName: 'Hamza Raza',
      partnerId: 'prov-mart-1',
      partnerName: 'FreshCart Hyper Mart',
      summary: 'Weekly Fruit & Bakery Basket',
      amount: 140,
      paymentMethod: 'COD',
      collectedPaymentType: 'CASH',
      paymentClearStatus: 'Pending',
      advancePaidAmount: 0,
      remainingDueAmount: 140,
      platformCollectedByEats: false,
      collectionMode: 'cash_in_hand',
      commissionPct: 15,
      eatsCommissionAmount: 21,
      partnerEarningAmount: 119,
      flowStageIndex: 3,
      flowStageLabel: 'Picked Up',
      bookingStatus: 'in_progress',
      payoutStatus: 'Pending Escrow',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(todayIso3),
      createdAtIso: todayIso3,
    },
    {
      id: 'MART-5480',
      serviceId: 'mart',
      customerName: 'Nadia Hassan',
      partnerId: 'prov-mart-1',
      partnerName: 'FreshCart Hyper Mart',
      summary: 'Household Cleaning & Pantry Bundle',
      amount: 400,
      paymentMethod: 'Card',
      collectedPaymentType: 'CARD',
      paymentClearStatus: 'Clear',
      advancePaidAmount: 400,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 15,
      eatsCommissionAmount: 60,
      partnerEarningAmount: 340,
      netPartnerCreditedAmount: 340,
      flowStageIndex: 5,
      flowStageLabel: 'Delivered / Completed',
      bookingStatus: 'completed',
      deliveredAt: tenDaysAgoIso.slice(0, 10),
      payoutStatus: 'Paid to Bank',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(tenDaysAgoIso),
      createdAtIso: tenDaysAgoIso,
    },

    // 3. MARKETPLACE (10% EATS, 90% Seller, Online Only)
    {
      id: 'MKT-7710',
      serviceId: 'marketplace',
      customerName: 'Salman Malik',
      partnerId: 'prov-mkt-1',
      partnerName: 'TechSouq Verified Seller',
      summary: 'Wireless ANC Studio Headphones',
      amount: 500,
      paymentMethod: 'Card',
      collectedPaymentType: 'CARD',
      paymentClearStatus: 'On Hold',
      advancePaidAmount: 500,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 10,
      eatsCommissionAmount: 50,
      partnerEarningAmount: 450,
      netPartnerCreditedAmount: 450,
      flowStageIndex: 5,
      flowStageLabel: 'Delivered / Completed',
      bookingStatus: 'completed',
      deliveredAt: yesterdayIso.slice(0, 10),
      holdDaysRemaining: 2,
      payoutStatus: '3-Day Return Hold',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(yesterdayIso),
      createdAtIso: yesterdayIso,
    },
    {
      id: 'MKT-7714',
      serviceId: 'marketplace',
      customerName: 'Hina Fatima',
      partnerId: 'prov-mkt-1',
      partnerName: 'TechSouq Verified Seller',
      summary: 'Smart Watch Pro Series 9',
      amount: 800,
      paymentMethod: 'Wallet',
      collectedPaymentType: 'ONLINE',
      paymentClearStatus: 'Pending',
      advancePaidAmount: 800,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 10,
      eatsCommissionAmount: 80,
      partnerEarningAmount: 720,
      flowStageIndex: 4,
      flowStageLabel: 'On Delivery',
      bookingStatus: 'in_progress',
      holdDaysRemaining: 3,
      payoutStatus: '3-Day Return Hold',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(todayIso1),
      createdAtIso: todayIso1,
    },
    {
      id: 'MKT-7690',
      serviceId: 'marketplace',
      customerName: 'Usman Ali',
      partnerId: 'prov-mkt-1',
      partnerName: 'TechSouq Verified Seller',
      summary: 'Mechanical Gaming Keyboard RGB',
      amount: 350,
      paymentMethod: 'Card',
      collectedPaymentType: 'CARD',
      paymentClearStatus: 'Clear',
      advancePaidAmount: 350,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 10,
      eatsCommissionAmount: 35,
      partnerEarningAmount: 315,
      netPartnerCreditedAmount: 315,
      flowStageIndex: 5,
      flowStageLabel: 'Delivered / Completed',
      bookingStatus: 'completed',
      deliveredAt: sixDaysAgoIso.slice(0, 10),
      holdDaysRemaining: 0,
      payoutStatus: 'Paid to Bank',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(sixDaysAgoIso),
      createdAtIso: sixDaysAgoIso,
    },

    // 4. SMART DRIVE (20% EATS, 80% Driver)
    {
      id: 'DRV-3301',
      serviceId: 'drive',
      customerName: 'Sana Mir',
      partnerId: 'prov-drive-1',
      partnerName: 'Tariq Mansoor (Driver)',
      summary: 'Sedan Ride: Downtown → Airport T3',
      amount: 150,
      paymentMethod: 'Card',
      collectedPaymentType: 'CARD',
      paymentClearStatus: 'Clear',
      advancePaidAmount: 150,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 20,
      eatsCommissionAmount: 30,
      partnerEarningAmount: 120,
      netPartnerCreditedAmount: 120,
      flowStageIndex: 5,
      flowStageLabel: 'Delivered / Completed',
      bookingStatus: 'completed',
      deliveredAt: todayIso1.slice(0, 10),
      payoutStatus: 'In Partner Wallet',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(todayIso1),
      createdAtIso: todayIso1,
    },
    {
      id: 'DRV-3305',
      serviceId: 'drive',
      customerName: 'Kamran Sheikh',
      partnerId: 'prov-drive-1',
      partnerName: 'Tariq Mansoor (Driver)',
      summary: 'Pickup 1 Ton Cargo Shift (Cash Collect)',
      amount: 250,
      paymentMethod: 'Cash',
      collectedPaymentType: 'CASH',
      paymentClearStatus: 'Pending Cash Settlement',
      advancePaidAmount: 0,
      remainingDueAmount: 0,
      platformCollectedByEats: false,
      collectionMode: 'cash_in_hand',
      commissionPct: 20,
      eatsCommissionAmount: 50,
      partnerEarningAmount: 200,
      udhaarAddedAmount: 50,
      flowStageIndex: 5,
      flowStageLabel: 'Delivered / Completed',
      bookingStatus: 'completed',
      deliveredAt: todayIso2.slice(0, 10),
      payoutStatus: 'Cash Udhaar Recorded',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(todayIso2),
      createdAtIso: todayIso2,
    },
    {
      id: 'DRV-3288',
      serviceId: 'drive',
      customerName: 'Rehan Qureshi',
      partnerId: 'prov-drive-1',
      partnerName: 'Tariq Mansoor (Driver)',
      summary: 'Recovery Flatbed Towing 22km',
      amount: 300,
      paymentMethod: 'Wallet',
      collectedPaymentType: 'ONLINE',
      paymentClearStatus: 'Clear',
      advancePaidAmount: 300,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 20,
      eatsCommissionAmount: 60,
      partnerEarningAmount: 240,
      netPartnerCreditedAmount: 240,
      flowStageIndex: 5,
      flowStageLabel: 'Delivered / Completed',
      bookingStatus: 'completed',
      deliveredAt: threeDaysAgoIso.slice(0, 10),
      payoutStatus: 'Paid to Bank',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(threeDaysAgoIso),
      createdAtIso: threeDaysAgoIso,
    },

    // 5. HOME SERVICE (10% EATS, 90% Worker, 100% Advance Online, Hold 3 Days, OTP Mandatory)
    {
      id: 'HS-4102',
      serviceId: 'homeservices',
      customerName: 'Mariam Al Nuaimi',
      partnerId: 'prov-hs-1',
      partnerName: 'Imran Electrician & AC Tech',
      summary: 'Full Villa AC Overhaul & Gas Refill',
      amount: 1000,
      paymentMethod: 'Card',
      collectedPaymentType: 'CARD',
      paymentClearStatus: 'Pending',
      advancePaidAmount: 1000,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 10,
      eatsCommissionAmount: 100,
      partnerEarningAmount: 900,
      flowStageIndex: 2,
      flowStageLabel: 'Partner On The Way',
      bookingStatus: 'in_progress',
      deliveryOtp: '5519',
      holdDaysRemaining: 3,
      payoutStatus: 'Pending Escrow',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(todayIso1),
      createdAtIso: todayIso1,
    },
    {
      id: 'HS-4099',
      serviceId: 'homeservices',
      customerName: 'Faisal Mahmood',
      partnerId: 'prov-hs-1',
      partnerName: 'Imran Electrician & AC Tech',
      summary: 'Master Bathroom Plumbing Leak Repair (Cash Paid)',
      amount: 1000,
      paymentMethod: 'Cash',
      collectedPaymentType: 'CASH',
      paymentClearStatus: 'Pending Cash Settlement',
      advancePaidAmount: 0,
      remainingDueAmount: 0,
      platformCollectedByEats: false,
      collectionMode: 'cash_in_hand',
      commissionPct: 10,
      eatsCommissionAmount: 100,
      partnerEarningAmount: 900,
      udhaarAddedAmount: 100,
      flowStageIndex: 5,
      flowStageLabel: 'Completed',
      bookingStatus: 'completed',
      deliveryOtp: '4820',
      otpVerified: true,
      deliveredAt: yesterdayIso.slice(0, 10),
      holdDaysRemaining: 0,
      payoutStatus: 'Cash Udhaar Recorded',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(yesterdayIso),
      createdAtIso: yesterdayIso,
    },
    {
      id: 'HS-4080',
      serviceId: 'homeservices',
      customerName: 'Noor Al Zahra',
      partnerId: 'prov-hs-1',
      partnerName: 'Imran Electrician & AC Tech',
      summary: 'Full Villa Electrical Breaker Upgrade',
      amount: 500,
      paymentMethod: 'Card',
      collectedPaymentType: 'CARD',
      paymentClearStatus: 'Clear',
      advancePaidAmount: 500,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 10,
      eatsCommissionAmount: 50,
      partnerEarningAmount: 450,
      netPartnerCreditedAmount: 450,
      flowStageIndex: 5,
      flowStageLabel: 'Completed',
      bookingStatus: 'completed',
      deliveryOtp: '9214',
      otpVerified: true,
      deliveredAt: sixDaysAgoIso.slice(0, 10),
      holdDaysRemaining: 0,
      payoutStatus: 'Paid to Bank',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(sixDaysAgoIso),
      createdAtIso: sixDaysAgoIso,
    },

    // 6. SPA CENTER + HOME (20% EATS, 80% SPA)
    {
      id: 'SPA-8820',
      serviceId: 'spa',
      customerName: 'Sara Al Mansoor',
      partnerId: 'prov-spa-1',
      partnerName: 'Royal Rose SPA Center',
      summary: 'Moroccan Bath + 60m Aromatherapy Suite',
      amount: 450,
      paymentMethod: 'Card',
      collectedPaymentType: 'CARD',
      paymentClearStatus: 'Clear',
      advancePaidAmount: 450,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 20,
      eatsCommissionAmount: 90,
      partnerEarningAmount: 360,
      netPartnerCreditedAmount: 360,
      flowStageIndex: 5,
      flowStageLabel: 'Completed',
      bookingStatus: 'completed',
      deliveredAt: yesterdayIso.slice(0, 10),
      payoutStatus: 'Scheduled Weekly Bank',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(yesterdayIso),
      createdAtIso: yesterdayIso,
    },
    {
      id: 'SPA-8825',
      serviceId: 'spa',
      customerName: 'Amna Khalid',
      customerPhoto: '/src/assets/images/laila_customer_1795793268696.jpg',
      customerAddress: 'Marina Residence Tower B, Apt 902',
      partnerId: 'prov-spa-1',
      partnerName: 'Royal Rose SPA Center',
      therapistName: 'Amina Al-Mansoor',
      therapistGender: 'Female',
      therapistRole: 'Senior Holistic & Facial Therapist',
      therapistPhoto: '/src/assets/images/amina_therapist_1795793267228.jpg',
      scheduledDate: 'Today',
      scheduledTime: '04:00 PM',
      baseDurationMinutes: 60,
      summary: 'HydraFacial Glow + Home Massage (60 mins)',
      amount: 350,
      paymentMethod: 'Apple Pay',
      collectedPaymentType: 'CARD',
      paymentClearStatus: 'Pending',
      advancePaidAmount: 350,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 20,
      eatsCommissionAmount: 70,
      partnerEarningAmount: 280,
      flowStageIndex: 1,
      flowStageLabel: 'Partner Assigned',
      bookingStatus: 'accepted',
      payoutStatus: 'Pending Escrow',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(todayIso3),
      createdAtIso: todayIso3,
    },
    {
      id: 'SPA-8790',
      serviceId: 'spa',
      customerName: 'Laila Saeed',
      customerPhoto: '/src/assets/images/laila_customer_1795793268696.jpg',
      customerAddress: 'Downtown Boulevard Views, Suite 1408',
      partnerId: 'prov-spa-1',
      partnerName: 'Royal Rose SPA Center',
      therapistName: 'Amina Al-Mansoor',
      therapistGender: 'Female',
      therapistRole: 'Senior Holistic & Facial Therapist',
      therapistPhoto: '/src/assets/images/amina_therapist_1795793267228.jpg',
      scheduledDate: 'Today',
      scheduledTime: '06:00 PM',
      baseDurationMinutes: 90,
      summary: 'Royal Bridal Relaxation Package (90 mins)',
      amount: 600,
      paymentMethod: 'Wallet',
      collectedPaymentType: 'ONLINE',
      paymentClearStatus: 'Pending',
      advancePaidAmount: 600,
      remainingDueAmount: 0,
      platformCollectedByEats: true,
      collectionMode: 'online_to_eats',
      commissionPct: 20,
      eatsCommissionAmount: 120,
      partnerEarningAmount: 480,
      netPartnerCreditedAmount: 480,
      flowStageIndex: 1,
      flowStageLabel: 'Partner Assigned',
      bookingStatus: 'accepted',
      payoutStatus: 'Pending Escrow',
      countryCode: 'AE',
      createdAt: formatDisplayTimestamp(tenDaysAgoIso),
      createdAtIso: tenDaysAgoIso,
    },
  ];
}

const INITIAL_WITHDRAWALS: PartnerWithdrawalRequest[] = [
  {
    id: 'WD-DRV-201',
    serviceId: 'drive',
    partnerId: 'prov-drive-1',
    partnerName: 'Tariq Mansoor (Driver)',
    countryCode: 'AE',
    amount: 120,
    destinationType: 'Bank',
    providerName: 'Emirates NBD',
    accountDetail: 'AE12 0260 0012 3456 4820',
    status: 'Pending',
    createdAt: formatDisplayTimestamp(isoDaysAgo(0, 9, 5)),
  },
  {
    id: 'WD-HS-202',
    serviceId: 'homeservices',
    partnerId: 'prov-hs-1',
    partnerName: 'Imran Electrician & AC Tech',
    countryCode: 'AE',
    amount: 160,
    destinationType: 'Mobile Pay',
    providerName: 'e& money',
    accountDetail: '+971 50 311 4520',
    status: 'Pending',
    createdAt: formatDisplayTimestamp(isoDaysAgo(0, 11, 20)),
  },
];

export function isOrderPaymentReceived(ord: ServiceFinanceOrderRecord): boolean {
  if (!ord) return false;
  if (ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded') return false;
  return Boolean(
    ord.bookingStatus === 'completed' ||
      (ord.flowStageIndex ?? 0) >= 5 ||
      ord.paymentCollectedAtIso ||
      ord.payoutStatus === 'In Partner Wallet' ||
      ord.payoutStatus === 'Paid to Bank' ||
      ord.payoutStatus === 'Scheduled Weekly Bank' ||
      ord.payoutStatus === 'Cash Udhaar Recorded'
  );
}

function seedUdhaarAccountsFromOrders(
  orders: ServiceFinanceOrderRecord[]
): Record<string, PartnerUdhaarAccount> {
  const map: Record<string, PartnerUdhaarAccount> = {};
  const nowIso = new Date().toISOString();

  for (const ord of orders) {
    const key = buildPartnerUdhaarKey(ord.serviceId, ord.partnerId, ord.partnerName);
    if (!map[key]) {
      map[key] = {
        partnerKey: key,
        partnerId: ord.partnerId,
        partnerName: ord.partnerName,
        serviceId: ord.serviceId,
        udhaarBalance: 0,
        totalCommissionEarnedByEats: 0,
        totalUdhaarIncurred: 0,
        totalUdhaarRepaid: 0,
        totalPartnerNetEarned: 0,
        isBlocked: false,
        updatedAtIso: ord.createdAtIso || nowIso,
        entries: [],
      };
    }
    const acct = map[key];
    // Commission & earnings only count AFTER payment receipt / order completion
    if (!isOrderPaymentReceived(ord)) {
      continue;
    }
    const ordComm = roundMoney(ord.eatsCommissionAmount || 0);
    const ordNet = roundMoney(Math.max(0, (ord.amount || 0) - ordComm));
    acct.totalCommissionEarnedByEats = roundMoney(
      acct.totalCommissionEarnedByEats + ordComm
    );
    acct.totalPartnerNetEarned = roundMoney(
      acct.totalPartnerNetEarned + ordNet
    );

    if (
      !ord.companyCommissionPaid &&
      ((isCashPaymentMethod(ord.paymentMethod) &&
        (ord.payoutStatus === 'Cash Udhaar Recorded' ||
          (typeof ord.udhaarAddedAmount === 'number' && ord.udhaarAddedAmount > 0))) ||
        (ord.payoutStatus === 'Cash Udhaar Recorded' && ord.eatsCommissionAmount > 0))
    ) {
      const debt = roundMoney(ord.udhaarAddedAmount ?? ord.eatsCommissionAmount);
      if (debt > 0) {
        acct.udhaarBalance = roundMoney(acct.udhaarBalance + debt);
        acct.totalUdhaarIncurred = roundMoney(acct.totalUdhaarIncurred + debt);
        acct.entries.push({
          id: `UDH-SEED-${ord.id}`,
          type: 'cash_commission_debit',
          orderId: ord.id,
          amount: debt,
          paymentMethod: ord.paymentMethod,
          note: `Cash/COD #${ord.id}: EATS ${ord.commissionPct}% commission added to Udhaar`,
          createdAt: ord.createdAt,
          createdAtIso: ord.createdAtIso || nowIso,
        });
      }
    }
    acct.isBlocked = acct.udhaarBalance > UDHAAR_BLOCK_THRESHOLD;
  }

  return map;
}

function parseOrderIso(ord: ServiceFinanceOrderRecord): string {
  if (ord.createdAtIso) {
    const t = Date.parse(ord.createdAtIso);
    if (!Number.isNaN(t)) return ord.createdAtIso;
  }
  if (ord.deliveredAt) {
    const t = Date.parse(ord.deliveredAt);
    if (!Number.isNaN(t)) return new Date(t).toISOString();
  }
  const t = Date.parse(ord.createdAt);
  if (!Number.isNaN(t)) return new Date(t).toISOString();
  return new Date().toISOString();
}

let cachedFinanceRaw: string | null = null;
let cachedFinanceState: ServiceFinanceState | null = null;
let financeBatchDepth = 0;
let financeBatchDirty = false;

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (!ev.key || ev.key === FINANCE_STORAGE_KEY) {
      cachedFinanceRaw = null;
      cachedFinanceState = null;
    }
  });
}

function safeReadFinance(): ServiceFinanceState {
  try {
    if (financeBatchDepth > 0 && cachedFinanceState) {
      return cachedFinanceState;
    }
    const raw = window.localStorage.getItem(FINANCE_STORAGE_KEY);
    if (!raw) {
      const initialOrders = createInitialOrders();
      const initState: ServiceFinanceState = {
        schemaVersion: CURRENT_FINANCE_SCHEMA_VERSION,
        rules: DEFAULT_SERVICE_RULES,
        commissionConfigs: { ...DEFAULT_COMMISSION_SETTINGS },
        orders: initialOrders,
        withdrawals: INITIAL_WITHDRAWALS,
        udhaarAccounts: seedUdhaarAccountsFromOrders(initialOrders),
      };
      cachedFinanceRaw = null;
      cachedFinanceState = initState;
      return initState;
    }
    if (cachedFinanceState && cachedFinanceRaw === raw) {
      return cachedFinanceState;
    }

    const parsed = JSON.parse(raw) as Partial<ServiceFinanceState>;
    const needsV2Migration = (parsed.schemaVersion ?? 1) < CURRENT_FINANCE_SCHEMA_VERSION;
    const mergedRules = { ...DEFAULT_SERVICE_RULES } as Record<AppServiceId, ServiceRuleConfig>;

    for (const id of ALL_SERVICE_IDS) {
      if (parsed.rules && parsed.rules[id]) {
        const storedRule = parsed.rules[id];
        const base = DEFAULT_SERVICE_RULES[id];

        // Non-destructive v2 migration for Home Service ONLY if user hadn't customized away from legacy v1 defaults
        if (
          id === 'homeservices' &&
          needsV2Migration &&
          storedRule.platformCommissionPct === 20 &&
          storedRule.advancePct === 50 &&
          (storedRule.holdDays ?? 0) === 0
        ) {
          mergedRules[id] = {
            ...base,
            payoutRuleType: 'on_completion_wallet',
            payoutScheduleLabel: 'After Work Completion → Worker Wallet',
            codAllowed: storedRule.codAllowed ?? true,
          };
          continue;
        }

        const pct =
          typeof storedRule.platformCommissionPct === 'number'
            ? Math.min(95, Math.max(0, storedRule.platformCommissionPct))
            : base.platformCommissionPct;

        const storedVatPct =
          typeof storedRule.vatPct === 'number' && Number.isFinite(storedRule.vatPct)
            ? Math.min(100, Math.max(0, roundMoney(storedRule.vatPct)))
            : base.vatPct ?? 5;

        const enableSpaCashMigration =
          id === 'spa' && (parsed.schemaVersion ?? 1) < 4;

        const baseAllowedMethods: PaymentMethodOption[] =
          Array.isArray(storedRule.allowedMethods) && storedRule.allowedMethods.length > 0
            ? storedRule.allowedMethods.includes('Global Bank')
              ? storedRule.allowedMethods
              : [...storedRule.allowedMethods, 'Global Bank']
            : base.allowedMethods;

        const finalAllowedMethods: PaymentMethodOption[] =
          enableSpaCashMigration && !baseAllowedMethods.includes('Cash')
            ? [...baseAllowedMethods, 'Cash']
            : baseAllowedMethods;

        const unifiedFlowMigration = (parsed.schemaVersion ?? 1) < 6;

        mergedRules[id] = {
          ...base,
          ...storedRule,
          ...(enableSpaCashMigration
            ? {
                codAllowed: true,
                paymentRuleDescription: base.paymentRuleDescription,
                escrowCollectionNote: base.escrowCollectionNote,
              }
            : {}),
          flowSteps:
            id === 'spa'
              ? [...SPA_LIVE_TRACKING_STEPS]
              : id === 'homeservices'
                ? [...HOME_SERVICE_LIVE_TRACKING_STEPS]
                : unifiedFlowMigration
                  ? [...UNIFIED_LIVE_TRACKING_STEPS]
                  : Array.isArray(storedRule.flowSteps) && storedRule.flowSteps.length === 6
                    ? storedRule.flowSteps
                    : [...UNIFIED_LIVE_TRACKING_STEPS],
          platformCommissionPct: pct,
          partnerSharePct: roundMoney(100 - pct),
          vatPct: storedVatPct,
          holdDays: typeof storedRule.holdDays === 'number' ? storedRule.holdDays : base.holdDays,
          advancePct: typeof storedRule.advancePct === 'number' ? storedRule.advancePct : base.advancePct,
          remainingPct:
            typeof storedRule.advancePct === 'number'
              ? roundMoney(100 - Math.min(100, Math.max(0, storedRule.advancePct)))
              : base.remainingPct,
          allowedMethods: finalAllowedMethods,
        };
      }
    }

    const needV6OrderStepMigration = (parsed.schemaVersion ?? 1) < 6;
    const existingOrders =
      Array.isArray(parsed.orders) && parsed.orders.length > 0
        ? parsed.orders
            .filter((ord) => {
              const pid = String(ord.partnerId || '').trim().toLowerCase();
              const provId = String(ord.providerId || '').trim().toLowerCase();
              return pid !== 'ahmed123456789' && provId !== 'ahmed123456789';
            })
            .map((ord) => {
            const ordSvc = ord.rawServiceId || ord.serviceId;
            const ordIsSpa = isSpaServiceId(ordSvc);
            const isSpaDemo = ord.id === 'SPA-8790' || ord.id === 'SPA-8820';
            const isAlreadyCompleted =
              ord.bookingStatus === 'completed' ||
              ord.payoutStatus === 'Paid to Bank' ||
              ord.payoutStatus === 'In Partner Wallet' ||
              ord.payoutStatus === 'Scheduled Weekly Bank' ||
              ord.payoutStatus === 'Cash Udhaar Recorded' ||
              Boolean(ord.deliveredAt) ||
              (needV6OrderStepMigration &&
                ((ord.serviceId === 'drive' && ord.flowStageIndex >= 4) ||
                  (ord.serviceId === 'marketplace' && ord.flowStageIndex >= 3) ||
                  (ord.serviceId !== 'drive' &&
                    ord.serviceId !== 'marketplace' &&
                    ord.flowStageIndex >= 3)));
            let normalizedStageIdx =
              ord.bookingStatus === 'cancelled'
                ? ord.flowStageIndex
                : isAlreadyCompleted
                  ? 5
                  : needV6OrderStepMigration && ord.flowStageIndex >= 2
                    ? Math.min(4, Math.max(2, ord.flowStageIndex))
                    : Math.min(5, Math.max(0, ord.flowStageIndex ?? 0));
            if (
              ordIsSpa &&
              !isAlreadyCompleted &&
              ord.bookingStatus !== 'cancelled' &&
              ord.serviceStartedAtIso &&
              normalizedStageIdx < 4
            ) {
              if (/in\s*session|service\s*started/i.test(String(ord.flowStageLabel || ''))) {
                normalizedStageIdx = 4;
              }
            }
            const normalizedStageLabel =
              ord.bookingStatus === 'cancelled'
                ? 'Cancelled'
                : getLiveTrackingStepLabel(ordSvc, normalizedStageIdx, ord.flowStageLabel);
            const inferredCollectedType: CollectedPaymentType =
              ord.collectedPaymentType ||
              (isCashPaymentMethod(ord.paymentMethod)
                ? 'CASH'
                : /card|apple pay/i.test(ord.paymentMethod || '')
                  ? 'CARD'
                  : 'ONLINE');
            const inferredClearStatus: PaymentClearStatus =
              ord.paymentClearStatus ||
              (ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded'
                ? 'Refunded'
                : ord.payoutStatus === '3-Day Return Hold' || ord.payoutStatus === 'Hold Pending Release'
                  ? 'On Hold'
                  : ord.payoutStatus === 'Paid to Bank' ||
                      ord.payoutStatus === 'In Partner Wallet' ||
                      ord.payoutStatus === 'Scheduled Weekly Bank'
                    ? 'Clear'
                    : inferredCollectedType === 'CASH' && isAlreadyCompleted
                      ? 'Pending Cash Settlement'
                      : !isCashPaymentMethod(ord.paymentMethod) && isAlreadyCompleted
                        ? 'Clear'
                        : 'Pending');

            return {
              ...ord,
              flowStageIndex: normalizedStageIdx,
              flowStageLabel: normalizedStageLabel,
              ...(ordIsSpa && normalizedStageIdx < 4 && !isAlreadyCompleted
                ? { serviceStartedAtIso: undefined }
                : {}),
              collectedPaymentType: inferredCollectedType,
              paymentClearStatus: inferredClearStatus,
              createdAtIso: parseOrderIso(ord),
              collectionMode:
                ord.collectionMode ??
                (isCashPaymentMethod(ord.paymentMethod) ? 'cash_in_hand' : 'online_to_eats'),
              platformCollectedByEats:
                typeof ord.platformCollectedByEats === 'boolean'
                  ? ord.platformCollectedByEats
                  : !isCashPaymentMethod(ord.paymentMethod),
              ...(isSpaDemo
                ? {
                    customerPhoto:
                      ord.customerPhoto || '/src/assets/images/laila_customer_1795793268696.jpg',
                    customerAddress:
                      ord.customerAddress || 'Downtown Boulevard Views, Suite 1408',
                    therapistName: ord.therapistName || 'Amina Al-Mansoor',
                    therapistGender: ord.therapistGender || 'Female',
                    therapistRole:
                      ord.therapistRole || 'Senior Holistic & Facial Therapist',
                    therapistPhoto:
                      ord.therapistPhoto || '/src/assets/images/amina_therapist_1795793267228.jpg',
                    scheduledDate: ord.scheduledDate || 'Today',
                    scheduledTime: ord.scheduledTime || '06:00 PM',
                    baseDurationMinutes:
                      ord.baseDurationMinutes || (ord.id === 'SPA-8790' ? 90 : 60),
                  }
                : {}),
            };
          })
        : createInitialOrders();

    const udhaarAccounts =
      parsed.udhaarAccounts && Object.keys(parsed.udhaarAccounts).length > 0
        ? parsed.udhaarAccounts
        : seedUdhaarAccountsFromOrders(existingOrders);

    const companyCommissionSettlements =
      parsed.companyCommissionSettlements && typeof parsed.companyCommissionSettlements === 'object'
        ? parsed.companyCommissionSettlements
        : {};

    const hydratedOrders = existingOrders.map((ord) => {
      const rec = companyCommissionSettlements[ord.id];
      if (rec?.paid && !ord.companyCommissionPaid) {
        return {
          ...ord,
          companyCommissionPaid: true,
          ...(rec.paidAt ? { companyCommissionPaidAt: rec.paidAt } : {}),
          ...(rec.paidBy ? { companyCommissionPaidBy: rec.paidBy } : {}),
        };
      }
      return ord;
    });

    const mergedCommissionConfigs = { ...DEFAULT_COMMISSION_SETTINGS } as Record<
      CommissionServiceKey,
      ServiceCommissionSetting
    >;
    for (const key of ALL_COMMISSION_SERVICE_KEYS) {
      const baseCfg = DEFAULT_COMMISSION_SETTINGS[key];
      const storedCfg = parsed.commissionConfigs?.[key];
      const linkedRule = mergedRules[mapCommissionKeyToAppServiceId(key)];
      if (storedCfg) {
        mergedCommissionConfigs[key] = {
          serviceKey: key,
          serviceName: baseCfg.serviceName,
          commissionType: storedCfg.commissionType === 'fixed' ? 'fixed' : 'percentage',
          commissionValue: Math.max(0, roundMoney(Number(storedCfg.commissionValue ?? baseCfg.commissionValue))),
          minCommission: Math.max(0, roundMoney(Number(storedCfg.minCommission ?? 0))),
          active: typeof storedCfg.active === 'boolean' ? storedCfg.active : true,
          updatedAtIso: storedCfg.updatedAtIso,
        };
      } else if (linkedRule) {
        mergedCommissionConfigs[key] = {
          serviceKey: key,
          serviceName: baseCfg.serviceName,
          commissionType: linkedRule.commissionType === 'fixed' ? 'fixed' : 'percentage',
          commissionValue: Math.max(
            0,
            roundMoney(Number(linkedRule.commissionValue ?? linkedRule.platformCommissionPct ?? baseCfg.commissionValue))
          ),
          minCommission: Math.max(0, roundMoney(Number(linkedRule.minCommission ?? 0))),
          active: typeof linkedRule.commissionActive === 'boolean' ? linkedRule.commissionActive : true,
        };
      }
    }

    const nextState: ServiceFinanceState = {
      schemaVersion: CURRENT_FINANCE_SCHEMA_VERSION,
      rules: mergedRules,
      commissionConfigs: mergedCommissionConfigs,
      orders: hydratedOrders,
      withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : INITIAL_WITHDRAWALS,
      udhaarAccounts,
      companyCommissionSettlements,
    };

    if (needsV2Migration) {
      try {
        const migratedJson = JSON.stringify(nextState);
        cachedFinanceRaw = migratedJson;
        cachedFinanceState = nextState;
        window.localStorage.setItem(FINANCE_STORAGE_KEY, migratedJson);
      } catch {
        // ignore write errors during read migration
      }
    } else {
      cachedFinanceRaw = raw;
      cachedFinanceState = nextState;
    }

    return nextState;
  } catch {
    const initialOrders = createInitialOrders();
    return {
      schemaVersion: CURRENT_FINANCE_SCHEMA_VERSION,
      rules: DEFAULT_SERVICE_RULES,
      commissionConfigs: { ...DEFAULT_COMMISSION_SETTINGS },
      orders: initialOrders,
      withdrawals: INITIAL_WITHDRAWALS,
      udhaarAccounts: seedUdhaarAccountsFromOrders(initialOrders),
    };
  }
}

function safeWriteFinance(next: ServiceFinanceState): void {
  const versioned: ServiceFinanceState = {
    ...next,
    schemaVersion: CURRENT_FINANCE_SCHEMA_VERSION,
  };
  cachedFinanceState = versioned;
  if (financeBatchDepth > 0) {
    financeBatchDirty = true;
    return;
  }
  try {
    const json = JSON.stringify(versioned);
    cachedFinanceRaw = json;
    window.localStorage.setItem(FINANCE_STORAGE_KEY, json);
  } catch {
    cachedFinanceRaw = null;
  }
  window.dispatchEvent(new CustomEvent(FINANCE_UPDATE_EVENT));
}

export function runBatchedFinanceSync(fn: () => void): void {
  financeBatchDepth += 1;
  try {
    fn();
  } finally {
    financeBatchDepth = Math.max(0, financeBatchDepth - 1);
    if (financeBatchDepth === 0 && financeBatchDirty && cachedFinanceState) {
      financeBatchDirty = false;
      try {
        const json = JSON.stringify(cachedFinanceState);
        cachedFinanceRaw = json;
        window.localStorage.setItem(FINANCE_STORAGE_KEY, json);
      } catch {
        cachedFinanceRaw = null;
      }
      window.dispatchEvent(new CustomEvent(FINANCE_UPDATE_EVENT));
    }
  }
}

export function getServiceFinanceState(): ServiceFinanceState {
  return safeReadFinance();
}

export function getServiceRule(serviceId: string): ServiceRuleConfig {
  const state = getServiceFinanceState();
  if ((serviceId as AppServiceId) in state.rules) {
    return state.rules[serviceId as AppServiceId];
  }
  const managed = getManagedServices().find((s) => s.id === serviceId);
  if (managed) {
    const template = state.rules.eats;
    const pct = Math.min(95, Math.max(0, roundMoney(managed.commissionPct)));
    return {
      ...template,
      serviceId: serviceId as AppServiceId,
      serviceTitle: managed.title,
      partnerRoleLabel: `${managed.title} Partner`,
      platformCommissionPct: pct,
      partnerSharePct: roundMoney(100 - pct),
    };
  }
  return state.rules.eats;
}

export function updateServiceFinanceState(
  updater: (prev: ServiceFinanceState) => ServiceFinanceState
): ServiceFinanceState {
  const prev = safeReadFinance();
  const next = updater(prev);
  safeWriteFinance(next);
  return next;
}

export function updateServiceRuleConfig(
  serviceId: AppServiceId | string,
  patch: Partial<ServiceRuleConfig>
): ServiceFinanceState {
  return updateServiceFinanceState((prev) => {
    const current = prev.rules[serviceId as AppServiceId] ?? getServiceRule(serviceId);
    const nextPct =
      typeof patch.platformCommissionPct === 'number'
        ? Math.min(95, Math.max(0, roundMoney(patch.platformCommissionPct)))
        : current.platformCommissionPct;
    const nextAdv =
      typeof patch.advancePct === 'number'
        ? Math.min(100, Math.max(0, roundMoney(patch.advancePct)))
        : current.advancePct;
    const nextAllowedMethods = patch.allowedMethods ?? current.allowedMethods;
    const nextCodAllowed =
      typeof patch.codAllowed === 'boolean' ? patch.codAllowed : current.codAllowed;
    const nextTiming: PaymentTimingRule =
      patch.paymentTimingRule ??
      (serviceId === 'homeservices' || serviceId === 'spa'
        ? nextAdv < 100
          ? 'split_50_advance_50_completion'
          : 'advance_100_online'
        : current.paymentTimingRule);

    const nextVatPct =
      typeof patch.vatPct === 'number' && Number.isFinite(patch.vatPct)
        ? Math.min(100, Math.max(0, roundMoney(patch.vatPct)))
        : typeof current.vatPct === 'number' && Number.isFinite(current.vatPct)
          ? Math.min(100, Math.max(0, roundMoney(current.vatPct)))
          : 5;

    const updatedRule: ServiceRuleConfig = {
      ...current,
      ...patch,
      serviceId: serviceId as AppServiceId,
      platformCommissionPct: nextPct,
      partnerSharePct: roundMoney(100 - nextPct),
      vatPct: nextVatPct,
      advancePct: nextAdv,
      remainingPct: roundMoney(100 - nextAdv),
      paymentTimingRule: nextTiming,
      codAllowed: nextCodAllowed,
      allowedMethods: nextCodAllowed
        ? nextAllowedMethods
        : nextAllowedMethods.filter((m) => m !== 'COD' && m !== 'Cash'),
    };

    const managed = getManagedServices().find((s) => s.id === serviceId);
    if (managed && managed.commissionPct !== nextPct) {
      saveManagedService(serviceId, { commissionPct: nextPct });
    }

    const mappedCommKey = normalizeCommissionServiceKey(serviceId);
    const prevCommissionConfigs = prev.commissionConfigs || { ...DEFAULT_COMMISSION_SETTINGS };
    const existingCfg = prevCommissionConfigs[mappedCommKey] || DEFAULT_COMMISSION_SETTINGS[mappedCommKey];
    const syncedCfg: ServiceCommissionSetting = {
      ...existingCfg,
      commissionType: patch.commissionType ?? existingCfg.commissionType,
      commissionValue:
        typeof patch.commissionValue === 'number'
          ? Math.max(0, roundMoney(patch.commissionValue))
          : typeof patch.platformCommissionPct === 'number'
            ? nextPct
            : existingCfg.commissionValue,
      minCommission:
        typeof patch.minCommission === 'number'
          ? Math.max(0, roundMoney(patch.minCommission))
          : existingCfg.minCommission,
      active:
        typeof patch.commissionActive === 'boolean'
          ? patch.commissionActive
          : existingCfg.active,
    };

    return {
      ...prev,
      rules: {
        ...prev.rules,
        [serviceId]: updatedRule,
      },
      commissionConfigs: {
        ...prevCommissionConfigs,
        [mappedCommKey]: syncedCfg,
      },
    };
  });
}

export function getAllCommissionSettings(
  stateOverride?: ServiceFinanceState
): ServiceCommissionSetting[] {
  const state = stateOverride ?? getServiceFinanceState();
  const configs = state.commissionConfigs || DEFAULT_COMMISSION_SETTINGS;
  return ALL_COMMISSION_SERVICE_KEYS.map((key) => configs[key] || DEFAULT_COMMISSION_SETTINGS[key]);
}

export function getCommissionSettingForService(
  serviceIdRaw?: string | null,
  stateOverride?: ServiceFinanceState
): ServiceCommissionSetting {
  const key = normalizeCommissionServiceKey(serviceIdRaw);
  const state = stateOverride ?? getServiceFinanceState();
  return state.commissionConfigs?.[key] || DEFAULT_COMMISSION_SETTINGS[key];
}

export function calculateConfiguredCommissionSplit(
  serviceIdRaw: string | undefined | null,
  amount: number,
  overridePct?: number,
  stateOverride?: ServiceFinanceState
) {
  const setting = getCommissionSettingForService(serviceIdRaw, stateOverride);
  // If Admin explicitly saved a custom setting in Commission Settings, prefer it unless overridePct was explicitly passed and admin never customized
  const useOverride =
    typeof overridePct === 'number' &&
    Number.isFinite(overridePct) &&
    !setting.updatedAtIso;
  return calculateCommissionSplitFromSetting(
    amount,
    setting,
    useOverride ? overridePct : undefined
  );
}

export function updateCommissionSettingForService(
  serviceKey: CommissionServiceKey,
  patch: Partial<Omit<ServiceCommissionSetting, 'serviceKey' | 'serviceName'>>
): ServiceFinanceState {
  const nowIso = new Date().toISOString();
  const nextState = updateServiceFinanceState((prev) => {
    const prevConfigs = prev.commissionConfigs || { ...DEFAULT_COMMISSION_SETTINGS };
    const current = prevConfigs[serviceKey] || DEFAULT_COMMISSION_SETTINGS[serviceKey];
    const nextType: CommissionTypeOption =
      patch.commissionType === 'fixed'
        ? 'fixed'
        : patch.commissionType === 'percentage'
          ? 'percentage'
          : current.commissionType;
    const rawVal =
      typeof patch.commissionValue === 'number' && Number.isFinite(patch.commissionValue)
        ? Math.max(0, roundMoney(patch.commissionValue))
        : current.commissionValue;
    const nextValue = nextType === 'percentage' ? Math.min(95, rawVal) : rawVal;
    const nextMin =
      typeof patch.minCommission === 'number' && Number.isFinite(patch.minCommission)
        ? Math.max(0, roundMoney(patch.minCommission))
        : current.minCommission;
    const nextActive =
      typeof patch.active === 'boolean' ? patch.active : current.active;

    const nextVat =
      typeof patch.vatPct === 'number' && Number.isFinite(patch.vatPct)
        ? Math.min(100, Math.max(0, roundMoney(patch.vatPct)))
        : current.vatPct;

    const updatedSetting: ServiceCommissionSetting = {
      ...current,
      serviceKey,
      serviceName: DEFAULT_COMMISSION_SETTINGS[serviceKey].serviceName,
      commissionType: nextType,
      commissionValue: nextValue,
      minCommission: nextMin,
      ...(typeof nextVat === 'number' ? { vatPct: nextVat } : {}),
      active: nextActive,
      updatedAtIso: nowIso,
    };

    const isNonAppService = serviceKey === 'taxi' || serviceKey === 'delivery';
    const appServiceId = mapCommissionKeyToAppServiceId(serviceKey);
    const currentRule = prev.rules[appServiceId] ?? DEFAULT_SERVICE_RULES[appServiceId];
    const nextRulePct =
      !nextActive
        ? 0
        : nextType === 'percentage'
          ? nextValue
          : currentRule.platformCommissionPct;

    const managed = getManagedServices().find(
      (s) => s.id === serviceKey || (!isNonAppService && s.id === appServiceId)
    );
    if (managed) {
      saveManagedService(managed.id, { commissionPct: nextRulePct });
    }

    if (isNonAppService) {
      return {
        ...prev,
        commissionConfigs: {
          ...prevConfigs,
          [serviceKey]: updatedSetting,
        },
      };
    }

    const updatedRule: ServiceRuleConfig = {
      ...currentRule,
      commissionType: nextType,
      commissionValue: nextValue,
      minCommission: nextMin,
      commissionActive: nextActive,
      platformCommissionPct: nextRulePct,
      partnerSharePct: roundMoney(100 - nextRulePct),
      ...(typeof nextVat === 'number' ? { vatPct: nextVat } : {}),
    };

    return {
      ...prev,
      commissionConfigs: {
        ...prevConfigs,
        [serviceKey]: updatedSetting,
      },
      rules: {
        ...prev.rules,
        [appServiceId]: updatedRule,
      },
    };
  });

  if (serviceKey === 'taxi' && typeof window !== 'undefined') {
    const taxiCfg = nextState.commissionConfigs?.taxi;
    if (taxiCfg && taxiCfg.commissionType === 'percentage') {
      void fetch('/api/admin/commission', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commissionPct: taxiCfg.active ? taxiCfg.commissionValue : 0 }),
      }).catch(() => {
        // ignore offline backend sync
      });
    }
  }

  return nextState;
}

export function sanitizeVatPct(value: unknown, fallback = 5): number {
  if (value === '' || value === null || value === undefined) return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(100, Math.max(0, roundMoney(parsed)));
}

export function getServiceVatPct(serviceId: AppServiceId | string): number {
  const rule = getServiceRule(serviceId);
  return sanitizeVatPct(rule?.vatPct, 5);
}

export function setAllServicesVatPct(vatPct: number): ServiceFinanceState {
  const safeVat = sanitizeVatPct(vatPct, 0);
  return updateServiceFinanceState((prev) => {
    const nextRules = { ...prev.rules };
    for (const id of ALL_SERVICE_IDS) {
      const current = nextRules[id] ?? DEFAULT_SERVICE_RULES[id];
      nextRules[id] = {
        ...current,
        vatPct: safeVat,
      };
    }
    const prevConfigs = prev.commissionConfigs || { ...DEFAULT_COMMISSION_SETTINGS };
    const nextConfigs = { ...prevConfigs };
    for (const key of ALL_COMMISSION_SERVICE_KEYS) {
      const currCfg = nextConfigs[key] || DEFAULT_COMMISSION_SETTINGS[key];
      nextConfigs[key] = {
        ...currCfg,
        vatPct: safeVat,
      };
    }
    return {
      ...prev,
      rules: nextRules,
      commissionConfigs: nextConfigs,
    };
  });
}

function ensureUdhaarAccount(
  accounts: Record<string, PartnerUdhaarAccount>,
  serviceId: AppServiceId,
  partnerId: string,
  partnerName: string
): PartnerUdhaarAccount {
  const key = buildPartnerUdhaarKey(serviceId, partnerId, partnerName);
  if (accounts[key]) return accounts[key];

  // Fallback check if another record exists with same partnerName on same service
  const existingByName = Object.values(accounts).find(
    (a) =>
      a.serviceId === serviceId &&
      partnerName &&
      a.partnerName.trim().toLowerCase() === partnerName.trim().toLowerCase()
  );
  if (existingByName) return existingByName;

  return {
    partnerKey: key,
    partnerId: partnerId || `partner-${serviceId}`,
    partnerName: partnerName || 'Partner',
    serviceId,
    udhaarBalance: 0,
    totalCommissionEarnedByEats: 0,
    totalUdhaarIncurred: 0,
    totalUdhaarRepaid: 0,
    totalPartnerNetEarned: 0,
    isBlocked: false,
    updatedAtIso: new Date().toISOString(),
    entries: [],
  };
}

export function findPartnerUdhaarAccount(
  state: ServiceFinanceState,
  params: {
    serviceId: AppServiceId;
    partnerId?: string;
    partnerName?: string;
  }
): PartnerUdhaarAccount | null {
  const accounts = state.udhaarAccounts || {};
  const exactKey = buildPartnerUdhaarKey(
    params.serviceId,
    params.partnerId,
    params.partnerName
  );
  if (accounts[exactKey]) return accounts[exactKey];

  const cleanId = (params.partnerId || '').trim().toLowerCase();
  const cleanName = (params.partnerName || '').trim().toLowerCase();

  const match = Object.values(accounts).find((a) => {
    if (a.serviceId !== params.serviceId) return false;
    if (cleanId && a.partnerId.trim().toLowerCase() === cleanId) return true;
    if (cleanName && a.partnerName.trim().toLowerCase() === cleanName) return true;
    if (
      cleanName &&
      (a.partnerName.toLowerCase().includes(cleanName) ||
        cleanName.includes(a.partnerName.toLowerCase()))
    ) {
      return true;
    }
    return false;
  });

  if (match) return match;

  // If partnerId/name isn't explicitly passed (e.g. generic PartnerWalletModal), return aggregate for service
  const serviceAccounts = Object.values(accounts).filter((a) => a.serviceId === params.serviceId);
  if (serviceAccounts.length === 0) return null;
  if (!cleanId && !cleanName) {
    const totalDebt = roundMoney(serviceAccounts.reduce((s, a) => s + a.udhaarBalance, 0));
    return {
      ...serviceAccounts[0],
      udhaarBalance: totalDebt,
      totalCommissionEarnedByEats: roundMoney(
        serviceAccounts.reduce((s, a) => s + a.totalCommissionEarnedByEats, 0)
      ),
      totalUdhaarIncurred: roundMoney(
        serviceAccounts.reduce((s, a) => s + a.totalUdhaarIncurred, 0)
      ),
      totalUdhaarRepaid: roundMoney(
        serviceAccounts.reduce((s, a) => s + a.totalUdhaarRepaid, 0)
      ),
      totalPartnerNetEarned: roundMoney(
        serviceAccounts.reduce((s, a) => s + a.totalPartnerNetEarned, 0)
      ),
      isBlocked: totalDebt > UDHAAR_BLOCK_THRESHOLD,
      entries: serviceAccounts.flatMap((a) => a.entries),
    };
  }
  return null;
}

export function getPartnerUdhaarStatus(
  state: ServiceFinanceState,
  params: {
    serviceId: AppServiceId;
    partnerId?: string;
    partnerName?: string;
  }
) {
  const acct = findPartnerUdhaarAccount(state, params);
  const udhaarBalance = roundMoney(acct?.udhaarBalance ?? 0);
  const isBlocked = udhaarBalance > UDHAAR_BLOCK_THRESHOLD;
  return {
    udhaarBalance,
    negativeWalletBalance: udhaarBalance > 0 ? -udhaarBalance : 0,
    isBlocked,
    threshold: UDHAAR_BLOCK_THRESHOLD,
    account: acct,
  };
}

export function checkCountryPartnerAvailability(params: {
  serviceId: string;
  countryCode?: string | null;
  orderCountry?: string | null;
  city?: string | null;
  address?: string | null;
  lat?: number;
  lng?: number;
  customerLat?: number;
  customerLng?: number;
  distanceKm?: number;
  preferredPartnerId?: string | null;
  preferredPartnerName?: string | null;
  specialtyHint?: string;
  vehicleType?: string;
}): {
  available: boolean;
  matched: boolean;
  partnerId: string;
  partnerName: string;
  partnerCity?: string;
  vehicleType?: string;
  plateNumber?: string;
  countryCode: string;
  orderCountry: string;
  nearestPartnerKm?: number;
  maxRadiusKm: number;
  message: string;
} {
  const session = typeof window !== 'undefined' ? getAuthSession() : null;
  const sessionCountry =
    session?.activeRole === 'customer' && session.customer
      ? session.customer.countryCode || session.customer.customerCountry
      : undefined;
  const orderCountryIso = inferCountryIso({
    countryCode: sessionCountry || params.countryCode || params.orderCountry,
    city: params.city,
    address: params.address,
    fallback: 'AE',
  });
  const maxRadiusKm = getServiceRadiusKm(params.serviceId);
  if (
    typeof params.distanceKm === 'number' &&
    Number.isFinite(params.distanceKm) &&
    params.distanceKm > maxRadiusKm
  ) {
    return {
      available: false,
      matched: false,
      partnerId: '',
      partnerName: '',
      countryCode: orderCountryIso,
      orderCountry: getCountryDisplayName(orderCountryIso),
      nearestPartnerKm: Math.round(params.distanceKm * 10) / 10,
      maxRadiusKm,
      message: `Distance (${params.distanceKm.toFixed(1)} KM) exceeds Admin's ${maxRadiusKm} KM limit for this service.`,
    };
  }
  const res = resolveAssignedPartner({
    serviceId: params.serviceId,
    preferredPartnerId: params.preferredPartnerId,
    preferredPartnerName: params.preferredPartnerName,
    countryCode: orderCountryIso,
    orderCountry: getCountryDisplayName(orderCountryIso),
    city: params.city || extractCityFromText(params.address, orderCountryIso),
    address: params.address,
    lat: params.lat ?? params.customerLat,
    lng: params.lng ?? params.customerLng,
    specialtyHint: params.specialtyHint,
    vehicleType: params.vehicleType,
  });
  return {
    available: res.matched,
    matched: res.matched,
    partnerId: res.partnerId,
    partnerName: res.partnerName,
    partnerCity: res.partnerCity,
    vehicleType: res.vehicleType,
    plateNumber: res.plateNumber,
    countryCode: res.countryCode || orderCountryIso,
    orderCountry: res.orderCountry || getCountryDisplayName(orderCountryIso),
    nearestPartnerKm: res.nearestPartnerKm ?? res.distanceKm,
    maxRadiusKm: res.maxRadiusKm ?? maxRadiusKm,
    message: res.matched ? '' : res.error || getNoPartnerAvailableMessage(orderCountryIso),
  };
}

export async function ensureCountryPartnerAvailabilityWithServer(params: {
  serviceId: string;
  countryCode?: string | null;
  orderCountry?: string | null;
  city?: string | null;
  address?: string | null;
  lat?: number;
  lng?: number;
  customerLat?: number;
  customerLng?: number;
  distanceKm?: number;
  preferredPartnerId?: string | null;
  preferredPartnerName?: string | null;
  specialtyHint?: string;
  vehicleType?: string;
}): Promise<ReturnType<typeof checkCountryPartnerAvailability>> {
  const localCheck = checkCountryPartnerAvailability(params);
  if (localCheck.matched) return localCheck;
  if (
    typeof params.distanceKm === 'number' &&
    Number.isFinite(params.distanceKm) &&
    params.distanceKm > localCheck.maxRadiusKm
  ) {
    return localCheck;
  }

  const orderCountryIso = localCheck.countryCode || 'AE';
  const serverRes = await checkServerPartnerAvailability({
    serviceId: params.serviceId,
    countryCode: orderCountryIso,
    city: params.city || extractCityFromText(params.address, orderCountryIso) || undefined,
    address: params.address || undefined,
    lat: params.lat ?? params.customerLat,
    lng: params.lng ?? params.customerLng,
    vehicleType: params.vehicleType,
    specialtyHint: params.specialtyHint,
    preferredPartnerId: params.preferredPartnerId || undefined,
  });

  if (serverRes.available && serverRes.partner?.id) {
    await hydratePartnerRegistrationsFromServer({ summary: true });
    return {
      available: true,
      matched: true,
      partnerId: serverRes.partner.id,
      partnerName: serverRes.partner.name || 'Service Partner',
      vehicleType: serverRes.partner.vehicleType,
      plateNumber: serverRes.partner.plateNumber,
      countryCode: orderCountryIso,
      orderCountry: getCountryDisplayName(orderCountryIso),
      maxRadiusKm: localCheck.maxRadiusKm,
      message: '',
    };
  }

  await hydratePartnerRegistrationsFromServer({ summary: true });
  const refreshedLocal = checkCountryPartnerAvailability(params);
  if (refreshedLocal.matched) return refreshedLocal;
  return localCheck;
}

export function recordServiceOrderToFinanceLedger(params: {
  id?: string;
  serviceId: AppServiceId;
  rawServiceId?: string;
  serviceName?: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  customerPhoto?: string;
  orderPhoto?: string;
  itemPhotos?: ServiceOrderItemPhoto[];
  partnerId?: string;
  partnerName?: string;
  providerId?: string;
  providerName?: string;
  sellerCustomerId?: string;
  category?: string;
  vehicleType?: string;
  vehicleLabel?: string;
  plateNumber?: string;
  summary: string;
  amount: number;
  paymentMethod: string;
  countryCode: string;
  orderCountry?: string;
  orderCity?: string;
  customerLat?: number;
  customerLng?: number;
  hasExplicitLocation?: boolean;
  date?: string;
  time?: string;
  therapistName?: string;
  therapistGender?: 'Female' | 'Male' | 'Shemale / Other';
  therapistRole?: string;
  therapistPhoto?: string;
  baseDurationMinutes?: number;
  commissionPctOverride?: number;
  acceptWindowSeconds?: number;
  deliveryOtp?: string;
  fulfillmentType?: 'delivery' | 'pickup';
  deliveryCharge?: number;
  distanceKm?: number;
  meta?: Record<string, unknown>;
  skipRemoteSync?: boolean;
}): ServiceFinanceOrderRecord {
  const session = typeof window !== 'undefined' ? getAuthSession() : null;
  const lockedCustomerCountry =
    session?.activeRole === 'customer' && session.customer
      ? session.customer.countryCode || session.customer.customerCountry
      : undefined;
  const orderCountryIso = inferCountryIso({
    countryCode: lockedCustomerCountry || params.countryCode || params.orderCountry,
    city: params.orderCity,
    address: params.customerAddress,
    fallback: 'AE',
  });
  const orderCountryName = getCountryDisplayName(orderCountryIso);
  const resolvedOrderCity =
    String(params.orderCity || '').trim() ||
    extractCityFromText(params.customerAddress, orderCountryIso);

  const rule = getServiceRule(params.rawServiceId || params.serviceId);
  const serviceKey = normalizeCommissionServiceKey(params.rawServiceId || params.serviceId);
  const commSetting = getCommissionSettingForService(serviceKey);
  const fallbackPct =
    typeof params.commissionPctOverride === 'number' && Number.isFinite(params.commissionPctOverride)
      ? Math.min(95, Math.max(0, params.commissionPctOverride))
      : params.serviceId === 'homeservices' && !commSetting.updatedAtIso
        ? getHomeServiceCommissionPct(params.summary.split('—')[0].trim())
        : undefined;
  const split = calculateConfiguredCommissionSplit(
    params.rawServiceId || params.serviceId,
    params.amount,
    fallbackPct
  );
  const cleanMethod = normalizePaymentMethod(params.paymentMethod);
  const isCash = isCashPaymentMethod(cleanMethod);

  // Online payments: 100% of advancePct (default 100%, or 50% if Admin sets 50%) is collected by EATS Main Wallet first
  const advancePaidAmount = isCash
    ? 0
    : roundMoney(split.totalAmount * ((rule.advancePct ?? 100) / 100));
  const remainingDueAmount = roundMoney(split.totalAmount - advancePaidAmount);

  let initialPayoutStatus: OrderPayoutStatus = 'Pending Escrow';
  if (params.serviceId === 'marketplace') {
    initialPayoutStatus = '3-Day Return Hold';
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const acceptWindowSec = Math.max(60, params.acceptWindowSeconds ?? 60);
  const acceptDeadlineIso = new Date(nowMs + acceptWindowSec * 1000).toISOString();
  const resolvedOtp =
    params.deliveryOtp ||
    (params.serviceId === 'eats' || params.serviceId === 'homeservices'
      ? String(Math.floor(1000 + Math.random() * 9000))
      : undefined);

  const isPlaceholderPartnerId = (pid?: string): boolean => {
    const clean = (pid || '').trim();
    if (!clean) return true;
    const lower = clean.toLowerCase();
    if (lower === 'ahmed123456789' || lower === 'open-dispatch') return true;
    if (/\s/.test(clean) || clean.includes('@') || /^\+?\d[\d\s\-()]{5,}$/.test(clean)) {
      return true;
    }
    return (
      lower.startsWith('partner-') ||
      lower.startsWith('prov-') ||
      lower.startsWith('no-partner-') ||
      lower.startsWith('sp-') ||
      lower.startsWith('u_drv_') ||
      lower === 'taxi-captain-1'
    );
  };

  const hasExplicitSeller = Boolean(params.sellerCustomerId?.trim());
  const requestedVehicleType =
    params.vehicleType ||
    (typeof params.meta?.vehicleType === 'string' ? params.meta.vehicleType : undefined);

  const preferredPidInput = params.providerId || params.partnerId;
  const resolvedPartner = resolveAssignedPartner({
    serviceId: params.rawServiceId || params.serviceId,
    preferredPartnerId:
      isPlaceholderPartnerId(preferredPidInput) || isPlaceholderPreferredPartnerId(preferredPidInput)
        ? undefined
        : preferredPidInput,
    preferredPartnerName: params.providerName || params.partnerName,
    countryCode: orderCountryIso,
    orderCountry: orderCountryName,
    city: resolvedOrderCity,
    address: params.customerAddress,
    lat: params.customerLat,
    lng: params.customerLng,
    specialtyHint: requestedVehicleType || params.category || params.summary,
    vehicleType: requestedVehicleType,
  });

  const finalPartnerId = hasExplicitSeller
    ? preferredPidInput?.trim() || params.sellerCustomerId?.trim() || resolvedPartner.partnerId
    : resolvedPartner.matched
      ? resolvedPartner.partnerId
      : preferredPidInput && !isPlaceholderPartnerId(preferredPidInput)
        ? preferredPidInput.trim()
        : '';
  const finalPartnerName = hasExplicitSeller
    ? params.providerName?.trim() || params.partnerName?.trim() || resolvedPartner.partnerName || 'Customer Seller'
    : resolvedPartner.matched
      ? resolvedPartner.partnerName
      : params.providerName || params.partnerName || `${rule.partnerRoleLabel} (${orderCountryName})`;

  const normalizedItemPhotos: ServiceOrderItemPhoto[] = Array.isArray(params.itemPhotos)
    ? params.itemPhotos
        .filter((item) => item && typeof item.photoUrl === 'string' && item.photoUrl.trim().length > 0)
        .map((item) => ({
          ...(item.name ? { name: item.name } : {}),
          photoUrl: item.photoUrl.trim(),
          ...(typeof item.qty === 'number' ? { qty: item.qty } : {}),
        }))
    : [];

  if (normalizedItemPhotos.length === 0 && params.meta) {
    const martOrderMeta = params.meta.martOrder as { items?: Array<{ name?: string; imageUrl?: string; qty?: number }> } | undefined;
    if (Array.isArray(martOrderMeta?.items)) {
      for (const it of martOrderMeta.items) {
        if (typeof it?.imageUrl === 'string' && it.imageUrl.trim()) {
          normalizedItemPhotos.push({ name: it.name, photoUrl: it.imageUrl.trim(), qty: it.qty });
        }
      }
    }
    const spaMeta = params.meta.spaBooking as { items?: Array<{ name?: string; imageUrl?: string; qty?: number }> } | undefined;
    if (normalizedItemPhotos.length === 0 && Array.isArray(spaMeta?.items)) {
      for (const it of spaMeta.items) {
        if (typeof it?.imageUrl === 'string' && it.imageUrl.trim()) {
          normalizedItemPhotos.push({ name: it.name, photoUrl: it.imageUrl.trim(), qty: it.qty });
        }
      }
    }
  }

  const metaFallbackOrderPhoto = (() => {
    const hb = params.meta?.homeBooking as { issuePhotoUrl?: string } | undefined;
    if (typeof hb?.issuePhotoUrl === 'string' && hb.issuePhotoUrl.trim()) return hb.issuePhotoUrl.trim();
    const tr = params.meta?.taxiRide as { taxiImageUrl?: string } | undefined;
    if (typeof tr?.taxiImageUrl === 'string' && tr.taxiImageUrl.trim()) return tr.taxiImageUrl.trim();
    const drv = params.meta?.driveOrder as { pickupPhoto?: string } | undefined;
    if (typeof drv?.pickupPhoto === 'string' && drv.pickupPhoto.trim()) return drv.pickupPhoto.trim();
    return normalizedItemPhotos[0]?.photoUrl;
  })();

  const resolvedOrderPhoto =
    typeof params.orderPhoto === 'string' && params.orderPhoto.trim()
      ? params.orderPhoto.trim()
      : metaFallbackOrderPhoto;

  const resolvedCustomerPhoto =
    typeof params.customerPhoto === 'string' && params.customerPhoto.trim()
      ? params.customerPhoto.trim()
      : (() => {
          const drv = params.meta?.driveOrder as { customerPhoto?: string } | undefined;
          if (typeof drv?.customerPhoto === 'string' && drv.customerPhoto.trim()) return drv.customerPhoto.trim();
          const hb = params.meta?.homeBooking as { customerPhoto?: string } | undefined;
          if (typeof hb?.customerPhoto === 'string' && hb.customerPhoto.trim()) return hb.customerPhoto.trim();
          return undefined;
        })();

  const spaMetaInfo = (params.meta?.spaBooking as
    | {
        specialistName?: string;
        specialistGender?: 'Female' | 'Male' | 'Shemale / Other';
        specialistRole?: string;
        specialistPhoto?: string;
        customerPhoto?: string;
        dateLabel?: string;
        timeSlot?: string;
        baseDurationMinutes?: number;
        items?: Array<{ duration?: string }>;
      }
    | undefined);

  const parsedDurationMins = (() => {
    if (typeof params.baseDurationMinutes === 'number' && params.baseDurationMinutes > 0) {
      return params.baseDurationMinutes;
    }
    if (typeof spaMetaInfo?.baseDurationMinutes === 'number' && spaMetaInfo.baseDurationMinutes > 0) {
      return spaMetaInfo.baseDurationMinutes;
    }
    const rawDur = spaMetaInfo?.items?.[0]?.duration || params.summary;
    const match = rawDur.match(/(\d+)\s*min/i);
    return match ? Math.max(15, Number(match[1])) : 60;
  })();

  const finalCustomerPhoto = resolvedCustomerPhoto || spaMetaInfo?.customerPhoto;
  const finalTherapistName = params.therapistName || spaMetaInfo?.specialistName;
  const finalTherapistGender = params.therapistGender || spaMetaInfo?.specialistGender;
  const finalTherapistRole = params.therapistRole || spaMetaInfo?.specialistRole;
  const finalTherapistPhoto = params.therapistPhoto || spaMetaInfo?.specialistPhoto;
  const finalScheduledDate = params.date || spaMetaInfo?.dateLabel;
  const finalScheduledTime = params.time || spaMetaInfo?.timeSlot;

  const activeAuthSess = typeof window !== 'undefined' ? getAuthSession() : null;
  const resolvedCustomerPhone =
    (params.customerPhone && params.customerPhone.trim()) ||
    activeAuthSess?.customer?.mobile ||
    auth.currentUser?.phoneNumber ||
    '+971 50 482 9104';

  const record: ServiceFinanceOrderRecord = {
    id:
      params.id ||
      `${(params.rawServiceId || params.serviceId).toUpperCase()}-${Math.floor(1000 + Math.random() * 8999)}`,
    serviceId: params.serviceId,
    ...(params.rawServiceId ? { rawServiceId: params.rawServiceId } : {}),
    customerName: params.customerName || 'Customer',
    customerPhone: resolvedCustomerPhone,
    customerAddress: params.customerAddress || 'Downtown Boulevard, Tower B, Apt 402',
    ...(finalCustomerPhoto ? { customerPhoto: finalCustomerPhoto } : {}),
    ...(resolvedOrderPhoto ? { orderPhoto: resolvedOrderPhoto } : {}),
    ...(normalizedItemPhotos.length > 0 ? { itemPhotos: normalizedItemPhotos } : {}),
    ...(finalTherapistName ? { therapistName: finalTherapistName } : {}),
    ...(finalTherapistGender ? { therapistGender: finalTherapistGender } : {}),
    ...(finalTherapistRole ? { therapistRole: finalTherapistRole } : {}),
    ...(finalTherapistPhoto ? { therapistPhoto: finalTherapistPhoto } : {}),
    ...(finalScheduledDate ? { scheduledDate: finalScheduledDate } : {}),
    ...(finalScheduledTime ? { scheduledTime: finalScheduledTime } : {}),
    ...(params.serviceId === 'spa' ? { baseDurationMinutes: parsedDurationMins } : {}),
    acceptDeadlineIso,
    partnerId: finalPartnerId,
    partnerName: finalPartnerName,
    ...(finalPartnerId && !isPlaceholderPartnerId(finalPartnerId)
      ? {
          providerId: finalPartnerId,
          providerName: finalPartnerName,
          partnerAliases: Array.from(buildPartnerIdAliasSet(finalPartnerId)),
        }
      : {}),
    ...(params.sellerCustomerId ? { sellerCustomerId: params.sellerCustomerId } : {}),
    ...(params.category ? { category: params.category } : {}),
    summary: params.summary,
    amount: split.totalAmount,
    paymentMethod: cleanMethod,
    collectedPaymentType: isCash
      ? 'CASH'
      : /card|apple pay/i.test(cleanMethod)
        ? 'CARD'
        : 'ONLINE',
    paymentClearStatus: isCash ? 'Pending' : 'Pending',
    stageTimestamps: { 0: nowIso },
    advancePaidAmount,
    remainingDueAmount,
    platformCollectedByEats: !isCash,
    collectionMode: isCash ? 'cash_in_hand' : 'online_to_eats',
    commissionPct: split.commissionPct,
    eatsCommissionAmount: split.eatsCommissionAmount,
    partnerEarningAmount: split.partnerEarningAmount,
    flowStageIndex: 0,
    flowStageLabel: getLiveTrackingStepLabel(params.rawServiceId || params.serviceId, 0),
    bookingStatus: 'pending',
    deliveryOtp: resolvedOtp,
    otpVerified: false,
    holdDaysRemaining:
      params.serviceId === 'marketplace' || params.serviceId === 'homeservices'
        ? rule.holdDays
        : undefined,
    payoutStatus: initialPayoutStatus,
    countryCode: orderCountryIso,
    orderCountry: orderCountryName,
    ...(resolvedOrderCity ? { orderCity: resolvedOrderCity } : {}),
    ...(requestedVehicleType ? { vehicleType: requestedVehicleType } : resolvedPartner.vehicleType ? { vehicleType: resolvedPartner.vehicleType } : {}),
    ...(params.vehicleLabel ? { vehicleLabel: params.vehicleLabel } : {}),
    ...(params.plateNumber ? { plateNumber: params.plateNumber } : resolvedPartner.plateNumber ? { plateNumber: resolvedPartner.plateNumber } : {}),
    ...(typeof params.customerLat === 'number' && Number.isFinite(params.customerLat)
      ? { customerLat: params.customerLat }
      : (() => {
          const fc = resolveCityCoordinates(orderCountryIso, resolvedOrderCity || params.customerAddress);
          return fc ? { customerLat: fc.lat } : {};
        })()),
    ...(typeof params.customerLng === 'number' && Number.isFinite(params.customerLng)
      ? { customerLng: params.customerLng }
      : (() => {
          const fc = resolveCityCoordinates(orderCountryIso, resolvedOrderCity || params.customerAddress);
          return fc ? { customerLng: fc.lng } : {};
        })()),
    hasExplicitLocation:
      typeof params.hasExplicitLocation === 'boolean'
        ? params.hasExplicitLocation
        : Boolean(
            (typeof params.customerLat === 'number' &&
              Number.isFinite(params.customerLat) &&
              typeof params.customerLng === 'number' &&
              Number.isFinite(params.customerLng)) ||
              resolvedOrderCity
          ),
    lastDispatchedAtIso: nowIso,
    rejectedPartnerIds: [],
    ...(params.fulfillmentType ? { fulfillmentType: params.fulfillmentType } : {}),
    ...(typeof params.deliveryCharge === 'number' && Number.isFinite(params.deliveryCharge)
      ? { deliveryCharge: roundMoney(params.deliveryCharge) }
      : {}),
    ...(typeof params.distanceKm === 'number' && Number.isFinite(params.distanceKm)
      ? { distanceKm: roundMoney(params.distanceKm) }
      : {}),
    createdAt: formatDisplayTimestamp(nowIso),
    createdAtIso: nowIso,
  };

  updateServiceFinanceState((prev) => {
    const accounts = { ...(prev.udhaarAccounts || {}) };
    const acct = ensureUdhaarAccount(
      accounts,
      record.serviceId,
      record.partnerId,
      record.partnerName
    );
    const shouldCountCommission = isOrderPaymentReceived(record);
    accounts[acct.partnerKey] = {
      ...acct,
      partnerName: record.partnerName || acct.partnerName,
      totalCommissionEarnedByEats: shouldCountCommission
        ? roundMoney(acct.totalCommissionEarnedByEats + record.eatsCommissionAmount)
        : acct.totalCommissionEarnedByEats,
      totalPartnerNetEarned: shouldCountCommission
        ? roundMoney(
            acct.totalPartnerNetEarned +
              Math.max(0, record.amount - record.eatsCommissionAmount)
          )
        : acct.totalPartnerNetEarned,
      updatedAtIso: nowIso,
    };
    return {
      ...prev,
      orders: [record, ...prev.orders.filter((o) => o.id !== record.id)],
      udhaarAccounts: accounts,
    };
  });

  let finalRecord: ServiceFinanceOrderRecord = record;
  let dispatchStoreCoords: { lat: number; lng: number } | undefined;

  if (
    !params.skipRemoteSync &&
    (record.serviceId === 'eats' || record.serviceId === 'mart' || record.serviceId === 'marketplace') &&
    record.fulfillmentType !== 'pickup'
  ) {
    dispatchStoreCoords = getStoreCoordsForOrder(
      record.serviceId,
      record.partnerId,
      record.partnerName,
      record.countryCode
    );
    const partnerAlreadyAccepted =
      (record.flowStageIndex ?? 0) >= 1 ||
      record.bookingStatus === 'accepted' ||
      record.bookingStatus === 'in_progress';
    if (partnerAlreadyAccepted) {
      const dispatchRes = dispatchOrderToNearestDeliveryBoy({
        orderId: record.id,
        sourceServiceId: record.serviceId,
        storePartnerId: record.partnerId,
        storeName: record.partnerName,
        storeAddress: record.orderCity || record.customerAddress,
        storeLat: dispatchStoreCoords.lat,
        storeLng: dispatchStoreCoords.lng,
        customerName: record.customerName,
        customerPhone: record.customerPhone,
        customerAddress: record.customerAddress || record.orderCity || 'City Delivery',
        customerLat: record.customerLat,
        customerLng: record.customerLng,
        countryCode: record.countryCode || orderCountryIso,
        summary: record.summary,
        orderTotal: record.amount,
        deliveryCharge: record.deliveryCharge,
        distanceKm: record.distanceKm,
        paymentMethod: record.paymentMethod,
      });
      if (dispatchRes.dispatchOrder) {
        const isConfirmedAssigned =
          Boolean(dispatchRes.dispatchOrder.assignedRiderId) &&
          dispatchRes.dispatchOrder.stage !== 'awaiting_store';
        finalRecord = {
          ...record,
          fulfillmentType: 'delivery',
          deliveryCharge: dispatchRes.dispatchOrder.deliveryCharge,
          distanceKm: dispatchRes.dispatchOrder.distanceKm,
          ...(isConfirmedAssigned
            ? {
                assignedRiderId: dispatchRes.dispatchOrder.assignedRiderId,
                assignedRiderName: dispatchRes.dispatchOrder.assignedRiderName,
                assignedRiderMobile: dispatchRes.dispatchOrder.assignedRiderMobile,
                deliveryDispatchStatus: dispatchRes.dispatchOrder.stage,
              }
            : {
                deliveryDispatchStatus: 'awaiting_store',
              }),
        };
        updateServiceFinanceState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) => (o.id === finalRecord.id ? finalRecord : o)),
        }));
      }
    } else {
      finalRecord = {
        ...record,
        fulfillmentType: 'delivery',
        deliveryDispatchStatus: 'awaiting_partner',
      };
      updateServiceFinanceState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === finalRecord.id ? finalRecord : o)),
      }));
    }
  }

  if (!params.skipRemoteSync) {
    pushServiceOrderToServer(finalRecord, {
      ...(params.meta || {}),
      ...(dispatchStoreCoords
        ? { storeLat: dispatchStoreCoords.lat, storeLng: dispatchStoreCoords.lng }
        : {}),
      serviceName: params.serviceName || finalRecord.summary || rule.serviceTitle,
      address: finalRecord.customerAddress,
      date: params.date || nowIso.slice(0, 10),
      time: params.time || new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  }

  ensureOrderGroupChatRoom(
    {
      orderId: finalRecord.id,
      serviceId: finalRecord.serviceId,
      customerName: finalRecord.customerName,
      customerPhone: finalRecord.customerPhone,
      customerPhoto: finalRecord.customerPhoto,
      partnerId: finalRecord.partnerId,
      partnerName: finalRecord.partnerName,
      riderId: finalRecord.assignedRiderId,
      riderName: finalRecord.assignedRiderName,
      riderMobile: finalRecord.assignedRiderMobile,
      orderSummary: finalRecord.summary,
      orderStatus: finalRecord.flowStageLabel || 'Order Placed',
      countryCode: finalRecord.countryCode,
      createdAtIso: finalRecord.createdAtIso,
    },
    { skipRemote: Boolean(params.skipRemoteSync) }
  );

  return finalRecord;
}

function normalizePaymentMethod(raw: string): PaymentMethodOption {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('apple')) return 'Apple Pay';
  if (lower.includes('wallet')) return 'Wallet';
  if (lower.includes('global')) return 'Global Bank';
  if (lower.includes('bank')) return 'Bank Transfer';
  if (lower.includes('mobile')) return 'Mobile Pay';
  if (lower.includes('cod') || lower.includes('cash on delivery')) return 'COD';
  if (lower.includes('cash')) return 'Cash';
  return 'Card';
}

function settleCompletedOrderWithUdhaar(
  order: ServiceFinanceOrderRecord,
  rule: ServiceRuleConfig,
  accounts: Record<string, PartnerUdhaarAccount>,
  options?: { forceReleaseHold?: boolean; forceCashPayment?: boolean }
): { updatedOrder: ServiceFinanceOrderRecord; updatedAccounts: Record<string, PartnerUdhaarAccount> } {
  const nowIso = new Date().toISOString();
  const nextAccounts = { ...accounts };
  const acct = {
    ...ensureUdhaarAccount(
      nextAccounts,
      order.serviceId,
      order.partnerId,
      order.partnerName
    ),
  };

  const isCash = options?.forceCashPayment || isCashPaymentMethod(order.paymentMethod);

  // 1) CASH / COD COLLECTION -> Partner receives FULL amount first, then commission is owed as Company Share Pending (Udhaar)
  if (isCash) {
    const alreadyDebited =
      (order.udhaarAddedAmount ?? 0) > 0 ||
      order.payoutStatus === 'Cash Udhaar Recorded' ||
      acct.entries.some((e) => e.orderId === order.id && e.type === 'cash_commission_debit');
    if (!alreadyDebited) {
      acct.totalCommissionEarnedByEats = roundMoney(
        (acct.totalCommissionEarnedByEats || 0) + (order.eatsCommissionAmount || 0)
      );
      acct.totalPartnerNetEarned = roundMoney(
        (acct.totalPartnerNetEarned || 0) +
          Math.max(0, (order.amount || 0) - (order.eatsCommissionAmount || 0))
      );
      if (order.eatsCommissionAmount > 0 && !order.companyCommissionPaid) {
        acct.udhaarBalance = roundMoney(acct.udhaarBalance + order.eatsCommissionAmount);
        acct.totalUdhaarIncurred = roundMoney(acct.totalUdhaarIncurred + order.eatsCommissionAmount);
        acct.isBlocked = acct.udhaarBalance > UDHAAR_BLOCK_THRESHOLD;
        acct.entries = [
          {
            id: `UDH-${order.id}-${Date.now()}`,
            type: 'cash_commission_debit',
            orderId: order.id,
            amount: order.eatsCommissionAmount,
            paymentMethod: order.paymentMethod,
            note: `Cash received #${order.id}: Total +${order.amount.toFixed(2)} · Commission -${order.eatsCommissionAmount.toFixed(2)} · Net ${order.partnerEarningAmount.toFixed(2)}`,
            createdAt: formatDisplayTimestamp(nowIso),
            createdAtIso: nowIso,
          },
          ...acct.entries,
        ];
      }
      acct.updatedAtIso = nowIso;
      nextAccounts[acct.partnerKey] = acct;
    }

    return {
      updatedOrder: {
        ...order,
        collectionMode: 'cash_in_hand',
        platformCollectedByEats: false,
        advancePaidAmount: 0,
        remainingDueAmount: 0,
        udhaarAddedAmount: order.eatsCommissionAmount,
        netPartnerCreditedAmount: order.partnerEarningAmount,
        payoutStatus: 'Cash Udhaar Recorded',
        holdDaysRemaining: 0,
        deliveredAt: order.deliveredAt || nowIso.slice(0, 10),
      },
      updatedAccounts: nextAccounts,
    };
  }

  // 2) ONLINE PAYMENT -> Respect per-service Auto Payment vs Manual Hold
  const serviceModes = getServiceControlModes(null, order.serviceId);
  const isAutoPayment = serviceModes.paymentMode !== 'manual';
  const effectiveHoldDays = isAutoPayment
    ? 0
    : order.serviceId === 'homeservices' || order.serviceId === 'marketplace'
      ? Math.max(0, rule.holdDays)
      : 0;

  if (
    effectiveHoldDays > 0 &&
    !options?.forceReleaseHold &&
    order.payoutStatus !== 'In Partner Wallet' &&
    order.payoutStatus !== 'Paid to Bank'
  ) {
    const releaseDate = new Date();
    releaseDate.setDate(releaseDate.getDate() + effectiveHoldDays);
    return {
      updatedOrder: {
        ...order,
        collectionMode: 'online_to_eats',
        platformCollectedByEats: true,
        advancePaidAmount: order.amount,
        remainingDueAmount: 0,
        holdDaysRemaining: effectiveHoldDays,
        holdReleaseAt: releaseDate.toISOString(),
        deliveredAt: order.deliveredAt || nowIso.slice(0, 10),
        payoutStatus:
          order.serviceId === 'marketplace' ? '3-Day Return Hold' : 'Hold Pending Release',
      },
      updatedAccounts: nextAccounts,
    };
  }

  // 3) RELEASE ONLINE EARNING -> Auto-deduct existing Udhaar first!
  const alreadySettledWallet =
    order.payoutStatus === 'In Partner Wallet' ||
    order.payoutStatus === 'Scheduled Weekly Bank' ||
    order.payoutStatus === 'Paid to Bank';

  let deducted = order.udhaarDeductedAmount ?? 0;
  let netPartnerShare = order.netPartnerCreditedAmount ?? order.partnerEarningAmount;

  if (!alreadySettledWallet) {
    const outstandingDebt = Math.max(0, acct.udhaarBalance);
    if (outstandingDebt > 0) {
      deducted = roundMoney(Math.min(outstandingDebt, order.partnerEarningAmount));
      netPartnerShare = roundMoney(order.partnerEarningAmount - deducted);
      acct.udhaarBalance = roundMoney(outstandingDebt - deducted);
      acct.totalUdhaarRepaid = roundMoney(acct.totalUdhaarRepaid + deducted);
      acct.isBlocked = acct.udhaarBalance > UDHAAR_BLOCK_THRESHOLD;
      acct.updatedAtIso = nowIso;
      acct.entries = [
        {
          id: `OFFSET-${order.id}-${Date.now()}`,
          type: 'online_job_offset',
          orderId: order.id,
          amount: deducted,
          paymentMethod: order.paymentMethod,
          note: `Auto-settled #${order.id} (Dues offset: ${deducted}, Your Earning: ${netPartnerShare})`,
          createdAt: formatDisplayTimestamp(nowIso),
          createdAtIso: nowIso,
        },
        ...acct.entries,
      ];
    } else {
      netPartnerShare = order.partnerEarningAmount;
    }
    acct.totalCommissionEarnedByEats = roundMoney(
      (acct.totalCommissionEarnedByEats || 0) + (order.eatsCommissionAmount || 0)
    );
    acct.totalPartnerNetEarned = roundMoney(
      (acct.totalPartnerNetEarned || 0) +
        Math.max(0, (order.amount || 0) - (order.eatsCommissionAmount || 0))
    );
    nextAccounts[acct.partnerKey] = acct;
  }

  const targetStatus: OrderPayoutStatus =
    isAutoPayment ||
    order.serviceId === 'drive' ||
    order.serviceId === 'homeservices' ||
    order.serviceId === 'marketplace'
      ? 'In Partner Wallet'
      : 'Scheduled Weekly Bank';

  return {
    updatedOrder: {
      ...order,
      collectionMode: 'online_to_eats',
      platformCollectedByEats: true,
      advancePaidAmount: order.amount,
      remainingDueAmount: 0,
      holdDaysRemaining: 0,
      udhaarDeductedAmount: deducted,
      netPartnerCreditedAmount: netPartnerShare,
      deliveredAt: order.deliveredAt || nowIso.slice(0, 10),
      payoutStatus: order.payoutStatus === 'Paid to Bank' ? 'Paid to Bank' : targetStatus,
    },
    updatedAccounts: nextAccounts,
  };
}

export function getCustomerBookingStatusInfo(
  order: Pick<
    ServiceFinanceOrderRecord,
    | 'serviceId'
    | 'flowStageIndex'
    | 'flowStageLabel'
    | 'bookingStatus'
    | 'payoutStatus'
    | 'acceptedAt'
    | 'cancelledAt'
    | 'cancelledBy'
    | 'cancelReason'
    | 'deliveryDispatchStatus'
    | 'assignedRiderName'
  >,
  ruleOverride?: ServiceRuleConfig
): CustomerBookingStatusInfo {
  const rule = ruleOverride || DEFAULT_SERVICE_RULES[order.serviceId];
  const maxIdx = Math.max(1, (rule?.flowSteps?.length || 4) - 1);
  const rawLabel = (order.flowStageLabel || '').toLowerCase();

  if (
    order.bookingStatus === 'cancelled' ||
    rawLabel.includes('cancel') ||
    rawLabel.includes('reject') ||
    order.payoutStatus === 'Refunded'
  ) {
    const actorText =
      order.cancelledBy === 'customer'
        ? 'Cancelled by you'
        : order.cancelledBy === 'admin'
          ? 'Cancelled by Admin'
          : order.cancelledBy === 'partner'
            ? 'Cancelled by Partner'
            : 'Booking cancelled';
    return {
      status: 'cancelled',
      label: 'Cancelled',
      shortLabel: 'Cancelled',
      subLabel: order.cancelReason ? `${actorText} — ${order.cancelReason}` : actorText,
      tone: 'red',
      isAccepted: false,
      isCancelled: true,
      isPending: false,
      isCompleted: false,
      cancelledBy: order.cancelledBy,
      cancelReason: order.cancelReason,
      cancelledAt: order.cancelledAt,
    };
  }

  if (order.bookingStatus === 'expired' || rawLabel === 'expired') {
    return {
      status: 'expired',
      label: 'Expired',
      shortLabel: 'Expired',
      subLabel: 'Order window expired before confirmation',
      tone: 'slate',
      isAccepted: false,
      isCancelled: false,
      isPending: false,
      isCompleted: false,
    };
  }

  if (order.bookingStatus === 'completed' || order.flowStageIndex >= maxIdx) {
    return {
      status: 'completed',
      label: 'Completed',
      shortLabel: 'Completed',
      subLabel: order.flowStageLabel || 'Service completed',
      tone: 'emerald',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: true,
      acceptedAt: order.acceptedAt,
    };
  }

  if (
    order.bookingStatus === 'in_progress' ||
    order.flowStageIndex >= 2 ||
    order.deliveryDispatchStatus === 'assigned'
  ) {
    const subLabel =
      order.deliveryDispatchStatus === 'assigned' || rawLabel.includes('rider assigned')
        ? order.assignedRiderName
          ? `Rider Assigned (${order.assignedRiderName}) - Rider is on the way`
          : 'Rider Assigned - Rider is on the way'
        : order.flowStageLabel || 'Accepted & in progress';
    return {
      status: 'in_progress',
      label: 'In Progress',
      shortLabel: 'In Progress',
      subLabel,
      tone: 'blue',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: false,
      acceptedAt: order.acceptedAt,
    };
  }

  if (order.bookingStatus === 'accepted' || order.flowStageIndex === 1) {
    const subLabel =
      order.deliveryDispatchStatus === 'awaiting_store' && !order.assignedRiderName
        ? 'Accepted by Partner — Sending to Delivery Boy'
        : order.flowStageLabel || 'Accepted by partner';
    return {
      status: 'accepted',
      label: 'Accepted',
      shortLabel: 'Accepted',
      subLabel,
      tone: 'emerald',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: false,
      acceptedAt: order.acceptedAt,
    };
  }

  return {
    status: 'pending',
    label: 'Pending Acceptance',
    shortLabel: 'Pending',
    subLabel: order.flowStageLabel || 'Waiting for partner to accept',
    tone: 'amber',
    isAccepted: false,
    isCancelled: false,
    isPending: true,
    isCompleted: false,
  };
}

function dispatchFinanceOrderToDeliveryBoy(
  order: ServiceFinanceOrderRecord
): ServiceFinanceOrderRecord {
  if (
    (order.serviceId !== 'eats' &&
      order.serviceId !== 'mart' &&
      order.serviceId !== 'marketplace') ||
    order.fulfillmentType === 'pickup' ||
    order.bookingStatus === 'cancelled' ||
    order.bookingStatus === 'completed' ||
    order.assignedRiderId
  ) {
    return order;
  }
  const coords = getStoreCoordsForOrder(
    order.serviceId,
    order.partnerId,
    order.partnerName,
    order.countryCode
  );
  const dispatchRes = dispatchOrderToNearestDeliveryBoy({
    orderId: order.id,
    sourceServiceId: order.serviceId,
    storePartnerId: order.partnerId,
    storeName: order.partnerName,
    storeAddress: order.orderCity || order.orderCountry || order.customerAddress || '',
    storeLat: coords.lat,
    storeLng: coords.lng,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerAddress: order.customerAddress || order.orderCity || order.countryCode,
    customerLat: order.customerLat,
    customerLng: order.customerLng,
    countryCode: order.countryCode,
    summary: order.summary,
    orderTotal: order.amount,
    deliveryCharge: order.deliveryCharge,
    distanceKm: order.distanceKm,
    paymentMethod: order.paymentMethod,
    vehicleType: order.vehicleType,
  });
  if (!dispatchRes.dispatchOrder) return order;
  const isConfirmedAssigned =
    Boolean(dispatchRes.dispatchOrder.assignedRiderId) &&
    dispatchRes.dispatchOrder.stage !== 'awaiting_store';
  const nextOrder: ServiceFinanceOrderRecord = {
    ...order,
    fulfillmentType: 'delivery',
    deliveryCharge: dispatchRes.dispatchOrder.deliveryCharge,
    distanceKm: dispatchRes.dispatchOrder.distanceKm,
    ...(isConfirmedAssigned
      ? {
          assignedRiderId: dispatchRes.dispatchOrder.assignedRiderId,
          assignedRiderName: dispatchRes.dispatchOrder.assignedRiderName,
          assignedRiderMobile: dispatchRes.dispatchOrder.assignedRiderMobile,
          deliveryDispatchStatus: dispatchRes.dispatchOrder.stage,
        }
      : {
          deliveryDispatchStatus: 'awaiting_store',
        }),
  };
  updateServiceFinanceState((prev) => ({
    ...prev,
    orders: prev.orders.map((o) => (o.id === nextOrder.id ? nextOrder : o)),
  }));
  return nextOrder;
}

function mirrorBookingDecisionToStores(
  orderId: string,
  decision: BookingDecisionStatus,
  meta?: {
    acceptedAt?: string;
    cancelledAt?: string;
    cancelledBy?: 'customer' | 'partner' | 'admin';
    cancelReason?: string;
    partnerId?: string;
    partnerName?: string;
  }
): void {
  if (typeof window === 'undefined') return;
  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // 1. sc_service_orders_v1
  try {
    const raw = window.localStorage.getItem('sc_service_orders_v1');
    if (raw) {
      const list = JSON.parse(raw) as Array<Record<string, unknown>>;
      if (Array.isArray(list)) {
        const mappedStatus =
          decision === 'pending'
            ? 'Pending'
            : decision === 'accepted'
              ? 'Confirmed'
              : decision === 'in_progress'
                ? 'In Progress'
                : decision === 'completed'
                  ? 'Completed'
                  : 'Cancelled';
        const next = list.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: mappedStatus,
                ...(meta?.cancelledBy ? { cancelledBy: meta.cancelledBy } : {}),
                ...(meta?.cancelReason ? { cancelReason: meta.cancelReason } : {}),
              }
            : o
        );
        window.localStorage.setItem('sc_service_orders_v1', JSON.stringify(next));
      }
    }
  } catch {
    // ignore storage errors
  }

  // 2. sc_mart_orders_v1
  try {
    const raw = window.localStorage.getItem('sc_mart_orders_v1');
    if (raw) {
      const list = JSON.parse(raw) as Array<Record<string, unknown>>;
      if (Array.isArray(list)) {
        const next = list.map((o) => {
          if (o.id !== orderId) return o;
          const prevStatus = String(o.status || 'pending');
          const nextStatus =
            decision === 'pending'
              ? 'pending'
              : decision === 'accepted'
                ? 'confirmed'
                : decision === 'in_progress'
                  ? prevStatus === 'packing' || prevStatus === 'dispatched' || prevStatus === 'out_for_delivery'
                    ? prevStatus
                    : 'packing'
                  : decision === 'completed'
                    ? 'delivered'
                    : 'cancelled';
          const history = Array.isArray(o.statusHistory) ? [...o.statusHistory] : [];
          if (prevStatus !== nextStatus) {
            history.push({
              status: nextStatus,
              label:
                nextStatus === 'confirmed'
                  ? 'Order Accepted'
                  : nextStatus === 'packing'
                    ? 'Packing Items'
                    : nextStatus === 'delivered'
                      ? 'Delivered'
                      : nextStatus === 'cancelled'
                        ? 'Order Cancelled'
                        : 'Pending',
              detail:
                nextStatus === 'cancelled'
                  ? meta?.cancelReason || `Cancelled by ${meta?.cancelledBy || 'partner'}`
                  : nextStatus === 'confirmed'
                    ? 'Store accepted your Mart order'
                    : 'Order status updated',
              time: nowTime,
            });
          }
          return {
            ...o,
            status: nextStatus,
            statusHistory: history,
            ...(meta?.acceptedAt ? { acceptedAt: meta.acceptedAt } : {}),
            ...(meta?.cancelledAt ? { cancelledAt: meta.cancelledAt } : {}),
            ...(meta?.cancelledBy ? { cancelledBy: meta.cancelledBy } : {}),
            ...(meta?.cancelReason ? { cancelReason: meta.cancelReason } : {}),
          };
        });
        window.localStorage.setItem('sc_mart_orders_v1', JSON.stringify(next));
      }
    }
  } catch {
    // ignore storage errors
  }

  // 3. sc_spa_bookings_v1
  try {
    const raw = window.localStorage.getItem('sc_spa_bookings_v1');
    if (raw) {
      const list = JSON.parse(raw) as Array<Record<string, unknown>>;
      if (Array.isArray(list)) {
        const next = list.map((b) => {
          if (b.id !== orderId) return b;
          const prevStatus = String(b.status || 'pending');
          const nextStatus =
            decision === 'pending'
              ? 'pending'
              : decision === 'accepted'
                ? 'confirmed'
                : decision === 'in_progress'
                  ? prevStatus === 'specialist-assigned' || prevStatus === 'en-route' || prevStatus === 'in-session'
                    ? prevStatus
                    : 'specialist-assigned'
                  : decision === 'completed'
                    ? 'completed'
                    : 'cancelled';
          return {
            ...b,
            status: nextStatus,
            ...(meta?.acceptedAt ? { acceptedAt: meta.acceptedAt } : {}),
            ...(meta?.cancelledAt ? { cancelledAt: meta.cancelledAt } : {}),
            ...(meta?.cancelledBy ? { cancelledBy: meta.cancelledBy } : {}),
            ...(meta?.cancelReason ? { cancelReason: meta.cancelReason } : {}),
          };
        });
        window.localStorage.setItem('sc_spa_bookings_v1', JSON.stringify(next));
      }
    }
  } catch {
    // ignore storage errors
  }

  // 4. sc_admin_v3_bookings (Home Services)
  try {
    const raw = window.localStorage.getItem('sc_admin_v3_bookings');
    if (raw) {
      const list = JSON.parse(raw) as Array<Record<string, unknown>>;
      if (Array.isArray(list)) {
        const mappedStatus =
          decision === 'pending'
            ? 'Pending'
            : decision === 'accepted'
              ? 'Scheduled'
              : decision === 'in_progress'
                ? 'In Progress'
                : decision === 'completed'
                  ? 'Completed'
                  : 'Cancelled';
        const next = list.map((b) =>
          b.id === orderId
            ? {
                ...b,
                status: mappedStatus,
                ...(meta?.partnerId ? { partnerId: meta.partnerId } : {}),
                ...(meta?.partnerName ? { partnerName: meta.partnerName } : {}),
                ...(meta?.cancelledBy ? { cancelledBy: meta.cancelledBy } : {}),
                ...(meta?.cancelReason ? { cancelReason: meta.cancelReason } : {}),
              }
            : b
        );
        window.localStorage.setItem('sc_admin_v3_bookings', JSON.stringify(next));
      }
    }
  } catch {
    // ignore storage errors
  }

  window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
  window.dispatchEvent(new CustomEvent('sc-admin-config-updated'));
}

export function acceptFinanceOrder(
  orderId: string,
  partnerNameOverride?: string,
  partnerIdOverride?: string | string[],
  partnerMeta?: {
    vehicleType?: string;
    vehicleLabel?: string;
    plateNumber?: string;
    serviceId?: string;
  }
): ServiceFinanceState & { ok: boolean; error?: string } {
  silencePartnerOrderRing(orderId);
  markOrderAcceptedLocally(orderId);
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === orderId);
  const nowIso = new Date().toISOString();
  const primaryPidOverride = Array.isArray(partnerIdOverride)
    ? partnerIdOverride.find((id) => Boolean(String(id || '').trim())) || ''
    : partnerIdOverride || '';
  const pidAliases = Array.isArray(partnerIdOverride)
    ? partnerIdOverride
    : [partnerIdOverride || '', target?.partnerId || ''];

  const resolvedSvc = normalizePartnerServiceKey(
    target?.rawServiceId || target?.serviceId || partnerMeta?.serviceId || ''
  );
  if (isSingleOrderRideServiceKey(resolvedSvc)) {
    const candidateName = (partnerNameOverride || target?.partnerName || '').trim();
    const blockingOrder = findActiveIncompleteRideOrder(
      prevState.orders,
      resolvedSvc,
      pidAliases,
      candidateName,
      orderId
    );
    if (blockingOrder) {
      return {
        ...prevState,
        ok: false,
        error: `${SINGLE_ACTIVE_ORDER_LOCK_ERROR} (Active #${blockingOrder.id})`,
      };
    }
  }

  if (!target) {
    mirrorBookingDecisionToStores(orderId, 'accepted', {
      acceptedAt: nowIso,
      partnerId: primaryPidOverride || undefined,
      partnerName: partnerNameOverride,
    });
    return { ...prevState, ok: true };
  }

  if (target.bookingStatus === 'cancelled' || target.payoutStatus === 'Refunded') {
    return { ...prevState, ok: false, error: 'Cancelled order cannot be confirmed.' };
  }

  if (target.bookingStatus === 'expired' || isPendingOrderExpired(target)) {
    updateServiceFinanceState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId && o.bookingStatus === 'pending'
          ? { ...o, bookingStatus: 'expired' as BookingDecisionStatus, flowStageLabel: 'Expired' }
          : o
      ),
    }));
    return { ...safeReadFinance(), ok: false, error: `Order #${orderId} has expired and was removed from the queue.` };
  }

  if (
    target.bookingStatus === 'accepted' ||
    target.bookingStatus === 'in_progress' ||
    target.bookingStatus === 'completed' ||
    target.flowStageIndex > 0
  ) {
    const ownedByMe =
      (primaryPidOverride && target.partnerId === primaryPidOverride) ||
      pidAliases.some((a) => a && (target.partnerId === a || target.providerId === a));
    if (!ownedByMe) {
      return {
        ...prevState,
        ok: false,
        error: `Order #${orderId} has already been accepted.`,
      };
    }
  }

  const nextState = updateServiceFinanceState((prev) => {
    const rule = prev.rules[target.serviceId] ?? getServiceRule(target.rawServiceId || target.serviceId);
    const nextOrders = prev.orders.map((ord) => {
      if (ord.id !== orderId) return ord;
      const targetIdx = Math.max(1, ord.flowStageIndex);
      const targetLabel =
        rule.flowSteps[targetIdx] ||
        (ord.flowStageIndex === 0 ? rule.flowSteps[1] || 'Accepted' : ord.flowStageLabel);
      const maxIdx = Math.max(1, rule.flowSteps.length - 1);
      const nextStatus: BookingDecisionStatus =
        targetIdx >= maxIdx ? 'completed' : targetIdx >= 2 ? 'in_progress' : 'accepted';
      return {
        ...ord,
        ...(primaryPidOverride?.trim() ? { partnerId: primaryPidOverride.trim(), providerId: primaryPidOverride.trim() } : {}),
        partnerName: partnerNameOverride?.trim() || ord.partnerName,
        ...(partnerMeta?.vehicleType ? { vehicleType: partnerMeta.vehicleType } : {}),
        ...(partnerMeta?.vehicleLabel ? { vehicleLabel: partnerMeta.vehicleLabel } : {}),
        ...(partnerMeta?.plateNumber ? { plateNumber: partnerMeta.plateNumber } : {}),
        flowStageIndex: targetIdx,
        flowStageLabel: targetLabel,
        bookingStatus: nextStatus,
        acceptedAt: ord.acceptedAt || nowIso,
      };
    });
    return {
      ...prev,
      orders: nextOrders,
    };
  });

  let updatedOrd = nextState.orders.find((o) => o.id === orderId);
  if (updatedOrd) {
    updatedOrd = dispatchFinanceOrderToDeliveryBoy(updatedOrd);
    patchServiceOrderOnServer(updatedOrd);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
    }
    ensureOrderGroupChatRoom({
      orderId: updatedOrd.id,
      serviceId: updatedOrd.serviceId,
      customerName: updatedOrd.customerName,
      customerPhone: updatedOrd.customerPhone,
      partnerId: updatedOrd.partnerId,
      partnerName: updatedOrd.partnerName,
      riderId: updatedOrd.assignedRiderId,
      riderName: updatedOrd.assignedRiderName,
      riderMobile: updatedOrd.assignedRiderMobile,
      orderSummary: updatedOrd.summary,
      orderStatus: updatedOrd.flowStageLabel,
      countryCode: updatedOrd.countryCode,
    });
  }
  mirrorBookingDecisionToStores(orderId, 'accepted', {
    acceptedAt: nowIso,
    partnerId: updatedOrd?.partnerId || primaryPidOverride || undefined,
    partnerName: updatedOrd?.partnerName || partnerNameOverride,
  });
  return { ...safeReadFinance(), ok: true };
}

const inFlightAcceptTxMap = new Map<
  string,
  Promise<ServiceFinanceState & { ok: boolean; error?: string }>
>();

export async function acceptFinanceOrderTransaction(params: {
  orderId: string;
  partnerName?: string;
  partnerId?: string | string[];
  partnerMeta?: {
    vehicleType?: string;
    vehicleLabel?: string;
    plateNumber?: string;
    serviceId?: string;
  };
}): Promise<ServiceFinanceState & { ok: boolean; error?: string }> {
  const cleanOrderId = String(params.orderId || '').trim();
  if (!cleanOrderId) {
    return { ...safeReadFinance(), ok: false, error: 'Missing order ID.' };
  }
  const existingTx = inFlightAcceptTxMap.get(cleanOrderId);
  if (existingTx) {
    return existingTx;
  }

  const runTx = (async (): Promise<ServiceFinanceState & { ok: boolean; error?: string }> => {
    silencePartnerOrderRing(cleanOrderId);
    const prevState = safeReadFinance();
    const target = prevState.orders.find((o) => o.id === cleanOrderId);
    const pidArray = Array.isArray(params.partnerId)
      ? params.partnerId
      : [params.partnerId || '', auth.currentUser?.uid || ''].filter(Boolean);
    const primaryPid = pidArray.find((id) => Boolean(String(id || '').trim())) || auth.currentUser?.uid || '';
    const resolvedSvc = normalizePartnerServiceKey(
      target?.rawServiceId || target?.serviceId || params.partnerMeta?.serviceId || ''
    );

    if (isSingleOrderRideServiceKey(resolvedSvc)) {
      const candidateName = (params.partnerName || target?.partnerName || '').trim();
      const blockingOrder = findActiveIncompleteRideOrder(
        prevState.orders,
        resolvedSvc,
        pidArray,
        candidateName,
        cleanOrderId
      );
      if (blockingOrder) {
        return {
          ...prevState,
          ok: false,
          error: `${SINGLE_ACTIVE_ORDER_LOCK_ERROR} (Active #${blockingOrder.id})`,
        };
      }
    }

    if (target && (target.bookingStatus === 'cancelled' || target.payoutStatus === 'Refunded')) {
      return { ...prevState, ok: false, error: 'Cancelled order cannot be confirmed.' };
    }

    if (target && (target.bookingStatus === 'expired' || isPendingOrderExpired(target))) {
      updateServiceFinanceState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === cleanOrderId && o.bookingStatus === 'pending'
            ? { ...o, bookingStatus: 'expired' as BookingDecisionStatus, flowStageLabel: 'Expired' }
            : o
        ),
      }));
      return {
        ...safeReadFinance(),
        ok: false,
        error: `Order #${cleanOrderId} has expired and was removed from the queue.`,
      };
    }

    const txRes = await acceptOrderWithFirestoreTransaction({
      orderId: cleanOrderId,
      partnerId: primaryPid || undefined,
      partnerName: params.partnerName || target?.partnerName,
      flowStageIndex: Math.max(1, target?.flowStageIndex || 1),
      flowStageLabel: getLiveTrackingStepLabel(resolvedSvc, 1, 'Partner Assigned'),
    });

    if (!txRes.ok && txRes.isConflict) {
      markOrderAcceptedLocally(cleanOrderId);
      const conflictErr = (txRes.error || '').toLowerCase();
      const isExpiredConflict = conflictErr.includes('expired');
      const isCancelledConflict = conflictErr.includes('cancelled');
      updateServiceFinanceState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === cleanOrderId
            ? {
                ...o,
                bookingStatus: isExpiredConflict
                  ? ('expired' as BookingDecisionStatus)
                  : isCancelledConflict
                    ? 'cancelled'
                    : 'accepted',
                flowStageIndex: isExpiredConflict || isCancelledConflict ? o.flowStageIndex : Math.max(1, o.flowStageIndex || 1),
                flowStageLabel: isExpiredConflict ? 'Expired' : isCancelledConflict ? 'Cancelled' : 'Claimed',
                partnerId: isExpiredConflict || isCancelledConflict ? o.partnerId : o.partnerId || '__claimed__',
              }
            : o
        ),
      }));
      return {
        ...safeReadFinance(),
        ok: false,
        error: txRes.error || `Order #${cleanOrderId} is no longer available.`,
      };
    }

    // Verify & commit confirmation atomically on the server (handles cross-device & Firestore fallback cleanly)
    if (typeof window !== 'undefined') {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(`/api/service-orders/${encodeURIComponent(cleanOrderId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            action: 'partner_accept',
            partnerId: primaryPid,
            partnerAliases: pidArray,
            order: {
              ...(target || { id: cleanOrderId, serviceId: resolvedSvc || 'spa' }),
              id: cleanOrderId,
              ...(primaryPid ? { partnerId: primaryPid, providerId: primaryPid } : {}),
              ...(params.partnerName?.trim() ? { partnerName: params.partnerName.trim() } : {}),
              ...(params.partnerMeta?.vehicleType ? { vehicleType: params.partnerMeta.vehicleType } : {}),
              ...(params.partnerMeta?.vehicleLabel ? { vehicleLabel: params.partnerMeta.vehicleLabel } : {}),
              ...(params.partnerMeta?.plateNumber ? { plateNumber: params.partnerMeta.plateNumber } : {}),
              bookingStatus: 'accepted',
              flowStageIndex: Math.max(1, target?.flowStageIndex || 1),
              flowStageLabel:
                target && target.flowStageIndex > 0 && target.flowStageLabel
                  ? target.flowStageLabel
                  : getLiveTrackingStepLabel(resolvedSvc, 1, 'Partner Assigned'),
              acceptedAt: target?.acceptedAt || new Date().toISOString(),
            },
          }),
        });
        if (res.status === 409) {
          const errData = (await res.json().catch(() => null)) as {
            code?: string;
            error?: string;
            order?: ServiceFinanceOrderRecord;
          } | null;
          if (errData?.order) {
            const srvOrd = errData.order;
            updateServiceFinanceState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) => (o.id === cleanOrderId ? { ...o, ...srvOrd } : o)),
            }));
          } else if (errData?.code === 'ORDER_EXPIRED_OR_CANCELLED') {
            updateServiceFinanceState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.id === cleanOrderId
                  ? { ...o, bookingStatus: 'expired' as BookingDecisionStatus, flowStageLabel: 'Expired' }
                  : o
              ),
            }));
          }
          return {
            ...safeReadFinance(),
            ok: false,
            error: errData?.error || `Order #${cleanOrderId} could not be confirmed.`,
          };
        }
      } catch {
        // Offline / server temporarily unreachable: proceed if Firestore succeeded or local pending state allows
        if (!txRes.ok && !txRes.isTransientOrPermissionError && !txRes.skippedNotFound) {
          return {
            ...safeReadFinance(),
            ok: false,
            error: txRes.error || `Order #${cleanOrderId} could not be confirmed.`,
          };
        }
      } finally {
        window.clearTimeout(timer);
      }
    }

    return acceptFinanceOrder(
      cleanOrderId,
      params.partnerName,
      pidArray.length > 0 ? pidArray : primaryPid,
      params.partnerMeta
    );
  })();

  inFlightAcceptTxMap.set(cleanOrderId, runTx);
  try {
    return await runTx;
  } finally {
    inFlightAcceptTxMap.delete(cleanOrderId);
  }
}

function mirrorBookingReassignmentToStores(
  orderId: string,
  meta: {
    partnerId: string;
    partnerName: string;
    rejectedPartnerIds: string[];
    acceptDeadlineIso: string;
    lastDispatchedAtIso: string;
  }
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem('sc_admin_v3_bookings');
    if (raw) {
      const list = JSON.parse(raw) as Array<Record<string, unknown>>;
      if (Array.isArray(list)) {
        const next = list.map((b) =>
          b.id === orderId
            ? {
                ...b,
                status: 'Pending',
                partnerId: meta.partnerId || null,
                partnerName: meta.partnerName || 'Searching nearby Partner...',
                rejectedPartnerIds: meta.rejectedPartnerIds,
                acceptDeadlineIso: meta.acceptDeadlineIso,
                lastDispatchedAtIso: meta.lastDispatchedAtIso,
              }
            : b
        );
        window.localStorage.setItem('sc_admin_v3_bookings', JSON.stringify(next));
      }
    }
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
  window.dispatchEvent(new CustomEvent('sc-admin-config-updated'));
}

const inFlightDeclineReassignMap = new Map<string, Promise<{ ok: boolean; reassigned: boolean; order?: ServiceFinanceOrderRecord }>>();

export async function declineAndReassignServiceOrder(
  orderId: string,
  partnerId: string,
  options?: {
    partnerAliases?: Array<string | null | undefined>;
    fallbackPartners?: Array<{ id: string; name: string; countryCode?: string; availability?: string }>;
    reason?: 'timeout' | 'decline';
  }
): Promise<{ ok: boolean; reassigned: boolean; order?: ServiceFinanceOrderRecord }> {
  const cleanOrderId = String(orderId || '').trim();
  const cleanPartnerId = String(partnerId || '').trim();
  if (!cleanOrderId) return { ok: false, reassigned: false };

  const dedupKey = `${cleanOrderId}::${cleanPartnerId || 'anon'}`;
  const existingPromise = inFlightDeclineReassignMap.get(dedupKey);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async (): Promise<{ ok: boolean; reassigned: boolean; order?: ServiceFinanceOrderRecord }> => {
    silencePartnerOrderRing(cleanOrderId);

    const aliasSet = buildPartnerIdAliasSet(cleanPartnerId, options?.partnerAliases);
    const rejectIdsToAdd = new Set<string>(aliasSet);
    if (cleanPartnerId) rejectIdsToAdd.add(cleanPartnerId);
    try {
      const sess = getAuthSession();
      if (sess.partnersByService) {
        Object.values(sess.partnersByService).forEach((p) => {
          if (p?.id) rejectIdsToAdd.add(String(p.id).trim());
        });
      }
    } catch {
      // ignore session lookup errors
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const freshDeadlineIso = new Date(nowMs + 60_000).toISOString();

    let localUpdatedOrder: ServiceFinanceOrderRecord | undefined;
    let combinedRejected = Array.from(rejectIdsToAdd);

    // Immediately persist Pass in localStorage so alert & Live Grab Queue never re-show this order
    markOrderPassedLocally(cleanOrderId, combinedRejected);

    updateServiceFinanceState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => {
        if (o.id !== cleanOrderId) return o;
        if (o.bookingStatus === 'accepted' || o.bookingStatus === 'completed' || o.bookingStatus === 'cancelled' || o.flowStageIndex > 0) {
          localUpdatedOrder = o;
          return o;
        }
        const prevRejected = Array.isArray(o.rejectedPartnerIds)
          ? o.rejectedPartnerIds.map((id) => String(id).trim()).filter(Boolean)
          : [];
        combinedRejected = Array.from(new Set([...prevRejected, ...rejectIdsToAdd]));
        localUpdatedOrder = {
          ...o,
          bookingStatus: 'pending',
          flowStageIndex: 0,
          flowStageLabel: 'Pending Acceptance',
          rejectedPartnerIds: combinedRejected,
          lastDispatchedAtIso: nowIso,
          acceptDeadlineIso: freshDeadlineIso,
        };
        return localUpdatedOrder;
      }),
    }));

    markOrderPassedLocally(cleanOrderId, combinedRejected);

    if (
      localUpdatedOrder &&
      (localUpdatedOrder.bookingStatus === 'accepted' ||
        localUpdatedOrder.bookingStatus === 'completed' ||
        localUpdatedOrder.bookingStatus === 'cancelled' ||
        localUpdatedOrder.flowStageIndex > 0)
    ) {
      return { ok: true, reassigned: false, order: localUpdatedOrder };
    }

    // Persist Pass permanently in Firestore `orders/{orderId}.passedBy` & `bookings/{bookingId}.passedBy`
    await passOrderInFirestore({
      orderId: cleanOrderId,
      partnerAliases: combinedRejected,
    });

    let serverResultOrder: ServiceFinanceOrderRecord | undefined;
    let serverReassigned = false;

    try {
      const res = await fetch(`/api/service-orders/${encodeURIComponent(cleanOrderId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'partner_decline',
          partnerId: cleanPartnerId,
          rejectedPartnerIds: combinedRejected,
        }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          reassigned?: boolean;
          order?: ServiceFinanceOrderRecord;
        } | null;
        if (data?.order) {
          serverResultOrder = data.order;
          serverReassigned = Boolean(data.reassigned && data.order.partnerId);
          const srvRejected = Array.isArray(data.order.rejectedPartnerIds)
            ? data.order.rejectedPartnerIds.map((id) => String(id).trim()).filter(Boolean)
            : [];
          combinedRejected = Array.from(new Set([...combinedRejected, ...srvRejected]));
        }
      }
    } catch {
      // fallback locally if offline
    }

    if (serverReassigned && serverResultOrder) {
      const mergedOrder: ServiceFinanceOrderRecord = {
        ...serverResultOrder,
        bookingStatus: 'pending',
        flowStageIndex: 0,
        rejectedPartnerIds: combinedRejected,
        lastDispatchedAtIso: serverResultOrder.lastDispatchedAtIso || nowIso,
        acceptDeadlineIso:
          serverResultOrder.acceptDeadlineIso && Date.parse(serverResultOrder.acceptDeadlineIso) > Date.now()
            ? serverResultOrder.acceptDeadlineIso
            : freshDeadlineIso,
      };
      updateServiceFinanceState((prev) => {
        const exists = prev.orders.some((o) => o.id === mergedOrder.id);
        return {
          ...prev,
          orders: exists
            ? prev.orders.map((o) => (o.id === mergedOrder.id ? mergedOrder : o))
            : [mergedOrder, ...prev.orders],
        };
      });
      mirrorBookingReassignmentToStores(cleanOrderId, {
        partnerId: mergedOrder.partnerId || '',
        partnerName: mergedOrder.partnerName || 'Next Online Partner',
        rejectedPartnerIds: combinedRejected,
        acceptDeadlineIso: mergedOrder.acceptDeadlineIso || freshDeadlineIso,
        lastDispatchedAtIso: mergedOrder.lastDispatchedAtIso || nowIso,
      });
      return { ok: true, reassigned: true, order: mergedOrder };
    }

    // Client-side fallback partner resolution (covers Firestore/admin providers/local Home Service partners/offline)
    const refOrder = serverResultOrder || localUpdatedOrder;
    let nextPartnerId = '';
    let nextPartnerName = 'Searching nearby Partner...';
    let locallyReassigned = false;

    if (refOrder) {
      const resolvedNext = resolveAssignedPartner({
        serviceId: refOrder.rawServiceId || refOrder.serviceId,
        countryCode: refOrder.countryCode || refOrder.orderCountry,
        orderCountry: refOrder.orderCountry,
        city: refOrder.orderCity,
        address: refOrder.customerAddress,
        lat: refOrder.customerLat,
        lng: refOrder.customerLng,
        specialtyHint: refOrder.category || refOrder.summary,
        vehicleType: refOrder.vehicleType,
        excludedPartnerIds: combinedRejected,
      });
      if (
        resolvedNext.matched &&
        resolvedNext.partnerId &&
        !combinedRejected.includes(resolvedNext.partnerId)
      ) {
        nextPartnerId = resolvedNext.partnerId;
        nextPartnerName = resolvedNext.partnerName || 'Next Online Partner';
        locallyReassigned = true;
      } else if (
        (refOrder.rawServiceId || refOrder.serviceId) === 'homeservices' &&
        Array.isArray(options?.fallbackPartners)
      ) {
        const targetIso = inferCountryIso({ countryCode: refOrder.countryCode || 'AE', fallback: 'AE' });
        const fallbackCand = options.fallbackPartners.find((fp) => {
          if (!fp?.id || combinedRejected.includes(fp.id)) return false;
          if (fp.availability && fp.availability !== 'Online') return false;
          if (fp.countryCode && inferCountryIso({ countryCode: fp.countryCode }) !== targetIso) return false;
          const candSkills = (fp as { skill?: string; skills?: string[]; specialty?: string }).skills ||
            (fp as { skill?: string }).skill ||
            (fp as { specialty?: string }).specialty;
          if (candSkills && !homeServiceSkillsMatch(candSkills, `${refOrder.category || ''} ${refOrder.summary || ''}`.trim())) {
            return false;
          }
          return true;
        });
        if (fallbackCand) {
          nextPartnerId = fallbackCand.id;
          nextPartnerName = fallbackCand.name || 'Next Online Partner';
          locallyReassigned = true;
        }
      }
    }

    let finalOrder: ServiceFinanceOrderRecord | undefined;
    updateServiceFinanceState((prev) => {
      const target = prev.orders.find((o) => o.id === cleanOrderId) || refOrder;
      if (!target) return prev;
      finalOrder = {
        ...target,
        bookingStatus: 'pending',
        flowStageIndex: 0,
        flowStageLabel: 'Pending Acceptance',
        partnerId: nextPartnerId,
        partnerName: nextPartnerName,
        rejectedPartnerIds: combinedRejected,
        lastDispatchedAtIso: nowIso,
        acceptDeadlineIso: freshDeadlineIso,
      };
      const exists = prev.orders.some((o) => o.id === cleanOrderId);
      return {
        ...prev,
        orders: exists
          ? prev.orders.map((o) => (o.id === cleanOrderId ? finalOrder! : o))
          : [finalOrder, ...prev.orders],
      };
    });

    if (finalOrder && locallyReassigned) {
      patchServiceOrderOnServer(finalOrder);
    }
    mirrorBookingReassignmentToStores(cleanOrderId, {
      partnerId: nextPartnerId,
      partnerName: nextPartnerName,
      rejectedPartnerIds: combinedRejected,
      acceptDeadlineIso: freshDeadlineIso,
      lastDispatchedAtIso: nowIso,
    });

    return { ok: true, reassigned: locallyReassigned, order: finalOrder };
  })();

  inFlightDeclineReassignMap.set(dedupKey, run);
  try {
    return await run;
  } finally {
    window.setTimeout(() => {
      if (inFlightDeclineReassignMap.get(dedupKey) === run) {
        inFlightDeclineReassignMap.delete(dedupKey);
      }
    }, 3000);
  }
}

export function cancelFinanceOrder(params: {
  orderId: string;
  cancelledBy: 'customer' | 'partner' | 'admin';
  reason?: string;
}): ServiceFinanceState & { ok: boolean; error?: string } {
  silencePartnerOrderRing(params.orderId);
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === params.orderId);
  const nowIso = new Date().toISOString();
  const cleanReason =
    params.reason?.trim() ||
    (params.cancelledBy === 'customer'
      ? 'Cancelled by Customer'
      : params.cancelledBy === 'admin'
        ? 'Cancelled by Admin'
        : 'Cancelled by Partner');

  if (!target) {
    mirrorBookingDecisionToStores(params.orderId, 'cancelled', {
      cancelledAt: nowIso,
      cancelledBy: params.cancelledBy,
      cancelReason: cleanReason,
    });
    return { ...prevState, ok: true };
  }

  if (target.bookingStatus === 'cancelled') {
    return { ...prevState, ok: true };
  }

  const nextState = updateServiceFinanceState((prev) => {
    const accounts = { ...(prev.udhaarAccounts || {}) };
    const nextOrders = prev.orders.map((ord) => {
      if (ord.id !== params.orderId) return ord;

      const existingAcct = findPartnerUdhaarAccount(prev, {
        serviceId: ord.serviceId,
        partnerId: ord.partnerId,
        partnerName: ord.partnerName,
      });
      if (existingAcct) {
        const acct = { ...existingAcct };
        acct.totalCommissionEarnedByEats = roundMoney(
          Math.max(0, acct.totalCommissionEarnedByEats - (ord.eatsCommissionAmount || 0))
        );
        if ((ord.udhaarAddedAmount ?? 0) > 0) {
          const added = ord.udhaarAddedAmount || 0;
          acct.udhaarBalance = roundMoney(Math.max(0, acct.udhaarBalance - added));
          acct.totalUdhaarIncurred = roundMoney(Math.max(0, acct.totalUdhaarIncurred - added));
          acct.isBlocked = acct.udhaarBalance > UDHAAR_BLOCK_THRESHOLD;
        }
        acct.updatedAtIso = nowIso;
        accounts[acct.partnerKey] = acct;
      }

      return {
        ...ord,
        bookingStatus: 'cancelled' as BookingDecisionStatus,
        flowStageLabel: 'Cancelled',
        cancelledAt: nowIso,
        cancelledBy: params.cancelledBy,
        cancelReason: cleanReason,
        udhaarAddedAmount: 0,
        payoutStatus: 'Refunded' as OrderPayoutStatus,
      };
    });

    return {
      ...prev,
      orders: nextOrders,
      udhaarAccounts: accounts,
    };
  });

  const updatedCancelledOrd = nextState.orders.find((o) => o.id === params.orderId);
  if (updatedCancelledOrd) {
    patchServiceOrderOnServer(updatedCancelledOrd);
  }

  mirrorBookingDecisionToStores(params.orderId, 'cancelled', {
    cancelledAt: nowIso,
    cancelledBy: params.cancelledBy,
    cancelReason: cleanReason,
  });

  return { ...nextState, ok: true };
}

export type AdminGranularPaymentMethod =
  | 'Cash'
  | 'Card'
  | 'Bank'
  | 'JazzCash'
  | 'Easypaisa'
  | 'Online';

export function getAdminOrderPaymentMethod(
  ordOrMethod:
    | Pick<ServiceFinanceOrderRecord, 'collectedPaymentType' | 'paymentMethod'>
    | string
    | undefined
): AdminGranularPaymentMethod {
  const raw =
    typeof ordOrMethod === 'string'
      ? ordOrMethod
      : String(ordOrMethod?.paymentMethod || '');
  const lower = raw.trim().toLowerCase();
  const collected =
    typeof ordOrMethod === 'object' && ordOrMethod
      ? ordOrMethod.collectedPaymentType
      : undefined;

  if (lower.includes('jazzcash') || lower.includes('jazz cash')) return 'JazzCash';
  if (lower.includes('easypaisa') || lower.includes('easy paisa')) return 'Easypaisa';
  if (isCashPaymentMethod(raw) || lower.includes('cash') || lower === 'cod') return 'Cash';
  if (
    lower.includes('bank') ||
    lower.includes('raast') ||
    lower.includes('iban') ||
    lower.includes('wire')
  ) {
    return 'Bank';
  }
  if (/card|visa|mastercard|paypak|apple pay/i.test(lower)) return 'Card';
  if (collected === 'CASH') return 'Cash';
  if (collected === 'CARD') return 'Card';
  return 'Online';
}

export function getOrderBalanceToPay(ord: ServiceFinanceOrderRecord): number {
  if (ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded') return 0;
  const method = getAdminOrderPaymentMethod(ord);
  if (method === 'Cash') {
    const clearLabel = getOrderPaymentClearLabel(ord);
    if (ord.companyCommissionPaid || clearLabel === 'Clear') return 0;
    return roundMoney(Math.max(0, Number(ord.eatsCommissionAmount || 0)));
  }
  return getOrderPayoutProgress(ord).remainingAmount;
}

export function getOrderPaymentBadgeType(
  ord: Pick<ServiceFinanceOrderRecord, 'collectedPaymentType' | 'paymentMethod'>
): CollectedPaymentType {
  if (ord.collectedPaymentType === 'CASH' || ord.collectedPaymentType === 'CARD' || ord.collectedPaymentType === 'ONLINE') {
    return ord.collectedPaymentType;
  }
  if (isCashPaymentMethod(ord.paymentMethod)) return 'CASH';
  if (/card|apple pay/i.test(ord.paymentMethod || '')) return 'CARD';
  return 'ONLINE';
}

export function getOrderPaymentClearLabel(
  ord: Pick<
    ServiceFinanceOrderRecord,
    | 'paymentClearStatus'
    | 'bookingStatus'
    | 'payoutStatus'
    | 'collectedPaymentType'
    | 'paymentMethod'
    | 'flowStageIndex'
    | 'platformCollectedByEats'
  >
): PaymentClearStatus {
  if (ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded') return 'Refunded';
  if (ord.paymentClearStatus === 'Clear') return 'Clear';
  if (ord.payoutStatus === 'Paid to Bank' || ord.payoutStatus === 'In Partner Wallet' || ord.payoutStatus === 'Scheduled Weekly Bank') {
    return 'Clear';
  }
  if (ord.payoutStatus === '3-Day Return Hold' || ord.payoutStatus === 'Hold Pending Release') {
    return 'On Hold';
  }
  const payType = getOrderPaymentBadgeType(ord);
  const done = ord.bookingStatus === 'completed' || (ord.flowStageIndex ?? 0) >= 5;
  if (payType === 'CASH' && (done || ord.payoutStatus === 'Cash Udhaar Recorded')) {
    return 'Pending Cash Settlement';
  }
  if (done && ord.platformCollectedByEats && payType !== 'CASH') {
    return 'Clear';
  }
  return ord.paymentClearStatus || 'Pending';
}

export function getOrderServiceDisplayLabel(
  ord: Pick<ServiceFinanceOrderRecord, 'serviceId' | 'rawServiceId'>
): string {
  if ((ord.rawServiceId || '').toLowerCase() === 'taxi') return 'Taxi Service';
  switch (ord.serviceId) {
    case 'drive':
      return 'Smart Drive';
    case 'eats':
      return 'EATS Delivery';
    case 'mart':
      return 'MART Delivery';
    case 'marketplace':
      return 'Marketplace Delivery';
    case 'homeservices':
      return 'Home Service';
    case 'spa':
      return 'SPA Center';
    default:
      return String(ord.serviceId || 'Service').toUpperCase();
  }
}

export function advanceFinanceOrderFlow(
  orderId: string,
  options?: {
    otpCode?: string;
    forceComplete?: boolean;
    forceReleaseHold?: boolean;
    markCashCollected?: boolean;
  }
): ServiceFinanceState & { ok: boolean; error?: string } {
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === orderId);
  if (!target) {
    return { ...prevState, ok: false, error: 'Order not found in finance ledger.' };
  }
  if (target.bookingStatus === 'cancelled' || target.payoutStatus === 'Refunded') {
    return { ...prevState, ok: false, error: 'Cancelled order cannot be advanced.' };
  }

  const rule = prevState.rules[target.serviceId] ?? getServiceRule(target.rawServiceId || target.serviceId);
  const maxIndex = Math.max(0, rule.flowSteps.length - 1);
  const nextIndex = options?.forceComplete
    ? maxIndex
    : Math.min(maxIndex, target.flowStageIndex + 1);
  const isFinal = nextIndex === maxIndex;

  const targetSvc = normalizePartnerServiceKey(target.rawServiceId || target.serviceId);
  if (
    !options?.forceComplete &&
    (target.bookingStatus === 'pending' || target.flowStageIndex === 0) &&
    isSingleOrderRideServiceKey(targetSvc)
  ) {
    const blockingOrder = findActiveIncompleteRideOrder(
      prevState.orders,
      targetSvc,
      target.partnerId,
      target.partnerName,
      orderId
    );
    if (blockingOrder) {
      return {
        ...prevState,
        ok: false,
        error: `${SINGLE_ACTIVE_ORDER_LOCK_ERROR} (Active #${blockingOrder.id})`,
      };
    }
  }

  const nowIso = new Date().toISOString();
  let finalDecision: BookingDecisionStatus = 'accepted';

  const nextState = updateServiceFinanceState((prev) => {
    let accounts = { ...(prev.udhaarAccounts || {}) };
    const nextOrders = prev.orders.map((order) => {
      if (order.id !== orderId) return order;
      const r = prev.rules[order.serviceId] ?? getServiceRule(order.rawServiceId || order.serviceId);
      const maxIdx = Math.max(0, r.flowSteps.length - 1);
      const computedNextIdx = options?.forceComplete
        ? maxIdx
        : Math.min(maxIdx, order.flowStageIndex + 1);
      const computedLabel = getLiveTrackingStepLabel(
        order.rawServiceId || order.serviceId,
        computedNextIdx,
        r.flowSteps[computedNextIdx] || order.flowStageLabel
      );
      const isSpaOrd = isSpaServiceId(order.rawServiceId || order.serviceId);
      const finalStep = computedNextIdx === maxIdx;
      const computedDecision: BookingDecisionStatus =
        computedNextIdx === 0
          ? 'pending'
          : finalStep
            ? 'completed'
            : computedNextIdx >= 2
              ? 'in_progress'
              : 'accepted';
      finalDecision = computedDecision;

      const recomputedSplit = calculateConfiguredCommissionSplit(
        order.rawServiceId || order.serviceId,
        order.amount,
        order.commissionPct,
        prev
      );

      const updatedBase: ServiceFinanceOrderRecord = {
        ...order,
        commissionPct: finalStep ? recomputedSplit.commissionPct : order.commissionPct,
        eatsCommissionAmount: finalStep ? recomputedSplit.eatsCommissionAmount : order.eatsCommissionAmount,
        partnerEarningAmount: finalStep ? recomputedSplit.partnerEarningAmount : order.partnerEarningAmount,
        flowStageIndex: computedNextIdx,
        flowStageLabel: computedLabel,
        bookingStatus: computedDecision,
        acceptedAt: order.acceptedAt || (computedNextIdx >= 1 ? nowIso : undefined),
        ...(isSpaOrd && computedNextIdx === 4
          ? { serviceStartedAtIso: order.serviceStartedAtIso || nowIso }
          : isSpaOrd && computedNextIdx < 4
            ? { serviceStartedAtIso: undefined }
            : {}),
        stageTimestamps: {
          ...(order.stageTimestamps || {}),
          [computedNextIdx]: nowIso,
        },
        otpVerified:
          finalStep && options?.otpCode && options.otpCode.trim() === order.deliveryOtp
            ? true
            : order.otpVerified,
      };

      if (finalStep || options?.markCashCollected) {
        const settled = settleCompletedOrderWithUdhaar(updatedBase, r, accounts, {
          forceReleaseHold: options?.forceReleaseHold,
          forceCashPayment: options?.markCashCollected,
        });
        accounts = settled.updatedAccounts;
        const resolvedType = options?.markCashCollected
          ? 'CASH'
          : getOrderPaymentBadgeType(settled.updatedOrder);
        const resolvedClear: PaymentClearStatus =
          settled.updatedOrder.payoutStatus === '3-Day Return Hold' ||
          settled.updatedOrder.payoutStatus === 'Hold Pending Release'
            ? 'On Hold'
            : resolvedType === 'CASH'
              ? 'Pending Cash Settlement'
              : 'Clear';
        return {
          ...settled.updatedOrder,
          collectedPaymentType: settled.updatedOrder.collectedPaymentType || resolvedType,
          paymentClearStatus: resolvedClear,
          ...(finalStep ? { paymentCollectedAtIso: settled.updatedOrder.paymentCollectedAtIso || nowIso } : {}),
        };
      }

      return updatedBase;
    });

    return {
      ...prev,
      orders: nextOrders,
      udhaarAccounts: accounts,
    };
  });

  let updatedOrd = nextState.orders.find((o) => o.id === orderId);
  if (updatedOrd) {
    if (updatedOrd.flowStageIndex >= 1 && updatedOrd.flowStageIndex < 5) {
      updatedOrd = dispatchFinanceOrderToDeliveryBoy(updatedOrd);
    }
    patchServiceOrderOnServer(updatedOrd);
    ensureOrderGroupChatRoom({
      orderId: updatedOrd.id,
      serviceId: updatedOrd.serviceId,
      customerName: updatedOrd.customerName,
      partnerId: updatedOrd.partnerId,
      partnerName: updatedOrd.partnerName,
      riderId: updatedOrd.assignedRiderId,
      riderName: updatedOrd.assignedRiderName,
      riderMobile: updatedOrd.assignedRiderMobile,
      orderSummary: updatedOrd.summary,
      orderStatus: updatedOrd.flowStageLabel,
      countryCode: updatedOrd.countryCode,
    });
  }
  mirrorBookingDecisionToStores(orderId, finalDecision, { acceptedAt: nowIso });
  return { ...safeReadFinance(), ok: true };
}

export function setOrderLiveTrackingStage(
  orderId: string,
  stageIndex: number,
  options?: { otpCode?: string; partnerName?: string }
): ServiceFinanceState & { ok: boolean; error?: string } {
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === orderId);
  if (!target) {
    return { ...prevState, ok: false, error: 'Order not found.' };
  }
  if (target.bookingStatus === 'cancelled' || target.bookingStatus === 'completed' || target.payoutStatus === 'Refunded') {
    return { ...prevState, ok: false, error: 'Completed or cancelled order stage cannot be changed.' };
  }
  const clampedIdx = Math.max(0, Math.min(5, Math.round(stageIndex)));
  if (clampedIdx < (target.flowStageIndex ?? 0)) {
    return { ...prevState, ok: false, error: 'Order stage cannot move backwards. Follow stages in sequence.' };
  }
  if (clampedIdx === 5) {
    return advanceFinanceOrderFlow(orderId, {
      forceComplete: true,
      otpCode: options?.otpCode,
    });
  }
  const targetSvc = normalizePartnerServiceKey(target.rawServiceId || target.serviceId);
  if (
    clampedIdx >= 1 &&
    (target.bookingStatus === 'pending' || target.flowStageIndex === 0) &&
    isSingleOrderRideServiceKey(targetSvc)
  ) {
    const blockingOrder = findActiveIncompleteRideOrder(
      prevState.orders,
      targetSvc,
      target.partnerId,
      options?.partnerName || target.partnerName,
      orderId
    );
    if (blockingOrder) {
      return {
        ...prevState,
        ok: false,
        error: `${SINGLE_ACTIVE_ORDER_LOCK_ERROR} (Active #${blockingOrder.id})`,
      };
    }
  }
  const nowIso = new Date().toISOString();
  const nextLabel = getLiveTrackingStepLabel(
    target.rawServiceId || target.serviceId,
    clampedIdx,
    'Order Placed'
  );
  const isSpaOrd = isSpaServiceId(target.rawServiceId || target.serviceId);
  const nextDecision: BookingDecisionStatus =
    clampedIdx === 0 ? 'pending' : clampedIdx === 1 ? 'accepted' : 'in_progress';

  const nextState = updateServiceFinanceState((prev) => ({
    ...prev,
    orders: prev.orders.map((ord) =>
      ord.id === orderId
        ? {
            ...ord,
            flowStageIndex: clampedIdx,
            flowStageLabel: nextLabel,
            bookingStatus: nextDecision,
            partnerName: options?.partnerName?.trim() || ord.partnerName,
            acceptedAt: ord.acceptedAt || (clampedIdx >= 1 ? nowIso : undefined),
            ...(isSpaOrd && clampedIdx === 4
              ? { serviceStartedAtIso: ord.serviceStartedAtIso || nowIso }
              : isSpaOrd && clampedIdx < 4
                ? { serviceStartedAtIso: undefined }
                : {}),
            stageTimestamps: {
              ...(ord.stageTimestamps || {}),
              [clampedIdx]: nowIso,
            },
          }
        : ord
    ),
  }));

  let updatedOrd = nextState.orders.find((o) => o.id === orderId);
  if (updatedOrd) {
    if (clampedIdx >= 1 && clampedIdx < 5) {
      updatedOrd = dispatchFinanceOrderToDeliveryBoy(updatedOrd);
    }
    patchServiceOrderOnServer(updatedOrd);
    ensureOrderGroupChatRoom({
      orderId: updatedOrd.id,
      serviceId: updatedOrd.serviceId,
      customerName: updatedOrd.customerName,
      partnerId: updatedOrd.partnerId,
      partnerName: updatedOrd.partnerName,
      riderId: updatedOrd.assignedRiderId,
      riderName: updatedOrd.assignedRiderName,
      riderMobile: updatedOrd.assignedRiderMobile,
      orderSummary: updatedOrd.summary,
      orderStatus: updatedOrd.flowStageLabel,
      countryCode: updatedOrd.countryCode,
    });
  }
  mirrorBookingDecisionToStores(orderId, nextDecision, {
    acceptedAt: nowIso,
    partnerName: updatedOrd?.partnerName,
  });
  return { ...safeReadFinance(), ok: true };
}

export function completeFinanceOrderWithPayment(params: {
  orderId: string;
  collectedPaymentType: CollectedPaymentType;
  otpCode?: string;
  partnerName?: string;
  forceReleaseHold?: boolean;
}): ServiceFinanceState & { ok: boolean; error?: string; order?: ServiceFinanceOrderRecord } {
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === params.orderId);
  if (!target) {
    return { ...prevState, ok: false, error: 'Order not found in finance ledger.' };
  }
  if (target.bookingStatus === 'cancelled' || target.payoutStatus === 'Refunded') {
    return { ...prevState, ok: false, error: 'Cancelled order cannot be completed.' };
  }
  const nowIso = new Date().toISOString();
  const nextPaymentMethod: PaymentMethodOption =
    params.collectedPaymentType === 'CASH'
      ? 'Cash'
      : params.collectedPaymentType === 'CARD'
        ? 'Card'
        : 'Wallet';
  const isCash = params.collectedPaymentType === 'CASH';

  const nextState = updateServiceFinanceState((prev) => {
    let accounts = { ...(prev.udhaarAccounts || {}) };
    const nextOrders = prev.orders.map((order) => {
      if (order.id !== params.orderId) return order;
      const r = prev.rules[order.serviceId] ?? getServiceRule(order.rawServiceId || order.serviceId);

      // Reverse any prior Udhaar debit if switching from CASH -> CARD/ONLINE
      if (!isCash && (order.udhaarAddedAmount ?? 0) > 0) {
        const existingAcct = findPartnerUdhaarAccount(
          { ...prev, udhaarAccounts: accounts },
          { serviceId: order.serviceId, partnerId: order.partnerId, partnerName: order.partnerName }
        );
        if (existingAcct) {
          const revAmt = order.udhaarAddedAmount || 0;
          accounts[existingAcct.partnerKey] = {
            ...existingAcct,
            udhaarBalance: roundMoney(Math.max(0, existingAcct.udhaarBalance - revAmt)),
            totalUdhaarIncurred: roundMoney(Math.max(0, existingAcct.totalUdhaarIncurred - revAmt)),
            isBlocked: roundMoney(Math.max(0, existingAcct.udhaarBalance - revAmt)) > UDHAAR_BLOCK_THRESHOLD,
            updatedAtIso: nowIso,
          };
        }
      }

      const completedSplit = calculateConfiguredCommissionSplit(
        order.rawServiceId || order.serviceId,
        order.amount,
        order.commissionPct,
        prev
      );

      const preparedOrder: ServiceFinanceOrderRecord = {
        ...order,
        commissionPct: completedSplit.commissionPct,
        eatsCommissionAmount: completedSplit.eatsCommissionAmount,
        partnerEarningAmount: completedSplit.partnerEarningAmount,
        paymentMethod: nextPaymentMethod,
        collectedPaymentType: params.collectedPaymentType,
        paymentCollectedAtIso: nowIso,
        collectedByPartnerName: params.partnerName?.trim() || order.partnerName,
        platformCollectedByEats: !isCash,
        collectionMode: isCash ? 'cash_in_hand' : 'online_to_eats',
        udhaarAddedAmount: isCash ? order.udhaarAddedAmount : 0,
        payoutStatus: !isCash && order.payoutStatus === 'Cash Udhaar Recorded' ? 'Pending Escrow' : order.payoutStatus,
        flowStageIndex: 5,
        flowStageLabel: getLiveTrackingStepLabel(order.rawServiceId || order.serviceId, 5),
        bookingStatus: 'completed',
        acceptedAt: order.acceptedAt || nowIso,
        deliveredAt: order.deliveredAt || nowIso.slice(0, 10),
        stageTimestamps: {
          ...(order.stageTimestamps || {}),
          5: nowIso,
        },
        otpVerified:
          params.otpCode && params.otpCode.trim() === order.deliveryOtp
            ? true
            : order.otpVerified,
      };

      const settled = settleCompletedOrderWithUdhaar(preparedOrder, r, accounts, {
        forceReleaseHold: params.forceReleaseHold,
        forceCashPayment: isCash,
      });
      accounts = settled.updatedAccounts;

      const resolvedClearStatus: PaymentClearStatus =
        settled.updatedOrder.payoutStatus === '3-Day Return Hold' ||
        settled.updatedOrder.payoutStatus === 'Hold Pending Release'
          ? 'On Hold'
          : isCash
            ? 'Pending Cash Settlement'
            : 'Clear';

      return {
        ...settled.updatedOrder,
        collectedPaymentType: params.collectedPaymentType,
        paymentClearStatus: resolvedClearStatus,
        paymentCollectedAtIso: nowIso,
        collectedByPartnerName: params.partnerName?.trim() || order.partnerName,
      };
    });

    return {
      ...prev,
      orders: nextOrders,
      udhaarAccounts: accounts,
    };
  });

  const updatedOrd = nextState.orders.find((o) => o.id === params.orderId);
  if (updatedOrd) {
    patchServiceOrderOnServer(updatedOrd);
    ensureOrderGroupChatRoom({
      orderId: updatedOrd.id,
      serviceId: updatedOrd.serviceId,
      customerName: updatedOrd.customerName,
      partnerId: updatedOrd.partnerId,
      partnerName: updatedOrd.partnerName,
      riderId: updatedOrd.assignedRiderId,
      riderName: updatedOrd.assignedRiderName,
      riderMobile: updatedOrd.assignedRiderMobile,
      orderSummary: updatedOrd.summary,
      orderStatus: updatedOrd.flowStageLabel || 'Delivered / Completed',
      countryCode: updatedOrd.countryCode,
    });
  }
  mirrorBookingDecisionToStores(params.orderId, 'completed', {
    acceptedAt: nowIso,
    partnerName: updatedOrd?.partnerName,
  });
  return { ...nextState, ok: true, order: updatedOrd };
}

export function adminSetOrderPaymentClearStatus(
  orderId: string,
  clearStatus: 'Clear' | 'Pending Cash Settlement' | 'Pending',
  note?: string
): ServiceFinanceState & { ok: boolean; error?: string } {
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === orderId);
  if (!target) {
    return { ...prevState, ok: false, error: 'Order not found.' };
  }
  const nowIso = new Date().toISOString();

  const nextState = updateServiceFinanceState((prev) => {
    const accounts = { ...(prev.udhaarAccounts || {}) };
    const nextOrders = prev.orders.map((ord) => {
      if (ord.id !== orderId) return ord;

      // If Admin marks a Cash Udhaar order as Clear, reduce partner's Udhaar for this order
      if (clearStatus === 'Clear' && (ord.udhaarAddedAmount ?? 0) > 0) {
        const acct = findPartnerUdhaarAccount(
          { ...prev, udhaarAccounts: accounts },
          { serviceId: ord.serviceId, partnerId: ord.partnerId, partnerName: ord.partnerName }
        );
        if (acct && acct.udhaarBalance > 0) {
          const settleAmt = roundMoney(Math.min(acct.udhaarBalance, ord.udhaarAddedAmount || 0));
          const nextBal = roundMoney(Math.max(0, acct.udhaarBalance - settleAmt));
          accounts[acct.partnerKey] = {
            ...acct,
            udhaarBalance: nextBal,
            totalUdhaarRepaid: roundMoney(acct.totalUdhaarRepaid + settleAmt),
            isBlocked: nextBal > UDHAAR_BLOCK_THRESHOLD,
            updatedAtIso: nowIso,
            entries: [
              {
                id: `CLR-${ord.id}-${Date.now()}`,
                type: 'direct_payment',
                orderId: ord.id,
                amount: settleAmt,
                paymentMethod: 'Admin Cleared',
                note: note?.trim() || `Admin marked Cash Order #${ord.id} Payment Clear`,
                createdAt: formatDisplayTimestamp(nowIso),
                createdAtIso: nowIso,
              },
              ...acct.entries,
            ],
          };
        }
      }

      const nextPayoutStatus: OrderPayoutStatus =
        clearStatus === 'Clear'
          ? ord.payoutStatus === 'Cash Udhaar Recorded' ||
            ord.payoutStatus === 'Pending Escrow' ||
            ord.payoutStatus === '3-Day Return Hold' ||
            ord.payoutStatus === 'Hold Pending Release'
            ? 'Paid to Bank'
            : ord.payoutStatus
          : ord.payoutStatus;

      return {
        ...ord,
        paymentClearStatus: clearStatus,
        payoutStatus: nextPayoutStatus,
        ...(clearStatus === 'Clear' ? { holdDaysRemaining: 0 } : {}),
      };
    });

    return {
      ...prev,
      orders: nextOrders,
      udhaarAccounts: accounts,
    };
  });

  const updatedOrd = nextState.orders.find((o) => o.id === orderId);
  if (updatedOrd) {
    patchServiceOrderOnServer(updatedOrd);
  }
  return { ...nextState, ok: true };
}

export function startSpaTimedService(
  orderId: string
): ServiceFinanceState & { ok: boolean; startedAtIso?: string; error?: string } {
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === orderId);
  if (!target) {
    return { ...prevState, ok: false, error: 'Order not found.' };
  }
  if (target.bookingStatus === 'cancelled' || target.bookingStatus === 'completed') {
    return { ...prevState, ok: false, error: 'Order is already closed.' };
  }

  const nowIso = new Date().toISOString();
  const nextState = updateServiceFinanceState((prev) => ({
    ...prev,
    orders: prev.orders.map((ord) =>
      ord.id === orderId
        ? {
            ...ord,
            flowStageIndex: 4,
            flowStageLabel: SPA_LIVE_TRACKING_STEPS[4],
            bookingStatus: 'in_progress' as BookingDecisionStatus,
            acceptedAt: ord.acceptedAt || nowIso,
            serviceStartedAtIso:
              ord.flowStageIndex >= 4 && ord.serviceStartedAtIso
                ? ord.serviceStartedAtIso
                : nowIso,
            stageTimestamps: {
              ...(ord.stageTimestamps || {}),
              4: nowIso,
            },
          }
        : ord
    ),
  }));

  if (typeof window !== 'undefined') {
    try {
      const rawSpa = window.localStorage.getItem('sc_spa_bookings_v1');
      if (rawSpa) {
        const list = JSON.parse(rawSpa) as Array<Record<string, unknown>>;
        const nextSpa = list.map((b) =>
          b.id === orderId
            ? {
                ...b,
                status: 'in-session',
                serviceStartedAtIso: (b.serviceStartedAtIso as string) || nowIso,
              }
            : b
        );
        window.localStorage.setItem('sc_spa_bookings_v1', JSON.stringify(nextSpa));
      }
    } catch {
      // ignore storage errors
    }
  }

  const updated = nextState.orders.find((o) => o.id === orderId);
  if (updated) patchServiceOrderOnServer(updated);
  mirrorBookingDecisionToStores(orderId, 'in_progress', { acceptedAt: nowIso });
  return { ...nextState, ok: true, startedAtIso: nowIso };
}

export function assignSpaOrderTherapist(
  orderId: string,
  therapist: {
    name: string;
    gender: 'Female' | 'Male' | 'Shemale / Other';
    role: string;
    photoUrl?: string;
  }
): void {
  const nextState = updateServiceFinanceState((prev) => ({
    ...prev,
    orders: prev.orders.map((ord) =>
      ord.id === orderId
        ? {
            ...ord,
            therapistName: therapist.name,
            therapistGender: therapist.gender,
            therapistRole: therapist.role,
            ...(therapist.photoUrl ? { therapistPhoto: therapist.photoUrl } : {}),
          }
        : ord
    ),
  }));

  if (typeof window !== 'undefined') {
    try {
      const rawSpa = window.localStorage.getItem('sc_spa_bookings_v1');
      if (rawSpa) {
        const list = JSON.parse(rawSpa) as Array<Record<string, unknown>>;
        const nextSpa = list.map((b) =>
          b.id === orderId
            ? {
                ...b,
                specialistName: therapist.name,
                specialistGender: therapist.gender,
                specialistGenderPref: therapist.gender,
                specialistRole: therapist.role,
                ...(therapist.photoUrl ? { specialistPhoto: therapist.photoUrl } : {}),
              }
            : b
        );
        window.localStorage.setItem('sc_spa_bookings_v1', JSON.stringify(nextSpa));
      }
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
  }

  const updated = nextState.orders.find((o) => o.id === orderId);
  if (updated) patchServiceOrderOnServer(updated);
}

export function markSpaServiceTimeCompleted(orderId: string): void {
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === orderId);
  if (!target || target.serviceTimeCompletedAtIso || target.bookingStatus === 'completed') return;

  const nowIso = new Date().toISOString();
  const baseMins = Math.max(15, target.baseDurationMinutes || 60);
  const nextState = updateServiceFinanceState((prev) => ({
    ...prev,
    orders: prev.orders.map((ord) =>
      ord.id === orderId
        ? {
            ...ord,
            flowStageIndex: Math.max(4, ord.flowStageIndex),
            flowStageLabel: SPA_LIVE_TRACKING_STEPS[4],
            serviceTimeCompletedAtIso: ord.serviceTimeCompletedAtIso || nowIso,
            serviceElapsedSeconds: baseMins * 60,
          }
        : ord
    ),
  }));

  if (typeof window !== 'undefined') {
    try {
      const rawSpa = window.localStorage.getItem('sc_spa_bookings_v1');
      if (rawSpa) {
        const list = JSON.parse(rawSpa) as Array<Record<string, unknown>>;
        const nextSpa = list.map((b) =>
          b.id === orderId
            ? {
                ...b,
                serviceTimeCompletedAtIso: (b.serviceTimeCompletedAtIso as string) || nowIso,
                serviceElapsedSeconds: baseMins * 60,
              }
            : b
        );
        window.localStorage.setItem('sc_spa_bookings_v1', JSON.stringify(nextSpa));
      }
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
  }

  const updated = nextState.orders.find((o) => o.id === orderId);
  if (updated) patchServiceOrderOnServer(updated);
}

export function completeSpaTimedService(
  orderId: string,
  elapsedOrOptions?:
    | number
    | {
        elapsedSecondsOverride?: number;
        collectedPaymentType?: CollectedPaymentType;
        partnerName?: string;
      }
): ServiceFinanceState & {
  ok: boolean;
  elapsedSeconds?: number;
  calculatedEarning?: number;
  error?: string;
} {
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === orderId);
  if (!target) {
    return { ...prevState, ok: false, error: 'Order not found.' };
  }
  if (target.bookingStatus === 'cancelled') {
    return { ...prevState, ok: false, error: 'Cancelled order cannot be completed.' };
  }

  const opts =
    typeof elapsedOrOptions === 'number'
      ? { elapsedSecondsOverride: elapsedOrOptions }
      : elapsedOrOptions || {};
  const nowIso = new Date().toISOString();
  const baseMins = Math.max(15, target.baseDurationMinutes || 60);
  const computedElapsed =
    typeof opts.elapsedSecondsOverride === 'number' && Number.isFinite(opts.elapsedSecondsOverride)
      ? Math.max(1, Math.round(opts.elapsedSecondsOverride))
      : target.serviceStartedAtIso
        ? Math.max(1, Math.floor((Date.now() - Date.parse(target.serviceStartedAtIso)) / 1000))
        : baseMins * 60;

  const baseTotal = target.originalAmount ?? target.amount;
  const basePartnerShare = target.originalPartnerShare ?? target.partnerEarningAmount;
  const plannedSeconds = baseMins * 60;
  const ratio = computedElapsed / plannedSeconds;
  const timedPartnerShare = roundMoney(Math.max(0.01, basePartnerShare * ratio));
  const timedTotal = roundMoney(Math.max(0.01, baseTotal * ratio));
  const timedCommission = roundMoney(Math.max(0, timedTotal - timedPartnerShare));
  const explicitPayType = opts.collectedPaymentType;
  const resolvedPayMethod: PaymentMethodOption | undefined = explicitPayType
    ? explicitPayType === 'CASH'
      ? 'Cash'
      : explicitPayType === 'CARD'
        ? 'Card'
        : 'Wallet'
    : undefined;

  const nextState = updateServiceFinanceState((prev) => {
    let accounts = { ...(prev.udhaarAccounts || {}) };
    const nextOrders = prev.orders.map((order) => {
      if (order.id !== orderId) return order;
      const r =
        prev.rules[order.serviceId] ?? getServiceRule(order.rawServiceId || order.serviceId);
      const maxIdx = Math.max(0, r.flowSteps.length - 1);
      const effectivePayType: CollectedPaymentType =
        explicitPayType || getOrderPaymentBadgeType(order);
      const isCash = effectivePayType === 'CASH';
      const updatedBase: ServiceFinanceOrderRecord = {
        ...order,
        paymentMethod: resolvedPayMethod || order.paymentMethod,
        collectedPaymentType: effectivePayType,
        paymentCollectedAtIso: nowIso,
        collectedByPartnerName: opts.partnerName?.trim() || order.partnerName,
        platformCollectedByEats: !isCash,
        collectionMode: isCash ? 'cash_in_hand' : 'online_to_eats',
        originalAmount: baseTotal,
        originalPartnerShare: basePartnerShare,
        amount: timedTotal,
        partnerEarningAmount: timedPartnerShare,
        eatsCommissionAmount: timedCommission,
        serviceStartedAtIso: order.serviceStartedAtIso || nowIso,
        serviceCompletedAtIso: nowIso,
        serviceElapsedSeconds: computedElapsed,
        timerEarningAmount: timedPartnerShare,
        flowStageIndex: maxIdx,
        flowStageLabel: getLiveTrackingStepLabel(
          order.rawServiceId || order.serviceId,
          maxIdx,
          'Completed'
        ),
        bookingStatus: 'completed' as BookingDecisionStatus,
      };
      const settled = settleCompletedOrderWithUdhaar(updatedBase, r, accounts, {
        forceCashPayment: isCash,
      });
      accounts = settled.updatedAccounts;
      const resolvedClear: PaymentClearStatus =
        settled.updatedOrder.payoutStatus === '3-Day Return Hold' ||
        settled.updatedOrder.payoutStatus === 'Hold Pending Release'
          ? 'On Hold'
          : isCash
            ? 'Pending Cash Settlement'
            : 'Clear';
      return {
        ...settled.updatedOrder,
        collectedPaymentType: effectivePayType,
        paymentClearStatus: resolvedClear,
        paymentCollectedAtIso: nowIso,
        collectedByPartnerName: opts.partnerName?.trim() || order.partnerName,
      };
    });
    return {
      ...prev,
      orders: nextOrders,
      udhaarAccounts: accounts,
    };
  });

  if (typeof window !== 'undefined') {
    try {
      const rawSpa = window.localStorage.getItem('sc_spa_bookings_v1');
      if (rawSpa) {
        const list = JSON.parse(rawSpa) as Array<Record<string, unknown>>;
        const updatedOrdForStorage = nextState.orders.find((o) => o.id === orderId);
        const nextSpa = list.map((b) =>
          b.id === orderId
            ? {
                ...b,
                status: 'completed',
                ...(resolvedPayMethod ? { payment: resolvedPayMethod } : {}),
                ...(updatedOrdForStorage?.collectedPaymentType
                  ? { collectedPaymentType: updatedOrdForStorage.collectedPaymentType }
                  : {}),
                ...(updatedOrdForStorage?.paymentClearStatus
                  ? { paymentClearStatus: updatedOrdForStorage.paymentClearStatus }
                  : {}),
                serviceCompletedAtIso: nowIso,
                serviceElapsedSeconds: computedElapsed,
                timerEarningAmount: timedPartnerShare,
              }
            : b
        );
        window.localStorage.setItem('sc_spa_bookings_v1', JSON.stringify(nextSpa));
      }
    } catch {
      // ignore storage errors
    }
  }

  const updatedOrd = nextState.orders.find((o) => o.id === orderId);
  if (updatedOrd) patchServiceOrderOnServer(updatedOrd);
  mirrorBookingDecisionToStores(orderId, 'completed', { acceptedAt: nowIso });
  return {
    ...nextState,
    ok: true,
    elapsedSeconds: computedElapsed,
    calculatedEarning: timedPartnerShare,
  };
}

export function mergeRemoteServiceOrderToFinanceLedger(
  remoteOrder: ServiceFinanceOrderRecord,
  meta?: Record<string, unknown>
): void {
  if (!remoteOrder || !remoteOrder.id || !remoteOrder.serviceId) return;
  const nowIso = new Date().toISOString();

  const state = safeReadFinance();
  const existing = state.orders.find((o) => o.id === remoteOrder.id);

  // Never regress an already accepted/in_progress/completed/cancelled order back to pending
  if (
    existing &&
    (existing.bookingStatus === 'accepted' ||
      existing.bookingStatus === 'in_progress' ||
      existing.bookingStatus === 'completed' ||
      existing.bookingStatus === 'cancelled' ||
      existing.flowStageIndex > 0) &&
    remoteOrder.bookingStatus === 'pending' &&
    remoteOrder.flowStageIndex === 0
  ) {
    return;
  }

  const changed =
    !existing ||
    existing.flowStageIndex !== remoteOrder.flowStageIndex ||
    existing.flowStageLabel !== remoteOrder.flowStageLabel ||
    existing.bookingStatus !== remoteOrder.bookingStatus ||
    existing.payoutStatus !== remoteOrder.payoutStatus ||
    existing.paymentMethod !== remoteOrder.paymentMethod ||
    existing.collectedPaymentType !== remoteOrder.collectedPaymentType ||
    existing.paymentClearStatus !== remoteOrder.paymentClearStatus ||
    existing.collectedByPartnerName !== remoteOrder.collectedByPartnerName ||
    existing.paymentCollectedAtIso !== remoteOrder.paymentCollectedAtIso ||
    existing.commissionPct !== remoteOrder.commissionPct ||
    existing.eatsCommissionAmount !== remoteOrder.eatsCommissionAmount ||
    existing.partnerEarningAmount !== remoteOrder.partnerEarningAmount ||
    existing.partnerId !== remoteOrder.partnerId ||
    existing.partnerName !== remoteOrder.partnerName ||
    existing.acceptedBy !== remoteOrder.acceptedBy ||
    existing.acceptDeadlineIso !== remoteOrder.acceptDeadlineIso ||
    existing.lastDispatchedAtIso !== remoteOrder.lastDispatchedAtIso ||
    existing.customerLat !== remoteOrder.customerLat ||
    existing.customerLng !== remoteOrder.customerLng ||
    existing.orderPhoto !== remoteOrder.orderPhoto ||
    existing.customerPhoto !== remoteOrder.customerPhoto ||
    existing.serviceStartedAtIso !== remoteOrder.serviceStartedAtIso ||
    existing.serviceTimeCompletedAtIso !== remoteOrder.serviceTimeCompletedAtIso ||
    existing.serviceCompletedAtIso !== remoteOrder.serviceCompletedAtIso ||
    existing.therapistName !== remoteOrder.therapistName ||
    existing.customerRating !== remoteOrder.customerRating ||
    existing.customerReview !== remoteOrder.customerReview ||
    existing.ratedAtIso !== remoteOrder.ratedAtIso ||
    Boolean(existing.companyCommissionPaid) !== Boolean(remoteOrder.companyCommissionPaid) ||
    existing.companyCommissionPaidAt !== remoteOrder.companyCommissionPaidAt ||
    (existing.rejectedPartnerIds?.length ?? 0) !== (remoteOrder.rejectedPartnerIds?.length ?? 0) ||
    (existing.partnerAliases?.length ?? 0) !== (remoteOrder.partnerAliases?.length ?? 0) ||
    (existing.itemPhotos?.length ?? 0) !== (remoteOrder.itemPhotos?.length ?? 0);

  if (changed) {
    updateServiceFinanceState((prev) => {
      const accounts = { ...(prev.udhaarAccounts || {}) };
      const prevMatch = prev.orders.find((o) => o.id === remoteOrder.id);
      if (
        prevMatch &&
        (prevMatch.bookingStatus === 'accepted' ||
          prevMatch.bookingStatus === 'in_progress' ||
          prevMatch.bookingStatus === 'completed' ||
          prevMatch.bookingStatus === 'cancelled' ||
          prevMatch.flowStageIndex > 0) &&
        remoteOrder.bookingStatus === 'pending' &&
        remoteOrder.flowStageIndex === 0
      ) {
        return prev;
      }
      const localPaidEntry = prev.companyCommissionSettlements?.[remoteOrder.id];
      const mergedCommissionPaid =
        remoteOrder.companyCommissionPaid !== undefined
          ? remoteOrder.companyCommissionPaid
          : prevMatch?.companyCommissionPaid ?? localPaidEntry?.paid;
      const mergedCommissionPaidAt =
        remoteOrder.companyCommissionPaidAt ||
        prevMatch?.companyCommissionPaidAt ||
        localPaidEntry?.paidAt;
      const mergedCommissionPaidBy =
        remoteOrder.companyCommissionPaidBy ||
        prevMatch?.companyCommissionPaidBy ||
        localPaidEntry?.paidBy;
      const combinedRejected = Array.from(
        new Set([
          ...(Array.isArray(prevMatch?.rejectedPartnerIds) ? prevMatch.rejectedPartnerIds : []),
          ...(Array.isArray(remoteOrder.rejectedPartnerIds) ? remoteOrder.rejectedPartnerIds : []),
        ].filter(Boolean))
      );
      const combinedAliases = Array.from(
        new Set([
          ...(Array.isArray(prevMatch?.partnerAliases) ? prevMatch.partnerAliases : []),
          ...(Array.isArray(remoteOrder.partnerAliases) ? remoteOrder.partnerAliases : []),
        ].filter(Boolean))
      );
      const prevDeadlineMs = prevMatch?.acceptDeadlineIso ? Date.parse(prevMatch.acceptDeadlineIso) : NaN;
      const remDeadlineMs = remoteOrder.acceptDeadlineIso ? Date.parse(remoteOrder.acceptDeadlineIso) : NaN;
      const bestDeadlineIso =
        Number.isFinite(remDeadlineMs) && (!Number.isFinite(prevDeadlineMs) || remDeadlineMs >= prevDeadlineMs)
          ? remoteOrder.acceptDeadlineIso
          : prevMatch?.acceptDeadlineIso || remoteOrder.acceptDeadlineIso;
      const prevDispatchMs = prevMatch?.lastDispatchedAtIso ? Date.parse(prevMatch.lastDispatchedAtIso) : NaN;
      const remDispatchMs = remoteOrder.lastDispatchedAtIso ? Date.parse(remoteOrder.lastDispatchedAtIso) : NaN;
      const bestDispatchIso =
        Number.isFinite(remDispatchMs) && (!Number.isFinite(prevDispatchMs) || remDispatchMs >= prevDispatchMs)
          ? remoteOrder.lastDispatchedAtIso
          : prevMatch?.lastDispatchedAtIso || remoteOrder.lastDispatchedAtIso;
      const mergedRemote: ServiceFinanceOrderRecord = {
        ...prevMatch,
        ...remoteOrder,
        ...(isSpaServiceId(remoteOrder.rawServiceId || remoteOrder.serviceId) &&
        remoteOrder.bookingStatus !== 'cancelled' &&
        remoteOrder.bookingStatus !== 'completed'
          ? {
              flowStageLabel: getLiveTrackingStepLabel(
                remoteOrder.rawServiceId || remoteOrder.serviceId,
                remoteOrder.flowStageIndex,
                remoteOrder.flowStageLabel
              ),
              ...(remoteOrder.flowStageIndex < 4
                ? { serviceStartedAtIso: undefined }
                : {
                    serviceStartedAtIso:
                      remoteOrder.serviceStartedAtIso ||
                      prevMatch?.serviceStartedAtIso ||
                      nowIso,
                  }),
            }
          : isSpaServiceId(remoteOrder.rawServiceId || remoteOrder.serviceId) &&
              remoteOrder.bookingStatus === 'completed'
            ? { flowStageLabel: SPA_LIVE_TRACKING_STEPS[5] }
            : {}),
        ...(bestDeadlineIso ? { acceptDeadlineIso: bestDeadlineIso } : {}),
        ...(bestDispatchIso ? { lastDispatchedAtIso: bestDispatchIso } : {}),
        ...(combinedRejected.length > 0 ? { rejectedPartnerIds: combinedRejected } : {}),
        ...(combinedAliases.length > 0 ? { partnerAliases: combinedAliases } : {}),
        ...(prevMatch?.therapistName && !remoteOrder.therapistName
          ? { therapistName: prevMatch.therapistName }
          : {}),
        ...(prevMatch?.therapistPhoto && !remoteOrder.therapistPhoto
          ? { therapistPhoto: prevMatch.therapistPhoto }
          : {}),
        ...(prevMatch?.orderPhoto && !remoteOrder.orderPhoto ? { orderPhoto: prevMatch.orderPhoto } : {}),
        ...(prevMatch?.customerPhoto && !remoteOrder.customerPhoto
          ? { customerPhoto: prevMatch.customerPhoto }
          : {}),
        ...(prevMatch?.itemPhotos?.length && !remoteOrder.itemPhotos?.length
          ? { itemPhotos: prevMatch.itemPhotos }
          : {}),
        ...(prevMatch?.customerLat !== undefined && remoteOrder.customerLat === undefined
          ? {
              customerLat: prevMatch.customerLat,
              customerLng: prevMatch.customerLng,
              hasExplicitLocation: prevMatch.hasExplicitLocation,
            }
          : {}),
        ...(remoteOrder.bookingStatus === 'pending' && prevMatch?.payoutStatus
          ? { payoutStatus: prevMatch.payoutStatus }
          : {}),
        ...(mergedCommissionPaid !== undefined
          ? { companyCommissionPaid: Boolean(mergedCommissionPaid) }
          : {}),
        ...(mergedCommissionPaidAt ? { companyCommissionPaidAt: mergedCommissionPaidAt } : {}),
        ...(mergedCommissionPaidBy ? { companyCommissionPaidBy: mergedCommissionPaidBy } : {}),
        ...(prevMatch?.customerRating && !remoteOrder.customerRating
          ? {
              customerRating: prevMatch.customerRating,
              customerReview: prevMatch.customerReview,
              ratedAtIso: prevMatch.ratedAtIso,
            }
          : {}),
      };
      if (!prevMatch) {
        const acct = ensureUdhaarAccount(
          accounts,
          remoteOrder.serviceId,
          remoteOrder.partnerId,
          remoteOrder.partnerName
        );
        const receivedNow = isOrderPaymentReceived(mergedRemote);
        const remoteComm = roundMoney(mergedRemote.eatsCommissionAmount || 0);
        const remoteNet = roundMoney(Math.max(0, (mergedRemote.amount || 0) - remoteComm));
        const shouldDebitRemoteCash =
          receivedNow &&
          !mergedRemote.companyCommissionPaid &&
          mergedRemote.payoutStatus === 'Cash Udhaar Recorded' &&
          remoteComm > 0 &&
          !acct.entries.some((e) => e.orderId === mergedRemote.id && e.type === 'cash_commission_debit');
        const addedCashDebt = shouldDebitRemoteCash
          ? roundMoney(mergedRemote.udhaarAddedAmount ?? remoteComm)
          : 0;
        const nextBal = roundMoney(acct.udhaarBalance + addedCashDebt);
        accounts[acct.partnerKey] = {
          ...acct,
          partnerName: remoteOrder.partnerName || acct.partnerName,
          udhaarBalance: nextBal,
          totalUdhaarIncurred: roundMoney(acct.totalUdhaarIncurred + addedCashDebt),
          isBlocked: nextBal > UDHAAR_BLOCK_THRESHOLD,
          totalCommissionEarnedByEats: receivedNow
            ? roundMoney(acct.totalCommissionEarnedByEats + remoteComm)
            : acct.totalCommissionEarnedByEats,
          totalPartnerNetEarned: receivedNow
            ? roundMoney(acct.totalPartnerNetEarned + remoteNet)
            : acct.totalPartnerNetEarned,
          entries:
            addedCashDebt > 0
              ? [
                  {
                    id: `UDH-SYNC-${mergedRemote.id}`,
                    type: 'cash_commission_debit',
                    orderId: mergedRemote.id,
                    amount: addedCashDebt,
                    paymentMethod: mergedRemote.paymentMethod,
                    note: `Synced Cash #${mergedRemote.id}: Commission ${addedCashDebt.toFixed(2)}`,
                    createdAt: mergedRemote.createdAt,
                    createdAtIso: mergedRemote.createdAtIso || nowIso,
                  },
                  ...acct.entries,
                ]
              : acct.entries,
          updatedAtIso: nowIso,
        };
      }
      return {
        ...prev,
        orders: [mergedRemote, ...prev.orders.filter((o) => o.id !== remoteOrder.id)],
        udhaarAccounts: accounts,
      };
    });
  }

  if (typeof window === 'undefined') return;
  const decision: BookingDecisionStatus =
    remoteOrder.bookingStatus ||
    (remoteOrder.flowStageIndex >= 5
      ? 'completed'
      : remoteOrder.flowStageIndex >= 2
        ? 'in_progress'
        : remoteOrder.flowStageIndex === 1
          ? 'accepted'
          : 'pending');

  // Ensure sc_service_orders_v1 has this order and stays up-to-date for customer/standard screens
  try {
    const rawSvc = window.localStorage.getItem('sc_service_orders_v1');
    const svcList = rawSvc ? (JSON.parse(rawSvc) as Array<Record<string, unknown>>) : [];
    const mappedSvcStatus =
      decision === 'pending'
        ? 'Pending'
        : decision === 'accepted'
          ? 'Confirmed'
          : decision === 'in_progress'
            ? 'In Progress'
            : decision === 'completed'
              ? 'Completed'
              : 'Cancelled';
    const existingSvcIdx = svcList.findIndex((x) => x.id === remoteOrder.id);
    if (existingSvcIdx === -1) {
      const entry = {
        id: remoteOrder.id,
        serviceId: remoteOrder.rawServiceId || remoteOrder.serviceId,
        serviceTitle: String((meta?.serviceTitle as string) || remoteOrder.rawServiceId || remoteOrder.serviceId).toUpperCase(),
        itemsSummary: remoteOrder.summary,
        address: remoteOrder.customerAddress || remoteOrder.countryCode,
        total: remoteOrder.amount,
        timestamp: remoteOrder.createdAt || 'Just now',
        status: mappedSvcStatus,
        ...(remoteOrder.cancelledBy ? { cancelledBy: remoteOrder.cancelledBy } : {}),
        ...(remoteOrder.cancelReason ? { cancelReason: remoteOrder.cancelReason } : {}),
      };
      window.localStorage.setItem('sc_service_orders_v1', JSON.stringify([entry, ...svcList].slice(0, 80)));
    } else if (svcList[existingSvcIdx].status !== mappedSvcStatus) {
      const updatedSvcList = svcList.map((x) =>
        x.id === remoteOrder.id
          ? {
              ...x,
              status: mappedSvcStatus,
              ...(remoteOrder.cancelledBy ? { cancelledBy: remoteOrder.cancelledBy } : {}),
              ...(remoteOrder.cancelReason ? { cancelReason: remoteOrder.cancelReason } : {}),
            }
          : x
      );
      window.localStorage.setItem('sc_service_orders_v1', JSON.stringify(updatedSvcList));
    }
  } catch {
    // ignore storage errors
  }

  // Upsert Home Services booking into sc_admin_v3_bookings when missing or updated
  if (remoteOrder.serviceId === 'homeservices') {
    try {
      const rawHome = window.localStorage.getItem('sc_admin_v3_bookings');
      const list = rawHome ? (JSON.parse(rawHome) as Array<Record<string, unknown>>) : [];
      const mappedStatus =
        decision === 'pending'
          ? 'Pending'
          : decision === 'accepted'
            ? 'Scheduled'
            : decision === 'in_progress'
              ? 'In Progress'
              : decision === 'completed'
                ? 'Completed'
                : 'Cancelled';
      const metaBooking = meta?.homeBooking as Record<string, unknown> | undefined;
      const summaryParts = (remoteOrder.summary || '').split('—');
      const existingIdx = list.findIndex((b) => b.id === remoteOrder.id);
      if (existingIdx === -1) {
        const newHomeBooking = metaBooking
          ? {
              ...metaBooking,
              id: remoteOrder.id,
              status: mappedStatus,
              ...(remoteOrder.partnerId ? { partnerId: remoteOrder.partnerId } : {}),
              ...(remoteOrder.partnerName ? { partnerName: remoteOrder.partnerName } : {}),
              ...(remoteOrder.deliveryOtp ? { deliveryOtp: remoteOrder.deliveryOtp } : {}),
            }
          : {
              id: remoteOrder.id,
              countryIso: (remoteOrder.countryCode || 'AE').toUpperCase(),
              service: (summaryParts[0] || 'Home Service').trim(),
              subService: (summaryParts[1] || 'Service Visit').trim(),
              customerName: remoteOrder.customerName || 'Customer',
              customerPhone: remoteOrder.customerPhone || '+971 50 0000000',
              area: remoteOrder.customerAddress || 'Customer Address',
              partnerId: remoteOrder.partnerId || null,
              partnerName: remoteOrder.partnerName || null,
              scheduledDate: new Date().toISOString().slice(0, 10),
              scheduledTime: remoteOrder.createdAt || 'ASAP',
              amountAed: remoteOrder.amount,
              paymentMethod: (remoteOrder.paymentMethod || 'card').toLowerCase(),
              deliveryOtp: remoteOrder.deliveryOtp,
              ...(remoteOrder.orderPhoto ? { issuePhotoUrl: remoteOrder.orderPhoto } : {}),
              ...(remoteOrder.customerPhoto ? { customerPhoto: remoteOrder.customerPhoto } : {}),
              status: mappedStatus,
            };
        window.localStorage.setItem(
          'sc_admin_v3_bookings',
          JSON.stringify([newHomeBooking, ...list].slice(0, 100))
        );
      } else {
        const cur = list[existingIdx];
        const cleanRemotePartnerName =
          remoteOrder.partnerName && !/searching nearby/i.test(remoteOrder.partnerName)
            ? remoteOrder.partnerName
            : undefined;
        const mergedItem = {
          ...(metaBooking || {}),
          ...cur,
          id: remoteOrder.id,
          status: mappedStatus,
          ...(remoteOrder.partnerId ? { partnerId: remoteOrder.partnerId } : {}),
          ...(cleanRemotePartnerName ? { partnerName: cleanRemotePartnerName } : {}),
          ...(remoteOrder.deliveryOtp ? { deliveryOtp: remoteOrder.deliveryOtp } : {}),
          ...(remoteOrder.orderPhoto && !cur.issuePhotoUrl ? { issuePhotoUrl: remoteOrder.orderPhoto } : {}),
          ...(remoteOrder.customerPhoto && !cur.customerPhoto ? { customerPhoto: remoteOrder.customerPhoto } : {}),
          ...(remoteOrder.cancelledBy ? { cancelledBy: remoteOrder.cancelledBy } : {}),
          ...(remoteOrder.cancelReason ? { cancelReason: remoteOrder.cancelReason } : {}),
        };
        const updatedList = list.map((b, i) => (i === existingIdx ? mergedItem : b));
        window.localStorage.setItem('sc_admin_v3_bookings', JSON.stringify(updatedList));
      }
    } catch {
      // ignore storage errors
    }
  }

  // Upsert Mart order into sc_mart_orders_v1 when missing
  if (remoteOrder.serviceId === 'mart') {
    try {
      const rawMart = window.localStorage.getItem('sc_mart_orders_v1');
      const list = rawMart ? (JSON.parse(rawMart) as Array<Record<string, unknown>>) : [];
      if (!list.some((o) => o.id === remoteOrder.id)) {
        const metaOrder = meta?.martOrder as Record<string, unknown> | undefined;
        const mappedStatus =
          decision === 'pending'
            ? 'pending'
            : decision === 'accepted'
              ? 'confirmed'
              : decision === 'in_progress'
                ? 'packing'
                : decision === 'completed'
                  ? 'delivered'
                  : 'cancelled';
        const martEntry = metaOrder
          ? { ...metaOrder, status: mappedStatus }
          : {
              id: remoteOrder.id,
              items:
                remoteOrder.itemPhotos && remoteOrder.itemPhotos.length > 0
                  ? remoteOrder.itemPhotos.map((p, idx) => ({
                      id: `remote-${idx}`,
                      name: p.name || remoteOrder.summary || 'Mart Item',
                      variant: 'Standard',
                      qty: p.qty || 1,
                      unitPrice: remoteOrder.amount,
                      imageUrl: p.photoUrl,
                    }))
                  : remoteOrder.orderPhoto
                    ? [
                        {
                          id: `remote-0`,
                          name: remoteOrder.summary || 'Mart Order',
                          variant: 'Standard',
                          qty: 1,
                          unitPrice: remoteOrder.amount,
                          imageUrl: remoteOrder.orderPhoto,
                        },
                      ]
                    : [],
              itemsSummary: remoteOrder.summary,
              address: remoteOrder.customerAddress || remoteOrder.countryCode,
              phone: remoteOrder.customerPhone || '',
              deliverySlot: 'Express (20–30 mins)',
              paymentMethod: remoteOrder.paymentMethod,
              discountAmount: 0,
              deliveryFee: 0,
              subtotal: remoteOrder.amount,
              total: remoteOrder.amount,
              status: mappedStatus,
              statusHistory: [
                {
                  status: mappedStatus,
                  label: remoteOrder.flowStageLabel || 'Order Placed',
                  detail: 'Synced live order',
                  time: remoteOrder.createdAt || 'Now',
                },
              ],
              createdAt: remoteOrder.createdAt || 'Just now',
            };
        window.localStorage.setItem(
          'sc_mart_orders_v1',
          JSON.stringify([martEntry, ...list].slice(0, 80))
        );
      }
    } catch {
      // ignore storage errors
    }
  }

  // Upsert Spa / Parlour booking into sc_spa_bookings_v1 cleanly with populated items
  if (remoteOrder.serviceId === 'spa' || remoteOrder.rawServiceId === 'spa') {
    try {
      const rawSpa = window.localStorage.getItem('sc_spa_bookings_v1');
      const list = rawSpa ? (JSON.parse(rawSpa) as Array<Record<string, unknown>>) : [];
      const metaSpa = meta?.spaBooking as Record<string, unknown> | undefined;
      const mappedStatus =
        decision === 'pending'
          ? 'pending'
          : decision === 'accepted'
            ? 'confirmed'
            : decision === 'in_progress'
              ? 'in-session'
              : decision === 'completed'
                ? 'completed'
                : 'cancelled';
      const fallbackItems =
        remoteOrder.itemPhotos && remoteOrder.itemPhotos.length > 0
          ? remoteOrder.itemPhotos.map((p, idx) => ({
              id: `item-${remoteOrder.id}-${idx}`,
              name: p.name || remoteOrder.summary || 'Spa Treatment',
              qty: p.qty || 1,
              duration: '60 mins',
              priceAmount: remoteOrder.amount,
              imageUrl: p.photoUrl,
            }))
          : [
              {
                id: `item-${remoteOrder.id}`,
                name: remoteOrder.summary || 'Spa Treatment',
                qty: 1,
                duration: '60 mins',
                priceAmount: remoteOrder.amount,
                ...(remoteOrder.orderPhoto ? { imageUrl: remoteOrder.orderPhoto } : {}),
              },
            ];
      const existingSpaIdx = list.findIndex((b) => b.id === remoteOrder.id);
      if (existingSpaIdx === -1) {
        const spaEntry = metaSpa
          ? {
              ...metaSpa,
              id: remoteOrder.id,
              status: mappedStatus,
              items:
                Array.isArray(metaSpa.items) && metaSpa.items.length > 0
                  ? metaSpa.items
                  : fallbackItems,
            }
          : {
              id: remoteOrder.id,
              visitMode: 'in-center',
              branchName: remoteOrder.partnerName || 'Spa Partner',
              address: remoteOrder.customerAddress || remoteOrder.countryCode,
              dateLabel: 'Today',
              timeSlot: remoteOrder.createdAt || 'Now',
              specialistName: 'Assigned Specialist',
              specialistGenderPref: 'Any',
              pressure: 'Medium',
              aromaOil: 'Lavender',
              paymentMethod: remoteOrder.paymentMethod,
              discountAmount: 0,
              serviceFee: 0,
              total: remoteOrder.amount,
              items: fallbackItems,
              status: mappedStatus,
              createdAt: remoteOrder.createdAt || 'Now',
            };
        window.localStorage.setItem(
          'sc_spa_bookings_v1',
          JSON.stringify([spaEntry, ...list].slice(0, 80))
        );
      } else {
        const existingItem = list[existingSpaIdx];
        const hasItems = Array.isArray(existingItem.items) && existingItem.items.length > 0;
        if (!hasItems && (metaSpa || fallbackItems.length > 0)) {
          const nextSpaList = list.map((b) =>
            b.id === remoteOrder.id
              ? {
                  ...b,
                  ...(metaSpa || {}),
                  id: remoteOrder.id,
                  status: mappedStatus,
                  items:
                    Array.isArray(metaSpa?.items) && metaSpa.items.length > 0
                      ? metaSpa.items
                      : fallbackItems,
                }
              : b
          );
          window.localStorage.setItem('sc_spa_bookings_v1', JSON.stringify(nextSpaList));
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  // Upsert Taxi ride into sc_taxi_rides_v1 when applicable
  if (remoteOrder.rawServiceId === 'taxi' || meta?.taxiRide) {
    try {
      const rawTaxi = window.localStorage.getItem('sc_taxi_rides_v1');
      const list = rawTaxi ? (JSON.parse(rawTaxi) as Array<Record<string, unknown>>) : [];
      if (!list.some((r) => r.id === remoteOrder.id) && meta?.taxiRide) {
        window.localStorage.setItem(
          'sc_taxi_rides_v1',
          JSON.stringify([meta.taxiRide, ...list].slice(0, 80))
        );
        window.dispatchEvent(new CustomEvent('sc-taxi-store-updated', { detail: { scope: 'rides' } }));
      }
    } catch {
      // ignore storage errors
    }
  }

  mirrorBookingDecisionToStores(remoteOrder.id, decision, {
    acceptedAt: remoteOrder.acceptedAt,
    cancelledAt: remoteOrder.cancelledAt,
    cancelledBy: remoteOrder.cancelledBy,
    cancelReason: remoteOrder.cancelReason,
  });

  if (
    (remoteOrder.serviceId === 'eats' ||
      remoteOrder.serviceId === 'mart' ||
      remoteOrder.serviceId === 'marketplace') &&
    remoteOrder.fulfillmentType !== 'pickup' &&
    remoteOrder.bookingStatus !== 'completed' &&
    remoteOrder.bookingStatus !== 'cancelled'
  ) {
    ensureDispatchOrderSyncedFromFinanceOrder(remoteOrder);
  }
}

registerRemoteFinanceHandlers({
  mergeOrder: (order, meta) => {
    mergeRemoteServiceOrderToFinanceLedger(order, meta);
  },
  mergeWithdrawal: (remote) => {
    mergeRemoteWithdrawalIntoFinance(remote);
  },
  runBatched: (fn) => {
    runBatchedFinanceSync(fn);
  },
});

export function releaseHoldOrderToWorkerWallet(orderId: string): {
  ok: boolean;
  error?: string;
  netCredited?: number;
  udhaarDeducted?: number;
} {
  const prev = safeReadFinance();
  const target = prev.orders.find((o) => o.id === orderId);
  if (!target) return { ok: false, error: 'Order not found.' };
  if (target.hasComplaint) {
    return {
      ok: false,
      error: 'Customer complaint flagged on this order. Resolve complaint before releasing payout.',
    };
  }

  let netCredited = target.partnerEarningAmount;
  let udhaarDeducted = 0;

  updateServiceFinanceState((cur) => {
    let accounts = { ...(cur.udhaarAccounts || {}) };
    const nextOrders = cur.orders.map((ord) => {
      if (ord.id !== orderId) return ord;
      const rule = cur.rules[ord.serviceId];
      const settled = settleCompletedOrderWithUdhaar(ord, rule, accounts, {
        forceReleaseHold: true,
      });
      accounts = settled.updatedAccounts;
      netCredited = settled.updatedOrder.netPartnerCreditedAmount ?? ord.partnerEarningAmount;
      udhaarDeducted = settled.updatedOrder.udhaarDeductedAmount ?? 0;
      return settled.updatedOrder;
    });
    return {
      ...cur,
      orders: nextOrders,
      udhaarAccounts: accounts,
    };
  });

  return { ok: true, netCredited, udhaarDeducted };
}

export function toggleOrderComplaint(
  orderId: string,
  hasComplaint: boolean,
  complaintNote?: string
): ServiceFinanceState {
  return updateServiceFinanceState((prev) => ({
    ...prev,
    orders: prev.orders.map((ord) =>
      ord.id === orderId
        ? {
            ...ord,
            hasComplaint,
            complaintNote: hasComplaint ? complaintNote || 'Customer raised complaint during Hold window' : undefined,
          }
        : ord
    ),
  }));
}

export function payPartnerUdhaar(params: {
  serviceId: AppServiceId;
  partnerId?: string;
  partnerName?: string;
  amount: number;
  paymentMethod: string;
}): { ok: boolean; newBalance: number; unblocked: boolean; error?: string } {
  const cleanAmt = roundMoney(params.amount);
  if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
    return { ok: false, newBalance: 0, unblocked: false, error: 'Enter a valid amount.' };
  }

  let result = { ok: true, newBalance: 0, unblocked: false };
  const nowIso = new Date().toISOString();

  updateServiceFinanceState((prev) => {
    const accounts = { ...(prev.udhaarAccounts || {}) };
    const matched = findPartnerUdhaarAccount(prev, params);
    const targetAcct = matched
      ? { ...matched }
      : ensureUdhaarAccount(
          accounts,
          params.serviceId,
          params.partnerId || `partner-${params.serviceId}`,
          params.partnerName || 'Partner'
        );

    const prevBlocked = targetAcct.udhaarBalance > UDHAAR_BLOCK_THRESHOLD;
    const paidAmt = roundMoney(Math.min(cleanAmt, Math.max(cleanAmt, targetAcct.udhaarBalance)));
    const nextBalance = roundMoney(Math.max(0, targetAcct.udhaarBalance - cleanAmt));
    const nextBlocked = nextBalance > UDHAAR_BLOCK_THRESHOLD;

    targetAcct.udhaarBalance = nextBalance;
    targetAcct.totalUdhaarRepaid = roundMoney(targetAcct.totalUdhaarRepaid + paidAmt);
    targetAcct.isBlocked = nextBlocked;
    targetAcct.updatedAtIso = nowIso;
    targetAcct.entries = [
      {
        id: `REPAY-${Date.now()}`,
        type: 'direct_payment',
        amount: cleanAmt,
        paymentMethod: params.paymentMethod,
        note: `Direct Udhaar settlement via ${params.paymentMethod}`,
        createdAt: formatDisplayTimestamp(nowIso),
        createdAtIso: nowIso,
      },
      ...targetAcct.entries,
    ];

    accounts[targetAcct.partnerKey] = targetAcct;
    result = {
      ok: true,
      newBalance: nextBalance,
      unblocked: prevBlocked && !nextBlocked,
    };

    return {
      ...prev,
      udhaarAccounts: accounts,
    };
  });

  return result;
}

export function adminAdjustPartnerUdhaar(params: {
  partnerKey: string;
  newBalance: number;
  note: string;
}): ServiceFinanceState {
  const nowIso = new Date().toISOString();
  const safeBalance = Math.max(0, roundMoney(params.newBalance));
  return updateServiceFinanceState((prev) => {
    const accounts = { ...(prev.udhaarAccounts || {}) };
    const existing = accounts[params.partnerKey];
    if (!existing) return prev;
    const delta = roundMoney(existing.udhaarBalance - safeBalance);
    accounts[params.partnerKey] = {
      ...existing,
      udhaarBalance: safeBalance,
      totalUdhaarRepaid:
        delta > 0 ? roundMoney(existing.totalUdhaarRepaid + delta) : existing.totalUdhaarRepaid,
      isBlocked: safeBalance > UDHAAR_BLOCK_THRESHOLD,
      updatedAtIso: nowIso,
      entries: [
        {
          id: `ADJ-${Date.now()}`,
          type: 'admin_adjustment',
          amount: Math.abs(delta),
          paymentMethod: 'Admin Panel',
          note: params.note,
          createdAt: formatDisplayTimestamp(nowIso),
          createdAtIso: nowIso,
        },
        ...existing.entries,
      ],
    };
    return {
      ...prev,
      udhaarAccounts: accounts,
    };
  });
}

export function adminAdjustOrderCommission(params: {
  orderId: string;
  newCommissionPct?: number;
  newEatsCommissionAmount?: number;
  note?: string;
}): { ok: boolean; error?: string; eatsCommissionAmount?: number; partnerEarningAmount?: number } {
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === params.orderId);
  if (!target) {
    return { ok: false, error: 'Order not found.' };
  }

  let newCommAmt = target.eatsCommissionAmount;
  let newCommPct = target.commissionPct;

  if (
    typeof params.newEatsCommissionAmount === 'number' &&
    Number.isFinite(params.newEatsCommissionAmount)
  ) {
    newCommAmt = roundMoney(Math.max(0, Math.min(target.amount, params.newEatsCommissionAmount)));
    newCommPct = target.amount > 0 ? roundMoney((newCommAmt / target.amount) * 100) : 0;
  } else if (
    typeof params.newCommissionPct === 'number' &&
    Number.isFinite(params.newCommissionPct)
  ) {
    newCommPct = roundMoney(Math.max(0, Math.min(100, params.newCommissionPct)));
    newCommAmt = roundMoney((target.amount * newCommPct) / 100);
  } else {
    return { ok: false, error: 'Enter a valid commission % or amount.' };
  }

  const newPartnerEarning = roundMoney(Math.max(0, target.amount - newCommAmt));
  const nowIso = new Date().toISOString();

  updateServiceFinanceState((prev) => {
    const accounts = { ...(prev.udhaarAccounts || {}) };
    const order = prev.orders.find((o) => o.id === params.orderId);
    if (!order) return prev;

    const existingAcct =
      findPartnerUdhaarAccount(prev, {
        serviceId: order.serviceId,
        partnerId: order.partnerId,
        partnerName: order.partnerName,
      }) ?? ensureUdhaarAccount(accounts, order.serviceId, order.partnerId, order.partnerName);
    const acct = { ...existingAcct };

    const commDelta = roundMoney(newCommAmt - order.eatsCommissionAmount);
    acct.totalCommissionEarnedByEats = roundMoney(
      Math.max(0, acct.totalCommissionEarnedByEats + commDelta)
    );

    const hasUdhaarRecorded = (order.udhaarAddedAmount ?? 0) > 0;
    if (hasUdhaarRecorded) {
      const udhaarDelta = roundMoney(newCommAmt - (order.udhaarAddedAmount ?? 0));
      acct.udhaarBalance = roundMoney(Math.max(0, acct.udhaarBalance + udhaarDelta));
      acct.totalUdhaarIncurred = roundMoney(Math.max(0, acct.totalUdhaarIncurred + udhaarDelta));
      acct.isBlocked = acct.udhaarBalance > UDHAAR_BLOCK_THRESHOLD;
    }

    const updatedNetCredited =
      order.netPartnerCreditedAmount !== undefined
        ? roundMoney(Math.max(0, newPartnerEarning - (order.udhaarDeductedAmount ?? 0)))
        : undefined;

    const alreadyCreditedToWallet =
      order.payoutStatus === 'In Partner Wallet' ||
      order.payoutStatus === 'Scheduled Weekly Bank' ||
      order.payoutStatus === 'Partially Paid' ||
      order.payoutStatus === 'Paid to Bank';

    if (alreadyCreditedToWallet && updatedNetCredited !== undefined && order.netPartnerCreditedAmount !== undefined) {
      const netDelta = roundMoney(updatedNetCredited - order.netPartnerCreditedAmount);
      acct.totalPartnerNetEarned = roundMoney(Math.max(0, acct.totalPartnerNetEarned + netDelta));
    }

    acct.updatedAtIso = nowIso;
    acct.entries = [
      {
        id: `ORD-ADJ-${order.id}-${Date.now()}`,
        type: 'admin_adjustment',
        orderId: order.id,
        amount: Math.abs(commDelta),
        paymentMethod: 'Admin Adjustment',
        note: params.note?.trim() || `Admin adjusted order #${order.id} payout`,
        createdAt: formatDisplayTimestamp(nowIso),
        createdAtIso: nowIso,
      },
      ...acct.entries,
    ];
    accounts[acct.partnerKey] = acct;

    const nextOrders = prev.orders.map((o) => {
      if (o.id !== order.id) return o;
      const effectiveShare = updatedNetCredited ?? newPartnerEarning;
      const prevProgress = getOrderPayoutProgress(o);
      const nextRemaining = roundMoney(Math.max(0, effectiveShare - prevProgress.paidAmount));
      return {
        ...o,
        originalPartnerShare: o.originalPartnerShare ?? prevProgress.originalWorkerShare,
        commissionPct: newCommPct,
        eatsCommissionAmount: newCommAmt,
        partnerEarningAmount: newPartnerEarning,
        udhaarAddedAmount: hasUdhaarRecorded ? newCommAmt : o.udhaarAddedAmount,
        netPartnerCreditedAmount: updatedNetCredited,
        partnerPaidAmount: prevProgress.paidAmount,
        partnerRemainingAmount: nextRemaining,
        payoutStatus:
          prevProgress.paidAmount > 0
            ? nextRemaining <= 0
              ? ('Paid to Bank' as OrderPayoutStatus)
              : ('Partially Paid' as OrderPayoutStatus)
            : o.payoutStatus,
      };
    });

    return {
      ...prev,
      orders: nextOrders,
      udhaarAccounts: accounts,
    };
  });

  const updatedOrd = safeReadFinance().orders.find((o) => o.id === params.orderId);
  if (updatedOrd) {
    patchServiceOrderOnServer(updatedOrd);
  }

  return {
    ok: true,
    eatsCommissionAmount: newCommAmt,
    partnerEarningAmount: newPartnerEarning,
  };
}

export function getOrderPayoutProgress(order: ServiceFinanceOrderRecord) {
  const workerShareTotal = roundMoney(
    Math.max(0, order.netPartnerCreditedAmount ?? order.partnerEarningAmount ?? 0)
  );
  const originalTotal = roundMoney(order.originalAmount ?? order.amount ?? 0);
  const totalAmount = roundMoney(order.amount ?? 0);
  const originalWorkerShare = roundMoney(order.originalPartnerShare ?? workerShareTotal);
  const paidAmount =
    typeof order.partnerPaidAmount === 'number' && Number.isFinite(order.partnerPaidAmount)
      ? roundMoney(Math.max(0, order.partnerPaidAmount))
      : order.payoutStatus === 'Paid to Bank'
        ? workerShareTotal
        : 0;
  const remainingAmount =
    typeof order.partnerRemainingAmount === 'number' && Number.isFinite(order.partnerRemainingAmount)
      ? roundMoney(Math.max(0, order.partnerRemainingAmount))
      : roundMoney(Math.max(0, workerShareTotal - paidAmount));
  const isFullyPaid =
    order.payoutStatus === 'Paid to Bank' || (paidAmount > 0 && remainingAmount <= 0);
  const isPartiallyPaid =
    !isFullyPaid && (order.payoutStatus === 'Partially Paid' || (paidAmount > 0 && remainingAmount > 0));
  const history = Array.isArray(order.payoutPaymentHistory) ? order.payoutPaymentHistory : [];

  return {
    originalTotal,
    totalAmount,
    originalWorkerShare,
    workerShareTotal,
    paidAmount,
    remainingAmount,
    isFullyPaid,
    isPartiallyPaid,
    history,
  };
}

export function getWithdrawalProgress(wd: PartnerWithdrawalRequest) {
  const totalAmount = roundMoney(Math.max(0, wd.amount ?? 0));
  const originalAmount = roundMoney(wd.originalAmount ?? totalAmount);
  const paidAmount =
    typeof wd.paidAmount === 'number' && Number.isFinite(wd.paidAmount)
      ? roundMoney(Math.max(0, wd.paidAmount))
      : wd.status === 'Paid to Bank'
        ? totalAmount
        : 0;
  const remainingAmount =
    typeof wd.remainingAmount === 'number' && Number.isFinite(wd.remainingAmount)
      ? roundMoney(Math.max(0, wd.remainingAmount))
      : roundMoney(Math.max(0, totalAmount - paidAmount));
  const isFullyPaid = wd.status === 'Paid to Bank' || (paidAmount > 0 && remainingAmount <= 0);
  const isPartiallyPaid =
    !isFullyPaid && (wd.status === 'Partially Paid' || (paidAmount > 0 && remainingAmount > 0));
  const history = Array.isArray(wd.paymentHistory) ? wd.paymentHistory : [];

  return {
    originalAmount,
    totalAmount,
    paidAmount,
    remainingAmount,
    isFullyPaid,
    isPartiallyPaid,
    history,
  };
}

export function adminEditFinanceOrderAmount(params: {
  orderId: string;
  newTotalAmount?: number;
  newWorkerShare?: number;
  note?: string;
}): {
  ok: boolean;
  error?: string;
  totalAmount?: number;
  workerShare?: number;
  remainingAmount?: number;
} {
  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === params.orderId);
  if (!target) {
    return { ok: false, error: 'Order not found.' };
  }

  const prog = getOrderPayoutProgress(target);
  let nextTotal = target.amount;
  let nextCommAmt = target.eatsCommissionAmount;
  let nextCommPct = target.commissionPct;
  let nextWorkerShare = prog.workerShareTotal;

  if (typeof params.newTotalAmount === 'number' && Number.isFinite(params.newTotalAmount)) {
    if (params.newTotalAmount < 0) {
      return { ok: false, error: 'Total Amount cannot be negative.' };
    }
    nextTotal = roundMoney(params.newTotalAmount);
    if (typeof params.newWorkerShare === 'number' && Number.isFinite(params.newWorkerShare)) {
      nextWorkerShare = roundMoney(Math.max(0, params.newWorkerShare));
      nextCommAmt = roundMoney(Math.max(0, nextTotal - nextWorkerShare));
      nextCommPct = nextTotal > 0 ? roundMoney((nextCommAmt / nextTotal) * 100) : 0;
    } else {
      nextCommAmt = roundMoney((nextTotal * target.commissionPct) / 100);
      nextWorkerShare = roundMoney(Math.max(0, nextTotal - nextCommAmt));
    }
  } else if (typeof params.newWorkerShare === 'number' && Number.isFinite(params.newWorkerShare)) {
    if (params.newWorkerShare < 0) {
      return { ok: false, error: 'Worker Share cannot be negative.' };
    }
    nextWorkerShare = roundMoney(params.newWorkerShare);
    if (nextWorkerShare > nextTotal) {
      nextTotal = nextWorkerShare;
      nextCommAmt = 0;
      nextCommPct = 0;
    } else {
      nextCommAmt = roundMoney(Math.max(0, nextTotal - nextWorkerShare));
      nextCommPct = nextTotal > 0 ? roundMoney((nextCommAmt / nextTotal) * 100) : 0;
    }
  } else {
    return { ok: false, error: 'Enter a valid amount.' };
  }

  const nextRemaining = roundMoney(Math.max(0, nextWorkerShare - prog.paidAmount));
  const nextStatus: OrderPayoutStatus =
    prog.paidAmount > 0
      ? nextRemaining <= 0
        ? 'Paid to Bank'
        : 'Partially Paid'
      : target.payoutStatus === 'Paid to Bank'
        ? nextRemaining > 0
          ? 'Scheduled Weekly Bank'
          : 'Paid to Bank'
        : target.payoutStatus;

  const nowIso = new Date().toISOString();

  updateServiceFinanceState((prev) => ({
    ...prev,
    orders: prev.orders.map((o) => {
      if (o.id !== params.orderId) return o;
      const existingHistory = Array.isArray(o.payoutPaymentHistory) ? o.payoutPaymentHistory : [];
      const auditNote =
        params.note?.trim() ||
        `Amount edited by Admin (Total: ${nextTotal}, Worker Share: ${nextWorkerShare}, Remaining: ${nextRemaining})`;
      const editEntry: PayoutPaymentHistoryEntry = {
        id: `EDIT-${o.id}-${Date.now()}`,
        date: formatDisplayTimestamp(nowIso),
        dateIso: nowIso,
        originalAmount: o.originalPartnerShare ?? prog.originalWorkerShare,
        paidAmount: 0,
        cumulativePaidAmount: prog.paidAmount,
        remainingAmount: nextRemaining,
        note: auditNote,
      };
      return {
        ...o,
        originalAmount: o.originalAmount ?? prog.originalTotal,
        originalPartnerShare: o.originalPartnerShare ?? prog.originalWorkerShare,
        amount: nextTotal,
        commissionPct: nextCommPct,
        eatsCommissionAmount: nextCommAmt,
        partnerEarningAmount: nextWorkerShare,
        netPartnerCreditedAmount: nextWorkerShare,
        partnerPaidAmount: prog.paidAmount,
        partnerRemainingAmount: nextRemaining,
        payoutStatus: nextStatus,
        payoutPaymentHistory: [editEntry, ...existingHistory],
      };
    }),
  }));

  return {
    ok: true,
    totalAmount: nextTotal,
    workerShare: nextWorkerShare,
    remainingAmount: nextRemaining,
  };
}

export function payServiceOrderPartialOrFull(params: {
  orderId: string;
  payAmount: number;
  allowExceedTotal?: boolean;
  note?: string;
}): {
  ok: boolean;
  requiresWarning?: boolean;
  warningMessage?: string;
  error?: string;
  paidNow?: number;
  cumulativePaid?: number;
  remainingAmount?: number;
  isFullyPaid?: boolean;
} {
  const cleanPay = roundMoney(params.payAmount);
  if (!Number.isFinite(cleanPay) || cleanPay <= 0) {
    return { ok: false, error: 'Enter a valid payment amount greater than 0.' };
  }

  const prevState = safeReadFinance();
  const target = prevState.orders.find((o) => o.id === params.orderId);
  if (!target) {
    return { ok: false, error: 'Order not found.' };
  }

  const prog = getOrderPayoutProgress(target);
  const currentRemaining = prog.remainingAmount;
  const maxAllowedWithoutWarning = currentRemaining > 0 ? currentRemaining : prog.workerShareTotal;

  if (cleanPay > maxAllowedWithoutWarning && !params.allowExceedTotal) {
    return {
      ok: false,
      requiresWarning: true,
      warningMessage: `Pay amount (${cleanPay}) exceeds the Remaining/Total amount (${maxAllowedWithoutWarning}). Are you sure you want to pay more than Total Amount?`,
      remainingAmount: currentRemaining,
    };
  }

  const nowIso = new Date().toISOString();
  let resultCumulativePaid = roundMoney(prog.paidAmount + cleanPay);
  let resultRemaining = roundMoney(Math.max(0, prog.workerShareTotal - resultCumulativePaid));

  updateServiceFinanceState((prev) => {
    const rule = prev.rules[target.serviceId];
    const maxIdx = Math.max(0, rule.flowSteps.length - 1);
    let accounts = { ...(prev.udhaarAccounts || {}) };

    const nextOrders = prev.orders.map((ord) => {
      if (ord.id !== params.orderId) return ord;
      const curProg = getOrderPayoutProgress(ord);
      const nextPaid = roundMoney(curProg.paidAmount + cleanPay);
      const effectiveShareCap =
        params.allowExceedTotal && nextPaid > curProg.workerShareTotal
          ? nextPaid
          : curProg.workerShareTotal;
      const nextRemaining = roundMoney(Math.max(0, effectiveShareCap - nextPaid));
      const fullyPaid = nextRemaining <= 0;

      resultCumulativePaid = nextPaid;
      resultRemaining = nextRemaining;

      const historyEntry: PayoutPaymentHistoryEntry = {
        id: `PAY-${ord.id}-${Date.now()}`,
        date: formatDisplayTimestamp(nowIso),
        dateIso: nowIso,
        originalAmount: curProg.originalWorkerShare,
        paidAmount: cleanPay,
        cumulativePaidAmount: nextPaid,
        remainingAmount: nextRemaining,
        overLimitConfirmed: Boolean(params.allowExceedTotal && cleanPay > curProg.remainingAmount),
        note:
          params.note?.trim() ||
          (fullyPaid
            ? 'Fully Paid — Final Settlement'
            : `Partial Payout (${cleanPay} paid, ${nextRemaining} remaining)`),
      };

      const existingAcct =
        findPartnerUdhaarAccount(prev, {
          serviceId: ord.serviceId,
          partnerId: ord.partnerId,
          partnerName: ord.partnerName,
        }) ?? ensureUdhaarAccount(accounts, ord.serviceId, ord.partnerId, ord.partnerName);
      accounts[existingAcct.partnerKey] = {
        ...existingAcct,
        updatedAtIso: nowIso,
        entries: [
          {
            id: `PAYOUT-${ord.id}-${Date.now()}`,
            type: 'online_job_offset',
            orderId: ord.id,
            amount: cleanPay,
            paymentMethod: 'Admin Payout',
            note: historyEntry.note || `Payout ${cleanPay} for #${ord.id}`,
            createdAt: historyEntry.date,
            createdAtIso: nowIso,
          },
          ...existingAcct.entries,
        ],
      };

      return {
        ...ord,
        originalAmount: ord.originalAmount ?? curProg.originalTotal,
        originalPartnerShare: ord.originalPartnerShare ?? curProg.originalWorkerShare,
        partnerEarningAmount: effectiveShareCap,
        netPartnerCreditedAmount: effectiveShareCap,
        partnerPaidAmount: nextPaid,
        partnerRemainingAmount: nextRemaining,
        holdDaysRemaining: fullyPaid ? 0 : ord.holdDaysRemaining,
        flowStageIndex: fullyPaid ? maxIdx : ord.flowStageIndex,
        flowStageLabel: fullyPaid ? (rule.flowSteps[maxIdx] || ord.flowStageLabel) : ord.flowStageLabel,
        payoutStatus: (fullyPaid ? 'Paid to Bank' : 'Partially Paid') as OrderPayoutStatus,
        payoutPaymentHistory: [historyEntry, ...curProg.history],
      };
    });

    return {
      ...prev,
      orders: nextOrders,
      udhaarAccounts: accounts,
    };
  });

  return {
    ok: true,
    paidNow: cleanPay,
    cumulativePaid: resultCumulativePaid,
    remainingAmount: resultRemaining,
    isFullyPaid: resultRemaining <= 0,
  };
}

export function runServicePayoutAction(params: {
  serviceId: AppServiceId;
  orderId?: string;
}): { updatedCount: number; totalAmount: number } {
  let updatedCount = 0;
  let totalAmount = 0;
  const nowIso = new Date().toISOString();

  updateServiceFinanceState((prev) => {
    const rule = prev.rules[params.serviceId];
    let accounts = { ...(prev.udhaarAccounts || {}) };

    const nextOrders = prev.orders.map((order) => {
      if (order.serviceId !== params.serviceId) return order;
      if (params.orderId && order.id !== params.orderId) return order;
      const preProg = getOrderPayoutProgress(order);
      if (
        (order.payoutStatus === 'Paid to Bank' && preProg.remainingAmount <= 0) ||
        order.payoutStatus === 'Refunded' ||
        order.payoutStatus === 'Cash Udhaar Recorded' ||
        order.hasComplaint
      ) {
        return order;
      }

      const settled = settleCompletedOrderWithUdhaar(order, rule, accounts, {
        forceReleaseHold: true,
      });
      accounts = settled.updatedAccounts;
      const settledOrder = settled.updatedOrder;

      const finalStatus: OrderPayoutStatus =
        settledOrder.payoutStatus === 'Cash Udhaar Recorded'
          ? 'Cash Udhaar Recorded'
          : (params.serviceId === 'drive' || params.serviceId === 'homeservices') &&
              (order.payoutStatus === 'Pending Escrow' ||
                order.payoutStatus === 'Hold Pending Release')
            ? 'In Partner Wallet'
            : 'Paid to Bank';

      const maxIdx = Math.max(0, rule.flowSteps.length - 1);
      const effectiveShare = roundMoney(
        settledOrder.netPartnerCreditedAmount ?? settledOrder.partnerEarningAmount
      );
      const payNow =
        finalStatus === 'Paid to Bank'
          ? roundMoney(Math.max(0, effectiveShare - preProg.paidAmount))
          : 0;
      updatedCount += 1;
      totalAmount = roundMoney(totalAmount + (payNow > 0 ? payNow : effectiveShare));

      const nextHistory =
        finalStatus === 'Paid to Bank' && payNow > 0
          ? [
              {
                id: `BATCH-PAY-${order.id}-${Date.now()}`,
                date: formatDisplayTimestamp(nowIso),
                dateIso: nowIso,
                originalAmount: order.originalPartnerShare ?? preProg.originalWorkerShare,
                paidAmount: payNow,
                cumulativePaidAmount: effectiveShare,
                remainingAmount: 0,
                note: 'Fully Paid via Batch Settlement',
              },
              ...preProg.history,
            ]
          : preProg.history;

      return {
        ...settledOrder,
        originalAmount: order.originalAmount ?? preProg.originalTotal,
        originalPartnerShare: order.originalPartnerShare ?? preProg.originalWorkerShare,
        partnerPaidAmount: finalStatus === 'Paid to Bank' ? effectiveShare : preProg.paidAmount,
        partnerRemainingAmount:
          finalStatus === 'Paid to Bank' ? 0 : roundMoney(Math.max(0, effectiveShare - preProg.paidAmount)),
        payoutPaymentHistory: nextHistory,
        flowStageIndex: maxIdx,
        flowStageLabel: rule.flowSteps[maxIdx] || settledOrder.flowStageLabel,
        holdDaysRemaining: 0,
        payoutStatus: finalStatus,
      };
    });

    return {
      ...prev,
      orders: nextOrders,
      udhaarAccounts: accounts,
    };
  });

  return { updatedCount, totalAmount };
}

async function syncWithdrawalToServer(
  withdrawal: PartnerWithdrawalRequest,
  method: 'POST' | 'PATCH'
): Promise<void> {
  if (typeof window === 'undefined') return;
  const nowIso = new Date().toISOString();
  if (method === 'POST') {
    const authSess = getAuthSession();
    const activePartner = Object.values(authSess.partnersByService || {})[0];
    const resolvedMobile = (
      withdrawal.partnerMobile ||
      activePartner?.mobile ||
      auth.currentUser?.phoneNumber ||
      ''
    ).trim();
    const resolvedEmail = (
      withdrawal.partnerEmail ||
      activePartner?.email ||
      auth.currentUser?.email ||
      ''
    ).trim();
    const resolvedIdNumber = (withdrawal.partnerIdNumber || '').trim();
    void saveOrderOrRequestToFirestore({
      orderId: withdrawal.id,
      userRole: 'partner',
      orderType: 'withdrawal',
      userName: withdrawal.partnerName || activePartner?.name || 'Partner',
      userMobile: resolvedMobile,
      userEmail: resolvedEmail || undefined,
      ...(resolvedMobile ? { partnerMobile: resolvedMobile } : {}),
      ...(resolvedEmail ? { partnerEmail: resolvedEmail } : {}),
      ...(resolvedIdNumber ? { partnerIdNumber: resolvedIdNumber, idNumber: resolvedIdNumber } : {}),
      amount: withdrawal.amount,
      status: withdrawal.status,
      time: withdrawal.createdAt || withdrawal.createdAtIso || nowIso,
      serviceId: withdrawal.serviceId,
      rawServiceId: withdrawal.rawServiceId || withdrawal.serviceId,
      serviceName: `Partner Withdraw · ${withdrawal.providerName}`,
      summary: `${withdrawal.destinationType} · ${withdrawal.providerName} (${withdrawal.accountDetail})`,
      countryCode: withdrawal.countryCode || 'AE',
      paymentMethod: withdrawal.destinationType,
      partnerId: withdrawal.partnerId,
      partnerUid: auth.currentUser?.uid || withdrawal.partnerId,
      partnerName: withdrawal.partnerName,
      withdrawScope: 'partner_payout',
      destinationType: withdrawal.destinationType,
      providerName: withdrawal.providerName,
      accountDetail: withdrawal.accountDetail,
      paidAmount: withdrawal.paidAmount ?? 0,
      remainingAmount: withdrawal.remainingAmount ?? withdrawal.amount,
      createdAtIso: withdrawal.createdAtIso || nowIso,
      updatedAtIso: nowIso,
    });
  } else {
    void updateOrderStatusInFirestore(withdrawal.id, {
      status: withdrawal.status,
      amount: withdrawal.amount,
      paidAmount: withdrawal.paidAmount ?? 0,
      remainingAmount: withdrawal.remainingAmount ?? 0,
      updatedAtIso: nowIso,
    });
  }

  if (typeof fetch === 'undefined') return;
  try {
    const url =
      method === 'POST'
        ? '/api/partner-withdrawals'
        : `/api/partner-withdrawals/${encodeURIComponent(withdrawal.id)}`;
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ withdrawal }),
    });
  } catch {
    // non-fatal when offline or server unavailable
  }
}

export function mergeRemoteWithdrawalIntoFinance(remote: PartnerWithdrawalRequest): void {
  if (!remote || !remote.id) return;
  updateServiceFinanceState((prev) => {
    const idx = prev.withdrawals.findIndex((w) => w.id === remote.id);
    if (idx === -1) {
      return {
        ...prev,
        withdrawals: [remote, ...prev.withdrawals],
      };
    }
    const existing = prev.withdrawals[idx];
    const nextWithdrawals = [...prev.withdrawals];
    nextWithdrawals[idx] = { ...existing, ...remote };
    return {
      ...prev,
      withdrawals: nextWithdrawals,
    };
  });
}

export async function hydratePartnerWithdrawalsFromServer(): Promise<PartnerWithdrawalRequest[]> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return safeReadFinance().withdrawals;
  }
  try {
    const res = await fetch('/api/partner-withdrawals');
    if (!res.ok) return safeReadFinance().withdrawals;
    const data = (await res.json()) as { ok?: boolean; withdrawals?: PartnerWithdrawalRequest[] };
    const remoteList = Array.isArray(data?.withdrawals) ? data.withdrawals : [];
    if (remoteList.length > 0) {
      updateServiceFinanceState((prev) => {
        const byId = new Map<string, PartnerWithdrawalRequest>();
        for (const w of prev.withdrawals) {
          byId.set(w.id, w);
        }
        for (const rw of remoteList) {
          if (!rw || !rw.id) continue;
          const prevW = byId.get(rw.id);
          byId.set(rw.id, prevW ? { ...prevW, ...rw } : rw);
        }
        return {
          ...prev,
          withdrawals: Array.from(byId.values()),
        };
      });
    }
    return safeReadFinance().withdrawals;
  } catch {
    return safeReadFinance().withdrawals;
  }
}

function resolveLocalPartnerIdentityForWithdrawal(params: {
  partnerId?: string;
  partnerName?: string;
  serviceId?: string;
  rawServiceId?: string;
  partnerMobile?: string;
  partnerEmail?: string;
  partnerIdNumber?: string;
  countryCode?: string;
}): {
  partnerIdAccountNumber?: string;
  partnerMobile?: string;
  partnerEmail?: string;
  partnerIdNumber?: string;
} {
  let mobile = (params.partnerMobile || '').trim();
  let email = (params.partnerEmail || '').trim();
  let idNumber = (params.partnerIdNumber || '').trim();

  if (typeof window !== 'undefined') {
    const cleanId = (params.partnerId || '').trim();
    const cleanName = (params.partnerName || '').trim().toLowerCase();
    const svcNorm = (params.rawServiceId || params.serviceId || '').trim().toLowerCase();

    const accounts = getPartnerAccounts();
    const matchedAcc =
      accounts.find((a) => cleanId && a.id === cleanId) ||
      accounts.find(
        (a) =>
          cleanName &&
          a.name.trim().toLowerCase() === cleanName &&
          (!svcNorm || (a.serviceId || '').trim().toLowerCase() === svcNorm)
      ) ||
      accounts.find((a) => cleanName && a.name.trim().toLowerCase() === cleanName);

    if (matchedAcc) {
      if (!mobile) mobile = (matchedAcc.mobile || matchedAcc.whatsappNumber || '').trim();
      if (!email) email = (matchedAcc.email || matchedAcc.registrationProfile?.email || '').trim();
      if (!idNumber) {
        idNumber = (
          matchedAcc.registrationProfile?.idNumber ||
          matchedAcc.vehicleDetails?.idNumber ||
          ''
        ).trim();
      }
    }

    const authSess = getAuthSession();
    const sessPartners = Object.values(authSess.partnersByService || {});
    const matchedSess =
      sessPartners.find((p) => p && cleanId && p.id === cleanId) ||
      sessPartners.find((p) => p && svcNorm && (p.serviceId || '').toLowerCase() === svcNorm) ||
      sessPartners[0];
    if (matchedSess) {
      if (!mobile) mobile = (matchedSess.mobile || matchedSess.whatsappNumber || '').trim();
      if (!email) email = (matchedSess.email || '').trim();
    }

    if (!mobile || !email || !idNumber) {
      try {
        const rawRiderStore = window.localStorage?.getItem('sc_delivery_boy_store_v1');
        if (rawRiderStore) {
          const parsed = JSON.parse(rawRiderStore) as {
            riders?: Record<
              string,
              { id?: string; name?: string; mobile?: string; email?: string; idNumber?: string }
            >;
          };
          const ridersList = Object.values(parsed?.riders || {});
          const matchedRider =
            ridersList.find((r) => cleanId && r.id === cleanId) ||
            ridersList.find((r) => cleanName && (r.name || '').trim().toLowerCase() === cleanName);
          if (matchedRider) {
            if (!mobile) mobile = (matchedRider.mobile || '').trim();
            if (!email) email = (matchedRider.email || '').trim();
            if (!idNumber) idNumber = (matchedRider.idNumber || '').trim();
          }
        }
      } catch {
        // ignore storage parse error
      }
    }
  }

  const resolvedIdAccount = buildPartnerIdAccountNumber({
    partnerId: params.partnerId,
    idNumber,
    serviceId: params.rawServiceId || params.serviceId,
    countryCode: params.countryCode,
  });

  return {
    ...(resolvedIdAccount ? { partnerIdAccountNumber: resolvedIdAccount } : {}),
    ...(mobile ? { partnerMobile: mobile } : {}),
    ...(email ? { partnerEmail: email } : {}),
    ...(idNumber ? { partnerIdNumber: idNumber } : {}),
  };
}

export function submitPartnerWithdrawal(params: {
  serviceId: AppServiceId;
  rawServiceId?: string;
  partnerId: string;
  partnerName: string;
  partnerMobile?: string;
  partnerEmail?: string;
  partnerIdNumber?: string;
  countryCode: string;
  amount: number;
  destinationType: 'Bank' | 'Mobile Pay';
  providerName: string;
  accountDetail: string;
}): PartnerWithdrawalRequest {
  const cleanAmt = roundMoney(params.amount);
  const nowIso = new Date().toISOString();
  const idPrefix = (params.rawServiceId || params.serviceId).toUpperCase();
  const identity = resolveLocalPartnerIdentityForWithdrawal(params);
  const req: PartnerWithdrawalRequest = {
    id: `WD-${idPrefix}-${Math.floor(100 + Math.random() * 899)}`,
    serviceId: params.serviceId,
    rawServiceId: params.rawServiceId || params.serviceId,
    partnerId: params.partnerId,
    ...(identity.partnerIdAccountNumber
      ? { partnerIdAccountNumber: identity.partnerIdAccountNumber }
      : {}),
    partnerName: params.partnerName,
    ...(identity.partnerMobile ? { partnerMobile: identity.partnerMobile } : {}),
    ...(identity.partnerEmail ? { partnerEmail: identity.partnerEmail } : {}),
    ...(identity.partnerIdNumber ? { partnerIdNumber: identity.partnerIdNumber } : {}),
    countryCode: params.countryCode.toUpperCase(),
    amount: cleanAmt,
    originalAmount: cleanAmt,
    paidAmount: 0,
    remainingAmount: cleanAmt,
    paymentHistory: [],
    destinationType: params.destinationType,
    providerName: params.providerName,
    accountDetail: params.accountDetail,
    status: 'Pending',
    createdAt: new Date().toLocaleString([], {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }),
    createdAtIso: nowIso,
  };

  let autoDeductedNow = 0;

  updateServiceFinanceState((prev) => {
    let nextOrders = prev.orders;
    const accounts = { ...(prev.udhaarAccounts || {}) };
    const matchedAcct = findPartnerUdhaarAccount(prev, {
      serviceId: params.serviceId,
      partnerId: params.partnerId,
      partnerName: params.partnerName,
    });

    if (matchedAcct && matchedAcct.udhaarBalance > 0) {
      let remainingDebt = roundMoney(matchedAcct.udhaarBalance);
      const acctCopy: PartnerUdhaarAccount = {
        ...matchedAcct,
        entries: [...matchedAcct.entries],
      };

      nextOrders = prev.orders.map((ord) => {
        if (remainingDebt <= 0) return ord;
        if (ord.serviceId !== params.serviceId) return ord;
        if (ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded') return ord;
        if (isCashPaymentMethod(ord.paymentMethod)) return ord;
        if (
          ord.payoutStatus !== 'In Partner Wallet' &&
          ord.payoutStatus !== 'Scheduled Weekly Bank'
        ) {
          return ord;
        }
        const currentShare = roundMoney(ord.netPartnerCreditedAmount ?? ord.partnerEarningAmount);
        const alreadyPaid = roundMoney(ord.partnerPaidAmount ?? 0);
        const availableOnOrder = roundMoney(Math.max(0, currentShare - alreadyPaid));
        if (availableOnOrder <= 0) return ord;

        const cut = roundMoney(Math.min(remainingDebt, availableOnOrder));
        if (cut <= 0) return ord;

        remainingDebt = roundMoney(Math.max(0, remainingDebt - cut));
        autoDeductedNow = roundMoney(autoDeductedNow + cut);
        const nextShare = roundMoney(Math.max(0, currentShare - cut));
        const nextRemaining = roundMoney(Math.max(0, nextShare - alreadyPaid));

        acctCopy.entries.unshift({
          id: `AUTOCUT-${ord.id}-${Date.now()}`,
          type: 'online_job_offset',
          orderId: ord.id,
          amount: cut,
          paymentMethod: ord.paymentMethod,
          note: `Auto-cut Company Balance on payout #${req.id} (Order #${ord.id})`,
          createdAt: formatDisplayTimestamp(nowIso),
          createdAtIso: nowIso,
        });

        return {
          ...ord,
          udhaarDeductedAmount: roundMoney((ord.udhaarDeductedAmount ?? 0) + cut),
          netPartnerCreditedAmount: nextShare,
          partnerRemainingAmount: nextRemaining,
        };
      });

      if (autoDeductedNow > 0) {
        acctCopy.udhaarBalance = remainingDebt;
        acctCopy.totalUdhaarRepaid = roundMoney(acctCopy.totalUdhaarRepaid + autoDeductedNow);
        acctCopy.isBlocked = acctCopy.udhaarBalance > UDHAAR_BLOCK_THRESHOLD;
        acctCopy.updatedAtIso = nowIso;
        accounts[acctCopy.partnerKey] = acctCopy;
      }
    }

    return {
      ...prev,
      orders: nextOrders,
      udhaarAccounts: accounts,
      withdrawals: [req, ...prev.withdrawals],
    };
  });

  void syncWithdrawalToServer(req, 'POST');
  return req;
}

export function adminEditWithdrawalAmount(params: {
  withdrawalId: string;
  newAmount: number;
  note?: string;
}): { ok: boolean; error?: string; amount?: number; remainingAmount?: number } {
  const cleanNewAmt = roundMoney(params.newAmount);
  if (!Number.isFinite(cleanNewAmt) || cleanNewAmt < 0) {
    return { ok: false, error: 'Enter a valid Withdrawal Amount.' };
  }

  const prevState = safeReadFinance();
  const target = prevState.withdrawals.find((w) => w.id === params.withdrawalId);
  if (!target) {
    return { ok: false, error: 'Withdrawal request not found.' };
  }

  const prog = getWithdrawalProgress(target);
  const nextRemaining = roundMoney(Math.max(0, cleanNewAmt - prog.paidAmount));
  const nextStatus: PartnerWithdrawalRequest['status'] =
    prog.paidAmount > 0 ? (nextRemaining <= 0 ? 'Paid to Bank' : 'Partially Paid') : 'Pending';
  const nowIso = new Date().toISOString();

  let updatedRecord: PartnerWithdrawalRequest | null = null;
  updateServiceFinanceState((prev) => ({
    ...prev,
    withdrawals: prev.withdrawals.map((w) => {
      if (w.id !== params.withdrawalId) return w;
      const curProg = getWithdrawalProgress(w);
      const editEntry: PayoutPaymentHistoryEntry = {
        id: `WD-EDIT-${w.id}-${Date.now()}`,
        date: formatDisplayTimestamp(nowIso),
        dateIso: nowIso,
        originalAmount: w.originalAmount ?? curProg.originalAmount,
        paidAmount: 0,
        cumulativePaidAmount: curProg.paidAmount,
        remainingAmount: nextRemaining,
        note: params.note?.trim() || `Withdrawal edited to ${cleanNewAmt} (Remaining: ${nextRemaining})`,
      };
      updatedRecord = {
        ...w,
        originalAmount: w.originalAmount ?? curProg.originalAmount,
        amount: cleanNewAmt,
        paidAmount: curProg.paidAmount,
        remainingAmount: nextRemaining,
        status: nextStatus,
        paymentHistory: [editEntry, ...curProg.history],
      };
      return updatedRecord;
    }),
  }));

  if (updatedRecord) {
    void syncWithdrawalToServer(updatedRecord, 'PATCH');
  }
  return { ok: true, amount: cleanNewAmt, remainingAmount: nextRemaining };
}

export function payWithdrawalPartialOrFull(params: {
  withdrawalId: string;
  payAmount: number;
  allowExceedTotal?: boolean;
  note?: string;
}): {
  ok: boolean;
  requiresWarning?: boolean;
  warningMessage?: string;
  error?: string;
  paidNow?: number;
  cumulativePaid?: number;
  remainingAmount?: number;
  isFullyPaid?: boolean;
} {
  const cleanPay = roundMoney(params.payAmount);
  if (!Number.isFinite(cleanPay) || cleanPay <= 0) {
    return { ok: false, error: 'Enter a valid payment amount greater than 0.' };
  }

  const prevState = safeReadFinance();
  const target = prevState.withdrawals.find((w) => w.id === params.withdrawalId);
  if (!target) {
    return { ok: false, error: 'Withdrawal request not found.' };
  }

  const prog = getWithdrawalProgress(target);
  const maxAllowed = prog.remainingAmount > 0 ? prog.remainingAmount : prog.totalAmount;

  if (cleanPay > maxAllowed && !params.allowExceedTotal) {
    return {
      ok: false,
      requiresWarning: true,
      warningMessage: `Pay amount (${cleanPay}) is more than Remaining/Withdrawal Amount (${maxAllowed}). Do you want to continue?`,
      remainingAmount: prog.remainingAmount,
    };
  }

  const nowIso = new Date().toISOString();
  const paidDateLabel = formatDisplayTimestamp(nowIso);
  let nextCumulative = roundMoney(prog.paidAmount + cleanPay);
  let nextRemaining = roundMoney(Math.max(0, prog.totalAmount - nextCumulative));
  let updatedRecord: PartnerWithdrawalRequest | null = null;

  updateServiceFinanceState((prev) => ({
    ...prev,
    withdrawals: prev.withdrawals.map((w) => {
      if (w.id !== params.withdrawalId) return w;
      const curProg = getWithdrawalProgress(w);
      const nextPaid = roundMoney(curProg.paidAmount + cleanPay);
      const effectiveTotal =
        params.allowExceedTotal && nextPaid > curProg.totalAmount ? nextPaid : curProg.totalAmount;
      const rem = roundMoney(Math.max(0, effectiveTotal - nextPaid));
      const fullyPaid = rem <= 0;

      nextCumulative = nextPaid;
      nextRemaining = rem;

      const entry: PayoutPaymentHistoryEntry = {
        id: `WD-PAY-${w.id}-${Date.now()}`,
        date: paidDateLabel,
        dateIso: nowIso,
        originalAmount: curProg.originalAmount,
        paidAmount: cleanPay,
        cumulativePaidAmount: nextPaid,
        remainingAmount: rem,
        overLimitConfirmed: Boolean(params.allowExceedTotal && cleanPay > curProg.remainingAmount),
        note:
          params.note?.trim() ||
          (fullyPaid
            ? `Fully Paid to ${w.providerName}`
            : `Partial Withdrawal Paid (${cleanPay} paid, ${rem} remaining)`),
      };

      updatedRecord = {
        ...w,
        originalAmount: w.originalAmount ?? curProg.originalAmount,
        amount: effectiveTotal,
        paidAmount: nextPaid,
        remainingAmount: rem,
        status: fullyPaid ? 'Paid to Bank' : 'Partially Paid',
        paidAt: fullyPaid ? paidDateLabel : w.paidAt,
        paymentHistory: [entry, ...curProg.history],
      };
      return updatedRecord;
    }),
  }));

  if (updatedRecord) {
    void syncWithdrawalToServer(updatedRecord, 'PATCH');
  }

  return {
    ok: true,
    paidNow: cleanPay,
    cumulativePaid: nextCumulative,
    remainingAmount: nextRemaining,
    isFullyPaid: nextRemaining <= 0,
  };
}

export function markWithdrawalPaid(withdrawalId: string): ServiceFinanceState {
  const prev = safeReadFinance();
  const wd = prev.withdrawals.find((w) => w.id === withdrawalId);
  if (wd) {
    const prog = getWithdrawalProgress(wd);
    const amountToPay = prog.remainingAmount > 0 ? prog.remainingAmount : prog.totalAmount;
    if (amountToPay > 0) {
      payWithdrawalPartialOrFull({ withdrawalId, payAmount: amountToPay, allowExceedTotal: true });
      return safeReadFinance();
    }
  }
  return prev;
}

export function getServiceFinancialTotals(
  state: ServiceFinanceState,
  serviceId: AppServiceId,
  ordersOverride?: ServiceFinanceOrderRecord[]
) {
  const sourceOrders = Array.isArray(ordersOverride) ? ordersOverride : state.orders;
  // Commission & earnings ONLY enter wallet totals after payment receipt / order completion
  const svcOrders = sourceOrders.filter(
    (o) => o.serviceId === serviceId && isOrderPaymentReceived(o)
  );
  const grossTotal = roundMoney(svcOrders.reduce((s, o) => s + (o.amount || 0), 0));
  const totalEatsCommission = roundMoney(
    svcOrders.reduce(
      (s, o) =>
        s +
        roundMoney(
          o.eatsCommissionAmount ?? Math.max(0, (o.amount || 0) - (o.partnerEarningAmount ?? o.amount ?? 0))
        ),
      0
    )
  );
  const totalPartnerEarning = roundMoney(
    svcOrders.reduce((s, o) => {
      const comm = roundMoney(
        o.eatsCommissionAmount ?? Math.max(0, (o.amount || 0) - (o.partnerEarningAmount ?? o.amount ?? 0))
      );
      return s + roundMoney(Math.max(0, (o.amount || 0) - comm));
    }, 0)
  );
  const paidToPartners = roundMoney(
    svcOrders
      .filter((o) => o.payoutStatus !== 'Refunded' && o.payoutStatus !== 'Cash Udhaar Recorded')
      .reduce((s, o) => s + getOrderPayoutProgress(o).paidAmount, 0)
  );
  const inPartnerWallet = roundMoney(
    svcOrders
      .filter(
        (o) =>
          o.payoutStatus === 'In Partner Wallet' &&
          !isCashPaymentMethod(o.paymentMethod)
      )
      .reduce((s, o) => s + getOrderPayoutProgress(o).remainingAmount, 0)
  );
  const returnHoldAmount = roundMoney(
    svcOrders
      .filter(
        (o) =>
          o.payoutStatus === '3-Day Return Hold' ||
          o.payoutStatus === 'Hold Pending Release'
      )
      .reduce((s, o) => s + getOrderPayoutProgress(o).remainingAmount, 0)
  );
  const pendingPayoutAmount = roundMoney(
    svcOrders
      .filter(
        (o) =>
          o.payoutStatus !== 'Paid to Bank' &&
          o.payoutStatus !== 'Refunded' &&
          o.payoutStatus !== 'Cash Udhaar Recorded'
      )
      .reduce((s, o) => s + getOrderPayoutProgress(o).remainingAmount, 0)
  );

  const combinedAllMethodsRemaining = roundMoney(
    svcOrders.reduce((s, o) => s + getOrderPayoutProgress(o).remainingAmount, 0)
  );

  const serviceUdhaarTotal = roundMoney(
    Object.values(state.udhaarAccounts || {})
      .filter((a) => a.serviceId === serviceId)
      .reduce((s, a) => s + a.udhaarBalance, 0)
  );

  return {
    orderCount: svcOrders.length,
    grossTotal,
    totalGrossReceived: grossTotal,
    totalCommissionDeducted: totalEatsCommission,
    totalEatsCommission,
    totalPartnerEarning,
    paidToPartners,
    inPartnerWallet,
    returnHoldAmount,
    pendingPayoutAmount,
    combinedAllMethodsRemaining,
    serviceUdhaarTotal,
  };
}

export function getPartnerWalletSummary(
  state: ServiceFinanceState,
  serviceId: AppServiceId,
  partnerFilter?: { partnerId?: string; partnerName?: string },
  ordersOverride?: ServiceFinanceOrderRecord[]
) {
  const cleanPid = (partnerFilter?.partnerId || '').trim();
  const cleanPname = (partnerFilter?.partnerName || '').trim().toLowerCase();
  const scopedOrders =
    ordersOverride ??
    (cleanPid || cleanPname
      ? state.orders.filter((o) => {
          if (o.serviceId !== serviceId) return false;
          const oPid = (o.partnerId || '').trim();
          const oProvId = (o.providerId || '').trim();
          if (cleanPid && (oPid === cleanPid || oProvId === cleanPid)) return true;
          const oPname = (o.partnerName || o.providerName || '').trim().toLowerCase();
          if (!oPid && !oProvId && cleanPname && oPname === cleanPname) return true;
          return false;
        })
      : undefined);
  const totals = getServiceFinancialTotals(state, serviceId, scopedOrders);
  const matchingWithdrawals = state.withdrawals.filter((w) => {
    if (w.serviceId !== serviceId) return false;
    if (!cleanPid && !cleanPname) return true;
    const sameId = Boolean(cleanPid && w.partnerId && w.partnerId === cleanPid);
    const sameName = Boolean(
      cleanPname && w.partnerName && w.partnerName.trim().toLowerCase() === cleanPname
    );
    if (cleanPid) {
      return sameId || (!w.partnerId && sameName);
    }
    return sameName;
  });
  const withdrawnPending = roundMoney(
    matchingWithdrawals
      .filter((w) => w.status === 'Pending')
      .reduce((s, w) => s + w.amount, 0)
  );
  const withdrawnPaid = roundMoney(
    matchingWithdrawals
      .filter((w) => w.status === 'Paid to Bank')
      .reduce((s, w) => s + w.amount, 0)
  );
  const udhaar = getPartnerUdhaarStatus(state, {
    serviceId,
    partnerId: partnerFilter?.partnerId,
    partnerName: partnerFilter?.partnerName,
  });

  const grossWalletAvailable = Math.max(
    0,
    roundMoney(
      (serviceId === 'drive' || serviceId === 'homeservices'
        ? totals.inPartnerWallet
        : totals.pendingPayoutAmount - totals.returnHoldAmount) -
        withdrawnPending -
        withdrawnPaid
    )
  );

  const availableWallet = roundMoney(
    udhaar.udhaarBalance > 0
      ? Math.max(0, grossWalletAvailable - udhaar.udhaarBalance)
      : grossWalletAvailable
  );

  // Partner Wallet Top Split:
  // 1) Company Share Pending = unpaid company commission owed from Cash orders (Udhaar)
  // 2) Your Earning = partner net share after commission across all received orders (minus withdrawals)
  // 3) Total Balance = Full balance including still-pending Company Share (Your Earning + Company Share Pending)
  const companySharePending = roundMoney(Math.max(0, udhaar.udhaarBalance));
  const yourEarning = Math.max(
    0,
    roundMoney(totals.totalPartnerEarning - withdrawnPending - withdrawnPaid)
  );
  const totalBalance = roundMoney(yourEarning + companySharePending);

  const grossCombinedBalance = totalBalance;
  const combinedAllMethodsBalance = yourEarning;

  const displaySignedWallet =
    udhaar.udhaarBalance > 0 && grossWalletAvailable === 0
      ? -udhaar.udhaarBalance
      : availableWallet;

  return {
    ...totals,
    availableWallet,
    totalBalance,
    companySharePending,
    yourEarning,
    grossCombinedBalance,
    combinedAllMethodsBalance,
    displaySignedWallet,
    udhaarBalance: companySharePending,
    totalAutoDeducted: roundMoney(udhaar.account?.totalUdhaarRepaid ?? 0),
    isBlockedByUdhaar: udhaar.isBlocked,
    udhaarAccount: udhaar.account,
    withdrawnPending,
    withdrawnPaid,
  };
}

export function getPartnerPeriodEarnings(
  orders: ServiceFinanceOrderRecord[],
  serviceId: AppServiceId
): { today: number; week: number; month: number; completedCount: number } {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const weekAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  let today = 0;
  let week = 0;
  let month = 0;
  let completedCount = 0;

  for (const ord of orders) {
    if (ord.serviceId !== serviceId) continue;
    if (!isOrderPaymentReceived(ord)) continue;
    const comm = roundMoney(
      ord.eatsCommissionAmount ??
        Math.max(0, (ord.amount || 0) - (ord.partnerEarningAmount ?? ord.amount ?? 0))
    );
    const earning = roundMoney(Math.max(0, (ord.amount || 0) - comm));
    const t = Date.parse(parseOrderIso(ord));
    if (t >= startOfToday) today = roundMoney(today + earning);
    if (t >= weekAgo) week = roundMoney(week + earning);
    if (t >= startOfMonth) month = roundMoney(month + earning);
    completedCount += 1;
  }

  return { today, week, month, completedCount };
}

export function getCommissionDashboardStats(
  state: ServiceFinanceState,
  ordersOverride?: ServiceFinanceOrderRecord[]
) {
  const sourceOrders = Array.isArray(ordersOverride) ? ordersOverride : state.orders;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const weekAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  let todayCommission = 0;
  let weekCommission = 0;
  let monthCommission = 0;
  let allTimeCommission = 0;
  let eatsMainWalletTotal = 0;

  for (const ord of sourceOrders) {
    if (!isOrderPaymentReceived(ord)) continue;
    const t = Date.parse(parseOrderIso(ord));
    const comm = ord.eatsCommissionAmount || 0;
    allTimeCommission = roundMoney(allTimeCommission + comm);
    if (t >= startOfToday) todayCommission = roundMoney(todayCommission + comm);
    if (t >= weekAgo) weekCommission = roundMoney(weekCommission + comm);
    if (t >= startOfMonth) monthCommission = roundMoney(monthCommission + comm);

    if (!isCashPaymentMethod(ord.paymentMethod) && ord.platformCollectedByEats) {
      eatsMainWalletTotal = roundMoney(eatsMainWalletTotal + ord.amount);
    }
  }

  const udhaarList = Object.values(state.udhaarAccounts || {}).sort(
    (a, b) => b.udhaarBalance - a.udhaarBalance
  );
  const totalPendingUdhaar = roundMoney(
    udhaarList.reduce((s, a) => s + a.udhaarBalance, 0)
  );
  const blockedPartnersCount = udhaarList.filter((a) => a.isBlocked).length;

  const byService = ALL_SERVICE_IDS.map((id) => {
    const rule = state.rules[id];
    const totals = getServiceFinancialTotals(state, id, sourceOrders);
    return {
      serviceId: id,
      rule,
      ...totals,
    };
  });

  const heldOrders = sourceOrders.filter(
    (o) =>
      o.payoutStatus === 'Hold Pending Release' ||
      o.payoutStatus === '3-Day Return Hold' ||
      ((o.serviceId === 'homeservices' || o.serviceId === 'marketplace') &&
        o.flowStageIndex >= state.rules[o.serviceId].flowSteps.length - 1 &&
        (o.holdDaysRemaining ?? 0) > 0 &&
        o.payoutStatus !== 'Paid to Bank' &&
        o.payoutStatus !== 'Cash Udhaar Recorded')
  );

  return {
    todayCommission,
    weekCommission,
    monthCommission,
    allTimeCommission,
    eatsMainWalletTotal,
    totalPendingUdhaar,
    blockedPartnersCount,
    udhaarList,
    byService,
    heldOrders,
  };
}

export function getCountryPaymentLabels(countryCode?: string | null) {
  const cfg = getCountryBankingConfig(countryCode);
  return {
    countryName: cfg.countryName,
    flag: cfg.flag,
    currencyCode: cfg.currencyCode,
    bankNames: cfg.banks.map((b) => b.name),
    mobileNames: cfg.mobileAccounts.map((m) => m.name),
    primaryBank: cfg.defaultBank,
    primaryMobile: cfg.defaultMobileAccount,
    accountLabel: cfg.accountLabel,
    banks: cfg.banks,
    mobileAccounts: cfg.mobileAccounts,
  };
}

export function useServiceFinance() {
  const [finance, setFinance] = useState<ServiceFinanceState>(() => safeReadFinance());

  useEffect(() => {
    const sync = () => setFinance(safeReadFinance());
    window.addEventListener(FINANCE_UPDATE_EVENT, sync);
    window.addEventListener(BOOKINGS_SYNCED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FINANCE_UPDATE_EVENT, sync);
      window.removeEventListener(BOOKINGS_SYNCED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return finance;
}

export interface UnifiedCustomerBookingItem {
  id: string;
  serviceId: AppServiceId | string;
  rawServiceId?: string;
  serviceTitle: string;
  customerName: string;
  partnerName: string;
  summary: string;
  amount: number;
  paymentMethod?: string;
  collectedPaymentType?: CollectedPaymentType;
  paymentClearStatus?: PaymentClearStatus;
  collectedByPartnerName?: string;
  flowStageIndex?: number;
  flowStageLabel?: string;
  bookingStatus?: BookingDecisionStatus;
  countryCode: string;
  createdAt: string;
  sortTimestamp: number;
  statusInfo: CustomerBookingStatusInfo;
  deliveryOtp?: string;
  orderPhoto?: string;
  customerRating?: number;
  customerReview?: string;
  ratedAtIso?: string;
}

const SERVICE_LABEL_MAP: Record<string, string> = {
  eats: 'Eats & Food Delivery',
  mart: 'Mart & Grocery',
  marketplace: 'Marketplace',
  drive: 'Smart Drive',
  homeservices: 'Home Services',
  spa: 'Spa & Salon',
};

function mapStoredDecisionStatus(
  rawStatus?: string,
  meta?: {
    serviceId: AppServiceId | string;
    stageLabel?: string;
    cancelledBy?: 'customer' | 'partner' | 'admin';
    cancelReason?: string;
    acceptedAt?: string;
    cancelledAt?: string;
  }
): CustomerBookingStatusInfo {
  const s = (rawStatus || '').toLowerCase();
  if (s === 'cancelled' || s === 'rejected' || s === 'refunded') {
    const actorText =
      meta?.cancelledBy === 'customer'
        ? 'Cancelled by you'
        : meta?.cancelledBy === 'admin'
          ? 'Cancelled by Admin'
          : meta?.cancelledBy === 'partner'
            ? 'Cancelled by Partner'
            : 'Booking cancelled';
    return {
      status: 'cancelled',
      label: 'Cancelled',
      shortLabel: 'Cancelled',
      subLabel: meta?.cancelReason ? `${actorText} — ${meta.cancelReason}` : actorText,
      tone: 'red',
      isAccepted: false,
      isCancelled: true,
      isPending: false,
      isCompleted: false,
      cancelledBy: meta?.cancelledBy,
      cancelReason: meta?.cancelReason,
      cancelledAt: meta?.cancelledAt,
    };
  }
  if (s === 'completed' || s === 'delivered') {
    return {
      status: 'completed',
      label: 'Completed',
      shortLabel: 'Completed',
      subLabel: meta?.stageLabel || 'Service completed',
      tone: 'emerald',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: true,
      acceptedAt: meta?.acceptedAt,
    };
  }
  if (
    s === 'in progress' ||
    s === 'in_progress' ||
    s === 'in_transit' ||
    s === 'packing' ||
    s === 'dispatched' ||
    s === 'out_for_delivery' ||
    s === 'specialist-assigned' ||
    s === 'en-route' ||
    s === 'in-session'
  ) {
    return {
      status: 'in_progress',
      label: 'In Progress',
      shortLabel: 'In Progress',
      subLabel:
        meta?.stageLabel ||
        rawStatus?.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) ||
        'Accepted & in progress',
      tone: 'blue',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: false,
      acceptedAt: meta?.acceptedAt,
    };
  }
  if (s === 'accepted' || s === 'confirmed' || s === 'scheduled') {
    return {
      status: 'accepted',
      label: 'Accepted',
      shortLabel: 'Accepted',
      subLabel:
        meta?.stageLabel ||
        (s === 'scheduled' ? 'Accepted & scheduled by partner' : 'Accepted by partner'),
      tone: 'emerald',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: false,
      acceptedAt: meta?.acceptedAt,
    };
  }
  return {
    status: 'pending',
    label: 'Pending Acceptance',
    shortLabel: 'Pending',
    subLabel: meta?.stageLabel || 'Waiting for partner to accept',
    tone: 'amber',
    isAccepted: false,
    isCancelled: false,
    isPending: true,
    isCompleted: false,
  };
}

export function getUnifiedCustomerBookings(): UnifiedCustomerBookingItem[] {
  const finance = safeReadFinance();
  const byId = new Map<string, UnifiedCustomerBookingItem>();

  // 1. Finance ledger orders (canonical across services)
  for (const ord of finance.orders) {
    const info = getCustomerBookingStatusInfo(ord, finance.rules[ord.serviceId]);
    const sortTs = Date.parse(parseOrderIso(ord)) || Date.now();
    byId.set(ord.id, {
      id: ord.id,
      serviceId: ord.serviceId,
      rawServiceId: ord.rawServiceId,
      serviceTitle: getOrderServiceDisplayLabel(ord),
      customerName: ord.customerName || 'Customer',
      partnerName: ord.partnerName || 'Partner',
      summary: ord.summary,
      amount: ord.amount,
      paymentMethod: ord.paymentMethod,
      collectedPaymentType: getOrderPaymentBadgeType(ord),
      paymentClearStatus: getOrderPaymentClearLabel(ord),
      collectedByPartnerName: ord.collectedByPartnerName || ord.partnerName,
      flowStageIndex: ord.flowStageIndex,
      flowStageLabel: ord.flowStageLabel,
      bookingStatus: ord.bookingStatus,
      countryCode: ord.countryCode || 'AE',
      createdAt: ord.createdAt,
      sortTimestamp: sortTs,
      statusInfo: info,
      deliveryOtp: ord.deliveryOtp,
      orderPhoto: ord.orderPhoto || ord.itemPhotos?.[0]?.photoUrl,
      customerRating: ord.customerRating,
      customerReview: ord.customerReview,
      ratedAtIso: ord.ratedAtIso,
    });
  }

  // 2. Mart orders (sc_mart_orders_v1)
  try {
    const raw = window.localStorage.getItem('sc_mart_orders_v1');
    if (raw) {
      const martOrders = JSON.parse(raw) as Array<{
        id: string;
        itemsSummary?: string;
        address?: string;
        total?: number;
        paymentMethod?: string;
        status?: string;
        createdAt?: string;
        cancelledBy?: 'customer' | 'partner' | 'admin';
        cancelReason?: string;
        acceptedAt?: string;
        cancelledAt?: string;
      }>;
      if (Array.isArray(martOrders)) {
        for (const m of martOrders) {
          if (!m?.id) continue;
          const statusInfo = mapStoredDecisionStatus(m.status, {
            serviceId: 'mart',
            cancelledBy: m.cancelledBy,
            cancelReason: m.cancelReason,
            acceptedAt: m.acceptedAt,
            cancelledAt: m.cancelledAt,
          });
          const existing = byId.get(m.id);
          if (existing) {
            // Keep more specific Mart status if store was mutated directly
            if (statusInfo.status === 'cancelled' || !existing.statusInfo.isCancelled) {
              existing.statusInfo = statusInfo;
            }
          } else {
            byId.set(m.id, {
              id: m.id,
              serviceId: 'mart',
              serviceTitle: SERVICE_LABEL_MAP.mart,
              customerName: 'Customer',
              partnerName: 'Mart Partner Hub',
              summary: m.itemsSummary || 'Mart Order',
              amount: Number(m.total || 0),
              paymentMethod: m.paymentMethod,
              countryCode: 'AE',
              createdAt: m.createdAt || 'Recent',
              sortTimestamp: Date.parse(m.createdAt || '') || Date.now(),
              statusInfo,
            });
          }
        }
      }
    }
  } catch {
    // ignore
  }

  // 3. Spa bookings (sc_spa_bookings_v1)
  try {
    const raw = window.localStorage.getItem('sc_spa_bookings_v1');
    if (raw) {
      const spaBookings = JSON.parse(raw) as Array<{
        id: string;
        visitMode?: string;
        branchName?: string;
        specialistName?: string;
        total?: number;
        paymentMethod?: string;
        status?: string;
        createdAt?: string;
        items?: Array<{ name: string; qty: number; imageUrl?: string }>;
        cancelledBy?: 'customer' | 'partner' | 'admin';
        cancelReason?: string;
        acceptedAt?: string;
        cancelledAt?: string;
      }>;
      if (Array.isArray(spaBookings)) {
        for (const s of spaBookings) {
          if (!s?.id) continue;
          const spaPhoto = Array.isArray(s.items)
            ? s.items.find((it) => typeof it?.imageUrl === 'string' && it.imageUrl.trim())?.imageUrl
            : undefined;
          const statusInfo = mapStoredDecisionStatus(s.status, {
            serviceId: 'spa',
            cancelledBy: s.cancelledBy,
            cancelReason: s.cancelReason,
            acceptedAt: s.acceptedAt,
            cancelledAt: s.cancelledAt,
          });
          const existing = byId.get(s.id);
          if (existing) {
            if (statusInfo.status === 'cancelled' || !existing.statusInfo.isCancelled) {
              existing.statusInfo = statusInfo;
            }
            if (!existing.orderPhoto && spaPhoto) {
              existing.orderPhoto = spaPhoto;
            }
          } else {
            const summary =
              Array.isArray(s.items) && s.items.length > 0
                ? s.items.map((i) => `${i.qty}x ${i.name}`).join(', ')
                : 'Spa & Salon Session';
            byId.set(s.id, {
              id: s.id,
              serviceId: 'spa',
              serviceTitle: SERVICE_LABEL_MAP.spa,
              customerName: 'Customer',
              partnerName: s.specialistName || s.branchName || 'Spa Specialist',
              summary,
              amount: Number(s.total || 0),
              paymentMethod: s.paymentMethod,
              countryCode: 'AE',
              createdAt: s.createdAt || 'Recent',
              sortTimestamp: Date.parse(s.createdAt || '') || Date.now(),
              statusInfo,
              orderPhoto: spaPhoto,
            });
          }
        }
      }
    }
  } catch {
    // ignore
  }

  // 4. Home Services bookings (sc_admin_v3_bookings)
  try {
    const raw = window.localStorage.getItem('sc_admin_v3_bookings');
    if (raw) {
      const hsBookings = JSON.parse(raw) as Array<{
        id: string;
        customerName?: string;
        providerName?: string;
        serviceName?: string;
        category?: string;
        totalPrice?: number;
        paymentMethod?: string;
        status?: string;
        createdAt?: string;
        date?: string;
        time?: string;
        cancelledBy?: 'customer' | 'partner' | 'admin';
        cancelReason?: string;
      }>;
      if (Array.isArray(hsBookings)) {
        for (const h of hsBookings) {
          if (!h?.id) continue;
          const statusInfo = mapStoredDecisionStatus(h.status, {
            serviceId: 'homeservices',
            stageLabel: h.status === 'Scheduled' ? `Accepted · ${h.date || ''} ${h.time || ''}`.trim() : undefined,
            cancelledBy: h.cancelledBy,
            cancelReason: h.cancelReason,
          });
          const existing = byId.get(h.id);
          if (existing) {
            if (statusInfo.status === 'cancelled' || !existing.statusInfo.isCancelled) {
              existing.statusInfo = statusInfo;
            }
          } else {
            byId.set(h.id, {
              id: h.id,
              serviceId: 'homeservices',
              serviceTitle: SERVICE_LABEL_MAP.homeservices,
              customerName: h.customerName || 'Customer',
              partnerName: h.providerName || 'Home Service Pro',
              summary: h.serviceName || h.category || 'Home Service',
              amount: Number(h.totalPrice || 0),
              paymentMethod: h.paymentMethod,
              countryCode: 'AE',
              createdAt: h.createdAt || `${h.date || ''} ${h.time || ''}`.trim() || 'Recent',
              sortTimestamp: Date.parse(h.createdAt || '') || Date.now(),
              statusInfo,
            });
          }
        }
      }
    }
  } catch {
    // ignore
  }

  // 5. Fallback generic service orders (sc_service_orders_v1)
  try {
    const raw = window.localStorage.getItem('sc_service_orders_v1');
    if (raw) {
      const svcOrders = JSON.parse(raw) as Array<{
        id: string;
        serviceId?: string;
        serviceTitle?: string;
        itemsSummary?: string;
        total?: number;
        timestamp?: string;
        status?: string;
        cancelledBy?: 'customer' | 'partner' | 'admin';
        cancelReason?: string;
      }>;
      if (Array.isArray(svcOrders)) {
        for (const o of svcOrders) {
          if (!o?.id) continue;
          const statusInfo = mapStoredDecisionStatus(o.status, {
            serviceId: o.serviceId || 'service',
            cancelledBy: o.cancelledBy,
            cancelReason: o.cancelReason,
          });
          const existing = byId.get(o.id);
          if (!existing) {
            byId.set(o.id, {
              id: o.id,
              serviceId: o.serviceId || 'service',
              serviceTitle:
                SERVICE_LABEL_MAP[o.serviceId || ''] || o.serviceTitle || 'Service Booking',
              customerName: 'Customer',
              partnerName: 'Service Partner',
              summary: o.itemsSummary || 'Service Order',
              amount: Number(o.total || 0),
              countryCode: 'AE',
              createdAt: o.timestamp || 'Recent',
              sortTimestamp: Date.parse(o.timestamp || '') || Date.now(),
              statusInfo,
            });
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return Array.from(byId.values()).sort((a, b) => b.sortTimestamp - a.sortTimestamp);
}

export function useUnifiedCustomerBookings() {
  const [bookings, setBookings] = useState<UnifiedCustomerBookingItem[]>(() =>
    getUnifiedCustomerBookings()
  );

  useEffect(() => {
    const sync = () => setBookings(getUnifiedCustomerBookings());
    window.addEventListener(FINANCE_UPDATE_EVENT, sync);
    window.addEventListener(BOOKINGS_SYNCED_EVENT, sync);
    window.addEventListener('sc-admin-config-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FINANCE_UPDATE_EVENT, sync);
      window.removeEventListener(BOOKINGS_SYNCED_EVENT, sync);
      window.removeEventListener('sc-admin-config-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return bookings;
}

export const OPEN_RATING_MODAL_EVENT = 'sc-open-rating-modal';

export function openCustomerRatingModal(orderId: string): void {
  if (typeof window === 'undefined' || !orderId) return;
  window.dispatchEvent(
    new CustomEvent(OPEN_RATING_MODAL_EVENT, { detail: { orderId } })
  );
}

export function submitOrderRatingAndReview(params: {
  orderId: string;
  rating: number;
  review?: string;
  customerName?: string;
  skipDriveServerPatch?: boolean;
}): { ok: boolean; error?: string; order?: ServiceFinanceOrderRecord } {
  const cleanRating = Math.max(1, Math.min(5, Math.round(Number(params.rating))));
  if (!Number.isFinite(cleanRating) || cleanRating < 1 || cleanRating > 5) {
    return { ok: false, error: 'Please select a star rating from 1 to 5.' };
  }
  const cleanReview = typeof params.review === 'string' ? params.review.trim().slice(0, 500) : '';
  const ratedAtIso = new Date().toISOString();

  const prev = safeReadFinance();
  const existing = prev.orders.find((o) => o.id === params.orderId);
  if (!existing) {
    return { ok: false, error: 'Order not found.' };
  }

  const nextState = updateServiceFinanceState((cur) => ({
    ...cur,
    orders: cur.orders.map((ord) =>
      ord.id === params.orderId
        ? {
            ...ord,
            customerRating: cleanRating,
            ...(cleanReview ? { customerReview: cleanReview } : { customerReview: undefined }),
            ratedAtIso,
            ...(params.customerName && !ord.customerName ? { customerName: params.customerName } : {}),
          }
        : ord
    ),
  }));

  const updatedOrd = nextState.orders.find((o) => o.id === params.orderId);
  if (updatedOrd) {
    patchServiceOrderOnServer(updatedOrd);
    if (updatedOrd.assignedRiderId) {
      recordRiderRatingFromCustomer({
        riderId: updatedOrd.assignedRiderId,
        orderId: updatedOrd.id,
        customerName: updatedOrd.customerName || params.customerName || 'Customer',
        stars: cleanRating,
        comment: cleanReview,
      });
    }
    if (
      !params.skipDriveServerPatch &&
      updatedOrd.serviceId === 'drive' &&
      updatedOrd.rawServiceId !== 'taxi' &&
      typeof window !== 'undefined'
    ) {
      fetch(`/api/orders/${encodeURIComponent(updatedOrd.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: cleanRating,
          reviewText: cleanReview,
          ratedAtIso,
        }),
      }).catch(() => {});
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
  }
  return { ok: true, order: updatedOrd };
}

export function getPartnerAverageRating(
  orders: ServiceFinanceOrderRecord[],
  opts?: {
    partnerId?: string;
    partnerName?: string;
    serviceId?: string;
    rawServiceId?: string;
    extraRatings?: Array<{ rating: number }>;
  }
): {
  averageRating: number | null;
  formattedRating: string;
  reviewCount: number;
  ratedOrders: ServiceFinanceOrderRecord[];
} {
  const targetPartnerId = (opts?.partnerId || '').trim().toLowerCase();
  const targetPartnerName = (opts?.partnerName || '').trim().toLowerCase();
  const targetServiceId = (opts?.serviceId || '').trim().toLowerCase();
  const targetRawServiceId = (opts?.rawServiceId || '').trim().toLowerCase();

  const allRated = orders.filter(
    (o) => typeof o.customerRating === 'number' && o.customerRating >= 1 && o.customerRating <= 5
  );

  const serviceScoped = allRated.filter((o) => {
    if (!targetServiceId && !targetRawServiceId) return true;
    const oSid = String(o.serviceId || '').toLowerCase();
    const oRaw = String(o.rawServiceId || '').toLowerCase();
    if (targetRawServiceId === 'taxi') {
      return oRaw === 'taxi' || o.id.startsWith('TAXI-');
    }
    return (
      (targetServiceId && oSid === targetServiceId) ||
      (targetRawServiceId && (oRaw === targetRawServiceId || oSid === targetRawServiceId))
    );
  });

  const partnerSpecific = serviceScoped.filter((o) => {
    const pid = String(o.partnerId || '').trim().toLowerCase();
    const pname = String(o.partnerName || '').trim().toLowerCase();
    const idMatch = Boolean(targetPartnerId && pid && pid === targetPartnerId);
    const nameMatch = Boolean(targetPartnerName && pname && pname === targetPartnerName);
    return idMatch || nameMatch;
  });

  // Use partner-specific rated orders if partner identifiers are provided & matched;
  // otherwise fallback to service-scoped rated orders when acting as the service's primary hub
  const matchedOrders =
    partnerSpecific.length > 0
      ? partnerSpecific
      : !targetPartnerId && !targetPartnerName
        ? serviceScoped
        : serviceScoped.filter((o) => {
            const pid = String(o.partnerId || '').trim().toLowerCase();
            return !pid || pid.startsWith('partner-') || pid === 'demo';
          });

  const sortedOrders = [...matchedOrders].sort((a, b) => {
    const ta = Date.parse(a.ratedAtIso || a.createdAtIso || '') || 0;
    const tb = Date.parse(b.ratedAtIso || b.createdAtIso || '') || 0;
    return tb - ta;
  });

  const extra = (opts?.extraRatings || []).filter(
    (r) => typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 5
  );

  const totalCount = sortedOrders.length + extra.length;
  if (totalCount === 0) {
    return {
      averageRating: null,
      formattedRating: 'New',
      reviewCount: 0,
      ratedOrders: [],
    };
  }

  const sumOrders = sortedOrders.reduce((s, o) => s + Number(o.customerRating || 0), 0);
  const sumExtra = extra.reduce((s, r) => s + Number(r.rating || 0), 0);
  const avg = Math.round(((sumOrders + sumExtra) / totalCount) * 10) / 10;

  return {
    averageRating: avg,
    formattedRating: avg.toFixed(1),
    reviewCount: totalCount,
    ratedOrders: sortedOrders,
  };
}

export function markCompanyCommissionPaid(params: {
  orderId: string;
  paid?: boolean;
  paidBy?: string;
}): ServiceFinanceState {
  const isPaid = params.paid !== false;
  const nowIso = new Date().toISOString();
  const paidBy = (params.paidBy || 'Super Admin').trim() || 'Super Admin';
  let patchedOrder: ServiceFinanceOrderRecord | undefined;

  const nextState = updateServiceFinanceState((prev) => {
    const prevSettlements = prev.companyCommissionSettlements || {};
    const nextSettlements = {
      ...prevSettlements,
      [params.orderId]: {
        paid: isPaid,
        ...(isPaid ? { paidAt: nowIso, paidBy } : {}),
      },
    };

    const nextOrders = prev.orders.map((ord) => {
      if (ord.id !== params.orderId) return ord;
      const updated: ServiceFinanceOrderRecord = {
        ...ord,
        companyCommissionPaid: isPaid,
        companyCommissionPaidAt: isPaid ? nowIso : undefined,
        companyCommissionPaidBy: isPaid ? paidBy : undefined,
      };
      patchedOrder = updated;
      return updated;
    });

    return {
      ...prev,
      orders: nextOrders,
      companyCommissionSettlements: nextSettlements,
    };
  });

  if (patchedOrder) {
    patchServiceOrderOnServer(patchedOrder);
  }

  return nextState;
}

