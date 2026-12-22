import { useEffect, useMemo, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations, translateDynamicMessage } from '../utils/appTranslations';
import { findCountryByCode } from '../data/countriesData';
import {
  acceptPartnerTerms,
  buildPartnerAutoVerifyDocs,
  fetchServerNotificationsForAccount,
  getAuthSession,
  getPartnerAccounts,
  getPartnerApprovalSnapshot,
  getPartnerExpiredDocuments,
  getPartnerNotifications,
  markPartnerNotificationsRead,
  PartnerPayoutMethodType,
  runAutoVerifyDocumentsOnServer,
  type UploadedMediaAsset,
  updateActivePartnerPhoto,
  updatePartnerPaymentSettings,
  updatePartnerProfileAndDocs,
} from '../utils/authStorage';
import { analyzeImageFileQuality } from '../utils/documentSharpness';
import {
  GLOBAL_ACCEPTED_CURRENCIES,
  isBankYesNoEnabledForService,
  isGlobalBankAccount,
  isGlobalMobileAccount,
  updateSuperAdminState,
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
  requestPartnerNotificationPermission,
  silencePartnerOrderRing,
  stopPartnerOrderRingLoop,
  syncPartnerOrderRingLoop,
  triggerPartnerPushNotification,
} from '../utils/notificationSound';
import {
  buildPartnerIdAliasSet,
  doesPendingOrderMatchPartner,
  findLatestUnalertedPendingOrder,
  getPartnerCoordinatesForKmCheck,
  hasPartnerOrderBeenAlerted,
  hydrateServiceOrdersFromServer,
  markPartnerOrderAlerted,
  subscribeIncomingServiceOrders,
  syncPartnerAccountToServer,
  upsertPartnerDirectoryToFirestore,
} from '../utils/realtimeOrderSync';
import { auth } from '../firebase';
import {
  SLOW_NETWORK_UPLOAD_ERROR,
  syncAllPartnerDocumentsToFirebaseAndServer,
  uploadPartnerDocumentPhotoToFirebase,
} from '../utils/partnerDocumentsFirebase';
import {
  PARTNER_PHOTO_MAX_BYTES,
  PARTNER_PHOTO_MAX_DIM,
  compressPartnerPhoto,
} from '../utils/fastImageCompress';
import { CompanyWhatsAppBadge } from './CompanyWhatsAppBadge';
import { PartnerBankYesNoSection } from './PartnerBankYesNoSection';
import {
  addOrToggleSpaSlot,
  addPartnerCatalogItem,
  deletePartnerCatalogItem,
  getPartnerKey,
  isPartnerOnline,
  PartnerCatalogItem,
  setPartnerNotificationsEnabled,
  setPartnerOnlineStatus,
  togglePartnerCatalogAvailability,
  togglePartnerOnline,
  updatePartnerCatalogItem,
  updatePartnerPortalState,
  upsertPartnerDriveVehicle,
  usePartnerPortal,
} from '../utils/partnerPortalStore';
import {
  acceptFinanceOrder,
  advanceFinanceOrderFlow,
  ALL_SERVICE_IDS,
  AppServiceId,
  cancelFinanceOrder,
  CollectedPaymentType,
  completeFinanceOrderWithPayment,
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
  getServiceFinanceState,
  getServiceRule,
  isCashPaymentMethod,
  isOrderPaymentReceived,
  isSingleOrderRideServiceKey,
  isSpaServiceId,
  recordServiceOrderToFinanceLedger,
  type ServiceFinanceOrderRecord,
  setOrderLiveTrackingStage,
  startSpaTimedService,
  submitPartnerWithdrawal,
  UNIFIED_LIVE_TRACKING_STEPS,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import {
  BookingDecisionBadge,
  type BookingStatusFilter,
  BookingStatusFilterBar,
} from './CustomerBookingsStatusSection';
import { LiveOrderTrackingBar } from './LiveOrderTrackingBar';
import {
  PartnerPaymentCollectionModal,
  type PaymentCollectionModalOrder,
} from './PartnerPaymentCollectionModal';
import {
  extractPartnerVehicleType,
  getShowingOrdersForCountryBanner,
  isSameCountry,
} from '../utils/countryMatching';
import { dispatchOrderToNearestDeliveryBoy } from '../utils/deliveryBoyStore';
import type { ServiceBillData } from '../utils/pdfGenerator';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';
import { PartnerIdAccountCard } from './PartnerIdAccountCard';
import { resolvePartnerIdAccountInfo } from '../utils/partnerIdAccount';

export type PortalServiceId = AppServiceId | 'taxi';

interface PartnerPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultServiceId?: PortalServiceId;
  partnerId?: string;
  partnerName?: string;
  onNotify?: (msg: string) => void;
}

type PortalTab =
  | 'dashboard'
  | 'catalog'
  | 'profile'
  | 'notifications'
  | 'wallet'
  | 'reviews'
  | 'support';

const SERVICE_SHORT_LABEL: Record<PortalServiceId, string> = {
  mart: 'Mart',
  eats: 'Eats',
  marketplace: 'Marketplace',
  drive: 'Smart Drive',
  homeservices: 'Home Service',
  spa: 'SPA Center',
  taxi: 'Taxi Service',
};

const ALL_PORTAL_SERVICE_IDS: PortalServiceId[] = [
  ...ALL_SERVICE_IDS,
  'taxi',
];

const WORKING_DAYS_LIST = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

async function readImageAsDataUrl(file: File): Promise<string> {
  const compressed = await compressPartnerPhoto(file, {
    maxDim: PARTNER_PHOTO_MAX_DIM,
    maxBytes: PARTNER_PHOTO_MAX_BYTES,
  });
  return compressed.dataUrl;
}

