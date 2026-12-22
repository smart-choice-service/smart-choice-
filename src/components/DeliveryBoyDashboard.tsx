import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SubAppMenuButton } from './SubAppMenuButton';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { safeVibrate } from '../utils/safeVibrate';
import { findCountryByCode, type CountryItem } from '../data/countriesData';
import type { ServiceItem } from '../data/servicesData';
import {
  isBankYesNoEnabledForService,
  isGlobalBankAccount,
  isGlobalMobileAccount,
  useAdminReferralAmounts,
  useBalanceVisibilityControl,
  useCompanyBankAccounts,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import { getCountryBankingConfig } from '../utils/i18nAndCurrency';
import {
  submitPartnerWithdrawal,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import {
  AuthSession,
  findPartnerAccountById,
  type PartnerRegistrationProfile,
  updatePartnerAccountFromAdmin,
} from '../utils/authStorage';
import { syncPartnerAccountToServer } from '../utils/realtimeOrderSync';
import { PartnerBankYesNoSection } from './PartnerBankYesNoSection';
import { OrderGroupChatView } from './OrderGroupChatView';
import { ReferralQrScannerPanel } from './ReferralQrScannerPanel';
import {
  hydrateOrderGroupChatsFromServer,
  useOrderChatUnreadCounts,
} from '../utils/orderGroupChatStore';
import { compressPartnerPhoto } from '../utils/fastImageCompress';
import { auth } from '../firebase';
import {
  DELIVERY_RINGTONE_OPTIONS,
  getSelectedDeliveryRingtone,
  notifyPartnerServiceCompleted,
  playSelectedDeliveryRingtone,
  setSelectedDeliveryRingtone,
  silenceDeliveryOfferRing,
  startDeliveryOfferRingLoop,
  stopDeliveryOfferRingLoop,
  type DeliveryRingtoneId,
} from '../utils/notificationSound';
import { setPartnerNotificationsEnabled } from '../utils/partnerPortalStore';
import { syncPartnerScreenWakeLock } from '../utils/webPushClient';
import {
  advanceDeliveryDispatchStage,
  buildEmergencyTelHref,
  calculateRiderDeliveryEarning,
  captureAndVerifyRiderGps,
  claimWaitingDeliveryOrdersForRider,
  computeSmartRouteForRider,
  DEFAULT_DELIVERY_SETTINGS,
  getAllDeliveryRidersMerged,
  getRiderActiveBatchSummary,
  getRiderBonusProgress,
  getRiderDutyHistory,
  getRiderShiftTodayLive,
  getRiderWalletTotalBalance,
  hydrateDeliveryStateFromServer,
  initDeliveryRealtimeServerSync,
  isTestDeliveryOrder,
  recordRiderCardOrderEarning,
  recordRiderCashCollection,
  respondToDeliveryOffer,
  riderRejectOrCancelOrder,
  submitRiderAccidentReport,
  submitRiderDepositReceipt,
  syncDeliveryRiderFromPartnerAccount,
  toggleDeliveryRiderOnline,
  triggerRiderSosAlert,
  useDeliveryBoyStore,
  type DeliveryDispatchOrder,
  type DeliveryLedgerEntryType,
  type DeliverySosReason,
} from '../utils/deliveryBoyStore';
import { haversineKm, isSameCountry, vehiclesStrictlyMatch } from '../utils/countryMatching';
import { getServiceRadiusKm } from '../utils/zoneControlStore';
import type { ServiceBillData } from '../utils/pdfGenerator';
import { PartnerIdAccountCard } from './PartnerIdAccountCard';
import { resolvePartnerIdAccountInfo } from '../utils/partnerIdAccount';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';
import {
  LocationPinCard,
  MultiPinServiceMapCard,
  useGoogleMapsClientConfig,
  type ServiceMapPinItem,
} from './GoogleMapsWidgets';
import deliveryBoyBikeImg from '../assets/images/delivery_boy_rider_bike_1795948774983.jpg';
import { PartnerSettlement48hWarning } from './PartnerSettlement48hWarning';
import { PartnerWhatsAppAlertCard } from './PartnerWhatsAppAlertCard';
import {
  computeSinglePartner48hDueSummary,
  useSettlement48hState,
} from '../utils/partnerSettlement48h';
import { usePaymentProofs } from '../utils/paymentProofStore';

interface DeliveryBoyDashboardProps {
  service: ServiceItem;
  session: AuthSession;
  onBack: () => void;
  onLogout?: () => void;
  onCountryChange: (country: CountryItem) => void;
  onOrderConfirmed: (message: string) => void;
}

type RiderBottomTab = 'home' | 'orders' | 'chat' | 'wallet' | 'profile';
type RiderOrderSubTab = 'new' | 'active' | 'past';

export function DeliveryBoyDashboard({
  session,
  onBack,
  onLogout,
  onOrderConfirmed,
}: DeliveryBoyDashboardProps) {
  const { formatPrice, selectedCountry } = useGlobalCurrency();
  const deliveryStore = useDeliveryBoyStore();
  const balanceVisibility = useBalanceVisibilityControl();
  const mapsConfig = useGoogleMapsClientConfig();

  const [partnerAccountTick, setPartnerAccountTick] = useState(0);
  useEffect(() => {
    const syncAcc = () => setPartnerAccountTick((t) => t + 1);
    window.addEventListener('sc-partner-account-updated', syncAcc);
    window.addEventListener('storage', syncAcc);
    return () => {
      window.removeEventListener('sc-partner-account-updated', syncAcc);
      window.removeEventListener('storage', syncAcc);
    };
  }, []);

  const deliveryPartner = session.partnersByService.delivery;
  const riderId = deliveryPartner?.id || 'rider-ae-101';
  const deliveryAccount = useMemo(
    () => (deliveryPartner?.id ? findPartnerAccountById(deliveryPartner.id) : undefined),
    [deliveryPartner?.id, partnerAccountTick]
  );
  const riderCountryCode = deliveryPartner?.countryCode || selectedCountry.code || 'AE';
  const riderCountryObj = findCountryByCode(riderCountryCode) || selectedCountry;
  const companyBanks = useCompanyBankAccounts(riderCountryCode);
  const localCompanyBanks = useMemo(
    () => companyBanks.filter((a) => !isGlobalBankAccount(a)),
    [companyBanks]
  );
  const globalBankAccs = useMemo(
    () => companyBanks.filter((a) => isGlobalBankAccount(a) && !isGlobalMobileAccount(a)),
    [companyBanks]
  );
  const globalMobileAccs = useMemo(
    () => companyBanks.filter((a) => isGlobalMobileAccount(a)),
    [companyBanks]
  );
  const bankingCfg = useMemo(() => getCountryBankingConfig(riderCountryCode), [riderCountryCode]);
  const finance = useServiceFinance();
  const settlement48hState = useSettlement48hState();
  const paymentProofs = usePaymentProofs();
  const { panel: adminPanel } = useSuperAdminPanel();
  const { partnerAmount: partnerReferralAmount } = useAdminReferralAmounts();
  const showBankYesNoControl = isBankYesNoEnabledForService(adminPanel, 'delivery');

  const [profileHasBank, setProfileHasBank] = useState<boolean | null>(() => {
    const saved = deliveryAccount?.registrationProfile;
    if (typeof saved?.hasBankAccount === 'boolean') return saved.hasBankAccount;
    const hasDetails = Boolean(
      saved?.bankDetails?.iban?.trim() ||
        saved?.bankDetails?.accountNumber?.trim() ||
        saved?.bankDetails?.bankName?.trim()
    );
    return hasDetails ? true : null;
  });
  const [profileBankName, setProfileBankName] = useState<string>(
    () => deliveryAccount?.registrationProfile?.bankDetails?.bankName || ''
  );
  const [profileAccountHolder, setProfileAccountHolder] = useState<string>(
    () =>
      deliveryAccount?.registrationProfile?.bankDetails?.accountHolderName ||
      deliveryAccount?.name ||
      deliveryPartner?.name ||
      ''
  );
  const [profileIban, setProfileIban] = useState<string>(
    () =>
      deliveryAccount?.registrationProfile?.bankDetails?.iban ||
      deliveryAccount?.registrationProfile?.bankDetails?.accountNumber ||
      ''
  );
  const [profileBranch, setProfileBranch] = useState<string>(
    () => deliveryAccount?.registrationProfile?.bankDetails?.branchName || ''
  );
  const [bankSaveStatus, setBankSaveStatus] = useState<string | null>(null);

  const [profileMobilePayProvider, setProfileMobilePayProvider] = useState<string>(
    () =>
      deliveryAccount?.registrationProfile?.mobilePaymentMethod ||
      getCountryBankingConfig(riderCountryCode).defaultMobileAccount
  );
  const [profileMobilePayNumber, setProfileMobilePayNumber] = useState<string>(
    () =>
      deliveryAccount?.registrationProfile?.mobilePaymentNumber ||
      deliveryPartner?.mobile ||
      deliveryAccount?.mobile ||
      ''
  );
  const [mobilePaySaveStatus, setMobilePaySaveStatus] = useState<string | null>(null);

  useEffect(() => {
    const saved = deliveryAccount?.registrationProfile;
    if (!saved) return;
    if (typeof saved.hasBankAccount === 'boolean') {
      setProfileHasBank(saved.hasBankAccount);
    }
    if (saved.bankDetails) {
      setProfileBankName(saved.bankDetails.bankName || '');
      setProfileAccountHolder(
        saved.bankDetails.accountHolderName || deliveryAccount?.name || ''
      );
      setProfileIban(saved.bankDetails.iban || saved.bankDetails.accountNumber || '');
      setProfileBranch(saved.bankDetails.branchName || '');
    }
    if (saved.mobilePaymentMethod) {
      setProfileMobilePayProvider(saved.mobilePaymentMethod);
    }
    if (saved.mobilePaymentNumber) {
      setProfileMobilePayNumber(saved.mobilePaymentNumber);
    }
  }, [deliveryAccount]);

  useEffect(() => {
    if (deliveryAccount) {
      syncDeliveryRiderFromPartnerAccount(deliveryAccount);
    } else if (deliveryPartner) {
      syncDeliveryRiderFromPartnerAccount({
        id: deliveryPartner.id,
        serviceId: 'delivery',
        name: deliveryPartner.name,
        mobile: deliveryPartner.mobile,
        email: deliveryPartner.email,
        photoUrl: deliveryPartner.photoUrl,
        countryCode: deliveryPartner.countryCode || riderCountryCode,
        vehicleDetails: deliveryPartner.vehicleDetails,
        approvalStatus: 'approved',
      });
    }
    initDeliveryRealtimeServerSync();
    void hydrateDeliveryStateFromServer();
  }, [deliveryAccount, deliveryPartner, riderCountryCode]);

  const mergedRiders = useMemo(
    () => getAllDeliveryRidersMerged(riderCountryCode),
    [deliveryStore.riders, riderCountryCode]
  );
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);

  const riderProfile = useMemo(() => {
    const storeRider =
      deliveryStore.riders[riderId] || mergedRiders.find((r) => r.id === riderId);
    const authoritativeVehicle =
      deliveryAccount?.registrationProfile?.deliveryDetails?.vehicleType ||
      deliveryAccount?.vehicleDetails?.vehicleType ||
      deliveryPartner?.vehicleDetails?.vehicleType ||
      storeRider?.vehicleType ||
      'Bike';
    const rawPlate =
      deliveryAccount?.registrationProfile?.deliveryDetails?.plateNumber ||
      deliveryAccount?.vehicleDetails?.vehicleNumberPlate ||
      deliveryPartner?.vehicleDetails?.vehicleNumberPlate ||
      storeRider?.plateNumber ||
      '';
    const authoritativePlate = rawPlate === 'PENDING-PLATE' ? '' : rawPlate;

    if (storeRider) {
      return {
        ...storeRider,
        vehicleType: authoritativeVehicle,
        plateNumber: authoritativePlate,
      };
    }

    return {
      id: riderId,
      name: deliveryPartner?.name || deliveryAccount?.name || 'Delivery Boy Rider',
      idNumber:
        deliveryAccount?.registrationProfile?.idNumber ||
        deliveryAccount?.vehicleDetails?.idNumber ||
        `RD-${riderId.slice(-5).toUpperCase()}`,
      mobile: deliveryPartner?.mobile || deliveryAccount?.mobile || '',
      email: deliveryPartner?.email || deliveryAccount?.email,
      photoUrl: deliveryPartner?.photoUrl || deliveryAccount?.photoUrl || deliveryBoyBikeImg,
      countryCode: riderCountryCode,
      city: deliveryAccount?.registrationProfile?.city || 'Dubai',
      area: deliveryAccount?.registrationProfile?.area || 'Main Area',
      lat: deliveryAccount?.registrationProfile?.mapPin?.lat ?? 25.2048,
      lng: deliveryAccount?.registrationProfile?.mapPin?.lng ?? 55.2708,
      vehicleType: authoritativeVehicle,
      plateNumber: authoritativePlate,
      isOnline: false,
      approvalStatus:
        (deliveryAccount?.approvalStatus as 'approved' | 'pending' | 'rejected' | 'blocked') ||
        'approved',
      isAutoBlocked: false,
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
  }, [deliveryStore.riders, mergedRiders, riderId, deliveryPartner, deliveryAccount, riderCountryCode]);

  const wallet = deliveryStore.wallets[riderId] || {
    riderId,
    riderName: riderProfile.name,
    riderIdNumber: riderProfile.idNumber,
    countryCode: riderCountryCode,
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
    updatedAtIso: new Date().toISOString(),
  };

  const totalWalletBalance = getRiderWalletTotalBalance(wallet);
  const riderWithdrawals = useMemo(
    () => finance.withdrawals.filter((w) => w.partnerId === riderId),
    [finance.withdrawals, riderId]
  );
  const riderWithdrawnTotal = useMemo(
    () =>
      Math.round(
        riderWithdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0) * 100
      ) / 100,
    [riderWithdrawals]
  );
  const availableToWithdraw = Math.max(
    0,
    Math.round((totalWalletBalance - riderWithdrawnTotal) * 100) / 100
  );

  const lowRatingThreshold = deliveryStore.settings.lowRatingThreshold || 3.5;
  const riderAvgRating = riderProfile.averageRating ?? 5;
  const riderRatingCount = riderProfile.ratingCount ?? 0;
  const isLowRated = riderRatingCount > 0 && riderAvgRating < lowRatingThreshold;

  const rider48hSummary = useMemo(
    () =>
      computeSinglePartner48hDueSummary({
        partnerId: riderId,
        serviceId: 'delivery',
        partnerName: riderProfile.name,
        shopName: riderProfile.name,
        mobile: riderProfile.mobile,
        whatsappNumber:
          deliveryAccount?.whatsappNumber ||
          deliveryAccount?.registrationProfile?.whatsappNumber ||
          riderProfile.mobile,
        countryCode: riderCountryCode,
        currencyCode: riderCountryObj.currency,
        city: riderProfile.city,
        approvalStatus:
          deliveryAccount?.approvalStatus === 'suspended' ||
          deliveryAccount?.approvalStatus === 'blocked'
            ? deliveryAccount.approvalStatus
            : riderProfile.approvalStatus,
        rejectReason: deliveryAccount?.rejectReason || riderProfile.blockedReason,
        finance,
        deliveryStore,
        settlementState: settlement48hState,
        paymentProofs,
      }),
    [
      riderId,
      riderProfile,
      deliveryAccount,
      riderCountryCode,
      riderCountryObj.currency,
      finance,
      deliveryStore,
      settlement48hState,
      paymentProofs,
    ]
  );

  const isBlocked = Boolean(
    wallet.isBlocked ||
      riderProfile.isAutoBlocked ||
      riderProfile.approvalStatus === 'blocked' ||
      (riderProfile.approvalStatus as string) === 'suspended' ||
      deliveryAccount?.approvalStatus === 'blocked' ||
      deliveryAccount?.approvalStatus === 'suspended' ||
      rider48hSummary.isRestricted ||
      (deliveryStore.settings.cashLimit > 0 && wallet.companyDue >= deliveryStore.settings.cashLimit)
  );

  const hasActiveOrderLock = useMemo(() => {
    const currentUid = auth.currentUser?.uid;
    return Object.values(deliveryStore.dispatchOrders).some(
      (ord) =>
        (ord.assignedRiderId === riderId ||
          (Boolean(riderProfile.riderUid) && ord.assignedRiderUid === riderProfile.riderUid) ||
          (Boolean(currentUid) && ord.assignedRiderUid === currentUid)) &&
        ord.stage !== 'delivered' &&
        ord.stage !== 'cancelled'
    );
  }, [deliveryStore.dispatchOrders, riderId, riderProfile.riderUid]);

  useEffect(() => {
    const active = Boolean(riderProfile.isOnline && !isBlocked);
    syncPartnerScreenWakeLock(active);
    return () => {
      syncPartnerScreenWakeLock(false);
    };
  }, [riderProfile.isOnline, isBlocked]);

  // Hydrate delivery orders on mount, visibility resume, and delivery store updates (no 1.5s polling loop)
  useEffect(() => {
    const claimIfEligible = () => {
      if (
        riderProfile.isOnline &&
        riderProfile.approvalStatus === 'approved' &&
        !isBlocked &&
        !hasActiveOrderLock
      ) {
        claimWaitingDeliveryOrdersForRider(riderId);
      }
    };
    const syncAndClaim = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void hydrateDeliveryStateFromServer().then(claimIfEligible);
    };
    syncAndClaim();

    const onVisibility = () => {
      if (!document.hidden) syncAndClaim();
    };
    const onStoreUpdated = () => {
      claimIfEligible();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('sc-delivery-boy-updated', onStoreUpdated);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('sc-delivery-boy-updated', onStoreUpdated);
    };
  }, [riderId, riderProfile.isOnline, riderProfile.approvalStatus, isBlocked, hasActiveOrderLock]);

  useEffect(() => {
    const onNewDispatch = (ev: Event) => {
      const detail = (ev as CustomEvent<{ dispatchOrder?: DeliveryDispatchOrder }>).detail;
      const ord = detail?.dispatchOrder;
      if (!ord) return;
      const currentUid = auth.currentUser?.uid;
      const isMine =
        ord.assignedRiderId === riderId ||
        (Boolean(riderProfile.riderUid) && ord.assignedRiderUid === riderProfile.riderUid) ||
        (Boolean(currentUid) && ord.assignedRiderUid === currentUid);
      if (isMine) {
        onOrderConfirmed(
          `Rider Assigned! Order #${ord.id}: Pickup ${ord.storeName} -> ${ord.customerName}`
        );
      }
    };
    window.addEventListener('sc-delivery-rider-assigned', onNewDispatch);
    return () => window.removeEventListener('sc-delivery-rider-assigned', onNewDispatch);
  }, [riderId, riderProfile.riderUid, onOrderConfirmed]);

  const riderOrders = useMemo(() => {
    const all = Object.values(deliveryStore.dispatchOrders);
    const currentUid = auth.currentUser?.uid;
    return all
      .filter(
        (ord) =>
          !isTestDeliveryOrder(ord) &&
          (ord.assignedRiderId === riderId ||
            (Boolean(riderProfile.riderUid) && ord.assignedRiderUid === riderProfile.riderUid) ||
            (Boolean(currentUid) && ord.assignedRiderUid === currentUid))
      )
      .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
  }, [deliveryStore.dispatchOrders, riderId, riderProfile.riderUid]);

  const riderOrderIds = useMemo(
    () => riderOrders.map((o) => o.id).filter(Boolean),
    [riderOrders]
  );
  const { totalUnread: riderUnreadChatCount } = useOrderChatUnreadCounts(
    'delivery',
    riderId,
    undefined,
    {
      riderIdFilter: riderId,
      riderNameFilter: riderProfile.name,
      fallbackOrderIds: riderOrderIds,
    }
  );

  const openWaitingOrders = useMemo(() => {
    const all = Object.values(deliveryStore.dispatchOrders);
    const currentUid = auth.currentUser?.uid;
    const maxDeliveryKm = getServiceRadiusKm('delivery');
    return all
      .filter((ord) => {
        if (isTestDeliveryOrder(ord)) return false;
        if (ord.stage !== 'awaiting_store' || ord.assignedRiderId) return false;
        if (!isSameCountry(ord.countryCode, riderCountryCode)) return false;
        if (
          ord.vehicleType &&
          !vehiclesStrictlyMatch(ord.vehicleType, riderProfile.vehicleType, 'delivery')
        ) {
          return false;
        }
        const rejected = Array.isArray(ord.rejectedRiderIds) ? ord.rejectedRiderIds : [];
        if (rejected.includes(riderId)) return false;
        if (typeof ord.distanceKm === 'number' && ord.distanceKm > maxDeliveryKm) {
          return false;
        }
        if (
          typeof riderProfile.lat === 'number' &&
          typeof riderProfile.lng === 'number' &&
          typeof ord.storeLat === 'number' &&
          typeof ord.storeLng === 'number'
        ) {
          const distToStore = haversineKm(
            riderProfile.lat,
            riderProfile.lng,
            ord.storeLat,
            ord.storeLng
          );
          if (distToStore > maxDeliveryKm) return false;
        }
        // Show in rider's New Orders if offered to this rider, or open/unclaimed in same country
        if (
          ord.offeredRiderId &&
          ord.offeredRiderId !== riderId &&
          (!currentUid || ord.offeredRiderUid !== currentUid)
        ) {
          const exp = Date.parse(ord.offerExpiresAtIso || '') || 0;
          if (exp > Date.now()) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aMine = a.offeredRiderId === riderId ? 1 : 0;
        const bMine = b.offeredRiderId === riderId ? 1 : 0;
        if (aMine !== bMine) return bMine - aMine;
        return Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '');
      });
  }, [
    deliveryStore.dispatchOrders,
    riderCountryCode,
    riderId,
    riderProfile.lat,
    riderProfile.lng,
    riderProfile.vehicleType,
  ]);

  const activeOrders = riderOrders.filter(
    (o) => o.stage !== 'delivered' && o.stage !== 'cancelled'
  );
  const completedOrders = riderOrders.filter(
    (o) => o.stage === 'delivered' || o.stage === 'cancelled'
  );

  const batchSummary = useMemo(
    () => getRiderActiveBatchSummary(riderId),
    [deliveryStore.dispatchOrders, deliveryStore.batches, deliveryStore.settings, riderId]
  );

  const smartRoute = useMemo(
    () => computeSmartRouteForRider(riderId),
    [
      deliveryStore.dispatchOrders,
      deliveryStore.batches,
      riderProfile.lat,
      riderProfile.lng,
      riderId,
    ]
  );

  const smartRouteMapPins = useMemo<ServiceMapPinItem[]>(() => {
    if (!smartRoute) return [];
    const pins: ServiceMapPinItem[] = [
      {
        id: `rider-${riderId}`,
        label: `🛵 ${riderProfile.name}`,
        subtitle: 'Your Live GPS',
        lat: smartRoute.originLat,
        lng: smartRoute.originLng,
        isOnline: true,
        isLive: true,
        pinColor: '#0f172a',
        pinVariant: 'pill',
      },
    ];
    smartRoute.remainingStops.forEach((stop, idx) => {
      const isNext = idx === 0;
      pins.push({
        id: stop.id,
        label: `${stop.shortCode}: ${stop.label}`,
        subtitle: `${stop.kind === 'pickup' ? 'Pickup' : 'Drop'} · ${stop.distanceFromPrevKm} KM · ${stop.address}`,
        lat: stop.lat,
        lng: stop.lng,
        isOnline: true,
        pinColor: isNext ? '#ea580c' : stop.kind === 'pickup' ? '#0284c7' : '#16a34a',
        pinVariant: 'pin',
      });
    });
    return pins;
  }, [smartRoute, riderId, riderProfile.name]);

  const riderReceipts = useMemo(
    () => deliveryStore.depositReceipts.filter((r) => r.riderId === riderId),
    [deliveryStore.depositReceipts, riderId]
  );

  const riderLedger = useMemo(
    () =>
      deliveryStore.ledger.filter(
        (e) =>
          e.riderId === riderId &&
          !isTestDeliveryOrder({ orderId: e.orderId, note: e.note })
      ),
    [deliveryStore.ledger, riderId]
  );

  const riderAccidents = useMemo(
    () => deliveryStore.accidentReports.filter((a) => a.riderId === riderId),
    [deliveryStore.accidentReports, riderId]
  );

  const riderSosList = useMemo(
    () => deliveryStore.sosAlerts.filter((s) => s.riderId === riderId),
    [deliveryStore.sosAlerts, riderId]
  );

  const [, setDutyTick] = useState(0);
  useEffect(() => {
    if (!riderProfile.isOnline) return;
    const t = window.setInterval(() => setDutyTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [riderProfile.isOnline]);

  const shiftToday = getRiderShiftTodayLive(riderId);
  const dutyHistory = useMemo(
    () => getRiderDutyHistory(riderId),
    [deliveryStore.shiftLogs, deliveryStore.riders, riderId]
  );
  const bonusProgress = getRiderBonusProgress(riderId);

  const [activeTab, setActiveTab] = useState<RiderBottomTab>('home');
  const [orderSubTab, setOrderSubTab] = useState<RiderOrderSubTab>('new');
  const [riderHomeSearch, setRiderHomeSearch] = useState('');
  const [ledgerFilter, setLedgerFilter] = useState<
    'all' | 'earning' | 'bonus' | 'fine' | 'cash' | 'paid'
  >('all');
  const [expandedOrderMapId, setExpandedOrderMapId] = useState<string | null>(null);
  const [gpsWarningBanner, setGpsWarningBanner] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);

  // Incoming 30s Order Offer Popup State (shows on ANY tab when ONLINE without locking screen)
  const [offerCountdown, setOfferCountdown] = useState<number>(30);
  const [dismissedPopupOfferKeys, setDismissedPopupOfferKeys] = useState<string[]>([]);
  const lastSoundOfferKeyRef = useRef<string>('');
  const timeoutHandledKeyRef = useRef<string>('');
  const offerLocalStartMsRef = useRef<{ key: string; startedAt: number }>({
    key: '',
    startedAt: 0,
  });

  const activeOfferedOrder = useMemo(() => {
    if (
      !riderProfile.isOnline ||
      riderProfile.approvalStatus !== 'approved' ||
      isBlocked ||
      hasActiveOrderLock
    ) {
      return null;
    }
    return (
      openWaitingOrders.find((ord) => {
        const timedOut = Array.isArray(ord.timedOutRiderIds) ? ord.timedOutRiderIds : [];
        if (timedOut.includes(riderId)) return false;
        return true;
      }) || null
    );
  }, [
    riderProfile.isOnline,
    riderProfile.approvalStatus,
    isBlocked,
    hasActiveOrderLock,
    openWaitingOrders,
    riderId,
  ]);

  const incomingOfferOrder = useMemo(() => {
    if (!activeOfferedOrder) return null;
    const key = `${activeOfferedOrder.id}:${activeOfferedOrder.offeredRiderId || ''}:${activeOfferedOrder.offerExpiresAtIso || ''}`;
    if (dismissedPopupOfferKeys.includes(key)) return null;
    return activeOfferedOrder;
  }, [activeOfferedOrder, dismissedPopupOfferKeys]);

  const [selectedRingtone, setSelectedRingtone] = useState<DeliveryRingtoneId>(() =>
    getSelectedDeliveryRingtone(riderId)
  );
  const [ordersRefreshing, setOrdersRefreshing] = useState(false);

  useEffect(() => {
    setSelectedRingtone(getSelectedDeliveryRingtone(riderId));
  }, [riderId]);

  useEffect(() => () => stopDeliveryOfferRingLoop(), []);

  const handleRefreshOrders = async () => {
    if (ordersRefreshing) return;
    setOrdersRefreshing(true);
    try {
      await Promise.all([
        hydrateDeliveryStateFromServer(),
        hydrateOrderGroupChatsFromServer(),
      ]);
      if (
        riderProfile.isOnline &&
        riderProfile.approvalStatus === 'approved' &&
        !isBlocked &&
        !hasActiveOrderLock
      ) {
        claimWaitingDeliveryOrdersForRider(riderId);
      }
      onOrderConfirmed('Orders refreshed live!');
    } finally {
      window.setTimeout(() => setOrdersRefreshing(false), 350);
    }
  };

  useEffect(() => {
    if (!activeOfferedOrder) {
      lastSoundOfferKeyRef.current = '';
      offerLocalStartMsRef.current = { key: '', startedAt: 0 };
      stopDeliveryOfferRingLoop();
      setOfferCountdown(30);
      return;
    }
    const offerKey = `${activeOfferedOrder.id}:${activeOfferedOrder.offeredRiderId || ''}:${activeOfferedOrder.offerExpiresAtIso || ''}`;
    const expMs = Date.parse(activeOfferedOrder.offerExpiresAtIso || '');
    const hasValidExpiry = Number.isFinite(expMs) && expMs > 0;
    if (!hasValidExpiry && offerLocalStartMsRef.current.key !== offerKey) {
      offerLocalStartMsRef.current = { key: offerKey, startedAt: Date.now() };
    }

    const computeRemainingSec = () => {
      if (hasValidExpiry) {
        return Math.max(0, Math.min(30, Math.ceil((expMs - Date.now()) / 1000)));
      }
      const elapsedSec = Math.floor((Date.now() - offerLocalStartMsRef.current.startedAt) / 1000);
      return Math.max(0, 30 - elapsedSec);
    };

    const initialSec = computeRemainingSec();
    setOfferCountdown(initialSec);

    if (lastSoundOfferKeyRef.current !== offerKey) {
      lastSoundOfferKeyRef.current = offerKey;
      setPartnerNotificationsEnabled('delivery', riderId, true);
    }

    if (initialSec > 0) {
      const remainingMs = hasValidExpiry
        ? Math.max(1000, Math.min(30_000, expMs - Date.now()))
        : Math.max(1000, initialSec * 1000);
      startDeliveryOfferRingLoop({
        orderId: activeOfferedOrder.id,
        riderId,
        ringtoneId: selectedRingtone,
        offerKey,
        durationMs: remainingMs,
      });
    } else {
      stopDeliveryOfferRingLoop();
    }

    if (lastSoundOfferKeyRef.current === offerKey && initialSec > 0) {
      safeVibrate([280, 120, 280, 120, 400]);
    }

    const timer = window.setInterval(() => {
      setOfferCountdown(computeRemainingSec());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeOfferedOrder, riderId, selectedRingtone]);

  // Run 30s timeout transition outside state updater so React UI never freezes or hangs
  useEffect(() => {
    if (!activeOfferedOrder || offerCountdown > 0) return;
    const offerKey = `${activeOfferedOrder.id}:${activeOfferedOrder.offeredRiderId || ''}:${activeOfferedOrder.offerExpiresAtIso || ''}`;
    if (timeoutHandledKeyRef.current === offerKey) return;
    timeoutHandledKeyRef.current = offerKey;
    silenceDeliveryOfferRing([offerKey, activeOfferedOrder.id]);
    setDismissedPopupOfferKeys((prev) => (prev.includes(offerKey) ? prev : [...prev, offerKey]));
    const res = respondToDeliveryOffer(activeOfferedOrder.id, riderId, 'timeout');
    onOrderConfirmed(
      res.reassignedTo
        ? `Offer timed out after 30s (#${activeOfferedOrder.id}). Automatically sent to ${res.reassignedTo}.`
        : `Offer timed out after 30s (#${activeOfferedOrder.id}). Order is kept in Open Orders list.`
    );
  }, [activeOfferedOrder, offerCountdown, riderId, onOrderConfirmed]);

  // 3-Way Order Group Chat focus + Withdraw Modal state
  const [chatFocusOrderId, setChatFocusOrderId] = useState<string | null>(null);

  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawMethod, setWithdrawMethod] = useState<'Bank' | 'Mobile Payment'>(() =>
    profileHasBank === false ? 'Mobile Payment' : 'Bank'
  );
  const [withdrawProvider, setWithdrawProvider] = useState<string>(
    () =>
      profileBankName ||
      getCountryBankingConfig(riderCountryCode).defaultBank
  );
  const [withdrawAccountDetail, setWithdrawAccountDetail] = useState<string>(
    () => profileIban || profileMobilePayNumber || ''
  );
  const [withdrawAmount, setWithdrawAmount] = useState<string>('');
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  const openWithdrawModal = (methodOverride?: 'Bank' | 'Mobile Payment') => {
    const targetMethod: 'Bank' | 'Mobile Payment' =
      methodOverride || (profileHasBank === false ? 'Mobile Payment' : 'Bank');
    setWithdrawMethod(targetMethod);
    if (targetMethod === 'Bank') {
      setWithdrawProvider(profileBankName || bankingCfg.defaultBank);
      setWithdrawAccountDetail(profileIban || '');
    } else {
      setWithdrawProvider(profileMobilePayProvider || bankingCfg.defaultMobileAccount);
      setWithdrawAccountDetail(profileMobilePayNumber || riderProfile.mobile || '');
    }
    setWithdrawAmount(availableToWithdraw > 0 ? String(availableToWithdraw) : '');
    setWithdrawError(null);
    setWithdrawModalOpen(true);
  };

  const handleSubmitRiderWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError(null);
    const amt = Math.round((Number(withdrawAmount) || 0) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0) {
      setWithdrawError('Enter a valid withdrawal amount.');
      return;
    }
    if (amt > availableToWithdraw) {
      setWithdrawError(
        `Insufficient withdrawable balance (${formatPrice(availableToWithdraw)} available).`
      );
      return;
    }
    if (!withdrawProvider.trim() || !withdrawAccountDetail.trim()) {
      setWithdrawError(
        withdrawMethod === 'Bank'
          ? 'Enter your Bank Name and IBAN / Account Number.'
          : 'Enter your Mobile Payment App and Account Number.'
      );
      return;
    }
    setWithdrawBusy(true);
    try {
      const req = submitPartnerWithdrawal({
        serviceId: 'eats',
        rawServiceId: 'delivery',
        partnerId: riderId,
        partnerName: riderProfile.name,
        partnerMobile: riderProfile.mobile,
        partnerEmail: riderProfile.email,
        partnerIdNumber: riderProfile.idNumber,
        countryCode: riderCountryCode,
        amount: amt,
        destinationType: withdrawMethod === 'Bank' ? 'Bank' : 'Mobile Pay',
        providerName: withdrawProvider.trim(),
        accountDetail: withdrawAccountDetail.trim(),
      });
      setWithdrawModalOpen(false);
      setWithdrawAmount('');
      onOrderConfirmed(
        `Withdrawal #${req.id} (${formatPrice(amt)} via ${withdrawMethod}) submitted to Admin!`
      );
    } finally {
      setWithdrawBusy(false);
    }
  };

  const copyCompanyDetail = (label: string, value: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value);
    }
    onOrderConfirmed(`Copied ${label}: ${value}`);
  };

  // Pay Company Modal State
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState<string>('');
  const [depositMethod, setDepositMethod] = useState<'Bank Transfer' | 'Cash Deposit'>(
    'Bank Transfer'
  );
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [receiptPhotoUrl, setReceiptPhotoUrl] = useState<string>('');
  const [depositNote, setDepositNote] = useState<string>('');
  const [depositBusy, setDepositBusy] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [cashSummaryBanner, setCashSummaryBanner] = useState<{
    orderId: string;
    totalCash: number;
    riderEarning: number;
    companyDueAdded: number;
  } | null>(null);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  // SOS Emergency Modal State
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [sosReason, setSosReason] = useState<DeliverySosReason>('Accident');
  const [sosNote, setSosNote] = useState('');
  const [sosBusy, setSosBusy] = useState(false);
  const [sosSentBanner, setSosSentBanner] = useState<string | null>(null);

  // Accident / Insurance Report Modal State
  const [accidentModalOpen, setAccidentModalOpen] = useState(false);
  const [accidentPhotos, setAccidentPhotos] = useState<string[]>([]);
  const [accidentDescription, setAccidentDescription] = useState('');
  const [accidentLocationText, setAccidentLocationText] = useState('');
  const [accidentCoords, setAccidentCoords] = useState<{ lat: number; lng: number }>({
    lat: riderProfile.lat,
    lng: riderProfile.lng,
  });
  const [accidentBusy, setAccidentBusy] = useState(false);
  const [accidentError, setAccidentError] = useState<string | null>(null);
  const accidentPhotoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (payModalOpen) {
      setDepositAmount(wallet.companyDue > 0 ? String(wallet.companyDue) : '');
      setSelectedBankId((prev) => prev || companyBanks[0]?.id || '');
      setDepositError(null);
    }
  }, [payModalOpen, wallet.companyDue, companyBanks]);

  useEffect(() => {
    if (!accidentModalOpen) return;
    setAccidentError(null);
    setAccidentLocationText(
      `${riderProfile.area ? `${riderProfile.area}, ` : ''}${riderProfile.city} (${riderProfile.lat.toFixed(
        5
      )}, ${riderProfile.lng.toFixed(5)})`
    );
    setAccidentCoords({ lat: riderProfile.lat, lng: riderProfile.lng });
    void captureAndVerifyRiderGps(riderId, 'online').then((res) => {
      if (res.coords) {
        setAccidentCoords({ lat: res.coords.lat, lng: res.coords.lng });
        setAccidentLocationText(
          `${riderProfile.area ? `${riderProfile.area}, ` : ''}${riderProfile.city} (${res.coords.lat.toFixed(
            5
          )}, ${res.coords.lng.toFixed(5)})`
        );
      }
    });
  }, [accidentModalOpen, riderId, riderProfile.area, riderProfile.city, riderProfile.lat, riderProfile.lng]);

  const handleToggleOnline = async () => {
    if (gpsBusy) return;
    setGpsWarningBanner(null);
    if (!riderProfile.isOnline) {
      if (isBlocked || rider48hSummary.isRestricted) {
        onOrderConfirmed(
          rider48hSummary.restrictReason ||
            'Account Disabled / Blocked due to unpaid company dues. Please pay company payment & upload receipt to go Online.'
        );
        if (rider48hSummary.isRestricted || wallet.companyDue > 0) {
          setPayModalOpen(true);
        }
        return;
      }
      setGpsBusy(true);
      try {
        const gpsCheck = await captureAndVerifyRiderGps(riderId, 'online');
        if (!gpsCheck.ok) {
          const msg = gpsCheck.error || 'Fake Location Detected, Cannot Go Online';
          setGpsWarningBanner(msg);
          onOrderConfirmed(msg);
          return;
        }
        const res = toggleDeliveryRiderOnline(riderId, true, gpsCheck.coords);
        if (!res.ok && res.error) {
          if (res.fakeGpsDetected) setGpsWarningBanner(res.error);
          onOrderConfirmed(res.error);
          return;
        }
        onOrderConfirmed(
          'You are now ONLINE and ready to receive EATS, MART & Marketplace deliveries.'
        );
      } finally {
        setGpsBusy(false);
      }
    } else {
      stopDeliveryOfferRingLoop();
      syncPartnerScreenWakeLock(false);
      const res = toggleDeliveryRiderOnline(riderId, false);
      if (!res.ok && res.error) {
        onOrderConfirmed(res.error);
        return;
      }
      onOrderConfirmed('You are now OFFLINE. Shift duty time saved.');
    }
  };

  const handleSyncLiveGps = async () => {
    if (gpsBusy) return;
    setGpsBusy(true);
    setGpsWarningBanner(null);
    try {
      const gpsCheck = await captureAndVerifyRiderGps(riderId, 'online');
      if (!gpsCheck.ok) {
        const msg = gpsCheck.error || 'Fake Location Detected, Cannot Go Online';
        setGpsWarningBanner(msg);
        onOrderConfirmed(msg);
        return;
      }
      onOrderConfirmed(
        `Live GPS Synced (${gpsCheck.coords?.lat.toFixed(4)}, ${gpsCheck.coords?.lng.toFixed(4)})`
      );
    } finally {
      setGpsBusy(false);
    }
  };

  const handleTriggerSos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sosBusy) return;
    setSosBusy(true);
    try {
      let lat = riderProfile.lat;
      let lng = riderProfile.lng;
      try {
        const gps = await captureAndVerifyRiderGps(riderId, 'online');
        if (gps.coords) {
          lat = gps.coords.lat;
          lng = gps.coords.lng;
        }
      } catch {
        // fallback to latest known coords
      }
      const alert = triggerRiderSosAlert({
        riderId,
        reason: sosReason,
        note: sosNote,
        lat,
        lng,
      });
      setSosModalOpen(false);
      setSosNote('');
      setSosSentBanner(
        `SOS Alert #${alert.id} sent (${sosReason})! Admin notified with your Live GPS.`
      );
      onOrderConfirmed(`🚨 SOS SENT to Admin (${sosReason})! Calling Emergency Hotline...`);
      const telHref = buildEmergencyTelHref(deliveryStore.settings.emergencyPhone);
      if (telHref && typeof window !== 'undefined') {
        try {
          window.location.href = telHref;
        } catch {
          // ignore if tel scheme blocked in sandbox
        }
      }
    } finally {
      setSosBusy(false);
    }
  };

  const handleAccidentPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.currentTarget.value = '';
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 4 - accidentPhotos.length);
    const slice = files.slice(0, remainingSlots);
    const added: string[] = [];
    for (const f of slice) {
      try {
        const compressed = await compressPartnerPhoto(f, { maxDim: 1100, maxBytes: 340000 });
        added.push(compressed.dataUrl);
      } catch {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.readAsDataURL(f);
        });
        if (dataUrl) added.push(dataUrl);
      }
    }
    setAccidentPhotos((prev) => [...prev, ...added].slice(0, 4));
    setAccidentError(null);
  };

  const handleSubmitAccident = (e: React.FormEvent) => {
    e.preventDefault();
    if (accidentBusy) return;
    if (!accidentDescription.trim()) {
      setAccidentError('Please describe the accident / damage.');
      return;
    }
    setAccidentBusy(true);
    try {
      const report = submitRiderAccidentReport({
        riderId,
        description: accidentDescription,
        photos: accidentPhotos,
        lat: accidentCoords.lat,
        lng: accidentCoords.lng,
        locationText: accidentLocationText,
      });
      setAccidentModalOpen(false);
      setAccidentPhotos([]);
      setAccidentDescription('');
      setActiveTab('profile');
      onOrderConfirmed(`Accident / Insurance Report #${report.id} sent to Admin.`);
    } finally {
      setAccidentBusy(false);
    }
  };

  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    try {
      const compressed = await compressPartnerPhoto(file, { maxDim: 1200, maxBytes: 420000 });
      setReceiptPhotoUrl(compressed.dataUrl);
      setDepositError(null);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setReceiptPhotoUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (depositBusy) return;
    const amt = Number(depositAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setDepositError('Enter a valid amount to pay to Company.');
      return;
    }
    if (!receiptPhotoUrl) {
      setDepositError('Please upload your Bank Transfer / Deposit Receipt photo.');
      return;
    }
    setDepositBusy(true);
    try {
      const chosenBank = companyBanks.find((b) => b.id === selectedBankId) || companyBanks[0];
      const created = submitRiderDepositReceipt({
        riderId,
        riderName: riderProfile.name,
        riderIdNumber: riderProfile.idNumber,
        countryCode: riderCountryCode,
        amount: amt,
        paymentMethod: depositMethod,
        bankAccountId: chosenBank?.id,
        bankAccountLabel: chosenBank
          ? `${chosenBank.bankName} (${chosenBank.accountNumber || chosenBank.iban})`
          : 'Company Bank Account',
        receiptPhotoUrl,
        note: depositNote.trim() || `${depositMethod} cash settlement`,
      });
      setPayModalOpen(false);
      setReceiptPhotoUrl('');
      setDepositNote('');
      onOrderConfirmed(
        `Deposit Receipt #${created.id} (${formatPrice(created.amount)}) submitted for Admin approval.`
      );
    } finally {
      setDepositBusy(false);
    }
  };

  const handlePickupConfirm = async (ord: DeliveryDispatchOrder) => {
    setGpsWarningBanner(null);
    setGpsBusy(true);
    try {
      const geo = await captureAndVerifyRiderGps(riderId, 'pickup', {
        orderId: ord.id,
        lat: ord.storeLat,
        lng: ord.storeLng,
      });
      if (geo.warning) {
        setGpsWarningBanner(geo.warning);
      } else if (!geo.ok && geo.error) {
        setGpsWarningBanner(`You are far (${geo.error})`);
      }
      advanceDeliveryDispatchStage(ord.id, 'picked_up');
      onOrderConfirmed(
        geo.warning
          ? `Order #${ord.id} marked as Picked Up (${geo.warning}).`
          : `Order #${ord.id} marked as Picked Up.`
      );
    } finally {
      setGpsBusy(false);
    }
  };

  const handleCollectCash = async (ord: DeliveryDispatchOrder) => {
    setGpsWarningBanner(null);
    setGpsBusy(true);
    try {
      const geo = await captureAndVerifyRiderGps(riderId, 'delivery', {
        orderId: ord.id,
        lat: ord.customerLat,
        lng: ord.customerLng,
      });
      if (geo.warning) {
        setGpsWarningBanner(geo.warning);
      } else if (!geo.ok && geo.error) {
        setGpsWarningBanner(`You are far (${geo.error})`);
      }
      const res = recordRiderCashCollection({
        orderId: ord.id,
        riderId,
        riderName: riderProfile.name,
        countryCode: ord.countryCode || riderCountryCode,
        totalCashCollected: ord.orderTotal,
        deliveryCharge: ord.deliveryCharge,
        sourceServiceId: ord.sourceServiceId,
      });
      setCashSummaryBanner({
        orderId: ord.id,
        totalCash: res.totalCashCollected,
        riderEarning: res.riderEarning,
        companyDueAdded: res.companyDueAdded,
      });
      notifyPartnerServiceCompleted({
        orderId: ord.id,
        customerName: ord.customerName,
        serviceName: 'Delivery Boy',
        earningText: formatPrice(res.riderEarning),
      });
      if (res.isNowBlocked) {
        onOrderConfirmed(
          `Your Due is ${formatPrice(res.wallet.companyDue)}. Pay to Company to get new orders.`
        );
      } else {
        onOrderConfirmed(
          `Cash Collected ${formatPrice(res.totalCashCollected)} · My Earning: ${formatPrice(
            res.riderEarning
          )} · Company Due: ${formatPrice(res.companyDueAdded)}`
        );
      }
    } finally {
      setGpsBusy(false);
    }
  };

  const handleCompleteCardOrder = async (ord: DeliveryDispatchOrder) => {
    setGpsWarningBanner(null);
    setGpsBusy(true);
    try {
      const geo = await captureAndVerifyRiderGps(riderId, 'delivery', {
        orderId: ord.id,
        lat: ord.customerLat,
        lng: ord.customerLng,
      });
      if (geo.warning) {
        setGpsWarningBanner(geo.warning);
      } else if (!geo.ok && geo.error) {
        setGpsWarningBanner(`You are far (${geo.error})`);
      }
      const res = recordRiderCardOrderEarning({
        orderId: ord.id,
        riderId,
        riderName: riderProfile.name,
        countryCode: ord.countryCode || riderCountryCode,
        deliveryCharge: ord.deliveryCharge,
        paymentMethod: /card|apple/i.test(ord.paymentMethod) ? 'CARD' : 'ONLINE',
        sourceServiceId: ord.sourceServiceId,
      });
      notifyPartnerServiceCompleted({
        orderId: ord.id,
        customerName: ord.customerName,
        serviceName: 'Delivery Boy',
        earningText: formatPrice(res.riderEarning),
      });
      if (res.adjustedFromDue > 0) {
        onOrderConfirmed(
          `Delivered #${ord.id}! ${formatPrice(res.adjustedFromDue)} Adjusted from your Card Earnings.`
        );
      } else {
        onOrderConfirmed(
          `Delivered #${ord.id}! My Earning +${formatPrice(res.riderEarning)} added to Wallet.`
        );
      }
    } finally {
      setGpsBusy(false);
    }
  };

  const handleRejectOrCancel = (ord: DeliveryDispatchOrder, mode: 'reject' | 'cancel') => {
    const res = riderRejectOrCancelOrder(ord.id, riderId, mode);
    if (!res.ok) {
      onOrderConfirmed(res.error || 'Could not update order.');
      return;
    }
    const fineTxt =
      res.fineCharged > 0 ? ` Penalty Fine: -${formatPrice(res.fineCharged)}.` : '';
    const reassignTxt = res.reassignedTo ? ` Reassigned to ${res.reassignedTo}.` : '';
    onOrderConfirmed(
      `${mode === 'reject' ? 'Order Rejected' : 'Accepted Order Cancelled'} (#${ord.id}).${fineTxt}${reassignTxt}`
    );
  };

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-slate-50 text-slate-900 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#050d25] text-white border-b border-slate-800 shadow-md">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <SubAppMenuButton
              currentServiceId="delivery"
              onGoHome={onBack}
              variant="dark"
              className="h-8 bg-slate-800 hover:bg-slate-700"
            />
            <img
              src={riderProfile.photoUrl || deliveryBoyBikeImg}
              alt={riderProfile.name}
              className="w-9 h-9 rounded-full object-cover border-2 border-amber-400 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                  {riderProfile.name}
                </span>
                <span className="text-[10px] font-mono bg-amber-400 text-black px-1.5 py-0.5 rounded font-black shrink-0">
                  {riderCountryObj.flag} RIDER
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-black shrink-0 ${
                    isLowRated ? 'bg-rose-600 text-white' : 'bg-emerald-500/20 text-amber-300 border border-amber-400/50'
                  }`}
                >
                  ★ {riderAvgRating.toFixed(1)} ({riderRatingCount})
                </span>
              </div>
              <div className="text-[10px] text-slate-300 truncate">
                ID: {riderProfile.idNumber} · {riderProfile.vehicleType}
                {riderProfile.plateNumber ? ` (${riderProfile.plateNumber})` : ''}
              </div>
              <div className="text-[10px] font-mono text-amber-300 truncate">
                ID Account: {resolvePartnerIdAccountInfo({
                  partnerId: riderId,
                  idAccountNumber: riderProfile.idAccountNumber,
                  idNumber: riderProfile.idNumber,
                  serviceId: 'delivery',
                  countryCode: riderCountryObj.code,
                }).idAccountNumber}{' '}
                · Partner ID: {riderId}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSosModalOpen(true)}
              className="px-2.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-sm animate-pulse"
              title="Emergency SOS"
            >
              <span className="material-symbols-outlined text-[15px]">sos</span>
              <span className="hidden sm:inline">SOS</span>
            </button>
            <button
              type="button"
              onClick={() => setAccidentModalOpen(true)}
              className="px-2.5 py-1.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400 text-amber-200 text-[11px] font-extrabold hidden sm:inline-flex items-center gap-1 cursor-pointer"
              title="Report Accident"
            >
              <span className="material-symbols-outlined text-[14px]">personal_injury</span>
              <span>Report Accident</span>
            </button>
            <button
              type="button"
              onClick={() => void handleToggleOnline()}
              disabled={gpsBusy}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 transition-all ${
                isBlocked
                  ? 'bg-rose-600 text-white border border-rose-400'
                  : riderProfile.isOnline
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'bg-slate-700 text-slate-200 border border-slate-500'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isBlocked
                    ? 'bg-white'
                    : riderProfile.isOnline
                      ? 'bg-slate-950 animate-pulse'
                      : 'bg-slate-400'
                }`}
              />
              <span>
                {isBlocked
                  ? 'BLOCKED'
                  : gpsBusy
                    ? 'GPS...'
                    : riderProfile.isOnline
                      ? 'ONLINE'
                      : 'OFFLINE'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl w-full mx-auto px-3 sm:px-4 py-4 pb-24 space-y-4 flex-1">
        <PartnerSettlement48hWarning
          summary={rider48hSummary}
          theme="light"
          formatMoney={formatPrice}
          onOpenDeposit={() => setPayModalOpen(true)}
          onSignOut={onLogout || onBack}
          onToast={(msg) => onOrderConfirmed(msg)}
        />

        {/* SOS Sent Confirmation Banner */}
        {sosSentBanner && (
          <div className="rounded-xl bg-rose-950 text-white border-2 border-rose-500 p-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold shadow-md">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-rose-400 animate-ping text-[18px]">
                emergency
              </span>
              <span>{sosSentBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setSosSentBanner(null)}
              className="px-2 py-1 rounded bg-rose-800 hover:bg-rose-700 text-[11px] font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Fake GPS / Geofence Warning Banner */}
        {gpsWarningBanner && (
          <div className="rounded-xl bg-rose-100 border-2 border-rose-500 text-rose-900 p-3 flex flex-wrap items-center justify-between gap-2 text-xs font-black shadow-sm">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-rose-600 text-[20px]">
                wrong_location
              </span>
              <span>{gpsWarningBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setGpsWarningBanner(null)}
              className="px-2 py-1 rounded bg-white border border-rose-300 text-rose-800 text-[11px] font-bold cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {/* Low Rating Warning */}
        {isLowRated && (
          <div className="rounded-xl bg-amber-50 border-2 border-amber-400 px-3.5 py-2.5 text-amber-950 flex items-center justify-between gap-2 text-xs font-bold">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-amber-700 text-[18px]">warning</span>
              <span>
                Low Rated Rider ({riderAvgRating.toFixed(1)} ★) — Maintain rating above{' '}
                {lowRatingThreshold.toFixed(1)} ★ to avoid account block.
              </span>
            </div>
          </div>
        )}

        {/* Auto Block Banner (when not already handled by 48h Disable/Block card) */}
        {isBlocked && !rider48hSummary.isRestricted && (
          <div className="rounded-xl bg-rose-600 text-white p-3.5 shadow-md border-2 border-rose-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[24px] shrink-0">block</span>
              <div>
                <div className="text-sm font-black uppercase tracking-wide">
                  {riderProfile.approvalStatus === 'blocked'
                    ? 'Account Blocked by Admin (Low Rating / Policy)'
                    : 'Account Auto-Blocked · Due Limit Reached'}
                </div>
                <div className="text-xs font-bold text-rose-50 mt-0.5">
                  {riderProfile.approvalStatus === 'blocked'
                    ? 'Contact Smart Choice Admin Support to review and restore your rider account.'
                    : `Your Due is ${formatPrice(wallet.companyDue)}. Pay to Company to get new orders.`}
                </div>
              </div>
            </div>
            {wallet.companyDue > 0 && (
              <button
                type="button"
                onClick={() => setPayModalOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-white text-rose-700 hover:bg-rose-50 text-xs font-black cursor-pointer shadow-sm"
              >
                Pay to Company Now
              </button>
            )}
          </div>
        )}

        {/* Auto-Adjust Banner from Card Earnings */}
        {wallet.lastAutoAdjustMessage && (wallet.lastAutoAdjustAmount ?? 0) > 0 && (
          <div className="rounded-xl bg-sky-50 border border-sky-300 px-3.5 py-2.5 text-sky-950 flex items-center justify-between gap-2 text-xs font-bold">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-sky-700 text-[18px]">
                autorenew
              </span>
              <span>
                {formatPrice(wallet.lastAutoAdjustAmount || 0)} Adjusted from your Card Earnings
              </span>
            </div>
            <span className="text-[10px] font-semibold text-sky-700">Auto-Settled</span>
          </div>
        )}

        {/* ============================================================
            HOME TAB (Duty, Wallet Overview, Bonus, SOS & Quick Stats)
            ============================================================ */}
        {activeTab === 'home' && (
          <div className="space-y-4">
            {/* Compact Rider Home Search Bar */}
            <div className="relative">
              <div className="flex items-center gap-2 rounded-xl bg-white border border-slate-200 focus-within:border-[#FF6B35] shadow-xs px-3 h-10">
                <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">
                  search
                </span>
                <input
                  type="search"
                  value={riderHomeSearch}
                  onChange={(e) => setRiderHomeSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setRiderHomeSearch('');
                  }}
                  placeholder="Search orders, store, customer, or items..."
                  className="flex-1 min-w-0 bg-transparent text-xs font-medium text-slate-900 placeholder:text-slate-400 outline-none"
                />
                {riderHomeSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => setRiderHomeSearch('')}
                    aria-label="Clear search"
                    className="w-6 h-6 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              {riderHomeSearch.trim().length > 0 && (() => {
                const q = riderHomeSearch.trim().toLowerCase();
                const allSearchable = [
                  ...openWaitingOrders.map((o) => ({ ord: o, targetSub: 'new' as const, badge: 'New' })),
                  ...activeOrders.map((o) => ({ ord: o, targetSub: 'active' as const, badge: 'Active' })),
                  ...completedOrders.map((o) => ({ ord: o, targetSub: 'past' as const, badge: 'Past' })),
                ].filter(({ ord }) => {
                  const hay = `${ord.id} ${ord.storeName} ${ord.customerName} ${ord.summary} ${ord.customerAddress}`.toLowerCase();
                  return hay.includes(q);
                });
                return (
                  <div className="mt-1.5 rounded-xl bg-white border border-slate-200 shadow-lg overflow-hidden max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {allSearchable.length === 0 ? (
                      <div className="px-3 py-3 text-center text-xs text-slate-500">
                        No matching orders found for &ldquo;{riderHomeSearch.trim()}&rdquo;
                      </div>
                    ) : (
                      allSearchable.slice(0, 8).map(({ ord, targetSub, badge }) => (
                        <button
                          key={`rh-${targetSub}-${ord.id}`}
                          type="button"
                          onClick={() => {
                            setRiderHomeSearch('');
                            setActiveTab('orders');
                            setOrderSubTab(targetSub);
                          }}
                          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 truncate">
                              #{ord.id} · {ord.storeName} → {ord.customerName}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">{ord.summary}</div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-extrabold">
                              {badge}
                            </span>
                            <span className="text-xs font-black text-emerald-700 tabular-nums">
                              {formatPrice(ord.deliveryCharge)}
                            </span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Duty / Shift Live Bar & Safety Actions */}
            <section className="rounded-2xl bg-[#0b1636] text-white p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-black text-amber-300">
                    <span className="material-symbols-outlined text-[16px]">schedule</span>
                    <span>
                      Today&apos;s Duty: {shiftToday.dutyHours} Hours ({shiftToday.dutyLabel}) · KM:{' '}
                      {shiftToday.totalKm} KM · Orders: {shiftToday.ordersToday}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Online Time: <strong className="text-white">{shiftToday.onlineTimeLabel}</strong> ·
                    Offline Time: <strong className="text-white">{shiftToday.offlineTimeLabel}</strong> ·
                    Rating: <strong className="text-amber-300">{riderAvgRating.toFixed(1)} ★</strong> (
                    {riderRatingCount} reviews)
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSyncLiveGps()}
                    disabled={gpsBusy}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-bold text-slate-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px] text-emerald-400">
                      my_location
                    </span>
                    <span>{gpsBusy ? 'Syncing GPS...' : 'Sync GPS'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccidentModalOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-black text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">personal_injury</span>
                    <span>Report Accident</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSosModalOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">sos</span>
                    <span>SOS Help</span>
                  </button>
                </div>
              </div>

              {/* Quick Live Orders Status Strip */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('orders');
                    setOrderSubTab('new');
                  }}
                  className={`rounded-xl p-2.5 text-left border cursor-pointer transition-colors ${
                    openWaitingOrders.length > 0
                      ? 'bg-rose-600/25 border-rose-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase text-rose-300">New Orders</div>
                  <div className="text-lg font-black tabular-nums">{openWaitingOrders.length}</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('orders');
                    setOrderSubTab('active');
                  }}
                  className="rounded-xl p-2.5 text-left bg-white/5 border border-white/10 hover:bg-white/10 text-white cursor-pointer"
                >
                  <div className="text-[10px] font-bold uppercase text-amber-300">Active Orders</div>
                  <div className="text-lg font-black tabular-nums">{activeOrders.length}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('wallet')}
                  className="rounded-xl p-2.5 text-left bg-white/5 border border-white/10 hover:bg-white/10 text-white cursor-pointer"
                >
                  <div className="text-[10px] font-bold uppercase text-emerald-300">Wallet Net</div>
                  <div className="text-base sm:text-lg font-black tabular-nums truncate">
                    {formatPrice(totalWalletBalance)}
                  </div>
                </button>
              </div>
            </section>

            {/* Read-Only Admin Emergency Contact Number (Tap to Call) */}
            <section className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">phone_in_talk</span>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-rose-700">
                    Emergency Contact Number
                  </div>
                  <div className="text-base font-black text-rose-950 tabular-nums truncate">
                    {deliveryStore.settings.emergencyPhone || DEFAULT_DELIVERY_SETTINGS.emergencyPhone}
                  </div>
                  <div className="text-[11px] font-medium text-rose-800/80">
                    Tap to call Admin emergency line directly
                  </div>
                </div>
              </div>
              <a
                href={buildEmergencyTelHref(deliveryStore.settings.emergencyPhone)}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">call</span>
                <span>Emergency Call</span>
              </a>
            </section>

            {/* Quick Summary Wallet Cards on Home */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                    Cash in Hand
                  </span>
                  <span className="material-symbols-outlined text-amber-600 text-[20px]">payments</span>
                </div>
                <div className="text-xl font-black text-slate-950 mt-1">
                  {balanceVisibility.showPartnerBalance ? formatPrice(wallet.cashInHand) : 'Hidden'}
                </div>
                <div className="text-[11px] font-medium text-slate-600 mt-0.5">
                  Collected from Customer
                </div>
              </div>

              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-800">
                    My Earning &amp; Bonus
                  </span>
                  <span className="material-symbols-outlined text-emerald-700 text-[20px]">
                    account_balance_wallet
                  </span>
                </div>
                <div className="text-xl font-black text-emerald-950 mt-1">
                  {balanceVisibility.showPartnerBalance
                    ? formatPrice(wallet.myEarning + (wallet.totalBonus || 0))
                    : 'Hidden'}
                </div>
                {balanceVisibility.showPartnerBalance && (
                  <div className="text-[11px] font-medium text-emerald-800 mt-0.5">
                    Orders: {formatPrice(wallet.myEarning)} · Bonus: {formatPrice(wallet.totalBonus || 0)}
                  </div>
                )}
              </div>

              <div
                className={`rounded-2xl border-2 p-3.5 shadow-sm ${
                  wallet.companyDue > 0
                    ? 'bg-rose-50 border-rose-400'
                    : 'bg-emerald-50 border-emerald-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-black uppercase tracking-wide ${
                      wallet.companyDue > 0 ? 'text-rose-700' : 'text-emerald-800'
                    }`}
                  >
                    Company Due / To Pay
                  </span>
                  <span
                    className={`material-symbols-outlined text-[20px] ${
                      wallet.companyDue > 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {wallet.companyDue > 0 ? 'warning' : 'check_circle'}
                  </span>
                </div>
                <div
                  className={`text-xl font-black mt-1 ${
                    wallet.companyDue > 0 ? 'text-rose-700' : 'text-emerald-900'
                  }`}
                >
                  {!balanceVisibility.showCompanyBalance
                    ? 'Hidden'
                    : wallet.companyDue > 0
                      ? `-${formatPrice(wallet.companyDue)}`
                      : formatPrice(0)}
                </div>
                {balanceVisibility.showCompanyBalance &&
                  (wallet.companyDue > 0 ? (
                    <button
                      type="button"
                      onClick={() => setPayModalOpen(true)}
                      className="mt-2 w-full py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
                    >
                      Pay to Company
                    </button>
                  ) : (
                    <div className="text-[11px] font-bold text-emerald-700 mt-0.5">Account Clear</div>
                  ))}
              </div>
            </section>

            {/* Incentive / Bonus Progress Card */}
            <section className="rounded-2xl bg-gradient-to-r from-amber-50 via-yellow-50 to-emerald-50 border border-amber-300 p-3.5 shadow-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-amber-600 text-[20px]">
                    emoji_events
                  </span>
                  <div>
                    <div className="text-xs sm:text-sm font-black text-slate-950">
                      {bonusProgress.ordersRemainingDaily > 0
                        ? `You are ${bonusProgress.ordersRemainingDaily} orders away from ${formatPrice(
                            bonusProgress.dailyBonusAmount
                          )} Bonus!`
                        : `Daily Target Achieved! +${formatPrice(bonusProgress.dailyBonusAmount)} Bonus Unlocked!`}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600">
                      Daily Target: {bonusProgress.dailyDone}/{bonusProgress.dailyTarget} Orders · Weekly:{' '}
                      {bonusProgress.weeklyDone}/{bonusProgress.weeklyTarget} Orders (
                      {formatPrice(bonusProgress.weeklyBonusAmount)} Bonus)
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {bonusProgress.rainNightActive && bonusProgress.rainNightAmount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-black">
                      Night/Rain +{formatPrice(bonusProgress.rainNightAmount)}/order
                    </span>
                  )}
                  {bonusProgress.weekendActive && bonusProgress.weekendAmount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black">
                      Weekend +{formatPrice(bonusProgress.weekendAmount)}/order
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="w-full h-2.5 rounded-full bg-amber-200/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-600 transition-all duration-300"
                    style={{ width: `${bonusProgress.dailyPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                  <span>Daily: {bonusProgress.dailyPct}% complete</span>
                  <span>
                    Weekly Progress: {bonusProgress.weeklyDone}/{bonusProgress.weeklyTarget} ({bonusProgress.weeklyPct}%)
                  </span>
                </div>
              </div>
            </section>

            {/* Quick Navigation Card to Orders */}
            <section className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-black text-slate-950">
                  {openWaitingOrders.length > 0
                    ? `${openWaitingOrders.length} New Order(s) in ${riderCountryObj.name}!`
                    : activeOrders.length > 0
                      ? `${activeOrders.length} Active Delivery in Progress`
                      : riderProfile.isOnline
                        ? `Online in ${riderCountryObj.name} — Listening Live for Orders`
                        : 'You are Offline — Switch Online to Receive Orders'}
                </div>
                <div className="text-xs text-slate-600">
                  Orders appear immediately with sound &amp; vibration whenever a Customer places a delivery order.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRefreshOrders()}
                  disabled={ordersRefreshing}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <span
                    className={`material-symbols-outlined text-[16px] ${
                      ordersRefreshing ? 'animate-spin' : ''
                    }`}
                  >
                    refresh
                  </span>
                  <span>{ordersRefreshing ? 'Refreshing...' : 'Refresh'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('orders');
                    setOrderSubTab(openWaitingOrders.length > 0 ? 'new' : 'active');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FF6B35] hover:bg-orange-600 text-white text-xs font-black cursor-pointer shadow-sm"
                >
                  Open Orders ({openWaitingOrders.length + activeOrders.length})
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ============================================================
            ORDERS TAB (New Orders, Active Orders, Past Orders + Batch & Route)
            ============================================================ */}
        {activeTab === 'orders' && (
          <div className="space-y-3">
            {/* Orders Sub-Tabs + Refresh Button + Quick Ringtone Switch */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOrderSubTab('new')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer flex items-center gap-1.5 border ${
                    orderSubTab === 'new'
                      ? 'bg-rose-600 border-rose-700 text-white shadow-sm'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span>New Orders</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      orderSubTab === 'new'
                        ? 'bg-white text-rose-700'
                        : openWaitingOrders.length > 0
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {openWaitingOrders.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrderSubTab('active')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer flex items-center gap-1.5 border ${
                    orderSubTab === 'active'
                      ? 'bg-[#050d25] border-[#050d25] text-white shadow-sm'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span>Active Orders ({activeOrders.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrderSubTab('past')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer flex items-center gap-1.5 border ${
                    orderSubTab === 'past'
                      ? 'bg-[#050d25] border-[#050d25] text-white shadow-sm'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span>Past Orders ({completedOrders.length})</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleRefreshOrders()}
                  disabled={ordersRefreshing}
                  aria-label="Refresh Orders"
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-60"
                >
                  <span
                    className={`material-symbols-outlined text-[16px] text-[#FF6B35] ${
                      ordersRefreshing ? 'animate-spin' : ''
                    }`}
                  >
                    refresh
                  </span>
                  <span>{ordersRefreshing ? 'Refreshing...' : 'Refresh Orders'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  title="Change Order Notification Ringtone"
                  className="px-2.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px] text-amber-700">
                    music_note
                  </span>
                  <span className="hidden sm:inline">Ringtone</span>
                </button>
              </div>
            </div>

            {/* BATCH DELIVERY SUMMARY CARD */}
            {orderSubTab === 'active' && batchSummary.totalOrders > 1 && (
              <section className="rounded-2xl bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 text-white border-2 border-indigo-500 p-4 shadow-md space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-black text-[11px] font-black uppercase">
                      BATCH DELIVERY
                    </span>
                    <h3 className="text-sm sm:text-base font-black text-white">
                      You have {batchSummary.totalOrders} Orders in this Batch
                    </h3>
                  </div>
                  <div className="px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400 text-emerald-200 text-xs font-black">
                    Picked Up {batchSummary.pickedUpCount}/{batchSummary.totalOrders}, Delivered{' '}
                    {batchSummary.deliveredCount}/{batchSummary.totalOrders}
                  </div>
                </div>

                <div className="space-y-1.5">
                  {batchSummary.orders.map((ord, idx) => {
                    const earning = batchSummary.perOrderEarnings[idx]?.earning ?? 0;
                    const isDone = ord.stage === 'delivered';
                    const isPicked =
                      ord.stage === 'picked_up' ||
                      ord.stage === 'out_for_delivery' ||
                      ord.stage === 'delivered';
                    return (
                      <div
                        key={`batch-row-${ord.id}`}
                        className={`rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs border ${
                          isDone
                            ? 'bg-emerald-950/60 border-emerald-600/70 text-emerald-100'
                            : isPicked
                              ? 'bg-sky-950/60 border-sky-500/70 text-sky-100'
                              : 'bg-slate-800/80 border-slate-700 text-slate-100'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-black text-amber-300">
                            Order {idx + 1}: Pickup - {ord.storeName} -&gt; Drop - {ord.customerName}
                          </span>
                          <div className="text-[11px] text-slate-300 truncate">
                            #{ord.id} · {ord.sourceServiceId.toUpperCase()} · {ord.customerAddress}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 rounded bg-white/10 text-emerald-300 font-black">
                            +{formatPrice(earning)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* SMART ROUTE MAP */}
            {orderSubTab === 'active' && smartRoute && smartRoute.remainingStops.length > 0 && (
              <section className="rounded-2xl bg-white border-2 border-sky-400 p-4 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-sky-600 text-[22px]">
                      alt_route
                    </span>
                    <div>
                      <div className="text-sm sm:text-base font-black text-slate-950">
                        {smartRoute.summaryLabel}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        Shortest route optimized (Pickup before Drop)
                      </div>
                    </div>
                  </div>
                  <a
                    href={smartRoute.googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]">navigation</span>
                    <span>Start Navigation</span>
                  </a>
                </div>

                {smartRoute.nextStop && (
                  <div className="rounded-xl bg-amber-50 border-2 border-amber-400 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-slate-950 truncate">
                        Next Stop: {smartRoute.nextStop.label} - {smartRoute.nextStop.distanceFromPrevKm} KM away
                      </div>
                      <div className="text-[11px] font-semibold text-slate-700 truncate">
                        {smartRoute.nextStop.address}
                      </div>
                    </div>
                  </div>
                )}

                <MultiPinServiceMapCard
                  apiKey={mapsConfig.apiKey}
                  quotaExceeded={mapsConfig.quotaExceeded}
                  title={smartRoute.summaryLabel}
                  pins={smartRouteMapPins}
                  centerCoords={{ lat: smartRoute.originLat, lng: smartRoute.originLng }}
                  polylines={
                    smartRoute.polyline.length >= 2
                      ? [
                          {
                            path: smartRoute.polyline,
                            color: '#2563eb',
                            weight: 5,
                            opacity: 0.9,
                          },
                        ]
                      : undefined
                  }
                  fitBoundsPoints={smartRoute.polyline}
                  directionsUrl={smartRoute.googleMapsUrl}
                  directionsLabel="Start Navigation"
                  heightClass="h-56"
                />
              </section>
            )}

            {/* NEW ORDERS LIST (Single-Order Lock Enforced) */}
            {orderSubTab === 'new' && (
              <div className="space-y-2.5">
                {activeOrders.length > 0 ? (
                  <div className="rounded-2xl bg-amber-50 border-2 border-amber-400 p-5 text-center space-y-2.5">
                    <span className="material-symbols-outlined text-[36px] text-amber-600">
                      lock
                    </span>
                    <div className="text-sm font-black text-slate-950">
                      Active Order #{activeOrders[0].id} In Progress
                    </div>
                    <p className="text-xs text-slate-700 max-w-md mx-auto">
                      Pehle apna current active order complete (Delivered) karein, uske baad hi
                      aapko naya order aayega.
                    </p>
                    <button
                      type="button"
                      onClick={() => setOrderSubTab('active')}
                      className="px-4 py-2 rounded-xl bg-[#050d25] text-white text-xs font-black cursor-pointer"
                    >
                      Go to Active Order #{activeOrders[0].id}
                    </button>
                  </div>
                ) : openWaitingOrders.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-2">
                    <span className="material-symbols-outlined text-[36px] text-amber-500">
                      notifications_active
                    </span>
                    <div className="text-sm font-extrabold text-slate-900">
                      {riderProfile.isOnline
                        ? `Listening Live in ${riderCountryObj.name} — No pending orders right now`
                        : 'Go ONLINE to receive New Order Popups automatically'}
                    </div>
                    <p className="text-xs text-slate-600 max-w-md mx-auto">
                      Any customer order placed in {riderCountryObj.name} pops up here immediately with sound &amp; vibration.
                    </p>
                  </div>
                ) : (
                  openWaitingOrders.map((ord) => {
                    const earn = calculateRiderDeliveryEarning(
                      ord.deliveryCharge,
                      deliveryStore.settings
                    );
                    const isCurrentOffer = activeOfferedOrder?.id === ord.id;
                    return (
                      <div
                        key={`open-${ord.id}`}
                        className={`rounded-2xl bg-amber-50 border-2 p-4 shadow-sm space-y-3 ${
                          isCurrentOffer && offerCountdown <= 10
                            ? 'border-rose-500 ring-2 ring-rose-400/30'
                            : 'border-amber-400'
                        }`}
                      >
                        {isCurrentOffer && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[11px] font-black">
                              <span
                                className={`inline-flex items-center gap-1 ${
                                  offerCountdown <= 10 ? 'text-rose-700' : 'text-amber-900'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[15px] animate-bounce">
                                  notifications_active
                                </span>
                                <span>30s Order Alert · Auto-sends if not accepted</span>
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md tabular-nums ${
                                  offerCountdown <= 10
                                    ? 'bg-rose-600 text-white animate-pulse'
                                    : 'bg-slate-900 text-amber-300'
                                }`}
                              >
                                {offerCountdown}s
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-amber-200 overflow-hidden">
                              <div
                                className={`h-full transition-all duration-700 ${
                                  offerCountdown <= 10 ? 'bg-rose-600' : 'bg-emerald-600'
                                }`}
                                style={{
                                  width: `${Math.min(100, Math.max(0, Math.round((offerCountdown / 30) * 100)))}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase animate-pulse">
                              NEW ORDER
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-black uppercase">
                              {ord.sourceServiceId}
                            </span>
                            <span className="text-sm font-black text-slate-950">#{ord.id}</span>
                          </div>
                          <span className="text-xs font-black text-slate-900">
                            {formatPrice(ord.orderTotal)} · {ord.distanceKm} KM Away
                          </span>
                        </div>
                        <div className="space-y-1 text-xs">
                          <div className="font-black text-slate-950">
                            Pickup: {ord.storeName} → Drop: {ord.customerName}
                          </div>
                          <div className="text-slate-700">
                            {ord.summary} · {ord.customerAddress}
                          </div>
                          <div className="font-extrabold text-emerald-700">
                            Collect from Customer: {formatPrice(ord.orderTotal)} · Delivery Fee: +{formatPrice(earn)} · {ord.paymentMethod}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              const key = `${ord.id}:${ord.offeredRiderId || ''}:${ord.offerExpiresAtIso || ''}`;
                              silenceDeliveryOfferRing([key, ord.id]);
                              if (isBlocked || rider48hSummary.isRestricted) {
                                onOrderConfirmed(
                                  rider48hSummary.restrictReason ||
                                    'Account Disabled / Blocked due to unpaid company dues. Pay company payment first to accept orders.'
                                );
                                setPayModalOpen(true);
                                return;
                              }
                              const res = respondToDeliveryOffer(ord.id, riderId, 'accept');
                              if (!res.ok) {
                                onOrderConfirmed(res.error || 'Could not accept order.');
                              } else {
                                setOrderSubTab('active');
                                onOrderConfirmed(`Order #${ord.id} accepted! Proceed to Pickup.`);
                              }
                            }}
                            className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer shadow-sm"
                          >
                            {isCurrentOffer ? `ACCEPT ORDER (${offerCountdown}s)` : 'ACCEPT ORDER'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const key = `${ord.id}:${ord.offeredRiderId || ''}:${ord.offerExpiresAtIso || ''}`;
                              silenceDeliveryOfferRing([key, ord.id]);
                              const res = respondToDeliveryOffer(ord.id, riderId, 'reject');
                              onOrderConfirmed(
                                res.reassignedTo
                                  ? `Rejected #${ord.id}. Sent to ${res.reassignedTo}.`
                                  : `Rejected #${ord.id}. Sent to Admin Pending Orders.`
                              );
                            }}
                            className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer shadow-sm"
                          >
                            REJECT
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* ACTIVE ORDERS LIST */}
            {orderSubTab === 'active' && (
              <div className="space-y-3">
                {activeOrders.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-2">
                    <span className="material-symbols-outlined text-[36px] text-amber-500">
                      two_wheeler
                    </span>
                    <div className="text-sm font-extrabold text-slate-900">
                      {riderProfile.approvalStatus !== 'approved'
                        ? 'Awaiting Admin Approval before receiving orders'
                        : riderProfile.isOnline
                          ? 'No active delivery right now — check New Orders tab'
                          : 'Go ONLINE to accept delivery requests'}
                    </div>
                  </div>
                ) : (
                  activeOrders.map((ord) => {
                    const riderEarn = calculateRiderDeliveryEarning(
                      ord.deliveryCharge,
                      deliveryStore.settings
                    );
                    const mapOpen = expandedOrderMapId === ord.id;
                    const maxGeoMeters = Math.max(20000, deliveryStore.settings.geofenceRadiusMeters || 20000);
                    const distToPickupM = Math.round(
                      haversineKm(riderProfile.lat, riderProfile.lng, ord.storeLat, ord.storeLng) * 1000
                    );
                    const distToCustomerM = Math.round(
                      haversineKm(
                        riderProfile.lat,
                        riderProfile.lng,
                        ord.customerLat,
                        ord.customerLng
                      ) * 1000
                    );
                    return (
                      <div
                        key={ord.id}
                        className="rounded-2xl bg-white border-2 border-amber-300 p-4 shadow-sm space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-amber-400 text-black text-[10px] font-black uppercase">
                              {ord.sourceServiceId}
                            </span>
                            <span className="text-sm font-black text-slate-950">#{ord.id}</span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                ord.isCashOrder
                                  ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              }`}
                            >
                              {ord.isCashOrder ? 'CASH ORDER' : 'CARD / ONLINE PAID'}
                            </span>
                          </div>
                          <span className="text-xs font-extrabold text-slate-700 uppercase">
                            Stage: {ord.stage.replace(/_/g, ' ')}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase text-slate-500">
                                Pickup Store
                              </span>
                              <span
                                className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                                  distToPickupM <= maxGeoMeters
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {distToPickupM <= maxGeoMeters
                                  ? `${distToPickupM}m / ${maxGeoMeters}m`
                                  : `You are far (${distToPickupM}m away)`}
                              </span>
                            </div>
                            <div className="font-extrabold text-slate-900">{ord.storeName}</div>
                            <div className="text-slate-600 truncate">{ord.storeAddress}</div>
                          </div>
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase text-slate-500">
                                Dropoff Customer
                              </span>
                              <span
                                className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                                  distToCustomerM <= maxGeoMeters
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {distToCustomerM <= maxGeoMeters
                                  ? `${distToCustomerM}m / ${maxGeoMeters}m`
                                  : `You are far (${distToCustomerM}m away)`}
                              </span>
                            </div>
                            <div className="font-extrabold text-slate-900">
                              {ord.customerName}
                              {ord.customerPhone ? ` · ${ord.customerPhone}` : ''}
                            </div>
                            <div className="text-slate-600 truncate">{ord.customerAddress}</div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50/70 border border-amber-200 px-3 py-2 text-xs">
                          <div>
                            <span className="text-slate-600 font-semibold">Items: </span>
                            <span className="font-bold text-slate-900">{ord.summary}</span>
                          </div>
                          <div className="flex items-center gap-3 font-black">
                            <span className="text-emerald-800">
                              Collect from Customer: {formatPrice(ord.orderTotal)}
                            </span>
                            <span className="text-slate-700">
                              Delivery Fee: {formatPrice(riderEarn)}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedOrderMapId(mapOpen ? null : ord.id)}
                            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]">location_on</span>
                            <span>{mapOpen ? 'Hide Route Map' : 'Route Map'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setChatFocusOrderId(ord.id);
                              setActiveTab('chat');
                            }}
                            className="px-3 py-2 rounded-xl bg-[#FF6B35]/15 hover:bg-[#FF6B35]/25 text-[#c2410c] border border-[#FF6B35]/30 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]">chat</span>
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setInvoiceBill({
                                orderId: ord.id,
                                serviceId: 'delivery',
                                serviceName: `Delivery Boy (${ord.sourceServiceId.toUpperCase()})`,
                                customerName: ord.customerName || 'Customer',
                                customerPhone: ord.customerPhone,
                                customerAddress: ord.customerAddress,
                                partnerName: ord.storeName,
                                riderName: riderProfile.name,
                                vehicleInfo: [riderProfile.vehicleType, riderProfile.plateNumber].filter(Boolean).join(' · ') || undefined,
                                createdAt: ord.createdAt,
                                status: ord.stage.replace(/_/g, ' ').toUpperCase(),
                                countryCode: ord.countryCode || riderCountryCode,
                                paymentMethod: ord.paymentMethod,
                                distanceKm: ord.distanceKm,
                                deliveryFee: ord.deliveryCharge,
                                summary: ord.summary,
                                totalAmount: ord.orderTotal,
                                partnerEarningAmount: riderEarn,
                                viewerRole: 'partner',
                              })
                            }
                            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px] text-amber-400">
                              receipt_long
                            </span>
                            <span>Bill / Print</span>
                          </button>

                          {ord.stage === 'assigned' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handlePickupConfirm(ord)}
                                className="flex-1 min-w-[150px] py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold cursor-pointer"
                              >
                                Confirm Picked Up from Store
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRejectOrCancel(ord, 'reject')}
                                className="px-3 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-extrabold cursor-pointer"
                              >
                                Reject (-{formatPrice(deliveryStore.settings.rejectOrderFine)})
                              </button>
                            </>
                          )}

                          {ord.stage === 'picked_up' && (
                            <button
                              type="button"
                              onClick={() => {
                                advanceDeliveryDispatchStage(ord.id, 'out_for_delivery');
                                onOrderConfirmed(`On the way to ${ord.customerName} (#${ord.id}).`);
                              }}
                              className="flex-1 min-w-[150px] py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Start Delivery to Customer
                            </button>
                          )}

                          {(ord.stage === 'picked_up' || ord.stage === 'out_for_delivery') && (
                            <>
                              {ord.isCashOrder ? (
                                <button
                                  type="button"
                                  onClick={() => void handleCollectCash(ord)}
                                  className="flex-1 min-w-[190px] py-2.5 px-4 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-black text-xs font-black cursor-pointer shadow-sm"
                                >
                                  Cash Collected - {formatPrice(ord.orderTotal)}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleCompleteCardOrder(ord)}
                                  className="flex-1 min-w-[190px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer shadow-sm"
                                >
                                  Delivered (Card / Online Paid)
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRejectOrCancel(ord, 'cancel')}
                                className="px-3 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-extrabold cursor-pointer"
                              >
                                Cancel (-{formatPrice(deliveryStore.settings.cancelAcceptedOrderFine)})
                              </button>
                            </>
                          )}
                        </div>

                        {mapOpen && (
                          <LocationPinCard
                            apiKey={mapsConfig.apiKey}
                            quotaExceeded={mapsConfig.quotaExceeded}
                            title={`Dropoff: ${ord.customerName}`}
                            address={ord.customerAddress}
                            lat={ord.customerLat}
                            lng={ord.customerLng}
                            region={ord.countryCode}
                            heightClass="h-44"
                          />
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* PAST ORDERS LIST */}
            {orderSubTab === 'past' && (
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
                <div className="text-xs font-black uppercase text-slate-700">
                  Past Deliveries ({completedOrders.length})
                </div>
                {completedOrders.length === 0 ? (
                  <div className="text-xs text-slate-500 py-4 text-center">
                    No completed or past deliveries yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {completedOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-black text-slate-900">
                            #{ord.id} · {ord.storeName} → {ord.customerName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {ord.createdAt} · {ord.customerAddress}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 font-bold">
                          <button
                            type="button"
                            onClick={() => {
                              setChatFocusOrderId(ord.id);
                              setActiveTab('chat');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#FF6B35]/15 hover:bg-[#FF6B35]/25 text-[#c2410c] text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[13px]">forum</span>
                            <span>Chat</span>
                          </button>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              ord.stage === 'cancelled'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {ord.stage}
                          </span>
                          <span className="text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded">
                            +{formatPrice(ord.riderEarningAmount ?? 0)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setInvoiceBill({
                                orderId: ord.id,
                                serviceId: 'delivery',
                                serviceName: `Delivery Boy (${ord.sourceServiceId.toUpperCase()})`,
                                customerName: ord.customerName || 'Customer',
                                customerPhone: ord.customerPhone,
                                customerAddress: ord.customerAddress,
                                partnerName: ord.storeName,
                                riderName: riderProfile.name,
                                vehicleInfo: [riderProfile.vehicleType, riderProfile.plateNumber].filter(Boolean).join(' · ') || undefined,
                                createdAt: ord.createdAt,
                                status: ord.stage.replace(/_/g, ' ').toUpperCase(),
                                countryCode: ord.countryCode || riderCountryCode,
                                paymentMethod: ord.paymentMethod,
                                distanceKm: ord.distanceKm,
                                deliveryFee: ord.deliveryCharge,
                                summary: ord.summary,
                                totalAmount: ord.orderTotal,
                                partnerEarningAmount: ord.riderEarningAmount,
                                viewerRole: 'partner',
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[13px] text-amber-400">
                              receipt_long
                            </span>
                            <span>Bill / Print</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            CHAT TAB (3-Way Order Group Chat: Customer + Partner + Delivery Boy)
            ============================================================ */}
        {activeTab === 'chat' && (
          <div className="space-y-3">
            <OrderGroupChatView
              viewerRole="delivery"
              viewerId={riderId}
              viewerName={riderProfile.name}
              theme="light"
              initialOrderId={chatFocusOrderId}
              riderIdFilter={riderId}
              riderNameFilter={riderProfile.name}
              onToast={onOrderConfirmed}
              fallbackRooms={riderOrders.map((o) => ({
                orderId: o.id,
                serviceId: o.sourceServiceId,
                customerName: o.customerName,
                customerPhone: o.customerPhone,
                partnerId: o.storePartnerId,
                partnerName: o.storeName,
                riderId: o.assignedRiderId || riderId,
                riderName: o.assignedRiderName || riderProfile.name,
                riderPhoto: riderProfile.photoUrl || undefined,
                riderMobile: o.assignedRiderMobile || riderProfile.mobile,
                orderSummary: o.summary,
                orderStatus:
                  o.stage === 'delivered'
                    ? 'Delivered / Completed'
                    : o.stage === 'out_for_delivery'
                      ? 'On Delivery'
                      : o.stage === 'picked_up'
                        ? 'Picked Up'
                        : 'Rider Assigned',
                countryCode: o.countryCode,
                createdAtIso: o.createdAtIso,
              }))}
              emptyTitle="No Messages Yet"
              emptySubtitle="Accept an order to start a 1-to-1 chat for that order."
            />
          </div>
        )}

        {/* ============================================================
            WALLET TAB (Earnings, Bonus, Fine, Cash Due, Pay Company, Ledger, Duty History)
            ============================================================ */}
        {activeTab === 'wallet' && (
          <div className="space-y-4">
            <PartnerIdAccountCard
              account={{
                partnerId: riderId,
                idAccountNumber: riderProfile.idAccountNumber,
                idNumber: riderProfile.idNumber,
                serviceId: 'delivery',
                countryCode: riderCountryObj.code,
                partnerName: riderProfile.name,
                mobile: riderProfile.mobile,
                email: riderProfile.email,
              }}
              walletBalanceLabel={
                balanceVisibility.showPartnerBalance ? formatPrice(availableToWithdraw) : undefined
              }
              pendingDueLabel={
                balanceVisibility.showCompanyBalance
                  ? formatPrice(Math.max(0, Number(wallet.companyDue) || 0))
                  : undefined
              }
              approvalStatusLabel={riderProfile.approvalStatus}
              onNotify={onOrderConfirmed}
            />
            {/* Last Cash Collection Summary Banner */}
            {cashSummaryBanner && (
              <div className="rounded-xl bg-slate-900 text-white p-3.5 border border-slate-700 space-y-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-amber-300 uppercase">
                    Order #{cashSummaryBanner.orderId} · Cash Settlement Summary
                  </span>
                  <button
                    type="button"
                    onClick={() => setCashSummaryBanner(null)}
                    className="text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-slate-800 p-2">
                    <div className="text-[10px] text-slate-300">Total Cash</div>
                    <div className="text-sm font-black text-white">
                      {formatPrice(cashSummaryBanner.totalCash)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-emerald-950/70 border border-emerald-700 p-2">
                    <div className="text-[10px] text-emerald-300">My Earning</div>
                    <div className="text-sm font-black text-emerald-300">
                      {balanceVisibility.showPartnerBalance
                        ? formatPrice(cashSummaryBanner.riderEarning)
                        : 'Hidden'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-rose-950/80 border border-rose-600 p-2">
                    <div className="text-[10px] text-rose-200">Company Due</div>
                    <div className="text-sm font-black text-rose-300">
                      {balanceVisibility.showCompanyBalance
                        ? formatPrice(cashSummaryBanner.companyDueAdded)
                        : 'Hidden'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Wallet Top: Total Balance / Company Share Pending / Your Earning */}
            {(balanceVisibility.showPartnerBalance || balanceVisibility.showCompanyBalance) && (() => {
              const companySharePending = Math.max(0, Math.round((Number(wallet.companyDue) || 0) * 100) / 100);
              const yourEarning = availableToWithdraw;
              const totalBalance = Math.round((yourEarning + companySharePending) * 100) / 100;
              const deliveredLedgerOrders = riderOrders.filter(
                (o) => o.stage === 'delivered' && !isTestDeliveryOrder(o)
              );
              return (
                <>
                  <div className="rounded-2xl bg-slate-900 text-white p-4 shadow-sm space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {balanceVisibility.showPartnerBalance && (
                        <div className="rounded-xl bg-white/10 border border-white/15 p-3">
                          <div className="text-[11px] font-bold text-slate-300">Total Balance:</div>
                          <div className="text-lg sm:text-xl font-black text-white tabular-nums mt-0.5">
                            {formatPrice(totalBalance)}
                          </div>
                        </div>
                      )}
                      {balanceVisibility.showCompanyBalance && (
                        <div
                          className={`rounded-xl border p-3 ${
                            companySharePending > 0
                              ? 'bg-rose-500/20 border-rose-400/50'
                              : 'bg-white/5 border-white/15'
                          }`}
                        >
                          <div className="text-[11px] font-bold text-slate-200">
                            Company Share Pending:
                          </div>
                          <div
                            className={`text-lg sm:text-xl font-black tabular-nums mt-0.5 ${
                              companySharePending > 0 ? 'text-rose-300' : 'text-emerald-300'
                            }`}
                          >
                            {formatPrice(companySharePending)}
                          </div>
                        </div>
                      )}
                      {balanceVisibility.showPartnerBalance && (
                        <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/50 p-3">
                          <div className="text-[11px] font-bold text-emerald-200">Your Earning:</div>
                          <div className="text-lg sm:text-xl font-black text-emerald-300 tabular-nums mt-0.5">
                            {formatPrice(yourEarning)}
                          </div>
                        </div>
                      )}
                    </div>
                    {balanceVisibility.showCompanyBalance && companySharePending > 0 && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setPayModalOpen(true)}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
                        >
                          Pay Company Share Pending
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 3-Line Wallet Order Ledger */}
                  <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-black uppercase text-slate-700">
                        Wallet Order Ledger ({deliveredLedgerOrders.length})
                      </div>
                      <span className="text-[11px] font-bold text-emerald-700">
                        Received first → Company Commission deducted
                      </span>
                    </div>
                    {deliveredLedgerOrders.length === 0 ? (
                      <div className="text-xs text-slate-500 py-2">
                        No delivered orders yet.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {deliveredLedgerOrders.map((ord) => {
                          const totalReceived = Number(ord.orderTotal) || 0;
                          const netEarn =
                            Number(ord.riderEarningAmount ?? ord.deliveryCharge ?? 0) || 0;
                          const companyComm = Math.max(
                            0,
                            Math.round((totalReceived - netEarn) * 100) / 100
                          );
                          return (
                            <div
                              key={`rider-ord-ledger-${ord.id}`}
                              className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1 tabular-nums"
                            >
                              <div className="flex items-center justify-between font-bold text-slate-900">
                                <span>
                                  #{ord.id} · {ord.customerName} ({ord.paymentMethod})
                                </span>
                                <span className="text-[11px] text-slate-500">{ord.createdAt}</span>
                              </div>
                              <div className="flex items-center justify-between font-bold text-emerald-700">
                                <span>Total Received:</span>
                                <span>+ {formatPrice(totalReceived)}</span>
                              </div>
                              <div className="flex items-center justify-between font-bold text-rose-600">
                                <span>Company Commission:</span>
                                <span>- {formatPrice(companyComm)}</span>
                              </div>
                              <div className="flex items-center justify-between font-extrabold text-slate-950 border-t border-slate-200 pt-1">
                                <span>Your Net Earning:</span>
                                <span>{formatPrice(netEarn)}</span>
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

            {/* 3 Ways to Pay Company Due */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-black text-slate-950">
                    3 Ways to Pay Company Due
                  </div>
                  <div className="text-xs text-slate-600">
                    Current Due:{' '}
                    <strong className="text-rose-700">
                      {balanceVisibility.showCompanyBalance
                        ? formatPrice(wallet.companyDue)
                        : 'Hidden'}
                    </strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPayModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
                >
                  Pay to Company (Upload Receipt)
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                  <div className="font-extrabold text-slate-900">A) Bank Transfer / Deposit</div>
                  <p className="text-slate-600">
                    Transfer to Company Bank Account &amp; upload your receipt photo for Admin approval.
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 space-y-1">
                  <div className="font-extrabold text-sky-950">B) Auto Adjust from Card</div>
                  <p className="text-sky-800">
                    Card/Online earnings auto-offset Cash Due. Adjusted:{' '}
                    <strong>{formatPrice(wallet.totalAdjustedFromCard)}</strong>
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-1">
                  <div className="font-extrabold text-amber-950">C) Cash Drop at Office</div>
                  <p className="text-amber-900">
                    Visit Smart Choice Office to hand over cash &amp; clear Due immediately.
                  </p>
                </div>
              </div>
            </div>

            {/* Submitted Receipts */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <div className="text-xs font-black uppercase text-slate-700">
                Submitted Cash Deposit Receipts ({riderReceipts.length})
              </div>
              {riderReceipts.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">
                  No deposit receipts submitted yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {riderReceipts.map((rcp) => (
                    <div
                      key={rcp.id}
                      className="rounded-xl border border-slate-200 p-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {rcp.receiptPhotoUrl && (
                          <img
                            src={rcp.receiptPhotoUrl}
                            alt="Receipt"
                            className="w-11 h-11 rounded-lg object-cover border border-slate-300 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-extrabold text-slate-900">
                            {formatPrice(rcp.amount)} · {rcp.paymentMethod}
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">
                            {rcp.bankAccountLabel || rcp.note} · {rcp.createdAt}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase shrink-0 ${
                          rcp.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rcp.status === 'Rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {rcp.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Full Wallet History */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-black uppercase text-slate-700">
                  Full Wallet Ledger ({riderLedger.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'earning', label: 'Order Earning' },
                      { id: 'bonus', label: 'Bonus' },
                      { id: 'fine', label: 'Fine' },
                      { id: 'cash', label: 'Cash Collected' },
                      { id: 'paid', label: 'Paid to Company' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setLedgerFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                        ledgerFilter === f.id
                          ? 'bg-[#050d25] text-white border-[#050d25]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              {(() => {
                const typeBadgeLabel = (t: DeliveryLedgerEntryType) => {
                  switch (t) {
                    case 'bonus_earned':
                      return { text: 'Bonus', cls: 'bg-amber-100 text-amber-900' };
                    case 'penalty_fine':
                      return { text: 'Fine / Penalty', cls: 'bg-rose-100 text-rose-800' };
                    case 'cash_collected':
                      return { text: 'Cash Collected', cls: 'bg-sky-100 text-sky-900' };
                    case 'bank_deposit_approved':
                    case 'office_cash_drop':
                      return { text: 'Paid to Company', cls: 'bg-emerald-100 text-emerald-800' };
                    case 'card_auto_adjust':
                      return { text: 'Card Auto-Adjust', cls: 'bg-indigo-100 text-indigo-800' };
                    default:
                      return { text: 'Order Earning', cls: 'bg-emerald-100 text-emerald-800' };
                  }
                };
                const filtered = riderLedger.filter((entry) => {
                  if (ledgerFilter === 'all') return true;
                  if (ledgerFilter === 'earning')
                    return (
                      entry.type === 'card_earning' ||
                      entry.type === 'card_auto_adjust' ||
                      (entry.type === 'cash_collected' && entry.riderEarning > 0)
                    );
                  if (ledgerFilter === 'bonus') return entry.type === 'bonus_earned';
                  if (ledgerFilter === 'fine') return entry.type === 'penalty_fine';
                  if (ledgerFilter === 'cash') return entry.type === 'cash_collected';
                  if (ledgerFilter === 'paid')
                    return (
                      entry.type === 'bank_deposit_approved' || entry.type === 'office_cash_drop'
                    );
                  return true;
                });
                if (filtered.length === 0) {
                  return (
                    <div className="text-xs text-slate-500 py-3">
                      No wallet transactions match this filter yet.
                    </div>
                  );
                }
                return (
                  <div className="divide-y divide-slate-100">
                    {filtered.map((entry) => {
                      const badge = typeBadgeLabel(entry.type);
                      return (
                        <div
                          key={entry.id}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${badge.cls}`}
                              >
                                {badge.text}
                              </span>
                              <span className="font-bold text-slate-900">{entry.note}</span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {entry.createdAt}
                              {entry.orderId ? ` · Order #${entry.orderId}` : ''} ·{' '}
                              {entry.paymentMethod}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 font-black">
                            {entry.type === 'penalty_fine' ? (
                              <span className="text-rose-700">
                                -{formatPrice(entry.cashAmount)}
                              </span>
                            ) : (
                              <>
                                {entry.riderEarning > 0 && (
                                  <span className="text-emerald-700">
                                    +{formatPrice(entry.riderEarning)}
                                  </span>
                                )}
                                {entry.companyDueDelta !== 0 && (
                                  <span
                                    className={
                                      entry.companyDueDelta > 0
                                        ? 'text-rose-700'
                                        : 'text-emerald-700'
                                    }
                                  >
                                    Due {entry.companyDueDelta > 0 ? '+' : ''}
                                    {formatPrice(entry.companyDueDelta)}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Duty History Table */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <div className="text-xs font-black uppercase text-slate-700">
                Date-wise Shift &amp; Duty History ({dutyHistory.length})
              </div>
              {dutyHistory.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">
                  Go ONLINE to start recording shift hours, distance &amp; orders.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500">
                        <th className="py-1.5 pr-3">Date</th>
                        <th className="py-1.5 pr-3">Total Hours</th>
                        <th className="py-1.5 pr-3">Total KM</th>
                        <th className="py-1.5">Orders</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dutyHistory.map((d) => (
                        <tr key={d.id}>
                          <td className="py-2 pr-3 font-bold text-slate-900">{d.dateKey}</td>
                          <td className="py-2 pr-3 font-extrabold text-indigo-700">
                            {(Math.round((d.totalDutySeconds / 3600) * 10) / 10).toFixed(1)} hrs
                          </td>
                          <td className="py-2 pr-3 font-bold text-slate-800">{d.totalKm} KM</td>
                          <td className="py-2 font-black text-emerald-700">{d.totalOrders}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================
            PROFILE TAB (Rider Profile, Vehicle, Rating, Documents, Online/Offline Toggle, Safety, Logout)
            ============================================================ */}
        {activeTab === 'profile' && (
          <div className="space-y-4">
            <PartnerIdAccountCard
              account={{
                partnerId: riderId,
                idAccountNumber: riderProfile.idAccountNumber,
                idNumber: riderProfile.idNumber,
                serviceId: 'delivery',
                countryCode: riderCountryObj.code,
                partnerName: riderProfile.name,
                mobile: riderProfile.mobile,
                email: riderProfile.email,
              }}
              walletBalanceLabel={
                balanceVisibility.showPartnerBalance ? formatPrice(availableToWithdraw) : undefined
              }
              pendingDueLabel={
                balanceVisibility.showCompanyBalance
                  ? formatPrice(Math.max(0, Number(wallet.companyDue) || 0))
                  : undefined
              }
              approvalStatusLabel={riderProfile.approvalStatus}
              onNotify={onOrderConfirmed}
            />
            {/* WhatsApp Number Input Box (Auto Order Alerts - Profile Only) */}
            <PartnerWhatsAppAlertCard
              key={auth.currentUser?.uid || riderId}
              partnerId={riderId}
              serviceId="delivery"
              partnerName={riderProfile.name}
              partnerMobile={riderProfile.mobile}
              countryCode={riderCountryCode}
              city={riderProfile.city}
              area={riderProfile.area}
              specialty={riderProfile.vehicleType}
              vehicleType={riderProfile.vehicleType}
              isOnline={riderProfile.isOnline && !isBlocked}
              approvalStatus={
                rider48hSummary.isRestricted || isBlocked
                  ? 'suspended'
                  : riderProfile.approvalStatus === 'pending'
                    ? 'pending'
                    : 'approved'
              }
              variant="light"
              onSaved={(wa) => {
                onOrderConfirmed(`WhatsApp number ${wa} saved for automatic delivery alerts.`);
              }}
            />
            {/* Profile Hero Card + Online/Offline Toggle */}
            <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={riderProfile.photoUrl || deliveryBoyBikeImg}
                    alt={riderProfile.name}
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black text-slate-950 truncate">
                        {riderProfile.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-black">
                        ★ {riderAvgRating.toFixed(1)} ({riderRatingCount})
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      ID: <strong>{riderProfile.idNumber}</strong> · {riderCountryObj.flag}{' '}
                      {riderCountryObj.name} ({riderProfile.city})
                    </div>
                    <div className="text-xs text-slate-600">
                      {riderProfile.mobile || 'No phone'}
                      {riderProfile.email ? ` · ${riderProfile.email}` : ''}
                    </div>
                  </div>
                </div>

                {/* Big Online / Offline Toggle */}
                <button
                  type="button"
                  onClick={() => void handleToggleOnline()}
                  disabled={gpsBusy}
                  className={`px-4 py-2.5 rounded-xl text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-sm ${
                    isBlocked
                      ? 'bg-rose-600 text-white'
                      : riderProfile.isOnline
                        ? 'bg-emerald-500 hover:bg-emerald-600 text-slate-950'
                        : 'bg-slate-800 hover:bg-slate-900 text-white'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      riderProfile.isOnline ? 'bg-slate-950 animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  <span>
                    {isBlocked
                      ? 'BLOCKED'
                      : riderProfile.isOnline
                        ? 'ONLINE · Tap to Go Offline'
                        : 'OFFLINE · Tap to Go Online'}
                  </span>
                </button>
              </div>

              {/* Vehicle & Rating Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                {(() => {
                  const vLower = (riderProfile.vehicleType || '').toLowerCase();
                  const vIcon =
                    vLower.includes('car')
                      ? 'directions_car'
                      : vLower.includes('bicycle') || vLower.includes('cycle')
                        ? 'pedal_bike'
                        : vLower.includes('e-bike') || vLower.includes('ebike')
                          ? 'electric_bike'
                          : vLower.includes('scooter')
                            ? 'electric_moped'
                            : 'two_wheeler';
                  const isCycleOrElectric =
                    vLower.includes('bicycle') ||
                    vLower.includes('cycle') ||
                    vLower.includes('e-bike') ||
                    vLower.includes('ebike') ||
                    vLower.includes('scooter');
                  return (
                    <>
                      <div className="rounded-xl bg-sky-50 border border-sky-200 p-3">
                        <div className="text-[10px] font-bold uppercase text-sky-700">
                          Registered Vehicle
                        </div>
                        <div className="font-black text-slate-950 mt-0.5 flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[17px] text-sky-700">
                            {vIcon}
                          </span>
                          <span>{riderProfile.vehicleType || 'Bike'}</span>
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-[10px] font-bold uppercase text-slate-500">
                          Plate Number
                        </div>
                        <div className="font-black text-slate-900 mt-0.5">
                          {riderProfile.plateNumber
                            ? riderProfile.plateNumber
                            : isCycleOrElectric
                              ? `Not Required (${riderProfile.vehicleType})`
                              : 'Not Set'}
                        </div>
                      </div>
                    </>
                  );
                })()}
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-amber-800">Rating</div>
                  <div className="font-black text-amber-950 mt-0.5">
                    ★ {riderAvgRating.toFixed(1)} / 5.0
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-emerald-800">Account</div>
                  <div className="font-black text-emerald-900 uppercase mt-0.5">
                    {riderProfile.approvalStatus}
                  </div>
                </div>
              </div>
            </section>

            {/* Order Notification Ringtone Settings */}
            <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div>
                  <div className="text-xs font-black uppercase text-slate-900 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-[#FF6B35]">
                      notifications_active
                    </span>
                    <span>Order Notification Ringtone</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Naye order aane par bajne wali ringtone choose aur test karein
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playSelectedDeliveryRingtone({
                      bypassDebounce: true,
                      riderId,
                      ringtoneOverride: selectedRingtone,
                    });
                    onOrderConfirmed(
                      `Playing ringtone: ${
                        DELIVERY_RINGTONE_OPTIONS.find((r) => r.id === selectedRingtone)?.label ||
                        selectedRingtone
                      }`
                    );
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#FF6B35] hover:bg-orange-600 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                >
                  <span className="material-symbols-outlined text-[15px]">volume_up</span>
                  <span>Test Sound</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {DELIVERY_RINGTONE_OPTIONS.map((opt) => {
                  const active = selectedRingtone === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSelectedRingtone(opt.id);
                        setSelectedDeliveryRingtone(opt.id, riderId);
                        playSelectedDeliveryRingtone({
                          bypassDebounce: true,
                          riderId,
                          ringtoneOverride: opt.id,
                        });
                        onOrderConfirmed(`Notification ringtone set to "${opt.label}"`);
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-300/60 text-slate-950 shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-black text-xs truncate">{opt.label}</div>
                        <div className="text-[11px] text-slate-600 truncate">{opt.description}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white border border-slate-300 text-slate-600'
                        }`}
                      >
                        {active ? 'Active ✓' : 'Select'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Documents Status Card */}
            <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2.5">
              <div className="text-xs font-black uppercase text-slate-800 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-[#FF6B35]">
                  badge
                </span>
                <span>Rider Verification Documents</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  {
                    label: 'National ID / ID',
                    value: riderProfile.idNumber || 'Verified on Profile',
                    ok: Boolean(riderProfile.idNumber),
                  },
                  {
                    label: 'Driving License & Vehicle Permit',
                    value:
                      deliveryAccount?.registrationProfile?.deliveryDetails?.drivingLicenseNumber ||
                      deliveryAccount?.registrationProfile?.deliveryDetails?.plateNumber ||
                      riderProfile.plateNumber ||
                      'On File',
                    ok: true,
                  },
                  {
                    label: 'Vehicle Insurance / Registration',
                    value: (() => {
                      const docCount = [
                        deliveryAccount?.registrationProfile?.idFrontPhoto,
                        deliveryAccount?.registrationProfile?.idBackPhoto,
                        deliveryAccount?.registrationProfile?.deliveryDetails
                          ?.drivingLicenseFrontPhoto,
                        deliveryAccount?.registrationProfile?.deliveryDetails?.bikePapersPhoto,
                      ].filter(Boolean).length;
                      return docCount > 0
                        ? `${docCount} Document(s) Uploaded`
                        : 'Approved Partner KYC';
                    })(),
                    ok: true,
                  },
                  {
                    label: 'Admin Approval Status',
                    value:
                      riderProfile.approvalStatus === 'approved'
                        ? 'Approved & Active'
                        : riderProfile.approvalStatus.toUpperCase(),
                    ok: riderProfile.approvalStatus === 'approved',
                  },
                ].map((doc) => (
                  <div
                    key={doc.label}
                    className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{doc.label}</div>
                      <div className="text-[11px] text-slate-600">{doc.value}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        doc.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {doc.ok ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Bank Account Details (Yes / No) Card */}
            <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div>
                  <div className="text-xs font-black uppercase text-slate-900 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-emerald-600">
                      account_balance
                    </span>
                    <span>Bank Account Details (Yes / No)</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Agar aapke paas bank account hai to Yes select karke details save karein, warna No select karein.
                  </div>
                </div>
                {profileHasBank === true ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                    Bank Saved
                  </span>
                ) : profileHasBank === false ? (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black uppercase">
                    No Bank · Cash / Wallet
                  </span>
                ) : null}
              </div>

              {showBankYesNoControl ? (
                <PartnerBankYesNoSection
                  hasBankAccount={profileHasBank}
                  onChangeHasBankAccount={(val) => {
                    setProfileHasBank(val);
                    setBankSaveStatus(null);
                    if (!val) {
                      setProfileBankName('');
                      setProfileIban('');
                      setProfileBranch('');
                    }
                  }}
                  bankName={profileBankName}
                  onChangeBankName={setProfileBankName}
                  accountHolderName={profileAccountHolder}
                  onChangeAccountHolderName={setProfileAccountHolder}
                  accountNumberOrIban={profileIban}
                  onChangeAccountNumberOrIban={setProfileIban}
                  branchName={profileBranch}
                  onChangeBranchName={setProfileBranch}
                  countryCode={riderCountryCode}
                  theme="light"
                  compact
                />
              ) : null}

              {bankSaveStatus && (
                <div className="rounded-lg bg-slate-100 border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-800">
                  {bankSaveStatus}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (profileHasBank === null) {
                      setBankSaveStatus('Please choose Yes or No for Bank Account first.');
                      return;
                    }
                    if (
                      profileHasBank === true &&
                      (!profileBankName.trim() || !profileAccountHolder.trim() || !profileIban.trim())
                    ) {
                      setBankSaveStatus(
                        'Please fill Bank Name, Account Holder Name, and Account / IBAN.'
                      );
                      return;
                    }
                    const nextBankDetails: NonNullable<PartnerRegistrationProfile['bankDetails']> =
                      profileHasBank === true
                        ? {
                            bankName: profileBankName.trim(),
                            accountHolderName: profileAccountHolder.trim(),
                            accountNumber: profileIban.trim(),
                            iban: profileIban.trim(),
                            ...(profileBranch.trim() ? { branchName: profileBranch.trim() } : {}),
                          }
                        : {
                            bankName: '',
                            accountHolderName: '',
                            accountNumber: '',
                            iban: '',
                            branchName: '',
                          };

                    if (deliveryAccount) {
                      const nextProfilePatch: Partial<PartnerRegistrationProfile> = {
                        hasBankAccount: profileHasBank,
                        defaultPayoutMethod: profileHasBank ? 'bank' : 'wallet',
                        bankDetails: nextBankDetails,
                      };
                      updatePartnerAccountFromAdmin(deliveryAccount.id, {
                        registrationProfilePatch: nextProfilePatch,
                      });
                      const updatedAcc = findPartnerAccountById(deliveryAccount.id);
                      void syncPartnerAccountToServer({
                        id: deliveryAccount.id,
                        serviceId: deliveryAccount.serviceId,
                        name: deliveryAccount.name,
                        phone: deliveryAccount.mobile,
                        email: deliveryAccount.email,
                        countryCode: deliveryAccount.countryCode,
                        registrationProfile: updatedAcc?.registrationProfile,
                      });
                    }
                    const okMsg =
                      profileHasBank === true
                        ? 'Bank account details saved for your Delivery Boy account.'
                        : 'Saved: No Bank Account (Cash / Wallet payout mode).';
                    setBankSaveStatus(okMsg);
                    onOrderConfirmed(okMsg);
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  Save Bank Details
                </button>
              </div>
            </section>

            {/* Mobile Payment Account Details */}
            <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div>
                  <div className="text-xs font-black uppercase text-slate-900 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-indigo-600">
                      smartphone
                    </span>
                    <span>Mobile Payment Account Details</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {bankingCfg.mobileAccounts
                      .map((m) => (typeof m === 'string' ? m : m?.name || ''))
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                {profileMobilePayNumber.trim() && (
                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-black uppercase">
                    Saved
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Mobile Payment Wallet / App
                  </label>
                  <select
                    value={profileMobilePayProvider}
                    onChange={(e) => setProfileMobilePayProvider(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900 bg-white"
                  >
                    {Array.from(
                      new Set([
                        ...bankingCfg.mobileAccounts.map((m) => m.name),
                        profileMobilePayProvider,
                        'Apple Pay',
                      ])
                    )
                      .filter(Boolean)
                      .map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Mobile Payment Number / ID
                  </label>
                  <input
                    type="text"
                    value={profileMobilePayNumber}
                    onChange={(e) => setProfileMobilePayNumber(e.target.value)}
                    placeholder="e.g. 03001234567 / +971..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
              </div>

              {mobilePaySaveStatus && (
                <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-1.5 text-xs font-bold text-indigo-900">
                  {mobilePaySaveStatus}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (!profileMobilePayNumber.trim()) {
                      setMobilePaySaveStatus('Please enter your Mobile Payment Number.');
                      return;
                    }
                    if (deliveryAccount) {
                      updatePartnerAccountFromAdmin(deliveryAccount.id, {
                        registrationProfilePatch: {
                          mobilePaymentMethod: profileMobilePayProvider.trim(),
                          mobilePaymentNumber: profileMobilePayNumber.trim(),
                        },
                      });
                      const updatedAcc = findPartnerAccountById(deliveryAccount.id);
                      void syncPartnerAccountToServer({
                        id: deliveryAccount.id,
                        serviceId: deliveryAccount.serviceId,
                        name: deliveryAccount.name,
                        phone: deliveryAccount.mobile,
                        email: deliveryAccount.email,
                        countryCode: deliveryAccount.countryCode,
                        registrationProfile: updatedAcc?.registrationProfile,
                      });
                    }
                    const msg = `Mobile Payment (${profileMobilePayProvider}: ${profileMobilePayNumber.trim()}) saved!`;
                    setMobilePaySaveStatus(msg);
                    onOrderConfirmed(msg);
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  Save Mobile Payment
                </button>
              </div>
            </section>

            {/* WITHDRAW EARNINGS SECTION (BANK + MOBILE PAYMENT) */}
            <section className="rounded-2xl bg-gradient-to-br from-[#0b1636] to-[#162755] text-white border border-indigo-500/40 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {balanceVisibility.showPartnerBalance && (
                  <div className="text-xl sm:text-2xl font-black tabular-nums">
                    Your Balance: {formatPrice(availableToWithdraw)}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openWithdrawModal('Bank')}
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow"
                  >
                    <span className="material-symbols-outlined text-[17px]">
                      account_balance_wallet
                    </span>
                    <span>Withdraw (Bank)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openWithdrawModal('Mobile Payment')}
                    className="px-4 py-2.5 rounded-xl bg-[#FF6B35] hover:bg-orange-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow"
                  >
                    <span className="material-symbols-outlined text-[17px]">smartphone</span>
                    <span>Withdraw (Mobile Payment)</span>
                  </button>
                </div>
              </div>

              {riderWithdrawals.length > 0 && (
                <div className="rounded-xl bg-white/10 border border-white/15 p-3 space-y-1.5 text-xs">
                  <div className="text-[10px] font-black uppercase tracking-wide text-amber-300">
                    Recent Withdrawal Requests ({riderWithdrawals.length})
                  </div>
                  {riderWithdrawals.slice(0, 5).map((w) => (
                    <div
                      key={w.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-white/10 last:border-b-0"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold">#{w.id}</span> ·{' '}
                        <span className="font-bold">{w.destinationType}</span> ({w.providerName}:{' '}
                        <span className="font-mono">{w.accountDetail}</span>)
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-black text-emerald-300 tabular-nums">
                          {formatPrice(w.amount)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            w.status === 'Paid to Bank'
                              ? 'bg-emerald-500 text-slate-950'
                              : w.status === 'Partially Paid'
                                ? 'bg-sky-400 text-slate-950'
                                : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {w.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* COMPANY ACCOUNTS SHOWCASE (BANK + MOBILE PAYMENT) */}
            <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div>
                  <div className="text-xs font-black uppercase text-slate-900 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-amber-600">
                      corporate_fare
                    </span>
                    <span>
                      Company Accounts ({riderCountryObj.flag} {riderCountryObj.name})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Official Smart Choice Company Bank &amp; Mobile Payment accounts for cash deposits
                  </div>
                </div>
                {wallet.companyDue > 0 && (
                  <button
                    type="button"
                    onClick={() => setPayModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
                  >
                    Pay Due ({formatPrice(wallet.companyDue)})
                  </button>
                )}
              </div>

              {localCompanyBanks.length > 0 && (
                <div className="space-y-2 text-xs">
                  <div className="text-[10px] font-black uppercase text-slate-500">
                    Company Country Bank &amp; Payment Accounts
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {localCompanyBanks.map((acc) => {
                      const acctVal = acc.iban || acc.accountNumber || acc.mobilePayNumber || '';
                      return (
                        <div
                          key={acc.id}
                          className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-slate-950">
                              Bank Name: {acc.bankName || acc.mobilePayProvider || acc.mobileName || 'Company Account'}
                            </span>
                            {acctVal && (
                              <button
                                type="button"
                                onClick={() => copyCompanyDetail(acc.bankName || 'Account', acctVal)}
                                className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Copy
                              </button>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Account Title: <strong>{acc.accountTitle || 'Smart Choice Services'}</strong>
                          </div>
                          <div className="font-mono text-[11px] font-bold text-slate-900 break-all">
                            <span className="font-sans font-semibold text-slate-600">
                              Account Number / IBAN:{' '}
                            </span>
                            {acc.iban || acc.accountNumber}
                          </div>
                          {acc.accountNumber && acc.iban && acc.accountNumber !== acc.iban && (
                            <div className="font-mono text-[10px] text-slate-700">
                              Account Number: {acc.accountNumber}
                            </div>
                          )}
                          {acc.mobilePayNumber && (
                            <div className="font-mono text-[11px] font-bold text-indigo-700">
                              {acc.mobilePayProvider || acc.mobileName || 'Mobile Pay'}: {acc.mobilePayNumber}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(globalBankAccs.length > 0 || globalMobileAccs.length > 0) && (
                <div className="space-y-2 text-xs">
                  <div className="text-[10px] font-black uppercase text-slate-500">
                    Global Company Bank &amp; Mobile Accounts
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {globalBankAccs.map((gb) => (
                      <div key={gb.id} className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-emerald-950">
                            Bank Name: {gb.bankName || 'Global Company Bank'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              copyCompanyDetail(
                                gb.bankName || 'Global Bank',
                                gb.iban || gb.accountNumber
                              )
                            }
                            className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Copy
                          </button>
                        </div>
                        <div className="text-[11px] text-emerald-900">
                          Account Title: <strong>{gb.accountTitle}</strong>
                        </div>
                        <div className="font-mono text-[11px] font-bold text-emerald-950 break-all">
                          <span className="font-sans font-semibold text-emerald-900">
                            Account Number / IBAN:{' '}
                          </span>
                          {gb.iban || gb.accountNumber}
                        </div>
                        {gb.swiftCode && (
                          <div className="font-mono text-[10px] text-emerald-800">
                            SWIFT: {gb.swiftCode}
                          </div>
                        )}
                      </div>
                    ))}
                    {globalMobileAccs.map((gm) => {
                      const mobPayNo =
                        gm.paymentNumber ||
                        gm.mobilePayNumber ||
                        gm.contactNumber ||
                        gm.accountNumber;
                      return (
                        <div key={gm.id} className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-indigo-950">
                              Bank / Mobile Name:{' '}
                              {gm.mobileName ||
                                gm.mobilePayProvider ||
                                gm.bankName ||
                                'Global Mobile Payment'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                copyCompanyDetail(
                                  gm.mobileName ||
                                    gm.mobilePayProvider ||
                                    'Global Mobile',
                                  mobPayNo
                                )
                              }
                              className="px-2 py-0.5 rounded bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Copy
                            </button>
                          </div>
                          <div className="text-[11px] text-indigo-900">
                            Account Title: <strong>{gm.accountTitle}</strong>
                          </div>
                          <div className="font-mono text-[11px] font-bold text-indigo-950 break-all">
                            <span className="font-sans font-semibold text-indigo-900">
                              Account Number / IBAN:{' '}
                            </span>
                            {mobPayNo}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {localCompanyBanks.length === 0 && globalBankAccs.length === 0 && globalMobileAccs.length === 0 && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs font-semibold text-slate-600">
                  No Company Bank Accounts are currently visible (turned OFF in Admin).
                </div>
              )}
            </section>

            {/* Safety, SOS & Accident Reports Section */}
            <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-black text-slate-950">
                    Safety, SOS ({riderSosList.length}) &amp; Accident Reports ({riderAccidents.length})
                  </div>
                  <div className="text-xs text-slate-600">
                    Emergency assistance and insurance claim submissions
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAccidentModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-black cursor-pointer"
                  >
                    + Report Accident
                  </button>
                  <button
                    type="button"
                    onClick={() => setSosModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
                  >
                    SOS Emergency
                  </button>
                </div>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined text-[18px] text-rose-600 shrink-0">
                    phone_in_talk
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wide text-rose-700">
                      Emergency Contact Number (View Only)
                    </div>
                    <div className="text-sm font-black text-rose-950 tabular-nums truncate">
                      {deliveryStore.settings.emergencyPhone || DEFAULT_DELIVERY_SETTINGS.emergencyPhone}
                    </div>
                  </div>
                </div>
                <a
                  href={buildEmergencyTelHref(deliveryStore.settings.emergencyPhone)}
                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-1.5 shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]">call</span>
                  <span>Call Now</span>
                </a>
              </div>
              {riderAccidents.length > 0 && (
                <div className="space-y-2">
                  {riderAccidents.slice(0, 5).map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-xl border border-slate-200 p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-black text-slate-950">
                          #{rep.id} · {rep.createdAt}
                        </div>
                        <div className="text-slate-600 truncate">{rep.description}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black uppercase shrink-0">
                        {rep.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Partner Referral QR & Scanner */}
            <ReferralQrScannerPanel
              accountId={riderProfile.id}
              accountRole="partner"
              accountName={riderProfile.name}
              rewardAmountLabel={formatPrice(partnerReferralAmount)}
              onScannedResult={(parsed) => {
                onOrderConfirmed(`Referral QR scanned: ${parsed.code}`);
              }}
              onNotify={onOrderConfirmed}
            />

            {/* Logout Button */}
            <section className="pt-1">
              <button
                type="button"
                onClick={() => (onLogout ? onLogout() : onBack())}
                className="w-full py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-black shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                <span>Logout Rider Account</span>
              </button>
            </section>
          </div>
        )}
      </main>

      {/* ALWAYS-VISIBLE BOTTOM NAVIGATION BAR (5 TABS — ORANGE ACTIVE) */}
      <nav
        aria-label="Rider Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#1C2541]/95 backdrop-blur-xl border-t border-white/10 shadow-[0_-8px_28px_rgba(11,19,43,0.45)] pb-safe"
      >
        <div className="max-w-4xl mx-auto px-1 sm:px-4 h-16 grid grid-cols-5 items-center">
          {(
            [
              { id: 'home', label: 'Home', icon: 'home' },
              { id: 'orders', label: 'Orders', icon: 'two_wheeler' },
              { id: 'chat', label: 'Chat', icon: 'chat' },
              { id: 'wallet', label: 'Wallet', icon: 'account_balance_wallet' },
              { id: 'profile', label: 'Profile', icon: 'person' },
            ] as const
          ).map((item) => {
            const isActive = activeTab === item.id;
            const newCount = openWaitingOrders.length;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative h-full min-w-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer select-none ${
                  isActive
                    ? 'text-[#FF6B35] font-bold'
                    : 'text-[#94A3B8] hover:text-white font-medium'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <span
                    className="material-symbols-outlined text-[22px] leading-none"
                    style={{
                      fontVariationSettings: isActive
                        ? "'FILL' 1, 'wght' 600"
                        : "'FILL' 0, 'wght' 400",
                    }}
                  >
                    {item.icon}
                  </span>
                  {item.id === 'orders' && newCount > 0 && (
                    <span className="absolute -top-1.5 -right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center leading-none tabular-nums shadow border border-white">
                      {newCount > 99 ? '99+' : newCount}
                    </span>
                  )}
                  {item.id === 'chat' && riderUnreadChatCount > 0 && (
                    <span className="absolute -top-1.5 -right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center leading-none tabular-nums shadow border border-white">
                      {riderUnreadChatCount > 99 ? '99+' : riderUnreadChatCount}
                    </span>
                  )}
                </div>
                <span
                  className="text-[10px] sm:text-[11px] leading-tight whitespace-nowrap tracking-tight"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  {item.label}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[#FF6B35] shadow-[0_0_8px_#FF6B35]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* NON-BLOCKING INCOMING NEW ORDER POPUP — UNLOCKED SCREEN & FULL CLICKABLE ACCEPT/REJECT */}
      {incomingOfferOrder && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="New Delivery Order Offer"
          className="fixed inset-x-0 top-14 bottom-16 z-[110] pointer-events-none flex items-center justify-center p-2.5 sm:p-4"
        >
          <div className="pointer-events-auto w-full max-w-md max-h-full flex flex-col rounded-3xl bg-white border-4 border-[#FF6B35] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
            {/* Header + 30s Countdown */}
            <div className="shrink-0 bg-gradient-to-r from-[#FF6B35] via-orange-600 to-rose-600 text-white px-4 py-3 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">notifications_active</span>
                </span>
                <div className="min-w-0">
                  <div className="text-base sm:text-lg font-black tracking-tight leading-none truncate">
                    NEW ORDER!
                  </div>
                  <div className="text-[11px] font-bold text-orange-100 mt-1 truncate">
                    Orders ({openWaitingOrders.length}) · {incomingOfferOrder.sourceServiceId.toUpperCase()}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="px-3 py-1.5 rounded-2xl bg-slate-950/90 text-white text-center border border-white/20">
                  <div className="text-base sm:text-lg font-black tabular-nums leading-none">
                    {offerCountdown}s
                  </div>
                  <div className="text-[9px] font-bold uppercase text-amber-300">Timer</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const key = `${incomingOfferOrder.id}:${incomingOfferOrder.offeredRiderId || ''}:${incomingOfferOrder.offerExpiresAtIso || ''}`;
                    setDismissedPopupOfferKeys((prev) =>
                      prev.includes(key) ? prev : [...prev, key]
                    );
                    setActiveTab('orders');
                    setOrderSubTab('new');
                    onOrderConfirmed(`Order #${incomingOfferOrder.id} kept in New Orders list.`);
                  }}
                  title="Keep in New Orders list"
                  aria-label="Minimize popup and keep order in list"
                  className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </div>

            {/* 30s Progress Bar */}
            <div className="shrink-0 w-full h-2 bg-slate-200">
              <div
                className="h-full bg-emerald-500 transition-all duration-1000"
                style={{ width: `${Math.min(100, Math.max(0, Math.round((offerCountdown / 30) * 100)))}%` }}
              />
            </div>

            {/* Scrollable Order Highlight Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-center">
                <div className="text-base sm:text-lg font-black text-slate-950 break-words">
                  {incomingOfferOrder.storeName}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm font-black">
                  <span className="px-3 py-1 rounded-xl bg-amber-100 text-amber-950">
                    {formatPrice(incomingOfferOrder.orderTotal)}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-sky-100 text-sky-900">
                    {incomingOfferOrder.distanceKm} KM Away
                  </span>
                </div>
                <div className="text-xs font-extrabold text-emerald-700">
                  Your Earning: +
                  {formatPrice(
                    calculateRiderDeliveryEarning(
                      incomingOfferOrder.deliveryCharge,
                      deliveryStore.settings
                    )
                  )}{' '}
                  · {incomingOfferOrder.paymentMethod}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
                <div className="flex items-start gap-2">
                  <span className="font-black text-sky-700 shrink-0">PICKUP:</span>
                  <span className="font-bold text-slate-900 break-words">
                    {incomingOfferOrder.storeName} ({incomingOfferOrder.storeAddress})
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-black text-emerald-700 shrink-0">DROPOFF:</span>
                  <span className="font-bold text-slate-900 break-words">
                    {incomingOfferOrder.customerName} — {incomingOfferOrder.customerAddress}
                  </span>
                </div>
              </div>
            </div>

            {/* Pinned Always-Visible, Full, Clickable ACCEPT & REJECT Buttons */}
            <div className="shrink-0 p-3.5 sm:p-4 bg-white border-t border-slate-200 relative z-20">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const key = `${incomingOfferOrder.id}:${incomingOfferOrder.offeredRiderId || ''}:${incomingOfferOrder.offerExpiresAtIso || ''}`;
                    silenceDeliveryOfferRing([key, incomingOfferOrder.id]);
                    setDismissedPopupOfferKeys((prev) =>
                      prev.includes(key) ? prev : [...prev, key]
                    );
                    const res = respondToDeliveryOffer(incomingOfferOrder.id, riderId, 'reject');
                    onOrderConfirmed(
                      res.reassignedTo
                        ? `Rejected #${incomingOfferOrder.id}. Sent to ${res.reassignedTo}.`
                        : `Rejected #${incomingOfferOrder.id}. Forwarded to Admin Pending Orders.`
                    );
                  }}
                  className="w-full min-h-[54px] px-4 py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white text-sm sm:text-base font-black shadow-md cursor-pointer touch-manipulation flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                  <span>REJECT</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const key = `${incomingOfferOrder.id}:${incomingOfferOrder.offeredRiderId || ''}:${incomingOfferOrder.offerExpiresAtIso || ''}`;
                    silenceDeliveryOfferRing([key, incomingOfferOrder.id]);
                    setDismissedPopupOfferKeys((prev) =>
                      prev.includes(key) ? prev : [...prev, key]
                    );
                    if (isBlocked || rider48hSummary.isRestricted) {
                      onOrderConfirmed(
                        rider48hSummary.restrictReason ||
                          'Account Disabled / Blocked due to unpaid company dues. Pay company payment first to accept orders.'
                      );
                      setPayModalOpen(true);
                      return;
                    }
                    const res = respondToDeliveryOffer(incomingOfferOrder.id, riderId, 'accept');
                    if (!res.ok) {
                      onOrderConfirmed(res.error || 'Could not accept order.');
                    } else {
                      setActiveTab('orders');
                      setOrderSubTab('active');
                      onOrderConfirmed(
                        `Order #${incomingOfferOrder.id} Accepted! Customer notified: Rider is on the way.`
                      );
                    }
                  }}
                  className="w-full min-h-[54px] px-4 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-sm sm:text-base font-black shadow-md cursor-pointer touch-manipulation flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[20px]">check_circle</span>
                  <span>ACCEPT</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SOS EMERGENCY MODAL */}
      {sosModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border-2 border-rose-500 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-black">
                <span className="material-symbols-outlined text-[20px]">emergency</span>
                <span>EMERGENCY SOS ALERT</span>
              </div>
              <button
                type="button"
                onClick={() => setSosModalOpen(false)}
                className="text-white/90 hover:text-white cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleTriggerSos} className="p-4 space-y-3 text-xs">
              <p className="text-slate-700 font-semibold">
                Your Live GPS Location, Name, ID &amp; Mobile will immediately alert Admin with sound
                and place an emergency call to{' '}
                <strong className="text-rose-700 tabular-nums">
                  {deliveryStore.settings.emergencyPhone || DEFAULT_DELIVERY_SETTINGS.emergencyPhone}
                </strong>
                .
              </p>

              <div>
                <label className="block font-black text-slate-900 mb-1.5">
                  Select Emergency Reason *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      'Accident',
                      'Robbery',
                      'Bike Breakdown',
                      'Medical',
                      'Other',
                    ] as DeliverySosReason[]
                  ).map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setSosReason(reason)}
                      className={`py-2 px-3 rounded-xl border text-xs font-extrabold cursor-pointer text-left ${
                        sosReason === reason
                          ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                          : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-rose-50'
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Quick Note (Optional)
                </label>
                <input
                  type="text"
                  value={sosNote}
                  onChange={(e) => setSosNote(e.target.value)}
                  placeholder="Any quick landmark or help needed..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href={buildEmergencyTelHref(deliveryStore.settings.emergencyPhone)}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white font-extrabold inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">call</span>
                  <span>Call Admin</span>
                </a>
                <button
                  type="submit"
                  disabled={sosBusy}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer disabled:opacity-60"
                >
                  {sosBusy ? 'SENDING SOS...' : 'SEND SOS + CALL ADMIN NOW'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ACCIDENT / INSURANCE REPORT MODAL (UP TO 4 PHOTOS + AUTO GPS) */}
      {accidentModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-4 py-3 bg-[#050d25] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-sm font-black">
                <span className="material-symbols-outlined text-amber-400 text-[20px]">
                  personal_injury
                </span>
                <span>Report Accident / Insurance Claim</span>
              </div>
              <button
                type="button"
                onClick={() => setAccidentModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleSubmitAccident} className="p-4 space-y-3 text-xs overflow-y-auto">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Auto Location (GPS Captured)
                </label>
                <input
                  type="text"
                  value={accidentLocationText}
                  onChange={(e) => setAccidentLocationText(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 bg-slate-50 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Accident Description *
                </label>
                <textarea
                  rows={3}
                  value={accidentDescription}
                  onChange={(e) => setAccidentDescription(e.target.value)}
                  placeholder="Explain what happened, bike damage, injury or third party details..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">
                    Accident Photos (Up to 4 Photos: {accidentPhotos.length}/4)
                  </label>
                </div>
                <input
                  ref={accidentPhotoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleAccidentPhotoSelect}
                />
                {accidentPhotos.length < 4 && (
                  <button
                    type="button"
                    onClick={() => accidentPhotoInputRef.current?.click()}
                    className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-slate-300 hover:border-amber-500 bg-slate-50 font-bold text-slate-700 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">add_a_photo</span>
                    <span>Upload Accident Photos ({4 - accidentPhotos.length} remaining)</span>
                  </button>
                )}
                {accidentPhotos.length > 0 && (
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {accidentPhotos.map((ph, idx) => (
                      <div key={`acc-up-${idx}`} className="relative group">
                        <img
                          src={ph}
                          alt={`Upload ${idx + 1}`}
                          className="h-16 w-full object-cover rounded-lg border border-slate-300"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAccidentPhotos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center cursor-pointer shadow"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {accidentError && (
                <div className="rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-rose-700 font-bold">
                  {accidentError}
                </div>
              )}

              <button
                type="submit"
                disabled={accidentBusy}
                className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black cursor-pointer disabled:opacity-60"
              >
                {accidentBusy ? 'Submitting Report...' : 'Submit Accident Report to Admin'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* PAY TO COMPANY MODAL */}
      {payModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 bg-[#050d25] text-white flex items-center justify-between">
              <div className="text-sm font-black">Pay to Company (Cash Settlement)</div>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleSubmitDeposit} className="p-4 space-y-3 text-xs">
              {/* Company Bank Details */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                <div className="text-[11px] font-black uppercase text-slate-700">
                  Company Bank Account Details ({riderCountryObj.name})
                </div>
                {companyBanks.length === 0 ? (
                  <div className="text-slate-600">
                    Smart Choice Corporate Account · Upload slip after deposit.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {companyBanks.map((bank) => (
                      <label
                        key={bank.id}
                        className={`flex items-start gap-2 rounded-lg border p-2 cursor-pointer ${
                          selectedBankId === bank.id
                            ? 'bg-amber-50 border-amber-400'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <input
                          type="radio"
                          name="companyBank"
                          checked={selectedBankId === bank.id}
                          onChange={() => setSelectedBankId(bank.id)}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="font-extrabold text-slate-900">{bank.bankName}</div>
                          <div className="text-slate-700">
                            Holder: {bank.accountTitle || 'Smart Choice LLC'}
                          </div>
                          <div className="font-mono font-bold text-slate-950">
                            Acc: {bank.accountNumber}
                            {bank.iban ? ` · IBAN: ${bank.iban}` : ''}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    placeholder="Enter amount"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={depositMethod}
                    onChange={(e) =>
                      setDepositMethod(e.target.value as 'Bank Transfer' | 'Cash Deposit')
                    }
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-bold text-slate-900"
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash Deposit">Cash Deposit</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Upload Transfer Receipt Photo *
                </label>
                <input
                  ref={receiptInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleReceiptFileChange}
                />
                <button
                  type="button"
                  onClick={() => receiptInputRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-slate-300 hover:border-amber-500 bg-slate-50 font-bold text-slate-700 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">upload_file</span>
                  <span>
                    {receiptPhotoUrl ? 'Change Receipt Photo ✓' : 'Select Receipt Photo'}
                  </span>
                </button>
                {receiptPhotoUrl && (
                  <img
                    src={receiptPhotoUrl}
                    alt="Transfer Receipt Preview"
                    className="mt-2 h-28 w-full object-cover rounded-xl border border-slate-200"
                  />
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Note (Optional)</label>
                <input
                  type="text"
                  value={depositNote}
                  onChange={(e) => setDepositNote(e.target.value)}
                  placeholder="Reference # or bank branch"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>

              {depositError && (
                <div className="rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-rose-700 font-bold">
                  {depositError}
                </div>
              )}

              <button
                type="submit"
                disabled={depositBusy}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer disabled:opacity-60"
              >
                {depositBusy ? 'Submitting...' : 'Submit Deposit Receipt'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* RIDER WITHDRAW MODAL (BANK & MOBILE PAYMENT) */}
      {withdrawModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 bg-[#050d25] text-white flex items-center justify-between">
              <div className="text-sm font-black flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-emerald-400">
                  account_balance_wallet
                </span>
                <span>Withdraw Earnings</span>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleSubmitRiderWithdraw} className="p-4 space-y-3 text-xs">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-center justify-between">
                <span className="font-bold text-emerald-900">Available to Withdraw</span>
                <span className="text-base font-black text-emerald-800 tabular-nums">
                  {formatPrice(availableToWithdraw)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['Bank', 'Mobile Payment'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setWithdrawMethod(m);
                      if (m === 'Bank') {
                        setWithdrawProvider(profileBankName || bankingCfg.defaultBank);
                        setWithdrawAccountDetail(profileIban || '');
                      } else {
                        setWithdrawProvider(
                          profileMobilePayProvider || bankingCfg.defaultMobileAccount
                        );
                        setWithdrawAccountDetail(
                          profileMobilePayNumber || riderProfile.mobile || ''
                        );
                      }
                    }}
                    className={`py-2.5 rounded-xl border font-black cursor-pointer flex items-center justify-center gap-1.5 ${
                      withdrawMethod === m
                        ? 'bg-[#050d25] border-[#050d25] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-700'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {m === 'Bank' ? 'account_balance' : 'smartphone'}
                    </span>
                    <span>{m}</span>
                  </button>
                ))}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {withdrawMethod === 'Bank' ? 'Bank Name' : 'Mobile Payment Wallet / App'}
                </label>
                <input
                  type="text"
                  value={withdrawProvider}
                  onChange={(e) => setWithdrawProvider(e.target.value)}
                  placeholder={
                    withdrawMethod === 'Bank'
                      ? bankingCfg.defaultBank
                      : bankingCfg.defaultMobileAccount
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {withdrawMethod === 'Bank'
                    ? 'Account Number / IBAN'
                    : 'Mobile Payment Account / Number'}
                </label>
                <input
                  type="text"
                  value={withdrawAccountDetail}
                  onChange={(e) => setWithdrawAccountDetail(e.target.value)}
                  placeholder={
                    withdrawMethod === 'Bank'
                      ? bankingCfg.defaultAccountPlaceholder
                      : bankingCfg.defaultMobilePlaceholder || 'Enter mobile payment number'
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Withdraw Amount ({riderCountryObj.currency})
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder="Enter amount"
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 font-black text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setWithdrawAmount(String(availableToWithdraw))}
                    className="px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black cursor-pointer"
                  >
                    Max
                  </button>
                </div>
              </div>

              {withdrawError && (
                <div className="rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-rose-700 font-bold">
                  {withdrawError}
                </div>
              )}

              <button
                type="submit"
                disabled={withdrawBusy}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer disabled:opacity-60"
              >
                {withdrawBusy ? 'Submitting...' : `Submit ${withdrawMethod} Withdraw Request`}
              </button>
            </form>
          </div>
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
