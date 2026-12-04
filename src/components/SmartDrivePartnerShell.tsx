import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSmartDrive } from '../context/SmartDriveContext';
import { DEFAULT_COUNTRY, findCountryByCode } from '../data/countriesData';
import { getCitiesForCountry } from '../data/countryCityAreasData';
import type { OrderRecord } from '../types';
import {
  clearAuthSession,
  getPartnerAccounts,
  getPartnerApprovalSnapshot,
  updatePartnerPaymentSettings,
  updatePartnerShopProfile,
} from '../utils/authStorage';
import { syncPartnerAccountToServer } from '../utils/realtimeOrderSync';
import {
  extractPartnerVehicleType,
  isSameCountry,
  vehiclesStrictlyMatch,
} from '../utils/countryMatching';
import {
  formatDuration,
  getCountryBankingConfig,
  getResolvedVehicleSpec,
  isRtlLanguage,
  normalizeVehicleTypeId,
} from '../utils/i18nAndCurrency';
import { getAppTranslations } from '../utils/appTranslations';
import { auth } from '../firebase';
import {
  type CollectedPaymentType,
  findActiveIncompleteRideOrder,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  getPartnerAverageRating,
  SINGLE_ACTIVE_ORDER_LOCK_ERROR,
  UNIFIED_LIVE_TRACKING_STEPS,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import {
  formatTimerMMSS,
  pickSupportedAudioMimeType,
  requestMicrophoneAccess,
} from '../utils/microphonePermission';
import {
  notifyPartnerServiceCompleted,
  silencePartnerOrderRing,
  stopPartnerOrderRingLoop,
} from '../utils/notificationSound';
import {
  isBankYesNoEnabledForService,
  isGlobalBankAccount,
  isGlobalMobileAccount,
  recordReferralActivityEvent,
  useAdminReferralAmounts,
  useBalanceVisibilityControl,
  useCompanyBankAccounts,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import {
  PARTNER_PHOTO_MAX_BYTES,
  PARTNER_PHOTO_MAX_DIM,
  compressPartnerPhoto,
} from '../utils/fastImageCompress';
import { CompanyWhatsAppBadge } from './CompanyWhatsAppBadge';
import {
  BookingStatusFilterBar,
  type BookingStatusFilter,
} from './CustomerBookingsStatusSection';
import { LiveRouteMap, LocationPinCard } from './GoogleMapsWidgets';
import { LiveOrderTrackingBar } from './LiveOrderTrackingBar';
import { MicPermissionModal } from './MicPermissionModal';
import { OriginalVoiceBubble } from './OriginalVoiceBubble';
import { PARTNER_NAV_TABS, type PartnerTabId } from './PartnerAccountShell';
import { PartnerBankYesNoSection } from './PartnerBankYesNoSection';
import {
  PartnerPaymentCollectionModal,
  type PaymentCollectionModalOrder,
} from './PartnerPaymentCollectionModal';
import {
  deriveAccountReferralCode,
  ReferralQrScannerPanel,
} from './ReferralQrScannerPanel';
import { CompanyContactCard, RefundRequestModal, SmartImage } from './SharedWidgets';

interface SmartDrivePartnerShellProps {
  onBack: () => void;
}

export const SmartDrivePartnerShell: React.FC<SmartDrivePartnerShellProps> = ({ onBack }) => {
  const {
    activeDriver,
    updateProfile,
    orders,
    setActiveOrderId,
    updateOrder,
    chats,
    sendChatMessage,
    driverTransactions,
    submitWithdraw,
    sendMobileAccountMoney,
    formatAmount,
    driverSoundEnabled,
    toggleDriverSound,
    dismissIncomingOrderAlert,
    stopOrderRingSound,
    getOrderRemainingSeconds,
    mapsApiKey,
    quotaExceeded,
    liveGpsCoords,
    requestLiveGps,
    showToast,
    logoutPartner,
    setAdminModalOpen,
    language,
    countryCode,
    masterConfig,
    openPdfModal,
  } = useSmartDrive();
  const at = getAppTranslations(language);
  const { partnerAmount } = useAdminReferralAmounts();
  const effectivePartnerRefAmount = masterConfig.partnerReferralBonusAed ?? partnerAmount;
  const balanceVisibility = useBalanceVisibilityControl();

  const [activeTab, setActiveTab] = useState<PartnerTabId>('grab-order');
  const [orderFilter, setOrderFilter] = useState<BookingStatusFilter>('all');
  const [routePreviewOrderId, setRoutePreviewOrderId] = useState<string | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);

  // Bonus & Wallet states
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawBank, setWithdrawBank] = useState(() => getCountryBankingConfig(countryCode).defaultBank);
  const [withdrawIban, setWithdrawIban] = useState('');
  const [withdrawMode, setWithdrawMode] = useState<'bank' | 'mobile'>('bank');
  const [withdrawSource, setWithdrawSource] = useState<'all' | 'bonus'>('all');
  const withdrawBoxRef = useRef<HTMLFormElement | null>(null);
  const [mobilePayApp, setMobilePayApp] = useState(() => getCountryBankingConfig(countryCode).defaultMobileAccount);
  const [mobilePayNumber, setMobilePayNumber] = useState(activeDriver.phone || '');
  const [refCopied, setRefCopied] = useState(false);

  // Messages states
  const [selectedOrderIdForChat, setSelectedOrderIdForChat] = useState<string>(
    () => orders[0]?.id || 'SD-984210'
  );
  const [chatText, setChatText] = useState('');
  const chatPhotoRef = useRef<HTMLInputElement | null>(null);
  const [locSending, setLocSending] = useState(false);
  const [activeVoiceMsgId, setActiveVoiceMsgId] = useState<string | null>(null);
  const [playingTextMsgId, setPlayingTextMsgId] = useState<string | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceRecordSec, setVoiceRecordSec] = useState(0);
  const [voiceDraft, setVoiceDraft] = useState<{ audioUrl: string; durationSec: number } | null>(null);
  const [micRequesting, setMicRequesting] = useState(false);
  const [micModalOpen, setMicModalOpen] = useState(false);
  const [micErrorText, setMicErrorText] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartMsRef = useRef(0);
  const recordSecRef = useRef(0);
  const isRecordingRef = useRef(false);
  const ttsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Profile edit states & strictly country-scoped cities
  const matchedPartnerAccount = useMemo(
    () =>
      getPartnerAccounts().find(
        (a) => a.id === activeDriver.id || a.serviceId === 'drive'
      ) ?? null,
    [activeDriver.id]
  );

  const driverApprovalSnap = getPartnerApprovalSnapshot(matchedPartnerAccount?.id || activeDriver.id);
  const isDriverApprovalBlocked = Boolean(
    driverApprovalSnap && driverApprovalSnap.status !== 'approved'
  );
  const effectiveDriverOnline = activeDriver.isOnline && !isDriverApprovalBlocked;

  const partnerCountry = useMemo(() => {
    const code = (
      matchedPartnerAccount?.countryCode ||
      activeDriver.countryCode ||
      countryCode ||
      'AE'
    )
      .trim()
      .toUpperCase();
    return findCountryByCode(code) ?? DEFAULT_COUNTRY;
  }, [matchedPartnerAccount?.countryCode, activeDriver.countryCode, countryCode]);

  const partnerCountryCities = useMemo(
    () => getCitiesForCountry(partnerCountry.code, partnerCountry.name),
    [partnerCountry.code, partnerCountry.name]
  );

  const matchedShopName =
    matchedPartnerAccount?.registrationProfile?.businessName || activeDriver.name || '';

  const resolvedSavedCity = useMemo(() => {
    const candidate = (
      matchedPartnerAccount?.registrationProfile?.city ||
      activeDriver.city ||
      ''
    ).trim();
    const matched = partnerCountryCities.find(
      (c) => c.name.toLowerCase() === candidate.toLowerCase()
    );
    return matched ? matched.name : partnerCountryCities[0]?.name || '';
  }, [matchedPartnerAccount?.registrationProfile?.city, activeDriver.city, partnerCountryCities]);

  const [profileBusinessName, setProfileBusinessName] = useState(matchedShopName);
  const [profileName, setProfileName] = useState(activeDriver.name || '');
  const [profilePhone, setProfilePhone] = useState(activeDriver.phone || '');
  const [profileEmail, setProfileEmail] = useState(activeDriver.email || '');
  const [profilePlate, setProfilePlate] = useState(activeDriver.plateNumber || '');
  const [profileCity, setProfileCity] = useState(resolvedSavedCity);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [couponsModalOpen, setCouponsModalOpen] = useState(false);
  const [copiedCouponId, setCopiedCouponId] = useState<string | null>(null);
  const [copiedCompanyBankId, setCopiedCompanyBankId] = useState<string | null>(null);
  const [paymentModalState, setPaymentModalState] = useState<{
    ord: OrderRecord;
    deliveryPhoto?: string;
  } | null>(null);
  const profilePhotoRef = useRef<HTMLInputElement | null>(null);
  const qrSectionRef = useRef<HTMLDivElement | null>(null);
  const superAdminPanel = useSuperAdminPanel();
  const companyBankAccounts = useCompanyBankAccounts(partnerCountry.code);
  const showBankYesNoToggle = isBankYesNoEnabledForService(superAdminPanel.panel, 'drive');

  const initialDriveRp = matchedPartnerAccount?.registrationProfile;
  const initialDriveHasBankData = Boolean(
    initialDriveRp?.bankDetails?.iban || initialDriveRp?.bankDetails?.accountNumber
  );
  const [driveHasBankAccount, setDriveHasBankAccount] = useState<boolean | null>(
    initialDriveRp?.hasBankAccount !== undefined
      ? initialDriveRp.hasBankAccount
      : initialDriveHasBankData
        ? true
        : null
  );
  const [driveBankName, setDriveBankName] = useState(
    initialDriveRp?.hasBankAccount === false ? '' : initialDriveRp?.bankDetails?.bankName || ''
  );
  const [driveBankHolder, setDriveBankHolder] = useState(
    initialDriveRp?.hasBankAccount === false
      ? ''
      : initialDriveRp?.bankDetails?.accountHolderName || activeDriver.name || ''
  );
  const [driveBankIban, setDriveBankIban] = useState(
    initialDriveRp?.hasBankAccount === false
      ? ''
      : initialDriveRp?.bankDetails?.iban || initialDriveRp?.bankDetails?.accountNumber || ''
  );
  const [driveBankBranch, setDriveBankBranch] = useState(
    initialDriveRp?.hasBankAccount === false ? '' : initialDriveRp?.bankDetails?.branchName || ''
  );

  const finance = useServiceFinance();

  useEffect(() => {
    const cfg = getCountryBankingConfig(partnerCountry.code);
    setWithdrawBank(cfg.defaultBank);
    setMobilePayApp(cfg.defaultMobileAccount);
  }, [partnerCountry.code]);

  useEffect(() => {
    setProfileBusinessName(matchedShopName);
    setProfileName(activeDriver.name || '');
    setProfilePhone(activeDriver.phone || '');
    setProfileEmail(activeDriver.email || '');
    setProfilePlate(activeDriver.plateNumber || '');
    setProfileCity(resolvedSavedCity);
    const rp = matchedPartnerAccount?.registrationProfile;
    if (rp) {
      const resolvedHasBank =
        rp.hasBankAccount !== undefined
          ? rp.hasBankAccount
          : rp.bankDetails?.iban || rp.bankDetails?.accountNumber
            ? true
            : null;
      setDriveHasBankAccount(resolvedHasBank);
      if (resolvedHasBank === false) {
        setDriveBankName('');
        setDriveBankHolder('');
        setDriveBankIban('');
        setDriveBankBranch('');
      } else {
        setDriveBankName(rp.bankDetails?.bankName || '');
        setDriveBankHolder(rp.bankDetails?.accountHolderName || activeDriver.name || '');
        setDriveBankIban(rp.bankDetails?.iban || rp.bankDetails?.accountNumber || '');
        setDriveBankBranch(rp.bankDetails?.branchName || '');
      }
    }
  }, [
    activeDriver.id,
    activeDriver.name,
    activeDriver.phone,
    activeDriver.email,
    activeDriver.plateNumber,
    matchedShopName,
    resolvedSavedCity,
    matchedPartnerAccount,
  ]);

  // Sync live GPS coordinates every 5s while driver is online
  useEffect(() => {
    if (!activeDriver.isOnline || !liveGpsCoords) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void updateProfile(activeDriver.id, {
        currentLat: liveGpsCoords.lat,
        currentLng: liveGpsCoords.lng,
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeDriver.isOnline, activeDriver.id, liveGpsCoords, updateProfile]);

  const activeVehicleType = normalizeVehicleTypeId(
    extractPartnerVehicleType(matchedPartnerAccount) ||
      activeDriver.vehicleType ||
      activeDriver.vehicleLabel,
    'pickup1ton'
  );

  const activeVehicleSpec = getResolvedVehicleSpec(
    activeVehicleType,
    masterConfig.vehiclePricing
  );

  const pendingQueueOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (o.status !== 'pending') return false;
        if (o.regionCode && !isSameCountry(o.regionCode, partnerCountry.code)) return false;
        const orderRawVeh = o.vehicleType || o.vehicleLabel;
        if (!orderRawVeh || !vehiclesStrictlyMatch(orderRawVeh, activeVehicleType, 'drive')) {
          return false;
        }
        return !o.driverId || o.driverId === activeDriver.id;
      }),
    [orders, activeDriver.id, activeVehicleType, partnerCountry.code]
  );

  const driverOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (o.regionCode && !isSameCountry(o.regionCode, partnerCountry.code)) return false;
        const orderRawVeh = o.vehicleType || o.vehicleLabel;
        if (!orderRawVeh || !vehiclesStrictlyMatch(orderRawVeh, activeVehicleType, 'drive')) {
          return false;
        }
        return o.driverId === activeDriver.id || (!o.driverId && o.status === 'pending');
      }),
    [orders, activeDriver.id, activeVehicleType, partnerCountry.code]
  );

  const orderCounts = useMemo(
    () => ({
      total: driverOrders.length,
      pending: driverOrders.filter((o) => o.status === 'pending').length,
      accepted: driverOrders.filter((o) => o.status !== 'pending' && o.status !== 'cancelled').length,
      inProgress: driverOrders.filter((o) => o.status === 'accepted' || o.status === 'in_transit').length,
      cancelled: driverOrders.filter((o) => o.status === 'cancelled').length,
    }),
    [driverOrders]
  );

  const filteredOrders = useMemo(() => {
    return driverOrders.filter((o) => {
      if (orderFilter === 'all') return true;
      if (orderFilter === 'pending') return o.status === 'pending';
      if (orderFilter === 'cancelled') return o.status === 'cancelled';
      if (orderFilter === 'in_progress') return o.status === 'accepted' || o.status === 'in_transit';
      return o.status !== 'pending' && o.status !== 'cancelled';
    });
  }, [driverOrders, orderFilter]);

  const handleToggleOnline = async () => {
    if (isDriverApprovalBlocked) {
      showToast(
        'Documents Submitted - Waiting for Admin Approval',
        'You cannot go Online or take orders until Admin approves your documents.',
        'error'
      );
      return;
    }
    const nextOnline = !activeDriver.isOnline;
    await updateProfile(activeDriver.id, {
      isOnline: nextOnline,
      ...(nextOnline && liveGpsCoords
        ? { currentLat: liveGpsCoords.lat, currentLng: liveGpsCoords.lng }
        : {}),
    });
    if (nextOnline) requestLiveGps(false);
    showToast(
      nextOnline ? 'Driver Online' : 'Driver Offline',
      nextOnline ? 'Ready to grab nearby Smart Drive orders.' : 'You will not receive new dispatches.',
      'info'
    );
  };

  const activeIncompleteOrder = useMemo(() => {
    const localActive = driverOrders.find(
      (o) => o.status === 'accepted' || o.status === 'in_transit'
    );
    if (localActive) return localActive;
    const myIds = [activeDriver.id, auth.currentUser?.uid].filter(Boolean) as string[];
    const finBlocking = findActiveIncompleteRideOrder(
      finance.orders,
      'drive',
      myIds,
      activeDriver.name
    );
    if (finBlocking) {
      return (
        driverOrders.find((o) => o.id === finBlocking.id) ||
        ({ id: finBlocking.id } as OrderRecord)
      );
    }
    return null;
  }, [driverOrders, activeDriver.id, activeDriver.name, finance.orders]);

  const handleGrabOrder = async (ord: OrderRecord) => {
    if (isDriverApprovalBlocked) {
      showToast(
        'Documents Submitted - Waiting for Admin Approval',
        'You cannot take orders until Admin approves your documents.',
        'error'
      );
      return;
    }
    if (activeIncompleteOrder && activeIncompleteOrder.id !== ord.id) {
      showToast(
        'Active Order Chal Raha Hai',
        `${SINGLE_ACTIVE_ORDER_LOCK_ERROR} (Active #${activeIncompleteOrder.id})`,
        'error'
      );
      setActiveTab('order-list');
      return;
    }
    silencePartnerOrderRing(ord.id);
    stopPartnerOrderRingLoop();
    dismissIncomingOrderAlert(ord.id);
    const res = await updateOrder(ord.id, {
      status: 'accepted',
      driverId: activeDriver.id,
      driverName: activeDriver.name,
    });
    if (res?.error) {
      setActiveTab('order-list');
      return;
    }
    setActiveOrderId(ord.id);
    showToast(
      `Order #${ord.id} Grabbed`,
      `You Received ${formatAmount(ord.driverNet)} for this Order`,
      'success'
    );
    setActiveTab('order-list');
  };

  const handleDeclineOrder = async (ord: OrderRecord) => {
    silencePartnerOrderRing(ord.id);
    stopPartnerOrderRingLoop();
    dismissIncomingOrderAlert(ord.id);
    const res = await updateOrder(ord.id, {
      action: 'driver_decline',
      driverId: activeDriver.id,
    });
    showToast(
      res.reassigned ? 'Order Forwarded' : 'Order Passed',
      `Order #${ord.id} returned to dispatch.`,
      'info'
    );
  };

  const handleUploadProof = async (
    ord: OrderRecord,
    field: 'pickupPhoto' | 'deliveryPhoto',
    file?: File
  ) => {
    if (!file) return;
    try {
      const compressed = await compressPartnerPhoto(file, {
        maxDim: PARTNER_PHOTO_MAX_DIM,
        maxBytes: PARTNER_PHOTO_MAX_BYTES,
        originalBytesHint: file.size,
      });
      if (field === 'deliveryPhoto') {
        setPaymentModalState({ ord, deliveryPhoto: compressed.dataUrl });
        return;
      }
      await updateOrder(ord.id, {
        pickupPhoto: compressed.dataUrl,
        status: 'in_transit',
        flowStageIndex: 3,
        collectedByPartnerName: activeDriver.name,
      });
      showToast('Picked Up', `${compressed.sizeMessage} — Order marked Picked Up.`, 'success');
    } catch {
      showToast('Upload', 'Photo Badi Hai, Chota Karke Dobara Try Kar Rahe Hain', 'info');
    }
  };

  const handleSetDriveStage = async (ord: OrderRecord, nextStageIdx: number) => {
    if (nextStageIdx >= 5) {
      setPaymentModalState({ ord });
      return;
    }
    const nextStatus = nextStageIdx <= 0 ? 'pending' : nextStageIdx === 1 ? 'accepted' : 'in_transit';
    await updateOrder(ord.id, {
      status: nextStatus,
      flowStageIndex: nextStageIdx,
      flowStageLabel: UNIFIED_LIVE_TRACKING_STEPS[nextStageIdx],
      collectedByPartnerName: activeDriver.name,
    });
    showToast(
      'Live Stage Updated',
      `Order #${ord.id}: ${UNIFIED_LIVE_TRACKING_STEPS[nextStageIdx]}`,
      'info'
    );
  };

  const handleCompleteOrder = (ord: OrderRecord) => {
    setPaymentModalState({ ord });
  };

  const handleConfirmDrivePayment = async (paymentType: CollectedPaymentType) => {
    if (!paymentModalState) return;
    const { ord, deliveryPhoto } = paymentModalState;
    const paymentMethod =
      paymentType === 'CASH' ? 'cash' : paymentType === 'CARD' ? 'card' : 'wallet';
    const paymentLabel =
      paymentType === 'CASH'
        ? 'Cash Collected'
        : paymentType === 'CARD'
          ? 'Card Collected'
          : 'Online Paid';
    const res = await updateOrder(ord.id, {
      status: 'completed',
      paymentMethod,
      paymentLabel,
      collectedPaymentType: paymentType,
      collectedByPartnerName: activeDriver.name,
      flowStageIndex: 5,
      flowStageLabel: UNIFIED_LIVE_TRACKING_STEPS[5],
      ...(deliveryPhoto ? { deliveryPhoto } : {}),
    });
    notifyPartnerServiceCompleted({
      orderId: ord.id,
      customerName: ord.customerName,
      serviceName: 'Smart Drive',
      earningText: formatAmount(ord.driverNet),
      soundEnabled: driverSoundEnabled,
    });
    setPaymentModalState(null);
    if (res.bonusUnlocked) {
      showToast(
        'Target Bonus Unlocked',
        `+${formatAmount(masterConfig.targetBonusAed)} Bonus added! (${paymentType})`,
        'success'
      );
    } else {
      showToast(
        `Delivered (${paymentType})`,
        `You Received ${formatAmount(ord.driverNet)} for this Order`,
        'success'
      );
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('Invalid Amount', 'Enter a valid payout amount.', 'warning');
      return;
    }
    if (withdrawMode === 'bank') {
      const ok = await submitWithdraw({
        userId: activeDriver.id,
        roleScope: 'driver',
        amountAed: amt,
        bank: withdrawBank,
        iban: withdrawIban || activeDriver.phone,
        fromBonus: withdrawSource === 'bonus',
      });
      if (ok) setWithdrawAmount('');
    } else {
      const ok = await sendMobileAccountMoney({
        senderId: activeDriver.id,
        roleScope: 'driver',
        provider: mobilePayApp,
        recipientMobile: mobilePayNumber || activeDriver.phone,
        recipientName: activeDriver.name,
        amountAed: amt,
      });
      if (ok) setWithdrawAmount('');
    }
  };

  const targetTrips = Math.max(1, masterConfig.targetTrips || 10);
  const progressCount = activeDriver.tripBonusProgress ?? activeDriver.completedTrips ?? 0;
  const targetPct = Math.min(100, Math.round((progressCount / targetTrips) * 100));

  const orderChats = useMemo(
    () => chats.filter((c) => c.orderId === selectedOrderIdForChat),
    [chats, selectedOrderIdForChat]
  );

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    await sendChatMessage({
      orderId: selectedOrderIdForChat,
      senderRole: 'driver',
      senderName: activeDriver.name,
      msgType: 'text',
      text: clean,
    });
    setChatText('');
  };

  const handleSendChatPhoto = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      await sendChatMessage({
        orderId: selectedOrderIdForChat,
        senderRole: 'driver',
        senderName: activeDriver.name,
        msgType: 'image',
        text: 'Driver Photo Update',
        mediaData: reader.result,
      });
    };
    reader.readAsDataURL(file);
  };

  const stopMicStream = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  };

  const stopTtsPlayback = () => {
    if (ttsTimerRef.current) {
      clearTimeout(ttsTimerRef.current);
      ttsTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setPlayingTextMsgId(null);
  };

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (ttsTimerRef.current) clearTimeout(ttsTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handlePlayMessageText = (msgId: string, spokenText: string) => {
    if (playingTextMsgId === msgId) {
      stopTtsPlayback();
      return;
    }
    setActiveVoiceMsgId(null);
    stopTtsPlayback();
    setPlayingTextMsgId(msgId);

    const textToSpeak = spokenText.trim() || 'Message';
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utter = new SpeechSynthesisUtterance(textToSpeak);
        utter.rate = 1;
        utter.onend = () => setPlayingTextMsgId((curr) => (curr === msgId ? null : curr));
        utter.onerror = () => setPlayingTextMsgId((curr) => (curr === msgId ? null : curr));
        window.speechSynthesis.speak(utter);
        return;
      } catch {
        // fallback below
      }
    }
    ttsTimerRef.current = setTimeout(() => {
      setPlayingTextMsgId((curr) => (curr === msgId ? null : curr));
    }, Math.min(8000, Math.max(1800, textToSpeak.length * 55)));
  };

  const dispatchDriveVoiceMessage = async (audioUrl: string, durationSec: number) => {
    await sendChatMessage({
      orderId: selectedOrderIdForChat,
      senderRole: 'driver',
      senderName: activeDriver.name,
      msgType: 'voice',
      text: `Voice message (${durationSec}s)`,
      mediaData: audioUrl,
      durationSec,
    });
  };

  const handleStartVoice = async () => {
    if (isRecordingRef.current) {
      handleStopVoice('send');
      return;
    }
    if (micRequesting) return;

    stopTtsPlayback();
    setActiveVoiceMsgId(null);
    setVoiceDraft(null);
    setMicErrorText('');
    stopMicStream();
    audioChunksRef.current = [];

    setMicRequesting(true);
    const perm = await requestMicrophoneAccess();
    setMicRequesting(false);

    if (!perm.ok || !perm.stream) {
      setMicErrorText(
        perm.message ||
          'Microphone access was blocked. Open Settings > App Permissions > Microphone to allow access.'
      );
      setMicModalOpen(true);
      return;
    }

    setMicModalOpen(false);
    const stream = perm.stream;
    micStreamRef.current = stream;

    const preferredMime = pickSupportedAudioMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
    };
    mediaRecorderRef.current = recorder;

    try {
      recorder.start(250);
    } catch {
      recorder.start();
    }

    isRecordingRef.current = true;
    recordSecRef.current = 0;
    recordStartMsRef.current = Date.now();
    setVoiceRecordSec(0);
    setIsRecordingVoice(true);
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    recordTimerRef.current = setInterval(() => {
      const elapsed = Math.max(0, Math.floor((Date.now() - recordStartMsRef.current) / 1000));
      recordSecRef.current = elapsed;
      setVoiceRecordSec(elapsed);
    }, 250);
  };

  const handleStopVoice = (mode: 'send' | 'stopOnly' | 'delete') => {
    if (mode === 'send' && !isRecordingRef.current && voiceDraft) {
      const { audioUrl, durationSec } = voiceDraft;
      setVoiceDraft(null);
      void dispatchDriveVoiceMessage(audioUrl, durationSec);
      return;
    }

    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const duration = Math.max(
      1,
      recordStartMsRef.current > 0
        ? Math.round((Date.now() - recordStartMsRef.current) / 1000)
        : recordSecRef.current
    );
    isRecordingRef.current = false;
    setIsRecordingVoice(false);
    setVoiceRecordSec(0);

    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;

    if (mode === 'delete') {
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      audioChunksRef.current = [];
      stopMicStream();
      setVoiceDraft(null);
      return;
    }

    const finalize = () => {
      stopMicStream();
      const mime = recorder?.mimeType || audioChunksRef.current[0]?.type || 'audio/webm';
      const blob = new Blob(audioChunksRef.current, { type: mime });
      audioChunksRef.current = [];
      if (blob.size > 0) {
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl) return;
          if (mode === 'stopOnly') {
            setVoiceDraft({ audioUrl: dataUrl, durationSec: duration });
          } else {
            void dispatchDriveVoiceMessage(dataUrl, duration);
          }
        };
        reader.readAsDataURL(blob);
      }
    };

    if (recorder && recorder.state !== 'inactive') {
      let handled = false;
      const runOnce = () => {
        if (handled) return;
        handled = true;
        finalize();
      };
      const safety = window.setTimeout(runOnce, 1200);
      recorder.onstop = () => {
        window.clearTimeout(safety);
        runOnce();
      };
      try {
        recorder.stop();
      } catch {
        window.clearTimeout(safety);
        runOnce();
      }
    } else {
      finalize();
    }
  };

  const handleSendGpsLocation = async () => {
    setLocSending(true);
    const fallbackLat = liveGpsCoords?.lat ?? activeDriver.currentLat ?? 25.2048;
    const fallbackLng = liveGpsCoords?.lng ?? activeDriver.currentLng ?? 55.2708;

    const sendCoords = async (lat: number, lng: number) => {
      try {
        await sendChatMessage({
          orderId: selectedOrderIdForChat,
          senderRole: 'driver',
          senderName: activeDriver.name,
          msgType: 'location',
          text: 'Driver Live GPS Pin',
          lat,
          lng,
          address: `${activeDriver.name} Live Location`,
        });
      } finally {
        setLocSending(false);
      }
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => void sendCoords(pos.coords.latitude, pos.coords.longitude),
        () => void sendCoords(fallbackLat, fallbackLng),
        { enableHighAccuracy: true, timeout: 4500 }
      );
    } else {
      await sendCoords(fallbackLat, fallbackLng);
    }
  };

  const isDriveBankValid = !showBankYesNoToggle
    ? true
    : driveHasBankAccount === false ||
      (driveHasBankAccount === true &&
        Boolean(driveBankName.trim() && driveBankHolder.trim() && driveBankIban.trim()));

  const handleSaveDriveBankSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (showBankYesNoToggle) {
      const at = getAppTranslations(language);
      if (driveHasBankAccount === null) {
        showToast('Bank Account Required', at.pleaseSelectYesNoBank, 'error');
        return;
      }
      if (
        driveHasBankAccount === true &&
        (!driveBankName.trim() || !driveBankHolder.trim() || !driveBankIban.trim())
      ) {
        showToast('Missing Fields', at.fillBankFieldsError, 'error');
        return;
      }
    }
    const targetId = matchedPartnerAccount?.id || activeDriver.id;
    const updatedAcc = updatePartnerPaymentSettings(targetId, {
      hasBankAccount: showBankYesNoToggle ? Boolean(driveHasBankAccount) : true,
      bankDetails:
        showBankYesNoToggle && driveHasBankAccount === false
          ? {
              bankName: '',
              accountHolderName: '',
              accountNumber: '',
              iban: '',
              branchName: '',
            }
          : {
              bankName: driveBankName.trim(),
              accountHolderName: driveBankHolder.trim(),
              accountNumber: driveBankIban.trim(),
              iban: driveBankIban.trim(),
              ...(driveBankBranch.trim() ? { branchName: driveBankBranch.trim() } : { branchName: '' }),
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
    showToast(
      'Payout Settings Saved',
      showBankYesNoToggle && driveHasBankAccount === false
        ? 'Cash Payment selected — no bank account required.'
        : 'Bank account details saved.',
      'success'
    );
  };

  const handleSaveDriverProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const nextDisplayName = profileBusinessName.trim() || profileName.trim() || activeDriver.name;
      const validCity =
        partnerCountryCities.find((c) => c.name === profileCity)?.name ||
        partnerCountryCities[0]?.name ||
        activeDriver.city ||
        '';
      await updateProfile(activeDriver.id, {
        name: nextDisplayName,
        phone: profilePhone.trim() || activeDriver.phone,
        email: profileEmail.trim() || activeDriver.email,
        plateNumber: profilePlate.trim() || activeDriver.plateNumber,
        city: validCity,
        countryCode: partnerCountry.code,
      });
      updatePartnerShopProfile(activeDriver.id, 'drive', {
        businessName: nextDisplayName,
        city: validCity,
      });
      showToast('Profile Saved', `Shop / Fleet & city (${validCity}) updated.`, 'success');
    } finally {
      setProfileSaving(false);
    }
  };

  const compressDriveImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Read failed'));
      reader.onload = () => {
        const raw = typeof reader.result === 'string' ? reader.result : '';
        if (!raw) {
          reject(new Error('Empty image'));
          return;
        }
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 480;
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
            resolve(canvas.toDataURL('image/jpeg', 0.78));
          } catch {
            resolve(raw);
          }
        };
        img.onerror = () => resolve(raw);
        img.src = raw;
      };
      reader.readAsDataURL(file);
    });

  const handleAvatarUpload = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await compressDriveImage(file);
      await updateProfile(activeDriver.id, { photo: dataUrl });
      showToast('Photo Updated', 'Driver profile photo saved.', 'success');
    } catch {
      showToast('Upload Error', 'Could not read selected photo.', 'error');
    }
  };

  return (
    <div
      dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
      className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans"
      data-partner-workspace="drive"
    >
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xl border-b border-slate-200 pt-safe">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Smart Choice Services"
              className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Back</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-extrabold truncate">
                  SMART DRIVE Partner - Welcome Back
                </h1>
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {activeDriver.name} · {activeVehicleSpec.shortName} · {partnerCountry.flag}{' '}
                {partnerCountry.currency}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleDriverSound}
              aria-label={driverSoundEnabled ? 'Mute sound' : 'Unmute sound'}
              className="min-h-[38px] w-[38px] rounded-xl border border-slate-200 bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                {driverSoundEnabled ? 'volume_up' : 'volume_off'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleToggleOnline}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                effectiveDriverOnline
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-slate-200 border-slate-300 text-slate-700'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">
                {effectiveDriverOnline ? 'wifi_tethering' : 'wifi_tethering_off'}
              </span>
              <span>{effectiveDriverOnline ? 'Online' : 'Offline'}</span>
            </button>
          </div>
        </div>
      </header>

      {isDriverApprovalBlocked && (
        <div className="w-full max-w-4xl mx-auto px-3 sm:px-4 pt-3">
          <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs font-bold text-amber-950 flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] text-amber-700">verified_user</span>
            <span>
              Documents Submitted - Waiting for Admin Approval · You cannot go Online or take orders until Admin approves your documents.
            </span>
          </div>
        </div>
      )}

      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-4 py-4 pb-24 space-y-4">
        {/* ==================== 1. GRAB ORDER ==================== */}
        {activeTab === 'grab-order' && (
          <section className="space-y-4" aria-label="Grab Order">
            {/* Quick Fleet Stats */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 grid grid-cols-3 gap-3">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">Pending Queue</div>
                <div className="text-lg sm:text-xl font-extrabold tabular-nums mt-0.5">
                  {pendingQueueOrders.length}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500">Today Net</div>
                <div className="text-lg sm:text-xl font-extrabold text-emerald-600 tabular-nums mt-0.5">
                  {formatAmount(activeDriver.todayEarning)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500">Active Vehicle</div>
                <div className="text-xs sm:text-sm font-extrabold truncate mt-1">
                  {activeVehicleSpec.shortName}
                </div>
              </div>
            </div>

            {/* Locked Active Vehicle (Only Partner's Registered Vehicle) */}
            <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs">
              <div className="w-full h-[180px] bg-slate-100 border-b border-slate-200 overflow-hidden">
                <SmartImage
                  src={
                    matchedPartnerAccount?.registrationProfile?.driveDetails?.vehiclePhotos?.front
                      ?.firebaseUrl ||
                    matchedPartnerAccount?.registrationProfile?.driveDetails?.vehiclePhotos?.front
                      ?.url ||
                    activeVehicleSpec.photo
                  }
                  alt={activeVehicleSpec.shortName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Registered Vehicle
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate tabular-nums">
                    Active Vehicle: {activeVehicleSpec.shortName} - {formatAmount(activeVehicleSpec.perKmAed)}/km
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600 shrink-0">
                  Locked
                </span>
              </div>
            </div>

            {activeIncompleteOrder && (
              <div className="rounded-2xl bg-amber-50 border-2 border-amber-400 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
                    Active Order In Progress · #{activeIncompleteOrder.id}
                  </div>
                  <p className="text-xs font-semibold text-amber-800">
                    {SINGLE_ACTIVE_ORDER_LOCK_ERROR}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('order-list')}
                  className="min-h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  Complete Active Order
                </button>
              </div>
            )}

            {/* Pending Dispatch Cards */}
            {pendingQueueOrders.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2">
                <span className="material-symbols-outlined text-[36px] text-slate-400">
                  local_shipping
                </span>
                <h2 className="text-sm font-extrabold">No Pending Rides or Cargo Orders</h2>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Keep Online active with live GPS enabled — nearby customer requests arrive automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingQueueOrders.map((ord) => {
                  const remSec = getOrderRemainingSeconds(ord);
                  return (
                  <div
                    key={ord.id}
                    className={`rounded-2xl bg-white border-2 p-4 space-y-3 shadow-xs ${
                      remSec <= 10 ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-amber-400 ring-2 ring-amber-400/20'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold ${
                            remSec <= 10 ? 'text-rose-600' : 'text-amber-700'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px] animate-bounce">
                            notifications_active
                          </span>
                          <span>30s Order Alert · Auto-sends to next driver if not accepted</span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-lg text-xs font-black tabular-nums shrink-0 ${
                            remSec <= 10
                              ? 'bg-rose-600 text-white animate-pulse'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {remSec}s
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-700 ${
                            remSec <= 10 ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.max(0, Math.min(100, (remSec / 30) * 100))}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-extrabold text-orange-600">
                          Order #{ord.id} · {ord.vehicleLabel} · {ord.paymentLabel}
                        </div>
                        <h3 className="text-sm sm:text-base font-extrabold truncate">
                          {ord.customerName}
                        </h3>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {ord.distanceKm} km · {formatDuration(ord.durationMins)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-semibold text-emerald-600">Amount Received</div>
                        <div className="text-lg font-extrabold text-emerald-600 tabular-nums">
                          {formatAmount(ord.driverNet)}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                      <div>
                        <strong className="text-slate-600">Pickup:</strong> {ord.pickup}
                      </div>
                      <div>
                        <strong className="text-slate-600">Dropoff:</strong> {ord.dropoff}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={Boolean(activeIncompleteOrder)}
                        onClick={() => void handleGrabOrder(ord)}
                        className={`flex-1 min-h-[44px] rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 ${
                          activeIncompleteOrder
                            ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {activeIncompleteOrder ? 'lock' : 'bolt'}
                        </span>
                        <span>
                          {activeIncompleteOrder
                            ? 'Complete Active Order First'
                            : `Grab Order (${remSec}s)`}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeclineOrder(ord)}
                        className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        Decline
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
                  Order List ({driverOrders.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Manage active pickups, route maps, photo proofs &amp; invoices
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefundOpen(true)}
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold cursor-pointer"
              >
                Refund Request
              </button>
            </div>

            <BookingStatusFilterBar
              filter={orderFilter}
              onChange={setOrderFilter}
              counts={orderCounts}
              theme="light"
            />

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
                No orders in this filter yet.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((ord) => {
                  const showMap = routePreviewOrderId === ord.id;
                  const financeRec = finance.orders.find((f) => f.id === ord.id);
                  const liveStageIdx =
                    financeRec?.flowStageIndex ??
                    ord.flowStageIndex ??
                    (ord.status === 'completed'
                      ? 5
                      : ord.status === 'in_transit'
                        ? 3
                        : ord.status === 'accepted'
                          ? 1
                          : 0);
                  const payTypeBadge = financeRec
                    ? getOrderPaymentBadgeType(financeRec)
                    : ord.collectedPaymentType ||
                      (ord.paymentMethod === 'cash'
                        ? 'CASH'
                        : ord.paymentMethod === 'wallet'
                          ? 'ONLINE'
                          : 'CARD');
                  const payClearBadge = financeRec
                    ? getOrderPaymentClearLabel(financeRec)
                    : ord.paymentClearStatus ||
                      (ord.status === 'cancelled'
                        ? 'Refunded'
                        : ord.status === 'completed'
                          ? payTypeBadge === 'CASH'
                            ? 'Pending Cash Settlement'
                            : 'Clear'
                          : 'Pending');
                  return (
                    <div
                      key={ord.id}
                      className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-bold text-slate-500">
                            #{ord.id} · {ord.vehicleLabel} · {ord.paymentLabel}
                          </div>
                          <h3 className="text-sm font-extrabold truncate">{ord.customerName}</h3>
                          <p className="text-xs text-slate-500">
                            Status: <strong className="uppercase">{ord.status.replace('_', ' ')}</strong>
                          </p>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-[10px] font-bold text-emerald-700">Amount Received</div>
                          <div className="text-sm font-extrabold text-emerald-600">
                            {formatAmount(ord.driverNet)}
                          </div>
                          <div className="text-[10px] font-semibold text-emerald-700">
                            You Received {formatAmount(ord.driverNet)} for this Order
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs space-y-1">
                        <div className="truncate">
                          <strong className="text-slate-600">From:</strong> {ord.pickup}
                        </div>
                        <div className="truncate">
                          <strong className="text-slate-600">To:</strong> {ord.dropoff}
                        </div>
                      </div>

                      <LiveOrderTrackingBar
                        stageIndex={liveStageIdx}
                        bookingStatus={ord.status === 'in_transit' ? 'in_progress' : ord.status}
                        collectedPaymentType={payTypeBadge}
                        paymentClearStatus={payClearBadge}
                      />

                      {showMap && (
                        <div className="rounded-xl overflow-hidden border border-slate-200">
                          <LiveRouteMap
                            apiKey={mapsApiKey}
                            quotaExceeded={quotaExceeded}
                            pickupLabel={ord.pickup}
                            dropoffLabel={ord.dropoff}
                            pickupCoords={{ lat: ord.pickupLat, lng: ord.pickupLng }}
                            dropoffCoords={{ lat: ord.dropoffLat, lng: ord.dropoffLng }}
                            encodedPolyline={ord.encodedPolyline}
                            driverProgress={
                              ord.status === 'completed'
                                ? 1
                                : ord.status === 'in_transit'
                                  ? 0.65
                                  : 0.25
                            }
                            driverLabel={activeDriver.name}
                            heightClass="h-52"
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {ord.status === 'pending' && (
                          <button
                            type="button"
                            disabled={Boolean(activeIncompleteOrder)}
                            onClick={() => void handleGrabOrder(ord)}
                            className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold ${
                              activeIncompleteOrder
                                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                                : 'bg-emerald-600 text-white cursor-pointer'
                            }`}
                          >
                            {activeIncompleteOrder ? 'Complete Active Order First' : 'Grab Order'}
                          </button>
                        )}

                        {ord.status === 'accepted' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleSetDriveStage(ord, 2)}
                              className="min-h-[40px] px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Partner On The Way
                            </button>
                            <label className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                              <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                              <span>Picked Up (Photo)</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.currentTarget.value = '';
                                  handleUploadProof(ord, 'pickupPhoto', f);
                                }}
                              />
                            </label>
                          </>
                        )}

                        {ord.status === 'in_transit' && liveStageIdx < 4 && (
                          <button
                            type="button"
                            onClick={() => void handleSetDriveStage(ord, 4)}
                            className="min-h-[40px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
                          >
                            On Delivery
                          </button>
                        )}

                        {(ord.status === 'accepted' || ord.status === 'in_transit') && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCompleteOrder(ord)}
                              className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Delivered / Complete
                            </button>
                            <label className="min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                              <span className="material-symbols-outlined text-[15px]">add_a_photo</span>
                              <span>Delivery Photo</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.currentTarget.value = '';
                                  handleUploadProof(ord, 'deliveryPhoto', f);
                                }}
                              />
                            </label>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => setRoutePreviewOrderId(showMap ? null : ord.id)}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold cursor-pointer"
                        >
                          {showMap ? 'Hide Map' : 'Route Map'}
                        </button>

                        <button
                          type="button"
                          onClick={() => openPdfModal(ord)}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold cursor-pointer"
                        >
                          Invoice PDF
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ==================== 3. BONUS ==================== */}
        {activeTab === 'bonus' && (
          <section className="space-y-4" aria-label="Driver Bonus and Earnings">
            {(() => {
              const combinedDriveBalance = Math.max(
                0,
                Math.round((activeDriver.walletBalance + activeDriver.bonusBalance) * 100) / 100
              );
              return (
                <div className="rounded-2xl bg-slate-900 text-white p-5 space-y-4">
                  {balanceVisibility.showPartnerBalance && (
                    <div className="text-2xl sm:text-3xl font-extrabold tabular-nums">
                      Your Balance: {formatAmount(combinedDriveBalance)}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-white/10 text-xs">
                    <div>
                      <div className="text-slate-400">Today</div>
                      <div className="font-bold tabular-nums mt-0.5">
                        {formatAmount(activeDriver.todayEarning)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Weekly</div>
                      <div className="font-bold tabular-nums mt-0.5">
                        {formatAmount(activeDriver.weekEarning)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setWithdrawSource('all');
                        if (combinedDriveBalance > 0) {
                          setWithdrawAmount(String(combinedDriveBalance));
                        }
                        withdrawBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className="flex-1 min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">account_balance_wallet</span>
                      <span>Withdraw</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Target Trip Bonus Progress */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold">Target Trip Bonus</h2>
                  <p className="text-xs text-slate-500">
                    Complete {targetTrips} trips to unlock +{formatAmount(masterConfig.targetBonusAed)}
                  </p>
                </div>
                <span className="text-xs font-extrabold text-emerald-600 tabular-nums">
                  {progressCount} / {targetTrips}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${targetPct}%` }} />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span>Welcome Bonus: {formatAmount(masterConfig.welcomeBonusAed)}</span>
                <span>{targetPct}% Complete</span>
              </div>
            </div>

            {/* Referral Bonus Card */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold">Partner Referral Bonus</h3>
                  <p className="text-xs text-slate-500">
                    Share code <strong className="font-mono">{activeDriver.referralCode || 'SD-PARTNER'}</strong> ·{' '}
                    Earned {formatAmount(activeDriver.referralBonusAed || 0)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawSource('bonus');
                      const bonusAmt = Math.max(activeDriver.bonusBalance, activeDriver.referralBonusAed || 0);
                      if (bonusAmt > 0) setWithdrawAmount(String(Math.round(bonusAmt * 100) / 100));
                      withdrawBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Withdraw
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const code = activeDriver.referralCode || 'SD-PARTNER';
                      void navigator.clipboard?.writeText(code);
                      setRefCopied(true);
                      window.setTimeout(() => setRefCopied(false), 1800);
                      recordReferralActivityEvent({
                        action: 'SEND',
                        senderId: activeDriver.id,
                        senderRole: 'partner',
                        senderName: activeDriver.name,
                        senderPhone: activeDriver.phone,
                        senderEmail: activeDriver.email,
                        senderCountryCode: activeDriver.countryCode,
                        senderReferralCode: code,
                        channel: 'Partner Code Copy',
                      });
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer"
                  >
                    {refCopied ? 'Copied' : 'Copy Code'}
                  </button>
                </div>
              </div>
            </div>

            {/* Withdraw / Transfer */}
            <form ref={withdrawBoxRef} onSubmit={handleWithdrawSubmit} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold">Withdraw Funds</h3>
                {balanceVisibility.showPartnerBalance && (
                  <span className="text-xs font-bold text-emerald-700 tabular-nums">
                    Your Balance: {formatAmount(Math.max(0, activeDriver.walletBalance + activeDriver.bonusBalance))}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="flex gap-2">
                  {(['bank', 'mobile'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setWithdrawMode(m)}
                      className={`flex-1 min-h-[40px] rounded-xl border font-bold cursor-pointer ${
                        withdrawMode === m
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'border-slate-300 text-slate-700'
                      }`}
                    >
                      {m === 'bank' ? 'Bank Transfer' : 'Mobile Pay'}
                    </button>
                  ))}
                </div>
                {withdrawMode === 'bank' ? (
                  <>
                    <input
                      type="text"
                      value={withdrawBank}
                      onChange={(e) => setWithdrawBank(e.target.value)}
                      placeholder="Bank Name"
                      className="min-h-[40px] rounded-xl border border-slate-300 px-3"
                    />
                    <input
                      type="text"
                      value={withdrawIban}
                      onChange={(e) => setWithdrawIban(e.target.value)}
                      placeholder="IBAN / Account Number"
                      className="min-h-[40px] rounded-xl border border-slate-300 px-3"
                    />
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      value={mobilePayApp}
                      onChange={(e) => setMobilePayApp(e.target.value)}
                      placeholder="Mobile App"
                      className="min-h-[40px] rounded-xl border border-slate-300 px-3"
                    />
                    <input
                      type="text"
                      value={mobilePayNumber}
                      onChange={(e) => setMobilePayNumber(e.target.value)}
                      placeholder="Mobile Number"
                      className="min-h-[40px] rounded-xl border border-slate-300 px-3"
                    />
                  </>
                )}
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder="Amount"
                    className="flex-1 min-h-[40px] rounded-xl border border-slate-300 px-3 font-bold"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setWithdrawAmount(
                        String(
                          withdrawSource === 'bonus'
                            ? activeDriver.bonusBalance
                            : activeDriver.walletBalance + activeDriver.bonusBalance
                        )
                      )
                    }
                    className="min-h-[40px] px-3 rounded-xl bg-amber-500 text-slate-950 font-extrabold cursor-pointer"
                  >
                    Max
                  </button>
                </div>
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">payments</span>
                <span>Withdraw {withdrawAmount ? formatAmount(Number(withdrawAmount) || 0) : 'Now'}</span>
              </button>

              {driverTransactions.length > 0 && (
                <div className="pt-2 space-y-1.5 text-xs">
                  {driverTransactions.slice(0, 5).map((tx) => (
                    <div
                      key={tx.id}
                      className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between"
                    >
                      <div className="truncate">
                        {tx.title} · {tx.subtitle}
                      </div>
                      <div className="font-extrabold tabular-nums shrink-0">{tx.amountText}</div>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </section>
        )}

        {/* ==================== 4. MESSAGES ==================== */}
        {activeTab === 'messages' && (
          <section className="space-y-4" aria-label="Driver Messages">
            <CompanyContactCard title="Smart Drive Dispatch Support" />

            <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col min-h-[400px] max-h-[540px]">
              <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <label className="text-xs font-bold text-slate-600">Order Chat:</label>
                  <select
                    value={selectedOrderIdForChat}
                    onChange={(e) => setSelectedOrderIdForChat(e.target.value)}
                    className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold"
                  >
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        #{o.id} · {o.customerName}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSendGpsLocation()}
                  disabled={locSending}
                  className="min-h-[36px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[15px] text-emerald-600">
                    location_on
                  </span>
                  <span>{locSending ? 'Locating...' : 'Send Location'}</span>
                </button>
              </div>

              <div className="flex-1 p-4 space-y-2.5 overflow-y-auto bg-slate-50">
                {orderChats.length === 0 ? (
                  <div className="text-center text-xs text-slate-500 py-10">
                    No messages on order #{selectedOrderIdForChat} yet.
                  </div>
                ) : (
                  orderChats.map((msg) => {
                    const isMine = msg.senderRole === 'driver';
                    const isVoice = msg.msgType === 'voice' || msg.durationSec !== undefined;
                    if (isVoice) {
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <OriginalVoiceBubble
                            msgId={msg.id}
                            senderLabel={msg.senderName || activeDriver.name}
                            audioUrl={msg.mediaData}
                            durationSec={msg.durationSec}
                            time={msg.time}
                            isMine={isMine}
                            isActive={activeVoiceMsgId === msg.id}
                            onRequestPlay={(id) => {
                              stopTtsPlayback();
                              setActiveVoiceMsgId(id);
                            }}
                            onRequestPause={(id) =>
                              setActiveVoiceMsgId((curr) => (curr === id ? null : curr))
                            }
                          />
                        </div>
                      );
                    }
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1.5 ${
                            isMine
                              ? 'bg-emerald-600 text-white rounded-br-sm'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                          }`}
                        >
                          <div className="text-[10px] font-bold opacity-75">{msg.senderName}</div>
                          {msg.mediaData && msg.msgType === 'image' && (
                            <img
                              src={msg.mediaData}
                              alt="Chat attachment"
                              className="w-44 rounded-lg object-cover"
                            />
                          )}
                          {msg.msgType === 'location' && msg.lat && msg.lng && (
                            <div className="w-[230px] sm:w-[260px]">
                              <LocationPinCard
                                apiKey={mapsApiKey}
                                quotaExceeded={quotaExceeded}
                                lat={msg.lat}
                                lng={msg.lng}
                                title={msg.address || 'Live GPS Pin'}
                                address={`${msg.lat.toFixed(5)}, ${msg.lng.toFixed(5)}`}
                                language={language}
                                region={countryCode}
                                heightClass="h-32"
                              />
                            </div>
                          )}
                          <p>{msg.text}</p>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                handlePlayMessageText(
                                  msg.id,
                                  msg.text || msg.address || 'Photo message'
                                )
                              }
                              aria-label={
                                playingTextMsgId === msg.id ? 'Stop playing message' : 'Play message'
                              }
                              className={`inline-flex items-center gap-1 min-h-[26px] px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                                isMine
                                  ? 'bg-white/20 hover:bg-white/30 text-white'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[13px]">
                                {playingTextMsgId === msg.id ? 'stop' : 'play_arrow'}
                              </span>
                              <span>{playingTextMsgId === msg.id ? 'Stop' : 'Play'}</span>
                            </button>
                            <span className="text-[10px] opacity-75">{msg.time}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="px-3 py-2 border-t border-slate-200 bg-white flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {['On my way to pickup', 'Arrived at pickup gate', 'Heading to dropoff'].map((qr) => (
                  <button
                    key={qr}
                    type="button"
                    onClick={() => setChatText(qr)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                  >
                    {qr}
                  </button>
                ))}
              </div>

              {/* Photo, Voice & Send Location Action Bar */}
              <input
                ref={chatPhotoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.currentTarget.value = '';
                  handleSendChatPhoto(f);
                }}
              />
              <div className="px-3 py-2 border-t border-slate-200 bg-slate-50 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => chatPhotoRef.current?.click()}
                  className="min-h-[38px] px-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px] text-indigo-600">image</span>
                  <span>Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleStartVoice()}
                  disabled={micRequesting}
                  className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                    isRecordingVoice
                      ? 'bg-red-600 border-red-600 text-white animate-pulse'
                      : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-800'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">mic</span>
                  <span>
                    {isRecordingVoice
                      ? formatTimerMMSS(voiceRecordSec)
                      : micRequesting
                        ? 'Mic...'
                        : 'Voice'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendGpsLocation()}
                  disabled={locSending}
                  className="min-h-[38px] px-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[16px] text-emerald-600">
                    location_on
                  </span>
                  <span>{locSending ? 'GPS...' : 'Send Location'}</span>
                </button>
              </div>

              {(isRecordingVoice || voiceDraft) && (
                <div className="px-3 py-2 bg-rose-50 border-t border-rose-200 flex items-center justify-between gap-2 text-xs text-rose-800">
                  <button
                    type="button"
                    onClick={() => handleStopVoice('delete')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[15px]">delete</span>
                    <span>Delete</span>
                  </button>
                  <div className="flex items-center gap-2 font-bold font-mono tabular-nums">
                    {isRecordingVoice && (
                      <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping" />
                    )}
                    <span>
                      {isRecordingVoice
                        ? formatTimerMMSS(voiceRecordSec)
                        : `Ready ${formatTimerMMSS(voiceDraft?.durationSec || 1)}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isRecordingVoice && (
                      <button
                        type="button"
                        onClick={() => handleStopVoice('stopOnly')}
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">stop</span>
                        <span>Stop</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleStopVoice('send')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">send</span>
                      <span>Send</span>
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSendChat} className="p-3 border-t border-slate-200 bg-white flex items-center gap-2">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Message customer or dispatch..."
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  Send
                </button>
              </form>
            </div>

            <MicPermissionModal
              isOpen={micModalOpen}
              errorText={micErrorText}
              retrying={micRequesting}
              onRetry={() => void handleStartVoice()}
              onClose={() => setMicModalOpen(false)}
            />
          </section>
        )}

        {/* ==================== 5. PROFILE ==================== */}
        {activeTab === 'profile' && (() => {
          const ownOrders = orders.filter((o) => o.driverId === activeDriver.id);
          const finDriveSummary = getPartnerAverageRating(finance.orders, {
            partnerId: activeDriver.id,
            partnerName: activeDriver.name,
            serviceId: 'drive',
            rawServiceId: 'drive',
          });
          const seenRatedIds = new Set<string>();
          const combinedRatings: Array<{
            id: string;
            rating: number;
            customerName: string;
            reviewText?: string;
            summary?: string;
            dateText?: string;
          }> = [];
          for (const fOrd of finDriveSummary.ratedOrders) {
            if (typeof fOrd.customerRating === 'number' && fOrd.customerRating > 0) {
              seenRatedIds.add(fOrd.id);
              combinedRatings.push({
                id: fOrd.id,
                rating: fOrd.customerRating,
                customerName: fOrd.customerName,
                reviewText: fOrd.customerReview,
                summary: fOrd.summary,
                dateText: fOrd.ratedAtIso ? new Date(fOrd.ratedAtIso).toLocaleDateString() : fOrd.createdAt,
              });
            }
          }
          for (const dOrd of ownOrders) {
            if (seenRatedIds.has(dOrd.id)) continue;
            const isExplicitlyRated =
              typeof dOrd.rating === 'number' &&
              dOrd.rating > 0 &&
              (Boolean(dOrd.ratedAtIso) || Boolean(dOrd.reviewText) || dOrd.status === 'completed');
            if (isExplicitlyRated) {
              seenRatedIds.add(dOrd.id);
              combinedRatings.push({
                id: dOrd.id,
                rating: dOrd.rating,
                customerName: dOrd.customerName,
                reviewText: dOrd.reviewText,
                summary: `${dOrd.pickup.split(',')[0]} → ${dOrd.dropoff.split(',')[0]}`,
                dateText: dOrd.ratedAtIso
                  ? new Date(dOrd.ratedAtIso).toLocaleDateString()
                  : new Date(dOrd.createdAt).toLocaleDateString(),
              });
            }
          }
          const ratingDisplay =
            combinedRatings.length > 0
              ? (
                  combinedRatings.reduce((sum, item) => sum + item.rating, 0) /
                  combinedRatings.length
                ).toFixed(1)
              : '-';
          const completedOrderCount = ownOrders.filter((o) => o.status === 'completed').length;
          const cancelledOrderCount = ownOrders.filter((o) => o.status === 'cancelled').length;
          const performanceScore = Math.max(
            0,
            Math.min(100, 80 + completedOrderCount * 2 - cancelledOrderCount * 10)
          );
          const recommendationCount = combinedRatings.filter((item) => item.rating >= 4).length;

          const partnerCoupons = (() => {
            const adminCoupons = superAdminPanel.panel.coupons || [];
            const hasDrive = adminCoupons.some(
              (c) => c.code.toUpperCase() === 'DRIVE15' || c.services.includes('drive')
            );
            const list = [...adminCoupons];
            if (!hasDrive) {
              list.unshift({
                id: 'cp-drive-15',
                code: 'DRIVE15',
                title: '15% Off SMART DRIVE Ride & Pickup',
                discountPct: 15,
                maxDiscount: 40,
                minOrder: 50,
                startDate: '2026-11-01',
                endDate: '2026-12-31',
                services: ['drive'],
                cities: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman'],
                firstOrderOnly: false,
                festivalName: 'SMART DRIVE Saver',
              });
            }
            return list;
          })();
          const partnerReferralCode = deriveAccountReferralCode(
            activeDriver.id,
            'partner',
            activeDriver.referralCode
          );

          return (
          <section className="space-y-4" aria-label="Driver Profile">
            {/* 1. TOP PROFILE HEADER (Circular Photo + Change Photo, Full Name, Blue Verified Tick, Vehicle No + Type, Pencil Edit) */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="flex flex-col items-center gap-1.5 shrink-0">
                    <div className="relative">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden bg-slate-100 border-2 border-slate-200 shadow-xs">
                        <SmartImage
                          src={activeDriver.photo || ''}
                          alt={activeDriver.name}
                          className="w-full h-full object-cover"
                          fallbackText={activeDriver.name.slice(0, 2).toUpperCase()}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => profilePhotoRef.current?.click()}
                        aria-label="Change Profile Photo"
                        className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-slate-900 hover:bg-slate-800 text-white border-2 border-white flex items-center justify-center shadow cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">photo_camera</span>
                      </button>
                    </div>
                    <label className="text-[10px] font-extrabold text-blue-600 hover:underline cursor-pointer whitespace-nowrap">
                      Change Photo
                      <input
                        ref={profilePhotoRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.currentTarget.value = '';
                          void handleAvatarUpload(f);
                        }}
                      />
                    </label>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1 pt-0.5">
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug break-words">
                      {activeDriver.name}
                    </h2>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="material-symbols-outlined text-[17px] text-[#1D9BF0]"
                        style={{ fontVariationSettings: "'FILL' 1, 'wght' 600" }}
                      >
                        verified
                      </span>
                      <span className="text-xs font-bold text-[#1D9BF0]">
                        {activeDriver.approvalStatus === 'approved'
                          ? getPartnerAccounts().find((p) => p.id === activeDriver.id)?.autoVerified
                            ? 'Auto Verified'
                            : 'Verified Partner'
                          : activeDriver.approvalStatus}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-slate-700 break-words">
                      {activeDriver.plateNumber || 'Plate Pending'} {activeVehicleSpec.shortName}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-500">
                      {partnerCountry.flag} {profileCity || partnerCountryCities[0]?.name || ''}, {partnerCountry.name}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setProfileEditOpen((v) => !v)}
                  aria-label="Edit Name and Vehicle"
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">edit</span>
                  <span>{profileEditOpen ? 'Close' : 'Edit'}</span>
                </button>
              </div>

              {profileEditOpen && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setProfileSaving(true);
                    try {
                      const nextName = profileName.trim() || activeDriver.name;
                      const validCity =
                        partnerCountryCities.find((c) => c.name === profileCity)?.name ||
                        partnerCountryCities[0]?.name ||
                        '';
                      await updateProfile(activeDriver.id, {
                        name: nextName,
                        plateNumber: profilePlate.trim() || activeDriver.plateNumber,
                        phone: profilePhone.trim() || activeDriver.phone,
                        email: profileEmail.trim() || activeDriver.email,
                        city: validCity,
                        countryCode: partnerCountry.code,
                      });
                      updatePartnerShopProfile(activeDriver.id, 'drive', {
                        businessName: nextName,
                        city: validCity,
                      });
                      setProfileEditOpen(false);
                      showToast('Profile Updated', 'Name, vehicle & city saved.', 'success');
                    } finally {
                      setProfileSaving(false);
                    }
                  }}
                  className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
                >
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-[11px] font-bold text-slate-600">Partner Full Name</span>
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      required
                      placeholder="Enter Full Name"
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 font-semibold text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-600">Vehicle Number / Plate</span>
                    <input
                      type="text"
                      value={profilePlate}
                      onChange={(e) => setProfilePlate(e.target.value)}
                      required
                      placeholder="e.g. D96778"
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 font-mono font-semibold text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-600">Vehicle Type (Locked)</span>
                    <input
                      type="text"
                      readOnly
                      value={activeVehicleSpec.shortName}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-100 px-3 font-bold text-slate-600"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-[11px] font-bold text-slate-600">
                      City ({partnerCountry.flag} {partnerCountry.name} Only)
                    </span>
                    <select
                      value={profileCity}
                      onChange={(e) => setProfileCity(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 font-semibold text-slate-900"
                    >
                      {partnerCountryCities.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setProfileEditOpen(false)}
                      className="min-h-[38px] px-4 rounded-xl border border-slate-300 text-slate-700 font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="min-h-[38px] px-5 rounded-xl bg-slate-900 text-white font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      {profileSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* 2. SCORE ROW (3 Boxes in 1 Line) */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-white border border-slate-200 p-3 text-center space-y-1">
                <div className="text-[11px] font-semibold text-slate-500">
                  Rating ({combinedRatings.length})
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-amber-600 tabular-nums">
                  {ratingDisplay === '-' ? '-' : `${ratingDisplay} ★`}
                </div>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-3 text-center space-y-1">
                <div className="text-[11px] font-semibold text-slate-500 leading-tight">
                  Performance Score
                </div>
                <div className="text-lg sm:text-xl font-extrabold text-emerald-600 tabular-nums">
                  {performanceScore}
                </div>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-3 text-center space-y-1">
                <div className="text-[11px] font-semibold text-slate-500">Recommendation</div>
                <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums">
                  {recommendationCount}
                </div>
              </div>
            </div>

            {/* 2B. RECENT CUSTOMER RATINGS & REVIEWS */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Recent Customer Reviews
                </h3>
                <span className="text-xs font-extrabold text-amber-600 tabular-nums">
                  {ratingDisplay === '-'
                    ? 'No ratings yet'
                    : `★ ${ratingDisplay} (${combinedRatings.length})`}
                </span>
              </div>
              {combinedRatings.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Customer ratings &amp; feedback will appear here as soon as deliveries are rated.
                </p>
              ) : (
                <div className="space-y-2">
                  {combinedRatings.slice(0, 4).map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span className="text-slate-900">
                          {rev.customerName}{' '}
                          <span className="text-[10px] font-mono text-slate-500">#{rev.id}</span>
                        </span>
                        <span className="text-amber-600 shrink-0 tabular-nums">
                          {'★'.repeat(rev.rating)} ({rev.rating}/5)
                        </span>
                      </div>
                      {rev.reviewText && (
                        <p className="text-slate-700 italic">&ldquo;{rev.reviewText}&rdquo;</p>
                      )}
                      {rev.summary && (
                        <div className="text-[10px] text-slate-500 truncate">
                          {rev.summary}
                          {rev.dateText ? ` · ${rev.dateText}` : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 3. MY ASSETS (Heading + Balance & Coupons Boxes) */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-extrabold text-slate-900 px-0.5">My assets</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('bonus')}
                  className="rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 p-4 text-left space-y-1 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>Balance</span>
                    <span className="material-symbols-outlined text-[18px] text-emerald-600">
                      account_balance_wallet
                    </span>
                  </div>
                  <div className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums">
                    {formatAmount(activeDriver.walletBalance)}
                  </div>
                  <div className="text-[10px] font-bold text-emerald-600">Open Wallet / Bonus →</div>
                </button>

                <button
                  type="button"
                  onClick={() => setCouponsModalOpen(true)}
                  className="rounded-2xl bg-white border border-slate-200 hover:border-amber-400 p-4 text-left space-y-1 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>Coupons</span>
                    <span className="material-symbols-outlined text-[18px] text-amber-500">
                      confirmation_number
                    </span>
                  </div>
                  <div className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums">
                    {partnerCoupons.length}
                  </div>
                  <div className="text-[10px] font-bold text-amber-700">View Customer Coupons →</div>
                </button>
              </div>
            </div>

            {/* 4. REFER & EARN BANNER */}
            <div className="rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-700 to-slate-900 text-white p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="text-xs font-bold text-emerald-200">Partner Referral Program</div>
                <h3 className="text-lg sm:text-xl font-extrabold leading-tight">
                  Refer &amp; earn up to {formatAmount(effectivePartnerRefAmount, 0)}
                </h3>
                <p className="text-xs text-emerald-100">
                  Share your personal ID QR code or scan a friend&apos;s QR code to earn instant bonus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => qrSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                className="min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[17px]">qr_code_2</span>
                <span>My QR &amp; Scan</span>
              </button>
            </div>

            {/* 5. PARTNER ID REFERRAL QR CODE + LIVE QR SCANNER */}
            <div ref={qrSectionRef}>
              <ReferralQrScannerPanel
                accountId={activeDriver.id}
                accountRole="partner"
                accountName={activeDriver.name}
                referralCode={partnerReferralCode}
                rewardAmountLabel={formatAmount(effectivePartnerRefAmount, 0)}
                onScannedResult={(parsed) => {
                  showToast(
                    'QR Code Verified ✓',
                    `Scanned Referral Code ${parsed.code}${parsed.uid ? ` (ID: ${parsed.uid})` : ''}.`,
                    'success'
                  );
                }}
                onNotify={(msg) => showToast('Referral QR', msg, 'info')}
              />
            </div>

            {/* Customer Coupons Modal (Opened from My Assets > Coupons) */}
            {couponsModalOpen && (
              <div
                className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
                onClick={() => setCouponsModalOpen(false)}
              >
                <div
                  className="w-full max-w-md rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-2xl overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[18px] text-amber-400">
                        confirmation_number
                      </span>
                      <h3 className="text-sm font-extrabold">Customer Coupons ({partnerCoupons.length})</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCouponsModalOpen(false)}
                      className="min-h-[34px] px-3 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                    >
                      {at.close}
                    </button>
                  </div>
                  <div className="p-4 space-y-2.5 max-h-[65vh] overflow-y-auto text-xs">
                    {partnerCoupons.map((cp) => {
                      const isCopied = copiedCouponId === cp.id;
                      return (
                        <div
                          key={cp.id}
                          className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-black px-2 py-0.5 rounded bg-slate-900 text-white">
                                {cp.code}
                              </span>
                              <span className="font-bold text-emerald-700">{cp.discountPct}% OFF</span>
                            </div>
                            <div className="font-bold text-slate-900 truncate">{cp.title}</div>
                            <div className="text-[10px] text-slate-500">
                              Min {formatAmount(cp.minOrder)} · Valid till {cp.endDate}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(cp.code).catch(() => {});
                              setCopiedCouponId(cp.id);
                              showToast('Coupon Copied', `${cp.code} copied.`, 'success');
                              window.setTimeout(
                                () => setCopiedCouponId((c) => (c === cp.id ? null : c)),
                                2000
                              );
                            }}
                            className={`min-h-[36px] px-3 rounded-lg font-bold border shrink-0 cursor-pointer ${
                              isCopied
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-slate-900 border-slate-300'
                            }`}
                          >
                            {isCopied ? at.copiedBadge : at.copyBtn}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveDriverProfile} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold">Shop / Fleet &amp; Vehicle Details</h3>
                <span className="text-[11px] font-bold text-slate-500">
                  {partnerCountry.flag} {partnerCountry.name}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input
                  type="text"
                  value={profileBusinessName}
                  onChange={(e) => setProfileBusinessName(e.target.value)}
                  placeholder="Shop / Business / Fleet Name"
                  className="min-h-[40px] rounded-xl border border-slate-300 px-3 sm:col-span-2 font-semibold"
                />
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Full Name"
                  className="min-h-[40px] rounded-xl border border-slate-300 px-3"
                />
                <input
                  type="text"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="Mobile Number"
                  className="min-h-[40px] rounded-xl border border-slate-300 px-3"
                />
                <input
                  type="email"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  placeholder="Email Address"
                  className="min-h-[40px] rounded-xl border border-slate-300 px-3"
                />
                <input
                  type="text"
                  value={profilePlate}
                  onChange={(e) => setProfilePlate(e.target.value)}
                  placeholder="Vehicle Plate Number"
                  className="min-h-[40px] rounded-xl border border-slate-300 px-3 font-mono"
                />
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[11px] font-bold text-slate-600">
                    Select City ({partnerCountry.flag} {partnerCountry.name} Only)
                  </span>
                  <select
                    value={profileCity}
                    onChange={(e) => setProfileCity(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 font-semibold text-slate-900"
                  >
                    {partnerCountryCities.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="submit"
                disabled={profileSaving}
                className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {profileSaving ? 'Saving...' : 'Save Shop & Driver Details'}
              </button>
            </form>

            {showBankYesNoToggle && (
              <form
                onSubmit={handleSaveDriveBankSettings}
                className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Bank &amp; Payout Account
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Choose Bank Account or Cash Payment for your SMART DRIVE payouts
                    </p>
                  </div>
                  {driveHasBankAccount === false && (
                    <span className="text-[11px] font-extrabold text-amber-700 uppercase">
                      Cash Payment Selected ✓
                    </span>
                  )}
                </div>

                <PartnerBankYesNoSection
                  hasBankAccount={driveHasBankAccount}
                  onChangeHasBankAccount={(val) => {
                    setDriveHasBankAccount(val);
                    if (!val) {
                      setDriveBankName('');
                      setDriveBankHolder('');
                      setDriveBankIban('');
                      setDriveBankBranch('');
                    }
                  }}
                  bankName={driveBankName}
                  onChangeBankName={setDriveBankName}
                  accountHolderName={driveBankHolder}
                  onChangeAccountHolderName={setDriveBankHolder}
                  accountNumberOrIban={driveBankIban}
                  onChangeAccountNumberOrIban={setDriveBankIban}
                  branchName={driveBankBranch}
                  onChangeBranchName={setDriveBankBranch}
                  countryCode={partnerCountry.code}
                  compact
                />

                <button
                  type="submit"
                  disabled={!isDriveBankValid}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-extrabold cursor-pointer"
                >
                  Save Payout Settings
                </button>
              </form>
            )}

            <CompanyWhatsAppBadge variant="compact" audience="Partner" />

            {/* COMPANY BANK ACCOUNTS (READ-ONLY — Admin ON Accounts Only) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-emerald-600">
                      account_balance
                    </span>
                    <span>Company Bank Accounts</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Official visible company accounts for {partnerCountry.flag} {partnerCountry.name}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-extrabold">
                  {companyBankAccounts.length} Visible
                </span>
              </div>

              {companyBankAccounts.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-600">
                  No Company Bank Accounts are currently visible (turned OFF in Admin).
                </div>
              ) : (
                <div className="space-y-2">
                  {companyBankAccounts.map((acc) => {
                    const isGlbMob = isGlobalMobileAccount(acc);
                    const isGlb = isGlobalBankAccount(acc);
                    const bankLabel = isGlbMob
                      ? acc.mobileName || acc.mobilePayProvider || acc.bankName
                      : acc.bankName;
                    const accVal = isGlbMob
                      ? acc.paymentNumber || acc.mobilePayNumber || acc.contactNumber || acc.iban || acc.accountNumber
                      : acc.iban || acc.accountNumber;
                    const isCopied = copiedCompanyBankId === acc.id;
                    return (
                      <div
                        key={acc.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold text-slate-900">
                              Bank Name: {bankLabel}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                              {isGlb ? '🌍 Global' : `${acc.countryFlag} ${acc.countryName}`}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Account Title:{' '}
                            <strong className="text-slate-900">
                              {acc.accountTitle || acc.companyName}
                            </strong>
                          </div>
                          <div className="font-mono font-bold text-slate-900 break-all">
                            <span className="font-sans font-semibold text-slate-600">
                              Account Number / IBAN:{' '}
                            </span>
                            {accVal}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (!accVal) return;
                            void navigator.clipboard?.writeText(accVal).catch(() => {});
                            setCopiedCompanyBankId(acc.id);
                            showToast('Copied ✓', `${bankLabel} account copied.`, 'success');
                            window.setTimeout(
                              () => setCopiedCompanyBankId((c) => (c === acc.id ? null : c)),
                              1800
                            );
                          }}
                          className={`min-h-[34px] px-3 rounded-lg text-[11px] font-extrabold shrink-0 cursor-pointer transition-colors ${
                            isCopied
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-900 hover:bg-slate-800 text-white'
                          }`}
                        >
                          {isCopied ? 'Copied!' : 'Copy'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-slate-900">
                  Current Partner Service: SMART DRIVE
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Locked to SMART DRIVE. Sign out first to log in to another service.
                </p>
              </div>
              <span className="min-h-[32px] px-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0">
                <span className="material-symbols-outlined text-[15px]">lock</span>
                <span>1 Account = 1 Service</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-bold cursor-pointer"
              >
                Dispatch Admin Lock
              </button>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-extrabold cursor-pointer"
              >
                Back to Cards
              </button>
              <button
                type="button"
                onClick={() => {
                  void logoutPartner();
                  clearAuthSession();
                  onBack();
                }}
                className="min-h-[44px] rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
              >
                {at.signOutPartnerBtn}
              </button>
            </div>
          </section>
          );
        })()}
      </main>

      {/* Persistent 5-Tab Partner Bottom Navigation */}
      <nav
        aria-label="Smart Drive Partner Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200 pb-safe shadow-lg"
      >
        <div className="max-w-4xl mx-auto px-1 sm:px-3 h-16 grid grid-cols-5 items-center">
          {PARTNER_NAV_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const badgeCount =
              tab.id === 'grab-order'
                ? pendingQueueOrders.length
                : tab.id === 'order-list'
                  ? driverOrders.length
                  : 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative h-full min-w-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer select-none ${
                  isActive ? 'text-emerald-600 font-extrabold' : 'text-slate-600 hover:text-slate-950 font-semibold'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-b-full bg-emerald-600" />
                )}
                <div className="relative flex items-center justify-center">
                  <span
                    className="material-symbols-outlined text-[21px] leading-none"
                    style={{
                      fontVariationSettings: isActive ? "'FILL' 1, 'wght' 600" : "'FILL' 0, 'wght' 400",
                    }}
                  >
                    {tab.icon}
                  </span>
                  {badgeCount > 0 && (
                    <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-orange-600 text-white text-[9px] font-extrabold flex items-center justify-center leading-none tabular-nums">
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

      <RefundRequestModal
        open={refundOpen}
        onClose={() => setRefundOpen(false)}
        requesterRole="driver"
      />

      <PartnerPaymentCollectionModal
        isOpen={Boolean(paymentModalState)}
        onClose={() => setPaymentModalState(null)}
        order={
          paymentModalState
            ? ({
                id: paymentModalState.ord.id,
                customerName: paymentModalState.ord.customerName,
                summary: `${paymentModalState.ord.vehicleLabel}: ${paymentModalState.ord.pickup} → ${paymentModalState.ord.dropoff}`,
                amount: paymentModalState.ord.driverNet,
                countryCode: paymentModalState.ord.regionCode,
                currentPaymentMethod: paymentModalState.ord.paymentLabel,
                serviceLabel: 'Smart Drive',
              } satisfies PaymentCollectionModalOrder)
            : null
        }
        onConfirm={handleConfirmDrivePayment}
      />
    </div>
  );
};