export function PartnerPortalModal({
  isOpen,
  onClose,
  defaultServiceId = 'mart',
  partnerId,
  partnerName = 'Smart Choice Partner',
  onNotify,
}: PartnerPortalModalProps) {
  const {
    selectedCountry,
    setGlobalCountry,
    lockedMessage,
    notifyLockedCountry,
    formatPrice,
    language,
  } = useGlobalCurrency();
  const { t: at } = useAppTranslations();
  const finance = useServiceFinance();
  const portal = usePartnerPortal();
  const { panel } = useSuperAdminPanel();

  const [activeService, setActiveService] = useState<PortalServiceId>(defaultServiceId);
  const financeServiceId: AppServiceId = activeService === 'taxi' ? 'drive' : activeService;
  const showBankYesNoToggle = isBankYesNoEnabledForService(panel, activeService);
  const [activeTab, setActiveTab] = useState<PortalTab>('dashboard');
  const [orderStatusFilter, setOrderStatusFilter] = useState<BookingStatusFilter>('all');
  const [portalHomeSearch, setPortalHomeSearch] = useState('');
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReasonText, setCancelReasonText] = useState('');
  const [portalMsg, setPortalMsg] = useState<string | null>(null);
  const [paymentModalOrd, setPaymentModalOrd] = useState<ServiceFinanceOrderRecord | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);
  const [accountTick, setAccountTick] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const onUpdated = () => setAccountTick((t) => t + 1);
    window.addEventListener('sc-partner-account-updated', onUpdated);
    window.addEventListener('storage', onUpdated);
    return () => {
      window.removeEventListener('sc-partner-account-updated', onUpdated);
      window.removeEventListener('storage', onUpdated);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  const authSession = getAuthSession();
  const loggedInPartnerEntry =
    authSession.activeRole === 'partner'
      ? Object.values(authSession.partnersByService)[0] ?? null
      : null;
  const effectiveLockedServiceId =
    (loggedInPartnerEntry?.serviceId as PortalServiceId | undefined) || defaultServiceId;

  const partnerAccounts = useMemo(() => getPartnerAccounts(), [isOpen, activeService, accountTick]);
  const matchedAccount = useMemo(
    () =>
      partnerId
        ? partnerAccounts.find(
            (a) =>
              a.id === partnerId ||
              a.partnerUid === partnerId ||
              a.aliases?.includes(partnerId)
          ) ?? null
        : loggedInPartnerEntry?.id
          ? partnerAccounts.find(
              (a) =>
                a.id === loggedInPartnerEntry.id ||
                a.partnerUid === loggedInPartnerEntry.id ||
                a.aliases?.includes(loggedInPartnerEntry.id)
            ) ?? null
          : authSession.activeRole !== 'partner'
            ? partnerAccounts.find((a) => a.serviceId === activeService) ?? null
            : null,
    [partnerAccounts, partnerId, loggedInPartnerEntry?.id, authSession.activeRole, activeService]
  );

  const partnerCountryCode = (matchedAccount?.countryCode || selectedCountry.code || 'AE').toUpperCase();
  const countryPay = getCountryPaymentLabels(partnerCountryCode);
  const countryCompanyAccounts = useCompanyBankAccounts(partnerCountryCode);
  const balanceVisibility = useBalanceVisibilityControl();

  useEffect(() => {
    if (!isOpen || !matchedAccount?.countryCode) return;
    const explicit = findCountryByCode(matchedAccount.countryCode);
    if (explicit && explicit.code !== selectedCountry.code) {
      setGlobalCountry(explicit, { fromAuth: true });
    }
  }, [isOpen, matchedAccount?.countryCode, selectedCountry.code, setGlobalCountry]);

  // Catalog form states
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('45');
  const [itemStock, setItemStock] = useState('25');
  const [itemDiscount, setItemDiscount] = useState('0');
  const [itemCategory, setItemCategory] = useState('General');
  const [itemVegType, setItemVegType] = useState<'Veg' | 'Non-Veg'>('Non-Veg');
  const [itemDuration, setItemDuration] = useState('60 mins');
  const [itemServiceTime, setItemServiceTime] = useState('09:00 AM - 09:00 PM');
  const [itemServiceDate, setItemServiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [itemLocation, setItemLocation] = useState('');
  const [itemOffer, setItemOffer] = useState('');
  const [itemDetails, setItemDetails] = useState('');
  const [itemPhotos, setItemPhotos] = useState<string[]>([]);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [partnerPhotoPreview, setPartnerPhotoPreview] = useState('');
  const [portalDocUploadState, setPortalDocUploadState] = useState<
    Record<
      string,
      {
        uploading: boolean;
        percent: number;
        uploaded: boolean;
        sizeNotice?: string;
        error?: string;
      }
    >
  >({});

  // SPA Slot Manager states
  const [slotDate, setSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slotTime, setSlotTime] = useState('05:00 PM');

  // Drive Vehicle & GPS state
  const [vehicleName, setVehicleName] = useState('Toyota Camry Hybrid');
  const [vehicleModel, setVehicleModel] = useState('2025 Sedan · Comfort');
  const [vehiclePlate, setVehiclePlate] = useState('DXB A 48291');
  const [vehiclePhoto, setVehiclePhoto] = useState('/assets/aistudio/Car_fb9ee617.jpg');
  const [liveLat, setLiveLat] = useState(25.2048);
  const [liveLng, setLiveLng] = useState(55.2708);
  const [shareLiveLocation, setShareLiveLocation] = useState(true);

  // Wallet withdrawal & 4-method payment settings state
  const [withdrawAmount, setWithdrawAmount] = useState('120');
  const [withdrawMethodChoice, setWithdrawMethodChoice] = useState<'bank' | 'mobile' | 'apple_pay'>(
    'bank'
  );
  const [withdrawProvider, setWithdrawProvider] = useState(countryPay.primaryBank);
  const [withdrawRef, setWithdrawRef] = useState('');

  const autoVerifyDocsEnabled = useAutoVerifyDocuments();
  const [docQualityBySlot, setDocQualityBySlot] = useState<
    Record<string, { width?: number; height?: number; blurScore?: number; compressedBytes?: number }>
  >({});
  const [serverNotifs, setServerNotifs] = useState<
    Array<{ id: string; title: string; message: string; type: string; createdAt: string }>
  >([]);

  const effectivePartnerId = matchedAccount?.id || partnerId || `partner-${activeService}`;
  const effectivePartnerAliases = useMemo(
    () =>
      Array.from(
        buildPartnerIdAliasSet(effectivePartnerId, [
          partnerId,
          loggedInPartnerEntry?.id,
          auth.currentUser?.uid,
          matchedAccount?.id,
          matchedAccount?.partnerUid,
          ...(matchedAccount?.aliases || []),
        ])
      ),
    [effectivePartnerId, partnerId, loggedInPartnerEntry?.id, matchedAccount]
  );
  const effectivePartnerName =
    matchedAccount?.registrationProfile?.businessName || matchedAccount?.name || partnerName;

  useEffect(() => {
    if (!isOpen || !effectivePartnerId) return;
    void fetchServerNotificationsForAccount(effectivePartnerId).then((list) => {
      if (list.length > 0) setServerNotifs(list);
    });
  }, [isOpen, effectivePartnerId, accountTick]);

  const handlePortalChunkedDocUpload = async (
    slotKey: string,
    docKey: string,
    file: File,
    onDoneUrl: (url: string) => void
  ) => {
    setPortalDocUploadState((prev) => ({
      ...prev,
      [slotKey]: { uploading: true, percent: 10, uploaded: false },
    }));
    try {
      const compressed = await compressPartnerPhoto(file, {
        maxDim: PARTNER_PHOTO_MAX_DIM,
        maxBytes: PARTNER_PHOTO_MAX_BYTES,
        originalBytesHint: file.size,
        onProgress: (pct) => {
          setPortalDocUploadState((prev) => ({
            ...prev,
            [slotKey]: {
              ...(prev[slotKey] || {}),
              uploading: true,
              percent: Math.min(24, pct),
              uploaded: false,
            },
          }));
        },
      });
      const quality = await analyzeImageFileQuality(file, compressed.dataUrl);
      setDocQualityBySlot((prev) => ({
        ...prev,
        [slotKey]: {
          width: quality.width,
          height: quality.height,
          blurScore: quality.blurScore,
          compressedBytes: compressed.compressedBytes,
        },
      }));
      setPortalDocUploadState((prev) => ({
        ...prev,
        [slotKey]: {
          uploading: true,
          percent: 25,
          uploaded: false,
          sizeNotice: compressed.sizeMessage,
        },
      }));
      const res = await uploadPartnerDocumentPhotoToFirebase({
        partnerId: effectivePartnerId,
        serviceId: activeService,
        docKey,
        documentName: `${docKey}.jpg`,
        source: compressed.dataUrl,
        originalBytesHint: file.size,
        onProgress: (pct) => {
          setPortalDocUploadState((prev) => ({
            ...prev,
            [slotKey]: {
              ...(prev[slotKey] || {}),
              uploading: true,
              percent: pct,
              uploaded: false,
            },
          }));
        },
        onStatus: (msg) => {
          setPortalDocUploadState((prev) => ({
            ...prev,
            [slotKey]: {
              ...(prev[slotKey] || {}),
              uploading: true,
              uploaded: false,
              sizeNotice: msg.includes('Chota karke') ? msg : prev[slotKey]?.sizeNotice,
              error: msg.includes('Dobara Try') ? msg : prev[slotKey]?.error,
            },
          }));
        },
      });
      if (res.ok && res.downloadUrl) {
        onDoneUrl(res.downloadUrl);
        setPortalDocUploadState((prev) => ({
          ...prev,
          [slotKey]: {
            uploading: false,
            percent: 100,
            uploaded: true,
            sizeNotice: res.sizeNotice || compressed.sizeMessage,
          },
        }));
      } else {
        setPortalDocUploadState((prev) => ({
          ...prev,
          [slotKey]: {
            uploading: false,
            percent: 0,
            uploaded: false,
            sizeNotice: compressed.sizeMessage,
            error: res.error || SLOW_NETWORK_UPLOAD_ERROR,
          },
        }));
      }
    } catch {
      setPortalDocUploadState((prev) => ({
        ...prev,
        [slotKey]: {
          uploading: false,
          percent: 0,
          uploaded: false,
          error: SLOW_NETWORK_UPLOAD_ERROR,
        },
      }));
    }
  };

  const initialPortalHasBank = matchedAccount?.registrationProfile?.hasBankAccount;
  const initialPortalHasBankData = Boolean(
    matchedAccount?.registrationProfile?.bankDetails?.iban ||
      matchedAccount?.registrationProfile?.bankDetails?.accountNumber
  );
  const [hasBankAccount, setHasBankAccount] = useState<boolean | null>(
    initialPortalHasBank !== undefined
      ? initialPortalHasBank
      : initialPortalHasBankData
        ? true
        : null
  );
  const [bankName, setBankName] = useState(
    initialPortalHasBank === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.bankName || ''
  );
  const [accountHolderName, setAccountHolderName] = useState(
    initialPortalHasBank === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.accountHolderName || effectivePartnerName
  );
  const [accountNumber, setAccountNumber] = useState(
    initialPortalHasBank === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.accountNumber || ''
  );
  const [iban, setIban] = useState(
    initialPortalHasBank === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.iban ||
          matchedAccount?.registrationProfile?.bankDetails?.accountNumber ||
          ''
  );
  const [branchName, setBranchName] = useState(
    initialPortalHasBank === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.branchName || ''
  );
  const [swiftCode, setSwiftCode] = useState(
    initialPortalHasBank === false
      ? ''
      : matchedAccount?.registrationProfile?.bankDetails?.swiftCode || ''
  );
  const [mobilePayApp, setMobilePayApp] = useState(
    matchedAccount?.registrationProfile?.mobilePaymentMethod || countryPay.primaryMobile
  );
  const [mobilePayNumber, setMobilePayNumber] = useState(
    matchedAccount?.registrationProfile?.mobilePaymentNumber || matchedAccount?.mobile || ''
  );
  const [applePayAccount, setApplePayAccount] = useState(
    matchedAccount?.registrationProfile?.applePayAccount || ''
  );
  const [defaultPayoutMethod, setDefaultPayoutMethod] = useState<PartnerPayoutMethodType>(
    matchedAccount?.registrationProfile?.defaultPayoutMethod || 'bank'
  );

  // Support chat state
  const [supportText, setSupportText] = useState('');
  const [supportCategory, setSupportCategory] = useState<
    'Payment Issue' | 'Bad Service' | 'Late Delivery' | 'Behaviour'
  >('Payment Issue');

  // Profile Edit & Document Renewal states
  const [profBusinessName, setProfBusinessName] = useState('');
  const [profFullAddress, setProfFullAddress] = useState('');
  const [profOpenTime, setProfOpenTime] = useState('09:00');
  const [profCloseTime, setProfCloseTime] = useState('22:00');
  const [profWorkingDays, setProfWorkingDays] = useState<string[]>([...WORKING_DAYS_LIST]);
  const [profIdExpiry, setProfIdExpiry] = useState('');
  const [profTradeExpiry, setProfTradeExpiry] = useState('');
  const [profDlExpiry, setProfDlExpiry] = useState('');
  const [profIdFrontUrl, setProfIdFrontUrl] = useState('');
  const [profTradePhotoUrl, setProfTradePhotoUrl] = useState('');
  const [profDlFrontUrl, setProfDlFrontUrl] = useState('');
  const [profTaxiMulkiyaFrontUrl, setProfTaxiMulkiyaFrontUrl] = useState('');
  const [profTaxiMulkiyaBackUrl, setProfTaxiMulkiyaBackUrl] = useState('');
  const [profDeliveryRiderLicenseUrl, setProfDeliveryRiderLicenseUrl] = useState('');
  const [profDeliveryBikePapersUrl, setProfDeliveryBikePapersUrl] = useState('');
  const [profFoodSafetyCertUrl, setProfFoodSafetyCertUrl] = useState('');
  const [profSpaServiceName, setProfSpaServiceName] = useState('');
  const [profSpaServicePrice, setProfSpaServicePrice] = useState('');
  const [profSpaStaffName, setProfSpaStaffName] = useState('');
  const [profSpaStaffSvc, setProfSpaStaffSvc] = useState('');
  const [profSpaStaffPhoto, setProfSpaStaffPhoto] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveService(effectiveLockedServiceId);
      setOrderStatusFilter('all');
      void hydrateServiceOrdersFromServer({ notifyNew: true });
    }
  }, [isOpen, effectiveLockedServiceId]);

  useEffect(() => {
    const rp = matchedAccount?.registrationProfile;
    if (rp) {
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
        setSwiftCode('');
      } else {
        setBankName(rp.bankDetails?.bankName || (showBankYesNoToggle ? '' : countryPay.primaryBank));
        setAccountHolderName(rp.bankDetails?.accountHolderName || effectivePartnerName);
        setAccountNumber(rp.bankDetails?.accountNumber || '');
        setIban(rp.bankDetails?.iban || rp.bankDetails?.accountNumber || '');
        setBranchName(rp.bankDetails?.branchName || '');
        setSwiftCode(rp.bankDetails?.swiftCode || '');
      }
      setMobilePayApp(rp.mobilePaymentMethod || countryPay.primaryMobile);
      setMobilePayNumber(rp.mobilePaymentNumber || matchedAccount?.mobile || '');
      setApplePayAccount(rp.applePayAccount || '');
      setDefaultPayoutMethod(rp.defaultPayoutMethod || 'bank');
      setProfBusinessName(rp.businessName || matchedAccount?.name || '');
      setProfFullAddress(rp.fullAddress || rp.shopAddress || '');
      setProfOpenTime(rp.workingHours?.openTime || '09:00');
      setProfCloseTime(rp.workingHours?.closeTime || '22:00');
      setProfWorkingDays(rp.workingDays?.length ? rp.workingDays : [...WORKING_DAYS_LIST]);
      setProfIdExpiry(rp.idExpiryDate || '');
      setProfTradeExpiry(
        rp.tradeLicenseExpiryDate ||
          rp.spaDetails?.tradeLicenseExpiryDate ||
          rp.eatsDetails?.tradeLicenseExpiryDate ||
          rp.martDetails?.tradeLicenseExpiryDate ||
          rp.marketplaceDetails?.tradeLicenseExpiryDate ||
          ''
      );
      setProfDlExpiry(
        rp.driveDetails?.drivingLicenseExpiryDate || rp.taxiDetails?.drivingLicenseExpiryDate || ''
      );
      setProfIdFrontUrl(rp.idFrontPhoto?.url || '');
      setProfTradePhotoUrl(
        rp.tradeLicensePhoto?.url ||
          rp.spaDetails?.tradeLicensePhoto?.url ||
          rp.eatsDetails?.tradeLicensePhoto?.url ||
          rp.martDetails?.tradeLicensePhoto?.url ||
          ''
      );
      setProfDlFrontUrl(
        rp.driveDetails?.drivingLicenseFrontPhoto?.url ||
          rp.taxiDetails?.drivingLicenseFrontPhoto?.url ||
          ''
      );
      setProfTaxiMulkiyaFrontUrl(rp.taxiDetails?.mulkiyaFrontPhoto?.url || '');
      setProfTaxiMulkiyaBackUrl(rp.taxiDetails?.mulkiyaBackPhoto?.url || '');
      setProfDeliveryRiderLicenseUrl(
        activeService === 'eats'
          ? rp.eatsDetails?.riderLicensePhoto?.firebaseUrl || rp.eatsDetails?.riderLicensePhoto?.url || ''
          : activeService === 'mart'
            ? rp.martDetails?.riderLicensePhoto?.firebaseUrl || rp.martDetails?.riderLicensePhoto?.url || ''
            : ''
      );
      setProfDeliveryBikePapersUrl(
        activeService === 'eats'
          ? rp.eatsDetails?.bikePapersPhoto?.firebaseUrl || rp.eatsDetails?.bikePapersPhoto?.url || ''
          : activeService === 'mart'
            ? rp.martDetails?.bikePapersPhoto?.firebaseUrl || rp.martDetails?.bikePapersPhoto?.url || ''
            : ''
      );
      setProfFoodSafetyCertUrl(
        activeService === 'eats'
          ? rp.eatsDetails?.foodLicensePhoto?.firebaseUrl || rp.eatsDetails?.foodLicensePhoto?.url || ''
          : activeService === 'mart'
            ? rp.martDetails?.foodLicensePhoto?.firebaseUrl || rp.martDetails?.foodLicensePhoto?.url || ''
            : ''
      );
    } else {
      setBankName(countryPay.primaryBank);
      setMobilePayApp(countryPay.primaryMobile);
      setProfBusinessName(partnerName);
    }
  }, [matchedAccount, activeService, countryPay.primaryBank, countryPay.primaryMobile, effectivePartnerName, partnerName]);

  useEffect(() => {
    if (withdrawMethodChoice === 'bank') {
      setWithdrawProvider(bankName || countryPay.primaryBank);
      setWithdrawRef(iban || accountNumber || '');
    } else if (withdrawMethodChoice === 'mobile') {
      setWithdrawProvider(mobilePayApp || countryPay.primaryMobile);
      setWithdrawRef(mobilePayNumber || '');
    } else {
      setWithdrawProvider('Apple Pay');
      setWithdrawRef(applePayAccount || '');
    }
  }, [
    withdrawMethodChoice,
    bankName,
    iban,
    accountNumber,
    mobilePayApp,
    mobilePayNumber,
    applePayAccount,
    countryPay.primaryBank,
    countryPay.primaryMobile,
  ]);

  useEffect(() => {
    const vKey = getPartnerKey('drive', effectivePartnerId);
    const savedV = portal.driveVehicleByKey[vKey];
    if (savedV) {
      setVehicleName(savedV.vehicleName);
      setVehicleModel(savedV.model);
      setVehiclePlate(savedV.plateNumber);
      setVehiclePhoto(savedV.vehiclePhoto);
      setLiveLat(savedV.liveLat);
      setLiveLng(savedV.liveLng);
      setShareLiveLocation(savedV.shareLiveLocation);
    }
  }, [portal.driveVehicleByKey, effectivePartnerId]);

  const approvalSnap = matchedAccount ? getPartnerApprovalSnapshot(matchedAccount.id) : null;
  const isApprovalBlocked = Boolean(approvalSnap && approvalSnap.status !== 'approved');
  const expiredDocs = useMemo(() => getPartnerExpiredDocuments(matchedAccount), [matchedAccount]);
  const isExpiredPaused = expiredDocs.length > 0;
  const needsTerms = Boolean(matchedAccount && !matchedAccount.termsAcceptedAt);
  const isPortalOnline = isPartnerOnline(portal, financeServiceId, effectivePartnerId);

  // Rule: Auto-pause online status when unapproved, terms unaccepted, or any document expired
  useEffect(() => {
    if (!isOpen) return;
    if (isPortalOnline && (isApprovalBlocked || isExpiredPaused || needsTerms)) {
      setPartnerOnlineStatus(financeServiceId, effectivePartnerId, false);
    }
  }, [isOpen, isPortalOnline, isApprovalBlocked, isExpiredPaused, needsTerms, financeServiceId, effectivePartnerId]);

  // Real-time incoming customer order alert + bell ring when Partner Studio is open & Online
  useEffect(() => {
    if (!isOpen) return;
    const scopeKey = `portal:${activeService}:${effectivePartnerId}`;
    const onlineNow = isPortalOnline && !isApprovalBlocked && !isExpiredPaused && !needsTerms;

    const triggerPortalAlert = (ord: { id: string; customerName: string; summary: string }) => {
      markPartnerOrderAlerted(scopeKey, ord.id);
      setPartnerNotificationsEnabled(financeServiceId, effectivePartnerId, true);
      requestPartnerNotificationPermission();
      playIncomingAlertForService({
        orderId: ord.id,
        serviceId: activeService,
        soundEnabled: true,
      });
      triggerPartnerPushNotification({
        title: 'New Booking Received',
        body: `#${ord.id} · ${ord.customerName} · ${ord.summary}`,
        orderId: ord.id,
      });
      setPortalMsg(
        `New Booking Received! #${ord.id} — ${ord.customerName} (${ord.summary})`
      );
      setOrderStatusFilter('pending');
      setActiveTab('dashboard');
    };

    const partnerCountryCode = (
      matchedAccount?.countryCode ||
      selectedCountry.code ||
      'AE'
    ).toUpperCase();

    const partnerVehicle = extractPartnerVehicleType(matchedAccount);
    const partnerSkills = matchedAccount?.registrationProfile?.homeServiceDetails?.skills || [];
    const partnerSpecialty =
      (partnerSkills.length > 0 ? partnerSkills.join(', ') : '') ||
      matchedAccount?.registrationProfile?.businessName ||
      '';

    const checkPendingPortalOrder = () => {
      if (!onlineNow) return;
      const unalerted = findLatestUnalertedPendingOrder(
        getServiceFinanceState().orders,
        [activeService, financeServiceId],
        scopeKey,
        partnerCountryCode,
        effectivePartnerId,
        partnerVehicle,
        partnerSpecialty
      );
      if (unalerted) {
        triggerPortalAlert(unalerted);
      }
    };

    if (onlineNow) {
      requestPartnerNotificationPermission();
      void hydrateServiceOrdersFromServer({ notifyNew: true }).then(() => {
        checkPendingPortalOrder();
      });
      checkPendingPortalOrder();
    } else {
      void hydrateServiceOrdersFromServer({ notifyNew: false });
    }

    window.addEventListener('sc-service-finance-updated', checkPendingPortalOrder);
    const pCoords = getPartnerCoordinatesForKmCheck(matchedAccount, partnerCountryCode);
    const unsubscribe = subscribeIncomingServiceOrders((ev) => {
      if (
        !doesPendingOrderMatchPartner(ev.order, {
          serviceIds: [activeService],
          partnerCountryCode,
          partnerId: effectivePartnerId,
          partnerAliases: effectivePartnerAliases,
          partnerVehicleType: partnerVehicle,
          partnerSpecialty,
          partnerSkills,
          partnerCoords: pCoords,
          partnerCity: pCoords?.city || matchedAccount?.partnerCity,
        })
      ) {
        return;
      }
      if (!onlineNow) return;
      if (ev.type === 'created' || !hasPartnerOrderBeenAlerted(scopeKey, ev.order.id)) {
        triggerPortalAlert(ev.order);
      }
    });

    return () => {
      window.removeEventListener('sc-service-finance-updated', checkPendingPortalOrder);
      unsubscribe();
    };
  }, [
    isOpen,
    activeService,
    financeServiceId,
    effectivePartnerId,
    effectivePartnerAliases,
    matchedAccount,
    selectedCountry.code,
    portal.notificationsByKey,
    isPortalOnline,
    isApprovalBlocked,
    isExpiredPaused,
    needsTerms,
  ]);

  useEffect(() => {
    if (!isOpen) {
      syncPartnerOrderRingLoop('partner-portal-modal', []);
      return;
    }
    const pKeyForSound = getPartnerKey(financeServiceId, effectivePartnerId);
    const soundOn = portal.notificationsByKey[pKeyForSound] ?? true;
    const onlineNow = isPortalOnline && !isApprovalBlocked && !isExpiredPaused && !needsTerms;
    if (!onlineNow || !soundOn) {
      syncPartnerOrderRingLoop('partner-portal-modal', []);
      return;
    }
    const partnerCountryIso = (
      matchedAccount?.countryCode ||
      selectedCountry.code ||
      'AE'
    ).toUpperCase();
    const hasRideLock =
      isSingleOrderRideServiceKey(activeService) &&
      Boolean(
        findActiveIncompleteRideOrder(
          finance.orders,
          activeService,
          effectivePartnerAliases,
          effectivePartnerName
        )
      );
    if (hasRideLock) {
      syncPartnerOrderRingLoop('partner-portal-modal', []);
      return;
    }
    const portalPartnerCoords = getPartnerCoordinatesForKmCheck(matchedAccount, partnerCountryIso);
    const portalPartnerVehicle = extractPartnerVehicleType(matchedAccount);
    const portalPartnerSkills = matchedAccount?.registrationProfile?.homeServiceDetails?.skills || [];
    const portalPartnerSpecialty =
      (portalPartnerSkills.length > 0 ? portalPartnerSkills.join(', ') : '') ||
      matchedAccount?.registrationProfile?.businessName ||
      '';
    const notifMode = getNotificationModeForService(activeService);
    const pendingPortalEntries = finance.orders
      .filter((ord) =>
        doesPendingOrderMatchPartner(ord, {
          serviceIds: [activeService],
          partnerCountryCode: partnerCountryIso,
          partnerId: effectivePartnerId,
          partnerAliases: effectivePartnerAliases,
          partnerVehicleType: portalPartnerVehicle,
          partnerSpecialty: portalPartnerSpecialty,
          partnerSkills: portalPartnerSkills,
          partnerCoords: portalPartnerCoords,
          partnerCity: portalPartnerCoords?.city || matchedAccount?.partnerCity,
        })
      )
      .map((ord) => ({ id: ord.id, mode: notifMode }));
    syncPartnerOrderRingLoop('partner-portal-modal', pendingPortalEntries);
  }, [
    isOpen,
    activeService,
    financeServiceId,
    effectivePartnerId,
    effectivePartnerAliases,
    effectivePartnerName,
    matchedAccount,
    selectedCountry.code,
    portal.notificationsByKey,
    isPortalOnline,
    isApprovalBlocked,
    isExpiredPaused,
    needsTerms,
    finance.orders,
  ]);

  useEffect(() => () => syncPartnerOrderRingLoop('partner-portal-modal', []), []);

  const prevPortalOrderCompletedRef = useState<Map<string, boolean>>(() => new Map())[0];
  const portalInitializedRef = useState<{ ready: boolean }>(() => ({ ready: false }))[0];
  useEffect(() => {
    const relevant = finance.orders.filter(
      (o) =>
        (o.serviceId === financeServiceId || o.rawServiceId === activeService) &&
        isSameCountry(o.countryCode || o.orderCountry, partnerCountryCode)
    );
    if (!portalInitializedRef.ready) {
      portalInitializedRef.ready = true;
      for (const o of relevant) {
        prevPortalOrderCompletedRef.set(o.id, o.bookingStatus === 'completed');
      }
      return;
    }
    const pKeyForSound = getPartnerKey(financeServiceId, effectivePartnerId);
    const soundOn = portal.notificationsByKey[pKeyForSound] ?? true;
    for (const o of relevant) {
      const isNowDone = o.bookingStatus === 'completed';
      const wasDone = prevPortalOrderCompletedRef.get(o.id);
      prevPortalOrderCompletedRef.set(o.id, isNowDone);
      if (isOpen && isNowDone && wasDone === false) {
        notifyPartnerServiceCompleted({
          orderId: o.id,
          customerName: o.customerName,
          serviceName: SERVICE_SHORT_LABEL[activeService],
          earningText: o.partnerEarningAmount ? formatPrice(o.partnerEarningAmount) : undefined,
          soundEnabled: soundOn,
        });
      }
    }
  }, [
    isOpen,
    finance.orders,
    financeServiceId,
    activeService,
    partnerCountryCode,
    effectivePartnerId,
    portal.notificationsByKey,
    formatPrice,
    prevPortalOrderCompletedRef,
    portalInitializedRef,
  ]);

  if (!isOpen) return null;

  const pKey = getPartnerKey(financeServiceId, effectivePartnerId);
  const isOnline = isPortalOnline && !isApprovalBlocked && !isExpiredPaused && !needsTerms;
  const notifEnabled = portal.notificationsByKey[pKey] ?? true;

  const partnerNotifications = getPartnerNotifications(effectivePartnerId);
  const unreadNotifCount = partnerNotifications.filter((n) => !n.read).length;

  const rule = finance.rules[financeServiceId] ?? getServiceRule(financeServiceId);
  const partnerCoordsForList = getPartnerCoordinatesForKmCheck(matchedAccount, partnerCountryCode);
  const partnerVehForList = extractPartnerVehicleType(matchedAccount);
  const partnerSkillsForList = matchedAccount?.registrationProfile?.homeServiceDetails?.skills || [];
  const partnerSpecForList =
    (partnerSkillsForList.length > 0 ? partnerSkillsForList.join(', ') : '') ||
    matchedAccount?.registrationProfile?.businessName ||
    '';
  const serviceOrders = finance.orders.filter((o) =>
    doesPendingOrderMatchPartner(o, {
      serviceIds: [activeService],
      partnerCountryCode,
      partnerId: effectivePartnerId,
      partnerAliases: effectivePartnerAliases,
      partnerVehicleType: partnerVehForList,
      partnerSpecialty: partnerSpecForList,
      partnerSkills: partnerSkillsForList,
      partnerCoords: partnerCoordsForList,
      partnerCity: partnerCoordsForList?.city || matchedAccount?.partnerCity,
      allowNonPending: true,
    })
  );
  const summary = getPartnerWalletSummary(
    finance,
    financeServiceId,
    {
      partnerId: effectivePartnerId,
      partnerName: effectivePartnerName,
    },
    serviceOrders
  );
  const periodEarnings = getPartnerPeriodEarnings(serviceOrders, financeServiceId);
  const withdrawals = finance.withdrawals.filter((w) => {
    if (w.serviceId !== financeServiceId) return false;
    if (w.partnerId) return w.partnerId === effectivePartnerId;
    return (
      (w.partnerName || '').trim().toLowerCase() ===
      effectivePartnerName.trim().toLowerCase()
    );
  });
  const portalIdAccountInfo = resolvePartnerIdAccountInfo({
    partnerId: effectivePartnerId,
    idAccountNumber: matchedAccount?.idAccountNumber,
    idNumber:
      matchedAccount?.registrationProfile?.idNumber ||
      matchedAccount?.vehicleDetails?.idNumber ||
      '',
    serviceId: activeService,
    countryCode: partnerCountryCode,
    partnerName: effectivePartnerName,
    mobile: matchedAccount?.mobile || matchedAccount?.whatsappNumber || '',
    email: matchedAccount?.email || matchedAccount?.registrationProfile?.email || '',
    bankSummary:
      matchedAccount?.registrationProfile?.bankDetails?.iban ||
      matchedAccount?.registrationProfile?.bankDetails?.accountNumber
        ? `${matchedAccount?.registrationProfile?.bankDetails?.bankName || 'Bank'} · ${
            matchedAccount?.registrationProfile?.bankDetails?.iban ||
            matchedAccount?.registrationProfile?.bankDetails?.accountNumber
          }`
        : undefined,
  });
  const catalogItems = portal.catalogByService[financeServiceId] || [];
  const serviceReviews = portal.reviews.filter((r) => r.serviceId === financeServiceId);
  const ratingSummary = getPartnerAverageRating(finance.orders, {
    partnerId: effectivePartnerId,
    partnerName: effectivePartnerName,
    serviceId: financeServiceId,
    rawServiceId: activeService,
    extraRatings: serviceReviews.map((r) => ({ rating: r.rating })),
  });
  const avgRating =
    ratingSummary.averageRating !== null ? ratingSummary.formattedRating : 'New';

  const partnerTickets = panel.tickets.filter(
    (t) =>
      t.personId === effectivePartnerId ||
      (t.serviceId === financeServiceId && t.fromRole === 'Provider') ||
      t.serviceId === financeServiceId
  );

  const onlineStatusLabel =
    isExpiredPaused
      ? 'AUTO-PAUSED'
      : activeService === 'drive' || activeService === 'homeservices' || activeService === 'taxi'
        ? isOnline
          ? 'ONLINE'
          : 'OFFLINE'
        : isOnline
          ? activeService === 'eats'
            ? 'Restaurant OPEN'
            : activeService === 'spa'
              ? 'SPA OPEN'
              : 'Shop OPEN'
          : activeService === 'eats'
            ? 'Restaurant CLOSED'
            : activeService === 'spa'
              ? 'SPA CLOSED'
              : 'Shop CLOSED';

  const notify = (msg: string) => {
    const translated = translateDynamicMessage(msg, language);
    setPortalMsg(translated);
    onNotify?.(translated);
  };

  const handleToggleOnline = () => {
    if (isApprovalBlocked) {
      notify(
        `Account is ${approvalSnap?.status.toUpperCase()} — Admin approval required before going Online.`
      );
      return;
    }
    if (isExpiredPaused) {
      notify(
        `Account Auto-Paused: ${expiredDocs.map((d) => d.label).join(', ')} expired. Renew in Profile Edit tab to go Online.`
      );
      setActiveTab('profile');
      return;
    }
    if (needsTerms) {
      notify('Please accept the Partner Terms & Conditions checkbox before going Online.');
      return;
    }
    const next = togglePartnerOnline(financeServiceId, effectivePartnerId);
    void upsertPartnerDirectoryToFirestore({
      partnerId: effectivePartnerId,
      serviceId: activeService,
      name: effectivePartnerName,
      countryCode: selectedCountry.code,
      isOnline: next,
      approvalStatus: 'approved',
    });
    notify(
      next
        ? `${SERVICE_SHORT_LABEL[activeService]} status set to LIVE / ONLINE.`
        : `${SERVICE_SHORT_LABEL[activeService]} set to OFFLINE / CLOSED.`
    );
  };

  const handleToggleNotif = () => {
    const nextVal = !notifEnabled;
    updatePartnerPortalState((prev) => ({
      ...prev,
      notificationsByKey: {
        ...prev.notificationsByKey,
        [pKey]: nextVal,
      },
    }));
    if (nextVal) {
      playIphoneBellSound({ bypassDebounce: true });
      notify('Sound (TING TING) + Push Notifications enabled.');
    } else {
      notify('Order alert sound muted.');
    }
  };

  const handleSimulateIncomingOrder = () => {
    if (isApprovalBlocked) {
      notify('Pending/Rejected Partner cannot receive orders until Admin approves.');
      return;
    }
    if (isExpiredPaused) {
      notify('Account Auto-Paused due to expired documents. Renew in Profile Edit first.');
      return;
    }
    if (needsTerms) {
      notify('Accept Terms & Conditions checkbox first.');
      return;
    }
    if (summary.isBlockedByUdhaar) {
      notify('Clear Your Dues To Get New Work');
      return;
    }
    if (!isOnline) {
      notify('Switch status to ONLINE / OPEN first to receive live orders.');
      return;
    }
    const samples: Record<
      PortalServiceId,
      { customer: string; phone: string; address: string; summary: string; amount: number; method: string }
    > = {
      mart: {
        customer: 'Zainab Tariq',
        phone: '+971 50 742 1190',
        address: 'Marina Gate Tower 2, Apt 1404, Dubai Marina',
        summary: '2x Basmati Rice 5kg, Fresh Milk & Eggs',
        amount: 145,
        method: 'Card',
      },
      eats: {
        customer: 'Ayesha Khan',
        phone: '+971 55 882 3401',
        address: 'JBR Sadaf 6, Floor 8, Dubai',
        summary: '2x Chicken Dum Biryani + Mint Raita',
        amount: 96,
        method: 'Apple Pay',
      },
      marketplace: {
        customer: 'Salman Malik',
        phone: '+971 52 331 9044',
        address: 'Business Bay Executive Tower B, Office 902',
        summary: '1x ANC Wireless Headphones Pro',
        amount: 299,
        method: 'Card',
      },
      drive: {
        customer: 'Sana Mir',
        phone: '+971 50 912 4580',
        address: 'Dubai Mall Entrance → DXB Terminal 3',
        summary: 'Marina Walk → DXB Terminal 3 (Comfort)',
        amount: 110,
        method: 'Apple Pay',
      },
      taxi: {
        customer: 'Omar Siddiqui',
        phone: '+971 56 441 7820',
        address: 'Deira City Centre Gate 1 → Downtown Boulevard',
        summary: 'Metered City Taxi Ride (5.8 km)',
        amount: 42,
        method: 'Card',
      },
      homeservices: {
        customer: 'Faisal Mahmood',
        phone: '+971 54 619 2201',
        address: 'Al Barsha 1, Villa 19, Street 4',
        summary: 'AC Gas Refill & Cooling Check',
        amount: 1000,
        method: 'Card',
      },
      spa: {
        customer: 'Sara Al Mansoor',
        phone: '+971 58 210 6671',
        address: 'Jumeirah 1, Villa 42, Al Wasl Road',
        summary: 'Moroccan Bath & Aromatherapy (100% Adv)',
        amount: 280,
        method: 'Apple Pay',
      },
    };
    const sample = samples[activeService];
    const created = recordServiceOrderToFinanceLedger({
      serviceId: financeServiceId,
      customerName: sample.customer,
      customerPhone: sample.phone,
      customerAddress: sample.address,
      acceptWindowSeconds: 30,
      partnerId: effectivePartnerId,
      partnerName: effectivePartnerName,
      summary: sample.summary,
      amount: sample.amount,
      paymentMethod: sample.method,
      countryCode: selectedCountry.code,
    });
    if (notifEnabled) {
      playIphoneBellSound({ bypassDebounce: true });
    }
    notify(`New ${SERVICE_SHORT_LABEL[activeService]} order #${created.id} — 30s to Accept!`);
  };

  const handleAdvanceOrder = (
    orderId: string,
    flowIndex: number,
    expectedOtp?: string,
    explicitNextIndex?: number
  ) => {
    const maxIdx = Math.max(0, rule.flowSteps.length - 1);
    const nextIdx =
      typeof explicitNextIndex === 'number'
        ? Math.max(0, Math.min(maxIdx, explicitNextIndex))
        : Math.min(maxIdx, flowIndex + 1);
    const nextIsFinal = nextIdx === maxIdx;
    if (flowIndex === 0 && explicitNextIndex === undefined) {
      silencePartnerOrderRing(orderId);
      const acceptRes = acceptFinanceOrder(orderId, effectivePartnerName, effectivePartnerId, {
        serviceId: activeService,
      });
      if (!acceptRes.ok) {
        notify(acceptRes.error || 'Could not accept order.');
        return;
      }
      const isDeliverySvc =
        activeService === 'eats' || activeService === 'mart' || activeService === 'marketplace';
      notify(
        isDeliverySvc
          ? `Order #${orderId} Accepted by Partner & Sent to Delivery Boy!`
          : `Order #${orderId} Accepted!`
      );
      return;
    }
    if (nextIsFinal) {
      const targetOrd = finance.orders.find((o) => o.id === orderId) || null;
      if (targetOrd) {
        setPaymentModalOrd(targetOrd);
        return;
      }
    }
    if (isSpaServiceId(activeService) && nextIdx === 4) {
      const spaRes = startSpaTimedService(orderId);
      if (!spaRes.ok) {
        notify(spaRes.error || 'Could not start service.');
        return;
      }
      notify(`Order #${orderId} updated to Service Started — Service Timer running.`);
      return;
    }
    const res = setOrderLiveTrackingStage(orderId, nextIdx, {
      partnerName: effectivePartnerName,
    });
    if (!res.ok) {
      const fallback = advanceFinanceOrderFlow(
        orderId,
        expectedOtp ? { otpCode: (otpInputs[orderId] || '').trim() || undefined } : undefined
      );
      if (!fallback.ok) {
        notify(fallback.error || 'Could not update order.');
        return;
      }
    }
    notify(`Order #${orderId} updated to ${getLiveTrackingStepLabel(activeService, nextIdx, 'next stage')}.`);
  };

  const handleConfirmPortalPayment = (paymentType: CollectedPaymentType, otpCode?: string) => {
    if (!paymentModalOrd) return;
    const res = completeFinanceOrderWithPayment({
      orderId: paymentModalOrd.id,
      collectedPaymentType: paymentType,
      otpCode: otpCode || (otpInputs[paymentModalOrd.id] || '').trim() || undefined,
      partnerName: effectivePartnerName,
    });
    if (!res.ok) {
      notify(res.error || 'Could not complete order.');
      return;
    }
    const pKeyForSound = getPartnerKey(financeServiceId, effectivePartnerId);
    const soundOn = portal.notificationsByKey[pKeyForSound] ?? true;
    const finalTotal = res.order?.amount ?? paymentModalOrd.amount;
    const finalComm = res.order?.eatsCommissionAmount ?? paymentModalOrd.eatsCommissionAmount ?? 0;
    const finalEarn = Math.max(0, Math.round((finalTotal - finalComm) * 100) / 100);
    notifyPartnerServiceCompleted({
      orderId: paymentModalOrd.id,
      customerName: paymentModalOrd.customerName,
      serviceName: SERVICE_SHORT_LABEL[activeService],
      earningText: finalTotal ? formatPrice(finalTotal) : undefined,
      soundEnabled: soundOn,
    });
    notify(
      `Order #${paymentModalOrd.id} Completed (${paymentType})! Total Received: +${formatPrice(finalTotal)} | Company Commission: -${formatPrice(finalComm)} | Your Net Earning: ${formatPrice(finalEarn)}`
    );
    setPaymentModalOrd(null);
  };

  const handleCancelOrder = (orderId: string) => {
    const res = cancelFinanceOrder({
      orderId,
      cancelledBy: 'partner',
      reason: cancelReasonText.trim() || 'Rejected / Cancelled by Partner',
    });
    setCancellingOrderId(null);
    setCancelReasonText('');
    if (!res.ok) {
      notify(res.error || 'Could not cancel order.');
      return;
    }
    notify(`Order #${orderId} cancelled and customer status updated.`);
  };

  const handleUploadItemPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const maxPhotos = activeService === 'marketplace' ? 4 : 3;
    const results: string[] = [];
    for (const f of files.slice(0, maxPhotos)) {
      try {
        results.push(await readImageAsDataUrl(f));
      } catch {
        // skip broken file
      }
    }
    if (results.length > 0) {
      setItemPhotos((prev) => [...prev, ...results].slice(0, maxPhotos));
    }
  };

  const handleAddCatalogItem = (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(itemPrice);
    if (!itemName.trim() || !Number.isFinite(price) || price <= 0) {
      notify('Enter a valid item name and price.');
      return;
    }
    const defaultImg = `/assets/services/svc_${financeServiceId}.jpg`;
    const itemPatch: Omit<PartnerCatalogItem, 'id'> = {
      serviceId: financeServiceId,
      name: itemName.trim(),
      price,
      stock:
        financeServiceId === 'mart' || financeServiceId === 'marketplace'
          ? Math.max(1, Number(itemStock) || 10)
          : undefined,
      discountPct:
        financeServiceId === 'mart' || financeServiceId === 'eats' || financeServiceId === 'marketplace'
          ? Math.max(0, Math.min(90, Number(itemDiscount) || 0))
          : undefined,
      category: itemCategory.trim() || 'General',
      vegType: financeServiceId === 'eats' ? itemVegType : undefined,
      durationLabel:
        financeServiceId === 'homeservices' || financeServiceId === 'spa'
          ? itemDuration.trim() || '60 mins'
          : undefined,
      serviceTime: itemServiceTime.trim() || undefined,
      serviceDate: itemServiceDate.trim() || undefined,
      serviceLocation: itemLocation.trim() || undefined,
      offerText: itemOffer.trim() || undefined,
      details: itemDetails.trim() || undefined,
      photos: itemPhotos.length > 0 ? itemPhotos : [defaultImg],
      available: true,
    };

    if (editingItemId) {
      updatePartnerCatalogItem(financeServiceId, editingItemId, itemPatch);
      setEditingItemId(null);
      setItemName('');
      setItemLocation('');
      setItemOffer('');
      setItemDetails('');
      setItemPhotos([]);
      notify(`Updated "${itemPatch.name}" in ${SERVICE_SHORT_LABEL[activeService]} listing.`);
      return;
    }

    addPartnerCatalogItem(itemPatch);
    setItemName('');
    setItemLocation('');
    setItemOffer('');
    setItemDetails('');
    setItemPhotos([]);
    notify(`Added "${itemPatch.name}" to ${SERVICE_SHORT_LABEL[activeService]} listing.`);
  };

  const handleStartEditCatalogItem = (item: PartnerCatalogItem) => {
    setEditingItemId(item.id);
    setItemName(item.name);
    setItemPrice(String(item.price));
    if (item.stock !== undefined) setItemStock(String(item.stock));
    if (item.discountPct !== undefined) setItemDiscount(String(item.discountPct));
    if (item.category) setItemCategory(item.category);
    if (item.vegType) setItemVegType(item.vegType);
    if (item.durationLabel) setItemDuration(item.durationLabel);
    setItemServiceTime(item.serviceTime || '09:00 AM - 09:00 PM');
    setItemServiceDate(item.serviceDate || new Date().toISOString().slice(0, 10));
    setItemLocation(item.serviceLocation || '');
    setItemOffer(item.offerText || '');
    setItemDetails(item.details || '');
    setItemPhotos(item.photos || []);
  };

  const handleSaveDriveVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    const vKey = getPartnerKey('drive', effectivePartnerId);
    upsertPartnerDriveVehicle(vKey, {
      vehicleName: vehicleName.trim() || 'Vehicle',
      model: vehicleModel.trim() || 'Standard',
      plateNumber: vehiclePlate.trim() || 'PLATE-001',
      vehiclePhoto,
      liveLat,
      liveLng,
      shareLiveLocation,
    });
    notify('Vehicle info & Live GPS sharing updated.');
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setLiveLat(25.2048);
      setLiveLng(55.2708);
      notify('Live location pinned.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLiveLat(Number(pos.coords.latitude.toFixed(5)));
        setLiveLng(Number(pos.coords.longitude.toFixed(5)));
        notify('Live GPS location updated.');
      },
      () => {
        notify('Location access unavailable — keeping active pin.');
      },
      { timeout: 5000 }
    );
  };

  const isPortalBankValid = !showBankYesNoToggle
    ? true
    : hasBankAccount === false ||
      (hasBankAccount === true &&
        Boolean(bankName.trim() && accountHolderName.trim() && (iban.trim() || accountNumber.trim())));

  const handleSavePaymentMethods = (e: React.FormEvent) => {
    e.preventDefault();
    if (showBankYesNoToggle) {
      if (hasBankAccount === null) {
        notify(at.pleaseSelectYesNoBank);
        return;
      }
      if (
        hasBankAccount === true &&
        (!bankName.trim() || !accountHolderName.trim() || !(iban.trim() || accountNumber.trim()))
      ) {
        notify(at.fillBankFieldsError);
        return;
      }
    }
    const cleanAccOrIban = (iban || accountNumber).trim();
    if (matchedAccount) {
      updatePartnerPaymentSettings(matchedAccount.id, {
        hasBankAccount: showBankYesNoToggle ? Boolean(hasBankAccount) : true,
        bankDetails:
          showBankYesNoToggle && hasBankAccount === false
            ? {
                bankName: '',
                accountHolderName: '',
                accountNumber: '',
                iban: '',
                swiftCode: '',
                branchName: '',
              }
            : {
                bankName: bankName.trim(),
                accountHolderName: accountHolderName.trim(),
                accountNumber: cleanAccOrIban,
                iban: cleanAccOrIban,
                swiftCode: swiftCode.trim(),
                ...(branchName.trim() ? { branchName: branchName.trim() } : { branchName: '' }),
              },
        mobilePaymentMethod: mobilePayApp,
        mobilePaymentNumber: mobilePayNumber,
        applePayAccount,
        defaultPayoutMethod,
      });
    }
    notify(
      showBankYesNoToggle && hasBankAccount === false
        ? 'Cash Payment selected — payout settings updated.'
        : `All payment methods saved · Default Payout: ${defaultPayoutMethod.toUpperCase()}.`
    );
  };

  const handleWalletWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Enter a valid withdrawal amount.');
      return;
    }
    if (!withdrawRef.trim()) {
      notify(`Enter destination account/number for ${withdrawProvider}.`);
      return;
    }
    const req = submitPartnerWithdrawal({
      serviceId: financeServiceId,
      rawServiceId: activeService,
      partnerId: effectivePartnerId,
      partnerName: effectivePartnerName,
      partnerMobile: matchedAccount?.mobile || matchedAccount?.whatsappNumber || '',
      partnerEmail: matchedAccount?.email || matchedAccount?.registrationProfile?.email || '',
      partnerIdNumber:
        matchedAccount?.registrationProfile?.idNumber ||
        matchedAccount?.vehicleDetails?.idNumber ||
        '',
      countryCode: selectedCountry.code,
      amount: amt,
      destinationType: withdrawMethodChoice === 'bank' ? 'Bank' : 'Mobile Pay',
      providerName: withdrawProvider,
      accountDetail: withdrawRef.trim(),
    });
    setWithdrawAmount('');
    notify(`Withdrawal #${req.id} (${formatPrice(req.amount)}) sent to ${req.providerName}.`);
  };

  const handleSendSupportMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportText.trim()) return;
    const text = supportText.trim();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    updateSuperAdminState((prev) => {
      const existing = prev.tickets.find(
        (t) =>
          t.personId === effectivePartnerId ||
          (t.serviceId === financeServiceId && t.fromRole === 'Provider')
      );
      if (existing) {
        return {
          ...prev,
          tickets: prev.tickets.map((t) =>
            t.id === existing.id
              ? {
                  ...t,
                  status: t.status === 'Solved' ? 'In Progress' : t.status,
                  messages: [...t.messages, { sender: 'Provider', text, time: nowTime }],
                }
              : t
          ),
        };
      }
      return {
        ...prev,
        tickets: [
          {
            id: `TKT-${Math.floor(200 + Math.random() * 799)}`,
            fromRole: 'Provider',
            personName: effectivePartnerName,
            personId: effectivePartnerId,
            serviceId: financeServiceId,
            category: supportCategory,
            status: 'Open',
            messages: [{ sender: 'Provider', text, time: nowTime }],
          },
          ...prev.tickets,
        ],
      };
    });
    setSupportText('');
    notify('Message sent to Admin Support Desk.');
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Partner Account Studio"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-black border-2 border-slate-300 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
        {/* Top Partner Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-slate-800 border border-white/25 overflow-hidden flex items-center justify-center font-extrabold text-sm shrink-0">
              {partnerPhotoPreview || matchedAccount?.photoUrl ? (
                <img
                  src={partnerPhotoPreview || matchedAccount?.photoUrl}
                  alt={effectivePartnerName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{effectivePartnerName.slice(0, 2).toUpperCase()}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold tracking-tight truncate">
                  Partner Portal — {effectivePartnerName}
                </h2>
                <label className="min-h-[30px] px-2 rounded-md bg-white/15 hover:bg-white/25 border border-white/25 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer">
                  <span className="material-symbols-outlined text-[13px]">photo_camera</span>
                  <span>{partnerPhotoPreview || matchedAccount?.photoUrl ? 'Change Photo' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (ev) => {
                      const f = ev.target.files?.[0];
                      ev.target.value = '';
                      if (!f) return;
                      try {
                        const url = await readImageAsDataUrl(f);
                        setPartnerPhotoPreview(url);
                        updateActivePartnerPhoto(effectivePartnerId, activeService, url);
                        setAccountTick((t) => t + 1);
                        notify('Partner profile photo updated!');
                      } catch {
                        notify('Could not upload photo.');
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => notifyLockedCountry(notify)}
                  title={lockedMessage}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 border border-white/20 text-[11px] font-bold cursor-default"
                >
                  <span>{selectedCountry.flag}</span>
                  <span>{selectedCountry.name}</span>
                  <span className="text-amber-300 font-extrabold">{selectedCountry.currency}</span>
                  <span className="material-symbols-outlined text-[12px]">lock</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                {rule.serviceTitle} · {rule.payoutScheduleLabel}
              </p>
              <p className="text-[10px] font-mono text-amber-300 truncate">
                ID Account: {portalIdAccountInfo.idAccountNumber} · Partner ID: {effectivePartnerId} · {activeService}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Sound + Push Toggle */}
            <button
              type="button"
              onClick={handleToggleNotif}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                notifEnabled
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-white/10 border-white/20 text-slate-300'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">
                {notifEnabled ? 'notifications_active' : 'notifications_off'}
              </span>
              <span>{notifEnabled ? 'Sound ON' : 'Muted'}</span>
            </button>

            {/* Shop OPEN/CLOSED or ONLINE/OFFLINE */}
            <button
              type="button"
              onClick={handleToggleOnline}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                isOnline && !isApprovalBlocked
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : 'bg-rose-600 border-rose-400 text-white'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-white" />
              <span>{onlineStatusLabel}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white text-black font-black flex items-center justify-center cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Service Header (Single-Service Partner Lock: 1 Account = 1 Service) */}
        <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-1.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {matchedAccount || loggedInPartnerEntry ? (
              <span className="px-3 py-1 rounded-lg bg-[#FF6B35] text-white text-xs font-extrabold">
                {SERVICE_SHORT_LABEL[((matchedAccount?.serviceId || loggedInPartnerEntry?.serviceId) as PortalServiceId) || activeService]} Partner - Welcome Back
              </span>
            ) : (
              ALL_PORTAL_SERVICE_IDS.filter((sid) => sid !== 'marketplace').map((sid) => {
                const active = activeService === sid;
                return (
                  <button
                    key={sid}
                    type="button"
                    onClick={() => {
                      setActiveService(sid);
                      setOrderStatusFilter('all');
                      setEditingItemId(null);
                      setItemName('');
                      setItemPhotos([]);
                      setPortalMsg(null);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer touch-manipulation pointer-events-auto ${
                      active
                        ? 'bg-[#FF6B35] border-[#FF6B35] text-white'
                        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {SERVICE_SHORT_LABEL[sid]}
                  </button>
                );
              })
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('support')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">help</span>
              <span>Support / Help</span>
            </button>
          </div>
        </div>

        {/* Strict Country Partner Filter Banner */}
        <div className="px-4 py-1.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-2 text-xs font-extrabold text-emerald-900 shrink-0">
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[15px] text-emerald-700">public</span>
            <span>{getShowingOrdersForCountryBanner(partnerCountryCode)}</span>
          </span>
          <span className="text-[10px] font-mono bg-white border border-emerald-200 px-2 py-0.5 rounded">
            100% Country Match ({partnerCountryCode})
          </span>
        </div>

        {/* 7 Portal Navigation Tabs */}
        <div className="px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap gap-1.5 shrink-0">
          {(
            [
              { id: 'dashboard', label: '1. Dashboard & Orders', icon: 'dashboard' },
              {
                id: 'catalog',
                label:
                  activeService === 'drive' || activeService === 'taxi'
                    ? '2. Vehicle & Live GPS'
                    : activeService === 'spa'
                      ? '2. Treatments & Slots'
                      : activeService === 'homeservices'
                        ? '2. Services & Rates'
                        : '2. Menu / Products',
                icon: activeService === 'drive' || activeService === 'taxi' ? 'directions_car' : 'inventory_2',
              },
              { id: 'profile', label: '3. Profile Edit & Docs', icon: 'edit_document' },
              {
                id: 'notifications',
                label: `4. Notifications${unreadNotifCount > 0 ? ` (${unreadNotifCount})` : ''}`,
                icon: 'notifications',
              },
              { id: 'wallet', label: '5. Wallet & Withdraw', icon: 'account_balance_wallet' },
              { id: 'reviews', label: `6. Ratings ★ ${avgRating}`, icon: 'star' },
              { id: 'support', label: `7. Support (${partnerTickets.length})`, icon: 'support_agent' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer touch-manipulation pointer-events-auto ${
                activeTab === tab.id
                  ? 'bg-[#0F172A] border-[#0F172A] text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Official Company WhatsApp Support (Partner Portal) */}
          <CompanyWhatsAppBadge variant="compact" audience="Partner" />

          {/* Terms & Conditions Accept Checkbox */}
          {matchedAccount && (
            <div
              className={`rounded-xl border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                needsTerms
                  ? 'bg-amber-50 border-amber-400 text-amber-950'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-950'
              }`}
            >
              <label className="flex items-start gap-2.5 cursor-pointer select-none flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={!needsTerms}
                  onChange={(e) => {
                    if (e.target.checked && matchedAccount) {
                      acceptPartnerTerms(matchedAccount.id);
                      setAccountTick((t) => t + 1);
                      notify('Partner Terms & Conditions accepted!');
                    }
                  }}
                  className="mt-0.5 accent-emerald-600 w-4 h-4 shrink-0"
                />
                <span>
                  <strong className="font-bold">Partner Terms &amp; Conditions:</strong>{' '}
                  {needsTerms
                    ? 'Accept the 30-second order acceptance rule and service quality standards to enable Online mode.'
                    : `Accepted (${matchedAccount.termsAcceptedAt?.slice(0, 10)}) — Eligible to receive live orders.`}
                </span>
              </label>
            </div>
          )}

          {/* Document Expiry Auto-Pause Banner */}
          {isExpiredPaused && (
            <div className="rounded-xl bg-red-600 text-white p-3.5 text-xs space-y-2 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-black text-sm uppercase">
                    Account Auto-Paused — Document Expired
                  </div>
                  <p className="text-red-100 font-semibold mt-0.5">
                    Expired:{' '}
                    {expiredDocs.map((d) => `${d.label} (${d.expiryDate})`).join(', ')}. Renew your document expiry &amp; upload photo to go Online again.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="px-3 py-1.5 rounded-lg bg-white text-red-700 font-black cursor-pointer shrink-0"
                >
                  Renew Document
                </button>
              </div>
            </div>
          )}

          {/* Auto Verified Banner */}
          {!isApprovalBlocked && approvalSnap?.status === 'approved' && matchedAccount?.autoVerified && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs font-extrabold text-emerald-900 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-emerald-600">verified</span>
              <span>Auto Verified — Your Partner documents passed automatic verification.</span>
            </div>
          )}

          {/* Approval Gate Banner */}
          {isApprovalBlocked && approvalSnap && (
            <div
              className={`rounded-xl border-2 p-3 text-xs space-y-1.5 ${
                approvalSnap.status === 'rejected'
                  ? 'bg-rose-50 border-rose-400'
                  : 'bg-amber-50 border-amber-400'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-extrabold text-amber-950 uppercase">
                  KYC Approval Status: {approvalSnap.status}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                >
                  Re-upload Clear Docs →
                </button>
              </div>
              <p className="text-amber-900">
                {approvalSnap.status === 'pending'
                  ? 'Admin approval is required before you can go Online or accept orders.'
                  : approvalSnap.status === 'more_docs_requested'
                    ? `Admin asked for more documents: ${approvalSnap.moreDocsRequestNote || 'Check Profile Edit tab to upload.'}`
                    : `Rejected${approvalSnap.rejectReason ? `: ${approvalSnap.rejectReason}` : ''}.`}
              </p>
            </div>
          )}

          {portalMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-400 px-3 py-2 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
              <span>{portalMsg}</span>
              <button
                type="button"
                onClick={() => setPortalMsg(null)}
                className="text-emerald-700 font-black cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* TAB 1: DASHBOARD & LIVE ORDERS */}
          {activeTab === 'dashboard' && (
            <div className="space-y-4">
              {/* Compact Partner Home Search Bar */}
              <div className="relative">
                <div className="flex items-center gap-2 rounded-xl bg-white border border-slate-300 focus-within:border-[#FF6B35] px-3 h-10">
                  <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">
                    search
                  </span>
                  <input
                    type="search"
                    value={portalHomeSearch}
                    onChange={(e) => setPortalHomeSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setPortalHomeSearch('');
                    }}
                    placeholder="Search your items, services, or orders..."
                    className="flex-1 min-w-0 bg-transparent text-xs font-medium text-slate-900 placeholder:text-slate-400 outline-none"
                  />
                  {portalHomeSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => setPortalHomeSearch('')}
                      aria-label="Clear search"
                      className="w-6 h-6 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  )}
                </div>

                {portalHomeSearch.trim().length > 0 && (() => {
                  const q = portalHomeSearch.trim().toLowerCase();
                  const matchedItems = catalogItems
                    .filter(
                      (it) =>
                        it.name.toLowerCase().includes(q) ||
                        (it.category || '').toLowerCase().includes(q) ||
                        (it.details || '').toLowerCase().includes(q)
                    )
                    .slice(0, 6);
                  const matchedOrds = serviceOrders
                    .filter(
                      (ord) =>
                        ord.id.toLowerCase().includes(q) ||
                        ord.summary.toLowerCase().includes(q) ||
                        ord.customerName.toLowerCase().includes(q)
                    )
                    .slice(0, 5);
                  return (
                    <div className="mt-1.5 rounded-xl bg-white border border-slate-200 shadow-lg overflow-hidden max-h-64 overflow-y-auto divide-y divide-slate-100">
                      {matchedItems.length === 0 && matchedOrds.length === 0 ? (
                        <div className="px-3 py-3 text-center text-xs text-slate-500">
                          No matching items or orders found.
                        </div>
                      ) : (
                        <>
                          {matchedItems.map((it) => (
                            <button
                              key={`pm-item-${it.id}`}
                              type="button"
                              onClick={() => {
                                setPortalHomeSearch('');
                                setActiveTab('catalog');
                              }}
                              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0">
                                  Item
                                </span>
                                <span className="text-xs font-extrabold text-slate-900 truncate">
                                  {it.name}
                                </span>
                              </div>
                              <span className="text-xs font-black text-emerald-700 tabular-nums shrink-0">
                                {formatPrice(it.price)}
                              </span>
                            </button>
                          ))}
                          {matchedOrds.map((ord) => (
                            <button
                              key={`pm-ord-${ord.id}`}
                              type="button"
                              onClick={() => setPortalHomeSearch(ord.id)}
                              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold shrink-0">
                                  Order
                                </span>
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  #{ord.id} · {ord.customerName} — {ord.summary}
                                </span>
                              </div>
                              <span className="text-xs font-black text-orange-700 tabular-nums shrink-0">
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

              {/* Earnings & Wallet KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="rounded-xl bg-slate-50 border border-slate-300 p-3">
                  <div className="text-[11px] font-bold text-slate-600">Today Earning</div>
                  <div className="text-lg font-black text-slate-950 mt-0.5 tabular-nums">
                    {balanceVisibility.showPartnerBalance ? formatPrice(periodEarnings.today) : 'Hidden'}
                  </div>
                </div>
                <div className="rounded-xl bg-blue-50 border border-blue-300 p-3">
                  <div className="text-[11px] font-bold text-blue-900">Week Earning</div>
                  <div className="text-lg font-black text-blue-800 mt-0.5 tabular-nums">
                    {balanceVisibility.showPartnerBalance ? formatPrice(periodEarnings.week) : 'Hidden'}
                  </div>
                </div>
                <div className="rounded-xl bg-indigo-50 border border-indigo-300 p-3">
                  <div className="text-[11px] font-bold text-indigo-900">Month Earning</div>
                  <div className="text-lg font-black text-indigo-800 mt-0.5 tabular-nums">
                    {balanceVisibility.showPartnerBalance ? formatPrice(periodEarnings.month) : 'Hidden'}
                  </div>
                </div>
                {balanceVisibility.showPartnerBalance && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-400 p-3 flex flex-col justify-between">
                    <div className="space-y-0.5 tabular-nums">
                      <div className="text-[11px] font-bold text-slate-700">
                        Total Balance: {formatPrice(summary.totalBalance)}
                      </div>
                      <div className="text-[11px] font-bold text-rose-700">
                        Company Share Pending: {formatPrice(summary.companySharePending)}
                      </div>
                      <div className="text-sm font-black text-emerald-800">
                        Your Earning: {formatPrice(summary.yourEarning)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('wallet')}
                      className="mt-1.5 w-full py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer"
                    >
                      Withdraw Request
                    </button>
                  </div>
                )}
                {balanceVisibility.showCompanyBalance && (
                  <div
                    className={`rounded-xl border p-3 flex flex-col justify-between ${
                      summary.companySharePending > 0
                        ? 'bg-rose-50 border-rose-300'
                        : 'bg-slate-50 border-slate-300'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-slate-800">Company Share Pending</div>
                    <div
                      className={`text-lg font-black mt-0.5 tabular-nums ${
                        summary.companySharePending > 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatPrice(summary.companySharePending)}
                    </div>
                    <div className="text-[10px] font-bold text-slate-600">
                      {summary.totalAutoDeducted > 0
                        ? `Auto-Cut: ${formatPrice(summary.totalAutoDeducted)}`
                        : 'Deducted after receipt'}
                    </div>
                  </div>
                )}
                <div className="rounded-xl bg-amber-50 border border-amber-400 p-3 col-span-2 sm:col-span-1">
                  <div className="text-[11px] font-bold text-amber-900">Rating &amp; History</div>
                  <div className="text-lg font-black text-amber-900 mt-0.5 tabular-nums">
                    ★ {avgRating} · {ratingSummary.reviewCount} reviews
                  </div>
                  <div className="text-[10px] font-bold text-amber-800/80">
                    {periodEarnings.completedCount} orders completed
                  </div>
                </div>
              </div>

              {/* Service Payment & Flow Rule Card */}
              <div className="rounded-xl bg-blue-50 border border-blue-300 p-3 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-black">
                    {rule.serviceTitle} · Flow: {rule.flowSteps.join(' → ')}
                  </span>
                  {!rule.codAllowed && (
                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold">
                      COD BLOCKED (ONLINE ONLY)
                    </span>
                  )}
                  {rule.paymentTimingRule === 'split_50_advance_50_completion' && (
                    <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-extrabold">
                      50% ADVANCE + 50% COMPLETE
                    </span>
                  )}
                  {rule.paymentTimingRule === 'advance_100_online' && (
                    <span className="px-2 py-0.5 rounded bg-purple-700 text-white text-[10px] font-extrabold">
                      100% ADVANCE ONLINE
                    </span>
                  )}
                </div>
                <p className="text-slate-700 font-semibold">
                  Payout Schedule: {rule.payoutScheduleLabel}
                </p>
              </div>

              {(() => {
                const statusPairs = serviceOrders.map((ord) => ({
                  ord,
                  statusInfo: getCustomerBookingStatusInfo(ord, rule),
                }));
                const counts = {
                  total: statusPairs.length,
                  accepted: statusPairs.filter(
                    (p) => !p.statusInfo.isPending && !p.statusInfo.isCancelled
                  ).length,
                  pending: statusPairs.filter((p) => p.statusInfo.isPending).length,
                  cancelled: statusPairs.filter((p) => p.statusInfo.isCancelled).length,
                  inProgress: statusPairs.filter(
                    (p) => p.statusInfo.status === 'in_progress'
                  ).length,
                };
                const cleanPortalQuery = portalHomeSearch.trim().toLowerCase();
                const filteredPairs = statusPairs.filter(({ ord, statusInfo }) => {
                  if (cleanPortalQuery) {
                    const hay = `${ord.id} ${ord.customerName} ${ord.summary} ${ord.customerAddress || ''}`.toLowerCase();
                    if (!hay.includes(cleanPortalQuery)) return false;
                  }
                  if (orderStatusFilter === 'all') return true;
                  if (orderStatusFilter === 'pending') return statusInfo.isPending;
                  if (orderStatusFilter === 'cancelled') return statusInfo.isCancelled;
                  if (orderStatusFilter === 'in_progress') return statusInfo.status === 'in_progress';
                  return !statusInfo.isPending && !statusInfo.isCancelled;
                });

                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                        Live {SERVICE_SHORT_LABEL[activeService]} Queue ({serviceOrders.length})
                      </h3>
                      <button
                        type="button"
                        onClick={handleSimulateIncomingOrder}
                        className="px-3 py-1.5 rounded-lg bg-[#FF6B35] hover:bg-orange-600 text-white text-xs font-extrabold cursor-pointer"
                      >
                        + Simulate Incoming Order (TING TING)
                      </button>
                    </div>

                    <BookingStatusFilterBar
                      filter={orderStatusFilter}
                      onChange={setOrderStatusFilter}
                      counts={counts}
                      theme="light"
                    />

                    {/* Orders List (New Orders with 30s Timer / Ongoing Details / Order History) */}
                    <div className="space-y-2.5">
                      {filteredPairs.length === 0 ? (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs text-slate-500">
                          {serviceOrders.length === 0
                            ? `No orders in ${SERVICE_SHORT_LABEL[activeService]} yet.`
                            : `No ${orderStatusFilter.replace('_', ' ')} orders in ${SERVICE_SHORT_LABEL[activeService]}.`}
                        </div>
                      ) : (
                        filteredPairs.map(({ ord, statusInfo }) => {
                          const maxIdx = Math.max(0, rule.flowSteps.length - 1);
                          const isComplete = ord.flowStageIndex >= maxIdx || statusInfo.isCompleted;
                          const isCancelled = statusInfo.isCancelled;
                          const isPendingNew = !isCancelled && !isComplete && ord.flowStageIndex === 0;
                          const isOngoing = !isCancelled && !isComplete && ord.flowStageIndex > 0;
                          const createdMs = ord.createdAtIso ? Date.parse(ord.createdAtIso) : NaN;
                          const elapsedSec =
                            isPendingNew && Number.isFinite(createdMs)
                              ? Math.max(0, Math.floor((nowMs - createdMs) / 1000))
                              : null;
                          const nextStepLabel =
                            !isComplete && !isCancelled ? rule.flowSteps[ord.flowStageIndex + 1] : null;
                          const needsOtp =
                            !isComplete &&
                            !isCancelled &&
                            ord.flowStageIndex + 1 === maxIdx &&
                            (financeServiceId === 'eats' || financeServiceId === 'homeservices') &&
                            Boolean(ord.deliveryOtp);

                    return (
                      <div
                        key={ord.id}
                        className={`rounded-xl border-2 p-3.5 text-xs space-y-2 ${
                          isCancelled
                            ? 'bg-rose-50/40 border-rose-200'
                            : isPendingNew
                              ? 'bg-amber-50/50 border-amber-300'
                              : isOngoing
                                ? 'bg-blue-50/40 border-blue-300'
                                : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-black text-black">#{ord.id}</span>
                              <span className="font-bold text-slate-800">{ord.customerName}</span>
                              {isPendingNew && (
                                <span className="px-2 py-0.5 rounded font-mono font-black text-[11px] tabular-nums bg-amber-500 text-black animate-pulse">
                                  {elapsedSec !== null
                                    ? elapsedSec < 60
                                      ? `NEW · ${elapsedSec}s ago`
                                      : `NEW · ${Math.floor(elapsedSec / 60)}m ago`
                                    : 'NEW ORDER · Waiting Accept'}
                                </span>
                              )}
                            </div>
                            <div className="text-slate-600 mt-0.5">{ord.summary}</div>
                          </div>
                          <div className="text-right space-y-1">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <BookingDecisionBadge statusInfo={statusInfo} compact />
                              {!isCancelled && (
                                <span className="inline-block px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-bold text-[10px]">
                                  {ord.flowStageLabel}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-bold text-slate-500">
                              {ord.paymentMethod} · {ord.payoutStatus}
                            </div>
                          </div>
                        </div>

                        {/* Ongoing & New Order Customer Contact / Address / Amount Details */}
                        {(isOngoing || isPendingNew) && (
                          <div className="rounded-lg bg-white border border-slate-200 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                            <div>
                              <span className="text-slate-500 font-bold uppercase block text-[10px]">
                                Customer &amp; Phone
                              </span>
                              <span className="font-bold text-slate-950">
                                {ord.customerName} · {ord.customerPhone || '+971 50 400 1122'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 font-bold uppercase block text-[10px]">
                                Address / Dropoff
                              </span>
                              <span className="font-semibold text-slate-800">
                                {ord.customerAddress || `${selectedCountry.name} Service Location`}
                              </span>
                            </div>
                          </div>
                        )}

                        {isCancelled && (
                          <div className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800">
                            {statusInfo.subLabel}
                          </div>
                        )}

                        {isComplete ? (
                          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs space-y-1 tabular-nums">
                            <div className="flex items-center justify-between font-bold text-emerald-700">
                              <span>Total Received:</span>
                              <span>+ {formatPrice(ord.amount)}</span>
                            </div>
                            <div className="flex items-center justify-between font-bold text-rose-600">
                              <span>Company Commission:</span>
                              <span>- {formatPrice(ord.eatsCommissionAmount || 0)}</span>
                            </div>
                            <div className="flex items-center justify-between font-extrabold text-emerald-950 border-t border-emerald-200 pt-1">
                              <span>Your Net Earning:</span>
                              <span>
                                {formatPrice(Math.max(0, Math.round((ord.amount - (ord.eatsCommissionAmount || 0)) * 100) / 100))}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-2.5">
                            <div>
                              <span className="text-[10px] text-emerald-800 font-bold block">
                                Collect from Customer
                              </span>
                              <strong className="text-emerald-700 text-sm tabular-nums">
                                {formatPrice(ord.amount)}
                              </strong>
                            </div>
                            <span className="text-[11px] font-extrabold text-emerald-800 tabular-nums">
                              Collect FULL {formatPrice(ord.amount)} · Commission deducted after receipt
                            </span>
                          </div>
                        )}

                        <LiveOrderTrackingBar
                          compact
                          serviceId={ord.rawServiceId || ord.serviceId || activeService}
                          stageIndex={ord.flowStageIndex}
                          bookingStatus={ord.bookingStatus}
                          collectedPaymentType={getOrderPaymentBadgeType(ord)}
                          paymentClearStatus={getOrderPaymentClearLabel(ord)}
                        />

                        {(activeService === 'eats' ||
                          activeService === 'mart' ||
                          activeService === 'marketplace') &&
                          ord.fulfillmentType !== 'pickup' &&
                          !isCancelled &&
                          !isComplete && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-2 text-[11px]">
                              {ord.assignedRiderName ? (
                                <span className="font-extrabold text-amber-800">
                                  Delivery Boy: {ord.assignedRiderName}
                                  {ord.assignedRiderMobile ? ` (${ord.assignedRiderMobile})` : ''} ·{' '}
                                  {(ord.deliveryDispatchStatus || 'assigned').replace(/_/g, ' ')}
                                </span>
                              ) : statusInfo.isPending ? (
                                <span className="font-bold text-blue-700">
                                  Accept this order first to automatically send it to an Online Delivery Boy
                                </span>
                              ) : (
                                <>
                                  <span className="font-bold text-amber-800">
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
                                        customerAddress:
                                          ord.customerAddress || ord.orderCity || 'Delivery Address',
                                        customerLat: ord.customerLat,
                                        customerLng: ord.customerLng,
                                        countryCode: ord.countryCode,
                                        summary: ord.summary,
                                        orderTotal: ord.amount,
                                        deliveryCharge: ord.deliveryCharge,
                                        distanceKm: ord.distanceKm,
                                        paymentMethod: ord.paymentMethod,
                                      });
                                      notify(
                                        res.dispatched && (res.offeredRider || res.assignedRider)
                                          ? `Order #${ord.id} sent to Delivery Boy ${(res.offeredRider || res.assignedRider)?.name}!`
                                          : res.error || 'No Online Delivery Boy available in your country right now.'
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#FACC15] hover:bg-[#EAB308] text-black font-extrabold cursor-pointer"
                                  >
                                    Send to Delivery Boy
                                  </button>
                                </>
                              )}
                            </div>
                          )}

                        {typeof ord.customerRating === 'number' && ord.customerRating > 0 && (
                          <div className="rounded-lg bg-amber-50 border border-amber-300 px-2.5 py-1.5 text-[11px] text-amber-950 space-y-0.5">
                            <div className="font-extrabold text-amber-700">
                              {'★'.repeat(ord.customerRating)}{' '}
                              <span className="text-amber-900">
                                ({ord.customerRating}/5 Customer Rating)
                              </span>
                            </div>
                            {ord.customerReview && (
                              <p className="italic text-slate-700">&ldquo;{ord.customerReview}&rdquo;</p>
                            )}
                          </div>
                        )}

                        {!isCancelled && !isComplete && (
                          <div className="space-y-2 pt-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {nextStepLabel ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  {ord.flowStageIndex > 0 && (
                                    <select
                                      value={ord.flowStageIndex}
                                      onChange={(e) =>
                                        handleAdvanceOrder(
                                          ord.id,
                                          ord.flowStageIndex,
                                          ord.deliveryOtp,
                                          Number(e.target.value)
                                        )
                                      }
                                      className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-900"
                                    >
                                      {getLiveTrackingStepsForService(
                                        ord.rawServiceId || ord.serviceId || activeService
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
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAdvanceOrder(ord.id, ord.flowStageIndex, ord.deliveryOtp)
                                    }
                                    className={`px-3 py-1.5 rounded-lg text-white font-extrabold cursor-pointer ${
                                      ord.flowStageIndex === 0
                                        ? 'bg-emerald-600 hover:bg-emerald-700'
                                        : ord.flowStageIndex + 1 >= rule.flowSteps.length - 1
                                          ? 'bg-emerald-600 hover:bg-emerald-700'
                                          : 'bg-blue-600 hover:bg-blue-700'
                                    }`}
                                  >
                                    {ord.flowStageIndex === 0
                                      ? `Accept Order → ${nextStepLabel}`
                                      : ord.flowStageIndex + 1 >= rule.flowSteps.length - 1
                                        ? isSpaServiceId(ord.rawServiceId || ord.serviceId || activeService)
                                          ? 'Complete Service'
                                          : 'Mark Delivered / Complete'
                                        : `Advance → ${nextStepLabel}`}
                                  </button>
                                  {ord.flowStageIndex === 0 &&
                                    (activeService === 'eats' ||
                                      activeService === 'mart' ||
                                      activeService === 'marketplace') && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          silencePartnerOrderRing(ord.id);
                                          stopPartnerOrderRingLoop();
                                          void declineAndReassignServiceOrder(
                                            ord.id,
                                            effectivePartnerId
                                          ).then((r) => {
                                            notify(
                                              r.reassigned
                                                ? `Order #${ord.id} rejected & forwarded.`
                                                : `Order #${ord.id} rejected.`
                                            );
                                          });
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer"
                                      >
                                        Reject
                                      </button>
                                    )}
                                  {ord.flowStageIndex === 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        silencePartnerOrderRing(ord.id);
                                        stopPartnerOrderRingLoop();
                                        void declineAndReassignServiceOrder(
                                          ord.id,
                                          effectivePartnerId
                                        ).then((r) => {
                                          notify(
                                            r.reassigned
                                              ? `Order #${ord.id} passed to next partner.`
                                              : `Order #${ord.id} passed.`
                                          );
                                        });
                                      }}
                                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-bold cursor-pointer"
                                    >
                                      Pass
                                    </button>
                                  )}
                                </div>
                              ) : null}

                              {cancellingOrderId !== ord.id && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancellingOrderId(ord.id);
                                    setCancelReasonText('');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold cursor-pointer"
                                >
                                  {at.cancelOrderBtn}
                                </button>
                              )}
                            </div>

                            {cancellingOrderId === ord.id && (
                              <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={cancelReasonText}
                                  onChange={(e) => setCancelReasonText(e.target.value)}
                                  placeholder="Optional reason (e.g., Item out of stock)"
                                  className="flex-1 min-w-[160px] bg-white border border-rose-200 rounded px-2.5 py-1 text-xs text-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleCancelOrder(ord.id)}
                                  className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                                >
                                  {at.confirmCancelBtn}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCancellingOrderId(null)}
                                  className="px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                                >
                                  {at.cancel}
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setInvoiceBill({
                                orderId: ord.id,
                                serviceId: ord.rawServiceId || activeService,
                                customerName: ord.customerName || 'Customer',
                                customerPhone: ord.customerPhone,
                                customerAddress: ord.customerAddress,
                                partnerName: ord.partnerName || effectivePartnerName,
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
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px] text-amber-400">
                              receipt_long
                            </span>
                            <span>Bill / Print Invoice</span>
                          </button>
                        </div>
                      </div>
                        );
                      })
                    )}
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {/* TAB 2: SERVICE-SPECIFIC CATALOG / VEHICLE / SLOTS */}
          {activeTab === 'catalog' && (
            <div className="space-y-4">
              {activeService === 'drive' || activeService === 'taxi' ? (
                <form
                  onSubmit={handleSaveDriveVehicle}
                  className="rounded-xl bg-slate-50 border border-slate-300 p-4 space-y-3 text-xs"
                >
                  <div className="font-extrabold text-sm text-black">
                    {activeService === 'taxi' ? 'Taxi Service' : 'Smart Drive'} — Vehicle Info &amp; Live Location Sharing
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        Vehicle Name
                      </label>
                      <input
                        type="text"
                        value={vehicleName}
                        onChange={(e) => setVehicleName(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        Model / Category
                      </label>
                      <input
                        type="text"
                        value={vehicleModel}
                        onChange={(e) => setVehicleModel(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        Number Plate
                      </label>
                      <input
                        type="text"
                        value={vehiclePlate}
                        onChange={(e) => setVehiclePlate(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono font-bold text-black"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg p-3">
                    <div>
                      <div className="font-bold text-black">
                        Live GPS: {liveLat.toFixed(5)}, {liveLng.toFixed(5)}
                      </div>
                      <label className="inline-flex items-center gap-1.5 mt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={shareLiveLocation}
                          onChange={(e) => setShareLiveLocation(e.target.checked)}
                        />
                        <span className="font-semibold text-slate-700">
                          Share live driver pin with Riders
                        </span>
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleCaptureGps}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                      >
                        Refresh Live GPS
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                      >
                        Save Vehicle &amp; GPS
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <>
                  {/* Add New Catalog / Menu / Service Form */}
                  <form
                    onSubmit={handleAddCatalogItem}
                    className="rounded-xl bg-slate-50 border border-slate-300 p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-sm text-black">
                        {activeService === 'eats'
                          ? 'Add Menu Dish'
                          : activeService === 'homeservices'
                            ? 'Add Home Service Rate'
                            : activeService === 'spa'
                              ? 'Add SPA Treatment'
                              : activeService === 'marketplace'
                                ? 'Add Marketplace Product (Up to 4 Photos)'
                                : 'Add Grocery / Mart Product'}
                      </span>
                      {activeService === 'marketplace' && (
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                          Online Payment Only · 3-Day Hold
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={itemName}
                        onChange={(e) => setItemName(e.target.value)}
                        placeholder="Service / Item Name *"
                        className="sm:col-span-2 bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                      />
                      <input
                        type="number"
                        min={1}
                        value={itemPrice}
                        onChange={(e) => setItemPrice(e.target.value)}
                        placeholder={`Price (${selectedCountry.currency}) *`}
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black tabular-nums"
                      />
                      <input
                        type="text"
                        value={itemServiceTime}
                        onChange={(e) => setItemServiceTime(e.target.value)}
                        placeholder="Time (e.g. 09:00 AM - 09:00 PM)"
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-black"
                      />
                      <input
                        type="date"
                        value={itemServiceDate}
                        onChange={(e) => setItemServiceDate(e.target.value)}
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-black"
                      />
                      <input
                        type="text"
                        value={itemLocation}
                        onChange={(e) => setItemLocation(e.target.value)}
                        placeholder="Locations (e.g. Dubai Marina, Citywide)"
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-black"
                      />
                      <input
                        type="text"
                        value={itemOffer}
                        onChange={(e) => setItemOffer(e.target.value)}
                        placeholder="Offer (e.g. Free Delivery / Special Offer)"
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-black"
                      />
                      {(activeService === 'mart' || activeService === 'marketplace') && (
                        <input
                          type="number"
                          min={0}
                          value={itemStock}
                          onChange={(e) => setItemStock(e.target.value)}
                          placeholder="Stock Qty"
                          className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                        />
                      )}
                      {activeService === 'eats' && (
                        <select
                          value={itemVegType}
                          onChange={(e) => setItemVegType(e.target.value as 'Veg' | 'Non-Veg')}
                          className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                        >
                          <option value="Non-Veg">Non-Veg</option>
                          <option value="Veg">Veg</option>
                        </select>
                      )}
                      {(activeService === 'homeservices' || activeService === 'spa') && (
                        <input
                          type="text"
                          value={itemDuration}
                          onChange={(e) => setItemDuration(e.target.value)}
                          placeholder="Duration (e.g. 60 mins)"
                          className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                        />
                      )}
                    </div>

                    <textarea
                      rows={2}
                      value={itemDetails}
                      onChange={(e) => setItemDetails(e.target.value)}
                      placeholder="Service Details Box — Write complete details, inclusions, and offer notes..."
                      className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-black"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      {(activeService === 'mart' ||
                        activeService === 'eats' ||
                        activeService === 'marketplace') && (
                        <input
                          type="number"
                          min={0}
                          max={90}
                          value={itemDiscount}
                          onChange={(e) => setItemDiscount(e.target.value)}
                          placeholder="Discount %"
                          className="w-28 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-black"
                        />
                      )}
                      {activeService === 'marketplace' && (
                        <input
                          type="text"
                          value={itemCategory}
                          onChange={(e) => setItemCategory(e.target.value)}
                          placeholder="Category (Electronics, Fashion...)"
                          className="w-44 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-black"
                        />
                      )}
                      <label className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 font-bold text-slate-800 cursor-pointer hover:bg-slate-100">
                        <span>
                          {`Upload Photos (${itemPhotos.length}/${activeService === 'marketplace' ? 4 : 3})`}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleUploadItemPhotos}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-lg bg-[#FF6B35] hover:bg-orange-600 text-white font-extrabold cursor-pointer touch-manipulation ml-auto"
                      >
                        {editingItemId ? 'Save Changes' : '+ Add Listing'}
                      </button>
                      {editingItemId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItemId(null);
                            setItemName('');
                            setItemPhotos([]);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold cursor-pointer touch-manipulation"
                        >
                          Cancel
                        </button>
                      )}
                    </div>

                    {itemPhotos.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {itemPhotos.map((p, idx) => (
                          <div key={idx} className="relative">
                            <img
                              src={p}
                              alt={`Upload ${idx + 1}`}
                              className="w-14 h-14 rounded-lg object-cover border border-slate-300"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setItemPhotos((prev) => prev.filter((_, i) => i !== idx))
                              }
                              title={`Remove photo ${idx + 1}`}
                              className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </form>

                  {/* Listing Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {catalogItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl bg-white border border-slate-200 p-3 flex items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex flex-col items-center gap-1 shrink-0">
                            <img
                              src={item.photos[0] || `/assets/services/svc_${financeServiceId}.jpg`}
                              alt={item.name}
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                            />
                            {item.photos.length > 1 && (
                              <div className="flex items-center gap-0.5">
                                {item.photos.slice(1, 4).map((extra, pIdx) => (
                                  <img
                                    key={pIdx}
                                    src={extra}
                                    alt={`${item.name} ${pIdx + 2}`}
                                    className="w-5 h-5 rounded object-cover border border-slate-200"
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-black truncate">
                              {item.name}
                              {item.offerText && (
                                <span className="ml-2 text-[11px] font-bold text-amber-700">
                                  · Offer: {item.offerText}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 tabular-nums">
                              <strong className="text-[#EA580C]">{formatPrice(item.price)}</strong>
                              {item.serviceTime && ` · Time: ${item.serviceTime}`}
                              {item.serviceDate && ` · Date: ${item.serviceDate}`}
                              {item.serviceLocation && ` · Locations: ${item.serviceLocation}`}
                              {item.stock !== undefined && ` · Stock: ${item.stock}`}
                              {item.discountPct ? ` · ${item.discountPct}% OFF` : ''}
                              {item.vegType && ` · ${item.vegType}`}
                              {item.durationLabel && ` · ${item.durationLabel}`}
                              {item.photos.length > 0 && ` · ${item.photos.length} photo(s)`}
                            </div>
                            {item.details && (
                              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                                {item.details}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEditCatalogItem(item)}
                            className="px-2 py-1 rounded bg-blue-50 text-blue-700 font-bold text-[10px] cursor-pointer touch-manipulation"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              togglePartnerCatalogAvailability(financeServiceId, item.id);
                              notify(`Updated availability for ${item.name}.`);
                            }}
                            className={`px-2 py-1 rounded text-[10px] font-extrabold cursor-pointer touch-manipulation ${
                              item.available
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {item.available ? 'Available' : 'Hidden'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deletePartnerCatalogItem(financeServiceId, item.id);
                              notify(`Deleted "${item.name}".`);
                            }}
                            className="px-2 py-1 rounded bg-rose-50 text-rose-700 font-bold text-[10px] cursor-pointer touch-manipulation"
                          >
                            Del
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* SPA Calendar Slot Manager */}
                  {activeService === 'spa' && (
                    <div className="rounded-xl bg-purple-50 border border-purple-300 p-3.5 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-purple-950 text-sm">
                          SPA Slot Manager Calendar (Available vs Booked)
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="date"
                            value={slotDate}
                            onChange={(e) => setSlotDate(e.target.value)}
                            className="bg-white border border-purple-300 rounded px-2 py-1 text-xs font-bold text-black"
                          />
                          <input
                            type="text"
                            value={slotTime}
                            onChange={(e) => setSlotTime(e.target.value)}
                            placeholder="05:00 PM"
                            className="w-24 bg-white border border-purple-300 rounded px-2 py-1 text-xs font-bold text-black"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              addOrToggleSpaSlot({ type: 'add', date: slotDate, time: slotTime });
                              notify(`Added SPA slot ${slotDate} ${slotTime}.`);
                            }}
                            className="px-2.5 py-1 rounded bg-purple-700 text-white font-bold cursor-pointer"
                          >
                            + Add Slot
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {portal.spaSlots.map((slot) => (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => addOrToggleSpaSlot({ type: 'toggle', slotId: slot.id })}
                            className={`rounded-lg p-2.5 border text-left cursor-pointer ${
                              slot.status === 'available'
                                ? 'bg-white border-emerald-400 text-emerald-950'
                                : 'bg-purple-100 border-purple-400 text-purple-950'
                            }`}
                          >
                            <div className="font-extrabold">
                              {slot.date} · {slot.time}
                            </div>
                            <div className="text-[10px] font-bold uppercase mt-0.5">
                              {slot.status === 'available'
                                ? 'Available (Click to Mark Booked)'
                                : `Booked${slot.customerName ? ` · ${slot.customerName}` : ''}`}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 3: PROFILE EDIT, PRICE/SERVICE MANAGEMENT & DOCUMENT RENEWAL */}
          {activeTab === 'profile' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-300 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-sm text-black">
                      Business Profile, Working Hours &amp; Working Days
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Update your shop/center details, working schedule, prices, or renew expired documents
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                    >
                      Edit Menu / Catalog Prices →
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Business / Shop / Center Name
                    </label>
                    <input
                      type="text"
                      value={profBusinessName}
                      onChange={(e) => setProfBusinessName(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Full Address
                    </label>
                    <input
                      type="text"
                      value={profFullAddress}
                      onChange={(e) => setProfFullAddress(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Open Time
                    </label>
                    <input
                      type="time"
                      value={profOpenTime}
                      onChange={(e) => setProfOpenTime(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Close Time
                    </label>
                    <input
                      type="time"
                      value={profCloseTime}
                      onChange={(e) => setProfCloseTime(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-600">
                    Working Days (Monday to Sunday)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {WORKING_DAYS_LIST.map((day) => {
                      const active = profWorkingDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() =>
                            setProfWorkingDays((prev) =>
                              prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                            active
                              ? 'bg-[#0F172A] border-[#0F172A] text-white'
                              : 'bg-white border-slate-300 text-slate-700'
                          }`}
                        >
                          {day.slice(0, 3)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Document Expiry & Renewal Controls */}
                <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-2.5">
                  <div className="font-extrabold text-slate-900">
                    Document Expiry Dates &amp; Renewal Upload
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        ID Expiry Date
                      </label>
                      <input
                        type="date"
                        value={profIdExpiry}
                        onChange={(e) => setProfIdExpiry(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-black"
                      />
                      <label className="mt-1 inline-block text-[11px] font-bold text-blue-700 hover:underline cursor-pointer">
                        {portalDocUploadState.idFront?.uploading
                          ? `Upload Ho Rahi Hai ${portalDocUploadState.idFront.percent}%`
                          : portalDocUploadState.idFront?.uploaded
                            ? 'ID Photo Ready ✓'
                            : profIdFrontUrl
                              ? 'Update ID Photo'
                              : 'Upload ID Front'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(ev) => {
                            const f = ev.target.files?.[0];
                            ev.target.value = '';
                            if (!f) return;
                            void handlePortalChunkedDocUpload(
                              'idFront',
                              'emirates_id_front',
                              f,
                              setProfIdFrontUrl
                            );
                          }}
                        />
                      </label>
                      {portalDocUploadState.idFront?.sizeNotice && (
                        <div className="text-[10px] font-bold text-emerald-700 mt-0.5">
                          {portalDocUploadState.idFront.sizeNotice}
                        </div>
                      )}
                      {portalDocUploadState.idFront?.error && (
                        <div className="text-[10px] font-bold text-amber-700 mt-0.5">
                          {portalDocUploadState.idFront.error}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Trade License Expiry
                      </label>
                      <input
                        type="date"
                        value={profTradeExpiry}
                        onChange={(e) => setProfTradeExpiry(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-black"
                      />
                      <label className="mt-1 inline-block text-[11px] font-bold text-blue-700 hover:underline cursor-pointer">
                        {portalDocUploadState.tradeLicense?.uploading
                          ? `Upload Ho Rahi Hai ${portalDocUploadState.tradeLicense.percent}%`
                          : portalDocUploadState.tradeLicense?.uploaded
                            ? 'Trade License Photo Ready ✓'
                            : profTradePhotoUrl
                              ? 'Update Trade License'
                              : 'Upload Trade License'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(ev) => {
                            const f = ev.target.files?.[0];
                            ev.target.value = '';
                            if (!f) return;
                            void handlePortalChunkedDocUpload(
                              'tradeLicense',
                              'trade_license',
                              f,
                              setProfTradePhotoUrl
                            );
                          }}
                        />
                      </label>
                      {portalDocUploadState.tradeLicense?.sizeNotice && (
                        <div className="text-[10px] font-bold text-emerald-700 mt-0.5">
                          {portalDocUploadState.tradeLicense.sizeNotice}
                        </div>
                      )}
                      {portalDocUploadState.tradeLicense?.error && (
                        <div className="text-[10px] font-bold text-amber-700 mt-0.5">
                          {portalDocUploadState.tradeLicense.error}
                        </div>
                      )}
                    </div>
                    {(activeService === 'drive' || activeService === 'taxi') && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Driving License Expiry
                        </label>
                        <input
                          type="date"
                          value={profDlExpiry}
                          onChange={(e) => setProfDlExpiry(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-black"
                        />
                        <label className="mt-1 inline-block text-[11px] font-bold text-blue-700 hover:underline cursor-pointer">
                          {portalDocUploadState.dlFront?.uploading
                            ? `Upload Ho Rahi Hai ${portalDocUploadState.dlFront.percent}%`
                            : portalDocUploadState.dlFront?.uploaded
                              ? 'Driving License Photo Ready ✓'
                              : profDlFrontUrl
                                ? 'Update Driving License'
                                : 'Upload Driving License'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(ev) => {
                              const f = ev.target.files?.[0];
                              ev.target.value = '';
                              if (!f) return;
                              void handlePortalChunkedDocUpload(
                                'dlFront',
                                'driving_license_front',
                                f,
                                setProfDlFrontUrl
                              );
                            }}
                          />
                        </label>
                        {portalDocUploadState.dlFront?.sizeNotice && (
                          <div className="text-[10px] font-bold text-emerald-700 mt-0.5">
                            {portalDocUploadState.dlFront.sizeNotice}
                          </div>
                        )}
                        {portalDocUploadState.dlFront?.error && (
                          <div className="text-[10px] font-bold text-amber-700 mt-0.5">
                            {portalDocUploadState.dlFront.error}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Taxi Optional Mulkiya Upload Later */}
                  {activeService === 'taxi' && (
                    <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-amber-950">
                          Taxi Mulkiya (Car Registration — Add / Update Anytime):
                        </span>
                        <div className="flex flex-wrap gap-2">
                          <label className="px-2.5 py-1 rounded bg-white border border-amber-400 font-bold text-amber-950 cursor-pointer">
                            {portalDocUploadState.mulkiyaFront?.uploading
                              ? `Upload Ho Rahi Hai ${portalDocUploadState.mulkiyaFront.percent}%`
                              : portalDocUploadState.mulkiyaFront?.uploaded || profTaxiMulkiyaFrontUrl
                                ? 'Mulkiya Front Photo Ready ✓'
                                : 'Upload Mulkiya Front'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(ev) => {
                                const f = ev.target.files?.[0];
                                ev.target.value = '';
                                if (!f) return;
                                void handlePortalChunkedDocUpload(
                                  'mulkiyaFront',
                                  'vehicle_registration_front',
                                  f,
                                  setProfTaxiMulkiyaFrontUrl
                                );
                              }}
                            />
                          </label>
                          <label className="px-2.5 py-1 rounded bg-white border border-amber-400 font-bold text-amber-950 cursor-pointer">
                            {portalDocUploadState.mulkiyaBack?.uploading
                              ? `Upload Ho Rahi Hai ${portalDocUploadState.mulkiyaBack.percent}%`
                              : portalDocUploadState.mulkiyaBack?.uploaded || profTaxiMulkiyaBackUrl
                                ? 'Mulkiya Back Photo Ready ✓'
                                : 'Upload Mulkiya Back'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(ev) => {
                                const f = ev.target.files?.[0];
                                ev.target.value = '';
                                if (!f) return;
                                void handlePortalChunkedDocUpload(
                                  'mulkiyaBack',
                                  'vehicle_registration_back',
                                  f,
                                  setProfTaxiMulkiyaBackUrl
                                );
                              }}
                            />
                          </label>
                        </div>
                      </div>
                      {(portalDocUploadState.mulkiyaFront?.sizeNotice ||
                        portalDocUploadState.mulkiyaBack?.sizeNotice) && (
                        <div className="text-[10px] font-bold text-emerald-800">
                          {portalDocUploadState.mulkiyaFront?.sizeNotice ||
                            portalDocUploadState.mulkiyaBack?.sizeNotice}
                        </div>
                      )}
                      {(portalDocUploadState.mulkiyaFront?.error ||
                        portalDocUploadState.mulkiyaBack?.error) && (
                        <div className="text-[10px] font-bold text-amber-800">
                          {portalDocUploadState.mulkiyaFront?.error ||
                            portalDocUploadState.mulkiyaBack?.error}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Eats & Mart Optional Delivery Documents (Self-Delivery) */}
                  {(activeService === 'eats' || activeService === 'mart') && (
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                      <div>
                        <div className="font-extrabold text-slate-900">
                          Delivery Documents (Optional - If Self-Delivery)
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Upload Rider / Driving License and Bike Papers / Registration later if you deliver orders yourself.
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-1.5">
                          <div className="font-bold text-slate-900">Rider / Driving License</div>
                          {profDeliveryRiderLicenseUrl && (
                            <img
                              src={profDeliveryRiderLicenseUrl}
                              alt="Rider / Driving License"
                              className="w-full h-24 object-cover rounded border border-slate-200"
                            />
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer">
                              {portalDocUploadState.deliveryRiderLicense?.uploading
                                ? `Uploading ${portalDocUploadState.deliveryRiderLicense.percent}%`
                                : profDeliveryRiderLicenseUrl
                                  ? 'Replace File'
                                  : 'Upload License'}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(ev) => {
                                  const f = ev.target.files?.[0];
                                  ev.target.value = '';
                                  if (!f) return;
                                  void handlePortalChunkedDocUpload(
                                    'deliveryRiderLicense',
                                    'driving_license_front',
                                    f,
                                    setProfDeliveryRiderLicenseUrl
                                  );
                                }}
                              />
                            </label>
                            {profDeliveryRiderLicenseUrl && (
                              <button
                                type="button"
                                onClick={() => setProfDeliveryRiderLicenseUrl('')}
                                className="px-2 py-1 rounded border border-rose-300 text-rose-600 font-bold cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-1.5">
                          <div className="font-bold text-slate-900">Bike Papers / Registration</div>
                          {profDeliveryBikePapersUrl && (
                            <img
                              src={profDeliveryBikePapersUrl}
                              alt="Bike Papers / Registration"
                              className="w-full h-24 object-cover rounded border border-slate-200"
                            />
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer">
                              {portalDocUploadState.deliveryBikePapers?.uploading
                                ? `Uploading ${portalDocUploadState.deliveryBikePapers.percent}%`
                                : profDeliveryBikePapersUrl
                                  ? 'Replace File'
                                  : 'Upload Bike Papers'}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(ev) => {
                                  const f = ev.target.files?.[0];
                                  ev.target.value = '';
                                  if (!f) return;
                                  void handlePortalChunkedDocUpload(
                                    'deliveryBikePapers',
                                    'bike_papers',
                                    f,
                                    setProfDeliveryBikePapersUrl
                                  );
                                }}
                              />
                            </label>
                            {profDeliveryBikePapersUrl && (
                              <button
                                type="button"
                                onClick={() => setProfDeliveryBikePapersUrl('')}
                                className="px-2 py-1 rounded border border-rose-300 text-rose-600 font-bold cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Eats & Mart Food Safety Documents */}
                  {(activeService === 'eats' || activeService === 'mart') && (
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                      <div>
                        <div className="font-extrabold text-slate-900">Food Safety Documents</div>
                        <div className="text-[11px] font-bold text-amber-800">
                          Note: Food Safety Certificate Photo is Mandatory in UAE
                        </div>
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-1.5">
                        <div className="font-bold text-slate-900">Food Safety Certificate Photo</div>
                        {profFoodSafetyCertUrl && (
                          <img
                            src={profFoodSafetyCertUrl}
                            alt="Food Safety Certificate Photo"
                            className="w-full h-24 object-cover rounded border border-slate-200"
                          />
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer">
                            {portalDocUploadState.foodSafetyCert?.uploading
                              ? `Uploading ${portalDocUploadState.foodSafetyCert.percent}%`
                              : profFoodSafetyCertUrl
                                ? 'Replace File'
                                : 'Upload Certificate'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(ev) => {
                                const f = ev.target.files?.[0];
                                ev.target.value = '';
                                if (!f) return;
                                void handlePortalChunkedDocUpload(
                                  'foodSafetyCert',
                                  'food_safety_certificate',
                                  f,
                                  setProfFoodSafetyCertUrl
                                );
                              }}
                            />
                          </label>
                          {profFoodSafetyCertUrl && (
                            <button
                              type="button"
                              onClick={() => setProfFoodSafetyCertUrl('')}
                              className="px-2 py-1 rounded border border-rose-300 text-rose-600 font-bold cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* SPA Service Price List & Staff Add Later Controls */}
                {activeService === 'spa' && matchedAccount?.registrationProfile?.spaDetails && (
                  <div className="rounded-lg bg-purple-50 border border-purple-200 p-3 space-y-2.5">
                    <div className="font-extrabold text-purple-950">
                      SPA Service Price List &amp; Staff (Add / Update Anytime)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={profSpaServiceName}
                        onChange={(e) => setProfSpaServiceName(e.target.value)}
                        placeholder="Spa Service Name (e.g. Deep Tissue 60m)"
                        className="flex-1 min-w-[160px] bg-white border border-purple-300 rounded-lg px-2.5 py-1.5 text-black"
                      />
                      <input
                        type="number"
                        min={1}
                        value={profSpaServicePrice}
                        onChange={(e) => setProfSpaServicePrice(e.target.value)}
                        placeholder="Price"
                        className="w-24 bg-white border border-purple-300 rounded-lg px-2.5 py-1.5 text-black"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const pNum = Number(profSpaServicePrice);
                          if (!profSpaServiceName.trim() || !Number.isFinite(pNum) || pNum <= 0) {
                            notify('Enter valid Spa service name & price.');
                            return;
                          }
                          const existing =
                            matchedAccount.registrationProfile?.spaDetails?.servicePriceList || [];
                          updatePartnerProfileAndDocs(matchedAccount.id, {
                            spaDetails: {
                              ...matchedAccount.registrationProfile!.spaDetails!,
                              servicePriceList: [
                                ...existing,
                                {
                                  id: `spa-svc-${Date.now()}`,
                                  name: profSpaServiceName.trim(),
                                  price: pNum,
                                },
                              ],
                            },
                          });
                          addPartnerCatalogItem({
                            serviceId: 'spa',
                            name: profSpaServiceName.trim(),
                            price: pNum,
                            durationLabel: '60 mins',
                            category: 'Spa Treatment',
                            photos: ['/assets/services/svc_spa.jpg'],
                            available: true,
                          });
                          setProfSpaServiceName('');
                          setProfSpaServicePrice('');
                          setAccountTick((t) => t + 1);
                          notify('Added Spa Service & Price!');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-purple-700 text-white font-bold cursor-pointer"
                      >
                        + Add Service
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <input
                        type="text"
                        value={profSpaStaffName}
                        onChange={(e) => setProfSpaStaffName(e.target.value)}
                        placeholder="Staff Name"
                        className="flex-1 min-w-[130px] bg-white border border-purple-300 rounded-lg px-2.5 py-1.5 text-black"
                      />
                      <input
                        type="text"
                        value={profSpaStaffSvc}
                        onChange={(e) => setProfSpaStaffSvc(e.target.value)}
                        placeholder="Specialty"
                        className="w-32 bg-white border border-purple-300 rounded-lg px-2.5 py-1.5 text-black"
                      />
                      <label className="px-2.5 py-1.5 rounded-lg bg-white border border-purple-300 font-bold text-purple-900 cursor-pointer">
                        {portalDocUploadState.spaStaff?.uploading
                          ? `Upload Ho Rahi Hai ${portalDocUploadState.spaStaff.percent}%`
                          : portalDocUploadState.spaStaff?.uploaded || profSpaStaffPhoto
                            ? 'Photo Ready ✓'
                            : 'Staff Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(ev) => {
                            const f = ev.target.files?.[0];
                            ev.target.value = '';
                            if (!f) return;
                            void handlePortalChunkedDocUpload(
                              'spaStaff',
                              'staff_id_card',
                              f,
                              setProfSpaStaffPhoto
                            );
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          if (!profSpaStaffName.trim()) {
                            notify('Enter staff member name.');
                            return;
                          }
                          const existing =
                            matchedAccount.registrationProfile?.spaDetails?.staffList || [];
                          updatePartnerProfileAndDocs(matchedAccount.id, {
                            spaDetails: {
                              ...matchedAccount.registrationProfile!.spaDetails!,
                              staffList: [
                                ...existing,
                                {
                                  id: `st-${Date.now()}`,
                                  name: profSpaStaffName.trim(),
                                  service: profSpaStaffSvc.trim() || 'Specialist',
                                  timing: `${profOpenTime} - ${profCloseTime}`,
                                  photo: {
                                    url: profSpaStaffPhoto || '/assets/services/svc_spa.jpg',
                                    filePath: 'spa-staff-added',
                                  },
                                },
                              ],
                            },
                          });
                          setProfSpaStaffName('');
                          setProfSpaStaffSvc('');
                          setProfSpaStaffPhoto('');
                          setAccountTick((t) => t + 1);
                          notify('Added Spa Staff Member!');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-purple-900 text-white font-bold cursor-pointer"
                      >
                        + Add Staff
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (!matchedAccount) {
                        notify('Profile schedule settings saved locally.');
                        return;
                      }
                      const rp = matchedAccount.registrationProfile;
                      const updatedAcc = updatePartnerProfileAndDocs(
                        matchedAccount.id,
                        {
                          businessName: profBusinessName.trim() || matchedAccount.name,
                          fullAddress: profFullAddress.trim(),
                          workingHours: { openTime: profOpenTime, closeTime: profCloseTime },
                          workingDays: profWorkingDays,
                          idExpiryDate: profIdExpiry || rp?.idExpiryDate,
                          tradeLicenseExpiryDate: profTradeExpiry || rp?.tradeLicenseExpiryDate,
                          ...(profIdFrontUrl
                            ? {
                                idFrontPhoto: {
                                  url: profIdFrontUrl,
                                  filePath: 'renewed-id-front',
                                  ...(docQualityBySlot.idFront || {}),
                                } as UploadedMediaAsset,
                              }
                            : {}),
                          ...(profTradePhotoUrl
                            ? {
                                tradeLicensePhoto: {
                                  url: profTradePhotoUrl,
                                  filePath: 'renewed-trade-license',
                                  ...(docQualityBySlot.trade || {}),
                                } as UploadedMediaAsset,
                              }
                            : {}),
                          ...(rp?.driveDetails
                            ? {
                                driveDetails: {
                                  ...rp.driveDetails,
                                  drivingLicenseExpiryDate:
                                    profDlExpiry || rp.driveDetails.drivingLicenseExpiryDate,
                                  ...(profDlFrontUrl
                                    ? {
                                        drivingLicenseFrontPhoto: {
                                          url: profDlFrontUrl,
                                          filePath: 'renewed-dl-front',
                                          ...(docQualityBySlot.dlFront || {}),
                                        } as UploadedMediaAsset,
                                      }
                                    : {}),
                                },
                              }
                            : {}),
                          ...(rp?.taxiDetails
                            ? {
                                taxiDetails: {
                                  ...rp.taxiDetails,
                                  drivingLicenseExpiryDate:
                                    profDlExpiry || rp.taxiDetails.drivingLicenseExpiryDate,
                                  ...(profDlFrontUrl
                                    ? {
                                        drivingLicenseFrontPhoto: {
                                          url: profDlFrontUrl,
                                          filePath: 'renewed-dl-front',
                                          ...(docQualityBySlot.dlFront || {}),
                                        } as UploadedMediaAsset,
                                      }
                                    : {}),
                                  ...(profTaxiMulkiyaFrontUrl
                                    ? {
                                        mulkiyaAddedLater: false,
                                        mulkiyaFrontPhoto: {
                                          url: profTaxiMulkiyaFrontUrl,
                                          filePath: 'taxi-mulkiya-front',
                                          ...(docQualityBySlot.mulkiyaFront || {}),
                                        } as UploadedMediaAsset,
                                      }
                                    : {}),
                                  ...(profTaxiMulkiyaBackUrl
                                    ? {
                                        mulkiyaAddedLater: false,
                                        mulkiyaBackPhoto: {
                                          url: profTaxiMulkiyaBackUrl,
                                          filePath: 'taxi-mulkiya-back',
                                          ...(docQualityBySlot.mulkiyaBack || {}),
                                        } as UploadedMediaAsset,
                                      }
                                    : {}),
                                },
                              }
                            : {}),
                          ...(activeService === 'eats' && rp?.eatsDetails
                            ? {
                                eatsDetails: {
                                  ...rp.eatsDetails,
                                  riderLicensePhoto: profDeliveryRiderLicenseUrl
                                    ? ({
                                        url: profDeliveryRiderLicenseUrl,
                                        filePath: 'driving_license_front',
                                        ...(docQualityBySlot.riderLicense || {}),
                                      } as UploadedMediaAsset)
                                    : { url: '', filePath: '' },
                                  bikePapersPhoto: profDeliveryBikePapersUrl
                                    ? ({
                                        url: profDeliveryBikePapersUrl,
                                        filePath: 'bike_papers',
                                        ...(docQualityBySlot.bikePapers || {}),
                                      } as UploadedMediaAsset)
                                    : { url: '', filePath: '' },
                                  foodSafetyHasCertificate: Boolean(profFoodSafetyCertUrl),
                                  foodLicensePhoto: profFoodSafetyCertUrl
                                    ? ({
                                        url: profFoodSafetyCertUrl,
                                        filePath: 'food_safety_certificate',
                                        ...(docQualityBySlot.foodSafety || {}),
                                      } as UploadedMediaAsset)
                                    : { url: '', filePath: '' },
                                },
                              }
                            : {}),
                          ...(activeService === 'mart' && rp?.martDetails
                            ? {
                                martDetails: {
                                  ...rp.martDetails,
                                  riderLicensePhoto: profDeliveryRiderLicenseUrl
                                    ? ({
                                        url: profDeliveryRiderLicenseUrl,
                                        filePath: 'driving_license_front',
                                        ...(docQualityBySlot.riderLicense || {}),
                                      } as UploadedMediaAsset)
                                    : { url: '', filePath: '' },
                                  bikePapersPhoto: profDeliveryBikePapersUrl
                                    ? ({
                                        url: profDeliveryBikePapersUrl,
                                        filePath: 'bike_papers',
                                        ...(docQualityBySlot.bikePapers || {}),
                                      } as UploadedMediaAsset)
                                    : { url: '', filePath: '' },
                                  foodSafetyHasCertificate: Boolean(profFoodSafetyCertUrl),
                                  foodLicensePhoto: profFoodSafetyCertUrl
                                    ? ({
                                        url: profFoodSafetyCertUrl,
                                        filePath: 'food_safety_certificate',
                                        ...(docQualityBySlot.foodSafety || {}),
                                      } as UploadedMediaAsset)
                                    : { url: '', filePath: '' },
                                },
                              }
                            : {}),
                        },
                        {
                          name: profBusinessName.trim() || matchedAccount.name,
                          resubmitPending: matchedAccount.approvalStatus === 'rejected',
                        }
                      );
                      if (updatedAcc?.registrationProfile) {
                        void syncAllPartnerDocumentsToFirebaseAndServer({
                          partnerId: updatedAcc.id,
                          serviceId: updatedAcc.serviceId,
                          registrationProfile: updatedAcc.registrationProfile,
                          photoUrl: updatedAcc.photoUrl,
                        }).then(async ({ updatedProfile }) => {
                          await syncPartnerAccountToServer({
                            id: updatedAcc.id,
                            serviceId: updatedAcc.serviceId,
                            name: updatedAcc.name,
                            phone: updatedAcc.mobile,
                            email: updatedAcc.email,
                            photoUrl: updatedAcc.photoUrl,
                            countryCode: updatedAcc.countryCode,
                            vehicleDetails: updatedAcc.vehicleDetails,
                            registrationProfile: updatedProfile,
                            approvalStatus: updatedAcc.approvalStatus,
                          });
                          if (autoVerifyDocsEnabled) {
                            const autoRes = await runAutoVerifyDocumentsOnServer({
                              role: 'partner',
                              userId: updatedAcc.id,
                              serviceId: updatedAcc.serviceId,
                              name: updatedAcc.name,
                              mobile: updatedAcc.mobile,
                              countryCode: updatedAcc.countryCode,
                              documents: buildPartnerAutoVerifyDocs({
                                ...updatedAcc,
                                registrationProfile: updatedProfile,
                              }),
                              registrationProfile: updatedProfile,
                            });
                            setAccountTick((t) => t + 1);
                            if (autoRes.decision === 'auto_verified') {
                              notify('Documents Auto Verified — Account Approved!');
                            } else if (autoRes.decision === 'rejected' && autoRes.rejectReason) {
                              notify(`Rejected: ${autoRes.rejectReason}`);
                            }
                          }
                        });
                      }
                      setAccountTick((t) => t + 1);
                      notify(
                        autoVerifyDocsEnabled
                          ? 'Documents saved — running Automatic Verification...'
                          : 'Profile, schedule & document renewals saved to Firebase!'
                      );
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                  >
                    Save Profile &amp; Documents
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: NOTIFICATIONS (SMS + EMAIL ACTIVE, ADMIN REQUESTS, EXPIRY ALERTS) */}
          {activeTab === 'notifications' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div>
                  <div className="font-extrabold text-sm text-black">
                    Partner Notifications ({partnerNotifications.length})
                  </div>
                  <div className="text-[11px] text-slate-600">
                    SMS, Email, Approval alerts, and Admin Document requests
                  </div>
                </div>
                {unreadNotifCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      markPartnerNotificationsRead(effectivePartnerId);
                      setAccountTick((t) => t + 1);
                      notify('All notifications marked read.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F172A] text-white font-bold cursor-pointer"
                  >
                    Mark All Read
                  </button>
                )}
              </div>

              {partnerNotifications.length === 0 && serverNotifs.length === 0 ? (
                <div className="rounded-xl bg-white border border-slate-200 p-6 text-center text-slate-500">
                  No notifications yet. Approval SMS/Email ("Your Account Is Active") and Admin messages appear here.
                </div>
              ) : (
                <div className="space-y-2">
                  {serverNotifs.map((sn) => (
                    <div
                      key={sn.id}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
                            {sn.type || 'AUTO VERIFY'}
                          </span>
                          <span className="font-bold text-slate-950">{sn.title}</span>
                        </div>
                        <span className="text-[10px] text-slate-500">
                          {new Date(sn.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-700">{sn.message}</p>
                    </div>
                  ))}
                  {partnerNotifications.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-xl border p-3 space-y-1 ${
                        n.read ? 'bg-white border-slate-200' : 'bg-blue-50 border-blue-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                              n.channel === 'sms'
                                ? 'bg-emerald-100 text-emerald-800'
                                : n.channel === 'email'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {n.channel}
                          </span>
                          <span className="font-bold text-slate-950">{n.title}</span>
                        </div>
                        <span className="text-[10px] text-slate-500">
                          {n.createdAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                      <p className="text-slate-700">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: WALLET & ALL 4 MANDATORY PAYMENT METHODS */}
          {activeTab === 'wallet' && (
            <div className="space-y-4">
              <PartnerIdAccountCard
                account={portalIdAccountInfo}
                walletBalanceLabel={
                  balanceVisibility.showPartnerBalance
                    ? formatPrice(summary.yourEarning)
                    : undefined
                }
                pendingDueLabel={
                  balanceVisibility.showCompanyBalance
                    ? formatPrice(summary.companySharePending)
                    : undefined
                }
                approvalStatusLabel={matchedAccount?.approvalStatus || 'active'}
                onNotify={notify}
              />
              {/* Wallet Top: Total Balance / Company Share Pending / Your Earning */}
              {(balanceVisibility.showPartnerBalance || balanceVisibility.showCompanyBalance) && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {balanceVisibility.showPartnerBalance && (
                    <div className="rounded-xl border p-4 bg-slate-900 border-slate-700 text-white">
                      <div className="text-[11px] font-bold text-slate-300">Total Balance:</div>
                      <div className="text-lg sm:text-xl font-black text-white tabular-nums mt-0.5">
                        {formatPrice(summary.totalBalance)}
                      </div>
                    </div>
                  )}
                  {balanceVisibility.showCompanyBalance && (
                    <div
                      className={`rounded-xl border p-4 ${
                        summary.companySharePending > 0
                          ? 'bg-rose-50 border-rose-300'
                          : 'bg-slate-50 border-slate-300'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-slate-800">Company Share Pending:</div>
                      <div
                        className={`text-lg sm:text-xl font-black tabular-nums mt-0.5 ${
                          summary.companySharePending > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatPrice(summary.companySharePending)}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                        {summary.companySharePending > 0
                          ? 'Auto-cut from future Card, Online & Wallet payouts'
                          : summary.totalAutoDeducted > 0
                            ? `Auto-Cut Adjusted: ${formatPrice(summary.totalAutoDeducted)}`
                            : 'Clear · Commission deducted after receipt'}
                      </div>
                    </div>
                  )}
                  {balanceVisibility.showPartnerBalance && (
                    <div className="rounded-xl border p-4 bg-emerald-50 border-emerald-400">
                      <div className="text-[11px] font-bold text-emerald-900">Your Earning:</div>
                      <div className="text-lg sm:text-xl font-black text-emerald-800 tabular-nums mt-0.5">
                        {formatPrice(summary.yourEarning)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 3-Line Wallet Order Ledger */}
              {(() => {
                const settledOrders = serviceOrders.filter((o) => isOrderPaymentReceived(o));
                return (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm text-black">
                        Wallet Order Ledger ({settledOrders.length})
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700">
                        Received first → Commission deducted after receipt
                      </span>
                    </div>
                    {settledOrders.length === 0 ? (
                      <div className="text-slate-500 py-2">
                        No completed payments yet. Complete an order to view Total Received, Company Commission, and Your Net Earning.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {settledOrders.map((ord) => {
                          const commAmt = Math.round((ord.eatsCommissionAmount || 0) * 100) / 100;
                          const netAmt = Math.max(0, Math.round((ord.amount - commAmt) * 100) / 100);
                          return (
                            <div
                              key={`p-ledger-${ord.id}`}
                              className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-1 tabular-nums"
                            >
                              <div className="flex items-center justify-between font-bold text-slate-900">
                                <span>
                                  #{ord.id} · {ord.customerName} ({ord.paymentMethod})
                                </span>
                                <span className="text-[10px] text-slate-500">{ord.createdAt}</span>
                              </div>
                              <div className="flex items-center justify-between font-bold text-emerald-700">
                                <span>Total Received:</span>
                                <span>+ {formatPrice(ord.amount)}</span>
                              </div>
                              <div className="flex items-center justify-between font-bold text-rose-600">
                                <span>Company Commission:</span>
                                <span>- {formatPrice(commAmt)}</span>
                              </div>
                              <div className="flex items-center justify-between font-extrabold text-slate-950 border-t border-slate-200 pt-1">
                                <span>Your Net Earning:</span>
                                <span>{formatPrice(netAmt)}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Wallet Transfer to Bank or Mobile / Apple Pay */}
              <form
                onSubmit={handleWalletWithdraw}
                className="rounded-xl bg-white border-2 border-emerald-400 p-3.5 space-y-2.5 text-xs"
              >
                <div className="font-extrabold text-sm text-black">
                  Wallet Transfer — Bank me Withdraw ya Mobile / Apple Pay Transfer
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <select
                    value={withdrawMethodChoice}
                    onChange={(e) =>
                      setWithdrawMethodChoice(e.target.value as 'bank' | 'mobile' | 'apple_pay')
                    }
                    className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                  >
                    <option value="bank">1. Bank Account Withdraw</option>
                    <option value="mobile">2. Mobile Payment ({countryPay.countryName})</option>
                    <option value="apple_pay">3. Apple Pay Payout</option>
                  </select>
                  <select
                    value={withdrawProvider}
                    onChange={(e) => setWithdrawProvider(e.target.value)}
                    className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                  >
                    {withdrawMethodChoice === 'bank' ? (
                      countryPay.banks.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))
                    ) : withdrawMethodChoice === 'mobile' ? (
                      countryPay.mobileAccounts.map((m) => (
                        <option key={m.name} value={m.name}>
                          {m.name}
                        </option>
                      ))
                    ) : (
                      <option value="Apple Pay">Apple Pay</option>
                    )}
                  </select>
                  <input
                    type="text"
                    value={withdrawRef}
                    onChange={(e) => setWithdrawRef(e.target.value)}
                    placeholder="IBAN / Mobile / Apple ID"
                    className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-black"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      className="w-24 bg-slate-50 border border-slate-300 rounded-lg px-2 py-2 font-black text-black"
                    />
                    <button
                      type="submit"
                      className="flex-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                    >
                      Transfer
                    </button>
                  </div>
                </div>
              </form>

              {/* 4 Mandatory Payment Methods + Default Setting */}
              <form
                onSubmit={handleSavePaymentMethods}
                className="rounded-xl bg-slate-50 border border-slate-300 p-3.5 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-sm text-black">
                    4 Partner Payment Methods &amp; Default Payout Setting
                  </span>
                  <span className="text-[11px] font-bold text-blue-700">
                    {countryPay.flag} {countryPay.countryName} ({countryPay.currencyCode})
                  </span>
                </div>

                {/* Default Selector */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'bank', label: '1. Bank Account' },
                      { id: 'mobile', label: '2. Mobile Payment' },
                      { id: 'apple_pay', label: '3. Apple Pay' },
                      { id: 'wallet', label: '4. App Wallet' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDefaultPayoutMethod(opt.id)}
                      className={`py-2 px-2.5 rounded-lg border font-extrabold cursor-pointer ${
                        defaultPayoutMethod === opt.id
                          ? 'bg-emerald-600 border-emerald-700 text-white'
                          : 'bg-white border-slate-300 text-slate-800'
                      }`}
                    >
                      {opt.label}
                      {defaultPayoutMethod === opt.id ? ' ✓ Default' : ''}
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
                          setSwiftCode('');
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
                      compact
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={mobilePayApp}
                        onChange={(e) => setMobilePayApp(e.target.value)}
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                      >
                        {countryPay.mobileAccounts.map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={mobilePayNumber}
                        onChange={(e) => setMobilePayNumber(e.target.value)}
                        placeholder="Mobile Payment Number"
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-black"
                      />
                      <input
                        type="text"
                        value={applePayAccount}
                        onChange={(e) => setApplePayAccount(e.target.value)}
                        placeholder="Apple Pay Account (Apple ID / Phone)"
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!isPortalBankValid}
                      className="px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed text-white font-extrabold cursor-pointer"
                    >
                      Save Payment Methods
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                    >
                      {countryPay.banks.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={accountHolderName}
                      onChange={(e) => setAccountHolderName(e.target.value)}
                      placeholder="Account Holder Name"
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                    />
                    <input
                      type="text"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder="Account Number"
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-black"
                    />
                    <input
                      type="text"
                      value={iban}
                      onChange={(e) => setIban(e.target.value)}
                      placeholder="IBAN Number"
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-black"
                    />
                    <input
                      type="text"
                      value={swiftCode}
                      onChange={(e) => setSwiftCode(e.target.value)}
                      placeholder="SWIFT Code (e.g. EBILAEAD)"
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-black"
                    />
                    <select
                      value={mobilePayApp}
                      onChange={(e) => setMobilePayApp(e.target.value)}
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                    >
                      {countryPay.mobileAccounts.map((m) => (
                        <option key={m.name} value={m.name}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={mobilePayNumber}
                      onChange={(e) => setMobilePayNumber(e.target.value)}
                      placeholder="Mobile Payment Number"
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-black"
                    />
                    <input
                      type="text"
                      value={applePayAccount}
                      onChange={(e) => setApplePayAccount(e.target.value)}
                      placeholder="Apple Pay Account (Apple ID / Phone)"
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold cursor-pointer"
                    >
                      Save Payment Methods
                    </button>
                  </div>
                )}
              </form>

              {/* Wallet History */}
              {withdrawals.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold text-black">Wallet Withdrawal History</div>
                  {withdrawals.map((w) => (
                    <div
                      key={w.id}
                      className="rounded-lg bg-white border border-slate-200 px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span>
                        #{w.id} → <strong>{w.providerName}</strong> ({w.accountDetail}) · {w.createdAt}
                      </span>
                      <span className="font-black">
                        {formatPrice(w.amount)} ·{' '}
                        <span
                          className={
                            w.status === 'Paid to Bank' ? 'text-emerald-700' : 'text-amber-700'
                          }
                        >
                          {w.status}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Country-Specific + Global Active Company Settlement & Payout Accounts — Bottom (Last) of Wallet */}
              <div className="rounded-xl bg-blue-50 border border-blue-300 p-3 text-xs space-y-1.5">
                <div className="font-extrabold text-blue-900">
                  {countryPay.flag} {countryPay.countryName} Company Account
                  {countryCompanyAccounts.some(isGlobalBankAccount)
                    ? ' + 🌍 GLOBAL ACCOUNT - All 195 Countries'
                    : ''}
                </div>
                {countryCompanyAccounts.length === 0 ? (
                  <div className="text-amber-800 font-bold">
                    No Company Bank Accounts are currently visible for {countryPay.countryName} (turned OFF in Admin).
                  </div>
                ) : (
                  countryCompanyAccounts.map((acc) => {
                    const isGlbMobile = isGlobalMobileAccount(acc);
                    const isGlb = isGlobalBankAccount(acc);
                    return (
                      <div
                        key={acc.id}
                        className={`font-semibold rounded-lg px-2 py-1 ${
                          isGlbMobile
                            ? 'bg-teal-100/80 border border-teal-300 text-teal-950'
                            : isGlb
                              ? 'bg-indigo-100/80 border border-indigo-300 text-indigo-950'
                              : 'text-slate-800'
                        }`}
                      >
                        {isGlbMobile ? (
                          <>
                            <strong className="text-teal-900">
                              📱 GLOBAL MOBILE PAYMENT - All 195 Countries:
                            </strong>{' '}
                            Bank / Mobile Name: {acc.mobileName || acc.mobilePayProvider || acc.bankName} · Account Title:{' '}
                            {acc.accountTitle} · Number:{' '}
                            <span className="font-mono font-bold text-slate-950">
                              {acc.contactNumber || acc.accountNumber}
                            </span>{' '}
                            · Account Number / IBAN:{' '}
                            <span className="font-mono font-bold text-teal-900">
                              {acc.paymentNumber || acc.mobilePayNumber || acc.iban}
                            </span>{' '}
                            · MULTI CURRENCY ({(acc.acceptedCurrencies || GLOBAL_ACCEPTED_CURRENCIES).join(', ')})
                          </>
                        ) : isGlb ? (
                          <>
                            <strong className="text-indigo-900">
                              🌍 GLOBAL ACCOUNT - All 195 Countries:
                            </strong>{' '}
                            Bank Name: {acc.bankName} · Account Title: {acc.accountTitle} · Account Number / IBAN:{' '}
                            <span className="font-mono font-bold text-slate-950">
                              {acc.iban || acc.accountNumber}
                            </span>{' '}
                            · MULTI CURRENCY ({(acc.acceptedCurrencies || GLOBAL_ACCEPTED_CURRENCIES).join(', ')})
                          </>
                        ) : (
                          <>
                            {acc.countryFlag} Bank Name: {acc.bankName} · Account Title: {acc.accountTitle} · Account Number / IBAN:{' '}
                            <span className="font-mono font-bold text-slate-950">
                              {acc.iban || acc.accountNumber}
                            </span>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 4: RATINGS & REVIEWS */}
          {activeTab === 'reviews' && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 flex items-center justify-between">
                <div>
                  <div className="font-extrabold text-sm text-black">
                    Customer Ratings — {SERVICE_SHORT_LABEL[activeService]}
                  </div>
                  <div className="text-slate-600">
                    {ratingSummary.reviewCount} verified{' '}
                    {ratingSummary.reviewCount === 1 ? 'review' : 'reviews'} after order completion
                  </div>
                </div>
                <div className="text-2xl font-black text-amber-600">★ {avgRating}</div>
              </div>
              {ratingSummary.ratedOrders.map((rOrd) => (
                <div
                  key={`ord-rev-${rOrd.id}`}
                  className="rounded-xl bg-white border border-amber-200 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between font-bold gap-2">
                    <span className="text-black">
                      {rOrd.customerName}{' '}
                      <span className="text-[10px] font-mono text-slate-500">#{rOrd.id}</span>
                    </span>
                    <span className="text-amber-600 shrink-0">
                      {'★'.repeat(rOrd.customerRating || 0)} ({rOrd.customerRating}/5) ·{' '}
                      {rOrd.ratedAtIso ? new Date(rOrd.ratedAtIso).toLocaleDateString() : rOrd.createdAt}
                    </span>
                  </div>
                  {rOrd.customerReview && (
                    <p className="text-slate-700 italic">&ldquo;{rOrd.customerReview}&rdquo;</p>
                  )}
                  <div className="text-[10px] text-slate-500">{rOrd.summary}</div>
                </div>
              ))}
              {ratingSummary.ratedOrders.length === 0 && serviceReviews.length === 0 ? (
                <p className="text-center text-slate-500 py-6">No reviews yet for this service.</p>
              ) : (
                serviceReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl bg-white border border-slate-200 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-black">{rev.customerName}</span>
                      <span className="text-amber-600">
                        {'★'.repeat(rev.rating)} · {rev.date}
                      </span>
                    </div>
                    <p className="text-slate-700">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 5: SUPPORT CHAT SYNCED WITH ADMIN */}
          {activeTab === 'support' && (
            <div className="space-y-3 text-xs">
              <CompanyWhatsAppBadge variant="light" audience="Partner" />
              <div className="rounded-xl bg-slate-50 border border-slate-300 p-3 space-y-2">
                <div className="font-extrabold text-sm text-black">
                  Partner Help &amp; Admin Support Chat (Live Synced with Admin Panel)
                </div>
                <div className="max-h-56 overflow-y-auto space-y-2 bg-white border border-slate-200 rounded-lg p-3">
                  {partnerTickets.length === 0 ? (
                    <p className="text-slate-500 text-center py-4">
                      Start a conversation with Smart Choice Support Admin below.
                    </p>
                  ) : (
                    partnerTickets.flatMap((tkt) =>
                      tkt.messages.map((m, idx) => (
                        <div key={`${tkt.id}-${idx}`} className="border-b border-slate-100 pb-1.5">
                          <span
                            className={`font-extrabold ${
                              m.sender === 'Admin'
                                ? 'text-orange-700'
                                : m.sender === 'Provider'
                                  ? 'text-emerald-700'
                                  : 'text-blue-700'
                            }`}
                          >
                            {m.sender} ({tkt.status})
                          </span>{' '}
                          <span className="text-[10px] text-slate-400">{m.time}</span>
                          <div className="text-slate-900 mt-0.5">{m.text}</div>
                        </div>
                      ))
                    )
                  )}
                </div>

                <form onSubmit={handleSendSupportMessage} className="flex flex-wrap gap-2">
                  <select
                    value={supportCategory}
                    onChange={(e) =>
                      setSupportCategory(
                        e.target.value as
                          | 'Payment Issue'
                          | 'Bad Service'
                          | 'Late Delivery'
                          | 'Behaviour'
                      )
                    }
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
                  >
                    <option value="Payment Issue">Payment Issue</option>
                    <option value="Late Delivery">Late Delivery</option>
                    <option value="Bad Service">Order Help</option>
                    <option value="Behaviour">Customer Dispute</option>
                  </select>
                  <input
                    type="text"
                    value={supportText}
                    onChange={(e) => setSupportText(e.target.value)}
                    placeholder="Write message to Admin Support..."
                    className="flex-1 min-w-[180px] bg-white border border-slate-300 rounded-lg px-3 py-2 text-black"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold cursor-pointer"
                  >
                    Send to Admin
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>

      <PartnerPaymentCollectionModal
        isOpen={Boolean(paymentModalOrd)}
        onClose={() => setPaymentModalOrd(null)}
        requireOtp={false}
        order={
          paymentModalOrd
            ? ({
                id: paymentModalOrd.id,
                customerName: paymentModalOrd.customerName,
                summary: paymentModalOrd.summary,
                amount: paymentModalOrd.amount,
                countryCode: paymentModalOrd.countryCode,
                deliveryOtp: paymentModalOrd.deliveryOtp,
                currentPaymentMethod: paymentModalOrd.paymentMethod,
                serviceLabel: getOrderServiceDisplayLabel(paymentModalOrd),
              } satisfies PaymentCollectionModalOrder)
            : null
        }
        onConfirm={handleConfirmPortalPayment}
      />

      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
        onNotify={notify}
      />
    </div>
  );
}
