import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  AdminManagerAccount,
  AdminManagerPermissions,
  AdminSessionInfo,
  AppMasterConfig,
  AppNotificationRecord,
  ChatMessageRecord,
  CompanyContact,
  FirebaseWebConfig,
  GlobalAutoTransactionRecord,
  LanguageCode,
  MasterAdminAccount,
  OrderRecord,
  OtpGatewayStatus,
  PaymentMethodType,
  RefundRequestRecord,
  SavedCard,
  ScreenId,
  ToastMessage,
  UserProfile,
  UserRole,
  VehicleTypeId,
  WithdrawHistoryItem,
} from '../types';
import {
  COMPANY_WHATSAPP_UPDATED_EVENT,
  getCompanyWhatsAppNumber,
  recordReferralActivityEvent,
  updateCompanyWhatsAppNumber,
} from '../utils/adminPanelStore';
import { safeVibrate } from '../utils/safeVibrate';
import { subscribeSseEvents, subscribeSseReconnect } from '../utils/sharedSseClient';
import {
  auth,
  DEFAULT_FIREBASE_WEB_CONFIG,
  saveOrderOrRequestToFirestore,
  signOutFirebase,
  subscribeFirebaseAuthState,
  updateOrderStatusInFirestore,
} from '../firebase';
import { findCountryByCode } from '../data/countriesData';
import {
  DEFAULT_COMPANY_CONTACT,
  DEFAULT_MASTER_ADMIN,
  DEFAULT_MASTER_CONFIG,
  DEFAULT_SAVED_CARDS,
  IMAGES,
} from '../data/smartDriveData';
import {
  AuthSession,
  LOCKED_COUNTRY_MESSAGE,
  getAuthSession as getStoredAuthSession,
  getLockedAccountCountry,
  getPartnerAccounts,
  getSavedAppCountry,
  getSavedLanguageForCustomer,
  saveAuthSession,
  saveCustomerPreferredLanguage,
  upsertCustomerCompleteRecordToAdmin,
} from '../utils/authStorage';
import {
  estimateRouteFallback,
  formatMoney,
  getCurrency,
  getResolvedVehicleSpec,
  isRtlLanguage,
  normalizeVehicleTypeId,
  VALID_LANGUAGE_CODES,
} from '../utils/i18nAndCurrency';
import { translateDynamicMessage } from '../utils/appTranslations';
import {
  isPartnerOrderRingSilenced,
  playIphoneBellSound,
  requestPartnerNotificationPermission,
  setupNotificationAudioUnlock,
  silencePartnerOrderRing,
  stopPartnerOrderRingLoop,
  syncPartnerOrderRingLoop,
} from '../utils/notificationSound';
import { setPartnerNotificationsEnabled } from '../utils/partnerPortalStore';
import {
  buildPartnerIdAliasSet,
  isOrderAcceptedLocally,
  isOrderAlertSnoozed,
  isOrderPassedLocally,
  isVerifiedFirebaseUser,
  markOrderAcceptedLocally,
  markOrderPassedLocally,
  resolveAssignedPartner,
  snoozeOrderAlertFor60s,
  subscribeIncomingServiceOrders,
  syncCustomerAccountToServer,
  syncPartnerAccountToServer,
  upsertPartnerDirectoryToFirestore,
} from '../utils/realtimeOrderSync';
import {
  extractCityFromText,
  extractPartnerVehicleType,
  getCountryDisplayName,
  getNoPartnerAvailableMessage,
  inferCountryIso,
  isOrderWithinKmRange,
  isSameCountry,
  vehiclesStrictlyMatch,
} from '../utils/countryMatching';
import {
  applyServerServiceRadiusKm,
  getServiceRadiusKm,
} from '../utils/zoneControlStore';
import {
  acceptFinanceOrderTransaction,
  advanceFinanceOrderFlow,
  BOOKINGS_SYNCED_EVENT,
  cancelFinanceOrder,
  completeFinanceOrderWithPayment,
  declineAndReassignServiceOrder,
  findActiveIncompleteRideOrder,
  getServiceFinanceState,
  getServiceRule,
  getServiceVatPct,
  recordServiceOrderToFinanceLedger,
  sanitizeVatPct,
  SINGLE_ACTIVE_ORDER_LOCK_ERROR,
  setOrderLiveTrackingStage,
  submitOrderRatingAndReview,
  type ServiceFinanceOrderRecord,
  updateServiceRuleConfig,
} from '../utils/serviceFinanceStore';

interface SmartDriveContextValue {
  screen: ScreenId;
  navigate: (next: ScreenId) => void;
  goBack: () => boolean;
  role: UserRole;
  setRole: (role: UserRole) => void;
  partnerLoggedIn: boolean;
  setPartnerLoggedIn: (loggedIn: boolean) => void;
  logoutPartner: () => Promise<void>;
  countryCode: string;
  setCountryCode: (code: string, forceFromAccount?: boolean) => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  formatAmount: (aed: number, decimals?: number) => string;
  currencyCode: string;

  // Google Maps & Firebase Auth Runtime State
  mapsApiKey: string;
  firebaseWebConfig: FirebaseWebConfig;
  quotaExceeded: boolean;
  setQuotaExceeded: (val: boolean) => void;
  liveGpsCoords: { lat: number; lng: number; accuracy?: number } | null;
  gpsStatus: 'idle' | 'locating' | 'active' | 'denied' | 'unavailable';
  requestLiveGps: (notifyOnUpdate?: boolean) => void;

  // Users & Profiles
  users: UserProfile[];
  activeCustomer: UserProfile;
  activeDriver: UserProfile;
  setActiveCustomerId: (id: string) => void;
  setActiveDriverId: (id: string) => void;
  refreshBootstrap: () => Promise<void>;
  updateProfile: (userId: string, patch: Partial<UserProfile>) => Promise<void>;
  pendingReferralCode: string;
  clearPendingReferralCode: () => void;
  joinWithReferral: (payload: {
    name: string;
    phone?: string;
    email?: string;
    role: 'customer' | 'driver';
    referralCode: string;
  }) => Promise<{
    ok: boolean;
    alreadyExists?: boolean;
    user?: UserProfile;
    referralReward?: { applied: boolean; referrerName?: string; bonusAed?: number };
    error?: string;
  }>;

  // Orders & Active Order
  orders: OrderRecord[];
  activeOrder: OrderRecord;
  setActiveOrderId: (id: string) => void;
  createOrder: (payload: {
    vehicleType: VehicleTypeId;
    pickup: string;
    dropoff: string;
    pickupLat: number;
    pickupLng: number;
    dropoffLat: number;
    dropoffLng: number;
    distanceKm: number;
    durationMins: number;
    encodedPolyline?: string;
    paymentMethod: PaymentMethodType;
    paymentLabel: string;
  }) => Promise<OrderRecord | null>;
  updateOrder: (
    orderId: string,
    patch: Partial<OrderRecord> & { action?: 'driver_decline' }
  ) => Promise<{ order?: OrderRecord; bonusUnlocked?: boolean; reassigned?: boolean; error?: string }>;

  // Chats & Unread List State
  chats: ChatMessageRecord[];
  chatThreadId: string | null;
  setChatThreadId: (threadId: string | null) => void;
  chatReadMap: Record<string, string>;
  markChatThreadRead: (threadId: string) => void;
  sendChatMessage: (payload: {
    orderId: string;
    senderRole: 'customer' | 'driver' | 'admin';
    senderName: string;
    msgType: 'text' | 'image' | 'voice' | 'location';
    text: string;
    mediaData?: string;
    durationSec?: number;
    lat?: number;
    lng?: number;
    address?: string;
  }) => Promise<ChatMessageRecord | null>;

  // Isolated Customer vs Driver Wallets
  customerWithdraws: WithdrawHistoryItem[];
  driverTransactions: WithdrawHistoryItem[];
  submitWithdraw: (payload: {
    userId: string;
    roleScope: 'customer' | 'driver';
    amountAed: number;
    bank: string;
    iban: string;
    fromBonus?: boolean;
  }) => Promise<boolean>;
  sendMobileAccountMoney: (payload: {
    senderId: string;
    roleScope: 'customer' | 'driver';
    provider: string;
    recipientMobile: string;
    recipientName?: string;
    amountAed: number;
    note?: string;
    countryCode?: string;
    toCountryCode?: string;
  }) => Promise<boolean>;
  markDriverCashDeposited: () => Promise<void>;

