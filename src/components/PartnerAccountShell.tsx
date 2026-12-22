import { useEffect, useMemo, useRef, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations } from '../utils/appTranslations';
import { findCountryByCode } from '../data/countriesData';
import { getCitiesForCountry } from '../data/countryCityAreasData';
import {
  buildPartnerAutoVerifyDocs,
  clearAuthSession,
  fetchServerNotificationsForAccount,
  getPartnerAccounts,
  getPartnerApprovalSnapshot,
  getPartnerExpiredDocuments,
  getPartnerNotifications,
  PartnerPayoutMethodType,
  type PartnerRegistrationProfile,
  runAutoVerifyDocumentsOnServer,
  updateActivePartnerPhoto,
  updatePartnerPaymentSettings,
  updatePartnerProfileAndDocs,
  updatePartnerShopProfile,
  type UploadedMediaAsset,
  type AuthSession,
} from '../utils/authStorage';
import { analyzeImageFileQuality } from '../utils/documentSharpness';
import {
  buildPartnerStoragePath,
  uploadPartnerDocumentPhotoToFirebase,
  writePartnerDocumentRecordToFirestore,
} from '../utils/partnerDocumentsFirebase';
import {
  PARTNER_PHOTO_MAX_BYTES,
  PARTNER_PHOTO_MAX_DIM,
  compressPartnerPhoto,
} from '../utils/fastImageCompress';
import {
  isBankYesNoEnabledForService,
  useAdminReferralAmounts,
  useAutoVerifyDocuments,
  useBalanceVisibilityControl,
  useCompanyBankAccounts,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import {
  getNotificationModeForService,
  notifyPartnerServiceCompleted,
  playIncomingAlertForService,
  playIphoneBellSound,
  playSpaFiveMinWarningChime,
  setupNotificationAudioUnlock,
  silencePartnerOrderRing,
  startSpaAlarmRingLoop,
  stopPartnerOrderRingLoop,
  stopSpaAlarmRingLoop,
  syncPartnerOrderRingLoop,
  triggerPartnerPushNotification,
} from '../utils/notificationSound';
import { safeVibrate } from '../utils/safeVibrate';
import {
  addOrToggleSpaSlot,
  addPartnerCatalogItem,
  deletePartnerCatalogItem,
  deletePartnerSpaStaff,
  getPartnerKey,
  getSpaStaffForPartner,
  isPartnerOnline,
  type PartnerCatalogItem,
  type PartnerSpaStaffMember,
  setPartnerNotificationsEnabled,
  setPartnerOnlineStatus,
  togglePartnerCatalogAvailability,
  togglePartnerSpaStaffAvailability,
  updatePartnerCatalogItem,
  upsertPartnerSpaStaff,
  usePartnerPortal,
} from '../utils/partnerPortalStore';
import {
  buildPartnerIdAliasSet,
  doesPendingOrderMatchPartner,
  ensurePartnerLiveQueueListeners,
  findLatestUnalertedPendingOrder,
  getPartnerCoordinatesForKmCheck,
  hydrateServiceOrdersFromServer,
  isOrderAcceptedLocally,
  isOrderAlertFresh,
  isOrderAlertSnoozed,
  isOrderPassedLocally,
  isPendingOrderExpired,
  isPlaceholderOrOpenPartnerId,
  markPartnerOrderAlerted,
  snoozeOrderAlertFor60s,
  subscribeIncomingServiceOrders,
  syncPartnerAccountToServer,
  upsertPartnerDirectoryToFirestore,
  useFirestoreLiveStatus,
} from '../utils/realtimeOrderSync';
import { SPA_CUSTOMER_DEFAULT_PHOTO, SPA_SPECIALISTS } from '../data/spaData';
import { auth } from '../firebase';
import { AppUpdateNotificationCard } from './PWAStatusBar';
import { syncPartnerScreenWakeLock } from '../utils/webPushClient';
import {
  acceptFinanceOrder,
  acceptFinanceOrderTransaction,
  advanceFinanceOrderFlow,
  ALL_SERVICE_IDS,
  AppServiceId,
  assignSpaOrderTherapist,
  BOOKINGS_SYNCED_EVENT,
  cancelFinanceOrder,
  CollectedPaymentType,
  completeFinanceOrderWithPayment,
  completeSpaTimedService,
  declineAndReassignServiceOrder,
  findActiveIncompleteRideOrder,
  getCountryPaymentLabels,
  getCustomerBookingStatusInfo,
  getLiveTrackingStepLabel,
  getLiveTrackingStepsForService,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  getOrderServiceDisplayLabel,
  getPartnerAverageRating,
  getPartnerPeriodEarnings,
  getPartnerWalletSummary,
  getServiceRule,
  isCashPaymentMethod,
  isHomeServiceId,
  isOrderPaymentReceived,
  isSingleOrderRideServiceKey,
  markSpaServiceTimeCompleted,
  payPartnerUdhaar,
  recordServiceOrderToFinanceLedger,
  ServiceFinanceOrderRecord,
  setOrderLiveTrackingStage,
  SINGLE_ACTIVE_ORDER_LOCK_ERROR,
  SPA_LIVE_TRACKING_STEPS,
  startSpaTimedService,
  submitPartnerWithdrawal,
  UNIFIED_LIVE_TRACKING_STEPS,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import {
  dispatchOrderToNearestDeliveryBoy,
  useDeliveryBoyStore,
} from '../utils/deliveryBoyStore';
import {
  getTaxiRides,
  requestTaxiReferralWithdrawal,
  TaxiRideRecord,
  TaxiRideStatus,
  updateTaxiRideStatusAdmin,
  useTaxiRidesStore,
  useTaxiReferralUser,
} from '../utils/taxiAdminStore';
import {
  extractPartnerVehicleType,
  getShowingOrdersForCountryBanner,
  homeServiceSkillsMatch,
  isOrderWithinKmRange,
  isSameCountry,
  normalizePartnerServiceKey,
  vehiclesStrictlyMatch,
} from '../utils/countryMatching';
import { getServiceRadiusKm } from '../utils/zoneControlStore';
import type { ServiceBillData } from '../utils/pdfGenerator';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';
import { CompanyWhatsAppBadge } from './CompanyWhatsAppBadge';
import {
  BookingDecisionBadge,
  type BookingStatusFilter,
  BookingStatusFilterBar,
} from './CustomerBookingsStatusSection';
import { LiveOrderTrackingBar } from './LiveOrderTrackingBar';
import { useOrderChatUnreadCounts } from '../utils/orderGroupChatStore';
import { OrderGroupChatView } from './OrderGroupChatView';
import { PartnerBankYesNoSection } from './PartnerBankYesNoSection';
import {
  PartnerPaymentCollectionModal,
  type PaymentCollectionModalOrder,
} from './PartnerPaymentCollectionModal';
import { PartnerPortalModal, type PortalServiceId } from './PartnerPortalModal';
import { PartnerSettlement48hWarning } from './PartnerSettlement48hWarning';
import { PartnerWhatsAppAlertCard } from './PartnerWhatsAppAlertCard';
import { ReferralQrScannerPanel } from './ReferralQrScannerPanel';
import { PartnerIdAccountCard } from './PartnerIdAccountCard';
import { resolvePartnerIdAccountInfo } from '../utils/partnerIdAccount';
import {
  computeSinglePartner48hDueSummary,
  useSettlement48hState,
} from '../utils/partnerSettlement48h';
import { usePaymentProofs } from '../utils/paymentProofStore';
import {
  LocationPinCard,
  resolveEntityCoords,
  useGoogleMapsClientConfig,
} from './GoogleMapsWidgets';
import { ResilientImage } from './ResilientImage';
import type {
  BookingItem as HomeBookingItem,
  BookingStatus as HomeBookingStatus,
  ChatMessage as HomeChatMessage,
  ChatThread as HomeChatThread,
  UserProfile as HomeUserProfile,
} from './homeservice/types';

export type PartnerTabId =
  | 'grab-order'
  | 'order-list'
  | 'bonus'
  | 'messages'
  | 'profile';

export const PARTNER_NAV_TABS: Array<{
  id: PartnerTabId;
  label: string;
  icon: string;
}> = [
  { id: 'grab-order', label: 'Grab Order', icon: 'bolt' },
  { id: 'order-list', label: 'Order List', icon: 'receipt_long' },
  { id: 'bonus', label: 'Bonus', icon: 'workspace_premium' },
  { id: 'messages', label: 'Messages', icon: 'chat' },
  { id: 'profile', label: 'Profile', icon: 'person' },
];

const SPA_MASSAGE_PRESETS: Array<{
  name: string;
  duration: string;
  price: number;
  category: string;
}> = [
  { name: 'Swedish Massage', duration: '60 mins', price: 280, category: 'Massage & Relaxation' },
  { name: 'Deep Tissue Massage', duration: '60 mins', price: 320, category: 'Massage & Relaxation' },
  { name: 'Head Massage', duration: '30 mins', price: 140, category: 'Massage & Relaxation' },
  { name: 'Back & Shoulder Massage', duration: '45 mins', price: 195, category: 'Massage & Relaxation' },
  { name: 'Foot Massage', duration: '45 mins', price: 175, category: 'Massage & Relaxation' },
  { name: 'Thai Massage', duration: '60 mins', price: 310, category: 'Massage & Relaxation' },
  { name: 'Hot Stone Massage', duration: '75 mins', price: 360, category: 'Massage & Relaxation' },
  { name: 'Aromatherapy Massage', duration: '60 mins', price: 295, category: 'Massage & Relaxation' },
  { name: 'Sports Massage', duration: '60 mins', price: 340, category: 'Massage & Relaxation' },
  { name: 'Moroccan Massage', duration: '75 mins', price: 420, category: 'Massage & Relaxation' },
];

function formatElapsedHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

interface PartnerBonusClaimRecord {
  id: string;
  tierId: string;
  title: string;
  amount: number;
  claimedAt: string;
}

interface PartnerSavedPayoutAccount {
  id: string;
  type: 'Bank Account' | 'Mobile Pay';
  bankName: string;
  holderName: string;
  accountNumber: string;
  mobileNumber: string;
  isDefault: boolean;
  createdAt: string;
}

const BONUS_CLAIMS_STORAGE_KEY = 'sc_partner_bonus_claims_v1';
const SAVED_PAYOUT_ACCOUNTS_KEY = 'sc_partner_saved_payout_accounts_v1';
const SPA_CUSTOM_CATEGORIES_KEY = 'sc_spa_custom_categories_v1';

const SPA_DEFAULT_CATEGORIES = [
  'Massage & Relaxation',
  'Hair & Beard Grooming',
  'Facial & Skincare',
  'At-Home Salon Visits',
] as const;

function readSpaCustomCategories(): string[] {
  try {
    const raw = window.localStorage.getItem(SPA_CUSTOM_CATEGORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

function saveSpaCustomCategory(name: string): string[] {
  const clean = name.trim();
  const current = readSpaCustomCategories();
  if (!clean) return current;
  const exists = current.some((c) => c.toLowerCase() === clean.toLowerCase()) ||
    SPA_DEFAULT_CATEGORIES.some((c) => c.toLowerCase() === clean.toLowerCase());
  const next = exists ? current : [...current, clean];
  try {
    window.localStorage.setItem(SPA_CUSTOM_CATEGORIES_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('sc-spa-categories-updated'));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

const UAE_AND_COMMON_BANKS = [
  'Emirates NBD',
  'ADCB',
  'FAB',
  'Mashreq Bank',
  'Dubai Islamic Bank',
  'RAKBANK',
  'Meezan Bank',
  'HBL',
  'Other Bank',
];

const MOBILE_PAY_PROVIDERS = [
  'e& money',
  'PayBy',
  'Apple Pay',
  'Botim Pay',
  'JazzCash',
  'Easypaisa',
  'Other Mobile Pay',
];

function maskPayoutAccountNumber(value: string): string {
  const clean = value.replace(/\s+/g, '');
  if (!clean) return 'No account #';
  if (clean.length <= 4) return `**** ${clean}`;
  return `**** ${clean.slice(-4)}`;
}

function readSavedPayoutAccounts(scopeKey: string): PartnerSavedPayoutAccount[] {
  try {
    const raw = window.localStorage.getItem(SAVED_PAYOUT_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, PartnerSavedPayoutAccount[]>;
    return Array.isArray(parsed[scopeKey]) ? parsed[scopeKey] : [];
  } catch {
    return [];
  }
}

function writeSavedPayoutAccounts(
  scopeKey: string,
  list: PartnerSavedPayoutAccount[]
): PartnerSavedPayoutAccount[] {
  try {
    const raw = window.localStorage.getItem(SAVED_PAYOUT_ACCOUNTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, PartnerSavedPayoutAccount[]>) : {};
    parsed[scopeKey] = list;
    window.localStorage.setItem(SAVED_PAYOUT_ACCOUNTS_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
  return list;
}

const SERVICE_META: Record<
  Exclude<PortalServiceId, 'drive'>,
  {
    shortName: string;
    subtitle: string;
    partnerRole: string;
    accentBg: string;
    accentText: string;
    icon: string;
  }
> = {
  spa: {
    shortName: 'SPA Center + Home',
    subtitle: 'Therapist & Salon Dispatch',
    partnerRole: 'SPA Partner',
    accentBg: 'bg-amber-500',
    accentText: 'text-amber-500',
    icon: 'spa',
  },
  mart: {
    shortName: 'Smart Choice Mart',
    subtitle: '30-Min Grocery Partner Hub',
    partnerRole: 'Mart Store Partner',
    accentBg: 'bg-[#FF6B35]',
    accentText: 'text-[#FF6B35]',
    icon: 'shopping_bag',
  },
  eats: {
    shortName: 'Smart Choice Eats',
    subtitle: 'Kitchen & Food Dispatch',
    partnerRole: 'Restaurant Partner',
    accentBg: 'bg-orange-500',
    accentText: 'text-orange-500',
    icon: 'restaurant',
  },
  marketplace: {
    shortName: 'Marketplace',
    subtitle: 'Electronics & Verified Store Hub',
    partnerRole: 'Marketplace Seller',
    accentBg: 'bg-emerald-600',
    accentText: 'text-emerald-600',
    icon: 'storefront',
  },
  homeservices: {
    shortName: 'Home Service',
    subtitle: 'Technician & Field Dispatch',
    partnerRole: 'Home Pro Partner',
    accentBg: 'bg-sky-600',
    accentText: 'text-sky-600',
    icon: 'home_repair_service',
  },
  taxi: {
    shortName: 'Taxi Service',
    subtitle: 'Captain Ride Dispatch',
    partnerRole: 'Taxi Captain',
    accentBg: 'bg-amber-500',
    accentText: 'text-amber-600',
    icon: 'local_taxi',
  },
};

const BONUS_MILESTONES = [
  { id: 'tier-1', targetOrders: 3, rewardAed: 25, title: 'Starter Sprint (3 Orders)' },
  { id: 'tier-2', targetOrders: 10, rewardAed: 90, title: 'Pro Hustle (10 Orders)' },
  { id: 'tier-3', targetOrders: 25, rewardAed: 240, title: 'Elite Partner (25 Orders)' },
];

function readBonusClaims(scopeKey: string): PartnerBonusClaimRecord[] {
  try {
    const raw = window.localStorage.getItem(BONUS_CLAIMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, PartnerBonusClaimRecord[]>;
    return Array.isArray(parsed[scopeKey]) ? parsed[scopeKey] : [];
  } catch {
    return [];
  }
}

function saveBonusClaim(scopeKey: string, entry: PartnerBonusClaimRecord): PartnerBonusClaimRecord[] {
  try {
    const raw = window.localStorage.getItem(BONUS_CLAIMS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, PartnerBonusClaimRecord[]>) : {};
    const current = Array.isArray(parsed[scopeKey]) ? parsed[scopeKey] : [];
    const next = [entry, ...current];
    parsed[scopeKey] = next;
    window.localStorage.setItem(BONUS_CLAIMS_STORAGE_KEY, JSON.stringify(parsed));
    return next;
  } catch {
    return [entry];
  }
}

export interface PartnerAccountShellProps {
  serviceId: Exclude<PortalServiceId, 'drive'> | string;
  serviceTitle?: string;
  session: AuthSession;
  onBack: () => void;
  onOrderConfirmed: (msg: string) => void;
  theme?: 'light' | 'dark';
  activeTabOverride?: PartnerTabId;
  onTabChangeOverride?: (tab: PartnerTabId) => void;
  hideBottomNav?: boolean;
  // Home Services optional real-time bindings
  homeBookings?: HomeBookingItem[];
  homePartnersFallback?: Array<{
    id: string;
    name: string;
    countryCode?: string;
    availability?: string;
  }>;
  onUpdateHomeBookingStatus?: (
    bookingId: string,
    status: HomeBookingStatus,
    otpCode?: string
  ) => void | boolean;
  onPartnerRejectHomeBooking?: (
    bookingId: string,
    meta?: {
      reason?: 'timeout' | 'decline';
      reassigned?: boolean;
      nextPartnerId?: string;
      nextPartnerName?: string;
      rejectedPartnerIds?: string[];
      acceptDeadlineIso?: string;
    }
  ) => void;
  homeChatThreads?: HomeChatThread[];
  onSendHomeChatMessage?: (
    threadId: string,
    msg: Omit<HomeChatMessage, 'id' | 'timestamp'>
  ) => void;
  homeUserProfile?: HomeUserProfile;
  onToggleHomeOnline?: () => void;
  onOpenHomeAdmin?: () => void;
}

export function PartnerAccountShell({
  serviceId,
  serviceTitle,
  session,
  onBack,
  onOrderConfirmed,
  theme = 'light',
  activeTabOverride,
  onTabChangeOverride,
  hideBottomNav = false,
  homeBookings,
  homePartnersFallback,
  onUpdateHomeBookingStatus,
  onPartnerRejectHomeBooking,
  homeChatThreads,
  onSendHomeChatMessage,
  homeUserProfile,
  onToggleHomeOnline,
}: PartnerAccountShellProps) {
  const userMutedNotifRef = useRef(false);
  const {
    selectedCountry,
    setGlobalCountry,
    lockedMessage,
    notifyLockedCountry,
    formatPrice,
  } = useGlobalCurrency();
  const { partnerAmount } = useAdminReferralAmounts();
  const finance = useServiceFinance();
  const deliveryStore = useDeliveryBoyStore();
  void homeChatThreads;
  void onSendHomeChatMessage;
  const portal = usePartnerPortal();
  const taxiRides = useTaxiRidesStore();
  const { panel: adminPanel } = useSuperAdminPanel();
  const settlement48hState = useSettlement48hState();
  const paymentProofs = usePaymentProofs();
  const autoVerifyDocsEnabled = useAutoVerifyDocuments();
  const { t: at } = useAppTranslations();
  const mapsConfig = useGoogleMapsClientConfig();
  const showBankYesNoToggle = isBankYesNoEnabledForService(adminPanel, serviceId);

  const financeServiceId: AppServiceId =
    serviceId === 'taxi'
      ? 'drive'
      : ALL_SERVICE_IDS.includes(serviceId as AppServiceId)
        ? (serviceId as AppServiceId)
        : 'eats';
  const serviceRule = getServiceRule(financeServiceId);
  const meta =
    SERVICE_META[serviceId as Exclude<PortalServiceId, 'drive'>] ?? {
      shortName: serviceTitle || 'Service Partner',
      subtitle: 'Partner Order Dispatch',
      partnerRole: `${serviceTitle || 'Service'} Partner`,
      accentBg: 'bg-sky-600',
      accentText: 'text-sky-600',
      icon: 'work',
    };
  const isDark = theme === 'dark';

  const [internalTab, setInternalTab] = useState<PartnerTabId>('grab-order');
  const activeTab = activeTabOverride ?? internalTab;
  const setActiveTab = (tab: PartnerTabId) => {
    setInternalTab(tab);
    onTabChangeOverride?.(tab);
  };

  const partnerSession =
    session.activeRole === 'partner'
      ? session.partnersByService[serviceId]
      : undefined;

  const [accountTick, setAccountTick] = useState(0);
  useEffect(() => {
    const syncAcc = () => setAccountTick((t) => t + 1);
    window.addEventListener('sc-partner-account-updated', syncAcc);
    window.addEventListener('storage', syncAcc);
    return () => {
      window.removeEventListener('sc-partner-account-updated', syncAcc);
      window.removeEventListener('storage', syncAcc);
    };
  }, []);

  const partnerAccounts = useMemo(() => getPartnerAccounts(), [accountTick]);
  const matchedAccount = useMemo(
    () =>
      partnerSession?.id
        ? partnerAccounts.find(
            (a) =>
              a.id === partnerSession.id ||
              a.partnerUid === partnerSession.id ||
              a.aliases?.includes(partnerSession.id)
          ) ?? null
        : session.activeRole !== 'partner'
          ? partnerAccounts.find((a) => a.serviceId === serviceId) ?? null
          : null,
    [partnerAccounts, partnerSession?.id, session.activeRole, serviceId]
  );

  const effectivePartnerId =
    partnerSession?.id || matchedAccount?.id || `partner-${serviceId}`;
  const effectivePartnerAliases = useMemo(
    () =>
      Array.from(
        buildPartnerIdAliasSet(effectivePartnerId, [
          auth.currentUser?.uid,
          matchedAccount?.id,
          matchedAccount?.partnerUid,
          ...(matchedAccount?.aliases || []),
        ])
      ),
    [effectivePartnerId, matchedAccount]
  );
  const mySpaStaff = useMemo(
    () => getSpaStaffForPartner(portal.spaStaff, effectivePartnerId, effectivePartnerAliases),
    [portal.spaStaff, effectivePartnerId, effectivePartnerAliases]
  );
  const effectivePartnerName =
    matchedAccount?.registrationProfile?.businessName ||
    partnerSession?.name ||
    matchedAccount?.name ||
    homeUserProfile?.fullName ||
    meta.partnerRole;
  const effectivePartnerMobile =
    partnerSession?.mobile || matchedAccount?.mobile || homeUserProfile?.phone || '';
  const partnerCountryCode = (
    partnerSession?.countryCode ||
    matchedAccount?.countryCode ||
    selectedCountry.code ||
    'AE'
  ).toUpperCase();
  const resolvedPartnerCountry = useMemo(
    () => findCountryByCode(partnerCountryCode) ?? selectedCountry,
    [partnerCountryCode, selectedCountry]
  );
  const countryPay = getCountryPaymentLabels(partnerCountryCode);

  useEffect(() => {
    const explicitCode = (
      partnerSession?.countryCode ||
      matchedAccount?.countryCode ||
      ''
    )
      .trim()
      .toUpperCase();
    if (!explicitCode) return;
    const explicitCountry = findCountryByCode(explicitCode);
    if (explicitCountry && explicitCountry.code !== selectedCountry.code) {
      setGlobalCountry(explicitCountry, { fromAuth: true });
    }
  }, [partnerSession?.countryCode, matchedAccount?.countryCode, selectedCountry.code, setGlobalCountry]);

  const earlyApprovalSnap = matchedAccount ? getPartnerApprovalSnapshot(matchedAccount.id) : null;
  const isPartnerApprovalBlocked = Boolean(earlyApprovalSnap && earlyApprovalSnap.status !== 'approved');
  const early48hRestricted = useMemo(
    () =>
      computeSinglePartner48hDueSummary({
        partnerId: effectivePartnerId,
        serviceId,
        partnerName: effectivePartnerName,
        mobile: effectivePartnerMobile,
        countryCode: partnerCountryCode,
        currencyCode: resolvedPartnerCountry.currency,
        approvalStatus: earlyApprovalSnap?.status || matchedAccount?.approvalStatus || 'approved',
        rejectReason: earlyApprovalSnap?.rejectReason || matchedAccount?.rejectReason,
        finance,
        taxiRides,
        deliveryStore,
        settlementState: settlement48hState,
        paymentProofs,
      }).isRestricted,
    [
      effectivePartnerId,
      serviceId,
      effectivePartnerName,
      effectivePartnerMobile,
      partnerCountryCode,
      resolvedPartnerCountry.currency,
      earlyApprovalSnap?.status,
      earlyApprovalSnap?.rejectReason,
      matchedAccount?.approvalStatus,
      matchedAccount?.rejectReason,
      finance,
      taxiRides,
      deliveryStore,
      settlement48hState,
      paymentProofs,
    ]
  );

  const portalOnline = isPartnerOnline(portal, financeServiceId, effectivePartnerId);
  const isOnline =
    !isPartnerApprovalBlocked &&
    !early48hRestricted &&
    (serviceId === 'homeservices' && homeUserProfile
      ? homeUserProfile.availability === 'Online'
      : portalOnline);

  const [statusFilter, setStatusFilter] = useState<BookingStatusFilter>('all');
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [incomingToast, setIncomingToast] = useState<ServiceFinanceOrderRecord | null>(null);
  const [newOrderPopupDismissedId, setNewOrderPopupDismissedId] = useState<string | null>(null);
  const [grabbingOrderId, setGrabbingOrderId] = useState<string | null>(null);
  const [grabErrorMessage, setGrabErrorMessage] = useState<string | null>(null);
  const [countdownTickMs, setCountdownTickMs] = useState<number>(() => Date.now());
  const grabbingOrderRef = useRef<string | null>(null);
  const showConfirmFeedback = (msg: string, isError = false) => {
    onOrderConfirmed(msg);
    if (isError) {
      setGrabErrorMessage(msg);
    }
  };
  useEffect(() => {
    if (!grabErrorMessage) return;
    const t = window.setTimeout(() => setGrabErrorMessage(null), 5000);
    return () => window.clearTimeout(t);
  }, [grabErrorMessage]);
  const liveFirestoreStatus = useFirestoreLiveStatus(
    isOnline && !isPartnerApprovalBlocked && !early48hRestricted
  );
  const [isPortalModalOpen, setIsPortalModalOpen] = useState(false);
  const [paymentModalState, setPaymentModalState] = useState<{
    ord: ServiceFinanceOrderRecord;
    isSpaTimed?: boolean;
    elapsedSec?: number;
  } | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);

  // Bonus & Wallet states
  const bonusScopeKey = `${serviceId}::${effectivePartnerId}`;
  const [bonusClaims, setBonusClaims] = useState<PartnerBonusClaimRecord[]>(() =>
    readBonusClaims(bonusScopeKey)
  );
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<'Bank' | 'Mobile Pay'>('Bank');
  const [withdrawProvider, setWithdrawProvider] = useState(countryPay.primaryBank);
  const [withdrawAccountDetail, setWithdrawAccountDetail] = useState('');

  // Company Bank Accounts & Partner Saved Withdraw Accounts (All Partner Services)
  const companyBankAccounts = useCompanyBankAccounts(partnerCountryCode);
  const [copiedBankAccountId, setCopiedBankAccountId] = useState<string | null>(null);
  const [savedPayoutAccounts, setSavedPayoutAccounts] = useState<PartnerSavedPayoutAccount[]>(() =>
    readSavedPayoutAccounts(bonusScopeKey)
  );
  const [selectedSavedAccountId, setSelectedSavedAccountId] = useState<string>('');
  const [showPayoutAccountForm, setShowPayoutAccountForm] = useState(false);
  const [editingPayoutAccountId, setEditingPayoutAccountId] = useState<string | null>(null);
  const [payoutFormType, setPayoutFormType] = useState<'Bank Account' | 'Mobile Pay'>('Bank Account');
  const [payoutFormBankPreset, setPayoutFormBankPreset] = useState<string>(
    countryPay.primaryBank || 'Emirates NBD'
  );
  const [payoutFormCustomBank, setPayoutFormCustomBank] = useState('');
  const [payoutFormHolder, setPayoutFormHolder] = useState(effectivePartnerName);
  const [payoutFormIban, setPayoutFormIban] = useState('');
  const [payoutFormMobile, setPayoutFormMobile] = useState(effectivePartnerMobile);

  // Hydrate or seed saved withdraw accounts per partner scope
  useEffect(() => {
    const existing = readSavedPayoutAccounts(bonusScopeKey);
    const rp = matchedAccount?.registrationProfile;
    const remoteSaved = Array.isArray(rp?.savedPayoutAccounts) ? rp.savedPayoutAccounts : [];
    if (existing.length > 0 || remoteSaved.length > 0) {
      const mergedList =
        existing.length >= remoteSaved.length ? existing : remoteSaved;
      writeSavedPayoutAccounts(bonusScopeKey, mergedList);
      setSavedPayoutAccounts(mergedList);
      const def = mergedList.find((a) => a.isDefault) || mergedList[0];
      setSelectedSavedAccountId(def?.id || '');
      return;
    }

    const seeded: PartnerSavedPayoutAccount[] = [];
    const seedBankAccNum = rp?.bankDetails?.iban || rp?.bankDetails?.accountNumber || '';
    if (rp?.hasBankAccount !== false && seedBankAccNum) {
      seeded.push({
        id: `pa-bank-${Date.now().toString().slice(-5)}`,
        type: 'Bank Account',
        bankName: rp?.bankDetails?.bankName || countryPay.primaryBank || 'Emirates NBD',
        holderName: rp?.bankDetails?.accountHolderName || effectivePartnerName,
        accountNumber: seedBankAccNum,
        mobileNumber: rp?.mobilePaymentNumber || effectivePartnerMobile,
        isDefault: rp?.defaultPayoutMethod !== 'mobile',
        createdAt: new Date().toLocaleDateString(),
      });
    }
    if (rp?.mobilePaymentNumber) {
      seeded.push({
        id: `pa-mob-${Date.now().toString().slice(-5)}`,
        type: 'Mobile Pay',
        bankName: rp.mobilePaymentMethod || countryPay.primaryMobile || 'e& money',
        holderName: rp?.bankDetails?.accountHolderName || effectivePartnerName,
        accountNumber: '',
        mobileNumber: rp.mobilePaymentNumber,
        isDefault: seeded.length === 0 || rp?.defaultPayoutMethod === 'mobile',
        createdAt: new Date().toLocaleDateString(),
      });
    }
    if (seeded.length > 0) {
      writeSavedPayoutAccounts(bonusScopeKey, seeded);
      setSavedPayoutAccounts(seeded);
      const def = seeded.find((a) => a.isDefault) || seeded[0];
      setSelectedSavedAccountId(def?.id || '');
    } else {
      setSavedPayoutAccounts([]);
      setSelectedSavedAccountId('');
    }
  }, [
    bonusScopeKey,
    matchedAccount,
    countryPay.primaryBank,
    countryPay.primaryMobile,
    effectivePartnerName,
    effectivePartnerMobile,
  ]);

  useEffect(() => {
    if (savedPayoutAccounts.length === 0) {
      if (selectedSavedAccountId) setSelectedSavedAccountId('');
      return;
    }
    if (!savedPayoutAccounts.some((a) => a.id === selectedSavedAccountId)) {
      const def = savedPayoutAccounts.find((a) => a.isDefault) || savedPayoutAccounts[0];
      if (def) setSelectedSavedAccountId(def.id);
    }
  }, [savedPayoutAccounts, selectedSavedAccountId]);

  useEffect(() => {
    setWithdrawProvider(
      withdrawMethod === 'Bank' ? countryPay.primaryBank : countryPay.primaryMobile
    );
  }, [withdrawMethod, countryPay.primaryBank, countryPay.primaryMobile]);

  // Taxi Referral User (only active when serviceId === 'taxi')
  const { profile: taxiRefProfile, withdrawals: taxiRefWithdrawals } = useTaxiReferralUser({
    userId: effectivePartnerId,
    userName: effectivePartnerName,
    userPhone: effectivePartnerMobile,
  });
  const [taxiRefWithdrawAmt, setTaxiRefWithdrawAmt] = useState('50');
  const [taxiRefWithdrawDetail, setTaxiRefWithdrawDetail] = useState('');
  const [partnerChatOrderId, setPartnerChatOrderId] = useState<string | null>(null);

  // Catalog / Slots / Bank / Photo settings inside Profile
  const [partnerAvatarPreview, setPartnerAvatarPreview] = useState<string>('');
  const partnerAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const servicePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const catalogFormRef = useRef<HTMLFormElement | null>(null);

  // Optional Self-Delivery & Food Safety Documents (Eats & Mart only)
  const deliveryDocsStorageKey = `sc_partner_delivery_docs_${serviceId}_${effectivePartnerId}`;
  const [localDeliveryDocs, setLocalDeliveryDocs] = useState<{
    riderLicense?: UploadedMediaAsset;
    bikePapers?: UploadedMediaAsset;
    foodSafety?: UploadedMediaAsset;
  }>(() => {
    try {
      const raw = window.localStorage.getItem(`sc_partner_delivery_docs_${serviceId}_${effectivePartnerId}`);
      if (raw) {
        return JSON.parse(raw) as {
          riderLicense?: UploadedMediaAsset;
          bikePapers?: UploadedMediaAsset;
          foodSafety?: UploadedMediaAsset;
        };
      }
    } catch {
      // ignore storage read error
    }
    return {};
  });
  const [deliveryDocUploadState, setDeliveryDocUploadState] = useState<
    Record<
      'riderLicense' | 'bikePapers' | 'foodSafety',
      { uploading: boolean; percent: number; sizeNotice?: string; error?: string }
    >
  >({
    riderLicense: { uploading: false, percent: 0 },
    bikePapers: { uploading: false, percent: 0 },
    foodSafety: { uploading: false, percent: 0 },
  });
  const riderLicenseFileInputRef = useRef<HTMLInputElement | null>(null);
  const riderLicenseCameraInputRef = useRef<HTMLInputElement | null>(null);
  const bikePapersFileInputRef = useRef<HTMLInputElement | null>(null);
  const bikePapersCameraInputRef = useRef<HTMLInputElement | null>(null);
  const foodSafetyFileInputRef = useRef<HTMLInputElement | null>(null);
  const foodSafetyCameraInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedSavedShopName =
    matchedAccount?.registrationProfile?.businessName ||
    matchedAccount?.registrationProfile?.eatsDetails?.restaurantName ||
    matchedAccount?.registrationProfile?.martDetails?.storeName ||
    matchedAccount?.registrationProfile?.spaDetails?.spaName ||
    matchedAccount?.registrationProfile?.marketplaceDetails?.shopName ||
    matchedAccount?.name ||
    partnerSession?.name ||
    homeUserProfile?.fullName ||
    '';
  const resolvedSavedShopAddr =
    matchedAccount?.registrationProfile?.fullAddress ||
    matchedAccount?.registrationProfile?.shopAddress ||
    matchedAccount?.registrationProfile?.eatsDetails?.address ||
    matchedAccount?.registrationProfile?.martDetails?.address ||
    matchedAccount?.registrationProfile?.spaDetails?.address ||
    matchedAccount?.registrationProfile?.marketplaceDetails?.shopAddress ||
    '';

  const partnerCountryCities = useMemo(
    () => getCitiesForCountry(resolvedPartnerCountry.code, resolvedPartnerCountry.name),
    [resolvedPartnerCountry.code, resolvedPartnerCountry.name]
  );
  const resolvedSavedShopCity = useMemo(() => {
    const candidate = (
      matchedAccount?.registrationProfile?.city ||
      matchedAccount?.partnerCity ||
      ''
    ).trim();
    if (!candidate) return '';
    const matched = partnerCountryCities.find(
      (c) => c.name.toLowerCase() === candidate.toLowerCase()
    );
    return matched ? matched.name : candidate;
  }, [matchedAccount?.registrationProfile?.city, matchedAccount?.partnerCity, partnerCountryCities]);

  const [shopNameInput, setShopNameInput] = useState(resolvedSavedShopName);
  const [shopAddressInput, setShopAddressInput] = useState(resolvedSavedShopAddr);
  const [shopCityInput, setShopCityInput] = useState(resolvedSavedShopCity);
  const [shopOpenTime, setShopOpenTime] = useState(
    matchedAccount?.registrationProfile?.workingHours?.openTime || '09:00 AM'
  );
  const [shopCloseTime, setShopCloseTime] = useState(
    matchedAccount?.registrationProfile?.workingHours?.closeTime || '10:00 PM'
  );
  const withdrawFormSectionRef = useRef<HTMLFormElement | null>(null);
  const shopFormDirtyRef = useRef(false);
  const lastShopSyncPartnerIdRef = useRef<string>(effectivePartnerId);

  useEffect(() => {
    if (!shopFormDirtyRef.current) {
      setShopCityInput(resolvedSavedShopCity);
    }
  }, [resolvedSavedShopCity]);

  const [editingCatalogId, setEditingCatalogId] = useState<string | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [partnerHomeSearch, setPartnerHomeSearch] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('45');
  const [newItemDiscountPct, setNewItemDiscountPct] = useState('0');
  const [newItemStock, setNewItemStock] = useState('25');
  const [newItemVegType, setNewItemVegType] = useState<'Veg' | 'Non-Veg'>('Non-Veg');
  const [newItemDuration, setNewItemDuration] = useState('60 mins');
  const [newItemTime, setNewItemTime] = useState('09:00 AM - 09:00 PM');
  const [newItemDate, setNewItemDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newItemLocation, setNewItemLocation] = useState('');
  const [newItemOffer, setNewItemOffer] = useState('');
  const [newItemDetails, setNewItemDetails] = useState('');
  const [newItemPhotos, setNewItemPhotos] = useState<string[]>([]);
  const maxMenuPhotos = serviceId === 'marketplace' ? 4 : 3;
  const serviceSlotIndexRef = useRef<number | null>(null);
  const [newItemCategory, setNewItemCategory] = useState(
    serviceId === 'spa' ? 'Massage & Relaxation' : serviceId === 'eats' ? 'Main Course' : 'Featured'
  );
  const [customSpaCategories, setCustomSpaCategories] = useState<string[]>(() =>
    readSpaCustomCategories()
  );
  const [showCustomCategoryBox, setShowCustomCategoryBox] = useState(false);
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [newItemWing, setNewItemWing] = useState<'Ladies' | 'Gents' | 'Unisex' | 'VIP & Couples'>('Unisex');
  const [newItemModes, setNewItemModes] = useState<Array<'at-home' | 'in-center'>>(['at-home', 'in-center']);
  const [newSlotDate, setNewSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newSlotTime, setNewSlotTime] = useState('04:00 PM');
  const [timerNowMs, setTimerNowMs] = useState(() => Date.now());

  // Spa Timer Auto-Complete Popup + 5-min Warning & Alarm tracking
  const [timeCompletedPopupOrder, setTimeCompletedPopupOrder] =
    useState<ServiceFinanceOrderRecord | null>(null);
  const warnedFiveMinOrdersRef = useRef<Set<string>>(new Set());
  const completedAlarmOrdersRef = useRef<Set<string>>(new Set());

  // Spa Partner My Staff / My Team State & Grab Staff Selection Modal
  const [showAddStaffForm, setShowAddStaffForm] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffPhoto, setStaffPhoto] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffGender, setStaffGender] = useState<'Female' | 'Male' | 'Shemale / Other'>('Female');
  const [staffRole, setStaffRole] = useState('Massage Therapist');
  const [staffExp, setStaffExp] = useState('5 Years Exp.');
  const [staffAvailable, setStaffAvailable] = useState(true);
  const staffPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const [grabStaffModal, setGrabStaffModal] = useState<{
    ord: ServiceFinanceOrderRecord;
    mode: 'accept' | 'reassign';
  } | null>(null);
  const [selectedStaffIdForGrab, setSelectedStaffIdForGrab] = useState<string>('');

  const initialHasBankFlag = matchedAccount?.registrationProfile?.hasBankAccount;
  const initialHasBankData = Boolean(
    matchedAccount?.registrationProfile?.bankDetails?.iban ||
      matchedAccount?.registrationProfile?.bankDetails?.accountNumber
  );
  const [hasBankAccount, setHasBankAccount] = useState<boolean | null>(
    initialHasBankFlag !== undefined ? initialHasBankFlag : initialHasBankData ? true : null
  );
  const [bankName, setBankName] = useState(
    initialHasBankFlag === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.bankName || ''
  );
  const [accountHolderName, setAccountHolderName] = useState(
    initialHasBankFlag === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.accountHolderName || effectivePartnerName
  );
  const [accountNumber, setAccountNumber] = useState(
    initialHasBankFlag === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.accountNumber || ''
  );
  const [iban, setIban] = useState(
    initialHasBankFlag === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.iban ||
          matchedAccount?.registrationProfile?.bankDetails?.accountNumber ||
          ''
  );
  const [branchName, setBranchName] = useState(
    initialHasBankFlag === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.branchName || ''
  );
  const [mobilePayApp, setMobilePayApp] = useState(
    matchedAccount?.registrationProfile?.mobilePaymentMethod || countryPay.primaryMobile
  );
  const [mobilePayNumber, setMobilePayNumber] = useState(
    matchedAccount?.registrationProfile?.mobilePaymentNumber || effectivePartnerMobile
  );
  const [applePayAccount, setApplePayAccount] = useState(
    matchedAccount?.registrationProfile?.applePayAccount || ''
  );
  const [defaultPayoutMethod, setDefaultPayoutMethod] = useState<PartnerPayoutMethodType>(
    matchedAccount?.registrationProfile?.defaultPayoutMethod || 'bank'
  );

  // Sync bank & shop defaults when matchedAccount changes (never overwrite unsaved edits)
  useEffect(() => {
    const rp = matchedAccount?.registrationProfile;
    const partnerChanged = lastShopSyncPartnerIdRef.current !== effectivePartnerId;
    if (partnerChanged) {
      lastShopSyncPartnerIdRef.current = effectivePartnerId;
      shopFormDirtyRef.current = false;
    }
    if (!shopFormDirtyRef.current) {
      if (resolvedSavedShopName) {
        setShopNameInput(resolvedSavedShopName);
      }
      setShopAddressInput(resolvedSavedShopAddr);
      if (rp?.workingHours?.openTime) setShopOpenTime(rp.workingHours.openTime);
      if (rp?.workingHours?.closeTime) setShopCloseTime(rp.workingHours.closeTime);
    }
    if (!rp) return;
    const resolvedHasBank =
      rp.hasBankAccount !== undefined
        ? rp.hasBankAccount
        : rp.bankDetails?.iban || rp.bankDetails?.accountNumber
          ? true
          : null;
    setHasBankAccount(resolvedHasBank);
    if (resolvedHasBank === false) {
      setBankName('');
      setAccountHolderName('');
      setAccountNumber('');
      setIban('');
      setBranchName('');
    } else {
      setBankName(rp.bankDetails?.bankName || (showBankYesNoToggle ? '' : countryPay.primaryBank));
      setAccountHolderName(rp.bankDetails?.accountHolderName || effectivePartnerName);
      setAccountNumber(rp.bankDetails?.accountNumber || '');
      setIban(rp.bankDetails?.iban || rp.bankDetails?.accountNumber || '');
      setBranchName(rp.bankDetails?.branchName || '');
    }
    setMobilePayApp(rp.mobilePaymentMethod || countryPay.primaryMobile);
    setMobilePayNumber(rp.mobilePaymentNumber || effectivePartnerMobile);
    setApplePayAccount(rp.applePayAccount || '');
    setDefaultPayoutMethod(rp.defaultPayoutMethod || 'bank');
  }, [
    matchedAccount,
    resolvedSavedShopName,
    resolvedSavedShopAddr,
    countryPay.primaryBank,
    countryPay.primaryMobile,
    effectivePartnerName,
    effectivePartnerMobile,
    showBankYesNoToggle,
  ]);

  const explicitPartnerVehicleType =
    extractPartnerVehicleType(matchedAccount) ||
    extractPartnerVehicleType(partnerSession);
  const partnerVehicleType =
    explicitPartnerVehicleType || (serviceId === 'taxi' ? 'taxi' : '');
  const partnerSkills = matchedAccount?.registrationProfile?.homeServiceDetails?.skills || [];
  const partnerSpecialty =
    (partnerSkills.length > 0 ? partnerSkills.join(', ') : '') ||
    matchedAccount?.registrationProfile?.businessName ||
    '';
  const partnerVehicleLabel =
    matchedAccount?.registrationProfile?.taxiDetails?.carModel ||
    matchedAccount?.registrationProfile?.driveDetails?.vehicleType ||
    partnerVehicleType ||
    '';
  const partnerPlateNumber =
    matchedAccount?.vehicleDetails?.vehicleNumberPlate ||
    partnerSession?.vehicleDetails?.vehicleNumberPlate ||
    matchedAccount?.registrationProfile?.taxiDetails?.plateNumber ||
    matchedAccount?.registrationProfile?.driveDetails?.plateNumber ||
    '';

  // Keep Partner online state + live GPS synced with server for accurate dispatch & distance matching
  useEffect(() => {
    const syncSnapshot = (lat?: number, lng?: number) => {
      void syncPartnerAccountToServer({
        id: matchedAccount?.id || effectivePartnerId,
        serviceId,
        name: effectivePartnerName,
        mobile: effectivePartnerMobile,
        countryCode: partnerCountryCode,
        city: resolvedSavedShopCity,
        address: resolvedSavedShopAddr,
        vehicleType: explicitPartnerVehicleType || undefined,
        vehicleLabel: partnerVehicleLabel || undefined,
        plateNumber: partnerPlateNumber || undefined,
        currentLat: lat,
        currentLng: lng,
        isOnline,
        approvalStatus: isPartnerApprovalBlocked ? 'pending' : 'approved',
      });
    };

    if (!isOnline || typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      syncSnapshot();
      return;
    }

    const pushWithGps = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      navigator.geolocation.getCurrentPosition(
        (pos) => syncSnapshot(pos.coords.latitude, pos.coords.longitude),
        () => syncSnapshot(),
        { timeout: 4000, maximumAge: 15000 }
      );
    };
    pushWithGps();
    const timer = window.setInterval(pushWithGps, 15000);
    return () => window.clearInterval(timer);
  }, [
    matchedAccount?.id,
    effectivePartnerId,
    serviceId,
    effectivePartnerName,
    effectivePartnerMobile,
    partnerCountryCode,
    resolvedSavedShopCity,
    resolvedSavedShopAddr,
    partnerVehicleType,
    partnerVehicleLabel,
    partnerPlateNumber,
    isOnline,
    isPartnerApprovalBlocked,
  ]);

  const ordersRef = useRef(finance.orders);
  ordersRef.current = finance.orders;

  // Always keep Firestore realtime listeners synced for this Partner ID so status counts update across phones without refresh
  useEffect(() => {
    ensurePartnerLiveQueueListeners();
  }, [serviceId, effectivePartnerId]);

  // Start live Firestore onSnapshot listeners + Wake Lock whenever partner is Online
  useEffect(() => {
    const active = Boolean(isOnline && !isPartnerApprovalBlocked);
    syncPartnerScreenWakeLock(active);
    if (!active) {
      return () => {
        syncPartnerScreenWakeLock(false);
      };
    }
    void upsertPartnerDirectoryToFirestore({
      partnerId: effectivePartnerId,
      serviceId,
      name: effectivePartnerName,
      businessName: matchedAccount?.registrationProfile?.businessName || effectivePartnerName,
      countryCode: partnerCountryCode,
      city: shopCityInput || matchedAccount?.partnerCity || matchedAccount?.registrationProfile?.city || undefined,
      area: matchedAccount?.registrationProfile?.area || undefined,
      specialty:
        (Array.isArray(partnerSkills) && partnerSkills.length > 0 ? partnerSkills.join(', ') : '') ||
        partnerSpecialty ||
        partnerVehicleType ||
        undefined,
      vehicleType: partnerVehicleType || undefined,
      whatsappNumber: effectivePartnerMobile || undefined,
      allowWhatsappWrite: Boolean(effectivePartnerMobile),
      approvalStatus: 'approved',
      isOnline: true,
    }).finally(() => {
      ensurePartnerLiveQueueListeners(true);
    });
    ensurePartnerLiveQueueListeners();
    setupNotificationAudioUnlock();
    void hydrateServiceOrdersFromServer({ notifyNew: true });
    const pollTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      ensurePartnerLiveQueueListeners(false);
      void hydrateServiceOrdersFromServer({ notifyNew: true });
    }, 12_000);
    return () => {
      window.clearInterval(pollTimer);
      syncPartnerScreenWakeLock(false);
    };
  }, [serviceId, effectivePartnerId, isOnline, isPartnerApprovalBlocked, partnerCountryCode]);

  useEffect(() => {
    const onOpenFromPush = (e: Event) => {
      const detail = (e as CustomEvent<{ orderId?: string; serviceId?: string }>).detail;
      if (detail?.serviceId && detail.serviceId !== serviceId && serviceId !== 'taxi') {
        return;
      }
      setActiveTab('grab-order');
      void hydrateServiceOrdersFromServer({ notifyNew: true });
    };
    window.addEventListener('sc-open-partner-order-from-push', onOpenFromPush);
    return () => window.removeEventListener('sc-open-partner-order-from-push', onOpenFromPush);
  }, [serviceId]);

  // Real-time incoming order listener for Partner (country + service + vehicle + KM + alias-safe partnerId matching)
  useEffect(() => {
    const scopeKey = `${serviceId}:${effectivePartnerId}`;
    const partnerCoords = getPartnerCoordinatesForKmCheck(matchedAccount, partnerCountryCode);
    const partnerCityLabel = shopCityInput || partnerCoords?.city || matchedAccount?.partnerCity;

    const unsub = subscribeIncomingServiceOrders((ev) => {
      const ord = ev.order;
      const partnerAliases = effectivePartnerAliases;
      const info = getCustomerBookingStatusInfo(ord, serviceRule);
      if (
        !info.isPending ||
        ord.bookingStatus !== 'pending' ||
        ord.flowStageIndex !== 0 ||
        isPendingOrderExpired(ord) ||
        isOrderAcceptedLocally(ord.id)
      ) {
        setIncomingToast((prev) => (prev?.id === ord.id ? null : prev));
        return;
      }
      if (!isOrderAlertFresh(ord)) {
        return;
      }
      if (isOrderPassedLocally(ord.id, partnerAliases) || isOrderAlertSnoozed(ord.id)) {
        return;
      }
      if (
        !doesPendingOrderMatchPartner(ord, {
          serviceIds: [serviceId],
          partnerCountryCode,
          partnerId: effectivePartnerId,
          partnerAliases,
          partnerVehicleType,
          partnerSpecialty,
          partnerSkills,
          partnerCoords,
          partnerCity: partnerCityLabel,
        })
      ) {
        return;
      }
      if (isSingleOrderRideServiceKey(serviceId)) {
        const activeLock = findActiveIncompleteRideOrder(
          ordersRef.current,
          serviceId,
          partnerAliases,
          effectivePartnerName,
          ord.id
        );
        if (activeLock) {
          setIncomingToast(null);
          return;
        }
      }
      if (isOnline && !isPartnerApprovalBlocked) {
        if (!userMutedNotifRef.current) {
          setPartnerNotificationsEnabled(financeServiceId, effectivePartnerId, true);
        }
        markPartnerOrderAlerted(scopeKey, ord.id);
        safeVibrate([320, 120, 320, 120, 420]);
        playIncomingAlertForService({
          orderId: ord.id,
          serviceId,
          soundEnabled: !userMutedNotifRef.current,
        });
        triggerPartnerPushNotification({
          title: 'New Order Alert',
          body: `#${ord.id} · ${ord.customerName || 'Customer'} · ${ord.summary}`,
          orderId: ord.id,
        });
        setIncomingToast(ord);
      }
    });

    return () => {
      unsub();
    };
  }, [
    serviceId,
    effectivePartnerId,
    effectivePartnerName,
    partnerCountryCode,
    partnerVehicleType,
    partnerSpecialty,
    partnerSkills,
    isOnline,
    isPartnerApprovalBlocked,
    serviceRule,
    matchedAccount,
    shopCityInput,
    at.newOrderTitle,
  ]);

  // Check existing pending orders for incoming toast when orders list updates
  useEffect(() => {
    const scopeKey = `${serviceId}:${effectivePartnerId}`;
    const partnerAliases = effectivePartnerAliases;
    const hasActiveRideLock =
      isSingleOrderRideServiceKey(serviceId) &&
      Boolean(
        findActiveIncompleteRideOrder(
          finance.orders,
          serviceId,
          partnerAliases,
          effectivePartnerName
        )
      );

    if (hasActiveRideLock) {
      setIncomingToast(null);
      return;
    }
    const latestPending = findLatestUnalertedPendingOrder(
      finance.orders,
      [serviceId],
      scopeKey,
      partnerCountryCode,
      effectivePartnerId,
      partnerVehicleType,
      partnerSpecialty
    );
    if (
      latestPending &&
      isOnline &&
      !isPartnerApprovalBlocked &&
      latestPending.bookingStatus === 'pending' &&
      latestPending.flowStageIndex === 0 &&
      !isOrderAcceptedLocally(latestPending.id) &&
      !isOrderPassedLocally(latestPending.id, partnerAliases) &&
      !isOrderAlertSnoozed(latestPending.id)
    ) {
      if (!userMutedNotifRef.current) {
        setPartnerNotificationsEnabled(financeServiceId, effectivePartnerId, true);
      }
      markPartnerOrderAlerted(scopeKey, latestPending.id);
      safeVibrate([320, 120, 320, 120, 420]);
      playIncomingAlertForService({
        orderId: latestPending.id,
        serviceId,
        soundEnabled: !userMutedNotifRef.current,
      });
      triggerPartnerPushNotification({
        title: 'New Order Alert',
        body: `#${latestPending.id} · ${latestPending.customerName || 'Customer'} · ${latestPending.summary}`,
        orderId: latestPending.id,
      });
      setIncomingToast(latestPending);
    }
  }, [
    serviceId,
    effectivePartnerId,
    effectivePartnerName,
    partnerCountryCode,
    partnerVehicleType,
    partnerSpecialty,
    isOnline,
    isPartnerApprovalBlocked,
    finance.orders,
  ]);

  // Unified service orders list (strictly filtered to partner's country, service, vehicle, assignment & KM range)
  const serviceOrders = useMemo<ServiceFinanceOrderRecord[]>(() => {
    const partnerCoords = getPartnerCoordinatesForKmCheck(matchedAccount, partnerCountryCode);
    const base = finance.orders.filter((o) =>
      doesPendingOrderMatchPartner(o, {
        serviceIds: serviceId === 'taxi' ? ['taxi'] : [serviceId],
        partnerCountryCode,
        partnerId: effectivePartnerId,
        partnerAliases: effectivePartnerAliases,
        partnerVehicleType,
        partnerSpecialty,
        partnerSkills,
        partnerCoords,
        partnerCity: shopCityInput || partnerCoords?.city || matchedAccount?.partnerCity,
        allowNonPending: true,
      }) ||
      (serviceId === 'taxi' &&
        o.id.startsWith('TAXI-') &&
        isSameCountry(o.countryCode || o.orderCountry, partnerCountryCode) &&
        (!o.acceptedBy || effectivePartnerAliases.includes(o.acceptedBy)) &&
        (() => {
          const assignedPid = String(o.providerId || o.partnerId || '').trim();
          return (
            !assignedPid ||
            isPlaceholderOrOpenPartnerId(assignedPid) ||
            effectivePartnerAliases.includes(assignedPid)
          );
        })())
    );

    const seen = new Set(base.map((o) => o.id));
    const extra: ServiceFinanceOrderRecord[] = [];

    if (serviceId === 'taxi') {
      for (const r of taxiRides) {
        if (seen.has(r.id)) continue;
        if (!isSameCountry(r.countryCode, partnerCountryCode)) continue;
        const rideVeh = r.taxiClassId === 'bike-taxi' ? 'bike' : 'car';
        if (!vehiclesStrictlyMatch(rideVeh, partnerVehicleType, 'taxi', 'taxi')) {
          continue;
        }
        if (r.status === 'searching') {
          const withinKm = isOrderWithinKmRange({
            maxRadiusKm: getServiceRadiusKm('taxi'),
            orderCountryCode: r.countryCode || partnerCountryCode,
            orderAddress: r.pickup,
            orderLat: r.pickupLat,
            orderLng: r.pickupLng,
            orderDistanceKm: r.distanceKm,
            partnerLat: partnerCoords?.lat,
            partnerLng: partnerCoords?.lng,
            partnerCity: shopCityInput || partnerCoords?.city || matchedAccount?.partnerCity,
            partnerArea: partnerCoords?.area || matchedAccount?.registrationProfile?.area,
          });
          if (!withinKm.allowed) continue;
        }
        seen.add(r.id);
        const mappedStage =
          r.status === 'completed'
            ? 4
            : r.status === 'on_trip'
              ? 3
              : r.status === 'arriving'
                ? 2
                : r.status === 'assigned'
                  ? 1
                  : 0;
        const statusLabel =
          r.status === 'completed'
            ? 'Completed'
            : r.status === 'on_trip'
              ? 'On Trip'
              : r.status === 'arriving'
                ? 'Arriving'
                : r.status === 'assigned'
                  ? 'Captain Assigned'
                  : r.status === 'cancelled'
                    ? 'Cancelled'
                    : 'Searching';
        extra.push({
          id: r.id,
          serviceId: 'drive',
          rawServiceId: 'taxi',
          customerName: r.riderName || 'Taxi Rider',
          customerPhone: r.riderPhone,
          customerAddress: `${r.pickup} -> ${r.dropoff}`,
          partnerId: effectivePartnerId,
          partnerName: r.captainName || effectivePartnerName,
          summary: `Taxi ${r.taxiClassName}: ${r.pickup} -> ${r.dropoff} (${r.distanceKm} km)`,
          amount: r.totalAed,
          distanceKm: r.distanceKm,
          paymentMethod:
            r.paymentMethod === 'Cash'
              ? 'Cash'
              : r.paymentMethod === 'Apple Pay'
                ? 'Apple Pay'
                : r.paymentMethod === 'Wallet'
                  ? 'Wallet'
                  : 'Card',
          advancePaidAmount: r.paymentMethod === 'Cash' ? 0 : r.totalAed,
          remainingDueAmount: r.paymentMethod === 'Cash' ? r.totalAed : 0,
          platformCollectedByEats: r.paymentMethod !== 'Cash',
          commissionPct: serviceRule.platformCommissionPct,
          eatsCommissionAmount: Math.round(r.totalAed * (serviceRule.platformCommissionPct / 100) * 100) / 100,
          partnerEarningAmount: Math.round(r.totalAed * (1 - serviceRule.platformCommissionPct / 100) * 100) / 100,
          flowStageIndex: mappedStage,
          flowStageLabel: statusLabel,
          bookingStatus:
            r.status === 'cancelled'
              ? 'cancelled'
              : r.status === 'completed'
                ? 'completed'
                : r.status === 'on_trip' || r.status === 'arriving'
                  ? 'in_progress'
                  : r.status === 'assigned'
                    ? 'accepted'
                    : 'pending',
          payoutStatus:
            r.status === 'completed'
              ? isCashPaymentMethod(r.paymentMethod)
                ? 'Cash Udhaar Recorded'
                : 'In Partner Wallet'
              : 'Pending Escrow',
          countryCode: r.countryCode || partnerCountryCode,
          createdAt: r.createdAt || 'Today',
        });
      }
    }

    if (serviceId === 'homeservices' && homeBookings) {
      const hsAliases = buildPartnerIdAliasSet(effectivePartnerId, [auth.currentUser?.uid || '']);
      const financeById = new Map(finance.orders.map((f) => [f.id, f]));
      for (const hb of homeBookings) {
        if (seen.has(hb.id)) continue;
        if (!isSameCountry(hb.countryIso, partnerCountryCode)) continue;
        const matchedFin = financeById.get(hb.id);
        const rejectedList = Array.isArray(matchedFin?.rejectedPartnerIds)
          ? matchedFin.rejectedPartnerIds
          : Array.isArray(hb.rejectedPartnerIds)
            ? hb.rejectedPartnerIds
            : [];
        if (rejectedList.some((rid) => hsAliases.has(String(rid).trim()))) continue;
        const assignedPid = String(matchedFin?.partnerId ?? hb.partnerId ?? '').trim();
        const acceptedBy = String(matchedFin?.acceptedBy || '').trim();
        if (acceptedBy && !hsAliases.has(acceptedBy)) {
          continue;
        }
        if (
          (partnerSkills.length > 0 || partnerSpecialty) &&
          !homeServiceSkillsMatch(
            partnerSkills.length > 0 ? partnerSkills : partnerSpecialty,
            `${hb.service || ''} ${hb.subService || ''}`.trim()
          )
        ) {
          continue;
        }
        if (hb.status === 'Pending') {
          const withinKm = isOrderWithinKmRange({
            maxRadiusKm: getServiceRadiusKm('homeservices'),
            orderCountryCode: hb.countryIso || partnerCountryCode,
            orderAddress: hb.area,
            orderLat: hb.customerLat,
            orderLng: hb.customerLng,
            partnerLat: partnerCoords?.lat,
            partnerLng: partnerCoords?.lng,
            partnerCity: shopCityInput || partnerCoords?.city || matchedAccount?.partnerCity,
            partnerArea: partnerCoords?.area || matchedAccount?.registrationProfile?.area,
            hasExplicitLocation:
              typeof matchedFin?.hasExplicitLocation === 'boolean'
                ? matchedFin.hasExplicitLocation
                : undefined,
          });
          if (!withinKm.allowed) continue;
        }
        seen.add(hb.id);
        const stageIdx =
          hb.status === 'Completed'
            ? 3
            : hb.status === 'In Progress'
              ? 2
              : hb.status === 'Scheduled'
                ? 1
                : 0;
        const amt = Number(hb.amountAed || 120);
        extra.push({
          id: hb.id,
          serviceId: 'homeservices',
          rawServiceId: 'homeservices',
          customerName: hb.customerName,
          customerPhone: hb.customerPhone,
          customerAddress: hb.area,
          partnerId: assignedPid || effectivePartnerId,
          partnerName: matchedFin?.partnerName || hb.partnerName || effectivePartnerName,
          summary: `${hb.service}${hb.subService ? ` — ${hb.subService}` : ''}`,
          amount: amt,
          paymentMethod: hb.paymentMethod === 'cash' ? 'Cash' : 'Card',
          advancePaidAmount: hb.paymentMethod === 'cash' ? 0 : amt,
          remainingDueAmount: hb.paymentMethod === 'cash' ? amt : 0,
          platformCollectedByEats: hb.paymentMethod !== 'cash',
          commissionPct: serviceRule.platformCommissionPct,
          eatsCommissionAmount: Math.round(amt * (serviceRule.platformCommissionPct / 100) * 100) / 100,
          partnerEarningAmount: Math.round(amt * (1 - serviceRule.platformCommissionPct / 100) * 100) / 100,
          flowStageIndex: stageIdx,
          flowStageLabel: hb.status,
          bookingStatus:
            hb.status === 'Cancelled'
              ? 'cancelled'
              : hb.status === 'Completed'
                ? 'completed'
                : hb.status === 'In Progress'
                  ? 'in_progress'
                  : hb.status === 'Scheduled'
                    ? 'accepted'
                    : 'pending',
          deliveryOtp: hb.deliveryOtp,
          payoutStatus: hb.status === 'Completed' ? 'In Partner Wallet' : 'Pending Escrow',
          countryCode: hb.countryIso || partnerCountryCode,
          createdAt: `${hb.scheduledDate} ${hb.scheduledTime}`,
          rejectedPartnerIds: rejectedList,
          acceptDeadlineIso: matchedFin?.acceptDeadlineIso || hb.acceptDeadlineIso,
          lastDispatchedAtIso: matchedFin?.lastDispatchedAtIso || hb.lastDispatchedAtIso,
        });
      }
    }

    return [...base, ...extra];
  }, [
    finance.orders,
    serviceId,
    financeServiceId,
    taxiRides,
    homeBookings,
    effectivePartnerId,
    effectivePartnerName,
    serviceRule.platformCommissionPct,
    partnerCountryCode,
    partnerVehicleType,
    matchedAccount,
    shopCityInput,
  ]);

  const orderPairs = useMemo(
    () =>
      serviceOrders.map((ord) => ({
        ord,
        statusInfo: getCustomerBookingStatusInfo(ord, serviceRule),
      })),
    [serviceOrders, serviceRule]
  );

  const pendingOrders = useMemo(() => {
    const partnerAliases = effectivePartnerAliases;
    const nowMs = Date.now();
    return orderPairs.filter(({ ord, statusInfo }) => {
      if (!statusInfo.isPending || ord.bookingStatus !== 'pending' || ord.flowStageIndex !== 0) {
        return false;
      }
      if (isPendingOrderExpired(ord, nowMs)) return false;
      if (isOrderAcceptedLocally(ord.id)) return false;
      if (isOrderPassedLocally(ord.id, partnerAliases)) return false;
      if (
        Array.isArray(ord.rejectedPartnerIds) &&
        ord.rejectedPartnerIds.some((rid) => partnerAliases.includes(String(rid).trim()))
      ) {
        return false;
      }
      return true;
    });
  }, [orderPairs, effectivePartnerAliases, countdownTickMs]);

  const activeIncompleteRideOrder = useMemo<ServiceFinanceOrderRecord | null>(() => {
    if (!isSingleOrderRideServiceKey(serviceId)) return null;
    const localActive = orderPairs.find(
      (p) => !p.statusInfo.isPending && !p.statusInfo.isCompleted && !p.statusInfo.isCancelled
    );
    if (localActive) return localActive.ord;
    return findActiveIncompleteRideOrder(
      finance.orders,
      serviceId,
      effectivePartnerAliases,
      effectivePartnerName
    );
  }, [serviceId, orderPairs, finance.orders, effectivePartnerAliases, effectivePartnerName]);

  const partner48hSummary = useMemo(
    () =>
      computeSinglePartner48hDueSummary({
        partnerId: effectivePartnerId,
        serviceId,
        partnerName: effectivePartnerName,
        shopName: resolvedSavedShopName || effectivePartnerName,
        mobile: effectivePartnerMobile,
        whatsappNumber:
          matchedAccount?.whatsappNumber ||
          matchedAccount?.registrationProfile?.whatsappNumber ||
          effectivePartnerMobile,
        countryCode: partnerCountryCode,
        currencyCode: resolvedPartnerCountry.currency,
        city: shopCityInput || resolvedSavedShopCity || matchedAccount?.partnerCity,
        approvalStatus: earlyApprovalSnap?.status || matchedAccount?.approvalStatus || 'approved',
        rejectReason: earlyApprovalSnap?.rejectReason || matchedAccount?.rejectReason,
        finance,
        partnerServiceOrders: serviceOrders,
        taxiRides,
        deliveryStore,
        settlementState: settlement48hState,
        paymentProofs,
      }),
    [
      effectivePartnerId,
      serviceId,
      effectivePartnerName,
      resolvedSavedShopName,
      effectivePartnerMobile,
      matchedAccount,
      partnerCountryCode,
      resolvedPartnerCountry.currency,
      shopCityInput,
      resolvedSavedShopCity,
      earlyApprovalSnap,
      finance,
      serviceOrders,
      taxiRides,
      deliveryStore,
      settlement48hState,
      paymentProofs,
    ]
  );

  const partnerNotifSoundEnabled =
    portal.notificationsByKey[getPartnerKey(financeServiceId, effectivePartnerId)] ?? true;

  const hasAutoForwardTimeout = serviceId === 'homeservices' || serviceId === 'taxi';
  const has60sAlertTimer =
    serviceId === 'homeservices' || serviceId === 'taxi' || serviceId === 'spa';
  const isUntilActionService = serviceId === 'eats' || serviceId === 'mart';
  const isThreeChimesService = serviceId === 'marketplace';

  // Ensure online partner has notifications turned ON automatically whenever pending order(s) arrive
  useEffect(() => {
    if (!isOnline || isPartnerApprovalBlocked) return;
    if (userMutedNotifRef.current) return;
    if (pendingOrders.length > 0 || incomingToast) {
      if (!partnerNotifSoundEnabled) {
        setPartnerNotificationsEnabled(financeServiceId, effectivePartnerId, true);
      }
    }
  }, [
    serviceId,
    isOnline,
    isPartnerApprovalBlocked,
    pendingOrders.length,
    incomingToast,
    partnerNotifSoundEnabled,
    financeServiceId,
    effectivePartnerId,
  ]);

  const handleTogglePartnerNotifications = () => {
    const next = !partnerNotifSoundEnabled;
    userMutedNotifRef.current = !next;
    setPartnerNotificationsEnabled(financeServiceId, effectivePartnerId, next);
    if (next) {
      playIphoneBellSound({ bypassDebounce: true, orderId: `notif-on-${Date.now()}` });
      onOrderConfirmed('Order Notifications & Bell Sound turned ON.');
    } else {
      syncPartnerOrderRingLoop('partner-account-shell', []);
      stopPartnerOrderRingLoop();
      onOrderConfirmed('Order Notifications muted.');
    }
  };

  // 60-second countdown (auto-forward for Home Service & Taxi; 60s alert timer for Spa)
  const offerDeadlinesRef = useRef<Map<string, number>>(new Map());
  const timeoutTriggeredKeysRef = useRef<Set<string>>(new Set());

  const getHomeOrderOfferKey = (ord: ServiceFinanceOrderRecord): string =>
    `${ord.id}::${ord.partnerId || effectivePartnerId}::${ord.lastDispatchedAtIso || ord.acceptDeadlineIso || ''}`;

  const getHomeOrderRemainingSeconds = (ord: ServiceFinanceOrderRecord): number => {
    const now = Date.now();
    const offerKey = getHomeOrderOfferKey(ord);
    let deadlineMs = offerDeadlinesRef.current.get(offerKey);
    if (!deadlineMs) {
      const parsed = ord.acceptDeadlineIso ? Date.parse(ord.acceptDeadlineIso) : NaN;
      const dispatchMs = Date.parse(
        String(ord.lastDispatchedAtIso || ord.createdAtIso || '')
      );
      if (Number.isFinite(parsed)) {
        deadlineMs = parsed;
      } else if (Number.isFinite(dispatchMs)) {
        deadlineMs = dispatchMs + 60_000;
      } else {
        deadlineMs = now + 60_000;
      }
      offerDeadlinesRef.current.set(offerKey, deadlineMs);
    }
    return Math.max(0, Math.min(60, Math.ceil((deadlineMs - countdownTickMs) / 1000)));
  };

  useEffect(() => {
    if (!isOnline || isPartnerApprovalBlocked) return;
    if (pendingOrders.length === 0 && !incomingToast) return;
    setCountdownTickMs(Date.now());
    const id = window.setInterval(() => {
      setCountdownTickMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOnline, isPartnerApprovalBlocked, pendingOrders.length, incomingToast]);

  useEffect(() => {
    const canRing =
      isOnline &&
      !isPartnerApprovalBlocked &&
      partnerNotifSoundEnabled &&
      !activeIncompleteRideOrder;
    if (!canRing) {
      syncPartnerOrderRingLoop('partner-account-shell', []);
      return;
    }
    const partnerAliases = buildPartnerIdAliasSet(effectivePartnerId, [auth.currentUser?.uid || '']);
    const aliasArr = Array.from(partnerAliases);
    const notifMode = getNotificationModeForService(serviceId);
    const activePendingEntries = pendingOrders
      .filter(
        ({ ord }) =>
          !isOrderAcceptedLocally(ord.id) &&
          !isOrderAlertSnoozed(ord.id) &&
          !isOrderPassedLocally(ord.id, aliasArr) &&
          (!Array.isArray(ord.rejectedPartnerIds) ||
            !ord.rejectedPartnerIds.some((rid) => partnerAliases.has(String(rid).trim())))
      )
      .map(({ ord }) => ({ id: ord.id, mode: notifMode }));
    syncPartnerOrderRingLoop('partner-account-shell', activePendingEntries);
  }, [
    serviceId,
    isOnline,
    isPartnerApprovalBlocked,
    partnerNotifSoundEnabled,
    activeIncompleteRideOrder,
    pendingOrders,
    effectivePartnerId,
  ]);

  useEffect(() => () => syncPartnerOrderRingLoop('partner-account-shell', []), []);

  // Ring completion notification bell + push alert whenever an active order/service transitions to Completed
  const prevOrderCompletedMapRef = useRef<Map<string, boolean> | null>(null);
  useEffect(() => {
    const nextMap = new Map<string, boolean>();
    for (const { ord, statusInfo } of orderPairs) {
      nextMap.set(ord.id, statusInfo.isCompleted);
    }
    const prevMap = prevOrderCompletedMapRef.current;
    prevOrderCompletedMapRef.current = nextMap;
    if (!prevMap) return;

    for (const { ord, statusInfo } of orderPairs) {
      const wasCompleted = prevMap.get(ord.id);
      if (statusInfo.isCompleted && wasCompleted === false) {
        const earningVal = ord.netPartnerCreditedAmount ?? ord.partnerEarningAmount ?? 0;
        notifyPartnerServiceCompleted({
          orderId: ord.id,
          customerName: ord.customerName,
          serviceName: meta.shortName,
          earningText: earningVal > 0 ? formatPrice(earningVal) : undefined,
          soundEnabled: partnerNotifSoundEnabled,
        });
        onOrderConfirmed(
          `🔔 Service Completed (#${ord.id}) — ${ord.customerName || 'Customer'} · ${
            earningVal > 0 ? formatPrice(earningVal) : 'Done'
          }`
        );
      }
    }
  }, [orderPairs, meta.shortName, partnerNotifSoundEnabled, formatPrice, onOrderConfirmed]);

  const completedCount = useMemo(
    () => orderPairs.filter((p) => p.statusInfo.isCompleted).length,
    [orderPairs]
  );

  const partnerRatingSummary = useMemo(
    () =>
      getPartnerAverageRating(finance.orders, {
        partnerId: effectivePartnerId,
        partnerName: effectivePartnerName,
        serviceId: financeServiceId,
        rawServiceId: serviceId,
      }),
    [finance.orders, effectivePartnerId, effectivePartnerName, financeServiceId, serviceId]
  );

  const orderCounts = useMemo(
    () => ({
      total: orderPairs.length,
      pending: pendingOrders.length,
      accepted: orderPairs.filter((p) => !p.statusInfo.isPending && !p.statusInfo.isCancelled).length,
      inProgress: orderPairs.filter((p) => p.statusInfo.status === 'in_progress').length,
      cancelled: orderPairs.filter((p) => p.statusInfo.isCancelled).length,
    }),
    [orderPairs, pendingOrders.length]
  );

  const filteredOrderPairs = useMemo(() => {
    return orderPairs.filter(({ statusInfo }) => {
      if (statusFilter === 'all') return true;
      if (statusFilter === 'pending') return statusInfo.isPending;
      if (statusFilter === 'cancelled') return statusInfo.isCancelled;
      if (statusFilter === 'in_progress') return statusInfo.status === 'in_progress';
      return !statusInfo.isPending && !statusInfo.isCancelled;
    });
  }, [orderPairs, statusFilter]);

  const balanceVisibility = useBalanceVisibilityControl();

  const walletSummary = useMemo(
    () =>
      getPartnerWalletSummary(
        finance,
        financeServiceId,
        {
          partnerId: effectivePartnerId,
          partnerName: effectivePartnerName,
        },
        serviceOrders
      ),
    [finance, financeServiceId, effectivePartnerId, effectivePartnerName, serviceOrders]
  );

  const periodEarnings = useMemo(
    () => getPartnerPeriodEarnings(serviceOrders, financeServiceId),
    [serviceOrders, financeServiceId]
  );

  const serviceWithdrawals = useMemo(
    () =>
      finance.withdrawals.filter((w) => {
        if (w.serviceId !== financeServiceId) return false;
        if (w.partnerId) return w.partnerId === effectivePartnerId;
        return (
          (w.partnerName || '').trim().toLowerCase() ===
          effectivePartnerName.trim().toLowerCase()
        );
      }),
    [finance.withdrawals, financeServiceId, effectivePartnerId, effectivePartnerName]
  );

  const partnerIdAccountInfo = useMemo(
    () =>
      resolvePartnerIdAccountInfo({
        partnerId: effectivePartnerId,
        idAccountNumber: matchedAccount?.idAccountNumber || partnerSession?.idAccountNumber,
        idNumber:
          matchedAccount?.registrationProfile?.idNumber ||
          matchedAccount?.vehicleDetails?.idNumber ||
          partnerSession?.vehicleDetails?.idNumber ||
          session.customer?.idNumber ||
          '',
        serviceId,
        countryCode: partnerCountryCode,
        partnerName: effectivePartnerName,
        mobile: effectivePartnerMobile,
        email:
          partnerSession?.email ||
          matchedAccount?.email ||
          matchedAccount?.registrationProfile?.email ||
          homeUserProfile?.email ||
          '',
        bankSummary:
          matchedAccount?.registrationProfile?.bankDetails?.iban ||
          matchedAccount?.registrationProfile?.bankDetails?.accountNumber
            ? `${matchedAccount?.registrationProfile?.bankDetails?.bankName || 'Bank'} · ${
                matchedAccount?.registrationProfile?.bankDetails?.iban ||
                matchedAccount?.registrationProfile?.bankDetails?.accountNumber
              }`
            : undefined,
        mobilePaySummary: matchedAccount?.registrationProfile?.mobilePaymentNumber
          ? `${matchedAccount?.registrationProfile?.mobilePaymentMethod || 'Mobile Pay'} · ${
              matchedAccount?.registrationProfile?.mobilePaymentNumber
            }`
          : undefined,
      }),
    [
      effectivePartnerId,
      matchedAccount,
      partnerSession,
      session.customer?.idNumber,
      serviceId,
      partnerCountryCode,
      effectivePartnerName,
      effectivePartnerMobile,
      homeUserProfile?.email,
    ]
  );

  const catalogItems = portal.catalogByService[financeServiceId] || [];

  const handleToggleOnline = () => {
    if (partner48hSummary.isRestricted || early48hRestricted) {
      onOrderConfirmed(
        partner48hSummary.restrictReason ||
          'Account Disabled / Blocked due to unpaid 48-hour company payment. Deposit pending payment & upload receipt to go Online.'
      );
      setActiveTab('bonus');
      return;
    }
    if (isPartnerApprovalBlocked) {
      onOrderConfirmed(
        'Documents Submitted - Waiting for Admin Approval. You cannot go Online or take orders until Admin approves.'
      );
      return;
    }
    const next = !isOnline;
    if (next) {
      setupNotificationAudioUnlock();
      safeVibrate(40);
      ensurePartnerLiveQueueListeners(true);
    } else {
      syncPartnerScreenWakeLock(false);
    }
    if (serviceId === 'homeservices' && onToggleHomeOnline) {
      onToggleHomeOnline();
    }
    setPartnerOnlineStatus(financeServiceId, effectivePartnerId, next);
    if (serviceId !== financeServiceId) {
      setPartnerOnlineStatus(serviceId, effectivePartnerId, next);
    }
    upsertPartnerDirectoryToFirestore({
      partnerId: effectivePartnerId,
      serviceId,
      name: effectivePartnerName,
      countryCode: partnerCountryCode,
      specialty: partnerVehicleType || undefined,
      approvalStatus: 'approved',
      isOnline: next,
    });
    const pushOnlineState = (lat?: number, lng?: number) => {
      void syncPartnerAccountToServer({
        id: effectivePartnerId,
        serviceId,
        name: effectivePartnerName,
        mobile: effectivePartnerMobile,
        countryCode: partnerCountryCode,
        city: shopCityInput || resolvedSavedShopCity,
        address: shopAddressInput || resolvedSavedShopAddr,
        vehicleType: partnerVehicleType || undefined,
        vehicleLabel: partnerVehicleLabel || undefined,
        plateNumber: partnerPlateNumber || undefined,
        currentLat: lat,
        currentLng: lng,
        isOnline: next,
        approvalStatus: 'approved',
      });
    };
    if (next && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => pushOnlineState(pos.coords.latitude, pos.coords.longitude),
        () => pushOnlineState(),
        { timeout: 4000, maximumAge: 15000 }
      );
    } else {
      pushOnlineState();
    }
    onOrderConfirmed(next ? 'You are now Online and ready to grab orders.' : 'Status set to Offline.');
  };

  const ensureFinanceOrderRegistered = (ord: ServiceFinanceOrderRecord) => {
    const exists = finance.orders.some((f) => f.id === ord.id);
    if (!exists) {
      recordServiceOrderToFinanceLedger({
        id: ord.id,
        serviceId: financeServiceId,
        rawServiceId: serviceId,
        customerName: ord.customerName,
        customerPhone: ord.customerPhone,
        customerAddress: ord.customerAddress,
        partnerId: effectivePartnerId,
        partnerName: effectivePartnerName,
        summary: ord.summary,
        amount: ord.amount,
        paymentMethod: ord.paymentMethod,
        countryCode: ord.countryCode || partnerCountryCode,
        vehicleType: ord.vehicleType || partnerVehicleType || undefined,
        vehicleLabel: ord.vehicleLabel || partnerVehicleLabel || undefined,
        plateNumber: ord.plateNumber || partnerPlateNumber || undefined,
      });
    }
  };

  const executeAcceptSpaWithStaff = async (
    ord: ServiceFinanceOrderRecord,
    staff: PartnerSpaStaffMember | null,
    mode: 'accept' | 'reassign'
  ) => {
    if (grabbingOrderRef.current === ord.id) return;
    silencePartnerOrderRing(ord.id);
    stopPartnerOrderRingLoop();
    if (mode === 'accept') {
      grabbingOrderRef.current = ord.id;
      setGrabbingOrderId(ord.id);
      try {
        ensureFinanceOrderRegistered(ord);
        const partnerAliases = Array.from(
          new Set([effectivePartnerId, auth.currentUser?.uid || ''].filter(Boolean))
        );
        const res = await acceptFinanceOrderTransaction({
          orderId: ord.id,
          partnerName: effectivePartnerName,
          partnerId: partnerAliases,
          partnerMeta: {
            vehicleType: partnerVehicleType || undefined,
            vehicleLabel: partnerVehicleLabel || undefined,
            plateNumber: partnerPlateNumber || undefined,
            serviceId,
          },
        });
        if (!res.ok) {
          setGrabStaffModal(null);
          setIncomingToast((prev) => (prev?.id === ord.id ? null : prev));
          showConfirmFeedback(res.error || `Order #${ord.id} could not be confirmed.`, true);
          return;
        }
      } catch (err) {
        setGrabStaffModal(null);
        const errMsg =
          err instanceof Error && err.message
            ? err.message
            : `Order #${ord.id} could not be confirmed right now.`;
        showConfirmFeedback(errMsg, true);
        return;
      } finally {
        grabbingOrderRef.current = null;
        setGrabbingOrderId(null);
      }
    }
    if (staff) {
      assignSpaOrderTherapist(ord.id, {
        name: staff.name,
        gender: staff.gender,
        role: staff.role,
        photoUrl: staff.photoUrl,
      });
    }
    setGrabStaffModal(null);
    setNewOrderPopupDismissedId(ord.id);
    setIncomingToast((prev) => (prev?.id === ord.id ? null : prev));
    window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
    showConfirmFeedback(
      mode === 'reassign'
        ? `Assigned ${staff?.name || 'Staff'} to Order #${ord.id}.`
        : `Order #${ord.id} confirmed & assigned to ${staff?.name || 'Staff'}!`
    );
    setActiveTab('order-list');
  };

  const openSpaStaffPickerForOrder = (
    ord: ServiceFinanceOrderRecord,
    mode: 'accept' | 'reassign'
  ) => {
    if (partner48hSummary.isRestricted || early48hRestricted) {
      showConfirmFeedback(
        partner48hSummary.restrictReason ||
          'Account Disabled / Blocked due to unpaid 48-hour company payment. Deposit payment & upload receipt to take orders.',
        true
      );
      setNewOrderPopupDismissedId(ord.id);
      setActiveTab('bonus');
      return;
    }
    if (isPartnerApprovalBlocked) {
      showConfirmFeedback(
        'Documents Submitted - Waiting for Admin Approval. You cannot take orders until Admin approves.',
        true
      );
      return;
    }
    const staffList = mySpaStaff;
    const activeStaff = staffList.filter((s) => s.available);
    const pool = activeStaff.length > 0 ? activeStaff : staffList;
    const preMatched =
      pool.find((s) => s.name === ord.therapistName) ?? pool[0];
    setSelectedStaffIdForGrab(preMatched?.id || '');
    setNewOrderPopupDismissedId(ord.id);
    setGrabStaffModal({ ord, mode });
  };

  const handleGrabOrder = async (ord: ServiceFinanceOrderRecord) => {
    if (grabbingOrderRef.current === ord.id) return;
    silencePartnerOrderRing(ord.id);
    stopPartnerOrderRingLoop();
    if (isPendingOrderExpired(ord)) {
      setNewOrderPopupDismissedId(ord.id);
      setIncomingToast((prev) => (prev?.id === ord.id ? null : prev));
      showConfirmFeedback(`Order #${ord.id} has expired and was removed from queue.`, true);
      return;
    }
    if (partner48hSummary.isRestricted || early48hRestricted) {
      setNewOrderPopupDismissedId(ord.id);
      showConfirmFeedback(
        partner48hSummary.restrictReason ||
          'Account Disabled / Blocked due to unpaid 48-hour company payment. Deposit payment & upload receipt to take orders.',
        true
      );
      setActiveTab('bonus');
      return;
    }
    if (isPartnerApprovalBlocked) {
      showConfirmFeedback(
        'Documents Submitted - Waiting for Admin Approval. You cannot go Online or take orders until Admin approves.',
        true
      );
      return;
    }
    if (
      isSingleOrderRideServiceKey(serviceId) &&
      activeIncompleteRideOrder &&
      activeIncompleteRideOrder.id !== ord.id
    ) {
      setNewOrderPopupDismissedId(ord.id);
      showConfirmFeedback(
        `${SINGLE_ACTIVE_ORDER_LOCK_ERROR} (Active #${activeIncompleteRideOrder.id})`,
        true
      );
      setActiveTab('order-list');
      return;
    }
    if (serviceId === 'spa' && mySpaStaff.length > 0) {
      openSpaStaffPickerForOrder(ord, 'accept');
      return;
    }
    grabbingOrderRef.current = ord.id;
    setGrabbingOrderId(ord.id);
    try {
      ensureFinanceOrderRegistered(ord);
      const partnerAliases = Array.from(
        new Set([effectivePartnerId, auth.currentUser?.uid || ''].filter(Boolean))
      );
      const res = await acceptFinanceOrderTransaction({
        orderId: ord.id,
        partnerName: effectivePartnerName,
        partnerId: partnerAliases,
        partnerMeta: {
          vehicleType: partnerVehicleType || undefined,
          vehicleLabel: partnerVehicleLabel || undefined,
          plateNumber: partnerPlateNumber || undefined,
          serviceId,
        },
      });
      if (!res.ok) {
        setIncomingToast((prev) => (prev?.id === ord.id ? null : prev));
        setNewOrderPopupDismissedId(ord.id);
        showConfirmFeedback(res.error || `Order #${ord.id} could not be confirmed.`, true);
        if (isSingleOrderRideServiceKey(serviceId)) {
          setActiveTab('order-list');
        }
        return;
      }
      if (serviceId === 'taxi') {
        updateTaxiRideStatusAdmin(ord.id, 'assigned');
      }
      if (serviceId === 'homeservices' && onUpdateHomeBookingStatus) {
        onUpdateHomeBookingStatus(ord.id, 'Scheduled');
      }
      setNewOrderPopupDismissedId(ord.id);
      setIncomingToast((prev) => (prev?.id === ord.id ? null : prev));
      window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
      const isDeliverySvc =
        (serviceId === 'eats' || serviceId === 'mart' || serviceId === 'marketplace') &&
        ord.fulfillmentType !== 'pickup';
      showConfirmFeedback(
        isDeliverySvc
          ? `Order #${ord.id} confirmed by Partner & sent to online Delivery Boy!`
          : `Order #${ord.id} confirmed! Moved to your Order List.`
      );
      setActiveTab('order-list');
    } catch (err) {
      const errMsg =
        err instanceof Error && err.message
          ? err.message
          : `Order #${ord.id} could not be confirmed right now.`;
      showConfirmFeedback(errMsg, true);
    } finally {
      grabbingOrderRef.current = null;
      setGrabbingOrderId(null);
    }
  };

  const executePassOrTimeoutPending = (
    ord: ServiceFinanceOrderRecord,
    reason: 'decline' | 'timeout',
    actionLabel: 'reject' | 'pass' | 'timeout' = reason === 'timeout' ? 'timeout' : 'pass'
  ) => {
    silencePartnerOrderRing(ord.id);
    stopPartnerOrderRingLoop();
    setNewOrderPopupDismissedId(ord.id);
    setIncomingToast((prev) => (prev?.id === ord.id ? null : prev));
    const partnerAliases = [effectivePartnerId, auth.currentUser?.uid || ''].filter(Boolean);
    void declineAndReassignServiceOrder(ord.id, effectivePartnerId, {
      partnerAliases,
      fallbackPartners: homePartnersFallback,
      reason,
    }).then((r) => {
      if (serviceId === 'homeservices' && onPartnerRejectHomeBooking) {
        onPartnerRejectHomeBooking(ord.id, {
          reason,
          reassigned: r.reassigned,
          nextPartnerId: r.order?.partnerId,
          nextPartnerName: r.order?.partnerName,
          rejectedPartnerIds: r.order?.rejectedPartnerIds,
          acceptDeadlineIso: r.order?.acceptDeadlineIso,
        });
      }
      if (reason === 'timeout') {
        onOrderConfirmed(
          r.reassigned && r.order?.partnerName
            ? `60s timeout — Order #${ord.id} automatically sent to ${r.order.partnerName}.`
            : `60s timeout — Order #${ord.id} automatically passed to next online partner.`
        );
      } else if (actionLabel === 'reject') {
        onOrderConfirmed(
          r.reassigned && r.order?.partnerName
            ? `Order #${ord.id} rejected & forwarded to ${r.order.partnerName}.`
            : `Order #${ord.id} rejected.`
        );
      } else {
        onOrderConfirmed(
          r.reassigned && r.order?.partnerName
            ? `Order #${ord.id} forwarded to ${r.order.partnerName}.`
            : `Order #${ord.id} passed permanently.`
        );
      }
    });
  };

  const handleDeclinePending = (
    ord: ServiceFinanceOrderRecord,
    actionKind: 'reject' | 'pass' = 'pass'
  ) => {
    const offerKey = getHomeOrderOfferKey(ord);
    timeoutTriggeredKeysRef.current.add(offerKey);
    executePassOrTimeoutPending(ord, 'decline', actionKind);
  };

  // Auto-forward Home Service & Taxi orders after 60 seconds if partner does not accept;
  // Spa silences ringing & closes popup after 60s alert timer (keeping order in Live Grab Queue).
  useEffect(() => {
    if (!has60sAlertTimer || !isOnline || isPartnerApprovalBlocked) return;
    const candidates = new Map<string, ServiceFinanceOrderRecord>();
    for (const { ord } of pendingOrders) {
      candidates.set(ord.id, ord);
    }
    if (
      incomingToast &&
      incomingToast.bookingStatus === 'pending' &&
      incomingToast.flowStageIndex === 0
    ) {
      candidates.set(incomingToast.id, incomingToast);
    }
    for (const ord of candidates.values()) {
      const offerKey = getHomeOrderOfferKey(ord);
      if (timeoutTriggeredKeysRef.current.has(offerKey)) continue;
      const remSec = getHomeOrderRemainingSeconds(ord);
      if (remSec <= 0) {
        timeoutTriggeredKeysRef.current.add(offerKey);
        if (hasAutoForwardTimeout) {
          executePassOrTimeoutPending(ord, 'timeout');
        } else {
          // Spa 60s alert expiry: expire & remove from Live Grab Queue + silence alerts
          silencePartnerOrderRing(ord.id);
          stopPartnerOrderRingLoop();
          markPartnerOrderAlerted(`${serviceId}:${effectivePartnerId}`, ord.id);
          snoozeOrderAlertFor60s(ord.id);
          setNewOrderPopupDismissedId(ord.id);
          setIncomingToast((prev) => (prev?.id === ord.id ? null : prev));
        }
      }
    }
  }, [
    has60sAlertTimer,
    hasAutoForwardTimeout,
    serviceId,
    effectivePartnerId,
    isOnline,
    isPartnerApprovalBlocked,
    pendingOrders,
    incomingToast,
    countdownTickMs,
  ]);

  const handleAdvanceOrder = (ord: ServiceFinanceOrderRecord, explicitNextIndex?: number) => {
    ensureFinanceOrderRegistered(ord);
    const activeSteps = getLiveTrackingStepsForService(ord.rawServiceId || ord.serviceId || serviceId);
    const maxIdx = Math.max(0, activeSteps.length - 1);
    const nextIdx =
      typeof explicitNextIndex === 'number'
        ? Math.max(0, Math.min(maxIdx, explicitNextIndex))
        : Math.min(maxIdx, ord.flowStageIndex + 1);
    const isFinal = nextIdx >= maxIdx;

    if (isFinal) {
      setPaymentModalState({
        ord,
        ...(serviceId === 'spa'
          ? {
              isSpaTimed: true,
              elapsedSec: ord.serviceStartedAtIso
                ? Math.max(0, Math.floor((Date.now() - Date.parse(ord.serviceStartedAtIso)) / 1000))
                : 0,
            }
          : {}),
      });
      return;
    }

    if (serviceId === 'spa' && nextIdx === 4) {
      const spaRes = startSpaTimedService(ord.id);
      if (!spaRes.ok) {
        onOrderConfirmed(spaRes.error || 'Could not start service.');
        return;
      }
      window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
      const baseMins = Math.max(15, ord.baseDurationMinutes || 60);
      onOrderConfirmed(
        `Service Started for #${ord.id} (${ord.customerName}) — Service Timer started (${baseMins} mins target).`
      );
      return;
    }

    const res = setOrderLiveTrackingStage(ord.id, nextIdx, {
      partnerName: effectivePartnerName,
    });
    if (!res.ok) {
      onOrderConfirmed(res.error || 'Could not update stage.');
      return;
    }
    if (serviceId === 'taxi') {
      const nextTaxiStatus: TaxiRideStatus =
        nextIdx >= 3 ? 'on_trip' : nextIdx === 2 ? 'arriving' : 'assigned';
      updateTaxiRideStatusAdmin(ord.id, nextTaxiStatus);
    }
    if (serviceId === 'homeservices' && onUpdateHomeBookingStatus) {
      const nextHomeStatus: HomeBookingStatus = nextIdx >= 2 ? 'In Progress' : 'Scheduled';
      onUpdateHomeBookingStatus(ord.id, nextHomeStatus, ord.deliveryOtp);
    }
    window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
    onOrderConfirmed(
      `Order #${ord.id} updated to ${getLiveTrackingStepLabel(
        ord.rawServiceId || ord.serviceId || serviceId,
        nextIdx,
        serviceRule.flowSteps[nextIdx] || 'Next Stage'
      )}.`
    );
  };

  const handleConfirmPaymentModal = (paymentType: CollectedPaymentType, otpCode?: string) => {
    if (!paymentModalState) return;
    const { ord, isSpaTimed, elapsedSec } = paymentModalState;
    ensureFinanceOrderRegistered(ord);

    if (isSpaTimed) {
      const res = completeSpaTimedService(ord.id, {
        elapsedSecondsOverride: elapsedSec,
        collectedPaymentType: paymentType,
        partnerName: effectivePartnerName,
      });
      if (!res.ok) {
        onOrderConfirmed(res.error || 'Could not complete Spa service.');
        return;
      }
      const settledSpaOrd = res.orders?.find((o) => o.id === ord.id);
      const spaReceived = settledSpaOrd?.amount ?? ord.amount;
      const spaEarn = res.calculatedEarning ?? settledSpaOrd?.partnerEarningAmount ?? ord.partnerEarningAmount;
      const spaComm = Math.max(0, Math.round((spaReceived - spaEarn) * 100) / 100);
      notifyPartnerServiceCompleted({
        orderId: ord.id,
        customerName: ord.customerName,
        serviceName: meta.shortName,
        earningText: spaReceived ? formatPrice(spaReceived) : undefined,
        soundEnabled: partnerNotifSoundEnabled,
      });
      setPaymentModalState(null);
      window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
      onOrderConfirmed(
        `Service completed! Total Received: +${formatPrice(spaReceived)} | Company Commission: -${formatPrice(spaComm)} | Your Net Earning: ${formatPrice(spaEarn)}`
      );
      return;
    }

    const res = completeFinanceOrderWithPayment({
      orderId: ord.id,
      collectedPaymentType: paymentType,
      otpCode: otpCode || (otpInputs[ord.id] || '').trim() || undefined,
      partnerName: effectivePartnerName,
    });
    if (!res.ok) {
      onOrderConfirmed(res.error || 'Verify OTP before completing.');
      return;
    }
    if (serviceId === 'taxi') {
      updateTaxiRideStatusAdmin(ord.id, 'completed');
    }
    if (serviceId === 'homeservices' && onUpdateHomeBookingStatus) {
      onUpdateHomeBookingStatus(ord.id, 'Completed', otpCode || (otpInputs[ord.id] || '').trim() || undefined);
    }
    const finalTotal = res.order?.amount ?? ord.amount;
    const finalComm = res.order?.eatsCommissionAmount ?? ord.eatsCommissionAmount ?? 0;
    const finalEarn = Math.max(0, Math.round((finalTotal - finalComm) * 100) / 100);
    notifyPartnerServiceCompleted({
      orderId: ord.id,
      customerName: ord.customerName,
      serviceName: meta.shortName,
      earningText: finalTotal ? formatPrice(finalTotal) : undefined,
      soundEnabled: partnerNotifSoundEnabled,
    });
    setPaymentModalState(null);
    window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
    onOrderConfirmed(
      `Order #${ord.id} Completed! Total Received: +${formatPrice(finalTotal)} | Company Commission: -${formatPrice(finalComm)} | Your Net Earning: ${formatPrice(finalEarn)}`
    );
  };

  const handleCancelActiveOrder = (ordId: string) => {
    const cleanReason = cancelReason.trim() || 'Cancelled by Partner';
    cancelFinanceOrder({
      orderId: ordId,
      cancelledBy: 'partner',
      reason: cleanReason,
    });
    if (serviceId === 'taxi') {
      updateTaxiRideStatusAdmin(ordId, 'cancelled');
    }
    if (serviceId === 'homeservices' && onUpdateHomeBookingStatus) {
      onUpdateHomeBookingStatus(ordId, 'Cancelled');
    }
    setCancellingId(null);
    setCancelReason('');
    onOrderConfirmed(`Order #${ordId} cancelled.`);
  };

  const claimedTotalBonus = useMemo(
    () => bonusClaims.reduce((s, c) => s + Number(c.amount || 0), 0),
    [bonusClaims]
  );

  const handleClaimMilestoneBonus = (tier: (typeof BONUS_MILESTONES)[number]) => {
    if (completedCount < tier.targetOrders) return;
    if (bonusClaims.some((c) => c.tierId === tier.id)) return;
    const entry: PartnerBonusClaimRecord = {
      id: `BNS-${Date.now().toString().slice(-5)}`,
      tierId: tier.id,
      title: tier.title,
      amount: tier.rewardAed,
      claimedAt: new Date().toLocaleDateString(),
    };
    const next = saveBonusClaim(bonusScopeKey, entry);
    setBonusClaims(next);
    onOrderConfirmed(`${tier.title} bonus (${formatPrice(tier.rewardAed)}) credited!`);
  };

  const allSpaCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushCat = (cat?: string) => {
      const clean = (cat || '').trim();
      if (!clean) return;
      const k = clean.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      list.push(clean);
    };
    SPA_DEFAULT_CATEGORIES.forEach((c) => pushCat(c));
    customSpaCategories.forEach((c) => pushCat(c));
    if (serviceId === 'spa') {
      catalogItems.forEach((item) => pushCat(item.category));
    }
    return list;
  }, [customSpaCategories, catalogItems, serviceId]);

  const handleSaveCustomSpaCategory = () => {
    const clean = customCategoryInput.trim();
    if (!clean) {
      onOrderConfirmed('Apni Category ka naam likhein.');
      return;
    }
    const next = saveSpaCustomCategory(clean);
    setCustomSpaCategories(next);
    setNewItemCategory(clean);
    setCustomCategoryInput('');
    setShowCustomCategoryBox(false);
    onOrderConfirmed(`Custom Category "${clean}" saved & selected!`);
  };

  const selectedSavedPayoutAccount = useMemo(
    () =>
      savedPayoutAccounts.find((a) => a.id === selectedSavedAccountId) ||
      savedPayoutAccounts.find((a) => a.isDefault) ||
      savedPayoutAccounts[0] ||
      null,
    [savedPayoutAccounts, selectedSavedAccountId]
  );

  const bankSelectOptions = useMemo(() => {
    const base =
      payoutFormType === 'Bank Account'
        ? [countryPay.primaryBank, ...UAE_AND_COMMON_BANKS]
        : [countryPay.primaryMobile, ...MOBILE_PAY_PROVIDERS];
    return Array.from(new Set(base.map((x) => x.trim()).filter(Boolean)));
  }, [payoutFormType, countryPay.primaryBank, countryPay.primaryMobile]);

  const handleCopyCompanyIban = (accountId: string, textToCopy: string, label: string) => {
    const clean = textToCopy.trim();
    if (!clean) {
      onOrderConfirmed('No IBAN or account number available to copy.');
      return;
    }
    const markCopied = () => {
      setCopiedBankAccountId(accountId);
      window.setTimeout(() => {
        setCopiedBankAccountId((prev) => (prev === accountId ? null : prev));
      }, 2000);
      onOrderConfirmed(`${label} copied: ${clean}`);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(clean).then(markCopied).catch(() => {
        try {
          const ta = document.createElement('textarea');
          ta.value = clean;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          markCopied();
        } catch {
          onOrderConfirmed(`Copy manually: ${clean}`);
        }
      });
    } else {
      onOrderConfirmed(`Account IBAN: ${clean}`);
    }
  };

  const openAddPayoutAccountForm = () => {
    setEditingPayoutAccountId(null);
    setPayoutFormType('Bank Account');
    setPayoutFormBankPreset(countryPay.primaryBank || 'Emirates NBD');
    setPayoutFormCustomBank('');
    setPayoutFormHolder(accountHolderName || effectivePartnerName);
    setPayoutFormIban('');
    setPayoutFormMobile(mobilePayNumber || effectivePartnerMobile);
    setShowPayoutAccountForm(true);
  };

  const openEditPayoutAccountForm = (acc: PartnerSavedPayoutAccount) => {
    setEditingPayoutAccountId(acc.id);
    setPayoutFormType(acc.type);
    const knownList =
      acc.type === 'Bank Account'
        ? [countryPay.primaryBank, ...UAE_AND_COMMON_BANKS]
        : [countryPay.primaryMobile, ...MOBILE_PAY_PROVIDERS];
    const isKnown = knownList.some((k) => k.toLowerCase() === acc.bankName.toLowerCase());
    if (isKnown) {
      setPayoutFormBankPreset(acc.bankName);
      setPayoutFormCustomBank('');
    } else {
      setPayoutFormBankPreset(acc.type === 'Bank Account' ? 'Other Bank' : 'Other Mobile Pay');
      setPayoutFormCustomBank(acc.bankName);
    }
    setPayoutFormHolder(acc.holderName);
    setPayoutFormIban(acc.accountNumber);
    setPayoutFormMobile(acc.mobileNumber);
    setShowPayoutAccountForm(true);
  };

  const handleSavePayoutAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const isOther =
      payoutFormBankPreset === 'Other Bank' || payoutFormBankPreset === 'Other Mobile Pay';
    const resolvedBankName = (isOther ? payoutFormCustomBank : payoutFormBankPreset).trim();
    const resolvedHolder = payoutFormHolder.trim() || effectivePartnerName;
    const resolvedIban = payoutFormIban.trim();
    const resolvedMobile = payoutFormMobile.trim();

    if (!resolvedBankName) {
      onOrderConfirmed('Select or enter Bank / Mobile Pay name.');
      return;
    }
    if (payoutFormType === 'Bank Account' && !resolvedIban) {
      onOrderConfirmed('Enter Account Number or IBAN.');
      return;
    }
    if (payoutFormType === 'Mobile Pay' && !resolvedMobile && !resolvedIban) {
      onOrderConfirmed('Enter Mobile Number for Mobile Pay.');
      return;
    }

    const entryId = editingPayoutAccountId || `pa-${Date.now().toString().slice(-6)}`;
    let nextList: PartnerSavedPayoutAccount[];
    if (editingPayoutAccountId) {
      nextList = savedPayoutAccounts.map((item) =>
        item.id === editingPayoutAccountId
          ? {
              ...item,
              type: payoutFormType,
              bankName: resolvedBankName,
              holderName: resolvedHolder,
              accountNumber: resolvedIban,
              mobileNumber: resolvedMobile,
            }
          : item
      );
    } else {
      const shouldBeDefault = savedPayoutAccounts.length === 0;
      const newEntry: PartnerSavedPayoutAccount = {
        id: entryId,
        type: payoutFormType,
        bankName: resolvedBankName,
        holderName: resolvedHolder,
        accountNumber: resolvedIban,
        mobileNumber: resolvedMobile,
        isDefault: shouldBeDefault,
        createdAt: new Date().toLocaleDateString(),
      };
      nextList = [newEntry, ...savedPayoutAccounts];
    }

    writeSavedPayoutAccounts(bonusScopeKey, nextList);
    setSavedPayoutAccounts(nextList);
    setSelectedSavedAccountId(entryId);
    setShowPayoutAccountForm(false);
    setEditingPayoutAccountId(null);

    const savedRec = nextList.find((x) => x.id === entryId);
    const bankAccFromList =
      (savedRec?.type === 'Bank Account' ? savedRec : undefined) ||
      nextList.find((x) => x.type === 'Bank Account' && x.isDefault) ||
      nextList.find((x) => x.type === 'Bank Account');
    const mobileAccFromList =
      (savedRec?.type === 'Mobile Pay' ? savedRec : undefined) ||
      nextList.find((x) => x.type === 'Mobile Pay' && x.isDefault) ||
      nextList.find((x) => x.type === 'Mobile Pay');

    if (matchedAccount) {
      const shouldPromoteToPrimary =
        Boolean(savedRec?.isDefault) ||
        nextList.length === 1 ||
        (savedRec?.type === 'Bank Account' &&
          !(matchedAccount.registrationProfile?.bankDetails?.iban ||
            matchedAccount.registrationProfile?.bankDetails?.accountNumber));

      const nextBankPatch = bankAccFromList
        ? {
            bankName: bankAccFromList.bankName,
            accountHolderName: bankAccFromList.holderName,
            accountNumber: bankAccFromList.accountNumber || accountNumber,
            iban: bankAccFromList.accountNumber || iban,
          }
        : undefined;

      const updatedAcc = updatePartnerPaymentSettings(matchedAccount.id, {
        savedPayoutAccounts: nextList,
        ...(bankAccFromList ? { hasBankAccount: true } : {}),
        ...(shouldPromoteToPrimary && savedRec
          ? {
              defaultPayoutMethod: savedRec.type === 'Bank Account' ? 'bank' : 'mobile',
            }
          : {}),
        ...(mobileAccFromList
          ? {
              mobilePaymentMethod: mobileAccFromList.bankName,
              mobilePaymentNumber: mobileAccFromList.mobileNumber || mobileAccFromList.accountNumber || mobilePayNumber,
            }
          : {}),
        applePayAccount,
        ...(nextBankPatch ? { bankDetails: nextBankPatch } : {}),
      });
      if (bankAccFromList) {
        setHasBankAccount(true);
        setBankName(bankAccFromList.bankName);
        setAccountHolderName(bankAccFromList.holderName);
        setAccountNumber(bankAccFromList.accountNumber);
        setIban(bankAccFromList.accountNumber);
      }
      if (mobileAccFromList) {
        setMobilePayApp(mobileAccFromList.bankName);
        setMobilePayNumber(mobileAccFromList.mobileNumber || mobileAccFromList.accountNumber || mobilePayNumber);
      }
      if (updatedAcc) {
        void syncPartnerAccountToServer({
          id: updatedAcc.id,
          serviceId: updatedAcc.serviceId,
          name: updatedAcc.name,
          phone: updatedAcc.mobile,
          email: updatedAcc.email,
          countryCode: updatedAcc.countryCode,
          registrationProfile: updatedAcc.registrationProfile,
        });
      }
    }

    onOrderConfirmed(
      editingPayoutAccountId
        ? `Updated ${resolvedBankName} payout account.`
        : `Saved ${resolvedBankName} to My Withdraw Accounts.`
    );
  };

  const handleSetDefaultPayoutAccount = (accId: string) => {
    const nextList = savedPayoutAccounts.map((item) => ({
      ...item,
      isDefault: item.id === accId,
    }));
    writeSavedPayoutAccounts(bonusScopeKey, nextList);
    setSavedPayoutAccounts(nextList);
    setSelectedSavedAccountId(accId);

    const target = nextList.find((x) => x.id === accId);
    if (target && matchedAccount) {
      const updatedAcc = updatePartnerPaymentSettings(matchedAccount.id, {
        savedPayoutAccounts: nextList,
        ...(target.type === 'Bank Account' ? { hasBankAccount: true } : {}),
        defaultPayoutMethod: target.type === 'Bank Account' ? 'bank' : 'mobile',
        mobilePaymentMethod: target.type === 'Mobile Pay' ? target.bankName : mobilePayApp,
        mobilePaymentNumber: target.mobileNumber || mobilePayNumber,
        applePayAccount,
        bankDetails: {
          bankName: target.type === 'Bank Account' ? target.bankName : bankName,
          accountHolderName: target.holderName,
          accountNumber: target.accountNumber || accountNumber,
          iban: target.accountNumber || iban,
        },
      });
      if (updatedAcc) {
        void syncPartnerAccountToServer({
          id: updatedAcc.id,
          serviceId: updatedAcc.serviceId,
          name: updatedAcc.name,
          phone: updatedAcc.mobile,
          email: updatedAcc.email,
          countryCode: updatedAcc.countryCode,
          registrationProfile: updatedAcc.registrationProfile,
        });
      }
    }
    if (target) {
      onOrderConfirmed(`${target.bankName} set as Default withdraw account.`);
    }
  };

  const handleDeletePayoutAccount = (accId: string) => {
    const filtered = savedPayoutAccounts.filter((item) => item.id !== accId);
    if (filtered.length > 0 && !filtered.some((item) => item.isDefault)) {
      filtered[0] = { ...filtered[0], isDefault: true };
    }
    writeSavedPayoutAccounts(bonusScopeKey, filtered);
    setSavedPayoutAccounts(filtered);
    if (selectedSavedAccountId === accId) {
      setSelectedSavedAccountId(filtered[0]?.id || '');
    }
    if (editingPayoutAccountId === accId) {
      setEditingPayoutAccountId(null);
      setShowPayoutAccountForm(false);
    }
    if (matchedAccount) {
      const updatedAcc = updatePartnerPaymentSettings(matchedAccount.id, {
        savedPayoutAccounts: filtered,
      });
      if (updatedAcc) {
        void syncPartnerAccountToServer({
          id: updatedAcc.id,
          serviceId: updatedAcc.serviceId,
          name: updatedAcc.name,
          phone: updatedAcc.mobile,
          email: updatedAcc.email,
          countryCode: updatedAcc.countryCode,
          registrationProfile: updatedAcc.registrationProfile,
        });
      }
    }
    onOrderConfirmed('Withdraw account deleted.');
  };

  const handleSubmitWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onOrderConfirmed('Enter a valid withdrawal amount.');
      return;
    }
    const maxWithdrawableBalance = Math.max(
      walletSummary.availableWallet,
      Math.round(
        (walletSummary.combinedAllMethodsBalance +
          claimedTotalBonus +
          (serviceId === 'taxi' ? taxiRefProfile.totalEarnedAed : 0)) *
          100
      ) / 100
    );
    if (amt > maxWithdrawableBalance) {
      onOrderConfirmed('Amount exceeds available net balance after Company Balance auto-cut.');
      return;
    }

    const activeSaved = selectedSavedPayoutAccount;
    if (savedPayoutAccounts.length > 0 && !activeSaved) {
      onOrderConfirmed('Select a saved account for withdrawal.');
      return;
    }

    const destinationType: 'Bank' | 'Mobile Pay' = activeSaved
      ? activeSaved.type === 'Bank Account'
        ? 'Bank'
        : 'Mobile Pay'
      : withdrawMethod;
    const providerName = activeSaved
      ? activeSaved.bankName
      : withdrawProvider || (withdrawMethod === 'Bank' ? countryPay.primaryBank : countryPay.primaryMobile);
    const accountDetail = activeSaved
      ? activeSaved.type === 'Bank Account'
        ? `${maskPayoutAccountNumber(activeSaved.accountNumber)} (${activeSaved.holderName})`
        : `${activeSaved.mobileNumber || maskPayoutAccountNumber(activeSaved.accountNumber)} (${activeSaved.holderName})`
      : withdrawAccountDetail || accountNumber || mobilePayNumber || effectivePartnerMobile;

    submitPartnerWithdrawal({
      serviceId: financeServiceId,
      rawServiceId: serviceId,
      partnerId: effectivePartnerId,
      partnerName: effectivePartnerName,
      partnerMobile: effectivePartnerMobile || matchedAccount?.whatsappNumber || '',
      partnerEmail:
        partnerSession?.email ||
        matchedAccount?.email ||
        matchedAccount?.registrationProfile?.email ||
        homeUserProfile?.email ||
        '',
      partnerIdNumber:
        matchedAccount?.registrationProfile?.idNumber ||
        matchedAccount?.vehicleDetails?.idNumber ||
        session.customer?.idNumber ||
        '',
      countryCode: partnerCountryCode,
      amount: amt,
      destinationType,
      providerName,
      accountDetail,
    });
    setWithdrawAmount('');
    onOrderConfirmed(`Withdrawal request for ${formatPrice(amt)} to ${providerName} submitted.`);
  };

  const hasRunningSpaTimer =
    serviceId === 'spa' &&
    serviceOrders.some(
      (o) =>
        o.flowStageIndex === 4 &&
        Boolean(o.serviceStartedAtIso) &&
        !o.serviceTimeCompletedAtIso &&
        !o.serviceCompletedAtIso &&
        o.bookingStatus !== 'cancelled' &&
        o.bookingStatus !== 'completed'
    );
  useEffect(() => {
    if (!hasRunningSpaTimer) return;
    const id = window.setInterval(() => setTimerNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRunningSpaTimer]);

  // Monitor Spa Service Timers for 5-Min Warning and Automatic Time Completion (Ring + Vibrate + Push + Popup)
  useEffect(() => {
    if (serviceId !== 'spa') return;
    for (const ord of serviceOrders) {
      if (
        ord.flowStageIndex !== 4 ||
        !ord.serviceStartedAtIso ||
        ord.serviceCompletedAtIso ||
        ord.bookingStatus === 'cancelled' ||
        ord.bookingStatus === 'completed'
      ) {
        continue;
      }
      const baseMins = Math.max(15, ord.baseDurationMinutes || 60);
      const plannedSec = baseMins * 60;
      const elapsedSec = Math.max(
        0,
        Math.floor((timerNowMs - Date.parse(ord.serviceStartedAtIso)) / 1000)
      );

      // 5-Minute Remaining Warning
      if (
        !ord.serviceTimeCompletedAtIso &&
        plannedSec > 300 &&
        elapsedSec >= plannedSec - 300 &&
        elapsedSec < plannedSec &&
        !warnedFiveMinOrdersRef.current.has(ord.id)
      ) {
        warnedFiveMinOrdersRef.current.add(ord.id);
        playSpaFiveMinWarningChime();
        triggerPartnerPushNotification({
          title: `5 Minutes Remaining - #${ord.id}`,
          body: `5 Minutes Remaining - #${ord.id} (${ord.customerName} · ${baseMins} mins)`,
          orderId: `5min-${ord.id}`,
        });
        onOrderConfirmed(`5 Minutes Remaining - #${ord.id} (${ord.customerName})`);
      }

      // Auto-Stop & Ring when Service Duration Reaches 100%
      if (
        (elapsedSec >= plannedSec || Boolean(ord.serviceTimeCompletedAtIso)) &&
        !completedAlarmOrdersRef.current.has(ord.id)
      ) {
        completedAlarmOrdersRef.current.add(ord.id);
        if (!ord.serviceTimeCompletedAtIso) {
          markSpaServiceTimeCompleted(ord.id);
        }
        const therapistDisplay = ord.therapistName || 'Therapist';
        startSpaAlarmRingLoop(10000);
        triggerPartnerPushNotification({
          title: `Service Time Completed - #${ord.id}`,
          body: `Service Time Completed - #${ord.id} - ${therapistDisplay} - ${baseMins} mins Complete - Please Tap Complete Service`,
          orderId: `time-done-${ord.id}`,
        });
        onOrderConfirmed(
          `Service Time Completed - #${ord.id} - ${therapistDisplay} - ${baseMins} mins Complete`
        );
        setTimeCompletedPopupOrder(ord);
      }
    }
  }, [serviceId, serviceOrders, timerNowMs, onOrderConfirmed]);

  useEffect(() => () => stopSpaAlarmRingLoop(), []);

  const partnerGroupChatFallbackRooms = useMemo(
    () =>
      serviceOrders.map((o) => {
        const disp = deliveryStore.dispatchOrders[o.id];
        const hasAcceptedRider =
          Boolean(disp?.assignedRiderId && disp.stage !== 'awaiting_store') ||
          Boolean(o.assignedRiderId && o.deliveryDispatchStatus !== 'awaiting_store');
        return {
          orderId: o.id,
          serviceId: o.rawServiceId || o.serviceId || serviceId,
          customerName: o.customerName || 'Customer',
          customerPhone: o.customerPhone,
          customerPhoto: o.customerPhoto || undefined,
          partnerId: o.partnerId || effectivePartnerId,
          partnerName: o.partnerName || effectivePartnerName,
          partnerPhoto: partnerSession?.photoUrl || undefined,
          riderId: hasAcceptedRider ? (disp?.assignedRiderId || o.assignedRiderId) : undefined,
          riderName: hasAcceptedRider ? (disp?.assignedRiderName || o.assignedRiderName) : undefined,
          riderMobile: hasAcceptedRider ? (disp?.assignedRiderMobile || o.assignedRiderMobile) : undefined,
          orderSummary: o.summary,
          orderStatus: o.flowStageLabel || o.bookingStatus || 'Active Order',
          countryCode: o.countryCode || selectedCountry.code,
        };
      }),
    [
      serviceOrders,
      deliveryStore.dispatchOrders,
      serviceId,
      effectivePartnerId,
      effectivePartnerName,
      partnerSession?.photoUrl,
      selectedCountry.code,
    ]
  );

  const partnerGroupChatFallbackOrderIds = useMemo(
    () => partnerGroupChatFallbackRooms.map((r) => r.orderId).filter(Boolean),
    [partnerGroupChatFallbackRooms]
  );
  const { totalUnread: partnerUnreadChatCount } = useOrderChatUnreadCounts(
    'partner',
    effectivePartnerId,
    serviceId,
    {
      partnerIdFilter: effectivePartnerId,
      partnerNameFilter: effectivePartnerName,
      fallbackOrderIds: partnerGroupChatFallbackOrderIds,
      initialOrderId: partnerChatOrderId,
    }
  );

  const compressUploadImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.onload = () => {
        const raw = typeof reader.result === 'string' ? reader.result : '';
        if (!raw) {
          reject(new Error('Empty image'));
          return;
        }
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 960;
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(raw);
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          } catch {
            resolve(raw);
          }
        };
        img.onerror = () => resolve(raw);
        img.src = raw;
      };
      reader.readAsDataURL(file);
    });

  const handlePartnerPhotoUpload = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await compressUploadImage(file);
      setPartnerAvatarPreview(dataUrl);
      updateActivePartnerPhoto(effectivePartnerId, serviceId, dataUrl);
      try {
        window.localStorage.setItem(`sc_partner_avatar_${serviceId}_${effectivePartnerId}`, dataUrl);
      } catch {
        // ignore storage quota errors
      }
      onOrderConfirmed('Partner profile photo updated.');
    } catch {
      onOrderConfirmed('Could not upload photo. Please try another image.');
    }
  };

  const handleServicePhotoUpload = async (filesInput?: FileList | File[] | null) => {
    const files = filesInput ? Array.from(filesInput) : [];
    const targetSlot = serviceSlotIndexRef.current;
    serviceSlotIndexRef.current = null;
    if (files.length === 0) return;
    try {
      const uploaded: string[] = [];
      for (const f of files.slice(0, maxMenuPhotos)) {
        try {
          uploaded.push(await compressUploadImage(f));
        } catch {
          // skip unreadable file
        }
      }
      if (uploaded.length === 0) {
        onOrderConfirmed('Could not load service photo.');
        return;
      }
      setNewItemPhotos((prev) => {
        if (typeof targetSlot === 'number' && targetSlot >= 0 && targetSlot < maxMenuPhotos && uploaded.length === 1) {
          const copy = [...prev];
          if (targetSlot < copy.length) {
            copy[targetSlot] = uploaded[0];
          } else {
            copy.push(uploaded[0]);
          }
          return copy.slice(0, maxMenuPhotos);
        }
        return [...prev, ...uploaded].slice(0, maxMenuPhotos);
      });
    } catch {
      onOrderConfirmed('Could not load service photo.');
    }
  };

  const handleStaffPhotoUpload = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await compressUploadImage(file);
      setStaffPhoto(dataUrl);
    } catch {
      onOrderConfirmed('Could not load staff photo.');
    }
  };

  const resetStaffForm = () => {
    setEditingStaffId(null);
    setStaffPhoto('');
    setStaffName('');
    setStaffGender('Female');
    setStaffRole('Massage Therapist');
    setStaffExp('5 Years Exp.');
    setStaffAvailable(true);
    setShowAddStaffForm(false);
  };

  const handleSaveStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = staffName.trim();
    if (!cleanName) {
      onOrderConfirmed('Please enter Staff Full Name.');
      return;
    }
    const staffObj: PartnerSpaStaffMember = {
      id: editingStaffId || `staff-${Date.now().toString(36)}`,
      partnerId: effectivePartnerId,
      name: cleanName,
      gender: staffGender,
      role: staffRole.trim() || 'Massage Therapist',
      experience: staffExp.trim() || '3 Years Exp.',
      photoUrl: staffPhoto || undefined,
      available: staffAvailable,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    upsertPartnerSpaStaff(staffObj);
    resetStaffForm();
    onOrderConfirmed(`Staff "${cleanName}" saved to My Staff / My Team!`);
  };

  const handleSaveShopProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanShopName = shopNameInput.trim();
    const cleanShopAddr = shopAddressInput.trim();
    if (!cleanShopName) {
      onOrderConfirmed('Please enter your Shop / Business Name.');
      return;
    }
    const validCity =
      partnerCountryCities.find((c) => c.name === shopCityInput)?.name ||
      partnerCountryCities[0]?.name ||
      '';
    const targetPartnerId = matchedAccount?.id || effectivePartnerId;
    const updatedAcc = updatePartnerShopProfile(targetPartnerId, serviceId, {
      businessName: cleanShopName,
      fullAddress: cleanShopAddr,
      city: validCity,
      openTime: shopOpenTime.trim() || '09:00 AM',
      closeTime: shopCloseTime.trim() || '10:00 PM',
    });
    if (!updatedAcc) {
      onOrderConfirmed('Could not save shop profile. Please try again.');
      return;
    }
    shopFormDirtyRef.current = false;
    setShopNameInput(cleanShopName);
    setShopAddressInput(cleanShopAddr);
    setShopCityInput(validCity);
    syncPartnerAccountToServer({
      id: updatedAcc.id,
      serviceId: updatedAcc.serviceId,
      name: cleanShopName,
      phone: updatedAcc.mobile,
      email: updatedAcc.email,
      photoUrl: updatedAcc.photoUrl,
      countryCode: updatedAcc.countryCode,
      city: validCity,
      address: cleanShopAddr,
      vehicleDetails: updatedAcc.vehicleDetails,
      registrationProfile: updatedAcc.registrationProfile,
      approvalStatus: updatedAcc.approvalStatus || 'approved',
      isOnline,
    });
    void upsertPartnerDirectoryToFirestore({
      partnerId: updatedAcc.id,
      serviceId,
      name: cleanShopName,
      businessName: cleanShopName,
      city: validCity,
      area: cleanShopAddr,
      countryCode: partnerCountryCode,
      approvalStatus: 'approved',
      isOnline,
    });
    setAccountTick((t) => t + 1);
    onOrderConfirmed(`Shop name "${cleanShopName}" and address updated successfully!`);
  };

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(deliveryDocsStorageKey);
      if (raw) {
        setLocalDeliveryDocs(
          JSON.parse(raw) as {
            riderLicense?: UploadedMediaAsset;
            bikePapers?: UploadedMediaAsset;
            foodSafety?: UploadedMediaAsset;
          }
        );
      } else {
        setLocalDeliveryDocs({});
      }
    } catch {
      setLocalDeliveryDocs({});
    }
  }, [deliveryDocsStorageKey]);

  const savedRiderLicenseAsset: UploadedMediaAsset | undefined =
    serviceId === 'eats'
      ? matchedAccount?.registrationProfile?.eatsDetails?.riderLicensePhoto?.url
        ? matchedAccount.registrationProfile.eatsDetails.riderLicensePhoto
        : localDeliveryDocs.riderLicense
      : serviceId === 'mart'
        ? matchedAccount?.registrationProfile?.martDetails?.riderLicensePhoto?.url
          ? matchedAccount.registrationProfile.martDetails.riderLicensePhoto
          : localDeliveryDocs.riderLicense
        : undefined;

  const savedBikePapersAsset: UploadedMediaAsset | undefined =
    serviceId === 'eats'
      ? matchedAccount?.registrationProfile?.eatsDetails?.bikePapersPhoto?.url
        ? matchedAccount.registrationProfile.eatsDetails.bikePapersPhoto
        : localDeliveryDocs.bikePapers
      : serviceId === 'mart'
        ? matchedAccount?.registrationProfile?.martDetails?.bikePapersPhoto?.url
          ? matchedAccount.registrationProfile.martDetails.bikePapersPhoto
          : localDeliveryDocs.bikePapers
        : undefined;

  const savedFoodSafetyAsset: UploadedMediaAsset | undefined =
    serviceId === 'eats'
      ? matchedAccount?.registrationProfile?.eatsDetails?.foodLicensePhoto?.url
        ? matchedAccount.registrationProfile.eatsDetails.foodLicensePhoto
        : localDeliveryDocs.foodSafety
      : serviceId === 'mart'
        ? matchedAccount?.registrationProfile?.martDetails?.foodLicensePhoto?.url
          ? matchedAccount.registrationProfile.martDetails.foodLicensePhoto
          : localDeliveryDocs.foodSafety
        : undefined;

  const persistDeliveryDocAsset = (
    slot: 'riderLicense' | 'bikePapers' | 'foodSafety',
    asset: UploadedMediaAsset
  ) => {
    setLocalDeliveryDocs((prev) => {
      const next = { ...prev, [slot]: asset };
      try {
        window.localStorage.setItem(deliveryDocsStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });

    if (!matchedAccount || (serviceId !== 'eats' && serviceId !== 'mart')) {
      return;
    }

    const rp = matchedAccount.registrationProfile;
    const fieldName =
      slot === 'riderLicense'
        ? 'riderLicensePhoto'
        : slot === 'bikePapers'
          ? 'bikePapersPhoto'
          : 'foodLicensePhoto';
    const docKey =
      slot === 'riderLicense'
        ? 'driving_license_front'
        : slot === 'bikePapers'
          ? 'bike_papers'
          : 'food_safety_certificate';
    const emptyFallback: UploadedMediaAsset = { url: '', filePath: '' };
    const profilePatch: Partial<PartnerRegistrationProfile> =
      serviceId === 'eats'
        ? {
            eatsDetails: {
              ...(rp?.eatsDetails ?? {
                restaurantName: effectivePartnerName,
                logo: emptyFallback,
                photos: [],
                tradeLicenseNumber: rp?.idNumber || '',
                tradeLicenseExpiryDate: rp?.idExpiryDate || '',
                tradeLicensePhoto: rp?.tradeLicensePhoto || emptyFallback,
                foodLicensePhoto: emptyFallback,
                menuList: [],
                openTime: shopOpenTime || '09:00',
                closeTime: shopCloseTime || '23:00',
                deliveryAvailable: 'Yes',
                deliveryRadiusKm: 15,
                address: shopAddressInput || '',
              }),
              [fieldName]: asset,
              ...(slot === 'foodSafety' ? { foodSafetyHasCertificate: Boolean(asset.url) } : {}),
            },
            ...(asset.url
              ? {
                  documentStatuses: {
                    ...(rp?.documentStatuses || {}),
                    [docKey]: {
                      status: rp?.documentStatuses?.[docKey]?.status || 'pending',
                      downloadUrl: asset.firebaseUrl || asset.url,
                      storagePath: asset.storagePath || asset.filePath,
                    },
                  },
                }
              : {}),
          }
        : {
            martDetails: {
              ...(rp?.martDetails ?? {
                storeName: effectivePartnerName,
                logo: emptyFallback,
                photos: [],
                tradeLicenseNumber: rp?.idNumber || '',
                tradeLicenseExpiryDate: rp?.idExpiryDate || '',
                tradeLicensePhoto: rp?.tradeLicensePhoto || emptyFallback,
                foodLicensePhoto: emptyFallback,
                address: shopAddressInput || '',
                openTime: shopOpenTime || '08:00',
                closeTime: shopCloseTime || '23:00',
                categories: ['Grocery'],
                deliveryType: 'Delivery Available',
              }),
              [fieldName]: asset,
              ...(slot === 'foodSafety' ? { foodSafetyHasCertificate: Boolean(asset.url) } : {}),
            },
            ...(asset.url
              ? {
                  documentStatuses: {
                    ...(rp?.documentStatuses || {}),
                    [docKey]: {
                      status: rp?.documentStatuses?.[docKey]?.status || 'pending',
                      downloadUrl: asset.firebaseUrl || asset.url,
                      storagePath: asset.storagePath || asset.filePath,
                    },
                  },
                }
              : {}),
          };

    const updatedAcc = updatePartnerProfileAndDocs(matchedAccount.id, profilePatch);
    if (updatedAcc) {
      void syncPartnerAccountToServer({
        id: updatedAcc.id,
        serviceId: updatedAcc.serviceId,
        name: updatedAcc.name,
        phone: updatedAcc.mobile,
        email: updatedAcc.email,
        photoUrl: updatedAcc.photoUrl,
        countryCode: updatedAcc.countryCode,
        vehicleDetails: updatedAcc.vehicleDetails,
        registrationProfile: updatedAcc.registrationProfile,
        approvalStatus: updatedAcc.approvalStatus || 'approved',
        isOnline,
      });
    }
    setAccountTick((t) => t + 1);
  };

  const handleDeliveryDocUpload = async (
    slot: 'riderLicense' | 'bikePapers' | 'foodSafety',
    file?: File
  ) => {
    if (!file) return;
    const docKey =
      slot === 'riderLicense'
        ? 'driving_license_front'
        : slot === 'bikePapers'
          ? 'bike_papers'
          : 'food_safety_certificate';
    const docName = `${docKey}.jpg`;
    const label =
      slot === 'riderLicense'
        ? 'Rider / Driving License'
        : slot === 'bikePapers'
          ? 'Bike Papers / Registration'
          : 'Food Safety Certificate Photo';

    setDeliveryDocUploadState((prev) => ({
      ...prev,
      [slot]: { uploading: true, percent: 10 },
    }));

    try {
      const compressed = await compressPartnerPhoto(file, {
        maxDim: PARTNER_PHOTO_MAX_DIM,
        maxBytes: PARTNER_PHOTO_MAX_BYTES,
        originalBytesHint: file.size,
        onProgress: (pct) => {
          setDeliveryDocUploadState((prev) => ({
            ...prev,
            [slot]: { uploading: true, percent: Math.min(24, pct) },
          }));
        },
      });

      const res = await uploadPartnerDocumentPhotoToFirebase({
        partnerId: effectivePartnerId,
        serviceId,
        docKey,
        documentName: docName,
        label,
        source: compressed.dataUrl,
        originalBytesHint: file.size,
        onProgress: (pct) => {
          setDeliveryDocUploadState((prev) => ({
            ...prev,
            [slot]: {
              uploading: true,
              percent: pct,
              sizeNotice: compressed.sizeMessage,
            },
          }));
        },
      });

      const quality = await analyzeImageFileQuality(file, compressed.dataUrl);
      const expectedPath = buildPartnerStoragePath(effectivePartnerId, serviceId, docName);
      const finalUrl = res.ok && res.downloadUrl ? res.downloadUrl : compressed.dataUrl;
      const finalPath = res.ok && res.storagePath ? res.storagePath : expectedPath;
      const nextAsset: UploadedMediaAsset = {
        url: finalUrl,
        filePath: finalPath,
        ...(res.ok && res.downloadUrl
          ? { firebaseUrl: res.downloadUrl, storagePath: finalPath, firebaseLinked: true }
          : { storagePath: finalPath, firebaseLinked: false }),
        originalBytes: res.originalBytes ?? compressed.originalBytes,
        compressedBytes: res.compressedBytes ?? compressed.compressedBytes,
        sizeSummary: res.sizeNotice || compressed.sizeMessage,
        width: quality.width,
        height: quality.height,
        blurScore: quality.blurScore,
      };

      persistDeliveryDocAsset(slot, nextAsset);
      if (autoVerifyDocsEnabled && matchedAccount) {
        void runAutoVerifyDocumentsOnServer({
          role: 'partner',
          userId: matchedAccount.id,
          serviceId: matchedAccount.serviceId,
          name: matchedAccount.name,
          mobile: matchedAccount.mobile,
          countryCode: matchedAccount.countryCode,
          documents: buildPartnerAutoVerifyDocs(matchedAccount),
          registrationProfile: matchedAccount.registrationProfile,
        }).then((autoRes) => {
          setAccountTick((t) => t + 1);
          if (autoRes.decision === 'auto_verified') {
            onOrderConfirmed('Document verified automatically (Auto Verified)!');
          } else if (autoRes.decision === 'rejected' && autoRes.rejectReason) {
            onOrderConfirmed(`Rejected: ${autoRes.rejectReason}`);
          }
        });
      }

      if (res.ok && res.downloadUrl?.startsWith('https://')) {
        void writePartnerDocumentRecordToFirestore({
          partnerId: effectivePartnerId,
          docKey,
          documentName: docName,
          label,
          serviceId,
          storagePath: finalPath,
          downloadUrl: res.downloadUrl,
        });
      }

      setDeliveryDocUploadState((prev) => ({
        ...prev,
        [slot]: {
          uploading: false,
          percent: 100,
          sizeNotice: res.sizeNotice || compressed.sizeMessage,
        },
      }));
      onOrderConfirmed(`${label} uploaded and saved to your ${meta.shortName} account.`);
    } catch {
      setDeliveryDocUploadState((prev) => ({
        ...prev,
        [slot]: {
          uploading: false,
          percent: 0,
          error: 'Could not upload document. Please try another photo.',
        },
      }));
      onOrderConfirmed(`Could not upload ${label}. Please try another image.`);
    }
  };

  const handleRemoveDeliveryDoc = (slot: 'riderLicense' | 'bikePapers' | 'foodSafety') => {
    const label =
      slot === 'riderLicense'
        ? 'Rider / Driving License'
        : slot === 'bikePapers'
          ? 'Bike Papers / Registration'
          : 'Food Safety Certificate Photo';
    persistDeliveryDocAsset(slot, { url: '', filePath: '' });
    setDeliveryDocUploadState((prev) => ({
      ...prev,
      [slot]: { uploading: false, percent: 0 },
    }));
    onOrderConfirmed(`${label} removed.`);
  };

  const resetCatalogForm = () => {
    setEditingCatalogId(null);
    setNewItemName('');
    setNewItemLocation('');
    setNewItemOffer('');
    setNewItemDetails('');
    setNewItemPhotos([]);
    setNewItemDiscountPct('0');
    setNewItemStock('25');
    setNewItemWing('Unisex');
    setNewItemModes(['at-home', 'in-center']);
  };

  const handleStartEditCatalogItem = (item: PartnerCatalogItem) => {
    setEditingCatalogId(item.id);
    setNewItemName(item.name);
    setNewItemPrice(String(item.price));
    setNewItemDiscountPct(String(item.discountPct ?? 0));
    setNewItemCategory(
      item.category ||
        (serviceId === 'spa' ? 'Massage & Relaxation' : serviceId === 'eats' ? 'Main Course' : 'Featured')
    );
    setNewItemWing(item.wing || 'Unisex');
    setNewItemModes(
      Array.isArray(item.visitModes) && item.visitModes.length > 0
        ? item.visitModes
        : ['at-home', 'in-center']
    );
    setNewItemTime(item.serviceTime || '09:00 AM - 09:00 PM');
    setNewItemDate(item.serviceDate || new Date().toISOString().slice(0, 10));
    setNewItemLocation(item.serviceLocation || '');
    setNewItemOffer(item.offerText || '');
    setNewItemDetails(item.details || '');
    setNewItemPhotos(
      Array.isArray(item.photos) ? item.photos.filter(Boolean).slice(0, maxMenuPhotos) : []
    );
    if (item.stock !== undefined) setNewItemStock(String(item.stock));
    if (item.vegType) setNewItemVegType(item.vegType);
    if (item.durationLabel) setNewItemDuration(item.durationLabel);
    setTimeout(() => {
      catalogFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleSaveCatalogItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newItemName.trim();
    const price = Number(newItemPrice);
    const discountPct = Math.min(95, Math.max(0, Math.round(Number(newItemDiscountPct) || 0)));
    if (!clean || !Number.isFinite(price) || price <= 0) {
      onOrderConfirmed('Enter a valid Item / Service Name and Price.');
      return;
    }

    const itemPayload: Omit<PartnerCatalogItem, 'id'> = {
      serviceId: financeServiceId,
      rawServiceId: serviceId,
      countryCode: partnerCountryCode,
      sellerName: shopNameInput.trim() || effectivePartnerName,
      sellerPhone: effectivePartnerMobile,
      name: clean,
      price,
      discountPct,
      stock:
        serviceId === 'mart' || serviceId === 'marketplace'
          ? Math.max(1, Math.round(Number(newItemStock) || 25))
          : undefined,
      vegType: serviceId === 'eats' ? newItemVegType : undefined,
      durationLabel:
        serviceId === 'spa' || serviceId === 'homeservices'
          ? newItemDuration.trim() || '60 mins'
          : undefined,
      wing: serviceId === 'spa' ? newItemWing : undefined,
      visitModes:
        serviceId === 'spa'
          ? newItemModes.length > 0
            ? newItemModes
            : ['at-home', 'in-center']
          : undefined,
      serviceTime: newItemTime.trim() || undefined,
      serviceDate: newItemDate.trim() || undefined,
      serviceLocation: newItemLocation.trim() || undefined,
      offerText: newItemOffer.trim() || undefined,
      details: newItemDetails.trim() || undefined,
      category: newItemCategory,
      photos: newItemPhotos.filter(Boolean).slice(0, maxMenuPhotos),
      available: true,
    };

    if (editingCatalogId) {
      updatePartnerCatalogItem(financeServiceId, editingCatalogId, itemPayload);
      resetCatalogForm();
      onOrderConfirmed(`Updated "${clean}" in your ${meta.shortName} menu/catalogue!`);
      return;
    }

    addPartnerCatalogItem(itemPayload);
    resetCatalogForm();
    onOrderConfirmed(
      `Published "${clean}"${
        itemPayload.photos.length > 0 ? ` with ${itemPayload.photos.length} photo(s)` : ''
      } to ${meta.shortName}.`
    );
  };

  const isBankProfileFormValid = !showBankYesNoToggle
    ? true
    : hasBankAccount === false ||
      (hasBankAccount === true &&
        Boolean(bankName.trim() && accountHolderName.trim() && (iban.trim() || accountNumber.trim())));

  const handleSaveBankProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (showBankYesNoToggle) {
      if (hasBankAccount === null) {
        onOrderConfirmed(at.pleaseSelectYesNoBank);
        return;
      }
      if (
        hasBankAccount === true &&
        (!bankName.trim() || !accountHolderName.trim() || !(iban.trim() || accountNumber.trim()))
      ) {
        onOrderConfirmed(at.fillBankFieldsError);
        return;
      }
    }
    if (!matchedAccount) {
      onOrderConfirmed('Payout preferences saved for this session.');
      return;
    }
    const cleanAccOrIban = (iban || accountNumber).trim();
    const isCashNoBank = showBankYesNoToggle && hasBankAccount === false;
    let nextSavedAccounts = savedPayoutAccounts;
    if (!isCashNoBank && bankName.trim() && cleanAccOrIban) {
      const existingBankIdx = savedPayoutAccounts.findIndex(
        (item) => item.type === 'Bank Account' && item.isDefault
      );
      if (existingBankIdx !== -1) {
        nextSavedAccounts = savedPayoutAccounts.map((item, i) =>
          i === existingBankIdx
            ? {
                ...item,
                bankName: bankName.trim(),
                holderName: accountHolderName.trim() || effectivePartnerName,
                accountNumber: cleanAccOrIban,
                mobileNumber: mobilePayNumber || item.mobileNumber,
              }
            : item
        );
      } else {
        const newBankAcc: PartnerSavedPayoutAccount = {
          id: `pa-bank-${Date.now().toString().slice(-6)}`,
          type: 'Bank Account',
          bankName: bankName.trim(),
          holderName: accountHolderName.trim() || effectivePartnerName,
          accountNumber: cleanAccOrIban,
          mobileNumber: mobilePayNumber || effectivePartnerMobile,
          isDefault: savedPayoutAccounts.length === 0,
          createdAt: new Date().toLocaleDateString(),
        };
        nextSavedAccounts = [newBankAcc, ...savedPayoutAccounts];
      }
      writeSavedPayoutAccounts(bonusScopeKey, nextSavedAccounts);
      setSavedPayoutAccounts(nextSavedAccounts);
    }

    const updatedAcc = updatePartnerPaymentSettings(matchedAccount.id, {
      hasBankAccount: showBankYesNoToggle ? Boolean(hasBankAccount) : true,
      defaultPayoutMethod,
      mobilePaymentMethod: mobilePayApp,
      mobilePaymentNumber: mobilePayNumber,
      applePayAccount,
      savedPayoutAccounts: nextSavedAccounts,
      bankDetails:
        isCashNoBank
          ? {
              bankName: '',
              accountHolderName: '',
              accountNumber: '',
              iban: '',
              branchName: '',
            }
          : {
              bankName: bankName.trim(),
              accountHolderName: accountHolderName.trim(),
              accountNumber: cleanAccOrIban,
              iban: cleanAccOrIban,
              ...(branchName.trim() ? { branchName: branchName.trim() } : { branchName: '' }),
            },
    });
    if (updatedAcc) {
      void syncPartnerAccountToServer({
        id: updatedAcc.id,
        serviceId: updatedAcc.serviceId,
        name: updatedAcc.name,
        phone: updatedAcc.mobile,
        email: updatedAcc.email,
        countryCode: updatedAcc.countryCode,
        registrationProfile: updatedAcc.registrationProfile,
      });
    }
    onOrderConfirmed(
      isCashNoBank
        ? 'Cash Payment selected — payout settings updated.'
        : 'Partner payout & bank settings updated.'
    );
  };

  const approvalSnapshot =
    (matchedAccount ? getPartnerApprovalSnapshot(matchedAccount.id) : null) ?? {
      status: 'approved' as const,
      documents: [],
    };
  const approvalLabel =
    approvalSnapshot.status === 'approved'
      ? matchedAccount?.autoVerified
        ? 'Auto Verified'
        : 'Approved'
      : approvalSnapshot.status === 'rejected'
        ? 'Rejected'
        : approvalSnapshot.status === 'more_docs_requested'
          ? 'More Docs Requested'
          : 'Pending Review';
  const expiredDocs = matchedAccount ? getPartnerExpiredDocuments(matchedAccount) : [];

  const surfaceBg = isDark ? 'bg-[#070f26] text-white' : 'bg-slate-50 text-slate-900';
  const cardBg = isDark
    ? 'bg-[#0f1938] border-slate-700/60 text-white'
    : 'bg-white border-slate-200 text-slate-900';
  const subtleBg = isDark
    ? 'bg-[#09122b] border-slate-700/50 text-slate-200'
    : 'bg-slate-50 border-slate-200 text-slate-700';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const inputCls = isDark
    ? 'bg-[#060d20] border-slate-700 text-white placeholder-slate-400'
    : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400';

  return (
    <div
      className={`min-h-[100dvh] w-full overflow-x-clip flex flex-col ${surfaceBg} font-sans`}
      data-partner-workspace={serviceId}
    >
      {/* Top Bar */}
      <header
        className={`sticky top-0 z-30 border-b pt-safe ${
          isDark
            ? 'bg-[#050d25] border-slate-800'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="max-w-4xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Smart Choice Cards"
              className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                isDark
                  ? 'bg-slate-800/80 border-slate-700 text-white hover:bg-slate-800'
                  : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Back</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-extrabold truncate tracking-tight">
                  {serviceTitle || meta.shortName} Partner - Welcome Back
                </h1>
              </div>
              <p className={`text-[11px] truncate ${mutedText}`}>
                {effectivePartnerName} · {resolvedPartnerCountry.flag}{' '}
                {resolvedPartnerCountry.currency}
              </p>
              <p className={`text-[10px] font-mono truncate ${mutedText}`}>
                ID Account: {partnerIdAccountInfo.idAccountNumber} · Partner ID: {effectivePartnerId} · {serviceId}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div
              title={
                partnerRatingSummary.reviewCount > 0
                  ? `${partnerRatingSummary.formattedRating} ★ from ${partnerRatingSummary.reviewCount} reviews`
                  : 'No customer reviews yet'
              }
              className={`hidden sm:inline-flex min-h-[38px] px-2.5 rounded-xl border text-xs font-extrabold items-center gap-1 ${
                isDark
                  ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                  : 'bg-amber-50 border-amber-300 text-amber-800'
              }`}
            >
              <span>★</span>
              <span className="tabular-nums">{partnerRatingSummary.formattedRating}</span>
              <span className="text-[10px] font-bold opacity-80 tabular-nums">
                ({partnerRatingSummary.reviewCount})
              </span>
            </div>
            <button
              type="button"
              onClick={handleTogglePartnerNotifications}
              aria-label={partnerNotifSoundEnabled ? 'Notifications ON' : 'Notifications OFF'}
              title={
                partnerNotifSoundEnabled
                  ? 'Order Notifications ON (60s Alert)'
                  : 'Order Notifications OFF — tap to enable'
              }
              className={`min-h-[38px] px-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 border cursor-pointer transition-colors ${
                partnerNotifSoundEnabled
                  ? isDark
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-amber-50 border-amber-300 text-amber-800'
                  : isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-400'
                    : 'bg-slate-100 border-slate-300 text-slate-500'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">
                {partnerNotifSoundEnabled ? 'notifications_active' : 'notifications_off'}
              </span>
              <span className="hidden xs:inline">
                {partnerNotifSoundEnabled ? 'Notif ON' : 'Notif OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleOnline}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
                isOnline && !partner48hSummary.isRestricted
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-300'
                    : 'bg-slate-200 border-slate-300 text-slate-700'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">
                {isOnline && !partner48hSummary.isRestricted
                  ? 'wifi_tethering'
                  : 'wifi_tethering_off'}
              </span>
              <span>
                {partner48hSummary.isRestricted
                  ? 'Disabled'
                  : isOnline
                    ? 'Online'
                    : 'Offline'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => notifyLockedCountry()}
              title={lockedMessage}
              className={`hidden sm:inline-flex min-h-[38px] px-2.5 rounded-xl border text-xs font-bold items-center gap-1 cursor-default ${
                isDark
                  ? 'bg-slate-800/70 border-slate-700 text-slate-200'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              <span>{resolvedPartnerCountry.flag}</span>
              <span className="tabular-nums">{resolvedPartnerCountry.currency}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Strict Country Partner Filter Banner */}
      <div className="max-w-4xl w-full mx-auto px-3 sm:px-4 pt-2.5">
        <div
          className={`rounded-xl px-3.5 py-2 border flex items-center justify-between gap-2 text-xs font-bold ${
            isDark
              ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-200'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[15px]">public</span>
            <span>{getShowingOrdersForCountryBanner(partnerCountryCode)}</span>
          </span>
          <span className="text-[10px] font-mono opacity-85">
            {resolvedPartnerCountry.flag} {partnerCountryCode}
          </span>
        </div>
      </div>

      {/* In-Card App Update Notification for Partner */}
      <div className="max-w-4xl w-full mx-auto px-3 sm:px-4 pt-2.5 empty:hidden">
        <AppUpdateNotificationCard
          audienceRole="partner"
          tone={isDark ? 'dark' : 'light'}
        />
      </div>

      <PartnerSettlement48hWarning
        summary={partner48hSummary}
        theme={theme}
        formatMoney={formatPrice}
        onOpenDeposit={() => setActiveTab('bonus')}
        onSignOut={() => {
          clearAuthSession();
          onBack();
        }}
        onToast={(msg) => onOrderConfirmed(msg)}
      />

      {isPartnerApprovalBlocked && !partner48hSummary.isRestricted && (
        <div className="max-w-4xl w-full mx-auto px-3 sm:px-4 pt-2.5">
          <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-950 font-bold">
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-amber-700">verified_user</span>
              <span>
                Documents Submitted - Waiting for Admin Approval · You cannot go Online or take orders until Admin approves.
              </span>
            </span>
          </div>
        </div>
      )}

      {/* Live Incoming Toast Banner */}
      {incomingToast &&
        activeTab !== 'grab-order' &&
        incomingToast.bookingStatus === 'pending' &&
        incomingToast.flowStageIndex === 0 &&
        !isPendingOrderExpired(incomingToast) &&
        !isOrderAcceptedLocally(incomingToast.id) &&
        !isOrderPassedLocally(incomingToast.id, [effectivePartnerId, auth.currentUser?.uid || '']) &&
        !isOrderAlertSnoozed(incomingToast.id) &&
        (() => {
        const toastRemSec =
          has60sAlertTimer ? getHomeOrderRemainingSeconds(incomingToast) : null;
        return (
        <div className="max-w-4xl w-full mx-auto px-3 sm:px-4 pt-3">
          <div className="rounded-2xl bg-emerald-700 text-white p-3.5 shadow-lg space-y-2.5 border-2 border-amber-300/80">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                    <span className="material-symbols-outlined text-[14px] animate-bounce">notifications_active</span>
                    {at.newOrderBodyPrefix} · #{incomingToast.id}
                  </span>
                  {toastRemSec !== null && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-black tabular-nums ${
                        toastRemSec <= 10 && hasAutoForwardTimeout
                          ? 'bg-rose-500 text-white animate-pulse'
                          : 'bg-amber-400 text-slate-950'
                      }`}
                    >
                      {hasAutoForwardTimeout
                        ? `${toastRemSec}s left · Auto-Forward`
                        : toastRemSec > 0
                          ? `60s Notification · ${toastRemSec}s`
                          : '60s Notification Ended'}
                    </span>
                  )}
                  {isUntilActionService && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black">
                      Rings Until Accept / Reject / Pass
                    </span>
                  )}
                  {isThreeChimesService && (
                    <span className="px-2 py-0.5 rounded-md bg-white/20 text-white text-[10px] font-black">
                      3-Chime Order Alert
                    </span>
                  )}
                </div>
                <div className="text-xs sm:text-sm font-extrabold truncate mt-0.5">
                  {incomingToast.customerName} · {incomingToast.summary} ·{' '}
                  <span className="tabular-nums text-emerald-200">
                    Collect from Customer: {formatPrice(incomingToast.amount)}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={grabbingOrderId === incomingToast.id}
                  onClick={() => {
                    void handleGrabOrder(incomingToast);
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-white text-emerald-900 text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {grabbingOrderId === incomingToast.id
                    ? 'Confirming...'
                    : hasAutoForwardTimeout && toastRemSec !== null
                      ? `Confirm Order (${toastRemSec}s)`
                      : 'Confirm Order'}
                </button>
                {(isUntilActionService || isThreeChimesService) && (
                  <button
                    type="button"
                    onClick={() => handleDeclinePending(incomingToast, 'reject')}
                    className="min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Reject
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDeclinePending(incomingToast, 'pass')}
                  className="min-h-[38px] px-3 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-bold cursor-pointer"
                >
                  Pass Forever
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('grab-order')}
                  className="min-h-[38px] px-3 rounded-xl bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  View
                </button>
              </div>
            </div>
            {toastRemSec !== null && (toastRemSec > 0 || hasAutoForwardTimeout) && (
              <div className="w-full h-1.5 rounded-full bg-emerald-950/60 overflow-hidden">
                <div
                  className={`h-full transition-all duration-700 ${
                    toastRemSec <= 10 ? 'bg-rose-400' : 'bg-amber-300'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, (toastRemSec / 30) * 100))}%` }}
                />
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-4 py-4 pb-24 space-y-4">
        {/* ==================== 1. GRAB ORDER ==================== */}
        {activeTab === 'grab-order' && (
          <section className="space-y-4" aria-label="Grab Order">
            {/* Compact Partner Home Search Bar (Items & Orders) */}
            <div className="relative">
              <div className={`flex items-center gap-2 rounded-xl border px-3 h-10 ${cardBg}`}>
                <span className={`material-symbols-outlined text-[18px] shrink-0 ${mutedText}`}>
                  search
                </span>
                <input
                  type="search"
                  value={partnerHomeSearch}
                  onChange={(e) => setPartnerHomeSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setPartnerHomeSearch('');
                  }}
                  placeholder="Search your menu items, products, or orders..."
                  className="flex-1 min-w-0 bg-transparent text-xs font-medium outline-none"
                />
                {partnerHomeSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => setPartnerHomeSearch('')}
                    aria-label="Clear search"
                    className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer shrink-0 ${mutedText}`}
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              {partnerHomeSearch.trim().length > 0 && (() => {
                const q = partnerHomeSearch.trim().toLowerCase();
                const matchedItems = catalogItems
                  .filter(
                    (it) =>
                      it.name.toLowerCase().includes(q) ||
                      (it.category || '').toLowerCase().includes(q) ||
                      (it.details || '').toLowerCase().includes(q)
                  )
                  .slice(0, 6);
                const matchedOrders = serviceOrders
                  .filter(
                    (ord) =>
                      ord.id.toLowerCase().includes(q) ||
                      ord.summary.toLowerCase().includes(q) ||
                      ord.customerName.toLowerCase().includes(q) ||
                      (ord.customerAddress || '').toLowerCase().includes(q)
                  )
                  .slice(0, 5);
                return (
                  <div className={`mt-1.5 rounded-xl border shadow-lg overflow-hidden max-h-72 overflow-y-auto divide-y ${isDark ? 'border-slate-700 divide-slate-800 bg-slate-900' : 'border-slate-200 divide-slate-100 bg-white'}`}>
                    {matchedItems.length === 0 && matchedOrders.length === 0 ? (
                      <div className={`px-3 py-3 text-center text-xs ${mutedText}`}>
                        No item or order found for &ldquo;{partnerHomeSearch.trim()}&rdquo;
                      </div>
                    ) : (
                      <>
                        {matchedItems.map((it) => (
                          <button
                            key={`ph-item-${it.id}`}
                            type="button"
                            onClick={() => {
                              setCatalogSearch(it.name);
                              setPartnerHomeSearch('');
                              setActiveTab('profile');
                            }}
                            className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-extrabold shrink-0">
                                Item
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold truncate">{it.name}</div>
                                <div className={`text-[10px] truncate ${mutedText}`}>
                                  {it.category || meta.shortName} · {it.available ? 'Live' : 'Paused'}
                                </div>
                              </div>
                            </div>
                            <span className="text-xs font-black text-emerald-500 tabular-nums shrink-0">
                              {formatPrice(it.price)}
                            </span>
                          </button>
                        ))}
                        {matchedOrders.map((ord) => (
                          <button
                            key={`ph-ord-${ord.id}`}
                            type="button"
                            onClick={() => {
                              setPartnerHomeSearch('');
                              setActiveTab('order-list');
                            }}
                            className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-extrabold shrink-0">
                                Order
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold truncate">
                                  #{ord.id} · {ord.customerName}
                                </div>
                                <div className={`text-[10px] truncate ${mutedText}`}>{ord.summary}</div>
                              </div>
                            </div>
                            <span className="text-xs font-black text-orange-500 tabular-nums shrink-0">
                              {formatPrice(ord.amount)}
                            </span>
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                );
              })()}
            </div>

            {activeIncompleteRideOrder && (
              <div className="rounded-2xl bg-amber-500/15 border-2 border-amber-400 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-amber-400">
                    Active Order In Progress · #{activeIncompleteRideOrder.id}
                  </div>
                  <p className={`text-xs font-semibold ${isDark ? 'text-amber-100' : 'text-amber-900'}`}>
                    {SINGLE_ACTIVE_ORDER_LOCK_ERROR}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('order-list')}
                  className="min-h-[40px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0"
                >
                  Complete Active Order
                </button>
              </div>
            )}

            {/* Quick Stats Strip */}
            <div className={`rounded-2xl border p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 ${cardBg}`}>
              <div>
                <div className={`text-[11px] font-semibold ${mutedText}`}>Available Queue</div>
                <div className="text-lg sm:text-xl font-extrabold tabular-nums mt-0.5">
                  {pendingOrders.length}
                </div>
              </div>
              <div>
                <div className={`text-[11px] font-semibold ${mutedText}`}>Today Net</div>
                <div className="text-lg sm:text-xl font-extrabold text-emerald-500 tabular-nums mt-0.5">
                  {balanceVisibility.showPartnerBalance ? formatPrice(periodEarnings.today) : 'Hidden'}
                </div>
              </div>
              <div>
                <div className={`text-[11px] font-semibold ${mutedText}`}>Company Balance</div>
                <div
                  className={`text-lg sm:text-xl font-extrabold tabular-nums mt-0.5 ${
                    !balanceVisibility.showCompanyBalance
                      ? mutedText
                      : walletSummary.udhaarBalance > 0
                        ? 'text-rose-500'
                        : 'text-emerald-500'
                  }`}
                >
                  {!balanceVisibility.showCompanyBalance
                    ? 'Hidden'
                    : walletSummary.udhaarBalance > 0
                      ? `-${formatPrice(walletSummary.udhaarBalance)}`
                      : 'Clear'}
                </div>
                {balanceVisibility.showCompanyBalance && (
                  <div className={`text-[10px] font-semibold ${mutedText}`}>
                    {walletSummary.udhaarBalance > 0
                      ? 'Auto-Cut from payouts'
                      : walletSummary.totalAutoDeducted > 0
                        ? `Auto-Cut: ${formatPrice(walletSummary.totalAutoDeducted)}`
                        : 'Auto-Cut Active'}
                  </div>
                )}
              </div>
              <div>
                <div className={`text-[11px] font-semibold ${mutedText}`}>Completed</div>
                <div className="text-lg sm:text-xl font-extrabold tabular-nums mt-0.5">
                  {completedCount}
                </div>
              </div>
              <div>
                <div className={`text-[11px] font-semibold ${mutedText}`}>Avg Rating</div>
                <div className="text-lg sm:text-xl font-extrabold text-amber-500 tabular-nums mt-0.5">
                  ★ {partnerRatingSummary.formattedRating}{' '}
                  <span className={`text-[11px] font-semibold ${mutedText}`}>
                    ({partnerRatingSummary.reviewCount})
                  </span>
                </div>
              </div>
            </div>

            {/* Dispatch Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-extrabold tracking-tight">Live Grab Queue</h2>
                  {isOnline && !isPartnerApprovalBlocked ? (
                    liveFirestoreStatus === 'connected' ? (
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                          isDark
                            ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                            : 'bg-emerald-50 border-emerald-300 text-emerald-700'
                        }`}
                      >
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                        </span>
                        <span>Listening Live...</span>
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                          isDark
                            ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                            : 'bg-amber-50 border-amber-300 text-amber-800'
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                        <span>
                          {liveFirestoreStatus === 'offline'
                            ? 'Network Offline · Auto-Reconnect Ready'
                            : 'Reconnecting Live Listener...'}
                        </span>
                      </span>
                    )
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        isDark
                          ? 'bg-slate-800 border-slate-700 text-slate-400'
                          : 'bg-slate-100 border-slate-300 text-slate-600'
                      }`}
                    >
                      <span className="h-2 w-2 rounded-full bg-slate-400" />
                      <span>Offline</span>
                    </span>
                  )}
                </div>
                <p className={`text-xs ${mutedText}`}>
                  {isOnline
                    ? `Firestore real-time stream active for ${meta.shortName} · Orders appear automatically without refresh`
                    : 'You are Offline · Switch Online to receive instant automatic order alerts'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  title="Backup manual sync only — new orders stream automatically"
                  onClick={() => {
                    ensurePartnerLiveQueueListeners(true);
                    void hydrateServiceOrdersFromServer({ notifyNew: false });
                    playIphoneBellSound({ orderId: `test-${Date.now()}` });
                    onOrderConfirmed('Live listener synced (backup check complete).');
                  }}
                  className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-semibold opacity-80 hover:opacity-100 inline-flex items-center gap-1 cursor-pointer ${cardBg}`}
                >
                  <span className="material-symbols-outlined text-[14px]">refresh</span>
                  <span>Refresh Queue</span>
                  <span className={`text-[10px] ${mutedText}`}>(Backup)</span>
                </button>
              </div>
            </div>

            {/* Pending Orders Cards */}
            {pendingOrders.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center space-y-2 ${cardBg}`}>
                <span
                  className={`material-symbols-outlined text-[36px] ${
                    isOnline && liveFirestoreStatus === 'connected' ? 'text-emerald-500 animate-pulse' : mutedText
                  }`}
                >
                  {isOnline && liveFirestoreStatus === 'connected' ? 'sensors' : 'hourglass_empty'}
                </span>
                <h3 className="text-sm font-extrabold">No Pending Orders Right Now</h3>
                <p className={`text-xs max-w-md mx-auto ${mutedText}`}>
                  {isOnline
                    ? `Listening Live for ${meta.shortName} — new orders arrive automatically within 1–2 seconds with sound, vibration & New Order Alert popup (no refresh tap needed).`
                    : `Switch Online to listen live — new ${meta.shortName} orders will pop up automatically with sound & vibration.`}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingOrders.map(({ ord }) => {
                  const cardRemSec =
                    has60sAlertTimer && isOnline && !isPartnerApprovalBlocked
                      ? getHomeOrderRemainingSeconds(ord)
                      : null;
                  return (
                  <div
                    key={ord.id}
                    className={`rounded-2xl border p-4 space-y-3 shadow-xs ${
                      cardRemSec !== null
                        ? cardRemSec <= 10 && hasAutoForwardTimeout
                          ? 'border-rose-500 ring-2 ring-rose-500/20 ' + cardBg
                          : 'border-amber-400 ring-2 ring-amber-400/20 ' + cardBg
                        : isUntilActionService
                          ? 'border-amber-400 ring-2 ring-amber-400/20 ' + cardBg
                          : cardBg
                    }`}
                  >
                    {cardRemSec !== null && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold ${
                              cardRemSec <= 10 && hasAutoForwardTimeout ? 'text-rose-500' : 'text-amber-600'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[15px] animate-bounce">
                              notifications_active
                            </span>
                            <span>
                              {hasAutoForwardTimeout
                                ? '60s Order Alert · Auto-sends to another partner if not accepted'
                                : cardRemSec > 0
                                  ? '60s Spa Order Alert · Notification rings for 60 seconds'
                                  : '60s Notification Ended · Ready to Accept'}
                            </span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-xs font-black tabular-nums shrink-0 ${
                              cardRemSec <= 10 && hasAutoForwardTimeout
                                ? 'bg-rose-600 text-white animate-pulse'
                                : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {cardRemSec}s
                          </span>
                        </div>
                        {(cardRemSec > 0 || hasAutoForwardTimeout) && (
                          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full transition-all duration-700 ${
                                cardRemSec <= 10 && hasAutoForwardTimeout ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.max(0, Math.min(100, (cardRemSec / 60) * 100))}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                    {isUntilActionService && (
                      <div className="rounded-xl bg-amber-500/15 border border-amber-400/50 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-extrabold text-amber-500">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[15px] animate-bounce">
                            notifications_active
                          </span>
                          <span>Notification active until you press Accept, Reject, or Pass</span>
                        </span>
                      </div>
                    )}
                    {isThreeChimesService && (
                      <div className="rounded-xl bg-sky-500/15 border border-sky-400/40 px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-extrabold text-sky-400">
                        <span className="material-symbols-outlined text-[15px]">notifications</span>
                        <span>Marketplace 3-Notification Chime Alert</span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        {serviceId === 'spa' && (
                          ord.customerPhoto ? (
                            <img
                              src={ord.customerPhoto}
                              alt={ord.customerName}
                              className="w-11 h-11 rounded-full object-cover border border-emerald-500/40 shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-sm font-extrabold text-emerald-400 shrink-0">
                              {ord.customerName.charAt(0).toUpperCase()}
                            </div>
                          )
                        )}
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs font-extrabold text-amber-500">
                            Order #{ord.id} · {ord.paymentMethod}
                          </div>
                          <h3 className="text-sm sm:text-base font-extrabold truncate">
                            {ord.customerName}
                          </h3>
                          <p className={`text-xs ${mutedText}`}>
                            {ord.customerAddress || 'Customer Service Area'} ·{' '}
                            {ord.scheduledDate
                              ? `${ord.scheduledDate} · ${ord.scheduledTime || ord.createdAt}`
                              : ord.createdAt}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-semibold text-emerald-500">Collect from Customer</div>
                        <div className="text-base sm:text-lg font-extrabold text-emerald-500 tabular-nums">
                          {formatPrice(ord.amount)}
                        </div>
                      </div>
                    </div>

                    <div className={`rounded-xl border p-3 text-xs font-medium space-y-2.5 ${subtleBg}`}>
                      {(ord.orderPhoto || ord.itemPhotos?.[0]?.photoUrl) && (
                        <div className="w-full rounded-xl bg-black/40 border border-slate-500/25 overflow-hidden flex items-center justify-center">
                          <ResilientImage
                            src={ord.orderPhoto || ord.itemPhotos?.[0]?.photoUrl || ''}
                            alt={ord.summary}
                            className="w-full h-auto max-h-[260px] object-contain mx-auto block"
                          />
                        </div>
                      )}
                      <div>{ord.summary}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={Boolean(activeIncompleteRideOrder) || grabbingOrderId === ord.id}
                        onClick={() => {
                          void handleGrabOrder(ord);
                        }}
                        className={`flex-1 min-h-[44px] rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 ${
                          activeIncompleteRideOrder || grabbingOrderId === ord.id
                            ? 'bg-slate-600/30 text-slate-400 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {activeIncompleteRideOrder ? 'lock' : 'bolt'}
                        </span>
                        <span>
                          {activeIncompleteRideOrder
                            ? 'Complete Active Order First'
                            : grabbingOrderId === ord.id
                              ? 'Confirming...'
                              : hasAutoForwardTimeout && cardRemSec !== null
                                ? `Confirm Order (${cardRemSec}s)`
                                : 'Confirm Order'}
                        </span>
                      </button>
                      {(isUntilActionService || isThreeChimesService) && (
                        <button
                          type="button"
                          onClick={() => handleDeclinePending(ord, 'reject')}
                          className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                        >
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeclinePending(ord, 'pass')}
                        className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold cursor-pointer ${
                          isDark
                            ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                            : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Pass Forever
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ==================== 2. ORDER LIST ==================== */}
        {activeTab === 'order-list' && (
          <section className="space-y-4" aria-label="Order List">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold tracking-tight">
                  Order List ({serviceOrders.length})
                </h2>
                <p className={`text-xs ${mutedText}`}>
                  Flow: {serviceRule.flowSteps.join(' -> ')}
                </p>
              </div>
            </div>

            <BookingStatusFilterBar
              filter={statusFilter}
              onChange={setStatusFilter}
              counts={orderCounts}
              theme={isDark ? 'dark' : 'light'}
            />

            {filteredOrderPairs.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center text-xs ${cardBg} ${mutedText}`}>
                No {statusFilter === 'all' ? '' : statusFilter.replace('_', ' ')} orders found for{' '}
                {meta.shortName}.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrderPairs.map(({ ord, statusInfo }) => {
                  const isFinalStage = ord.flowStageIndex >= serviceRule.flowSteps.length - 1;
                  const nextLabel =
                    serviceRule.flowSteps[ord.flowStageIndex + 1] || 'Complete';
                  const needsOtp =
                    (serviceId === 'eats' || serviceId === 'homeservices') &&
                    ord.flowStageIndex + 1 === serviceRule.flowSteps.length - 1 &&
                    Boolean(ord.deliveryOtp);

                  const isSpaOrder = serviceId === 'spa';
                  const matchedPortalStaff = mySpaStaff.find(
                    (s) => s.name === ord.therapistName
                  );
                  const matchedTherapist =
                    SPA_SPECIALISTS.find(
                      (s) => s.id !== 'spec-auto' && s.name === ord.therapistName
                    ) ?? SPA_SPECIALISTS[1];
                  const therapistName =
                    ord.therapistName ||
                    matchedPortalStaff?.name ||
                    mySpaStaff[0]?.name ||
                    'Unassigned';
                  const therapistGender =
                    ord.therapistGender ||
                    matchedPortalStaff?.gender ||
                    matchedTherapist.gender;
                  const therapistRole = ord.therapistRole || matchedPortalStaff?.role || matchedTherapist.role;
                  const therapistPhoto = ord.therapistPhoto || matchedPortalStaff?.photoUrl || matchedTherapist.photoUrl;
                  const customerPhotoUrl = ord.customerPhoto || (isSpaOrder ? SPA_CUSTOMER_DEFAULT_PHOTO : undefined);

                  const baseMins = Math.max(15, ord.baseDurationMinutes || 60);
                  const plannedSeconds = baseMins * 60;
                  const isSpaServiceStarted = isSpaOrder && ord.flowStageIndex === 4;
                  const rawElapsedSec =
                    isSpaServiceStarted && ord.serviceStartedAtIso
                      ? Math.max(0, Math.floor((timerNowMs - Date.parse(ord.serviceStartedAtIso)) / 1000))
                      : 0;
                  const isTimeCompleted =
                    isSpaServiceStarted &&
                    Boolean(ord.serviceStartedAtIso) &&
                    !ord.serviceCompletedAtIso &&
                    !statusInfo.isCancelled &&
                    !statusInfo.isCompleted &&
                    (Boolean(ord.serviceTimeCompletedAtIso) || rawElapsedSec >= plannedSeconds);
                  const isTimerRunning =
                    isSpaServiceStarted &&
                    Boolean(ord.serviceStartedAtIso) &&
                    !isTimeCompleted &&
                    !ord.serviceCompletedAtIso &&
                    !statusInfo.isCancelled &&
                    !statusInfo.isCompleted;
                  const liveElapsedSec = isTimeCompleted
                    ? plannedSeconds
                    : isTimerRunning
                      ? rawElapsedSec
                      : ord.serviceElapsedSeconds ?? 0;
                  const baseTotalAmount = ord.originalAmount ?? ord.amount;
                  const liveCalculatedTotal =
                    isTimerRunning || isTimeCompleted
                      ? Math.round(
                          Math.max(0.01, baseTotalAmount * (Math.max(1, liveElapsedSec) / plannedSeconds)) *
                            100
                        ) / 100
                      : ord.amount;
                  const ordCommission = Math.round((ord.eatsCommissionAmount || 0) * 100) / 100;
                  const ordNetEarning = Math.max(0, Math.round((ord.amount - ordCommission) * 100) / 100);

                  return (
                    <div key={ord.id} className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
                      {/* Customer Details Header */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-3 min-w-0">
                          {isSpaOrder && (
                            customerPhotoUrl ? (
                              <img
                                src={customerPhotoUrl}
                                alt={ord.customerName}
                                className="w-12 h-12 rounded-full object-cover border-2 border-emerald-500/50 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-emerald-600/20 border-2 border-emerald-500/50 flex items-center justify-center text-base font-extrabold text-emerald-400 shrink-0">
                                {ord.customerName.charAt(0).toUpperCase()}
                              </div>
                            )
                          )}
                          <div className="space-y-0.5 min-w-0">
                            <div className={`text-xs font-bold ${mutedText}`}>
                              #{ord.id} · {ord.paymentMethod} ·{' '}
                              {ord.scheduledDate
                                ? `${ord.scheduledDate} · ${ord.scheduledTime || ord.createdAt}`
                                : ord.createdAt}
                            </div>
                            <h3 className="text-sm sm:text-base font-extrabold truncate">
                              {ord.customerName}
                            </h3>
                            <p className={`text-xs truncate ${mutedText}`}>
                              {ord.customerAddress || 'Customer Address'}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0 text-right">
                          <BookingDecisionBadge statusInfo={statusInfo} compact />
                          {statusInfo.isCompleted ? (
                            <div className="text-[11px] font-bold tabular-nums space-y-0.5 text-right">
                              <div className="text-emerald-400">
                                Total Received: + {formatPrice(ord.amount)}
                              </div>
                              <div className="text-rose-400">
                                Company Commission: - {formatPrice(ordCommission)}
                              </div>
                              <div className="text-xs font-extrabold text-white bg-emerald-600/90 px-2 py-0.5 rounded-md inline-block">
                                Your Net Earning: {formatPrice(ordNetEarning)}
                              </div>
                            </div>
                          ) : (
                            <div className="text-sm font-extrabold text-emerald-500 tabular-nums">
                              Collect from Customer: {formatPrice(liveCalculatedTotal)}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Service Summary + Booked Service Photo */}
                      <div className={`rounded-xl border p-2.5 text-xs space-y-2 ${subtleBg}`}>
                        {(ord.orderPhoto || ord.itemPhotos?.[0]?.photoUrl) && (
                          <div className="w-full rounded-xl bg-black/40 border border-slate-500/25 overflow-hidden flex items-center justify-center">
                            <ResilientImage
                              src={ord.orderPhoto || ord.itemPhotos?.[0]?.photoUrl || ''}
                              alt={ord.summary}
                              className="w-full h-auto max-h-[260px] object-contain mx-auto block"
                            />
                          </div>
                        )}
                        <div className="font-semibold">{ord.summary}</div>
                        <div className={`text-[11px] mt-1 ${mutedText}`}>
                          Stage:{' '}
                          {getLiveTrackingStepLabel(
                            ord.rawServiceId || ord.serviceId || serviceId,
                            ord.flowStageIndex,
                            serviceRule.flowSteps[ord.flowStageIndex] || ord.flowStageLabel
                          )}{' '}
                          · Payout: {ord.payoutStatus}
                        </div>
                        {(serviceId === 'eats' || serviceId === 'mart' || serviceId === 'marketplace') && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-900 font-bold">
                              {ord.fulfillmentType === 'pickup'
                                ? 'Pickup by Customer'
                                : 'Delivery by Smart Choice Rider'}
                            </span>
                            {ord.assignedRiderName ? (
                              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-800 dark:text-amber-200 font-extrabold">
                                Delivery Boy: {ord.assignedRiderName}
                                {ord.assignedRiderMobile ? ` (${ord.assignedRiderMobile})` : ''} ·{' '}
                                {(ord.deliveryDispatchStatus || 'assigned').replace(/_/g, ' ')}
                              </span>
                            ) : ord.fulfillmentType !== 'pickup' && statusInfo.isPending ? (
                              <span className="px-2 py-0.5 rounded bg-blue-500/15 border border-blue-400/40 text-blue-700 dark:text-blue-200 font-bold">
                                Step 1: Partner Accept → Step 2: Sent to Delivery Boy
                              </span>
                            ) : (
                              ord.fulfillmentType !== 'pickup' &&
                              !statusInfo.isPending &&
                              !statusInfo.isCancelled &&
                              !statusInfo.isCompleted && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-700 dark:text-amber-200 font-bold">
                                    Offering to Online Delivery Boy...
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const srcSvc: 'eats' | 'mart' | 'marketplace' =
                                        ord.serviceId === 'eats'
                                          ? 'eats'
                                          : ord.serviceId === 'mart'
                                            ? 'mart'
                                            : 'marketplace';
                                      const res = dispatchOrderToNearestDeliveryBoy({
                                        orderId: ord.id,
                                        sourceServiceId: srcSvc,
                                        storePartnerId: effectivePartnerId,
                                        storeName: effectivePartnerName,
                                        storeAddress: ord.orderCity || '',
                                        customerName: ord.customerName,
                                        customerPhone: ord.customerPhone,
                                        customerAddress: ord.customerAddress || ord.orderCity || 'Delivery Address',
                                        customerLat: ord.customerLat,
                                        customerLng: ord.customerLng,
                                        countryCode: ord.countryCode,
                                        summary: ord.summary,
                                        orderTotal: ord.amount,
                                        deliveryCharge: ord.deliveryCharge,
                                        distanceKm: ord.distanceKm,
                                        paymentMethod: ord.paymentMethod,
                                      });
                                      onOrderConfirmed(
                                        res.dispatched && (res.offeredRider || res.assignedRider)
                                          ? `Order #${ord.id} sent to Delivery Boy ${(res.offeredRider || res.assignedRider)?.name}!`
                                          : res.error || 'No Online Delivery Boy available in your country right now.'
                                      );
                                    }}
                                    className="px-2.5 py-0.5 rounded bg-[#FACC15] hover:bg-[#EAB308] text-black font-extrabold cursor-pointer"
                                  >
                                    Send to Delivery Boy
                                  </button>
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>

                      {/* Unified 6-Stage Live Tracking + Payment Status */}
                      <LiveOrderTrackingBar
                        dark={isDark}
                        serviceId={ord.rawServiceId || ord.serviceId || serviceId}
                        steps={getLiveTrackingStepsForService(
                          ord.rawServiceId || ord.serviceId || serviceId
                        )}
                        stageIndex={ord.flowStageIndex}
                        bookingStatus={ord.bookingStatus}
                        collectedPaymentType={getOrderPaymentBadgeType(ord)}
                        paymentClearStatus={getOrderPaymentClearLabel(ord)}
                      />

                      {typeof ord.customerRating === 'number' && ord.customerRating > 0 && (
                        <div
                          className={`rounded-xl border px-3 py-2 text-xs space-y-0.5 ${
                            isDark
                              ? 'bg-amber-500/10 border-amber-400/35 text-amber-100'
                              : 'bg-amber-50 border-amber-300 text-amber-950'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-extrabold">
                            <span className="flex items-center gap-1 text-amber-500">
                              <span>{'★'.repeat(ord.customerRating)}</span>
                              <span className="opacity-30">
                                {'★'.repeat(Math.max(0, 5 - ord.customerRating))}
                              </span>
                              <span className="ml-1">{ord.customerRating}/5 Customer Rating</span>
                            </span>
                            {ord.ratedAtIso && (
                              <span className={`text-[10px] font-semibold ${mutedText}`}>
                                {new Date(ord.ratedAtIso).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                          {ord.customerReview && (
                            <p className="text-[11px] italic opacity-90">
                              &ldquo;{ord.customerReview}&rdquo;
                            </p>
                          )}
                        </div>
                      )}

                      {/* Therapist Assignment Card (Spa Only) */}
                      {isSpaOrder && (
                        <div className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${subtleBg}`}>
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={therapistPhoto}
                              alt={therapistName}
                              className="w-11 h-11 rounded-full object-cover border-2 border-amber-400/60 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-extrabold truncate">{therapistName}</span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                    therapistGender === 'Female'
                                      ? 'bg-pink-500/20 text-pink-300 border border-pink-400/40'
                                      : therapistGender === 'Male'
                                        ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                                        : 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                                  }`}
                                >
                                  {therapistGender}
                                </span>
                              </div>
                              <div className={`text-[11px] truncate ${mutedText}`}>
                                {therapistRole}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] font-bold text-amber-400">
                              Assigned Therapist
                            </span>
                            {!statusInfo.isCancelled && !statusInfo.isCompleted && !isTimerRunning && !isTimeCompleted && (
                              <button
                                type="button"
                                onClick={() => openSpaStaffPickerForOrder(ord, 'reassign')}
                                className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-[10px] font-bold cursor-pointer"
                              >
                                Change
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Live Service Timer / Time Completed Banner (Spa Only) */}
                      {isSpaOrder && isTimeCompleted && (
                        <div className="rounded-xl bg-amber-500/20 border-2 border-amber-400 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-[20px] text-amber-300 animate-bounce shrink-0">
                              notifications_active
                            </span>
                            <div>
                              <div className="text-xs font-extrabold text-amber-200">
                                Service Time Completed
                              </div>
                              <div className="text-[10px] text-amber-100/85">
                                {baseMins} mins target complete — Timer stopped automatically. Tap Complete Service!
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono text-lg font-extrabold text-white tabular-nums">
                              {formatElapsedHMS(plannedSeconds)}
                            </div>
                            <div className="text-[11px] font-extrabold text-amber-300 tabular-nums">
                              Collect from Customer: {formatPrice(liveCalculatedTotal)}
                            </div>
                          </div>
                        </div>
                      )}

                      {isSpaOrder &&
                        !statusInfo.isPending &&
                        !statusInfo.isCancelled &&
                        !statusInfo.isCompleted &&
                        !isTimerRunning &&
                        !isTimeCompleted && (
                          <div className={`rounded-xl border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 ${subtleBg}`}>
                            <div className="flex items-center gap-2">
                              <span className={`material-symbols-outlined text-[18px] ${mutedText}`}>
                                timer
                              </span>
                              <div>
                                <div className="text-xs font-extrabold">
                                  Service Timer Not Started
                                </div>
                                <div className={`text-[10px] ${mutedText}`}>
                                  Timer starts automatically only when status reaches &ldquo;Service Started&rdquo;
                                </div>
                              </div>
                            </div>
                            <span className={`font-mono text-base font-extrabold tabular-nums ${mutedText}`}>
                              00:00:00
                            </span>
                          </div>
                        )}

                      {isSpaOrder && isTimerRunning && (
                        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping shrink-0" />
                            <div>
                              <div className="text-xs font-extrabold text-emerald-300">
                                Service Timer Active
                              </div>
                              <div className="text-[10px] text-emerald-200/80">
                                Auto-stops at {baseMins}:00 ({formatElapsedHMS(Math.max(0, plannedSeconds - liveElapsedSec))} left)
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono text-lg font-extrabold text-white tabular-nums">
                              {formatElapsedHMS(liveElapsedSec)}
                            </div>
                            <div className="text-[11px] font-extrabold text-emerald-300 tabular-nums">
                              Customer Total: {formatPrice(liveCalculatedTotal)}
                            </div>
                          </div>
                        </div>
                      )}

                      {isSpaOrder && statusInfo.isCompleted && ord.serviceElapsedSeconds !== undefined && (
                        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-emerald-300">
                            Completed Duration: <span className="font-mono">{formatElapsedHMS(ord.serviceElapsedSeconds)}</span>
                          </span>
                          <span className="font-extrabold text-emerald-400 tabular-nums">
                            Received: +{formatPrice(ord.amount)} · Commission: -{formatPrice(ordCommission)} · Net: {formatPrice(ordNetEarning)}
                          </span>
                        </div>
                      )}

                      {/* Action Buttons */}
                      {!statusInfo.isCancelled && !statusInfo.isCompleted && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {statusInfo.isPending ? (
                            <div className="flex flex-wrap items-center gap-2 flex-1">
                              <button
                                type="button"
                                disabled={Boolean(activeIncompleteRideOrder) || grabbingOrderId === ord.id}
                                onClick={() => {
                                  void handleGrabOrder(ord);
                                }}
                                className={`min-h-[42px] px-4 rounded-xl text-xs font-extrabold ${
                                  activeIncompleteRideOrder || grabbingOrderId === ord.id
                                    ? 'bg-slate-600/30 text-slate-400 cursor-not-allowed'
                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                                }`}
                              >
                                {activeIncompleteRideOrder
                                  ? 'Complete Active Order First'
                                  : grabbingOrderId === ord.id
                                    ? 'Confirming...'
                                    : (serviceId === 'eats' ||
                                          serviceId === 'mart' ||
                                          serviceId === 'marketplace') &&
                                        ord.fulfillmentType !== 'pickup'
                                      ? 'Confirm & Send to Delivery Boy'
                                      : 'Confirm Order'}
                              </button>
                              {(isUntilActionService || isThreeChimesService) && (
                                <button
                                  type="button"
                                  onClick={() => handleDeclinePending(ord, 'reject')}
                                  className="min-h-[42px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                                >
                                  Reject
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeclinePending(ord, 'pass')}
                                className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer ${
                                  isDark
                                    ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                Pass
                              </button>
                            </div>
                          ) : isSpaOrder ? (
                            <div className="flex flex-wrap items-center gap-2 flex-1">
                              <select
                                value={ord.flowStageIndex}
                                onChange={(e) =>
                                  handleAdvanceOrder(ord, Number(e.target.value))
                                }
                                aria-label="SPA live tracking stage"
                                className={`min-h-[42px] rounded-xl border px-2.5 text-xs font-bold ${inputCls}`}
                              >
                                {SPA_LIVE_TRACKING_STEPS.map((label, sIdx) => (
                                  <option
                                    key={label}
                                    value={sIdx}
                                    disabled={
                                      sIdx === 0 ||
                                      sIdx < ord.flowStageIndex ||
                                      sIdx > ord.flowStageIndex + 1
                                    }
                                  >
                                    {sIdx + 1}. {label}
                                  </option>
                                ))}
                              </select>
                              {ord.flowStageIndex === 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleAdvanceOrder(ord, 2)}
                                  className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
                                >
                                  Mark On The Way
                                </button>
                              )}
                              {ord.flowStageIndex === 2 && (
                                <button
                                  type="button"
                                  onClick={() => handleAdvanceOrder(ord, 3)}
                                  className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
                                >
                                  Mark Arrived
                                </button>
                              )}
                              {ord.flowStageIndex === 3 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = startSpaTimedService(ord.id);
                                    if (res.ok) {
                                      window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
                                      onOrderConfirmed(
                                        `Service Started for #${ord.id} (${ord.customerName}) — Timer started (${baseMins} mins target).`
                                      );
                                    }
                                  }}
                                  className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[16px]">timer</span>
                                  <span>Start Service</span>
                                </button>
                              )}
                              {(ord.flowStageIndex >= 4 || isTimerRunning || isTimeCompleted) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    stopSpaAlarmRingLoop();
                                    setTimeCompletedPopupOrder((prev) =>
                                      prev?.id === ord.id ? null : prev
                                    );
                                    setPaymentModalState({
                                      ord,
                                      isSpaTimed: true,
                                      elapsedSec: liveElapsedSec,
                                    });
                                  }}
                                  className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[16px]">task_alt</span>
                                  <span>Complete Service</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            !isFinalStage && (
                              <div className="flex flex-wrap items-center gap-2 flex-1">
                                <select
                                  value={ord.flowStageIndex}
                                  onChange={(e) =>
                                    handleAdvanceOrder(ord, Number(e.target.value))
                                  }
                                  aria-label="Live tracking stage"
                                  className={`min-h-[42px] rounded-xl border px-2.5 text-xs font-bold ${inputCls}`}
                                >
                                  {getLiveTrackingStepsForService(
                                    ord.rawServiceId || ord.serviceId || serviceId
                                  ).map((label, sIdx) => (
                                    <option
                                      key={label}
                                      value={sIdx}
                                      disabled={
                                        sIdx === 0 ||
                                        sIdx < ord.flowStageIndex ||
                                        sIdx > ord.flowStageIndex + 1
                                      }
                                    >
                                      {sIdx + 1}. {label}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => handleAdvanceOrder(ord)}
                                  className={`min-h-[42px] px-4 rounded-xl text-white text-xs font-extrabold cursor-pointer ${
                                    ord.flowStageIndex + 1 >= serviceRule.flowSteps.length - 1
                                      ? 'bg-emerald-600 hover:bg-emerald-500'
                                      : 'bg-blue-600 hover:bg-blue-500'
                                  }`}
                                >
                                  {ord.flowStageIndex + 1 >= serviceRule.flowSteps.length - 1
                                    ? isHomeServiceId(ord.rawServiceId || ord.serviceId || serviceId)
                                      ? 'Mark Completed'
                                      : 'Mark Delivered / Complete'
                                    : `Mark ${nextLabel}`}
                                </button>
                              </div>
                            )
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setCancellingId(cancellingId === ord.id ? null : ord.id);
                              setCancelReason('');
                            }}
                            className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                              isDark
                                ? 'border-rose-500/40 text-rose-300 hover:bg-rose-950/40'
                                : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                            }`}
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setInvoiceBill({
                              orderId: ord.id,
                              serviceId: ord.rawServiceId || serviceId,
                              customerName: ord.customerName || 'Customer',
                              customerPhone: ord.customerPhone,
                              customerAddress: ord.customerAddress,
                              partnerName: ord.partnerName || effectivePartnerName,
                              partnerPhone: effectivePartnerMobile,
                              riderName: ord.assignedRiderName,
                              vehicleInfo:
                                [ord.vehicleLabel || ord.vehicleType, ord.plateNumber]
                                  .filter(Boolean)
                                  .join(' · ') || undefined,
                              createdAt: ord.scheduledDate
                                ? `${ord.scheduledDate} · ${ord.scheduledTime || ord.createdAt}`
                                : ord.createdAt,
                              status: statusInfo.label,
                              countryCode: ord.countryCode || partnerCountryCode,
                              paymentMethod: ord.paymentMethod,
                              payoutStatus: ord.payoutStatus,
                              distanceKm: ord.distanceKm,
                              summary: ord.summary,
                              totalAmount: ord.amount,
                              partnerEarningAmount:
                                ord.netPartnerCreditedAmount ?? ord.partnerEarningAmount,
                              adminCommissionAmount: ord.eatsCommissionAmount,
                              viewerRole: 'partner',
                            })
                          }
                          className={`min-h-[36px] px-3.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                            isDark
                              ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-white'
                              : 'bg-slate-900 hover:bg-slate-800 border-slate-900 text-white'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px] text-amber-400">
                            receipt_long
                          </span>
                          <span>Bill / Print Invoice</span>
                        </button>
                      </div>

                      {cancellingId === ord.id && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder="Reason for cancellation..."
                            className={`flex-1 min-h-[40px] rounded-xl border px-3 text-xs ${inputCls}`}
                          />
                          <button
                            type="button"
                            onClick={() => handleCancelActiveOrder(ord.id)}
                            className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Confirm Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ==================== 3. BONUS & WITHDRAW ==================== */}
        {activeTab === 'bonus' && (
          <section className="space-y-4" aria-label="Bonus and Earnings">
            {/* 1. Unified Balance Overview (Total Balance / Company Share Pending / Your Earning) */}
            {(() => {
              const extraPartnerBonus =
                Math.round(
                  (claimedTotalBonus +
                    (serviceId === 'taxi' ? taxiRefProfile.totalEarnedAed : 0)) *
                    100
                ) / 100;
              const topYourEarning =
                Math.round((walletSummary.yourEarning + extraPartnerBonus) * 100) / 100;
              const topCompanySharePending = walletSummary.companySharePending;
              const topTotalBalance =
                Math.round((topYourEarning + topCompanySharePending) * 100) / 100;
              const receivedWalletOrders = serviceOrders.filter((o) =>
                isOrderPaymentReceived(o)
              );
              return (
                <>
                  <PartnerIdAccountCard
                    account={partnerIdAccountInfo}
                    theme={isDark ? 'dark' : 'light'}
                    walletBalanceLabel={
                      balanceVisibility.showPartnerBalance ? formatPrice(topYourEarning) : undefined
                    }
                    pendingDueLabel={
                      balanceVisibility.showCompanyBalance
                        ? formatPrice(topCompanySharePending)
                        : undefined
                    }
                    approvalStatusLabel={matchedAccount?.approvalStatus || 'active'}
                    onNotify={onOrderConfirmed}
                  />
                  <div className="rounded-2xl bg-slate-900 text-white p-5 space-y-4 shadow-md">
                    {(balanceVisibility.showPartnerBalance ||
                      balanceVisibility.showCompanyBalance) && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {balanceVisibility.showPartnerBalance && (
                          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5">
                            <div className="text-xs font-bold text-slate-300">
                              Total Balance:
                            </div>
                            <div className="text-xl sm:text-2xl font-extrabold text-white tabular-nums mt-0.5">
                              {formatPrice(topTotalBalance)}
                            </div>
                          </div>
                        )}
                        {balanceVisibility.showCompanyBalance && (
                          <div
                            className={`rounded-xl border p-3.5 ${
                              topCompanySharePending > 0
                                ? 'bg-rose-500/20 border-rose-400/50'
                                : 'bg-white/5 border-white/15'
                            }`}
                          >
                            <div className="text-xs font-bold text-slate-200">
                              Company Share Pending:
                            </div>
                            <div
                              className={`text-xl sm:text-2xl font-extrabold tabular-nums mt-0.5 ${
                                topCompanySharePending > 0
                                  ? 'text-rose-300'
                                  : 'text-emerald-300'
                              }`}
                            >
                              {formatPrice(topCompanySharePending)}
                            </div>
                          </div>
                        )}
                        {balanceVisibility.showPartnerBalance && (
                          <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/50 p-3.5">
                            <div className="text-xs font-bold text-emerald-200">
                              Your Earning:
                            </div>
                            <div className="text-xl sm:text-2xl font-extrabold text-emerald-300 tabular-nums mt-0.5">
                              {formatPrice(topYourEarning)}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Company Share Settlement / Auto-Cut Info */}
                    {balanceVisibility.showCompanyBalance && (
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                          topCompanySharePending > 0
                            ? 'bg-rose-500/15 border-rose-400/40'
                            : 'bg-emerald-500/10 border-emerald-400/30'
                        }`}
                      >
                        <div>
                          <div className="font-extrabold flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[16px]">account_balance</span>
                            <span>Company Commission Settlement (Deducted After Receipt)</span>
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5">
                            {topCompanySharePending > 0
                              ? 'Full cash collected enters your balance first. Pay pending company share or let future Card/Online orders auto-adjust.'
                              : 'Clear · Commission is only deducted after payment receipt.'}
                          </div>
                          {walletSummary.totalAutoDeducted > 0 && (
                            <div className="text-[11px] text-emerald-300 font-bold mt-0.5 tabular-nums">
                              Auto-Cut Adjusted: {formatPrice(walletSummary.totalAutoDeducted)}
                            </div>
                          )}
                        </div>
                        {topCompanySharePending > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = payPartnerUdhaar({
                                serviceId: financeServiceId,
                                partnerId: effectivePartnerId,
                                partnerName: effectivePartnerName,
                                amount: topCompanySharePending,
                                paymentMethod: 'Card',
                              });
                              onOrderConfirmed(
                                res.ok
                                  ? 'Company Share Pending settled via Card.'
                                  : res.error || 'Could not settle Company Share Pending.'
                              );
                            }}
                            className="min-h-[34px] px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-extrabold cursor-pointer"
                          >
                            Pay Now
                          </button>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
                      <div>
                        <div className="text-slate-400">Today</div>
                        <div className="font-bold tabular-nums mt-0.5">
                          {balanceVisibility.showPartnerBalance
                            ? formatPrice(periodEarnings.today)
                            : 'Hidden'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">7 Days</div>
                        <div className="font-bold tabular-nums mt-0.5">
                          {balanceVisibility.showPartnerBalance
                            ? formatPrice(periodEarnings.week)
                            : 'Hidden'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Completed</div>
                        <div className="font-bold tabular-nums mt-0.5">{completedCount} Orders</div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (topYourEarning > 0 && !withdrawAmount) {
                            setWithdrawAmount(String(topYourEarning));
                          }
                          withdrawFormSectionRef.current?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'center',
                          });
                        }}
                        className="min-h-[42px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">payments</span>
                        <span>Withdraw</span>
                      </button>
                    </div>
                  </div>

                  {/* 3-Line Wallet Order Ledger (Post-Receipt Split) */}
                  <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm sm:text-base font-extrabold">Wallet Order Ledger</h2>
                        <p className={`text-xs ${mutedText}`}>
                          Full customer payment received first, followed by automatic company commission deduction
                        </p>
                      </div>
                      <span className="text-xs font-extrabold text-emerald-500 tabular-nums">
                        {receivedWalletOrders.length} Settled
                      </span>
                    </div>
                    {receivedWalletOrders.length === 0 ? (
                      <div className={`rounded-xl border p-4 text-center text-xs ${subtleBg} ${mutedText}`}>
                        No completed payments received yet. Complete an order to see Total Received, Company Commission, and Your Net Earning.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {receivedWalletOrders.map((ord) => {
                          const ordComm = Math.round((ord.eatsCommissionAmount || 0) * 100) / 100;
                          const ordNet = Math.max(0, Math.round((ord.amount - ordComm) * 100) / 100);
                          return (
                            <div
                              key={`ledger-${ord.id}`}
                              className={`rounded-xl border p-3 text-xs space-y-1.5 ${subtleBg}`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-extrabold">
                                  #{ord.id} · {ord.customerName} · {ord.paymentMethod}
                                </span>
                                <span className={`text-[11px] font-semibold ${mutedText}`}>
                                  {ord.createdAt}
                                </span>
                              </div>
                              <div className="pt-1.5 border-t border-slate-500/20 space-y-1 tabular-nums">
                                <div className="flex items-center justify-between font-bold text-emerald-500">
                                  <span>Total Received:</span>
                                  <span>+ {formatPrice(ord.amount)}</span>
                                </div>
                                <div className="flex items-center justify-between font-bold text-rose-400">
                                  <span>Company Commission:</span>
                                  <span>- {formatPrice(ordComm)}</span>
                                </div>
                                <div className="flex items-center justify-between font-extrabold border-t border-slate-500/20 pt-1">
                                  <span>Your Net Earning:</span>
                                  <span>{formatPrice(ordNet)}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}

            {/* Order Target Bonus Milestones */}
            <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold">Target Bonus Milestones</h2>
                  <p className={`text-xs ${mutedText}`}>
                    Complete orders to unlock bonus payouts for {meta.shortName}
                  </p>
                </div>
                <span className="text-xs font-extrabold tabular-nums text-emerald-500">
                  {completedCount} Done
                </span>
              </div>

              <div className="space-y-3">
                {BONUS_MILESTONES.map((tier) => {
                  const pct = Math.min(100, Math.round((completedCount / tier.targetOrders) * 100));
                  const unlocked = completedCount >= tier.targetOrders;
                  const claimed = bonusClaims.some((c) => c.tierId === tier.id);
                  return (
                    <div key={tier.id} className={`rounded-xl border p-3 space-y-2 ${subtleBg}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold">{tier.title}</div>
                          <div className={`text-[11px] tabular-nums ${mutedText}`}>
                            {Math.min(completedCount, tier.targetOrders)} / {tier.targetOrders} Orders ·{' '}
                            Reward {formatPrice(tier.rewardAed)}
                          </div>
                        </div>
                        {claimed ? (
                          <span className="text-xs font-extrabold text-emerald-500">Claimed</span>
                        ) : unlocked ? (
                          <button
                            type="button"
                            onClick={() => handleClaimMilestoneBonus(tier)}
                            className="min-h-[36px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                          >
                            Claim Bonus
                          </button>
                        ) : (
                          <span className={`text-xs font-bold tabular-nums ${mutedText}`}>
                            {pct}%
                          </span>
                        )}
                      </div>
                      <div className="h-2 rounded-full bg-slate-300/40 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Taxi Referral Bonus Panel (when service is taxi) */}
            {serviceId === 'taxi' && (
              <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">Captain Referral Bonus</h3>
                    <p className={`text-xs ${mutedText}`}>
                      Invite drivers/riders with code <strong className="font-mono">{taxiRefProfile.referralCode}</strong>
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-sm font-extrabold text-amber-500">
                      {formatPrice(taxiRefProfile.availableBonusAed)}
                    </div>
                    <div className={`text-[11px] ${mutedText}`}>
                      {taxiRefProfile.invitedCount} Referrals
                    </div>
                  </div>
                </div>

                {taxiRefProfile.availableBonusAed > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      value={taxiRefWithdrawAmt}
                      onChange={(e) => setTaxiRefWithdrawAmt(e.target.value)}
                      placeholder="Amount"
                      className={`w-28 min-h-[40px] rounded-xl border px-3 text-xs ${inputCls}`}
                    />
                    <input
                      type="text"
                      value={taxiRefWithdrawDetail}
                      onChange={(e) => setTaxiRefWithdrawDetail(e.target.value)}
                      placeholder="Bank IBAN or Mobile account"
                      className={`flex-1 min-h-[40px] rounded-xl border px-3 text-xs ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = requestTaxiReferralWithdrawal({
                          userKey: taxiRefProfile.userKey,
                          amountAed: Number(taxiRefWithdrawAmt),
                          method: 'Bank Transfer',
                          accountDetail: taxiRefWithdrawDetail || effectivePartnerMobile,
                          userEmail:
                            partnerSession?.email ||
                            matchedAccount?.email ||
                            matchedAccount?.registrationProfile?.email ||
                            homeUserProfile?.email ||
                            undefined,
                          userIdNumber:
                            matchedAccount?.registrationProfile?.idNumber ||
                            matchedAccount?.vehicleDetails?.idNumber ||
                            session.customer?.idNumber ||
                            undefined,
                        });
                        onOrderConfirmed(
                          res.ok
                            ? 'Referral bonus withdrawal submitted.'
                            : res.message || 'Could not withdraw referral bonus.'
                        );
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer"
                    >
                      Withdraw Bonus
                    </button>
                  </div>
                )}

                {taxiRefWithdrawals.length > 0 && (
                  <div className="space-y-1.5 text-xs">
                    {taxiRefWithdrawals.slice(0, 3).map((wd) => (
                      <div key={wd.id} className={`rounded-xl border px-3 py-2 flex justify-between ${subtleBg}`}>
                        <span>#{wd.id} · {wd.accountDetail}</span>
                        <span className="font-bold tabular-nums">
                          {formatPrice(wd.amountAed)} · {wd.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 3. MY WITHDRAW ACCOUNTS - APNA ACCOUNT ADD KARO */}
            <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-lg text-amber-500">
                      account_balance_wallet
                    </span>
                    My Withdraw Accounts - Apna Account Add Karo
                  </h3>
                  <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                    Save your Bank IBAN or Mobile Pay once and withdraw without retyping
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (showPayoutAccountForm && !editingPayoutAccountId) {
                      setShowPayoutAccountForm(false);
                    } else {
                      openAddPayoutAccountForm();
                    }
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-sm">
                    {showPayoutAccountForm && !editingPayoutAccountId ? 'close' : 'add'}
                  </span>
                  {showPayoutAccountForm && !editingPayoutAccountId ? 'Close' : '+ Add New Account'}
                </button>
              </div>

              {/* Add / Edit Account Form */}
              {showPayoutAccountForm && (
                <form
                  onSubmit={handleSavePayoutAccount}
                  className={`rounded-xl border p-3.5 space-y-3 ${subtleBg}`}
                >
                  <div className="text-xs font-extrabold">
                    {editingPayoutAccountId ? 'Edit Withdraw Account' : 'Add New Withdraw Account'}
                  </div>

                  {/* a) Type Select */}
                  <div className="flex gap-2 text-xs">
                    {(['Bank Account', 'Mobile Pay'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setPayoutFormType(t);
                          setPayoutFormBankPreset(
                            t === 'Bank Account'
                              ? countryPay.primaryBank || 'Emirates NBD'
                              : countryPay.primaryMobile || 'e& money'
                          );
                          setPayoutFormCustomBank('');
                        }}
                        className={`flex-1 min-h-[38px] rounded-xl border font-bold cursor-pointer flex items-center justify-center gap-1.5 ${
                          payoutFormType === t
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : isDark
                              ? 'border-slate-700 text-slate-300'
                              : 'border-slate-300 text-slate-700 bg-white'
                        }`}
                      >
                        <span className="material-symbols-outlined text-sm">
                          {t === 'Bank Account' ? 'account_balance' : 'smartphone'}
                        </span>
                        {t}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {/* b) Bank / Provider Dropdown */}
                    <div>
                      <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                        {payoutFormType === 'Bank Account' ? 'Bank Name' : 'Mobile Pay Provider'}
                      </label>
                      <select
                        value={payoutFormBankPreset}
                        onChange={(e) => setPayoutFormBankPreset(e.target.value)}
                        className={`w-full min-h-[40px] rounded-xl border px-3 font-semibold ${inputCls}`}
                      >
                        {bankSelectOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    {(payoutFormBankPreset === 'Other Bank' ||
                      payoutFormBankPreset === 'Other Mobile Pay') && (
                      <div>
                        <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                          Custom {payoutFormType === 'Bank Account' ? 'Bank' : 'Provider'} Name
                        </label>
                        <input
                          type="text"
                          value={payoutFormCustomBank}
                          onChange={(e) => setPayoutFormCustomBank(e.target.value)}
                          placeholder="Enter bank or wallet name"
                          className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                        />
                      </div>
                    )}

                    {/* c) Account Holder Name */}
                    <div>
                      <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                        Account Holder Name
                      </label>
                      <input
                        type="text"
                        value={payoutFormHolder}
                        onChange={(e) => setPayoutFormHolder(e.target.value)}
                        placeholder={effectivePartnerName || 'Account Holder Name'}
                        className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                      />
                    </div>

                    {/* d) Account Number / IBAN */}
                    <div>
                      <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                        {payoutFormType === 'Bank Account'
                          ? 'Account Number / IBAN'
                          : 'Account / Wallet ID (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={payoutFormIban}
                        onChange={(e) => setPayoutFormIban(e.target.value)}
                        placeholder="AE00 0000 0000 0000 0001 234"
                        className={`w-full min-h-[40px] rounded-xl border px-3 font-mono ${inputCls}`}
                      />
                    </div>

                    {/* e) Mobile Number */}
                    <div>
                      <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                        Mobile Number {payoutFormType === 'Mobile Pay' ? '(Required)' : '(Optional)'}
                      </label>
                      <input
                        type="text"
                        value={payoutFormMobile}
                        onChange={(e) => setPayoutFormMobile(e.target.value)}
                        placeholder="+971 0588070356"
                        className={`w-full min-h-[40px] rounded-xl border px-3 font-mono ${inputCls}`}
                      />
                    </div>
                  </div>

                  {/* f) Save Account Button */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Save Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPayoutAccountForm(false);
                        setEditingPayoutAccountId(null);
                      }}
                      className={`min-h-[40px] px-4 rounded-xl border text-xs font-bold cursor-pointer ${
                        isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-700'
                      }`}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Saved Accounts List */}
              {savedPayoutAccounts.length === 0 ? (
                <div className={`rounded-xl border p-3.5 text-xs ${subtleBg} ${mutedText}`}>
                  No withdraw account saved yet. Tap <strong>+ Add New Account</strong> to save your
                  Bank IBAN or Mobile Pay number.
                </div>
              ) : (
                <div className="space-y-2">
                  {savedPayoutAccounts.map((acc) => {
                    const isSelected = selectedSavedPayoutAccount?.id === acc.id;
                    const primaryNumDisplay =
                      acc.type === 'Bank Account'
                        ? maskPayoutAccountNumber(acc.accountNumber)
                        : acc.mobileNumber || maskPayoutAccountNumber(acc.accountNumber);
                    return (
                      <div
                        key={acc.id}
                        onClick={() => setSelectedSavedAccountId(acc.id)}
                        className={`rounded-xl border p-3 transition cursor-pointer ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-500/10'
                            : `${subtleBg} hover:border-slate-400/60`
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                acc.type === 'Bank Account'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'bg-sky-500/15 text-sky-500'
                              }`}
                            >
                              <span className="material-symbols-outlined text-lg">
                                {acc.type === 'Bank Account' ? 'account_balance' : 'smartphone'}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs sm:text-sm font-extrabold">
                                  {acc.bankName}
                                </span>
                                <span className="text-xs font-mono font-bold">
                                  {primaryNumDisplay}
                                </span>
                                {acc.isDefault && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                                    Default
                                  </span>
                                )}
                                {isSelected && (
                                  <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                                    Selected
                                  </span>
                                )}
                              </div>
                              <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                                Holder: <strong>{acc.holderName}</strong>
                                {acc.type === 'Bank Account' && acc.mobileNumber
                                  ? ` · Mobile: ${acc.mobileNumber}`
                                  : acc.accountNumber
                                    ? ` · ID: ${maskPayoutAccountNumber(acc.accountNumber)}`
                                    : ''}
                              </div>
                            </div>
                          </div>

                          <div
                            className="flex flex-wrap items-center gap-1.5"
                            onClick={(ev) => ev.stopPropagation()}
                          >
                            {!acc.isDefault && (
                              <button
                                type="button"
                                onClick={() => handleSetDefaultPayoutAccount(acc.id)}
                                className="px-2.5 py-1 rounded-lg border border-emerald-500/50 text-emerald-500 text-[11px] font-bold cursor-pointer"
                              >
                                Set Default
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditPayoutAccountForm(acc)}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                isDark ? 'border-slate-600 text-slate-200' : 'border-slate-300 text-slate-700'
                              }`}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePayoutAccount(acc.id)}
                              className="px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-500 text-[11px] font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4. WITHDRAW NET EARNINGS WITH FULL DETAIL */}
            <form
              ref={withdrawFormSectionRef}
              onSubmit={handleSubmitWithdraw}
              className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-extrabold">Withdraw Net Earnings</h3>
                {balanceVisibility.showPartnerBalance && (
                  <span className={`text-xs font-bold tabular-nums ${mutedText}`}>
                    Max:{' '}
                    {formatPrice(
                      Math.max(
                        walletSummary.availableWallet,
                        Math.round(
                          (walletSummary.combinedAllMethodsBalance +
                            claimedTotalBonus +
                            (serviceId === 'taxi' ? taxiRefProfile.totalEarnedAed : 0)) *
                            100
                        ) / 100
                      )
                    )}
                  </span>
                )}
              </div>

              {selectedSavedPayoutAccount ? (
                <div className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${subtleBg}`}>
                  <div>
                    <div className={`text-[11px] ${mutedText}`}>Withdraw To Saved Account</div>
                    <div className="font-extrabold mt-0.5">
                      {selectedSavedPayoutAccount.bankName} ·{' '}
                      <span className="font-mono">
                        {selectedSavedPayoutAccount.type === 'Bank Account'
                          ? maskPayoutAccountNumber(selectedSavedPayoutAccount.accountNumber)
                          : selectedSavedPayoutAccount.mobileNumber ||
                            maskPayoutAccountNumber(selectedSavedPayoutAccount.accountNumber)}
                      </span>{' '}
                      · {selectedSavedPayoutAccount.holderName}
                    </div>
                  </div>
                  {savedPayoutAccounts.length > 1 && (
                    <select
                      value={selectedSavedPayoutAccount.id}
                      onChange={(e) => setSelectedSavedAccountId(e.target.value)}
                      className={`min-h-[34px] rounded-lg border px-2 text-xs font-bold ${inputCls}`}
                    >
                      {savedPayoutAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.bankName} (
                          {acc.type === 'Bank Account'
                            ? maskPayoutAccountNumber(acc.accountNumber)
                            : acc.mobileNumber}
                          )
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="flex gap-2">
                    {(['Bank', 'Mobile Pay'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setWithdrawMethod(m);
                          setWithdrawProvider(
                            m === 'Bank' ? countryPay.primaryBank : countryPay.primaryMobile
                          );
                        }}
                        className={`flex-1 min-h-[40px] rounded-xl border font-bold cursor-pointer ${
                          withdrawMethod === m
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : isDark
                              ? 'border-slate-700 text-slate-300'
                              : 'border-slate-300 text-slate-700'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={withdrawProvider}
                    onChange={(e) => setWithdrawProvider(e.target.value)}
                    placeholder="Bank / Wallet Provider"
                    className={`min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                  <input
                    type="text"
                    value={withdrawAccountDetail}
                    onChange={(e) => setWithdrawAccountDetail(e.target.value)}
                    placeholder={accountNumber || iban || 'Account / IBAN / Mobile Number'}
                    className={`sm:col-span-2 min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                </div>
              )}

              <div className="flex gap-2 text-xs">
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder={`Amount (${resolvedPartnerCountry.currency})`}
                  className={`flex-1 min-h-[42px] rounded-xl border px-3 font-bold ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() =>
                    setWithdrawAmount(
                      String(
                        Math.round(
                          (walletSummary.combinedAllMethodsBalance +
                            claimedTotalBonus +
                            (serviceId === 'taxi' ? taxiRefProfile.totalEarnedAed : 0)) *
                            100
                        ) / 100
                      )
                    )
                  }
                  className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold cursor-pointer"
                >
                  Max
                </button>
              </div>

              {/* Live Withdraw Summary */}
              {balanceVisibility.showPartnerBalance &&
                (() => {
                  const combinedPartnerBalance =
                    Math.round(
                      (walletSummary.combinedAllMethodsBalance +
                        claimedTotalBonus +
                        (serviceId === 'taxi' ? taxiRefProfile.totalEarnedAed : 0)) *
                        100
                    ) / 100;
                  const enteredAmt = Math.max(0, Number(withdrawAmount) || 0);
                  const exceeds = enteredAmt > combinedPartnerBalance;
                  return (
                    <div className={`rounded-xl border p-3 space-y-1.5 text-xs ${subtleBg}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold">Your Balance:</span>
                        <span className="font-black tabular-nums text-emerald-500">
                          {formatPrice(combinedPartnerBalance)}
                        </span>
                      </div>
                      {balanceVisibility.showCompanyBalance && (
                        <div className="flex items-center justify-between">
                          <span className={mutedText}>Company Balance (Auto-Cut)</span>
                          <span
                            className={`font-bold tabular-nums ${
                              walletSummary.udhaarBalance > 0 ? 'text-rose-500' : 'text-emerald-500'
                            }`}
                          >
                            {walletSummary.udhaarBalance > 0
                              ? `-${formatPrice(walletSummary.udhaarBalance)}`
                              : 'Clear'}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className={mutedText}>Withdraw Amount</span>
                        <span
                          className={`font-bold tabular-nums ${
                            exceeds ? 'text-rose-500' : 'text-amber-500'
                          }`}
                        >
                          -{formatPrice(enteredAmt)}
                        </span>
                      </div>
                    </div>
                  );
                })()}

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                Request Payout Transfer
              </button>
            </form>

            {/* 5. WITHDRAW HISTORY */}
            <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold">Withdraw History</h3>
                  <p className={`text-[11px] ${mutedText}`}>
                    Track all payout requests for {meta.shortName}
                  </p>
                </div>
                <span className={`text-xs font-bold tabular-nums ${mutedText}`}>
                  {serviceWithdrawals.length} Requests
                </span>
              </div>

              {serviceWithdrawals.length === 0 ? (
                <div className={`rounded-xl border p-3.5 text-xs ${subtleBg} ${mutedText}`}>
                  No withdrawal requests yet.
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  {serviceWithdrawals.map((w) => {
                    const statusBadgeCls =
                      w.status === 'Paid to Bank'
                        ? 'bg-emerald-600/15 text-emerald-500 border-emerald-500/30'
                        : w.status === 'Partially Paid'
                          ? 'bg-sky-500/15 text-sky-500 border-sky-500/30'
                          : 'bg-amber-500/15 text-amber-500 border-amber-500/30';
                    return (
                      <div
                        key={w.id}
                        className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${subtleBg}`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-extrabold flex flex-wrap items-center gap-1.5">
                            <span className="font-mono">#{w.id}</span>
                            <span>·</span>
                            <span>{w.providerName}</span>
                          </div>
                          <div className={`text-[11px] truncate ${mutedText}`}>
                            Account: {w.accountDetail} · Date: {w.createdAt}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-sm font-extrabold tabular-nums">
                            {formatPrice(w.amount)}
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full border text-[10px] font-extrabold ${statusBadgeCls}`}
                          >
                            {w.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* COMPANY BANK ACCOUNTS - PAYMENT KE LIYE (BOTTOM / LAST) */}
            <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-lg text-emerald-500">
                      account_balance
                    </span>
                    Company Bank Accounts - Payment Ke Liye
                  </h2>
                  <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                    Active Company Bank &amp; Mobile Pay details for {resolvedPartnerCountry.flag}{' '}
                    {resolvedPartnerCountry.name} &amp; Global Settlement
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-500 text-[11px] font-extrabold">
                  {companyBankAccounts.length} Active
                </span>
              </div>

              {companyBankAccounts.length === 0 ? (
                <div className={`rounded-xl border p-3 text-xs ${subtleBg} ${mutedText}`}>
                  No active company bank accounts configured yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {companyBankAccounts.map((acc, idx) => {
                    const copyValue =
                      acc.iban?.trim() ||
                      acc.accountNumber?.trim() ||
                      acc.mobilePayNumber?.trim() ||
                      '';
                    const isCopied = copiedBankAccountId === acc.id;
                    return (
                      <div
                        key={acc.id}
                        className={`rounded-xl border p-3 space-y-2 ${subtleBg}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-extrabold">
                                [{idx + 1}]
                              </span>
                              <span className="text-xs sm:text-sm font-extrabold">
                                Bank Name: {acc.isGlobalMobile ? acc.mobileName || acc.bankName : acc.bankName}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600">
                                {acc.countryFlag} {acc.countryName}
                              </span>
                            </div>
                            <div className={`text-[11px] font-semibold ${mutedText}`}>
                              Account Title:{' '}
                              <span className="font-bold">{acc.accountTitle || acc.companyName}</span>
                            </div>
                            <div className="text-xs font-mono font-bold break-all">
                              <span className={`font-sans font-semibold ${mutedText}`}>
                                Account Number / IBAN:{' '}
                              </span>
                              {acc.isGlobalMobile
                                ? acc.paymentNumber || acc.mobilePayNumber || acc.iban || acc.accountNumber
                                : acc.iban || acc.accountNumber}
                            </div>
                            {acc.accountNumber && acc.iban && acc.accountNumber !== acc.iban && (
                              <div className={`text-[11px] font-mono ${mutedText}`}>
                                Account Number: {acc.accountNumber}
                              </div>
                            )}
                            {acc.mobilePayNumber && !acc.isGlobalMobile && (
                              <div className={`text-[11px] ${mutedText}`}>
                                Mobile Pay ({acc.mobilePayProvider || 'Pay'}):{' '}
                                <span className="font-mono font-bold">{acc.mobilePayNumber}</span>
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              handleCopyCompanyIban(
                                acc.id,
                                copyValue,
                                acc.iban ? `${acc.bankName} IBAN` : `${acc.bankName} Account`
                              )
                            }
                            className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold flex items-center gap-1 shrink-0 cursor-pointer transition ${
                              isCopied
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-900 hover:bg-slate-800 text-white'
                            }`}
                          >
                            <span className="material-symbols-outlined text-sm">
                              {isCopied ? 'check' : 'content_copy'}
                            </span>
                            {isCopied ? 'Copied!' : 'Copy IBAN'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==================== 4. 1-TO-1 ORDER CHAT ==================== */}
        {activeTab === 'messages' && (
          <section className="space-y-3" aria-label="Partner Order Chat">
            <OrderGroupChatView
              viewerRole="partner"
              viewerId={effectivePartnerId}
              viewerName={effectivePartnerName}
              theme={isDark ? 'dark' : 'light'}
              serviceFilter={serviceId}
              partnerIdFilter={effectivePartnerId}
              partnerNameFilter={effectivePartnerName}
              initialOrderId={partnerChatOrderId}
              fallbackRooms={partnerGroupChatFallbackRooms}
              hasBottomNav={!hideBottomNav}
              onToast={(msg) => {
                onOrderConfirmed(msg);
              }}
              emptyTitle="No Messages Yet"
              emptySubtitle="When an order arrives, your 1-to-1 chat with the customer opens here."
            />
          </section>
        )}

        {/* ==================== 5. PROFILE ==================== */}
        {activeTab === 'profile' && (() => {
          let storedAvatar = '';
          try {
            storedAvatar =
              window.localStorage.getItem(`sc_partner_avatar_${serviceId}_${effectivePartnerId}`) || '';
          } catch {
            storedAvatar = '';
          }
          const resolvedPartnerPhoto =
            partnerAvatarPreview ||
            storedAvatar ||
            partnerSession?.photoUrl ||
            matchedAccount?.photoUrl ||
            '';
          const baseVisibleServices =
            serviceId === 'taxi'
              ? catalogItems.filter((item) => item.rawServiceId === 'taxi' || item.serviceId === financeServiceId)
              : catalogItems;
          const cleanCatalogQuery = catalogSearch.trim().toLowerCase();
          const visibleServices = cleanCatalogQuery
            ? baseVisibleServices.filter(
                (item) =>
                  item.name.toLowerCase().includes(cleanCatalogQuery) ||
                  (item.category || '').toLowerCase().includes(cleanCatalogQuery) ||
                  (item.details || '').toLowerCase().includes(cleanCatalogQuery)
              )
            : baseVisibleServices;
          const shopNameLabel =
            serviceId === 'eats'
              ? 'Restaurant / Kitchen Name *'
              : serviceId === 'mart'
                ? 'Mart / Store Name *'
                : serviceId === 'spa'
                  ? 'SPA / Salon Name *'
                  : serviceId === 'taxi'
                    ? 'Taxi Business / Fleet Name *'
                    : serviceId === 'homeservices'
                      ? 'Shop / Workshop / Company Name *'
                      : 'Shop / Store Name *';
          const numericPreviewPrice = Number(newItemPrice) || 0;
          const numericPreviewDisc = Math.min(95, Math.max(0, Number(newItemDiscountPct) || 0));
          const finalPreviewPrice =
            numericPreviewPrice > 0
              ? Math.round(numericPreviewPrice * (1 - numericPreviewDisc / 100) * 100) / 100
              : 0;

          return (
          <section className="space-y-4" aria-label="Partner Profile">
            <PartnerIdAccountCard
              account={partnerIdAccountInfo}
              theme={isDark ? 'dark' : 'light'}
              walletBalanceLabel={
                balanceVisibility.showPartnerBalance
                  ? formatPrice(walletSummary.yourEarning)
                  : undefined
              }
              pendingDueLabel={
                balanceVisibility.showCompanyBalance
                  ? formatPrice(walletSummary.companySharePending)
                  : undefined
              }
              approvalStatusLabel={matchedAccount?.approvalStatus || 'active'}
              onNotify={onOrderConfirmed}
            />
            {/* WhatsApp Number Input Box (Auto Order Alerts - Profile Only) */}
            <PartnerWhatsAppAlertCard
              key={auth.currentUser?.uid || effectivePartnerId}
              partnerId={effectivePartnerId}
              serviceId={serviceId}
              partnerName={effectivePartnerName}
              partnerMobile={effectivePartnerMobile}
              countryCode={partnerCountryCode}
              city={shopCityInput || resolvedSavedShopCity || undefined}
              area={matchedAccount?.registrationProfile?.area || undefined}
              specialty={
                matchedAccount?.registrationProfile?.homeServiceDetails?.skills?.join(', ') ||
                partnerVehicleType ||
                undefined
              }
              vehicleType={partnerVehicleType || undefined}
              isOnline={isOnline && !partner48hSummary.isRestricted}
              approvalStatus={
                partner48hSummary.isRestricted
                  ? 'suspended'
                  : isPartnerApprovalBlocked
                    ? 'pending'
                    : 'approved'
              }
              variant={isDark ? 'dark' : 'light'}
              onSaved={(wa) => {
                onOrderConfirmed(`WhatsApp number ${wa} saved for automatic order alerts.`);
              }}
            />
            {/* Identity & Verification Card with Profile Photo Upload beside Name */}
            <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <div className="w-16 h-16 rounded-2xl bg-slate-800 text-white flex items-center justify-center font-extrabold text-lg overflow-hidden border border-slate-300/40">
                      {resolvedPartnerPhoto ? (
                        <ResilientImage
                          src={resolvedPartnerPhoto}
                          alt={effectivePartnerName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{effectivePartnerName.slice(0, 2).toUpperCase()}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => partnerAvatarInputRef.current?.click()}
                      aria-label="Upload Partner Photo"
                      className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white border-2 border-white flex items-center justify-center shadow cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]">photo_camera</span>
                    </button>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-extrabold truncate">{effectivePartnerName}</h2>
                      <label className="min-h-[40px] px-3 rounded-lg border border-emerald-500/40 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-600 dark:text-emerald-400 text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0">
                        <span className="material-symbols-outlined text-[15px]">upload</span>
                        <span>{resolvedPartnerPhoto ? 'Change Photo' : 'Upload Photo'}</span>
                        <input
                          ref={partnerAvatarInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.currentTarget.value = '';
                            void handlePartnerPhotoUpload(f);
                          }}
                        />
                      </label>
                    </div>
                    <p className={`text-xs truncate ${mutedText}`}>
                      {meta.shortName} · {effectivePartnerMobile || 'Registered Partner'}
                    </p>
                    <p className="text-xs font-bold text-emerald-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span>
                        {approvalLabel} · {resolvedPartnerCountry.flag} {resolvedPartnerCountry.name} (
                        {resolvedPartnerCountry.currency})
                      </span>
                      {matchedAccount?.autoVerified && approvalSnapshot.status === 'approved' && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-600 dark:text-emerald-300 text-[10px] font-extrabold uppercase">
                          Auto Verified
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPortalModalOpen(true)}
                  className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer ${subtleBg}`}
                >
                  Docs &amp; Full Studio
                </button>
              </div>

              {approvalSnapshot.status === 'rejected' && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-3 text-xs text-rose-700 dark:text-rose-200 space-y-1.5">
                  <div className="font-extrabold">
                    Document Verification Rejected{approvalSnapshot.rejectReason ? `: ${approvalSnapshot.rejectReason}` : ''}
                  </div>
                  <p className="text-[11px]">
                    Open Docs &amp; Full Studio to re-upload clear documents.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void fetchServerNotificationsForAccount(effectivePartnerId);
                      setIsPortalModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Re-upload Clear Document ({getPartnerNotifications(effectivePartnerId).length} Alerts)
                  </button>
                </div>
              )}

              {expiredDocs.length > 0 && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs text-amber-500 font-semibold">
                  {expiredDocs.length} document(s) require renewal. Open Docs &amp; Full Studio to upload updated files.
                </div>
              )}
            </div>

            {/* Customer Ratings & Reviews Summary Card */}
            <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold">Customer Ratings &amp; Reviews</h3>
                  <p className={`text-[11px] ${mutedText}`}>
                    Live average rating from verified post-delivery customer feedback
                  </p>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-amber-500/15 border border-amber-400/40 px-3 py-1.5">
                  <span className="text-lg font-extrabold text-amber-500 tabular-nums">
                    ★ {partnerRatingSummary.formattedRating}
                  </span>
                  <span className={`text-[11px] font-bold tabular-nums ${mutedText}`}>
                    ({partnerRatingSummary.reviewCount}{' '}
                    {partnerRatingSummary.reviewCount === 1 ? 'review' : 'reviews'})
                  </span>
                </div>
              </div>

              {partnerRatingSummary.ratedOrders.length === 0 ? (
                <div className={`rounded-xl border p-3 text-xs ${subtleBg} ${mutedText}`}>
                  No post-delivery customer reviews submitted yet. Customers can rate their experience as soon as orders are delivered.
                </div>
              ) : (
                <div className="space-y-2">
                  {partnerRatingSummary.ratedOrders.slice(0, 5).map((rOrd) => (
                    <div
                      key={rOrd.id}
                      className={`rounded-xl border p-3 text-xs space-y-1 ${subtleBg}`}
                    >
                      <div className="flex items-center justify-between gap-2 font-extrabold">
                        <span>
                          {rOrd.customerName}{' '}
                          <span className={`text-[10px] font-mono ${mutedText}`}>#{rOrd.id}</span>
                        </span>
                        <span className="text-amber-500 tabular-nums">
                          {'★'.repeat(rOrd.customerRating || 0)}
                          <span className="opacity-30">
                            {'★'.repeat(Math.max(0, 5 - (rOrd.customerRating || 0)))}
                          </span>{' '}
                          ({rOrd.customerRating}/5)
                        </span>
                      </div>
                      {rOrd.customerReview && (
                        <p className="text-[11px] italic opacity-90">
                          &ldquo;{rOrd.customerReview}&rdquo;
                        </p>
                      )}
                      <div className={`text-[10px] ${mutedText}`}>
                        {rOrd.summary}
                        {rOrd.ratedAtIso
                          ? ` · ${new Date(rOrd.ratedAtIso).toLocaleDateString()}`
                          : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <ReferralQrScannerPanel
              accountId={effectivePartnerId}
              accountRole="partner"
              accountName={effectivePartnerName}
              referralCode={serviceId === 'taxi' ? taxiRefProfile.referralCode : undefined}
              rewardAmountLabel={formatPrice(partnerAmount)}
              onScannedResult={(parsed) =>
                onOrderConfirmed(
                  `Scanned Referral QR: ${parsed.code}${parsed.uid ? ` (ID: ${parsed.uid})` : ''}`
                )
              }
              onNotify={(msg) => onOrderConfirmed(msg)}
            />

            {/* Shop / Business Name & Details Card (All Partner Services) */}
            <form onSubmit={handleSaveShopProfile} className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold">Shop / Business Profile</h3>
                  <p className={`text-[11px] ${mutedText}`}>
                    Enter or update your shop / restaurant / salon name, address, and timings here.
                  </p>
                </div>
                <span className="text-[11px] font-bold text-emerald-500">
                  {meta.shortName}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <label className="space-y-1 sm:col-span-2">
                  <span className={`text-[11px] font-bold ${mutedText}`}>{shopNameLabel}</span>
                  <input
                    type="text"
                    value={shopNameInput}
                    onChange={(e) => {
                      shopFormDirtyRef.current = true;
                      setShopNameInput(e.target.value);
                    }}
                    placeholder={`Enter your ${meta.shortName} shop or business name`}
                    className={`w-full min-h-[42px] rounded-xl border px-3 font-semibold ${inputCls}`}
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className={`text-[11px] font-bold ${mutedText}`}>
                    City ({resolvedPartnerCountry.flag} {resolvedPartnerCountry.name} Only)
                  </span>
                  <select
                    value={shopCityInput || partnerCountryCities[0]?.name || ''}
                    onChange={(e) => {
                      shopFormDirtyRef.current = true;
                      setShopCityInput(e.target.value);
                    }}
                    className={`w-full min-h-[40px] rounded-xl border px-3 font-semibold ${inputCls}`}
                  >
                    {partnerCountryCities.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className={`text-[11px] font-bold ${mutedText}`}>Shop / Branch Address</span>
                  <input
                    type="text"
                    value={shopAddressInput}
                    onChange={(e) => {
                      shopFormDirtyRef.current = true;
                      setShopAddressInput(e.target.value);
                    }}
                    placeholder="Street, Area, Building, City"
                    className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                </label>

                <label className="space-y-1">
                  <span className={`text-[11px] font-bold ${mutedText}`}>Opening Time</span>
                  <input
                    type="text"
                    value={shopOpenTime}
                    onChange={(e) => {
                      shopFormDirtyRef.current = true;
                      setShopOpenTime(e.target.value);
                    }}
                    placeholder="09:00 AM"
                    className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                </label>

                <label className="space-y-1">
                  <span className={`text-[11px] font-bold ${mutedText}`}>Closing Time</span>
                  <input
                    type="text"
                    value={shopCloseTime}
                    onChange={(e) => {
                      shopFormDirtyRef.current = true;
                      setShopCloseTime(e.target.value);
                    }}
                    placeholder="10:00 PM"
                    className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                </label>
              </div>

              {(() => {
                const rp = matchedAccount?.registrationProfile;
                const shopMapCoords = resolveEntityCoords({
                  liveLocation: rp?.liveLocation,
                  mapPin: rp?.mapPin,
                  countryCode: resolvedPartnerCountry.code,
                  countryName: resolvedPartnerCountry.name,
                  city: shopCityInput || rp?.city,
                  area: rp?.area,
                });
                return (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wide flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Shop / Service Live Google Map</span>
                    </div>
                    <LocationPinCard
                      apiKey={mapsConfig.apiKey}
                      quotaExceeded={mapsConfig.quotaExceeded}
                      lat={shopMapCoords.lat}
                      lng={shopMapCoords.lng}
                      title={shopNameInput || effectivePartnerName}
                      address={
                        [shopAddressInput, shopCityInput, resolvedPartnerCountry.name]
                          .filter(Boolean)
                          .join(', ') || resolvedPartnerCountry.name
                      }
                      region={resolvedPartnerCountry.code}
                      heightClass="h-44"
                      darkTheme={isDark}
                    />
                  </div>
                );
              })()}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Save Shop Name &amp; Details
                </button>
              </div>
            </form>

            {/* Delivery Documents (Optional - If Self-Delivery) for EATS & MART Partners */}
            {(serviceId === 'eats' || serviceId === 'mart') && (
              <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">
                      Delivery Documents (Optional - If Self-Delivery)
                    </h3>
                    <p className={`text-[11px] ${mutedText}`}>
                      Upload your Rider / Driving License and Bike Papers / Registration anytime if you handle self-delivery.
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                      savedRiderLicenseAsset?.url && savedBikePapersAsset?.url
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/40'
                        : isDark
                          ? 'bg-slate-800 text-slate-300 border border-slate-700'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {savedRiderLicenseAsset?.url && savedBikePapersAsset?.url
                      ? 'Both Uploaded ✓'
                      : 'Optional'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* 1. Rider / Driving License */}
                  <div className={`rounded-xl border p-3 space-y-2.5 ${subtleBg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-extrabold">Rider / Driving License</div>
                        <div className={`text-[10px] ${mutedText}`}>Optional (Self-Delivery)</div>
                      </div>
                      <span
                        className={`text-[10px] font-extrabold ${
                          savedRiderLicenseAsset?.url ? 'text-emerald-500' : mutedText
                        }`}
                      >
                        {savedRiderLicenseAsset?.url ? 'Uploaded ✓' : 'Not Uploaded'}
                      </span>
                    </div>

                    {savedRiderLicenseAsset?.url ? (
                      <div className="rounded-lg border border-slate-500/25 overflow-hidden bg-slate-900/20">
                        <ResilientImage
                          src={savedRiderLicenseAsset.firebaseUrl || savedRiderLicenseAsset.url}
                          alt="Rider / Driving License"
                          className="w-full h-32 object-cover"
                        />
                      </div>
                    ) : (
                      <div
                        className={`h-24 rounded-lg border border-dashed flex flex-col items-center justify-center gap-1 ${
                          isDark
                            ? 'border-slate-700 text-slate-400'
                            : 'border-slate-300 text-slate-500'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[22px]">badge</span>
                        <span className="text-[11px] font-semibold">No license uploaded yet</span>
                      </div>
                    )}

                    {deliveryDocUploadState.riderLicense.uploading && (
                      <div className="text-[11px] font-bold text-blue-500 tabular-nums">
                        Uploading... {deliveryDocUploadState.riderLicense.percent}%
                      </div>
                    )}
                    {deliveryDocUploadState.riderLicense.sizeNotice && (
                      <div className="text-[10px] font-semibold text-emerald-500">
                        {deliveryDocUploadState.riderLicense.sizeNotice}
                      </div>
                    )}
                    {deliveryDocUploadState.riderLicense.error && (
                      <div className="text-[10px] font-semibold text-rose-500">
                        {deliveryDocUploadState.riderLicense.error}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deliveryDocUploadState.riderLicense.uploading}
                        onClick={() => riderLicenseFileInputRef.current?.click()}
                        className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">upload_file</span>
                        <span>{savedRiderLicenseAsset?.url ? 'Replace File' : 'Upload File'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={deliveryDocUploadState.riderLicense.uploading}
                        onClick={() => riderLicenseCameraInputRef.current?.click()}
                        className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">photo_camera</span>
                        <span>Camera</span>
                      </button>
                      {savedRiderLicenseAsset?.url && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDeliveryDoc('riderLicense')}
                          className="min-h-[36px] px-2.5 rounded-lg border border-rose-400/50 text-rose-500 text-[11px] font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                      <input
                        ref={riderLicenseFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.currentTarget.value = '';
                          void handleDeliveryDocUpload('riderLicense', f);
                        }}
                      />
                      <input
                        ref={riderLicenseCameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.currentTarget.value = '';
                          void handleDeliveryDocUpload('riderLicense', f);
                        }}
                      />
                    </div>
                  </div>

                  {/* 2. Bike Papers / Registration */}
                  <div className={`rounded-xl border p-3 space-y-2.5 ${subtleBg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-extrabold">Bike Papers / Registration</div>
                        <div className={`text-[10px] ${mutedText}`}>Optional (Self-Delivery)</div>
                      </div>
                      <span
                        className={`text-[10px] font-extrabold ${
                          savedBikePapersAsset?.url ? 'text-emerald-500' : mutedText
                        }`}
                      >
                        {savedBikePapersAsset?.url ? 'Uploaded ✓' : 'Not Uploaded'}
                      </span>
                    </div>

                    {savedBikePapersAsset?.url ? (
                      <div className="rounded-lg border border-slate-500/25 overflow-hidden bg-slate-900/20">
                        <ResilientImage
                          src={savedBikePapersAsset.firebaseUrl || savedBikePapersAsset.url}
                          alt="Bike Papers / Registration"
                          className="w-full h-32 object-cover"
                        />
                      </div>
                    ) : (
                      <div
                        className={`h-24 rounded-lg border border-dashed flex flex-col items-center justify-center gap-1 ${
                          isDark
                            ? 'border-slate-700 text-slate-400'
                            : 'border-slate-300 text-slate-500'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[22px]">two_wheeler</span>
                        <span className="text-[11px] font-semibold">No bike papers uploaded yet</span>
                      </div>
                    )}

                    {deliveryDocUploadState.bikePapers.uploading && (
                      <div className="text-[11px] font-bold text-blue-500 tabular-nums">
                        Uploading... {deliveryDocUploadState.bikePapers.percent}%
                      </div>
                    )}
                    {deliveryDocUploadState.bikePapers.sizeNotice && (
                      <div className="text-[10px] font-semibold text-emerald-500">
                        {deliveryDocUploadState.bikePapers.sizeNotice}
                      </div>
                    )}
                    {deliveryDocUploadState.bikePapers.error && (
                      <div className="text-[10px] font-semibold text-rose-500">
                        {deliveryDocUploadState.bikePapers.error}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deliveryDocUploadState.bikePapers.uploading}
                        onClick={() => bikePapersFileInputRef.current?.click()}
                        className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">upload_file</span>
                        <span>{savedBikePapersAsset?.url ? 'Replace File' : 'Upload File'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={deliveryDocUploadState.bikePapers.uploading}
                        onClick={() => bikePapersCameraInputRef.current?.click()}
                        className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">photo_camera</span>
                        <span>Camera</span>
                      </button>
                      {savedBikePapersAsset?.url && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDeliveryDoc('bikePapers')}
                          className="min-h-[36px] px-2.5 rounded-lg border border-rose-400/50 text-rose-500 text-[11px] font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                      <input
                        ref={bikePapersFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.currentTarget.value = '';
                          void handleDeliveryDocUpload('bikePapers', f);
                        }}
                      />
                      <input
                        ref={bikePapersCameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.currentTarget.value = '';
                          void handleDeliveryDocUpload('bikePapers', f);
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Food Safety Documents for EATS & MART Partners */}
            {(serviceId === 'eats' || serviceId === 'mart') && (
              <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">Food Safety Documents</h3>
                    <p className={`text-[11px] ${mutedText}`}>
                      Upload your Food Safety Certificate Photo anytime from your account.
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                      savedFoodSafetyAsset?.url
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/40'
                        : 'bg-amber-500/15 text-amber-500 border border-amber-500/40'
                    }`}
                  >
                    {savedFoodSafetyAsset?.url ? 'Uploaded ✓' : 'Pending Upload'}
                  </span>
                </div>

                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-600 dark:text-amber-300">
                  Note: Food Safety Certificate Photo is Mandatory in UAE
                </div>

                <div className={`rounded-xl border p-3 space-y-2.5 text-xs ${subtleBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-extrabold">Food Safety Certificate Photo</div>
                      <div className={`text-[10px] ${mutedText}`}>
                        Upload later anytime from your {meta.shortName} account
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-extrabold ${
                        savedFoodSafetyAsset?.url ? 'text-emerald-500' : mutedText
                      }`}
                    >
                      {savedFoodSafetyAsset?.url ? 'Uploaded ✓' : 'Not Uploaded'}
                    </span>
                  </div>

                  {savedFoodSafetyAsset?.url ? (
                    <div className="rounded-lg border border-slate-500/25 overflow-hidden bg-slate-900/20">
                      <ResilientImage
                        src={savedFoodSafetyAsset.firebaseUrl || savedFoodSafetyAsset.url}
                        alt="Food Safety Certificate Photo"
                        className="w-full h-36 object-cover"
                      />
                    </div>
                  ) : (
                    <div
                      className={`h-24 rounded-lg border border-dashed flex flex-col items-center justify-center gap-1 ${
                        isDark
                          ? 'border-slate-700 text-slate-400'
                          : 'border-slate-300 text-slate-500'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[22px]">verified_user</span>
                      <span className="text-[11px] font-semibold">
                        No Food Safety Certificate uploaded yet
                      </span>
                    </div>
                  )}

                  {deliveryDocUploadState.foodSafety.uploading && (
                    <div className="text-[11px] font-bold text-blue-500 tabular-nums">
                      Uploading... {deliveryDocUploadState.foodSafety.percent}%
                    </div>
                  )}
                  {deliveryDocUploadState.foodSafety.sizeNotice && (
                    <div className="text-[10px] font-semibold text-emerald-500">
                      {deliveryDocUploadState.foodSafety.sizeNotice}
                    </div>
                  )}
                  {deliveryDocUploadState.foodSafety.error && (
                    <div className="text-[10px] font-semibold text-rose-500">
                      {deliveryDocUploadState.foodSafety.error}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deliveryDocUploadState.foodSafety.uploading}
                      onClick={() => foodSafetyFileInputRef.current?.click()}
                      className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">upload_file</span>
                      <span>{savedFoodSafetyAsset?.url ? 'Replace File' : 'Upload File'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={deliveryDocUploadState.foodSafety.uploading}
                      onClick={() => foodSafetyCameraInputRef.current?.click()}
                      className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">photo_camera</span>
                      <span>Camera</span>
                    </button>
                    {savedFoodSafetyAsset?.url && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDeliveryDoc('foodSafety')}
                        className="min-h-[36px] px-2.5 rounded-lg border border-rose-400/50 text-rose-500 text-[11px] font-bold cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                    <input
                      ref={foodSafetyFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.currentTarget.value = '';
                        void handleDeliveryDocUpload('foodSafety', f);
                      }}
                    />
                    <input
                      ref={foodSafetyCameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.currentTarget.value = '';
                        void handleDeliveryDocUpload('foodSafety', f);
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* MY STAFF / MY TEAM — Add Your Therapist (SPA Partner Only) */}
            {serviceId === 'spa' && (
              <div className={`rounded-2xl border p-4 space-y-3.5 ${cardBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">
                      My Staff / My Team - Add Your Therapist
                    </h3>
                    <p className={`text-[11px] ${mutedText}`}>
                      Add unlimited therapists with photo, gender, role &amp; experience. Assigned staff appears on Orders &amp; Customer App.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (showAddStaffForm && !editingStaffId) {
                        resetStaffForm();
                      } else {
                        setEditingStaffId(null);
                        setStaffPhoto('');
                        setStaffName('');
                        setStaffGender('Female');
                        setStaffRole('Massage Therapist');
                        setStaffExp('5 Years Exp.');
                        setStaffAvailable(true);
                        setShowAddStaffForm(true);
                      }
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {showAddStaffForm ? 'close' : 'person_add'}
                    </span>
                    <span>{showAddStaffForm ? 'Close Form' : '+ Add New Staff'}</span>
                  </button>
                </div>

                {showAddStaffForm && (
                  <form
                    onSubmit={handleSaveStaff}
                    className={`rounded-2xl border p-3.5 space-y-3 text-xs ${subtleBg}`}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="w-16 h-16 rounded-full bg-slate-800 border-2 border-emerald-500/50 overflow-hidden flex items-center justify-center shrink-0">
                        {staffPhoto ? (
                          <img
                            src={staffPhoto}
                            alt="Staff Preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="material-symbols-outlined text-[26px] text-slate-400">
                            person
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => staffPhotoInputRef.current?.click()}
                          className="min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                          <span>{staffPhoto ? 'Change Staff Photo' : 'Upload Photo / Take Photo'}</span>
                        </button>
                        {staffPhoto && (
                          <button
                            type="button"
                            onClick={() => setStaffPhoto('')}
                            className="min-h-[38px] px-2.5 rounded-xl border border-rose-400/50 text-rose-400 text-xs font-bold cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                        <input
                          ref={staffPhotoInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.currentTarget.value = '';
                            void handleStaffPhotoUpload(f);
                          }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="space-y-1 sm:col-span-2">
                        <span className={`text-[11px] font-bold ${mutedText}`}>Staff Full Name *</span>
                        <input
                          type="text"
                          value={staffName}
                          onChange={(e) => setStaffName(e.target.value)}
                          placeholder="e.g., Amina Al-Mansoor"
                          required
                          className={`w-full min-h-[40px] rounded-xl border px-3 font-semibold ${inputCls}`}
                        />
                      </label>

                      <div className="space-y-1 sm:col-span-2">
                        <span className={`text-[11px] font-bold block ${mutedText}`}>Gender</span>
                        <div className="grid grid-cols-3 gap-2">
                          {(['Female', 'Male', 'Shemale / Other'] as const).map((g) => (
                            <button
                              key={g}
                              type="button"
                              onClick={() => setStaffGender(g)}
                              className={`min-h-[40px] px-2 rounded-xl border text-[11px] sm:text-xs font-extrabold cursor-pointer text-center ${
                                staffGender === g
                                  ? 'bg-emerald-600 border-emerald-500 text-white'
                                  : `border-slate-500/30 ${cardBg}`
                              }`}
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className={`text-[11px] font-bold block ${mutedText}`}>Available Status</span>
                        <button
                          type="button"
                          onClick={() => setStaffAvailable((v) => !v)}
                          className={`w-full min-h-[40px] rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                            staffAvailable
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-400'
                              : 'bg-rose-500/15 border-rose-400/50 text-rose-300'
                          }`}
                        >
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${
                              staffAvailable ? 'bg-emerald-400' : 'bg-rose-400'
                            }`}
                          />
                          <span>{staffAvailable ? 'Available: ON' : 'Available: OFF'}</span>
                        </button>
                      </div>

                      <label className="space-y-1">
                        <span className={`text-[11px] font-bold ${mutedText}`}>Experience</span>
                        <input
                          type="text"
                          value={staffExp}
                          onChange={(e) => setStaffExp(e.target.value)}
                          placeholder="e.g., 5 Years"
                          className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                        />
                      </label>

                      <div className="space-y-1.5 sm:col-span-2">
                        <span className={`text-[11px] font-bold block ${mutedText}`}>
                          Role / Skill (Select Quick Chip or Type Custom)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            'Massage Therapist',
                            'Facial Expert',
                            'Hair Stylist',
                            'Moroccan Bath Expert',
                            'Mix / Unisex Specialist',
                            'Full Body Spa & Grooming',
                          ].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setStaffRole(preset)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                staffRole === preset
                                  ? 'bg-amber-400 border-amber-400 text-slate-950'
                                  : 'border-slate-500/30 text-slate-300 hover:border-amber-400/60'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={staffRole}
                          onChange={(e) => setStaffRole(e.target.value)}
                          placeholder="Type role or specialty..."
                          className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={resetStaffForm}
                        className="min-h-[40px] px-3.5 rounded-xl border border-slate-500/30 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                      >
                        {editingStaffId ? 'Update Staff' : 'Save Staff'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Staff Cards List */}
                {mySpaStaff.length === 0 ? (
                  <div className={`rounded-xl border p-4 text-center text-xs ${subtleBg} ${mutedText}`}>
                    No staff members added yet. Tap &ldquo;+ Add New Staff&rdquo; to add your therapists.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {mySpaStaff.map((member) => (
                      <div
                        key={member.id}
                        className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 ${subtleBg}`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="relative shrink-0">
                            {member.photoUrl ? (
                              <img
                                src={member.photoUrl}
                                alt={member.name}
                                className="w-12 h-12 rounded-full object-cover border-2 border-emerald-500/50"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-emerald-600/20 border-2 border-emerald-500/50 flex items-center justify-center text-sm font-extrabold text-emerald-400">
                                {member.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <span
                              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-slate-900 ${
                                member.available ? 'bg-emerald-400' : 'bg-rose-400'
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-extrabold truncate">
                              {member.name} - {member.gender}
                            </div>
                            <div className={`text-[11px] truncate ${mutedText}`}>
                              {member.role} - {member.experience}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePartnerSpaStaffAvailability(member.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                              member.available
                                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                                : 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                            }`}
                          >
                            {member.available ? 'ON' : 'OFF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStaffId(member.id);
                              setStaffPhoto(member.photoUrl || '');
                              setStaffName(member.name);
                              setStaffGender(member.gender);
                              setStaffRole(member.role);
                              setStaffExp(member.experience);
                              setStaffAvailable(member.available);
                              setShowAddStaffForm(true);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-600/20 border border-blue-400/40 text-blue-300 text-[11px] font-bold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deletePartnerSpaStaff(member.id);
                              onOrderConfirmed(`Removed "${member.name}" from My Staff.`);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 border border-rose-400/40 text-rose-300 text-[11px] font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Menu & Catalogue Management Box (Add + Edit/Update Existing Items for All Services) */}
            <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold">
                    {editingCatalogId
                      ? 'Update Service Item'
                      : serviceId === 'eats'
                        ? 'Menu & Catalogue (Add or Update Food Items)'
                        : serviceId === 'mart'
                          ? 'Store Catalogue (Add or Update Grocery Items)'
                          : serviceId === 'spa'
                            ? 'My Services (Add / Edit / Delete Spa & Custom Services)'
                            : serviceId === 'taxi'
                              ? 'Taxi Packages & Catalogue (Add or Update)'
                              : 'Service Catalogue & Menu (Add or Update Items)'}
                  </h3>
                  <p className={`text-[11px] ${mutedText}`}>
                    {serviceId === 'spa'
                      ? 'Yahan se apni Spa service add / edit / delete karein — Quick Select karein ya apni marzi ki custom service likh kar Customer App me publish karein.'
                      : 'Apna menu / catalogue add ya update karein — kisi bhi item par Edit daba kar price, photo, offer aur details change kar sakte hain.'}
                  </p>
                </div>
                <span className={`text-xs font-bold tabular-nums ${mutedText}`}>
                  {baseVisibleServices.length} Items
                </span>
              </div>

              <form ref={catalogFormRef} onSubmit={handleSaveCatalogItem} className="space-y-3 text-xs">
                {/* Service Multi-Photo Upload Row (Up to 3 Pics) */}
                <div className={`rounded-xl border p-3 space-y-2.5 ${subtleBg}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold">
                        Menu / Service Photos ({newItemPhotos.length}/{maxMenuPhotos} Pics)
                      </div>
                      <div className={`text-[11px] ${mutedText}`}>
                        Apni dish, product ya service ki {maxMenuPhotos} photos upload kar sakte hain (Pic 1, Pic 2, Pic 3)
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={newItemPhotos.length >= maxMenuPhotos}
                        onClick={() => {
                          serviceSlotIndexRef.current = null;
                          servicePhotoInputRef.current?.click();
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">upload_file</span>
                        <span>
                          {newItemPhotos.length >= maxMenuPhotos
                            ? `${maxMenuPhotos}/${maxMenuPhotos} Uploaded`
                            : `Upload Photos (${newItemPhotos.length}/${maxMenuPhotos})`}
                        </span>
                      </button>
                      {newItemPhotos.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setNewItemPhotos([])}
                          className="min-h-[38px] px-2.5 rounded-xl border border-rose-400/50 text-rose-500 text-xs font-bold cursor-pointer"
                        >
                          Clear All
                        </button>
                      )}
                      <input
                        ref={servicePhotoInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          const fl = e.target.files;
                          void handleServicePhotoUpload(fl);
                          e.currentTarget.value = '';
                        }}
                      />
                    </div>
                  </div>

                  {/* 3 Dedicated Photo Slots */}
                  <div className="grid grid-cols-3 gap-2">
                    {Array.from({ length: maxMenuPhotos }).map((_, slotIdx) => {
                      const src = newItemPhotos[slotIdx];
                      return (
                        <div
                          key={slotIdx}
                          className="relative h-24 rounded-xl bg-slate-900/35 border border-dashed border-slate-500/40 flex items-center justify-center overflow-hidden group"
                        >
                          {src ? (
                            <>
                              <img
                                src={src}
                                alt={`Menu Pic ${slotIdx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-bold">
                                Pic {slotIdx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  serviceSlotIndexRef.current = slotIdx;
                                  servicePhotoInputRef.current?.click();
                                }}
                                title={`Change Pic ${slotIdx + 1}`}
                                className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-blue-600/90 hover:bg-blue-500 text-white text-[9px] font-bold cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setNewItemPhotos((prev) => prev.filter((_, i) => i !== slotIdx))
                                }
                                title={`Remove Pic ${slotIdx + 1}`}
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black flex items-center justify-center cursor-pointer shadow"
                              >
                                ×
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                serviceSlotIndexRef.current = slotIdx;
                                servicePhotoInputRef.current?.click();
                              }}
                              className="w-full h-full flex flex-col items-center justify-center gap-1 cursor-pointer hover:bg-slate-800/30 transition"
                            >
                              <span className={`material-symbols-outlined text-[20px] ${mutedText}`}>
                                add_a_photo
                              </span>
                              <span className={`text-[10px] font-bold ${mutedText}`}>
                                + Pic {slotIdx + 1}
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Form Fields Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <label className="space-y-1 sm:col-span-2 lg:col-span-2">
                    <span className={`text-[11px] font-bold ${mutedText}`}>
                      {serviceId === 'eats' ? 'Menu Item / Dish Name *' : 'Item / Service Name *'}
                    </span>
                    <input
                      type="text"
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      placeholder={
                        serviceId === 'spa'
                          ? 'e.g. Royal Bridal Relaxation Package or Quick Select below'
                          : 'e.g. Full AC Service / Chicken Biryani Combo'
                      }
                      className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                    />
                  </label>

                  <div className="space-y-1.5">
                    <span className={`text-[11px] font-bold block ${mutedText}`}>Category</span>
                    {serviceId === 'spa' ? (
                      <div className="space-y-2">
                        <select
                          value={newItemCategory}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '__custom__') {
                              setShowCustomCategoryBox(true);
                              return;
                            }
                            setNewItemCategory(val);
                          }}
                          className={`w-full min-h-[40px] rounded-xl border px-3 font-semibold ${inputCls}`}
                        >
                          {allSpaCategories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                          <option value="__custom__">
                            + Apni Marzi Se Category Likhein / Custom Category
                          </option>
                        </select>

                        {/* 5th Box: Custom Category (Always visible below Category options) */}
                        <button
                          type="button"
                          onClick={() => setShowCustomCategoryBox((prev) => !prev)}
                          className={`w-full min-h-[38px] px-3 py-2 rounded-xl border-2 border-dashed text-left text-[11px] font-extrabold flex items-center justify-between gap-2 cursor-pointer transition ${
                            showCustomCategoryBox
                              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                              : 'border-amber-500/60 bg-amber-500/10 text-amber-400 hover:bg-amber-500/15'
                          }`}
                        >
                          <span>+ Apni Marzi Se Category Likhein / Custom Category</span>
                          <span className="material-symbols-outlined text-[16px]">
                            {showCustomCategoryBox ? 'expand_less' : 'add_circle'}
                          </span>
                        </button>

                        {showCustomCategoryBox && (
                          <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 space-y-2">
                            <label className="block space-y-1">
                              <span className="text-[11px] font-extrabold text-amber-300 block">
                                Apni Category Ka Naam Likhein:
                              </span>
                              <input
                                type="text"
                                value={customCategoryInput}
                                onChange={(e) => setCustomCategoryInput(e.target.value)}
                                placeholder="Moroccan Bath, Bridal Package, VIP Service, Shemale Special..."
                                className={`w-full min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${inputCls}`}
                              />
                            </label>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowCustomCategoryBox(false);
                                  setCustomCategoryInput('');
                                }}
                                className={`min-h-[34px] px-3 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                  isDark
                                    ? 'border-slate-600 text-slate-200'
                                    : 'border-slate-300 text-slate-700'
                                }`}
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={handleSaveCustomSpaCategory}
                                className="min-h-[34px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold cursor-pointer"
                              >
                                OK / Save Category
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={newItemCategory}
                        onChange={(e) => setNewItemCategory(e.target.value)}
                        placeholder="Category"
                        className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                      />
                    )}
                  </div>

                  {serviceId === 'spa' && (
                    <div className="sm:col-span-2 lg:col-span-3 space-y-2.5">
                      <span className={`text-[11px] font-bold block ${mutedText}`}>
                        Quick Select Massage (10 Presets):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {SPA_MASSAGE_PRESETS.map((preset) => (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => {
                              setNewItemName(preset.name);
                              setNewItemCategory(preset.category);
                              setNewItemDuration(preset.duration);
                              setNewItemPrice(String(preset.price));
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              newItemName.trim().toLowerCase() === preset.name.toLowerCase()
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : subtleBg
                            }`}
                          >
                            {preset.name}
                          </button>
                        ))}
                      </div>

                      {/* Custom Service Type-In Box */}
                      <div className="rounded-xl border-2 border-amber-500/40 bg-amber-500/5 p-3 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-amber-400">
                            Apni Marzi Se Service Likhein / Custom Service
                          </span>
                          {newItemName && (
                            <button
                              type="button"
                              onClick={() => setNewItemName('')}
                              className="text-[11px] font-bold text-amber-300 hover:underline cursor-pointer"
                            >
                              Clear to Type New
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={newItemName}
                          onChange={(e) => setNewItemName(e.target.value)}
                          placeholder="e.g. Royal Bridal Relaxation Package"
                          className={`w-full min-h-[40px] rounded-xl border px-3 text-xs font-semibold ${inputCls}`}
                        />
                        <p className={`text-[10px] ${mutedText}`}>
                          Yahan apni koi bhi custom service ka naam likhein, price, duration aur photo set karke Publish karein — ye live Customer App me dikhegi.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span className={`text-[11px] font-bold ${mutedText}`}>Wing:</span>
                        {(
                          [
                            { id: 'Unisex', label: 'Ladies & Men' },
                            { id: 'Gents', label: 'Men / Gents (Spa Man)' },
                            { id: 'Ladies', label: 'Ladies' },
                            { id: 'VIP & Couples', label: 'VIP & Couples' },
                          ] as const
                        ).map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => setNewItemWing(w.id)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              newItemWing === w.id
                                ? 'bg-amber-500 border-amber-500 text-slate-950'
                                : subtleBg
                            }`}
                          >
                            {w.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[11px] font-bold ${mutedText}`}>Mode:</span>
                        {(['at-home', 'in-center'] as const).map((modeVal) => {
                          const active = newItemModes.includes(modeVal);
                          return (
                            <button
                              key={modeVal}
                              type="button"
                              onClick={() =>
                                setNewItemModes((prev) =>
                                  prev.includes(modeVal)
                                    ? prev.filter((m) => m !== modeVal)
                                    : [...prev, modeVal]
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                active
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : subtleBg
                              }`}
                            >
                              {active ? '✓ ' : ''}
                              {modeVal === 'at-home' ? 'At-Home Visit' : 'In-Center Lounge'}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {serviceId === 'eats' && (
                    <label className="space-y-1">
                      <span className={`text-[11px] font-bold ${mutedText}`}>Dish Type</span>
                      <select
                        value={newItemVegType}
                        onChange={(e) => setNewItemVegType(e.target.value as 'Veg' | 'Non-Veg')}
                        className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                      >
                        <option value="Non-Veg">Non-Veg</option>
                        <option value="Veg">Veg</option>
                      </select>
                    </label>
                  )}

                  {(serviceId === 'mart' || serviceId === 'marketplace') && (
                    <label className="space-y-1">
                      <span className={`text-[11px] font-bold ${mutedText}`}>Stock Qty</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={newItemStock}
                        onChange={(e) => setNewItemStock(e.target.value)}
                        placeholder="25"
                        className={`w-full min-h-[40px] rounded-xl border px-3 tabular-nums ${inputCls}`}
                      />
                    </label>
                  )}

                  {(serviceId === 'spa' || serviceId === 'homeservices') && (
                    <label className="space-y-1">
                      <span className={`text-[11px] font-bold ${mutedText}`}>Duration</span>
                      <input
                        type="text"
                        value={newItemDuration}
                        onChange={(e) => setNewItemDuration(e.target.value)}
                        placeholder="e.g. 60 mins"
                        className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                      />
                    </label>
                  )}

                  <label className="space-y-1">
                    <span className={`text-[11px] font-bold ${mutedText}`}>Time / Availability</span>
                    <input
                      type="text"
                      value={newItemTime}
                      onChange={(e) => setNewItemTime(e.target.value)}
                      placeholder="e.g. 10:00 AM - 08:00 PM"
                      className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                    />
                  </label>

                  <label className="space-y-1">
                    <span className={`text-[11px] font-bold ${mutedText}`}>Date</span>
                    <input
                      type="date"
                      value={newItemDate}
                      onChange={(e) => setNewItemDate(e.target.value)}
                      className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                    />
                  </label>

                  <label className="space-y-1">
                    <span className={`text-[11px] font-bold ${mutedText}`}>Locations</span>
                    <input
                      type="text"
                      value={newItemLocation}
                      onChange={(e) => setNewItemLocation(e.target.value)}
                      placeholder="e.g. Dubai Marina, JLT / Citywide"
                      className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                    />
                  </label>

                  <label className="space-y-1">
                    <span className={`text-[11px] font-bold ${mutedText}`}>Offer</span>
                    <input
                      type="text"
                      value={newItemOffer}
                      onChange={(e) => setNewItemOffer(e.target.value)}
                      placeholder="e.g. Free Home Visit / Buy 1 Get 1"
                      className={`w-full min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                    />
                  </label>

                  <label className="space-y-1">
                    <span className={`text-[11px] font-bold ${mutedText}`}>DISCOUNT (%)</span>
                    <input
                      type="number"
                      min="0"
                      max="95"
                      step="1"
                      value={newItemDiscountPct}
                      onChange={(e) => setNewItemDiscountPct(e.target.value)}
                      placeholder="0"
                      className={`w-full min-h-[40px] rounded-xl border px-3 tabular-nums ${inputCls}`}
                    />
                  </label>

                  <label className="space-y-1 sm:col-span-2 lg:col-span-2">
                    <span className={`text-[11px] font-bold ${mutedText}`}>
                      Price * {numericPreviewDisc > 0 ? `(After ${numericPreviewDisc}% off: ${formatPrice(finalPreviewPrice)})` : ''}
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={newItemPrice}
                      onChange={(e) => setNewItemPrice(e.target.value)}
                      placeholder="Price"
                      className={`w-full min-h-[40px] rounded-xl border px-3 tabular-nums ${inputCls}`}
                    />
                  </label>
                </div>

                {/* Complete Service Details Box */}
                <label className="block space-y-1">
                  <span className={`text-[11px] font-bold ${mutedText}`}>
                    Menu / Service Details Box (Complete Information)
                  </span>
                  <textarea
                    rows={3}
                    value={newItemDetails}
                    onChange={(e) => setNewItemDetails(e.target.value)}
                    placeholder="Write complete details of your item, ingredients/inclusions, timings, terms, and special offer info..."
                    className={`w-full rounded-xl border p-3 text-xs ${inputCls}`}
                  />
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {editingCatalogId && (
                    <button
                      type="button"
                      onClick={resetCatalogForm}
                      className={`min-h-[42px] px-4 rounded-xl border text-xs font-bold cursor-pointer ${subtleBg}`}
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="submit"
                    className={`min-h-[42px] px-5 rounded-xl text-white text-xs font-extrabold cursor-pointer ${
                      editingCatalogId
                        ? 'bg-blue-600 hover:bg-blue-500'
                        : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                  >
                    {editingCatalogId ? '✓ Save & Update Catalogue Item' : '+ Add & Publish to Catalogue'}
                  </button>
                </div>
              </form>

              {baseVisibleServices.length > 3 && (
                <div className="pt-1">
                  <input
                    type="search"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search your menu / catalogue items to edit..."
                    className={`w-full min-h-[38px] rounded-xl border px-3 text-xs ${inputCls}`}
                  />
                </div>
              )}

              {/* Published Menu / Catalogue List with Edit, Active/Paused, and Del */}
              <div className="space-y-2 max-h-96 overflow-y-auto pt-1">
                {visibleServices.map((item) => {
                  const disc = Number(item.discountPct || 0);
                  const discountedPrice =
                    disc > 0 ? Math.round(item.price * (1 - disc / 100) * 100) / 100 : item.price;
                  const isBeingEdited = editingCatalogId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs ${
                        isBeingEdited ? 'border-blue-500 ring-1 ring-blue-500/40 ' : ''
                      }${subtleBg}`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="w-24 sm:w-28 shrink-0 space-y-1">
                          <div className="w-full min-h-[64px] max-h-32 rounded-xl bg-slate-900/30 border border-slate-500/20 overflow-hidden flex items-center justify-center relative">
                            {item.photos?.[0] ? (
                              <ResilientImage
                                src={item.photos[0]}
                                alt={item.name}
                                className="w-full h-auto max-h-32 object-contain block"
                              />
                            ) : (
                              <span className={`material-symbols-outlined text-[22px] ${mutedText}`}>
                                image
                              </span>
                            )}
                            {Array.isArray(item.photos) && item.photos.length > 0 && (
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-bold">
                                {item.photos.length} Pic{item.photos.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          {Array.isArray(item.photos) && item.photos.length > 1 && (
                            <div className="flex items-center gap-1">
                              {item.photos.slice(1, 4).map((extraPic, pIdx) => (
                                <ResilientImage
                                  key={pIdx}
                                  src={extraPic}
                                  alt={`${item.name} pic ${pIdx + 2}`}
                                  className="w-8 h-8 rounded-md object-cover border border-slate-500/30"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            <span className="font-extrabold text-sm">{item.name}</span>
                            {item.vegType && (
                              <span className="text-[10px] font-bold text-slate-500">
                                ({item.vegType})
                              </span>
                            )}
                            {item.offerText && (
                              <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                Offer: {item.offerText}
                              </span>
                            )}
                            {disc > 0 && (
                              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {disc}% OFF
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] tabular-nums">
                            <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                              Price: {formatPrice(discountedPrice)}
                              {disc > 0 && (
                                <span className={`line-through ml-1.5 ${mutedText}`}>
                                  {formatPrice(item.price)}
                                </span>
                              )}
                            </span>
                            {item.stock !== undefined && (
                              <span className={mutedText}>· Stock: {item.stock}</span>
                            )}
                            {item.durationLabel && (
                              <span className={mutedText}>· {item.durationLabel}</span>
                            )}
                            {item.serviceTime && (
                              <span className={mutedText}>· Time: {item.serviceTime}</span>
                            )}
                            {item.serviceDate && (
                              <span className={mutedText}>· Date: {item.serviceDate}</span>
                            )}
                            {item.serviceLocation && (
                              <span className={mutedText}>· Locations: {item.serviceLocation}</span>
                            )}
                            {item.category && (
                              <span className={mutedText}>· {item.category}</span>
                            )}
                          </div>
                          {item.details && (
                            <p className={`text-[11px] leading-relaxed ${mutedText}`}>{item.details}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditCatalogItem(item)}
                          aria-label={`Edit ${item.name}`}
                          className="min-h-[34px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePartnerCatalogAvailability(financeServiceId, item.id)}
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            item.available
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-400 text-white'
                          }`}
                        >
                          {item.available ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingCatalogId === item.id) resetCatalogForm();
                            deletePartnerCatalogItem(financeServiceId, item.id);
                          }}
                          aria-label={`Delete ${item.name}`}
                          className="min-h-[34px] px-2.5 rounded-lg text-rose-500 hover:bg-rose-500/10 text-xs font-bold cursor-pointer"
                        >
                          Del
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {serviceId === 'spa' && (
                <div className="pt-2 border-t border-slate-500/20 space-y-2">
                  <div className="text-xs font-bold">SPA Appointment Slots</div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <input
                      type="date"
                      value={newSlotDate}
                      onChange={(e) => setNewSlotDate(e.target.value)}
                      className={`min-h-[38px] rounded-xl border px-2.5 ${inputCls}`}
                    />
                    <input
                      type="text"
                      value={newSlotTime}
                      onChange={(e) => setNewSlotTime(e.target.value)}
                      placeholder="04:00 PM"
                      className={`min-h-[38px] w-28 rounded-xl border px-2.5 ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        addOrToggleSpaSlot({ type: 'add', date: newSlotDate, time: newSlotTime });
                        onOrderConfirmed(`Updated slot ${newSlotDate} ${newSlotTime}.`);
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-amber-500 text-slate-950 font-extrabold cursor-pointer"
                    >
                      Toggle / Add Slot
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {portal.spaSlots.slice(0, 8).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => addOrToggleSpaSlot({ type: 'toggle', slotId: s.id })}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          s.status === 'available'
                            ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-500'
                            : subtleBg
                        }`}
                      >
                        {s.date.slice(5)} · {s.time} ({s.status})
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Taxi Vehicle Details */}
            {serviceId === 'taxi' && matchedAccount?.registrationProfile?.taxiDetails && (
              <div className={`rounded-2xl border p-4 space-y-2 text-xs ${cardBg}`}>
                <h3 className="text-sm font-extrabold">Registered Taxi Vehicle</h3>
                <div className="grid grid-cols-2 gap-2">
                  <div className={`rounded-xl border p-2.5 ${subtleBg}`}>
                    <div className={mutedText}>Vehicle</div>
                    <div className="font-bold mt-0.5">
                      {matchedAccount.registrationProfile.taxiDetails.carModel} ({matchedAccount.registrationProfile.taxiDetails.carYear})
                    </div>
                  </div>
                  <div className={`rounded-xl border p-2.5 ${subtleBg}`}>
                    <div className={mutedText}>Plate Number</div>
                    <div className="font-bold font-mono mt-0.5">
                      {matchedAccount.registrationProfile.taxiDetails.plateNumber}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Payout & Bank Account Form */}
            <form onSubmit={handleSaveBankProfile} className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold">Bank &amp; Payout Account</h3>
                  <p className={`text-[11px] ${mutedText}`}>
                    Choose how you receive your service earnings (shown to Admin for payouts)
                  </p>
                </div>
                <span className="text-[11px] font-extrabold text-emerald-500 uppercase">
                  {showBankYesNoToggle && hasBankAccount === false
                    ? 'Cash Payment Selected ✓'
                    : `Default: ${defaultPayoutMethod.replace('_', ' ')}`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(
                  [
                    { id: 'bank', label: 'Bank Transfer' },
                    { id: 'mobile', label: 'Mobile Pay' },
                    { id: 'apple_pay', label: 'Apple Pay' },
                    { id: 'wallet', label: 'Partner Wallet' },
                  ] as const
                ).map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setDefaultPayoutMethod(pm.id)}
                    className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
                      defaultPayoutMethod === pm.id
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : subtleBg
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>

              {showBankYesNoToggle ? (
                <div className="space-y-3">
                  <PartnerBankYesNoSection
                    hasBankAccount={hasBankAccount}
                    onChangeHasBankAccount={(val) => {
                      setHasBankAccount(val);
                      if (!val) {
                        setBankName('');
                        setAccountHolderName('');
                        setAccountNumber('');
                        setIban('');
                        setBranchName('');
                      }
                    }}
                    bankName={bankName}
                    onChangeBankName={setBankName}
                    accountHolderName={accountHolderName}
                    onChangeAccountHolderName={setAccountHolderName}
                    accountNumberOrIban={iban || accountNumber}
                    onChangeAccountNumberOrIban={(val) => {
                      setIban(val);
                      setAccountNumber(val);
                    }}
                    branchName={branchName}
                    onChangeBranchName={setBranchName}
                    countryCode={partnerCountryCode}
                    theme={theme}
                    compact
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <input
                      type="text"
                      value={mobilePayApp}
                      onChange={(e) => setMobilePayApp(e.target.value)}
                      placeholder="Mobile Pay App"
                      className={`min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                    />
                    <input
                      type="text"
                      value={mobilePayNumber}
                      onChange={(e) => setMobilePayNumber(e.target.value)}
                      placeholder="Mobile Pay Number"
                      className={`min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Bank Name"
                    className={`min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                  <input
                    type="text"
                    value={accountHolderName}
                    onChange={(e) => setAccountHolderName(e.target.value)}
                    placeholder="Account Holder Name"
                    className={`min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Account Number"
                    className={`min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                  <input
                    type="text"
                    value={iban}
                    onChange={(e) => setIban(e.target.value)}
                    placeholder="IBAN / Routing"
                    className={`min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                  <input
                    type="text"
                    value={mobilePayApp}
                    onChange={(e) => setMobilePayApp(e.target.value)}
                    placeholder="Mobile Pay App"
                    className={`min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                  <input
                    type="text"
                    value={mobilePayNumber}
                    onChange={(e) => setMobilePayNumber(e.target.value)}
                    placeholder="Mobile Pay Number"
                    className={`min-h-[40px] rounded-xl border px-3 ${inputCls}`}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={!isBankProfileFormValid}
                className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-extrabold cursor-pointer"
              >
                Save Payout Settings
              </button>
            </form>

            {/* Profile Service Lock: 1 Account = 1 Service */}
            <div className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${cardBg}`}>
              <div className="min-w-0">
                <div className="text-xs font-extrabold">
                  Current Partner Service: {serviceTitle || meta.shortName}
                </div>
                <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                  Locked to this service. Sign out first to log in to another service.
                </p>
              </div>
              <span className={`min-h-[32px] px-3 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-200'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}>
                <span className="material-symbols-outlined text-[15px]">lock</span>
                <span>1 Account = 1 Service</span>
              </span>
            </div>

            {/* Account Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onBack}
                className={`min-h-[44px] rounded-xl border text-xs font-extrabold cursor-pointer ${cardBg}`}
              >
                Back to Service Cards
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAuthSession();
                  onBack();
                }}
                className="min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
              >
                {at.signOutPartnerBtn}
              </button>
            </div>
          </section>
          );
        })()}
      </main>

      {/* Persistent 5-Tab Partner Bottom Navigation */}
      {!hideBottomNav && (
        <nav
          aria-label={`${meta.shortName} Partner Navigation`}
          className={`fixed bottom-0 left-0 right-0 z-40 border-t pb-safe shadow-lg ${
            isDark
              ? 'bg-[#050d25] border-slate-800'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="max-w-4xl mx-auto px-1 sm:px-3 h-16 grid grid-cols-5 items-center">
            {PARTNER_NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const badgeCount =
                tab.id === 'grab-order'
                  ? pendingOrders.length
                  : tab.id === 'order-list'
                    ? serviceOrders.length
                    : tab.id === 'messages'
                      ? partnerUnreadChatCount
                      : 0;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative h-full min-w-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer select-none ${
                    isActive
                      ? 'text-emerald-500 font-extrabold'
                      : isDark
                        ? 'text-slate-300 hover:text-white font-semibold'
                        : 'text-slate-600 hover:text-slate-950 font-semibold'
                  }`}
                >
                  {isActive && (
                    <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-b-full bg-emerald-500" />
                  )}
                  <div className="relative flex items-center justify-center">
                    <span
                      className="material-symbols-outlined text-[21px] leading-none"
                      style={{
                        fontVariationSettings: isActive
                          ? "'FILL' 1, 'wght' 600"
                          : "'FILL' 0, 'wght' 400",
                      }}
                    >
                      {tab.icon}
                    </span>
                    {badgeCount > 0 && (
                      <span
                        className={`absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-extrabold flex items-center justify-center leading-none tabular-nums ${
                          tab.id === 'messages' ? 'bg-red-600 shadow' : 'bg-[#FF6B35]'
                        }`}
                      >
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] sm:text-[11px] leading-tight whitespace-nowrap tracking-tight">
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <PartnerPortalModal
        isOpen={isPortalModalOpen}
        onClose={() => setIsPortalModalOpen(false)}
        defaultServiceId={serviceId === 'taxi' ? 'taxi' : financeServiceId}
        partnerId={effectivePartnerId}
        partnerName={effectivePartnerName}
        onNotify={onOrderConfirmed}
      />

      {/* Spa Order Accept / Reassign Staff Picker Modal */}
      {grabStaffModal && (
        <div
          className="fixed inset-0 z-[96] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Select Staff for Spa Order"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0b132b] border border-emerald-500/45 text-white p-4 space-y-3.5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {grabStaffModal.mode === 'accept'
                    ? `Accept Order #${grabStaffModal.ord.id}`
                    : `Assign Staff for #${grabStaffModal.ord.id}`}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Select which therapist from My Staff will attend {grabStaffModal.ord.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGrabStaffModal(null)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
              {mySpaStaff.map((member) => {
                const selected = selectedStaffIdForGrab === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setSelectedStaffIdForGrab(member.id)}
                    className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2.5 cursor-pointer transition-all ${
                      selected
                        ? 'bg-emerald-600/25 border-emerald-400 ring-1 ring-emerald-400'
                        : 'bg-white/5 border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {member.photoUrl ? (
                        <img
                          src={member.photoUrl}
                          alt={member.name}
                          className="w-11 h-11 rounded-full object-cover border border-emerald-400/50 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-sm font-extrabold text-emerald-300 shrink-0">
                          {member.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">
                          {member.name} · {member.gender}
                        </div>
                        <div className="text-[11px] text-slate-300 truncate">
                          {member.role} · {member.experience}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold shrink-0 ${
                        member.available
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-600/40 text-slate-300'
                      }`}
                    >
                      {member.available ? 'Available' : 'Busy'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGrabStaffModal(null)}
                className="min-h-[42px] px-4 rounded-xl border border-white/20 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={grabbingOrderId === grabStaffModal.ord.id}
                onClick={() => {
                  const chosen =
                    mySpaStaff.find((s) => s.id === selectedStaffIdForGrab) ??
                    mySpaStaff[0] ??
                    null;
                  void executeAcceptSpaWithStaff(grabStaffModal.ord, chosen, grabStaffModal.mode);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {grabbingOrderId === grabStaffModal.ord.id
                  ? 'Confirming...'
                  : grabStaffModal.mode === 'accept'
                    ? 'Confirm Accept & Assign Staff'
                    : 'Save Assigned Staff'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Spa Service Time Completed Alarm Popup */}
      {timeCompletedPopupOrder && (
        <div
          className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label="Service Time Completed"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#0f172a] border-2 border-amber-400 text-white p-5 space-y-4 shadow-2xl text-center">
            <div className="w-16 h-16 mx-auto rounded-full bg-amber-400/20 border-2 border-amber-400 flex items-center justify-center text-amber-300 animate-bounce">
              <span className="material-symbols-outlined text-[34px]">alarm_on</span>
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
                Service Time Completed · #{timeCompletedPopupOrder.id}
              </div>
              <h3 className="text-lg font-extrabold text-white">
                Time Completed! Service Khatam Ho Gayi Hai
              </h3>
              <p className="text-xs text-slate-300">
                {timeCompletedPopupOrder.therapistName || 'Therapist'} · {timeCompletedPopupOrder.customerName} ·{' '}
                {Math.max(15, timeCompletedPopupOrder.baseDurationMinutes || 60)} mins Complete
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  stopSpaAlarmRingLoop();
                  const ord = timeCompletedPopupOrder;
                  const plannedSec = Math.max(15, ord.baseDurationMinutes || 60) * 60;
                  setTimeCompletedPopupOrder(null);
                  setPaymentModalState({
                    ord,
                    isSpaTimed: true,
                    elapsedSec: plannedSec,
                  });
                }}
                className="w-full min-h-[46px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
              >
                <span className="material-symbols-outlined text-[18px]">task_alt</span>
                <span>Complete Service</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpaAlarmRingLoop();
                  setTimeCompletedPopupOrder(null);
                }}
                className="w-full min-h-[42px] rounded-xl border border-white/25 hover:bg-white/10 text-white text-xs font-bold cursor-pointer"
              >
                Stop Ring / OK
              </button>
            </div>
          </div>
        </div>
      )}

      <PartnerPaymentCollectionModal
        isOpen={Boolean(paymentModalState)}
        dark={isDark}
        onClose={() => setPaymentModalState(null)}
        requireOtp={false}
        order={
          paymentModalState
            ? ({
                id: paymentModalState.ord.id,
                customerName: paymentModalState.ord.customerName,
                summary: paymentModalState.ord.summary,
                amount:
                  paymentModalState.isSpaTimed && paymentModalState.elapsedSec
                    ? Math.round(
                        Math.max(
                          0.01,
                          (paymentModalState.ord.originalAmount ?? paymentModalState.ord.amount) *
                            (Math.max(1, paymentModalState.elapsedSec) /
                              (Math.max(15, paymentModalState.ord.baseDurationMinutes || 60) * 60))
                        ) * 100
                      ) / 100
                    : paymentModalState.ord.amount,
                countryCode: paymentModalState.ord.countryCode,
                deliveryOtp: paymentModalState.ord.deliveryOtp,
                currentPaymentMethod: paymentModalState.ord.paymentMethod,
                serviceLabel: getOrderServiceDisplayLabel(paymentModalState.ord),
              } satisfies PaymentCollectionModalOrder)
            : null
        }
        onConfirm={handleConfirmPaymentModal}
      />

      {/* Instant Automatic "New Order Alert" Popup (triggers automatically on all tabs including Live Grab Queue) */}
      {incomingToast &&
        isOnline &&
        !isPartnerApprovalBlocked &&
        incomingToast.bookingStatus === 'pending' &&
        incomingToast.flowStageIndex === 0 &&
        !isPendingOrderExpired(incomingToast) &&
        !isOrderAcceptedLocally(incomingToast.id) &&
        !isOrderPassedLocally(incomingToast.id, [effectivePartnerId, auth.currentUser?.uid || '']) &&
        !isOrderAlertSnoozed(incomingToast.id) &&
        newOrderPopupDismissedId !== incomingToast.id &&
        (() => {
          const popupRemSec = has60sAlertTimer ? getHomeOrderRemainingSeconds(incomingToast) : null;
          return (
            <div
              className="fixed inset-0 z-[94] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
              role="alertdialog"
              aria-modal="true"
              aria-label="New Order Alert"
            >
              <div className="w-full max-w-md rounded-2xl bg-[#0f172a] border-2 border-emerald-400 text-white p-5 space-y-4 shadow-2xl">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400 flex items-center justify-center text-emerald-300 shrink-0 animate-bounce">
                      <span className="material-symbols-outlined text-[28px]">notifications_active</span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                        New Order Alert · #{incomingToast.id}
                      </div>
                      <h3 className="text-base font-extrabold text-white truncate">
                        {incomingToast.customerName}
                      </h3>
                    </div>
                  </div>
                  {popupRemSec !== null && (
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-black tabular-nums shrink-0 ${
                        popupRemSec <= 10 && hasAutoForwardTimeout
                          ? 'bg-rose-500 text-white animate-pulse'
                          : 'bg-amber-400 text-slate-950'
                      }`}
                    >
                      {popupRemSec}s
                    </span>
                  )}
                </div>

                <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-1.5 text-xs">
                  <div className="font-extrabold text-white text-sm">{incomingToast.summary}</div>
                  <div className="text-slate-300">
                    {incomingToast.customerAddress || 'Customer Location'} ·{' '}
                    {incomingToast.scheduledDate
                      ? `${incomingToast.scheduledDate} · ${incomingToast.scheduledTime || incomingToast.createdAt}`
                      : incomingToast.createdAt}
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-white/10">
                    <span className="text-slate-300 font-semibold">
                      Payment: {incomingToast.paymentMethod}
                    </span>
                    <span className="text-emerald-300 font-black text-sm tabular-nums">
                      Collect from Customer: {formatPrice(incomingToast.amount)}
                    </span>
                  </div>
                </div>

                {popupRemSec !== null && (popupRemSec > 0 || hasAutoForwardTimeout) && (
                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-700 ${
                        popupRemSec <= 10 ? 'bg-rose-400' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, (popupRemSec / 60) * 100))}%` }}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={grabbingOrderId === incomingToast.id}
                      onClick={() => {
                        void handleGrabOrder(incomingToast);
                      }}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      {grabbingOrderId === incomingToast.id
                        ? 'Confirming...'
                        : 'Confirm Order'}
                    </button>
                    {(isUntilActionService || isThreeChimesService) && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewOrderPopupDismissedId(incomingToast.id);
                          handleDeclinePending(incomingToast, 'reject');
                        }}
                        className="min-h-[44px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const ordId = incomingToast.id;
                        silencePartnerOrderRing(ordId);
                        stopPartnerOrderRingLoop();
                        snoozeOrderAlertFor60s(ordId);
                        setNewOrderPopupDismissedId(ordId);
                        setIncomingToast(null);
                        setActiveTab('grab-order');
                      }}
                      className="min-h-[40px] px-3 rounded-xl border border-white/25 hover:bg-white/10 text-slate-100 text-xs font-bold cursor-pointer"
                    >
                      Dismiss For Now
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const targetOrd = incomingToast;
                        setNewOrderPopupDismissedId(targetOrd.id);
                        handleDeclinePending(targetOrd, 'pass');
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-rose-600/85 hover:bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Pass Forever
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {grabErrorMessage && (
        <div
          role="alert"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[125] px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold shadow-2xl border border-rose-300/60 flex items-center gap-2 max-w-[92vw]"
        >
          <span className="material-symbols-outlined text-[16px]">error</span>
          <span>{grabErrorMessage}</span>
        </div>
      )}

      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
        onNotify={onOrderConfirmed}
      />
    </div>
  );
}
