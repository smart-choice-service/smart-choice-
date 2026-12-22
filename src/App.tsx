import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminSectionErrorBoundary } from './components/admin/AdminSectionErrorBoundary';
import type {
  AuthModalStep,
  LoginAutoRecoverTarget,
} from './components/AuthGateModal';
import { CompanyWhatsAppBadge } from './components/CompanyWhatsAppBadge';
import { CountrySelector } from './components/CountrySelector';
import { HeaderLanguageSelector } from './components/HeaderLanguageSelector';
import type { PortalServiceId } from './components/PartnerPortalModal';
import { HeroMovingAdBackdrop } from './components/PromoAdBanner';
import { ResilientImage } from './components/ResilientImage';
import {
  AppUpdateNotificationCard,
  OfflineAndUpdateBar,
} from './components/PWAStatusBar';
import { AutoLanguageTranslator } from './components/AutoLanguageTranslator';
import { AppUpdateProvider } from './utils/appUpdateManager';

const LOGIN_AUTORECOVER_STORAGE_KEY = 'sc_login_autorecover_target_v1';

const AdminModal = lazy(() =>
  import('./components/AdminModal').then((m) => ({ default: m.AdminModal }))
);
const OwnerAdminDashboardPage = lazy(() =>
  import('./components/admin/OwnerAdminDashboardPage').then((m) => ({
    default: m.OwnerAdminDashboardPage,
  }))
);
const AuthGateModal = lazy(() =>
  import('./components/AuthGateModal').then((m) => ({ default: m.AuthGateModal }))
);
const PartnerPortalModal = lazy(() =>
  import('./components/PartnerPortalModal').then((m) => ({ default: m.PartnerPortalModal }))
);
const PartnerWalletModal = lazy(() =>
  import('./components/PartnerWalletModal').then((m) => ({ default: m.PartnerWalletModal }))
);
const CustomerRatingModal = lazy(() =>
  import('./components/CustomerRatingModal').then((m) => ({ default: m.CustomerRatingModal }))
);
const ServiceInnerScreen = lazy(() =>
  import('./components/ServiceInnerScreen').then((m) => ({ default: m.ServiceInnerScreen }))
);
const ServiceWalletProfileModal = lazy(() =>
  import('./components/ServiceWalletProfileModal').then((m) => ({
    default: m.ServiceWalletProfileModal,
  }))
);
import {
  MultiPinServiceMapCard,
  resolveEntityCoords,
  type ServiceMapPinItem,
  useGoogleMapsClientConfig,
} from './components/GoogleMapsWidgets';
import { CurrencyProvider, useGlobalCurrency } from './context/CurrencyContext';
import {
  BRAND_LOGO_URL,
  DELIVERY_BOY_SERVICE_ITEM,
  SERVICE_ITEMS as BASE_SERVICE_ITEMS,
  ServiceItem,
  TAXI_SERVICE_ITEM,
} from './data/servicesData';
import { MART_PRODUCTS } from './data/martData';
import { SPA_TREATMENTS } from './data/spaData';
import {
  DEFAULT_SPLASH_IMAGE_URL,
  getSplashDurationSeconds,
  hydrateSplashConfigFromServer,
  useAdminPlatformData,
  useSplashConfig,
} from './utils/adminServicesStore';
import {
  getApprovedProvidersForService,
  hydrateAdminReferralAmountsFromServer,
  hydrateAutoVerifyDocumentsFromServer,
  hydrateBalanceVisibilityFromServer,
  hydrateCompanyWhatsAppFromServer,
  isServiceEnabledForCountry,
  runSixHourAutoApproveSweepNow,
  useSuperAdminPanel,
} from './utils/adminPanelStore';
import {
  AuthSession,
  canAccessService,
  clearAuthSession,
  getAuthSession,
  getPartnerAccounts,
  getPartnerApprovalSnapshot,
  getSavedActiveServiceId,
  getSavedPartnerBinding,
  resizeProfilePhotoFile,
  saveActiveServiceId,
  updateActiveCustomerPhoto,
} from './utils/authStorage';
import { getHomeTranslation } from './utils/homeTranslations';
import { getAppTranslations, translateDynamicMessage } from './utils/appTranslations';
import { LANGUAGE_OPTIONS } from './utils/i18nAndCurrency';
import { auth, peekPendingGoogleRedirectContext, signOutFirebase } from './firebase';
import {
  acceptFinanceOrderTransaction,
  AppServiceId,
  BOOKINGS_SYNCED_EVENT,
  declineAndReassignServiceOrder,
  findActiveIncompleteRideOrder,
  FINANCE_UPDATE_EVENT,
  getServiceFinanceState,
  isSingleOrderRideServiceKey,
  OPEN_RATING_MODAL_EVENT,
  ServiceFinanceOrderRecord,
  submitOrderRatingAndReview,
  useServiceFinance,
} from './utils/serviceFinanceStore';
import {
  getNotificationModeForService,
  isPartnerOrderRingSilenced,
  playIncomingAlertForService,
  playIphoneBellSound,
  requestPartnerNotificationPermission,
  setupNotificationAudioUnlock,
  silencePartnerOrderRing,
  stopPartnerOrderRingLoop,
  syncPartnerOrderRingLoop,
  triggerPartnerPushNotification,
} from './utils/notificationSound';
import { initServiceWorkerPushBridge } from './utils/webPushClient';
import {
  clearPartnerAlertedCache,
  doesPendingOrderMatchPartner,
  findLatestUnalertedPendingOrder,
  getPartnerCoordinatesForKmCheck,
  hasPartnerOrderBeenAlerted,
  hydrateServiceOrdersFromServer,
  initRealtimeOrderSync,
  isOrderAcceptedLocally,
  isOrderAlertFresh,
  isOrderAlertSnoozed,
  isOrderPassedLocally,
  isPendingOrderExpired,
  markPartnerOrderAlerted,
  snoozeOrderAlertFor60s,
  subscribeIncomingServiceOrders,
  syncPartnerAccountToServer,
} from './utils/realtimeOrderSync';
import { setPartnerNotificationsEnabled, usePartnerPortal } from './utils/partnerPortalStore';
import {
  reconcileStoredHomeServiceProfile,
  reconcileSuperAppCustomerWallet,
} from './utils/customerWalletLedger';
import {
  ensureTaxiRatesRealtimeSync,
  hydrateTaxiFleetRatesFromServer,
  updateTaxiRideStatusAdmin,
} from './utils/taxiAdminStore';
import {
  getAllDeliveryRidersMerged,
  initDeliveryBoyFirestoreSync,
  useDeliveryBoyStore,
} from './utils/deliveryBoyStore';
import {
  extractPartnerVehicleType,
  getCustomerOrdersCountryBanner,
  getShowingOrdersForCountryBanner,
  isSameCountry,
  normalizeCountryIso,
  normalizePartnerServiceKey,
} from './utils/countryMatching';

const HOME_ROTATING_OFFERS = [
  '20% OFF on EATS',
  'FREE Head Massage on SPA',
  'FREE Delivery on Grocery / Fast food',
  'Home service',
  'Mart',
] as const;

function HomeOfferPill({ paused }: { paused: boolean }) {
  const [offerIndex, setOfferIndex] = useState(0);

  useEffect(() => {
    if (paused) return;
    const intervalId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setOfferIndex((prev) => (prev + 1) % HOME_ROTATING_OFFERS.length);
    }, 3000);
    return () => window.clearInterval(intervalId);
  }, [paused]);

  return (
    <div
      aria-live="polite"
      className="min-w-0 sm:shrink-0 px-2 py-1 rounded bg-orange-500 text-white text-[10px] sm:text-xs font-semibold leading-tight text-center sm:whitespace-nowrap"
    >
      {HOME_ROTATING_OFFERS[offerIndex]}
    </div>
  );
}

function isPartnerServiceOnlineNow(serviceId: string, partnerId?: string): boolean {
  try {
    const rawSvc = normalizePartnerServiceKey(serviceId);
    const normalizedSvc = rawSvc === 'taxi' ? 'drive' : rawSvc;
    const portalRaw = window.localStorage.getItem('sc_partner_portal_v1');
    if (portalRaw) {
      const parsed = JSON.parse(portalRaw) as { shopOpenByKey?: Record<string, boolean> };
      const map = parsed.shopOpenByKey || {};
      const candidateKeys = [
        `${rawSvc}::${partnerId || `default-${rawSvc}`}`,
        `${normalizedSvc}::${partnerId || `default-${normalizedSvc}`}`,
        `${rawSvc}:${partnerId || `default-${rawSvc}`}`,
        `${normalizedSvc}:${partnerId || `default-${normalizedSvc}`}`,
      ];
      for (const k of candidateKeys) {
        if (typeof map[k] === 'boolean') {
          return map[k];
        }
      }
    }
    if (normalizedSvc === 'homeservices') {
      const profRaw = window.localStorage.getItem('sc_admin_v4_profile');
      if (profRaw) {
        const prof = JSON.parse(profRaw) as { role?: string; availability?: string };
        if (prof.role === 'Partner' && prof.availability && prof.availability !== 'Online') {
          return false;
        }
      }
    }
  } catch {
    // ignore storage read issues
  }
  return true;
}

function isPartnerSoundEnabledNow(serviceId: string, partnerId?: string): boolean {
  try {
    const rawSvc = normalizePartnerServiceKey(serviceId);
    const normalizedSvc = rawSvc === 'taxi' ? 'drive' : rawSvc;
    const portalRaw = window.localStorage.getItem('sc_partner_portal_v1');
    if (portalRaw) {
      const parsed = JSON.parse(portalRaw) as { notificationsByKey?: Record<string, boolean> };
      const map = parsed.notificationsByKey || {};
      const candidateKeys = [
        `${rawSvc}::${partnerId || `default-${rawSvc}`}`,
        `${normalizedSvc}::${partnerId || `default-${normalizedSvc}`}`,
        `${rawSvc}:${partnerId || `default-${rawSvc}`}`,
        `${normalizedSvc}:${partnerId || `default-${normalizedSvc}`}`,
      ];
      for (const k of candidateKeys) {
        if (typeof map[k] === 'boolean') {
          return map[k];
        }
      }
    }
  } catch {
    // ignore storage read issues
  }
  return true;
}

function resolveInitialSelectedService(
  session: AuthSession,
  managed: ServiceItem[],
  taxi: ServiceItem,
  delivery: ServiceItem = DELIVERY_BOY_SERVICE_ITEM
): ServiceItem | null {
  const findSvc = (id?: string | null): ServiceItem | null => {
    const clean = (id || '').trim().toLowerCase();
    if (!clean) return null;
    if (clean === TAXI_SERVICE_ITEM.id) return taxi;
    if (clean === DELIVERY_BOY_SERVICE_ITEM.id) return delivery;
    return (
      managed.find((s) => s.id.toLowerCase() === clean) ??
      BASE_SERVICE_ITEMS.find((s) => s.id.toLowerCase() === clean) ??
      null
    );
  };

  if (session.activeRole === 'partner') {
    const firstEntry = Object.entries(session.partnersByService).find(([sid]) => Boolean(sid));
    const partnerSvcId =
      firstEntry?.[1]?.serviceId ||
      firstEntry?.[0] ||
      getSavedPartnerBinding()?.partnerService ||
      getSavedActiveServiceId();
    const svc = findSvc(partnerSvcId);
    if (svc && canAccessService(session, svc.id)) {
      return svc;
    }
    return null;
  }

  if (session.activeRole === 'customer' || !session.activeRole) {
    const savedId = getSavedActiveServiceId();
    const svc = findSvc(savedId);
    if (svc && canAccessService(session, svc.id)) {
      return svc;
    }
    return null;
  }

  return null;
}