  // Cards & Settings
  savedCards: SavedCard[];
  addSavedCard: (card: SavedCard) => Promise<void>;
  updateSavedCard: (id: string, patch: Partial<SavedCard>) => Promise<void>;
  setDefaultCard: (id: string) => Promise<void>;
  deleteSavedCard: (id: string) => Promise<void>;
  companyContact: CompanyContact;
  updateCompanyContact: (contact: CompanyContact) => Promise<void>;
  commissionPct: number;
  setCommissionPct: (pct: number) => Promise<void>;
  setVehicleCommissionPct: (vehicleType: VehicleTypeId, pct: number) => Promise<void>;
  masterConfig: AppMasterConfig;
  vatPct: number;
  otpGatewayStatus: OtpGatewayStatus;
  updateMasterConfig: (patch: Partial<AppMasterConfig>) => Promise<void>;
  masterAdmin: MasterAdminAccount;
  setMasterAdmin: React.Dispatch<React.SetStateAction<MasterAdminAccount>>;
  toggleAdminFaceLock: (enabled: boolean) => Promise<boolean>;
  registerAdminFace: (descriptor: number[]) => Promise<{ ok: boolean; error?: string }>;
  managers: AdminManagerAccount[];
  setManagers: React.Dispatch<React.SetStateAction<AdminManagerAccount[]>>;
  adminSession: AdminSessionInfo | null;
  setAdminSession: (session: AdminSessionInfo | null) => void;
  createManager: (payload: {
    name: string;
    mobile: string;
    pin: string;
    permissions: AdminManagerPermissions;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateManager: (
    id: string,
    patch: Partial<{ name: string; mobile: string; pin: string; permissions: Partial<AdminManagerPermissions>; active: boolean }>
  ) => Promise<boolean>;
  deleteManager: (id: string) => Promise<void>;
  adminLastLogin: string;
  setAdminLastLogin: (t: string) => void;
  adminModalOpen: boolean;
  setAdminModalOpen: (open: boolean) => void;
  approveDriver: (
    driverId: string,
    status: 'approved' | 'rejected',
    rejectionReason?: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    appSent?: boolean;
    whatsappSent?: boolean;
    whatsappNotConfigured?: boolean;
    whatsappError?: string;
    whatsappFallbackUrl?: string;
  }>;
  approveUser: (
    userId: string,
    status: 'approved' | 'rejected',
    rejectionReason?: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    appSent?: boolean;
    whatsappSent?: boolean;
    whatsappNotConfigured?: boolean;
    whatsappError?: string;
    whatsappFallbackUrl?: string;
  }>;
  appNotifications: AppNotificationRecord[];
  markNotificationRead: (notificationId: string) => Promise<void>;
  approveWithdraw: (txId: string, status: 'Accepted' | 'Transferred' | 'Paid' | 'Rejected') => Promise<void>;

  // Cash Refund Requests & Global Auto Payment System
  refundRequests: RefundRequestRecord[];
  globalAutoTransactions: GlobalAutoTransactionRecord[];
  submitRefundRequest: (payload: {
    orderId: string;
    requesterRole: 'customer' | 'driver';
    reason: string;
    amountAed?: number;
    preferredMethod?: 'cash' | 'bank' | 'mobile' | 'wallet';
    bankName?: string;
    accountNumber?: string;
  }) => Promise<{ ok: boolean; error?: string; refund?: RefundRequestRecord }>;
  approveRefundRequest: (
    refundId: string,
    payload: { method: 'cash' | 'bank' | 'mobile' | 'wallet'; bankName?: string; accountNumber?: string }
  ) => Promise<{
    ok: boolean;
    error?: string;
    messageText?: string;
    whatsappSent?: boolean;
    whatsappNotConfigured?: boolean;
  }>;
  rejectRefundRequest: (refundId: string, reason?: string) => Promise<{ ok: boolean; error?: string }>;
  releaseGlobalAutoTransaction: (txId: string) => Promise<{ ok: boolean; error?: string }>;

  // UI & Audio helpers
  driverSoundEnabled: boolean;
  toggleDriverSound: () => void;
  incomingOrderAlert: OrderRecord | null;
  incomingOrderCountdownSec: number;
  getOrderRemainingSeconds: (order: OrderRecord) => number;
  incomingAlertMeta: IncomingAlertMeta | null;
  orderSoundMuted: boolean;
  browserNotifPermission: NotificationPermission | 'unsupported';
  requestBrowserNotifications: () => Promise<NotificationPermission | 'unsupported'>;
  triggerIncomingOrderAlert: (order: OrderRecord, meta?: IncomingAlertMeta) => void;
  dismissIncomingOrderAlert: (orderId?: string) => void;
  stopOrderRingSound: () => void;
  toasts: ToastMessage[];
  showToast: (title: string, body: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;
  pdfOrder: OrderRecord | null;
  openPdfModal: (order: OrderRecord) => void;
  closePdfModal: () => void;
}

export interface IncomingAlertMeta {
  whatsappSent?: boolean;
  whatsappNotConfigured?: boolean;
  smsSent?: boolean;
  smsNotConfigured?: boolean;
  alertTitle?: string;
  alertMessage?: string;
}

const FALLBACK_CUSTOMER: UserProfile = {
  id: 'u_cust_tariq',
  role: 'customer',
  name: 'Tariq Mansoori',
  phone: '+971 50 1234567',
  email: 'tariq.mansoori@smartdrive.ae',
  photo: IMAGES.customerAvatar,
  countryCode: 'ae',
  language: 'en',
  approvalStatus: 'approved',
  isOnline: true,
  walletBalance: 5000,
  bonusBalance: 100,
  todayEarning: 0,
  weekEarning: 0,
  completedTrips: 52,
  tripBonusProgress: 0,
  cashInHand: 0,
  cardTotal: 0,
  cashTotal: 0,
  walletTotal: 0,
  rating: 4.95,
  referralCode: 'SD-TARIQ-CUST',
  referralCount: 1,
  referralBonusAed: 50,
};

const FALLBACK_DRIVER: UserProfile = {
  id: 'u_drv_rashid',
  role: 'driver',
  name: 'Rashid Khan',
  phone: '+971 50 892 4110',
  email: 'rashid.khan@smartdrive.ae',
  photo: IMAGES.driverAvatar,
  countryCode: 'ae',
  language: 'en',
  vehicleType: 'pickup1ton',
  vehicleLabel: 'Pickup 1 Ton',
  plateNumber: '48210 AD',
  approvalStatus: 'approved',
  isOnline: true,
  walletBalance: 5000,
  bonusBalance: 50,
  todayEarning: 246,
  weekEarning: 1680,
  completedTrips: 18,
  tripBonusProgress: 5,
  cashInHand: 120,
  cardTotal: 2450,
  cashTotal: 420,
  walletTotal: 890,
  rating: 4.9,
  referralCode: 'SD-RASHID-DRV',
  referralCount: 0,
  referralBonusAed: 0,
};

const fallbackRoute = estimateRouteFallback('Al Quoz Dubai', 'Mussafah Abu Dhabi');

const FALLBACK_ORDER: OrderRecord = {
  id: 'SD-984210',
  invoiceNo: 'INV-SD-984210',
  customerId: 'u_cust_tariq',
  customerName: 'Tariq Mansoori',
  driverId: 'u_drv_rashid',
  driverName: 'Rashid Khan',
  vehicleType: 'pickup1ton',
  vehicleLabel: 'Pickup 1 Ton',
  plateNumber: 'Dubai - D 84820',
  pickup: 'Warehouse 12, Al Quoz Industrial 3, Dubai, UAE',
  dropoff: 'Villa 42, Mussafah Shabiya 10, Abu Dhabi, UAE',
  pickupLat: fallbackRoute.pickupCoords.lat,
  pickupLng: fallbackRoute.pickupCoords.lng,
  dropoffLat: fallbackRoute.dropoffCoords.lat,
  dropoffLng: fallbackRoute.dropoffCoords.lng,
  distanceKm: 135,
  durationMins: 85,
  baseFare: 30,
  distanceCharge: 243,
  vatAmount: 13.65,
  totalAmount: 286.65,
  adminCommissionPct: 18,
  adminCommission: 51.6,
  driverNet: 235.05,
  paymentMethod: 'card',
  paymentLabel: 'Card Payment (Emirates NBD •••• 4820)',
  status: 'completed',
  pickupPhoto: IMAGES.pickup1Ton,
  deliveryPhoto: IMAGES.car,
  customerSignature: '',
  rating: 5,
  startTime: '10:15 AM',
  endTime: '11:40 AM',
  createdAt: new Date().toISOString(),
};

const SmartDriveContext = createContext<SmartDriveContextValue | null>(null);

function mapFinanceBookingStatusToDriveStatus(
  rec: ServiceFinanceOrderRecord
): OrderRecord['status'] {
  if (rec.bookingStatus === 'cancelled') return 'cancelled';
  if (rec.bookingStatus === 'completed') return 'completed';
  if (rec.bookingStatus === 'in_progress') return 'in_transit';
  if (rec.bookingStatus === 'accepted') return 'accepted';
  if (rec.flowStageIndex >= 3) return 'completed';
  if (rec.flowStageIndex === 2) return 'in_transit';
  if (rec.flowStageIndex === 1) return 'accepted';
  return 'pending';
}

function financeRecordToDriveOrderRecord(
  rec: ServiceFinanceOrderRecord,
  meta?: Record<string, unknown>
): OrderRecord {
  const embedded = (meta?.driveOrder as Partial<OrderRecord> | undefined) || {};
  const fsMeta = (meta?.firestoreBooking as Record<string, unknown> | undefined) || {};
  const parts = (rec.summary || '').split('→').map((s) => s.trim());
  const pickupFallback = embedded.pickup || parts[0] || rec.customerAddress || 'Pickup Location';
  const dropoffFallback =
    embedded.dropoff ||
    (parts[1] ? parts[1].replace(/\([^)]*\)\s*$/, '').trim() : '') ||
    'Dropoff Location';
  return {
    id: rec.id,
    invoiceNo: embedded.invoiceNo || `INV-${rec.id}`,
    customerId:
      (typeof fsMeta.customerId === 'string' && fsMeta.customerId) ||
      embedded.customerId ||
      'customer',
    customerName: rec.customerName || embedded.customerName || 'Customer',
    driverId: rec.partnerId || embedded.driverId || '',
    driverName: rec.partnerName || embedded.driverName || 'Smart Drive Partner',
    vehicleType: embedded.vehicleType || 'car',
    vehicleLabel:
      embedded.vehicleLabel ||
      (typeof fsMeta.serviceName === 'string' ? fsMeta.serviceName : 'Smart Drive'),
    plateNumber: embedded.plateNumber || 'LIVE-SYNC',
    pickup: pickupFallback,
    dropoff: dropoffFallback,
    pickupLat: Number(embedded.pickupLat ?? 25.2048),
    pickupLng: Number(embedded.pickupLng ?? 55.2708),
    dropoffLat: Number(embedded.dropoffLat ?? 25.1972),
    dropoffLng: Number(embedded.dropoffLng ?? 55.2744),
    distanceKm: Number(embedded.distanceKm ?? 5),
    durationMins: Number(embedded.durationMins ?? 14),
    encodedPolyline: embedded.encodedPolyline,
    regionCode: rec.countryCode || embedded.regionCode || 'AE',
    autoSettled: embedded.autoSettled,
    baseFare: Number(embedded.baseFare ?? rec.amount),
    distanceCharge: Number(embedded.distanceCharge ?? 0),
    vatPct: embedded.vatPct,
    vatAmount: Number(embedded.vatAmount ?? 0),
    totalAmount: Number(rec.amount || embedded.totalAmount || 0),
    adminCommissionPct: Number(rec.commissionPct ?? embedded.adminCommissionPct ?? 20),
    adminCommission: Number(rec.eatsCommissionAmount ?? embedded.adminCommission ?? 0),
    driverNet: Number(rec.partnerEarningAmount ?? embedded.driverNet ?? 0),
    paymentMethod:
      (embedded.paymentMethod as PaymentMethodType) ||
      (rec.paymentMethod?.toLowerCase() === 'cash' || rec.paymentMethod?.toLowerCase().includes('cash')
        ? 'cash'
        : rec.paymentMethod?.toLowerCase().includes('wallet')
          ? 'wallet'
          : rec.paymentMethod?.toLowerCase().includes('online')
            ? 'online'
            : 'card'),
    paymentLabel: embedded.paymentLabel || rec.paymentMethod || 'Card',
    status: mapFinanceBookingStatusToDriveStatus(rec),
    pickupPhoto: embedded.pickupPhoto || IMAGES.pickup1Ton,
    deliveryPhoto: embedded.deliveryPhoto || IMAGES.car,
    customerSignature: embedded.customerSignature || '',
    rating:
      typeof rec.customerRating === 'number' && rec.customerRating >= 1 && rec.customerRating <= 5
        ? rec.customerRating
        : typeof embedded.rating === 'number' &&
            embedded.rating >= 1 &&
            (Boolean(embedded.ratedAtIso) || Boolean(embedded.reviewText))
          ? embedded.rating
          : 0,
    reviewText: rec.customerReview ?? embedded.reviewText,
    ratedAtIso: rec.ratedAtIso ?? embedded.ratedAtIso,
    startTime:
      embedded.startTime ||
      (typeof fsMeta.time === 'string' && fsMeta.time) ||
      'Now',
    endTime: embedded.endTime || '',
    createdAt: rec.createdAtIso || rec.createdAt || new Date().toISOString(),
    flowStageIndex: rec.flowStageIndex,
    flowStageLabel: rec.flowStageLabel,
    collectedPaymentType: rec.collectedPaymentType,
    paymentClearStatus: rec.paymentClearStatus,
    collectedByPartnerName: rec.collectedByPartnerName,
    paymentCollectedAtIso: rec.paymentCollectedAtIso,
  };
}

export const SmartDriveProvider: React.FC<{
  children: React.ReactNode;
  session?: AuthSession;
}> = ({ children, session }) => {
  const sessionPartner =
    session?.activeRole === 'partner'
      ? session.partnersByService.drive
      : undefined;

  const [screen, setScreen] = useState<ScreenId>(() => {
    try {
      const refParam = new URLSearchParams(window.location.search).get('ref')?.trim();
      if (refParam) return 'wallet';
      if (sessionPartner) return 'driver-home';
      return 'customer-home';
    } catch {
      return sessionPartner ? 'driver-home' : 'customer-home';
    }
  });
  const [role, setRoleState] = useState<UserRole>(() => (sessionPartner ? 'driver' : 'customer'));
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() => {
    try {
      const refParam = new URLSearchParams(window.location.search).get('ref')?.trim().toUpperCase();
      if (refParam) {
        localStorage.setItem('smartdrive_pending_ref', refParam);
        const url = new URL(window.location.href);
        url.searchParams.delete('ref');
        window.history.replaceState({}, '', url.toString());
        return refParam;
      }
      return localStorage.getItem('smartdrive_pending_ref') || '';
    } catch {
      return '';
    }
  });
  const [partnerLoggedIn, setPartnerLoggedInState] = useState<boolean>(() => {
    if (sessionPartner) return true;
    try {
      return localStorage.getItem('smartdrive_partner_logged_in') === 'true';
    } catch {
      return false;
    }
  });
  const [countryCode, setCountryCodeState] = useState<string>(() => {
    try {
      const locked = getLockedAccountCountry(session);
      if (locked) return locked.code.toLowerCase();
      const saved = getSavedAppCountry();
      if (saved) return saved.code.toLowerCase();
      const selectedCode = localStorage.getItem('selectedCountryCode');
      if (selectedCode) return selectedCode.toLowerCase();
      return localStorage.getItem('smartdrive_country') || 'ae';
    } catch {
      return 'ae';
    }
  });
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    try {
      const saved = (
        localStorage.getItem('app_language') ||
        localStorage.getItem('sc_app_language_v1') ||
        localStorage.getItem('smartdrive_lang') ||
        localStorage.getItem('smartChoiceLanguageCode')
      ) as LanguageCode | null;
      if (saved && VALID_LANGUAGE_CODES.includes(saved)) return saved;
      const session = getStoredAuthSession();
      if (session.activeRole === 'customer' && session.customer) {
        const custLang = getSavedLanguageForCustomer(session.customer);
        if (custLang && VALID_LANGUAGE_CODES.includes(custLang)) return custLang;
      }
      return 'en';
    } catch {
      return 'en';
    }
  });

  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || ''
  );
  const [firebaseWebConfig, setFirebaseWebConfig] = useState<FirebaseWebConfig>(DEFAULT_FIREBASE_WEB_CONFIG);
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(
    () => Boolean((window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded)
  );
  const [liveGpsCoords, setLiveGpsCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'active' | 'denied' | 'unavailable'>('idle');

  const [users, setUsers] = useState<UserProfile[]>([FALLBACK_CUSTOMER, FALLBACK_DRIVER]);
  const [activeCustomerId, setActiveCustomerId] = useState<string>(() =>
    session?.activeRole === 'customer' && session.customer?.id
      ? session.customer.id
      : 'u_cust_tariq'
  );
  const [activeDriverId, setActiveDriverId] = useState<string>(() => sessionPartner?.id || 'u_drv_rashid');
  const [orders, setOrders] = useState<OrderRecord[]>([FALLBACK_ORDER]);
  const [activeOrderId, setActiveOrderId] = useState<string>('SD-984210');
  const [chats, setChats] = useState<ChatMessageRecord[]>([]);
  const [chatThreadId, setChatThreadId] = useState<string | null>(null);
  const [chatReadMap, setChatReadMap] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('smartdrive_chat_read_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, string>;
        }
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });
  const [customerProfileOverride, setCustomerProfileOverride] = useState<{
    sessionCustomerId?: string;
    name?: string;
    email?: string;
    phone?: string;
    photo?: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem('smartdrive_customer_profile_override_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as {
          sessionCustomerId?: string;
          name?: string;
          email?: string;
          phone?: string;
          photo?: string;
        };
        return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [appNotifications, setAppNotifications] = useState<AppNotificationRecord[]>([]);
  const [refundRequests, setRefundRequests] = useState<RefundRequestRecord[]>([]);
  const [globalAutoTransactions, setGlobalAutoTransactions] = useState<GlobalAutoTransactionRecord[]>([]);

  const [customerWithdraws, setCustomerWithdraws] = useState<WithdrawHistoryItem[]>([]);
  const [driverTransactions, setDriverTransactions] = useState<WithdrawHistoryItem[]>([]);
  const [savedCards, setSavedCards] = useState<SavedCard[]>(DEFAULT_SAVED_CARDS);
  const [companyContact, setCompanyContact] = useState<CompanyContact>(DEFAULT_COMPANY_CONTACT);
  const [commissionPct, setCommissionPctState] = useState<number>(
    () => getServiceRule('drive').platformCommissionPct
  );
  const [masterConfig, setMasterConfig] = useState<AppMasterConfig>(() => ({
    ...DEFAULT_MASTER_CONFIG,
    vatPct: getServiceVatPct('drive'),
  }));
  const [otpGatewayStatus, setOtpGatewayStatus] = useState<OtpGatewayStatus>({
    isPreviewEnv: true,
    effectiveMode: 'live',
    whatsappConfigured: false,
    whatsappBusinessNumber: '',
    smsConfigured: true,
    firebaseConfigured: true,
  });
  const [masterAdmin, setMasterAdmin] = useState<MasterAdminAccount>({
    ...DEFAULT_MASTER_ADMIN,
    pin: undefined,
    faceRegistered: false,
    faceLockEnabled: false,
    faceLockoutUntil: 0,
    failedFaceAttempts: 0,
  });
  const [managers, setManagers] = useState<AdminManagerAccount[]>([]);
  const [adminSession, setAdminSession] = useState<AdminSessionInfo | null>(null);
  const [adminLastLogin, setAdminLastLogin] = useState<string>('Today · 10:45 AM');
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [driverSoundEnabled, setDriverSoundEnabled] = useState<boolean>(true);
  const [incomingOrderAlert, setIncomingOrderAlert] = useState<OrderRecord | null>(null);
  const [incomingAlertMeta, setIncomingAlertMeta] = useState<IncomingAlertMeta | null>(null);
  const [orderSoundMuted, setOrderSoundMuted] = useState<boolean>(false);
  const [browserNotifPermission, setBrowserNotifPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pdfOrder, setPdfOrder] = useState<OrderRecord | null>(null);
  const [declinedOrderIds, setDeclinedOrderIds] = useState<string[]>([]);
  const [driveCountdownTickMs, setDriveCountdownTickMs] = useState<number>(() => Date.now());

  const seenAlertKeysRef = useRef<Set<string>>(new Set());
  const alertMetaByOrderIdRef = useRef<Record<string, IncomingAlertMeta>>({});
  const driveOfferDeadlinesRef = useRef<Map<string, number>>(new Map());
  const driveTimeoutTriggeredKeysRef = useRef<Set<string>>(new Set());
  const bootstrapInitializedRef = useRef<boolean>(false);
  const knownNotifIdsRef = useRef<Set<string>>(new Set());
  const knownChatIdsRef = useRef<Set<string>>(new Set());
  const prevOrderStatusesRef = useRef<Record<string, string>>({});
  const roleRef = useRef<UserRole>(role);
  const activeCustomerIdRef = useRef<string>(activeCustomerId);
  const sessionCustomerIdRef = useRef<string>(
    session?.activeRole === 'customer' ? session.customer?.id || '' : ''
  );
  const activeDriverIdRef = useRef<string>(activeDriverId);
  const driverSoundEnabledRef = useRef<boolean>(driverSoundEnabled);
  const incomingOrderAlertRef = useRef<OrderRecord | null>(incomingOrderAlert);
  const usersRef = useRef<UserProfile[]>(users);
  const languageRef = useRef<LanguageCode>(language);
  const screenRef = useRef<ScreenId>(screen);
  const screenHistoryRef = useRef<ScreenId[]>([]);

  roleRef.current = role;
  activeCustomerIdRef.current = activeCustomerId;
  sessionCustomerIdRef.current =
    session?.activeRole === 'customer' ? session.customer?.id || '' : '';
  activeDriverIdRef.current = activeDriverId;
  driverSoundEnabledRef.current = driverSoundEnabled;
  incomingOrderAlertRef.current = incomingOrderAlert;
  usersRef.current = users;
  languageRef.current = language;
  screenRef.current = screen;

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (title: string, body: string, variant: ToastMessage['variant'] = 'info') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const activeLang = languageRef.current;
      const localizedTitle = translateDynamicMessage(title, activeLang);
      const localizedBody = translateDynamicMessage(body, activeLang);
      setToasts((prev) => [
        ...prev.slice(-2),
        { id, title: localizedTitle, body: localizedBody, variant },
      ]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const fireNativePushBanner = useCallback((title: string, body: string, tag: string) => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;
    try {
      // Omit silent (defaults to false) so iPhone plays native iOS system bell sound
      const n = new Notification(title, { body, tag });
      n.onclick = () => {
        try {
          window.focus();
          n.close();
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore unsupported Notification errors
    }
  }, []);

  const notifyOrderStatusChange = useCallback(
    (ord: OrderRecord) => {
      const myCustAliases = [
        activeCustomerIdRef.current,
        sessionCustomerIdRef.current,
        auth.currentUser?.uid || '',
      ].filter(Boolean);
      const myDrvAliases = [activeDriverIdRef.current, auth.currentUser?.uid || ''].filter(Boolean);
      const isCustomerOrder =
        roleRef.current === 'customer' &&
        Boolean(ord.customerId && myCustAliases.includes(ord.customerId));
      const isDriverOrder =
        roleRef.current === 'driver' &&
        Boolean(ord.driverId && myDrvAliases.includes(ord.driverId));
      if (!isCustomerOrder && !isDriverOrder) return;

      const statusTitles: Record<string, string> = {
        accepted: 'Booking Accepted 🔔',
        on_the_way: 'Driver On The Way 🔔',
        arrived: 'Driver Arrived at Pickup 🔔',
        in_transit: 'Driver On The Way / Picked Up 🔔',
        in_progress: 'Trip Started 🔔',
        completed: 'Trip Completed 🔔',
        cancelled: 'Booking Cancelled 🔔',
      };
      const statusTitle = statusTitles[ord.status] || `Order #${ord.id} Updated`;
      const statusBody = `${ord.vehicleLabel} #${ord.id} • ${ord.pickup.split(',')[0]} ➜ ${ord.dropoff.split(',')[0]}`;
      playIphoneBellSound({ orderId: ord.id });
      fireNativePushBanner(statusTitle, statusBody, `smartdrive-status-${ord.id}-${ord.status}`);
      if (isCustomerOrder || ord.status === 'cancelled' || ord.status === 'completed') {
        showToast(statusTitle, statusBody, ord.status === 'cancelled' ? 'warning' : 'success');
      }
    },
    [fireNativePushBanner, showToast]
  );

  const refreshBootstrap = useCallback(async () => {
    try {
      const [bootRes, cfgRes, authCfgRes] = await Promise.all([
        fetch('/api/bootstrap'),
        fetch('/api/config/maps'),
        fetch('/api/config/auth'),
      ]);
      if (bootRes.ok) {
        const data = await bootRes.json();
        const isFirstLoad = !bootstrapInitializedRef.current;

        if (Array.isArray(data.users) && data.users.length) setUsers(data.users);
        if (Array.isArray(data.orders) && data.orders.length) {
          const nextOrders = data.orders as OrderRecord[];
          if (isFirstLoad) {
            const initialStatuses: Record<string, string> = {};
            nextOrders.forEach((o) => {
              initialStatuses[o.id] = o.status;
            });
            prevOrderStatusesRef.current = initialStatuses;
          } else {
            const prevStatuses = prevOrderStatusesRef.current;
            const nextStatuses: Record<string, string> = { ...prevStatuses };
            nextOrders.forEach((o) => {
              const prevStatus = prevStatuses[o.id];
              nextStatuses[o.id] = o.status;
              if (prevStatus && prevStatus !== o.status) {
                notifyOrderStatusChange(o);
              }
            });
            prevOrderStatusesRef.current = nextStatuses;
          }

          setOrders(nextOrders);
          setActiveOrderId((prev) =>
            nextOrders.some((o: OrderRecord) => o.id === prev) ? prev : nextOrders[0].id
          );
        }
        if (Array.isArray(data.chats)) {
          const nextChats = data.chats as ChatMessageRecord[];
          if (isFirstLoad) {
            nextChats.forEach((c) => knownChatIdsRef.current.add(c.id));
          } else {
            const newIncoming = nextChats.filter((c) => {
              if (knownChatIdsRef.current.has(c.id)) return false;
              knownChatIdsRef.current.add(c.id);
              const mySenderRole = roleRef.current === 'driver' ? 'driver' : 'customer';
              return c.senderRole !== mySenderRole;
            });
            if (newIncoming.length > 0) {
              const latest = newIncoming[newIncoming.length - 1];
              playIphoneBellSound();
              fireNativePushBanner(
                `New Message from ${latest.senderName} 🔔`,
                latest.text || 'Sent an attachment',
                `smartdrive-chat-${latest.id}`
              );
              showToast(`New Message — ${latest.senderName}`, latest.text || 'New attachment received', 'info');
            }
          }
          setChats(nextChats);
        }
        if (Array.isArray(data.customerWithdraws)) setCustomerWithdraws(data.customerWithdraws);
        if (Array.isArray(data.driverTransactions)) setDriverTransactions(data.driverTransactions);
        if (Array.isArray(data.savedCards)) setSavedCards(data.savedCards);
        if (Array.isArray(data.appNotifications)) {
          const nextNotifs = data.appNotifications as AppNotificationRecord[];
          if (isFirstLoad) {
            nextNotifs.forEach((n) => knownNotifIdsRef.current.add(n.id));
          } else {
            const unreadFresh = nextNotifs.filter((n) => {
              if (knownNotifIdsRef.current.has(n.id)) return false;
              knownNotifIdsRef.current.add(n.id);
              if (n.readAt) return false;
              const matchesUser =
                n.userId === activeCustomerIdRef.current ||
                n.userId === activeDriverIdRef.current ||
                n.userId === 'all' ||
                n.role === roleRef.current;
              return matchesUser;
            });
            if (unreadFresh.length > 0) {
              const latest = unreadFresh[0];
              playIphoneBellSound();
              fireNativePushBanner(latest.title, latest.message, `smartdrive-notif-${latest.id}`);
              showToast(
                latest.title,
                latest.message,
                latest.kind === 'rejection' ? 'warning' : latest.kind === 'approval' ? 'success' : 'info'
              );
            }
          }
          setAppNotifications(nextNotifs);
        }
        if (Array.isArray(data.refundRequests)) setRefundRequests(data.refundRequests);
        if (Array.isArray(data.globalAutoTransactions)) setGlobalAutoTransactions(data.globalAutoTransactions);
        if (data.companyContact) {
          setCompanyContact(data.companyContact);
          if (data.companyContact.whatsapp) {
            updateCompanyWhatsAppNumber(data.companyContact.whatsapp, { syncServer: false });
          }
        }
        if (typeof data.commissionPct === 'number') setCommissionPctState(data.commissionPct);
        if (data.masterConfig) {
          const mc = data.masterConfig as AppMasterConfig;
          const rawLogo = (mc.logoUrl || '').trim();
          const isStaleLogo =
            !rawLogo ||
            rawLogo.includes('smart_choice_44444444_80bd4da0.png') ||
            rawLogo.includes('/assets/services/svc_drive.jpg') ||
            rawLogo.includes('/assets/services/svc_drive_logo.jpg');
          const nextAds = Array.isArray(mc.ads)
            ? mc.ads.map((ad) => {
                const url = String(ad.mediaUrl || '').trim();
                const isVideo =
                  /^(data:video\/|blob:)/i.test(url) || /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(url);
                if (
                  ad.id === 'ad-1' &&
                  !isVideo &&
                  (!url ||
                    url === IMAGES.pickup1Ton ||
                    url.includes('339d26f8-aad9-4e59-a922-78f23193858e_2dfcf88b.jpeg'))
                ) {
                  return {
                    ...ad,
                    type: 'video' as const,
                    duration: 12000,
                    tag: 'Smart Drive Live Video',
                    title: 'Fast Bike, Car & Cargo Fleet 24/7',
                    text: 'Verified drivers ready in minutes — Bike, Car, Pickup 1T, 3T & Recovery.',
                    mediaUrl: IMAGES.adPromoVideo,
                    country: 'all',
                  };
                }
                if (ad.id === 'ad-2' && !isVideo) {
                  return {
                    ...ad,
                    type: 'video' as const,
                    duration: 10000,
                    mediaUrl: IMAGES.adExpressVideo,
                  };
                }
                return ad;
              })
            : mc.ads;
          setMasterConfig({
            ...mc,
            logoUrl: isStaleLogo ? IMAGES.logo : mc.logoUrl,
            ads: nextAds,
          });
        }
        if (data.serviceRadiusKm && typeof data.serviceRadiusKm === 'object') {
          applyServerServiceRadiusKm(data.serviceRadiusKm as Record<string, number>);
        }
        if (data.otpGatewayStatus) setOtpGatewayStatus(data.otpGatewayStatus);
        if (data.masterAdmin) setMasterAdmin(data.masterAdmin);
        if (Array.isArray(data.managers)) setManagers(data.managers);
        if (data.adminLastLogin) setAdminLastLogin(data.adminLastLogin);

        bootstrapInitializedRef.current = true;
      }
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        if (cfg.apiKey) setMapsApiKey(cfg.apiKey);
      }
      if (authCfgRes.ok) {
        const authCfg = await authCfgRes.json();
        if (authCfg.firebaseWebConfig) setFirebaseWebConfig(authCfg.firebaseWebConfig);
      }
    } catch {
      // keep fallback state if offline
    }
  }, [fireNativePushBanner, notifyOrderStatusChange, showToast]);

  useEffect(() => {
    const cleanupAudioUnlock = setupNotificationAudioUnlock();
    requestPartnerNotificationPermission();
    void refreshBootstrap();
    let lastVisSyncAt = Date.now();
    const handleVisibility = () => {
      if (document.hidden) return;
      if ((window as unknown as { __SC_ADMIN_MODAL_OPEN__?: boolean }).__SC_ADMIN_MODAL_OPEN__) return;
      if (Date.now() - lastVisSyncAt < 20_000) return;
      lastVisSyncAt = Date.now();
      void refreshBootstrap();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    const handleOnline = () => {
      if ((window as unknown as { __SC_ADMIN_MODAL_OPEN__?: boolean }).__SC_ADMIN_MODAL_OPEN__) return;
      lastVisSyncAt = Date.now();
      void refreshBootstrap();
    };
    window.addEventListener('online', handleOnline);
    const unsubSseReconnect = subscribeSseReconnect(() => {
      if ((window as unknown as { __SC_ADMIN_MODAL_OPEN__?: boolean }).__SC_ADMIN_MODAL_OPEN__) return;
      lastVisSyncAt = Date.now();
      void refreshBootstrap();
    });
    const unsubscribeAuth = subscribeFirebaseAuthState(() => {
      // Keeps Firebase Auth session synchronized with client state
    });
    const syncWa = () => {
      const nextWa = getCompanyWhatsAppNumber();
      setCompanyContact((prev) =>
        prev.whatsapp === nextWa ? prev : { ...prev, whatsapp: nextWa }
      );
    };
    window.addEventListener(COMPANY_WHATSAPP_UPDATED_EVENT, syncWa);
    return () => {
      cleanupAudioUnlock();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      unsubSseReconnect();
      unsubscribeAuth();
      window.removeEventListener(COMPANY_WHATSAPP_UPDATED_EVENT, syncWa);
    };
  }, [refreshBootstrap]);

  const hasActiveDriveOrderNow =
    role === 'driver' ||
    orders.some((o) => o.status === 'pending' || o.status === 'accepted' || o.status === 'in_transit');
  useEffect(() => {
    if (!hasActiveDriveOrderNow) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      if ((window as unknown as { __SC_ADMIN_MODAL_OPEN__?: boolean }).__SC_ADMIN_MODAL_OPEN__) return;
      void refreshBootstrap();
    }, 6_000);
    return () => window.clearInterval(timer);
  }, [hasActiveDriveOrderNow, refreshBootstrap]);

  // Listen for Case A Google Maps Quota errors & sync Drive commission/VAT from serviceFinanceStore
  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    const syncDriveRule = () => {
      const rule = getServiceRule('drive');
      setCommissionPctState(rule.platformCommissionPct);
      const financeVat = sanitizeVatPct(rule.vatPct, 5);
      setMasterConfig((prev) => {
        if (prev.vatPct === financeVat) return prev;
        void fetch('/api/admin/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ masterConfig: { vatPct: financeVat } }),
        }).catch(() => {});
        return { ...prev, vatPct: financeVat };
      });
    };
    const handleExternalSync = () => {
      void refreshBootstrap();
    };
    window.addEventListener('gmp-quota-exceeded', handler);
    window.addEventListener('sc-service-finance-updated', syncDriveRule);
    window.addEventListener(BOOKINGS_SYNCED_EVENT, handleExternalSync);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handler);
      window.removeEventListener('sc-service-finance-updated', syncDriveRule);
      window.removeEventListener(BOOKINGS_SYNCED_EVENT, handleExternalSync);
    };
  }, [refreshBootstrap]);

  // Keep SmartDrive role, driverId, and server user record synced with AuthSession
  useEffect(() => {
    if (!session) return;
    if (sessionPartner) {
      setRoleState('driver');
      setPartnerLoggedInState(true);
      setActiveDriverId(sessionPartner.id);
      setScreen((prev) => (prev === 'customer-home' ? 'driver-home' : prev));
      const storedRegProfile = getPartnerAccounts().find(
        (a) => a.id === sessionPartner.id
      )?.registrationProfile;
      syncPartnerAccountToServer({
        id: sessionPartner.id,
        serviceId: sessionPartner.serviceId,
        name: sessionPartner.name,
        phone: sessionPartner.mobile,
        photoUrl: sessionPartner.photoUrl,
        countryCode: sessionPartner.countryCode,
        vehicleDetails: sessionPartner.vehicleDetails,
        ...(storedRegProfile ? { registrationProfile: storedRegProfile } : {}),
        approvalStatus: 'approved',
        isOnline: true,
      });
      const t = window.setTimeout(() => {
        void refreshBootstrap();
      }, 350);
      return () => window.clearTimeout(t);
    }
    if (session.activeRole === 'customer') {
      setRoleState('customer');
      setPartnerLoggedInState(false);
      if (session.customer?.id) {
        setActiveCustomerId(session.customer.id);
      }
    }
  }, [session?.activeRole, session?.customer?.id, sessionPartner?.id, refreshBootstrap]);

  // Keep SmartDrive countryCode synced with active session / locked account / global currency
  useEffect(() => {
    const applyResolvedCode = (nextLower: string) => {
      if (!nextLower) return;
      setCountryCodeState((prev) => (prev === nextLower ? prev : nextLower));
      try {
        localStorage.setItem('smartdrive_country', nextLower);
      } catch {
        // ignore storage restrictions
      }
    };

    const syncFromSessionOrGlobal = (sessionOverride?: AuthSession) => {
      const locked = getLockedAccountCountry(sessionOverride ?? session);
      if (locked) {
        applyResolvedCode(locked.code.toLowerCase());
        return;
      }
      const saved = getSavedAppCountry();
      if (saved) {
        applyResolvedCode(saved.code.toLowerCase());
      }
    };

    syncFromSessionOrGlobal();

    const onAuthUpdated = (e: Event) => {
      const detail = (e as CustomEvent<AuthSession | undefined>).detail;
      syncFromSessionOrGlobal(detail);
    };
    const onCurrencyChanged = (e: Event) => {
      const locked = getLockedAccountCountry();
      if (locked) {
        applyResolvedCode(locked.code.toLowerCase());
        return;
      }
      const detail = (e as CustomEvent<{ selectedCountryCode?: string } | undefined>).detail;
      const nextCode = detail?.selectedCountryCode?.trim().toLowerCase();
      if (nextCode) {
        applyResolvedCode(nextCode);
      }
    };

    window.addEventListener('sc-auth-session-updated', onAuthUpdated);
    window.addEventListener('sc-global-currency-change', onCurrencyChanged);
    return () => {
      window.removeEventListener('sc-auth-session-updated', onAuthUpdated);
      window.removeEventListener('sc-global-currency-change', onCurrencyChanged);
    };
  }, [session, sessionPartner?.countryCode]);

  // Real-time browser GPS tracking (live location pin across Location, Home, Driver & Messages maps)
  const requestLiveGps = useCallback(
    (notifyOnUpdate = false) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setGpsStatus('unavailable');
        if (notifyOnUpdate) {
          showToast('GPS Unavailable', 'Your browser does not support live GPS location.', 'warning');
        }
        return;
      }
      setGpsStatus('locating');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracy: Math.round(pos.coords.accuracy || 0),
          };
          setLiveGpsCoords(coords);
          setGpsStatus('active');
          if (notifyOnUpdate) {
            showToast(
              'Live GPS Pin Updated',
              `Locked onto ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)} (±${coords.accuracy || 15}m).`,
              'success'
            );
          }
        },
        (err) => {
          setGpsStatus(err.code === 1 ? 'denied' : 'unavailable');
          if (notifyOnUpdate) {
            showToast(
              'Please Turn ON GPS For Live Location',
              err.code === 1
                ? 'Please Turn ON GPS For Live Location in your device/browser settings.'
                : 'Please Turn ON GPS For Live Location. Showing route map.',
              'warning'
            );
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
      );
    },
    [showToast]
  );

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      return;
    }
    setGpsStatus('locating');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setLiveGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
        setGpsStatus('active');
      },
      (err) => {
        setGpsStatus((prev) => (prev === 'active' ? prev : err.code === 1 ? 'denied' : 'unavailable'));
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  const baseCustomerUser =
    users.find((u) => u.id === activeCustomerId && u.role === 'customer') ||
    users.find((u) => u.role === 'customer') ||
    FALLBACK_CUSTOMER;
  const activeSessionCustomerId = session?.activeRole === 'customer' ? session.customer?.id : undefined;
  const validCustomerOverride =
    customerProfileOverride &&
    (!activeSessionCustomerId ||
      !customerProfileOverride.sessionCustomerId ||
      customerProfileOverride.sessionCustomerId === activeSessionCustomerId)
      ? customerProfileOverride
      : null;

  const activeCustomer: UserProfile = {
    ...baseCustomerUser,
    ...(session?.activeRole === 'customer' && session.customer
      ? {
          id: session.customer.id || baseCustomerUser.id,
          name: session.customer.name || baseCustomerUser.name,
          phone: session.customer.mobile || baseCustomerUser.phone,
          email: session.customer.email || baseCustomerUser.email,
          countryCode: session.customer.countryCode?.toLowerCase() || countryCode,
          ...(session.customer.photoUrl ? { photo: session.customer.photoUrl } : {}),
        }
      : {}),
    ...(validCustomerOverride
      ? {
          ...(validCustomerOverride.name ? { name: validCustomerOverride.name } : {}),
          ...(validCustomerOverride.email ? { email: validCustomerOverride.email } : {}),
          ...(validCustomerOverride.phone ? { phone: validCustomerOverride.phone } : {}),
          ...(validCustomerOverride.photo ? { photo: validCustomerOverride.photo } : {}),
        }
      : {}),
  };

  const matchedDriverFromUsers = users.find((u) => u.id === activeDriverId && u.role === 'driver');
  const storedPartnerAcc =
    sessionPartner && sessionPartner.id === activeDriverId
      ? getPartnerAccounts().find((a) => a.id === sessionPartner.id)
      : undefined;
  const registeredSessionVehRaw =
    sessionPartner?.vehicleDetails?.vehicleType ||
    storedPartnerAcc?.registrationProfile?.driveDetails?.vehicleType ||
    storedPartnerAcc?.vehicleDetails?.vehicleType ||
    '';
  const sessionVehicleOverride =
    sessionPartner && sessionPartner.id === activeDriverId && registeredSessionVehRaw
      ? (() => {
          const vid = normalizeVehicleTypeId(
            registeredSessionVehRaw,
            sessionPartner.serviceId === 'taxi' ? 'car' : 'pickup1ton'
          );
          const vSpec = getResolvedVehicleSpec(vid, masterConfig.vehiclePricing);
          return {
            vehicleType: vid,
            vehicleLabel: vSpec.shortName,
            vehiclePhoto: sessionPartner.vehicleDetails?.vehiclePhotoUrl || vSpec.photo,
          };
        })()
      : null;

  const activeDriver: UserProfile =
    matchedDriverFromUsers
      ? {
          ...matchedDriverFromUsers,
          ...(sessionPartner?.countryCode
            ? { countryCode: sessionPartner.countryCode.toLowerCase() }
            : {}),
          ...(sessionVehicleOverride || {}),
        }
      : sessionPartner
        ? {
            ...FALLBACK_DRIVER,
            id: sessionPartner.id,
            name: sessionPartner.name,
            phone: sessionPartner.mobile || FALLBACK_DRIVER.phone,
            photo: sessionPartner.photoUrl || FALLBACK_DRIVER.photo,
            countryCode: sessionPartner.countryCode?.toLowerCase() || countryCode,
            plateNumber:
              sessionPartner.vehicleDetails?.vehicleNumberPlate || FALLBACK_DRIVER.plateNumber,
            ...(sessionVehicleOverride || {}),
            approvalStatus: 'approved',
            isOnline: true,
          }
        : users.find((u) => u.role === 'driver') || FALLBACK_DRIVER;

  const activeOrder = orders.find((o) => o.id === activeOrderId) || orders[0] || FALLBACK_ORDER;

  const navigate = useCallback((next: ScreenId) => {
    const cur = screenRef.current;
    if (next !== cur) {
      const hist = screenHistoryRef.current;
      if (hist[hist.length - 1] !== cur) {
        screenHistoryRef.current = [...hist.slice(-19), cur];
      }
    }
    if (next !== 'admin') {
      setAdminSession(null);
      setRoleState((prev) => (prev === 'admin' ? 'customer' : prev));
    }
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const goBack = useCallback((): boolean => {
    const cur = screenRef.current;
    while (screenHistoryRef.current.length > 0) {
      const prev = screenHistoryRef.current.pop();
      if (prev && prev !== cur) {
        if (prev !== 'admin') {
          setAdminSession(null);
          setRoleState((r) => (r === 'admin' ? 'customer' : r));
        }
        setScreen(prev);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return true;
      }
    }
    if (cur !== 'customer-home' && roleRef.current !== 'driver' && roleRef.current !== 'admin') {
      setScreen('customer-home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    }
    return false;
  }, []);

  const setRole = useCallback((nextRole: UserRole) => {
    setRoleState(nextRole);
  }, []);

  const setPartnerLoggedIn = useCallback((loggedIn: boolean) => {
    setPartnerLoggedInState(loggedIn);
    try {
      localStorage.setItem('smartdrive_partner_logged_in', loggedIn ? 'true' : 'false');
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const logoutPartner = useCallback(async () => {
    syncPartnerOrderRingLoop('smartdrive-partner', []);
    stopPartnerOrderRingLoop();
    setOrderSoundMuted(true);
    setIncomingOrderAlert(null);
    await signOutFirebase();
    setPartnerLoggedIn(false);
    setRoleState('customer');
    showToast('Logged Out', 'Partner account signed out.', 'info');
    if (screen !== 'wallet') {
      navigate('customer-home');
    }
  }, [navigate, screen, setPartnerLoggedIn, showToast]);

  const setCountryCode = useCallback(
    (code: string, forceFromAccount = false) => {
      if (!forceFromAccount && getLockedAccountCountry()) {
        showToast('Country Locked', LOCKED_COUNTRY_MESSAGE, 'warning');
        return;
      }
      setCountryCodeState(code);
      try {
        localStorage.setItem('smartdrive_country', code);
      } catch {
        // ignore storage restrictions
      }
      const targetUserId = role === 'driver' ? activeDriver.id : activeCustomer.id;
      fetch(`/api/users/${targetUserId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ countryCode: code }),
      }).catch(() => {});
    },
    [role, activeCustomer.id, activeDriver.id, showToast]
  );

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      if (!VALID_LANGUAGE_CODES.includes(lang)) return;
      setLanguageState(lang);
      try {
        localStorage.setItem('app_language', lang);
        localStorage.setItem('sc_app_language_v1', lang);
        localStorage.setItem('smartdrive_lang', lang);
        localStorage.setItem('smartChoiceLanguageCode', lang);
      } catch {
        // ignore storage restrictions
      }
      saveCustomerPreferredLanguage(lang);
      document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
      window.dispatchEvent(new CustomEvent('sc-language-change', { detail: lang }));
      window.dispatchEvent(new CustomEvent('sc-sync-translation'));
      const targetUserId = role === 'driver' ? activeDriver.id : activeCustomer.id;
      fetch(`/api/users/${targetUserId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: lang }),
      }).catch(() => {});
    },
    [role, activeCustomer.id, activeDriver.id]
  );

  const formatAmount = useCallback(
    (aed: number, decimals = 2) => formatMoney(aed, countryCode, decimals),
    [countryCode]
  );

  const currencyCode = getCurrency(countryCode).code;

  const clearPendingReferralCode = useCallback(() => {
    setPendingReferralCode('');
    try {
      localStorage.removeItem('smartdrive_pending_ref');
    } catch {
      // ignore storage errors
    }
  }, []);

  const joinWithReferral: SmartDriveContextValue['joinWithReferral'] = useCallback(
    async (payload) => {
      try {
        const res = await fetch('/api/referrals/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            countryCode,
            language,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          alreadyExists?: boolean;
          user?: UserProfile;
          referralReward?: { applied: boolean; referrerName?: string; bonusAed?: number };
          error?: string;
        };
        if (!res.ok || !data.user) {
          return { ok: false, error: data.error || 'Could not complete SMART DRIVE signup.' };
        }
        await refreshBootstrap();
        if (data.user.role === 'driver') {
          setActiveDriverId(data.user.id);
          setRoleState('driver');
          setPartnerLoggedIn(true);
        } else {
          setActiveCustomerId(data.user.id);
          setRoleState('customer');
        }
        clearPendingReferralCode();
        if (payload.referralCode) {
          recordReferralActivityEvent({
            action: 'JOIN',
            senderReferralCode: payload.referralCode,
            senderName: data.referralReward?.referrerName || 'Referrer',
            senderRewardAmount: data.referralReward?.bonusAed,
            joinerId: data.user.id,
            joinerRole: data.user.role === 'driver' ? 'partner' : 'customer',
            joinerName: data.user.name,
            joinerPhone: data.user.phone || payload.phone,
            joinerEmail: data.user.email || payload.email,
            joinerCountryCode: data.user.countryCode || countryCode,
            channel: 'Referral Link Join',
            syncServer: false,
          });
        }
        return {
          ok: true,
          alreadyExists: data.alreadyExists,
          user: data.user,
          referralReward: data.referralReward,
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Network error joining SMART DRIVE.',
        };
      }
    },
    [clearPendingReferralCode, countryCode, language, refreshBootstrap, setPartnerLoggedIn]
  );

  const markChatThreadRead = useCallback((threadId: string) => {
    if (!threadId) return;
    const nowIso = new Date().toISOString();
    setChatReadMap((prev) => {
      const next = { ...prev, [threadId]: nowIso };
      try {
        localStorage.setItem('smartdrive_chat_read_v1', JSON.stringify(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  }, []);

  const updateProfile = useCallback(
    async (userId: string, patch: Partial<UserProfile>) => {
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...patch } : u)));
      const targetUser = usersRef.current.find((u) => u.id === userId);
      const isCustomerEdit =
        targetUser?.role === 'customer' || userId === activeCustomerIdRef.current;

      if (isCustomerEdit && (patch.name || patch.email || patch.phone || patch.photo || patch.city)) {
        const nextOverride = {
          sessionCustomerId: session?.customer?.id,
          ...(customerProfileOverride || {}),
          ...(patch.name ? { name: patch.name } : {}),
          ...(patch.email ? { email: patch.email } : {}),
          ...(patch.phone ? { phone: patch.phone } : {}),
          ...(patch.photo ? { photo: patch.photo } : {}),
        };
        setCustomerProfileOverride(nextOverride);
        try {
          localStorage.setItem('smartdrive_customer_profile_override_v1', JSON.stringify(nextOverride));
        } catch {
          // ignore storage restrictions
        }
        const liveSess = getStoredAuthSession();
        if (liveSess.activeRole === 'customer' && liveSess.customer) {
          const updatedCust = {
            ...liveSess.customer,
            ...(patch.name ? { name: patch.name } : {}),
            ...(patch.email ? { email: patch.email } : {}),
            ...(patch.phone ? { mobile: patch.phone } : {}),
            ...(patch.photo ? { photoUrl: patch.photo } : {}),
          };
          saveAuthSession({
            ...liveSess,
            customer: updatedCust,
          });
          const countryObj =
            findCountryByCode(updatedCust.countryCode) || findCountryByCode(countryCode) || findCountryByCode('AE')!;
          const syncedAcc = upsertCustomerCompleteRecordToAdmin({
            id: updatedCust.id,
            name: updatedCust.name,
            email: updatedCust.email,
            mobile: updatedCust.mobile,
            country: countryObj,
            photoUrl: updatedCust.photoUrl,
            source: 'smartdrive',
          });
          void syncCustomerAccountToServer({
            id: syncedAcc.id,
            name: syncedAcc.name,
            mobile: syncedAcc.mobile,
            email: syncedAcc.email,
            photoUrl: syncedAcc.photoUrl,
            countryCode: syncedAcc.countryCode,
            approvalStatus: syncedAcc.approvalStatus,
          });
        }
        setOrders((prev) =>
          prev.map((o) =>
            o.customerId === userId
              ? {
                  ...o,
                  ...(patch.name ? { customerName: patch.name } : {}),
                  ...(patch.photo ? { customerPhoto: patch.photo } : {}),
                }
              : o
          )
        );
        if (patch.name) {
          setChats((prev) =>
            prev.map((m) => (m.senderRole === 'customer' ? { ...m, senderName: patch.name! } : m))
          );
        }
      }

      if (
        (patch.isOnline !== undefined ||
          patch.vehicleType !== undefined ||
          patch.currentLat !== undefined ||
          patch.currentLng !== undefined) &&
        (userId === activeDriverIdRef.current || userId === sessionPartner?.id)
      ) {
        const currentDriver =
          usersRef.current.find((u) => u.id === userId) ||
          (sessionPartner
            ? {
                name: sessionPartner.name,
                phone: sessionPartner.mobile,
                photo: sessionPartner.photoUrl,
                countryCode: sessionPartner.countryCode,
                city: sessionPartner.partnerCity,
                vehicleType: sessionPartner.vehicleDetails?.vehicleType || 'car',
                vehicleLabel: sessionPartner.vehicleDetails?.vehicleType || 'Standard',
                plateNumber: sessionPartner.vehicleDetails?.vehicleNumberPlate || '',
                currentLat: liveGpsCoords?.lat,
                currentLng: liveGpsCoords?.lng,
                isOnline: true,
              }
            : null);
        if (currentDriver) {
          const nextOnline = patch.isOnline ?? currentDriver.isOnline ?? true;
          const nextVeh = patch.vehicleType || currentDriver.vehicleType;
          const nextLat = patch.currentLat ?? currentDriver.currentLat;
          const nextLng = patch.currentLng ?? currentDriver.currentLng;
          if (patch.isOnline !== undefined || patch.vehicleType !== undefined) {
            void upsertPartnerDirectoryToFirestore({
              partnerId: auth.currentUser?.uid || userId,
              serviceId: sessionPartner?.serviceId || 'drive',
              name: patch.name || currentDriver.name,
              countryCode: (patch.countryCode || currentDriver.countryCode || countryCode).toUpperCase(),
              specialty: nextVeh,
              isOnline: nextOnline,
              approvalStatus: 'approved',
            });
          }
          void syncPartnerAccountToServer({
            id: userId,
            serviceId: sessionPartner?.serviceId || 'drive',
            name: patch.name || currentDriver.name,
            phone: currentDriver.phone || sessionPartner?.mobile || '',
            countryCode: (patch.countryCode || currentDriver.countryCode || countryCode).toUpperCase(),
            city: currentDriver.city || sessionPartner?.partnerCity,
            vehicleType: nextVeh,
            vehicleLabel: currentDriver.vehicleLabel || sessionPartner?.vehicleDetails?.vehicleType,
            plateNumber:
              currentDriver.plateNumber || sessionPartner?.vehicleDetails?.vehicleNumberPlate,
            currentLat: nextLat,
            currentLng: nextLng,
            isOnline: nextOnline,
            approvalStatus: 'approved',
          });
        }
      }
      try {
        const res = await fetch(`/api/users/${userId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.user?.id) {
            setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...data.user } : u)));
          }
        }
      } catch {
        // local optimistic state remains updated
      }
    },
    [countryCode, customerProfileOverride, session?.customer?.id, sessionPartner]
  );

  const createOrder: SmartDriveContextValue['createOrder'] = useCallback(
    async (payload) => {
      const upperCountry =
        inferCountryIso({
          countryCode: session?.customer?.countryCode || activeCustomer.countryCode || countryCode,
          fallback: 'AE',
        }) || 'AE';
      const maxDriveKm = getServiceRadiusKm('drive');
      if (
        typeof payload.distanceKm === 'number' &&
        Number.isFinite(payload.distanceKm) &&
        payload.distanceKm > maxDriveKm
      ) {
        showToast(
          'Outside KM Range',
          `Smart Drive orders are limited to ${maxDriveKm} KM by Admin (trip is ${payload.distanceKm.toFixed(1)} KM).`,
          'warning'
        );
        return null;
      }
      const pickupCity =
        extractCityFromText(payload.pickup, upperCountry) || activeCustomer.city || '';
      const resolvedLiveDriver = resolveAssignedPartner({
        serviceId: 'drive',
        countryCode: upperCountry,
        orderCountry: getCountryDisplayName(upperCountry),
        city: pickupCity,
        address: payload.pickup,
        lat: payload.pickupLat,
        lng: payload.pickupLng,
        specialtyHint: payload.vehicleType,
        vehicleType: payload.vehicleType,
      });

      let createdOrder: OrderRecord | null = null;
      let serverBlockedNoPartner: string | null = null;
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerId: auth.currentUser?.uid || activeCustomer.id,
            customerName: activeCustomer.name,
            regionCode: upperCountry,
            pickupCity,
            ...(resolvedLiveDriver.matched && resolvedLiveDriver.partnerId
              ? {
                  driverId: resolvedLiveDriver.partnerId,
                  preferredDriverId: resolvedLiveDriver.partnerId,
                }
              : {}),
            ...payload,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.order) {
            createdOrder = data.order as OrderRecord;
          }
        } else {
          const err = (await res.json().catch(() => ({ error: 'Booking rejected' }))) as {
            error?: string;
            quotaExceeded?: boolean;
            noPartnerAvailable?: boolean;
            outOfKmRange?: boolean;
          };
          if (res.status === 429 || err.quotaExceeded) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          if (err.outOfKmRange || res.status === 400) {
            showToast('Outside KM Range', err.error || `Order exceeds ${maxDriveKm} KM limit.`, 'warning');
            return null;
          }
          if (res.status === 404 || err.noPartnerAvailable) {
            serverBlockedNoPartner = err.error || getNoPartnerAvailableMessage(upperCountry);
          } else if (!isVerifiedFirebaseUser()) {
            showToast('Booking Blocked', err.error || 'Account pending Admin approval.', 'warning');
            return null;
          }
        }
      } catch {
        // Offline/remote container fallback handled below via direct Firestore write
      }

      if (serverBlockedNoPartner) {
        if (!resolvedLiveDriver.matched) {
          showToast('No Partner Available', serverBlockedNoPartner, 'warning');
          return null;
        }
      }

      if (!createdOrder) {
        if (!resolvedLiveDriver.matched || !resolvedLiveDriver.partnerId) {
          showToast(
            'No Partner Available',
            resolvedLiveDriver.error || getNoPartnerAvailableMessage(upperCountry),
            'warning'
          );
          return null;
        }
        const spec = getResolvedVehicleSpec(payload.vehicleType, masterConfig.vehiclePricing);
        const total = Math.max(
          spec.baseFareAed,
          Math.round((spec.baseFareAed + payload.distanceKm * spec.perKmAed) * 100) / 100
        );
        const commPct = getServiceRule('drive').platformCommissionPct;
        const adminCommission = Math.round(((total * commPct) / 100) * 100) / 100;
        const driverNet = Math.round((total - adminCommission) * 100) / 100;
        const ordId = `SD-${Math.floor(100000 + Math.random() * 899999)}`;
        createdOrder = {
          id: ordId,
          invoiceNo: `INV-${ordId}`,
          customerId: auth.currentUser?.uid || activeCustomer.id,
          customerName: activeCustomer.name,
          driverId: resolvedLiveDriver.partnerId,
          driverName: resolvedLiveDriver.partnerName || 'Smart Drive Captain',
          vehicleType: payload.vehicleType,
          vehicleLabel: spec.shortName,
          plateNumber: 'LIVE-SYNC',
          pickup: payload.pickup,
          dropoff: payload.dropoff,
          pickupLat: payload.pickupLat,
          pickupLng: payload.pickupLng,
          dropoffLat: payload.dropoffLat,
          dropoffLng: payload.dropoffLng,
          distanceKm: payload.distanceKm,
          durationMins: payload.durationMins,
          encodedPolyline: payload.encodedPolyline,
          regionCode: upperCountry,
          baseFare: spec.baseFareAed,
          distanceCharge: Math.max(0, Math.round((total - spec.baseFareAed) * 100) / 100),
          vatAmount: 0,
          totalAmount: total,
          adminCommissionPct: commPct,
          adminCommission,
          driverNet,
          paymentMethod: payload.paymentMethod,
          paymentLabel: payload.paymentLabel,
          status: 'pending',
          pickupPhoto: spec.photo,
          deliveryPhoto: spec.photo,
          customerSignature: '',
          rating: 0,
          startTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          endTime: '',
          createdAt: new Date().toISOString(),
          customerPhoto: activeCustomer.photo,
        };
      }

      // Final 100% same-country & strict-vehicle guard on assigned driver
      const serverDriverUser = usersRef.current.find((u) => u.id === createdOrder?.driverId);
      const serverDriverRejectedByClientGuard = Boolean(
        serverDriverUser &&
          (!isSameCountry(serverDriverUser.countryCode, upperCountry) ||
            serverDriverUser.approvalStatus !== 'approved' ||
            !serverDriverUser.isOnline ||
            !vehiclesStrictlyMatch(
              payload.vehicleType,
              extractPartnerVehicleType(serverDriverUser) || serverDriverUser.vehicleLabel,
              'drive'
            ))
      );
      const serverDriverValidSameCountry = Boolean(
        createdOrder?.driverId && !serverDriverRejectedByClientGuard
      );
      const assignedDriverId = serverDriverValidSameCountry
        ? createdOrder.driverId
        : resolvedLiveDriver.matched
          ? resolvedLiveDriver.partnerId
          : '';
      const assignedDriverName = serverDriverValidSameCountry
        ? createdOrder.driverName
        : resolvedLiveDriver.matched
          ? resolvedLiveDriver.partnerName
          : '';

      if (!assignedDriverId) {
        showToast(
          'No Partner Available',
          getNoPartnerAvailableMessage(upperCountry),
          'warning'
        );
        return null;
      }

      const finalOrder: OrderRecord = {
        ...createdOrder,
        regionCode: upperCountry,
        customerId: auth.currentUser?.uid || createdOrder.customerId || activeCustomer.id,
        customerPhoto: createdOrder.customerPhoto || activeCustomer.photo,
        driverId: assignedDriverId,
        driverName: assignedDriverName || 'Smart Drive Captain',
      };

      prevOrderStatusesRef.current[finalOrder.id] = finalOrder.status;
      setOrders((prev) => [finalOrder, ...prev.filter((o) => o.id !== finalOrder.id)]);
      setActiveOrderId(finalOrder.id);

      recordServiceOrderToFinanceLedger({
        id: finalOrder.id,
        serviceId: 'drive',
        serviceName: `Smart Drive (${finalOrder.vehicleLabel})`,
        customerName: finalOrder.customerName || activeCustomer.name,
        customerPhone: activeCustomer.phone,
        customerPhoto: finalOrder.customerPhoto || activeCustomer.photo,
        customerAddress: `${finalOrder.pickup} → ${finalOrder.dropoff}`,
        partnerId: finalOrder.driverId,
        partnerName: finalOrder.driverName,
        summary: `${finalOrder.pickup} → ${finalOrder.dropoff} (${finalOrder.vehicleLabel})`,
        orderPhoto: finalOrder.pickupPhoto,
        amount: finalOrder.totalAmount,
        paymentMethod: finalOrder.paymentLabel || finalOrder.paymentMethod || 'Card',
        countryCode: upperCountry,
        orderCountry: getCountryDisplayName(upperCountry),
        orderCity: pickupCity,
        time: finalOrder.startTime,
        vehicleType: finalOrder.vehicleType,
        vehicleLabel: finalOrder.vehicleLabel,
        plateNumber: finalOrder.plateNumber,
        customerLat: finalOrder.pickupLat,
        customerLng: finalOrder.pickupLng,
        meta: { driveOrder: finalOrder },
      });

      playIphoneBellSound();
      fireNativePushBanner(
        'Booking Confirmed 🔔',
        `Order #${finalOrder.id} • ${finalOrder.vehicleLabel} dispatched`,
        `smartdrive-booking-${finalOrder.id}`
      );
      void refreshBootstrap();
      return finalOrder;
    },
    [
      activeCustomer.id,
      activeCustomer.name,
      activeCustomer.phone,
      activeCustomer.photo,
      countryCode,
      fireNativePushBanner,
      masterConfig.vehiclePricing,
      refreshBootstrap,
      showToast,
    ]
  );

  const updateOrder: SmartDriveContextValue['updateOrder'] = useCallback(
    async (orderId, patch) => {
      const existingOrder = orders.find((o) => o.id === orderId);
      const claimingDriverId = String(
        patch.driverId || existingOrder?.driverId || activeDriver.id || ''
      ).trim();
      const myUid = auth.currentUser?.uid || '';
      const aliasIds = Array.from(
        new Set([claimingDriverId, activeDriver.id, myUid].filter(Boolean))
      );
      if (patch.action === 'driver_decline') {
        silencePartnerOrderRing(orderId);
        markOrderPassedLocally(orderId, aliasIds);
        setDeclinedOrderIds((prev) => (prev.includes(orderId) ? prev : [...prev, orderId]));
        void declineAndReassignServiceOrder(orderId, claimingDriverId || activeDriver.id, {
          partnerAliases: aliasIds,
          reason: 'decline',
        });
      }
      const isAcceptAttempt =
        patch.action !== 'driver_decline' &&
        (patch.status === 'accepted' ||
          patch.status === 'in_transit' ||
          (typeof patch.flowStageIndex === 'number' && patch.flowStageIndex >= 1)) &&
        (!existingOrder || existingOrder.status === 'pending');

      if (isAcceptAttempt) {
        silencePartnerOrderRing(orderId);
        const localBlocking = orders.find(
          (o) =>
            o.id !== orderId &&
            (o.status === 'accepted' || o.status === 'in_transit') &&
            (aliasIds.length === 0 || (o.driverId && aliasIds.includes(o.driverId)))
        );
        if (localBlocking) {
          const msg = `${SINGLE_ACTIVE_ORDER_LOCK_ERROR} (Active #${localBlocking.id})`;
          showToast('Active Order Chal Raha Hai', msg, 'error');
          return { error: msg };
        }
        const financeBlocking = findActiveIncompleteRideOrder(
          getServiceFinanceState().orders,
          'drive',
          aliasIds,
          patch.driverName || activeDriver.name,
          orderId
        );
        if (financeBlocking) {
          const msg = `${SINGLE_ACTIVE_ORDER_LOCK_ERROR} (Active #${financeBlocking.id})`;
          showToast('Active Order Chal Raha Hai', msg, 'error');
          return { error: msg };
        }
        const txAccept = await acceptFinanceOrderTransaction({
          orderId,
          partnerName: patch.driverName || existingOrder?.driverName || activeDriver.name,
          partnerId: aliasIds,
          partnerMeta: { serviceId: 'drive' },
        });
        if (!txAccept.ok) {
          setOrders((prev) => prev.filter((o) => o.id !== orderId));
          showToast('Order Unavailable', txAccept.error || `Order #${orderId} already accepted.`, 'warning');
          return { error: txAccept.error || `Order #${orderId} already accepted.` };
        }
      }

      let data: {
        order?: OrderRecord;
        bonusUnlocked?: boolean;
        reassigned?: boolean;
        error?: string;
        code?: string;
      } = {};
      try {
        const res = await fetch(`/api/orders/${orderId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        const parsed = (await res.json().catch(() => ({}))) as typeof data;
        if (!res.ok) {
          const errMsg = parsed.error || SINGLE_ACTIVE_ORDER_LOCK_ERROR;
          if (
            res.status === 409 ||
            parsed.code === 'ACTIVE_ORDER_IN_PROGRESS' ||
            parsed.code === 'ORDER_ALREADY_ACCEPTED' ||
            parsed.code === 'ORDER_EXPIRED_OR_CANCELLED'
          ) {
            if (parsed.code === 'ORDER_EXPIRED_OR_CANCELLED' || parsed.code === 'ORDER_ALREADY_ACCEPTED') {
              setOrders((prev) => prev.filter((o) => o.id !== orderId));
            }
            showToast('Order Unavailable', errMsg, 'error');
            return { error: errMsg };
          }
        } else {
          data = parsed;
        }
      } catch {
        // Cross-device Firestore order may not exist on this container's memory; sync directly below
      }

      const targetOrder = data.order || existingOrder;
      const resolvedStatus = data.order?.status || patch.status || targetOrder?.status;

      const ensureDriveOrderInFinance = (ord: OrderRecord) => {
        if (!getServiceFinanceState().orders.some((o) => o.id === ord.id)) {
          recordServiceOrderToFinanceLedger({
            id: ord.id,
            serviceId: 'drive',
            serviceName: `Smart Drive (${ord.vehicleLabel})`,
            customerName: ord.customerName || 'Customer',
            customerPhoto: ord.customerPhoto,
            customerAddress: `${ord.pickup} → ${ord.dropoff}`,
            partnerId: ord.driverId || auth.currentUser?.uid || activeDriverIdRef.current,
            partnerName: ord.driverName || activeDriver.name || 'Smart Drive Driver',
            summary: `${ord.pickup} → ${ord.dropoff} (${ord.vehicleLabel})`,
            orderPhoto: ord.pickupPhoto,
            amount: ord.totalAmount,
            paymentMethod: ord.paymentMethod === 'cash' ? 'Cash' : ord.paymentMethod || 'Card',
            countryCode: countryCode.toUpperCase(),
            skipRemoteSync: true,
          });
        }
      };

      if (resolvedStatus === 'cancelled') {
        cancelFinanceOrder({
          orderId,
          cancelledBy: patch.action === 'driver_decline' ? 'partner' : 'customer',
          reason:
            patch.action === 'driver_decline'
              ? 'No nearby driver available / declined'
              : 'Smart Drive booking cancelled',
        });
      } else if (patch.status === 'completed' && targetOrder) {
        ensureDriveOrderInFinance(targetOrder);
        if (patch.collectedPaymentType) {
          completeFinanceOrderWithPayment({
            orderId,
            collectedPaymentType: patch.collectedPaymentType,
            partnerName: patch.collectedByPartnerName || targetOrder.driverName || activeDriver.name,
          });
        } else {
          advanceFinanceOrderFlow(orderId, {
            forceComplete: true,
            markCashCollected: (patch.paymentMethod || targetOrder.paymentMethod) === 'cash',
          });
        }
      } else if (typeof patch.flowStageIndex === 'number' && Number.isFinite(patch.flowStageIndex) && patch.flowStageIndex < 5) {
        if (targetOrder) ensureDriveOrderInFinance(targetOrder);
        const stageRes = setOrderLiveTrackingStage(orderId, patch.flowStageIndex, {
          partnerName: patch.collectedByPartnerName || targetOrder?.driverName || activeDriver.name,
        });
        if (!stageRes.ok && stageRes.error) {
          showToast('Active Order Chal Raha Hai', stageRes.error, 'error');
          return { error: stageRes.error };
        }
      } else if (resolvedStatus === 'accepted') {
        markOrderAcceptedLocally(orderId);
      } else if (patch.status === 'in_transit') {
        if (targetOrder) ensureDriveOrderInFinance(targetOrder);
        const transitRes = setOrderLiveTrackingStage(orderId, 3, {
          partnerName: targetOrder?.driverName || activeDriver.name,
        });
        if (!transitRes.ok && transitRes.error) {
          showToast('Active Order Chal Raha Hai', transitRes.error, 'error');
          return { error: transitRes.error };
        }
      }

      if (targetOrder && (patch.status || patch.flowStageIndex !== undefined || patch.collectedPaymentType)) {
        const updatedLocal: OrderRecord = {
          ...targetOrder,
          ...patch,
          status: (patch.status || targetOrder.status) as OrderRecord['status'],
        };
        setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedLocal : o)));
      }

      if (typeof patch.rating === 'number' && patch.rating >= 1 && patch.rating <= 5) {
        if (targetOrder) ensureDriveOrderInFinance(targetOrder);
        submitOrderRatingAndReview({
          orderId,
          rating: patch.rating,
          review: patch.reviewText,
          skipDriveServerPatch: true,
        });
      }
      window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
      void refreshBootstrap();
      return { order: data.order || targetOrder, bonusUnlocked: data.bonusUnlocked, reassigned: data.reassigned };
    },
    [activeDriver.id, activeDriver.name, countryCode, orders, refreshBootstrap, showToast]
  );

  const sendChatMessage: SmartDriveContextValue['sendChatMessage'] = useCallback(
    async (payload) => {
      try {
        const res = await fetch(`/api/chats/${payload.orderId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.message) {
            const msg = data.message as ChatMessageRecord;
            setChats((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
            return msg;
          }
        }
      } catch {
        // handled by caller fallback if offline/error
      }
      return null;
    },
    []
  );

  const submitWithdraw: SmartDriveContextValue['submitWithdraw'] = useCallback(
    async (payload) => {
      const res = await fetch('/api/wallet/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Withdraw failed' }));
        showToast('Withdraw Error', err.error || 'Could not process withdraw.', 'error');
        return false;
      }
      const data = (await res.json().catch(() => null)) as {
        tx?: { id?: string; status?: string; createdAt?: string };
      } | null;
      const actor = payload.roleScope === 'driver' ? activeDriver : activeCustomer;
      const nowIso = data?.tx?.createdAt || new Date().toISOString();
      const rawTxStatus = data?.tx?.status === 'Instant Paid' ? 'Paid' : 'Pending';
      void saveOrderOrRequestToFirestore({
        orderId: data?.tx?.id || `tx_wd_${Date.now()}`,
        userRole: payload.roleScope === 'driver' ? 'driver' : 'customer',
        orderType: 'withdrawal',
        withdrawScope: 'smartdrive_withdraw',
        userName: actor.name || (payload.roleScope === 'driver' ? 'Driver' : 'Customer'),
        userMobile: actor.phone || auth.currentUser?.phoneNumber || '',
        amount: Number(payload.amountAed || 0),
        status: rawTxStatus,
        time: nowIso,
        serviceId: 'drive',
        serviceName: payload.fromBonus ? 'Bonus Withdraw' : 'Smart Drive Withdraw',
        summary: `Withdraw · ${payload.bank} (${payload.iban})`,
        countryCode: actor.countryCode || countryCode || 'AE',
        destinationType: 'Bank',
        providerName: payload.bank,
        accountDetail: payload.iban,
        paymentMethod: payload.bank,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
      await refreshBootstrap();
      return true;
    },
    [activeCustomer, activeDriver, countryCode, refreshBootstrap, showToast]
  );

  const sendMobileAccountMoney: SmartDriveContextValue['sendMobileAccountMoney'] = useCallback(
    async (payload) => {
      const res = await fetch('/api/wallet/mobile-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Mobile Account transfer failed' }));
        showToast('Mobile Send Error', err.error || 'Could not send Mobile Account money.', 'error');
        return false;
      }
      const data = (await res.json().catch(() => null)) as {
        tx?: { id?: string; createdAt?: string };
      } | null;
      const actor = payload.roleScope === 'driver' ? activeDriver : activeCustomer;
      const nowIso = data?.tx?.createdAt || new Date().toISOString();
      void saveOrderOrRequestToFirestore({
        orderId: data?.tx?.id || `tx_mob_${Date.now()}`,
        userRole: payload.roleScope === 'driver' ? 'driver' : 'customer',
        orderType: 'withdrawal',
        withdrawScope: 'smartdrive_mobile_send',
        userName: actor.name || payload.recipientName || 'User',
        userMobile: actor.phone || payload.recipientMobile || auth.currentUser?.phoneNumber || '',
        amount: Number(payload.amountAed || 0),
        status: 'Paid',
        time: nowIso,
        serviceId: 'drive',
        serviceName: 'Mobile Account Transfer',
        summary: `Mobile Send · ${payload.provider} ➜ ${payload.recipientName || payload.recipientMobile}`,
        countryCode: payload.countryCode || actor.countryCode || countryCode || 'AE',
        destinationType: 'Mobile Account',
        providerName: payload.provider,
        accountDetail: payload.recipientMobile,
        paymentMethod: payload.provider,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
      await refreshBootstrap();
      return true;
    },
    [activeCustomer, activeDriver, countryCode, refreshBootstrap, showToast]
  );

  const markDriverCashDeposited = useCallback(async () => {
    const res = await fetch('/api/wallet/mark-cash-deposited', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: activeDriver.id }),
    });
    if (res.ok) {
      await refreshBootstrap();
    }
  }, [activeDriver.id, refreshBootstrap]);

  const addSavedCard = useCallback(
    async (card: SavedCard) => {
      await fetch('/api/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(card),
      });
      await refreshBootstrap();
    },
    [refreshBootstrap]
  );

  const updateSavedCard = useCallback(
    async (id: string, patch: Partial<SavedCard>) => {
      await fetch(`/api/cards/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      await refreshBootstrap();
    },
    [refreshBootstrap]
  );

  const setDefaultCard = useCallback(
    async (id: string) => {
      await fetch(`/api/cards/${id}/default`, { method: 'PATCH' });
      await refreshBootstrap();
    },
    [refreshBootstrap]
  );

  const deleteSavedCard = useCallback(
    async (id: string) => {
      await fetch(`/api/cards/${id}`, { method: 'DELETE' });
      await refreshBootstrap();
    },
    [refreshBootstrap]
  );

  const updateCompanyContact = useCallback(
    async (contact: CompanyContact) => {
      setCompanyContact(contact);
      if (contact.whatsapp?.trim()) {
        updateCompanyWhatsAppNumber(contact.whatsapp, { syncServer: false });
      }
      await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyContact: contact }),
      });
    },
    []
  );

  const setCommissionPct = useCallback(async (pct: number) => {
    const safePct = Number.isFinite(pct) ? pct : 0;
    const clamped = Math.max(0, Math.min(100, Math.round(safePct * 100) / 100));
    setCommissionPctState(clamped);
    await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commissionPct: clamped }),
    });
  }, []);

  const updateMasterConfig = useCallback(async (patch: Partial<AppMasterConfig>) => {
    setMasterConfig((prev) => ({ ...prev, ...patch }));
    if (typeof patch.vatPct === 'number' && Number.isFinite(patch.vatPct)) {
      const safeVat = sanitizeVatPct(patch.vatPct, 5);
      if (getServiceVatPct('drive') !== safeVat) {
        updateServiceRuleConfig('drive', { vatPct: safeVat });
      }
    }
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ masterConfig: patch }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.masterConfig) setMasterConfig(data.masterConfig);
      if (data.otpGatewayStatus) setOtpGatewayStatus(data.otpGatewayStatus);
      const authCfgRes = await fetch('/api/config/auth').catch(() => null);
      if (authCfgRes?.ok) {
        const authCfg = await authCfgRes.json();
        if (authCfg.firebaseWebConfig) setFirebaseWebConfig(authCfg.firebaseWebConfig);
      }
    }
  }, []);

  const setVehicleCommissionPct = useCallback(
    async (vehicleType: VehicleTypeId, pct: number) => {
      const safePct = Number.isFinite(pct) ? pct : 0;
      const clamped = Math.max(0, Math.min(100, Math.round(safePct * 100) / 100));
      const baseMap = masterConfig.vehicleCommissions || {
        bike: commissionPct,
        car: commissionPct,
        pickup1ton: commissionPct,
        pickup3ton: commissionPct,
        recovery: commissionPct,
        pickup15ton: commissionPct,
      };
      const nextMap = { ...baseMap, [vehicleType]: clamped };
      await updateMasterConfig({ vehicleCommissions: nextMap });
    },
    [masterConfig.vehicleCommissions, commissionPct, updateMasterConfig]
  );

  const toggleAdminFaceLock = useCallback(async (enabled: boolean) => {
    setMasterAdmin((prev) => ({ ...prev, faceLockEnabled: enabled }));
    const res = await fetch('/api/admin/face-lock', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (data.masterAdmin) setMasterAdmin(data.masterAdmin);
    return true;
  }, []);

  const registerAdminFace = useCallback(async (descriptor: number[]) => {
    const res = await fetch('/api/admin/face-register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ descriptor }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Could not register Admin Face ID.' };
    }
    if (data.masterAdmin) setMasterAdmin(data.masterAdmin);
    return { ok: true };
  }, []);

  const approveUser: SmartDriveContextValue['approveUser'] = useCallback(
    async (userId: string, status: 'approved' | 'rejected', rejectionReason?: string) => {
      const res = await fetch(`/api/admin/users/${userId}/approval`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvalStatus: status,
          rejectionReason: rejectionReason?.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        appSent?: boolean;
        whatsappSent?: boolean;
        whatsappNotConfigured?: boolean;
        whatsappError?: string;
        whatsappFallbackUrl?: string;
      };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not update approval status.' };
      }
      await refreshBootstrap();
      return {
        ok: true,
        appSent: Boolean(data.appSent),
        whatsappSent: Boolean(data.whatsappSent),
        whatsappNotConfigured: Boolean(data.whatsappNotConfigured),
        whatsappError: data.whatsappError,
        whatsappFallbackUrl: data.whatsappFallbackUrl,
      };
    },
    [refreshBootstrap]
  );

  const approveDriver = approveUser;

  const markNotificationRead = useCallback(async (notificationId: string) => {
    setAppNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, readAt: new Date().toISOString() } : n))
    );
    await fetch(`/api/notifications/${notificationId}/read`, { method: 'POST' }).catch(() => {});
  }, []);

  const approveWithdraw = useCallback(
    async (txId: string, status: 'Accepted' | 'Transferred' | 'Paid' | 'Rejected') => {
      await fetch(`/api/admin/withdraws/${txId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const firestoreStatus = status === 'Transferred' ? 'Accepted' : status;
      void updateOrderStatusInFirestore(txId, {
        status: firestoreStatus,
        payoutStatus: status === 'Paid' ? 'Paid to Bank' : status,
      });
      await refreshBootstrap();
    },
    [refreshBootstrap]
  );

  const submitRefundRequest: SmartDriveContextValue['submitRefundRequest'] = useCallback(
    async (payload) => {
      const requesterId = payload.requesterRole === 'driver' ? activeDriver.id : activeCustomer.id;
      const actor = payload.requesterRole === 'driver' ? activeDriver : activeCustomer;
      const res = await fetch('/api/refunds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          requesterId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not submit refund request.' };
      }
      const refundId =
        typeof data?.refund?.id === 'string' && data.refund.id
          ? data.refund.id
          : `ref_${Date.now()}`;
      const nowIso = new Date().toISOString();
      void saveOrderOrRequestToFirestore({
        orderId: refundId,
        userRole: payload.requesterRole === 'driver' ? 'driver' : 'customer',
        orderType: 'request',
        userName: actor.name || 'Customer',
        userMobile: actor.phone || auth.currentUser?.phoneNumber || '',
        amount: Number(payload.amountAed || 0),
        status: 'Pending',
        time: nowIso,
        serviceId: 'drive',
        serviceName: 'Refund Request',
        summary: `Refund Request · Order ${payload.orderId || refundId}`,
        countryCode: actor.countryCode || countryCode || 'AE',
        paymentMethod: 'Refund Request',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
      await refreshBootstrap();
      return { ok: true, refund: data.refund };
    },
    [activeCustomer, activeDriver, countryCode, refreshBootstrap]
  );

  const rejectRefundRequest: SmartDriveContextValue['rejectRefundRequest'] = useCallback(
    async (refundId, reason) => {
      const res = await fetch(`/api/admin/refunds/${refundId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not reject refund.' };
      }
      await refreshBootstrap();
      return { ok: true };
    },
    [refreshBootstrap]
  );

  const releaseGlobalAutoTransaction: SmartDriveContextValue['releaseGlobalAutoTransaction'] = useCallback(
    async (txId) => {
      const res = await fetch(`/api/admin/global-auto-transactions/${txId}/release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not release payout.' };
      }
      await refreshBootstrap();
      return { ok: true };
    },
    [refreshBootstrap]
  );

  const approveRefundRequest: SmartDriveContextValue['approveRefundRequest'] = useCallback(
    async (refundId, payload) => {
      const res = await fetch(`/api/admin/refunds/${refundId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not process refund.' };
      }
      await refreshBootstrap();
      return {
        ok: true,
        messageText: data.messageText,
        whatsappSent: Boolean(data.whatsappSent),
        whatsappNotConfigured: Boolean(data.whatsappNotConfigured),
      };
    },
    [refreshBootstrap]
  );

  const createManager: SmartDriveContextValue['createManager'] = useCallback(async (payload) => {
    const res = await fetch('/api/admin/managers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Could not create Manager.' };
    }
    if (Array.isArray(data.managers)) setManagers(data.managers);
    return { ok: true };
  }, []);

  const updateManager: SmartDriveContextValue['updateManager'] = useCallback(async (id, patch) => {
    const res = await fetch(`/api/admin/managers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (Array.isArray(data.managers)) setManagers(data.managers);
    return true;
  }, []);

  const deleteManager: SmartDriveContextValue['deleteManager'] = useCallback(async (id) => {
    const res = await fetch(`/api/admin/managers/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.managers)) setManagers(data.managers);
    }
  }, []);

  const stopOrderRingSound = useCallback(() => {
    syncPartnerOrderRingLoop('smartdrive-partner', []);
    stopPartnerOrderRingLoop();
    setOrderSoundMuted(true);
  }, []);

  const fireBrowserOrderNotification = useCallback(
    (order: OrderRecord) => {
      if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
      if (Notification.permission !== 'granted') return;
      try {
        const body = `${order.vehicleLabel} #${order.id} • Pickup: ${order.pickup} • ${order.distanceKm} KM`;
        // Keep silent unset (false) so iPhone plays native iOS bell notification sound
        const n = new Notification('Naya Order Aaya Hai 🔔', {
          body,
          tag: `smartdrive-order-${order.id}`,
          requireInteraction: true,
        });
        n.onclick = () => {
          try {
            window.focus();
            setRoleState('driver');
            setScreen('driver-home');
            setIncomingOrderAlert(order);
            n.close();
          } catch {
            // ignore
          }
        };
      } catch {
        // ignore notification errors on unsupported contexts
      }
    },
    []
  );

  const requestBrowserNotifications = useCallback(async (): Promise<NotificationPermission | 'unsupported'> => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setBrowserNotifPermission('unsupported');
      return 'unsupported';
    }
    try {
      const perm = await Notification.requestPermission();
      setBrowserNotifPermission(perm);
      return perm;
    } catch {
      return Notification.permission;
    }
  }, []);

  const triggerIncomingOrderAlert = useCallback(
    (order: OrderRecord, meta?: IncomingAlertMeta) => {
      if (order.status !== 'pending') return;
      const myAliases = [order.driverId, activeDriverIdRef.current, auth.currentUser?.uid];
      if (
        isOrderAcceptedLocally(order.id) ||
        isOrderAlertSnoozed(order.id) ||
        isOrderPassedLocally(order.id, myAliases)
      ) {
        return;
      }
      const alertKey = `${order.id}:${order.driverId}:${order.matchedRadiusKm ?? 0}`;
      const isAlreadySeen = seenAlertKeysRef.current.has(alertKey);
      const isReplayUnmute = isAlreadySeen && incomingOrderAlertRef.current?.id === order.id;
      if (!isReplayUnmute && isPartnerOrderRingSilenced(order.id)) {
        return;
      }
      seenAlertKeysRef.current.add(alertKey);
      const resolvedMeta = meta || alertMetaByOrderIdRef.current[order.id] || null;
      if (resolvedMeta) {
        alertMetaByOrderIdRef.current[order.id] = resolvedMeta;
      }
      setIncomingOrderAlert(order);
      setIncomingAlertMeta(resolvedMeta);

      // Automatically turn notification ON whenever a brand-new Smart Drive order arrives
      if (!isAlreadySeen || isReplayUnmute) {
        setDriverSoundEnabled(true);
        setOrderSoundMuted(false);
        const targetDriverId = order.driverId || activeDriverIdRef.current;
        if (targetDriverId) {
          setPartnerNotificationsEnabled('drive', targetDriverId, true);
        }
        requestPartnerNotificationPermission();
      } else {
        setOrderSoundMuted(!driverSoundEnabledRef.current);
      }

      if (!isReplayUnmute) {
        showToast(
          'Naya Order Aaya Hai 🔔',
          `${order.vehicleLabel} #${order.id} • Pickup: ${order.pickup} (${order.distanceKm} KM)`,
          'warning'
        );
        fireBrowserOrderNotification(order);
      }

      safeVibrate([250, 120, 250, 120, 300]);

      if (!isAlreadySeen || isReplayUnmute || driverSoundEnabledRef.current) {
        playIphoneBellSound({
          bypassDebounce: true,
          orderId: order.id,
          forceReplay: isReplayUnmute,
        });
      }
    },
    [fireBrowserOrderNotification, showToast]
  );

  const dismissIncomingOrderAlert = useCallback((orderId?: string) => {
    if (orderId) {
      snoozeOrderAlertFor60s(orderId);
      silencePartnerOrderRing(orderId);
      const cur = incomingOrderAlertRef.current;
      if (cur && cur.id === orderId) {
        seenAlertKeysRef.current.add(`${cur.id}:${cur.driverId}:${cur.matchedRadiusKm ?? 0}`);
      }
    }
    setIncomingOrderAlert(null);
  }, []);

  const toggleDriverSound = useCallback(() => {
    setDriverSoundEnabled((prev) => {
      const next = !prev;
      setOrderSoundMuted(!next);
      if (!next) {
        syncPartnerOrderRingLoop('smartdrive-partner', []);
        stopPartnerOrderRingLoop();
      }
      try {
        const portalRaw = window.localStorage.getItem('sc_partner_portal_v1');
        if (portalRaw) {
          const parsed = JSON.parse(portalRaw) as { notificationsByKey?: Record<string, boolean> };
          const pid = activeDriverIdRef.current;
          const nextMap = { ...(parsed.notificationsByKey || {}) };
          if (pid) {
            nextMap[`drive::${pid}`] = next;
            nextMap[`taxi::${pid}`] = next;
          }
          window.localStorage.setItem(
            'sc_partner_portal_v1',
            JSON.stringify({ ...parsed, notificationsByKey: nextMap })
          );
          window.dispatchEvent(new CustomEvent('sc-partner-portal-updated'));
        }
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  // Real-time Server-Sent Events stream for instant "Naya Order Aaya Hai" push alerts (via singleton SSE)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleDispatched = (evt: MessageEvent) => {
      try {
        const payload = JSON.parse(evt.data) as {
          order?: OrderRecord;
          driverId?: string;
          alertTitle?: string;
          alertMessage?: string;
          driverAlertStatus?: IncomingAlertMeta;
        };
        if (payload.order) {
          const ord = payload.order;
          if (payload.driverAlertStatus) {
            alertMetaByOrderIdRef.current[ord.id] = {
              ...payload.driverAlertStatus,
              alertTitle: payload.alertTitle,
              alertMessage: payload.alertMessage,
            };
          }
          setOrders((prev) => {
            const exists = prev.some((o) => o.id === ord.id);
            return exists ? prev.map((o) => (o.id === ord.id ? ord : o)) : [ord, ...prev];
          });

          const currentDriver =
            usersRef.current.find((u) => u.id === activeDriverIdRef.current && u.role === 'driver') || null;
          const driverCountryIso = inferCountryIso({
            countryCode: currentDriver?.countryCode || getLockedAccountCountry()?.code,
          });
          const orderCountryIso = inferCountryIso({
            countryCode: ord.regionCode,
            address: ord.pickup,
          });
          const sameCountryOk =
            !driverCountryIso || !orderCountryIso || isSameCountry(driverCountryIso, orderCountryIso);
          const sameVehicleOk =
            !currentDriver ||
            (Boolean(ord.vehicleType || ord.vehicleLabel) &&
              vehiclesStrictlyMatch(
                ord.vehicleType || ord.vehicleLabel,
                extractPartnerVehicleType(currentDriver) || currentDriver.vehicleLabel,
                'drive'
              ));
          const myUid = auth.currentUser?.uid;
          const driverAliasSet = buildPartnerIdAliasSet(activeDriverIdRef.current, [myUid]);
          const hasActiveDriveNow = Boolean(
            findActiveIncompleteRideOrder(
              getServiceFinanceState().orders,
              'drive',
              Array.from(driverAliasSet),
              currentDriver?.name
            )
          );
          const driveKmOk = isOrderWithinKmRange({
            maxRadiusKm: getServiceRadiusKm('drive'),
            orderCountryCode: ord.regionCode || driverCountryIso,
            orderAddress: ord.pickup,
            orderLat: ord.pickupLat,
            orderLng: ord.pickupLng,
            orderDistanceKm: ord.distanceKm,
            partnerLat: currentDriver?.currentLat,
            partnerLng: currentDriver?.currentLng,
            partnerCity: currentDriver?.city,
          }).allowed;
          const ordAliases = Array.isArray((ord as { partnerAliases?: unknown[] }).partnerAliases)
            ? ((ord as { partnerAliases?: unknown[] }).partnerAliases || []).map((a) => String(a || '').trim())
            : [];
          const ordAssignedToMe =
            (ord.driverId && driverAliasSet.has(ord.driverId)) ||
            ordAliases.some((a) => driverAliasSet.has(a));
          if (
            !hasActiveDriveNow &&
            sameCountryOk &&
            sameVehicleOk &&
            driveKmOk &&
            roleRef.current === 'driver' &&
            ord.status === 'pending' &&
            ordAssignedToMe &&
            (!currentDriver || (currentDriver.approvalStatus === 'approved' && currentDriver.isOnline))
          ) {
            triggerIncomingOrderAlert(ord, alertMetaByOrderIdRef.current[ord.id]);
          }
        }
        void refreshBootstrap();
      } catch {
        // ignore malformed SSE event
      }
    };

    const handleUpdated = (evt: MessageEvent) => {
      try {
        const payload = JSON.parse(evt.data) as { order?: OrderRecord };
        if (payload.order) {
          const ord = payload.order;
          const prevStatus = prevOrderStatusesRef.current[ord.id];
          prevOrderStatusesRef.current[ord.id] = ord.status;
          if (prevStatus && prevStatus !== ord.status) {
            notifyOrderStatusChange(ord);
          }
          setOrders((prev) => prev.map((o) => (o.id === ord.id ? ord : o)));
          const openAlert = incomingOrderAlertRef.current;
          const myUid = auth.currentUser?.uid;
          const driverAliasSet = buildPartnerIdAliasSet(activeDriverIdRef.current, [myUid]);
          const ordAliases = Array.isArray((ord as { partnerAliases?: unknown[] }).partnerAliases)
            ? ((ord as { partnerAliases?: unknown[] }).partnerAliases || []).map((a) => String(a || '').trim())
            : [];
          const ordAssignedToMe =
            (ord.driverId && driverAliasSet.has(ord.driverId)) ||
            ordAliases.some((a) => driverAliasSet.has(a));
          if (
            openAlert &&
            openAlert.id === ord.id &&
            (ord.status !== 'pending' || !ordAssignedToMe)
          ) {
            dismissIncomingOrderAlert(ord.id);
          }
        }
        void refreshBootstrap();
      } catch {
        // ignore malformed SSE event
      }
    };

    const handleServiceOrderUpdated = (evt: MessageEvent) => {
      try {
        const payload = JSON.parse(evt.data) as {
          order?: ServiceFinanceOrderRecord;
          meta?: Record<string, unknown>;
        };
        const rec = payload.order;
        if (!rec || rec.serviceId !== 'drive' || rec.rawServiceId === 'taxi') return;
        const mapped = financeRecordToDriveOrderRecord(rec, payload.meta);
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === mapped.id);
          return exists ? prev.map((o) => (o.id === mapped.id ? mapped : o)) : [mapped, ...prev];
        });
      } catch {
        // ignore malformed SSE event
      }
    };

    const mergeIncomingChatMessage = (msg: ChatMessageRecord) => {
      if (!msg?.id) return;
      const isKnown = knownChatIdsRef.current.has(msg.id);
      knownChatIdsRef.current.add(msg.id);
      setChats((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (!isKnown) {
        const mySenderRole = roleRef.current === 'driver' ? 'driver' : 'customer';
        if (msg.senderRole !== mySenderRole) {
          playIphoneBellSound();
          fireNativePushBanner(
            `New Message from ${msg.senderName}`,
            msg.text || 'Sent an attachment',
            `smartdrive-chat-${msg.id}`
          );
          showToast(
            `New Message — ${msg.senderName}`,
            msg.text || 'New attachment received',
            'info'
          );
        }
      }
    };

    const refreshChatsFromServer = async () => {
      try {
        const res = await fetch('/api/chats', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { chats?: ChatMessageRecord[] };
        if (!Array.isArray(data.chats)) return;
        const freshList = data.chats;
        if (freshList.length === 0) return;
        const newlyReceived: ChatMessageRecord[] = [];
        for (const c of freshList) {
          if (!c?.id) continue;
          if (!knownChatIdsRef.current.has(c.id)) {
            knownChatIdsRef.current.add(c.id);
            const mySenderRole = roleRef.current === 'driver' ? 'driver' : 'customer';
            if (c.senderRole !== mySenderRole) newlyReceived.push(c);
          }
        }
        setChats((prev) => {
          const byId = new Map<string, ChatMessageRecord>();
          for (const m of prev) byId.set(m.id, m);
          let changed = false;
          for (const m of freshList) {
            if (!m?.id) continue;
            if (!byId.has(m.id)) {
              byId.set(m.id, m);
              changed = true;
            }
          }
          if (!changed) return prev;
          return Array.from(byId.values()).sort(
            (a, b) => Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '')
          );
        });
        if (newlyReceived.length > 0 && knownChatIdsRef.current.size > newlyReceived.length) {
          const latest = newlyReceived[newlyReceived.length - 1];
          playIphoneBellSound();
          fireNativePushBanner(
            `New Message from ${latest.senderName}`,
            latest.text || 'Sent an attachment',
            `smartdrive-chat-${latest.id}`
          );
          showToast(
            `New Message — ${latest.senderName}`,
            latest.text || 'New attachment received',
            'info'
          );
        }
      } catch {
        // ignore transient chat poll failures
      }
    };

    const handleChatMessage = (evt: MessageEvent) => {
      try {
        const payload = JSON.parse(evt.data) as { message?: ChatMessageRecord };
        if (payload?.message) {
          mergeIncomingChatMessage(payload.message);
        }
      } catch {
        // ignore malformed SSE event
      }
    };

    const unsubEvents = subscribeSseEvents({
      'order:dispatched': handleDispatched,
      'order:updated': handleUpdated,
      'service-order:updated': handleServiceOrderUpdated,
      'chat:message': handleChatMessage,
    });
    const unsubReconnect = subscribeSseReconnect(() => {
      void refreshChatsFromServer();
    });
    const pollTimer = window.setInterval(() => {
      if (document.hidden) return;
      void refreshChatsFromServer();
    }, 4000);

    return () => {
      unsubEvents();
      unsubReconnect();
      window.clearInterval(pollTimer);
    };
  }, [dismissIncomingOrderAlert, fireNativePushBanner, notifyOrderStatusChange, refreshBootstrap, showToast, triggerIncomingOrderAlert]);

  // Real-time Firestore `bookings` listener for Smart Drive across separate mobile devices
  useEffect(() => {
    const syncDriveFromStore = () => {
      const driveRecs = getServiceFinanceState().orders.filter(
        (rec) => rec.serviceId === 'drive' && rec.rawServiceId !== 'taxi'
      );
      if (driveRecs.length === 0) return;
      const mapped = driveRecs.map((rec) => financeRecordToDriveOrderRecord(rec));
      setOrders((prev) => {
        const byId = new Map<string, OrderRecord>();
        prev.forEach((o) => byId.set(o.id, o));
        mapped.forEach((m) => byId.set(m.id, m));
        return Array.from(byId.values());
      });
    };

    syncDriveFromStore();

    const unsubFirestore = subscribeIncomingServiceOrders((ev) => {
      const rec = ev.order;
      if (!rec || rec.serviceId !== 'drive' || rec.rawServiceId === 'taxi') return;
      const mapped = financeRecordToDriveOrderRecord(rec, ev.meta);
      const prevStatus = prevOrderStatusesRef.current[mapped.id];
      prevOrderStatusesRef.current[mapped.id] = mapped.status;
      if (ev.type === 'updated' && prevStatus && prevStatus !== mapped.status) {
        notifyOrderStatusChange(mapped);
      }
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === mapped.id);
        return exists ? prev.map((o) => (o.id === mapped.id ? mapped : o)) : [mapped, ...prev];
      });
      const currentDriver =
        usersRef.current.find((u) => u.id === activeDriverIdRef.current && u.role === 'driver') || null;
      const driverCountryIso = inferCountryIso({
        countryCode: currentDriver?.countryCode || getLockedAccountCountry()?.code,
      });
      const orderCountryIso = inferCountryIso({
        countryCode: rec.countryCode || rec.orderCountry || mapped.regionCode,
        address: mapped.pickup,
      });
      const sameCountryOk =
        !driverCountryIso || !orderCountryIso || isSameCountry(driverCountryIso, orderCountryIso);
      const sameVehicleOk =
        !currentDriver ||
        (Boolean(mapped.vehicleType || mapped.vehicleLabel) &&
          vehiclesStrictlyMatch(
            mapped.vehicleType || mapped.vehicleLabel,
            extractPartnerVehicleType(currentDriver) || currentDriver.vehicleLabel,
            'drive'
          ));
      const myUid = auth.currentUser?.uid || activeDriverIdRef.current;
      const aliasSet = buildPartnerIdAliasSet(activeDriverIdRef.current, [myUid, sessionPartner?.id]);
      const aliasList = Array.from(aliasSet);
      const hasActiveDriveNow = Boolean(
        findActiveIncompleteRideOrder(
          getServiceFinanceState().orders,
          'drive',
          aliasList,
          currentDriver?.name
        )
      );
      const recAliases = Array.isArray(rec.partnerAliases)
        ? rec.partnerAliases.map((a) => String(a || '').trim())
        : [];
      const mappedAssignedToMe =
        !mapped.driverId ||
        aliasSet.has(mapped.driverId) ||
        recAliases.some((a) => aliasSet.has(a));
      if (
        !hasActiveDriveNow &&
        sameCountryOk &&
        sameVehicleOk &&
        roleRef.current === 'driver' &&
        mapped.status === 'pending' &&
        (!currentDriver || (currentDriver.approvalStatus === 'approved' && currentDriver.isOnline)) &&
        mappedAssignedToMe
      ) {
        triggerIncomingOrderAlert(mapped);
      } else if (
        incomingOrderAlertRef.current?.id === mapped.id &&
        mapped.status !== 'pending'
      ) {
        dismissIncomingOrderAlert(mapped.id);
      }
    });

    return () => {
      unsubFirestore();
    };
  }, [dismissIncomingOrderAlert, notifyOrderStatusChange, triggerIncomingOrderAlert]);

  // Continuous Smart Drive Partner order ringtone until accepted, rejected, cancelled, muted, offline, or signed out
  useEffect(() => {
    if (
      role !== 'driver' ||
      activeDriver.approvalStatus !== 'approved' ||
      !activeDriver.isOnline ||
      !driverSoundEnabled ||
      orderSoundMuted
    ) {
      syncPartnerOrderRingLoop('smartdrive-partner', []);
      return;
    }
    const myUid = auth.currentUser?.uid;
    const aliasSet = buildPartnerIdAliasSet(activeDriver.id, [myUid, sessionPartner?.id]);
    const aliasIds = Array.from(aliasSet);
    const activeRideNow =
      orders.find(
        (o) =>
          (o.status === 'accepted' || o.status === 'in_transit') &&
          Boolean(o.driverId && aliasIds.includes(o.driverId))
      ) ||
      findActiveIncompleteRideOrder(
        getServiceFinanceState().orders,
        'drive',
        aliasIds,
        activeDriver.name
      );
    if (activeRideNow) {
      syncPartnerOrderRingLoop('smartdrive-partner', []);
      return;
    }
    const driverIso = inferCountryIso({
      countryCode: activeDriver.countryCode || getLockedAccountCountry()?.code || countryCode,
    });
    const driverVeh = normalizeVehicleTypeId(
      extractPartnerVehicleType(activeDriver) ||
        activeDriver.vehicleType ||
        activeDriver.vehicleLabel,
      'pickup1ton'
    );
    const maxDriveKm = getServiceRadiusKm('drive');
    const pendingIds = orders
      .filter((o) => {
        if (o.status !== 'pending') return false;
        if (
          declinedOrderIds.includes(o.id) ||
          isOrderAcceptedLocally(o.id) ||
          isOrderAlertSnoozed(o.id) ||
          isOrderPassedLocally(o.id, aliasIds)
        ) {
          return false;
        }
        const ordIso = inferCountryIso({ countryCode: o.regionCode, address: o.pickup });
        if (driverIso && ordIso && !isSameCountry(driverIso, ordIso)) return false;
        const ordRawVeh = o.vehicleType || o.vehicleLabel;
        if (!ordRawVeh || !vehiclesStrictlyMatch(ordRawVeh, driverVeh, 'drive')) return false;
        const withinDriveKm = isOrderWithinKmRange({
          maxRadiusKm: maxDriveKm,
          orderCountryCode: ordIso || driverIso,
          orderAddress: o.pickup,
          orderLat: o.pickupLat,
          orderLng: o.pickupLng,
          orderDistanceKm: o.distanceKm,
          partnerLat: activeDriver.currentLat,
          partnerLng: activeDriver.currentLng,
          partnerCity: activeDriver.city,
        }).allowed;
        if (!withinDriveKm) return false;
        return !o.driverId || aliasIds.includes(o.driverId);
      })
      .map((o) => o.id);
    syncPartnerOrderRingLoop(
      'smartdrive-partner',
      pendingIds.map((id) => ({ id, mode: '30s' as const }))
    );
  }, [
    role,
    activeDriver.id,
    activeDriver.name,
    activeDriver.countryCode,
    activeDriver.vehicleType,
    activeDriver.vehicleLabel,
    activeDriver.approvalStatus,
    activeDriver.isOnline,
    driverSoundEnabled,
    orderSoundMuted,
    orders,
    countryCode,
    declinedOrderIds,
  ]);

  // Auto-open incoming order popup whenever the active approved online driver has a new unacknowledged pending order
  useEffect(() => {
    if (role !== 'driver') {
      if (incomingOrderAlertRef.current) {
        dismissIncomingOrderAlert();
      }
      return;
    }
    if (activeDriver.approvalStatus !== 'approved' || !activeDriver.isOnline) return;
    const myUid = auth.currentUser?.uid;
    const aliasSet = buildPartnerIdAliasSet(activeDriver.id, [myUid, sessionPartner?.id]);
    const aliasIds = Array.from(aliasSet);
    const activeRideNow =
      orders.find(
        (o) =>
          (o.status === 'accepted' || o.status === 'in_transit') &&
          Boolean(o.driverId && aliasSet.has(o.driverId))
      ) ||
      findActiveIncompleteRideOrder(
        getServiceFinanceState().orders,
        'drive',
        aliasIds,
        activeDriver.name
      );
    if (activeRideNow) {
      if (incomingOrderAlertRef.current) {
        dismissIncomingOrderAlert();
      }
      return;
    }
    const driverIso = inferCountryIso({
      countryCode: activeDriver.countryCode || getLockedAccountCountry()?.code || countryCode,
    });
    const driverVeh = normalizeVehicleTypeId(
      extractPartnerVehicleType(activeDriver) ||
        activeDriver.vehicleType ||
        activeDriver.vehicleLabel,
      'pickup1ton'
    );
    const maxDriveKm = getServiceRadiusKm('drive');
    const pendingForDriver = orders.find((o) => {
      if (o.status !== 'pending') return false;
      if (
        declinedOrderIds.includes(o.id) ||
        isOrderAcceptedLocally(o.id) ||
        isOrderAlertSnoozed(o.id) ||
        isOrderPassedLocally(o.id, aliasIds)
      ) {
        return false;
      }
      const ordIso = inferCountryIso({ countryCode: o.regionCode, address: o.pickup });
      if (driverIso && ordIso && !isSameCountry(driverIso, ordIso)) return false;
      const ordRawVeh = o.vehicleType || o.vehicleLabel;
      if (!ordRawVeh || !vehiclesStrictlyMatch(ordRawVeh, driverVeh, 'drive')) return false;
      const withinDriveKm = isOrderWithinKmRange({
        maxRadiusKm: maxDriveKm,
        orderCountryCode: ordIso || driverIso,
        orderAddress: o.pickup,
        orderLat: o.pickupLat,
        orderLng: o.pickupLng,
        orderDistanceKm: o.distanceKm,
        partnerLat: activeDriver.currentLat,
        partnerLng: activeDriver.currentLng,
        partnerCity: activeDriver.city,
      }).allowed;
      if (!withinDriveKm) return false;
      const ordAliases = Array.isArray((o as { partnerAliases?: unknown[] }).partnerAliases)
        ? ((o as { partnerAliases?: unknown[] }).partnerAliases || []).map((a) => String(a || '').trim())
        : [];
      return Boolean(
        (o.driverId && aliasSet.has(o.driverId)) ||
          ordAliases.some((a) => aliasSet.has(a))
      );
    });
    if (!pendingForDriver) {
      if (incomingOrderAlertRef.current) {
        dismissIncomingOrderAlert();
      }
      return;
    }
    const key = `${pendingForDriver.id}:${pendingForDriver.driverId}:${pendingForDriver.matchedRadiusKm ?? 0}`;
    if (!seenAlertKeysRef.current.has(key)) {
      triggerIncomingOrderAlert(pendingForDriver, alertMetaByOrderIdRef.current[pendingForDriver.id]);
    }
  }, [
    role,
    orders,
    activeDriver.id,
    activeDriver.countryCode,
    activeDriver.vehicleType,
    activeDriver.vehicleLabel,
    activeDriver.approvalStatus,
    activeDriver.isOnline,
    countryCode,
    declinedOrderIds,
    dismissIncomingOrderAlert,
    triggerIncomingOrderAlert,
  ]);

  useEffect(() => {
    return () => {
      syncPartnerOrderRingLoop('smartdrive-partner', []);
    };
  }, []);

  const getOrderRemainingSeconds = useCallback(
    (ord: OrderRecord): number => {
      const offerKey = `${ord.id}:${ord.driverId || ''}:${ord.lastDispatchedAt || ord.matchedRadiusKm || ''}`;
      let deadlineMs = driveOfferDeadlinesRef.current.get(offerKey);
      if (!deadlineMs) {
        const now = Date.now();
        const parsedDeadline = ord.acceptDeadlineIso ? Date.parse(ord.acceptDeadlineIso) : NaN;
        const parsedDispatch = ord.lastDispatchedAt ? Date.parse(ord.lastDispatchedAt) : NaN;
        if (Number.isFinite(parsedDeadline)) {
          deadlineMs = parsedDeadline;
        } else if (Number.isFinite(parsedDispatch)) {
          deadlineMs = parsedDispatch + 60_000;
        } else {
          deadlineMs = now + 60_000;
        }
        driveOfferDeadlinesRef.current.set(offerKey, deadlineMs);
      }
      return Math.max(0, Math.min(60, Math.ceil((deadlineMs - driveCountdownTickMs) / 1000)));
    },
    [driveCountdownTickMs]
  );

  // 1-second tick for Smart Drive 60s alert countdown while pending order(s) exist
  useEffect(() => {
    if (role !== 'driver' || activeDriver.approvalStatus !== 'approved' || !activeDriver.isOnline) {
      return;
    }
    const driverIso = inferCountryIso({
      countryCode: activeDriver.countryCode || getLockedAccountCountry()?.code || countryCode,
    });
    const driverVeh = normalizeVehicleTypeId(
      extractPartnerVehicleType(activeDriver) ||
        activeDriver.vehicleType ||
        activeDriver.vehicleLabel,
      'pickup1ton'
    );
    const hasPending =
      Boolean(incomingOrderAlert) ||
      orders.some((o) => {
        if (o.status !== 'pending') return false;
        if (declinedOrderIds.includes(o.id)) return false;
        const ordIso = inferCountryIso({ countryCode: o.regionCode, address: o.pickup });
        if (driverIso && ordIso && !isSameCountry(driverIso, ordIso)) return false;
        const ordRawVeh = o.vehicleType || o.vehicleLabel;
        if (!ordRawVeh || !vehiclesStrictlyMatch(ordRawVeh, driverVeh, 'drive')) return false;
        return !o.driverId || o.driverId === activeDriver.id;
      });
    if (!hasPending) return;
    setDriveCountdownTickMs(Date.now());
    const id = window.setInterval(() => {
      setDriveCountdownTickMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    role,
    activeDriver.id,
    activeDriver.countryCode,
    activeDriver.approvalStatus,
    activeDriver.isOnline,
    activeDriver.vehicleType,
    activeDriver.vehicleLabel,
    countryCode,
    incomingOrderAlert,
    orders,
    declinedOrderIds,
  ]);

  // Auto-forward pending Smart Drive order after 30s if driver has not accepted
  useEffect(() => {
    if (role !== 'driver' || activeDriver.approvalStatus !== 'approved' || !activeDriver.isOnline) {
      return;
    }
    const myUid = auth.currentUser?.uid;
    const aliasIds = [activeDriver.id, myUid].filter(Boolean) as string[];
    const driverIso = inferCountryIso({
      countryCode: activeDriver.countryCode || getLockedAccountCountry()?.code || countryCode,
    });
    const driverVeh = normalizeVehicleTypeId(
      extractPartnerVehicleType(activeDriver) ||
        activeDriver.vehicleType ||
        activeDriver.vehicleLabel,
      'pickup1ton'
    );
    const pendingList = orders.filter((o) => {
      if (o.status !== 'pending') return false;
      if (declinedOrderIds.includes(o.id)) return false;
      const ordIso = inferCountryIso({ countryCode: o.regionCode, address: o.pickup });
      if (driverIso && ordIso && !isSameCountry(driverIso, ordIso)) return false;
      const ordRawVeh = o.vehicleType || o.vehicleLabel;
      if (!ordRawVeh || !vehiclesStrictlyMatch(ordRawVeh, driverVeh, 'drive')) return false;
      return aliasIds.includes(o.driverId);
    });
    if (incomingOrderAlert && incomingOrderAlert.status === 'pending' && !pendingList.some((o) => o.id === incomingOrderAlert.id)) {
      pendingList.push(incomingOrderAlert);
    }
    for (const ord of pendingList) {
      const offerKey = `${ord.id}:${ord.driverId || ''}:${ord.lastDispatchedAt || ord.matchedRadiusKm || ''}`;
      if (driveTimeoutTriggeredKeysRef.current.has(offerKey)) continue;
      if (getOrderRemainingSeconds(ord) <= 0) {
        driveTimeoutTriggeredKeysRef.current.add(offerKey);
        silencePartnerOrderRing(ord.id);
        stopPartnerOrderRingLoop();
        dismissIncomingOrderAlert(ord.id);
        void updateOrder(ord.id, {
          action: 'driver_decline',
          driverId: activeDriver.id,
        }).then((res) => {
          showToast(
            '30s Timeout — Auto-Forwarded',
            res?.reassigned && res.order?.driverName
              ? `Order #${ord.id} automatically sent to ${res.order.driverName}.`
              : `Order #${ord.id} passed to next online driver.`,
            'info'
          );
        });
      }
    }
  }, [
    role,
    activeDriver.id,
    activeDriver.approvalStatus,
    activeDriver.isOnline,
    activeDriver.vehicleType,
    activeDriver.vehicleLabel,
    orders,
    incomingOrderAlert,
    declinedOrderIds,
    driveCountdownTickMs,
    getOrderRemainingSeconds,
    dismissIncomingOrderAlert,
    updateOrder,
    showToast,
  ]);

  const incomingOrderCountdownSec = incomingOrderAlert
    ? getOrderRemainingSeconds(incomingOrderAlert)
    : 30;

  // Apply dynamic Admin branding colors and global RTL/LTR text direction
  useEffect(() => {
    const root = document.documentElement;
    if (masterConfig.primaryColor) {
      root.style.setProperty('--color-navy', masterConfig.primaryColor);
      root.style.setProperty('--color-light-primary', masterConfig.primaryColor);
    }
    if (masterConfig.accentColor) {
      root.style.setProperty('--color-orange', masterConfig.accentColor);
      root.style.setProperty('--color-primary', masterConfig.accentColor);
      root.style.setProperty('--color-light-secondary', masterConfig.accentColor);
    }
  }, [masterConfig.primaryColor, masterConfig.accentColor]);

  useEffect(() => {
    const onLangChange = (e: Event) => {
      const raw = (e as CustomEvent<LanguageCode | { language?: LanguageCode } | undefined>).detail;
      const next = typeof raw === 'string' ? raw : raw?.language;
      if (next && VALID_LANGUAGE_CODES.includes(next)) {
        setLanguageState((prev) => (prev === next ? prev : next));
      }
    };
    const onStorageChange = (e: StorageEvent) => {
      if (
        (e.key === 'app_language' ||
          e.key === 'sc_app_language_v1' ||
          e.key === 'smartdrive_lang' ||
          e.key === 'smartChoiceLanguageCode') &&
        e.newValue &&
        VALID_LANGUAGE_CODES.includes(e.newValue as LanguageCode)
      ) {
        setLanguageState(e.newValue as LanguageCode);
      }
    };
    window.addEventListener('sc-language-change', onLangChange);
    window.addEventListener('storage', onStorageChange);
    return () => {
      window.removeEventListener('sc-language-change', onLangChange);
      window.removeEventListener('storage', onStorageChange);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    document.title = `${(masterConfig.appName || 'SMART DRIVE').toUpperCase()} — ${screen.replace('-', ' ').replace(/\b\w/g, (l) => l.toUpperCase())}`;
  }, [screen, masterConfig.appName]);

  return (
    <SmartDriveContext.Provider
      value={{
        screen,
        navigate,
        goBack,
        role,
        setRole,
        partnerLoggedIn,
        setPartnerLoggedIn,
        logoutPartner,
        countryCode,
        setCountryCode,
        language,
        setLanguage,
        formatAmount,
        currencyCode,
        mapsApiKey,
        firebaseWebConfig,
        quotaExceeded,
        setQuotaExceeded,
        liveGpsCoords,
        gpsStatus,
        requestLiveGps,
        users,
        activeCustomer,
        activeDriver,
        setActiveCustomerId,
        setActiveDriverId,
        refreshBootstrap,
        updateProfile,
        pendingReferralCode,
        clearPendingReferralCode,
        joinWithReferral,
        orders,
        activeOrder,
        setActiveOrderId,
        createOrder,
        updateOrder,
        chats,
        chatThreadId,
        setChatThreadId,
        chatReadMap,
        markChatThreadRead,
        sendChatMessage,
        customerWithdraws,
        driverTransactions,
        submitWithdraw,
        sendMobileAccountMoney,
        markDriverCashDeposited,
        savedCards,
        addSavedCard,
        updateSavedCard,
        setDefaultCard,
        deleteSavedCard,
        companyContact,
        updateCompanyContact,
        commissionPct,
        setCommissionPct,
        setVehicleCommissionPct,
        masterConfig,
        vatPct: masterConfig.vatPct,
        otpGatewayStatus,
        updateMasterConfig,
        masterAdmin,
        setMasterAdmin,
        toggleAdminFaceLock,
        registerAdminFace,
        managers,
        setManagers,
        adminSession,
        setAdminSession,
        createManager,
        updateManager,
        deleteManager,
        adminLastLogin,
        setAdminLastLogin,
        adminModalOpen,
        setAdminModalOpen,
        approveDriver,
        approveUser,
        appNotifications,
        markNotificationRead,
        approveWithdraw,
        refundRequests,
        globalAutoTransactions,
        submitRefundRequest,
        approveRefundRequest,
        rejectRefundRequest,
        releaseGlobalAutoTransaction,
        driverSoundEnabled,
        toggleDriverSound,
        incomingOrderAlert,
        incomingOrderCountdownSec,
        getOrderRemainingSeconds,
        incomingAlertMeta,
        orderSoundMuted,
        browserNotifPermission,
        requestBrowserNotifications,
        triggerIncomingOrderAlert,
        dismissIncomingOrderAlert,
        stopOrderRingSound,
        toasts,
        showToast,
        dismissToast,
        pdfOrder,
        openPdfModal: (order) => setPdfOrder(order),
        closePdfModal: () => setPdfOrder(null),
      }}
    >
      {children}
    </SmartDriveContext.Provider>
  );
};

export function useSmartDrive(): SmartDriveContextValue {
  const ctx = useContext(SmartDriveContext);
  if (!ctx) throw new Error('useSmartDrive must be used inside SmartDriveProvider');
  return ctx;
}
