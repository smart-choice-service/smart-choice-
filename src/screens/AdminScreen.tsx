import React, { useEffect, useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { HeaderMediaBackground, isLightHeaderOverlay } from '../components/HeaderMediaBackground';
import { MainMenuButton } from '../components/MainMenuDrawer';
import { BottomNav, SmartImage } from '../components/SharedWidgets';
import {
  AdminPhotoUploadBox,
  FullScreenPhotoZoomModal,
} from '../components/ui/AdminPhotoUploadBox';
import {
  type PartnerProfileModalData,
  PartnerProfileWithDocumentsModal,
} from '../components/admin/PartnerDocumentsSection';
import { useSmartDrive } from '../context/SmartDriveContext';
import { getCustomerAccounts, getPartnerAccounts } from '../utils/authStorage';
import {
  runSixHourAutoApproveSweepNow,
  setAutoApproveDocs6HoursEnabled,
  setBalanceVisibilityControl,
  updateAdminReferralAmounts,
  useAutoApproveDocs6Hours,
  useBalanceVisibilityControl,
  useReferralActivityLogs,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import { AdminBalanceVisibilityControlCard } from '../components/admin/AdminBalanceVisibilityControlCard';
import { AdminSectionReferralTracking } from '../components/admin/AdminSectionReferralTracking';
import { getAdminOrderPaymentMethod } from '../utils/serviceFinanceStore';
import { getServiceDefaultFallbackPhoto } from '../utils/partnerDocumentsFirebase';
import { DEFAULT_HEADER_MEDIA, DEFAULT_MASTER_CONFIG, HEADER_VIDEO_PRESETS, IMAGES } from '../data/smartDriveData';
import { clearRecaptchaVerifier, confirmFirebasePhoneOtp, sendFirebasePhoneOtp } from '../firebase';
import type {
  AdSlide,
  AdminManagerPermissions,
  AppMasterConfig,
  HeaderMediaConfig,
  HeaderMediaMode,
  ManagerPermissionKey,
  UserProfile,
  VehicleTypeId,
} from '../types';
import {
  ALL_COUNTRIES,
  detectCountryFromPhone,
  formatMoney,
  formatToE164,
  formatUserCityCountry,
  getCountryBankingConfig,
  getCountryByCode,
  getResolvedVehicleSpec,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
} from '../utils/i18nAndCurrency';

type AdminModuleId =
  | null
  | 'master-control'
  | 'fleet-vehicles'
  | 'refunds'
  | 'global-auto-pay'
  | 'otp-whatsapp'
  | 'managers'
  | 'chat'
  | 'cash-monitor'
  | 'zones'
  | 'company-contact'
  | 'approvals'
  | 'orders'
  | 'withdraw'
  | 'earnings'
  | 'users'
  | 'referrals'
  | 'audit';

type MasterControlTab = 'vat-prices' | 'branding' | 'header-video' | 'boxes' | 'bonuses';
type ApprovalFilter = 'pending' | 'all' | 'driver' | 'customer';
type PaymentFilter = 'all' | 'withdraws' | 'bank' | 'mobile' | 'cash' | 'customer' | 'driver' | 'pending';
type RefundTab = 'pending' | 'history' | 'all';
type GlobalPayTab = 'history' | 'countries';
type GlobalTxFilter = 'all' | 'Success' | 'Pending';

const MANAGER_PERMISSION_LABELS: Array<{ key: ManagerPermissionKey; label: string; icon: string }> = [
  { key: 'orders', label: 'Orders', icon: 'local_shipping' },
  { key: 'payments', label: 'Payments', icon: 'payments' },
  { key: 'drivers', label: 'Drivers', icon: 'drive_eta' },
  { key: 'customers', label: 'Customers', icon: 'person' },
  { key: 'chat', label: 'Chat', icon: 'chat' },
];

interface MapZone {
  id: string;
  name: string;
  shape: 'circle' | 'polygon';
  cx: number;
  cy: number;
  radius: number;
  color: string;
  drivers: number;
}

const INITIAL_ZONES: MapZone[] = [
  { id: 'dubai', name: 'Dubai Central', shape: 'circle', cx: 160, cy: 100, radius: 34, color: '#FF6B00', drivers: 420 },
  { id: 'abudhabi', name: 'Abu Dhabi Capital', shape: 'polygon', cx: 75, cy: 160, radius: 28, color: '#3b82f6', drivers: 280 },
  { id: 'sharjah', name: 'Sharjah City', shape: 'circle', cx: 240, cy: 65, radius: 24, color: '#10b981', drivers: 150 },
];

const VEHICLE_IDS: VehicleTypeId[] = VEHICLE_ORDER;

export const AdminScreen: React.FC = () => {
  const {
    navigate,
    users,
    orders,
    chats,
    sendChatMessage,
    customerWithdraws,
    driverTransactions,
    savedCards,
    refundRequests,
    globalAutoTransactions,
    approveUser,
    approveWithdraw,
    approveRefundRequest,
    masterAdmin,
    setMasterAdmin,
    managers,
    adminSession,
    setAdminSession,
    refreshBootstrap,
    setAdminModalOpen,
    createManager,
    updateManager,
    deleteManager,
    adminLastLogin,
    companyContact,
    updateCompanyContact,
    commissionPct,
    setCommissionPct,
    setVehicleCommissionPct,
    masterConfig,
    vatPct,
    otpGatewayStatus,
    firebaseWebConfig,
    updateMasterConfig,
    formatAmount,
    openPdfModal,
    setActiveOrderId,
    showToast,
  } = useSmartDrive();
  const auto6hEnabled = useAutoApproveDocs6Hours();
  const { panel: superAdminPanel, customers: superCustomers, partners: superPartners } =
    useSuperAdminPanel();
  const referralLogs = useReferralActivityLogs();
  const balanceVisibility = useBalanceVisibilityControl();

  const isManager = adminSession?.type === 'manager';
  const isSuperAdmin = !isManager;
  const perms: AdminManagerPermissions = isManager && adminSession
    ? adminSession.permissions
    : { orders: true, payments: true, drivers: true, customers: true, chat: true };

  const [activeModule, setActiveModule] = useState<AdminModuleId>(null);
  const [masterTab, setMasterTab] = useState<MasterControlTab>('vat-prices');
  const [draftConfig, setDraftConfig] = useState<AppMasterConfig>(masterConfig);
  const [orderVehicleFilter, setOrderVehicleFilter] = useState<'all' | VehicleTypeId>('all');
  const [fleetSaving, setFleetSaving] = useState(false);
  const [driveZoomModal, setDriveZoomModal] = useState<{ url: string; title: string } | null>(null);
  const [newSendItem, setNewSendItem] = useState('');
  const [newFeatureName, setNewFeatureName] = useState('');
  const [newFeaturePrice, setNewFeaturePrice] = useState('25');
  const [newAdTitle, setNewAdTitle] = useState('');
  const [newAdText, setNewAdText] = useState('');
  const [newAdMediaUrl, setNewAdMediaUrl] = useState('');
  const [newAdPreviewUrl, setNewAdPreviewUrl] = useState('');
  const [newAdMediaType, setNewAdMediaType] = useState<'photo' | 'video'>('photo');
  const [adMediaUploading, setAdMediaUploading] = useState(false);
  const [adAdding, setAdAdding] = useState(false);
  const [headerVideoUploading, setHeaderVideoUploading] = useState(false);
  const [headerPosterUploading, setHeaderPosterUploading] = useState(false);
  const adGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const adCameraPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const adCameraVideoInputRef = useRef<HTMLInputElement | null>(null);
  const adMediaSeqRef = useRef(0);
  const adPreviewBlobRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (adPreviewBlobRef.current) {
        URL.revokeObjectURL(adPreviewBlobRef.current);
        adPreviewBlobRef.current = null;
      }
    };
  }, []);

  const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>('pending');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
  const [rejectModalUser, setRejectModalUser] = useState<UserProfile | null>(null);
  const [rejectionReasonDraft, setRejectionReasonDraft] = useState('');
  const [rejectionError, setRejectionError] = useState('');
  const [rejectionBusy, setRejectionBusy] = useState(false);
  const [approvalBusyId, setApprovalBusyId] = useState<string | null>(null);
  const [selectedApprovalPartner, setSelectedApprovalPartner] = useState<UserProfile | null>(null);

  // Cash Refund Requests state
  const [refundTab, setRefundTab] = useState<RefundTab>('pending');
  const [bankFormRefundId, setBankFormRefundId] = useState<string | null>(null);
  const [refundBankName, setRefundBankName] = useState('');
  const [refundAccountNumber, setRefundAccountNumber] = useState('');
  const [refundBusyId, setRefundBusyId] = useState<string | null>(null);

  // Global Auto Payment System state
  const [globalPayTab, setGlobalPayTab] = useState<GlobalPayTab>('history');
  const [globalTxFilter, setGlobalTxFilter] = useState<GlobalTxFilter>('all');
  const [countrySearchQuery, setCountrySearchQuery] = useState('');
  const [showOnlyActiveCountries, setShowOnlyActiveCountries] = useState(false);

  // Manager creation state (Super Admin only)
  const [mgrName, setMgrName] = useState('');
  const [mgrMobile, setMgrMobile] = useState('');
  const [mgrPin, setMgrPin] = useState('');
  const [mgrPerms, setMgrPerms] = useState<AdminManagerPermissions>({
    orders: true,
    payments: true,
    drivers: true,
    customers: true,
    chat: true,
  });
  const [mgrBusy, setMgrBusy] = useState(false);

  // Admin / Manager Chat Monitor state
  const [selectedChatOrderId, setSelectedChatOrderId] = useState<string>(orders[0]?.id || 'SD-984210');
  const [adminChatReply, setAdminChatReply] = useState('');
  const [adminPlayingVoiceId, setAdminPlayingVoiceId] = useState<string | null>(null);
  const adminAudioRef = useRef<HTMLAudioElement | null>(null);

  const toggleAdminVoicePlay = (msgId: string, mediaData?: string, _durationSec?: number) => {
    if (adminPlayingVoiceId === msgId) {
      if (adminAudioRef.current) {
        adminAudioRef.current.pause();
        adminAudioRef.current = null;
      }
      setAdminPlayingVoiceId(null);
      return;
    }
    if (adminAudioRef.current) {
      adminAudioRef.current.pause();
      adminAudioRef.current = null;
    }

    let resolvedData = mediaData;
    if (!resolvedData) {
      try {
        const raw = window.localStorage.getItem('smartdrive_voice_notes_v1');
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, { mediaData?: string }>;
          resolvedData = parsed[msgId]?.mediaData;
        }
      } catch {
        // ignore storage errors
      }
    }

    if (!resolvedData) {
      showToast('No Audio Data', 'This voice message has no recorded audio attached.', 'warning');
      return;
    }

    setAdminPlayingVoiceId(msgId);
    try {
      const audio = new Audio(resolvedData);
      audio.volume = 1;
      audio.muted = false;
      adminAudioRef.current = audio;
      audio.onended = () => {
        setAdminPlayingVoiceId((curr) => (curr === msgId ? null : curr));
        adminAudioRef.current = null;
      };
      audio.onerror = () => {
        setAdminPlayingVoiceId(null);
        adminAudioRef.current = null;
        showToast('Playback Error', 'Could not decode recorded voice audio.', 'warning');
      };
      audio.play().catch((err) => {
        setAdminPlayingVoiceId(null);
        adminAudioRef.current = null;
        showToast(
          'Playback Blocked',
          err instanceof Error ? err.message : 'Tap Play again to listen.',
          'warning'
        );
      });
    } catch {
      setAdminPlayingVoiceId(null);
    }
  };

  const [changePinOpen, setChangePinOpen] = useState(false);
  const [oldPinInput, setOldPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  const [changeMobileOpen, setChangeMobileOpen] = useState(false);
  const [newAdminMobile, setNewAdminMobile] = useState('');
  const [mobileOtpSent, setMobileOtpSent] = useState(false);
  const [mobileSentPhoneE164, setMobileSentPhoneE164] = useState('');
  const mobileOtpConfirmRef = useRef<ConfirmationResult | null>(null);
  const [mobileOtpCode, setMobileOtpCode] = useState('');
  const [mobileOtpVerified, setMobileOtpVerified] = useState(false);
  const [mobileChangeToken, setMobileChangeToken] = useState('');
  const [mobileBusy, setMobileBusy] = useState(false);
  const [mobileError, setMobileError] = useState('');

  const [zones, setZones] = useState<MapZone[]>(INITIAL_ZONES);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('dubai');
  const [newZoneName, setNewZoneName] = useState('');

  const [contactPhone, setContactPhone] = useState(companyContact.phone);
  const [contactEmail, setContactEmail] = useState(companyContact.email);
  const [contactWa, setContactWa] = useState(companyContact.whatsapp);
  const [contactAddress, setContactAddress] = useState(companyContact.address);
  const [commDraft, setCommDraft] = useState(commissionPct);
  const [commInputText, setCommInputText] = useState(String(commissionPct));

  // Vehicle Wise Commission Controller state (each vehicle independent 0% - 100%)
  const [activeVehicleCommId, setActiveVehicleCommId] = useState<VehicleTypeId | null>(null);
  const [vehicleCommDraft, setVehicleCommDraft] = useState<number>(18);
  const [vehicleCommInputText, setVehicleCommInputText] = useState<string>('18');
  const [vehicleCommBusy, setVehicleCommBusy] = useState(false);

  const getSavedVehicleComm = (vId: VehicleTypeId): number => {
    const raw = masterConfig.vehicleCommissions?.[vId];
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : commissionPct;
  };

  const openVehicleCommController = (vId: VehicleTypeId) => {
    const currentVal = getSavedVehicleComm(vId);
    setActiveVehicleCommId(vId);
    setVehicleCommDraft(currentVal);
    setVehicleCommInputText(String(currentVal));
  };

  // Driver Search Radius setting state (default 20 KM, auto-expands +5 KM if none nearby)
  const savedSearchRadiusKm = Math.max(1, Math.min(500, Number(masterConfig.driverSearchRadiusKm ?? 20)));
  const [searchRadiusInput, setSearchRadiusInput] = useState<string>(String(savedSearchRadiusKm));
  const [searchRadiusBusy, setSearchRadiusBusy] = useState(false);

  useEffect(() => {
    setSearchRadiusInput(String(savedSearchRadiusKm));
  }, [savedSearchRadiusKm]);

  const handleSaveSearchRadius = async (targetKm?: number) => {
    const parsed = targetKm !== undefined ? targetKm : Number(searchRadiusInput);
    if (!Number.isFinite(parsed) || parsed < 1) {
      showToast('Invalid Radius', 'Enter a search radius of at least 1 KM (e.g. 10, 20, 50).', 'warning');
      return;
    }
    const clamped = Math.max(1, Math.min(500, Math.round(parsed)));
    setSearchRadiusBusy(true);
    try {
      setSearchRadiusInput(String(clamped));
      setDraftConfig((prev) => ({ ...prev, driverSearchRadiusKm: clamped }));
      await updateMasterConfig({ driverSearchRadiusKm: clamped });
      showToast(
        `Driver Search Radius: ${clamped} KM ✓`,
        `Orders search within ${clamped} KM first, then auto-expand +5 KM (${clamped + 5}, ${clamped + 10} KM...) if needed.`,
        'success'
      );
    } finally {
      setSearchRadiusBusy(false);
    }
  };

  // OTP & WhatsApp Settings Page State
  const [waBusinessNumber, setWaBusinessNumber] = useState(masterConfig.whatsappBusinessNumber || '');
  const [waPhoneNumberId, setWaPhoneNumberId] = useState(masterConfig.whatsappPhoneNumberId || '');
  const [waAccessToken, setWaAccessToken] = useState('');
  const [waTemplateName, setWaTemplateName] = useState(masterConfig.whatsappTemplateName || '');
  const [smsApiKey, setSmsApiKey] = useState(masterConfig.firebaseApiKey || '');
  const [showWaToken, setShowWaToken] = useState(false);
  const [otpSettingsBusy, setOtpSettingsBusy] = useState(false);

  const openOtpWhatsappSettings = async () => {
    setActiveModule('otp-whatsapp');
    try {
      const res = await fetch('/api/admin/otp-settings');
      if (res.ok) {
        const data = await res.json();
        setWaBusinessNumber(data.whatsappBusinessNumber || '');
        setWaPhoneNumberId(data.whatsappPhoneNumberId || '');
        setWaAccessToken(data.whatsappAccessToken || '');
        setWaTemplateName(data.whatsappTemplateName || '');
        setSmsApiKey(data.firebaseApiKey || '');
      }
    } catch {
      // fallback to current state
    }
  };

  const handleSaveOtpWhatsappSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpSettingsBusy(true);
    try {
      const hasWaCreds = Boolean(waPhoneNumberId.trim() && waAccessToken.trim());
      await updateMasterConfig({
        whatsappBusinessNumber: waBusinessNumber.trim(),
        whatsappPhoneNumberId: waPhoneNumberId.trim(),
        whatsappAccessToken: waAccessToken.trim(),
        whatsappTemplateName: waTemplateName.trim(),
        firebaseApiKey: smsApiKey.trim(),
        otpMode: 'live',
      });
      showToast(
        'OTP & WhatsApp Settings Saved ✓',
        hasWaCreds
          ? 'Firebase SMS OTP & WhatsApp notifications are active!'
          : 'Saved ✓ Firebase Phone Auth SMS OTP remains active.',
        'success'
      );
    } finally {
      setOtpSettingsBusy(false);
    }
  };

  const drivers = users.filter((u) => u.role === 'driver');
  const customers = users.filter((u) => u.role === 'customer');
  const roleAllowedUsers = users.filter(
    (u) => (u.role === 'driver' && perms.drivers) || (u.role === 'customer' && perms.customers)
  );
  const pendingUsers = roleAllowedUsers.filter((u) => u.approvalStatus === 'pending');
  const filteredApprovalUsers = roleAllowedUsers.filter((u) => {
    if (approvalFilter === 'pending') return u.approvalStatus === 'pending';
    if (approvalFilter === 'driver') return u.role === 'driver';
    if (approvalFilter === 'customer') return u.role === 'customer';
    return true;
  });

  const totalCashInHand = drivers.reduce((sum, d) => sum + (Number(d.cashInHand) || 0), 0);

  const allWithdraws = [...customerWithdraws, ...driverTransactions].filter(
    (t) => t.txType === 'Withdraw'
  );
  const pendingWithdraws = allWithdraws.filter((t) => t.status === 'Pending');

  const formatPaymentDate = (iso?: string, fallbackSubtitle?: string) => {
    if (iso) {
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
    return fallbackSubtitle || 'Recent';
  };

  const defaultBankCard = savedCards.find((c) => c.isDefault) || savedCards[0];

  interface FullPaymentEntry {
    id: string;
    paymentType: 'BANK' | 'MOBILE' | 'CASH';
    roleScope: 'customer' | 'driver';
    title: string;
    whoPaidName: string;
    whoPaidPhoto: string;
    whoPaidRole: 'Customer' | 'Driver' | 'Company';
    whoPaidCountryName: string;
    whoPaidFlag: string;
    whoReceivedName: string;
    whoReceivedMobile?: string;
    whoReceivedEmail?: string;
    whoReceivedIdNumber?: string;
    whoReceivedPhoto: string;
    whoReceivedRole: 'Driver' | 'Customer' | 'Company HQ' | 'Mobile Account';
    whoReceivedCountryName: string;
    whoReceivedFlag: string;
    bankName: string;
    bankAccount: string;
    amountAed: number;
    dateLabel: string;
    sortMs: number;
    status: string;
    withdrawTxId?: string;
    withdrawScope?: 'customer' | 'driver';
    orderId?: string;
  }

  const isMobileAccountProviderName = (name?: string | null) =>
    /apple|paytm|upi|jazzcash|easypaisa|bkash|nagad|gcash|maya|stc|urpay|e&|vodafone|instapay|monzo|zelle|venmo|mobile/i.test(
      name || ''
    );

  const parseBankAccountFromOrder = (paymentMethod: string, paymentLabel: string, fallbackCountryCode = 'ae') => {
    const fallbackBank = getCountryBankingConfig(fallbackCountryCode).defaultBank;
    if (paymentMethod === 'cash') {
      return {
        bankName: 'Cash Payment (No Bank)',
        bankAccount: 'Hand-to-Hand Cash Paid to Driver',
      };
    }
    const parenMatch = paymentLabel.match(/\(([^)]+)\)/);
    if (parenMatch) {
      const inner = parenMatch[1];
      const parts = inner.split('••••');
      if (parts.length === 2) {
        return {
          bankName: parts[0].trim(),
          bankAccount: `Account / Card •••• ${parts[1].trim()}`,
        };
      }
      const dotParts = inner.split('·');
      if (dotParts.length === 2) {
        return {
          bankName: dotParts[0].trim(),
          bankAccount: `Mobile Account: ${dotParts[1].trim()}`,
        };
      }
      return { bankName: inner.trim(), bankAccount: paymentLabel };
    }
    if (paymentMethod === 'mobile_account') {
      const mCfg = getCountryBankingConfig(fallbackCountryCode);
      return {
        bankName: `Mobile Account (${mCfg.defaultMobileAccount})`,
        bankAccount: paymentLabel || mCfg.defaultMobilePlaceholder,
      };
    }
    if (paymentMethod === 'apple') {
      return {
        bankName: `Apple Pay (${defaultBankCard?.bank || fallbackBank})`,
        bankAccount: `Linked Card •••• ${defaultBankCard?.last4 || '4820'}`,
      };
    }
    if (paymentMethod === 'wallet') {
      return {
        bankName: `SMART DRIVE Wallet / ${fallbackBank}`,
        bankAccount: `Linked Account •••• ${defaultBankCard?.last4 || '4820'}`,
      };
    }
    return {
      bankName: defaultBankCard?.bank || fallbackBank,
      bankAccount: `Card / Account •••• ${defaultBankCard?.last4 || '4820'}`,
    };
  };

  const fullPaymentEntries: FullPaymentEntry[] = [
    // 1) Order Payments (Customer -> Driver CASH, BANK/Card, and MOBILE_ACCOUNT Payments)
    ...orders.map((ord): FullPaymentEntry => {
      const payer =
        users.find((u) => u.id === ord.customerId) ||
        users.find((u) => u.role === 'customer' && u.name === ord.customerName);
      const receiver =
        users.find((u) => u.id === ord.driverId) ||
        users.find((u) => u.role === 'driver' && u.name === ord.driverName);
      const payerCountry = detectCountryFromPhone(payer?.phone, ord.regionCode || payer?.countryCode || 'ae');
      const receiverCountry = detectCountryFromPhone(receiver?.phone, receiver?.countryCode || ord.regionCode || 'ae');
      const isCash = ord.paymentMethod === 'cash';
      const isMobile = ord.paymentMethod === 'mobile_account';
      const bankInfo = parseBankAccountFromOrder(ord.paymentMethod, ord.paymentLabel || '', payerCountry.countryCode);
      const parsedMs = Date.parse(ord.createdAt || '');
      return {
        id: `pay_ord_${ord.id}`,
        paymentType: isCash ? 'CASH' : isMobile ? 'MOBILE' : 'BANK',
        roleScope: 'customer',
        title: isCash
          ? `Cash Trip Payment · #${ord.id}`
          : isMobile
            ? `Mobile Account Trip Payment · #${ord.id}`
            : `Bank/Card Trip Payment · #${ord.id}`,
        whoPaidName: payer?.name || ord.customerName,
        whoPaidPhoto: payer?.photo || IMAGES.customerAvatar,
        whoPaidRole: 'Customer',
        whoPaidCountryName: payerCountry.name,
        whoPaidFlag: payerCountry.flag,
        whoReceivedName: receiver?.name || ord.driverName,
        whoReceivedPhoto: receiver?.photo || IMAGES.driverAvatar,
        whoReceivedRole: 'Driver',
        whoReceivedCountryName: receiverCountry.name,
        whoReceivedFlag: receiverCountry.flag,
        bankName: bankInfo.bankName,
        bankAccount: bankInfo.bankAccount,
        amountAed: Number(ord.totalAmount || 0),
        dateLabel: formatPaymentDate(ord.createdAt, ord.startTime),
        sortMs: Number.isNaN(parsedMs) ? 0 : parsedMs,
        status: ord.status === 'completed' ? 'Paid ✓' : ord.status,
        orderId: ord.id,
      };
    }),
    // 2) Bank & Mobile Account Withdraws & Payouts (BOTH Customer and Driver)
    ...[...customerWithdraws, ...driverTransactions]
      .filter((t) => t.txType === 'Withdraw')
      .map((tx): FullPaymentEntry => {
        const targetUser =
          users.find((u) => u.id === tx.userId) ||
          users.find((u) => u.role === tx.roleScope);
        const receiverCountry = detectCountryFromPhone(targetUser?.phone, targetUser?.countryCode || 'ae');
        const receiverBanking = getCountryBankingConfig(receiverCountry.countryCode);
        const companyCountry = detectCountryFromPhone(companyContact.phone, 'ae');
        const parsedMs = Date.parse(tx.createdAt || '');
        const isMobile = isMobileAccountProviderName(tx.bank);
        return {
          id: `pay_wd_${tx.id}`,
          paymentType: isMobile ? 'MOBILE' : 'BANK',
          roleScope: tx.roleScope,
          title:
            tx.roleScope === 'driver'
              ? `Driver ${isMobile ? 'Mobile Account' : 'Bank'} Payout · ${tx.bank || receiverBanking.defaultBank}`
              : `Customer ${isMobile ? 'Mobile Account' : 'Bank'} Payout · ${tx.bank || receiverBanking.defaultBank}`,
          whoPaidName: `${(masterConfig.appName || 'SMART DRIVE').toUpperCase()} Escrow`,
          whoPaidPhoto: masterConfig.logoUrl || IMAGES.logo,
          whoPaidRole: 'Company',
          whoPaidCountryName: companyCountry.name,
          whoPaidFlag: companyCountry.flag,
          whoReceivedName: targetUser?.name || (tx.roleScope === 'driver' ? 'Driver' : 'Customer'),
          whoReceivedMobile: targetUser?.phone || '',
          whoReceivedEmail: targetUser?.email || '',
          whoReceivedIdNumber:
            ((targetUser as unknown as { idNumber?: string } | undefined)?.idNumber || '').trim(),
          whoReceivedPhoto:
            targetUser?.photo || (tx.roleScope === 'driver' ? IMAGES.driverAvatar : IMAGES.customerAvatar),
          whoReceivedRole: tx.roleScope === 'driver' ? 'Driver' : 'Customer',
          whoReceivedCountryName: receiverCountry.name,
          whoReceivedFlag: receiverCountry.flag,
          bankName: `SMART DRIVE Escrow → ${tx.bank || receiverBanking.defaultBank}`,
          bankAccount: `${isMobile ? 'Mobile Account' : 'To Account / IBAN'}: ${tx.iban || receiverBanking.defaultAccountPlaceholder}`,
          amountAed: Number(tx.amountAed || 0),
          dateLabel: formatPaymentDate(tx.createdAt, tx.subtitle),
          sortMs: Number.isNaN(parsedMs) ? 0 : parsedMs,
          status: tx.status,
          withdrawTxId: tx.id,
          withdrawScope: tx.roleScope,
        };
      }),
    // 3) Direct Mobile Account Sends & Transfers (Customer / Driver Mobile Account Money)
    ...[...customerWithdraws, ...driverTransactions]
      .filter((t) => t.txType === 'Mobile Transfer' && !t.isPositive)
      .map((tx): FullPaymentEntry => {
        const senderUser =
          users.find((u) => u.id === tx.userId) ||
          users.find((u) => u.role === tx.roleScope);
        const senderCountry = detectCountryFromPhone(senderUser?.phone, senderUser?.countryCode || 'ae');
        const recipientMobileClean = String(tx.iban || '').replace(/\D/g, '');
        const matchedRecipient = recipientMobileClean.length >= 7
          ? users.find((u) => String(u.phone || '').replace(/\D/g, '').endsWith(recipientMobileClean.slice(-7)))
          : undefined;
        const recCountry = matchedRecipient
          ? detectCountryFromPhone(matchedRecipient.phone, matchedRecipient.countryCode)
          : detectCountryFromPhone(tx.iban, senderCountry.countryCode);
        const parsedMs = Date.parse(tx.createdAt || '');
        return {
          id: `pay_mob_${tx.id}`,
          paymentType: 'MOBILE',
          roleScope: tx.roleScope,
          title: tx.title || `Mobile Account Transfer · ${tx.bank || 'Mobile Wallet'}`,
          whoPaidName: senderUser?.name || 'Customer',
          whoPaidPhoto: senderUser?.photo || IMAGES.customerAvatar,
          whoPaidRole: tx.roleScope === 'driver' ? 'Driver' : 'Customer',
          whoPaidCountryName: senderCountry.name,
          whoPaidFlag: senderCountry.flag,
          whoReceivedName: matchedRecipient?.name || tx.iban || 'Mobile Account Recipient',
          whoReceivedMobile: matchedRecipient?.phone || tx.iban || '',
          whoReceivedEmail: matchedRecipient?.email || '',
          whoReceivedIdNumber:
            ((matchedRecipient as unknown as { idNumber?: string } | undefined)?.idNumber || '').trim(),
          whoReceivedPhoto: matchedRecipient?.photo || IMAGES.logo,
          whoReceivedRole: 'Mobile Account',
          whoReceivedCountryName: recCountry.name,
          whoReceivedFlag: recCountry.flag,
          bankName: `📱 ${tx.bank || 'Mobile Account'}`,
          bankAccount: `Mobile / UPI ID: ${tx.iban || tx.subtitle}`,
          amountAed: Number(tx.amountAed || 0),
          dateLabel: formatPaymentDate(tx.createdAt, tx.subtitle),
          sortMs: Number.isNaN(parsedMs) ? 0 : parsedMs,
          status: tx.status,
        };
      }),
    // 4) Driver Cash Settlements deposited to Company HQ
    ...driverTransactions
      .filter((t) => t.txType === 'Cash Payment' && t.bank === 'Company Deposit')
      .map((tx): FullPaymentEntry => {
        const drv = users.find((u) => u.id === tx.userId) || users.find((u) => u.role === 'driver');
        const drvCountry = detectCountryFromPhone(drv?.phone, drv?.countryCode || 'ae');
        const companyCountry = detectCountryFromPhone(companyContact.phone, 'ae');
        const parsedMs = Date.parse(tx.createdAt || '');
        return {
          id: `pay_cash_dep_${tx.id}`,
          paymentType: 'CASH',
          roleScope: 'driver',
          title: tx.title || 'Driver Cash Deposited to Company',
          whoPaidName: drv?.name || 'Driver',
          whoPaidPhoto: drv?.photo || IMAGES.driverAvatar,
          whoPaidRole: 'Driver',
          whoPaidCountryName: drvCountry.name,
          whoPaidFlag: drvCountry.flag,
          whoReceivedName: `${(masterConfig.appName || 'SMART DRIVE').toUpperCase()} HQ`,
          whoReceivedPhoto: masterConfig.logoUrl || IMAGES.logo,
          whoReceivedRole: 'Company HQ',
          whoReceivedCountryName: companyCountry.name,
          whoReceivedFlag: companyCountry.flag,
          bankName: 'Cash Settlement (Driver → HQ)',
          bankAccount: 'Hand Cash Deposited to Company',
          amountAed: Number(tx.amountAed || 0),
          dateLabel: formatPaymentDate(tx.createdAt, tx.subtitle),
          sortMs: Number.isNaN(parsedMs) ? 0 : parsedMs,
          status: tx.status,
        };
      }),
  ].sort((a, b) => b.sortMs - a.sortMs);

  const filteredPayments = fullPaymentEntries.filter((p) => {
    if (paymentFilter === 'withdraws') return Boolean(p.withdrawTxId);
    if (paymentFilter === 'bank') return p.paymentType === 'BANK';
    if (paymentFilter === 'mobile') return p.paymentType === 'MOBILE';
    if (paymentFilter === 'cash') return p.paymentType === 'CASH';
    if (paymentFilter === 'customer') return p.roleScope === 'customer';
    if (paymentFilter === 'driver') return p.roleScope === 'driver';
    if (paymentFilter === 'pending') return p.status === 'Pending';
    return true;
  });

  const savedMobileAccounts = savedCards.filter((c) => c.network === 'MOBILE_ACCOUNT');
  const totalBankVolumeAed = fullPaymentEntries
    .filter((p) => p.paymentType === 'BANK')
    .reduce((sum, p) => sum + p.amountAed, 0);
  const totalMobileVolumeAed = fullPaymentEntries
    .filter((p) => p.paymentType === 'MOBILE')
    .reduce((sum, p) => sum + p.amountAed, 0);
  const totalCashVolumeAed = fullPaymentEntries
    .filter((p) => p.paymentType === 'CASH')
    .reduce((sum, p) => sum + p.amountAed, 0);

  // Cash Refund Requests derived views
  const pendingRefundRequests = refundRequests.filter((r) => r.status === 'pending');
  const refundHistoryRequests = refundRequests.filter((r) => r.status !== 'pending');
  const displayedRefundRequests =
    refundTab === 'pending'
      ? pendingRefundRequests
      : refundTab === 'history'
        ? refundHistoryRequests
        : refundRequests;

  const handleApproveRefundByCash = async (refundId: string) => {
    setRefundBusyId(refundId);
    try {
      const res = await approveRefundRequest(refundId, { method: 'cash' });
      if (!res.ok) {
        showToast('Refund Error', res.error || 'Unable to process cash refund.', 'error');
        return;
      }
      if (bankFormRefundId === refundId) setBankFormRefundId(null);
      showToast(
        'Cash Refund Approved ✓',
        res.messageText || 'Refund approved by Cash & notification sent to App + WhatsApp.',
        'success'
      );
    } finally {
      setRefundBusyId(null);
    }
  };

  const handleApproveRefundByBank = async (refundId: string) => {
    if (!refundBankName.trim() || !refundAccountNumber.trim()) {
      showToast('Bank Details Required', 'Enter Bank Name and Account Number before confirming.', 'warning');
      return;
    }
    setRefundBusyId(refundId);
    try {
      const res = await approveRefundRequest(refundId, {
        method: 'bank',
        bankName: refundBankName.trim(),
        accountNumber: refundAccountNumber.trim(),
      });
      if (!res.ok) {
        showToast('Bank Refund Error', res.error || 'Unable to process bank refund.', 'error');
        return;
      }
      setBankFormRefundId(null);
      setRefundBankName('');
      setRefundAccountNumber('');
      showToast(
        'Bank Refund Approved ✓',
        res.messageText || 'Refund approved by Bank & notification sent to App + WhatsApp.',
        'success'
      );
    } finally {
      setRefundBusyId(null);
    }
  };

  // Global Auto Payment System derived metrics & 195-country ledger
  const todayDateStr = new Date().toDateString();
  const successAutoTxs = globalAutoTransactions.filter((t) => t.status === 'Success');
  const pendingAutoTxs = globalAutoTransactions.filter((t) => t.status === 'Pending');
  const approvedRefundOutAed = refundHistoryRequests.reduce((s, r) => s + Number(r.amountAed || 0), 0);
  const totalAutoInAed = successAutoTxs.reduce((s, t) => s + Number(t.totalAed ?? 0), 0);
  const totalDriverAutoOutAed = successAutoTxs.reduce((s, t) => s + Number(t.driverShareAed ?? 0), 0);
  const totalAdminCommissionAed = successAutoTxs.reduce((s, t) => s + Number(t.adminShareAed ?? 0), 0);
  // Global Account Balance = Total Settled Customer Payments - Auto Driver Payouts - Approved Refunds
  const netGlobalAccountBalanceAed = Number(
    Math.max(0, totalAutoInAed - totalDriverAutoOutAed - approvedRefundOutAed).toFixed(2)
  );
  const displayGlobalBalanceAed = Number(
    Math.max(netGlobalAccountBalanceAed, totalAdminCommissionAed - approvedRefundOutAed).toFixed(2)
  );

  const todayInAed = Number(
    successAutoTxs
      .filter((t) => new Date(t.createdAt).toDateString() === todayDateStr)
      .reduce((s, t) => s + Number(t.totalAed ?? 0), 0)
      .toFixed(2)
  );
  const todayAutoPayoutOutAed = successAutoTxs
    .filter((t) => new Date(t.createdAt).toDateString() === todayDateStr)
    .reduce((s, t) => s + Number(t.driverShareAed ?? 0), 0);
  const todayRefundOutAed = refundHistoryRequests
    .filter((r) => new Date(r.resolvedAt || r.createdAt).toDateString() === todayDateStr)
    .reduce((s, r) => s + Number(r.amountAed ?? 0), 0);
  const todayOutAed = Number((todayAutoPayoutOutAed + todayRefundOutAed).toFixed(2));
  const pendingAutoPayoutAed = Number(
    pendingAutoTxs.reduce((s, t) => s + Number(t.driverShareAed ?? 0), 0).toFixed(2)
  );

  const filteredGlobalAutoTxs = globalAutoTransactions.filter((t) =>
    globalTxFilter === 'all' ? true : t.status === globalTxFilter
  );

  const countryLedgerRows = ALL_COUNTRIES.map((country) => {
    const matchingTxs = globalAutoTransactions.filter(
      (tx) => tx.countryCode?.toLowerCase() === country.countryCode.toLowerCase()
    );
    const matchingSuccess = matchingTxs.filter((tx) => tx.status === 'Success');
    const matchingRefunds = refundHistoryRequests.filter((r) => {
      const detected = detectCountryFromPhone(r.requesterPhone, 'ae');
      return detected.countryCode.toLowerCase() === country.countryCode.toLowerCase();
    });
    const countryInAed = matchingSuccess.reduce((s, tx) => s + Number(tx.totalAed ?? 0), 0);
    const countryDriverOutAed = matchingSuccess.reduce((s, tx) => s + Number(tx.driverShareAed ?? 0), 0);
    const countryRefundOutAed = matchingRefunds.reduce((s, r) => s + Number(r.amountAed ?? 0), 0);
    const countryOutAed = countryDriverOutAed + countryRefundOutAed;
    const countryCommissionAed = matchingSuccess.reduce((s, tx) => s + Number(tx.adminShareAed ?? 0), 0);
    const pendingCount = matchingTxs.filter((tx) => tx.status === 'Pending').length;
    return {
      country,
      txCount: matchingTxs.length,
      pendingCount,
      inAed: Number(countryInAed.toFixed(2)),
      outAed: Number(countryOutAed.toFixed(2)),
      commissionAed: Number(countryCommissionAed.toFixed(2)),
    };
  });

  const activeCountryCount = countryLedgerRows.filter((row) => row.txCount > 0 || row.outAed > 0).length;
  const filteredCountryLedger = countryLedgerRows.filter((row) => {
    if (showOnlyActiveCountries && row.txCount === 0 && row.outAed === 0) return false;
    const q = countrySearchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      row.country.name.toLowerCase().includes(q) ||
      row.country.code.toLowerCase().includes(q) ||
      row.country.symbol.toLowerCase().includes(q) ||
      row.country.countryCode.toLowerCase().includes(q)
    );
  });

  const openMasterControl = (tab: MasterControlTab = 'vat-prices') => {
    setDraftConfig(JSON.parse(JSON.stringify(masterConfig)));
    setMasterTab(tab);
    setActiveModule('master-control');
  };

  const openFleetVehiclesControl = () => {
    setDraftConfig(JSON.parse(JSON.stringify(masterConfig)));
    setActiveModule('fleet-vehicles');
  };

  const updateDraftVehicleField = (
    vid: VehicleTypeId,
    patch: Partial<{
      name: string;
      shortName: string;
      eta: string;
      photo: string;
      baseFareAed: number;
      perKmAed: number;
      active: boolean;
    }>
  ) => {
    const resolved = getResolvedVehicleSpec(vid, draftConfig.vehiclePricing);
    const current = draftConfig.vehiclePricing?.[vid] || {
      name: resolved.name,
      shortName: resolved.shortName,
      eta: resolved.eta,
      photo: resolved.photo,
      baseFareAed: resolved.baseFareAed,
      perKmAed: resolved.perKmAed,
      active: resolved.active,
    };
    setDraftConfig((prev) => ({
      ...prev,
      vehiclePricing: {
        ...prev.vehiclePricing,
        [vid]: { ...current, ...patch },
      },
    }));
  };

  const handleSaveFleetVehicles = async () => {
    setFleetSaving(true);
    try {
      await updateMasterConfig({
        vehiclePricing: draftConfig.vehiclePricing,
        vehicleCommissions: draftConfig.vehicleCommissions,
      });
      setActiveModule(null);
      showToast(
        'All 6 Vehicles Saved to Database ✓',
        'Photos, Names, Prices/KM, ETA, Base Fare & ON/OFF status synced live.',
        'success'
      );
    } finally {
      setFleetSaving(false);
    }
  };

  const handleSaveMasterConfig = async () => {
    await updateMasterConfig(draftConfig);
    updateAdminReferralAmounts(
      {
        customerAmount:
          draftConfig.customerReferralBonusAed ?? draftConfig.referralBonusAed ?? 25,
        partnerAmount:
          draftConfig.partnerReferralBonusAed ?? draftConfig.referralBonusAed ?? 60,
        customerWelcomeAmount: draftConfig.welcomeBonusAed ?? 20,
      },
      { syncServer: false }
    );
    setActiveModule(null);
    showToast(
      'App Master Config Saved ✓',
      `VAT ${draftConfig.vatPct}%, Colors, Prices & Referral Amounts synced across the whole app.`,
      'success'
    );
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraftConfig((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const resolvedDraftHeaderMedia: HeaderMediaConfig = {
    ...DEFAULT_HEADER_MEDIA,
    ...(draftConfig.headerMedia || {}),
  };

  const updateHeaderMediaDraft = (patch: Partial<HeaderMediaConfig>) => {
    setDraftConfig((prev) => ({
      ...prev,
      headerMedia: {
        ...DEFAULT_HEADER_MEDIA,
        ...(prev.headerMedia || {}),
        ...patch,
      },
    }));
  };

  const handleHeaderMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'video' | 'poster'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (kind === 'video') setHeaderVideoUploading(true);
    else setHeaderPosterUploading(true);
    try {
      const res = await fetch('/api/admin/upload-ad-media', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
          'X-File-Name': encodeURIComponent(file.name || (kind === 'video' ? 'header_video.mp4' : 'header_poster.jpg')),
        },
        body: file,
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        if (kind === 'video') {
          updateHeaderMediaDraft({ videoUrl: data.url, mode: 'video', autoplay: true });
          showToast('Header Video Uploaded ✓', 'Click SAVE & APPLY ALL CHANGES to push live.', 'success');
        } else {
          updateHeaderMediaDraft({ posterUrl: data.url });
          showToast('Header Poster Photo Uploaded ✓', 'Click SAVE & APPLY ALL CHANGES to push live.', 'success');
        }
      } else if (kind === 'poster' && file.size <= 4 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            updateHeaderMediaDraft({ posterUrl: reader.result });
            showToast('Header Photo Loaded ✓', 'Click SAVE & APPLY ALL CHANGES to push live.', 'success');
          }
        };
        reader.readAsDataURL(file);
      } else {
        showToast('Upload Failed', data.error || 'Could not upload media file.', 'error');
      }
    } catch {
      showToast('Upload Error', 'Network error while uploading header media.', 'error');
    } finally {
      if (kind === 'video') setHeaderVideoUploading(false);
      else setHeaderPosterUploading(false);
    }
  };

  const clearNewAdBlobUrl = () => {
    if (adPreviewBlobRef.current) {
      URL.revokeObjectURL(adPreviewBlobRef.current);
      adPreviewBlobRef.current = null;
    }
  };

  const handleDeleteNewAdMedia = () => {
    adMediaSeqRef.current += 1;
    clearNewAdBlobUrl();
    setNewAdMediaUrl('');
    setNewAdPreviewUrl('');
    setNewAdMediaType('photo');
    setAdMediaUploading(false);
  };

  const handleAdMediaSelected = async (file?: File) => {
    if (!file) return;
    const seq = ++adMediaSeqRef.current;
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg|3gp)$/i.test(file.name);
    const detectedType: 'photo' | 'video' = isVideo ? 'video' : 'photo';

    clearNewAdBlobUrl();
    const localBlobUrl = URL.createObjectURL(file);
    adPreviewBlobRef.current = localBlobUrl;

    setNewAdMediaType(detectedType);
    setNewAdPreviewUrl(localBlobUrl);
    setNewAdMediaUrl('');
    setAdMediaUploading(true);

    try {
      const res = await fetch('/api/admin/upload-ad-media', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
          'X-File-Name': encodeURIComponent(file.name || (isVideo ? 'ad_video.mp4' : 'ad_photo.jpg')),
        },
        body: file,
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; mediaType?: 'photo' | 'video'; error?: string };
      if (seq !== adMediaSeqRef.current) return;

      if (res.ok && data.url) {
        setNewAdMediaUrl(data.url);
        setNewAdMediaType(data.mediaType || detectedType);
      } else if (!isVideo && file.size <= 4 * 1024 * 1024) {
        // Fallback for smaller photos if needed
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
        if (seq !== adMediaSeqRef.current) return;
        if (dataUrl) {
          setNewAdMediaUrl(dataUrl);
        } else {
          showToast('Upload Failed', data.error || 'Could not upload selected file.', 'error');
        }
      } else {
        showToast('Upload Failed', data.error || 'Could not upload media file.', 'error');
      }
    } catch {
      if (seq === adMediaSeqRef.current) {
        showToast('Upload Error', 'Network error while uploading photo/video.', 'error');
      }
    } finally {
      if (seq === adMediaSeqRef.current) {
        setAdMediaUploading(false);
      }
    }
  };

  const handleAddSponsoredAd = async () => {
    if (adMediaUploading) {
      showToast('Please Wait', 'Photo/Video is still finishing upload.', 'info');
      return;
    }
    if (!newAdTitle.trim()) {
      showToast('Title Required', 'Enter New Ad Title before clicking ADD.', 'warning');
      return;
    }
    setAdAdding(true);
    try {
      const hasUploadedMedia = Boolean(newAdMediaUrl);
      const slideType: 'photo' | 'video' = hasUploadedMedia ? newAdMediaType : 'photo';
      const newSlide: AdSlide = {
        id: `ad_${Date.now()}`,
        type: slideType,
        duration: slideType === 'video' ? 10000 : 5000,
        tag: slideType === 'video' ? 'Sponsored Video' : 'Admin Promo',
        tagColor: slideType === 'video' ? 'text-emerald-400' : 'text-orange',
        title: newAdTitle.trim(),
        text: newAdText.trim() || 'Special cargo rate active now.',
        mediaUrl: newAdMediaUrl || IMAGES.pickup1Ton,
        btnText: 'Book Now',
        country: 'all',
        active: true,
      };
      const nextAds = [newSlide, ...draftConfig.ads];
      setDraftConfig((prev) => ({
        ...prev,
        showAdsBox: true,
        ads: nextAds,
      }));
      await updateMasterConfig({ ads: nextAds, showAdsBox: true });

      setNewAdTitle('');
      setNewAdText('');
      handleDeleteNewAdMedia();
      showToast(
        'Ad LIVE on Home Page ✓',
        `"${newSlide.title}" (${slideType === 'video' ? 'Video Auto-Loop' : 'Photo 5s'}) is now live on Sponsored Ad Slides!`,
        'success'
      );
    } finally {
      setAdAdding(false);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(newPinInput.trim())) {
      showToast('Invalid PIN Format', 'New PIN must be 4 to 8 numeric digits.', 'warning');
      return;
    }
    setPinBusy(true);
    try {
      const res = await fetch('/api/admin/change-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldPin: oldPinInput.trim(), newPin: newPinInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('PIN Update Failed', data.error || 'Current PIN incorrect.', 'error');
        return;
      }
      setChangePinOpen(false);
      setOldPinInput('');
      setNewPinInput('');
      showToast('Master Admin PIN Updated ✓', 'New PIN is active immediately.', 'success');
    } finally {
      setPinBusy(false);
    }
  };

  const openChangeMobileModal = () => {
    setNewAdminMobile('');
    setMobileOtpSent(false);
    setMobileSentPhoneE164('');
    mobileOtpConfirmRef.current = null;
    setMobileOtpCode('');
    setMobileOtpVerified(false);
    setMobileChangeToken('');
    setMobileError('');
    setChangeMobileOpen(true);
  };

  const handleSendNewMobileOtp = async () => {
    if (!newAdminMobile.trim() || newAdminMobile.replace(/\D/g, '').length < 7) {
      setMobileError('Enter a valid new +mobile number (at least 7 digits).');
      return;
    }
    setMobileBusy(true);
    setMobileError('');
    try {
      const res = await fetch('/api/admin/change-mobile/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newMobile: newAdminMobile.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMobileError(data.error || 'Could not validate new mobile number.');
        return;
      }

      const e164Phone = formatToE164('+971', newAdminMobile.trim());
      const smsRes = await sendFirebasePhoneOtp({
        phoneE164: e164Phone,
        containerId: 'admin-mobile-recaptcha-container',
        overrideConfig: firebaseWebConfig,
      });
      if (!smsRes.ok || !smsRes.confirmationResult) {
        setMobileError(smsRes.error || 'Could not send Firebase SMS OTP.');
        return;
      }

      mobileOtpConfirmRef.current = smsRes.confirmationResult;
      setMobileSentPhoneE164(e164Phone);
      setMobileOtpSent(true);
      setMobileOtpVerified(false);
      setMobileChangeToken('');
      setMobileOtpCode('');
      showToast('SMS OTP Sent ✓', `Real Firebase SMS OTP sent to ${e164Phone}.`, 'success');
    } catch {
      setMobileError('Error sending Firebase SMS OTP.');
    } finally {
      setMobileBusy(false);
    }
  };

  const handleVerifyNewMobileOtp = async () => {
    if (!/^\d{6}$/.test(mobileOtpCode.trim())) {
      setMobileError('Enter the 6-digit SMS OTP code first.');
      return;
    }
    setMobileBusy(true);
    setMobileError('');
    try {
      const fbConfirm = await confirmFirebasePhoneOtp(mobileOtpConfirmRef.current, mobileOtpCode.trim());
      if (!fbConfirm.ok || !fbConfirm.idToken) {
        setMobileError(fbConfirm.error || 'Firebase SMS OTP verification failed.');
        return;
      }

      const res = await fetch('/api/admin/change-mobile/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newMobile: fbConfirm.user?.phoneNumber || newAdminMobile.trim(),
          firebaseIdToken: fbConfirm.idToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMobileError(data.error || 'OTP verification failed.');
        return;
      }
      clearRecaptchaVerifier();
      mobileOtpConfirmRef.current = null;
      setMobileOtpVerified(true);
      setMobileChangeToken(data.mobileChangeToken || '');
      showToast('OTP Verified ✓', 'Click SAVE to update Admin Mobile Number everywhere.', 'success');
    } catch {
      setMobileError('Server error verifying OTP.');
    } finally {
      setMobileBusy(false);
    }
  };

  const handleSaveNewAdminMobile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mobileOtpVerified || !mobileChangeToken) {
      setMobileError('Please verify OTP before saving the new mobile number.');
      return;
    }
    setMobileBusy(true);
    setMobileError('');
    try {
      const res = await fetch('/api/admin/change-mobile/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newMobile: newAdminMobile.trim(),
          mobileChangeToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMobileError(data.error || 'Could not update Admin mobile number.');
        return;
      }
      if (data.masterAdmin) {
        setMasterAdmin(data.masterAdmin);
        if (adminSession?.type === 'super_admin') {
          setAdminSession({ ...adminSession, mobile: data.masterAdmin.mobile });
        }
      }
      await refreshBootstrap();
      setChangeMobileOpen(false);
      showToast(
        'Admin Mobile Updated ✓',
        `Super Admin Mobile is now ${data.masterAdmin?.mobile || newAdminMobile.trim()} everywhere.`,
        'success'
      );
    } catch {
      setMobileError('Server error saving Admin mobile number.');
    } finally {
      setMobileBusy(false);
    }
  };

  const handleCreateManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mgrName.trim() || !mgrMobile.trim() || !/^\d{4,8}$/.test(mgrPin.trim())) {
      showToast('Check Manager Details', 'Enter Name, Mobile, and 4–8 digit numeric PIN.', 'warning');
      return;
    }
    setMgrBusy(true);
    try {
      const res = await createManager({
        name: mgrName.trim(),
        mobile: mgrMobile.trim(),
        pin: mgrPin.trim(),
        permissions: mgrPerms,
      });
      if (!res.ok) {
        showToast('Manager Error', res.error || 'Could not create Manager.', 'error');
        return;
      }
      setMgrName('');
      setMgrMobile('');
      setMgrPin('');
      showToast('Manager Account Created ✓', 'Manager can now login using Mobile + PIN.', 'success');
    } finally {
      setMgrBusy(false);
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateCompanyContact({
      phone: contactPhone,
      email: contactEmail,
      whatsapp: contactWa,
      address: contactAddress,
    });
    setActiveModule(null);
    showToast('Company Contact Synced ✓', 'Updated live across Customer & Driver portals.', 'success');
  };

  const lightHeader = isLightHeaderOverlay(masterConfig.headerMedia, 'admin');

  return (
    <div className="min-h-screen bg-slate-100 text-light-on-surface font-body antialiased flex flex-col justify-between pb-24">
      <header
        className={`px-4 pt-3.5 pb-3.5 shadow-md relative z-40 overflow-hidden border-b ${
          lightHeader ? 'text-navy border-slate-200' : 'text-white border-transparent'
        }`}
      >
        <HeaderMediaBackground target="admin" />

        <div className="max-w-md mx-auto relative z-10 flex flex-col items-center text-center">
          <MainMenuButton lightHeader={lightHeader} className="absolute top-0 left-0" />

          <button
            type="button"
            onClick={() => navigate('customer-home')}
            className={`absolute top-0 right-0 w-8 h-8 rounded-lg flex items-center justify-center shadow cursor-pointer ${
              lightHeader
                ? 'bg-white/90 hover:bg-white text-orange border border-navy/20'
                : 'bg-slate-900/50 hover:bg-slate-900/75 text-orange border border-white/15'
            }`}
            title="Exit to Home"
          >
            <span className="material-symbols-outlined text-lg">home</span>
          </button>

          <div className="w-14 h-14 rounded-2xl bg-white p-1 shadow-md flex items-center justify-center overflow-hidden border-2 border-orange/70">
            <SmartImage
              src={masterConfig.logoUrl || IMAGES.logo}
              alt={(masterConfig.appName || 'SMART DRIVE').toUpperCase()}
              className="w-full h-full object-contain rounded-xl"
              fallbackText="SD"
            />
          </div>
          <div className="flex items-center justify-center gap-1.5 mt-2">
            <h1
              className={`font-headline text-lg font-extrabold leading-none tracking-wide uppercase ${
                lightHeader ? 'text-navy drop-shadow-[0_1px_2px_rgba(255,255,255,0.95)]' : 'text-white drop-shadow-sm'
              }`}
            >
              {(masterConfig.appName || 'SMART DRIVE').toUpperCase()}
            </h1>
            <span className="text-[9px] bg-orange text-white font-bold px-1.5 py-0.5 rounded uppercase font-mono shadow-xs">
              {isManager ? 'MANAGER' : 'SUPER ADMIN'}
            </span>
          </div>
          <p
            className={`font-body text-[10px] tracking-wide uppercase font-bold mt-1 ${
              lightHeader
                ? 'text-orange-dark bg-white/85 px-2.5 py-0.5 rounded-full border border-orange/25 shadow-2xs'
                : 'text-orange drop-shadow-sm'
            }`}
          >
            {isManager ? 'Manager Operations' : 'Admin Master Control'} • VAT {vatPct}% • Comm {commissionPct}%
          </p>
          {(() => {
            const anyShown =
              balanceVisibility.showPartnerBalance ||
              balanceVisibility.showCustomerBalance ||
              balanceVisibility.showCompanyBalance;
            return (
              <button
                type="button"
                onClick={() => {
                  const nextVisible = !anyShown;
                  setBalanceVisibilityControl({
                    showPartnerBalance: nextVisible,
                    showCustomerBalance: nextVisible,
                    showCompanyBalance: nextVisible,
                  });
                  showToast(
                    'Balance Visibility',
                    nextVisible
                      ? 'All sub-app balances set to SHOW.'
                      : 'All sub-app balances set to HIDE.',
                    'info'
                  );
                }}
                className={`mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold shadow-xs cursor-pointer transition-colors ${
                  anyShown
                    ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-rose-600 hover:bg-rose-700 border-rose-700 text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]">
                  {anyShown ? 'visibility' : 'visibility_off'}
                </span>
                <span>All Sub-App Balances: {anyShown ? 'SHOW' : 'HIDE'}</span>
              </button>
            );
          })()}
        </div>
      </header>

      <main className="flex-1 p-4 space-y-3.5 max-w-md mx-auto w-full">
        {/* ADMIN / MANAGER PROFILE CARD */}
        <section className="bg-white rounded-2xl p-3.5 shadow-sm border-2 border-navy space-y-2.5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2 gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-navy text-white flex items-center justify-center font-headline text-base font-bold shrink-0">
                {isManager ? 'MG' : 'SA'}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <strong className="font-headline font-bold text-navy text-sm">
                    {isManager && adminSession ? adminSession.name : masterAdmin.name}
                  </strong>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded font-mono bg-emerald-100 text-emerald-800">
                    {isManager ? 'Manager Access ✓' : 'Main Control ✓'}
                  </span>
                </div>
                <span className="text-[11px] text-slate-600 block truncate">
                  {isManager && adminSession ? adminSession.mobile : masterAdmin.mobile} • Last Login: {adminLastLogin}
                </span>
              </div>
            </div>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setActiveModule('managers')}
                className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 text-navy border border-slate-300 rounded-lg font-headline font-bold text-[10px] flex items-center gap-1 shrink-0 cursor-pointer"
                title="Manage Managers"
              >
                <span className="material-symbols-outlined text-sm text-orange">manage_accounts</span>
                <span>Managers ({managers.length})</span>
              </button>
            )}
          </div>

          {isSuperAdmin ? (
            <div className="flex flex-col gap-2 text-[11px]">
              <button
                type="button"
                onClick={openChangeMobileModal}
                className="w-full py-2.5 px-3 bg-navy hover:bg-navy-dark text-white rounded-lg font-headline font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span className="material-symbols-outlined text-sm text-orange">smartphone</span>
                <span>CHANGE MOBILE NUMBER</span>
              </button>
              <button
                type="button"
                onClick={() => setChangePinOpen(true)}
                className="w-full py-2.5 px-3 bg-orange hover:bg-orange-dark text-white rounded-lg font-headline font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span className="material-symbols-outlined text-sm">pin</span>
                <span>CHANGE PIN</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {MANAGER_PERMISSION_LABELS.filter((p) => perms[p.key]).map((p) => (
                  <span
                    key={p.key}
                    className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200"
                  >
                    ✓ {p.label}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-navy font-headline text-[11px] font-bold cursor-pointer"
              >
                Switch Admin / Manager Account
              </button>
            </div>
          )}
        </section>

        {/* SUPER ADMIN MAIN CONTROL SECTION */}
        {isSuperAdmin && (
          <>
            {/* KPI STRIP */}
            <div className="bg-gradient-to-r from-navy to-navy-dark text-white p-3.5 rounded-2xl shadow-md space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-300 block">Platform Gross Volume</span>
                  <strong className="font-headline font-extrabold text-xl text-white font-mono">
                    {formatAmount(orders.reduce((s, o) => s + o.totalAmount, 0) + 1428950)}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-orange block">VAT &amp; Comm</span>
                  <strong className="font-headline font-extrabold text-sm text-orange font-mono">
                    VAT {vatPct}% • {commissionPct}% Comm
                  </strong>
                </div>
              </div>
              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="text-amber-200 font-semibold">Live Drivers Cash In Hand:</span>
                <strong className="font-mono text-amber-300 font-black">{formatAmount(totalCashInHand)}</strong>
              </div>
            </div>

            {/* FULL APP MASTER CONTROL BANNER */}
            <section className="bg-gradient-to-r from-orange to-orange-dark text-white rounded-2xl p-4 shadow-md space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <strong className="font-headline text-sm font-black block uppercase">
                    App Master Control Center
                  </strong>
                  <span className="text-[11px] text-white/90">
                    VAT %, Prices, Logo, Colors, Ads, Feature Boxes &amp; Bonuses
                  </span>
                </div>
                <span className="material-symbols-outlined text-2xl">tune</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-[10px] font-headline font-bold">
                <button
                  type="button"
                  onClick={() => openMasterControl('vat-prices')}
                  className="py-2 rounded-lg bg-white text-navy shadow cursor-pointer"
                >
                  VAT ({vatPct}%)
                </button>
                <button
                  type="button"
                  onClick={() => openMasterControl('branding')}
                  className="py-2 rounded-lg bg-navy text-white shadow cursor-pointer"
                >
                  Logo/Colors
                </button>
                <button
                  type="button"
                  onClick={() => openMasterControl('boxes')}
                  className="py-2 rounded-lg bg-navy text-white shadow cursor-pointer"
                >
                  Boxes/Ads
                </button>
                <button
                  type="button"
                  onClick={() => openMasterControl('bonuses')}
                  className="py-2 rounded-lg bg-navy text-white shadow cursor-pointer"
                >
                  Bonuses
                </button>
              </div>
              <button
                type="button"
                onClick={() => openMasterControl('header-video')}
                className="w-full py-2 px-3 rounded-xl bg-slate-950/85 hover:bg-slate-950 text-white border border-white/20 flex items-center justify-between text-[11px] font-headline font-bold cursor-pointer shadow-sm"
              >
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-orange">smart_display</span>
                  <span>Header Video &amp; Overlay Controls</span>
                </span>
                <span className="text-[9px] font-mono bg-orange px-2 py-0.5 rounded uppercase">
                  {(masterConfig.headerMedia?.mode || 'video') === 'video'
                    ? 'Video Autoplay ON'
                    : (masterConfig.headerMedia?.mode || 'video') === 'photo'
                      ? 'Photo Mode'
                      : 'Solid Mode'}
                </span>
              </button>
            </section>

            {/* NEW MASTER CONTROL BOXES: CASH REFUND REQUESTS + GLOBAL AUTO PAYMENT SYSTEM */}
            <div className="grid grid-cols-1 gap-3">
              {/* BOX 1: CASH REFUND REQUESTS */}
              <section className="bg-white rounded-2xl p-4 border-2 border-red-400/70 shadow-sm space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-xl">currency_exchange</span>
                    </div>
                    <div>
                      <strong className="font-headline text-sm text-navy font-black block">
                        Cash Refund Requests
                      </strong>
                      <span className="text-[10px] text-slate-500 block">
                        Customer &amp; Driver Refunds • Approve by CASH or BANK
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-full font-mono shrink-0 ${
                      pendingRefundRequests.length > 0
                        ? 'bg-red-600 text-white'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {pendingRefundRequests.length} Pending
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[10px] text-center">
                  <div className="p-2 rounded-lg bg-red-50 border border-red-200">
                    <span className="text-red-700 block font-semibold">Pending</span>
                    <strong className="font-mono font-black text-red-900 text-xs">
                      {pendingRefundRequests.length} Requests
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
                    <span className="text-emerald-700 block font-semibold">Refunded</span>
                    <strong className="font-mono font-black text-emerald-900 text-xs">
                      {refundHistoryRequests.length} Done
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-slate-600 block font-semibold">Total Paid Out</span>
                    <strong className="font-mono font-black text-navy text-xs">
                      {formatAmount(approvedRefundOutAed, 0)}
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setRefundTab(pendingRefundRequests.length > 0 ? 'pending' : 'history');
                    setActiveModule('refunds');
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline font-bold text-xs flex items-center justify-between shadow-sm cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm text-orange">payments</span>
                    <span>Open Cash Refund Requests &amp; History</span>
                  </span>
                  <span className="material-symbols-outlined text-sm">arrow_forward</span>
                </button>
              </section>

              <AdminBalanceVisibilityControlCard
                onNotify={(msg) => showToast('Balance Visibility Control', msg, 'info')}
                compact
              />

              {/* BOX 2: GLOBAL AUTO PAYMENT SYSTEM */}
              <section className="bg-gradient-to-br from-navy to-slate-900 text-white rounded-2xl p-4 border-2 border-emerald-400/70 shadow-md space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-xl">public</span>
                    </div>
                    <div>
                      <strong className="font-headline text-sm text-white font-black block">
                        Global Auto Payment System
                      </strong>
                      <span className="text-[10px] text-emerald-300 block">
                        Auto {commissionPct}% Admin ➜ Auto {100 - commissionPct}% Driver Wallet · {ALL_COUNTRIES.length} Countries
                      </span>
                    </div>
                  </div>
                  <span className="text-[9px] font-bold px-2 py-1 rounded-full bg-emerald-500 text-white font-mono shrink-0">
                    AUTO ON ✓
                  </span>
                </div>

                {/* Global Account Dashboard Mini Preview */}
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <div className="p-2 rounded-xl bg-white/10 border border-white/15">
                    <span className="text-slate-300 block">Total Global Balance</span>
                    <strong className="font-mono font-black text-emerald-300 text-sm">
                      {formatAmount(displayGlobalBalanceAed)}
                    </strong>
                  </div>
                  <div className="p-2 rounded-xl bg-white/10 border border-white/15">
                    <span className="text-slate-300 block">Pending Auto Payouts</span>
                    <strong className="font-mono font-black text-amber-300 text-sm">
                      {pendingAutoTxs.length} ({formatAmount(pendingAutoPayoutAed, 0)})
                    </strong>
                  </div>
                  <div className="p-2 rounded-xl bg-white/10 border border-white/15">
                    <span className="text-slate-300 block">Today In</span>
                    <strong className="font-mono font-black text-white text-xs">
                      + {formatAmount(todayInAed)}
                    </strong>
                  </div>
                  <div className="p-2 rounded-xl bg-white/10 border border-white/15">
                    <span className="text-slate-300 block">Today Out</span>
                    <strong className="font-mono font-black text-orange text-xs">
                      - {formatAmount(todayOutAed)}
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setGlobalPayTab('history');
                    setActiveModule('global-auto-pay');
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold text-xs flex items-center justify-between shadow-sm cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm">account_balance</span>
                    <span>Open Global Dashboard &amp; 195 Countries Ledger</span>
                  </span>
                  <span className="material-symbols-outlined text-sm">arrow_forward</span>
                </button>
              </section>

              {/* BOX 3: VEHICLE WISE COMMISSION (ALL 6 VEHICLES INCLUDING RECOVERY & 1.5 TON PICKUP) */}
              <section className="bg-white rounded-2xl p-4 border-2 border-navy/25 shadow-sm space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <strong className="font-headline text-sm text-navy font-black block">
                      Vehicle Wise Commission
                    </strong>
                    <span className="text-[10px] text-slate-500 block">
                      Tap any Vehicle to set separate Commission (0% – 100%)
                    </span>
                  </div>
                  <span className="text-[9px] font-bold px-2 py-1 rounded-full bg-navy text-white font-mono shrink-0">
                    0% – 100%
                  </span>
                </div>

                {/* 6 VEHICLE COMMISSION BOXES (OLD 4 FIRST + RECOVERY 5TH + 1.5 TON 6TH) */}
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'bike' as VehicleTypeId, num: '1.', icon: 'two_wheeler' },
                      { id: 'car' as VehicleTypeId, num: '2.', icon: 'directions_car' },
                      { id: 'pickup1ton' as VehicleTypeId, num: '3.', icon: 'local_shipping' },
                      { id: 'pickup3ton' as VehicleTypeId, num: '4.', icon: 'fire_truck' },
                      { id: 'recovery' as VehicleTypeId, num: '5.', icon: 'car_crash' },
                      { id: 'pickup15ton' as VehicleTypeId, num: '6.', icon: 'airport_shuttle' },
                    ] as const
                  ).map((item) => {
                    const pct = getSavedVehicleComm(item.id);
                    const vSpec = getResolvedVehicleSpec(item.id, masterConfig.vehiclePricing);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openVehicleCommController(item.id)}
                        className={`p-2 rounded-xl border-2 text-center transition-all cursor-pointer flex flex-col items-center justify-between gap-1 ${
                          pct === 0
                            ? 'bg-emerald-50 border-emerald-400 hover:border-orange'
                            : 'bg-slate-50 border-slate-200 hover:border-orange hover:bg-orange/5'
                        }`}
                      >
                        <span className="material-symbols-outlined text-orange text-base leading-none">
                          {item.icon}
                        </span>
                        <span className="font-headline font-bold text-[10px] text-navy leading-tight block truncate w-full">
                          {item.num} {vSpec.shortName}
                        </span>
                        <span
                          className={`text-[10px] font-mono font-black px-1.5 py-0.5 rounded-full ${
                            pct === 0 ? 'bg-emerald-600 text-white' : 'bg-navy text-white'
                          }`}
                        >
                          {pct}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* BOX 3B: FLEET & VEHICLES FULL CONTROL (6 VEHICLES — PHOTO, NAME, PRICE/KM, ETA, BASE FARE, ON/OFF, ORDERS & EARNINGS) */}
              <section className="bg-white rounded-2xl p-4 border-2 border-orange/60 shadow-sm space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-orange/15 text-orange flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-xl">local_shipping</span>
                    </div>
                    <div className="min-w-0">
                      <strong className="font-headline text-sm text-navy font-black block">
                        Vehicles &amp; Fleet Control ({VEHICLE_IDS.length} Vehicles)
                      </strong>
                      <span className="text-[10px] text-slate-500 block">
                        Edit Photo, Name, Price/KM, ETA, Base Fare, ON/OFF, Orders &amp; Earnings
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-mono shrink-0">
                    {VEHICLE_IDS.filter((id) => getResolvedVehicleSpec(id, masterConfig.vehiclePricing).active).length}/
                    {VEHICLE_IDS.length} ON
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  {(['recovery', 'pickup15ton'] as VehicleTypeId[]).map((vid) => {
                    const spec = getResolvedVehicleSpec(vid, masterConfig.vehiclePricing);
                    const vOrders = orders.filter((o) => o.vehicleType === vid);
                    const vEarn = vOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
                    return (
                      <div key={vid} className="p-2 rounded-xl bg-orange/5 border border-orange/30 flex items-center gap-2">
                        <div className="w-16 aspect-video rounded-lg overflow-hidden bg-white border border-slate-200 shrink-0 flex items-center justify-center">
                          <SmartImage src={spec.photo} alt={spec.shortName} className="w-full h-full object-contain object-top" />
                        </div>
                        <div className="min-w-0">
                          <strong className="text-navy block truncate">{spec.shortName}</strong>
                          <span className="text-[9px] font-mono text-orange font-bold block">
                            {formatAmount(spec.perKmAed)}/KM · {spec.eta}
                          </span>
                          <span className="text-[9px] text-slate-600 block">
                            {vOrders.length} Orders · {formatAmount(vEarn, 0)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={openFleetVehiclesControl}
                  className="w-full py-2.5 px-3 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold text-xs flex items-center justify-between shadow-sm cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm">edit_road</span>
                    <span>Manage All 6 Vehicles (Recovery, 1.5 Ton &amp; Fleet)</span>
                  </span>
                  <span className="material-symbols-outlined text-sm">arrow_forward</span>
                </button>
              </section>

              {/* BOX 4: DRIVER SEARCH RADIUS (EDITABLE KM + AUTO-EXPAND +5 KM) */}
              <section className="bg-white rounded-2xl p-4 border-2 border-navy/25 shadow-sm space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-orange/15 text-orange flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-xl">radar</span>
                    </div>
                    <div className="min-w-0">
                      <strong className="font-headline text-sm text-navy font-black block">
                        Driver Search Radius
                      </strong>
                      <span className="text-[10px] text-slate-500 block leading-snug">
                        First searches within <strong>{savedSearchRadiusKm} KM</strong>, then auto-expands{' '}
                        <strong>{savedSearchRadiusKm + 5} KM, {savedSearchRadiusKm + 10} KM</strong>...
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-black px-2.5 py-1 rounded-full bg-navy text-white shrink-0">
                    {savedSearchRadiusKm} KM
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold">
                  {[10, 20, 30, 50].map((km) => (
                    <button
                      key={km}
                      type="button"
                      disabled={searchRadiusBusy}
                      onClick={() => void handleSaveSearchRadius(km)}
                      className={`py-1.5 rounded-lg border font-mono cursor-pointer transition-all ${
                        savedSearchRadiusKm === km
                          ? 'bg-orange text-white border-orange shadow-xs'
                          : 'bg-slate-50 text-navy border-slate-200 hover:border-orange'
                      }`}
                    >
                      {km} KM
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSaveSearchRadius();
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="flex-1 flex items-center bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 focus-within:border-orange focus-within:bg-white">
                    <input
                      type="number"
                      min={1}
                      max={500}
                      step={1}
                      value={searchRadiusInput}
                      onChange={(e) => setSearchRadiusInput(e.target.value)}
                      placeholder="20"
                      className="w-full bg-transparent font-mono font-bold text-sm text-navy outline-none"
                    />
                    <span className="text-[11px] font-bold text-slate-500 ml-1 shrink-0">KM</span>
                  </div>
                  <button
                    type="submit"
                    disabled={searchRadiusBusy}
                    className="px-4 py-2 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline font-bold text-xs cursor-pointer shadow-xs disabled:opacity-50 shrink-0"
                  >
                    {searchRadiusBusy ? 'SAVING...' : 'SAVE RADIUS'}
                  </button>
                </form>
              </section>
            </div>

            {/* REAL FIREBASE PHONE AUTH STATUS (SMART-CHOICE-SERVICE-8D858) */}
            <section className="bg-white rounded-2xl p-4 border-2 border-navy/15 shadow-sm space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <strong className="font-headline text-sm text-navy font-black block">
                    Firebase Phone Authentication Active
                  </strong>
                  <span className="text-[10px] text-slate-500 block">
                    Live SMS OTP via project {firebaseWebConfig.projectId} (signInWithPhoneNumber + reCAPTCHA)
                  </span>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 bg-emerald-600 text-white">
                  FIREBASE LIVE ✓
                </span>
              </div>

              {/* Firebase Phone Auth Status & Optional Notification Gateway */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="grid grid-cols-3 gap-1.5 text-[10px] font-semibold">
                  <div className="px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-center">
                    <span className="text-slate-500 block">Provider</span>
                    <strong className="text-navy">Firebase SMS</strong>
                  </div>
                  <div className="px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-center">
                    <span className="text-slate-500 block">Verification</span>
                    <strong className="text-emerald-700">reCAPTCHA ✓</strong>
                  </div>
                  <div className="px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-center">
                    <span className="text-slate-500 block">WhatsApp Alerts</span>
                    <strong className={otpGatewayStatus.whatsappConfigured ? 'text-emerald-700' : 'text-slate-500'}>
                      {otpGatewayStatus.whatsappConfigured ? 'Connected ✓' : 'Optional'}
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={openOtpWhatsappSettings}
                  className="w-full py-2.5 px-3 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline font-bold text-xs flex items-center justify-between shadow-sm cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-base text-orange">phonelink_setup</span>
                    <span>Firebase &amp; Notification Settings</span>
                  </span>
                  <span className="material-symbols-outlined text-sm">arrow_forward</span>
                </button>
              </div>
            </section>

            {/* ZONES, COMPANY CONTACT & LIVE CASH MONITOR BANNERS */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setActiveModule('cash-monitor')}
                className="text-left bg-amber-500 text-navy p-2.5 rounded-xl border border-amber-300 shadow cursor-pointer"
              >
                <strong className="font-headline text-[11px] block">Cash In Hand</strong>
                <span className="text-[10px] font-mono font-black block truncate">{formatAmount(totalCashInHand, 0)}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModule('zones')}
                className="text-left bg-navy text-white p-2.5 rounded-xl border border-blue-400/40 shadow cursor-pointer"
              >
                <strong className="font-headline text-[11px] block">Zones Map</strong>
                <span className="text-[10px] text-slate-300">{zones.length} Zones</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setContactPhone(companyContact.phone);
                  setContactEmail(companyContact.email);
                  setContactWa(companyContact.whatsapp);
                  setContactAddress(companyContact.address);
                  setActiveModule('company-contact');
                }}
                className="text-left bg-navy text-white p-2.5 rounded-xl border border-orange/40 shadow cursor-pointer"
              >
                <strong className="font-headline text-[11px] block">HQ Contact</strong>
                <span className="text-[10px] text-orange truncate block">Edit Live</span>
              </button>
            </div>
          </>
        )}

        {/* PERMISSION-GATED OPERATIONAL MODULES (SUPER ADMIN SEES ALL; MANAGER SEES ONLY TICKED PAGES) */}
        {isManager && !perms.orders && !perms.payments && !perms.drivers && !perms.customers && !perms.chat && (
          <div className="bg-white rounded-2xl p-5 border-2 border-amber-300 text-center text-xs text-slate-600 space-y-1">
            <strong className="text-navy block font-headline">No Pages Permitted Yet</strong>
            <span>Ask Super Admin to tick Orders, Payments, Drivers, Customers, or Chat for your Manager account.</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {perms.drivers && (
            <button
              type="button"
              onClick={() => {
                setApprovalFilter('driver');
                setActiveModule('approvals');
              }}
              className="text-left bg-white p-3.5 rounded-2xl border-2 border-slate-200 hover:border-orange shadow-sm space-y-2 cursor-pointer"
            >
              <div className="flex justify-between items-center">
                <span className="material-symbols-outlined text-orange">drive_eta</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white font-mono">
                  {drivers.filter((d) => d.approvalStatus === 'pending').length} Pending
                </span>
              </div>
              <strong className="font-headline text-xs text-navy block">Drivers</strong>
              <span className="text-[10px] text-slate-500 block">{drivers.length} Total Drivers</span>
            </button>
          )}

          {perms.customers && (
            <button
              type="button"
              onClick={() => {
                setApprovalFilter('customer');
                setActiveModule('approvals');
              }}
              className="text-left bg-white p-3.5 rounded-2xl border-2 border-slate-200 hover:border-orange shadow-sm space-y-2 cursor-pointer"
            >
              <div className="flex justify-between items-center">
                <span className="material-symbols-outlined text-emerald-600">person</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white font-mono">
                  {customers.filter((c) => c.approvalStatus === 'pending').length} Pending
                </span>
              </div>
              <strong className="font-headline text-xs text-navy block">Customers</strong>
              <span className="text-[10px] text-slate-500 block">{customers.length} Total Customers</span>
            </button>
          )}

          {perms.orders && (
            <button
              type="button"
              onClick={() => {
                setOrderVehicleFilter('all');
                setActiveModule('orders');
              }}
              className="text-left bg-white p-3.5 rounded-2xl border-2 border-slate-200 hover:border-orange shadow-sm space-y-2 cursor-pointer"
            >
              <div className="flex justify-between items-center">
                <span className="material-symbols-outlined text-blue-600">local_shipping</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-mono">
                  {orders.length} Orders
                </span>
              </div>
              <strong className="font-headline text-xs text-navy block">Orders</strong>
              <span className="text-[10px] text-slate-500 block">Invoices, VAT {vatPct}% &amp; Split</span>
            </button>
          )}

          {perms.payments && (
            <button
              type="button"
              onClick={() => setActiveModule('withdraw')}
              className="text-left bg-white p-3.5 rounded-2xl border-2 border-slate-200 hover:border-orange shadow-sm space-y-2 cursor-pointer"
            >
              <div className="flex justify-between items-center">
                <span className="material-symbols-outlined text-amber-600">payments</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-mono">
                  {pendingWithdraws.length > 0 ? `${pendingWithdraws.length} Pending` : `${fullPaymentEntries.length} Tx`}
                </span>
              </div>
              <strong className="font-headline text-xs text-navy block">Payments &amp; Withdraws</strong>
              <span className="text-[10px] text-slate-500 block">Bank, Mobile, Withdraws &amp; Dates</span>
            </button>
          )}

          {perms.chat && (
            <button
              type="button"
              onClick={() => {
                setSelectedChatOrderId((prev) => prev || orders[0]?.id || 'SD-984210');
                setActiveModule('chat');
              }}
              className="text-left bg-white p-3.5 rounded-2xl border-2 border-slate-200 hover:border-orange shadow-sm space-y-2 cursor-pointer"
            >
              <div className="flex justify-between items-center">
                <span className="material-symbols-outlined text-teal-600">chat</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 font-mono">
                  {chats.length} Msgs
                </span>
              </div>
              <strong className="font-headline text-xs text-navy block">Chat</strong>
              <span className="text-[10px] text-slate-500 block">Live Support &amp; Order Chats</span>
            </button>
          )}

          {isSuperAdmin && (
            <>
              <button
                type="button"
                onClick={() => setActiveModule('managers')}
                className="text-left bg-white p-3.5 rounded-2xl border-2 border-navy/30 hover:border-orange shadow-sm space-y-2 cursor-pointer"
              >
                <div className="flex justify-between items-center">
                  <span className="material-symbols-outlined text-navy">manage_accounts</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-navy text-white font-mono">
                    {managers.length} Staff
                  </span>
                </div>
                <strong className="font-headline text-xs text-navy block">Manager Accounts</strong>
                <span className="text-[10px] text-slate-500 block">Create &amp; Tick Permissions</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCommDraft(commissionPct);
                  setCommInputText(String(commissionPct));
                  setActiveModule('earnings');
                }}
                className="text-left bg-white p-3.5 rounded-2xl border-2 border-slate-200 hover:border-orange shadow-sm space-y-2 cursor-pointer"
              >
                <div className="flex justify-between items-center">
                  <span className="material-symbols-outlined text-emerald-600">percent</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono">
                    {commissionPct}% Comm
                  </span>
                </div>
                <strong className="font-headline text-xs text-navy block">Commission Engine</strong>
                <span className="text-[10px] text-slate-500 block">Auto Split Controller</span>
              </button>

              <button
                type="button"
                onClick={openOtpWhatsappSettings}
                className="text-left bg-white p-3.5 rounded-2xl border-2 border-emerald-500/50 hover:border-orange shadow-sm space-y-2 cursor-pointer"
              >
                <div className="flex justify-between items-center">
                  <span className="material-symbols-outlined text-emerald-600">phonelink_setup</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full font-mono ${
                      otpGatewayStatus.whatsappConfigured
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {otpGatewayStatus.whatsappConfigured ? 'WA Live ✓' : 'Setup'}
                  </span>
                </div>
                <strong className="font-headline text-xs text-navy block">OTP &amp; WhatsApp Settings</strong>
                <span className="text-[10px] text-slate-500 block">WhatsApp Number, ID, Token &amp; SMS Key</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModule('referrals')}
                className="text-left bg-white p-3.5 rounded-2xl border-2 border-emerald-500/50 hover:border-orange shadow-sm space-y-2 cursor-pointer"
              >
                <div className="flex justify-between items-center">
                  <span className="material-symbols-outlined text-emerald-600">group_add</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono">
                    {referralLogs.length} Logs
                  </span>
                </div>
                <strong className="font-headline text-xs text-navy block">Referrals (Send &amp; Join)</strong>
                <span className="text-[10px] text-slate-500 block">Customer &amp; Partner Sender + Joiner Data</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModule('audit')}
                className="text-left bg-white p-3.5 rounded-2xl border-2 border-slate-200 hover:border-orange shadow-sm space-y-2 cursor-pointer"
              >
                <div className="flex justify-between items-center">
                  <span className="material-symbols-outlined text-navy">fact_check</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono">
                    Live Sync
                  </span>
                </div>
                <strong className="font-headline text-xs text-navy block">Security Audit</strong>
                <span className="text-[10px] text-slate-500 block">Admin &amp; Manager Logs</span>
              </button>
            </>
          )}
        </div>
      </main>

      {/* ==================== MODAL: APP MASTER CONTROL CENTER ==================== */}
      {activeModule === 'master-control' && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm p-3 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 space-y-3 shadow-2xl border-2 border-orange max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div>
                <h2 className="font-headline font-bold text-navy text-sm">App Master Control</h2>
                <span className="text-[10px] text-slate-500">Global changes apply immediately for all users</span>
              </div>
              <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold text-sm">
                ✕
              </button>
            </div>

            {/* Sub-Tabs */}
            <div className="grid grid-cols-5 gap-1 text-[9px] font-bold">
              {(
                [
                  { id: 'vat-prices', label: 'VAT & Prices' },
                  { id: 'branding', label: 'Logo/Colors' },
                  { id: 'header-video', label: 'Header Video' },
                  { id: 'boxes', label: 'Boxes/Ads' },
                  { id: 'bonuses', label: 'Bonuses' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMasterTab(t.id)}
                  className={`py-2 px-1 rounded-lg border cursor-pointer leading-tight ${
                    masterTab === t.id
                      ? 'bg-navy text-white border-navy'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB 1: VAT % & VEHICLE PRICES */}
            {masterTab === 'vat-prices' && (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                  <div className="flex items-center justify-between">
                    <strong className="text-navy">Global Tax / VAT Percentage (%)</strong>
                    <span className="font-mono font-black text-orange text-sm">{draftConfig.vatPct}%</span>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                    {[0, 1, 2, 3, 5, 10, 15].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setDraftConfig((prev) => ({ ...prev, vatPct: pct }))}
                        className={`py-1.5 rounded-lg border font-bold cursor-pointer ${
                          draftConfig.vatPct === pct
                            ? 'bg-orange text-white border-orange'
                            : 'bg-white text-navy border-slate-200'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-slate-600 font-semibold">Custom VAT % (0–100):</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={draftConfig.vatPct}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const num = raw === '' ? 0 : Number(raw);
                        setDraftConfig((prev) => ({
                          ...prev,
                          vatPct: Number.isFinite(num) ? Math.max(0, Math.min(100, num)) : 0,
                        }));
                      }}
                      className="w-24 bg-white border border-slate-300 rounded-lg px-2.5 py-1 font-mono font-bold text-navy"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <strong className="text-navy">Driver Search Radius (KM)</strong>
                    <span className="font-mono font-black text-navy text-sm">
                      {draftConfig.driverSearchRadiusKm ?? 20} KM
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[10, 20, 30, 50].map((km) => (
                      <button
                        key={km}
                        type="button"
                        onClick={() => setDraftConfig((prev) => ({ ...prev, driverSearchRadiusKm: km }))}
                        className={`py-1.5 rounded-lg border font-bold font-mono cursor-pointer ${
                          (draftConfig.driverSearchRadiusKm ?? 20) === km
                            ? 'bg-navy text-white border-navy'
                            : 'bg-white text-navy border-slate-200'
                        }`}
                      >
                        {km} KM
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-slate-600 font-semibold">Custom Radius (KM):</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      step={1}
                      value={draftConfig.driverSearchRadiusKm ?? 20}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          driverSearchRadiusKm: Math.max(1, Math.min(500, Math.round(Number(e.target.value) || 20))),
                        }))
                      }
                      className="w-24 bg-white border border-slate-300 rounded-lg px-2.5 py-1 font-mono font-bold text-navy"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <strong className="text-navy block">Vehicle Fares &amp; Availability (AED Base)</strong>
                    <button
                      type="button"
                      onClick={openFleetVehiclesControl}
                      className="text-[10px] font-bold text-orange underline cursor-pointer"
                    >
                      Open Full Fleet Editor →
                    </button>
                  </div>
                  {VEHICLE_IDS.map((vid) => {
                    const resolved = getResolvedVehicleSpec(vid, draftConfig.vehiclePricing);
                    const cfg = draftConfig.vehiclePricing[vid] || {
                      name: resolved.name,
                      shortName: resolved.shortName,
                      eta: resolved.eta,
                      photo: resolved.photo,
                      baseFareAed: resolved.baseFareAed,
                      perKmAed: resolved.perKmAed,
                      active: true,
                    };
                    return (
                      <div key={vid} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-9 h-7 rounded bg-white border border-slate-200 overflow-hidden shrink-0">
                              <SmartImage src={resolved.photo} alt={resolved.shortName} className="w-full h-full object-cover" />
                            </div>
                            <strong className="text-navy truncate">{resolved.shortName}</strong>
                          </div>
                          <label className="flex items-center gap-1 text-[10px] font-bold cursor-pointer shrink-0">
                            <input
                              type="checkbox"
                              checked={cfg.active}
                              onChange={(e) => updateDraftVehicleField(vid, { active: e.target.checked })}
                            />
                            <span>{cfg.active ? 'ON (Visible)' : 'OFF (Hidden)'}</span>
                          </label>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-500 block">Display Name</label>
                            <input
                              type="text"
                              value={cfg.shortName ?? resolved.shortName}
                              onChange={(e) =>
                                updateDraftVehicleField(vid, { shortName: e.target.value, name: e.target.value })
                              }
                              className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 font-bold text-navy"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 block">ETA Label</label>
                            <input
                              type="text"
                              value={cfg.eta ?? resolved.eta}
                              onChange={(e) => updateDraftVehicleField(vid, { eta: e.target.value })}
                              placeholder="15 Min"
                              className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 font-mono font-bold text-navy"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 block">Base Fare (AED)</label>
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={cfg.baseFareAed}
                              onChange={(e) =>
                                updateDraftVehicleField(vid, { baseFareAed: Math.max(0, Number(e.target.value) || 0) })
                              }
                              className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 font-mono font-bold"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 block">Per KM (AED)</label>
                            <input
                              type="number"
                              min={0.1}
                              step={0.1}
                              value={cfg.perKmAed}
                              onChange={(e) =>
                                updateDraftVehicleField(vid, {
                                  perKmAed: Math.max(0.1, Number(e.target.value) || 0.1),
                                })
                              }
                              className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 font-mono font-bold"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: LOGO & BRAND COLORS */}
            {masterTab === 'branding' && (
              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">App Title / Brand Name:</label>
                  <input
                    type="text"
                    value={draftConfig.appName}
                    onChange={(e) => setDraftConfig((prev) => ({ ...prev, appName: e.target.value }))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-bold text-navy"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 p-0.5 overflow-hidden shrink-0">
                      <SmartImage
                        src={draftConfig.logoUrl || IMAGES.logo}
                        alt="App Logo Preview"
                        className="w-full h-full object-contain rounded-lg"
                        fallbackText="SD"
                      />
                    </div>
                    <div className="flex-1 space-y-1">
                      <label className="block font-bold text-navy">App Logo (Upload or URL)</label>
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy text-white text-[10px] font-bold cursor-pointer">
                        <span className="material-symbols-outlined text-xs">upload</span>
                        <span>Upload New Logo</span>
                        <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                      </label>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={draftConfig.logoUrl}
                    onChange={(e) => setDraftConfig((prev) => ({ ...prev, logoUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <label className="font-bold text-navy block">Primary Color (Header)</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draftConfig.primaryColor}
                        onChange={(e) => setDraftConfig((prev) => ({ ...prev, primaryColor: e.target.value }))}
                        className="w-9 h-8 rounded cursor-pointer border-0"
                      />
                      <span className="font-mono text-[11px] font-bold">{draftConfig.primaryColor}</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <label className="font-bold text-navy block">Accent Color (Buttons)</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draftConfig.accentColor}
                        onChange={(e) => setDraftConfig((prev) => ({ ...prev, accentColor: e.target.value }))}
                        className="w-9 h-8 rounded cursor-pointer border-0"
                      />
                      <span className="font-mono text-[11px] font-bold">{draftConfig.accentColor}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        appName: DEFAULT_MASTER_CONFIG.appName,
                        logoUrl: DEFAULT_MASTER_CONFIG.logoUrl,
                        primaryColor: DEFAULT_MASTER_CONFIG.primaryColor,
                        accentColor: DEFAULT_MASTER_CONFIG.accentColor,
                      }))
                    }
                    className="text-[11px] text-navy underline font-bold cursor-pointer"
                  >
                    Reset Logo &amp; Colors to Default
                  </button>
                  <button
                    type="button"
                    onClick={() => setMasterTab('header-video')}
                    className="text-[11px] bg-navy text-white px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                  >
                    Edit Header Video →
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2B: HEADER AUTOPLAY VIDEO, PHOTO, OVERLAY & SCREEN CONTROLS */}
            {masterTab === 'header-video' && (
              <div className="space-y-3">
                {/* LIVE PREVIEW HEADER */}
                {(() => {
                  const previewLight = isLightHeaderOverlay(resolvedDraftHeaderMedia, 'customer');
                  return (
                    <div
                      className={`rounded-xl overflow-hidden border-2 border-navy shadow-md relative px-4 py-3 text-center ${
                        previewLight ? 'text-navy' : 'text-white'
                      }`}
                    >
                      <HeaderMediaBackground target="customer" overrideConfig={resolvedDraftHeaderMedia} />
                      <div className="relative z-10 flex flex-col items-center">
                        <div className="w-11 h-11 rounded-xl bg-white p-0.5 shadow flex items-center justify-center overflow-hidden border border-orange/70">
                          <SmartImage
                            src={draftConfig.logoUrl || IMAGES.logo}
                            alt={(draftConfig.appName || 'SMART DRIVE').toUpperCase()}
                            className="w-full h-full object-contain rounded-lg"
                            fallbackText="SD"
                          />
                        </div>
                        <div className="flex items-center gap-1 mt-1">
                          <strong
                            className={`font-headline text-base font-extrabold uppercase ${
                              previewLight ? 'text-navy drop-shadow-[0_1px_2px_rgba(255,255,255,0.95)]' : 'text-white drop-shadow-sm'
                            }`}
                          >
                            {(draftConfig.appName || 'SMART DRIVE').toUpperCase()}
                          </strong>
                        </div>
                        <span
                          className={`text-[9px] uppercase font-bold tracking-wider mt-0.5 ${
                            previewLight
                              ? 'text-orange-dark bg-white/85 px-2 py-0.5 rounded-full border border-orange/25'
                              : 'text-orange drop-shadow-sm'
                          }`}
                        >
                          SMART CHOICE SERVICE · LIVE PREVIEW
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* MODE SELECTOR */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <strong className="text-navy block">Header Background Mode</strong>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'video', label: 'Autoplay Video', icon: 'smart_display' },
                        { id: 'photo', label: 'Static Photo', icon: 'image' },
                        { id: 'solid', label: 'Solid Color', icon: 'palette' },
                      ] as Array<{ id: HeaderMediaMode; label: string; icon: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => updateHeaderMediaDraft({ mode: m.id })}
                        className={`py-2 px-1.5 rounded-lg border font-bold text-[10px] flex flex-col items-center gap-0.5 cursor-pointer ${
                          resolvedDraftHeaderMedia.mode === m.id
                            ? 'bg-orange text-white border-orange shadow-sm'
                            : 'bg-white text-navy border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span className="material-symbols-outlined text-base">{m.icon}</span>
                        <span>{m.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* BUILT-IN DUBAI ROAD VIDEO PRESETS */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <strong className="text-navy block">Built-in Dubai / UAE Road Video Presets</strong>
                  <div className="grid grid-cols-1 gap-1.5">
                    {HEADER_VIDEO_PRESETS.map((preset) => {
                      const active = resolvedDraftHeaderMedia.videoUrl === preset.url;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            updateHeaderMediaDraft({
                              mode: 'video',
                              videoUrl: preset.url,
                              posterUrl: preset.poster,
                              autoplay: true,
                              loop: true,
                            })
                          }
                          className={`p-2 rounded-lg border text-left flex items-center justify-between gap-2 cursor-pointer ${
                            active
                              ? 'bg-navy text-white border-navy'
                              : 'bg-white text-navy border-slate-200 hover:border-orange'
                          }`}
                        >
                          <div className="min-w-0">
                            <strong className="block text-[11px] font-bold">{preset.label}</strong>
                            <span
                              className={`text-[9px] block truncate ${
                                active ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
                              {preset.subtitle}
                            </span>
                          </div>
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 rounded shrink-0 ${
                              active ? 'bg-orange text-white' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {active ? 'ACTIVE ✓' : 'SELECT'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* UPLOAD VIDEO OR CUSTOM URL */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <strong className="text-navy">Custom Video (Upload MP4/WebM or Paste URL)</strong>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy text-white text-[10px] font-bold cursor-pointer">
                      <span className="material-symbols-outlined text-xs">video_file</span>
                      <span>{headerVideoUploading ? 'Uploading...' : 'Upload Video'}</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/*"
                        disabled={headerVideoUploading}
                        onChange={(e) => void handleHeaderMediaUpload(e, 'video')}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={resolvedDraftHeaderMedia.videoUrl}
                    onChange={(e) => updateHeaderMediaDraft({ videoUrl: e.target.value })}
                    placeholder="/assets/dubai_fleet_day.mp4 or https://..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-navy"
                  />

                  <div className="flex items-center justify-between pt-1">
                    <strong className="text-navy">Fallback / Static Header Photo</strong>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-700 text-white text-[10px] font-bold cursor-pointer">
                      <span className="material-symbols-outlined text-xs">add_photo_alternate</span>
                      <span>{headerPosterUploading ? 'Uploading...' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={headerPosterUploading}
                        onChange={(e) => void handleHeaderMediaUpload(e, 'poster')}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={resolvedDraftHeaderMedia.posterUrl}
                    onChange={(e) => updateHeaderMediaDraft({ posterUrl: e.target.value })}
                    placeholder="/assets/smart_fleet_banner.jpg or https://..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-navy"
                  />
                </div>

                {/* PLAYBACK & OVERLAY CONTROLS */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <strong className="text-navy block">Playback &amp; Light / Dark Overlay Controls</strong>
                  <div className="grid grid-cols-3 gap-2 text-[10px]">
                    <label className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2 py-1.5 cursor-pointer font-bold text-navy">
                      <span>Autoplay</span>
                      <input
                        type="checkbox"
                        checked={resolvedDraftHeaderMedia.autoplay}
                        onChange={(e) =>
                          updateHeaderMediaDraft({
                            autoplay: e.target.checked,
                            muted: e.target.checked ? true : resolvedDraftHeaderMedia.muted,
                          })
                        }
                      />
                    </label>
                    <label className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2 py-1.5 cursor-pointer font-bold text-navy">
                      <span>Loop</span>
                      <input
                        type="checkbox"
                        checked={resolvedDraftHeaderMedia.loop}
                        onChange={(e) => updateHeaderMediaDraft({ loop: e.target.checked })}
                      />
                    </label>
                    <label className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2 py-1.5 cursor-pointer font-bold text-navy">
                      <span>Muted</span>
                      <input
                        type="checkbox"
                        checked={resolvedDraftHeaderMedia.muted}
                        onChange={(e) => updateHeaderMediaDraft({ muted: e.target.checked })}
                      />
                    </label>
                  </div>

                  {/* Playback Speed */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-600 block">
                      Video Playback Speed ({resolvedDraftHeaderMedia.playbackRate}x)
                    </span>
                    <div className="grid grid-cols-5 gap-1">
                      {[0.5, 0.75, 1, 1.25, 1.5].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => updateHeaderMediaDraft({ playbackRate: spd })}
                          className={`py-1 rounded-md border font-mono text-[10px] font-bold cursor-pointer ${
                            resolvedDraftHeaderMedia.playbackRate === spd
                              ? 'bg-navy text-white border-navy'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Overlay Opacity */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                      <span>Overlay Opacity (Text Contrast)</span>
                      <span className="font-mono text-navy">{resolvedDraftHeaderMedia.overlayOpacity}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={90}
                      step={10}
                      value={resolvedDraftHeaderMedia.overlayOpacity}
                      onChange={(e) =>
                        updateHeaderMediaDraft({ overlayOpacity: Number(e.target.value) || 0 })
                      }
                      className="w-full accent-orange"
                    />
                  </div>

                  {/* Overlay Tint & Blur */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-slate-600 block">Overlay Tint</span>
                      <div className="grid grid-cols-2 gap-1">
                        {[
                          { hex: '#FFFFFF', label: 'White' },
                          { hex: '#020617', label: 'Slate' },
                          { hex: '#0F1E36', label: 'Navy' },
                          { hex: '#000000', label: 'Black' },
                        ].map((t) => (
                          <button
                            key={t.hex}
                            type="button"
                            onClick={() => updateHeaderMediaDraft({ overlayTint: t.hex })}
                            className={`py-1 rounded border text-[10px] font-bold cursor-pointer ${
                              (resolvedDraftHeaderMedia.overlayTint || '#FFFFFF').toUpperCase() === t.hex
                                ? 'bg-orange text-white border-orange'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-slate-600 block">Video Blur</span>
                      <div className="flex gap-1">
                        {[0, 2, 4, 6].map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() => updateHeaderMediaDraft({ blurPx: b })}
                            className={`flex-1 py-1 rounded border font-mono text-[10px] font-bold cursor-pointer ${
                              resolvedDraftHeaderMedia.blurPx === b
                                ? 'bg-navy text-white border-navy'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            {b}px
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* SHOW / HIDE PER PORTAL */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <strong className="text-navy block">Apply Header Video / Photo To Screens</strong>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                    <label className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 cursor-pointer font-bold text-navy">
                      <span>Customer App</span>
                      <input
                        type="checkbox"
                        checked={resolvedDraftHeaderMedia.showOnCustomer}
                        onChange={(e) => updateHeaderMediaDraft({ showOnCustomer: e.target.checked })}
                      />
                    </label>
                    <label className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 cursor-pointer font-bold text-navy">
                      <span>Driver / Partner App</span>
                      <input
                        type="checkbox"
                        checked={resolvedDraftHeaderMedia.showOnDriver}
                        onChange={(e) => updateHeaderMediaDraft({ showOnDriver: e.target.checked })}
                      />
                    </label>
                    <label className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 cursor-pointer font-bold text-navy">
                      <span>Login / Register</span>
                      <input
                        type="checkbox"
                        checked={resolvedDraftHeaderMedia.showOnLogin}
                        onChange={(e) => updateHeaderMediaDraft({ showOnLogin: e.target.checked })}
                      />
                    </label>
                    <label className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 cursor-pointer font-bold text-navy">
                      <span>Admin Header</span>
                      <input
                        type="checkbox"
                        checked={resolvedDraftHeaderMedia.showOnAdmin}
                        onChange={(e) => updateHeaderMediaDraft({ showOnAdmin: e.target.checked })}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => updateHeaderMediaDraft(DEFAULT_HEADER_MEDIA)}
                    className="text-[11px] text-navy underline font-bold cursor-pointer"
                  >
                    Reset Header Video to Default
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateMasterConfig({ headerMedia: resolvedDraftHeaderMedia });
                      showToast(
                        'Header Video Synced Live ✓',
                        'Updated across Customer, Driver, Login & Admin headers.',
                        'success'
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] cursor-pointer shadow-xs"
                  >
                    APPLY VIDEO NOW ✓
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: BOXES & ADS MANAGER */}
            {masterTab === 'boxes' && (
              <div className="space-y-3">
                {/* Toggle switches */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <strong className="text-navy block">Visible Home Boxes</strong>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Sponsored Ads Banner</span>
                    <input
                      type="checkbox"
                      checked={draftConfig.showAdsBox}
                      onChange={(e) => setDraftConfig((prev) => ({ ...prev, showAdsBox: e.target.checked }))}
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>&quot;What You Can Send&quot; Box</span>
                    <input
                      type="checkbox"
                      checked={draftConfig.showSendBox}
                      onChange={(e) => setDraftConfig((prev) => ({ ...prev, showSendBox: e.target.checked }))}
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Custom Featured Services Box</span>
                    <input
                      type="checkbox"
                      checked={draftConfig.showFeaturesBox}
                      onChange={(e) => setDraftConfig((prev) => ({ ...prev, showFeaturesBox: e.target.checked }))}
                    />
                  </label>
                </div>

                {/* Ads list + Same New Ad Add Box */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <strong className="text-navy block">Sponsored Ad Slides</strong>
                  {draftConfig.ads.map((ad, idx) => {
                    const isVideoAd =
                      ad.type === 'video' &&
                      (/^(data:video\/|blob:)/i.test(ad.mediaUrl || '') ||
                        /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(ad.mediaUrl || ''));
                    return (
                      <div
                        key={ad.id}
                        className="p-2 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-11 h-9 rounded-md overflow-hidden bg-navy-dark shrink-0 border border-slate-200">
                            {isVideoAd ? (
                              <video
                                src={ad.mediaUrl}
                                muted
                                loop
                                autoPlay
                                playsInline
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <SmartImage
                                src={ad.mediaUrl}
                                alt={ad.title}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <strong className="block truncate text-navy">{ad.title}</strong>
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                  isVideoAd ? 'bg-emerald-100 text-emerald-800' : 'bg-orange/15 text-orange-dark'
                                }`}
                              >
                                {isVideoAd ? 'VIDEO' : '5s'}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 block truncate">{ad.text}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="checkbox"
                            checked={ad.active}
                            onChange={async (e) => {
                              const nextAds = draftConfig.ads.map((a, i) =>
                                i === idx ? { ...a, active: e.target.checked } : a
                              );
                              setDraftConfig((prev) => ({ ...prev, ads: nextAds }));
                              await updateMasterConfig({ ads: nextAds });
                            }}
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const nextAds = draftConfig.ads.filter((_, i) => i !== idx);
                              setDraftConfig((prev) => ({ ...prev, ads: nextAds }));
                              await updateMasterConfig({ ads: nextAds });
                            }}
                            className="text-red-600 font-bold cursor-pointer px-1"
                            title="Delete Ad"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* SAME NEW AD ADD BOX: Title + Subtitle + Upload Photo / Video Box + Preview + Change/Delete + ADD */}
                  <div className="p-2.5 bg-white rounded-xl border-2 border-orange/40 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between">
                      <strong className="text-[11px] font-headline text-navy uppercase tracking-wide">
                        New Ad Add Box
                      </strong>
                      <span className="text-[9px] font-bold text-orange">Goes LIVE immediately on ADD</span>
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="New Ad Title..."
                        value={newAdTitle}
                        onChange={(e) => setNewAdTitle(e.target.value)}
                        className="flex-1 min-w-0 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-navy outline-none focus:border-orange focus:bg-white"
                      />
                      <input
                        type="text"
                        placeholder="Subtitle..."
                        value={newAdText}
                        onChange={(e) => setNewAdText(e.target.value)}
                        className="flex-1 min-w-0 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-navy outline-none focus:border-orange focus:bg-white"
                      />
                    </div>

                    {/* Upload Photo / Video Box inside SAME New Ad Add Box */}
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-dashed border-slate-300 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-navy flex items-center gap-1">
                          <span className="material-symbols-outlined text-sm text-orange">perm_media</span>
                          <span>Upload Photo / Video</span>
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {newAdPreviewUrl
                            ? newAdMediaType === 'video'
                              ? 'Video • Auto Loop'
                              : 'Photo • 5 sec'
                            : 'Gallery / Camera'}
                        </span>
                      </div>

                      <input
                        ref={adGalleryInputRef}
                        type="file"
                        accept="image/*,video/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleAdMediaSelected(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <input
                        ref={adCameraPhotoInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          void handleAdMediaSelected(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <input
                        ref={adCameraVideoInputRef}
                        type="file"
                        accept="video/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          void handleAdMediaSelected(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />

                      {!newAdPreviewUrl ? (
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => adGalleryInputRef.current?.click()}
                            className="py-2 px-1.5 rounded-lg bg-white hover:bg-orange/5 border border-slate-300 text-navy font-bold text-[10px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base text-orange">photo_library</span>
                            <span>Gallery (Photo/Video)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => adCameraPhotoInputRef.current?.click()}
                            className="py-2 px-1.5 rounded-lg bg-white hover:bg-orange/5 border border-slate-300 text-navy font-bold text-[10px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base text-navy">photo_camera</span>
                            <span>Camera Photo</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => adCameraVideoInputRef.current?.click()}
                            className="py-2 px-1.5 rounded-lg bg-white hover:bg-orange/5 border border-slate-300 text-navy font-bold text-[10px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base text-emerald-600">videocam</span>
                            <span>Camera Video</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="relative w-full h-32 rounded-lg overflow-hidden bg-navy-dark border border-slate-300">
                            {newAdMediaType === 'video' ? (
                              <video
                                key={newAdPreviewUrl}
                                src={newAdPreviewUrl}
                                autoPlay
                                loop
                                muted
                                playsInline
                                controls
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <img
                                src={newAdPreviewUrl}
                                alt="New Ad Preview"
                                className="w-full h-full object-cover"
                              />
                            )}
                            <span className="absolute top-1.5 left-1.5 bg-navy/85 text-white text-[9px] font-bold px-2 py-0.5 rounded uppercase pointer-events-none">
                              {newAdMediaType === 'video' ? 'Video • Auto Loop' : 'Photo • 5 Sec'}
                            </span>
                            {adMediaUploading && (
                              <span className="absolute top-1.5 right-1.5 bg-orange text-white text-[9px] font-bold px-2 py-0.5 rounded">
                                Uploading...
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={() => adGalleryInputRef.current?.click()}
                              className="py-1.5 px-1.5 rounded-lg bg-navy hover:bg-navy-dark text-white font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-xs text-orange">swap_horiz</span>
                              <span>Change Photo/Video</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                newAdMediaType === 'video'
                                  ? adCameraVideoInputRef.current?.click()
                                  : adCameraPhotoInputRef.current?.click()
                              }
                              className="py-1.5 px-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-navy font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-xs">photo_camera</span>
                              <span>Camera</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleDeleteNewAdMedia}
                              className="py-1.5 px-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-300 text-red-700 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-xs">delete</span>
                              <span>Delete {newAdMediaType === 'video' ? 'Video' : 'Photo'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={adAdding || adMediaUploading}
                      onClick={() => void handleAddSponsoredAd()}
                      className="w-full py-2.5 rounded-lg bg-orange hover:bg-orange-dark text-white font-headline font-bold text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-sm">add_circle</span>
                      <span>{adAdding ? 'GOING LIVE...' : adMediaUploading ? 'UPLOADING MEDIA...' : 'ADD'}</span>
                    </button>
                  </div>
                </div>

                {/* What You Can Send Items */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <strong className="text-navy block">What You Can Send Items</strong>
                  <div className="flex flex-wrap gap-1.5">
                    {draftConfig.whatYouCanSend.map((item, idx) => (
                      <span
                        key={`${item}-${idx}`}
                        className="bg-white border border-slate-300 px-2 py-1 rounded-full flex items-center gap-1 text-[10px] font-semibold"
                      >
                        {item}
                        <button
                          type="button"
                          onClick={() =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              whatYouCanSend: prev.whatYouCanSend.filter((_, i) => i !== idx),
                            }))
                          }
                          className="text-red-500 font-bold cursor-pointer"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="Add item (e.g. Cold Storage)..."
                      value={newSendItem}
                      onChange={(e) => setNewSendItem(e.target.value)}
                      className="flex-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newSendItem.trim()) return;
                        setDraftConfig((prev) => ({
                          ...prev,
                          whatYouCanSend: [...prev.whatYouCanSend, newSendItem.trim()],
                        }));
                        setNewSendItem('');
                      }}
                      className="px-3 py-1 rounded-lg bg-navy text-white font-bold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Custom Feature Boxes */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <strong className="text-navy block">Custom Feature Boxes</strong>
                  {draftConfig.customFeatures.map((f, idx) => (
                    <div key={f.id} className="p-2 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <strong className="text-navy block">{f.name}</strong>
                        <span className="text-[10px] text-slate-500">
                          {f.price} AED • {f.audience}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={f.active}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            customFeatures: prev.customFeatures.map((item, i) =>
                              i === idx ? { ...item, active: e.target.checked } : item
                            ),
                          }))
                        }
                      />
                    </div>
                  ))}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="Service name..."
                      value={newFeatureName}
                      onChange={(e) => setNewFeatureName(e.target.value)}
                      className="flex-1 bg-white border border-slate-300 rounded-lg px-2 py-1"
                    />
                    <input
                      type="number"
                      placeholder="AED"
                      value={newFeaturePrice}
                      onChange={(e) => setNewFeaturePrice(e.target.value)}
                      className="w-16 bg-white border border-slate-300 rounded-lg px-2 py-1 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newFeatureName.trim()) return;
                        const nowIso = new Date().toISOString();
                        const sevenDayIso = new Date(
                          Date.now() + 7 * 24 * 60 * 60 * 1000
                        ).toISOString();
                        setDraftConfig((prev) => ({
                          ...prev,
                          showFeaturesBox: true,
                          customFeatures: [
                            ...prev.customFeatures,
                            {
                              id: `feat_${Date.now()}`,
                              name: newFeatureName.trim(),
                              photo: IMAGES.car,
                              price: newFeaturePrice || '25',
                              audience: 'both',
                              active: true,
                              createdAt: nowIso,
                              featuredUntil: sevenDayIso,
                            },
                          ],
                        }));
                        setNewFeatureName('');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: BONUSES MANAGER */}
            {masterTab === 'bonuses' && (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                  <strong className="text-emerald-950 block">Platform Bonus Settings (AED Base)</strong>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Welcome Signup Bonus (AED):
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={draftConfig.welcomeBonusAed}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            welcomeBonusAed: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-mono font-bold text-navy"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Customer Referral Bonus (AED):
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={draftConfig.customerReferralBonusAed ?? draftConfig.referralBonusAed ?? 25}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          setDraftConfig((prev) => ({
                            ...prev,
                            customerReferralBonusAed: val,
                            referralBonusAed: val,
                          }));
                        }}
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-mono font-bold text-navy"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Partner / Driver Referral Bonus (AED):
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={draftConfig.partnerReferralBonusAed ?? draftConfig.referralBonusAed ?? 60}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            partnerReferralBonusAed: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-mono font-bold text-navy"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Driver Target Trips:
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={draftConfig.targetTrips}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            targetTrips: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-mono font-bold text-navy"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Target Bonus Reward (AED):
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={draftConfig.targetBonusAed}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            targetBonusAed: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 font-mono font-bold text-navy"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleSaveMasterConfig}
              className="w-full py-3 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold shadow cursor-pointer"
            >
              APPLY &amp; SYNC ALL CHANGES LIVE ✓
            </button>
          </div>
        </div>
      )}

      {/* ==================== MODAL: FULL FLEET & VEHICLES CONTROL (6 VEHICLES) ==================== */}
      {activeModule === 'fleet-vehicles' && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm p-3 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 space-y-3 shadow-2xl border-2 border-orange max-h-[92vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div>
                <h2 className="font-headline font-bold text-navy text-sm">
                  Vehicles &amp; Fleet Control ({VEHICLE_IDS.length} Vehicles)
                </h2>
                <span className="text-[10px] text-slate-500">
                  Full Admin Control: Photo, Name, Price/KM, ETA, Base Fare, ON/OFF, Orders &amp; Earnings
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule(null)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              {VEHICLE_IDS.map((vid, idx) => {
                const resolved = getResolvedVehicleSpec(vid, draftConfig.vehiclePricing);
                const cfg = draftConfig.vehiclePricing[vid] || {
                  name: resolved.name,
                  shortName: resolved.shortName,
                  eta: resolved.eta,
                  photo: resolved.photo,
                  baseFareAed: resolved.baseFareAed,
                  perKmAed: resolved.perKmAed,
                  active: resolved.active,
                };
                const comm =
                  draftConfig.vehicleCommissions?.[vid] ??
                  masterConfig.vehicleCommissions?.[vid] ??
                  commissionPct;
                const vOrders = orders.filter((o) => o.vehicleType === vid);
                const vCompleted = vOrders.filter((o) => o.status === 'completed');
                const vGross = vOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
                const vAdminEarn = vOrders.reduce((s, o) => s + Number(o.adminCommission || 0), 0);
                const vDriverEarn = vOrders.reduce((s, o) => s + Number(o.driverNet || 0), 0);
                const vDriversCount = drivers.filter((d) => d.vehicleType === vid).length;
                const isNewVehicle = vid === 'recovery' || vid === 'pickup15ton';

                return (
                  <div
                    key={vid}
                    className={`p-3 rounded-2xl border-2 space-y-2.5 ${
                      isNewVehicle ? 'bg-orange/5 border-orange/50' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-navy text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <strong className="font-headline text-sm text-navy truncate">{resolved.shortName}</strong>
                        {isNewVehicle && (
                          <span className="text-[9px] bg-orange text-white font-bold px-1.5 py-0.5 rounded uppercase shrink-0">
                            NEW
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => updateDraftVehicleField(vid, { active: !cfg.active })}
                        className={`px-2.5 py-1 rounded-full font-headline font-bold text-[10px] cursor-pointer shrink-0 ${
                          cfg.active
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-300 text-slate-700'
                        }`}
                      >
                        {cfg.active ? 'ON (LIVE) ✓' : 'OFF (HIDDEN)'}
                      </button>
                    </div>

                    {/* Photo Upload Box (No URL input) */}
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                      <AdminPhotoUploadBox
                        label="Vehicle Photo"
                        variant="compact"
                        value={cfg.photo ?? resolved.photo}
                        emptyText="📷 Tap To Upload Photo"
                        fallbackIcon="directions_car"
                        onChange={(dataUrl) => updateDraftVehicleField(vid, { photo: dataUrl })}
                        onUploaded={() =>
                          showToast(
                            'Photo Uploaded ✅',
                            'Click Save to publish to Customer & Driver apps.',
                            'success'
                          )
                        }
                        onZoom={(url) =>
                          setDriveZoomModal({
                            url,
                            title: cfg.shortName ?? resolved.shortName,
                          })
                        }
                      />
                    </div>

                    {/* Editable Fields: Name, ETA, Base Fare, Price/KM, Commission % */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-600 font-bold block">Vehicle Name</label>
                        <input
                          type="text"
                          value={cfg.shortName ?? resolved.shortName}
                          onChange={(e) =>
                            updateDraftVehicleField(vid, { shortName: e.target.value, name: e.target.value })
                          }
                          className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 font-bold text-navy"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-600 font-bold block">ETA</label>
                        <input
                          type="text"
                          value={cfg.eta ?? resolved.eta}
                          onChange={(e) => updateDraftVehicleField(vid, { eta: e.target.value })}
                          placeholder="15 Min"
                          className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 font-mono font-bold text-navy"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-600 font-bold block">Base Fare (AED)</label>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={cfg.baseFareAed}
                          onChange={(e) =>
                            updateDraftVehicleField(vid, { baseFareAed: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 font-mono font-bold text-navy"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-600 font-bold block">Price / KM (AED)</label>
                        <input
                          type="number"
                          min={0.1}
                          step={0.1}
                          value={cfg.perKmAed}
                          onChange={(e) =>
                            updateDraftVehicleField(vid, {
                              perKmAed: Math.max(0.1, Number(e.target.value) || 0.1),
                            })
                          }
                          className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 font-mono font-bold text-navy"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-600">
                        Admin Commission % ({vDriversCount} Drivers)
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={comm}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                            setDraftConfig((prev) => ({
                              ...prev,
                              vehicleCommissions: {
                                ...(DEFAULT_MASTER_CONFIG.vehicleCommissions || {
                                  bike: 18,
                                  car: 18,
                                  pickup1ton: 18,
                                  pickup3ton: 18,
                                  recovery: 18,
                                  pickup15ton: 18,
                                }),
                                ...(prev.vehicleCommissions || {}),
                                [vid]: val,
                              },
                            }));
                          }}
                          className="w-16 bg-slate-50 border border-slate-300 rounded px-2 py-0.5 font-mono font-bold text-navy text-center"
                        />
                        <span className="font-mono font-bold text-navy">%</span>
                      </div>
                    </div>

                    {/* Orders & Earnings Summary for this Vehicle */}
                    <div className="grid grid-cols-4 gap-1 text-center bg-navy text-white rounded-xl p-2 text-[10px]">
                      <div>
                        <span className="text-[9px] text-slate-300 block">Orders</span>
                        <strong className="font-mono font-bold block">
                          {vOrders.length} ({vCompleted.length} ✓)
                        </strong>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-300 block">Gross</span>
                        <strong className="font-mono font-bold text-orange block">
                          {formatAmount(vGross, 0)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-300 block">Admin</span>
                        <strong className="font-mono font-bold text-amber-300 block">
                          {formatAmount(vAdminEarn, 0)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-300 block">Drivers</span>
                        <strong className="font-mono font-bold text-emerald-300 block">
                          {formatAmount(vDriverEarn, 0)}
                        </strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setOrderVehicleFilter(vid);
                        setActiveModule('orders');
                      }}
                      className="w-full py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-navy font-headline font-bold text-[10px] cursor-pointer"
                    >
                      View {resolved.shortName} Orders &amp; Invoices ({vOrders.length}) →
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={fleetSaving}
              onClick={() => void handleSaveFleetVehicles()}
              className="w-full py-3 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold shadow cursor-pointer disabled:opacity-50"
            >
              {fleetSaving ? 'SAVING TO DATABASE...' : 'SAVE & SYNC ALL 6 VEHICLES TO DATABASE ✓'}
            </button>
          </div>
        </div>
      )}

      {/* ==================== MODAL: LIVE DRIVERS CASH IN HAND MONITOR ==================== */}
      {activeModule === 'cash-monitor' && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-amber-500 max-h-[88vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h2 className="font-headline font-bold text-navy text-sm">Drivers Live Cash In Hand</h2>
              <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>
            <div className="p-3 rounded-xl bg-navy text-white flex items-center justify-between">
              <span className="font-semibold text-slate-200">Platform Total Cash In Hand:</span>
              <strong className="font-mono text-lg text-amber-300 font-black">{formatAmount(totalCashInHand)}</strong>
            </div>
            <div className="space-y-2">
              {drivers.map((drv) => (
                <div key={drv.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <strong className="text-navy block truncate">{drv.name}</strong>
                    <span className="text-[10px] text-slate-500 block">
                      {drv.vehicleLabel || drv.vehicleType} • {drv.phone}
                    </span>
                    <span className="text-[10px] text-emerald-700 font-semibold">
                      Lifetime Cash Collected: {formatAmount(drv.cashTotal)}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[9px] text-slate-400 block uppercase font-bold">Cash In Hand</span>
                    <strong className="font-mono text-sm text-amber-700 font-black">
                      {formatAmount(drv.cashInHand)}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: BOTH CUSTOMER & DRIVER APPROVALS ==================== */}
      {activeModule === 'approvals' && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-orange max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-2">
              <h2 className="font-headline font-bold text-navy text-sm">
                {perms.drivers && perms.customers
                  ? 'Customer & Driver Approvals'
                  : perms.drivers
                    ? 'Driver Approvals & Fleet'
                    : 'Customer Approvals'}
              </h2>
              <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-2.5 py-2 text-[10px]">
              <button
                type="button"
                onClick={() => {
                  const next = !auto6hEnabled;
                  setAutoApproveDocs6HoursEnabled(next);
                  showToast(
                    next ? '6h Auto-Approve ON' : '6h Auto-Approve OFF',
                    next
                      ? 'Pending docs will auto-approve after 6 hours.'
                      : 'Manual approval restored.',
                    'info'
                  );
                }}
                className={`px-2 py-1 rounded-lg font-extrabold cursor-pointer ${
                  auto6hEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white border border-slate-300 text-slate-800'
                }`}
              >
                ⏱️ 6h Auto-Approve: {auto6hEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await runSixHourAutoApproveSweepNow({ forceIncludeRecent: true });
                  showToast(
                    'Auto-Approve Complete ✓',
                    res.totalApproved > 0
                      ? `Approved ${res.totalApproved} pending account(s) & docs.`
                      : 'No pending accounts left.',
                    'success'
                  );
                }}
                className="px-2 py-1 rounded-lg bg-navy text-white font-extrabold cursor-pointer"
              >
                Auto-Approve Pending Docs Now
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 text-[10px] font-bold">
              {(
                [
                  { id: 'pending', label: `Pending (${pendingUsers.length})`, show: true },
                  { id: 'all', label: `All (${roleAllowedUsers.length})`, show: perms.drivers && perms.customers },
                  { id: 'driver', label: `Drivers (${drivers.length})`, show: perms.drivers },
                  { id: 'customer', label: `Cust (${customers.length})`, show: perms.customers },
                ] as const
              )
                .filter((tab) => tab.show)
                .map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setApprovalFilter(tab.id)}
                    className={`py-1.5 rounded-lg border cursor-pointer ${
                      approvalFilter === tab.id
                        ? 'bg-navy text-white border-navy'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
            </div>

            <div className="space-y-3 text-xs">
              {filteredApprovalUsers.length === 0 && (
                <div className="p-4 text-center text-slate-500 bg-slate-50 rounded-xl">
                  No accounts in this filter.
                </div>
              )}
              {filteredApprovalUsers.map((usr) => {
                const detectedCountry = detectCountryFromPhone(usr.phone, usr.countryCode);
                const cityCountryLabel = formatUserCityCountry({
                  ...usr,
                  countryCode: detectedCountry.countryCode,
                });
                return (
                  <div
                    key={usr.id}
                    onClick={() => setSelectedApprovalPartner(usr)}
                    className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5 hover:bg-slate-100 hover:border-orange cursor-pointer transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-full overflow-hidden border border-orange shrink-0 bg-white">
                          <SmartImage
                            src={usr.photo}
                            alt={usr.name}
                            className="w-full h-full object-cover"
                            fallbackText={usr.name.slice(0, 2).toUpperCase()}
                          />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[9px] bg-navy text-white px-1.5 py-0.5 rounded uppercase font-bold">
                              {usr.role}
                            </span>
                            <strong className="text-navy text-xs truncate">{usr.name}</strong>
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-navy shrink-0">
                              <span>{detectedCountry.flag}</span>
                              <span>{detectedCountry.name}</span>
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-600 font-semibold block truncate">
                            {usr.phone || usr.email || 'No mobile'}
                            {usr.role === 'driver' ? ` • ${usr.vehicleLabel || usr.vehicleType} (${usr.plateNumber})` : ''}
                          </span>
                          <span className="text-[11px] text-navy font-bold flex items-center gap-1">
                            <span className="material-symbols-outlined text-[13px] text-orange shrink-0">location_on</span>
                            <span>{cityCountryLabel}</span>
                          </span>
                        </div>
                      </div>
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase font-mono shrink-0 ${
                          usr.approvalStatus === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : usr.approvalStatus === 'rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {usr.approvalStatus}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600">
                      {usr.role === 'driver' ? (
                        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 flex-1">
                          <span>ID: {usr.emiratesIdFront ? 'Uploaded ✓' : 'Ready ✓'}</span>
                          <span>License: {usr.licensePhoto ? 'Uploaded ✓' : 'Ready ✓'}</span>
                          <span>Mulkiya: {usr.vehicleRegPhoto ? 'Uploaded ✓' : 'Ready ✓'}</span>
                          <span>Vehicle/Plate: {usr.vehiclePhoto || usr.platePhoto ? 'Uploaded ✓' : 'Ready ✓'}</span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 flex-1">
                          <span>Profile: {usr.photo ? 'Uploaded ✓' : 'Ready ✓'}</span>
                          <span>ID / KYC: {usr.emiratesIdFront ? 'Uploaded ✓' : 'Ready ✓'}</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedApprovalPartner(usr);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-navy text-white text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        View Profile &amp; Docs
                      </button>
                    </div>
                    {usr.approvalStatus === 'rejected' && usr.rejectionReason && (
                      <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-900">
                        <strong className="uppercase text-[10px] block text-red-700">Rejection Reason Sent:</strong>
                        <span>{usr.rejectionReason}</span>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2 pt-1 w-full" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={approvalBusyId === usr.id}
                        onClick={async () => {
                          setApprovalBusyId(usr.id);
                          const res = await approveUser(usr.id, 'approved');
                          setApprovalBusyId(null);
                          if (!res.ok) {
                            showToast('Approval Error', res.error || 'Could not approve user.', 'error');
                            return;
                          }
                          showToast(
                            `${usr.role === 'driver' ? 'Driver' : 'Customer'} Approved ✅`,
                            `${usr.name} activated & welcome bonus unlocked${res.whatsappSent ? ' • WhatsApp sent ✓' : ''}.`,
                            'success'
                          );
                        }}
                        className="w-full h-11 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] border-2 border-emerald-800 text-white font-headline font-black text-xs tracking-wide shadow-md cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                      >
                        <span>{approvalBusyId === usr.id ? 'APPROVING...' : 'APPROVE ✅'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectModalUser(usr);
                          setRejectionReasonDraft(usr.rejectionReason || '');
                          setRejectionError('');
                        }}
                        className="w-full h-11 px-3 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.99] border-2 border-red-800 text-white font-headline font-black text-xs tracking-wide shadow-md cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <span>REJECT ❌</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: REJECTION REASON POPUP (APP + WHATSAPP) ==================== */}
      {rejectModalUser && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl border-2 border-red-600">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-red-600 text-xl">report</span>
                <h3 className="font-headline font-bold text-navy text-sm">
                  Reject {rejectModalUser.role === 'driver' ? 'Driver' : 'Customer'} Account
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRejectModalUser(null);
                  setRejectionError('');
                }}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold cursor-pointer flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 text-xs">
              <div className="w-10 h-10 rounded-full overflow-hidden border border-orange shrink-0 bg-white">
                <SmartImage
                  src={rejectModalUser.photo}
                  alt={rejectModalUser.name}
                  className="w-full h-full object-cover"
                  fallbackText={rejectModalUser.name.slice(0, 2).toUpperCase()}
                />
              </div>
              <div className="min-w-0">
                <strong className="text-navy block truncate">{rejectModalUser.name}</strong>
                <span className="text-[11px] text-slate-600 block truncate">
                  {rejectModalUser.phone || rejectModalUser.email} • {formatUserCityCountry(rejectModalUser)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="rejection-reason-input"
                className="block font-headline font-bold text-navy text-xs"
              >
                Write Rejection Reason <span className="text-red-600">*</span>
              </label>
              <textarea
                id="rejection-reason-input"
                rows={4}
                autoFocus
                placeholder="Write Rejection Reason (e.g. Unclear ID photo, please upload clear front & back images)..."
                value={rejectionReasonDraft}
                onChange={(e) => {
                  setRejectionReasonDraft(e.target.value);
                  if (rejectionError && e.target.value.trim()) {
                    setRejectionError('');
                  }
                }}
                className="w-full bg-slate-50 border-2 border-slate-300 rounded-xl px-3 py-2.5 text-xs text-navy font-medium outline-none focus:border-red-600 focus:bg-white resize-none"
              />
              {rejectionError && (
                <div className="text-[11px] font-bold text-red-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm">error</span>
                  <span>{rejectionError}</span>
                </div>
              )}
            </div>

            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-900 flex items-start gap-2">
              <span className="material-symbols-outlined text-sm text-emerald-700 shrink-0 mt-0.5">send</span>
              <span>
                This message will be delivered to <strong>{rejectModalUser.name}</strong> inside the{' '}
                <strong>SMART DRIVE App</strong> and on <strong>WhatsApp</strong>{' '}
                {rejectModalUser.phone ? `(${rejectModalUser.phone})` : ''}.
              </span>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={rejectionBusy}
                onClick={async () => {
                  const trimmed = rejectionReasonDraft.trim();
                  if (!trimmed) {
                    setRejectionError('Rejection reason is required. Do NOT reject without writing a reason.');
                    showToast(
                      'Rejection Reason Required',
                      'Please write a rejection reason before sending.',
                      'warning'
                    );
                    return;
                  }
                  setRejectionBusy(true);
                  const res = await approveUser(rejectModalUser.id, 'rejected', trimmed);
                  setRejectionBusy(false);
                  if (!res.ok) {
                    setRejectionError(res.error || 'Could not reject account without reason.');
                    showToast('Rejection Blocked', res.error || 'Rejection reason is required.', 'error');
                    return;
                  }
                  const targetName = rejectModalUser.name;
                  const targetRole = rejectModalUser.role === 'driver' ? 'Driver' : 'Customer';
                  setRejectModalUser(null);
                  setRejectionReasonDraft('');
                  setRejectionError('');
                  showToast(
                    `${targetRole} Rejected & Reason Sent ❌`,
                    res.whatsappSent
                      ? `${targetName} notified on App ✓ & WhatsApp ✓.`
                      : `${targetName} notified on App ✓${
                          res.whatsappNotConfigured
                            ? ' (Add WhatsApp credentials in OTP & WhatsApp Settings for auto-WhatsApp).'
                            : ''
                        }`,
                    'warning'
                  );
                }}
                className="w-full py-3.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 border-2 border-red-800 text-white font-headline font-black text-sm tracking-wide shadow-md cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-base">send</span>
                <span>{rejectionBusy ? 'SENDING REASON...' : 'SEND'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRejectModalUser(null);
                  setRejectionError('');
                }}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-headline font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: LIVE ORDERS & FULL AUDIT */}
      {activeModule === 'orders' && (() => {
        const filteredOrders =
          orderVehicleFilter === 'all'
            ? orders
            : orders.filter((o) => o.vehicleType === orderVehicleFilter);
        const filteredGross = filteredOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
        const filteredComm = filteredOrders.reduce((s, o) => s + Number(o.adminCommission || 0), 0);
        const filteredDriverNet = filteredOrders.reduce((s, o) => s + Number(o.driverNet || 0), 0);

        return (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm p-4 flex items-center justify-center">
            <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-blue-500 max-h-[88vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b pb-2">
                <h2 className="font-headline font-bold text-navy text-sm">Live Orders &amp; Escrow Audit</h2>
                <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold">
                  ✕
                </button>
              </div>

              {/* Vehicle Filter Chips (All + 6 Vehicles) */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setOrderVehicleFilter('all')}
                  className={`px-2.5 py-1 rounded-full shrink-0 cursor-pointer ${
                    orderVehicleFilter === 'all'
                      ? 'bg-navy text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All ({orders.length})
                </button>
                {VEHICLE_IDS.map((vid) => {
                  const spec = getResolvedVehicleSpec(vid, masterConfig.vehiclePricing);
                  const count = orders.filter((o) => o.vehicleType === vid).length;
                  return (
                    <button
                      key={vid}
                      type="button"
                      onClick={() => setOrderVehicleFilter(vid)}
                      className={`px-2.5 py-1 rounded-full shrink-0 cursor-pointer ${
                        orderVehicleFilter === vid
                          ? 'bg-orange text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {spec.shortName} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Filtered Earnings Summary */}
              <div className="grid grid-cols-3 gap-1.5 text-center bg-slate-50 p-2 rounded-xl border border-slate-200 text-[10px]">
                <div>
                  <span className="text-slate-500 block">Gross ({filteredOrders.length})</span>
                  <strong className="font-mono text-navy">{formatAmount(filteredGross)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Admin Comm</span>
                  <strong className="font-mono text-amber-700">{formatAmount(filteredComm)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Driver Net</span>
                  <strong className="font-mono text-emerald-700">{formatAmount(filteredDriverNet)}</strong>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                {filteredOrders.length === 0 ? (
                  <div className="p-4 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                    No orders found for this vehicle filter yet.
                  </div>
                ) : (
                  filteredOrders.map((ord) => (
                    <div key={ord.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                      <div className="flex justify-between items-center">
                        <strong className="text-navy">Order #{ord.id} ({ord.vehicleLabel})</strong>
                        <span className="text-[10px] bg-orange text-white font-bold px-2 py-0.5 rounded font-mono">
                          {ord.status}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-600">
                        {ord.pickup} ➜ {ord.dropoff} ({ord.distanceKm} KM)
                      </div>
                      <div className="text-[10px] bg-white p-2 rounded border border-slate-200 space-y-0.5">
                        <div>
                          Payment Method: <strong className="text-blue-700">{getAdminOrderPaymentMethod(ord.paymentMethod)}</strong> • Order Amount: <strong>{formatAmount(ord.totalAmount)}</strong> • VAT ({ord.vatPct ?? vatPct}%):{' '}
                          <strong>{formatAmount(ord.vatAmount)}</strong>
                        </div>
                        <div className="text-amber-700">Company Share ({ord.adminCommissionPct}%): <strong>{formatAmount(ord.adminCommission)}</strong></div>
                        <div className="text-emerald-700">Partner Share ({ord.driverName}): <strong>{formatAmount(ord.driverNet)}</strong></div>
                        <div className="text-rose-700">Balance to Pay: <strong>{formatAmount(ord.status === 'completed' || ord.status === 'cancelled' ? 0 : ord.driverNet)}</strong></div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveOrderId(ord.id);
                            setActiveModule(null);
                            navigate('orders');
                          }}
                          className="py-1.5 rounded-lg bg-navy text-white font-bold text-[10px] cursor-pointer"
                        >
                          Audit Details
                        </button>
                        <button
                          type="button"
                          onClick={() => openPdfModal(ord)}
                          className="py-1.5 rounded-lg bg-orange text-white font-bold text-[10px] cursor-pointer"
                        >
                          PDF Invoice
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: FULL PAYMENTS PAGE (BANK + MOBILE ACCOUNT + CASH FOR CUSTOMER & DRIVER) */}
      {activeModule === 'withdraw' && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm p-3 sm:p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 space-y-3 shadow-2xl border-2 border-amber-500 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div>
                <h2 className="font-headline font-bold text-navy text-sm">
                  Payments — Bank, Mobile Account &amp; Cash Ledger
                </h2>
                <span className="text-[10px] text-slate-500 font-medium">
                  All Customer &amp; Driver Bank, Mobile Account &amp; Cash Money
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule(null)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer font-bold flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            {/* SUMMARY TOTALS */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200">
                <span className="text-[9px] font-bold text-blue-700 uppercase block">Bank</span>
                <strong className="font-mono text-xs font-black text-navy">
                  {formatAmount(totalBankVolumeAed)}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300">
                <span className="text-[9px] font-bold text-emerald-700 uppercase block">📱 Mobile Acct</span>
                <strong className="font-mono text-xs font-black text-emerald-950">
                  {formatAmount(totalMobileVolumeAed)}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300">
                <span className="text-[9px] font-bold text-amber-800 uppercase block">Cash</span>
                <strong className="font-mono text-xs font-black text-amber-950">
                  {formatAmount(totalCashVolumeAed)}
                </strong>
              </div>
            </div>

            {/* ALL REGISTERED MOBILE ACCOUNTS (CUSTOMER & DRIVER) */}
            <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-300 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <strong className="font-headline text-emerald-950 text-[11px] uppercase flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm text-emerald-700">smartphone</span>
                  <span>Linked Mobile Accounts ({savedMobileAccounts.length})</span>
                </strong>
                <span className="text-[10px] font-mono font-bold text-emerald-800">
                  {formatAmount(totalMobileVolumeAed)} Sent
                </span>
              </div>
              {savedMobileAccounts.length === 0 ? (
                <span className="text-[10px] text-emerald-900/80 block">
                  No mobile accounts added yet — customers &amp; drivers can add JazzCash, Paytm, UPI, etc. in Wallet.
                </span>
              ) : (
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {savedMobileAccounts.map((m) => (
                    <div
                      key={m.id}
                      className="bg-white rounded-lg px-2.5 py-1.5 border border-emerald-200 flex items-center justify-between gap-2 text-[10px]"
                    >
                      <div className="min-w-0">
                        <strong className="text-navy block truncate">
                          {m.bank} · {m.accountNumber || m.exp}
                        </strong>
                        <span className="text-slate-500 block truncate">
                          {m.cardHolder} ({m.ownerRole || 'user'})
                        </span>
                      </div>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold shrink-0">
                        {getCountryByCode(m.countryCode || 'ae').flag} {(m.countryCode || 'ae').toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ALL WITHDRAW HISTORY + DATES (CUSTOMER & DRIVER • BANK & MOBILE ACCOUNT) */}
            <div className="p-2.5 rounded-xl bg-amber-50/80 border-2 border-amber-300 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <strong className="font-headline text-navy text-[11px] uppercase flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm text-amber-700">history</span>
                  <span>All Withdraw History + Dates ({allWithdraws.length})</span>
                </strong>
                <button
                  type="button"
                  onClick={() => setPaymentFilter('withdraws')}
                  className="text-[9px] px-2 py-0.5 rounded bg-navy text-white font-bold cursor-pointer"
                >
                  Filter Withdraws
                </button>
              </div>
              {allWithdraws.length === 0 ? (
                <span className="text-[10px] text-slate-500 block">No withdraw requests submitted yet.</span>
              ) : (
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {[...allWithdraws]
                    .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
                    .map((wd) => {
                      const wdUser =
                        users.find((u) => u.id === wd.userId) || users.find((u) => u.role === wd.roleScope);
                      const isMobWd = isMobileAccountProviderName(wd.bank);
                      return (
                        <div
                          key={`wd_hist_${wd.id}`}
                          className="bg-white rounded-lg px-2.5 py-1.5 border border-amber-200 flex items-center justify-between gap-2 text-[10px]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 flex-wrap">
                              <span
                                className={`text-[8px] px-1.5 py-0.2 rounded font-black uppercase text-white ${
                                  isMobWd ? 'bg-emerald-600' : 'bg-blue-700'
                                }`}
                              >
                                {isMobWd ? '📱 MOBILE' : '🏦 BANK'}
                              </span>
                              <span className="text-[8px] px-1 py-0.2 rounded bg-navy text-white font-bold uppercase">
                                {wd.roleScope}
                              </span>
                              <strong className="text-navy truncate">
                                {wdUser?.name || wd.roleScope} · {wd.bank}
                              </strong>
                            </div>
                            <span className="text-[9px] font-mono text-slate-600 block truncate">
                              A/C: {wd.iban} • 📅 {formatPaymentDate(wd.createdAt, wd.subtitle)}
                            </span>
                          </div>
                          <div className="text-right shrink-0">
                            <strong className="font-mono font-black text-navy block">
                              {formatAmount(wd.amountAed)}
                            </strong>
                            <span
                              className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                wd.status === 'Pending'
                                  ? 'bg-amber-200 text-amber-950'
                                  : wd.status === 'Rejected'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {wd.status}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* FILTER TABS */}
            <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
              {(
                [
                  { id: 'all', label: `All (${fullPaymentEntries.length})` },
                  { id: 'withdraws', label: `💸 Withdraws (${allWithdraws.length})` },
                  { id: 'mobile', label: `📱 Mobile (${fullPaymentEntries.filter((p) => p.paymentType === 'MOBILE').length})` },
                  { id: 'bank', label: `🏦 Bank (${fullPaymentEntries.filter((p) => p.paymentType === 'BANK').length})` },
                  { id: 'cash', label: `💵 Cash (${fullPaymentEntries.filter((p) => p.paymentType === 'CASH').length})` },
                  { id: 'customer', label: `Customer (${fullPaymentEntries.filter((p) => p.roleScope === 'customer').length})` },
                  { id: 'driver', label: `Driver (${fullPaymentEntries.filter((p) => p.roleScope === 'driver').length})` },
                  { id: 'pending', label: `Pending (${pendingWithdraws.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPaymentFilter(tab.id)}
                  className={`py-1.5 px-2.5 rounded-lg border cursor-pointer truncate flex-1 min-w-[23%] ${
                    paymentFilter === tab.id
                      ? 'bg-navy text-white border-navy'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-navy'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-3 text-xs">
              {filteredPayments.length === 0 && (
                <div className="p-4 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                  No payments in this filter.
                </div>
              )}

              {filteredPayments.map((p) => (
                <div
                  key={p.id}
                  className={`p-3 rounded-xl border-2 space-y-2.5 ${
                    p.paymentType === 'CASH'
                      ? 'bg-amber-50/60 border-amber-300'
                      : p.paymentType === 'MOBILE'
                        ? 'bg-emerald-50/60 border-emerald-300'
                        : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  {/* HEADER: PAYMENT TYPE (BANK / MOBILE / CASH), ROLE SCOPE, AMOUNT & DATE */}
                  <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 pb-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${
                            p.paymentType === 'CASH'
                              ? 'bg-amber-500 text-white'
                              : p.paymentType === 'MOBILE'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-blue-700 text-white'
                          }`}
                        >
                          {p.paymentType === 'CASH' ? '💵 CASH' : p.paymentType === 'MOBILE' ? '📱 MOBILE' : '🏦 BANK'}
                        </span>
                        <span className="text-[9px] bg-navy text-white px-1.5 py-0.5 rounded uppercase font-bold">
                          {p.roleScope}
                        </span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            p.status === 'Pending'
                              ? 'bg-amber-200 text-amber-950'
                              : p.status === 'Rejected'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                      <strong className="text-navy text-xs block mt-1 truncate">{p.title}</strong>
                      <span className="text-[10px] text-slate-500 font-medium block">
                        Date: {p.dateLabel}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <strong className="font-mono font-black text-sm text-navy block">
                        {formatAmount(p.amountAed)}
                      </strong>
                    </div>
                  </div>

                  {/* WHO PAID (PHOTO + NAME + COUNTRY + FLAG) */}
                  <div className="bg-white rounded-lg p-2 border border-slate-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-full overflow-hidden border border-orange shrink-0 bg-slate-100">
                        <SmartImage
                          src={p.whoPaidPhoto}
                          alt={p.whoPaidName}
                          className="w-full h-full object-cover"
                          fallbackText={p.whoPaidName.slice(0, 2).toUpperCase()}
                        />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[9px] font-bold uppercase text-slate-400 block leading-none">
                          Who Paid ({p.whoPaidRole})
                        </span>
                        <strong className="text-navy text-xs block truncate">{p.whoPaidName}</strong>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-navy shrink-0">
                      {p.whoPaidFlag} {p.whoPaidCountryName}
                    </span>
                  </div>

                  {/* FROM WHICH BANK ACCOUNT + BANK NAME */}
                  <div className="bg-white rounded-lg p-2 border border-slate-200 text-[11px] space-y-0.5">
                    <span className="text-[9px] font-bold uppercase text-slate-400 block">
                      {p.paymentType === 'CASH' ? 'Payment Channel' : 'Bank Name & Account'}
                    </span>
                    <strong className="text-navy block">{p.bankName}</strong>
                    <span className="text-[10px] font-mono text-slate-600 block">{p.bankAccount}</span>
                  </div>

                  {/* WHO RECEIVED (PHOTO + NAME + COUNTRY + FLAG) */}
                  <div className="bg-white rounded-lg p-2 border border-slate-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-full overflow-hidden border border-emerald-500 shrink-0 bg-slate-100">
                        <SmartImage
                          src={p.whoReceivedPhoto}
                          alt={p.whoReceivedName}
                          className="w-full h-full object-cover"
                          fallbackText={p.whoReceivedName.slice(0, 2).toUpperCase()}
                        />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[9px] font-bold uppercase text-emerald-700 block leading-none">
                          Who Received ({p.whoReceivedRole})
                        </span>
                        <strong className="text-navy text-xs block truncate">{p.whoReceivedName}</strong>
                        {(p.whoReceivedMobile || p.whoReceivedEmail || p.whoReceivedIdNumber) && (
                          <span className="text-[10px] text-slate-600 block break-words">
                            Mobile: <strong className="font-mono text-slate-900">{p.whoReceivedMobile || '—'}</strong> · Gmail: <strong className="text-slate-900">{p.whoReceivedEmail || '—'}</strong> · ID Card: <strong className="font-mono text-slate-900">{p.whoReceivedIdNumber || '—'}</strong>
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 shrink-0">
                      {p.whoReceivedFlag} {p.whoReceivedCountryName}
                    </span>
                  </div>

                  {p.withdrawTxId && p.status === 'Pending' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await approveWithdraw(
                            p.withdrawTxId!,
                            p.withdrawScope === 'customer' ? 'Accepted' : 'Paid'
                          );
                          showToast('Payout Approved ✅', `${formatAmount(p.amountAed)} marked paid.`, 'success');
                        }}
                        className="py-2 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        APPROVE ✅
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await approveWithdraw(p.withdrawTxId!, 'Rejected');
                          showToast('Payout Rejected', 'Marked rejected.', 'warning');
                        }}
                        className="py-2 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                      >
                        REJECT ❌
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: COMMISSION CONTROLLER (0% TO 100%) */}
      {activeModule === 'earnings' && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-emerald-500 text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h2 className="font-headline font-bold text-navy text-sm">Admin Commission Controller</h2>
              <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={commDraft}
                onChange={(e) => {
                  const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  setCommDraft(val);
                  setCommInputText(String(val));
                }}
                className="flex-1 accent-orange"
              />
              <div className="flex items-center gap-0.5 shrink-0">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={commInputText}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setCommInputText(raw);
                    if (raw === '') {
                      setCommDraft(0);
                      return;
                    }
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed)) {
                      const clamped = Math.max(0, Math.min(100, Math.round(parsed)));
                      setCommDraft(clamped);
                    }
                  }}
                  onBlur={() => {
                    const clamped = Math.max(0, Math.min(100, Number.isFinite(commDraft) ? commDraft : 0));
                    setCommDraft(clamped);
                    setCommInputText(String(clamped));
                  }}
                  className="w-14 bg-slate-50 border-2 border-slate-300 rounded-lg px-2 py-1 font-mono font-bold text-sm text-navy text-center outline-none focus:border-orange"
                />
                <span className="font-mono font-bold text-navy">%</span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="text-xs font-semibold text-navy">
                Admin keeps <strong>{commDraft}%</strong> — Driver receives <strong>{100 - commDraft}%</strong>
              </p>
              {commDraft === 0 && (
                <span className="text-[11px] font-bold text-emerald-700 block">
                  0% Commission Active: Driver gets full 100% payment, Admin gets 0.
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold">
              {[0, 10, 18, 25].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setCommDraft(preset);
                    setCommInputText(String(preset));
                  }}
                  className={`py-1.5 rounded-lg border cursor-pointer font-mono ${
                    commDraft === preset
                      ? 'bg-navy text-white border-navy'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {preset}%
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={async () => {
                const finalVal =
                  commInputText === ''
                    ? 0
                    : Math.max(0, Math.min(100, Number.isFinite(Number(commInputText)) ? Number(commInputText) : commDraft));
                await setCommissionPct(finalVal);
                setActiveModule(null);
                showToast(
                  'Commission Updated ✓',
                  `Saved ${finalVal}% — Admin keeps ${finalVal}% · Driver receives ${100 - finalVal}%.`,
                  'success'
                );
              }}
              className="w-full py-2.5 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold cursor-pointer"
            >
              SAVE
            </button>
          </div>
        </div>
      )}

      {/* MODAL: USERS DIRECTORY */}
      {activeModule === 'users' && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-purple-500 max-h-[85vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h2 className="font-headline font-bold text-navy text-sm">Users Directory ({users.length})</h2>
              <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>
            {users.map((u) => (
              <div
                key={u.id}
                onClick={() => {
                  setSelectedApprovalPartner(u);
                }}
                className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center gap-2 cursor-pointer hover:border-orange"
              >
                <div className="min-w-0">
                  <strong className="text-navy block truncate">{u.name}</strong>
                  <span className="text-[10px] text-slate-500 block truncate">
                    {[u.phone, u.email].filter(Boolean).join(' • ')}
                  </span>
                  {u.role === 'driver' && (
                    <span className="text-[10px] text-amber-700 font-semibold">
                      Cash In Hand: {formatAmount(u.cashInHand)}
                    </span>
                  )}
                </div>
                <div className="text-right shrink-0 space-y-0.5">
                  <span className="text-[10px] font-bold uppercase text-orange block">{u.role}</span>
                  <span className="text-[9px] font-mono text-slate-500 uppercase block">{u.approvalStatus}</span>
                  <span className="text-[9px] font-bold text-navy underline block">Profile &amp; Docs</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: ZONES */}
      {activeModule === 'zones' && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-orange text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h2 className="font-headline font-bold text-navy text-sm">Dispatch Zones</h2>
              <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>
            {zones.map((z) => (
              <div
                key={z.id}
                onClick={() => setSelectedZoneId(z.id)}
                className={`p-2.5 rounded-xl border flex justify-between cursor-pointer ${
                  z.id === selectedZoneId ? 'border-orange bg-orange/5' : 'border-slate-200'
                }`}
              >
                <strong className="text-navy">{z.name}</strong>
                <span>{z.drivers} Drivers</span>
              </div>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newZoneName.trim()) return;
                setZones((prev) => [
                  ...prev,
                  {
                    id: `z_${Date.now()}`,
                    name: newZoneName.trim(),
                    shape: 'circle',
                    cx: 120,
                    cy: 90,
                    radius: 25,
                    color: '#FF6B00',
                    drivers: 40,
                  },
                ]);
                setNewZoneName('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                placeholder="New zone name..."
                value={newZoneName}
                onChange={(e) => setNewZoneName(e.target.value)}
                className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5"
              />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">
                Add
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COMPANY CONTACT */}
      {activeModule === 'company-contact' && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-orange text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h2 className="font-headline font-bold text-navy text-sm">Company Contact Settings</h2>
              <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveContact} className="space-y-2">
              <label className="block space-y-0.5">
                <span className="text-[10px] font-bold text-slate-600">Support Phone</span>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5"
                  required
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[10px] font-bold text-slate-600">Support Email</span>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5"
                  required
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[10px] font-bold text-emerald-700">
                  Company WhatsApp Number (Shown to Customers &amp; Partners)
                </span>
                <input
                  type="text"
                  value={contactWa}
                  onChange={(e) => setContactWa(e.target.value)}
                  placeholder="+971 50 123 4567"
                  className="w-full border border-emerald-400 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                  required
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[10px] font-bold text-slate-600">Office Address</span>
                <textarea
                  rows={2}
                  value={contactAddress}
                  onChange={(e) => setContactAddress(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2"
                  required
                />
              </label>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-orange text-white font-bold cursor-pointer">
                SAVE &amp; SYNC
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MANAGER ACCOUNTS & TICKED PERMISSIONS (SUPER ADMIN ONLY) */}
      {isSuperAdmin && activeModule === 'managers' && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 space-y-3.5 shadow-2xl border-2 border-navy max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <div>
                <h2 className="font-headline font-bold text-navy text-sm">Manager Accounts &amp; Permissions</h2>
                <span className="text-[10px] text-slate-500">
                  Admin keeps Main Control • Manager sees only ticked pages
                </span>
              </div>
              <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold text-sm">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateManager} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <strong className="font-headline text-navy block text-xs uppercase">Create Manager Account</strong>
              <input
                type="text"
                placeholder="Manager Full Name (e.g. Omar Ali)"
                value={mgrName}
                onChange={(e) => setMgrName(e.target.value)}
                required
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-semibold text-navy"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="tel"
                  placeholder="Enter Mobile Number"
                  value={mgrMobile}
                  onChange={(e) => setMgrMobile(e.target.value)}
                  required
                  className="bg-white border border-slate-300 rounded-lg px-3 py-2 font-semibold text-navy placeholder:text-[#9CA3AF]"
                />
                <input
                  type="text"
                  maxLength={8}
                  inputMode="numeric"
                  placeholder="Manager PIN (4-8 digits)"
                  value={mgrPin}
                  onChange={(e) => setMgrPin(e.target.value.replace(/\D/g, ''))}
                  required
                  className="bg-white border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-navy"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">
                  Tick Permissions Allowed for This Manager:
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {MANAGER_PERMISSION_LABELS.map((item) => {
                    const checked = mgrPerms[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`flex items-center gap-1.5 p-2 rounded-lg border font-bold cursor-pointer select-none ${
                          checked
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setMgrPerms((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="accent-orange w-3.5 h-3.5"
                        />
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={mgrBusy}
                className="w-full py-2.5 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold cursor-pointer disabled:opacity-50"
              >
                {mgrBusy ? 'CREATING...' : 'CREATE MANAGER ACCOUNT'}
              </button>
            </form>

            <div className="space-y-2">
              <strong className="font-headline text-navy block text-xs">
                Existing Managers ({managers.length})
              </strong>
              {managers.length === 0 ? (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-center text-slate-500">
                  No Managers added yet. Create one above to delegate specific pages.
                </div>
              ) : (
                managers.map((mgr) => (
                  <div key={mgr.id} className="p-3 rounded-xl border border-slate-200 bg-white space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <strong className="text-navy font-bold block">{mgr.name}</strong>
                        <span className="text-[10px] font-mono text-slate-500 block">
                          {mgr.mobile} {mgr.lastLogin ? `• Last: ${mgr.lastLogin}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateManager(mgr.id, { active: !mgr.active })}
                          className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                            mgr.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {mgr.active ? 'Active ✓' : 'Disabled'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteManager(mgr.id);
                            showToast('Manager Removed', `${mgr.name} removed.`, 'info');
                          }}
                          className="px-2 py-1 rounded bg-red-50 text-red-700 font-bold text-[10px] cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1">
                      {MANAGER_PERMISSION_LABELS.map((item) => {
                        const checked = Boolean(mgr.permissions?.[item.key]);
                        return (
                          <label
                            key={item.key}
                            className={`flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-bold cursor-pointer ${
                              checked
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                : 'bg-slate-50 border-slate-200 text-slate-500'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                updateManager(mgr.id, {
                                  permissions: { ...mgr.permissions, [item.key]: e.target.checked },
                                })
                              }
                              className="accent-orange w-3 h-3"
                            />
                            <span>{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADMIN / MANAGER LIVE CHAT MONITOR */}
      {perms.chat && activeModule === 'chat' && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 space-y-3 shadow-2xl border-2 border-teal-500 max-h-[88vh] flex flex-col text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <div>
                <h2 className="font-headline font-bold text-navy text-sm">Order Support Chat Monitor</h2>
                <span className="text-[10px] text-slate-500">View Customer &amp; Driver chats and send HQ replies</span>
              </div>
              <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>

            <select
              value={selectedChatOrderId}
              onChange={(e) => setSelectedChatOrderId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-bold text-navy"
            >
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  Order #{o.id} — {o.customerName} &amp; {o.driverName} ({o.status})
                </option>
              ))}
            </select>

            <div className="flex-1 overflow-y-auto space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5 min-h-[180px] max-h-64">
              {chats.filter((c) => c.orderId === selectedChatOrderId).length === 0 ? (
                <div className="text-center text-slate-400 py-6">No messages on this order yet.</div>
              ) : (
                chats
                  .filter((c) => c.orderId === selectedChatOrderId)
                  .map((m) => (
                    <div
                      key={m.id}
                      className={`p-2 rounded-lg border ${
                        m.senderRole === 'admin'
                          ? 'bg-orange/10 border-orange/40'
                          : m.senderRole === 'driver'
                            ? 'bg-emerald-50 border-emerald-200'
                            : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className="text-navy uppercase">
                          {m.senderName} ({m.senderRole})
                        </span>
                        <span className="text-slate-400">{m.time}</span>
                      </div>
                      {m.msgType === 'voice' ? (
                        <div className="flex items-center gap-2 mt-1">
                          <button
                            type="button"
                            onClick={() => toggleAdminVoicePlay(m.id, m.mediaData, m.durationSec)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer ${
                              adminPlayingVoiceId === m.id ? 'bg-orange' : 'bg-emerald-600 hover:bg-emerald-700'
                            }`}
                          >
                            <span className="material-symbols-outlined text-sm">
                              {adminPlayingVoiceId === m.id ? 'pause' : 'play_arrow'}
                            </span>
                            <span>{adminPlayingVoiceId === m.id ? 'Pause' : 'Play'}</span>
                          </button>
                          <span className="text-navy font-semibold">{m.text}</span>
                        </div>
                      ) : (
                        <p className="text-navy mt-0.5">{m.text}</p>
                      )}
                    </div>
                  ))
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!adminChatReply.trim()) return;
                await sendChatMessage({
                  orderId: selectedChatOrderId,
                  senderRole: 'admin',
                  senderName: isManager && adminSession ? `Manager (${adminSession.name})` : 'Super Admin HQ',
                  msgType: 'text',
                  text: adminChatReply.trim(),
                });
                setAdminChatReply('');
                showToast('Message Sent ✓', `Reply delivered to Order #${selectedChatOrderId}.`, 'success');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                placeholder="Type official HQ / Manager message..."
                value={adminChatReply}
                onChange={(e) => setAdminChatReply(e.target.value)}
                className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-navy outline-none focus:border-navy"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-orange text-white font-bold cursor-pointer"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SECURITY AUDIT */}
      {isSuperAdmin && activeModule === 'audit' && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-navy text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h2 className="font-headline font-bold text-navy text-sm">Security Audit Log</h2>
              <button type="button" onClick={() => setActiveModule(null)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>
            <div className="space-y-2">
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                <strong className="text-navy block">Admin Access &amp; Forgot PIN Security</strong>
                <span className="text-slate-600">
                  Mobile + PIN Login Active ({masterAdmin.mobile}) • Forgot PIN uses Firebase SMS OTP
                </span>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                <strong className="text-navy block">Manager Delegation ({managers.length} Active)</strong>
                <span className="text-slate-600">
                  Managers only see pages ticked by Super Admin. Main Control remains locked to Super Admin.
                </span>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                <strong className="text-navy block">Admin Master Control Governance</strong>
                <span className="text-slate-600">
                  All new Customer &amp; Driver accounts require approval. Global VAT ({vatPct}%), Branding &amp; Prices synced via SQLite.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CHANGE SUPER ADMIN MOBILE NUMBER (OTP VERIFY + SAVE) */}
      {isSuperAdmin && changeMobileOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-navy text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <div>
                <strong className="font-headline text-sm text-navy block">Change Admin Mobile Number</strong>
                <span className="text-[10px] text-slate-500">Current: {masterAdmin.mobile}</span>
              </div>
              <button
                type="button"
                onClick={() => setChangeMobileOpen(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold cursor-pointer flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            {mobileError && (
              <div className="p-2 rounded-lg bg-red-50 border border-red-300 text-red-700 font-bold text-[11px]">
                {mobileError}
              </div>
            )}

            <form onSubmit={handleSaveNewAdminMobile} className="space-y-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Enter New Mobile Number:</label>
                <div className="flex gap-1.5">
                  <input
                    type="tel"
                    value={newAdminMobile}
                    onChange={(e) => {
                      setNewAdminMobile(e.target.value);
                      setMobileOtpSent(false);
                      setMobileOtpVerified(false);
                      setMobileChangeToken('');
                      if (mobileError) setMobileError('');
                    }}
                    placeholder="e.g. +971 50 987 6543"
                    required
                    className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-semibold text-navy outline-none focus:border-navy"
                  />
                  <button
                    type="button"
                    disabled={mobileBusy}
                    onClick={() => void handleSendNewMobileOtp()}
                    className="px-3 py-2 rounded-lg bg-navy hover:bg-navy-dark text-white font-bold text-[11px] shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {mobileOtpSent ? 'Resend OTP' : 'Send OTP'}
                  </button>
                </div>
              </div>

              {mobileOtpSent && (
                <>
                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold text-[11px]">
                    Firebase SMS OTP sent to {mobileSentPhoneE164} ✓
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Verify 6-Digit OTP:</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        maxLength={6}
                        inputMode="numeric"
                        value={mobileOtpCode}
                        onChange={(e) => {
                          setMobileOtpCode(e.target.value.replace(/\D/g, ''));
                          if (mobileOtpVerified) {
                            setMobileOtpVerified(false);
                            setMobileChangeToken('');
                          }
                          if (mobileError) setMobileError('');
                        }}
                        placeholder="6-digit OTP"
                        disabled={mobileOtpVerified}
                        className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-center tracking-widest text-navy outline-none focus:border-orange disabled:opacity-70"
                      />
                      <button
                        type="button"
                        disabled={mobileBusy || mobileOtpVerified}
                        onClick={() => void handleVerifyNewMobileOtp()}
                        className={`px-3 py-2 rounded-lg font-bold text-[11px] shrink-0 cursor-pointer disabled:opacity-70 ${
                          mobileOtpVerified
                            ? 'bg-emerald-600 text-white'
                            : 'bg-orange hover:bg-orange-dark text-white'
                        }`}
                      >
                        {mobileOtpVerified ? 'Verified ✓' : 'Verify OTP'}
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div id="admin-mobile-recaptcha-container" className="flex justify-center" />

              <button
                type="submit"
                disabled={mobileBusy || !mobileOtpVerified}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-bold cursor-pointer disabled:opacity-40 shadow"
              >
                {mobileBusy ? 'SAVING...' : 'SAVE'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CHANGE ADMIN PIN (4-8 DIGITS) */}
      {isSuperAdmin && changePinOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-navy text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <strong className="font-headline text-sm text-navy">Change Super Admin PIN</strong>
              <button type="button" onClick={() => setChangePinOpen(false)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>
            <form onSubmit={handleSavePin} autoComplete="off" className="space-y-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Current PIN:</label>
                <input
                  type="text"
                  name="sc-master-old-pin"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  maxLength={8}
                  inputMode="numeric"
                  value={oldPinInput}
                  onChange={(e) => setOldPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter current PIN"
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-navy sc-secret-mask"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">New PIN (4–8 Digits):</label>
                <input
                  type="text"
                  name="sc-master-new-pin"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  maxLength={8}
                  inputMode="numeric"
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter new PIN"
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-navy sc-secret-mask"
                />
              </div>
              <button
                type="submit"
                disabled={pinBusy}
                className="w-full py-2.5 rounded-xl bg-orange text-white font-headline font-bold cursor-pointer"
              >
                {pinBusy ? 'UPDATING...' : 'UPDATE MASTER PIN'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ==================== NEW PAGE: OTP & WHATSAPP SETTINGS (SUPER ADMIN) ==================== */}
      {isSuperAdmin && activeModule === 'otp-whatsapp' && (
        <div className="fixed inset-0 z-50 bg-slate-100 overflow-y-auto pb-24">
          <header className="bg-navy text-white px-4 py-3.5 shadow-md sticky top-0 z-40">
            <div className="max-w-md mx-auto flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveModule(null)}
                className="flex items-center gap-1 text-xs font-bold bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">arrow_back</span>
                <span>Back</span>
              </button>
              <div className="text-center">
                <h2 className="font-headline text-sm font-bold text-white leading-tight">
                  OTP &amp; WhatsApp Settings
                </h2>
                <span className="text-[10px] text-orange font-semibold block">
                  SMS (Firebase Phone Auth) + WhatsApp Cloud API
                </span>
              </div>
              <span
                className={`text-[9px] font-bold px-2 py-1 rounded-full ${
                  otpGatewayStatus.whatsappConfigured
                    ? 'bg-emerald-500 text-white'
                    : 'bg-amber-400 text-navy'
                }`}
              >
                {otpGatewayStatus.whatsappConfigured ? 'WA ON ✓' : 'Optional'}
              </span>
            </div>
          </header>

          <main className="max-w-md mx-auto p-4 space-y-4 text-xs">
            <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-3.5 text-emerald-950 space-y-1">
              <strong className="font-headline text-xs block text-emerald-900">
                Firebase Phone Authentication ({firebaseWebConfig.projectId}) Active
              </strong>
              <p className="text-[11px] leading-relaxed text-emerald-900/90">
                Login, Create Account, and Password Recovery use real Firebase Phone Authentication via SMS OTP + reCAPTCHA. WhatsApp Business notifications are optional.
              </p>
            </div>

            <form
              onSubmit={handleSaveOtpWhatsappSettings}
              className="bg-white rounded-2xl p-4 border-2 border-navy/15 shadow-sm space-y-3.5"
            >
              <div>
                <label className="block font-headline font-bold text-navy mb-1">
                  1. WhatsApp Business Number
                </label>
                <input
                  type="tel"
                  placeholder="e.g. +971 50 123 4567"
                  value={waBusinessNumber}
                  onChange={(e) => setWaBusinessNumber(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-navy outline-none focus:border-navy focus:bg-white"
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Optional sender display number linked to your Meta WhatsApp Business account.
                </span>
              </div>

              <div>
                <label className="block font-headline font-bold text-navy mb-1">
                  2. WhatsApp Phone Number ID
                </label>
                <input
                  type="text"
                  placeholder="e.g. 482910384719203"
                  value={waPhoneNumberId}
                  onChange={(e) => setWaPhoneNumberId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-mono font-semibold text-navy outline-none focus:border-navy focus:bg-white"
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  From Meta Developer Portal → WhatsApp → API Setup → Phone number ID.
                </span>
              </div>

              <div>
                <label className="block font-headline font-bold text-navy mb-1">
                  3. WhatsApp Token
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    name="sc-wa-access-token"
                    autoComplete="off"
                    aria-autocomplete="none"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                    placeholder="Paste Meta WhatsApp Cloud API Access Token"
                    value={waAccessToken}
                    onChange={(e) => setWaAccessToken(e.target.value)}
                    className={`w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 pr-10 py-2.5 text-xs font-mono text-navy outline-none focus:border-navy focus:bg-white ${!showWaToken ? 'sc-secret-mask' : ''}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowWaToken((v) => !v)}
                    className="absolute right-2.5 text-slate-500 hover:text-navy cursor-pointer"
                    aria-label={showWaToken ? 'Hide WhatsApp Token' : 'Show WhatsApp Token'}
                  >
                    <span className="material-symbols-outlined text-base">
                      {showWaToken ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Stored securely on the server and never exposed to Customer/Driver browsers.
                </span>
              </div>

              <div>
                <label className="block font-headline font-bold text-navy mb-1">
                  4. SMS API Key (Firebase API Key)
                </label>
                <input
                  type="text"
                  placeholder="Optional — Leave blank to use provisioned Firebase API Key"
                  value={smsApiKey}
                  onChange={(e) => setSmsApiKey(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-mono font-semibold text-navy outline-none focus:border-navy focus:bg-white"
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Firebase Phone Auth SMS OTP is pre-wired. Paste a custom Firebase Web API Key here anytime if needed.
                </span>
              </div>

              <div>
                <label className="block font-headline font-bold text-navy mb-1">
                  WhatsApp Template Name (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. otp_verification (leave blank for session text)"
                  value={waTemplateName}
                  onChange={(e) => setWaTemplateName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-mono text-navy outline-none focus:border-navy focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={otpSettingsBusy}
                className="w-full py-3.5 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-black text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-base">save</span>
                <span>{otpSettingsBusy ? 'SAVING...' : 'SAVE'}</span>
              </button>
            </form>
          </main>
        </div>
      )}

      {/* ==================== MODAL: CASH REFUND REQUESTS & HISTORY ==================== */}
      {isSuperAdmin && activeModule === 'refunds' && (
        <div className="fixed inset-0 z-50 bg-slate-100 overflow-y-auto pb-24">
          <header className="bg-navy text-white px-4 py-3.5 shadow-md sticky top-0 z-40">
            <div className="max-w-md mx-auto flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveModule(null)}
                className="flex items-center gap-1 text-xs font-bold bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">arrow_back</span>
                <span>Back</span>
              </button>
              <div className="text-center">
                <h2 className="font-headline text-sm font-bold text-white leading-tight">
                  Cash Refund Requests
                </h2>
                <span className="text-[10px] text-orange font-semibold block">
                  {pendingRefundRequests.length} Pending · {refundHistoryRequests.length} Refund History
                </span>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-red-600 text-white font-mono">
                {pendingRefundRequests.length} Open
              </span>
            </div>
          </header>

          <main className="max-w-md mx-auto p-4 space-y-3 text-xs">
            {/* Filter Tabs */}
            <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs font-bold">
              {(
                [
                  { id: 'pending', label: `Pending (${pendingRefundRequests.length})` },
                  { id: 'history', label: `Refund History (${refundHistoryRequests.length})` },
                  { id: 'all', label: `All (${refundRequests.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRefundTab(t.id)}
                  className={`py-2 px-2 rounded-xl text-[11px] cursor-pointer transition-all ${
                    refundTab === t.id ? 'bg-navy text-white shadow' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {displayedRefundRequests.length === 0 ? (
              <div className="bg-white rounded-2xl p-6 border border-slate-200 text-center space-y-1.5">
                <span className="material-symbols-outlined text-3xl text-slate-300 block">currency_exchange</span>
                <strong className="text-navy font-headline block">No Refund Requests Here</strong>
                <span className="text-[11px] text-slate-500 block">
                  {refundTab === 'pending'
                    ? 'All pending cash/bank refund requests have been resolved.'
                    : 'Customer and Driver refund requests submitted from the app appear here.'}
                </span>
              </div>
            ) : (
              displayedRefundRequests.map((req) => {
                const countryInfo = detectCountryFromPhone(req.requesterPhone, 'ae');
                const isPending = req.status === 'pending';
                const showBankInputs = bankFormRefundId === req.id;
                const isBusy = refundBusyId === req.id;

                return (
                  <div
                    key={req.id}
                    className={`bg-white rounded-2xl p-3.5 border-2 shadow-sm space-y-3 ${
                      isPending ? 'border-red-300' : 'border-emerald-300'
                    }`}
                  >
                    {/* Header: Who Requested Photo + Name + Number + Amount */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-12 h-12 rounded-full border-2 border-orange overflow-hidden shrink-0 bg-slate-100">
                          <SmartImage
                            src={req.requesterPhoto}
                            alt={req.requesterName}
                            className="w-full h-full object-cover"
                            fallbackText={req.requesterName.slice(0, 2).toUpperCase()}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <strong className="font-headline text-sm text-navy font-bold truncate">
                              {req.requesterName}
                            </strong>
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                req.requesterRole === 'driver'
                                  ? 'bg-orange/15 text-orange'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {req.requesterRole}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono font-bold text-slate-700 block">
                            {countryInfo.flag} {req.requesterPhone}
                          </span>
                          <span className="text-[10px] text-slate-500 block">
                            Order ID: <strong className="text-navy font-mono">#{req.orderId}</strong> •{' '}
                            {formatPaymentDate(req.createdAt)}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <strong className="font-headline font-black text-base text-red-700 font-mono block">
                          {formatAmount(req.amountAed)}
                        </strong>
                        <span
                          className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full uppercase mt-0.5 ${
                            req.status === 'pending'
                              ? 'bg-amber-100 text-amber-900'
                              : req.status === 'approved_cash'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {req.status === 'pending'
                            ? 'PENDING'
                            : req.status === 'approved_cash'
                              ? 'REFUNDED BY CASH'
                              : 'REFUNDED BY BANK'}
                        </span>
                      </div>
                    </div>

                    {/* Reason Message */}
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">
                        Reason Message:
                      </span>
                      <p className="text-navy font-semibold leading-snug">{req.reason}</p>
                    </div>

                    {isPending ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApproveRefundByCash(req.id)}
                            className="py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-black text-xs shadow flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-base">local_atm</span>
                            <span>{isBusy && !showBankInputs ? 'PROCESSING...' : 'Refund by CASH'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              if (showBankInputs) {
                                setBankFormRefundId(null);
                              } else {
                                setBankFormRefundId(req.id);
                                setRefundBankName('');
                                setRefundAccountNumber('');
                              }
                            }}
                            className={`py-3 px-3 rounded-xl font-headline font-black text-xs shadow flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                              showBankInputs
                                ? 'bg-slate-700 text-white'
                                : 'bg-navy hover:bg-navy-dark text-white'
                            }`}
                          >
                            <span className="material-symbols-outlined text-base">account_balance</span>
                            <span>Refund by BANK</span>
                          </button>
                        </div>

                        {showBankInputs && (
                          <div className="p-3 rounded-xl bg-blue-50 border-2 border-blue-300 space-y-2.5">
                            <strong className="font-headline text-navy block text-xs">
                              Enter Bank / Mobile Details to Refund {formatAmount(req.amountAed)}
                            </strong>
                            <div className="flex flex-wrap gap-1">
                              {getCountryBankingConfig(countryInfo.countryCode).allOptions.map((opt) => (
                                <button
                                  key={opt.name}
                                  type="button"
                                  onClick={() => setRefundBankName(opt.name)}
                                  className={`px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer ${
                                    refundBankName === opt.name
                                      ? 'bg-navy text-white border-navy'
                                      : 'bg-white text-navy border-slate-300'
                                  }`}
                                >
                                  {opt.kind === 'mobile_account' ? `📱 ${opt.name}` : opt.name}
                                </button>
                              ))}
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                                Bank / Mobile Provider Name <span className="text-red-600">*</span>
                              </label>
                              <input
                                type="text"
                                placeholder={`e.g. ${getCountryBankingConfig(countryInfo.countryCode).allOptions.map((o) => o.name).join(' / ')}`}
                                value={refundBankName}
                                onChange={(e) => setRefundBankName(e.target.value)}
                                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-navy outline-none focus:border-navy"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                                {getCountryBankingConfig(countryInfo.countryCode).accountLabel} <span className="text-red-600">*</span>
                              </label>
                              <input
                                type="text"
                                placeholder={getCountryBankingConfig(countryInfo.countryCode).defaultAccountPlaceholder}
                                value={refundAccountNumber}
                                onChange={(e) => setRefundAccountNumber(e.target.value)}
                                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold text-navy outline-none focus:border-navy"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleApproveRefundByBank(req.id)}
                              className="w-full py-2.5 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-black text-xs shadow cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? 'SENDING BANK REFUND...' : 'APPROVE & SEND BANK REFUND'}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-950 space-y-1">
                        <div className="flex items-center justify-between font-bold">
                          <span>
                            Method: {req.refundMethod === 'bank' ? 'BANK TRANSFER' : 'CASH'}
                          </span>
                          <span className="text-[10px] text-emerald-700">
                            {formatPaymentDate(req.resolvedAt || req.createdAt)}
                          </span>
                        </div>
                        {req.refundMethod === 'bank' && (req.bankName || req.accountNumber) && (
                          <div className="font-mono text-[10px] text-navy font-bold">
                            Bank: {req.bankName} • Acc: {req.accountNumber}
                          </div>
                        )}
                        <div className="text-[10px] text-emerald-800">
                          Message Sent: &ldquo;Your Refund of {req.amountAed.toFixed(2)} AED is Done by{' '}
                          {req.refundMethod === 'bank' ? 'Bank' : 'Cash'}&rdquo;
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </main>
        </div>
      )}

      {/* ==================== MODAL: GLOBAL AUTO PAYMENT SYSTEM ==================== */}
      {isSuperAdmin && activeModule === 'global-auto-pay' && (
        <div className="fixed inset-0 z-50 bg-slate-100 overflow-y-auto pb-24">
          <header className="bg-navy text-white px-4 py-3.5 shadow-md sticky top-0 z-40">
            <div className="max-w-md mx-auto flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveModule(null)}
                className="flex items-center gap-1 text-xs font-bold bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">arrow_back</span>
                <span>Back</span>
              </button>
              <div className="text-center">
                <h2 className="font-headline text-sm font-bold text-white leading-tight">
                  Global Auto Payment System
                </h2>
                <span className="text-[10px] text-emerald-300 font-semibold block">
                  Fully Automatic · No Manual Click Required
                </span>
              </div>
              <span className="text-[9px] font-bold px-2 py-1 rounded-full bg-emerald-500 text-white font-mono">
                {commissionPct}% Auto
              </span>
            </div>
          </header>

          <main className="max-w-md mx-auto p-4 space-y-3.5 text-xs">
            {/* SEPARATE GLOBAL ACCOUNT DASHBOARD */}
            <section className="bg-gradient-to-br from-navy to-slate-900 text-white rounded-2xl p-4 shadow-lg border border-emerald-400/40 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-emerald-300 block">
                    Separate Global Account Dashboard
                  </span>
                  <strong className="font-headline font-black text-2xl text-white font-mono">
                    {formatAmount(displayGlobalBalanceAed)}
                  </strong>
                  <span className="text-[10px] text-slate-300 block">
                    Total Global Balance (Admin Commission Retained: {formatAmount(totalAdminCommissionAed)})
                  </span>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-2xl">account_balance</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-white/10 border border-white/10">
                  <span className="text-[10px] text-emerald-300 block font-semibold">Today In</span>
                  <strong className="font-mono font-black text-white text-xs">
                    +{formatAmount(todayInAed)}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-white/10 border border-white/10">
                  <span className="text-[10px] text-orange block font-semibold">Today Out</span>
                  <strong className="font-mono font-black text-white text-xs">
                    -{formatAmount(todayOutAed)}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-white/10 border border-white/10">
                  <span className="text-[10px] text-amber-300 block font-semibold">Pending Auto</span>
                  <strong className="font-mono font-black text-amber-300 text-xs">
                    {formatAmount(pendingAutoPayoutAed)}
                  </strong>
                </div>
              </div>

              {/* AUTO FLOW PIPELINE VISUALIZATION */}
              <div className="bg-black/25 rounded-xl p-2.5 border border-white/10 space-y-1.5">
                <span className="text-[9px] uppercase tracking-wider font-bold text-emerald-300 block">
                  Fully Automatic Split Flow (Zero Manual Click)
                </span>
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-center">
                  <div className="flex-1 bg-white/10 rounded-lg p-1.5">
                    <span className="block text-white">Customer Pay</span>
                    <span className="text-[9px] text-slate-300">100%</span>
                  </div>
                  <span className="text-orange font-black">➜</span>
                  <div className="flex-1 bg-white/10 rounded-lg p-1.5">
                    <span className="block text-white">Admin Global</span>
                    <span className="text-[9px] text-emerald-300">Auto {commissionPct}%</span>
                  </div>
                  <span className="text-orange font-black">➜</span>
                  <div className="flex-1 bg-emerald-600/40 border border-emerald-400/50 rounded-lg p-1.5">
                    <span className="block text-white">Driver Wallet</span>
                    <span className="text-[9px] text-emerald-200">Auto {100 - commissionPct}%</span>
                  </div>
                </div>
              </div>
            </section>

            {/* SUB-TABS: AUTO TRANSACTION HISTORY | ALL 195 COUNTRIES LIST */}
            <div className="grid grid-cols-2 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs font-bold">
              <button
                type="button"
                onClick={() => setGlobalPayTab('history')}
                className={`py-2 px-2 rounded-xl text-[11px] cursor-pointer ${
                  globalPayTab === 'history' ? 'bg-navy text-white shadow' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Auto Transaction History ({globalAutoTransactions.length})
              </button>
              <button
                type="button"
                onClick={() => setGlobalPayTab('countries')}
                className={`py-2 px-2 rounded-xl text-[11px] cursor-pointer ${
                  globalPayTab === 'countries' ? 'bg-navy text-white shadow' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                All {ALL_COUNTRIES.length} Countries ({activeCountryCount} Active)
              </button>
            </div>

            {globalPayTab === 'history' ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5">
                  {(['all', 'Success', 'Pending'] as const).map((statusOpt) => (
                    <button
                      key={statusOpt}
                      type="button"
                      onClick={() => setGlobalTxFilter(statusOpt)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                        globalTxFilter === statusOpt
                          ? 'bg-orange text-white border-orange'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {statusOpt === 'all'
                        ? `All (${globalAutoTransactions.length})`
                        : statusOpt === 'Success'
                          ? `Success (${successAutoTxs.length})`
                          : `Pending (${pendingAutoTxs.length})`}
                    </button>
                  ))}
                </div>

                {filteredGlobalAutoTxs.length === 0 ? (
                  <div className="bg-white rounded-2xl p-6 border border-slate-200 text-center text-slate-500">
                    No auto payment transactions matching this filter yet.
                  </div>
                ) : (
                  filteredGlobalAutoTxs.map((tx) => {
                    const countryObj = getCountryByCode(tx.countryCode || 'ae');
                    const isSuccess = tx.status === 'Success';
                    return (
                      <div
                        key={tx.id}
                        className={`bg-white rounded-2xl p-3.5 border-2 shadow-xs space-y-2.5 ${
                          isSuccess ? 'border-emerald-200' : 'border-amber-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-full border-2 border-navy/20 overflow-hidden shrink-0 bg-slate-100">
                              <SmartImage
                                src={tx.payerPhoto}
                                alt={tx.payerName}
                                className="w-full h-full object-cover"
                                fallbackText={tx.payerName.slice(0, 2).toUpperCase()}
                              />
                            </div>
                            <div className="min-w-0">
                              <strong className="font-headline text-sm text-navy font-bold block truncate">
                                {tx.payerName}
                              </strong>
                              <span className="text-[11px] font-semibold text-slate-700 block">
                                {tx.countryFlag || countryObj.flag} {tx.countryName || countryObj.name} •{' '}
                                <span className="font-mono text-navy">
                                  {tx.currencyCode || countryObj.code} ({tx.currencySymbol || countryObj.symbol})
                                </span>
                              </span>
                              <span className="text-[10px] text-slate-500 block">
                                Order #{tx.orderId} • {tx.paymentMethod.toUpperCase()} ➜ {tx.driverName}
                              </span>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <strong className="font-mono font-black text-sm text-navy block">
                              {formatAmount(tx.totalAed)}
                            </strong>
                            <span
                              className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full uppercase mt-0.5 ${
                                isSuccess
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {tx.status}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 text-[10px] bg-slate-50 p-2 rounded-xl border border-slate-200">
                          <div>
                            <span className="text-slate-500 block">Local Currency</span>
                            <strong className="font-mono text-navy font-bold">
                              {tx.currencySymbol || countryObj.symbol} {formatMoney(tx.totalAed, countryObj.countryCode)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Admin Share ({tx.adminCommissionPct}%)</span>
                            <strong className="font-mono text-orange font-bold">
                              {formatAmount(tx.adminShareAed)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Driver Share ({100 - tx.adminCommissionPct}%)</span>
                            <strong className="font-mono text-emerald-700 font-bold">
                              {formatAmount(tx.driverShareAed)}
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              /* ALL 195+ COUNTRIES LIST WITH COUNTRY-WISE TOTAL IN / TOTAL OUT / TOTAL COMMISSION */
              <div className="space-y-2.5">
                <div className="bg-white p-3 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2">
                    <span className="material-symbols-outlined text-slate-500 text-base">search</span>
                    <input
                      type="text"
                      placeholder={`Search all ${ALL_COUNTRIES.length} countries, currency code (AED, PKR, INR, USD)...`}
                      value={countrySearchQuery}
                      onChange={(e) => setCountrySearchQuery(e.target.value)}
                      className="bg-transparent w-full text-xs font-semibold text-navy outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-600 font-semibold">
                      Showing {filteredCountryLedger.length} of {ALL_COUNTRIES.length} Countries
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowOnlyActiveCountries((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                        showOnlyActiveCountries
                          ? 'bg-navy text-white border-navy'
                          : 'bg-slate-50 text-slate-700 border-slate-300'
                      }`}
                    >
                      {showOnlyActiveCountries ? 'Active Countries Only ✓' : 'Show Active Only'}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {filteredCountryLedger.map(({ country, txCount, pendingCount, inAed, outAed, commissionAed }) => (
                    <div
                      key={country.countryCode}
                      className={`bg-white rounded-2xl p-3 border shadow-xs space-y-2 ${
                        txCount > 0 || outAed > 0 ? 'border-emerald-300' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xl leading-none shrink-0">{country.flag}</span>
                          <div className="min-w-0">
                            <strong className="font-headline text-xs text-navy font-bold block truncate">
                              {country.name}
                            </strong>
                            <span className="text-[10px] font-mono text-slate-500 block">
                              Currency: <strong className="text-navy">{country.code}</strong> ({country.symbol})
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 rounded-full font-mono ${
                              txCount > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {txCount} Tx {pendingCount > 0 ? `(${pendingCount} Pending)` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-[10px] bg-slate-50 p-2 rounded-xl border border-slate-200">
                        <div>
                          <span className="text-slate-500 block">Total In</span>
                          <strong className="font-mono text-emerald-700 font-bold block">
                            {country.symbol} {formatMoney(inAed, country.countryCode)}
                          </strong>
                          <span className="text-[9px] text-slate-400 font-mono">
                            ({inAed.toFixed(2)} AED)
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Total Out</span>
                          <strong className="font-mono text-navy font-bold block">
                            {country.symbol} {formatMoney(outAed, country.countryCode)}
                          </strong>
                          <span className="text-[9px] text-slate-400 font-mono">
                            ({outAed.toFixed(2)} AED)
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Total Commission</span>
                          <strong className="font-mono text-orange font-bold block">
                            {country.symbol} {formatMoney(commissionAed, country.countryCode)}
                          </strong>
                          <span className="text-[9px] text-slate-400 font-mono">
                            ({commissionAed.toFixed(2)} AED)
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </main>
        </div>
      )}

      {/* MODAL: VEHICLE WISE SEPARATE COMMISSION CONTROLLER (0% - 100%) */}
      {isSuperAdmin && activeVehicleCommId && (() => {
        const commVehicleName = getResolvedVehicleSpec(activeVehicleCommId, masterConfig.vehiclePricing).shortName;
        return (
          <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm p-4 flex items-center justify-center">
            <div className="bg-white rounded-2xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-2 border-orange text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div>
                  <h2 className="font-headline font-bold text-navy text-sm">
                    {commVehicleName} Commission Controller
                  </h2>
                  <span className="text-[10px] text-slate-500 block">
                    Applies ONLY to {commVehicleName} orders • Other vehicles unchanged
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveVehicleCommId(null)}
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer flex items-center justify-center"
                >
                  ✕
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={vehicleCommDraft}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                    setVehicleCommDraft(val);
                    setVehicleCommInputText(String(val));
                  }}
                  className="flex-1 accent-orange"
                />
                <div className="flex items-center gap-0.5 shrink-0">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={vehicleCommInputText}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setVehicleCommInputText(raw);
                      if (raw === '') {
                        setVehicleCommDraft(0);
                        return;
                      }
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed)) {
                        setVehicleCommDraft(Math.max(0, Math.min(100, Math.round(parsed))));
                      }
                    }}
                    onBlur={() => {
                      const clamped = Math.max(0, Math.min(100, Number.isFinite(vehicleCommDraft) ? vehicleCommDraft : 0));
                      setVehicleCommDraft(clamped);
                      setVehicleCommInputText(String(clamped));
                    }}
                    className="w-14 bg-slate-50 border-2 border-slate-300 rounded-lg px-2 py-1 font-mono font-bold text-sm text-navy text-center outline-none focus:border-orange"
                  />
                  <span className="font-mono font-bold text-navy">%</span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="text-xs font-semibold text-navy">
                  Admin keeps <strong>{vehicleCommDraft}%</strong> — Driver receives <strong>{100 - vehicleCommDraft}%</strong> for{' '}
                  <strong>{commVehicleName}</strong>
                </p>
                {vehicleCommDraft === 0 && (
                  <span className="text-[11px] font-bold text-emerald-700 block">
                    0% Commission: {commVehicleName} driver gets full 100% payment, Admin gets 0.
                  </span>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold">
                {[0, 10, 18, 25].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setVehicleCommDraft(preset);
                      setVehicleCommInputText(String(preset));
                    }}
                    className={`py-1.5 rounded-lg border cursor-pointer font-mono ${
                      vehicleCommDraft === preset
                        ? 'bg-navy text-white border-navy'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={vehicleCommBusy}
                onClick={async () => {
                  const finalVal =
                    vehicleCommInputText === ''
                      ? 0
                      : Math.max(
                          0,
                          Math.min(
                            100,
                            Number.isFinite(Number(vehicleCommInputText)) ? Number(vehicleCommInputText) : vehicleCommDraft
                          )
                        );
                  setVehicleCommBusy(true);
                  try {
                    await setVehicleCommissionPct(activeVehicleCommId, finalVal);
                    setActiveVehicleCommId(null);
                    showToast(
                      `${commVehicleName} Commission Saved ✓`,
                      `Admin keeps ${finalVal}% — Driver receives ${100 - finalVal}% for ${commVehicleName} orders.`,
                      'success'
                    );
                  } finally {
                    setVehicleCommBusy(false);
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold cursor-pointer disabled:opacity-50"
              >
                {vehicleCommBusy ? 'SAVING...' : `SAVE ${commVehicleName.toUpperCase()} COMMISSION`}
              </button>
            </div>
          </div>
        );
      })()}

      <FullScreenPhotoZoomModal
        photoUrl={driveZoomModal?.url ?? null}
        title={driveZoomModal?.title}
        onClose={() => setDriveZoomModal(null)}
      />

      <PartnerProfileWithDocumentsModal
        partner={(() => {
          if (!selectedApprovalPartner) return null;
          const u = selectedApprovalPartner;
          const isCust = u.role === 'customer';
          const matchedPartner = !isCust
            ? getPartnerAccounts().find(
                (pt) =>
                  pt.id === u.id ||
                  (u.phone && pt.mobile === u.phone) ||
                  (u.email && pt.email?.toLowerCase() === u.email.toLowerCase())
              )
            : undefined;
          const matchedCustomer = isCust
            ? getCustomerAccounts().find(
                (ct) =>
                  ct.id === u.id ||
                  (u.phone && ct.mobile === u.phone) ||
                  (u.email && ct.email?.toLowerCase() === u.email.toLowerCase())
              )
            : undefined;
          const targetSvcId = isCust ? 'customer' : matchedPartner?.serviceId || 'drive';
          const fallbackAvatar =
            u.photo ||
            matchedCustomer?.photoUrl ||
            getServiceDefaultFallbackPhoto(targetSvcId, 'profile_photo');
          const modalData: PartnerProfileModalData = {
            id: (isCust ? matchedCustomer?.id : matchedPartner?.id) || u.id,
            name: u.name,
            serviceId: targetSvcId,
            status: u.approvalStatus,
            contactNumber: u.phone,
            email: u.email,
            city: u.city,
            photoUrl: fallbackAvatar,
            roleLabel: u.role === 'driver' ? 'Smart Drive Partner' : 'Customer',
            vehicleModel: u.vehicleLabel || u.vehicleType,
            plateNumber: u.plateNumber,
            rejectReason: u.rejectionReason,
            registrationProfile: isCust
              ? ({
                  role: 'customer',
                  serviceId: 'customer',
                  fullName: u.name,
                  mobile: u.phone,
                  email: u.email,
                  countryCode: u.countryCode,
                  city: u.city,
                  idNumber: matchedCustomer?.idNumber || '',
                  idExpiryDate: matchedCustomer?.idExpiryDate || '',
                  profilePhoto: matchedCustomer?.profilePhoto
                    ? { url: matchedCustomer.profilePhoto, fileName: 'profile.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: matchedCustomer.profilePhoto }
                    : fallbackAvatar
                      ? { url: fallbackAvatar, fileName: 'profile.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: fallbackAvatar }
                      : undefined,
                  idFrontPhoto: (matchedCustomer?.idFrontPhoto || u.emiratesIdFront)
                    ? {
                        url: matchedCustomer?.idFrontPhoto || u.emiratesIdFront || '',
                        fileName: 'id_front.jpg',
                        mimeType: 'image/jpeg',
                        sizeBytes: 1,
                        firebaseUrl: matchedCustomer?.idFrontPhoto || u.emiratesIdFront || '',
                      }
                    : undefined,
                  idBackPhoto: (matchedCustomer?.idBackPhoto || u.emiratesIdBack)
                    ? {
                        url: matchedCustomer?.idBackPhoto || u.emiratesIdBack || '',
                        fileName: 'id_back.jpg',
                        mimeType: 'image/jpeg',
                        sizeBytes: 1,
                        firebaseUrl: matchedCustomer?.idBackPhoto || u.emiratesIdBack || '',
                      }
                    : undefined,
                  passportPhoto: matchedCustomer?.passportPhoto
                    ? { url: matchedCustomer.passportPhoto, fileName: 'passport.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: matchedCustomer.passportPhoto }
                    : undefined,
                  drivingLicenseOrVisaPhoto: (matchedCustomer?.drivingLicenseOrVisaPhoto || u.licensePhoto)
                    ? {
                        url: matchedCustomer?.drivingLicenseOrVisaPhoto || u.licensePhoto || '',
                        fileName: 'license.jpg',
                        mimeType: 'image/jpeg',
                        sizeBytes: 1,
                        firebaseUrl: matchedCustomer?.drivingLicenseOrVisaPhoto || u.licensePhoto || '',
                      }
                    : undefined,
                  selfiePhoto: matchedCustomer?.selfiePhoto
                    ? { url: matchedCustomer.selfiePhoto, fileName: 'selfie.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: matchedCustomer.selfiePhoto }
                    : undefined,
                } as unknown as PartnerProfileModalData['registrationProfile'])
              : matchedPartner?.registrationProfile,
            providerDocuments: isCust
              ? []
              : [
                  {
                    id: `${u.id}-eid`,
                    type: 'ID',
                    frontImageUrl:
                      u.emiratesIdFront || getServiceDefaultFallbackPhoto(targetSvcId, 'id_front'),
                    backImageUrl:
                      u.emiratesIdBack || getServiceDefaultFallbackPhoto(targetSvcId, 'id_back'),
                  },
                  {
                    id: `${u.id}-dl`,
                    type: 'Driving License',
                    frontImageUrl:
                      u.licensePhoto || getServiceDefaultFallbackPhoto(targetSvcId, 'driving_license'),
                  },
                  {
                    id: `${u.id}-mulkiya`,
                    type: 'Mulkiya',
                    frontImageUrl:
                      u.vehicleRegPhoto || getServiceDefaultFallbackPhoto(targetSvcId, 'mulkiya'),
                  },
                  {
                    id: `${u.id}-car`,
                    type: 'Car Photo',
                    frontImageUrl:
                      u.vehiclePhoto || u.platePhoto || getServiceDefaultFallbackPhoto(targetSvcId, 'vehicle_front'),
                    backImageUrl:
                      (u.vehiclePhoto ? u.platePhoto : undefined) ||
                      getServiceDefaultFallbackPhoto(targetSvcId, 'vehicle_back'),
                  },
                ],
          };
          return modalData;
        })()}
        onClose={() => setSelectedApprovalPartner(null)}
        canVerify={true}
        onNotify={(msg) => showToast('Partner Documents', msg, 'info')}
        footerActions={
          selectedApprovalPartner ? (
            <div className="flex flex-wrap items-center gap-2 w-full justify-end">
              <button
                type="button"
                disabled={approvalBusyId === selectedApprovalPartner.id}
                onClick={async () => {
                  const target = selectedApprovalPartner;
                  setApprovalBusyId(target.id);
                  const res = await approveUser(target.id, 'approved');
                  setApprovalBusyId(null);
                  if (!res.ok) {
                    showToast('Approval Error', res.error || 'Could not approve user.', 'error');
                    return;
                  }
                  showToast(
                    `${target.role === 'driver' ? 'Driver' : 'Customer'} Approved ✅`,
                    `${target.name} activated.`,
                    'success'
                  );
                  setSelectedApprovalPartner(null);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {approvalBusyId === selectedApprovalPartner.id ? 'APPROVING...' : 'APPROVE ✅'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selectedApprovalPartner;
                  setSelectedApprovalPartner(null);
                  setRejectModalUser(target);
                  setRejectionReasonDraft(target.rejectionReason || '');
                  setRejectionError('');
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer"
              >
                REJECT ❌
              </button>
            </div>
          ) : undefined
        }
      />

      {activeModule === 'referrals' && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm p-3 flex items-center justify-center"
          onClick={() => setActiveModule(null)}
        >
          <div
            className="bg-slate-50 rounded-2xl max-w-4xl w-full p-4 space-y-3 shadow-2xl border-2 border-emerald-500 max-h-[90vh] overflow-y-auto text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <strong className="font-headline text-sm text-navy">
                Customer &amp; Partner Referrals (Send &amp; Join Data)
              </strong>
              <button
                type="button"
                onClick={() => setActiveModule(null)}
                className="px-3 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-900 font-bold cursor-pointer"
              >
                Close ✕
              </button>
            </div>
            <AdminSectionReferralTracking
              panel={superAdminPanel}
              customers={superCustomers}
              partners={superPartners}
              smartDriveUsers={users}
              onNotify={(msg) => showToast('Referrals', msg, 'info')}
            />
          </div>
        </div>
      )}

      <BottomNav active="admin" />
    </div>
  );
};