function AppContent() {
  const {
    selectedCountry,
    isCountryLocked,
    setGlobalCountry,
    lockedMessage,
    notifyLockedCountry,
    formatPrice,
    language,
    setLanguage,
  } = useGlobalCurrency();
  const t = getHomeTranslation(language);
  const at = getAppTranslations(language);
  const { services: managedServices, taxiService, deliveryService } = useAdminPlatformData();
  const { panel: superAdminPanel } = useSuperAdminPanel();
  const partnerPortal = usePartnerPortal();
  const deliveryStoreState = useDeliveryBoyStore();
  const [homeSearchQuery, setHomeSearchQuery] = useState('');
  const visibleServices = managedServices.filter((s) =>
    isServiceEnabledForCountry(s, selectedCountry.code, superAdminPanel)
  );
  const isTaxiVisible = isServiceEnabledForCountry(
    taxiService,
    selectedCountry.code,
    superAdminPanel
  );
  const isDeliveryVisible = isServiceEnabledForCountry(
    deliveryService,
    selectedCountry.code,
    superAdminPanel
  );
  const homeGridServices = [
    ...visibleServices,
    ...(isTaxiVisible ? [taxiService] : []),
    ...(isDeliveryVisible ? [deliveryService] : []),
  ];
  const [authSession, setAuthSession] = useState<AuthSession>(() => getAuthSession());
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(() =>
    resolveInitialSelectedService(getAuthSession(), managedServices, taxiService, deliveryService)
  );
  const activeSelectedService = selectedService
    ? selectedService.id === TAXI_SERVICE_ITEM.id
      ? taxiService
      : selectedService.id === DELIVERY_BOY_SERVICE_ITEM.id
        ? deliveryService
        : managedServices.find((s) => s.id === selectedService.id) ?? selectedService
    : null;
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [adminPortalMode, setAdminPortalMode] = useState<'admin' | 'manager'>('admin');
  const [isPartnerWalletOpen, setIsPartnerWalletOpen] = useState(false);
  const [isPartnerPortalOpen, setIsPartnerPortalOpen] = useState(false);
  const [isCustomerProfileOpen, setIsCustomerProfileOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [logoutConfirmState, setLogoutConfirmState] = useState<{
    open: boolean;
    allowSwitchService: boolean;
  }>({ open: false, allowSwitchService: false });

  const [incomingPartnerOrder, setIncomingPartnerOrder] =
    useState<ServiceFinanceOrderRecord | null>(null);
  const [incomingOrderCountdownSec, setIncomingOrderCountdownSec] = useState<number>(30);
  const incomingOrderTimeoutRef = useRef<Set<string>>(new Set());
  const [partnerPortalInitService, setPartnerPortalInitService] =
    useState<PortalServiceId | null>(null);
  const [isAuthGateOpen, setIsAuthGateOpen] = useState(false);
  const [authInitialStep, setAuthInitialStep] = useState<AuthModalStep>('choose-role');
  const [authInitialCustomerMode, setAuthInitialCustomerMode] = useState<'signup' | 'login' | undefined>(
    undefined
  );
  const [authInitialPartnerMode, setAuthInitialPartnerMode] = useState<'signup' | 'login' | undefined>(
    undefined
  );
  const [authInitialPartnerServiceId, setAuthInitialPartnerServiceId] = useState<
    string | null | undefined
  >(undefined);
  const [pendingService, setPendingService] = useState<ServiceItem | null>(null);
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.sessionStorage.getItem('sc_splash_done_v1') !== '1';
    } catch {
      return true;
    }
  });
  const [firestoreWriteError, setFirestoreWriteError] = useState<string | null>(null);
  const [isOwnerAdminRoute, setIsOwnerAdminRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname.toLowerCase();
    const h = window.location.hash.toLowerCase();
    const q = new URLSearchParams(window.location.search).get('admin');
    return p === '/admin' || p.startsWith('/admin/') || h.startsWith('#/admin') || q === '1';
  });
  const { imageUrl: splashImageUrl } = useSplashConfig();
  const mapsConfig = useGoogleMapsClientConfig();
  const [expandedHomeCardMapId, setExpandedHomeCardMapId] = useState<string | null>(null);
  const customerAvatarInputRef = useRef<HTMLInputElement | null>(null);

  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const managerTapCountRef = useRef(0);
  const managerTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncedPartnerSigRef = useRef<Map<string, string>>(new Map());
  const authSessionSigRef = useRef<string>('');
  const historyGuardActiveRef = useRef(false);
  const partnerExitedToCardsRef = useRef(false);
  const prevAuthRoleRef = useRef<AuthSession['activeRole']>(authSession.activeRole);
  const serviceHistoryRef = useRef<Array<ServiceItem | null>>([]);
  const selectedServiceRef = useRef<ServiceItem | null>(selectedService);
  selectedServiceRef.current = selectedService;
  const languageRef = useRef(language);
  languageRef.current = language;
  const incomingPartnerOrderIdRef = useRef<string | null>(incomingPartnerOrder?.id ?? null);
  incomingPartnerOrderIdRef.current = incomingPartnerOrder?.id ?? null;
  const managedServicesRef = useRef(managedServices);
  const taxiServiceRef = useRef(taxiService);
  const deliveryServiceRef = useRef(deliveryService);
  managedServicesRef.current = managedServices;
  taxiServiceRef.current = taxiService;
  deliveryServiceRef.current = deliveryService;

  const setAndPersistSelectedService = useCallback(
    (svc: ServiceItem | null, opts?: { recordHistory?: boolean }) => {
      if (svc) {
        partnerExitedToCardsRef.current = false;
        setExpandedHomeCardMapId(null);
      }
      if (opts?.recordHistory !== false) {
        const prev = selectedServiceRef.current;
        if ((prev?.id ?? null) !== (svc?.id ?? null)) {
          const hist = serviceHistoryRef.current;
          const tail = hist[hist.length - 1];
          if (hist.length === 0 || (tail?.id ?? null) !== (prev?.id ?? null)) {
            serviceHistoryRef.current = [...hist.slice(-19), prev];
          }
          if (svc) {
            try {
              window.history.pushState({ scNav: svc.id }, '', window.location.href);
            } catch {
              // ignore restricted iframe history environments
            }
          }
        }
      }
      saveActiveServiceId(svc?.id ?? null);
      setSelectedService(svc);
    },
    []
  );

  useEffect(() => {
    let active = true;
    let initialFinished = false;
    const finishSplash = () => {
      initialFinished = true;
      setShowSplash(false);
      try {
        window.sessionStorage.setItem('sc_splash_done_v1', '1');
      } catch {
        // ignore storage errors
      }
    };
    const alreadyShown = (() => {
      try {
        return window.sessionStorage.getItem('sc_splash_done_v1') === '1';
      } catch {
        return false;
      }
    })();
    const splashStartedAt = Date.now();
    let splashTimer = window.setTimeout(
      finishSplash,
      alreadyShown ? 0 : getSplashDurationSeconds() * 1000
    );

    void hydrateSplashConfigFromServer().then((cfg) => {
      if (!active || initialFinished || alreadyShown) return;
      const elapsed = Date.now() - splashStartedAt;
      const targetMs = cfg.durationSeconds * 1000;
      const remainingMs = Math.max(0, targetMs - elapsed);
      window.clearTimeout(splashTimer);
      splashTimer = window.setTimeout(finishSplash, remainingMs);
    });

    let previewTimer: number | null = null;
    const onPreviewSplash = () => {
      setShowSplash(true);
      if (previewTimer) window.clearTimeout(previewTimer);
      previewTimer = window.setTimeout(() => {
        setShowSplash(false);
      }, getSplashDurationSeconds() * 1000);
    };
    window.addEventListener('sc-preview-splash', onPreviewSplash);

    return () => {
      active = false;
      window.clearTimeout(splashTimer);
      if (previewTimer) window.clearTimeout(previewTimer);
      window.removeEventListener('sc-preview-splash', onPreviewSplash);
    };
  }, []);

  useEffect(() => {
    if (!firestoreWriteError) return;
    const timer = window.setTimeout(() => {
      setFirestoreWriteError(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [firestoreWriteError]);

  useEffect(() => {
    const syncRoute = () => {
      const p = window.location.pathname.toLowerCase();
      const h = window.location.hash.toLowerCase();
      const q = new URLSearchParams(window.location.search).get('admin');
      setIsOwnerAdminRoute(
        p === '/admin' || p.startsWith('/admin/') || h.startsWith('#/admin') || q === '1'
      );
    };
    const onWriteError = (ev: Event) => {
      const msg = (ev as CustomEvent<{ message?: string }>).detail?.message;
      if (msg) {
        setFirestoreWriteError(msg);
      }
    };
    const onWriteCleared = () => {
      setFirestoreWriteError(null);
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('sc-firestore-write-error', onWriteError);
    window.addEventListener('sc-firestore-write-cleared', onWriteCleared);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('sc-firestore-write-error', onWriteError);
      window.removeEventListener('sc-firestore-write-cleared', onWriteCleared);
    };
  }, []);

  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const urlRef = (sp.get('ref') || sp.get('referral') || '').trim().toUpperCase();
      if (urlRef && !window.localStorage.getItem('smartdrive_pending_ref')) {
        window.localStorage.setItem('smartdrive_pending_ref', urlRef);
      }
    } catch {
      // ignore URL or storage access issues
    }
    reconcileSuperAppCustomerWallet();
    reconcileStoredHomeServiceProfile();
    void hydrateCompanyWhatsAppFromServer();
    void hydrateAdminReferralAmountsFromServer();
    void hydrateBalanceVisibilityFromServer();
    void hydrateAutoVerifyDocumentsFromServer().then(() =>
      runSixHourAutoApproveSweepNow({ forceIncludeRecent: false })
    );
    const autoApproveTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof window !== 'undefined' && (window as unknown as { __SC_ADMIN_MODAL_OPEN__?: boolean }).__SC_ADMIN_MODAL_OPEN__) {
        return;
      }
      void runSixHourAutoApproveSweepNow({ forceIncludeRecent: false });
    }, 60_000);
    ensureTaxiRatesRealtimeSync();
    void hydrateTaxiFleetRatesFromServer();
    initRealtimeOrderSync();
    initDeliveryBoyFirestoreSync();
    const cleanupAudio = setupNotificationAudioUnlock();
    const cleanupSwPushBridge = initServiceWorkerPushBridge(() => {
      void hydrateServiceOrdersFromServer({ notifyNew: true });
    });
    const getSessionSignature = (s: AuthSession) =>
      JSON.stringify({
        activeRole: s.activeRole,
        customer: s.customer
          ? {
              id: s.customer.id,
              mobile: s.customer.mobile,
              name: s.customer.name,
              countryCode: s.customer.countryCode,
              photoUrl: s.customer.photoUrl,
            }
          : null,
        partnersByService: Object.fromEntries(
          Object.entries(s.partnersByService).map(([k, v]) => [
            k,
            {
              id: v.id,
              serviceId: v.serviceId,
              mobile: v.mobile,
              name: v.name,
              countryCode: v.countryCode,
              vehicleDetails: v.vehicleDetails,
              photoUrl: v.photoUrl,
            },
          ])
        ),
      });
    authSessionSigRef.current = getSessionSignature(getAuthSession());
    const syncAuth = () => {
      const liveSession = getAuthSession();
      const nextSig = getSessionSignature(liveSession);
      if (nextSig === authSessionSigRef.current) {
        return;
      }
      authSessionSigRef.current = nextSig;
      const prevRole = prevAuthRoleRef.current;
      prevAuthRoleRef.current = liveSession.activeRole;
      if (liveSession.activeRole !== 'partner' || prevRole !== 'partner') {
        partnerExitedToCardsRef.current = false;
      }
      setAuthSession(liveSession);
      setSelectedService((prevSvc) => {
        if (!liveSession.activeRole) {
          if (prevRole === null && prevSvc && canAccessService(liveSession, prevSvc.id)) {
            return prevSvc;
          }
          saveActiveServiceId(null);
          return null;
        }
        if (liveSession.activeRole === 'partner') {
          if (prevSvc && canAccessService(liveSession, prevSvc.id)) {
            return prevSvc;
          }
          if (partnerExitedToCardsRef.current && prevRole === 'partner') {
            return null;
          }
          const restored = resolveInitialSelectedService(
            liveSession,
            managedServicesRef.current,
            taxiServiceRef.current,
            deliveryServiceRef.current
          );
          if (restored) {
            saveActiveServiceId(restored.id);
            return restored;
          }
          return prevSvc && canAccessService(liveSession, prevSvc.id) ? prevSvc : null;
        }
        if (prevSvc) {
          return canAccessService(liveSession, prevSvc.id) ? prevSvc : null;
        }
        return resolveInitialSelectedService(
          liveSession,
          managedServicesRef.current,
          taxiServiceRef.current,
          deliveryServiceRef.current
        );
      });
    };
    const openManagerPortal = () => {
      try {
        if (window.location.pathname === '/admin') {
          window.history.pushState({}, '', '/');
        }
      } catch {
        // ignore history restrictions
      }
      setIsOwnerAdminRoute(false);
      setAdminPortalMode('manager');
      setIsAdminOpen(true);
    };
    window.addEventListener('sc-open-manager-portal', openManagerPortal);
    window.addEventListener('sc-auth-session-updated', syncAuth);
    window.addEventListener('sc-customer-account-updated', syncAuth);
    window.addEventListener('sc-partner-account-updated', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.clearInterval(autoApproveTimer);
      cleanupAudio();
      cleanupSwPushBridge();
      window.removeEventListener('sc-open-manager-portal', openManagerPortal);
      window.removeEventListener('sc-auth-session-updated', syncAuth);
      window.removeEventListener('sc-customer-account-updated', syncAuth);
      window.removeEventListener('sc-partner-account-updated', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  // Anchor Partner inside Partner Dashboard on fresh session/modal return unless Partner explicitly navigated back to Smart Choice Cards
  useEffect(() => {
    if (
      authSession.activeRole === 'partner' &&
      !partnerExitedToCardsRef.current &&
      !selectedService &&
      !isAuthGateOpen &&
      !isAdminOpen &&
      !isPartnerPortalOpen &&
      !isPartnerWalletOpen
    ) {
      const restored = resolveInitialSelectedService(
        authSession,
        managedServices,
        taxiService,
        deliveryService
      );
      if (restored) {
        saveActiveServiceId(restored.id);
        setSelectedService(restored);
      }
    }
  }, [
    authSession,
    selectedService,
    isAuthGateOpen,
    isAdminOpen,
    isPartnerPortalOpen,
    isPartnerWalletOpen,
    managedServices,
    taxiService,
    deliveryService,
  ]);

  const openLogoutConfirmPopup = useCallback(() => {
    setLogoutConfirmState({ open: true, allowSwitchService: false });
  }, []);

  useEffect(() => {
    const onOpenLogout = () => openLogoutConfirmPopup();
    window.addEventListener('sc-open-logout-confirm', onOpenLogout);
    return () => window.removeEventListener('sc-open-logout-confirm', onOpenLogout);
  }, [openLogoutConfirmPopup]);

  const uiBackStateRef = useRef({
    logoutOpen: false,
    customerProfileOpen: false,
    partnerWalletOpen: false,
    partnerPortalOpen: false,
    adminOpen: false,
    authGateOpen: false,
    expandedMapId: null as string | null,
    activeRole: authSession.activeRole,
  });
  uiBackStateRef.current = {
    logoutOpen: logoutConfirmState.open,
    customerProfileOpen: isCustomerProfileOpen,
    partnerWalletOpen: isPartnerWalletOpen,
    partnerPortalOpen: isPartnerPortalOpen,
    adminOpen: isAdminOpen,
    authGateOpen: isAuthGateOpen,
    expandedMapId: expandedHomeCardMapId,
    activeRole: authSession.activeRole,
  };

  const handleCustomerBackNavigation = useCallback(() => {
    const ui = uiBackStateRef.current;
    if (ui.logoutOpen) {
      setLogoutConfirmState({ open: false, allowSwitchService: false });
      return;
    }
    if (ui.authGateOpen) {
      setIsAuthGateOpen(false);
      setPendingService(null);
      return;
    }

    if (selectedServiceRef.current) {
      if (ui.activeRole === 'partner') {
        partnerExitedToCardsRef.current = true;
      }
      setExpandedHomeCardMapId(null);
      serviceHistoryRef.current = [];
      setAndPersistSelectedService(null, { recordHistory: false });
      return;
    }

    if (ui.customerProfileOpen) {
      setIsCustomerProfileOpen(false);
      return;
    }
    if (ui.partnerWalletOpen) {
      setIsPartnerWalletOpen(false);
      return;
    }
    if (ui.partnerPortalOpen) {
      setIsPartnerPortalOpen(false);
      return;
    }
    if (ui.adminOpen) {
      setIsAdminOpen(false);
      return;
    }
    if (ui.expandedMapId) {
      setExpandedHomeCardMapId(null);
      return;
    }

    const currentSvcId: string | null = null;
    while (serviceHistoryRef.current.length > 0) {
      const prevSvc = serviceHistoryRef.current.pop() ?? null;
      if ((prevSvc?.id ?? null) !== currentSvcId) {
        if (prevSvc === null && ui.activeRole === 'partner') {
          break;
        }
        setAndPersistSelectedService(prevSvc, { recordHistory: false });
        return;
      }
    }
  }, [setAndPersistSelectedService]);

  // Browser/Hardware Back Button always returns to previous screen or Customer Home / Main Menu (never triggers logout)
  useEffect(() => {
    const needsHistoryGuard = Boolean(authSession.activeRole || selectedService);
    if (!needsHistoryGuard) {
      historyGuardActiveRef.current = false;
      return;
    }

    if (!historyGuardActiveRef.current) {
      try {
        window.history.replaceState({ scEntry: true }, '', window.location.href);
        window.history.pushState({ scDashboardGuard: true }, '', window.location.href);
        historyGuardActiveRef.current = true;
      } catch {
        // ignore restricted iframe history environments
      }
    }

    const handlePopState = () => {
      try {
        window.history.pushState({ scDashboardGuard: true }, '', window.location.href);
      } catch {
        // ignore restricted iframe history environments
      }
      const ev = new CustomEvent('sc-hardware-back', { cancelable: true });
      window.dispatchEvent(ev);
      if (!ev.defaultPrevented) {
        handleCustomerBackNavigation();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [authSession.activeRole, selectedService, handleCustomerBackNavigation]);

  useEffect(() => {
    const syncCurrentPartners = () => {
      const liveSession = getAuthSession();
      if (liveSession.activeRole !== 'partner') {
        syncedPartnerSigRef.current.clear();
        return;
      }
      const allPartners = getPartnerAccounts();
      Object.values(liveSession.partnersByService).forEach((p) => {
        const storedAcc = allPartners.find((acc) => acc.id === p.id);
        const snap = getPartnerApprovalSnapshot(p.id);
        const actualStatus =
          storedAcc?.approvalStatus === 'approved'
            ? 'approved'
            : snap?.status || storedAcc?.approvalStatus || 'approved';
        const onlineNow =
          actualStatus === 'approved' && isPartnerServiceOnlineNow(p.serviceId, p.id);
        const sig = `${p.id}:${p.serviceId}:${actualStatus}:${onlineNow}:${p.name}`;
        if (syncedPartnerSigRef.current.get(p.id) === sig) return;
        syncedPartnerSigRef.current.set(p.id, sig);
        syncPartnerAccountToServer({
          id: p.id,
          serviceId: p.serviceId,
          name: p.name,
          phone: p.mobile,
          whatsappNumber: p.whatsappNumber || storedAcc?.whatsappNumber,
          email: p.email || storedAcc?.email,
          photoUrl: p.photoUrl,
          countryCode: p.countryCode,
          city: p.partnerCity || storedAcc?.partnerCity || storedAcc?.registrationProfile?.city,
          vehicleDetails: p.vehicleDetails,
          registrationProfile: storedAcc?.registrationProfile,
          approvalStatus: actualStatus,
          isOnline: onlineNow,
        });
      });
    };

    syncCurrentPartners();
    window.addEventListener('sc-partner-portal-updated', syncCurrentPartners);
    window.addEventListener('sc-partner-account-updated', syncCurrentPartners);
    return () => {
      window.removeEventListener('sc-partner-portal-updated', syncCurrentPartners);
      window.removeEventListener('sc-partner-account-updated', syncCurrentPartners);
    };
  }, [authSession]);

  const openAuthGateClean = (opts: {
    step: AuthModalStep;
    pendingSvc?: ServiceItem | null;
    customerMode?: 'signup' | 'login';
    partnerMode?: 'signup' | 'login';
    partnerServiceId?: string | null;
  }) => {
    setIsAdminOpen(false);
    setIsPartnerPortalOpen(false);
    setIsPartnerWalletOpen(false);
    setLogoutConfirmState({ open: false, allowSwitchService: false });
    setPendingService(opts.pendingSvc ?? null);
    setAuthInitialStep(opts.step);
    setAuthInitialCustomerMode(opts.customerMode);
    setAuthInitialPartnerMode(opts.partnerMode);
    setAuthInitialPartnerServiceId(opts.partnerServiceId);
    setIsAuthGateOpen(true);
  };

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(LOGIN_AUTORECOVER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LoginAutoRecoverTarget> & { consumed?: boolean };
        if (
          !parsed.consumed &&
          typeof parsed.ts === 'number' &&
          Date.now() - parsed.ts < 15000 &&
          parsed.step
        ) {
          window.sessionStorage.setItem(
            LOGIN_AUTORECOVER_STORAGE_KEY,
            JSON.stringify({ ...parsed, consumed: true })
          );
          const svcIdClean = (parsed.serviceId || '').trim().toLowerCase();
          const targetSvc = svcIdClean
            ? svcIdClean === TAXI_SERVICE_ITEM.id
              ? taxiServiceRef.current
              : svcIdClean === DELIVERY_BOY_SERVICE_ITEM.id
                ? deliveryServiceRef.current
                : managedServicesRef.current.find((s) => s.id.toLowerCase() === svcIdClean) ??
                  BASE_SERVICE_ITEMS.find((s) => s.id.toLowerCase() === svcIdClean) ??
                  null
            : null;
          openAuthGateClean({
            step: parsed.step,
            pendingSvc: targetSvc,
            customerMode: parsed.customerMode,
            partnerMode: parsed.partnerMode,
            partnerServiceId: parsed.serviceId ?? null,
          });
          setToastMessage(translateDynamicMessage('Login page refreshed — ready to type!', language));
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
          toastTimerRef.current = setTimeout(() => setToastMessage(null), 3500);
        }
      }
    } catch {
      // ignore storage errors
    }
    try {
      const pendingGoogle = peekPendingGoogleRedirectContext();
      if (pendingGoogle) {
        if (pendingGoogle.target === 'admin') {
          setAdminPortalMode('admin');
          setIsAdminOpen(true);
        } else if (pendingGoogle.target === 'partner') {
          const svcIdClean = (pendingGoogle.serviceId || '').trim().toLowerCase();
          const targetSvc = svcIdClean
            ? svcIdClean === TAXI_SERVICE_ITEM.id
              ? taxiServiceRef.current
              : svcIdClean === DELIVERY_BOY_SERVICE_ITEM.id
                ? deliveryServiceRef.current
                : managedServicesRef.current.find((s) => s.id.toLowerCase() === svcIdClean) ??
                  BASE_SERVICE_ITEMS.find((s) => s.id.toLowerCase() === svcIdClean) ??
                  null
            : null;
          openAuthGateClean({
            step: 'partner-form',
            pendingSvc: targetSvc,
            partnerMode: 'login',
            partnerServiceId: pendingGoogle.serviceId ?? null,
          });
        } else if (pendingGoogle.target === 'customer') {
          openAuthGateClean({
            step: 'customer-form',
            customerMode: 'login',
          });
        }
      }
    } catch {
      // ignore redirect context errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onAuthRequired = () => {
      const liveSess = getAuthSession();
      if (liveSess.activeRole === 'customer' || liveSess.activeRole === 'partner') {
        return;
      }
      setToastMessage(
        translateDynamicMessage(
          'Sign in with Google or Phone to sync live bookings across devices.',
          languageRef.current
        )
      );
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToastMessage(null), 4000);
      openAuthGateClean({ step: 'choose-role', pendingSvc: null });
    };
    window.addEventListener('sc-firestore-auth-required', onAuthRequired);
    return () => {
      window.removeEventListener('sc-firestore-auth-required', onAuthRequired);
    };
  }, []);

  const showToast = (message: string) => {
    setToastMessage(translateDynamicMessage(message, language));
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const handleSecretAdminTap = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);

    if (tapCountRef.current >= 10) {
      tapCountRef.current = 0;
      setAdminPortalMode('admin');
      setIsAdminOpen(true);
      return;
    }

    tapTimerRef.current = setTimeout(() => {
      tapCountRef.current = 0;
    }, 5000);
  };

  const handleSecretManagerTap = () => {
    managerTapCountRef.current += 1;
    if (managerTapTimerRef.current) clearTimeout(managerTapTimerRef.current);

    if (managerTapCountRef.current >= 3) {
      managerTapCountRef.current = 0;
      setAdminPortalMode('manager');
      setIsAdminOpen(true);
      return;
    }

    managerTapTimerRef.current = setTimeout(() => {
      managerTapCountRef.current = 0;
    }, 3000);
  };

  const resolveServiceById = (serviceId?: string | null): ServiceItem | null => {
    if (!serviceId) return null;
    const clean = serviceId.trim().toLowerCase();
    if (!clean) return null;
    if (clean === TAXI_SERVICE_ITEM.id) return taxiService;
    if (clean === DELIVERY_BOY_SERVICE_ITEM.id) return deliveryService;
    return (
      managedServices.find((s) => s.id.toLowerCase() === clean) ??
      BASE_SERVICE_ITEMS.find((s) => s.id.toLowerCase() === clean) ??
      null
    );
  };

  useEffect(() => {
    const onOpenService = (e: Event) => {
      const detail = (e as CustomEvent<{ serviceId?: string }>).detail;
      const targetId = detail?.serviceId?.trim().toLowerCase();
      if (!targetId) return;
      const found =
        targetId === TAXI_SERVICE_ITEM.id
          ? taxiServiceRef.current
          : targetId === DELIVERY_BOY_SERVICE_ITEM.id
            ? deliveryServiceRef.current
            : managedServicesRef.current.find((s) => s.id.toLowerCase() === targetId) ??
              BASE_SERVICE_ITEMS.find((s) => s.id.toLowerCase() === targetId) ??
              null;
      if (found) {
        setAndPersistSelectedService(found);
      }
    };
    const onGoCustomerHome = () => {
      if (uiBackStateRef.current.activeRole === 'partner') {
        partnerExitedToCardsRef.current = true;
      }
      setExpandedHomeCardMapId(null);
      serviceHistoryRef.current = [];
      setAndPersistSelectedService(null, { recordHistory: false });
    };
    window.addEventListener('sc-open-service', onOpenService);
    window.addEventListener('sc-go-customer-home', onGoCustomerHome);
    return () => {
      window.removeEventListener('sc-open-service', onOpenService);
      window.removeEventListener('sc-go-customer-home', onGoCustomerHome);
    };
  }, [setAndPersistSelectedService]);

  const handleServiceCardClick = (service: ServiceItem) => {
    if (service.id === DELIVERY_BOY_SERVICE_ITEM.id) {
      if (
        authSession.activeRole === 'partner' &&
        authSession.partnersByService.delivery &&
        canAccessService(authSession, 'delivery')
      ) {
        setAndPersistSelectedService(service);
        showToast(`${service.title} Rider Dashboard - Welcome Back`);
        return;
      }
      openAuthGateClean({
        step: 'partner-form',
        pendingSvc: service,
        partnerMode: 'signup',
        partnerServiceId: 'delivery',
      });
      return;
    }
    if (canAccessService(authSession, service.id)) {
      setAndPersistSelectedService(service);
      if (authSession.activeRole === 'partner') {
        showToast(`${service.title} Partner - Welcome Back`);
      }
      return;
    }
    if (service.id === 'marketplace' && authSession.activeRole !== 'partner') {
      openAuthGateClean({
        step: 'customer-form',
        pendingSvc: service,
        customerMode: 'login',
      });
      return;
    }
    openAuthGateClean({ step: 'choose-role', pendingSvc: service });
  };

  const handleSignOut = () => {
    clearPartnerAlertedCache();
    syncPartnerOrderRingLoop('app-global-partner', []);
    stopPartnerOrderRingLoop();
    setIncomingPartnerOrder(null);
    setLogoutConfirmState({ open: false, allowSwitchService: false });
    setExpandedHomeCardMapId(null);
    partnerExitedToCardsRef.current = false;
    serviceHistoryRef.current = [];
    saveActiveServiceId(null);
    const empty = clearAuthSession();
    setAuthSession(empty);
    setSelectedService(null);
    void signOutFirebase();
    showToast(at.signedOutToast);
  };

  useEffect(() => {
    const handleLocked = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      showToast(detail || lockedMessage);
    };
    window.addEventListener('sc-country-locked', handleLocked);
    return () => window.removeEventListener('sc-country-locked', handleLocked);
  }, [lockedMessage]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [selectedService?.id]);

  const activePartnerTitles = Object.keys(authSession.partnersByService).map((id) =>
    id === TAXI_SERVICE_ITEM.id
      ? TAXI_SERVICE_ITEM.title
      : id === DELIVERY_BOY_SERVICE_ITEM.id
        ? DELIVERY_BOY_SERVICE_ITEM.title
        : managedServices.find((s) => s.id === id)?.title ?? id.toUpperCase()
  );
  const firstPartnerEntry = Object.entries(authSession.partnersByService).find(
    ([sid]) => Boolean(sid)
  );
  const rawFirstPartnerId = firstPartnerEntry?.[0] as PortalServiceId | undefined;
  const defaultPortalServiceId: PortalServiceId = rawFirstPartnerId || 'drive';
  const defaultWalletServiceId: AppServiceId =
    defaultPortalServiceId === 'taxi' ? 'drive' : defaultPortalServiceId;
  const activePartnerDisplayName =
    firstPartnerEntry?.[1]?.name || authSession.customer?.name || 'Smart Choice Partner';

  const homeSearchResults = useMemo(() => {
    const q = homeSearchQuery.trim().toLowerCase();
    if (!q) return [];

    type SearchHit = {
      key: string;
      title: string;
      subtitle: string;
      badge: string;
      priceAmount?: number;
      photoUrl?: string;
      iconName: string;
      service: ServiceItem;
    };

    const hits: SearchHit[] = [];
    const seen = new Set<string>();
    const svcMap = new Map<string, ServiceItem>();
    for (const svc of homeGridServices) {
      svcMap.set(svc.id.toLowerCase(), svc);
    }

    const pushHit = (hit: SearchHit) => {
      if (hits.length >= 12) return;
      const dedupeKey = `${hit.service.id.toLowerCase()}::${hit.title.trim().toLowerCase()}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      hits.push(hit);
    };

    // 1. Matching top-level services
    for (const svc of homeGridServices) {
      const text = `${svc.title} ${svc.subtitle} ${svc.description} ${svc.highlights.join(' ')}`.toLowerCase();
      if (text.includes(q)) {
        pushHit({
          key: `svc-${svc.id}`,
          title: svc.title,
          subtitle: svc.subtitle,
          badge: 'Service',
          photoUrl: svc.imageUrl,
          iconName: svc.iconName,
          service: svc,
        });
      }
    }

    // 2. Partner-added catalog items across visible services (filtered by current country & override status)
    for (const [svcKey, items] of Object.entries(partnerPortal.catalogByService)) {
      const targetSvc =
        svcMap.get(svcKey.toLowerCase()) ||
        (svcKey === 'drive' ? svcMap.get('taxi') : undefined);
      if (!targetSvc || !Array.isArray(items)) continue;
      for (const item of items) {
        if (!item.available) continue;
        if (item.countryCode && !isSameCountry(item.countryCode, selectedCountry.code)) continue;
        const ov = superAdminPanel.itemOverrides[item.id];
        if (ov && (ov.available === false || ov.approvalStatus === 'rejected')) continue;
        const hay = `${item.name} ${item.category || ''} ${item.details || ''} ${item.sellerName || ''} ${targetSvc.title}`.toLowerCase();
        if (!hay.includes(q)) continue;
        const finalPrice =
          typeof ov?.priceAmount === 'number'
            ? ov.priceAmount
            : typeof ov?.price === 'number'
              ? ov.price
              : item.price;
        pushHit({
          key: `pt-${svcKey}-${item.id}`,
          title: item.name,
          subtitle: `${targetSvc.title}${item.category ? ` • ${item.category}` : ''}${item.sellerName ? ` • ${item.sellerName}` : ''}`,
          badge: targetSvc.title,
          priceAmount: finalPrice,
          photoUrl: ov?.photoUrl || item.photos?.[0] || targetSvc.imageUrl,
          iconName: targetSvc.iconName,
          service: targetSvc,
        });
      }
    }

    // 3. Built-in service catalog items
    for (const svc of homeGridServices) {
      for (const item of svc.catalog || []) {
        if (item.countryCode && !isSameCountry(item.countryCode, selectedCountry.code)) continue;
        const ov = superAdminPanel.itemOverrides[item.id];
        if (ov && (ov.available === false || ov.approvalStatus === 'rejected')) continue;
        const hay = `${item.name} ${item.category} ${item.description} ${svc.title}`.toLowerCase();
        if (!hay.includes(q)) continue;
        const finalPrice =
          typeof ov?.priceAmount === 'number'
            ? ov.priceAmount
            : typeof ov?.price === 'number'
              ? ov.price
              : item.priceAmount;
        pushHit({
          key: `cat-${svc.id}-${item.id}`,
          title: item.name,
          subtitle: `${svc.title} • ${item.category}`,
          badge: svc.title,
          priceAmount: finalPrice,
          photoUrl: ov?.photoUrl || item.imageUrl || svc.imageUrl,
          iconName: item.iconName || svc.iconName,
          service: svc,
        });
      }
    }

    // 4. Built-in Mart products
    const martSvc = svcMap.get('mart');
    if (martSvc) {
      for (const prod of MART_PRODUCTS) {
        const ov = superAdminPanel.itemOverrides[prod.id];
        if (ov && (ov.available === false || ov.approvalStatus === 'rejected')) continue;
        const hay = `${prod.name} ${prod.brand} ${prod.category} ${prod.description}`.toLowerCase();
        if (!hay.includes(q)) continue;
        const finalPrice =
          typeof ov?.priceAmount === 'number'
            ? ov.priceAmount
            : typeof ov?.price === 'number'
              ? ov.price
              : prod.priceAmount;
        pushHit({
          key: `mart-${prod.id}`,
          title: prod.name,
          subtitle: `${martSvc.title} • ${prod.category}`,
          badge: martSvc.title,
          priceAmount: finalPrice,
          photoUrl: ov?.photoUrl || prod.imageUrl,
          iconName: martSvc.iconName,
          service: martSvc,
        });
      }
    }

    // 5. Built-in Spa treatments
    const spaSvc = svcMap.get('spa');
    if (spaSvc) {
      for (const tr of SPA_TREATMENTS) {
        const ov = superAdminPanel.itemOverrides[tr.id];
        if (ov && (ov.available === false || ov.approvalStatus === 'rejected')) continue;
        const hay = `${tr.name} ${tr.category} ${tr.wing} ${tr.description}`.toLowerCase();
        if (!hay.includes(q)) continue;
        const finalPrice =
          typeof ov?.priceAmount === 'number'
            ? ov.priceAmount
            : typeof ov?.price === 'number'
              ? ov.price
              : tr.priceAmount;
        pushHit({
          key: `spa-${tr.id}`,
          title: tr.name,
          subtitle: `${spaSvc.title} • ${tr.category}`,
          badge: spaSvc.title,
          priceAmount: finalPrice,
          photoUrl: ov?.photoUrl || tr.imageUrl,
          iconName: spaSvc.iconName,
          service: spaSvc,
        });
      }
    }

    return hits;
  }, [
    homeSearchQuery,
    homeGridServices,
    partnerPortal.catalogByService,
    selectedCountry.code,
    superAdminPanel.itemOverrides,
  ]);

  const financeState = useServiceFinance();
  const [ratingModalOrderId, setRatingModalOrderId] = useState<string | null>(null);
  const prevOrderDeliveryStateRef = useRef<Map<string, boolean>>(new Map());

  const getDismissedRatingIds = (): Set<string> => {
    try {
      const raw = window.sessionStorage.getItem('sc_dismissed_rating_ids_v1');
      if (raw) {
        const arr = JSON.parse(raw) as unknown;
        if (Array.isArray(arr)) {
          return new Set(arr.map((x) => String(x)));
        }
      }
    } catch {
      // ignore storage errors
    }
    return new Set();
  };

  const markRatingModalDismissed = (orderId: string) => {
    try {
      const next = getDismissedRatingIds();
      next.add(orderId);
      window.sessionStorage.setItem(
        'sc_dismissed_rating_ids_v1',
        JSON.stringify(Array.from(next).slice(-100))
      );
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    const onOpenRating = (e: Event) => {
      const detail = (e as CustomEvent<{ orderId?: string }>).detail;
      if (detail?.orderId) {
        setRatingModalOrderId(detail.orderId);
      }
    };
    window.addEventListener(OPEN_RATING_MODAL_EVENT, onOpenRating);
    return () => window.removeEventListener(OPEN_RATING_MODAL_EVENT, onOpenRating);
  }, []);

  useEffect(() => {
    const checkDeliveredOrders = () => {
      const state = getServiceFinanceState();
      const prevMap = prevOrderDeliveryStateRef.current;
      const isCustomerRole = authSession.activeRole === 'customer';
      const activeCustName = (authSession.customer?.name || '').trim().toLowerCase();
      const dismissed = getDismissedRatingIds();
      const nowMs = Date.now();
      let candidateToPrompt: ServiceFinanceOrderRecord | null = null;

      for (const ord of state.orders) {
        const isDelivered =
          ord.bookingStatus === 'completed' || (ord.flowStageIndex ?? 0) >= 5;
        const wasDelivered = prevMap.get(ord.id);
        prevMap.set(ord.id, isDelivered);

        if (!isCustomerRole || !isDelivered) continue;
        if (typeof ord.customerRating === 'number' && ord.customerRating >= 1) continue;
        if (dismissed.has(ord.id)) continue;

        const ordCustName = (ord.customerName || '').trim().toLowerCase();
        const customerMatches =
          !activeCustName ||
          !ordCustName ||
          ordCustName === 'customer' ||
          ordCustName === activeCustName;
        if (!customerMatches) continue;

        const transitionedNow = wasDelivered === false;
        const refTs =
          Date.parse(
            ord.paymentCollectedAtIso ||
              ord.serviceCompletedAtIso ||
              ord.createdAtIso ||
              ''
          ) || 0;
        const recentlyCompleted = refTs > 0 && nowMs - refTs <= 15 * 60 * 1000;

        if ((transitionedNow || recentlyCompleted) && !candidateToPrompt) {
          candidateToPrompt = ord;
        }
      }

      if (candidateToPrompt && !ratingModalOrderId) {
        setRatingModalOrderId(candidateToPrompt.id);
      }
    };

    checkDeliveredOrders();
    window.addEventListener(FINANCE_UPDATE_EVENT, checkDeliveredOrders);
    window.addEventListener(BOOKINGS_SYNCED_EVENT, checkDeliveredOrders);
    return () => {
      window.removeEventListener(FINANCE_UPDATE_EVENT, checkDeliveredOrders);
      window.removeEventListener(BOOKINGS_SYNCED_EVENT, checkDeliveredOrders);
    };
  }, [
    authSession.activeRole,
    authSession.customer?.name,
    financeState.orders,
    ratingModalOrderId,
  ]);

  useEffect(() => {
    const triggerPartnerAlert = (
      partnerScopeKey: string,
      ord: ServiceFinanceOrderRecord
    ) => {
      if (
        ord.bookingStatus !== 'pending' ||
        ord.flowStageIndex !== 0 ||
        isPendingOrderExpired(ord) ||
        !isOrderAlertFresh(ord)
      ) {
        return;
      }
      const normSvc = normalizePartnerServiceKey(ord.rawServiceId || ord.serviceId);
      const partnersMap = getAuthSession().partnersByService || {};
      const matchedPartnerId =
        partnersMap[normSvc]?.id ||
        partnersMap[ord.rawServiceId || '']?.id ||
        partnersMap[ord.serviceId]?.id;
      const partnerAliases = [matchedPartnerId, auth.currentUser?.uid];
      if (
        isOrderAcceptedLocally(ord.id) ||
        isOrderAlertSnoozed(ord.id) ||
        isOrderPassedLocally(ord.id, partnerAliases)
      ) {
        return;
      }
      const finSvcKey = (normSvc === 'taxi' ? 'drive' : normSvc) as AppServiceId;
      setPartnerNotificationsEnabled(finSvcKey, matchedPartnerId, true);
      if (normSvc !== finSvcKey) {
        setPartnerNotificationsEnabled(normSvc as AppServiceId, matchedPartnerId, true);
      }
      requestPartnerNotificationPermission();
      markPartnerOrderAlerted(partnerScopeKey, ord.id);
      if (!isPartnerOrderRingSilenced(ord.id)) {
        playIncomingAlertForService({ orderId: ord.id, serviceId: normSvc });
      }
      triggerPartnerPushNotification({
        title: at.newOrderTitle,
        body: `#${ord.id} · ${ord.customerName || 'Customer'} · ${ord.summary}`,
        orderId: ord.id,
      });
      setIncomingPartnerOrder(ord);
      showToast(
        `${at.newOrderBodyPrefix} #${ord.id} (${ord.customerName}) — ${ord.summary}`
      );
    };

    const checkPendingPartnerAlerts = () => {
      const liveSession = getAuthSession();
      const effectiveRole = liveSession.activeRole ?? authSession.activeRole;
      if (effectiveRole !== 'partner') return;
      const effectivePartners =
        Object.keys(liveSession.partnersByService).length > 0
          ? liveSession.partnersByService
          : authSession.partnersByService;
      const partnerKeys = Object.keys(effectivePartners).filter((pk) =>
        isPartnerServiceOnlineNow(pk, effectivePartners[pk]?.id)
      );
      if (partnerKeys.length === 0) return;

      const partnerScopeKey =
        Object.values(effectivePartners)
          .map((p) => p.id)
          .join('|') || partnerKeys.join('|');
      const primaryPartner = Object.values(effectivePartners)[0];
      const primaryPartnerKey = partnerKeys[0];
      const partnerAliases = Array.from(
        new Set([
          ...Object.values(effectivePartners).map((p) => p.id),
          auth.currentUser?.uid || '',
        ].filter(Boolean))
      );
      if (
        isSingleOrderRideServiceKey(primaryPartnerKey) &&
        findActiveIncompleteRideOrder(
          getServiceFinanceState().orders,
          primaryPartnerKey,
          partnerAliases,
          primaryPartner?.name
        )
      ) {
        setIncomingPartnerOrder(null);
        return;
      }
      const partnerCountryIso = normalizeCountryIso(
        primaryPartner?.countryCode || selectedCountry.code,
        'AE'
      );
      const primaryAccount = primaryPartner
        ? getPartnerAccounts().find((a) => a.id === primaryPartner.id)
        : undefined;
      const primaryVeh = extractPartnerVehicleType(primaryAccount || primaryPartner);
      const primarySkills = primaryAccount?.registrationProfile?.homeServiceDetails?.skills || [];
      const primarySpec =
        (primarySkills.length > 0 ? primarySkills.join(', ') : '') ||
        primaryAccount?.registrationProfile?.businessName ||
        '';
      const unalerted = findLatestUnalertedPendingOrder(
        getServiceFinanceState().orders,
        partnerKeys,
        partnerScopeKey,
        partnerCountryIso,
        primaryPartner?.id,
        primaryVeh,
        primarySpec
      );
      if (unalerted) {
        triggerPartnerAlert(partnerScopeKey, unalerted);
      }
    };

    if (authSession.activeRole === 'partner') {
      requestPartnerNotificationPermission();
      void hydrateServiceOrdersFromServer({ notifyNew: true }).then(() => {
        checkPendingPartnerAlerts();
      });
      checkPendingPartnerAlerts();
    }

    const onFinanceUpdated = () => checkPendingPartnerAlerts();
    window.addEventListener('sc-service-finance-updated', onFinanceUpdated);
    window.addEventListener('sc-partner-portal-updated', onFinanceUpdated);

    const unsubscribe = subscribeIncomingServiceOrders((ev) => {
      const ord = ev.order;
      if (!ord) return;
      const liveSession = getAuthSession();
      const effectiveRole = liveSession.activeRole ?? authSession.activeRole;
      const effectivePartners =
        Object.keys(liveSession.partnersByService).length > 0
          ? liveSession.partnersByService
          : authSession.partnersByService;

      if (effectiveRole === 'partner') {
        const partnerKeys = Object.keys(effectivePartners);
        const partnerScopeKey =
          Object.values(effectivePartners)
            .map((p) => p.id)
            .join('|') || partnerKeys.join('|');
        const effectiveOrdSvc = normalizePartnerServiceKey(ord.rawServiceId || ord.serviceId);
        const matchedKey = partnerKeys.find((pk) => {
          const normPk = normalizePartnerServiceKey(pk);
          if (normPk === effectiveOrdSvc) return true;
          if (!ord.rawServiceId && normPk === normalizePartnerServiceKey(ord.serviceId)) return true;
          return false;
        });

        if (!matchedKey) return;

        const matchedPartner = effectivePartners[matchedKey];
        const partnerCountryIso = normalizeCountryIso(
          matchedPartner?.countryCode || selectedCountry.code,
          'AE'
        );

        const isPendingOrder =
          ord.bookingStatus === 'pending' &&
          ord.flowStageIndex === 0 &&
          !isPendingOrderExpired(ord);

        const matchedAcc = matchedPartner
          ? getPartnerAccounts().find(
              (a) =>
                a.id === matchedPartner.id ||
                a.partnerUid === matchedPartner.id ||
                a.aliases?.includes(matchedPartner.id)
            )
          : undefined;
        const partnerAliases = [
          matchedPartner?.id || '',
          auth.currentUser?.uid || '',
          matchedAcc?.partnerUid || '',
          ...(matchedAcc?.aliases || []),
        ].filter(Boolean);

        if (isPendingOrder) {
          const pCoords = getPartnerCoordinatesForKmCheck(matchedPartner, partnerCountryIso);
          const pVeh = extractPartnerVehicleType(matchedAcc || matchedPartner);
          const pSkills = matchedAcc?.registrationProfile?.homeServiceDetails?.skills || [];
          const pSpec =
            (pSkills.length > 0 ? pSkills.join(', ') : '') ||
            matchedAcc?.registrationProfile?.businessName ||
            '';
          if (
            !doesPendingOrderMatchPartner(ord, {
              serviceIds: [matchedKey],
              partnerCountryCode: partnerCountryIso,
              partnerId: matchedPartner?.id,
              partnerAliases,
              partnerVehicleType: pVeh,
              partnerSpecialty: pSpec,
              partnerSkills: pSkills,
              partnerCoords: pCoords,
              partnerCity: pCoords?.city || matchedPartner?.partnerCity,
            })
          ) {
            return;
          }
          const onlineNow = isPartnerServiceOnlineNow(
            matchedKey,
            matchedPartner?.id
          );
          if (!onlineNow) return;
          if (
            isSingleOrderRideServiceKey(effectiveOrdSvc || matchedKey) &&
            findActiveIncompleteRideOrder(
              getServiceFinanceState().orders,
              effectiveOrdSvc || matchedKey,
              partnerAliases,
              matchedPartner?.name,
              ord.id
            )
          ) {
            return;
          }
          if (!isOrderAlertFresh(ord)) return;
          if (
            ev.type === 'created' ||
            !hasPartnerOrderBeenAlerted(partnerScopeKey, ord.id)
          ) {
            triggerPartnerAlert(partnerScopeKey, ord);
          }
        } else if (
          ev.type === 'updated' &&
          incomingPartnerOrderIdRef.current === ord.id &&
          (ord.flowStageIndex > 0 || ord.bookingStatus === 'cancelled')
        ) {
          setIncomingPartnerOrder(null);
        }
        return;
      }

      if (effectiveRole === 'customer' && ev.type === 'updated') {
        if (ord.bookingStatus === 'accepted' || ord.bookingStatus === 'in_progress') {
          playIphoneBellSound({ orderId: ord.id });
          showToast(`Order #${ord.id} ${ord.flowStageLabel || 'Accepted by Partner'}!`);
        } else if (ord.bookingStatus === 'cancelled') {
          showToast(`Order #${ord.id} was cancelled.`);
        }
      }
    });

    return () => {
      window.removeEventListener('sc-service-finance-updated', onFinanceUpdated);
      window.removeEventListener('sc-partner-portal-updated', onFinanceUpdated);
      unsubscribe();
    };
  }, [authSession.activeRole, authSession.partnersByService]);

  // Continuous Partner order ringtone until accepted, cancelled, passed, muted, offline, or signed out
  const [partnerPortalTick, setPartnerPortalTick] = useState(0);
  useEffect(() => {
    const bump = () => setPartnerPortalTick((n) => n + 1);
    window.addEventListener('sc-partner-portal-updated', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener('sc-partner-portal-updated', bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  useEffect(() => {
    if (authSession.activeRole !== 'partner') {
      syncPartnerOrderRingLoop('app-global-partner', []);
      return;
    }

    const effectivePartners = authSession.partnersByService || {};
    const pendingEntries: Array<{
      id: string;
      mode: ReturnType<typeof getNotificationModeForService>;
    }> = [];

    for (const [pk, partner] of Object.entries(effectivePartners)) {
      if (!pk || !partner) continue;
      const normPk = normalizePartnerServiceKey(pk);
      if (normPk === 'delivery') continue; // Delivery Boy uses dedicated 30s offer ring loop
      const snap = getPartnerApprovalSnapshot(partner.id);
      if (snap && snap.status !== 'approved') continue;
      if (!isPartnerServiceOnlineNow(pk, partner.id)) continue;
      if (!isPartnerSoundEnabledNow(pk, partner.id)) continue;

      const partnerCountryIso = normalizeCountryIso(
        partner.countryCode || selectedCountry.code,
        'AE'
      );
      const pAcc = getPartnerAccounts().find(
        (a) =>
          a.id === partner.id ||
          a.partnerUid === partner.id ||
          a.aliases?.includes(partner.id)
      );
      const partnerAliases = [
        partner.id,
        auth.currentUser?.uid || '',
        pAcc?.partnerUid || '',
        ...(pAcc?.aliases || []),
      ].filter(Boolean);
      const hasRideLock =
        isSingleOrderRideServiceKey(normPk) &&
        Boolean(
          findActiveIncompleteRideOrder(
            financeState.orders,
            normPk,
            partnerAliases,
            partner.name
          )
        );
      if (hasRideLock) continue;

      const notifMode = getNotificationModeForService(normPk);
      const pCoords = getPartnerCoordinatesForKmCheck(partner, partnerCountryIso);
      const pVeh = extractPartnerVehicleType(pAcc || partner);
      const pSkills = pAcc?.registrationProfile?.homeServiceDetails?.skills || [];
      const pSpec =
        (pSkills.length > 0 ? pSkills.join(', ') : '') ||
        pAcc?.registrationProfile?.businessName ||
        '';
      for (const ord of financeState.orders) {
        if (
          ord.bookingStatus === 'pending' &&
          ord.flowStageIndex === 0 &&
          !isOrderAcceptedLocally(ord.id) &&
          !isOrderAlertSnoozed(ord.id) &&
          !isOrderPassedLocally(ord.id, partnerAliases) &&
          doesPendingOrderMatchPartner(ord, {
            serviceIds: [normPk],
            partnerCountryCode: partnerCountryIso,
            partnerId: partner.id,
            partnerAliases,
            partnerVehicleType: pVeh,
            partnerSpecialty: pSpec,
            partnerSkills: pSkills,
            partnerCoords: pCoords,
            partnerCity: pCoords?.city || partner.partnerCity,
          })
        ) {
          pendingEntries.push({ id: ord.id, mode: notifMode });
        }
      }
    }

    syncPartnerOrderRingLoop('app-global-partner', pendingEntries);
  }, [
    authSession.activeRole,
    authSession.partnersByService,
    financeState.orders,
    selectedCountry.code,
    partnerPortalTick,
  ]);

  useEffect(() => () => syncPartnerOrderRingLoop('app-global-partner', []), []);

  // Keep active Partner account's online status & city/profile synced on server across all screens (even when idling on Home Menu)
  useEffect(() => {
    if (authSession.activeRole !== 'partner') return;
    const pushPresenceHeartbeat = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const sess = getAuthSession();
      if (sess.activeRole !== 'partner') return;
      const entries = Object.entries(sess.partnersByService || {});
      if (entries.length === 0) return;
      const accounts = getPartnerAccounts();
      for (const [svcKey, partner] of entries) {
        if (!partner?.id || !partner?.name) continue;
        const acc = accounts.find(
          (a) =>
            a.id === partner.id ||
            a.partnerUid === partner.id ||
            a.aliases?.includes(partner.id)
        );
        const snap = getPartnerApprovalSnapshot(partner.id);
        const effectiveOnline = isPartnerServiceOnlineNow(svcKey, partner.id);
        syncPartnerAccountToServer({
          id: partner.id,
          serviceId: svcKey,
          name: partner.name,
          phone: partner.mobile,
          whatsappNumber: partner.whatsappNumber || acc?.whatsappNumber,
          email: partner.email || acc?.email,
          photoUrl: partner.photoUrl || acc?.photoUrl,
          countryCode: partner.countryCode || acc?.countryCode || selectedCountry.code,
          city: partner.partnerCity || acc?.partnerCity || acc?.registrationProfile?.city,
          vehicleDetails: partner.vehicleDetails || acc?.vehicleDetails,
          registrationProfile: acc?.registrationProfile,
          approvalStatus: snap?.status || acc?.approvalStatus || 'approved',
          isOnline: effectiveOnline,
        });
      }
    };

    pushPresenceHeartbeat();
    const timer = window.setInterval(pushPresenceHeartbeat, 20_000);
    window.addEventListener('online', pushPresenceHeartbeat);
    window.addEventListener('sc-partner-portal-updated', pushPresenceHeartbeat);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', pushPresenceHeartbeat);
      window.removeEventListener('sc-partner-portal-updated', pushPresenceHeartbeat);
    };
  }, [authSession.activeRole, authSession.partnersByService, selectedCountry.code]);

  useEffect(() => {
    if (authSession.activeRole !== 'partner' || !incomingPartnerOrder) return;
    const normSvc = normalizePartnerServiceKey(
      incomingPartnerOrder.rawServiceId || incomingPartnerOrder.serviceId
    );
    const has60sTimer =
      normSvc === 'homeservices' || normSvc === 'taxi' || normSvc === 'spa';
    if (!has60sTimer) return;
    if (activeSelectedService?.id === normSvc) return;

    const shouldAutoForward = normSvc === 'homeservices' || normSvc === 'taxi';
    const deadlineMs = incomingPartnerOrder.acceptDeadlineIso
      ? Date.parse(incomingPartnerOrder.acceptDeadlineIso) || Date.now() + 60_000
      : Date.now() + 60_000;
    const offerKey = `${incomingPartnerOrder.id}:${incomingPartnerOrder.acceptDeadlineIso || deadlineMs}`;

    const updateTick = () => {
      const rem = Math.max(0, Math.min(60, Math.ceil((deadlineMs - Date.now()) / 1000)));
      setIncomingOrderCountdownSec(rem);
      if (rem <= 0 && !incomingOrderTimeoutRef.current.has(offerKey)) {
        incomingOrderTimeoutRef.current.add(offerKey);
        const ord = incomingPartnerOrder;
        silencePartnerOrderRing(ord.id);
        stopPartnerOrderRingLoop();
        if (shouldAutoForward) {
          const partnerForSvc =
            authSession.partnersByService[ord.rawServiceId || ord.serviceId] ||
            authSession.partnersByService[ord.serviceId] ||
            firstPartnerEntry?.[1];
          const partnerAliases = [
            partnerForSvc?.id || '',
            auth.currentUser?.uid || '',
          ].filter(Boolean);
          setIncomingPartnerOrder(null);
          void declineAndReassignServiceOrder(ord.id, partnerForSvc?.id || '', {
            partnerAliases,
            reason: 'timeout',
          }).then((r) => {
            showToast(
              r.reassigned && r.order?.partnerName
                ? `60s timeout — Order #${ord.id} automatically sent to ${r.order.partnerName}.`
                : `60s timeout — Order #${ord.id} automatically passed to next online partner.`
            );
          });
        } else {
          snoozeOrderAlertFor60s(ord.id);
          setIncomingPartnerOrder(null);
        }
      }
    };

    updateTick();
    const timer = window.setInterval(updateTick, 250);
    return () => window.clearInterval(timer);
  }, [
    authSession.activeRole,
    authSession.partnersByService,
    incomingPartnerOrder,
    activeSelectedService?.id,
    firstPartnerEntry,
  ]);

  const bannerNormSvc = incomingPartnerOrder
    ? normalizePartnerServiceKey(
        incomingPartnerOrder.rawServiceId || incomingPartnerOrder.serviceId
      )
    : '';
  const isBannerAutoForward = bannerNormSvc === 'homeservices' || bannerNormSvc === 'taxi';
  const isBannerSpaTimer = bannerNormSvc === 'spa';
  const isBannerUntilAction = bannerNormSvc === 'eats' || bannerNormSvc === 'mart';
  const isBannerThreeChimes = bannerNormSvc === 'marketplace';
  const show60sCountdownOnGlobalBanner = isBannerAutoForward || isBannerSpaTimer;

  const suppressDuplicateHomeBanner =
    Boolean(incomingPartnerOrder) &&
    activeSelectedService?.id === bannerNormSvc &&
    ['homeservices', 'taxi', 'spa', 'eats', 'mart'].includes(bannerNormSvc);

  const incomingOrderBanner =
    authSession.activeRole === 'partner' &&
    incomingPartnerOrder &&
    !suppressDuplicateHomeBanner ? (
      <div
        role="alert"
        className="fixed top-14 right-3 left-3 sm:left-auto sm:w-[400px] z-[80] rounded-2xl bg-[#0F172A] text-white border-2 border-amber-400 shadow-2xl p-3.5 space-y-2.5 animate-in fade-in slide-in-from-top-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-amber-400 text-black flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]">notifications_active</span>
            </span>
            <div className="min-w-0">
              <div className="text-xs font-black text-amber-300 uppercase tracking-wide flex items-center gap-1.5 flex-wrap">
                <span>{at.newOrderBodyPrefix} · #{incomingPartnerOrder.id}</span>
                {show60sCountdownOnGlobalBanner && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[10px] font-black tabular-nums">
                    {isBannerAutoForward
                      ? `${incomingOrderCountdownSec}s · Auto-Forward`
                      : incomingOrderCountdownSec > 0
                        ? `60s Alert · ${incomingOrderCountdownSec}s`
                        : '60s Alert Ended'}
                  </span>
                )}
                {isBannerUntilAction && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[9px] font-black">
                    Rings Until Action
                  </span>
                )}
                {isBannerThreeChimes && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-400 text-slate-950 text-[9px] font-black">
                    3-Chime Alert
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-200 font-semibold truncate">
                {incomingPartnerOrder.customerName} · {incomingPartnerOrder.paymentMethod}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const ordId = incomingPartnerOrder.id;
              silencePartnerOrderRing(ordId);
              stopPartnerOrderRingLoop();
              snoozeOrderAlertFor60s(ordId);
              setIncomingPartnerOrder(null);
            }}
            aria-label="Dismiss order alert for now"
            className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="rounded-xl bg-white/10 px-2.5 py-2 text-[11px] space-y-0.5">
          <div className="font-bold text-white line-clamp-2">
            {incomingPartnerOrder.summary}
          </div>
          <div className="text-slate-300 truncate">
            {incomingPartnerOrder.customerAddress || incomingPartnerOrder.countryCode}
          </div>
          <div className="text-emerald-300 font-extrabold pt-0.5">
            Your Earning: {formatPrice(incomingPartnerOrder.partnerEarningAmount)}
          </div>
        </div>

        <div
          className={`grid gap-2 ${
            isBannerUntilAction || isBannerThreeChimes ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              const ord = incomingPartnerOrder;
              silencePartnerOrderRing(ord.id);
              stopPartnerOrderRingLoop();
              const partnerForSvc =
                authSession.partnersByService[ord.rawServiceId || ord.serviceId] ||
                authSession.partnersByService[ord.serviceId] ||
                firstPartnerEntry?.[1];
              const partnerAliases = [
                partnerForSvc?.id || '',
                auth.currentUser?.uid || '',
              ].filter(Boolean);
              const ordSvcKey = normalizePartnerServiceKey(ord.rawServiceId || ord.serviceId);
              setIncomingPartnerOrder(null);
              void acceptFinanceOrderTransaction({
                orderId: ord.id,
                partnerName: partnerForSvc?.name,
                partnerId: partnerAliases,
                partnerMeta: {
                  vehicleType: ord.vehicleType || partnerForSvc?.vehicleDetails?.vehicleType,
                  plateNumber: partnerForSvc?.vehicleDetails?.vehicleNumberPlate,
                  serviceId: ordSvcKey,
                },
              }).then((res) => {
                  if (res.ok) {
                    if (ordSvcKey === 'taxi') {
                      updateTaxiRideStatusAdmin(ord.id, 'assigned');
                    }
                    showToast(`Order #${ord.id} confirmed!`);
                  } else {
                    showToast(res.error || `Order #${ord.id} could not be confirmed.`);
                  }
                });
            }}
            className="py-2 px-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs cursor-pointer"
          >
            {isBannerAutoForward
              ? `Confirm Order (${incomingOrderCountdownSec}s)`
              : 'Confirm Order'}
          </button>
          {(isBannerUntilAction || isBannerThreeChimes) && (
            <button
              type="button"
              onClick={() => {
                const ord = incomingPartnerOrder;
                silencePartnerOrderRing(ord.id);
                stopPartnerOrderRingLoop();
                const partnerForSvc =
                  authSession.partnersByService[ord.rawServiceId || ord.serviceId] ||
                  authSession.partnersByService[ord.serviceId] ||
                  firstPartnerEntry?.[1];
                setIncomingPartnerOrder(null);
                void declineAndReassignServiceOrder(ord.id, partnerForSvc?.id || '').then((r) => {
                  showToast(
                    r.reassigned
                      ? `Order #${ord.id} rejected & forwarded.`
                      : `Order #${ord.id} rejected.`
                  );
                });
              }}
              className="py-2 px-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer"
            >
              Reject
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const ord = incomingPartnerOrder;
              silencePartnerOrderRing(ord.id);
              stopPartnerOrderRingLoop();
              const partnerForSvc =
                authSession.partnersByService[ord.rawServiceId || ord.serviceId] ||
                authSession.partnersByService[ord.serviceId] ||
                firstPartnerEntry?.[1];
              setIncomingPartnerOrder(null);
              void declineAndReassignServiceOrder(ord.id, partnerForSvc?.id || '').then((r) => {
                showToast(
                  r.reassigned
                    ? `Order #${ord.id} forwarded to next online partner.`
                    : `Order #${ord.id} passed.`
                );
              });
            }}
            className="py-2 px-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-400/40 font-bold text-xs cursor-pointer"
          >
            Pass
          </button>
          <button
            type="button"
            onClick={() => {
              const lockedSvcId = (firstPartnerEntry?.[1]?.serviceId ||
                firstPartnerEntry?.[0] ||
                defaultPortalServiceId) as PortalServiceId;
              setIncomingPartnerOrder(null);
              partnerExitedToCardsRef.current = true;
              setPartnerPortalInitService(lockedSvcId);
              setAndPersistSelectedService(null, { recordHistory: false });
              setIsPartnerPortalOpen(true);
            }}
            className="py-2 px-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs cursor-pointer"
          >
            Studio
          </button>
        </div>
      </div>
    ) : null;

  const sharedAuthGateModal = isAuthGateOpen ? (
    <Suspense fallback={null}>
      <AuthGateModal
        isOpen={isAuthGateOpen}
        initialStep={authInitialStep}
        initialCustomerMode={authInitialCustomerMode}
        initialPartnerMode={authInitialPartnerMode}
        initialPartnerServiceId={authInitialPartnerServiceId}
        pendingService={pendingService}
        session={authSession}
        onClose={() => {
          setIsAuthGateOpen(false);
          setPendingService(null);
          setAuthInitialCustomerMode(undefined);
          setAuthInitialPartnerMode(undefined);
          setAuthInitialPartnerServiceId(undefined);
        }}
        onCountryChange={() => {
          setAuthSession(getAuthSession());
        }}
        onSessionChange={(nextSession, serviceToOpen, msg) => {
          setAuthSession(nextSession);
          setIsAuthGateOpen(false);
          setPendingService(null);
          setAuthInitialCustomerMode(undefined);
          setAuthInitialPartnerMode(undefined);
          setAuthInitialPartnerServiceId(undefined);
          const targetService =
            serviceToOpen ??
            resolveInitialSelectedService(nextSession, managedServices, taxiService);
          if (targetService) {
            setAndPersistSelectedService(targetService);
          }
          if (msg) {
            showToast(msg);
          }
        }}
        onSignOut={handleSignOut}
      />
    </Suspense>
  ) : null;

  const sharedLogoutConfirmModal = logoutConfirmState.open ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="logoutConfirmTitle"
      className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4 text-center">
        <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center">
          <span className="material-symbols-outlined text-[26px]">logout</span>
        </div>
        <div className="space-y-1.5">
          <h3
            id="logoutConfirmTitle"
            className="text-base font-extrabold text-slate-900"
          >
            {at.logoutModalTitle}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {at.logoutModalDesc}
          </p>
        </div>
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => setLogoutConfirmState({ open: false, allowSwitchService: false })}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
          >
            {at.logoutStayBtn}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
          >
            {at.logoutConfirmBtn}
          </button>
          {logoutConfirmState.allowSwitchService && (
            <button
              type="button"
              onClick={() => {
                setLogoutConfirmState({ open: false, allowSwitchService: false });
                if (authSession.activeRole === 'partner') {
                  partnerExitedToCardsRef.current = true;
                }
                setAndPersistSelectedService(null, { recordHistory: false });
              }}
              className="w-full min-h-[38px] py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
            >
              {at.logoutBrowseHomeBtn}
            </button>
          )}
        </div>
      </div>
    </div>
  ) : null;

  const ratingModalOrder = ratingModalOrderId
    ? financeState.orders.find((o) => o.id === ratingModalOrderId) ||
      getServiceFinanceState().orders.find((o) => o.id === ratingModalOrderId) ||
      null
    : null;

  const sharedRatingModal = ratingModalOrder ? (
    <Suspense fallback={null}>
      <CustomerRatingModal
        order={ratingModalOrder}
        isOpen={Boolean(ratingModalOrder)}
        onDismiss={() => {
          if (ratingModalOrder) {
            markRatingModalDismissed(ratingModalOrder.id);
          }
          setRatingModalOrderId(null);
        }}
        onSubmit={({ rating, review }) => {
          if (!ratingModalOrder) return;
          const result = submitOrderRatingAndReview({
            orderId: ratingModalOrder.id,
            rating,
            review,
            customerName: authSession.customer?.name,
          });
          if (result.ok) {
            markRatingModalDismissed(ratingModalOrder.id);
            setRatingModalOrderId(null);
            showToast(`${at.ratingThanksToast} (${rating}/5 ★)`);
          } else if (result.error) {
            showToast(result.error);
          }
        }}
      />
    </Suspense>
  ) : null;

  const mapsQuotaBanner = mapsConfig.quotaExceeded ? (
    <div
      role="alert"
      className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-center gap-2"
    >
      <span className="material-symbols-outlined text-[16px] text-amber-700 shrink-0">
        warning
      </span>
      <span>
        Google Maps Platform quota reached (fallback map active). If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (isOwnerAdminRoute) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-950 text-white">
            <div className="w-8 h-8 rounded-full border-2 border-[#FF6B35] border-t-transparent animate-spin" />
            <span className="text-xs font-semibold text-slate-300">
              Loading Owner Admin Dashboard...
            </span>
          </div>
        }
      >
        <OwnerAdminDashboardPage
          onBackToApp={() => {
            try {
              window.history.pushState({}, '', '/');
            } catch {
              // ignore history restrictions
            }
            setIsOwnerAdminRoute(false);
          }}
          onOpenLegacyAdmin={() => {
            try {
              window.history.pushState({}, '', '/');
            } catch {
              // ignore history restrictions
            }
            setIsOwnerAdminRoute(false);
            setAdminPortalMode('admin');
            setIsAdminOpen(true);
          }}
        />
      </Suspense>
    );
  }

  const firestoreErrorBanner = firestoreWriteError ? (
    <div
      role="alert"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[140] w-[92vw] max-w-xl bg-rose-600 text-white px-4 py-3 rounded-xl shadow-2xl border border-rose-400 flex items-center justify-between gap-3 text-xs font-bold"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="material-symbols-outlined text-base shrink-0">error</span>
        <span className="break-words">{firestoreWriteError}</span>
      </div>
      <button
        type="button"
        onClick={() => setFirestoreWriteError(null)}
        className="px-2 py-1 rounded bg-white/20 hover:bg-white/30 text-white text-[11px] shrink-0 cursor-pointer"
      >
        Dismiss
      </button>
    </div>
  ) : null;

  if (showSplash) {
    return (
      <div className="fixed inset-0 z-[9999] w-full h-full bg-white overflow-hidden">
        <img
          src={splashImageUrl || DEFAULT_SPLASH_IMAGE_URL}
          alt="SMART CHOICE Splash Screen"
          onError={(e) => {
            const img = e.currentTarget;
            if (!img.src.endsWith(DEFAULT_SPLASH_IMAGE_URL)) {
              img.src = DEFAULT_SPLASH_IMAGE_URL;
            }
          }}
          className="w-full h-full object-cover block"
        />
      </div>
    );
  }

  if (activeSelectedService) {
    const hasInlinePartnerUpdateCard =
      authSession.activeRole === 'partner' &&
      Boolean(authSession.partnersByService?.[activeSelectedService.id]) &&
      activeSelectedService.id !== 'drive' &&
      activeSelectedService.id !== 'delivery';

    return (
      <>
        {firestoreErrorBanner}
        <OfflineAndUpdateBar
          audienceRole={authSession.activeRole}
          showFloatingUpdate={!hasInlinePartnerUpdateCard}
        />
        {mapsQuotaBanner}
        <Suspense
          fallback={
            <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-950 text-white">
              <div className="w-8 h-8 rounded-full border-2 border-orange-500 border-t-transparent animate-spin" />
              <span className="text-xs font-semibold text-slate-300">{t.loadingService}</span>
            </div>
          }
        >
          <ServiceInnerScreen
            key={`${activeSelectedService.id}:${authSession.activeRole || 'guest'}:${firstPartnerEntry?.[1]?.serviceId || ''}:${firstPartnerEntry?.[1]?.id || ''}`}
            service={activeSelectedService}
            session={authSession}
            onBack={handleCustomerBackNavigation}
            onLogout={handleSignOut}
            onCountryChange={() => {
              showToast(lockedMessage);
            }}
            onOrderConfirmed={(msg) => {
              showToast(msg);
            }}
          />
        </Suspense>
        {sharedAuthGateModal}
        {sharedRatingModal}
        {incomingOrderBanner}
        {sharedLogoutConfirmModal}

        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2.5 rounded-xl bg-surface-container-lowest/95 border border-primary-container/40 text-white text-xs font-semibold shadow-xl backdrop-blur-md flex items-center gap-2 max-w-[90vw]"
          >
            <span className="material-symbols-outlined text-[16px] text-primary">
              check_circle
            </span>
            <span className="truncate">{toastMessage}</span>
          </div>
        )}
      </>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col selection:bg-primary-container selection:text-white"
      style={{ background: 'rgb(248, 250, 252)' }}
    >
      {firestoreErrorBanner}
      {mapsQuotaBanner}
      <header
        dir="ltr"
        className="sticky top-0 w-full z-40 backdrop-blur-xl pt-safe border-b border-slate-200/80"
        style={{
          background: 'rgba(248, 250, 252, 0.92)',
          boxShadow: 'rgba(0, 0, 0, 0.04) 0px 1px 3px',
        }}
      >
        <div className="max-w-4xl mx-auto px-3 sm:px-4 h-12 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              onClick={handleSecretAdminTap}
              className="text-xs font-extrabold tracking-wide uppercase text-[#ff6b35] truncate select-none cursor-default"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              SMART CHOICE
            </span>
            <span className="text-[10px] font-semibold text-slate-400 hidden sm:inline">
              · {t.globalCurrency}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <HeaderLanguageSelector
              language={language}
              titleLabel={t.chooseLanguage}
              onSelectLanguage={(nextLang) => {
                setLanguage(nextLang);
                const opt = LANGUAGE_OPTIONS.find((l) => l.code === nextLang);
                if (opt) {
                  showToast(`${opt.flag} ${opt.nativeName}`);
                }
              }}
            />

            {isCountryLocked ? (
              <button
                type="button"
                onClick={() => notifyLockedCountry(showToast)}
                title={lockedMessage}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border bg-slate-100 border-slate-300 text-slate-800 text-[11px] font-bold shrink-0 cursor-default select-none"
              >
                <span>{selectedCountry.flag}</span>
                <span className="truncate max-w-[74px] sm:max-w-[110px]">
                  {selectedCountry.name}
                </span>
                <span className="text-[#ea580c] font-extrabold">{selectedCountry.currency}</span>
                <span className="material-symbols-outlined text-[13px] text-slate-500 leading-none">
                  lock
                </span>
              </button>
            ) : (
              <CountrySelector
                compact
                showCountryName
                compactTone="light"
                selectedCountry={selectedCountry}
                onSelect={(country) => {
                  setGlobalCountry(country);
                  showToast(`${country.flag} ${country.name} (${country.currency})`);
                }}
              />
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col relative w-full bg-transparent">
        <div className="flex flex-col w-full max-w-4xl mx-auto px-4 space-y-6 pb-10 pt-3">
          {/* Compact Brand Hero Banner Card with Moving 16-Ad Backdrop */}
          <section
            className="w-full bg-white rounded-xl p-2.5 sm:p-4 shadow-sm border relative overflow-hidden"
            style={{ borderColor: 'rgb(226, 232, 240)' }}
          >
            {/* Moving 16-Ad Reel on Back Side */}
            <HeroMovingAdBackdrop />

            {/* 24/7 Service Circular Badge */}
            <div className="absolute top-2.5 left-2.5 z-20 w-10 h-10 rounded-full bg-white flex flex-col items-center justify-center shadow-md border-[2.5px] border-black pointer-events-none select-none">
              <span
                className="text-[9.5px] font-extrabold leading-none tracking-tight text-black whitespace-nowrap"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                24/7
              </span>
              <span
                className="text-[5.5px] font-bold tracking-[0.04em] uppercase leading-none mt-0.5 text-black whitespace-nowrap"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                {t.service247Badge}
              </span>
            </div>


            <div className="flex flex-col items-center text-center relative z-10 pt-2 sm:pt-0">
              <div className="w-full flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 py-0.5">
                <div className="relative group shrink-0">
                  <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-primary-container via-secondary to-primary-container opacity-40 blur-md" />
                  <div
                    className="relative w-14 h-14 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl overflow-hidden shadow-md border bg-white"
                    style={{ borderColor: 'rgba(255, 107, 53, 0.3)' }}
                  >
                    <ResilientImage
                      src={BRAND_LOGO_URL}
                      alt="Smart Choice Logo"
                      className="w-full h-full object-cover block"
                      fallbackGradient="from-orange-500 to-amber-500"
                      fallbackIcon="bolt"
                      fallbackLabel="SC"
                    />
                  </div>
                </div>

                <div className="flex flex-col items-center sm:items-start text-center sm:text-left min-w-0">
                  <h1
                    className="text-[20px] min-[390px]:text-[22px] sm:text-[28px] font-bold tracking-tight leading-[1.08] uppercase text-[#ff6b35] whitespace-nowrap select-none cursor-default"
                    style={{
                      fontFamily: 'Space Grotesk, sans-serif',
                      textShadow:
                        '0 1px 0 rgba(255,255,255,0.95), 0 -1px 0 rgba(255,255,255,0.95), 1px 0 0 rgba(255,255,255,0.95), -1px 0 0 rgba(255,255,255,0.95), 0 3px 10px rgba(0,0,0,0.45)',
                    }}
                  >
                    SMART CHOICE
                  </h1>
                  <div
                    className="text-[14px] sm:text-[20px] font-bold tracking-[0.18em] leading-[1.1] uppercase mt-0.5 text-[#0f172a] whitespace-nowrap"
                    style={{
                      fontFamily: 'Space Grotesk, sans-serif',
                      textShadow:
                        '0 1px 0 rgba(255,255,255,0.95), 0 -1px 0 rgba(255,255,255,0.95), 1px 0 0 rgba(255,255,255,0.95), -1px 0 0 rgba(255,255,255,0.95), 0 3px 10px rgba(0,0,0,0.35)',
                    }}
                  >
                    SERVICES
                  </div>
                  <p
                    className="text-[11px] sm:text-xs max-w-xs sm:max-w-md leading-snug mt-1 font-bold text-[#0f172a] text-balance"
                    style={{
                      textShadow:
                        '0 1px 0 rgba(255,255,255,0.95), 0 -1px 0 rgba(255,255,255,0.95), 1px 0 0 rgba(255,255,255,0.95), -1px 0 0 rgba(255,255,255,0.95), 0 2px 8px rgba(0,0,0,0.3)',
                    }}
                  >
                    {t.heroTagline}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Services Section Header */}
          <section className="w-full space-y-1">
            <div className="flex items-start sm:items-center justify-between gap-2 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2 min-w-0">
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-1 h-5 rounded-full bg-secondary shrink-0" />
                  <h2
                    className="text-[16px] sm:text-[18px] uppercase tracking-tight font-bold text-[#0f172a] whitespace-nowrap"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    {authSession.activeRole === 'customer'
                      ? at.customerHome
                      : t.exploreServices}
                  </h2>
                </div>
                <span className="text-xs sm:text-sm font-normal text-[#64748b] pl-3 sm:pl-0">
                  <span className="hidden sm:inline">- </span>
                  {authSession.activeRole === 'customer' && authSession.customer
                    ? `${at.welcomeUser} ${authSession.customer.name} · ${t.selectServicePrompt}`
                    : t.selectServicePrompt}
                </span>
              </div>
              <HomeOfferPill paused={isAdminOpen || Boolean(selectedService)} />
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-bold text-emerald-900">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px] text-emerald-700">
                  verified_user
                </span>
                <span>
                  {authSession.activeRole === 'partner'
                    ? getShowingOrdersForCountryBanner(
                        firstPartnerEntry?.[1]?.countryCode || selectedCountry.code,
                        language
                      )
                    : getCustomerOrdersCountryBanner(
                        authSession.customer?.countryCode || selectedCountry.code,
                        language
                      )}
                </span>
              </span>
              <span className="text-[10px] font-mono bg-white border border-emerald-200 px-1.5 py-0.5 rounded shrink-0">
                {selectedCountry.flag} {selectedCountry.code}
              </span>
            </div>
          </section>

          {/* In-Card App Update Notification for Customer & Partner */}
          <AppUpdateNotificationCard
            audienceRole={authSession.activeRole}
            tone="light"
          />

          {/* 2-Column (Mobile) / 3-Column (Tablet & Desktop) Service Cards Grid */}
          <section
            id="serviceCardGrid"
            className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4 w-full"
          >
            {homeGridServices.map((service) => {
              const baseService =
                service.id === TAXI_SERVICE_ITEM.id
                  ? TAXI_SERVICE_ITEM
                  : service.id === DELIVERY_BOY_SERVICE_ITEM.id
                    ? DELIVERY_BOY_SERVICE_ITEM
                    : BASE_SERVICE_ITEMS.find((b) => b.id === service.id);
              const displayTitle =
                baseService && service.title !== baseService.title
                  ? service.title
                  : t.services[service.id]?.title ?? service.title;
              const displaySubtitle =
                baseService && service.subtitle !== baseService.subtitle
                  ? service.subtitle
                  : t.services[service.id]?.subtitle ?? service.subtitle;

              const isMapExpanded = expandedHomeCardMapId === service.id;
              const isDeliveryCard = service.id === DELIVERY_BOY_SERVICE_ITEM.id;
              const onlineDeliveryRiders = isDeliveryCard
                ? (() => {
                    void deliveryStoreState.riders;
                    return getAllDeliveryRidersMerged(selectedCountry.code).filter(
                      (r) => r.approvalStatus === 'approved' && r.isOnline && !r.isAutoBlocked
                    );
                  })()
                : [];
              const providerServiceKey =
                service.id === 'taxi'
                  ? 'drive'
                  : (service.id as
                      | 'spa'
                      | 'drive'
                      | 'eats'
                      | 'marketplace'
                      | 'homeservices'
                      | 'mart');
              const approvedList = isDeliveryCard
                ? []
                : getApprovedProvidersForService(
                    superAdminPanel.providers,
                    providerServiceKey,
                    selectedCountry.code
                  ).filter((prov) => {
                    if (service.id === 'taxi') {
                      return (
                        prov.originalServiceId === 'taxi' ||
                        String(prov.roleLabel || '').toLowerCase().includes('taxi') ||
                        Boolean(prov.registrationProfile?.taxiDetails)
                      );
                    }
                    if (service.id === 'drive') {
                      return (
                        prov.originalServiceId !== 'taxi' &&
                        !String(prov.roleLabel || '').toLowerCase().includes('taxi') &&
                        !prov.registrationProfile?.taxiDetails
                      );
                    }
                    return true;
                  });
              const livePinCount = isDeliveryCard
                ? onlineDeliveryRiders.length
                : approvedList.length;

              return (
              <div
                key={service.id}
                id={
                  service.id === TAXI_SERVICE_ITEM.id
                    ? 'taxiServiceCard'
                    : service.id === DELIVERY_BOY_SERVICE_ITEM.id
                      ? 'deliveryBoyServiceCard'
                      : undefined
                }
                role="button"
                tabIndex={0}
                onClick={() => handleServiceCardClick(service)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleServiceCardClick(service);
                  }
                }}
                className={`service-item rounded-xl p-1.5 sm:p-2 flex flex-col justify-between shadow-sm hover:shadow-md transition-all cursor-pointer group border bg-white text-left touch-manipulation select-none ${
                  isMapExpanded ? 'col-span-2 md:col-span-3' : 'active:scale-[0.98]'
                }`}
                style={{ borderColor: isMapExpanded ? '#ff6b35' : 'rgb(226, 232, 240)' }}
              >
                <div>
                  <div
                    className={`w-full ${
                      isMapExpanded ? 'h-36 sm:h-44' : 'aspect-[4/3]'
                    } rounded-xl overflow-hidden relative border border-white/60 service-thumb-frame ${
                      service.id === 'spa'
                        ? 'bg-[#1a120b]'
                        : service.id === 'eats'
                          ? 'bg-[#1c130d]'
                          : service.id === 'marketplace'
                            ? 'bg-[#fdf0dc]'
                            : service.id === 'taxi' || isDeliveryCard
                              ? 'bg-amber-50'
                              : service.id === 'drive' || service.id === 'homeservices' || (service as { isCustom?: boolean }).isCustom
                                ? 'bg-white'
                                : 'bg-slate-100'
                    }`}
                  >
                    <ResilientImage
                      src={service.imageUrl}
                      alt={service.alt}
                      className={`w-full h-full ${
                        service.id === 'taxi' || isDeliveryCard || (service as { isCustom?: boolean }).isCustom
                          ? 'object-cover'
                          : 'object-contain'
                      } block transition-transform duration-200 group-hover:scale-[1.02]`}
                      fallbackGradient={service.fallbackGradient}
                      fallbackIcon={service.iconName}
                      fallbackLabel={displayTitle}
                    />
                  </div>

                  <div className="pt-2 pb-1 px-0.5 sm:px-1 flex items-center justify-between gap-1 w-full">
                    <div className="w-full flex flex-col items-center justify-center text-center min-w-0">
                      <div className="w-full min-h-[38px] py-2 px-1.5 sm:px-2 rounded-xl flex items-center justify-center transition-transform group-active:scale-95 gold-service-btn overflow-hidden">
                        <span
                          className={`${
                            service.id === 'spa'
                              ? 'text-[9.5px] min-[375px]:text-[10.5px] sm:text-[12.5px] tracking-tight'
                              : service.id === 'drive' ||
                                service.id === 'marketplace' ||
                                service.id === 'homeservices' ||
                                service.id === 'taxi' ||
                                isDeliveryCard
                              ? 'text-[11px] min-[375px]:text-[12px] sm:text-[13px] tracking-wide'
                              : 'text-[13px] sm:text-[14px] tracking-wide'
                          } leading-tight whitespace-nowrap truncate max-w-full text-center font-black text-black`}
                          style={{
                            textShadow: '0 1px 0 rgba(255,255,255,0.6)',
                          }}
                        >
                          {displayTitle}
                        </span>
                      </div>
                      <span className="block font-medium whitespace-nowrap leading-tight text-[10px] sm:text-[11px] mt-1.5 text-center w-full truncate text-[#ea580c]">
                        {displaySubtitle}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Inline Live Google Map Bar Inside Every Service Card */}
                <div
                  className="pt-1.5 mt-1 border-t border-slate-100 space-y-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedHomeCardMapId((prev) =>
                        prev === service.id ? null : service.id
                      );
                    }}
                    className={`w-full px-2 py-1.5 rounded-lg border text-[10px] sm:text-[11px] font-bold flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                      isMapExpanded
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-emerald-50/90 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 min-w-0 truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="truncate">
                        {isMapExpanded ? at.hideLiveGoogleMap : at.liveGoogleMap}
                      </span>
                    </span>
                    <span className="text-[9px] font-extrabold opacity-80 shrink-0">
                      {livePinCount > 0 ? `${livePinCount} Live` : selectedCountry.code}
                    </span>
                  </button>

                  {isMapExpanded && (() => {
                    const centerCoords = resolveEntityCoords({
                      countryCode: selectedCountry.code,
                      countryName: selectedCountry.name,
                    });
                    const servicePins: ServiceMapPinItem[] = isDeliveryCard
                      ? onlineDeliveryRiders.length > 0
                        ? onlineDeliveryRiders.map((rider, idx) => {
                            const c = resolveEntityCoords({
                              lat: rider.lat,
                              lng: rider.lng,
                              countryCode: rider.countryCode || selectedCountry.code,
                              countryName: selectedCountry.name,
                              city: rider.city,
                              area: rider.area,
                              offsetIndex: idx,
                            });
                            return {
                              id: rider.id,
                              label: `${rider.name} (${rider.vehicleType})`,
                              subtitle: `${rider.area || rider.city || selectedCountry.name} · Online`,
                              lat: c.lat,
                              lng: c.lng,
                              isOnline: rider.isOnline,
                            };
                          })
                        : [
                            {
                              id: `svc-hub-${service.id}-${selectedCountry.code}`,
                              label: `${displayTitle} (${selectedCountry.name})`,
                              subtitle: selectedCountry.name,
                              lat: centerCoords.lat,
                              lng: centerCoords.lng,
                              isOnline: true,
                            },
                          ]
                      : approvedList.length > 0
                        ? approvedList.map((prov, idx) => {
                            const c = resolveEntityCoords({
                              lat: prov.lat,
                              lng: prov.lng,
                              liveLocation: prov.registrationProfile?.liveLocation,
                              mapPin: prov.registrationProfile?.mapPin,
                              countryCode: selectedCountry.code,
                              countryName: selectedCountry.name,
                              city: prov.city,
                              area: prov.area,
                              offsetIndex: idx,
                            });
                            return {
                              id: prov.id,
                              label: prov.name,
                              subtitle: prov.area || prov.city || selectedCountry.name,
                              lat: c.lat,
                              lng: c.lng,
                              isOnline: prov.online,
                            };
                          })
                        : [
                            {
                              id: `svc-hub-${service.id}-${selectedCountry.code}`,
                              label: `${displayTitle} (${selectedCountry.name})`,
                              subtitle: selectedCountry.name,
                              lat: centerCoords.lat,
                              lng: centerCoords.lng,
                              isOnline: true,
                            },
                          ];

                    return (
                      <div className="space-y-2">
                        <MultiPinServiceMapCard
                          apiKey={mapsConfig.apiKey}
                          quotaExceeded={mapsConfig.quotaExceeded}
                          title={`${displayTitle} Live Google Map (${selectedCountry.name})`}
                          pins={servicePins}
                          centerCoords={centerCoords}
                          region={selectedCountry.code}
                          heightClass="h-48 sm:h-56"
                        />
                        <button
                          type="button"
                          onClick={() => handleServiceCardClick(service)}
                          className="w-full py-2 rounded-xl bg-[#ff6b35] hover:bg-[#ea580c] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span>{t.openPrefix} {displayTitle}</span>
                          <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>
              );
            })}
          </section>

          {/* Official Company WhatsApp Icon + Help Center with small star icon button on left */}
          <div className="w-full grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <div className="justify-self-start">
              <button
                type="button"
                onClick={handleSecretManagerTap}
                aria-label="Manager"
                className="w-7 h-7 rounded-md bg-white/90 hover:bg-white text-amber-500 hover:text-amber-600 border border-slate-200/90 shadow-xs flex items-center justify-center select-none cursor-pointer transition-colors"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5" aria-hidden="true">
                  <path d="M12 2.25l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.14l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.25z" />
                </svg>
              </button>
            </div>
            <CompanyWhatsAppBadge
              variant="icon-help"
              audience="Help Center"
              className="!w-auto justify-self-center"
            />
            <div aria-hidden="true" />
          </div>

          {/* Customer & Partner Portal Buttons */}
          <div className="w-full pt-1">
            <div
              className={`grid gap-2.5 sm:gap-4 w-full ${
                authSession.activeRole === 'customer' ? 'grid-cols-1' : 'grid-cols-2'
              }`}
            >
              <button
                id="customerBtn"
                type="button"
                onClick={() => {
                  openAuthGateClean({ step: 'customer-form', pendingSvc: null });
                }}
                className="h-11 px-3 rounded-xl bg-surface-container-low border border-primary-container/30 text-white text-xs font-bold shadow-md hover:bg-surface-container flex items-center justify-center gap-1.5 active:scale-95 transition-all select-none whitespace-nowrap cursor-pointer"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                <span className="material-symbols-outlined text-[18px] text-primary shrink-0">
                  person
                </span>
                <span className="whitespace-nowrap shrink-0">{t.customerBtn}</span>
              </button>

              {authSession.activeRole !== 'customer' && (
                <button
                  id="partnerBtn"
                  type="button"
                  onClick={() => {
                    if (authSession.activeRole === 'partner') {
                      const activePartnerSvcId =
                        firstPartnerEntry?.[1]?.serviceId ||
                        firstPartnerEntry?.[0] ||
                        getSavedPartnerBinding()?.partnerService;
                      const targetSvc = resolveServiceById(activePartnerSvcId);
                      if (targetSvc) {
                        setAndPersistSelectedService(targetSvc);
                        showToast(`${targetSvc.title} Partner - Welcome Back`);
                        return;
                      }
                    }
                    openAuthGateClean({ step: 'partner-select-service', pendingSvc: null });
                  }}
                  className="h-11 px-3 rounded-xl bg-gradient-to-r from-secondary-fixed-dim to-secondary text-black text-xs font-bold shadow-md hover:opacity-95 flex items-center justify-center gap-1.5 active:scale-95 transition-all select-none whitespace-nowrap cursor-pointer"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  <span className="material-symbols-outlined text-[18px] text-black shrink-0">
                    handshake
                  </span>
                  <span className="whitespace-nowrap shrink-0">{t.partnerBtn}</span>
                </button>
              )}
            </div>
          </div>

          {/* Active Session & Logout Bar (strictly at the bottom / last position of the Card Page) */}
          {authSession.activeRole && (
            <div className="w-full rounded-xl px-3.5 py-2.5 bg-white border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                {authSession.activeRole === 'customer' && authSession.customer ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-7 h-7 rounded-full overflow-hidden bg-slate-900 text-white text-[10px] font-extrabold flex items-center justify-center border border-slate-300 shrink-0">
                      {authSession.customer.photoUrl ? (
                        <img
                          src={authSession.customer.photoUrl}
                          alt={authSession.customer.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        String(authSession.customer.name || 'SC').slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <input
                      ref={customerAvatarInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.currentTarget.value = '';
                        if (!file) return;
                        void resizeProfilePhotoFile(file)
                          .then((dataUrl) => {
                            updateActiveCustomerPhoto(dataUrl);
                            showToast(at.profilePhotoUpdatedToast);
                          })
                          .catch(() => showToast('Could not upload profile picture.'));
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => customerAvatarInputRef.current?.click()}
                      title="Upload Profile Picture"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#ea580c] text-[10px] font-bold cursor-pointer shrink-0"
                    >
                      <span className="material-symbols-outlined text-[12px]">photo_camera</span>
                      <span>{at.photoBtn}</span>
                    </button>
                  </div>
                ) : (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                )}
                <span className="text-slate-700 font-medium truncate">
                  {authSession.activeRole === 'customer' && authSession.customer
                    ? `${t.customerLabel}: ${authSession.customer.name}`
                    : `${t.partnerLabel}: ${activePartnerTitles.join(', ')}`}
                </span>
                <button
                  type="button"
                  onClick={() => notifyLockedCountry(showToast)}
                  title={lockedMessage}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border bg-slate-100 border-slate-300 text-slate-800 text-[11px] font-bold shrink-0 cursor-default"
                >
                  <span>{selectedCountry.flag}</span>
                  <span className="text-[#ea580c] font-extrabold">{selectedCountry.currency}</span>
                  <span className="material-symbols-outlined text-[12px] text-slate-500 leading-none">
                    lock
                  </span>
                </button>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                {authSession.activeRole === 'customer' && authSession.customer && (
                  <button
                    type="button"
                    onClick={() => setIsCustomerProfileOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px] text-amber-400">
                      qr_code_2
                    </span>
                    <span>{t.profileReferralQr}</span>
                  </button>
                )}
                {authSession.activeRole === 'partner' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsPartnerPortalOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]">storefront</span>
                      <span>{t.partnerStudio}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPartnerWalletOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        account_balance_wallet
                      </span>
                      <span>{t.partnerWallet}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={openLogoutConfirmPopup}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-extrabold shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">logout</span>
                  <span>{t.signOut}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Interactive Modals */}
      {sharedAuthGateModal}

      {isAdminOpen && (
        <AdminSectionErrorBoundary
          resetKey="open"
          sectionTitle={adminPortalMode === 'manager' ? 'Manager Portal' : 'Admin Portal'}
          onRetry={() => setIsAdminOpen(true)}
        >
          <Suspense
            fallback={
              <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center text-white text-xs font-semibold">
                {adminPortalMode === 'manager' ? t.loadingManagerPortal : t.loadingAdminPortal}
              </div>
            }
          >
            <AdminModal
              isOpen={isAdminOpen}
              portalMode={adminPortalMode}
              onClose={() => setIsAdminOpen(false)}
              onAdminLoginSuccess={(username) => {
                showToast(
                  adminPortalMode === 'manager'
                    ? `Manager session connected for ${username}.`
                    : `Admin session connected for ${username}.`
                );
              }}
              onOpenService={(svc) => {
                setIsAdminOpen(false);
                setAndPersistSelectedService(svc);
              }}
            />
          </Suspense>
        </AdminSectionErrorBoundary>
      )}

      {isPartnerWalletOpen && (
        <Suspense fallback={null}>
          <PartnerWalletModal
            isOpen={isPartnerWalletOpen}
            onClose={() => setIsPartnerWalletOpen(false)}
            defaultServiceId={defaultWalletServiceId}
            partnerName={activePartnerDisplayName}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {isPartnerPortalOpen && (
        <Suspense fallback={null}>
          <PartnerPortalModal
            isOpen={isPartnerPortalOpen}
            onClose={() => {
              setIsPartnerPortalOpen(false);
              setPartnerPortalInitService(null);
            }}
            defaultServiceId={partnerPortalInitService || defaultPortalServiceId}
            partnerId={firstPartnerEntry?.[1]?.id}
            partnerName={activePartnerDisplayName}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {isCustomerProfileOpen && (
        <Suspense fallback={null}>
          <ServiceWalletProfileModal
            isOpen={isCustomerProfileOpen}
            onClose={() => setIsCustomerProfileOpen(false)}
            serviceId="smartchoice"
            serviceTitle="Customer Account"
            session={authSession}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {sharedRatingModal}
      {incomingOrderBanner}
      {sharedLogoutConfirmModal}

      {/* Toast Confirmation Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] pointer-events-none px-4 py-2.5 rounded-xl bg-surface-container-lowest/95 border border-primary-container/40 text-white text-xs font-semibold shadow-xl backdrop-blur-md flex items-center gap-2 max-w-[90vw]"
        >
          <span className="material-symbols-outlined text-[16px] text-primary">
            check_circle
          </span>
          <span className="truncate">{toastMessage}</span>
        </div>
      )}
      <OfflineAndUpdateBar
        audienceRole={authSession.activeRole}
        showFloatingUpdate={false}
      />
    </div>
  );
}

export default function App() {
  return (
    <CurrencyProvider>
      <AppUpdateProvider>
        <AutoLanguageTranslator />
        <AppContent />
      </AppUpdateProvider>
    </CurrencyProvider>
  );
}
