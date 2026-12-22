import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SubAppMenuButton } from './SubAppMenuButton';
import { formatDynamicCurrency, useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations } from '../utils/appTranslations';
import { CountryItem, findCountryByCode } from '../data/countriesData';
import { getDefaultCoordsForCountry } from '../data/countryCityAreasData';
import {
  clampBannerDisplaySeconds,
  ServiceItem,
  TaxiClassOption,
} from '../data/servicesData';
import { useServiceAppBanner } from '../utils/adminServicesStore';
import { AuthSession, getPartnerAccounts } from '../utils/authStorage';
import {
  recordReferralActivityEvent,
  useAdminReferralAmounts,
  useBalanceVisibilityControl,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import {
  processSuperAppCustomerPayment,
  reconcileSuperAppCustomerWallet,
  SUPERAPP_WALLET_UPDATED_EVENT,
} from '../utils/customerWalletLedger';
import { getCountryBankingConfig } from '../utils/i18nAndCurrency';
import {
  formatTimerMMSS,
  pickSupportedAudioMimeType,
  requestMicrophoneAccess,
} from '../utils/microphonePermission';
import { playIphoneBellSound } from '../utils/notificationSound';
import { useOrderChatUnreadCounts } from '../utils/orderGroupChatStore';
import { OrderGroupChatView } from './OrderGroupChatView';
import { usePartnerPortal } from '../utils/partnerPortalStore';
import {
  hydratePartnerRegistrationsFromServer,
  hydrateServiceOrdersFromServer,
  resolveAssignedPartner,
  subscribeIncomingServiceOrders,
  useLiveFirestorePartners,
} from '../utils/realtimeOrderSync';
import {
  advanceFinanceOrderFlow,
  cancelFinanceOrder,
  type CollectedPaymentType,
  completeFinanceOrderWithPayment,
  ensureCountryPartnerAvailabilityWithServer,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  getServiceFinanceState,
  openCustomerRatingModal,
  type PaymentMethodOption,
  recordServiceOrderToFinanceLedger,
  setOrderLiveTrackingStage,
  submitOrderRatingAndReview,
  TAXI_LIVE_TRACKING_STEPS,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import {
  extractCityFromText,
  extractPartnerVehicleType,
  getCustomerOrdersCountryBanner,
  isSameCountry,
  vehiclesStrictlyMatch,
} from '../utils/countryMatching';
import type { ServiceBillData } from '../utils/pdfGenerator';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';
import { CustomerRangeDebugBanner } from './CustomerRangeDebugBanner';
import {
  applyTaxiFriendReferralCode,
  dedupeTaxiRides,
  getTaxiRides,
  parseCleanTaxiSummary,
  requestTaxiReferralWithdrawal,
  resolveTaxiRatesForCountry,
  saveTaxiRides,
  TAXI_STORE_UPDATED_EVENT,
  TaxiReferralWithdrawMethod,
  TaxiRideRecord,
  TaxiRideStatus,
  TaxiTimingMode,
  useTaxiFleetRates,
  useTaxiReferralUser,
} from '../utils/taxiAdminStore';
import { SERVICE_ORDERS_STORAGE_KEY, StoredServiceOrder } from './AppSecondaryTabs';
import { PartnerAccountShell } from './PartnerAccountShell';
import { CompanyWhatsAppBadge } from './CompanyWhatsAppBadge';
import { CountrySelector } from './CountrySelector';
import { Coords, LiveRouteMap, LocationPinCard } from './GoogleMapsWidgets';
import { LiveOrderTrackingBar } from './LiveOrderTrackingBar';
import { MicPermissionModal } from './MicPermissionModal';
import {
  PartnerPaymentCollectionModal,
  type PaymentCollectionModalOrder,
} from './PartnerPaymentCollectionModal';
import { ReferralQrScannerPanel } from './ReferralQrScannerPanel';
import { ResilientImage } from './ResilientImage';
import { ServiceWalletProfileModal } from './ServiceWalletProfileModal';

interface TaxiServiceScreenProps {
  service: ServiceItem;
  session: AuthSession;
  onBack: () => void;
  onCountryChange: (country: CountryItem) => void;
  onOrderConfirmed: (message: string) => void;
}

interface TaxiChatMessage {
  id: string;
  sender: 'rider' | 'captain';
  msgType?: 'text' | 'image' | 'voice' | 'location';
  text: string;
  mediaData?: string;
  durationSec?: number;
  lat?: number;
  lng?: number;
  address?: string;
  time: string;
}

interface HotspotPlace {
  label: string;
  detail: string;
  lat: number;
  lng: number;
}

const COUNTRY_HOTSPOTS: Record<string, HotspotPlace[]> = {
  AE: [
    { label: 'Dubai International Airport (DXB T3)', detail: 'Terminal 3 Arrivals Gate', lat: 25.2532, lng: 55.3657 },
    { label: 'Dubai Mall & Burj Khalifa', detail: 'Downtown Dubai Main Entrance', lat: 25.1972, lng: 55.2796 },
    { label: 'Dubai Marina Walk', detail: 'Marina Promenade Tower 2', lat: 25.0772, lng: 55.1332 },
    { label: 'Business Bay Metro Station', detail: 'Sheikh Zayed Road Exit 1', lat: 25.1897, lng: 55.2602 },
    { label: 'Deira City Centre', detail: 'Port Saeed Main Drop-off', lat: 25.2519, lng: 55.3327 },
  ],
  PK: [
    { label: 'Allama Iqbal International Airport', detail: 'Lahore Arrivals Terminal', lat: 31.5216, lng: 74.4036 },
    { label: 'Gulberg III Main Boulevard', detail: 'Liberty Chowk, Lahore', lat: 31.5112, lng: 74.3461 },
    { label: 'DHA Phase 5 Commercial', detail: 'Sector K Ring Road, Lahore', lat: 31.4669, lng: 74.4071 },
    { label: 'Jinnah International Airport', detail: 'Karachi International Gate', lat: 24.9065, lng: 67.1608 },
    { label: 'Centaurus Mall Sector F-8', detail: 'Jinnah Avenue, Islamabad', lat: 33.7077, lng: 73.0498 },
  ],
  SA: [
    { label: 'King Khalid Airport (RUH)', detail: 'Terminal 5 Arrivals, Riyadh', lat: 24.9576, lng: 46.6988 },
    { label: 'Kingdom Centre Tower', detail: 'Olaya Street, Riyadh', lat: 24.7114, lng: 46.6744 },
    { label: 'Jeddah Corniche Waterfront', detail: 'Al Shati District, Jeddah', lat: 21.6021, lng: 39.1103 },
    { label: 'Red Sea Mall', detail: 'King Abdulaziz Road, Jeddah', lat: 21.6225, lng: 39.1114 },
  ],
  IN: [
    { label: 'Indira Gandhi Airport (DEL T3)', detail: 'New Delhi Arrivals Pillar 6', lat: 28.5562, lng: 77.1000 },
    { label: 'Connaught Place Inner Circle', detail: 'Block A, New Delhi', lat: 28.6315, lng: 77.2167 },
    { label: 'Chhatrapati Shivaji Airport (BOM)', detail: 'Mumbai T2 Pickup Zone', lat: 19.0896, lng: 72.8656 },
    { label: 'Bandra Kurla Complex (BKC)', detail: 'G Block, Mumbai', lat: 19.0653, lng: 72.8680 },
  ],
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(1.8, Math.round(R * c * 1.25 * 10) / 10);
}

export function TaxiServiceScreen({
  service,
  session,
  onBack,
  onOrderConfirmed,
}: TaxiServiceScreenProps) {
  const {
    selectedCountry,
    isCountryLocked,
    setGlobalCountry,
    lockedMessage,
    notifyLockedCountry,
    formatPrice,
    language,
  } = useGlobalCurrency();
  const { t: at } = useAppTranslations();
  const { panel } = useSuperAdminPanel();

  const countryCodeUpper = selectedCountry.code.toUpperCase();
  const defaultCoords = useMemo(
    () => getDefaultCoordsForCountry(selectedCountry.code),
    [selectedCountry.code]
  );

  const hotspots = useMemo<HotspotPlace[]>(() => {
    const specific = COUNTRY_HOTSPOTS[countryCodeUpper];
    if (specific && specific.length > 0) return specific;
    return [
      {
        label: `${selectedCountry.name} International Airport`,
        detail: 'Main Arrivals Pickup Lane',
        lat: defaultCoords.lat + 0.045,
        lng: defaultCoords.lng + 0.055,
      },
      {
        label: `${selectedCountry.name} City Center`,
        detail: 'Central Commercial Plaza',
        lat: defaultCoords.lat,
        lng: defaultCoords.lng,
      },
      {
        label: 'Grand Business District',
        detail: 'Main Tower Drop-off',
        lat: defaultCoords.lat - 0.028,
        lng: defaultCoords.lng + 0.031,
      },
      {
        label: 'Central Metro / Rail Hub',
        detail: 'North Gate Taxi Stand',
        lat: defaultCoords.lat + 0.019,
        lng: defaultCoords.lng - 0.025,
      },
    ];
  }, [countryCodeUpper, selectedCountry.name, defaultCoords.lat, defaultCoords.lng]);

  const liveFirestoreTaxiPartners = useLiveFirestorePartners('taxi');

  const [mapsApiKey, setMapsApiKey] = useState('');
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(
    () => Boolean((window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded)
  );
  const [liveGpsCoords, setLiveGpsCoords] = useState<(Coords & { accuracy?: number }) | null>(null);
  const [pinSelectMode, setPinSelectMode] = useState<'pickup' | 'dropoff' | null>(null);
  const [routeMeta, setRouteMeta] = useState<{
    distanceKm: number;
    durationMins: number;
    routePath?: Coords[];
    encodedPolyline?: string;
    trafficSummary?: string;
  } | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const finance = useServiceFinance();
  const taxiChatViewerId = (
    session.customer?.id ||
    session.customer?.mobile ||
    session.customer?.email ||
    'rider'
  )
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const { totalUnread: taxiUnreadChatCount } = useOrderChatUnreadCounts(
    'customer',
    taxiChatViewerId,
    'taxi'
  );
  const [driverProgress, setDriverProgress] = useState(0.32);
  const [bottomTab, setBottomTab] = useState<'home' | 'booking' | 'chat' | 'profile'>('home');
  const taxiTabHistRef = useRef<Array<'home' | 'booking' | 'chat' | 'profile'>>([]);
  const taxiLastTabRef = useRef<'home' | 'booking' | 'chat' | 'profile'>('home');
  const taxiSkipHistRef = useRef(false);
  useEffect(() => {
    if (taxiLastTabRef.current !== bottomTab) {
      if (!taxiSkipHistRef.current) {
        const prev = taxiLastTabRef.current;
        if (taxiTabHistRef.current[taxiTabHistRef.current.length - 1] !== prev) {
          taxiTabHistRef.current = [...taxiTabHistRef.current.slice(-19), prev];
        }
      }
      taxiSkipHistRef.current = false;
      taxiLastTabRef.current = bottomTab;
    }
  }, [bottomTab]);
  const [bookingFilter, setBookingFilter] = useState<'all' | 'active' | 'completed' | 'cancelled'>('all');
  const [paymentModalRide, setPaymentModalRide] = useState<PaymentCollectionModalOrder | null>(null);
  const balanceVisibility = useBalanceVisibilityControl();
  const [walletBalance, setWalletBalance] = useState<number>(() => reconcileSuperAppCustomerWallet('taxi').balance);
  const [timingMode, setTimingMode] = useState<TaxiTimingMode>('now');
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduledTime, setScheduledTime] = useState('14:30');
  const [mobilePayAccount, setMobilePayAccount] = useState(
    () => session.customer?.mobile || ''
  );
  const countryPayInfo = useMemo(
    () => getCountryBankingConfig(selectedCountry.code),
    [selectedCountry.code]
  );

  const taxiBanner = useServiceAppBanner('taxi');
  const taxiBannerSlides = useMemo(() => {
    if (!taxiBanner.enabled) return [];
    const slides: Array<{ id: string; type: 'photo' | 'video'; src: string; poster: string }> = [];
    const customVid = taxiBanner.videoUrl?.trim() || '';
    const customImg = taxiBanner.imageUrl?.trim() || '';
    if (taxiBanner.mediaType === 'video' && customVid) {
      slides.push({
        id: 'taxi-admin-video',
        type: 'video',
        src: customVid,
        poster: customImg || '/src/assets/images/taxi_mixed_color_banner_1795672799403.jpg',
      });
    } else if (customImg) {
      slides.push({
        id: 'taxi-admin-photo',
        type: 'photo',
        src: customImg,
        poster: customImg,
      });
    }
    const defaults: Array<{ id: string; type: 'photo' | 'video'; src: string; poster: string }> = [
      {
        id: 'taxi-default-video',
        type: 'video',
        src: '/assets/dubai_fleet_day.mp4',
        poster: '/src/assets/images/taxi_mixed_color_banner_1795672799403.jpg',
      },
      {
        id: 'taxi-default-banner',
        type: 'photo',
        src: '/src/assets/images/taxi_mixed_color_banner_1795672799403.jpg',
        poster: '/src/assets/images/taxi_mixed_color_banner_1795672799403.jpg',
      },
      {
        id: 'taxi-default-card',
        type: 'photo',
        src: '/src/assets/images/taxi_service_card_1795671678277.jpg',
        poster: '/src/assets/images/taxi_service_card_1795671678277.jpg',
      },
    ];
    for (const item of defaults) {
      if (!slides.some((s) => s.src === item.src && s.type === item.type)) {
        slides.push(item);
      }
    }
    return slides;
  }, [taxiBanner]);
  const [taxiBannerIdx, setTaxiBannerIdx] = useState(0);
  const [taxiVideoErr, setTaxiVideoErr] = useState(false);
  const taxiBannerVideoRef = useRef<HTMLVideoElement | null>(null);
  const safeTaxiSlideIdx =
    taxiBannerSlides.length > 0 ? taxiBannerIdx % taxiBannerSlides.length : 0;
  const activeTaxiSlide = taxiBannerSlides[safeTaxiSlideIdx] ?? null;

  useEffect(() => {
    setTaxiVideoErr(false);
  }, [activeTaxiSlide?.src, activeTaxiSlide?.type]);

  useEffect(() => {
    if (taxiBannerSlides.length <= 1 || !activeTaxiSlide) return;
    const ms =
      activeTaxiSlide.type === 'video'
        ? clampBannerDisplaySeconds(taxiBanner.displaySeconds) * 1000
        : 4500;
    const timer = window.setTimeout(() => {
      setTaxiBannerIdx((prev) => (prev + 1) % taxiBannerSlides.length);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [taxiBannerSlides.length, taxiBannerIdx, activeTaxiSlide, taxiBanner.displaySeconds]);

  useEffect(() => {
    const vid = taxiBannerVideoRef.current;
    if (!vid || activeTaxiSlide?.type !== 'video' || taxiVideoErr) return;
    vid.muted = true;
    vid.defaultMuted = true;
    vid.playsInline = true;
    void vid.play().catch(() => {});
  }, [activeTaxiSlide?.src, activeTaxiSlide?.type, taxiVideoErr]);

  const [pickupText, setPickupText] = useState('');
  const [dropoffText, setDropoffText] = useState('');
  const [pickupCoords, setPickupCoords] = useState({
    lat: defaultCoords.lat,
    lng: defaultCoords.lng,
  });
  const [dropoffCoords, setDropoffCoords] = useState({
    lat: defaultCoords.lat,
    lng: defaultCoords.lng,
  });
  const [pickupResolvedCoords, setPickupResolvedCoords] = useState<Coords | null>(null);
  const [dropoffResolvedCoords, setDropoffResolvedCoords] = useState<Coords | null>(null);
  const [activeField, setActiveField] = useState<'pickup' | 'dropoff' | null>(null);
  const [suggestions, setSuggestions] = useState<Array<{ description: string; subtitle?: string; placeId?: string; lat?: number; lng?: number }>>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchRequestIdRef = useRef(0);
  const routeInputsRef = useRef<HTMLDivElement | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  useEffect(() => {
    if (!activeField) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (routeInputsRef.current && !routeInputsRef.current.contains(e.target as Node)) {
        setActiveField(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveField(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeField]);

  const portal = usePartnerPortal();
  const partnerTaxiOffers = useMemo(
    () =>
      (portal.catalogByService.drive || []).filter(
        (item) =>
          item.available !== false &&
          item.rawServiceId === 'taxi' &&
          (!item.countryCode ||
            item.countryCode.trim().toUpperCase() === selectedCountry.code.toUpperCase())
      ),
    [portal.catalogByService.drive, selectedCountry.code]
  );
  const fleetConfig = useTaxiFleetRates();
  const resolvedCountryRates = useMemo(
    () =>
      resolveTaxiRatesForCountry(
        fleetConfig,
        selectedCountry.code,
        selectedCountry.currency
      ),
    [fleetConfig, selectedCountry.code, selectedCountry.currency]
  );
  const activeTaxiCurrency = resolvedCountryRates.currencyCode || selectedCountry.currency;
  const formatTaxiPrice = (amount: number) =>
    formatDynamicCurrency(amount, activeTaxiCurrency);
  const taxiVatPct =
    typeof resolvedCountryRates.vatPct === 'number' && Number.isFinite(resolvedCountryRates.vatPct)
      ? Math.max(0, Math.min(100, resolvedCountryRates.vatPct))
      : 0;
  const fleetClasses = useMemo(() => {
    const enabled = resolvedCountryRates.classes.filter((c) => c.enabled);
    return enabled.length > 0 ? enabled : resolvedCountryRates.classes;
  }, [resolvedCountryRates.classes]);

  const activeRideOptions = useMemo(() => {
    const enabled = fleetConfig.rideOptions.filter((o) => o.enabled);
    return enabled.length > 0 ? enabled : fleetConfig.rideOptions;
  }, [fleetConfig.rideOptions]);

  const activePaymentMethods = useMemo(() => {
    const enabled = fleetConfig.paymentMethods.filter((m) => m.enabled);
    return enabled.length > 0 ? enabled : fleetConfig.paymentMethods;
  }, [fleetConfig.paymentMethods]);

  const { customerAmount, customerWelcomeAmount } = useAdminReferralAmounts();
  const {
    profile: referralProfile,
    withdrawals: myReferralWithdrawals,
    config: referralConfig,
  } = useTaxiReferralUser({
    userId: session.customer?.id || session.customer?.mobile,
    userName: session.customer?.name,
    userPhone: session.customer?.mobile,
  });

  const [selectedClassId, setSelectedClassId] = useState<TaxiClassOption['id']>('city-taxi');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodOption>('Cash');

  useEffect(() => {
    if (fleetClasses.length > 0 && !fleetClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(fleetClasses[0].id);
    }
  }, [fleetClasses, selectedClassId]);

  useEffect(() => {
    if (activeRideOptions.length > 0 && !activeRideOptions.some((o) => o.id === timingMode)) {
      setTimingMode(activeRideOptions[0].id);
    }
  }, [activeRideOptions, timingMode]);

  useEffect(() => {
    if (
      activePaymentMethods.length > 0 &&
      !activePaymentMethods.some((m) => m.id === paymentMethod)
    ) {
      setPaymentMethod(activePaymentMethods[0].id);
    }
  }, [activePaymentMethods, paymentMethod]);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; pct: number } | null>(null);
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);

  const [rides, setRides] = useState<TaxiRideRecord[]>(() => getTaxiRides());
  const [activeRideId, setActiveRideId] = useState<string | null>(() => {
    const existing = getTaxiRides().find(
      (r) => r.status !== 'completed' && r.status !== 'cancelled'
    );
    return existing?.id ?? null;
  });

  const [chatMessages, setChatMessages] = useState<TaxiChatMessage[]>([
    {
      id: 'tx-msg-1',
      sender: 'captain',
      text: 'Salam! I am on my way to your pickup pin. Please confirm your 4-digit ride PIN when boarding.',
      time: 'Just now',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [selectedTripDetailId, setSelectedTripDetailId] = useState<string | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingSuccessFlash, setBookingSuccessFlash] = useState(false);
  const bookingSubmitRef = useRef(false);

  // Referral Code & Withdraw UI State (Profile Tab)
  const [friendReferralInput, setFriendReferralInput] = useState('');
  const [referralNotice, setReferralNotice] = useState<string | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmountInput, setWithdrawAmountInput] = useState('');
  const [withdrawMethod, setWithdrawMethod] =
    useState<TaxiReferralWithdrawMethod>('Smart Choice Wallet');
  const [withdrawAccountInput, setWithdrawAccountInput] = useState(
    () => session.customer?.mobile || ''
  );

  // Taxi Chat Media, Voice Recording, Camera & Location states
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [locatingChatGps, setLocatingChatGps] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [micRequesting, setMicRequesting] = useState(false);
  const [micModalOpen, setMicModalOpen] = useState(false);
  const [micErrorText, setMicErrorText] = useState('');
  const [recordedVoiceDraft, setRecordedVoiceDraft] = useState<{
    dataUrl: string;
    durationSec: number;
  } | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const isRecordingRef = useRef<boolean>(false);

  useEffect(() => {
    fetch('/api/config/maps')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.apiKey) setMapsApiKey(String(data.apiKey));
      })
      .catch(() => null);
  }, []);

  const hasValidRoute = Boolean(
    pickupText.trim() &&
      dropoffText.trim() &&
      pickupText.trim().toLowerCase() !== dropoffText.trim().toLowerCase()
  );

  // Auto-geocode typed Pickup location so map immediately moves there even before Drop-off is entered
  useEffect(() => {
    const q = pickupText.trim();
    if (q.length < 3 || pickupResolvedCoords) return;
    const localHotspot = hotspots.find(
      (h) => h.label.toLowerCase() === q.toLowerCase() || h.label.toLowerCase().includes(q.toLowerCase())
    );
    if (localHotspot) {
      setPickupCoords({ lat: localHotspot.lat, lng: localHotspot.lng });
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/maps/place-details', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            address: q,
            regionCode: selectedCountry.code,
            languageCode: language,
          }),
        });
        if (cancelled) return;
        const data = (await res.json().catch(() => ({}))) as {
          lat?: number;
          lng?: number;
          source?: string;
          quotaExceeded?: boolean;
        };
        if (res.status === 429 || data.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!cancelled && typeof data.lat === 'number' && typeof data.lng === 'number' && data.source !== 'local_fallback') {
          setPickupCoords({ lat: data.lat, lng: data.lng });
        }
      } catch {
        // ignore network error while typing
      }
    }, 550);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pickupText, pickupResolvedCoords, hotspots, selectedCountry.code, language]);

  // Auto-geocode typed Drop-off location so map immediately moves there
  useEffect(() => {
    const q = dropoffText.trim();
    if (q.length < 3 || dropoffResolvedCoords) return;
    const localHotspot = hotspots.find(
      (h) => h.label.toLowerCase() === q.toLowerCase() || h.label.toLowerCase().includes(q.toLowerCase())
    );
    if (localHotspot) {
      setDropoffCoords({ lat: localHotspot.lat, lng: localHotspot.lng });
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/maps/place-details', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            address: q,
            regionCode: selectedCountry.code,
            languageCode: language,
          }),
        });
        if (cancelled) return;
        const data = (await res.json().catch(() => ({}))) as {
          lat?: number;
          lng?: number;
          source?: string;
          quotaExceeded?: boolean;
        };
        if (res.status === 429 || data.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!cancelled && typeof data.lat === 'number' && typeof data.lng === 'number' && data.source !== 'local_fallback') {
          setDropoffCoords({ lat: data.lat, lng: data.lng });
        }
      } catch {
        // ignore network error while typing
      }
    }, 550);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [dropoffText, dropoffResolvedCoords, hotspots, selectedCountry.code, language]);

  useEffect(() => {
    if (!hasValidRoute) {
      setRouteMeta(null);
      setRouteLoading(false);
      return;
    }

    let cancelled = false;
    setRouteLoading(true);
    const delayMs = pickupResolvedCoords && dropoffResolvedCoords ? 50 : 380;
    const timer = window.setTimeout(() => {
      fetch('/api/maps/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickup: pickupText.trim(),
          dropoff: dropoffText.trim(),
          regionCode: selectedCountry.code,
          ...(pickupResolvedCoords ? { pickupCoords: pickupResolvedCoords } : {}),
          ...(dropoffResolvedCoords ? { dropoffCoords: dropoffResolvedCoords } : {}),
        }),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => null);
          if (cancelled) return;
          if (res.status === 429 || data?.quotaExceeded) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          if (
            data &&
            typeof data.distanceKm === 'number' &&
            typeof data.durationMins === 'number'
          ) {
            setRouteMeta({
              distanceKm: data.distanceKm,
              durationMins: data.durationMins,
              routePath: Array.isArray(data.routePath) ? data.routePath : undefined,
              encodedPolyline:
                typeof data.encodedPolyline === 'string' ? data.encodedPolyline : undefined,
              trafficSummary:
                typeof data.trafficSummary === 'string' ? data.trafficSummary : undefined,
            });
            if (
              !pickupResolvedCoords &&
              data.pickupCoords &&
              typeof data.pickupCoords.lat === 'number' &&
              typeof data.pickupCoords.lng === 'number'
            ) {
              setPickupCoords(data.pickupCoords);
            }
            if (
              !dropoffResolvedCoords &&
              data.dropoffCoords &&
              typeof data.dropoffCoords.lat === 'number' &&
              typeof data.dropoffCoords.lng === 'number'
            ) {
              setDropoffCoords(data.dropoffCoords);
            }
          }
        })
        .catch(() => null)
        .finally(() => {
          if (!cancelled) setRouteLoading(false);
        });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [hasValidRoute, pickupResolvedCoords, dropoffResolvedCoords, pickupText, dropoffText, selectedCountry.code]);

  useEffect(() => {
    const syncWallet = () => {
      setWalletBalance(reconcileSuperAppCustomerWallet('taxi').balance);
    };
    syncWallet();
    window.addEventListener(SUPERAPP_WALLET_UPDATED_EVENT, syncWallet);
    window.addEventListener('storage', syncWallet);
    return () => {
      window.removeEventListener(SUPERAPP_WALLET_UPDATED_EVENT, syncWallet);
      window.removeEventListener('storage', syncWallet);
    };
  }, []);

  useEffect(() => {
    setPickupText('');
    setDropoffText('');
    setPickupCoords({
      lat: defaultCoords.lat,
      lng: defaultCoords.lng,
    });
    setDropoffCoords({
      lat: defaultCoords.lat,
      lng: defaultCoords.lng,
    });
    setPickupResolvedCoords(null);
    setDropoffResolvedCoords(null);
    setRouteMeta(null);
    setSuggestions([]);
    setActiveField(null);
  }, [countryCodeUpper, defaultCoords.lat, defaultCoords.lng]);

  useEffect(() => {
    const syncExternalRides = (e: Event) => {
      const detail = (e as CustomEvent<{ scope?: string }>).detail;
      if (!detail || detail.scope === 'rides' || detail.scope === 'all') {
        setRides(getTaxiRides());
      }
    };
    window.addEventListener(TAXI_STORE_UPDATED_EVENT, syncExternalRides);
    return () => window.removeEventListener(TAXI_STORE_UPDATED_EVENT, syncExternalRides);
  }, []);

  const updateRidesList = (updater: (prev: TaxiRideRecord[]) => TaxiRideRecord[]) => {
    setRides((prev) => {
      const next = dedupeTaxiRides(updater(prev));
      queueMicrotask(() => saveTaxiRides(next));
      return next;
    });
  };

  useEffect(() => {
    const syncRemoteTaxiRidesAndAlert = (remoteMetaByOrderId?: Record<string, TaxiRideRecord>) => {
      const finOrders = getServiceFinanceState().orders.filter(
        (o) =>
          o.rawServiceId === 'taxi' ||
          (o.serviceId === 'drive' && (o.summary || '').toLowerCase().includes('taxi'))
      );
      if (finOrders.length > 0) {
        setRides((prev) => {
          let changed = false;
          const next = dedupeTaxiRides([...prev, ...getTaxiRides()]);
          if (next.length !== prev.length) changed = true;
          for (const ord of finOrders) {
            const metaRide = remoteMetaByOrderId?.[ord.id];
            const mappedStatus: TaxiRideStatus =
              ord.bookingStatus === 'cancelled'
                ? 'cancelled'
                : ord.bookingStatus === 'completed' || ord.flowStageIndex >= 5
                  ? 'completed'
                  : ord.flowStageIndex >= 3
                    ? 'on_trip'
                    : ord.flowStageIndex === 2
                      ? 'arriving'
                      : ord.flowStageIndex === 1 || ord.bookingStatus === 'accepted'
                        ? 'assigned'
                        : 'searching';
            const existingIdx = next.findIndex((r) => r.id === ord.id);
            if (existingIdx >= 0) {
              const cur = next[existingIdx];
              const curCapIsPlaceholder =
                !cur.captainName || cur.captainName.toLowerCase().includes('finding partner');
              const nextCap =
                mappedStatus === 'searching'
                  ? at.findingPartner
                  : ord.partnerName && !ord.partnerName.toLowerCase().includes('finding partner')
                    ? ord.partnerName
                    : curCapIsPlaceholder
                      ? 'Taxi Captain'
                      : cur.captainName;
              const nextPlate =
                mappedStatus === 'searching'
                  ? cur.plateNumber
                  : ord.plateNumber || cur.plateNumber;
              const nextVeh =
                mappedStatus === 'searching'
                  ? cur.vehicleModel
                  : ord.vehicleLabel || cur.vehicleModel;
              if (
                cur.status !== mappedStatus ||
                cur.captainName !== nextCap ||
                cur.plateNumber !== nextPlate
              ) {
                next[existingIdx] = {
                  ...cur,
                  status: mappedStatus,
                  captainName: nextCap,
                  plateNumber: nextPlate,
                  vehicleModel: nextVeh,
                };
                changed = true;
              }
            } else {
              const parsedRoute = parseCleanTaxiSummary(ord.summary, ord.customerAddress);
              const fallbackRide: TaxiRideRecord = metaRide
                ? { ...metaRide, status: mappedStatus }
                : {
                    id: ord.id,
                    bookingPin: String(ord.id).replace(/\D/g, '').slice(-4).padStart(4, '0'),
                    countryCode: (ord.countryCode || countryCodeUpper).toUpperCase(),
                    riderName: ord.customerName || 'Smart Choice Rider',
                    riderPhone: ord.customerPhone || 'Verified Rider',
                    pickup: parsedRoute.pickup,
                    dropoff: parsedRoute.dropoff,
                    pickupLat: defaultCoords.lat,
                    pickupLng: defaultCoords.lng,
                    dropoffLat: defaultCoords.lat + 0.02,
                    dropoffLng: defaultCoords.lng + 0.02,
                    distanceKm: parsedRoute.distanceKm ?? 5.0,
                    durationMins: 14,
                    taxiClassId: ord.vehicleType === 'bike' ? 'bike-taxi' : 'city-taxi',
                    taxiClassName: ord.vehicleLabel || parsedRoute.taxiClassName || 'City Taxi',
                    taxiImageUrl:
                      ord.vehicleType === 'bike'
                        ? '/assets/aistudio/Bike_eca3edff.jpg'
                        : '/assets/aistudio/Car_fb9ee617.jpg',
                    timingMode: 'now',
                    paymentMethod: ord.paymentMethod,
                    baseFareAed: ord.amount,
                    distanceFareAed: 0,
                    airportFeeAed: 0,
                    discountAed: 0,
                    vatPct: taxiVatPct,
                    vatAed:
                      taxiVatPct > 0
                        ? Math.round(ord.amount * (taxiVatPct / (100 + taxiVatPct)) * 100) / 100
                        : 0,
                    totalAed: ord.amount,
                    status: mappedStatus,
                    captainName:
                      mappedStatus === 'searching'
                        ? at.findingPartner
                        : ord.partnerName || 'Taxi Captain',
                    captainPhone: `${selectedCountry.dialCode} 50 482 1190`,
                    captainRating: '4.9',
                    vehicleModel: ord.vehicleLabel || 'Toyota Camry Hybrid Taxi',
                    plateNumber: ord.plateNumber || `${countryCodeUpper} TAXI-1042`,
                    createdAt: ord.createdAt || 'Now',
                    createdAtIso: ord.createdAtIso,
                  };
              next.unshift(fallbackRide);
              changed = true;
            }
          }
          if (changed) {
            const deduped = dedupeTaxiRides(next);
            queueMicrotask(() => saveTaxiRides(deduped));
            return deduped;
          }
          return prev;
        });
      }

    };

    void hydrateServiceOrdersFromServer({ notifyNew: true }).then(() => {
      syncRemoteTaxiRidesAndAlert();
    });
    syncRemoteTaxiRidesAndAlert();

    const onFinUpdated = () => syncRemoteTaxiRidesAndAlert();
    window.addEventListener('sc-service-finance-updated', onFinUpdated);
    const unsubscribe = subscribeIncomingServiceOrders((ev) => {
      const ord = ev.order;
      if (!ord) return;
      const metaTaxiRide = ev.meta?.taxiRide as TaxiRideRecord | undefined;
      const isTaxiOrd =
        ord.rawServiceId === 'taxi' ||
        (ord.serviceId === 'drive' &&
          (Boolean(metaTaxiRide) || (ord.summary || '').toLowerCase().includes('taxi')));
      if (!isTaxiOrd) return;
      syncRemoteTaxiRidesAndAlert(metaTaxiRide ? { [ord.id]: metaTaxiRide } : undefined);
    });

    return () => {
      window.removeEventListener('sc-service-finance-updated', onFinUpdated);
      unsubscribe();
    };
  }, [countryCodeUpper, defaultCoords.lat, defaultCoords.lng, selectedCountry.dialCode]);

  const activeRide = useMemo(
    () => rides.find((r) => r.id === activeRideId) ?? null,
    [rides, activeRideId]
  );

  useEffect(() => {
    if (!activeRide || activeRide.status === 'completed' || activeRide.status === 'cancelled') {
      return;
    }
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setDriverProgress((prev) => (prev >= 0.9 ? 0.25 : Number((prev + 0.06).toFixed(2))));
    }, 4500);
    return () => window.clearInterval(timer);
  }, [activeRide]);

  const distanceKm = useMemo(() => {
    if (!hasValidRoute) return 0;
    if (typeof routeMeta?.distanceKm === 'number') return routeMeta.distanceKm;
    if (pickupResolvedCoords && dropoffResolvedCoords) {
      return haversineKm(
        pickupResolvedCoords.lat,
        pickupResolvedCoords.lng,
        dropoffResolvedCoords.lat,
        dropoffResolvedCoords.lng
      );
    }
    return 0;
  }, [hasValidRoute, routeMeta?.distanceKm, pickupResolvedCoords, dropoffResolvedCoords]);

  const durationMins = useMemo(() => {
    if (!hasValidRoute) return 0;
    if (typeof routeMeta?.durationMins === 'number') return routeMeta.durationMins;
    if (distanceKm > 0) return Math.max(4, Math.round(distanceKm * 2.1 + 3));
    return 0;
  }, [hasValidRoute, routeMeta?.durationMins, distanceKm]);

  const selectedClass = useMemo(
    () => fleetClasses.find((c) => c.id === selectedClassId) ?? fleetClasses[0],
    [fleetClasses, selectedClassId]
  );

  const approvedCaptains = useMemo(() => {
    const requestedTaxiVeh = selectedClass?.id === 'bike-taxi' ? 'bike' : 'taxi';
    const taxiAdmin = (panel.providers || []).filter((p) => {
      const origSvc = String((p as { originalServiceId?: string }).originalServiceId || '');
      const isTaxiProv = String(p.serviceId) === 'taxi' || origSvc === 'taxi';
      if (!isTaxiProv || p.status !== 'approved' || p.online === false) return false;
      if (!isSameCountry(p.countryCode, selectedCountry.code)) return false;
      const veh = p.vehicleModel || p.skill || '';
      return vehiclesStrictlyMatch(requestedTaxiVeh, veh, 'taxi', 'taxi');
    });
    const localApproved = getPartnerAccounts()
      .filter((a) => {
        if (a.approvalStatus !== 'approved') return false;
        if (a.serviceId !== 'taxi') return false;
        if ((a as unknown as { isOnline?: boolean }).isOnline === false) return false;
        const iso = a.countryCode || a.registrationProfile?.countryCode || '';
        if (!isSameCountry(iso, selectedCountry.code)) return false;
        const veh = extractPartnerVehicleType(a);
        return vehiclesStrictlyMatch(requestedTaxiVeh, veh, 'taxi', 'taxi');
      })
      .map((a) => ({
        id: a.id,
        name: a.registrationProfile?.businessName || a.name,
        contactNumber: a.mobile || '',
        plateNumber:
          a.vehicleDetails?.vehicleNumberPlate ||
          a.registrationProfile?.taxiDetails?.plateNumber ||
          a.registrationProfile?.driveDetails?.plateNumber ||
          'LIVE-TAXI',
        rating: 4.9,
      }));
    const seen = new Set<string>();
    const result: Array<{
      id: string;
      name: string;
      contactNumber: string;
      plateNumber: string;
      rating: number;
    }> = [];
    for (const fp of liveFirestoreTaxiPartners) {
      if (!fp.isOnline || !isSameCountry(fp.countryCode, selectedCountry.code)) continue;
      const fpVeh = fp.vehicleType || fp.specialty || '';
      if (!vehiclesStrictlyMatch(requestedTaxiVeh, fpVeh, 'taxi', 'taxi')) continue;
      if (seen.has(fp.id)) continue;
      seen.add(fp.id);
      result.push({
        id: fp.id,
        name: fp.name,
        contactNumber: '',
        plateNumber: 'LIVE-TAXI',
        rating: 5,
      });
    }
    for (const loc of localApproved) {
      if (seen.has(loc.id)) continue;
      seen.add(loc.id);
      result.push(loc);
    }
    for (const adm of taxiAdmin) {
      if (seen.has(adm.id)) continue;
      seen.add(adm.id);
      result.push({
        id: adm.id,
        name: adm.name,
        contactNumber: adm.contactNumber || '',
        plateNumber: adm.plateNumber || 'LIVE-TAXI',
        rating: adm.rating ?? 4.9,
      });
    }
    return result;
  }, [liveFirestoreTaxiPartners, panel.providers, selectedCountry.code, selectedClass?.id]);

  const fareSummary = useMemo(() => {
    const baseFareAed = selectedClass.baseFareAed;
    const distanceFareAed = Math.round(distanceKm * selectedClass.perKmAed * 100) / 100;
    const airportFeeAed = 0;
    const subtotal = baseFareAed + distanceFareAed;
    const discountAed = appliedPromo
      ? Math.round(subtotal * (appliedPromo.pct / 100) * 100) / 100
      : 0;
    const taxable = Math.max(0, subtotal - discountAed);
    const vatAed = Math.round(taxable * (taxiVatPct / 100) * 100) / 100;
    const totalAed = Math.round((taxable + vatAed) * 100) / 100;
    return {
      baseFareAed,
      distanceFareAed,
      airportFeeAed,
      discountAed,
      vatPct: taxiVatPct,
      vatAed,
      totalAed,
    };
  }, [selectedClass, distanceKm, appliedPromo, taxiVatPct]);

  const querySuggestions = async (query: string) => {
    const trimmed = query.trim();
    const reqId = ++searchRequestIdRef.current;

    if (!trimmed) {
      setSuggestions([]);
      setSearchLoading(false);
      return;
    }

    const localMatches = hotspots
      .filter(
        (h) =>
          h.label.toLowerCase().includes(trimmed.toLowerCase()) ||
          h.detail.toLowerCase().includes(trimmed.toLowerCase())
      )
      .map((h) => ({
        description: h.label,
        subtitle: h.detail,
        lat: h.lat,
        lng: h.lng,
      }));

    if (trimmed.length < 2) {
      setSuggestions(localMatches);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    try {
      const res = await fetch('/api/maps/autocomplete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: trimmed,
          regionCode: selectedCountry.code,
          languageCode: language,
        }),
      });
      if (reqId !== searchRequestIdRef.current) return;
      const data = (await res.json().catch(() => ({}))) as {
        quotaExceeded?: boolean;
        suggestions?: Array<{
          title?: string;
          subtitle?: string;
          fullText?: string;
          placeId?: string;
          lat?: number;
          lng?: number;
        }>;
      };
      if (res.status === 429 || data.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      if (res.ok || Array.isArray(data.suggestions)) {
        const apiMatches = (data.suggestions || [])
          .filter((p) => p.fullText || p.title)
          .slice(0, 6)
          .map((p) => ({
            description: String(p.fullText || p.title),
            subtitle: p.subtitle ? String(p.subtitle) : undefined,
            placeId: p.placeId,
            lat: typeof p.lat === 'number' ? p.lat : undefined,
            lng: typeof p.lng === 'number' ? p.lng : undefined,
          }));
        if (apiMatches.length > 0) {
          setSuggestions(apiMatches);
          setSearchLoading(false);
          return;
        }
      }
    } catch {
      // fallback to local matches
    }
    if (reqId === searchRequestIdRef.current) {
      setSuggestions(localMatches);
      setSearchLoading(false);
    }
  };

  const handleSelectSuggestion = async (
    field: 'pickup' | 'dropoff',
    item: { description: string; subtitle?: string; placeId?: string; lat?: number; lng?: number }
  ) => {
    let coords =
      item.lat !== undefined && item.lng !== undefined
        ? { lat: item.lat, lng: item.lng }
        : null;

    if (!coords) {
      try {
        const res = await fetch('/api/maps/place-details', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            placeId: item.placeId,
            address: item.description,
            regionCode: selectedCountry.code,
            languageCode: language,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          lat?: number;
          lng?: number;
          quotaExceeded?: boolean;
        };
        if (res.status === 429 || data.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (typeof data.lat === 'number' && typeof data.lng === 'number') {
          coords = { lat: data.lat, lng: data.lng };
        }
      } catch {
        // ignore
      }
    }

    if (field === 'pickup') {
      setPickupText(item.description);
      if (coords) {
        setPickupCoords(coords);
        setPickupResolvedCoords(coords);
      } else {
        setPickupResolvedCoords(null);
      }
    } else {
      setDropoffText(item.description);
      if (coords) {
        setDropoffCoords(coords);
        setDropoffResolvedCoords(coords);
      } else {
        setDropoffResolvedCoords(null);
      }
    }
    setActiveField(null);
    setSuggestions([]);
  };

  const handleUseCurrentGps = (silent = false) => {
    if (!navigator.geolocation) {
      if (!silent) setStatusNotice('GPS is not supported on this browser.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLiveGpsCoords({ lat, lng, accuracy: pos.coords.accuracy });
        setPickupCoords({ lat, lng });
        setPickupResolvedCoords({ lat, lng });
        let resolvedLabel = `Live GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        try {
          const res = await fetch('/api/maps/reverse-geocode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lat, lng }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            address?: string;
            countryCode?: string;
            quotaExceeded?: boolean;
          };
          if (res.status === 429 || data.quotaExceeded) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          if (data.address) resolvedLabel = data.address;
          if (data.countryCode && !isCountryLocked) {
            const gpsCountry = findCountryByCode(data.countryCode);
            if (gpsCountry && gpsCountry.code.toUpperCase() !== countryCodeUpper) {
              setGlobalCountry(gpsCountry);
            }
          }
        } catch {
          // keep coordinate label
        }
        setPickupText(resolvedLabel);
        setGpsLoading(false);
        if (!silent) setStatusNotice('Pickup & Live Map updated from your live GPS location.');
      },
      () => {
        setGpsLoading(false);
        if (!silent) setStatusNotice('Allow location access or tap the Live Map to drop a pin.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const handleMapPinSelect = async (target: 'pickup' | 'dropoff', coords: Coords) => {
    if (target === 'pickup') {
      setPickupCoords(coords);
      setPickupResolvedCoords(coords);
    } else {
      setDropoffCoords(coords);
      setDropoffResolvedCoords(coords);
    }
    setPinSelectMode(null);
    let label = `Pinned (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`;
    try {
      const res = await fetch('/api/maps/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(coords),
      });
      const data = (await res.json().catch(() => ({}))) as {
        address?: string;
        quotaExceeded?: boolean;
      };
      if (res.status === 429 || data.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      if (data.address) label = data.address;
    } catch {
      // keep coordinate label
    }
    if (target === 'pickup') {
      setPickupText(label);
    } else {
      setDropoffText(label);
    }
    setStatusNotice(`${target === 'pickup' ? 'Pickup' : 'Drop-off'} pinned on Live Map: ${label}`);
  };

  const handleSwapLocations = () => {
    setPickupText(dropoffText);
    setDropoffText(pickupText);
    setPickupCoords(dropoffCoords);
    setDropoffCoords(pickupCoords);
    setPickupResolvedCoords(dropoffResolvedCoords);
    setDropoffResolvedCoords(pickupResolvedCoords);
  };

  const handleApplyPromo = () => {
    const clean = promoInput.trim().toUpperCase();
    if (!clean) {
      setAppliedPromo(null);
      setPromoFeedback('Enter TAXI20 or DRIVE15 for an instant discount.');
      return;
    }
    if (clean === 'TAXI20' || clean === 'SMART20') {
      setAppliedPromo({ code: clean, pct: 20 });
      setPromoFeedback(`${clean} applied — 20% off your taxi fare.`);
      return;
    }
    if (clean === 'DRIVE15' || clean === 'TAXI15') {
      setAppliedPromo({ code: clean, pct: 15 });
      setPromoFeedback(`${clean} applied — 15% off your taxi fare.`);
      return;
    }
    setAppliedPromo(null);
    setPromoFeedback('Invalid code. Try TAXI20 or DRIVE15.');
  };

  useEffect(() => {
    void hydratePartnerRegistrationsFromServer({ summary: true });
  }, []);

  const handleBookTaxi = async () => {
    if (bookingSubmitRef.current || bookingBusy) return;
    if (!pickupText.trim() || !dropoffText.trim()) {
      setStatusNotice('Please enter both Pickup and Drop-off locations.');
      return;
    }
    if (pickupText.trim().toLowerCase() === dropoffText.trim().toLowerCase()) {
      setStatusNotice('Pickup and Drop-off cannot be the same location.');
      return;
    }
    bookingSubmitRef.current = true;
    setBookingBusy(true);
    setBookingSuccessFlash(false);
    setStatusNotice(null);

    try {
      const requestedTaxiVeh = selectedClass.id === 'bike-taxi' ? 'bike' : 'taxi';
      const captainSource = approvedCaptains[0];
      const availability = await ensureCountryPartnerAvailabilityWithServer({
        serviceId: 'taxi',
        countryCode: session.customer?.countryCode || countryCodeUpper,
        address: pickupText.trim(),
        customerLat: pickupCoords.lat,
        customerLng: pickupCoords.lng,
        distanceKm: hasValidRoute ? distanceKm : undefined,
        preferredPartnerId: captainSource?.id,
        preferredPartnerName: captainSource?.name,
        specialtyHint: selectedClass.id,
        vehicleType: requestedTaxiVeh,
      });
      if (!availability.matched) {
        setStatusNotice(availability.message);
        onOrderConfirmed(availability.message);
        return;
      }

    if (paymentMethod === 'Wallet') {
      const walletCharge = processSuperAppCustomerPayment({
        serviceLabel: 'TAXI SERVICE',
        serviceScope: 'taxi',
        orderId: `TX-${Date.now().toString().slice(-6)}`,
        amount: fareSummary.totalAed,
        paymentMethod: 'Wallet',
      });
      if (!walletCharge.ok) {
        setStatusNotice(walletCharge.error || 'Insufficient wallet balance. Choose Cash/Card or top up.');
        return;
      }
    }

    const captainName = availability.partnerName || captainSource?.name || 'Smart Choice Captain';
    const captainPhone = captainSource?.contactNumber || `${selectedCountry.dialCode} 50 482 1190`;
    const vehicleModel =
      selectedClass.id === 'bike-taxi'
        ? 'Express City Motorbike'
        : 'Toyota Camry Hybrid Taxi';
    const plateNumber =
      captainSource?.plateNumber || `${availability.countryCode} TAXI-${Math.floor(1000 + Math.random() * 8999)}`;
    const rideId = `TX-${Date.now().toString().slice(-6)}`;
    const bookingPin = String(Math.floor(1000 + Math.random() * 9000));

    const newRide: TaxiRideRecord = {
      id: rideId,
      bookingPin,
      countryCode: availability.countryCode || countryCodeUpper,
      riderName: session.customer?.name || 'Smart Choice Rider',
      riderPhone:
        paymentMethod === 'Mobile Pay' && mobilePayAccount.trim()
          ? mobilePayAccount.trim()
          : session.customer?.mobile || 'Verified Rider',
      pickup: pickupText.trim(),
      dropoff: dropoffText.trim(),
      pickupLat: pickupCoords.lat,
      pickupLng: pickupCoords.lng,
      dropoffLat: dropoffCoords.lat,
      dropoffLng: dropoffCoords.lng,
      distanceKm,
      durationMins,
      perKmRateAed: selectedClass.perKmAed,
      taxiClassId: selectedClass.id,
      taxiClassName: selectedClass.name,
      taxiImageUrl: selectedClass.imageUrl,
      timingMode,
      scheduledAt: timingMode === 'scheduled' ? `${scheduledDate} ${scheduledTime}` : undefined,
      paymentMethod,
      promoCode: appliedPromo?.code,
      baseFareAed: fareSummary.baseFareAed,
      distanceFareAed: fareSummary.distanceFareAed,
      airportFeeAed: 0,
      discountAed: fareSummary.discountAed,
      vatPct: fareSummary.vatPct,
      vatAed: fareSummary.vatAed,
      totalAed: fareSummary.totalAed,
      status: 'searching',
      captainName: at.findingPartner,
      captainPhone,
      captainRating: String(captainSource?.rating ?? '4.9'),
      vehicleModel,
      plateNumber,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtIso: new Date().toISOString(),
    };

    try {
      const existingRaw = window.localStorage.getItem(SERVICE_ORDERS_STORAGE_KEY);
      const existing: StoredServiceOrder[] = existingRaw ? JSON.parse(existingRaw) : [];
      const orderEntry: StoredServiceOrder = {
        id: rideId,
        serviceId: 'taxi',
        serviceTitle: `TAXI SERVICE (${selectedClass.name})`,
        itemsSummary: `${pickupText.trim()} → ${dropoffText.trim()} (${distanceKm} km)`,
        address: dropoffText.trim(),
        total: fareSummary.totalAed,
        timestamp: new Date().toISOString(),
        status: 'Pending',
      };
      const filteredExisting = Array.isArray(existing)
        ? existing.filter((o) => o?.id !== rideId)
        : [];
      window.localStorage.setItem(
        SERVICE_ORDERS_STORAGE_KEY,
        JSON.stringify([orderEntry, ...filteredExisting].slice(0, 60))
      );
      window.dispatchEvent(new CustomEvent('sc-bookings-synced'));
    } catch {
      // ignore storage errors
    }

    const resolvedTaxiPartner = resolveAssignedPartner({
      serviceId: 'taxi',
      preferredPartnerId: availability.partnerId ?? captainSource?.id,
      preferredPartnerName: captainName,
      countryCode: availability.countryCode,
      address: pickupText.trim(),
      customerLat: pickupCoords.lat,
      customerLng: pickupCoords.lng,
      specialtyHint: selectedClass.id,
      vehicleType: requestedTaxiVeh,
    });

    const nextRidesImmediate = dedupeTaxiRides([
      newRide,
      ...getTaxiRides().filter((r) => r.id !== rideId),
    ]);
    saveTaxiRides(nextRidesImmediate);
    setRides(nextRidesImmediate);
    setActiveRideId(rideId);

    recordServiceOrderToFinanceLedger({
      id: rideId,
      serviceId: 'drive',
      rawServiceId: 'taxi',
      serviceName: selectedClass.name,
      customerName: session.customer?.name || 'Smart Choice Rider',
      customerPhone: newRide.riderPhone,
      customerPhoto: session.customer?.photoUrl,
      customerAddress: `${pickupText.trim()} → ${dropoffText.trim()}`,
      partnerId: resolvedTaxiPartner.partnerId || availability.partnerId || '',
      partnerName: resolvedTaxiPartner.partnerName || captainName,
      summary: `${pickupText.trim()} → ${dropoffText.trim()} (${distanceKm} km)`,
      orderPhoto: selectedClass.imageUrl,
      amount: fareSummary.totalAed,
      paymentMethod,
      countryCode: availability.countryCode,
      orderCountry: availability.orderCountry,
      orderCity: extractCityFromText(pickupText, availability.countryCode) || undefined,
      date: timingMode === 'scheduled' ? scheduledDate : undefined,
      time: timingMode === 'scheduled' ? scheduledTime : undefined,
      vehicleType: requestedTaxiVeh,
      vehicleLabel: selectedClass.name,
      plateNumber: resolvedTaxiPartner.plateNumber || plateNumber,
      customerLat: pickupCoords.lat,
      customerLng: pickupCoords.lng,
      hasExplicitLocation: Boolean(
        pickupResolvedCoords || extractCityFromText(pickupText, availability.countryCode)
      ),
      meta: { taxiRide: newRide },
    });
    setChatMessages([
      {
        id: `tx-msg-${Date.now()}`,
        sender: 'captain',
        text: `${at.findingPartner} (${selectedClass.name}) PIN: ${bookingPin}.`,
        time: 'Now',
      },
    ]);
      setBookingSuccessFlash(true);
      window.setTimeout(() => setBookingSuccessFlash(false), 1600);
      playIphoneBellSound();
      onOrderConfirmed(`${at.taxiBookedSuccess} ${at.findingPartner} PIN: ${bookingPin}`);
    } finally {
      bookingSubmitRef.current = false;
      setBookingBusy(false);
    }
  };

  const advanceRideStatus = (
    rideId: string,
    collectedPaymentType?: CollectedPaymentType
  ) => {
    const order: TaxiRideStatus[] = ['assigned', 'arriving', 'on_trip', 'completed'];
    const targetRide = rides.find((r) => r.id === rideId);
    if (!targetRide || targetRide.status === 'completed' || targetRide.status === 'cancelled') return;
    const idx = order.indexOf(targetRide.status);
    const nextStatus = order[Math.min(order.length - 1, Math.max(0, idx + 1))];

    if (nextStatus === 'completed' && !collectedPaymentType) {
      setPaymentModalRide({
        id: targetRide.id,
        customerName: session.customer?.name || 'Customer',
        summary: `${targetRide.taxiClassName} · ${targetRide.pickup.split(',')[0]} → ${targetRide.dropoff.split(',')[0]}`,
        amount: targetRide.totalAed,
        currentPaymentMethod: targetRide.paymentMethod,
        serviceLabel: 'TAXI SERVICE',
      });
      return;
    }

    updateRidesList((prev) =>
      prev.map((r) => {
        if (r.id !== rideId) return r;
        return {
          ...r,
          status: nextStatus,
          ...(collectedPaymentType
            ? {
                paymentMethod:
                  collectedPaymentType === 'CASH'
                    ? 'Cash'
                    : collectedPaymentType === 'CARD'
                      ? 'Card'
                      : 'Wallet',
              }
            : {}),
        };
      })
    );
    if (nextStatus === 'completed' && collectedPaymentType) {
      completeFinanceOrderWithPayment({
        orderId: rideId,
        collectedPaymentType,
        partnerName: targetRide.captainName,
      });
    } else if (nextStatus === 'arriving') {
      setOrderLiveTrackingStage(rideId, 2);
    } else if (nextStatus === 'on_trip') {
      setOrderLiveTrackingStage(rideId, 3);
    } else {
      advanceFinanceOrderFlow(rideId);
    }
  };

  const cancelRide = (rideId: string) => {
    updateRidesList((prev) =>
      prev.map((r) => (r.id === rideId ? { ...r, status: 'cancelled' } : r))
    );
    cancelFinanceOrder({
      orderId: rideId,
      cancelledBy: 'customer',
      reason: 'Taxi ride cancelled by customer',
    });
    if (activeRideId === rideId) {
      setActiveRideId(null);
    }
    setStatusNotice('Taxi ride cancelled.');
  };

  const rateRide = (rideId: string, stars: number) => {
    updateRidesList((prev) =>
      prev.map((r) => (r.id === rideId ? { ...r, passengerRating: stars } : r))
    );
    submitOrderRatingAndReview({ orderId: rideId, rating: stars });
    setStatusNotice(`Thank you! Rated Captain ${stars}/5 stars.`);
  };

  const stopMicStream = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
    }
  };

  const stopCameraStream = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
      cameraStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopMicStream();
      stopCameraStream();
    };
  }, []);

  const appendChatMediaAndReply = (
    payload: Omit<TaxiChatMessage, 'id' | 'sender' | 'time'>,
    captainReplyText: string
  ) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setChatMessages((prev) => [
      ...prev,
      {
        id: `rider-${Date.now()}`,
        sender: 'rider',
        time: nowTime,
        ...payload,
      },
      {
        id: `cap-${Date.now() + 1}`,
        sender: 'captain',
        msgType: 'text',
        text: captainReplyText,
        time: nowTime,
      },
    ]);
  };

  const handleSendChat = (textToSend?: string) => {
    const msg = (textToSend ?? chatInput).trim();
    if (!msg) return;
    appendChatMediaAndReply(
      { msgType: 'text', text: msg },
      'Received! See you at the pickup point shortly.'
    );
    if (!textToSend) setChatInput('');
  };

  const compressTaxiChatImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.onload = () => {
        const rawUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawUrl) {
          reject(new Error('Empty image data'));
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxDim = 960;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });

  const handleTaxiImageSelected = async (file: File | undefined, source: 'Camera' | 'Gallery') => {
    if (!file) return;
    try {
      const dataUrl = await compressTaxiChatImage(file);
      appendChatMediaAndReply(
        {
          msgType: 'image',
          text: `${source} photo shared`,
          mediaData: dataUrl,
        },
        `${source} photo received! I can clearly see your pickup spot now.`
      );
      setStatusNotice(`${source} photo sent to your Taxi Captain.`);
    } catch {
      setStatusNotice('Could not attach image. Please try another photo.');
    }
  };

  const openTaxiCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraFileInputRef.current?.click();
      return;
    }
    try {
      stopCameraStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setCameraModalOpen(true);
      window.setTimeout(() => {
        if (cameraVideoRef.current && cameraStreamRef.current) {
          cameraVideoRef.current.srcObject = cameraStreamRef.current;
          void cameraVideoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Live camera unavailable here. Opening device camera picker...');
      cameraFileInputRef.current?.click();
    }
  };

  const captureTaxiCameraPhoto = () => {
    const vid = cameraVideoRef.current;
    if (!vid) return;
    const w = vid.videoWidth || 720;
    const h = vid.videoHeight || 540;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(vid, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      stopCameraStream();
      setCameraModalOpen(false);
      appendChatMediaAndReply(
        {
          msgType: 'image',
          text: 'Camera snapshot',
          mediaData: dataUrl,
        },
        'Camera photo received! Heading straight to your spot.'
      );
      setStatusNotice('Camera photo captured and sent in chat.');
    }
  };

  const startVoiceRecording = async () => {
    if (isRecordingRef.current || micRequesting) return;
    setRecordedVoiceDraft(null);
    setMicErrorText('');
    stopMicStream();
    audioChunksRef.current = [];

    setMicRequesting(true);
    const perm = await requestMicrophoneAccess();
    setMicRequesting(false);

    if (!perm.ok || !perm.stream) {
      setMicErrorText(
        perm.message ||
          'Microphone permission was denied. Allow mic access in browser settings to send voice notes.'
      );
      setMicModalOpen(true);
      return;
    }

    setMicModalOpen(false);
    const stream = perm.stream;
    micStreamRef.current = stream;

    let rec: MediaRecorder;
    const mime = pickSupportedAudioMimeType();
    try {
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      rec = new MediaRecorder(stream);
    }
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        audioChunksRef.current.push(ev.data);
      }
    };
    recorderRef.current = rec;
    try {
      rec.start(250);
    } catch {
      rec.start();
    }
    isRecordingRef.current = true;
    setIsRecording(true);
    setRecordSecs(0);
    recordStartMsRef.current = Date.now();

    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    recordTimerRef.current = window.setInterval(() => {
      setRecordSecs(Math.max(0, Math.floor((Date.now() - recordStartMsRef.current) / 1000)));
    }, 250);
  };

  const cancelVoiceRecording = () => {
    isRecordingRef.current = false;
    setIsRecording(false);
    setRecordedVoiceDraft(null);
    setRecordSecs(0);
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    audioChunksRef.current = [];
    stopMicStream();
    setStatusNotice('Voice recording discarded.');
  };

  const stopOrSendVoice = (mode: 'send' | 'stopOnly') => {
    if (!isRecordingRef.current && recordedVoiceDraft && mode === 'send') {
      const { dataUrl, durationSec } = recordedVoiceDraft;
      setRecordedVoiceDraft(null);
      appendChatMediaAndReply(
        {
          msgType: 'voice',
          text: `Voice Message (${formatTimerMMSS(durationSec)})`,
          mediaData: dataUrl,
          durationSec,
        },
        'Voice note received! I have listened to your directions and am on the way.'
      );
      setStatusNotice(`Voice message (${durationSec}s) sent!`);
      return;
    }
    if (!isRecordingRef.current || !recorderRef.current) return;
    isRecordingRef.current = false;
    setIsRecording(false);
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const activeRec = recorderRef.current;
    recorderRef.current = null;
    const dur = Math.max(1, Math.round((Date.now() - recordStartMsRef.current) / 1000));
    setRecordSecs(0);

    const finish = () => {
      stopMicStream();
      const recordedMime = activeRec.mimeType || audioChunksRef.current[0]?.type || 'audio/webm';
      const blob = new Blob(audioChunksRef.current, { type: recordedMime });
      audioChunksRef.current = [];
      if (blob.size === 0) {
        setStatusNotice('No audio captured. Please hold mic and speak clearly.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          if (mode === 'stopOnly') {
            setRecordedVoiceDraft({ dataUrl: reader.result, durationSec: dur });
          } else {
            appendChatMediaAndReply(
              {
                msgType: 'voice',
                text: `Voice Message (${formatTimerMMSS(dur)})`,
                mediaData: reader.result,
                durationSec: dur,
              },
              'Voice note received! I have listened to your directions and am on the way.'
            );
            setStatusNotice(`Voice message (${dur}s) sent!`);
          }
        }
      };
      reader.readAsDataURL(blob);
    };

    if (activeRec.state === 'inactive') {
      finish();
      return;
    }
    const safety = window.setTimeout(finish, 1200);
    activeRec.onstop = () => {
      window.clearTimeout(safety);
      finish();
    };
    try {
      activeRec.stop();
    } catch {
      window.clearTimeout(safety);
      finish();
    }
  };

  const handleSendChatLocation = () => {
    if (locatingChatGps) return;
    setLocatingChatGps(true);

    const sendCoords = (lat: number, lng: number, address: string, isLiveGps: boolean) => {
      setLocatingChatGps(false);
      appendChatMediaAndReply(
        {
          msgType: 'location',
          text: isLiveGps ? 'Live GPS Location Shared' : 'Pickup Pin Location Shared',
          lat,
          lng,
          address,
        },
        `Google Maps pin received (${lat.toFixed(4)}, ${lng.toFixed(4)}). Navigating straight to your location!`
      );
      setStatusNotice('Google Maps location shared in chat!');
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setLiveGpsCoords({ lat, lng, accuracy: pos.coords.accuracy });
          let addr = `Live GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
          try {
            const res = await fetch('/api/maps/reverse-geocode', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ lat, lng }),
            });
            const data = (await res.json().catch(() => ({}))) as {
              address?: string;
              quotaExceeded?: boolean;
            };
            if (res.status === 429 || data.quotaExceeded) {
              window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            }
            if (data.address) addr = data.address;
          } catch {
            // keep coordinate string
          }
          sendCoords(lat, lng, addr, true);
        },
        () => {
          sendCoords(pickupCoords.lat, pickupCoords.lng, pickupText, false);
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    } else {
      sendCoords(pickupCoords.lat, pickupCoords.lng, pickupText, false);
    }
  };

  const taxiBackRef = useRef({
    bottomTab,
    isWalletOpen: false,
    cameraModalOpen: false,
    micModalOpen: false,
    previewImageUrl: null as string | null,
    paymentModalRide: null as PaymentCollectionModalOrder | null,
    isPartner: Boolean(session.activeRole === 'partner' && session.partnersByService.taxi),
  });
  taxiBackRef.current = {
    bottomTab,
    isWalletOpen,
    cameraModalOpen,
    micModalOpen,
    previewImageUrl,
    paymentModalRide,
    isPartner: Boolean(session.activeRole === 'partner' && session.partnersByService.taxi),
  };

  const handleTaxiBack = useCallback(() => {
    const st = taxiBackRef.current;
    if (st.previewImageUrl) {
      setPreviewImageUrl(null);
      return;
    }
    if (st.cameraModalOpen) {
      setCameraModalOpen(false);
      return;
    }
    if (st.micModalOpen) {
      setMicModalOpen(false);
      return;
    }
    if (st.isWalletOpen) {
      setIsWalletOpen(false);
      return;
    }
    if (st.paymentModalRide) {
      setPaymentModalRide(null);
      return;
    }
    while (taxiTabHistRef.current.length > 0) {
      const prev = taxiTabHistRef.current.pop();
      if (prev && prev !== st.bottomTab) {
        taxiSkipHistRef.current = true;
        setBottomTab(prev);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    if (st.bottomTab !== 'home') {
      taxiSkipHistRef.current = true;
      setBottomTab('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    onBack();
  }, [onBack]);

  useEffect(() => {
    const onHwBack = (e: Event) => {
      if (taxiBackRef.current.isPartner) return;
      e.preventDefault();
      handleTaxiBack();
    };
    window.addEventListener('sc-hardware-back', onHwBack);
    return () => window.removeEventListener('sc-hardware-back', onHwBack);
  }, [handleTaxiBack]);

  if (session.activeRole === 'partner' && session.partnersByService.taxi) {
    return (
      <PartnerAccountShell
        serviceId="taxi"
        serviceTitle={service.title}
        session={session}
        onBack={onBack}
        onOrderConfirmed={onOrderConfirmed}
        theme="light"
      />
    );
  }

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 min-w-0">
          <SubAppMenuButton
            currentServiceId="taxi"
            onGoHome={handleTaxiBack}
            variant="light"
          />
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-[20px] text-amber-500 shrink-0">
              local_taxi
            </span>
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 truncate whitespace-nowrap">
              {service.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCountryLocked ? (
            <button
              type="button"
              onClick={() => notifyLockedCountry((msg) => setStatusNotice(msg))}
              title={lockedMessage}
              className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-default"
            >
              <span>{selectedCountry.flag}</span>
              <span className="text-amber-600 font-extrabold">{activeTaxiCurrency}</span>
              <span className="material-symbols-outlined text-[13px] text-slate-500 leading-none">
                lock
              </span>
            </button>
          ) : (
            <CountrySelector
              compact
              compactTone="light"
              selectedCountry={selectedCountry}
              onSelect={(country) => {
                setGlobalCountry(country);
                setStatusNotice(`${country.flag} ${country.name} (${country.currency})`);
              }}
            />
          )}
          <button
            type="button"
            onClick={() => setIsWalletOpen(true)}
            className="min-h-[38px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <span className="material-symbols-outlined text-[15px] text-amber-400">
              account_balance_wallet
            </span>
            <span>Wallet</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 pb-24 space-y-4">
        <div className="rounded-xl px-3.5 py-2 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[15px] text-emerald-700">public</span>
            <span>{getCustomerOrdersCountryBanner(session.customer?.countryCode || selectedCountry.code)}</span>
          </span>
          <span className="text-[10px] font-mono bg-white border border-emerald-200 px-2 py-0.5 rounded">
            {selectedCountry.flag} {countryCodeUpper}
          </span>
        </div>

        {statusNotice && (
          <div
            role="status"
            className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-semibold text-amber-900 flex items-center justify-between gap-3"
          >
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-amber-700 hover:text-amber-950 font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {bottomTab === 'home' && (
          <div className="space-y-3.5">
            {/* 1. COMPACT TAXI SERVICE BANNER AT VERY TOP */}
            {taxiBanner.enabled && activeTaxiSlide && (
              <section
                aria-label="Taxi Service Banner"
                className="w-full h-28 sm:h-36 rounded-2xl overflow-hidden shadow-sm border border-slate-200 bg-slate-900 relative"
              >
                {activeTaxiSlide.type === 'video' && !taxiVideoErr ? (
                  <video
                    ref={taxiBannerVideoRef}
                    key={activeTaxiSlide.src}
                    src={activeTaxiSlide.src}
                    poster={activeTaxiSlide.poster}
                    autoPlay
                    muted
                    loop={taxiBannerSlides.length <= 1}
                    playsInline
                    preload="metadata"
                    onCanPlay={(e) => {
                      const vid = e.currentTarget;
                      vid.muted = true;
                      vid.defaultMuted = true;
                      void vid.play().catch(() => {});
                    }}
                    onEnded={() => {
                      if (taxiBannerSlides.length > 1) {
                        setTaxiBannerIdx((prev) => (prev + 1) % taxiBannerSlides.length);
                      }
                    }}
                    onError={() => setTaxiVideoErr(true)}
                    className="w-full h-full object-cover block"
                  />
                ) : (
                  <ResilientImage
                    src={
                      activeTaxiSlide.type === 'video'
                        ? activeTaxiSlide.poster
                        : activeTaxiSlide.src
                    }
                    alt={taxiBanner.title || 'Taxi Service'}
                    className="w-full h-full object-cover block"
                    fallbackIcon="local_taxi"
                    fallbackLabel="TAXI SERVICE"
                  />
                )}

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/35 to-transparent flex flex-col justify-between p-3 sm:p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider shadow-xs">
                      {taxiBanner.badgeLabel?.trim() || 'TAXI SERVICE'}
                    </span>
                  </div>
                  <div className="max-w-md space-y-0.5">
                    <h2 className="text-xs sm:text-sm font-extrabold text-white leading-tight truncate">
                      {taxiBanner.title?.trim() || 'City Taxi & Bike Rides'}
                    </h2>
                    <p className="text-[10px] sm:text-xs text-slate-200 truncate">
                      {taxiBanner.subtitle?.trim() ||
                        'Fast City Taxi & Bike pickups 24/7'}
                    </p>
                  </div>
                </div>

                {taxiBannerSlides.length > 1 && (
                  <div className="absolute bottom-2 right-3 flex items-center gap-1 px-2 py-1 rounded-full bg-black/45 backdrop-blur-xs">
                    {taxiBannerSlides.map((slide, idx) => (
                      <button
                        key={slide.id}
                        type="button"
                        aria-label={`Taxi banner slide ${idx + 1}`}
                        onClick={() => setTaxiBannerIdx(idx)}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === safeTaxiSlideIdx ? 'w-4 bg-amber-400' : 'w-1.5 bg-white/60'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 2. RIDE OPTION (NO AIRPORT PICKUP) + SMALLER PICKUP & DROP-OFF SEARCH BOXES */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 sm:p-4 space-y-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wide">
                    Ride Option
                  </span>
                  <span className="text-[11px] font-bold text-amber-700 tabular-nums">
                    {hasValidRoute
                      ? `${distanceKm} km · Total: ${formatTaxiPrice(fareSummary.totalAed)}`
                      : 'Enter pickup & drop-off'}
                  </span>
                </div>
                <div
                  className={`grid gap-2 ${
                    activeRideOptions.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                  }`}
                >
                  {activeRideOptions.map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setTimingMode(mode.id)}
                      className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                        timingMode === mode.id
                          ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]">{mode.icon}</span>
                      <span>{mode.label}</span>
                    </button>
                  ))}
                </div>

                {timingMode === 'scheduled' && (
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <input
                      type="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900"
                    />
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900"
                    />
                  </div>
                )}
              </div>

              {/* Smaller Pickup & Drop-off Search Boxes */}
              <div ref={routeInputsRef} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1 relative">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-700">Pickup Location</label>
                    <button
                      type="button"
                      onClick={() => handleUseCurrentGps(false)}
                      disabled={gpsLoading}
                      className="text-[11px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-0.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]">my_location</span>
                      <span>{gpsLoading ? 'Locating...' : 'Use GPS'}</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={pickupText}
                      onFocus={() => {
                        setActiveField('pickup');
                        void querySuggestions(pickupText);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPickupText(val);
                        setPickupResolvedCoords(null);
                        setActiveField('pickup');
                        void querySuggestions(val);
                      }}
                      placeholder={`Pickup in ${selectedCountry.name}`}
                      className="w-full h-9 rounded-lg border border-slate-300 bg-slate-50 pl-2.5 pr-7 text-xs text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white"
                    />
                    {pickupText && (
                      <button
                        type="button"
                        aria-label="Clear pickup"
                        onClick={() => {
                          setPickupText('');
                          setPickupResolvedCoords(null);
                          setSuggestions([]);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  {activeField === 'pickup' && (pickupText.trim().length > 0 || searchLoading) && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100 max-h-40 overflow-y-auto">
                      {searchLoading && suggestions.length === 0 ? (
                        <div className="px-2.5 py-2 text-[11px] text-slate-500">
                          Searching {selectedCountry.name}...
                        </div>
                      ) : suggestions.length > 0 ? (
                        suggestions.map((item, idx) => (
                          <button
                            key={`${item.description}-${idx}`}
                            type="button"
                            onClick={() => void handleSelectSuggestion('pickup', item)}
                            className="w-full text-left px-2.5 py-1.5 text-xs text-slate-800 hover:bg-amber-50 flex items-start gap-1.5 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px] text-amber-600 shrink-0 mt-0.5">
                              location_on
                            </span>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                {item.description}
                              </div>
                              {item.subtitle && (
                                <div className="text-[10px] text-slate-500 truncate">
                                  {item.subtitle}
                                </div>
                              )}
                            </div>
                          </button>
                        ))
                      ) : (
                        <div className="px-2.5 py-2 text-[11px] text-slate-500">
                          Type area or street in {selectedCountry.name}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1 relative">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-700">
                      Drop-off Destination
                    </label>
                    <button
                      type="button"
                      onClick={handleSwapLocations}
                      className="text-[11px] font-bold text-slate-600 hover:text-slate-900 flex items-center gap-0.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]">swap_vert</span>
                      <span>Swap</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={dropoffText}
                      onFocus={() => {
                        setActiveField('dropoff');
                        void querySuggestions(dropoffText);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDropoffText(val);
                        setDropoffResolvedCoords(null);
                        setActiveField('dropoff');
                        void querySuggestions(val);
                      }}
                      placeholder={`Drop-off in ${selectedCountry.name}`}
                      className="w-full h-9 rounded-lg border border-slate-300 bg-slate-50 pl-2.5 pr-7 text-xs text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white"
                    />
                    {dropoffText && (
                      <button
                        type="button"
                        aria-label="Clear dropoff"
                        onClick={() => {
                          setDropoffText('');
                          setDropoffResolvedCoords(null);
                          setSuggestions([]);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  {activeField === 'dropoff' && (dropoffText.trim().length > 0 || searchLoading) && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100 max-h-40 overflow-y-auto">
                      {searchLoading && suggestions.length === 0 ? (
                        <div className="px-2.5 py-2 text-[11px] text-slate-500">
                          Searching {selectedCountry.name}...
                        </div>
                      ) : suggestions.length > 0 ? (
                        suggestions.map((item, idx) => (
                          <button
                            key={`${item.description}-${idx}`}
                            type="button"
                            onClick={() => void handleSelectSuggestion('dropoff', item)}
                            className="w-full text-left px-2.5 py-1.5 text-xs text-slate-800 hover:bg-amber-50 flex items-start gap-1.5 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px] text-amber-600 shrink-0 mt-0.5">
                              location_on
                            </span>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                {item.description}
                              </div>
                              {item.subtitle && (
                                <div className="text-[10px] text-slate-500 truncate">
                                  {item.subtitle}
                                </div>
                              )}
                            </div>
                          </button>
                        ))
                      ) : (
                        <div className="px-2.5 py-2 text-[11px] text-slate-500">
                          Type area or street in {selectedCountry.name}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* KM + Time + Auto Price Strip */}
              {hasValidRoute && (
                <div className="rounded-lg bg-amber-50/80 border border-amber-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-700 min-w-0">
                    <span className="material-symbols-outlined text-[15px] text-amber-600 shrink-0">
                      route
                    </span>
                    {routeLoading && !routeMeta && distanceKm === 0 ? (
                      <span className="font-semibold text-slate-700">
                        Calculating route KM, time &amp; traffic...
                      </span>
                    ) : (
                      <span className="font-semibold text-slate-800 tabular-nums truncate">
                        <strong className="text-slate-950">{distanceKm} km</strong> · Est.{' '}
                        {durationMins} mins ·{' '}
                        {routeMeta?.trafficSummary || 'Live traffic factored'}
                      </span>
                    )}
                  </div>
                  <span className="font-extrabold text-amber-800 tabular-nums shrink-0">
                    Total: {formatTaxiPrice(fareSummary.totalAed)}
                  </span>
                </div>
              )}
            </div>

            {/* 3. CHOOSE YOUR TAXI (DIRECTLY BELOW SEARCH BOX: ONLY 1 CITY TAXI + 1 BIKE) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                  {hasValidRoute
                    ? `Choose Your Taxi (${distanceKm} km)`
                    : 'Choose Your Taxi'}
                </span>
                {hasValidRoute && (
                  <span className="text-[11px] font-semibold text-amber-700 tabular-nums">
                    Est. {durationMins} mins
                  </span>
                )}
              </div>
              <div
                className={`grid gap-2.5 ${
                  fleetClasses.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                }`}
              >
                {fleetClasses.map((cls) => {
                  const estSubtotal = cls.baseFareAed + distanceKm * cls.perKmAed;
                  const estTotal = Math.round(estSubtotal * (1 + taxiVatPct / 100) * 100) / 100;
                  const isSelected = cls.id === selectedClassId;

                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => setSelectedClassId(cls.id)}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-amber-50/90 border-amber-400 shadow-sm'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-16 h-12 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                          <ResilientImage
                            src={cls.imageUrl}
                            alt={cls.name}
                            className="w-full h-full object-cover"
                            fallbackGradient="from-amber-200 to-yellow-100"
                            fallbackIcon={cls.iconName}
                            fallbackLabel={cls.name}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                            {cls.name}
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">
                            {cls.tagline}
                          </div>
                          <div className="text-[11px] text-amber-800 font-bold mt-0.5 tabular-nums">
                            {hasValidRoute ? `ETA ${cls.etaMins} mins · ` : ''}
                            {cls.seats} {cls.seats === 1 ? 'rider' : 'seats'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums">
                          {hasValidRoute ? `Total ${formatTaxiPrice(estTotal)}` : '—'}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {hasValidRoute
                            ? `${cls.bags} bag${cls.bags === 1 ? '' : 's'}`
                            : 'Enter locations'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. FREE OPENSTREETMAP LIVE LOCATION (DIRECTLY BELOW CHOOSE YOUR TAXI) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-2.5 sm:p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <span className="material-symbols-outlined text-[18px] text-emerald-600">
                    location_on
                  </span>
                  <span>Live Map · Streets &amp; GPS</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={pinSelectMode === 'pickup'}
                    onClick={() =>
                      setPinSelectMode((prev) => (prev === 'pickup' ? null : 'pickup'))
                    }
                    className={`sc-pressable min-h-[34px] px-2.5 rounded-lg text-[11px] font-extrabold border-2 inline-flex items-center gap-1 cursor-pointer transition-all ${
                      pinSelectMode === 'pickup'
                        ? 'bg-emerald-600 border-slate-950 ring-2 ring-emerald-500/40 text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-emerald-50'
                    }`}
                  >
                    {pinSelectMode === 'pickup' && (
                      <span className="material-symbols-outlined text-[13px] font-bold">check_circle</span>
                    )}
                    <span>{pinSelectMode === 'pickup' ? 'Tap Map: Pickup' : 'Pin Pickup'}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={pinSelectMode === 'dropoff'}
                    onClick={() =>
                      setPinSelectMode((prev) => (prev === 'dropoff' ? null : 'dropoff'))
                    }
                    className={`sc-pressable min-h-[34px] px-2.5 rounded-lg text-[11px] font-extrabold border-2 inline-flex items-center gap-1 cursor-pointer transition-all ${
                      pinSelectMode === 'dropoff'
                        ? 'bg-amber-500 border-slate-950 ring-2 ring-emerald-500/40 text-slate-950 shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-amber-50'
                    }`}
                  >
                    {pinSelectMode === 'dropoff' && (
                      <span className="material-symbols-outlined text-[13px] font-bold text-emerald-700">check_circle</span>
                    )}
                    <span>{pinSelectMode === 'dropoff' ? 'Tap Map: Drop-off' : 'Pin Drop-off'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUseCurrentGps(false)}
                    disabled={gpsLoading}
                    aria-busy={gpsLoading}
                    className="sc-pressable min-h-[34px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 border border-blue-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    {gpsLoading ? (
                      <>
                        <span className="inline-block w-3 h-3 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
                        <span>Loading...</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-[14px]">my_location</span>
                        <span>My GPS</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <LiveRouteMap
                apiKey={mapsApiKey}
                quotaExceeded={quotaExceeded}
                pickupLabel={pickupText}
                dropoffLabel={dropoffText}
                pickupCoords={pickupCoords}
                dropoffCoords={dropoffCoords}
                routePath={routeMeta?.routePath}
                encodedPolyline={routeMeta?.encodedPolyline}
                driverProgress={driverProgress}
                driverLabel={activeRide ? `Taxi · ${activeRide.captainName}` : selectedClass.name}
                showDriverMarker={Boolean(activeRide)}
                liveGpsCoords={liveGpsCoords}
                onRequestLiveGps={(notify) => handleUseCurrentGps(!notify)}
                region={countryCodeUpper}
                heightClass="h-[240px] sm:h-[300px]"
                pinSelectMode={pinSelectMode}
                onMapPinSelect={(target, coords) => void handleMapPinSelect(target, coords)}
              />

              {/* Route Metrics Strip */}
              <div className="px-1 pt-0.5 flex items-center justify-between text-xs">
                {hasValidRoute ? (
                  <>
                    <div className="flex items-center gap-2 text-slate-600 min-w-0">
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {distanceKm} km
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Est. {durationMins} mins</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">
                        {routeMeta?.trafficSummary || 'Live traffic factored'}
                      </span>
                    </div>
                    <span className="font-extrabold text-slate-900 tabular-nums shrink-0">
                      Total: {formatTaxiPrice(fareSummary.totalAed)}
                    </span>
                  </>
                ) : (
                  <span className="text-slate-500">
                    Enter Pickup &amp; Drop-off to see route distance, time &amp; total
                  </span>
                )}
              </div>
            </div>

            {/* Active Ride Live Card */}
            {activeRide && (() => {
              const finRec = finance.orders.find((f) => f.id === activeRide.id);
              const isAssignedOrBeyond =
                activeRide.status !== 'searching' ||
                Boolean(
                  finRec &&
                    (finRec.flowStageIndex >= 1 ||
                      finRec.bookingStatus === 'accepted' ||
                      finRec.bookingStatus === 'in_progress' ||
                      finRec.bookingStatus === 'completed')
                );
              const rawCapName = (activeRide.captainName || '').trim();
              const finPartnerName = (finRec?.partnerName || '').trim();
              const resolvedCaptainName =
                rawCapName && !rawCapName.toLowerCase().includes('finding partner')
                  ? rawCapName
                  : finPartnerName && !finPartnerName.toLowerCase().includes('finding partner')
                    ? finPartnerName
                    : 'Taxi Captain';
              const fallbackIdx =
                activeRide.status === 'completed'
                  ? 5
                  : activeRide.status === 'on_trip'
                    ? 4
                    : activeRide.status === 'arriving'
                      ? 2
                      : isAssignedOrBeyond
                        ? 1
                        : 0;
              const stageIdx =
                typeof finRec?.flowStageIndex === 'number'
                  ? finRec.flowStageIndex
                  : fallbackIdx;
              const payBadge = finRec
                ? getOrderPaymentBadgeType(finRec)
                : (activeRide.paymentMethod || '').toLowerCase().includes('cash')
                  ? 'CASH'
                  : (activeRide.paymentMethod || '').toLowerCase().includes('card')
                    ? 'CARD'
                    : 'ONLINE';
              const clearLabel = finRec ? getOrderPaymentClearLabel(finRec) : undefined;
              const isEnRouteOrAssigned =
                isAssignedOrBeyond &&
                activeRide.status !== 'on_trip' &&
                activeRide.status !== 'completed' &&
                activeRide.status !== 'cancelled';

              return (
              <div className="bg-white rounded-2xl border border-amber-300 shadow-sm p-4 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-amber-700 uppercase tracking-wide flex items-center gap-1.5">
                      <span>Active Ride #{activeRide.id}</span>
                      {!isAssignedOrBeyond && (
                        <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                      )}
                    </div>
                    <h2 className="text-base font-extrabold text-slate-900 mt-0.5">
                      {!isAssignedOrBeyond
                        ? at.findingPartner
                        : activeRide.status === 'cancelled'
                          ? 'Ride Cancelled'
                          : activeRide.status === 'completed'
                            ? 'Dropped Off / Completed'
                            : activeRide.status === 'on_trip'
                              ? 'On Trip'
                              : 'Captain is on the way to your pickup location'}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {!isAssignedOrBeyond
                        ? `${activeRide.taxiClassName} · Matching nearby online partner`
                        : `${activeRide.vehicleModel} · Plate ${activeRide.plateNumber}`}
                    </p>
                  </div>
                  <div className="text-right shrink-0 bg-slate-900 text-white rounded-xl px-3 py-2">
                    <div className="text-[10px] text-amber-300 font-bold uppercase">Ride PIN</div>
                    <div className="text-lg font-extrabold tracking-widest tabular-nums">
                      {activeRide.bookingPin}
                    </div>
                  </div>
                </div>

                <LiveOrderTrackingBar
                  compact
                  serviceId="taxi"
                  steps={TAXI_LIVE_TRACKING_STEPS}
                  stageIndex={stageIdx}
                  bookingStatus={finRec?.bookingStatus}
                  collectedPaymentType={payBadge}
                  paymentClearStatus={clearLabel}
                />

                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-white border border-slate-200 shrink-0">
                      <ResilientImage
                        src={activeRide.taxiImageUrl}
                        alt={activeRide.taxiClassName}
                        className="w-full h-full object-cover"
                        fallbackGradient="from-amber-200 to-yellow-100"
                        fallbackIcon="local_taxi"
                        fallbackLabel="TAXI"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {!isAssignedOrBeyond
                          ? at.findingPartner
                          : resolvedCaptainName}
                      </div>
                      <div className="text-xs text-slate-600 tabular-nums">
                        {!isAssignedOrBeyond
                          ? `${activeRide.taxiClassName} · Waiting for online partner acceptance`
                          : isEnRouteOrAssigned
                            ? `Captain is on the way to your pickup location · ${activeRide.plateNumber}`
                            : `★ ${activeRide.captainRating} · ${activeRide.vehicleModel} · ${activeRide.plateNumber}`}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-slate-900 tabular-nums">
                      {formatTaxiPrice(activeRide.totalAed)}
                    </div>
                    <div className="text-[11px] text-slate-500">{activeRide.paymentMethod}</div>
                  </div>
                </div>

                <div className="space-y-2 pb-2">
                  <div className="max-h-32 overflow-y-auto space-y-1.5 rounded-xl bg-slate-50 p-2.5 border border-slate-200">
                    {chatMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`text-xs px-2.5 py-1.5 rounded-lg max-w-[85%] ${
                          m.sender === 'rider'
                            ? 'ml-auto bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-800'
                        }`}
                      >
                        <div>{m.text}</div>
                        <div className="text-[10px] opacity-65 mt-0.5">{m.time}</div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSendChat();
                      }}
                      placeholder="Message your captain..."
                      className="flex-1 min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => handleSendChat()}
                      className="min-h-[40px] px-4 rounded-lg bg-slate-900 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      Send
                    </button>
                  </div>
                </div>

                {/* Sticky Bottom Action Bar — cleanly separated below Message box */}
                <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] sm:bottom-3 z-20 -mx-4 -mb-4 mt-2 px-4 py-3 bg-white/95 backdrop-blur-md border-t border-amber-200 rounded-b-2xl shadow-[0_-6px_20px_rgba(15,23,42,0.08)] flex flex-wrap items-center gap-2">
                  {activeRide.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => advanceRideStatus(activeRide.id)}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer transition-colors"
                    >
                      {activeRide.status === 'assigned'
                        ? 'Mark Captain Arrived'
                        : activeRide.status === 'arriving'
                          ? 'Start Trip with PIN'
                          : 'Complete & Pay Trip'}
                    </button>
                  )}
                  {activeRide.status === 'completed' && (() => {
                    const savedRating = finRec?.customerRating ?? activeRide.passengerRating;
                    const savedReview = finRec?.customerReview;
                    return (
                      <div className="w-full flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="text-xs font-bold text-emerald-900">
                            {savedRating ? `Your Rating: ★ ${savedRating}/5` : 'Rate Captain:'}
                          </span>
                          {savedReview && (
                            <span className="text-[11px] text-slate-600 truncate max-w-[220px]">
                              &ldquo;{savedReview}&rdquo;
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => rateRide(activeRide.id, star)}
                                className={`min-h-[36px] min-w-[36px] rounded-lg text-sm font-bold cursor-pointer ${
                                  (savedRating ?? 0) >= star
                                    ? 'text-amber-500'
                                    : 'text-slate-300 hover:text-amber-400'
                                }`}
                              >
                                ★
                              </button>
                            ))}
                          </div>
                          {finRec && (
                            <button
                              type="button"
                              onClick={() => openCustomerRatingModal(activeRide.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                            >
                              {savedReview ? 'Edit Review' : 'Write Review'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() =>
                      setInvoiceBill({
                        orderId: activeRide.id,
                        serviceId: 'taxi',
                        customerName: activeRide.riderName || session.customer?.name || 'Taxi Rider',
                        customerPhone: activeRide.riderPhone || session.customer?.mobile,
                        customerAddress: `${activeRide.pickup} → ${activeRide.dropoff}`,
                        partnerName: resolvedCaptainName,
                        vehicleInfo: `${activeRide.taxiClassName} · ${activeRide.vehicleModel} · ${activeRide.plateNumber}`,
                        createdAt: activeRide.createdAt || 'Today',
                        status: activeRide.status.replace('_', ' ').toUpperCase(),
                        countryCode: activeRide.countryCode || selectedCountry.code,
                        paymentMethod: activeRide.paymentMethod,
                        deliveryOtp: activeRide.bookingPin,
                        distanceKm: activeRide.distanceKm,
                        summary: `${activeRide.taxiClassName}: ${activeRide.pickup} → ${activeRide.dropoff}`,
                        totalAmount: activeRide.totalAed,
                        viewerRole: 'customer',
                      })
                    }
                    className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px] text-amber-400">
                      receipt_long
                    </span>
                    <span>Bill / Print Invoice</span>
                  </button>
                  {activeRide.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => cancelRide(activeRide.id)}
                      className="min-h-[44px] px-4 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold cursor-pointer"
                    >
                      Cancel Ride
                    </button>
                  )}
                </div>
              </div>
              );
            })()}

            {/* 5. PROMO, FARE SUMMARY, PAYMENT METHOD (INCLUDING MOBILE PAYMENT) & CONFIRM */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-5 space-y-4">
              {partnerTaxiOffers.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">Special Taxi Packages</span>
                    <span className="text-[11px] font-semibold text-amber-700">
                      {partnerTaxiOffers.length} Available
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {partnerTaxiOffers.map((pkg) => {
                      const disc = Math.min(95, Math.max(0, Number(pkg.discountPct) || 0));
                      const finalPrice =
                        disc > 0 ? Math.round(pkg.price * (1 - disc / 100) * 100) / 100 : pkg.price;
                      return (
                        <div
                          key={pkg.id}
                          className="rounded-xl border border-amber-300 bg-amber-50/50 p-2.5 flex items-center gap-2.5"
                        >
                          {pkg.photos?.[0] && (
                            <img
                              src={pkg.photos[0]}
                              alt={pkg.name}
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-extrabold text-slate-900 truncate">
                                {pkg.name}
                              </span>
                              {disc > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-extrabold shrink-0">
                                  {disc}% OFF
                                </span>
                              )}
                            </div>
                            {(pkg.offerText || pkg.serviceLocation || pkg.serviceTime) && (
                              <p className="text-[10px] text-slate-600 truncate">
                                {[pkg.offerText, pkg.serviceLocation, pkg.serviceTime]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                            {pkg.details && (
                              <p className="text-[10px] text-slate-500 line-clamp-1">{pkg.details}</p>
                            )}
                            <div className="text-xs font-extrabold text-amber-800 mt-0.5 tabular-nums">
                              {formatPrice(finalPrice)}
                              {disc > 0 && (
                                <span className="ml-1.5 text-[10px] text-slate-400 line-through">
                                  {formatPrice(pkg.price)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Promo Code */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Promo code (try TAXI20 or DRIVE15)"
                    className="flex-1 h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 uppercase focus:outline-none focus:border-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="h-10 px-4 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {promoFeedback && (
                  <p className="text-[11px] font-semibold text-amber-700">{promoFeedback}</p>
                )}
              </div>

              {/* Total Fare Summary (Customer sees Total Amount & optional Pickup-Dropoff distance/time only) */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
                {hasValidRoute && (
                  <div className="flex justify-between text-slate-600">
                    <span>Pickup to Drop-off</span>
                    <span className="tabular-nums font-semibold">
                      {distanceKm} km · Est. {durationMins} mins
                    </span>
                  </div>
                )}
                {fareSummary.discountAed > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Promo Discount ({appliedPromo?.code})</span>
                    <span className="tabular-nums">-{formatTaxiPrice(fareSummary.discountAed)}</span>
                  </div>
                )}
                <div
                  className={`${
                    hasValidRoute || fareSummary.discountAed > 0 ? 'border-t border-slate-200 pt-2 ' : ''
                  }flex justify-between text-sm font-extrabold text-slate-900`}
                >
                  <span>Total</span>
                  <span className="tabular-nums">
                    {hasValidRoute
                      ? formatTaxiPrice(fareSummary.totalAed)
                      : 'Enter pickup & drop-off'}
                  </span>
                </div>
              </div>

              {/* Payment Method (Includes Mobile Payment + Admin Controlled) */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 block">Payment Method</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {activePaymentMethods.map((pm) => {
                    const iconName =
                      pm.id === 'Cash'
                        ? 'payments'
                        : pm.id === 'Card'
                          ? 'credit_card'
                          : pm.id === 'Apple Pay'
                            ? 'contactless'
                            : pm.id === 'Wallet'
                              ? 'account_balance_wallet'
                              : 'smartphone';
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                          paymentMethod === pm.id
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]">{iconName}</span>
                        <span>{pm.label}</span>
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'Mobile Pay' && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-900">
                      <span className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px]">smartphone</span>
                        <span>
                          Mobile Payment (
                          {countryPayInfo.mobileAccounts.map((m) => m.name).join(' · ')})
                        </span>
                      </span>
                    </div>
                    <input
                      type="tel"
                      value={mobilePayAccount}
                      onChange={(e) => setMobilePayAccount(e.target.value)}
                      placeholder={
                        countryPayInfo.defaultMobilePlaceholder ||
                        `Mobile wallet number (${selectedCountry.dialCode}...)`
                      }
                      className="w-full h-9 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                )}
              </div>

              <CustomerRangeDebugBanner
                serviceId="taxi"
                countryCode={session.customer?.countryCode || countryCodeUpper}
                address={pickupText.trim()}
                lat={pickupCoords.lat}
                lng={pickupCoords.lng}
                distanceKm={hasValidRoute ? distanceKm : undefined}
                preferredPartnerId={approvedCaptains[0]?.id}
                preferredPartnerName={approvedCaptains[0]?.name}
                specialtyHint={selectedClass.id}
                vehicleType={selectedClass.id === 'bike-taxi' ? 'bike' : 'taxi'}
                theme="light"
              />

              {/* Confirm Book CTA */}
              <button
                type="button"
                disabled={bookingBusy}
                aria-busy={bookingBusy}
                onClick={handleBookTaxi}
                className={`w-full min-h-[48px] rounded-xl ${
                  bookingSuccessFlash
                    ? 'sc-btn-success-flash'
                    : 'sc-yellow-btn bg-amber-400 hover:bg-amber-300 border border-amber-500 text-slate-950'
                } font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60`}
              >
                {bookingBusy ? (
                  <>
                    <span className="inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" />
                    <span>{at.loadingWait}</span>
                  </>
                ) : bookingSuccessFlash ? (
                  <>
                    <span className="material-symbols-outlined text-[20px]">check_circle</span>
                    <span>{at.taxiBookedSuccess}</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[20px]">local_taxi</span>
                    <span>
                      {hasValidRoute
                        ? `Book ${selectedClass.name} · Total ${formatTaxiPrice(fareSummary.totalAed)}`
                        : `Book ${selectedClass.name}`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {bottomTab === 'booking' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Taxi Bookings &amp; Trips</h2>
                <p className="text-xs text-slate-500">
                  Track live rides, check boarding PINs, or manage past bookings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBottomTab('home')}
                className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                Book New Taxi
              </button>
            </div>

            {(() => {
              const uniqueRides = dedupeTaxiRides(rides);
              const resolveTaxiStageIdx = (ride: (typeof uniqueRides)[number]): number => {
                const finRec = finance.orders.find((f) => f.id === ride.id);
                if (ride.status === 'cancelled') return 0;
                if (ride.status === 'completed') return 5;
                if (finRec && typeof finRec.flowStageIndex === 'number' && finRec.flowStageIndex >= 0) {
                  return Math.min(5, Math.max(0, finRec.flowStageIndex));
                }
                if (ride.status === 'on_trip') return 4;
                if (ride.status === 'arriving') return 2;
                if (ride.status === 'assigned') return 1;
                return 0;
              };
              const getTaxiStatusMeta = (ride: (typeof uniqueRides)[number], stageIdx: number) => {
                if (ride.status === 'cancelled') {
                  return {
                    label: 'Cancelled',
                    badgeCls: 'bg-red-100 text-red-700 border-red-300',
                    dotCls: 'bg-red-600',
                  };
                }
                if (ride.status === 'completed' || stageIdx >= 5) {
                  return {
                    label: 'Completed',
                    badgeCls: 'bg-green-800 text-white border-green-900',
                    dotCls: 'bg-green-300',
                  };
                }
                if (ride.status === 'on_trip' || stageIdx === 4) {
                  return {
                    label: 'On Trip',
                    badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
                    dotCls: 'bg-emerald-500 animate-pulse',
                  };
                }
                if (stageIdx === 3) {
                  return {
                    label: 'Picked Up',
                    badgeCls: 'bg-purple-100 text-purple-800 border-purple-300',
                    dotCls: 'bg-purple-500',
                  };
                }
                if (ride.status === 'arriving' || stageIdx === 2) {
                  return {
                    label: 'On Way',
                    badgeCls: 'bg-blue-100 text-blue-800 border-blue-300',
                    dotCls: 'bg-blue-500 animate-pulse',
                  };
                }
                if (ride.status === 'assigned' || stageIdx === 1) {
                  return {
                    label: 'Assigned',
                    badgeCls: 'bg-orange-100 text-orange-800 border-orange-300',
                    dotCls: 'bg-orange-500',
                  };
                }
                return {
                  label: 'Placed',
                  badgeCls: 'bg-slate-100 text-slate-700 border-slate-300',
                  dotCls: 'bg-slate-500',
                };
              };
              const formatShortTripDate = (ride: (typeof uniqueRides)[number]): string => {
                if (ride.createdAtIso) {
                  const d = new Date(ride.createdAtIso);
                  if (!Number.isNaN(d.getTime())) {
                    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
                  }
                }
                return (ride.createdAt || 'Today').split(',')[0].slice(0, 12);
              };

              const filteredRides = uniqueRides.filter((r) => {
                if (bookingFilter === 'active') {
                  return r.status !== 'completed' && r.status !== 'cancelled';
                }
                if (bookingFilter === 'completed') return r.status === 'completed';
                if (bookingFilter === 'cancelled') return r.status === 'cancelled';
                return true;
              });
              const activeList = filteredRides.filter(
                (r) => r.status !== 'completed' && r.status !== 'cancelled'
              );
              const pastList = filteredRides.filter(
                (r) => r.status === 'completed' || r.status === 'cancelled'
              );

              return (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: `All (${uniqueRides.length})` },
                        {
                          id: 'active',
                          label: `Active (${uniqueRides.filter((r) => r.status !== 'completed' && r.status !== 'cancelled').length})`,
                        },
                        {
                          id: 'completed',
                          label: `Completed (${uniqueRides.filter((r) => r.status === 'completed').length})`,
                        },
                        {
                          id: 'cancelled',
                          label: `Cancelled (${uniqueRides.filter((r) => r.status === 'cancelled').length})`,
                        },
                      ] as const
                    ).map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setBookingFilter(pill.id)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          bookingFilter === pill.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  {filteredRides.length === 0 ? (
                    <div className="py-12 text-center space-y-2">
                      <span className="material-symbols-outlined text-[40px] text-slate-300">
                        local_taxi
                      </span>
                      <p className="text-sm font-bold text-slate-700">No taxi bookings found</p>
                      <p className="text-xs text-slate-500">
                        Book your first City Taxi or Bike Taxi ride from Home.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* 1. ACTIVE / RUNNING ORDER(S) — Big Detailed Card on Top */}
                      {activeList.length > 0 && (
                        <div className="space-y-3">
                          {activeList.map((ride) => {
                            const stageIdx = resolveTaxiStageIdx(ride);
                            const statusMeta = getTaxiStatusMeta(ride, stageIdx);
                            const captainLabel =
                              stageIdx >= 1 && ride.captainName && !/finding/i.test(ride.captainName)
                                ? ride.captainName
                                : stageIdx >= 1
                                  ? 'Assigned Captain'
                                  : 'Assigning Captain...';
                            return (
                              <div
                                key={ride.id}
                                className="rounded-2xl border-2 border-amber-300 bg-amber-50/40 p-4 space-y-3 shadow-sm"
                              >
                                {/* Top: #TX-XXXXX + City Taxi + Status Badge */}
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-sm font-black font-mono text-slate-900">
                                      #{ride.id}
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span className="text-xs font-extrabold text-slate-700 truncate">
                                      {ride.taxiClassName || 'City Taxi'}
                                    </span>
                                  </div>
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${statusMeta.badgeCls}`}
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotCls}`} />
                                    <span>{statusMeta.label}</span>
                                  </span>
                                </div>

                                {/* Captain Name + Car Plate + PIN */}
                                <div className="grid grid-cols-3 gap-2 rounded-xl bg-white border border-amber-200 p-2.5 text-xs">
                                  <div className="min-w-0">
                                    <div className="text-[10px] font-bold uppercase text-slate-400">
                                      Captain
                                    </div>
                                    <div className="font-extrabold text-slate-900 truncate">
                                      {captainLabel}
                                    </div>
                                  </div>
                                  <div className="min-w-0 border-x border-slate-100 px-2">
                                    <div className="text-[10px] font-bold uppercase text-slate-400">
                                      Car Plate
                                    </div>
                                    <div className="font-extrabold font-mono text-slate-900 truncate">
                                      {ride.plateNumber || 'TBD'}
                                    </div>
                                  </div>
                                  <div className="min-w-0 text-right">
                                    <div className="text-[10px] font-bold uppercase text-slate-400">
                                      Ride PIN
                                    </div>
                                    <div className="font-black font-mono text-amber-700 tracking-wider">
                                      {ride.bookingPin}
                                    </div>
                                  </div>
                                </div>

                                {/* Full Pickup -> Drop Address */}
                                <div className="space-y-1.5 text-xs bg-white/80 rounded-xl border border-slate-200 p-3">
                                  <div className="flex items-start gap-2">
                                    <span className="w-2 h-2 mt-1.5 rounded-full bg-emerald-500 shrink-0" />
                                    <span className="font-semibold text-slate-800 break-words">
                                      {ride.pickup}
                                    </span>
                                  </div>
                                  <div className="flex items-start gap-2">
                                    <span className="w-2 h-2 mt-1.5 rounded-full bg-red-500 shrink-0" />
                                    <span className="font-semibold text-slate-800 break-words">
                                      {ride.dropoff}
                                    </span>
                                  </div>
                                </div>

                                {/* Step-by-Step Color Tracking Bar */}
                                <LiveOrderTrackingBar
                                  stageIndex={stageIdx}
                                  serviceId="taxi"
                                  bookingStatus={ride.status}
                                  steps={TAXI_LIVE_TRACKING_STEPS}
                                  compact
                                  showPaymentSummary={false}
                                />

                                {/* Fare + Payment */}
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div className="font-black text-slate-900 text-sm tabular-nums">
                                    Fare: {formatTaxiPrice(ride.totalAed)}
                                  </div>
                                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-bold text-slate-700">
                                    Payment: {ride.paymentMethod || 'Cash'}
                                  </span>
                                </div>

                                {/* Buttons: Track, Chat, Cancel ONLY */}
                                <div className="grid grid-cols-3 gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveRideId(ride.id);
                                      setBottomTab('home');
                                    }}
                                    className="min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
                                  >
                                    Track
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveRideId(ride.id);
                                      setBottomTab('chat');
                                    }}
                                    className="min-h-[40px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                                  >
                                    Chat
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => cancelRide(ride.id)}
                                    className="min-h-[40px] rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-extrabold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* 2. OLD / COMPLETED / CANCELLED ORDERS — Single Row WhatsApp-Style List */}
                      {pastList.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 px-1">
                            Past Trips ({pastList.length})
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
                            {pastList.map((ride) => {
                              const stageIdx = resolveTaxiStageIdx(ride);
                              const statusMeta = getTaxiStatusMeta(ride, stageIdx);
                              return (
                                <button
                                  key={ride.id}
                                  type="button"
                                  onClick={() => setSelectedTripDetailId(ride.id)}
                                  className="w-full px-3 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer"
                                >
                                  {/* Left: #TX-XXXXX + Date */}
                                  <div className="shrink-0 w-[86px] sm:w-[104px]">
                                    <div className="text-[11px] font-black font-mono text-slate-900 truncate">
                                      #{ride.id}
                                    </div>
                                    <div className="text-[10px] font-medium text-slate-500 truncate">
                                      {formatShortTripDate(ride)}
                                    </div>
                                  </div>

                                  {/* Middle: Pickup -> Drop (1 line short) */}
                                  <div className="flex-1 min-w-0 text-xs font-semibold text-slate-700 truncate">
                                    {ride.pickup} → {ride.dropoff}
                                  </div>

                                  {/* Right: Amount + Status Badge */}
                                  <div className="shrink-0 flex flex-col items-end gap-0.5">
                                    <span className="text-xs font-black text-slate-900 tabular-nums">
                                      {formatTaxiPrice(ride.totalAed)}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full border text-[9px] font-extrabold leading-none ${statusMeta.badgeCls}`}
                                    >
                                      {statusMeta.label}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {bottomTab === 'chat' && (() => {
          const viewerId = (
            session.customer?.id ||
            session.customer?.mobile ||
            session.customer?.email ||
            'rider'
          )
            .trim()
            .replace(/[^a-zA-Z0-9_-]/g, '');
          const riderName = session.customer?.name || 'Smart Choice Rider';
          const uniqueChatRides = dedupeTaxiRides(rides);
          const taxiRooms =
            uniqueChatRides.length > 0
              ? uniqueChatRides.map((r) => ({
                  orderId: r.id,
                  serviceId: 'taxi',
                  customerName: r.riderName || riderName,
                  customerPhone: r.riderPhone || session.customer?.mobile || '',
                  customerPhoto: session.customer?.photoUrl || undefined,
                  partnerName: r.captainName || undefined,
                  orderSummary: `${r.pickup} → ${r.dropoff}`,
                  orderStatus: r.status,
                  countryCode: r.countryCode || selectedCountry.code,
                  createdAtIso: r.createdAtIso,
                }))
              : [
                  {
                    orderId: `TAXI-CHAT-${viewerId || 'guest'}`,
                    serviceId: 'taxi',
                    customerName: riderName,
                    customerPhone: session.customer?.mobile || '',
                    customerPhoto: session.customer?.photoUrl || undefined,
                    orderSummary: 'Taxi Captain & Customer Live Chat',
                    orderStatus: 'Active',
                    countryCode: selectedCountry.code,
                  },
                ];
          return (
            <div className="w-full">
              <OrderGroupChatView
                viewerRole="customer"
                viewerId={viewerId}
                viewerName={riderName}
                theme="light"
                serviceFilter="taxi"
                customerNameFilter={riderName}
                initialOrderId={activeRide?.id || undefined}
                fallbackRooms={taxiRooms}
                hasBottomNav={true}
                onToast={(msg) => setStatusNotice(msg)}
                emptyTitle="No Taxi Chats Yet"
                emptySubtitle="Book a ride to chat directly with your taxi captain."
              />
            </div>
          );
        })()}

        {bottomTab === 'profile' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-2xl bg-slate-900 text-amber-400 font-black text-lg flex items-center justify-center shrink-0">
                    {(session.customer?.name || 'SC').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-slate-900 truncate">
                      {session.customer?.name || 'Smart Choice Rider'}
                    </h2>
                    <p className="text-xs text-slate-500 truncate">
                      {session.customer?.mobile || 'Verified Passenger Account'}
                    </p>
                    <span className="inline-flex items-center gap-1.5 mt-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700">
                      <span>{selectedCountry.flag}</span>
                      <span>{selectedCountry.name}</span>
                      <span className="text-amber-700">({selectedCountry.currency})</span>
                    </span>
                  </div>
                </div>

                {(() => {
                  const uniqueProfileRides = dedupeTaxiRides(rides);
                  const activeCount = uniqueProfileRides.filter(
                    (r) => r.status !== 'completed' && r.status !== 'cancelled'
                  ).length;
                  const completedCount = uniqueProfileRides.filter(
                    (r) => r.status === 'completed'
                  ).length;
                  const cancelledCount = uniqueProfileRides.filter(
                    (r) => r.status === 'cancelled'
                  ).length;
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-center">
                        <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                          {uniqueProfileRides.length}
                        </div>
                        <div className="text-[11px] text-slate-500 font-semibold">Total Rides</div>
                      </div>
                      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-center">
                        <div className="text-lg font-extrabold text-amber-800 tabular-nums">
                          {activeCount}
                        </div>
                        <div className="text-[11px] text-amber-700 font-semibold">Active</div>
                      </div>
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-center">
                        <div className="text-lg font-extrabold text-emerald-800 tabular-nums">
                          {completedCount}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-semibold">Completed</div>
                      </div>
                      <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-center">
                        <div className="text-lg font-extrabold text-red-700 tabular-nums">
                          {cancelledCount}
                        </div>
                        <div className="text-[11px] text-red-600 font-semibold">Cancelled</div>
                      </div>
                    </div>
                  );
                })()}

                <div className="rounded-xl bg-slate-900 text-white p-4 flex items-center justify-between gap-3">
                  {balanceVisibility.showCustomerBalance ? (
                    <div className="text-lg sm:text-xl font-black tabular-nums">
                      Your Balance: {formatPrice(walletBalance)}
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-slate-300">Wallet</div>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsWalletOpen(true)}
                    className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0"
                  >
                    Top Up / Wallet
                  </button>
                </div>

                {session.activeRole === 'customer' && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('sc-open-logout-confirm'))}
                    className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[18px]">logout</span>
                    <span>Logout</span>
                  </button>
                )}
              </div>

              {/* Referral Code & Referral Withdraw Card */}
              <div className="bg-white rounded-2xl border border-indigo-200 shadow-sm p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-indigo-600">
                        redeem
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-950">
                        Referral Code &amp; Rewards
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Invite friends and earn {formatPrice(customerAmount)} per referral.
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-bold uppercase text-indigo-600">
                      Referral Bonus
                    </div>
                    <div className="text-base font-black text-slate-950 tabular-nums">
                      {formatPrice(referralProfile.availableBonusAed)}
                    </div>
                  </div>
                </div>

                {/* User's Shareable Referral Code Box */}
                <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase text-indigo-700">
                      Your Referral Code
                    </div>
                    <div className="text-base font-black font-mono tracking-wider text-indigo-950 truncate">
                      {referralProfile.referralCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(referralProfile.referralCode).catch(() => {});
                        setReferralNotice(`Referral code ${referralProfile.referralCode} copied!`);
                        recordReferralActivityEvent({
                          action: 'SEND',
                          senderId: session.customer?.id || referralProfile.userKey,
                          senderRole: 'customer',
                          senderName: session.customer?.name || referralProfile.userName,
                          senderPhone: session.customer?.mobile || referralProfile.userPhone,
                          senderEmail: session.customer?.email,
                          senderCountryCode: session.customer?.countryCode,
                          senderReferralCode: referralProfile.referralCode,
                          channel: 'Taxi Code Copy',
                        });
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-white border border-indigo-300 hover:bg-indigo-100 text-indigo-900 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">content_copy</span>
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const msg = `Book Smart Choice TAXI SERVICE using my Referral Code ${referralProfile.referralCode} for a ${formatPrice(customerWelcomeAmount)} welcome bonus!`;
                        if (navigator.share) {
                          void navigator.share({ title: 'Smart Choice Taxi Referral', text: msg }).catch(() => {});
                        } else {
                          void navigator.clipboard?.writeText(msg).catch(() => {});
                        }
                        setReferralNotice('Referral invite text ready to share!');
                        recordReferralActivityEvent({
                          action: 'SEND',
                          senderId: session.customer?.id || referralProfile.userKey,
                          senderRole: 'customer',
                          senderName: session.customer?.name || referralProfile.userName,
                          senderPhone: session.customer?.mobile || referralProfile.userPhone,
                          senderEmail: session.customer?.email,
                          senderCountryCode: session.customer?.countryCode,
                          senderReferralCode: referralProfile.referralCode,
                          channel: 'Taxi Code Share',
                        });
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">share</span>
                      <span>Share</span>
                    </button>
                  </div>
                </div>

                {/* Referral Stats + Withdraw Button */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                    <div className="text-sm font-black text-slate-900 tabular-nums">
                      {referralProfile.invitedCount}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500">Invited</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                    <div className="text-sm font-black text-emerald-700 tabular-nums">
                      {formatPrice(referralProfile.totalEarnedAed)}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500">Total Earned</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                    <div className="text-sm font-black text-slate-700 tabular-nums">
                      {formatPrice(referralProfile.withdrawnAed)}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500">Withdrawn</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setWithdrawOpen((v) => !v);
                    setReferralNotice(null);
                    if (!withdrawAmountInput && referralProfile.availableBonusAed > 0) {
                      setWithdrawAmountInput(String(referralProfile.availableBonusAed));
                    }
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    account_balance_wallet
                  </span>
                  <span>
                    Referral Withdraw · {formatPrice(referralProfile.availableBonusAed)}
                  </span>
                </button>

                {withdrawOpen && (
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-emerald-950">
                        Withdraw Referral Bonus
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setWithdrawAmountInput(String(referralProfile.availableBonusAed))
                        }
                        className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                      >
                        Use Max ({formatPrice(referralProfile.availableBonusAed)})
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          Amount (Min {formatPrice(referralConfig.minWithdrawAed)})
                        </label>
                        <input
                          type="number"
                          min={referralConfig.minWithdrawAed}
                          max={referralProfile.availableBonusAed}
                          step="1"
                          value={withdrawAmountInput}
                          onChange={(e) => setWithdrawAmountInput(e.target.value)}
                          placeholder="Enter amount"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          Withdraw To
                        </label>
                        <select
                          value={withdrawMethod}
                          onChange={(e) =>
                            setWithdrawMethod(e.target.value as TaxiReferralWithdrawMethod)
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900"
                        >
                          <option value="Smart Choice Wallet">Smart Choice Wallet</option>
                          <option value="Bank Transfer">Bank Transfer</option>
                          <option value="Mobile Account">Mobile Account</option>
                        </select>
                      </div>
                    </div>

                    {withdrawMethod !== 'Smart Choice Wallet' && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          {withdrawMethod === 'Bank Transfer'
                            ? 'Bank Name & Account / IBAN Number'
                            : 'Mobile Account / JazzCash / Easypaisa Number'}
                        </label>
                        <input
                          type="text"
                          value={withdrawAccountInput}
                          onChange={(e) => setWithdrawAccountInput(e.target.value)}
                          placeholder={
                            withdrawMethod === 'Bank Transfer'
                              ? 'e.g. Meezan Bank / IBAN PK...'
                              : 'e.g. +92 300 1234567'
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900"
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const res = requestTaxiReferralWithdrawal({
                            userKey: referralProfile.userKey,
                            amountAed: Number(withdrawAmountInput),
                            method: withdrawMethod,
                            accountDetail: withdrawAccountInput,
                            userEmail: session.customer?.email || '',
                            userIdNumber: session.customer?.idNumber || '',
                          });
                          setReferralNotice(res.message);
                          if (res.ok) {
                            setWithdrawOpen(false);
                            setWithdrawAmountInput('');
                            setStatusNotice(res.message);
                          }
                        }}
                        className="flex-1 min-h-[40px] rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
                      >
                        Submit Referral Withdraw
                      </button>
                      <button
                        type="button"
                        onClick={() => setWithdrawOpen(false)}
                        className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Apply a Friend's Referral Code */}
                <div className="pt-1 border-t border-slate-100 space-y-2">
                  {referralProfile.referredByCode ? (
                    <div className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px]">verified</span>
                      <span>
                        Applied Friend Referral Code: {referralProfile.referredByCode}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Have a Friend&apos;s Referral Code?
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={friendReferralInput}
                          onChange={(e) => setFriendReferralInput(e.target.value.toUpperCase())}
                          placeholder="Enter code (e.g. TX-BI4412)"
                          className="flex-1 min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-mono uppercase text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cleanCode = friendReferralInput.trim().toUpperCase();
                            const res = applyTaxiFriendReferralCode({
                              userKey: referralProfile.userKey,
                              friendCode: cleanCode,
                            });
                            setReferralNotice(res.message);
                            if (res.ok) {
                              recordReferralActivityEvent({
                                action: 'JOIN',
                                senderReferralCode: cleanCode,
                                joinerId: session.customer?.id || referralProfile.userKey,
                                joinerRole: 'customer',
                                joinerName: session.customer?.name || referralProfile.userName,
                                joinerPhone: session.customer?.mobile || referralProfile.userPhone,
                                joinerEmail: session.customer?.email,
                                joinerCountryCode: session.customer?.countryCode,
                                joinerRewardAmount: customerWelcomeAmount,
                                channel: 'Taxi Referral Apply',
                              });
                              setFriendReferralInput('');
                              setStatusNotice(res.message);
                            }
                          }}
                          className="min-h-[38px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                        >
                          Apply
                        </button>
                      </div>
                    </div>
                  )}

                  {referralNotice && (
                    <p className="text-xs font-bold text-indigo-700">{referralNotice}</p>
                  )}
                </div>

                {/* Withdrawal Requests History */}
                {myReferralWithdrawals.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-extrabold uppercase text-slate-500">
                      Referral Withdraw Requests ({myReferralWithdrawals.length})
                    </div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {myReferralWithdrawals.map((wd) => (
                        <div
                          key={wd.id}
                          className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">
                              #{wd.id} · {wd.method}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {wd.accountDetail}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-extrabold text-slate-950 tabular-nums">
                              {formatPrice(wd.amountAed)}
                            </div>
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                wd.status === 'Paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : wd.status === 'Approved'
                                    ? 'bg-blue-100 text-blue-800'
                                    : wd.status === 'Rejected'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {wd.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <ReferralQrScannerPanel
                  compact
                  accountId={session.customer?.id || referralProfile.userKey}
                  accountRole="customer"
                  accountName={session.customer?.name || 'Smart Choice Rider'}
                  referralCode={referralProfile.referralCode}
                  rewardAmountLabel={formatPrice(customerAmount)}
                  onScannedResult={(parsed) => {
                    const res = applyTaxiFriendReferralCode({
                      userKey: referralProfile.userKey,
                      friendCode: parsed.code,
                    });
                    if (res.ok) {
                      recordReferralActivityEvent({
                        action: 'JOIN',
                        senderId: parsed.uid,
                        senderRole:
                          parsed.role === 'partner'
                            ? 'partner'
                            : parsed.role === 'customer'
                              ? 'customer'
                              : undefined,
                        senderReferralCode: parsed.code,
                        joinerId: session.customer?.id || referralProfile.userKey,
                        joinerRole: 'customer',
                        joinerName: session.customer?.name || referralProfile.userName,
                        joinerPhone: session.customer?.mobile || referralProfile.userPhone,
                        joinerEmail: session.customer?.email,
                        joinerCountryCode: session.customer?.countryCode,
                        joinerRewardAmount: customerWelcomeAmount,
                        channel: 'Taxi QR Scan Apply',
                      });
                    }
                    setReferralNotice(res.message);
                    setStatusNotice(res.message);
                  }}
                  onNotify={(msg) => setStatusNotice(msg)}
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900">Preferred Taxi Class</h3>
                <div className="grid grid-cols-2 gap-2">
                  {fleetClasses.map((cls) => {
                    const clsBaseTotal =
                      Math.round(cls.baseFareAed * (1 + taxiVatPct / 100) * 100) / 100;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => {
                          setSelectedClassId(cls.id);
                          setStatusNotice(`Default taxi preference set to ${cls.name}.`);
                        }}
                        className={`p-2.5 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                          selectedClassId === cls.id
                            ? 'bg-amber-50 border-amber-400 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <div className="truncate">{cls.name}</div>
                        <div className="text-[10px] font-medium text-slate-500 mt-0.5 tabular-nums">
                          {hasValidRoute
                            ? `Total ${formatTaxiPrice(clsBaseTotal)} · ${cls.etaMins} mins`
                            : `${cls.seats} ${cls.seats === 1 ? 'rider' : 'seats'} · ${cls.bags} bag${cls.bags === 1 ? '' : 's'}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900">Help Center &amp; Dispatch</h3>
                <CompanyWhatsAppBadge variant="light" audience="Help Center" />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Fixed 4-Button Bottom Navigation inside TAXI SERVICE */}
      <nav
        aria-label="Taxi Service Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] pb-safe"
      >
        <div className="max-w-4xl mx-auto px-2 sm:px-4 h-16 grid grid-cols-4 items-center">
          {(
            [
              { id: 'home', label: 'Home', icon: 'home' },
              { id: 'booking', label: 'Booking', icon: 'local_taxi' },
              { id: 'chat', label: 'Chat', icon: 'chat' },
              { id: 'profile', label: 'Profile', icon: 'person' },
            ] as const
          ).map((item) => {
            const isActive = bottomTab === item.id;
            const badgeCount =
              item.id === 'booking'
                ? dedupeTaxiRides(rides).length
                : item.id === 'chat'
                  ? taxiUnreadChatCount
                  : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setBottomTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative h-full min-w-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer select-none ${
                  isActive
                    ? 'text-amber-600 font-extrabold'
                    : 'text-slate-500 hover:text-slate-900 font-semibold'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-0.5 rounded-b-full bg-amber-500" />
                )}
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
                  {badgeCount > 0 && (
                    <span
                      className={`absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black flex items-center justify-center leading-none tabular-nums ${
                        item.id === 'chat'
                          ? 'bg-red-600 text-white shadow'
                          : 'bg-amber-500 text-slate-950'
                      }`}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Hidden Inputs for Gallery & Camera Fallback */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.currentTarget.value = '';
          void handleTaxiImageSelected(f, 'Gallery');
        }}
      />
      <input
        ref={cameraFileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.currentTarget.value = '';
          setCameraModalOpen(false);
          stopCameraStream();
          void handleTaxiImageSelected(f, 'Camera');
        }}
      />

      {cameraModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm p-4 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Taxi Camera Capture"
        >
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-white/15 overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between text-white">
              <div className="flex items-center gap-2 text-sm font-bold">
                <span className="material-symbols-outlined text-amber-400 text-[18px]">
                  photo_camera
                </span>
                <span>Taxi Pickup Camera</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraModalOpen(false);
                }}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="bg-black aspect-[4/3] relative flex items-center justify-center">
              <video
                ref={cameraVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {cameraError && (
                <div className="absolute inset-x-3 bottom-3 bg-black/80 text-white text-xs p-2 rounded-lg text-center">
                  {cameraError}
                </div>
              )}
            </div>
            <div className="p-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => cameraFileInputRef.current?.click()}
                className="min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
              >
                Upload Photo
              </button>
              <button
                type="button"
                onClick={captureTaxiCameraPhoto}
                className="flex-1 min-h-[42px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                Capture &amp; Send
              </button>
            </div>
          </div>
        </div>
      )}

      {previewImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 p-4 flex items-center justify-center"
          onClick={() => setPreviewImageUrl(null)}
        >
          <img
            src={previewImageUrl}
            alt="Shared photo preview"
            className="max-h-[85vh] max-w-full rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}

      <MicPermissionModal
        isOpen={micModalOpen}
        onClose={() => setMicModalOpen(false)}
        errorText={micErrorText}
        retrying={micRequesting}
        onRetry={() => void startVoiceRecording()}
      />

      <ServiceWalletProfileModal
        isOpen={isWalletOpen}
        onClose={() => setIsWalletOpen(false)}
        serviceId="taxi"
        serviceTitle="TAXI SERVICE"
        session={session}
        defaultAmount={fareSummary.totalAed}
        defaultPaymentMethod={paymentMethod}
        onNotify={(msg) => setStatusNotice(msg)}
      />

      <PartnerPaymentCollectionModal
        isOpen={Boolean(paymentModalRide)}
        order={paymentModalRide}
        onClose={() => setPaymentModalRide(null)}
        onConfirm={(paymentType) => {
          if (!paymentModalRide) return;
          advanceRideStatus(paymentModalRide.id, paymentType);
          setStatusNotice(`Taxi #${paymentModalRide.id} completed (${paymentType} Payment synced live ✓)`);
          setPaymentModalRide(null);
        }}
      />

      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
        onNotify={(msg) => setStatusNotice(msg)}
      />

      {selectedTripDetailId && (() => {
        const ride = rides.find((r) => r.id === selectedTripDetailId);
        if (!ride) return null;
        const finRec = finance.orders.find((f) => f.id === ride.id);
        const stageIdx =
          ride.status === 'cancelled'
            ? 0
            : ride.status === 'completed'
              ? 5
              : finRec && typeof finRec.flowStageIndex === 'number' && finRec.flowStageIndex >= 0
                ? Math.min(5, Math.max(0, finRec.flowStageIndex))
                : ride.status === 'on_trip'
                  ? 4
                  : ride.status === 'arriving'
                    ? 2
                    : ride.status === 'assigned'
                      ? 1
                      : 0;
        const badgeCls =
          ride.status === 'cancelled'
            ? 'bg-red-100 text-red-700 border-red-300'
            : ride.status === 'completed'
              ? 'bg-green-800 text-white border-green-900'
              : ride.status === 'on_trip' || stageIdx === 4
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                : stageIdx === 3
                  ? 'bg-purple-100 text-purple-800 border-purple-300'
                  : ride.status === 'arriving' || stageIdx === 2
                    ? 'bg-blue-100 text-blue-800 border-blue-300'
                    : ride.status === 'assigned' || stageIdx === 1
                      ? 'bg-orange-100 text-orange-800 border-orange-300'
                      : 'bg-slate-100 text-slate-700 border-slate-300';
        const statusLabel =
          ride.status === 'cancelled'
            ? 'Cancelled'
            : ride.status === 'completed'
              ? 'Completed'
              : ride.status === 'on_trip' || stageIdx === 4
                ? 'On Trip'
                : stageIdx === 3
                  ? 'Picked Up'
                  : ride.status === 'arriving' || stageIdx === 2
                    ? 'On Way'
                    : ride.status === 'assigned' || stageIdx === 1
                      ? 'Assigned'
                      : 'Placed';
        return (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelectedTripDetailId(null)}
          >
            <div
              className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl max-h-[88dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-black font-mono text-slate-900">#{ride.id}</div>
                  <div className="text-xs text-slate-500">
                    {ride.taxiClassName || 'City Taxi'} · {ride.createdAt || 'Today'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${badgeCls}`}>
                    {statusLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedTripDetailId(null)}
                    aria-label="Close trip details"
                    className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Captain</div>
                  <div className="font-extrabold text-slate-900 truncate">
                    {ride.captainName || 'Taxi Captain'}
                  </div>
                </div>
                <div className="min-w-0 border-x border-slate-200 px-2">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Car Plate</div>
                  <div className="font-extrabold font-mono text-slate-900 truncate">
                    {ride.plateNumber || 'TBD'}
                  </div>
                </div>
                <div className="min-w-0 text-right">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Ride PIN</div>
                  <div className="font-black font-mono text-amber-700">{ride.bookingPin}</div>
                </div>
              </div>

              <div className="space-y-2 text-xs bg-slate-50 rounded-xl border border-slate-200 p-3">
                <div className="flex items-start gap-2">
                  <span className="w-2 h-2 mt-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="font-semibold text-slate-800">{ride.pickup}</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-2 h-2 mt-1.5 rounded-full bg-red-500 shrink-0" />
                  <span className="font-semibold text-slate-800">{ride.dropoff}</span>
                </div>
              </div>

              <LiveOrderTrackingBar
                stageIndex={stageIdx}
                serviceId="taxi"
                bookingStatus={ride.status}
                steps={TAXI_LIVE_TRACKING_STEPS}
                compact
                showPaymentSummary={false}
              />

              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                <span className="font-semibold text-slate-600">
                  {ride.distanceKm} km · {ride.paymentMethod || 'Cash'}
                </span>
                <span className="text-base font-black text-slate-900 tabular-nums">
                  {formatTaxiPrice(ride.totalAed)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTripDetailId(null);
                    setInvoiceBill({
                      orderId: ride.id,
                      serviceId: 'taxi',
                      customerName: ride.riderName || session.customer?.name || 'Taxi Rider',
                      customerPhone: ride.riderPhone || session.customer?.mobile,
                      customerAddress: `${ride.pickup} → ${ride.dropoff}`,
                      partnerName: ride.captainName || 'Taxi Captain',
                      vehicleInfo: `${ride.taxiClassName} · ${ride.vehicleModel} · ${ride.plateNumber}`,
                      createdAt: ride.createdAt || 'Today',
                      status: statusLabel.toUpperCase(),
                      countryCode: ride.countryCode || selectedCountry.code,
                      paymentMethod: ride.paymentMethod,
                      deliveryOtp: ride.bookingPin,
                      distanceKm: ride.distanceKm,
                      summary: `${ride.taxiClassName}: ${ride.pickup} → ${ride.dropoff}`,
                      totalAmount: ride.totalAed,
                      viewerRole: 'customer',
                    });
                  }}
                  className="flex-1 min-h-[42px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                  <span>View Bill / Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTripDetailId(null)}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
