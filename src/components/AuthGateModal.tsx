import { useEffect, useRef, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { translateDynamicMessage, useAppTranslations } from '../utils/appTranslations';
import { CountryItem, findCountryByCode } from '../data/countriesData';
import { ServiceItem } from '../data/servicesData';
import {
  COUNTRY_PHONE_MISMATCH_ERROR,
  validatePhoneMatchesCountry,
} from '../utils/countryMatching';
import { getAllManagedServicesWithTaxiAndDelivery, useAdminPlatformData } from '../utils/adminServicesStore';
import {
  recordReferralActivityEvent,
  syncRegisteredPartnerToAdminPanel,
  useAutoVerifyDocuments,
  useAutoVerifyDocumentsForService,
} from '../utils/adminPanelStore';
import { syncDeliveryRiderFromPartnerAccount } from '../utils/deliveryBoyStore';
import {
  ALREADY_REGISTERED_ERROR,
  AuthSession,
  CustomerApprovalStatus,
  LOCKED_COUNTRY_MESSAGE,
  PartnerAccount,
  PartnerApprovalStatus,
  PartnerDocStatusSummary,
  PartnerRegistrationProfile,
  UploadedMediaAsset,
  authenticateCustomerViaServer,
  authenticatePartnerViaServer,
  buildPartnerAutoVerifyDocs,
  checkAccountAvailabilityViaServer,
  fetchServerNotificationsForAccount,
  findDuplicateAccountConflict,
  findMatchingPartnerAccount,
  findPartnerAccountById,
  getCustomerAccounts,
  getCustomerNotifications,
  getLastCustomerCountry,
  getPartnerAccounts,
  getPartnerApprovalSnapshot,
  getPartnerNotifications,
  getSavedPartnerBinding,
  inferCountryFromPhone,
  isPartnerExplicitlySignedOut,
  normalizeLocalDigits,
  registerCustomer,
  registerCustomerViaServer,
  registerPartner,
  registerPartnerViaServer,
  resolvePartnerCountryForAuth,
  rollbackLocalCustomerAccount,
  rollbackLocalPartnerAccount,
  runAutoVerifyDocumentsOnServer,
  saveActiveServiceId,
  saveLastPartnerCountry,
  savePartnerBinding,
  createPartnerSession,
  signInOrLinkCustomerFromFirebase,
  signInOrLinkPartnerFromFirebase,
  syncCustomerFirebaseLoginToServer,
  syncPartnerFirebaseLoginToServer,
  updateCustomerAccountFromAdmin,
  updatePartnerProfileAndDocs,
} from '../utils/authStorage';
import { analyzeImageFileQuality } from '../utils/documentSharpness';
import type { ConfirmationResult, User } from 'firebase/auth';
import {
  auth,
  consumePendingGoogleRedirectResult,
  ensureCustomerFirebaseAuthSession,
  ensurePartnerFirebaseAuthAndSaveUserDoc,
  extractFriendlyErrorMessage,
  getFirebaseAuthorizedDomainsInfo,
  rollbackNewlyCreatedFirebaseUser,
  saveCompletedUserProfileInFirestore,
  signInCustomerWithEmailPassword,
  signInWithGooglePopup,
  signUpCustomerWithEmailPassword,
  syncAuthenticatedUserDoc,
  syncOrCreateGoogleUserDoc,
} from '../firebase';
import {
  clearRecaptchaVerifier,
  sendRealPhoneOtp,
  verifyRealPhoneOtp,
} from '../utils/phoneOtpAuth';
import {
  ensurePartnerLiveQueueListeners,
  hydrateCustomersFromServer,
  hydratePartnerRegistrationsFromServer,
  patchPartnerApprovalOnServer,
  syncCustomerAccountToServer,
  syncPartnerAccountToServer,
  upsertPartnerDirectoryToFirestore,
} from '../utils/realtimeOrderSync';
import { CountrySelector } from './CountrySelector';
import { ForgotPasswordModal } from './ForgotPasswordModal';
import { PartnerProfileRegistration } from './PartnerProfileRegistration';
import {
  preparePartnerDocumentsLocalFast,
  syncAllPartnerDocumentsToFirebaseAndServer,
  syncUserDocumentsMapToFirestore,
  uploadPartnerDocumentPhotoToFirebase,
} from '../utils/partnerDocumentsFirebase';
import {
  PARTNER_PHOTO_MAX_BYTES,
  PARTNER_PHOTO_MAX_DIM,
  compressPartnerPhoto,
  validateCustomerOrPartnerPhotoFile,
} from '../utils/fastImageCompress';

export type AuthModalStep =
  | 'choose-role'
  | 'customer-form'
  | 'partner-select-service'
  | 'partner-form';

export const LOGIN_AUTORECOVER_STORAGE_KEY = 'sc_login_autorecover_target_v1';

export interface LoginAutoRecoverTarget {
  step: AuthModalStep;
  customerMode: 'signup' | 'login';
  partnerMode: 'signup' | 'login';
  serviceId?: string | null;
  ts: number;
  attempts: number;
}

interface AuthGateModalProps {
  isOpen: boolean;
  initialStep: AuthModalStep;
  initialCustomerMode?: 'signup' | 'login';
  initialPartnerMode?: 'signup' | 'login';
  initialPartnerServiceId?: string | null;
  pendingService: ServiceItem | null;
  session: AuthSession;
  onClose: () => void;
  onCountryChange?: (country: CountryItem) => void;
  onSessionChange: (
    nextSession: AuthSession,
    serviceToOpen?: ServiceItem | null,
    toastMessage?: string
  ) => void;
  onSignOut: () => void;
}

const getServiceTitleById = (id: string): string => {
  return getAllManagedServicesWithTaxiAndDelivery().find((s) => s.id === id)?.title ?? id.toUpperCase();
};

const SMART_DRIVE_VEHICLES = [
  { id: 'Bike', label: 'Bike', icon: 'two_wheeler' },
  { id: 'Car', label: 'Car', icon: 'directions_car' },
  { id: '1 Ton', label: '1 Ton', icon: 'airport_shuttle' },
  { id: '2 Ton', label: '2 Ton', icon: 'local_shipping' },
  { id: '10 Ton', label: '10 Ton', icon: 'local_shipping' },
  { id: 'Recovery', label: 'Recovery', icon: 'car_repair' },
] as const;

async function resizeImageToDataUrl(file: File): Promise<string> {
  const check = validateCustomerOrPartnerPhotoFile(file);
  if (!check.ok) {
    throw new Error(check.error || 'Unsupported photo file.');
  }
  const compressed = await compressPartnerPhoto(file, {
    maxDim: PARTNER_PHOTO_MAX_DIM,
    maxBytes: PARTNER_PHOTO_MAX_BYTES,
  });
  return compressed.dataUrl;
}

function GoogleBrandIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function AuthGateModal({
  isOpen,
  initialStep,
  initialCustomerMode,
  initialPartnerMode,
  initialPartnerServiceId,
  pendingService,
  session,
  onClose,
  onCountryChange,
  onSessionChange,
  onSignOut,
}: AuthGateModalProps) {
  const {
    selectedCountry: globalCountry,
    setGlobalCountry,
  } = useGlobalCurrency();
  const { t: at, language } = useAppTranslations();
  const autoVerifyDocsEnabled = useAutoVerifyDocuments();
  const { services: managedServices, taxiService, deliveryService } = useAdminPlatformData();
  const partnerSelectableServices = [...managedServices, taxiService, deliveryService].filter(
    (s) => s.id !== 'marketplace'
  );
  const [step, setStep] = useState<AuthModalStep>(initialStep);
  const [customerMode, setCustomerMode] = useState<'signup' | 'login'>('signup');
  const [partnerMode, setPartnerMode] = useState<'signup' | 'login'>('signup');
  const [selectedPartnerService, setSelectedPartnerService] = useState<ServiceItem | null>(
    pendingService
  );
  const partnerAutoVerifyDocsEnabled = useAutoVerifyDocumentsForService(
    selectedPartnerService?.id || 'eats'
  );

  const [selectedCountry, setSelectedCountry] = useState<CountryItem | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [name, setName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [custCity, setCustCity] = useState('');
  const [showCustomerKycPanel, setShowCustomerKycPanel] = useState(false);
  const [custIdNumber, setCustIdNumber] = useState('');
  const [custIdExpiry, setCustIdExpiry] = useState('');
  const [custProfilePhoto, setCustProfilePhoto] = useState<UploadedMediaAsset | null>(null);
  const [custIdFront, setCustIdFront] = useState<UploadedMediaAsset | null>(null);
  const [custIdBack, setCustIdBack] = useState<UploadedMediaAsset | null>(null);
  const [custPassportPhoto, setCustPassportPhoto] = useState<UploadedMediaAsset | null>(null);
  const [custDlOrVisaPhoto, setCustDlOrVisaPhoto] = useState<UploadedMediaAsset | null>(null);
  const [custSelfiePhoto, setCustSelfiePhoto] = useState<UploadedMediaAsset | null>(null);
  const [custReuploadBusy, setCustReuploadBusy] = useState(false);
  const [custReuploadError, setCustReuploadError] = useState<string | null>(null);
  const [signupReferralCode, setSignupReferralCode] = useState<string>(() => {
    try {
      if (typeof window === 'undefined') return '';
      const stored = window.localStorage.getItem('smartdrive_pending_ref') || '';
      if (stored) return stored;
      const sp = new URLSearchParams(window.location.search);
      return (sp.get('ref') || sp.get('referral') || '').trim().toUpperCase();
    } catch {
      return '';
    }
  });
  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSendingBusy, setOtpSendingBusy] = useState(false);
  const [otpVerifyingBusy, setOtpVerifyingBusy] = useState(false);
  const [otpInfoMessage, setOtpInfoMessage] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState('');
  const [vehicleNumberPlate, setVehicleNumberPlate] = useState('');
  const [vehiclePhotoPreview, setVehiclePhotoPreview] = useState('');
  const [driverIdNumber, setDriverIdNumber] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [unauthorizedDomainHelp, setUnauthorizedDomainHelp] = useState<{
    projectId: string;
    currentDomain: string;
    consoleUrl: string;
  } | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [googleAuthBusy, setGoogleAuthBusy] = useState(false);
  const [customerAuthBusy, setCustomerAuthBusy] = useState(false);
  const [customerAuthSuccess, setCustomerAuthSuccess] = useState(false);
  const [customerSignupNotice, setCustomerSignupNotice] = useState<string | null>(null);
  const [googleCompleteProfile, setGoogleCompleteProfile] = useState<{
    uid: string;
    email: string;
    photoUrl?: string;
    role: 'customer' | 'partner';
    serviceId?: string;
  } | null>(null);
  const [completeProfileBusy, setCompleteProfileBusy] = useState(false);
  const [partnerAuthBusy, setPartnerAuthBusy] = useState(false);
  const [partnerAuthSuccess, setPartnerAuthSuccess] = useState(false);
  const [loginSuccessNotice, setLoginSuccessNotice] = useState<string | null>(null);
  const [customerStatusCard, setCustomerStatusCard] = useState<{
    status: CustomerApprovalStatus;
    customerId?: string;
    autoVerified?: boolean;
    name: string;
    mobile: string;
    rejectReason?: string;
    notifications?: Array<{ title: string; message: string; channel?: string; createdAt?: string }>;
  } | null>(null);
  const [partnerStatusCard, setPartnerStatusCard] = useState<{
    status: PartnerApprovalStatus;
    autoVerified?: boolean;
    serviceId?: string;
    partnerId?: string;
    partnerName: string;
    mobile: string;
    serviceTitle: string;
    rejectReason?: string;
    moreDocsRequestNote?: string;
    requestedDocs?: string[];
    docStatuses: PartnerDocStatusSummary[];
    notifications?: Array<{ title: string; message: string; channel?: string; createdAt?: string }>;
  } | null>(null);
  const [resubmitDocPreview, setResubmitDocPreview] = useState<{
    url: string;
    filePath: string;
    width?: number;
    height?: number;
    blurScore?: number;
    isBlurry?: boolean;
    compressedBytes?: number;
  } | null>(null);
  const [resubmitTargetDocKey, setResubmitTargetDocKey] = useState<string>('id_front');
  const [resubmitBusy, setResubmitBusy] = useState(false);
  const [resubmitError, setResubmitError] = useState<string | null>(null);
  const [forgotPasswordTarget, setForgotPasswordTarget] = useState<{
    accountType: 'customer' | 'partner';
    serviceId?: string;
    serviceTitle?: string;
  } | null>(null);

  const [loginFormNonce, setLoginFormNonce] = useState(0);
  const [loginIdentifierMode, setLoginIdentifierMode] = useState<'mobile' | 'email'>('mobile');
  const [signupContactMode, setSignupContactMode] = useState<'mobile' | 'email'>('mobile');

  const vehiclePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const otpConfirmRef = useRef<ConfirmationResult | null>(null);
  const otpE164Ref = useRef<string>('');
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const loginScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const loginCardRef = useRef<HTMLDivElement | null>(null);
  const loginCountryWrapperRef = useRef<HTMLDivElement | null>(null);
  const loginMobileInputRef = useRef<HTMLInputElement | null>(null);
  const loginPasswordInputRef = useRef<HTMLInputElement | null>(null);
  const manualCountryPickedRef = useRef(false);
  const customerSubmitRef = useRef(false);
  const partnerSubmitRef = useRef(false);
  const cameFromChooseRoleRef = useRef(false);

  const unlockDocumentScrollAndPointers = () => {
    if (typeof document === 'undefined') return;
    try {
      if (document.body) {
        document.body.style.overflow = '';
        document.body.style.overflowY = '';
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.pointerEvents = '';
        document.body.removeAttribute('inert');
      }
      if (document.documentElement) {
        document.documentElement.style.overflow = '';
        document.documentElement.style.overflowY = '';
        document.documentElement.style.pointerEvents = '';
      }
    } catch {
      // ignore DOM style cleanup errors
    }
  };

  const resetFormFields = (nextCountry: CountryItem | null = null, keepManualCountry = false) => {
    if (!keepManualCountry) {
      manualCountryPickedRef.current = false;
    }
    customerSubmitRef.current = false;
    partnerSubmitRef.current = false;
    setCustomerAuthBusy(false);
    setCustomerAuthSuccess(false);
    setPartnerAuthBusy(false);
    setPartnerAuthSuccess(false);
    setGoogleAuthBusy(false);
    setForgotPasswordTarget(null);
    setLoginIdentifierMode('mobile');
    setSignupContactMode('mobile');
    setSelectedCountry(nextCountry);
    setPhotoPreview('');
    setName('');
    setCustomerEmail('');
    setMobile('');
    setGoogleCompleteProfile(null);
    setCompleteProfileBusy(false);
    setCustomerSignupNotice(null);
    setCustCity('');
    setShowCustomerKycPanel(false);
    setCustIdNumber('');
    setCustIdExpiry('');
    setCustProfilePhoto(null);
    setCustIdFront(null);
    setCustIdBack(null);
    setCustPassportPhoto(null);
    setCustDlOrVisaPhoto(null);
    setCustSelfiePhoto(null);
    setCustReuploadBusy(false);
    setCustReuploadError(null);
    try {
      if (typeof window === 'undefined') {
        setSignupReferralCode('');
      } else {
        const stored = window.localStorage.getItem('smartdrive_pending_ref') || '';
        const sp = new URLSearchParams(window.location.search);
        const fromUrl = (sp.get('ref') || sp.get('referral') || '').trim().toUpperCase();
        setSignupReferralCode(stored || fromUrl);
      }
    } catch {
      setSignupReferralCode('');
    }
    setOtp(['', '', '', '', '', '']);
    setOtpSent(false);
    setOtpVerified(false);
    setOtpSendingBusy(false);
    setOtpVerifyingBusy(false);
    otpConfirmRef.current = null;
    otpE164Ref.current = '';
    clearRecaptchaVerifier();
    setOtpInfoMessage(null);
    setPassword('');
    setShowPassword(false);
    setSelectedVehicle('');
    setVehicleNumberPlate('');
    setVehiclePhotoPreview('');
    setDriverIdNumber('');
    setErrorMessage(null);
    setUnauthorizedDomainHelp(null);
    setCopiedDomain(false);
    setLoginSuccessNotice(null);
    setCustomerStatusCard(null);
    setPartnerStatusCard(null);
    setResubmitDocPreview(null);
    setResubmitTargetDocKey('id_front');
    setResubmitBusy(false);
    setResubmitError(null);
    setLoginFormNonce((n) => n + 1);
  };

  const applyGlobalCountry = (country: CountryItem) => {
    setGlobalCountry(country, { fromAuth: true });
    onCountryChange?.(country);
  };

  const findPartnerServiceById = (id?: string | null): ServiceItem | null => {
    if (!id) return null;
    const clean = id.trim().toLowerCase();
    if (!clean || clean === 'marketplace') return null;
    return partnerSelectableServices.find((s) => s.id.toLowerCase() === clean) ?? null;
  };

  const resolveSavedPartnerState = () => {
    if (session.activeRole === 'partner') {
      const entry = Object.entries(session.partnersByService).find(
        ([sid]) => Boolean(sid)
      );
      if (entry) {
        const svc = findPartnerServiceById(entry[1].serviceId || entry[0]);
        if (svc) {
          return {
            service: svc,
            partnerId: entry[1].id,
            isActiveSession: true,
          };
        }
      }
    }
    const binding = getSavedPartnerBinding();
    if (binding?.partnerService) {
      const svc = findPartnerServiceById(binding.partnerService);
      if (svc) {
        return {
          service: svc,
          partnerId: binding.partnerId,
          isActiveSession: false,
        };
      }
    }
    return null;
  };

  const tryDirectOpenSavedPartner = (): {
    handled: boolean;
    service: ServiceItem | null;
    openedDashboard: boolean;
  } => {
    if (partnerSubmitRef.current || partnerAuthSuccess) {
      return { handled: false, service: null, openedDashboard: false };
    }
    const resolved = resolveSavedPartnerState();
    if (!resolved) {
      return { handled: false, service: null, openedDashboard: false };
    }
    if (pendingService && resolved.service.id !== pendingService.id) {
      return { handled: false, service: null, openedDashboard: false };
    }
    if (resolved.isActiveSession) {
      saveActiveServiceId(resolved.service.id);
      onSessionChange(
        session,
        resolved.service,
        `${resolved.service.title} Partner - Welcome Back`
      );
      return { handled: true, service: resolved.service, openedDashboard: true };
    }
    if (!isPartnerExplicitlySignedOut()) {
      const matchedAcc =
        (resolved.partnerId ? findPartnerAccountById(resolved.partnerId) : undefined) ??
        getPartnerAccounts().find((a) => a.serviceId === resolved.service.id);
      if (matchedAcc) {
        const snap = getPartnerApprovalSnapshot(matchedAcc.id);
        const status = snap?.status ?? matchedAcc.approvalStatus ?? 'pending';
        if (status === 'approved') {
          const resolvedCountry =
            findCountryByCode(matchedAcc.countryCode) ?? globalCountry;
          const restoredSession = createPartnerSession(matchedAcc, resolvedCountry);
          saveActiveServiceId(resolved.service.id);
          applyGlobalCountry(resolvedCountry);
          onSessionChange(
            restoredSession,
            resolved.service,
            `${resolved.service.title} Partner - Welcome Back`
          );
          return { handled: true, service: resolved.service, openedDashboard: true };
        }
      }
    }
    return { handled: true, service: resolved.service, openedDashboard: false };
  };

  useEffect(() => {
    if (!isOpen) {
      customerSubmitRef.current = false;
      partnerSubmitRef.current = false;
      setCustomerAuthBusy(false);
      setCustomerAuthSuccess(false);
      setCustomerSignupNotice(null);
      setGoogleCompleteProfile(null);
      setCompleteProfileBusy(false);
      setPartnerAuthBusy(false);
      setPartnerAuthSuccess(false);
      setGoogleAuthBusy(false);
      setForgotPasswordTarget(null);
      setLoginIdentifierMode('mobile');
      return;
    }

    unlockDocumentScrollAndPointers();

    let nextStep: AuthModalStep = initialStep;
    let nextCustomerMode: 'signup' | 'login' = initialCustomerMode ?? 'signup';
    let nextPartnerService: ServiceItem | null =
      pendingService ??
      (initialPartnerServiceId ? findPartnerServiceById(initialPartnerServiceId) : null);
    let nextPartnerMode: 'signup' | 'login' = initialPartnerMode ?? 'signup';

    if (nextStep === 'partner-select-service') {
      const direct = tryDirectOpenSavedPartner();
      if (direct.openedDashboard) {
        return;
      }
      if (session.activeRole === 'partner') {
        const activeEntry = Object.values(session.partnersByService)[0];
        const activeSvc = activeEntry ? findPartnerServiceById(activeEntry.serviceId) : null;
        if (activeSvc) {
          nextStep = 'partner-form';
          nextPartnerService = activeSvc;
          nextPartnerMode = 'login';
        }
      } else if (direct.handled && direct.service) {
        nextStep = 'partner-form';
        nextPartnerService = direct.service;
        nextPartnerMode = 'login';
      } else if (nextPartnerService) {
        nextStep = 'partner-form';
        nextPartnerMode = initialPartnerMode ?? 'signup';
      }
    } else if (nextStep === 'partner-form' && !nextPartnerService) {
      const resolved = resolveSavedPartnerState();
      if (resolved) {
        nextPartnerService = resolved.service;
        nextPartnerMode = initialPartnerMode ?? 'login';
      }
    }

    cameFromChooseRoleRef.current = nextStep === 'choose-role';
    setStep(nextStep);
    setCustomerMode(nextCustomerMode);
    setPartnerMode(nextPartnerMode);
    setSelectedPartnerService(nextPartnerService);

    const initialFormCountry =
      nextStep === 'partner-form' || nextStep === 'partner-select-service'
        ? resolvePartnerCountryForAuth({
            serviceId: nextPartnerService?.id,
            fallbackCountry: globalCountry,
          }) ?? globalCountry
        : getLastCustomerCountry() ?? globalCountry;
    resetFormFields(initialFormCountry);

    if (nextStep === 'partner-form' || nextStep === 'partner-select-service') {
      if (initialFormCountry && initialFormCountry.code !== globalCountry.code) {
        applyGlobalCountry(initialFormCountry);
      }
      // Refresh partner directory quietly in background without locking or mutating active login inputs
      void hydratePartnerRegistrationsFromServer().catch(() => null);
    } else {
      void hydrateCustomersFromServer().catch(() => null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialStep, initialCustomerMode, initialPartnerMode, initialPartnerServiceId, pendingService?.id]);

  // Auto-detect Country ONLY when user explicitly types a + dial code prefix in Partner Login
  useEffect(() => {
    if (!isOpen || step !== 'partner-form' || partnerMode !== 'login' || !selectedPartnerService) {
      return;
    }
    const cleanMobile = mobile.trim();
    const isEmailEntry = cleanMobile.includes('@');
    if (!isEmailEntry && (cleanMobile.startsWith('+') || cleanMobile.startsWith('00'))) {
      const fromPlusDial = inferCountryFromPhone(cleanMobile);
      if (fromPlusDial) {
        setSelectedCountry((prev) => (prev?.code === fromPlusDial.code ? prev : fromPlusDial));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, step, partnerMode, selectedPartnerService?.id, mobile]);

  // Ensure scroll & pointer-events reset whenever switching into Login view + 3-second Auto-Recovery failsafe
  const isLoginViewActive =
    isOpen &&
    forgotPasswordTarget === null &&
    ((step === 'customer-form' && customerMode === 'login' && !customerStatusCard && session.activeRole !== 'customer') ||
      (step === 'partner-form' &&
        partnerMode === 'login' &&
        Boolean(selectedPartnerService) &&
        !partnerStatusCard &&
        !(session.activeRole === 'partner' && selectedPartnerService && session.partnersByService[selectedPartnerService.id])));

  useEffect(() => {
    if (!isLoginViewActive) return;

    unlockDocumentScrollAndPointers();
    if (!customerSubmitRef.current && customerAuthBusy) {
      setCustomerAuthBusy(false);
    }
    if (!partnerSubmitRef.current && partnerAuthBusy) {
      setPartnerAuthBusy(false);
    }
    if (customerAuthSuccess) {
      setCustomerAuthSuccess(false);
    }
    if (partnerAuthSuccess) {
      setPartnerAuthSuccess(false);
    }
    if (loginScrollContainerRef.current) {
      loginScrollContainerRef.current.scrollTop = 0;
    }

    const triggerAutoRefreshIfBlocked = () => {
      if (typeof window === 'undefined') return;
      if (document.querySelector('[data-sc-country-modal="true"]')) return;
      if (document.querySelector('[data-sc-forgot-modal="true"]')) return;

      // Non-destructive unfreeze only — never reload the whole page while the user is in the app
      unlockDocumentScrollAndPointers();
      customerSubmitRef.current = false;
      partnerSubmitRef.current = false;
      setCustomerAuthBusy(false);
      setPartnerAuthBusy(false);
      setGoogleAuthBusy(false);
      setCustomerAuthSuccess(false);
      setPartnerAuthSuccess(false);
    };

    const watchdogTimer = window.setTimeout(() => {
      if (document.querySelector('[data-sc-country-modal="true"]')) return;
      if (document.querySelector('[data-sc-forgot-modal="true"]')) return;

      const mob = loginMobileInputRef.current;
      const pwd = loginPasswordInputRef.current;
      const countryBtn = loginCountryWrapperRef.current?.querySelector('button') as HTMLElement | null;
      const cardEl = loginCardRef.current;
      const scrollEl = loginScrollContainerRef.current;

      const busyHung = customerAuthBusy || partnerAuthBusy || googleAuthBusy;
      const inputLocked = Boolean(
        !mob || !pwd || mob.disabled || mob.readOnly || pwd.disabled || pwd.readOnly
      );

      const isCovered = (el: HTMLElement | null): boolean => {
        if (!el || !cardEl) return true;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false; // scrolled offscreen is ok
        if (rect.top < 0 || rect.bottom > window.innerHeight) return false;
        const cx = Math.min(Math.max(rect.left + rect.width / 2, 1), window.innerWidth - 1);
        const cy = Math.min(Math.max(rect.top + rect.height / 2, 1), window.innerHeight - 1);
        const hit = document.elementFromPoint(cx, cy);
        return Boolean(hit && !cardEl.contains(hit));
      };

      const scrollBlocked = Boolean(
        scrollEl &&
          (window.getComputedStyle(scrollEl).overflowY === 'hidden' ||
            window.getComputedStyle(scrollEl).pointerEvents === 'none')
      );

      if (busyHung) {
        return;
      }
      if (inputLocked || scrollBlocked || isCovered(mob) || isCovered(pwd) || isCovered(countryBtn)) {
        triggerAutoRefreshIfBlocked();
      }
    }, 3000);

    return () => {
      window.clearTimeout(watchdogTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isLoginViewActive,
    loginFormNonce,
    step,
    customerMode,
    partnerMode,
    selectedPartnerService?.id,
    customerAuthBusy,
    partnerAuthBusy,
    googleAuthBusy,
  ]);

  useEffect(() => {
    if (!isOpen || forgotPasswordTarget !== null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, forgotPasswordTarget, onClose]);

  if (!isOpen) return null;

  const activePartnerTitles = Object.keys(session.partnersByService).map(getServiceTitleById);
  const isBlockedPartner =
    session.activeRole === 'partner' &&
    pendingService !== null &&
    !session.partnersByService[pendingService.id];

  const handleCountrySelect = (country: CountryItem) => {
    const locked = session.activeRole === 'customer' && session.customer
      ? session.customer.countryCode
      : session.activeRole === 'partner' && Object.keys(session.partnersByService).length > 0
        ? Object.values(session.partnersByService)[0]?.countryCode
        : null;
    if (locked && locked.toUpperCase() !== country.code.toUpperCase()) {
      setErrorMessage('Country is fixed after Sign Up and cannot be changed.');
      return;
    }
    manualCountryPickedRef.current = true;
    setSelectedCountry(country);
    setErrorMessage(null);
    if (step === 'partner-form' || step === 'partner-select-service') {
      if (selectedPartnerService?.id) {
        saveLastPartnerCountry(selectedPartnerService.id, country.code);
      } else {
        saveLastPartnerCountry('', country.code);
      }
      applyGlobalCountry(country);
    } else {
      applyGlobalCountry(country);
    }
    const isSignUpStep =
      (step === 'customer-form' && customerMode === 'signup') ||
      step === 'partner-form' ||
      step === 'partner-select-service';
    if (isSignUpStep) {
      setMobile('');
    }
    if (isSignUpStep || otpSent || otpVerified) {
      setOtpSent(false);
      setOtpVerified(false);
      setOtp(['', '', '', '', '', '']);
      otpConfirmRef.current = null;
      otpE164Ref.current = '';
      clearRecaptchaVerifier();
      setOtpInfoMessage(null);
      if (isSignUpStep) {
        setPassword('');
      }
    }
  };

  const handleVehiclePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    const check = validateCustomerOrPartnerPhotoFile(file);
    if (!check.ok) {
      setErrorMessage(check.error || 'Photo must be between 50KB and 8MB (8MP).');
      e.target.value = '';
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setVehiclePhotoPreview(dataUrl);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not load vehicle photo. Please try another image.'
      );
    }
    e.target.value = '';
  };

  const handleCustomerIdPhotoSelect = async (
    slot:
      | 'profile_photo'
      | 'front'
      | 'back'
      | 'passport_photo'
      | 'driving_license_or_visa'
      | 'live_selfie',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    setCustReuploadError(null);
    const check = validateCustomerOrPartnerPhotoFile(file);
    if (!check.ok) {
      const msg = check.error || 'Photo must be between 50KB and 8MB (8MP).';
      setErrorMessage(msg);
      setCustReuploadError(msg);
      return;
    }
    try {
      const compressed = await compressPartnerPhoto(file, {
        maxDim: PARTNER_PHOTO_MAX_DIM,
        maxBytes: PARTNER_PHOTO_MAX_BYTES,
        originalBytesHint: file.size,
      });
      const quality = await analyzeImageFileQuality(file, compressed.dataUrl);
      const docKeyMap = {
        profile_photo: 'profile_photo',
        front: 'emirates_id_front',
        back: 'emirates_id_back',
        passport_photo: 'passport_photo',
        driving_license_or_visa: 'driving_license_or_visa',
        live_selfie: 'live_selfie',
      } as const;
      const docKey = docKeyMap[slot];
      const draftOwnerId = auth.currentUser?.uid || `cust_draft_${normalizeLocalDigits(mobile) || 'user'}`;
      const uploadRes = await uploadPartnerDocumentPhotoToFirebase({
        partnerId: draftOwnerId,
        serviceId: 'customer',
        docKey,
        documentName: `${docKey}.jpg`,
        label: docKey,
        source: compressed.dataUrl,
        originalBytesHint: compressed.originalBytes,
      });
      const finalUrl = uploadRes.ok && uploadRes.downloadUrl ? uploadRes.downloadUrl : compressed.dataUrl;
      const asset: UploadedMediaAsset = {
        url: finalUrl,
        filePath: uploadRes.storagePath || `users/${draftOwnerId}/customer/${docKey}.jpg`,
        ...(uploadRes.ok && uploadRes.downloadUrl ? { firebaseUrl: uploadRes.downloadUrl, firebaseLinked: true } : {}),
        ...(uploadRes.storagePath ? { storagePath: uploadRes.storagePath } : {}),
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        sizeSummary: compressed.sizeMessage,
        width: quality.width,
        height: quality.height,
        blurScore: quality.blurScore,
      };
      if (slot === 'profile_photo') {
        setCustProfilePhoto(asset);
        setPhotoPreview(finalUrl);
      } else if (slot === 'front') {
        setCustIdFront(asset);
      } else if (slot === 'back') {
        setCustIdBack(asset);
      } else if (slot === 'passport_photo') {
        setCustPassportPhoto(asset);
      } else if (slot === 'driving_license_or_visa') {
        setCustDlOrVisaPhoto(asset);
      } else if (slot === 'live_selfie') {
        setCustSelfiePhoto(asset);
      }
    } catch {
      const msg = 'Could not load document photo. Please try another image.';
      setErrorMessage(msg);
      setCustReuploadError(msg);
    }
  };

  const handleMobileChange = (nextValue: string) => {
    setMobile(nextValue);
    setErrorMessage(null);
    if (otpSent || otpVerified) {
      setOtpSent(false);
      setOtpVerified(false);
      setOtp(['', '', '', '', '', '']);
      otpConfirmRef.current = null;
      otpE164Ref.current = '';
      clearRecaptchaVerifier();
      setOtpInfoMessage(null);
    }
  };

  const handleSendOtp = async () => {
    if (otpSendingBusy) return;
    setErrorMessage(null);
    setUnauthorizedDomainHelp(null);
    const activeCountry = selectedCountry ?? globalCountry;
    if (!selectedCountry) {
      setSelectedCountry(activeCountry);
    }
    const localDigits = normalizeLocalDigits(mobile);
    if (localDigits.length < 6) {
      setErrorMessage('Please enter a valid mobile number before sending OTP.');
      return;
    }
    const otpPhoneCheck = validatePhoneMatchesCountry(mobile, activeCountry.code);
    if (!otpPhoneCheck.ok) {
      setErrorMessage(COUNTRY_PHONE_MISMATCH_ERROR);
      return;
    }

    setOtpSendingBusy(true);
    try {
      const smsRes = await sendRealPhoneOtp({
        rawMobile: mobile,
        dialCode: activeCountry.dialCode,
        containerId: 'auth-gate-otp-recaptcha',
      });
      if (!smsRes.ok || !smsRes.confirmationResult) {
        otpConfirmRef.current = null;
        if (smsRes.domainHelp) {
          setUnauthorizedDomainHelp(smsRes.domainHelp);
        }
        setErrorMessage(smsRes.error || 'Unable to send 6-digit SMS OTP. Check Firebase Phone Auth.');
        return;
      }
      otpConfirmRef.current = smsRes.confirmationResult;
      otpE164Ref.current = smsRes.e164Phone;
      setOtpSent(true);
      setOtpVerified(false);
      setOtp(['', '', '', '', '', '']);
      setOtpInfoMessage(
        `6-digit SMS OTP sent to ${smsRes.e164Phone}. Enter the SMS code below.`
      );
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } finally {
      setOtpSendingBusy(false);
    }
  };

  const handleOtpDigitChange = (index: number, value: string) => {
    const digitsOnly = value.replace(/\D/g, '');
    if (digitsOnly.length > 1) {
      const next = [...otp];
      for (let i = 0; i < 6; i++) {
        next[i] = digitsOnly[i] ?? '';
      }
      setOtp(next);
      const focusIdx = Math.min(digitsOnly.length, 5);
      otpRefs.current[focusIdx]?.focus();
      return;
    }
    const digit = digitsOnly.slice(-1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async () => {
    if (otpVerifyingBusy) return;
    setErrorMessage(null);
    const code = otp.join('');
    if (!/^\d{6}$/.test(code)) {
      setErrorMessage('Please enter all 6 digits of the SMS OTP code.');
      return;
    }

    setOtpVerifyingBusy(true);
    try {
      const verifyRes = await verifyRealPhoneOtp({
        confirmationResult: otpConfirmRef.current,
        otpCode: code,
        phoneE164: otpE164Ref.current,
      });
      if (!verifyRes.ok) {
        setErrorMessage(verifyRes.error || 'Incorrect 6-digit SMS OTP code.');
        return;
      }
      if (verifyRes.user) {
        const otpCountry = selectedCountry ?? globalCountry;
        const isPartnerOtpFlow = step === 'partner-form' || step === 'partner-select-service';
        const formattedOtpMobile =
          otpE164Ref.current ||
          (mobile.trim().startsWith('+')
            ? mobile.trim()
            : `${otpCountry.dialCode} ${normalizeLocalDigits(mobile)}`);
        const enteredName = name.trim();
        const enteredEmail = customerEmail.trim().toLowerCase();
        const resolvedOtpName =
          enteredName ||
          (verifyRes.user.displayName || '').trim() ||
          (enteredEmail ? enteredEmail.split('@')[0] : '') ||
          `${isPartnerOtpFlow ? 'Partner' : 'Customer'} ${formattedOtpMobile.replace(/\D/g, '').slice(-4) || 'User'}`;
        try {
          await syncAuthenticatedUserDoc(
            verifyRes.user,
            isPartnerOtpFlow ? 'partner' : 'customer',
            {
              name: resolvedOtpName,
              fullName: resolvedOtpName,
              mobileNumber: formattedOtpMobile,
              ...(enteredEmail ? { email: enteredEmail } : {}),
              country: otpCountry.code.toUpperCase() === 'AE' ? 'UAE' : otpCountry.name,
              countryCode: otpCountry.code,
              currency: otpCountry.currency,
              ...(isPartnerOtpFlow && selectedPartnerService?.id
                ? { serviceId: selectedPartnerService.id }
                : {}),
              status: 'approved',
              profileCompleted: true,
            }
          );
        } catch (err) {
          console.warn(
            '[AuthGateModal] Non-blocking users/{uid} profile sync warning on OTP verify:',
            err
          );
        }

        // Customer Mobile + OTP: instant account open right upon OTP verification (no waiting)
        if (!isPartnerOtpFlow) {
          const linked = signInOrLinkCustomerFromFirebase({
            uid: verifyRes.user.uid,
            name: resolvedOtpName,
            email: enteredEmail || undefined,
            phone: formattedOtpMobile,
            photoUrl: photoPreview || verifyRes.user.photoURL || undefined,
            country: otpCountry,
          });
          if (!linked.ok) {
            setErrorMessage(linked.error);
            if (linked.approvalStatus && linked.account) {
              setCustomerStatusCard({
                status: linked.approvalStatus,
                customerId: linked.account.id,
                name: linked.account.name,
                mobile: linked.account.mobile,
                rejectReason: linked.rejectReason,
              });
            }
            return;
          }
          if (linked.session) {
            void syncCustomerAccountToServer({
              id: linked.account.id,
              name: linked.account.name,
              mobile: linked.account.mobile,
              ...(linked.account.email ? { email: linked.account.email } : {}),
              ...(linked.account.photoUrl ? { photoUrl: linked.account.photoUrl } : {}),
              countryCode: linked.account.countryCode,
              approvalStatus: 'approved',
              autoVerified: true,
              otpVerified: true,
              source: 'phone_otp',
              createdAt: linked.account.createdAt,
            });
            const cleanRefCode = signupReferralCode.trim().toUpperCase();
            if (cleanRefCode) {
              recordReferralActivityEvent({
                action: 'JOIN',
                senderReferralCode: cleanRefCode,
                joinerId: linked.account.id,
                joinerRole: 'customer',
                joinerName: linked.account.name,
                joinerPhone: linked.account.mobile,
                joinerEmail: linked.account.email,
                joinerCountryCode: linked.country.code,
                channel: 'Customer OTP Signup',
              });
              try {
                window.localStorage.removeItem('smartdrive_pending_ref');
              } catch {
                // ignore
              }
              setSignupReferralCode('');
            }
            if (pendingService) {
              saveActiveServiceId(pendingService.id);
            }
            applyGlobalCountry(linked.country);
            setOtpVerified(true);
            setOtpInfoMessage('Mobile number verified ✓ Opening your account...');
            setCustomerAuthSuccess(true);
            onSessionChange(
              linked.session,
              pendingService,
              pendingService
                ? `Welcome ${linked.account.name}! Opening ${pendingService.title} (${linked.country.currency}).`
                : `Welcome ${linked.account.name}! Account active (${linked.country.currency}).`
            );
            return;
          }
        }
      }
      setOtpVerified(true);
      setOtpInfoMessage('Mobile number verified via SMS OTP.');
      setTimeout(() => passwordInputRef.current?.focus(), 50);
    } finally {
      setOtpVerifyingBusy(false);
    }
  };

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (customerSubmitRef.current || customerAuthBusy) return;
    setErrorMessage(null);
    setCustomerStatusCard(null);
    setCustomerSignupNotice(null);
    const signupCountry = selectedCountry ?? globalCountry;

    if (customerMode === 'signup') {
      const cleanName = name.trim();
      const isEmailSignup = signupContactMode === 'email';
      const cleanEmail = isEmailSignup ? customerEmail.trim().toLowerCase() : '';
      const hasMobileInput = !isEmailSignup && mobile.trim().length > 0;
      const localDigits = hasMobileInput ? normalizeLocalDigits(mobile, signupCountry) : '';
      if (cleanName.length < 2) {
        setErrorMessage('Please enter your full name.');
        return;
      }
      if (isEmailSignup) {
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          setErrorMessage('Please enter a valid email address.');
          return;
        }
      } else {
        if (!hasMobileInput || localDigits.length < 6) {
          setErrorMessage('Please enter a valid mobile number.');
          return;
        }
        const signupPhoneCheck = validatePhoneMatchesCountry(mobile, signupCountry.code);
        if (!signupPhoneCheck.ok) {
          setErrorMessage(COUNTRY_PHONE_MISMATCH_ERROR);
          return;
        }
      }
      if (!password || password.length < 6) {
        setErrorMessage('Password must be at least 6 characters.');
        return;
      }
    }

    if (customerMode === 'login') {
      if (!mobile.trim()) {
        setErrorMessage(
          loginIdentifierMode === 'email'
            ? 'Please enter your email address.'
            : 'Please enter your mobile number.'
        );
        return;
      }
      if (!password) {
        setErrorMessage('Please enter your password.');
        return;
      }
    }

    customerSubmitRef.current = true;
    setCustomerAuthBusy(true);
    setCustomerAuthSuccess(false);
    try {
      if (customerMode === 'signup') {
        const isEmailSignup = signupContactMode === 'email';
        const cleanEmail = isEmailSignup ? customerEmail.trim().toLowerCase() : '';
        const cleanName = name.trim();
        const signupMobileRaw = isEmailSignup ? '' : mobile;
        const signupDigits = signupMobileRaw.trim()
          ? normalizeLocalDigits(signupMobileRaw, signupCountry)
          : '';
        const fullMobileForFirestore =
          signupDigits.length >= 6
            ? signupMobileRaw.trim().startsWith('+')
              ? signupMobileRaw.trim()
              : `${signupCountry.dialCode} ${signupDigits}`
            : '';
        const firestoreCountryName =
          signupCountry.code.toUpperCase() === 'AE' ? 'UAE' : signupCountry.name;

        const localConflict = findDuplicateAccountConflict({
          country: signupCountry,
          mobile: signupDigits.length >= 6 ? signupMobileRaw : undefined,
          email: cleanEmail || undefined,
        });
        if (localConflict.conflict) {
          setErrorMessage(localConflict.error || ALREADY_REGISTERED_ERROR);
          return;
        }

        const serverAvail = await checkAccountAvailabilityViaServer({
          mobile: fullMobileForFirestore || undefined,
          email: cleanEmail || undefined,
          countryCode: signupCountry.code,
          dialCode: signupCountry.dialCode,
        });
        if (!serverAvail.ok) {
          setErrorMessage(serverAvail.error || ALREADY_REGISTERED_ERROR);
          return;
        }

        const resolvedProfileAsset =
          custProfilePhoto ||
          (photoPreview ? { url: photoPreview, filePath: 'profile_photo.jpg' } : null);

        let fbUserUid = !isEmailSignup ? auth.currentUser?.uid || '' : '';
        let createdNewFirebaseUser = false;

        if (isEmailSignup && cleanEmail) {
          let fbSignUp = await signUpCustomerWithEmailPassword({
            email: cleanEmail,
            password,
            fullName: cleanName,
            mobileNumber: fullMobileForFirestore,
            country: firestoreCountryName,
            countryCode: signupCountry.code,
            currency: signupCountry.currency,
            photoUrl: resolvedProfileAsset?.firebaseUrl || resolvedProfileAsset?.url || photoPreview || undefined,
          });
          createdNewFirebaseUser = Boolean(fbSignUp.createdNewUser);
          // Recover orphaned Firebase Auth accounts when SQLite + local confirmed email isn't registered yet
          if (!fbSignUp.ok && fbSignUp.errorCode === 'auth/email-already-in-use') {
            const orphanRecover = await signInCustomerWithEmailPassword(cleanEmail, password);
            if (orphanRecover.ok && orphanRecover.user) {
              fbSignUp = { ok: true, user: orphanRecover.user, createdNewUser: false };
              createdNewFirebaseUser = false;
            } else {
              setErrorMessage(
                'This Gmail is already registered in Google/Firebase. Please switch to Log In with your password, tap Continue with Google, or use Forgot Password.'
              );
              return;
            }
          }
          if (!fbSignUp.ok || !fbSignUp.user) {
            setErrorMessage(fbSignUp.error || 'Could not create customer account.');
            return;
          }
          fbUserUid = fbSignUp.user.uid;
        }

        const custDocUrlsMap: Record<string, string> = {};
        const docRecordsToSync: Array<{
          docKey: string;
          documentName: string;
          label: string;
          serviceId: string;
          storagePath: string;
          downloadUrl: string;
          firebaseLinked: boolean;
          status: 'approved';
        }> = [];
        const targetOwnerId = fbUserUid;
        const slotsToProcess: Array<{
          docKey: string;
          label: string;
          asset: UploadedMediaAsset | null;
        }> = [
          { docKey: 'profile_photo', label: 'Profile Photo', asset: resolvedProfileAsset },
          { docKey: 'emirates_id_front', label: 'ID Front Photo', asset: custIdFront },
          { docKey: 'emirates_id_back', label: 'ID Back Photo', asset: custIdBack },
          { docKey: 'passport_photo', label: 'Passport Photo', asset: custPassportPhoto },
          { docKey: 'driving_license_or_visa', label: 'Driving License / Visa Photo', asset: custDlOrVisaPhoto },
          { docKey: 'live_selfie', label: 'Selfie with ID', asset: custSelfiePhoto },
        ];
        for (const entry of slotsToProcess) {
          const url = (entry.asset?.firebaseUrl || entry.asset?.url || '').trim();
          if (url) {
            custDocUrlsMap[entry.docKey] = url;
            docRecordsToSync.push({
              docKey: entry.docKey,
              documentName: `${entry.docKey}.jpg`,
              label: entry.label,
              serviceId: 'customer',
              storagePath: entry.asset?.storagePath || `users/${targetOwnerId}/customer/${entry.docKey}.jpg`,
              downloadUrl: url,
              firebaseLinked: url.startsWith('https://') || url.startsWith('/uploads/') || url.includes('/uploads/'),
              status: 'approved',
            });
          }
        }

        const cleanCity = custCity.trim();
        const customerDocsPayload = {
          ...(cleanCity ? { city: cleanCity } : {}),
          ...(custIdNumber.trim() ? { idNumber: custIdNumber.trim() } : {}),
          ...(custIdExpiry.trim() ? { idExpiryDate: custIdExpiry.trim() } : {}),
          ...(resolvedProfileAsset ? { profilePhoto: resolvedProfileAsset } : {}),
          ...(custIdFront ? { idFrontPhoto: custIdFront } : {}),
          ...(custIdBack ? { idBackPhoto: custIdBack } : {}),
          ...(custPassportPhoto ? { passportPhoto: custPassportPhoto } : {}),
          ...(custDlOrVisaPhoto ? { drivingLicenseOrVisaPhoto: custDlOrVisaPhoto } : {}),
          ...(custSelfiePhoto ? { selfiePhoto: custSelfiePhoto } : {}),
          ...(Object.keys(custDocUrlsMap).length > 0 ? { documents: custDocUrlsMap } : {}),
          otpVerified,
          source: 'app',
        };

        const reg = registerCustomer(
          signupCountry,
          cleanName,
          signupMobileRaw,
          password,
          resolvedProfileAsset?.url || photoPreview || undefined,
          fbUserUid || undefined,
          cleanEmail || undefined,
          customerDocsPayload
        );
        if (!reg.ok) {
          if (createdNewFirebaseUser && fbUserUid) {
            await rollbackNewlyCreatedFirebaseUser(fbUserUid);
          }
          setErrorMessage(reg.error);
          return;
        }

        const accountId = reg.account.id;
        const accountName = reg.account.name;
        const accountMobile = reg.account.mobile;
        const accountCountry = reg.country;

        const srvRes = await registerCustomerViaServer({
          id: accountId,
          name: accountName,
          phone: accountMobile,
          email: cleanEmail || undefined,
          password,
          countryCode: accountCountry.code,
          customerCountry: accountCountry.name,
          customerCountryCode: accountCountry.dialCode,
          photoUrl: resolvedProfileAsset?.url || photoPreview || undefined,
          ...customerDocsPayload,
        });
        if (!srvRes.ok) {
          rollbackLocalCustomerAccount(accountId);
          if (createdNewFirebaseUser && fbUserUid) {
            await rollbackNewlyCreatedFirebaseUser(fbUserUid);
          }
          setErrorMessage(srvRes.error);
          return;
        }
        if (docRecordsToSync.length > 0) {
          void fetch(`/api/users/${encodeURIComponent(accountId)}/documents`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ documents: docRecordsToSync }),
          }).catch(() => {});
          void syncUserDocumentsMapToFirestore({
            userId: accountId,
            role: 'customer',
            documents: custDocUrlsMap,
          });
        }

        const cleanRefCode = signupReferralCode.trim().toUpperCase();
        if (cleanRefCode) {
          recordReferralActivityEvent({
            action: 'JOIN',
            senderReferralCode: cleanRefCode,
            joinerId: accountId,
            joinerRole: 'customer',
            joinerName: accountName,
            joinerPhone: accountMobile,
            joinerEmail: cleanEmail,
            joinerCountryCode: accountCountry.code,
            channel: 'Customer Signup',
          });
          try {
            window.localStorage.removeItem('smartdrive_pending_ref');
          } catch {
            // ignore
          }
          setSignupReferralCode('');
        }

        if (pendingService) {
          saveActiveServiceId(pendingService.id);
        }
        applyGlobalCountry(accountCountry);
        setCustomerAuthSuccess(true);
        setPassword('');
        setOtpVerified(false);
        setOtpSent(false);

        const activeSession: AuthSession = reg.ok
          ? reg.session
          : {
              activeRole: 'customer',
              customer: {
                id: accountId,
                name: accountName,
                mobile: accountMobile,
                email: cleanEmail,
                ...(cleanCity ? { city: cleanCity } : {}),
                ...(custIdNumber.trim() ? { idNumber: custIdNumber.trim() } : {}),
                countryCode: accountCountry.code,
                dialCode: accountCountry.dialCode,
                customerCountry: accountCountry.name,
                customerCountryCode: accountCountry.dialCode,
                currency: accountCountry.currency,
                ...(resolvedProfileAsset?.url || photoPreview
                  ? { photoUrl: resolvedProfileAsset?.url || photoPreview }
                  : {}),
              },
              partnersByService: {},
            };

        onSessionChange(
          activeSession,
          pendingService,
          pendingService
            ? `Account Auto-Approved ✓ Welcome ${accountName}! Opening ${pendingService.title} (${accountCountry.currency}).`
            : `Account Auto-Approved ✓ Welcome ${accountName} (${accountCountry.currency} active across all services).`
        );
        return;
      }

      const trimmedMobile = mobile.trim();
      const isEmailLogin = trimmedMobile.includes('@');
      const loginCountry = selectedCountry ?? globalCountry;
      if (!isEmailLogin) {
        const loginPhoneCheck = validatePhoneMatchesCountry(trimmedMobile, loginCountry.code);
        if (!loginPhoneCheck.ok) {
          setErrorMessage(COUNTRY_PHONE_MISMATCH_ERROR);
          return;
        }
      }

      let fbEmailLoginRes: Awaited<ReturnType<typeof signInCustomerWithEmailPassword>> | null = null;
      if (isEmailLogin) {
        fbEmailLoginRes = await signInCustomerWithEmailPassword(trimmedMobile, password);
      }

      const result = await authenticateCustomerViaServer({
        country: loginCountry,
        identifier: trimmedMobile,
        password,
      });

      if (!result.ok) {
        // Fallback/reconcile when Firebase Email Auth succeeded cleanly
        if (isEmailLogin && fbEmailLoginRes?.ok && fbEmailLoginRes.user) {
          const fbUser = fbEmailLoginRes.user;
          const fbDoc = fbEmailLoginRes.userData;
          const resolvedCountry =
            findCountryByCode(fbDoc?.countryCode || '') ?? loginCountry;
          await hydrateCustomersFromServer().catch(() => {});
          const fbIdToken = await fbUser.getIdToken().catch(() => '');
          let canonicalCustomerId = fbUser.uid;
          let serverName = fbDoc?.fullName || fbDoc?.name || fbUser.displayName || '';
          let serverPhone = fbDoc?.mobileNumber || fbDoc?.phoneNumber || fbUser.phoneNumber || '';
          let serverPhoto = fbDoc?.photoUrl || fbUser.photoURL || undefined;
          let serverCountry = resolvedCountry;
          if (fbIdToken) {
            const srvFbSync = await syncCustomerFirebaseLoginToServer({
              firebaseIdToken: fbIdToken,
              countryCode: resolvedCountry.code,
              name: serverName,
              phone: serverPhone || undefined,
              city: fbDoc?.country || undefined,
              photoUrl: serverPhoto,
              verifiedPassword: password,
            });
            if (!srvFbSync.ok) {
              setErrorMessage(srvFbSync.error);
              if (srvFbSync.approvalStatus) {
                setCustomerStatusCard({
                  status: srvFbSync.approvalStatus,
                  customerId: canonicalCustomerId,
                  name: serverName || trimmedMobile,
                  mobile: trimmedMobile,
                  rejectReason: srvFbSync.rejectReason,
                });
              }
              return;
            }
            if (srvFbSync.customer?.id) {
              canonicalCustomerId = srvFbSync.customer.id;
              serverName = srvFbSync.customer.name || serverName;
              serverPhone = srvFbSync.customer.mobile || serverPhone;
              serverPhoto = srvFbSync.customer.photoUrl || serverPhoto;
              if (srvFbSync.customer.countryCode) {
                serverCountry = findCountryByCode(srvFbSync.customer.countryCode) ?? serverCountry;
              }
            }
          }
          if (serverCountry.code && serverPhone && serverPhone.replace(/\D/g, '').length >= 6) {
            const storedFbCheck = validatePhoneMatchesCountry(serverPhone, serverCountry.code);
            if (!storedFbCheck.ok) {
              setErrorMessage(COUNTRY_PHONE_MISMATCH_ERROR);
              return;
            }
          }
          const linked = signInOrLinkCustomerFromFirebase({
            uid: canonicalCustomerId,
            name: serverName,
            email: fbUser.email || trimmedMobile,
            phone: serverPhone || undefined,
            photoUrl: serverPhoto,
            country: serverCountry,
          });
          if (!linked.ok) {
            setErrorMessage(linked.error);
            if (linked.approvalStatus && linked.account) {
              setCustomerStatusCard({
                status: linked.approvalStatus,
                customerId: linked.account.id,
                name: linked.account.name,
                mobile: linked.account.email || linked.account.mobile,
                rejectReason: linked.rejectReason,
              });
            }
            return;
          }
          if (fbDoc?.status === 'blocked' || fbDoc?.status === 'rejected') {
            setCustomerStatusCard({
              status: fbDoc.status,
              customerId: linked.account.id,
              name: linked.account.name,
              mobile: linked.account.email || linked.account.mobile,
            });
            return;
          }
          if (linked.session) {
            applyGlobalCountry(linked.country);
            setCustomerAuthSuccess(true);
            onSessionChange(
              linked.session,
              pendingService,
              `Signed in as ${linked.account.name} (${linked.country.currency}).`
            );
            return;
          }
        }

        const serverHasAccountGuidance =
          Boolean(result.error) &&
          (result.approvalStatus !== undefined ||
            result.error.toLowerCase().includes('no password set') ||
            result.error.toLowerCase().includes('rejected') ||
            result.error.toLowerCase().includes('blocked') ||
            result.error.toLowerCase().includes('incorrect password'));
        if (isEmailLogin && !serverHasAccountGuidance && fbEmailLoginRes && !fbEmailLoginRes.ok && fbEmailLoginRes.error) {
          setErrorMessage(fbEmailLoginRes.error);
          return;
        }

        setErrorMessage(result.error);
        if (result.approvalStatus && result.account) {
          const srvNotifs = await fetchServerNotificationsForAccount(result.account.id);
          const localNotifs = getCustomerNotifications(result.account.id);
          setCustIdNumber(result.account.idNumber || '');
          setCustIdExpiry(result.account.idExpiryDate || '');
          setCustIdFront(result.account.idFrontPhoto || null);
          setCustIdBack(result.account.idBackPhoto || null);
          setCustomerStatusCard({
            status: result.approvalStatus,
            customerId: result.account.id,
            autoVerified: result.account.autoVerified,
            name: result.account.name,
            mobile: result.account.email || result.account.mobile,
            rejectReason: result.rejectReason,
            notifications: (srvNotifs.length > 0 ? srvNotifs : localNotifs).slice(0, 4),
          });
        }
        return;
      }

      if (result.session.customer) {
        await ensureCustomerFirebaseAuthSession({
          name: result.session.customer.name,
          mobileNumber: result.session.customer.mobile,
          email: result.session.customer.email,
          password,
          country: result.country.code.toUpperCase() === 'AE' ? 'UAE' : result.country.name,
          countryCode: result.country.code,
          currency: result.country.currency,
          photoUrl: result.session.customer.photoUrl,
        });
      }

      if (pendingService) {
        saveActiveServiceId(pendingService.id);
      }
      applyGlobalCountry(result.country);
      setCustomerAuthSuccess(true);
      const customerName = result.session.customer?.name ?? 'Customer';
      onSessionChange(
        result.session,
        pendingService,
        pendingService
          ? `Welcome ${customerName}! Opening ${pendingService.title} (${result.country.currency}).`
          : `Signed in as ${customerName} (${result.country.currency} active across all services).`
      );
    } catch (err) {
      setErrorMessage(
        extractFriendlyErrorMessage(err, 'Unable to complete request. Please try again.')
      );
    } finally {
      customerSubmitRef.current = false;
      setCustomerAuthBusy(false);
    }
  };

  const handleCompleteGoogleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!googleCompleteProfile || completeProfileBusy) return;
    setErrorMessage(null);

    const cleanName = name.trim();
    const localDigits = normalizeLocalDigits(mobile);
    const activeCountry = selectedCountry ?? globalCountry;
    if (cleanName.length < 2) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (localDigits.length < 6) {
      setErrorMessage('Please enter a valid mobile number.');
      return;
    }
    const googlePhoneCheck = validatePhoneMatchesCountry(mobile, activeCountry.code);
    if (!googlePhoneCheck.ok) {
      setErrorMessage(COUNTRY_PHONE_MISMATCH_ERROR);
      return;
    }
    if (password && password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    const fullMobile = mobile.trim().startsWith('+')
      ? mobile.trim()
      : `${activeCountry.dialCode} ${localDigits}`;
    const firestoreCountryName =
      activeCountry.code.toUpperCase() === 'AE' ? 'UAE' : activeCountry.name;

    setCompleteProfileBusy(true);
    try {
      const localConflict = findDuplicateAccountConflict({
        country: activeCountry,
        mobile: fullMobile,
        email: googleCompleteProfile.email || undefined,
        excludeId: googleCompleteProfile.uid,
      });
      if (localConflict.conflict) {
        setErrorMessage(ALREADY_REGISTERED_ERROR);
        return;
      }
      const serverAvail = await checkAccountAvailabilityViaServer({
        mobile: fullMobile,
        email: googleCompleteProfile.email || undefined,
        countryCode: activeCountry.code,
        dialCode: activeCountry.dialCode,
        excludeId: googleCompleteProfile.uid,
      });
      if (!serverAvail.ok) {
        setErrorMessage(serverAvail.error || ALREADY_REGISTERED_ERROR);
        return;
      }

      const targetRole = googleCompleteProfile.role === 'partner' ? 'partner' : 'customer';
      const saveRes = await saveCompletedUserProfileInFirestore({
        uid: googleCompleteProfile.uid,
        fullName: cleanName,
        email: googleCompleteProfile.email || undefined,
        mobileNumber: fullMobile,
        country: firestoreCountryName,
        countryCode: activeCountry.code,
        currency: activeCountry.currency,
        role: targetRole,
        ...(targetRole === 'partner' && (googleCompleteProfile.serviceId || selectedPartnerService?.id)
          ? { serviceId: googleCompleteProfile.serviceId || selectedPartnerService?.id }
          : {}),
        status: 'approved',
        photoUrl: googleCompleteProfile.photoUrl,
      }).catch((err): { ok: boolean; error?: string } => {
        console.warn('[AuthGateModal] Non-blocking profile save warning:', err);
        return { ok: true, error: undefined };
      });
      if (!saveRes.ok) {
        console.warn('[AuthGateModal] Continuing despite non-blocking users/{uid} warning:', saveRes.error);
      }

      const custDocUrlsMap: Record<string, string> = {};
      const docRecordsToSync: Array<{
        docKey: string;
        documentName: string;
        label: string;
        serviceId: string;
        storagePath: string;
        downloadUrl: string;
        firebaseLinked: boolean;
        status: 'approved';
      }> = [];
      const googleSlots: Array<{ docKey: string; label: string; asset: UploadedMediaAsset | null }> = [
        { docKey: 'profile_photo', label: 'Profile Photo', asset: custProfilePhoto },
        { docKey: 'emirates_id_front', label: 'ID Front Photo', asset: custIdFront },
        { docKey: 'emirates_id_back', label: 'ID Back Photo', asset: custIdBack },
        { docKey: 'passport_photo', label: 'Passport Photo', asset: custPassportPhoto },
        { docKey: 'driving_license_or_visa', label: 'Driving License / Visa Photo', asset: custDlOrVisaPhoto },
        { docKey: 'live_selfie', label: 'Selfie with ID', asset: custSelfiePhoto },
      ];
      for (const entry of googleSlots) {
        const url = (entry.asset?.firebaseUrl || entry.asset?.url || '').trim();
        if (url) {
          custDocUrlsMap[entry.docKey] = url;
          docRecordsToSync.push({
            docKey: entry.docKey,
            documentName: `${entry.docKey}.jpg`,
            label: entry.label,
            serviceId: 'customer',
            storagePath: entry.asset?.storagePath || `users/${googleCompleteProfile.uid}/customer/${entry.docKey}.jpg`,
            downloadUrl: url,
            firebaseLinked: url.startsWith('https://') || url.startsWith('/uploads/') || url.includes('/uploads/'),
            status: 'approved',
          });
        }
      }
      const cleanCity = custCity.trim();
      const googleDocsPayload = {
        ...(cleanCity ? { city: cleanCity } : {}),
        ...(custIdNumber.trim() ? { idNumber: custIdNumber.trim() } : {}),
        ...(custIdExpiry.trim() ? { idExpiryDate: custIdExpiry.trim() } : {}),
        ...(custProfilePhoto ? { profilePhoto: custProfilePhoto } : {}),
        ...(custIdFront ? { idFrontPhoto: custIdFront } : {}),
        ...(custIdBack ? { idBackPhoto: custIdBack } : {}),
        ...(custPassportPhoto ? { passportPhoto: custPassportPhoto } : {}),
        ...(custDlOrVisaPhoto ? { drivingLicenseOrVisaPhoto: custDlOrVisaPhoto } : {}),
        ...(custSelfiePhoto ? { selfiePhoto: custSelfiePhoto } : {}),
        ...(Object.keys(custDocUrlsMap).length > 0 ? { documents: custDocUrlsMap } : {}),
      };

      let linked = signInOrLinkCustomerFromFirebase({
        uid: googleCompleteProfile.uid,
        name: cleanName,
        email: googleCompleteProfile.email || undefined,
        phone: fullMobile,
        photoUrl: custProfilePhoto?.url || googleCompleteProfile.photoUrl,
        city: cleanCity || undefined,
        customerDocs: googleDocsPayload,
        country: activeCountry,
      });

      if (!linked.ok) {
        setGoogleCompleteProfile(null);
        setErrorMessage(linked.error);
        if (linked.approvalStatus && linked.account) {
          setCustomerStatusCard({
            status: linked.approvalStatus,
            name: cleanName,
            mobile: googleCompleteProfile.email || fullMobile,
            rejectReason: linked.rejectReason,
          });
        }
        return;
      }

      if (password) {
        const regSrv = await registerCustomerViaServer({
          id: linked.account.id,
          name: cleanName,
          phone: fullMobile,
          email: googleCompleteProfile.email || undefined,
          password,
          countryCode: activeCountry.code,
          customerCountry: activeCountry.name,
          customerCountryCode: activeCountry.dialCode,
          photoUrl: custProfilePhoto?.url || googleCompleteProfile.photoUrl,
          source: 'google',
          ...googleDocsPayload,
        });
        if (!regSrv.ok) {
          rollbackLocalCustomerAccount(linked.account.id);
          setErrorMessage(regSrv.error);
          return;
        }
      }

      const srvCustomer = await syncCustomerAccountToServer({
        id: linked.account.id,
        name: cleanName,
        mobile: fullMobile,
        email: googleCompleteProfile.email || undefined,
        photoUrl: custProfilePhoto?.url || googleCompleteProfile.photoUrl,
        countryCode: activeCountry.code,
        approvalStatus: linked.account.approvalStatus || 'approved',
        autoVerified: linked.account.autoVerified ?? true,
        otpVerified: true,
        source: 'google',
        ...googleDocsPayload,
        createdAt: linked.account.createdAt,
      });

      if (docRecordsToSync.length > 0) {
        void fetch(`/api/users/${encodeURIComponent(linked.account.id)}/documents`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ documents: docRecordsToSync }),
        }).catch(() => {});
        void syncUserDocumentsMapToFirestore({
          userId: linked.account.id,
          role: 'customer',
          documents: custDocUrlsMap,
        });
      }

      if (srvCustomer?.approvalStatus && srvCustomer.approvalStatus !== linked.account.approvalStatus) {
        linked = signInOrLinkCustomerFromFirebase({
          uid: linked.account.id,
          name: cleanName,
          email: googleCompleteProfile.email || linked.account.email,
          phone: fullMobile,
          photoUrl: custProfilePhoto?.url || googleCompleteProfile.photoUrl || linked.account.photoUrl,
          city: cleanCity || undefined,
          customerDocs: googleDocsPayload,
          country: activeCountry,
        });
      }

      setGoogleCompleteProfile(null);
      applyGlobalCountry(activeCountry);

      if (!linked.ok) {
        setErrorMessage(linked.error);
        if (linked.approvalStatus) {
          setCustomerStatusCard({
            status: linked.approvalStatus,
            name: cleanName,
            mobile: googleCompleteProfile.email || fullMobile,
            rejectReason: linked.rejectReason,
          });
        }
        return;
      }

      if (!linked.session) {
        setErrorMessage('Could not start customer session. Please try again.');
        return;
      }

      const cleanRefCode = signupReferralCode.trim().toUpperCase();
      if (cleanRefCode) {
        recordReferralActivityEvent({
          action: 'JOIN',
          senderReferralCode: cleanRefCode,
          joinerId: linked.account?.id || googleCompleteProfile.uid,
          joinerRole: googleCompleteProfile.role === 'partner' ? 'partner' : 'customer',
          joinerName: cleanName,
          joinerPhone: fullMobile,
          joinerEmail: googleCompleteProfile.email || undefined,
          joinerCountryCode: activeCountry.code,
          channel: 'Google Profile Signup',
        });
        try {
          window.localStorage.removeItem('smartdrive_pending_ref');
        } catch {
          // ignore
        }
        setSignupReferralCode('');
      }

      if (pendingService) {
        saveActiveServiceId(pendingService.id);
      }
      onSessionChange(
        linked.session,
        pendingService,
        pendingService
          ? `Account Auto-Approved ✓ Welcome ${cleanName}! Opening ${pendingService.title}.`
          : `Account Auto-Approved ✓ Welcome ${cleanName} · Profile complete.`
      );
    } catch (err) {
      setErrorMessage(
        extractFriendlyErrorMessage(err, 'Could not complete profile. Please try again.')
      );
    } finally {
      setCompleteProfileBusy(false);
    }
  };

  const completeGoogleCustomerUser = async (user: User) => {
    const targetCountry = selectedCountry ?? globalCountry;
    await hydrateCustomersFromServer().catch(() => {});
    const syncRes = await syncOrCreateGoogleUserDoc(user, 'customer', {
      country: targetCountry.code.toUpperCase() === 'AE' ? 'UAE' : targetCountry.name,
      countryCode: targetCountry.code,
      currency: targetCountry.currency,
    }).catch((err) => {
      console.warn('[AuthGateModal] Non-blocking Google customer profile sync warning:', err);
      return {
        ok: true,
        created: false,
        needsProfileCompletion: false,
        userData: undefined,
        error: undefined as string | undefined,
      };
    });
    if (!syncRes.ok) {
      console.warn('[AuthGateModal] Continuing Google customer login despite profile sync warning:', syncRes.error);
    }

    if (syncRes.needsProfileCompletion) {
      setName(syncRes.userData?.fullName || user.displayName || '');
      setCustomerEmail(syncRes.userData?.email || user.email || '');
      setMobile(syncRes.userData?.mobileNumber || user.phoneNumber || '');
      setPassword('');
      setSelectedCountry(targetCountry);
      setGoogleCompleteProfile({
        uid: user.uid,
        email: syncRes.userData?.email || user.email || '',
        photoUrl: user.photoURL || undefined,
        role: 'customer',
      });
      return;
    }

    // Reconcile existing customer account by Email or UID on server BEFORE creating local session
    let canonicalCustId = user.uid;
    let resolvedCustName = syncRes.userData?.fullName || user.displayName || '';
    let resolvedCustEmail = syncRes.userData?.email || user.email || undefined;
    let resolvedCustPhone = syncRes.userData?.mobileNumber || user.phoneNumber || undefined;
    let resolvedCustPhoto = syncRes.userData?.photoUrl || user.photoURL || undefined;
    let resolvedCustCountry = targetCountry;

    const fbIdToken = await user.getIdToken().catch(() => '');
    if (fbIdToken) {
      const srvFbSync = await syncCustomerFirebaseLoginToServer({
        firebaseIdToken: fbIdToken,
        countryCode: targetCountry.code,
        name: resolvedCustName || undefined,
        phone: resolvedCustPhone || undefined,
        photoUrl: resolvedCustPhoto || undefined,
      });
      if (!srvFbSync.ok) {
        setErrorMessage(srvFbSync.error);
        if (srvFbSync.approvalStatus) {
          setCustomerStatusCard({
            status: srvFbSync.approvalStatus,
            name: resolvedCustName || resolvedCustEmail || 'Customer',
            mobile: resolvedCustEmail || resolvedCustPhone || '',
            rejectReason: srvFbSync.rejectReason,
          });
        }
        return;
      }
      if (srvFbSync.customer?.id) {
        canonicalCustId = srvFbSync.customer.id;
        resolvedCustName = srvFbSync.customer.name || resolvedCustName;
        resolvedCustEmail = srvFbSync.customer.email || resolvedCustEmail;
        resolvedCustPhone = srvFbSync.customer.mobile || resolvedCustPhone;
        resolvedCustPhoto = srvFbSync.customer.photoUrl || resolvedCustPhoto;
        if (srvFbSync.customer.countryCode) {
          resolvedCustCountry = findCountryByCode(srvFbSync.customer.countryCode) ?? resolvedCustCountry;
        }
      }
    }

    let linked = signInOrLinkCustomerFromFirebase({
      uid: canonicalCustId,
      name: resolvedCustName,
      email: resolvedCustEmail,
      phone: resolvedCustPhone,
      photoUrl: resolvedCustPhoto,
      country: resolvedCustCountry,
    });

    if (!linked.ok) {
      setErrorMessage(linked.error);
      if (linked.approvalStatus && linked.account) {
        setCustomerStatusCard({
          status: linked.approvalStatus,
          name: linked.account.name,
          mobile: linked.account.email || linked.account.mobile,
          rejectReason: linked.rejectReason,
        });
      }
      return;
    }

    const srvCustomer = await syncCustomerAccountToServer({
      id: linked.account.id,
      name: linked.account.name,
      mobile: linked.account.mobile,
      email: linked.account.email,
      photoUrl: linked.account.photoUrl,
      countryCode: linked.account.countryCode,
      approvalStatus: linked.account.approvalStatus || 'approved',
      autoVerified: linked.account.autoVerified ?? true,
      otpVerified: true,
      source: 'google',
      createdAt: linked.account.createdAt,
    });

    // Re-evaluate local link if server holds an updated Admin approval/rejection status
    if (srvCustomer?.approvalStatus && srvCustomer.approvalStatus !== linked.account.approvalStatus) {
      linked = signInOrLinkCustomerFromFirebase({
        uid: linked.account.id,
        name: resolvedCustName || linked.account.name,
        email: resolvedCustEmail || linked.account.email,
        phone: resolvedCustPhone || linked.account.mobile,
        photoUrl: resolvedCustPhoto || linked.account.photoUrl,
        country: resolvedCustCountry,
      });
    }

    if (!linked.ok) {
      setErrorMessage(linked.error);
      if (linked.approvalStatus && linked.account) {
        setCustomerStatusCard({
          status: linked.approvalStatus,
          name: linked.account.name,
          mobile: linked.account.email || linked.account.mobile,
          rejectReason: linked.rejectReason,
        });
      }
      return;
    }

    applyGlobalCountry(linked.country);
    if (!linked.session) {
      setErrorMessage('Could not start customer session. Please try again.');
      return;
    }

    if (pendingService) {
      saveActiveServiceId(pendingService.id);
    }
    const customerName = linked.session.customer?.name ?? 'Customer';
    onSessionChange(
      linked.session,
      pendingService,
      pendingService
        ? `Signed in with Google (${customerName}). Opening ${pendingService.title} with Live Sync.`
        : `Signed in with Google (${customerName}) · Real-time cross-device booking active.`
    );
  };

  const completeGooglePartnerUser = async (user: User, service: ServiceItem) => {
    const targetCountry = selectedCountry ?? globalCountry;
    await hydratePartnerRegistrationsFromServer().catch(() => {});
    const syncRes = await syncOrCreateGoogleUserDoc(user, 'partner', {
      country: targetCountry.code.toUpperCase() === 'AE' ? 'UAE' : targetCountry.name,
      countryCode: targetCountry.code,
      currency: targetCountry.currency,
      serviceId: service.id,
    }).catch((err) => {
      console.warn('[AuthGateModal] Non-blocking Google partner profile sync warning:', err);
      return {
        ok: true,
        created: false,
        needsProfileCompletion: false,
        userData: undefined,
        error: undefined as string | undefined,
      };
    });
    if (!syncRes.ok) {
      console.warn('[AuthGateModal] Continuing Google partner login despite profile sync warning:', syncRes.error);
    }

    let canonicalPartnerId = user.uid;
    let resolvedService = service;
    let resolvedPartnerName = syncRes.userData?.fullName || user.displayName || '';
    let resolvedPartnerEmail = syncRes.userData?.email || user.email || undefined;
    let resolvedPartnerPhone = syncRes.userData?.mobileNumber || user.phoneNumber || undefined;
    let resolvedPartnerPhoto = syncRes.userData?.photoUrl || user.photoURL || undefined;
    let resolvedPartnerCountry = targetCountry;

    const fbIdToken = await user.getIdToken().catch(() => '');
    if (fbIdToken) {
      const srvPartnerSync = await syncPartnerFirebaseLoginToServer({
        firebaseIdToken: fbIdToken,
        serviceId: service.id,
        countryCode: targetCountry.code,
        name: resolvedPartnerName || undefined,
        phone: resolvedPartnerPhone || undefined,
        photoUrl: resolvedPartnerPhoto || undefined,
      });
      if (!srvPartnerSync.ok) {
        setErrorMessage(srvPartnerSync.error);
        if (srvPartnerSync.approvalStatus && srvPartnerSync.partner) {
          setPartnerStatusCard({
            status: srvPartnerSync.approvalStatus,
            partnerId: srvPartnerSync.partner.id || user.uid,
            partnerName: srvPartnerSync.partner.name || resolvedPartnerName || 'Partner',
            mobile: srvPartnerSync.partner.email || srvPartnerSync.partner.mobile || '',
            serviceTitle: service.title,
            rejectReason: srvPartnerSync.rejectReason,
            docStatuses: [],
          });
        }
        return;
      }
      if (srvPartnerSync.partner?.id) {
        canonicalPartnerId = srvPartnerSync.partner.id;
        resolvedPartnerName = srvPartnerSync.partner.name || resolvedPartnerName;
        resolvedPartnerEmail = srvPartnerSync.partner.email || resolvedPartnerEmail;
        resolvedPartnerPhone = srvPartnerSync.partner.mobile || resolvedPartnerPhone;
        resolvedPartnerPhoto = srvPartnerSync.partner.photoUrl || resolvedPartnerPhoto;
        if (srvPartnerSync.partner.countryCode) {
          resolvedPartnerCountry =
            findCountryByCode(srvPartnerSync.partner.countryCode) ?? resolvedPartnerCountry;
        }
        if (srvPartnerSync.partner.serviceId) {
          resolvedService =
            findPartnerServiceById(srvPartnerSync.partner.serviceId) || resolvedService;
        }
      }
    }

    const linked = signInOrLinkPartnerFromFirebase({
      uid: canonicalPartnerId,
      serviceId: resolvedService.id,
      name: resolvedPartnerName,
      email: resolvedPartnerEmail,
      phone: resolvedPartnerPhone,
      photoUrl: resolvedPartnerPhoto,
      country: resolvedPartnerCountry,
    });
    if (!linked.ok) {
      setErrorMessage(linked.error);
      if (linked.approvalStatus && linked.account) {
        setPartnerStatusCard({
          status: linked.approvalStatus,
          partnerId: linked.account.id,
          partnerName: linked.account.name,
          mobile: linked.account.email || linked.account.mobile,
          serviceTitle: resolvedService.title,
          rejectReason: linked.rejectReason,
          docStatuses: [],
        });
      }
      return;
    }

    const rawStatus = linked.account.approvalStatus || 'approved';
    const status =
      rawStatus === 'rejected' ||
      rawStatus === 'blocked' ||
      rawStatus === 'cancelled' ||
      rawStatus === 'suspended'
        ? rawStatus
        : 'approved';
    syncRegisteredPartnerToAdminPanel(linked.account);
    if (linked.account.serviceId === 'delivery') {
      syncDeliveryRiderFromPartnerAccount(linked.account);
    }
    syncPartnerAccountToServer({
      id: linked.account.id,
      serviceId: linked.account.serviceId,
      name: linked.account.name,
      phone: linked.account.mobile,
      email: linked.account.email,
      photoUrl: linked.account.photoUrl,
      countryCode: linked.account.countryCode,
      vehicleDetails: linked.account.vehicleDetails,
      registrationProfile: linked.account.registrationProfile,
      approvalStatus: status,
      isOnline: status === 'approved',
    });
    applyGlobalCountry(linked.country);

    if (!linked.session) {
      setErrorMessage('Could not start partner session. Please try again.');
      return;
    }

    await upsertPartnerDirectoryToFirestore({
      partnerId: linked.account.id,
      serviceId: linked.account.serviceId,
      name: linked.account.name,
      countryCode: linked.account.countryCode,
      approvalStatus:
        status === 'blocked'
          ? 'suspended'
          : status === 'cancelled'
            ? 'rejected'
            : status,
      isOnline: status === 'approved',
    });
    saveActiveServiceId(resolvedService.id);
    onSessionChange(
      linked.session,
      resolvedService,
      `${resolvedService.title} Partner - Welcome Back`
    );
  };

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void (async () => {
      const redir = await consumePendingGoogleRedirectResult();
      if (!active || !redir.pending) return;
      if (redir.context?.target !== 'customer' && redir.context?.target !== 'partner') return;
      if (!redir.ok || !redir.user) {
        if (redir.error) {
          setErrorMessage(redir.error);
          if (redir.errorCode === 'auth/unauthorized-domain') {
            setUnauthorizedDomainHelp(getFirebaseAuthorizedDomainsInfo());
          }
        }
        return;
      }
      setGoogleAuthBusy(true);
      try {
        if (redir.context.target === 'partner') {
          const targetSvc =
            findPartnerServiceById(redir.context.serviceId) ?? selectedPartnerService ?? pendingService;
          if (targetSvc) {
            await completeGooglePartnerUser(redir.user, targetSvc);
          } else {
            setErrorMessage('Please select your partner service to complete Google sign-in.');
          }
        } else {
          await completeGoogleCustomerUser(redir.user);
        }
      } catch (err) {
        if (active) {
          setErrorMessage(extractFriendlyErrorMessage(err, 'Google sign-in failed.'));
        }
      } finally {
        if (active) setGoogleAuthBusy(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleGoogleCustomerAuth = async () => {
    setErrorMessage(null);
    setCustomerStatusCard(null);
    setCustomerSignupNotice(null);
    setUnauthorizedDomainHelp(null);
    setCopiedDomain(false);
    setGoogleAuthBusy(true);
    try {
      const res = await signInWithGooglePopup({ target: 'customer' });
      if (res.redirected) return;
      if (!res.ok || !res.user) {
        setErrorMessage(res.error || 'Google sign-in failed.');
        if (res.errorCode === 'auth/unauthorized-domain') {
          setUnauthorizedDomainHelp(getFirebaseAuthorizedDomainsInfo());
        }
        return;
      }
      await completeGoogleCustomerUser(res.user);
    } catch (err) {
      setErrorMessage(extractFriendlyErrorMessage(err, 'Google sign-in failed.'));
    } finally {
      setGoogleAuthBusy(false);
    }
  };

  const handleGooglePartnerAuth = async () => {
    if (!selectedPartnerService) return;
    setErrorMessage(null);
    setUnauthorizedDomainHelp(null);
    setCopiedDomain(false);
    setPartnerStatusCard(null);
    setGoogleAuthBusy(true);
    try {
      const res = await signInWithGooglePopup({
        target: 'partner',
        serviceId: selectedPartnerService.id,
      });
      if (res.redirected) return;
      if (!res.ok || !res.user) {
        setErrorMessage(res.error || 'Google sign-in failed.');
        if (res.errorCode === 'auth/unauthorized-domain') {
          setUnauthorizedDomainHelp(getFirebaseAuthorizedDomainsInfo());
        }
        return;
      }
      await completeGooglePartnerUser(res.user, selectedPartnerService);
    } catch (err) {
      setErrorMessage(extractFriendlyErrorMessage(err, 'Google sign-in failed.'));
    } finally {
      setGoogleAuthBusy(false);
    }
  };

  const handlePartnerRegistrationSubmit = async (payload: {
    name: string;
    mobile: string;
    whatsappNumber?: string;
    password: string;
    photoUrl: string;
    photoFilePath: string;
    registrationProfile: PartnerRegistrationProfile;
  }): Promise<boolean> => {
    setErrorMessage(null);
    if (!selectedPartnerService) return false;

    let registeredAccountId = '';
    try {
      const targetCountry = selectedCountry ?? globalCountry;
      const regPhoneCheck = validatePhoneMatchesCountry(payload.mobile, targetCountry.code);
      if (!regPhoneCheck.ok) {
        setErrorMessage(COUNTRY_PHONE_MISMATCH_ERROR);
        return false;
      }
      const srvAvail = await checkAccountAvailabilityViaServer({
        mobile: payload.mobile,
        email: payload.registrationProfile?.email,
        countryCode: targetCountry.code,
        dialCode: targetCountry.dialCode,
      });
      if (!srvAvail.ok) {
        setErrorMessage(srvAvail.error || ALREADY_REGISTERED_ERROR);
        return false;
      }

      const fullPartnerMobile = payload.mobile.trim().startsWith('+')
        ? payload.mobile.trim()
        : `${targetCountry.dialCode} ${normalizeLocalDigits(payload.mobile, targetCountry)}`;
      const fbPartnerSync = await ensurePartnerFirebaseAuthAndSaveUserDoc({
        name: payload.name,
        mobileNumber: fullPartnerMobile,
        email: payload.registrationProfile?.email,
        password: payload.password,
        country: targetCountry.code.toUpperCase() === 'AE' ? 'UAE' : targetCountry.name,
        countryCode: targetCountry.code,
        currency: targetCountry.currency,
        serviceId: selectedPartnerService.id,
        photoUrl: payload.photoUrl,
        status: 'approved',
      });
      if (!fbPartnerSync.ok && payload.registrationProfile?.email) {
        setErrorMessage(
          fbPartnerSync.error || 'Could not authenticate Gmail for partner registration.'
        );
        return false;
      }

      const result = registerPartner(
        selectedPartnerService.id,
        targetCountry,
        payload.name,
        payload.mobile,
        payload.password,
        payload.photoUrl,
        undefined,
        payload.registrationProfile,
        payload.photoFilePath,
        fbPartnerSync.uid || auth.currentUser?.uid
      );

      if (!result.ok) {
        setErrorMessage(result.error);
        return false;
      }

      registeredAccountId = result.account.id;
      let syncedRegistrationProfile = result.account.registrationProfile;
      let resolvedAccount = result.account;
      if (syncedRegistrationProfile) {
        // Prepare document paths & statuses instantaneously without blocking Create Account
        const fastDocs = preparePartnerDocumentsLocalFast({
          partnerId: result.account.id,
          serviceId: result.account.serviceId,
          registrationProfile: syncedRegistrationProfile,
          photoUrl: result.account.photoUrl,
        });
        syncedRegistrationProfile = fastDocs.updatedProfile;
        resolvedAccount = {
          ...result.account,
          photoUrl: syncedRegistrationProfile.selfiePhoto?.url || result.account.photoUrl,
          photoFilePath:
            syncedRegistrationProfile.selfiePhoto?.storagePath ||
            syncedRegistrationProfile.selfiePhoto?.filePath ||
            result.account.photoFilePath,
          registrationProfile: syncedRegistrationProfile,
        };
        updatePartnerProfileAndDocs(result.account.id, syncedRegistrationProfile, {
          photoUrl: resolvedAccount.photoUrl,
        });

        const partnerDocsUrlMap: Record<string, string> = {};
        fastDocs.records.forEach((rec) => {
          if (rec.downloadUrl && !rec.downloadUrl.startsWith('data:')) {
            partnerDocsUrlMap[rec.docKey] = rec.downloadUrl;
          }
        });
        if (Object.keys(partnerDocsUrlMap).length > 0) {
          void syncUserDocumentsMapToFirestore({
            userId: resolvedAccount.id,
            role: 'partner',
            documents: partnerDocsUrlMap,
          });
        }
        void fetch(`/api/partners/${encodeURIComponent(resolvedAccount.id)}/documents`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceId: resolvedAccount.serviceId,
            documents: fastDocs.records,
            registrationProfile: syncedRegistrationProfile,
          }),
        }).catch(() => {});
        void syncAllPartnerDocumentsToFirebaseAndServer({
          partnerId: resolvedAccount.id,
          serviceId: resolvedAccount.serviceId,
          registrationProfile: syncedRegistrationProfile,
          photoUrl: resolvedAccount.photoUrl,
        }).then(({ records }) => {
          const updatedMap: Record<string, string> = {};
          records.forEach((rec) => {
            if (rec.downloadUrl && !rec.downloadUrl.startsWith('data:')) {
              updatedMap[rec.docKey] = rec.downloadUrl;
            }
          });
          if (Object.keys(updatedMap).length > 0) {
            void syncUserDocumentsMapToFirestore({
              userId: resolvedAccount.id,
              role: 'partner',
              documents: updatedMap,
            });
          }
        }).catch(() => {});
      }

      const srvRes = await registerPartnerViaServer({
        id: resolvedAccount.id,
        serviceId: resolvedAccount.serviceId,
        originalServiceId: resolvedAccount.serviceId,
        name: resolvedAccount.name,
        phone: resolvedAccount.mobile,
        whatsappNumber:
          resolvedAccount.whatsappNumber ||
          resolvedAccount.registrationProfile?.whatsappNumber ||
          payload.whatsappNumber ||
          resolvedAccount.mobile,
        email: resolvedAccount.email,
        password: payload.password,
        countryCode: resolvedAccount.countryCode,
        dialCode: resolvedAccount.dialCode,
        partnerCountry: resolvedAccount.partnerCountry || result.country.name,
        partnerCountryCode: resolvedAccount.partnerCountryCode || result.country.dialCode,
        partnerCity:
          resolvedAccount.partnerCity ||
          resolvedAccount.registrationProfile?.city ||
          resolvedAccount.registrationProfile?.driveDetails?.drivingCityArea ||
          '',
        currency: resolvedAccount.currency,
        photoUrl: resolvedAccount.photoUrl,
        city: resolvedAccount.registrationProfile?.city,
        area: resolvedAccount.registrationProfile?.area,
        vehicleDetails: resolvedAccount.vehicleDetails,
        registrationProfile: resolvedAccount.registrationProfile,
      });
      if (!srvRes.ok) {
        rollbackLocalPartnerAccount(resolvedAccount.id);
        setErrorMessage(srvRes.error);
        return false;
      }

      syncRegisteredPartnerToAdminPanel(resolvedAccount);
      const partnerRefCode = (
        payload.registrationProfile?.referralCode || signupReferralCode || ''
      )
        .trim()
        .toUpperCase();
      if (partnerRefCode) {
        recordReferralActivityEvent({
          action: 'JOIN',
          senderReferralCode: partnerRefCode,
          joinerId: resolvedAccount.id,
          joinerRole: 'partner',
          joinerName: resolvedAccount.name,
          joinerPhone: resolvedAccount.mobile,
          joinerEmail: resolvedAccount.email,
          joinerCountryCode: resolvedAccount.countryCode,
          channel: `Partner Signup (${resolvedAccount.serviceId})`,
        });
        try {
          window.localStorage.removeItem('smartdrive_pending_ref');
        } catch {
          // ignore
        }
        setSignupReferralCode('');
      }
      if (resolvedAccount.serviceId === 'delivery') {
        syncDeliveryRiderFromPartnerAccount(resolvedAccount);
      }
      syncPartnerAccountToServer({
        id: resolvedAccount.id,
        serviceId: resolvedAccount.serviceId,
        name: resolvedAccount.name,
        phone: resolvedAccount.mobile,
        whatsappNumber:
          resolvedAccount.whatsappNumber ||
          resolvedAccount.registrationProfile?.whatsappNumber ||
          payload.whatsappNumber ||
          resolvedAccount.mobile,
        email: resolvedAccount.email,
        photoUrl: resolvedAccount.photoUrl,
        countryCode: resolvedAccount.countryCode,
        vehicleDetails: resolvedAccount.vehicleDetails,
        registrationProfile: resolvedAccount.registrationProfile,
        approvalStatus: 'approved',
        isOnline: true,
      });

      // Background-sync any remaining non-Firebase doc photos without making the partner wait
      if (syncedRegistrationProfile) {
        void syncAllPartnerDocumentsToFirebaseAndServer({
          partnerId: resolvedAccount.id,
          serviceId: resolvedAccount.serviceId,
          registrationProfile: syncedRegistrationProfile,
          photoUrl: resolvedAccount.photoUrl,
        })
          .then((bgSynced) => {
            const nextPhoto =
              bgSynced.updatedProfile.selfiePhoto?.url || resolvedAccount.photoUrl;
            updatePartnerProfileAndDocs(resolvedAccount.id, bgSynced.updatedProfile, {
              photoUrl: nextPhoto,
            });
            syncPartnerAccountToServer({
              id: resolvedAccount.id,
              serviceId: resolvedAccount.serviceId,
              name: resolvedAccount.name,
              phone: resolvedAccount.mobile,
              email: resolvedAccount.email,
              photoUrl: nextPhoto,
              countryCode: resolvedAccount.countryCode,
              vehicleDetails: resolvedAccount.vehicleDetails,
              registrationProfile: bgSynced.updatedProfile,
              approvalStatus: 'approved',
              isOnline: true,
            });
          })
          .catch(() => {
            // non-fatal background sync
          });
      }

      const rp = resolvedAccount.registrationProfile;
      const explicitRegWa = (payload.whatsappNumber || rp?.whatsappNumber || '').trim();
      await upsertPartnerDirectoryToFirestore({
        partnerId: auth.currentUser?.uid || resolvedAccount.id,
        serviceId: resolvedAccount.serviceId,
        name: resolvedAccount.name,
        businessName: rp?.businessName || resolvedAccount.name,
        countryCode: resolvedAccount.countryCode || result.country.code,
        city: rp?.city || rp?.driveDetails?.drivingCityArea || '',
        area: rp?.area || '',
        ...(explicitRegWa ? { whatsappNumber: explicitRegWa, allowWhatsappWrite: true } : {}),
        isOnline: true,
        approvalStatus: 'approved',
      }).catch(() => false);
      ensurePartnerLiveQueueListeners(true);

      saveActiveServiceId(resolvedAccount.serviceId);
      applyGlobalCountry(result.country);
      setPartnerAuthSuccess(true);
      onSessionChange(
        result.session,
        selectedPartnerService,
        `${selectedPartnerService.title} Partner Account Active ✓ Welcome ${resolvedAccount.name}!`
      );
      return true;
    } catch (err) {
      if (registeredAccountId) {
        rollbackLocalPartnerAccount(registeredAccountId);
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not create partner account. Please try again.'
      );
      return false;
    }
  };

  const handlePartnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (partnerSubmitRef.current || partnerAuthBusy) return;
    setErrorMessage(null);
    setPartnerStatusCard(null);
    if (!selectedPartnerService) return;
    if (!mobile.trim()) {
      setErrorMessage('Please enter your Mobile Number or Email.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    partnerSubmitRef.current = true;
    setPartnerAuthBusy(true);
    setPartnerAuthSuccess(false);
    try {
      const trimmedPartnerId = mobile.trim();
      const isPartnerEmailLogin = trimmedPartnerId.includes('@');
      const resolvedLookupCountry = selectedCountry ?? globalCountry;
      if (!isPartnerEmailLogin) {
        const partnerPhoneCheck = validatePhoneMatchesCountry(
          trimmedPartnerId,
          resolvedLookupCountry.code
        );
        if (!partnerPhoneCheck.ok) {
          setErrorMessage(COUNTRY_PHONE_MISMATCH_ERROR);
          return;
        }
      }

      let fbPartnerEmailRes: Awaited<ReturnType<typeof signInCustomerWithEmailPassword>> | null = null;
      if (isPartnerEmailLogin) {
        fbPartnerEmailRes = await signInCustomerWithEmailPassword(trimmedPartnerId, password, 'partner');
      }

      const result = await authenticatePartnerViaServer({
        serviceId: selectedPartnerService.id,
        serviceTitle: selectedPartnerService.title,
        country: resolvedLookupCountry,
        identifier: mobile,
        password,
        getServiceTitleById,
      });

      if (!result.ok) {
        if (
          isPartnerEmailLogin &&
          fbPartnerEmailRes?.ok &&
          fbPartnerEmailRes.user &&
          !result.approvalStatus &&
          (!result.account || result.missingCredential)
        ) {
          const fbUser = fbPartnerEmailRes.user;
          const fbDoc = fbPartnerEmailRes.userData;
          if (!fbDoc?.role || fbDoc.role === 'partner' || fbDoc.role === 'driver') {
            await hydratePartnerRegistrationsFromServer().catch(() => {});
            let fbCountry = findCountryByCode(fbDoc?.countryCode || '') ?? resolvedLookupCountry;
            let canonicalPartnerId = fbUser.uid;
            let targetService = findPartnerServiceById(fbDoc?.serviceId || '') || selectedPartnerService;
            let resolvedName = fbDoc?.fullName || fbDoc?.name || fbUser.displayName || '';
            let resolvedPhone = fbDoc?.mobileNumber || fbDoc?.phoneNumber || fbUser.phoneNumber || '';
            let resolvedPhoto = fbDoc?.photoUrl || fbUser.photoURL || undefined;

            const fbIdToken = await fbUser.getIdToken().catch(() => '');
            if (fbIdToken) {
              const srvSync = await syncPartnerFirebaseLoginToServer({
                firebaseIdToken: fbIdToken,
                serviceId: targetService.id,
                countryCode: fbCountry.code,
                name: resolvedName || undefined,
                phone: resolvedPhone || undefined,
                photoUrl: resolvedPhoto || undefined,
                verifiedPassword: password,
              });
              if (!srvSync.ok) {
                setErrorMessage(srvSync.error);
                if (srvSync.approvalStatus && srvSync.partner) {
                  setPartnerStatusCard({
                    status: srvSync.approvalStatus,
                    partnerId: srvSync.partner.id || fbUser.uid,
                    partnerName: srvSync.partner.name || resolvedName || 'Partner',
                    mobile: srvSync.partner.email || srvSync.partner.mobile || '',
                    serviceTitle: targetService.title,
                    rejectReason: srvSync.rejectReason,
                    docStatuses: [],
                  });
                }
                return;
              }
              if (srvSync.partner?.id) {
                canonicalPartnerId = srvSync.partner.id;
                resolvedName = srvSync.partner.name || resolvedName;
                resolvedPhone = srvSync.partner.mobile || resolvedPhone;
                resolvedPhoto = srvSync.partner.photoUrl || resolvedPhoto;
                if (srvSync.partner.countryCode) {
                  fbCountry = findCountryByCode(srvSync.partner.countryCode) ?? fbCountry;
                }
                if (srvSync.partner.serviceId) {
                  targetService = findPartnerServiceById(srvSync.partner.serviceId) || targetService;
                }
              }
            }

            if (fbCountry.code && resolvedPhone && resolvedPhone.replace(/\D/g, '').length >= 6) {
              const storedPartnerFbCheck = validatePhoneMatchesCountry(resolvedPhone, fbCountry.code);
              if (!storedPartnerFbCheck.ok) {
                setErrorMessage(COUNTRY_PHONE_MISMATCH_ERROR);
                return;
              }
            }
            const fbLinked = signInOrLinkPartnerFromFirebase({
              uid: canonicalPartnerId,
              serviceId: targetService.id,
              name: resolvedName,
              email: fbUser.email || trimmedPartnerId,
              phone: resolvedPhone || undefined,
              photoUrl: resolvedPhoto,
              country: fbCountry,
            });
            if (fbLinked.ok && fbLinked.session) {
              syncRegisteredPartnerToAdminPanel(fbLinked.account);
              if (fbLinked.account.serviceId === 'delivery') {
                syncDeliveryRiderFromPartnerAccount(fbLinked.account);
              }
              syncPartnerAccountToServer({
                id: fbLinked.account.id,
                serviceId: fbLinked.account.serviceId,
                name: fbLinked.account.name,
                phone: fbLinked.account.mobile,
                email: fbLinked.account.email,
                photoUrl: fbLinked.account.photoUrl,
                countryCode: fbLinked.account.countryCode,
                approvalStatus: 'approved',
                isOnline: true,
              });
              await upsertPartnerDirectoryToFirestore({
                partnerId: fbLinked.account.id,
                serviceId: fbLinked.account.serviceId,
                name: fbLinked.account.name,
                countryCode: fbLinked.account.countryCode,
                isOnline: true,
                approvalStatus: 'approved',
              }).catch(() => false);
              ensurePartnerLiveQueueListeners(true);
              saveActiveServiceId(targetService.id);
              applyGlobalCountry(fbLinked.country);
              setPartnerAuthSuccess(true);
              onSessionChange(
                fbLinked.session,
                targetService,
                `${targetService.title} Partner - Welcome Back`
              );
              return;
            }
          }
        }
        if (result.account && result.country) {
          setSelectedCountry(result.country);
          applyGlobalCountry(result.country);
        }
        setErrorMessage(result.error);
        if (result.approvalStatus && result.account) {
          const srvNotifs = await fetchServerNotificationsForAccount(result.account.id);
          const localNotifs = getPartnerNotifications(result.account.id);
          const docStats = result.docStatuses ?? [];
          const firstFailed = docStats.find((d) => d.status === 'rejected');
          if (firstFailed) setResubmitTargetDocKey(firstFailed.id);
          setPartnerStatusCard({
            status: result.approvalStatus,
            autoVerified: result.account.autoVerified,
            serviceId: result.account.serviceId,
            partnerId: result.account.id,
            partnerName: result.account.name,
            mobile: result.account.mobile,
            serviceTitle: selectedPartnerService.title,
            rejectReason: result.rejectReason,
            moreDocsRequestNote: result.moreDocsRequestNote,
            requestedDocs: result.requestedDocs,
            docStatuses: docStats,
            notifications: (srvNotifs.length > 0 ? srvNotifs : localNotifs).slice(0, 4),
          });
        }
        return;
      }

      if (result.account) {
        const rp = result.account.registrationProfile;
        await ensurePartnerFirebaseAuthAndSaveUserDoc({
          name: result.account.name,
          mobileNumber: result.account.mobile,
          email: result.account.email,
          password,
          country:
            (result.account.countryCode || result.country.code).toUpperCase() === 'AE'
              ? 'UAE'
              : result.country.name,
          countryCode: result.account.countryCode || result.country.code,
          currency: result.account.currency || result.country.currency,
          serviceId: result.account.serviceId,
          photoUrl: result.account.photoUrl,
          status: 'approved',
        });
        if (result.account.serviceId === 'delivery') {
          syncDeliveryRiderFromPartnerAccount(result.account);
        }
        await upsertPartnerDirectoryToFirestore({
          partnerId: auth.currentUser?.uid || result.account.id,
          serviceId: result.account.serviceId,
          name: result.account.name,
          businessName: rp?.businessName || result.account.name,
          countryCode: result.account.countryCode || result.country.code,
          city: rp?.city || rp?.driveDetails?.drivingCityArea || '',
          area: rp?.area || '',
          isOnline: true,
          approvalStatus: 'approved',
        }).catch(() => false);
        ensurePartnerLiveQueueListeners(true);
      }
      saveActiveServiceId(selectedPartnerService.id);
      applyGlobalCountry(result.country);
      setPartnerAuthSuccess(true);

      onSessionChange(
        result.session,
        selectedPartnerService,
        `${selectedPartnerService.title} Partner - Welcome Back`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to log in. Please try again.'
      );
    } finally {
      partnerSubmitRef.current = false;
      setPartnerAuthBusy(false);
    }
  };

  const renderSignUpFields = (variant: 'customer' | 'partner') => {
    const isCustomer = variant === 'customer';
    const focusBorderClass = isCustomer
      ? 'focus:border-orange-500'
      : 'focus:border-emerald-600';
    const accentBtnClass = isCustomer
      ? 'bg-orange-500 hover:bg-orange-600 text-white'
      : 'bg-emerald-600 hover:bg-emerald-700 text-white';
    const activeCountry = selectedCountry ?? globalCountry;
    const isEmailSignup = signupContactMode === 'email';

    return (
      <>
        {/* 1. FULL NAME */}
        <div className="space-y-1">
          <label
            htmlFor={isCustomer ? 'customerAuthName' : 'partnerAuthName'}
            className="block text-xs font-bold text-[#222222]"
          >
            {at.fullNameLabel}
          </label>
          <input
            id={isCustomer ? 'customerAuthName' : 'partnerAuthName'}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              isCustomer
                ? at.enterYourName
                : `e.g. ${selectedPartnerService?.title ?? 'Service'} Partner`
            }
            className={`w-full min-h-[46px] bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3.5 py-2.5 text-sm text-[#000000] placeholder-[#777777] focus:outline-none ${focusBorderClass}`}
          />
        </div>

        {/* 2. SMART CONTACT FIELD — EITHER Mobile + OTP OR Email (NEVER both together) */}
        {!isEmailSignup ? (
          <div className="space-y-2 relative z-10">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={isCustomer ? 'customerAuthMobile' : 'partnerAuthMobile'}
                className="block text-xs font-bold text-[#222222] cursor-pointer"
              >
                {at.mobileNumberLabel}
              </label>
              {isCustomer && (
                <button
                  type="button"
                  onClick={() => {
                    setSignupContactMode('email');
                    setErrorMessage(null);
                  }}
                  className="text-xs font-extrabold text-orange-600 hover:text-orange-700 hover:underline cursor-pointer"
                >
                  Use Email Instead
                </button>
              )}
            </div>
            <div className="flex items-stretch gap-2 relative">
              <CountrySelector
                selectedCountry={activeCountry}
                onSelect={handleCountrySelect}
                variant={variant}
                theme="light"
                renderTrigger={({ open, country }) => (
                  <button
                    type="button"
                    onClick={open}
                    aria-label="Select Country Code"
                    className="min-h-[46px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-[#F5F5F5] hover:bg-[#EAEAEA] border border-[#E0E0E0] hover:border-[#000000]/40 text-xs text-[#000000] font-extrabold shrink-0 cursor-pointer transition-colors"
                  >
                    <span>{country.flag}</span>
                    <span>{country.dialCode}</span>
                    <span className="material-symbols-outlined text-[15px] text-[#333333]">
                      expand_more
                    </span>
                  </button>
                )}
              />
              <input
                id={isCustomer ? 'customerAuthMobile' : 'partnerAuthMobile'}
                name={`sc-signup-mobile-${variant}-${activeCountry.code}`}
                type="tel"
                inputMode="tel"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                value={mobile}
                onChange={(e) => handleMobileChange(e.target.value)}
                placeholder="Enter Mobile Number"
                className={`flex-1 min-w-0 min-h-[46px] relative z-10 pointer-events-auto cursor-text touch-manipulation bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3.5 py-2.5 text-sm text-[#000000] placeholder-[#9CA3AF] focus:outline-none ${focusBorderClass}`}
              />
              <button
                type="button"
                onClick={handleSendOtp}
                disabled={otpSendingBusy}
                className={`px-3.5 min-h-[46px] relative z-10 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${
                  otpVerified
                    ? 'bg-emerald-50 border border-emerald-400 text-emerald-700'
                    : accentBtnClass
                }`}
              >
                {otpSendingBusy
                  ? 'Sending...'
                  : otpVerified
                    ? at.verifiedBadge
                    : otpSent
                      ? at.resendOtpBtn
                      : at.sendOtpBtn}
              </button>
            </div>
            <div id="auth-gate-otp-recaptcha" className="flex justify-center" />

            {otpSent && !otpVerified && (
              <div className="rounded-xl bg-[#F5F5F5] border border-[#E0E0E0] p-3 space-y-2.5">
                {otpInfoMessage && (
                  <p className="text-[11px] text-[#333333] text-center">{otpInfoMessage}</p>
                )}
                <div className="flex gap-1.5 justify-center">
                  {otp.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        otpRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      aria-label={`${at.otpCodeLabel} ${index + 1}`}
                      value={digit}
                      onChange={(e) => handleOtpDigitChange(index, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      className={`w-10 h-11 text-center bg-[#FFFFFF] border border-[#D0D0D0] rounded-lg text-[#000000] font-bold text-sm focus:outline-none ${focusBorderClass}`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={otpVerifyingBusy}
                  className={`w-full h-9 rounded-lg text-xs font-bold transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 ${accentBtnClass}`}
                >
                  {otpVerifyingBusy ? 'Verifying SMS OTP...' : at.verifyOtpBtn}
                </button>
              </div>
            )}

            {otpVerified && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                <span className="material-symbols-outlined text-[15px]">check_circle</span>
                <span>{at.otpVerifiedUnlockHint}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="customerAuthEmail"
                className="block text-xs font-bold text-[#222222]"
              >
                {at.emailLabel}
              </label>
              <button
                type="button"
                onClick={() => {
                  setSignupContactMode('mobile');
                  setErrorMessage(null);
                }}
                className="text-xs font-extrabold text-orange-600 hover:text-orange-700 hover:underline cursor-pointer"
              >
                Use Mobile Instead
              </button>
            </div>
            <input
              id="customerAuthEmail"
              name="sc-customer-signup-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-form-type="other"
              value={customerEmail}
              onChange={(e) => {
                setCustomerEmail(e.target.value);
                setErrorMessage(null);
              }}
              placeholder={at.enterEmailAddress}
              className={`w-full min-h-[46px] bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3.5 py-2.5 text-sm text-[#000000] placeholder-[#777777] focus:outline-none ${focusBorderClass}`}
            />
          </div>
        )}

        {/* 3. PASSWORD */}
        <div className="space-y-1">
          <label
            htmlFor={isCustomer ? 'customerAuthPassword' : 'partnerAuthPassword'}
            className="block text-xs font-bold text-[#222222]"
          >
            {at.passwordLabel}
          </label>
          <div className="relative">
            <input
              ref={passwordInputRef}
              id={isCustomer ? 'customerAuthPassword' : 'partnerAuthPassword'}
              name={`sc-signup-secret-${variant}`}
              type="text"
              autoComplete="off"
              aria-autocomplete="none"
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-form-type="other"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setErrorMessage(null);
              }}
              placeholder="Minimum 6 characters"
              className={`w-full min-h-[46px] bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-[#000000] placeholder-[#777777] focus:outline-none ${focusBorderClass} ${!showPassword ? 'sc-secret-mask' : ''}`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#333333] hover:text-[#000000] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                {showPassword ? 'visibility_off' : 'visibility'}
              </span>
            </button>
          </div>
        </div>

        {/* 4. COMPACT ACCOUNT COUNTRY AT BOTTOM */}
        <div className="pt-0.5">
          <CountrySelector
            selectedCountry={activeCountry}
            onSelect={handleCountrySelect}
            variant={variant}
            theme="light"
            renderTrigger={({ open, country }) => (
              <button
                type="button"
                onClick={open}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-1.5 font-semibold min-w-0 truncate">
                  <span>{country.flag}</span>
                  <span>
                    Account Country:{' '}
                    <strong className="text-slate-900">
                      {country.code === 'AE' ? 'UAE' : country.name} ({country.currency})
                    </strong>
                  </span>
                </span>
                <span className="text-[11px] font-bold text-orange-600 shrink-0">Change</span>
              </button>
            )}
          />
        </div>

        {/* 5. SMART DRIVE PARTNER VEHICLE FIELDS (ONLY for SMART DRIVE Partner Sign Up) */}
        {!isCustomer && selectedPartnerService?.id === 'drive' && (
          <>
            {/* 1. SELECT VEHICLE - Required */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="block text-xs font-medium text-tertiary">
                  Select Vehicle <span className="text-secondary">*</span>
                </span>
                {selectedVehicle && (
                  <span className="text-[10px] font-bold text-secondary">
                    Selected: {selectedVehicle}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SMART_DRIVE_VEHICLES.map((vehicle) => {
                  const isSelected = selectedVehicle === vehicle.id;
                  return (
                    <button
                      key={vehicle.id}
                      type="button"
                      onClick={() => setSelectedVehicle(vehicle.id)}
                      className={`py-2.5 px-2 rounded-xl border text-center flex flex-col items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer ${
                        isSelected
                          ? 'bg-secondary/20 border-secondary text-secondary shadow-sm'
                          : 'bg-surface-container-lowest border-surface-container-highest text-tertiary hover:border-secondary/50 hover:text-white'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[20px] ${
                          isSelected ? 'text-secondary' : 'text-tertiary'
                        }`}
                      >
                        {vehicle.icon}
                      </span>
                      <span className="text-[11px] font-bold leading-tight">
                        {vehicle.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. VEHICLE NUMBER PLATE - Required */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="partnerVehiclePlate"
                  className="block text-xs font-medium text-tertiary"
                >
                  Vehicle Number Plate <span className="text-secondary">*</span>
                </label>
                <span className="text-[10px] text-tertiary/75">e.g. LEA-1234 / GG-567</span>
              </div>
              <input
                id="partnerVehiclePlate"
                type="text"
                value={vehicleNumberPlate}
                onChange={(e) => setVehicleNumberPlate(e.target.value)}
                placeholder="Enter Vehicle Number Plate"
                className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-xl px-3 py-2.5 text-xs text-white placeholder-tertiary/50 focus:outline-none focus:border-secondary uppercase"
              />
            </div>

            {/* 3. UPLOAD VEHICLE PHOTO - Required */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-tertiary">
                Upload Vehicle Photo <span className="text-secondary">*</span>
              </label>
              <input
                ref={vehiclePhotoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleVehiclePhotoSelect}
              />
              <button
                type="button"
                onClick={() => vehiclePhotoInputRef.current?.click()}
                aria-label="Upload Vehicle Photo"
                className="w-full rounded-xl bg-surface-container-lowest border-2 border-dashed border-secondary/50 hover:border-secondary p-3 flex items-center justify-center gap-2.5 overflow-hidden transition-all active:scale-[0.99] cursor-pointer"
              >
                {vehiclePhotoPreview ? (
                  <div className="w-full flex items-center gap-3 text-left">
                    <img
                      src={vehiclePhotoPreview}
                      alt="Vehicle preview"
                      className="w-14 h-14 rounded-lg object-cover border border-secondary/40 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-secondary">
                        Vehicle Photo Uploaded
                      </div>
                      <div className="text-[11px] text-tertiary truncate">
                        Tap to change vehicle photo
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[18px] text-secondary shrink-0">
                      edit
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-1 gap-1">
                    <span className="material-symbols-outlined text-[24px] text-secondary">
                      photo_camera
                    </span>
                    <span className="text-xs font-semibold text-white">
                      Upload Vehicle Photo
                    </span>
                    <span className="text-[10px] text-tertiary">
                      Bike / Car / Truck / Recovery photo
                    </span>
                  </div>
                )}
              </button>
            </div>

            {/* 4. ID NUMBER - Required */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="partnerDriverIdNumber"
                  className="block text-xs font-medium text-tertiary"
                >
                  ID Number <span className="text-secondary">*</span>
                </label>
                <span className="text-[10px] text-tertiary/75">e.g. 35202-1234567-1</span>
              </div>
              <input
                id="partnerDriverIdNumber"
                type="text"
                value={driverIdNumber}
                onChange={(e) => setDriverIdNumber(e.target.value)}
                placeholder="Enter Your ID / CNIC Number"
                className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-xl px-3 py-2.5 text-xs text-white placeholder-tertiary/50 focus:outline-none focus:border-secondary"
              />
            </div>
          </>
        )}
      </>
    );
  };

  const isWhitePage =
    step === 'customer-form' ||
    step === 'partner-form' ||
    step === 'partner-select-service';

  return (
    <div
      ref={loginScrollContainerRef}
      className="fixed inset-0 bg-black/75 z-50 overflow-y-auto sc-touch-scroll pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="authGateTitle"
    >
      <div
        className="min-h-full w-full flex items-start sm:items-center justify-center p-3 sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
      <div
        ref={loginCardRef}
        className={`rounded-2xl w-full ${
          step === 'partner-form' && partnerMode === 'signup' && !partnerStatusCard
            ? 'max-w-2xl'
            : 'max-w-md'
        } p-5 sm:p-6 shadow-2xl relative my-2 sm:my-auto border pointer-events-auto ${
          isWhitePage
            ? 'bg-[#FFFFFF] border-[#E0E0E0] text-[#000000]'
            : 'bg-surface-container-high border-outline-variant/50 text-on-surface'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between pb-3.5 border-b ${
            isWhitePage ? 'border-[#E0E0E0]' : 'border-surface-container-highest'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (googleCompleteProfile) {
                  setGoogleCompleteProfile(null);
                  setErrorMessage(null);
                  return;
                }
                if (forgotPasswordTarget) {
                  setForgotPasswordTarget(null);
                  setErrorMessage(null);
                  return;
                }
                if (step === 'choose-role') {
                  onClose();
                  return;
                }
                if (step === 'customer-form') {
                  if (session.activeRole === 'customer' || !cameFromChooseRoleRef.current) {
                    onClose();
                    return;
                  }
                  resetFormFields(null);
                  setStep('choose-role');
                  return;
                }
                if (step === 'partner-select-service') {
                  if (session.activeRole === 'partner' || !cameFromChooseRoleRef.current) {
                    onClose();
                    return;
                  }
                  resetFormFields(null);
                  setStep('choose-role');
                  return;
                }
                const hasSavedService = Boolean(resolveSavedPartnerState());
                if (
                  step === 'partner-form' &&
                  !hasSavedService &&
                  !pendingService &&
                  cameFromChooseRoleRef.current
                ) {
                  const keepCountry =
                    resolvePartnerCountryForAuth({
                      serviceId: selectedPartnerService?.id,
                      fallbackCountry: selectedCountry ?? globalCountry,
                    }) ?? globalCountry;
                  resetFormFields(keepCountry);
                  setStep('partner-select-service');
                } else if (!cameFromChooseRoleRef.current) {
                  onClose();
                } else {
                  resetFormFields(null);
                  setStep('choose-role');
                }
              }}
              aria-label="Back to Menu"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                isWhitePage
                  ? 'bg-[#F5F5F5] hover:bg-[#E0E0E0] border border-[#E0E0E0] text-[#333333]'
                  : 'bg-surface-container-lowest hover:bg-surface-container-highest text-tertiary hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            </button>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                step === 'customer-form'
                  ? 'bg-orange-50 border-orange-300 text-[#ff6b35]'
                  : isWhitePage
                    ? 'bg-amber-50 border-amber-300 text-amber-700'
                    : 'bg-primary-container/20 border-primary-container/40 text-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {step === 'customer-form'
                  ? 'person'
                  : step === 'partner-select-service' || step === 'partner-form'
                  ? 'handshake'
                  : 'verified_user'}
              </span>
            </div>
            <div className="min-w-0">
              <h3
                id="authGateTitle"
                className={`text-[15px] sm:text-[16px] font-bold tracking-tight truncate ${
                  isWhitePage ? 'text-[#000000]' : 'text-white'
                }`}
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                {step === 'choose-role' &&
                  (pendingService ? pendingService.title : at.chooseAccountType)}
                {step === 'customer-form' && at.customerAccountLabel}
                {step === 'partner-select-service' && at.selectPartnerTypeTitle}
                {step === 'partner-form' &&
                  `${selectedPartnerService?.title ?? ''} · ${at.partnerAccountLabel}`}
              </h3>
              <p
                className={`text-[11px] truncate ${
                  isWhitePage ? 'text-[#333333]' : 'text-tertiary'
                }`}
              >
                {step === 'choose-role' && at.selectHowToContinue}
                {step === 'customer-form' && at.customerOneAccountNote}
                {step === 'partner-select-service' && at.partnerOneServiceNote}
                {step === 'partner-form' && at.partnerOneServiceNote}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close popup"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
              isWhitePage
                ? 'bg-[#F5F5F5] hover:bg-[#E0E0E0] text-[#333333]'
                : 'hover:bg-surface-container-highest text-tertiary hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* STEP 1: Choose Role (I AM CUSTOMER / I AM PARTNER) */}
        {step === 'choose-role' && (
          <div className="mt-4 space-y-3">
            {isBlockedPartner && pendingService && (
              <div className="rounded-xl bg-amber-950/60 border border-secondary/40 p-3 text-left space-y-2">
                <div className="flex items-center gap-1.5 text-secondary text-xs font-bold">
                  <span className="material-symbols-outlined text-[16px]">lock</span>
                  <span>{at.oneAccountOneServiceLock}</span>
                </div>
                <p className="text-[11px] text-amber-100/90 leading-relaxed">
                  You are signed in as Partner for{' '}
                  <span className="font-semibold text-white">
                    {activePartnerTitles.join(', ')}
                  </span>
                  . That account cannot open{' '}
                  <span className="font-semibold text-white">{pendingService.title}</span>.
                  First <span className="font-semibold text-white">Sign Out</span>, then log in to{' '}
                  <span className="font-semibold text-white">{pendingService.title}</span> with its own Mobile/Email &amp; Password.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onSignOut();
                    const partnerCountry =
                      resolvePartnerCountryForAuth({
                        serviceId: pendingService.id,
                        fallbackCountry: globalCountry,
                      }) ?? globalCountry;
                    setSelectedPartnerService(pendingService);
                    setPartnerMode('login');
                    resetFormFields(partnerCountry);
                    applyGlobalCountry(partnerCountry);
                    setStep('partner-form');
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Sign Out &amp; Login to {pendingService.title}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                cameFromChooseRoleRef.current = true;
                resetFormFields(getLastCustomerCountry() ?? globalCountry);
                setStep('customer-form');
              }}
              className="w-full p-4 rounded-xl bg-surface-container-lowest border border-primary-container/40 hover:border-primary-container hover:bg-surface-container flex items-center justify-between gap-3 text-left transition-all active:scale-[0.99] cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-primary-container/20 border border-primary-container/40 flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined text-[24px]">person</span>
                </div>
                <div className="min-w-0">
                  <div
                    className="text-sm font-bold text-white tracking-wide"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    {at.iAmCustomerTitle}
                  </div>
                  <p className="text-[11px] text-tertiary mt-0.5">
                    {at.iAmCustomerDesc}
                  </p>
                </div>
              </div>
              <span className="material-symbols-outlined text-[20px] text-primary group-hover:translate-x-0.5 transition-transform shrink-0">
                arrow_forward
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                  cameFromChooseRoleRef.current = true;
                  if (pendingService?.id === 'marketplace') {
                    setErrorMessage(
                      translateDynamicMessage(
                        'Marketplace uses your single Customer account across all apps. Please select "I AM A CUSTOMER" above.',
                        language
                      )
                    );
                    return;
                  }
                  if (isBlockedPartner && pendingService) {
                    setErrorMessage(
                      translateDynamicMessage(
                        `Partner can only hold one service account at a time (${activePartnerTitles.join(', ')}).`,
                        language
                      )
                    );
                    return;
                  }
                  const direct = tryDirectOpenSavedPartner();
                  if (direct.openedDashboard) {
                    return;
                  }
                  if (pendingService) {
                    const partnerCountry =
                      resolvePartnerCountryForAuth({
                        serviceId: pendingService.id,
                        fallbackCountry: globalCountry,
                      }) ?? globalCountry;
                    setSelectedPartnerService(pendingService);
                    setPartnerMode(
                      direct.handled && direct.service?.id === pendingService.id
                        ? 'login'
                        : 'signup'
                    );
                    resetFormFields(partnerCountry);
                    applyGlobalCountry(partnerCountry);
                    setStep('partner-form');
                    void hydratePartnerRegistrationsFromServer().then(() => {
                      const hydrated = resolvePartnerCountryForAuth({
                        serviceId: pendingService.id,
                        fallbackCountry: partnerCountry,
                      });
                      if (hydrated) {
                        setSelectedCountry((prev) => prev ?? hydrated);
                        applyGlobalCountry(hydrated);
                      }
                    });
                    return;
                  }
                  if (direct.handled && direct.service) {
                    const partnerCountry =
                      resolvePartnerCountryForAuth({
                        serviceId: direct.service.id,
                        fallbackCountry: globalCountry,
                      }) ?? globalCountry;
                    setSelectedPartnerService(direct.service);
                    setPartnerMode('login');
                    resetFormFields(partnerCountry);
                    applyGlobalCountry(partnerCountry);
                    setStep('partner-form');
                    return;
                  }

                  const partnerCountry =
                    resolvePartnerCountryForAuth({
                      serviceId: undefined,
                      fallbackCountry: globalCountry,
                    }) ?? globalCountry;
                  resetFormFields(partnerCountry);
                  applyGlobalCountry(partnerCountry);
                  setStep('partner-select-service');
                }}
                className="w-full p-4 rounded-xl bg-surface-container-lowest border border-secondary/40 hover:border-secondary hover:bg-surface-container flex items-center justify-between gap-3 text-left transition-all active:scale-[0.99] cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-secondary/20 border border-secondary/40 flex items-center justify-center text-secondary shrink-0">
                    <span className="material-symbols-outlined text-[24px]">handshake</span>
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-sm font-bold text-white tracking-wide"
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      {at.iAmPartnerTitle}
                    </div>
                    <p className="text-[11px] text-tertiary mt-0.5">
                      {at.iAmPartnerDesc}
                    </p>
                  </div>
                </div>
                <span className="material-symbols-outlined text-[20px] text-secondary group-hover:translate-x-0.5 transition-transform shrink-0">
                  arrow_forward
                </span>
              </button>
              {errorMessage && (
                <div className="rounded-xl bg-rose-950/70 border border-rose-400/50 px-3 py-2 text-[11px] text-rose-100 font-semibold">
                  {translateDynamicMessage(errorMessage, language)}
                </div>
              )}
          </div>
        )}

        {/* STEP 2: Customer Sign Up (Photo + Name + Mobile/OTP + Password) / Login (Pure White #FFFFFF Page) */}
        {step === 'customer-form' && (
          <div className="mt-4 space-y-4 bg-[#FFFFFF] text-[#000000]">
            {session.activeRole === 'customer' && session.customer ? (
              <div className="rounded-xl bg-[#FFFFFF] border border-emerald-400 p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  {session.customer.photoUrl ? (
                    <img
                      src={session.customer.photoUrl}
                      alt={session.customer.name}
                      className="w-10 h-10 rounded-full object-cover border border-emerald-400"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-emerald-600 text-[22px]">
                      check_circle
                    </span>
                  )}
                  <div>
                    <div className="text-sm font-bold text-[#000000]">{session.customer.name}</div>
                    <div className="text-[11px] text-[#333333]">{session.customer.mobile}</div>
                  </div>
                </div>
                <p className="text-xs text-emerald-800">
                  Your Customer account is active across all 6 services.
                </p>
                <div className="rounded-xl bg-[#F5F5F5] border border-[#E0E0E0] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-base leading-none shrink-0">{globalCountry.flag}</span>
                    <div className="min-w-0">
                      <div className="font-bold text-[#000000] truncate">
                        {globalCountry.name} ({globalCountry.currency})
                      </div>
                      <div className="text-[10px] text-[#333333] truncate">
                        {LOCKED_COUNTRY_MESSAGE}
                      </div>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[16px] text-[#333333] shrink-0">
                    lock
                  </span>
                </div>
                <div className="flex gap-2">
                  {pendingService && (
                    <button
                      type="button"
                      onClick={() => onSessionChange(session, pendingService)}
                      className="flex-1 h-10 rounded-xl bg-primary-container text-white text-xs font-bold cursor-pointer"
                    >
                      Open {pendingService.title}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      resetFormFields(getLastCustomerCountry() ?? globalCountry);
                    }}
                    className="flex-1 h-10 rounded-xl bg-[#F5F5F5] border border-[#E0E0E0] text-[#000000] text-xs font-semibold hover:bg-[#EAEAEA] cursor-pointer"
                  >
                    {at.signOut}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const saved =
                        manualCountryPickedRef.current && selectedCountry
                          ? selectedCountry
                          : selectedCountry ?? getLastCustomerCountry() ?? globalCountry;
                      setCustomerMode('login');
                      resetFormFields(saved, true);
                    }}
                    className={`min-h-[56px] px-3 py-3 rounded-xl text-sm font-extrabold leading-tight transition-all cursor-pointer flex items-center justify-center text-center ${
                      customerMode === 'login'
                        ? 'bg-orange-500 hover:bg-orange-600 border-2 border-orange-500 text-white shadow-md shadow-orange-500/25'
                        : 'bg-white hover:bg-orange-50 border-2 border-orange-500 text-orange-600'
                    }`}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerMode('signup');
                      resetFormFields(
                        manualCountryPickedRef.current && selectedCountry
                          ? selectedCountry
                          : getLastCustomerCountry() ?? globalCountry,
                        true
                      );
                    }}
                    className={`min-h-[56px] px-3 py-3 rounded-xl text-xs sm:text-sm font-extrabold leading-tight transition-all cursor-pointer flex items-center justify-center text-center ${
                      customerMode === 'signup'
                        ? 'bg-orange-500 hover:bg-orange-600 border-2 border-orange-500 text-white shadow-md shadow-orange-500/25'
                        : 'bg-white hover:bg-orange-50 border-2 border-orange-500 text-orange-600'
                    }`}
                  >
                    New Registration Account
                  </button>
                </div>

                <button
                  type="button"
                  disabled={googleAuthBusy}
                  onClick={handleGoogleCustomerAuth}
                  className="w-full min-h-[52px] py-3 px-4 rounded-xl bg-white hover:bg-[#F8FAFF] border-2 border-[#DADCE0] hover:border-[#4285F4] text-[#1F2937] text-sm sm:text-base font-extrabold flex items-center justify-center gap-3 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <GoogleBrandIcon />
                  <span>
                    {googleAuthBusy ? at.loading : at.continueWithGoogle}
                  </span>
                </button>

                <div className="flex items-center gap-3 text-xs font-extrabold uppercase tracking-widest text-slate-400">
                  <span className="flex-1 h-px bg-[#E0E0E0]" />
                  <span>OR</span>
                  <span className="flex-1 h-px bg-[#E0E0E0]" />
                </div>

                {googleCompleteProfile ? (
                  <form
                    onSubmit={handleCompleteGoogleProfileSubmit}
                    className="rounded-xl bg-[#FFFFFF] border border-emerald-400 p-4 space-y-3 text-left shadow-sm"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-emerald-600 text-[20px]">
                          account_circle
                        </span>
                        <h3 className="text-sm font-bold text-[#000000]">Complete Profile</h3>
                      </div>
                      <p className="text-[11px] text-[#333333]">
                        Google Account:{' '}
                        <span className="font-bold text-[#000000]">
                          {googleCompleteProfile.email || 'Connected'}
                        </span>
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="completeProfileName" className="block text-xs font-semibold text-[#333333]">
                        {at.fullNameLabel} *
                      </label>
                      <input
                        id="completeProfileName"
                        type="text"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setErrorMessage(null);
                        }}
                        placeholder={at.enterYourName}
                        className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3 py-2.5 text-xs text-[#000000] placeholder-[#777777] focus:outline-none focus:border-primary-container"
                      />
                    </div>

                    <CountrySelector
                      selectedCountry={selectedCountry ?? globalCountry}
                      onSelect={handleCountrySelect}
                      variant="customer"
                      theme="light"
                      label={at.selectCountry}
                    />

                    <div className="space-y-1">
                      <label htmlFor="completeProfileMobile" className="block text-xs font-semibold text-[#333333]">
                        {at.mobileNumberLabel} *
                      </label>
                      <div className="flex items-stretch gap-2">
                        <CountrySelector
                          selectedCountry={selectedCountry ?? globalCountry}
                          onSelect={handleCountrySelect}
                          variant="customer"
                          theme="light"
                          renderTrigger={({ open, country }) => (
                            <button
                              type="button"
                              onClick={open}
                              className="min-h-[42px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-[#F5F5F5] border border-[#E0E0E0] text-xs text-[#000000] font-bold shrink-0 cursor-pointer"
                            >
                              <span>{country.flag}</span>
                              <span>{country.dialCode}</span>
                              <span className="material-symbols-outlined text-[14px]">expand_more</span>
                            </button>
                          )}
                        />
                        <input
                          id="completeProfileMobile"
                          type="tel"
                          inputMode="tel"
                          value={mobile}
                          onChange={(e) => {
                            setMobile(e.target.value);
                            setErrorMessage(null);
                          }}
                          placeholder={at.enterMobileNumber}
                          className="flex-1 min-w-0 bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3 py-2.5 text-xs text-[#000000] placeholder-[#777777] focus:outline-none focus:border-primary-container"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="completeProfilePassword" className="block text-xs font-semibold text-[#333333]">
                        Password (Optional for Email Login)
                      </label>
                      <div className="relative">
                        <input
                          id="completeProfilePassword"
                          type="text"
                          autoComplete="off"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setErrorMessage(null);
                          }}
                          placeholder="Minimum 6 characters (optional)"
                          className={`w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl pl-3 pr-10 py-2.5 text-xs text-[#000000] placeholder-[#777777] focus:outline-none focus:border-primary-container ${!showPassword ? 'sc-secret-mask' : ''}`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#333333] cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            {showPassword ? 'visibility_off' : 'visibility'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <div className="space-y-1">
                        <label htmlFor="completeProfileCity" className="block text-xs font-semibold text-[#333333]">
                          City (Optional)
                        </label>
                        <input
                          id="completeProfileCity"
                          type="text"
                          value={custCity}
                          onChange={(e) => setCustCity(e.target.value)}
                          placeholder="e.g. Dubai, Abu Dhabi, Lahore"
                          className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3 py-2 text-xs text-[#000000] placeholder-[#777777] focus:outline-none focus:border-primary-container"
                        />
                      </div>
                    </div>

                    {errorMessage && (
                      <div className="text-xs py-2 px-3 rounded-lg bg-red-50 border border-red-300 text-red-900 font-medium break-words">
                        {translateDynamicMessage(errorMessage, language)}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={completeProfileBusy}
                        className="flex-1 h-10 rounded-xl bg-primary-container hover:bg-primary-container/90 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {completeProfileBusy ? at.loadingWait : 'Complete Profile & Submit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGoogleCompleteProfile(null);
                          setErrorMessage(null);
                        }}
                        className="px-3 h-10 rounded-xl bg-[#F5F5F5] border border-[#E0E0E0] text-[#000000] text-xs font-semibold cursor-pointer"
                      >
                        {at.back}
                      </button>
                    </div>
                  </form>
                ) : customerStatusCard ? (
                  <div
                    className={`rounded-xl p-4 border space-y-3 text-left ${
                      customerStatusCard.status === 'approved'
                        ? 'bg-emerald-50 border-emerald-300'
                        : customerStatusCard.status === 'pending'
                          ? 'bg-amber-50 border-amber-300'
                          : 'bg-rose-50 border-rose-300'
                    }`}
                  >
                    {(customerSignupNotice || customerStatusCard.status === 'pending') && (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs font-bold text-emerald-900 flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px] text-emerald-600 shrink-0">
                          check_circle
                        </span>
                        <span>{customerSignupNotice || 'Account submitted for approval'}</span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#000000]">
                          {customerStatusCard.name}
                        </div>
                        <div className="text-[11px] text-[#333333]">{customerStatusCard.mobile}</div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded text-[11px] font-extrabold uppercase ${
                          customerStatusCard.status === 'approved'
                            ? 'bg-emerald-600 text-white'
                            : customerStatusCard.status === 'pending'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-rose-600 text-white'
                        }`}
                      >
                        {customerStatusCard.status === 'approved'
                          ? customerStatusCard.autoVerified
                            ? 'Auto Verified'
                            : 'Approved'
                          : customerStatusCard.status === 'pending'
                            ? at.pendingApprovalTitle
                            : customerStatusCard.status === 'rejected'
                              ? at.rejectedTitle
                              : at.blockedTitle}
                      </span>
                    </div>
                    <p className="text-xs text-[#333333] leading-relaxed">
                      {customerStatusCard.status === 'approved'
                        ? 'Your documents passed automatic verification (Auto Verified). Your customer account is approved and ready to use.'
                        : customerStatusCard.status === 'pending'
                          ? at.pendingApprovalMessage
                          : customerStatusCard.status === 'rejected'
                            ? at.rejectedMessage
                            : at.blockedMessage}
                    </p>
                    {customerStatusCard.rejectReason && (
                      <div className="rounded-lg bg-[#FFFFFF] border border-rose-300 p-2.5 text-xs text-rose-800 space-y-1">
                        <div className="font-bold">
                          {at.reasonLabel}: {customerStatusCard.rejectReason}
                        </div>
                        <div className="text-[11px] text-rose-700">
                          Sent to your Account Notifications &amp; WhatsApp.
                        </div>
                      </div>
                    )}

                    {customerStatusCard.notifications && customerStatusCard.notifications.length > 0 && (
                      <div className="rounded-lg bg-white border border-[#E0E0E0] p-2.5 space-y-1.5">
                        <div className="text-[10px] font-extrabold uppercase text-[#333333]">
                          Account &amp; WhatsApp Notifications
                        </div>
                        {customerStatusCard.notifications.map((n, idx) => (
                          <div key={idx} className="text-[11px] text-[#000000] border-t border-slate-100 pt-1">
                            <span className="font-bold">{n.title}: </span>
                            <span>{n.message}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {customerStatusCard.status === 'rejected' && customerStatusCard.customerId && (
                      <div className="rounded-lg bg-white border border-rose-200 p-3 space-y-2.5">
                        <div className="text-xs font-extrabold text-[#000000]">
                          Re-upload Clear ID / CNIC Documents
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={custIdNumber}
                            onChange={(e) => setCustIdNumber(e.target.value)}
                            placeholder="ID / CNIC Number"
                            className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-lg px-2.5 py-1.5 text-xs text-[#000000]"
                          />
                          <input
                            type="date"
                            value={custIdExpiry}
                            onChange={(e) => setCustIdExpiry(e.target.value)}
                            className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-lg px-2.5 py-1.5 text-xs text-[#000000]"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="min-h-[40px] rounded-lg border border-dashed border-slate-300 bg-[#F5F5F5] p-2 text-center text-[11px] font-bold text-[#000000] cursor-pointer flex items-center justify-center gap-1">
                            <span className="material-symbols-outlined text-[15px]">upload_file</span>
                            <span>{custIdFront?.url ? 'ID Front Ready ✓' : 'Upload ID Front'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(ev) => void handleCustomerIdPhotoSelect('front', ev)}
                            />
                          </label>
                          <label className="min-h-[40px] rounded-lg border border-dashed border-slate-300 bg-[#F5F5F5] p-2 text-center text-[11px] font-bold text-[#000000] cursor-pointer flex items-center justify-center gap-1">
                            <span className="material-symbols-outlined text-[15px]">upload_file</span>
                            <span>{custIdBack?.url ? 'ID Back Ready ✓' : 'Upload ID Back'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(ev) => void handleCustomerIdPhotoSelect('back', ev)}
                            />
                          </label>
                        </div>
                        {custReuploadError && (
                          <div className="text-[11px] font-bold text-rose-700">{custReuploadError}</div>
                        )}
                        <button
                          type="button"
                          disabled={custReuploadBusy}
                          onClick={async () => {
                            if (!customerStatusCard.customerId) return;
                            if (!custIdFront?.url && !custIdBack?.url) {
                              setCustReuploadError('Please upload a clear ID / CNIC photo first.');
                              return;
                            }
                            setCustReuploadBusy(true);
                            setCustReuploadError(null);
                            try {
                              const cid = customerStatusCard.customerId;
                              const docsPatch = {
                                ...(custIdNumber.trim() ? { idNumber: custIdNumber.trim() } : {}),
                                ...(custIdExpiry.trim() ? { idExpiryDate: custIdExpiry.trim() } : {}),
                                ...(custIdFront ? { idFrontPhoto: custIdFront } : {}),
                                ...(custIdBack ? { idBackPhoto: custIdBack } : {}),
                              };
                              updateCustomerAccountFromAdmin(cid, {
                                approvalStatus: 'pending',
                                autoVerified: false,
                                rejectReason: '',
                                ...docsPatch,
                              });
                              const acc = getCustomerAccounts().find((c) => c.id === cid);
                              await syncCustomerAccountToServer({
                                id: cid,
                                name: acc?.name || customerStatusCard.name,
                                mobile: acc?.mobile || customerStatusCard.mobile,
                                email: acc?.email,
                                countryCode: acc?.countryCode || (selectedCountry ?? globalCountry).code,
                                approvalStatus: 'pending',
                                ...docsPatch,
                              });
                              if (autoVerifyDocsEnabled) {
                                const autoRes = await runAutoVerifyDocumentsOnServer({
                                  role: 'customer',
                                  userId: cid,
                                  name: acc?.name || customerStatusCard.name,
                                  mobile: acc?.mobile || customerStatusCard.mobile,
                                  countryCode: acc?.countryCode,
                                  customerDocs: docsPatch,
                                  documents: [
                                    {
                                      docKey: 'id_front',
                                      docType: 'ID / CNIC Front',
                                      required: true,
                                      expiryDate: custIdExpiry.trim() || undefined,
                                      documentNumber: custIdNumber.trim() || undefined,
                                      asset: custIdFront || undefined,
                                    },
                                    {
                                      docKey: 'id_back',
                                      docType: 'ID / CNIC Back',
                                      required: true,
                                      expiryDate: custIdExpiry.trim() || undefined,
                                      documentNumber: custIdNumber.trim() || undefined,
                                      asset: custIdBack || undefined,
                                    },
                                  ],
                                });
                                const srvNotifs = await fetchServerNotificationsForAccount(cid);
                                const localNotifs = getCustomerNotifications(cid);
                                setCustomerStatusCard({
                                  ...customerStatusCard,
                                  status: autoRes.approvalStatus,
                                  autoVerified: autoRes.decision === 'auto_verified',
                                  rejectReason: autoRes.rejectReason,
                                  notifications: (srvNotifs.length > 0 ? srvNotifs : localNotifs).slice(0, 4),
                                });
                              } else {
                                setCustomerStatusCard({
                                  ...customerStatusCard,
                                  status: 'pending',
                                  autoVerified: false,
                                  rejectReason: undefined,
                                });
                              }
                            } finally {
                              setCustReuploadBusy(false);
                            }
                          }}
                          className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                        >
                          {custReuploadBusy
                            ? 'Checking Documents...'
                            : autoVerifyDocsEnabled
                              ? 'Re-upload & Auto Verify'
                              : 'Re-upload & Resubmit for Review'}
                        </button>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const saved =
                            manualCountryPickedRef.current && selectedCountry
                              ? selectedCountry
                              : selectedCountry ?? getLastCustomerCountry() ?? globalCountry;
                          setCustomerMode('login');
                          resetFormFields(saved, true);
                        }}
                        className="flex-1 py-2 rounded-lg bg-primary-container hover:bg-primary-container/90 text-white text-xs font-bold cursor-pointer"
                      >
                        {at.goToCustomerLogin}
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-lg bg-[#F5F5F5] border border-[#E0E0E0] text-[#000000] text-xs font-semibold cursor-pointer"
                      >
                        {at.close}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    key={`customer-${customerMode}-form-${loginFormNonce}`}
                    className="space-y-3 text-left"
                    autoComplete="off"
                    onSubmit={handleCustomerSubmit}
                  >
                    {customerMode === 'signup' ? (
                      renderSignUpFields('customer')
                    ) : (
                    <>
                      {(() => {
                        const trimmedCustMobile = mobile.trim();
                        const detectedLoginCountry =
                          (!mobile.includes('@') && (trimmedCustMobile.startsWith('+') || trimmedCustMobile.startsWith('00'))
                            ? inferCountryFromPhone(trimmedCustMobile)
                            : null) ??
                          selectedCountry ??
                          globalCountry;
                        const useEmailKeyboard = loginIdentifierMode === 'email' || mobile.includes('@');
                        return (
                          <>
                            <div className="space-y-1 relative z-10">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor="customerAuthMobile"
                                  className="block text-xs font-bold text-[#222222] cursor-pointer"
                                >
                                  {useEmailKeyboard ? at.emailLabel : at.mobileNumberLabel}
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextMode = useEmailKeyboard ? 'mobile' : 'email';
                                    setLoginIdentifierMode(nextMode);
                                    setMobile('');
                                    setErrorMessage(null);
                                    window.setTimeout(() => loginMobileInputRef.current?.focus(), 10);
                                  }}
                                  className="text-xs font-extrabold text-orange-600 hover:text-orange-700 hover:underline cursor-pointer"
                                >
                                  {useEmailKeyboard ? 'Use Mobile Instead' : 'Use Email Instead'}
                                </button>
                              </div>
                              <div className="flex items-stretch gap-2 relative">
                                {!useEmailKeyboard && (
                                  <CountrySelector
                                    key={`customer-dial-login-${loginFormNonce}`}
                                    selectedCountry={detectedLoginCountry}
                                    onSelect={handleCountrySelect}
                                    variant="customer"
                                    theme="light"
                                    renderTrigger={({ open, country }) => (
                                      <button
                                        type="button"
                                        onClick={open}
                                        aria-label={at.selectCountryCode}
                                        className="h-full min-h-[46px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-[#F5F5F5] hover:bg-[#EAEAEA] border border-[#E0E0E0] hover:border-[#000000]/40 text-xs text-[#000000] font-extrabold shrink-0 cursor-pointer transition-colors"
                                      >
                                        <span>{country.flag}</span>
                                        <span>{country.dialCode}</span>
                                        <span className="material-symbols-outlined text-[15px] text-[#333333]">
                                          expand_more
                                        </span>
                                      </button>
                                    )}
                                  />
                                )}
                                <input
                                  ref={loginMobileInputRef}
                                  id="customerAuthMobile"
                                  name="sc-customer-login-mobile"
                                  type={useEmailKeyboard ? 'email' : 'tel'}
                                  inputMode={useEmailKeyboard ? 'email' : 'tel'}
                                  autoComplete="off"
                                  data-lpignore="true"
                                  data-form-type="other"
                                  disabled={false}
                                  readOnly={false}
                                  value={mobile}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val.includes('@') && loginIdentifierMode !== 'email') {
                                      setLoginIdentifierMode('email');
                                    }
                                    setMobile(val);
                                    setErrorMessage(null);
                                  }}
                                  placeholder={useEmailKeyboard ? at.enterEmailAddress : at.enterMobileNumber}
                                  className="flex-1 min-w-0 min-h-[46px] relative z-10 pointer-events-auto cursor-text touch-manipulation bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3.5 py-2.5 text-sm text-[#000000] placeholder-[#777777] focus:outline-none focus:border-orange-500"
                                />
                              </div>
                            </div>

                            <div className="space-y-1 relative z-10">
                              <label
                                htmlFor="customerAuthPassword"
                                className="block text-xs font-bold text-[#222222] cursor-pointer"
                              >
                                {at.passwordLabel}
                              </label>
                              <div className="relative">
                                <input
                                  ref={loginPasswordInputRef}
                                  id="customerAuthPassword"
                                  name="sc-customer-login-secret"
                                  type="text"
                                  autoComplete="off"
                                  aria-autocomplete="none"
                                  data-lpignore="true"
                                  data-1p-ignore="true"
                                  data-bwignore="true"
                                  data-form-type="other"
                                  disabled={false}
                                  readOnly={false}
                                  value={password}
                                  onChange={(e) => {
                                    setPassword(e.target.value);
                                    setErrorMessage(null);
                                  }}
                                  placeholder={at.enterYourPassword}
                                  className={`w-full min-h-[46px] relative z-10 pointer-events-auto cursor-text touch-manipulation bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-[#000000] placeholder-[#777777] focus:outline-none focus:border-orange-500 ${!showPassword ? 'sc-secret-mask' : ''}`}
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowPassword((prev) => !prev);
                                    window.setTimeout(() => loginPasswordInputRef.current?.focus(), 0);
                                  }}
                                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                                  className="absolute right-1.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-lg flex items-center justify-center text-[#333333] hover:text-[#000000] cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[18px]">
                                    {showPassword ? 'visibility_off' : 'visibility'}
                                  </span>
                                </button>
                              </div>
                            </div>

                            <div className="flex justify-end pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setErrorMessage(null);
                                  setLoginSuccessNotice(null);
                                  setForgotPasswordTarget({ accountType: 'customer' });
                                }}
                                className="text-[11px] font-semibold text-[#ea580c] hover:underline cursor-pointer"
                              >
                                {at.forgotResetLink}
                              </button>
                            </div>

                            <div
                              ref={loginCountryWrapperRef}
                              key={`customer-country-login-${loginFormNonce}`}
                              className="relative z-20 pointer-events-auto"
                            >
                              <CountrySelector
                                selectedCountry={detectedLoginCountry}
                                onSelect={handleCountrySelect}
                                variant="customer"
                                theme="light"
                                renderTrigger={({ open, country }) => (
                                  <button
                                    type="button"
                                    onClick={open}
                                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer transition-colors"
                                  >
                                    <span className="flex items-center gap-1.5 font-semibold min-w-0 truncate">
                                      <span>{country.flag}</span>
                                      <span>
                                        Account Country:{' '}
                                        <strong className="text-slate-900">
                                          {country.code === 'AE' ? 'UAE' : country.name} ({country.currency})
                                        </strong>
                                      </span>
                                    </span>
                                    <span className="text-[11px] font-bold text-orange-600 shrink-0">Change</span>
                                  </button>
                                )}
                              />
                            </div>
                          </>
                        );
                      })()}
                    </>
                  )}

                  {loginSuccessNotice && customerMode === 'login' && (
                    <div className="text-xs py-2 px-3 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-medium">
                      {loginSuccessNotice}
                    </div>
                  )}

                  {errorMessage && (
                    <div className="text-xs py-2 px-3 rounded-lg bg-red-50 border border-red-300 text-red-900 font-medium space-y-2">
                      <div className="break-words whitespace-normal">
                        {translateDynamicMessage(errorMessage, language)}
                      </div>
                      {unauthorizedDomainHelp && unauthorizedDomainHelp.currentDomain && (
                        <div className="pt-1.5 border-t border-red-200 space-y-1.5 text-[11px]">
                          <div className="text-red-950 font-semibold">
                            Project ID: <span className="font-mono">{unauthorizedDomainHelp.projectId}</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <code className="px-1.5 py-0.5 rounded bg-red-100 text-red-950 font-mono text-[10px] break-all">
                              {unauthorizedDomainHelp.currentDomain}
                            </code>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(unauthorizedDomainHelp.currentDomain);
                                setCopiedDomain(true);
                              }}
                              className="px-2 py-0.5 rounded bg-red-900 text-white font-bold text-[10px] cursor-pointer"
                            >
                              {copiedDomain ? at.copiedBadge : at.copyBtn}
                            </button>
                            <a
                              href={unauthorizedDomainHelp.consoleUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 font-bold text-[10px] underline"
                            >
                              Firebase Auth Settings
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                    <button
                      type="submit"
                      disabled={customerAuthBusy}
                      aria-busy={customerAuthBusy}
                      className={`w-full h-11 ${
                        customerAuthSuccess
                          ? 'sc-btn-success-flash'
                          : 'bg-primary-container hover:bg-primary-container/90'
                      } text-white text-xs sm:text-sm font-bold rounded-xl shadow-lg shadow-primary-container/30 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60`}
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      {customerAuthBusy ? (
                        <>
                          <span className="inline-block w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
                          <span>{at.loadingWait}</span>
                        </>
                      ) : customerAuthSuccess ? (
                        <>
                          <span className="material-symbols-outlined text-[18px]">check_circle</span>
                          <span>{at.authSuccessDone}</span>
                        </>
                      ) : (
                        <>
                          <span>
                            {customerMode === 'signup'
                              ? at.submitCustomerSignupBtn
                              : at.loginUnlockCustomerBtn}
                          </span>
                          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        )}

        {/* STEP 3: Partner - Choose Which of the Services to Join (Only when NOT signed in as Partner) */}
        {step === 'partner-select-service' && (
          <div className="mt-4 space-y-3 bg-[#FFFFFF] text-[#000000]">
            {session.activeRole === 'partner' ? (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-left space-y-3">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                  <span className="material-symbols-outlined text-[18px]">lock</span>
                  <span>Signed in as {activePartnerTitles.join(', ')} Partner</span>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  1 Account = 1 Service. To access a different Partner service, please Sign Out first and log in with that service&apos;s Mobile/Email &amp; Password.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onSignOut();
                    resetFormFields(globalCountry);
                  }}
                  className="w-full h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  {at.signOut}
                </button>
              </div>
            ) : (
              <>
                <div className="rounded-xl bg-[#FFFFFF] border border-[#E0E0E0] p-3 text-left">
                  <p className="text-xs font-bold text-[#000000]">
                    {at.selectPartnerTypeTitle} ({partnerSelectableServices.length})
                  </p>
                  <p className="text-[11px] text-[#333333] mt-0.5">
                    {at.partnerOneServiceNote}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {partnerSelectableServices.map((service) => {
                    const isRequested = pendingService?.id === service.id;

                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => {
                          setSelectedPartnerService(service);
                          const resolved =
                            resolvePartnerCountryForAuth({
                              serviceId: service.id,
                              fallbackCountry: selectedCountry ?? globalCountry,
                            }) ?? globalCountry;
                          setPartnerMode('signup');
                          resetFormFields(resolved);
                          applyGlobalCountry(resolved);
                          setStep('partner-form');
                        }}
                        className={`p-3 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-1.5 ${
                          isRequested
                            ? 'bg-amber-50 border-amber-400 text-[#000000] shadow-sm'
                            : 'bg-[#FFFFFF] border-[#E0E0E0] hover:border-[#000000] text-[#000000]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="material-symbols-outlined text-[20px] text-amber-600">
                            {service.iconName}
                          </span>
                          {isRequested ? (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#FACC15] text-[#000000] border border-[#EAB308]">
                              Selected
                            </span>
                          ) : null}
                        </div>
                        <div>
                          <div
                            className="text-xs font-bold leading-tight text-[#000000]"
                            style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                          >
                            {service.title}
                          </div>
                          <div className="text-[10px] text-[#333333] truncate mt-0.5">
                            {service.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 4: Partner Per-Service Sign Up / Login (Pure White #FFFFFF Page) */}
        {step === 'partner-form' && selectedPartnerService && (
          <div className="mt-4 space-y-4 bg-[#FFFFFF] text-[#000000]">
            {session.activeRole === 'partner' &&
            session.partnersByService[selectedPartnerService.id] ? (
              <div className="rounded-xl bg-[#FFFFFF] border border-emerald-400 p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  {session.partnersByService[selectedPartnerService.id].photoUrl ? (
                    <img
                      src={session.partnersByService[selectedPartnerService.id].photoUrl}
                      alt={session.partnersByService[selectedPartnerService.id].name}
                      className="w-10 h-10 rounded-full object-cover border border-emerald-400"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-emerald-600 text-[22px]">
                      verified
                    </span>
                  )}
                  <div>
                    <div className="text-sm font-bold text-[#000000]">
                      {session.partnersByService[selectedPartnerService.id].name}
                    </div>
                    <div className="text-[11px] text-[#333333]">
                      {selectedPartnerService.title} Partner ·{' '}
                      {session.partnersByService[selectedPartnerService.id].mobile}
                    </div>
                    {session.partnersByService[selectedPartnerService.id].vehicleDetails && (
                      <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
                        {
                          session.partnersByService[selectedPartnerService.id].vehicleDetails
                            ?.vehicleType
                        }{' '}
                        ·{' '}
                        {
                          session.partnersByService[selectedPartnerService.id].vehicleDetails
                            ?.vehicleNumberPlate
                        }
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-xs text-emerald-800">
                  This account is active only for{' '}
                  <span className="font-bold text-[#000000]">{selectedPartnerService.title}</span>.
                </p>
                <div className="rounded-xl bg-[#F5F5F5] border border-[#E0E0E0] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-base leading-none shrink-0">{globalCountry.flag}</span>
                    <div className="min-w-0">
                      <div className="font-bold text-[#000000] truncate">
                        {globalCountry.name} ({globalCountry.currency})
                      </div>
                      <div className="text-[10px] text-[#333333] truncate">
                        {LOCKED_COUNTRY_MESSAGE}
                      </div>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[16px] text-[#333333] shrink-0">
                    lock
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onSessionChange(session, selectedPartnerService)}
                    className="flex-1 h-10 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#000000] text-xs font-bold cursor-pointer"
                  >
                    Open {selectedPartnerService.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const keepCountry =
                        resolvePartnerCountryForAuth({
                          serviceId: selectedPartnerService.id,
                          fallbackCountry: selectedCountry ?? globalCountry,
                        }) ?? globalCountry;
                      onSignOut();
                      resetFormFields(keepCountry);
                      applyGlobalCountry(keepCountry);
                    }}
                    className="flex-1 h-10 rounded-xl bg-[#F5F5F5] border border-[#E0E0E0] text-[#000000] text-xs font-semibold hover:bg-[#EAEAEA] cursor-pointer"
                  >
                    {at.signOut}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-left">
                  <span className="material-symbols-outlined text-[18px] text-amber-700 shrink-0">
                    {selectedPartnerService.iconName}
                  </span>
                  <div className="text-[11px] text-[#333333] leading-snug">
                    Joining <span className="font-bold text-[#000000]">{selectedPartnerService.title}</span> Partner.
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const resolved =
                        (manualCountryPickedRef.current && selectedCountry
                          ? selectedCountry
                          : selectedCountry ??
                            resolvePartnerCountryForAuth({
                              serviceId: selectedPartnerService.id,
                              fallbackCountry: globalCountry,
                            })) ?? globalCountry;
                      setPartnerMode('login');
                      resetFormFields(resolved, true);
                      if (resolved.code !== globalCountry.code) {
                        applyGlobalCountry(resolved);
                      }
                      void hydratePartnerRegistrationsFromServer().catch(() => null);
                    }}
                    className={`min-h-[56px] px-3 py-3 rounded-xl text-sm font-extrabold leading-tight transition-all cursor-pointer flex items-center justify-center text-center ${
                      partnerMode === 'login'
                        ? 'bg-emerald-600 hover:bg-emerald-700 border-2 border-emerald-600 text-white shadow-md shadow-emerald-600/25'
                        : 'bg-white hover:bg-emerald-50 border-2 border-emerald-600 text-emerald-700'
                    }`}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const resolved =
                        (manualCountryPickedRef.current && selectedCountry
                          ? selectedCountry
                          : selectedCountry ??
                            resolvePartnerCountryForAuth({
                              serviceId: selectedPartnerService.id,
                              fallbackCountry: globalCountry,
                            })) ?? globalCountry;
                      setPartnerMode('signup');
                      resetFormFields(resolved, true);
                      applyGlobalCountry(resolved);
                    }}
                    className={`min-h-[56px] px-3 py-3 rounded-xl text-xs sm:text-sm font-extrabold leading-tight transition-all cursor-pointer flex items-center justify-center text-center ${
                      partnerMode === 'signup'
                        ? 'bg-emerald-600 hover:bg-emerald-700 border-2 border-emerald-600 text-white shadow-md shadow-emerald-600/25'
                        : 'bg-white hover:bg-emerald-50 border-2 border-emerald-600 text-emerald-700'
                    }`}
                  >
                    New Registration Account
                  </button>
                </div>

                <button
                  type="button"
                  disabled={googleAuthBusy}
                  onClick={handleGooglePartnerAuth}
                  className="w-full min-h-[52px] py-3 px-4 rounded-xl bg-white hover:bg-[#F8FAFF] border-2 border-[#DADCE0] hover:border-[#4285F4] text-[#1F2937] text-sm sm:text-base font-extrabold flex items-center justify-center gap-3 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <GoogleBrandIcon />
                  <span>
                    {googleAuthBusy ? at.loading : at.continueWithGoogle}
                  </span>
                </button>

                <div className="flex items-center gap-3 text-xs font-extrabold uppercase tracking-widest text-slate-400">
                  <span className="flex-1 h-px bg-slate-200" />
                  <span>OR</span>
                  <span className="flex-1 h-px bg-slate-200" />
                </div>

                {/* Partner Approval Status Card (After Submit OR When Login is Pending/MoreDocs/Rejected) */}
                {partnerStatusCard && (
                  <div
                    className={`rounded-xl p-4 border space-y-3 text-left ${
                      partnerStatusCard.status === 'approved'
                        ? 'bg-emerald-50 border-emerald-300'
                        : partnerStatusCard.status === 'pending'
                          ? 'bg-amber-50 border-amber-300'
                          : partnerStatusCard.status === 'more_docs_requested'
                            ? 'bg-blue-50 border-blue-300'
                            : 'bg-rose-50 border-rose-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#000000] break-words whitespace-normal">
                          {partnerStatusCard.partnerName} ({partnerStatusCard.serviceTitle})
                        </div>
                        <div className="text-[11px] text-[#333333] break-all whitespace-normal">
                          {partnerStatusCard.mobile}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded text-[11px] font-extrabold uppercase ${
                          partnerStatusCard.status === 'approved'
                            ? 'bg-emerald-600 text-white'
                            : partnerStatusCard.status === 'pending'
                              ? 'bg-[#FACC15] text-[#000000]'
                              : partnerStatusCard.status === 'more_docs_requested'
                                ? 'bg-blue-600 text-white'
                                : 'bg-rose-600 text-white'
                        }`}
                      >
                        {partnerStatusCard.status === 'approved'
                          ? partnerStatusCard.autoVerified
                            ? 'Auto Verified'
                            : 'Approved'
                          : partnerStatusCard.status === 'pending'
                            ? at.partnerStatusPendingBadge
                            : partnerStatusCard.status === 'more_docs_requested'
                              ? at.partnerStatusMoreDocsBadge
                              : partnerStatusCard.status === 'rejected'
                                ? at.rejectedTitle
                                : partnerStatusCard.status === 'suspended'
                                  ? 'Account Disabled'
                                  : at.blockedTitle}
                      </span>
                    </div>

                    <p className="text-xs text-[#333333] leading-relaxed break-words whitespace-normal">
                      {partnerStatusCard.status === 'approved'
                        ? 'Your Partner documents passed automatic verification (Auto Verified). Your Partner account is now Approved and active.'
                        : partnerStatusCard.status === 'pending'
                          ? at.partnerStatusPendingDesc
                          : partnerStatusCard.status === 'more_docs_requested'
                            ? at.partnerStatusMoreDocsDesc
                            : partnerStatusCard.status === 'rejected'
                              ? at.rejectedMessage
                              : partnerStatusCard.status === 'suspended'
                                ? 'Your partner account is currently disabled pending Company 48-hour payment settlement or Admin verification. Please clear any pending company dues or contact Admin to reactivate.'
                                : at.blockedMessage}
                    </p>

                    {partnerStatusCard.rejectReason && (
                      <div className="rounded-lg bg-[#FFFFFF] border border-rose-300 p-2.5 text-xs text-rose-800 break-words whitespace-normal space-y-1">
                        <div className="font-bold">
                          {at.rejectionReasonLabel}: {partnerStatusCard.rejectReason}
                        </div>
                        <div className="text-[11px] text-rose-700">
                          Sent to your Account Notifications &amp; WhatsApp.
                        </div>
                      </div>
                    )}

                    {partnerStatusCard.notifications && partnerStatusCard.notifications.length > 0 && (
                      <div className="rounded-lg bg-white border border-[#E0E0E0] p-2.5 space-y-1.5">
                        <div className="text-[10px] font-extrabold uppercase text-[#333333]">
                          Account &amp; WhatsApp Notifications
                        </div>
                        {partnerStatusCard.notifications.map((n, idx) => (
                          <div key={idx} className="text-[11px] text-[#000000] border-t border-slate-100 pt-1">
                            <span className="font-bold">{n.title}: </span>
                            <span>{n.message}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {(partnerStatusCard.status === 'more_docs_requested' ||
                      partnerStatusCard.status === 'rejected') && (
                      <div
                        className={`rounded-lg bg-[#FFFFFF] border p-3 space-y-2.5 ${
                          partnerStatusCard.status === 'rejected'
                            ? 'border-rose-300'
                            : 'border-blue-300'
                        }`}
                      >
                        <div
                          className={`text-xs font-bold ${
                            partnerStatusCard.status === 'rejected'
                              ? 'text-rose-900'
                              : 'text-blue-900'
                          }`}
                        >
                          {partnerStatusCard.status === 'rejected'
                            ? 'Re-upload Clear Document'
                            : at.adminRequestNoteLabel}
                        </div>
                        {partnerStatusCard.status === 'more_docs_requested' && (
                          <p className="text-xs text-[#000000] bg-blue-50 border border-blue-200 rounded px-2.5 py-1.5">
                            {partnerStatusCard.moreDocsRequestNote ||
                              'Please upload a clearer ID / Trade License / additional supporting photo.'}
                          </p>
                        )}
                        {partnerStatusCard.requestedDocs &&
                          partnerStatusCard.requestedDocs.length > 0 && (
                            <div className="text-[11px] text-blue-800 font-semibold">
                              Requested: {partnerStatusCard.requestedDocs.join(', ')}
                            </div>
                          )}

                        {partnerStatusCard.status === 'rejected' && (
                          <label className="block space-y-1">
                            <span className="text-[11px] font-bold text-[#333333]">
                              Document Slot to Re-upload
                            </span>
                            <select
                              value={resubmitTargetDocKey}
                              onChange={(e) => setResubmitTargetDocKey(e.target.value)}
                              className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-lg px-2.5 py-1.5 text-xs text-[#000000] font-semibold"
                            >
                              <option value="id_front">ID / CNIC Front Photo</option>
                              <option value="id_back">ID / CNIC Back Photo</option>
                              <option value="license">Driving / Trade License</option>
                              <option value="vehicle_papers">Vehicle Papers / Mulkiya</option>
                              <option value="shop_photo">Shop / Business Photo</option>
                              <option value="certificate">Certificate / Food Safety</option>
                            </select>
                          </label>
                        )}

                        <div className="space-y-2 pt-1">
                          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer">
                            <span className="material-symbols-outlined text-[16px]">upload_file</span>
                            <span>
                              {resubmitDocPreview ? at.changeUploadedDocBtn : at.uploadRequestedDocBtn}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (ev) => {
                                const file = ev.target.files?.[0];
                                ev.target.value = '';
                                if (!file) return;
                                setResubmitError(null);
                                try {
                                  const compressed = await compressPartnerPhoto(file, {
                                    maxDim: PARTNER_PHOTO_MAX_DIM,
                                    maxBytes: PARTNER_PHOTO_MAX_BYTES,
                                    originalBytesHint: file.size,
                                  });
                                  const quality = await analyzeImageFileQuality(file, compressed.dataUrl);
                                  setResubmitDocPreview({
                                    url: compressed.dataUrl,
                                    filePath: `resubmitted/${file.name}`,
                                    width: quality.width,
                                    height: quality.height,
                                    blurScore: quality.blurScore,
                                    isBlurry: quality.isBlurry,
                                    compressedBytes: compressed.compressedBytes,
                                  });
                                } catch {
                                  setResubmitError('Could not read the selected image.');
                                }
                              }}
                            />
                          </label>

                          {resubmitDocPreview && (
                            <div className="flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-2">
                              <img
                                src={resubmitDocPreview.url}
                                alt="Document preview"
                                className="w-12 h-12 rounded object-cover border border-slate-300 shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] text-slate-800 font-semibold truncate">
                                  {resubmitDocPreview.filePath}
                                </div>
                                {typeof resubmitDocPreview.blurScore === 'number' && (
                                  <div
                                    className={`text-[10px] font-bold ${
                                      resubmitDocPreview.isBlurry ? 'text-rose-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    {resubmitDocPreview.isBlurry
                                      ? 'Photo looks blurry — upload a clearer photo'
                                      : 'Photo sharpness looks clear ✓'}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          {resubmitError && (
                            <div className="text-[11px] font-bold text-rose-700">{resubmitError}</div>
                          )}

                          <button
                            type="button"
                            disabled={resubmitBusy}
                            onClick={async () => {
                              if (!resubmitDocPreview) {
                                setResubmitError('Please upload a clear document photo first.');
                                return;
                              }
                              const targetId =
                                partnerStatusCard.partnerId ||
                                getPartnerAccounts().find(
                                  (a) =>
                                    a.serviceId === selectedPartnerService?.id &&
                                    a.mobile === partnerStatusCard.mobile
                                )?.id;
                              if (!targetId) {
                                setResubmitError('Partner account not found.');
                                return;
                              }
                              setResubmitBusy(true);
                              setResubmitError(null);
                              try {
                                const existingAcc = findPartnerAccountById(targetId);
                                const existingRp = existingAcc?.registrationProfile;
                                const sid =
                                  existingAcc?.serviceId ||
                                  partnerStatusCard.serviceId ||
                                  selectedPartnerService?.id ||
                                  'drive';
                                const docAsset: UploadedMediaAsset = {
                                  url: resubmitDocPreview.url,
                                  filePath: resubmitDocPreview.filePath,
                                  width: resubmitDocPreview.width,
                                  height: resubmitDocPreview.height,
                                  blurScore: resubmitDocPreview.blurScore,
                                  compressedBytes: resubmitDocPreview.compressedBytes,
                                };
                                const docPatch: Partial<PartnerRegistrationProfile> =
                                  resubmitTargetDocKey === 'id_front'
                                    ? { idFrontPhoto: docAsset }
                                    : resubmitTargetDocKey === 'id_back'
                                      ? { idBackPhoto: docAsset }
                                      : resubmitTargetDocKey === 'license'
                                        ? sid === 'taxi' && existingRp?.taxiDetails
                                          ? {
                                              taxiDetails: {
                                                ...existingRp.taxiDetails,
                                                drivingLicenseFrontPhoto: docAsset,
                                              },
                                            }
                                          : sid === 'drive' && existingRp?.driveDetails
                                            ? {
                                                driveDetails: {
                                                  ...existingRp.driveDetails,
                                                  drivingLicenseFrontPhoto: docAsset,
                                                },
                                              }
                                            : { tradeLicensePhoto: docAsset }
                                        : resubmitTargetDocKey === 'vehicle_papers'
                                          ? sid === 'taxi' && existingRp?.taxiDetails
                                            ? {
                                                taxiDetails: {
                                                  ...existingRp.taxiDetails,
                                                  mulkiyaFrontPhoto: docAsset,
                                                },
                                              }
                                            : sid === 'drive' && existingRp?.driveDetails
                                              ? {
                                                  driveDetails: {
                                                    ...existingRp.driveDetails,
                                                    mulkiyaFrontPhoto: docAsset,
                                                  },
                                                }
                                              : { tradeLicensePhoto: docAsset }
                                          : resubmitTargetDocKey === 'shop_photo'
                                            ? sid === 'eats' && existingRp?.eatsDetails
                                              ? {
                                                  eatsDetails: {
                                                    ...existingRp.eatsDetails,
                                                    frontPhoto: docAsset,
                                                    shopOutsidePhotos: [
                                                      docAsset,
                                                      ...(existingRp.eatsDetails.shopOutsidePhotos || []).slice(1),
                                                    ],
                                                  },
                                                }
                                              : sid === 'mart' && existingRp?.martDetails
                                                ? {
                                                    martDetails: {
                                                      ...existingRp.martDetails,
                                                      storeFrontPhoto: docAsset,
                                                      photos: [
                                                        docAsset,
                                                        ...(existingRp.martDetails.photos || []).slice(1),
                                                      ],
                                                    },
                                                  }
                                                : sid === 'spa' && existingRp?.spaDetails
                                                  ? {
                                                      spaDetails: {
                                                        ...existingRp.spaDetails,
                                                        photos: [
                                                          docAsset,
                                                          ...(existingRp.spaDetails.photos || []).slice(1),
                                                        ],
                                                      },
                                                    }
                                                  : sid === 'marketplace' && existingRp?.marketplaceDetails
                                                    ? {
                                                        marketplaceDetails: {
                                                          ...existingRp.marketplaceDetails,
                                                          photos: [
                                                            docAsset,
                                                            ...(existingRp.marketplaceDetails.photos || []).slice(1),
                                                          ],
                                                        },
                                                      }
                                                    : { selfiePhoto: docAsset }
                                            : { tradeLicensePhoto: docAsset };

                                const updatedAcc = updatePartnerProfileAndDocs(
                                  targetId,
                                  docPatch,
                                  { resubmitPending: true }
                                );
                                await patchPartnerApprovalOnServer({
                                  partnerId: targetId,
                                  approvalStatus: 'pending',
                                  rejectReason: '',
                                });
                                if (updatedAcc) {
                                  await syncPartnerAccountToServer({
                                    id: updatedAcc.id,
                                    serviceId: updatedAcc.serviceId,
                                    name: updatedAcc.name,
                                    phone: updatedAcc.mobile,
                                    email: updatedAcc.email,
                                    photoUrl: updatedAcc.photoUrl,
                                    countryCode: updatedAcc.countryCode,
                                    vehicleDetails: updatedAcc.vehicleDetails,
                                    registrationProfile: updatedAcc.registrationProfile,
                                    approvalStatus: 'pending',
                                    isOnline: false,
                                  });
                                }

                                if (partnerAutoVerifyDocsEnabled && updatedAcc) {
                                  const autoDocs = buildPartnerAutoVerifyDocs(updatedAcc);
                                  const autoRes = await runAutoVerifyDocumentsOnServer({
                                    role: 'partner',
                                    userId: updatedAcc.id,
                                    serviceId: updatedAcc.serviceId,
                                    name: updatedAcc.name,
                                    mobile: updatedAcc.mobile,
                                    countryCode: updatedAcc.countryCode,
                                    documents: autoDocs,
                                    registrationProfile: updatedAcc.registrationProfile,
                                  });
                                  const srvNotifs = await fetchServerNotificationsForAccount(updatedAcc.id);
                                  const localNotifs = getPartnerNotifications(updatedAcc.id);
                                  const failedSet = new Set(autoRes.failedDocKeys || []);
                                  setResubmitDocPreview(null);
                                  setResubmitError(null);
                                  setPartnerStatusCard({
                                    ...partnerStatusCard,
                                    status: autoRes.approvalStatus,
                                    autoVerified: autoRes.decision === 'auto_verified',
                                    rejectReason: autoRes.rejectReason,
                                    moreDocsRequestNote: undefined,
                                    docStatuses: autoDocs.map((doc) => ({
                                      id: doc.docKey,
                                      type: doc.docType,
                                      status:
                                        autoRes.decision === 'auto_verified'
                                          ? 'approved'
                                          : failedSet.has(doc.docKey)
                                            ? 'rejected'
                                            : 'pending',
                                      ...(failedSet.has(doc.docKey) && autoRes.rejectReason
                                        ? { rejectReason: autoRes.rejectReason }
                                        : {}),
                                    })),
                                    notifications: (srvNotifs.length > 0 ? srvNotifs : localNotifs).slice(0, 4),
                                  });
                                } else {
                                  setResubmitDocPreview(null);
                                  setResubmitError(null);
                                  setPartnerStatusCard({
                                    ...partnerStatusCard,
                                    status: 'pending',
                                    autoVerified: false,
                                    rejectReason: undefined,
                                    moreDocsRequestNote: undefined,
                                  });
                                }
                              } finally {
                                setResubmitBusy(false);
                              }
                            }}
                            className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                          >
                            {resubmitBusy
                              ? 'Checking Document...'
                              : partnerAutoVerifyDocsEnabled
                                ? 'Re-upload & Auto Verify'
                                : at.submitResendDocsBtn}
                          </button>
                        </div>
                      </div>
                    )}

                    {partnerStatusCard.docStatuses.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-[#000000] uppercase">
                          {at.docVerificationBreakdown}
                        </div>
                        <div className="space-y-1">
                          {partnerStatusCard.docStatuses.map((doc) => (
                            <div
                              key={doc.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#FFFFFF] border border-[#E0E0E0] px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="text-[#000000] font-semibold break-words whitespace-normal">
                                {doc.type}
                              </span>
                              <span
                                className={`font-bold uppercase ${
                                  doc.status === 'approved'
                                    ? 'text-emerald-700'
                                    : doc.status === 'pending'
                                      ? 'text-amber-700'
                                      : 'text-rose-700'
                                }`}
                              >
                                {doc.status}
                              </span>
                              {doc.rejectReason && (
                                <div className="w-full text-[10px] text-rose-700 break-words whitespace-normal">
                                  {at.reasonLabel}: {doc.rejectReason}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const resolved =
                            resolvePartnerCountryForAuth({
                              serviceId: selectedPartnerService.id,
                              identifier: partnerStatusCard?.mobile,
                              fallbackCountry: selectedCountry ?? globalCountry,
                            }) ?? globalCountry;
                          setPartnerMode('login');
                          resetFormFields(resolved, true);
                          applyGlobalCountry(resolved);
                        }}
                        className="flex-1 py-2 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#000000] text-xs font-bold cursor-pointer"
                      >
                        {at.goToPartnerLogin}
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-lg bg-[#F5F5F5] border border-[#E0E0E0] text-[#000000] text-xs font-semibold cursor-pointer"
                      >
                        {at.close}
                      </button>
                    </div>
                  </div>
                )}

                {partnerMode === 'signup' && !partnerStatusCard && (
                  <PartnerProfileRegistration
                    service={selectedPartnerService}
                    selectedCountry={selectedCountry}
                    onSelectCountry={handleCountrySelect}
                    onSubmitted={handlePartnerRegistrationSubmit}
                    externalError={errorMessage}
                  />
                )}

                {partnerMode === 'login' && (
                  <form
                    key={`partner-login-form-${loginFormNonce}`}
                    className="space-y-3 text-left"
                    autoComplete="off"
                    onSubmit={handlePartnerSubmit}
                  >
                    {(() => {
                      const isEmailEntry = mobile.includes('@');
                      const useEmailKeyboard = loginIdentifierMode === 'email' || isEmailEntry;
                      const trimmedPartnerLogin = mobile.trim();
                      const detectedPartnerCountry =
                        (!isEmailEntry && (trimmedPartnerLogin.startsWith('+') || trimmedPartnerLogin.startsWith('00'))
                          ? inferCountryFromPhone(trimmedPartnerLogin)
                          : null) ??
                        selectedCountry ??
                        globalCountry;
                      return (
                        <>
                          <div className="space-y-1 relative z-10">
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor="partnerAuthMobile"
                                className="block text-xs font-bold text-[#222222] cursor-pointer"
                              >
                                {useEmailKeyboard ? at.emailLabel : at.mobileNumberLabel}
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextMode = useEmailKeyboard ? 'mobile' : 'email';
                                  setLoginIdentifierMode(nextMode);
                                  setMobile('');
                                  setErrorMessage(null);
                                  window.setTimeout(() => loginMobileInputRef.current?.focus(), 10);
                                }}
                                className="text-xs font-extrabold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                              >
                                {useEmailKeyboard ? 'Use Mobile Instead' : 'Use Email Instead'}
                              </button>
                            </div>
                            <div className="flex items-stretch gap-2 relative">
                              {!useEmailKeyboard && (
                                <CountrySelector
                                  key={`partner-dial-login-${loginFormNonce}`}
                                  selectedCountry={detectedPartnerCountry}
                                  onSelect={handleCountrySelect}
                                  variant="partner"
                                  theme="light"
                                  renderTrigger={({ open, country }) => (
                                    <button
                                      type="button"
                                      onClick={open}
                                      aria-label={at.selectCountryCode}
                                      className="h-full min-h-[46px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-[#F5F5F5] hover:bg-[#EAEAEA] border border-[#E0E0E0] hover:border-[#000000]/40 text-xs text-[#000000] font-extrabold shrink-0 cursor-pointer transition-colors"
                                    >
                                      <span>{country.flag}</span>
                                      <span>{country.dialCode}</span>
                                      <span className="material-symbols-outlined text-[15px] text-[#333333]">
                                        expand_more
                                      </span>
                                    </button>
                                  )}
                                />
                              )}
                              <input
                                ref={loginMobileInputRef}
                                id="partnerAuthMobile"
                                name="sc-partner-login-identifier"
                                type={useEmailKeyboard ? 'email' : 'tel'}
                                inputMode={useEmailKeyboard ? 'email' : 'tel'}
                                autoComplete="off"
                                data-lpignore="true"
                                data-form-type="other"
                                disabled={false}
                                readOnly={false}
                                value={mobile}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val.includes('@') && loginIdentifierMode !== 'email') {
                                    setLoginIdentifierMode('email');
                                  }
                                  setMobile(val);
                                  setErrorMessage(null);
                                }}
                                placeholder={useEmailKeyboard ? at.enterEmailAddress : at.enterMobileNumber}
                                className="flex-1 min-w-0 min-h-[46px] relative z-10 pointer-events-auto cursor-text touch-manipulation bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3.5 py-2.5 text-sm text-[#000000] placeholder-[#777777] focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                          </div>

                          <div className="space-y-1 relative z-10">
                            <label
                              htmlFor="partnerAuthPassword"
                              className="block text-xs font-bold text-[#222222] cursor-pointer"
                            >
                              {at.passwordLabel}
                            </label>
                            <div className="relative">
                              <input
                                ref={loginPasswordInputRef}
                                id="partnerAuthPassword"
                                name="sc-partner-login-secret"
                                type="text"
                                autoComplete="off"
                                aria-autocomplete="none"
                                data-lpignore="true"
                                data-1p-ignore="true"
                                data-bwignore="true"
                                data-form-type="other"
                                disabled={false}
                                readOnly={false}
                                value={password}
                                onChange={(e) => {
                                  setPassword(e.target.value);
                                  setErrorMessage(null);
                                }}
                                placeholder={at.enterYourPassword}
                                className={`w-full min-h-[46px] relative z-10 pointer-events-auto cursor-text touch-manipulation bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-[#000000] placeholder-[#777777] focus:outline-none focus:border-emerald-600 ${!showPassword ? 'sc-secret-mask' : ''}`}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setShowPassword((prev) => !prev);
                                  window.setTimeout(() => loginPasswordInputRef.current?.focus(), 0);
                                }}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-lg flex items-center justify-center text-[#333333] hover:text-[#000000] cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  {showPassword ? 'visibility_off' : 'visibility'}
                                </span>
                              </button>
                            </div>
                          </div>

                          <div className="flex justify-end pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setErrorMessage(null);
                                setLoginSuccessNotice(null);
                                setForgotPasswordTarget({
                                  accountType: 'partner',
                                  serviceId: selectedPartnerService.id,
                                  serviceTitle: selectedPartnerService.title,
                                });
                              }}
                              className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                            >
                              {at.forgotResetLink}
                            </button>
                          </div>

                          <div
                            ref={loginCountryWrapperRef}
                            key={`partner-country-login-${loginFormNonce}`}
                            className="relative z-20 pointer-events-auto"
                          >
                            <CountrySelector
                              selectedCountry={detectedPartnerCountry}
                              onSelect={handleCountrySelect}
                              variant="partner"
                              theme="light"
                              renderTrigger={({ open, country }) => (
                                <button
                                  type="button"
                                  onClick={open}
                                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer transition-colors"
                                >
                                  <span className="flex items-center gap-1.5 font-semibold min-w-0 truncate">
                                    <span>{country.flag}</span>
                                    <span>
                                      Account Country:{' '}
                                      <strong className="text-slate-900">
                                        {country.code === 'AE' ? 'UAE' : country.name} ({country.currency})
                                      </strong>
                                    </span>
                                  </span>
                                  <span className="text-[11px] font-bold text-emerald-700 shrink-0">Change</span>
                                </button>
                              )}
                            />
                          </div>
                        </>
                      );
                    })()}

                    {loginSuccessNotice && (
                      <div className="text-xs py-2 px-3 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-medium">
                        {loginSuccessNotice}
                      </div>
                    )}

                    {errorMessage && !partnerStatusCard && (
                      <div className="text-xs py-2 px-3 rounded-lg bg-red-50 border border-red-300 text-red-900 font-medium space-y-1.5">
                        <div className="break-words whitespace-normal">
                          {translateDynamicMessage(errorMessage, language)}
                        </div>
                        {unauthorizedDomainHelp && unauthorizedDomainHelp.currentDomain && (
                          <div className="pt-1.5 border-t border-red-200 space-y-1.5 text-[11px]">
                            <div className="text-red-950 font-semibold">
                              Project ID: <span className="font-mono">{unauthorizedDomainHelp.projectId}</span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <code className="px-1.5 py-0.5 rounded bg-red-100 text-red-950 font-mono text-[10px] break-all">
                                {unauthorizedDomainHelp.currentDomain}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(unauthorizedDomainHelp.currentDomain);
                                  setCopiedDomain(true);
                                }}
                                className="px-2 py-0.5 rounded bg-red-900 text-white font-bold text-[10px] cursor-pointer"
                              >
                                {copiedDomain ? at.copiedBadge : at.copyBtn}
                              </button>
                              <a
                                href={unauthorizedDomainHelp.consoleUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 font-bold text-[10px] underline"
                              >
                                Firebase Auth Settings
                              </a>
                            </div>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const resolved =
                              resolvePartnerCountryForAuth({
                                serviceId: selectedPartnerService.id,
                                fallbackCountry: selectedCountry ?? globalCountry,
                              }) ?? globalCountry;
                            setPartnerMode('signup');
                            resetFormFields(resolved);
                            applyGlobalCountry(resolved);
                          }}
                          className="text-[11px] font-bold text-[#000000] underline cursor-pointer"
                        >
                          {at.createAccountBtn} ({selectedPartnerService.title})
                        </button>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={partnerAuthBusy}
                      aria-busy={partnerAuthBusy}
                      className={`w-full h-11 ${
                        partnerAuthSuccess
                          ? 'sc-btn-success-flash'
                          : 'bg-emerald-600 hover:bg-emerald-700 border border-emerald-700 text-white'
                      } text-xs sm:text-sm font-bold rounded-xl shadow flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60`}
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      {partnerAuthBusy ? (
                        <>
                          <span className="inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" />
                          <span>{at.loadingWait}</span>
                        </>
                      ) : partnerAuthSuccess ? (
                        <>
                          <span className="material-symbols-outlined text-[18px]">check_circle</span>
                          <span>{at.authSuccessDone}</span>
                        </>
                      ) : (
                        <>
                          <span>{at.partnerLoginBtn} ({selectedPartnerService.title})</span>
                          <span className="material-symbols-outlined text-[18px]">check_circle</span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        )}
      </div>
      </div>

      <ForgotPasswordModal
        isOpen={forgotPasswordTarget !== null}
        accountType={forgotPasswordTarget?.accountType ?? 'customer'}
        serviceId={forgotPasswordTarget?.serviceId}
        serviceTitle={forgotPasswordTarget?.serviceTitle}
        initialCountry={selectedCountry ?? globalCountry}
        initialMobile={mobile}
        onClose={() => setForgotPasswordTarget(null)}
        onComplete={(verifiedCountry, verifiedMobile) => {
          setForgotPasswordTarget(null);
          setSelectedCountry(verifiedCountry);
          applyGlobalCountry(verifiedCountry);
          setMobile(verifiedMobile);
          setPassword('');
          setErrorMessage(null);
          setLoginSuccessNotice(at.passwordChangedNotice);
        }}
      />
    </div>
  );
}
