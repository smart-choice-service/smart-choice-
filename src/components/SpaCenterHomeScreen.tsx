import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SubAppMenuButton } from './SubAppMenuButton';
import { generateServiceBillPdf, type ServiceBillData } from '../utils/pdfGenerator';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations } from '../utils/appTranslations';
import { CountryItem } from '../data/countriesData';
import { clampBannerDisplaySeconds, ServiceItem } from '../data/servicesData';
import {
  SPA_AROMA_OILS,
  SPA_BRANCHES,
  SPA_CATEGORIES,
  SPA_CUSTOMER_DEFAULT_PHOTO,
  SPA_IMAGES,
  SPA_SPECIALISTS,
  SPA_TIME_SLOTS,
  SPA_TREATMENTS,
  SpaBookingRecord,
  SpaBookingStatus,
  SpaBranch,
  SpaTreatment,
  SpaVisitMode,
  SpaWingFilter,
} from '../data/spaData';
import { AuthSession, getAuthSession, getPartnerAccounts } from '../utils/authStorage';
import {
  getApprovedProvidersForService,
  useBalanceVisibilityControl,
  useGlobalAccountVisibility,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import { useServiceAppBanner } from '../utils/adminServicesStore';
import {
  createSevenDayWindow,
  getNewBusinessPromoStatus,
  sortWithSevenDayTop,
} from '../utils/newBusinessPromo';
import {
  getSpaStaffForPartner,
  isPartnerOnline,
  usePartnerPortal,
} from '../utils/partnerPortalStore';
import {
  playIphoneBellSound,
  triggerPartnerPushNotification,
} from '../utils/notificationSound';
import {
  hydratePartnerRegistrationsFromServer,
  hydrateServiceOrdersFromServer,
  resolveAssignedPartner,
  subscribeIncomingServiceOrders,
  useLiveFirestorePartners,
} from '../utils/realtimeOrderSync';
import { auth } from '../firebase';
import {
  acceptFinanceOrder,
  advanceFinanceOrderFlow,
  BOOKINGS_SYNCED_EVENT,
  cancelFinanceOrder,
  type CollectedPaymentType,
  completeFinanceOrderWithPayment,
  ensureCountryPartnerAvailabilityWithServer,
  getCountryPaymentLabels,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  getServiceFinanceState,
  isCashPaymentMethod,
  openCustomerRatingModal,
  recordServiceOrderToFinanceLedger,
  type ServiceFinanceOrderRecord,
  setOrderLiveTrackingStage,
  SPA_LIVE_TRACKING_STEPS,
  startSpaTimedService,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import { CustomerBonusReferralCard } from './CustomerBonusReferralCard';
import {
  extractCityFromText,
  isSameCountry,
  normalizeCountryIso,
} from '../utils/countryMatching';
import {
  creditSuperAppWalletAllowed,
  getSuperAppWalletState,
  processSuperAppCustomerPayment,
  reconcileSuperAppCustomerWallet,
  SUPERAPP_WALLET_UPDATED_EVENT,
  type SuperAppWalletTx,
} from '../utils/customerWalletLedger';
import { CompanyPaymentBanner } from './CompanyPaymentBanner';
import {
  type BookingStatusFilter,
  BookingStatusFilterBar,
} from './CustomerBookingsStatusSection';
import { CustomerPaymentProofBox } from './CustomerPaymentProofBox';
import { CustomerRangeDebugBanner } from './CustomerRangeDebugBanner';
import { LiveOrderTrackingBar } from './LiveOrderTrackingBar';
import { PartnerAccountShell } from './PartnerAccountShell';
import {
  PartnerPaymentCollectionModal,
  type PaymentCollectionModalOrder,
} from './PartnerPaymentCollectionModal';
import { ResilientImage } from './ResilientImage';
import { WalletAddFundsModal, WalletTopUpHistoryList } from './WalletAddFundsModal';
import { useOrderChatUnreadCounts } from '../utils/orderGroupChatStore';
import { OrderGroupChatView } from './OrderGroupChatView';
import {
  LocationPinCard,
  resolveEntityCoords,
  useGoogleMapsClientConfig,
} from './GoogleMapsWidgets';

interface SpaCenterHomeScreenProps {
  service: ServiceItem;
  session: AuthSession;
  onBack: () => void;
  onCountryChange: (country: CountryItem) => void;
  onOrderConfirmed: (message: string) => void;
}

const SPA_BOOKINGS_KEY = 'sc_spa_bookings_v1';
const SPA_CUSTOM_TREATMENTS_KEY = 'sc_spa_custom_treatments_v1';
const HOME_VISIT_KIT_FEE = 25.0;

type SpaBottomTab = 'home' | 'service' | 'chat' | 'order' | 'wallet';
type SpaWalletTx = SuperAppWalletTx;

function resolveSpaServicePhoto(rawUrl: string | undefined, category?: string): string {
  const clean = (rawUrl || '').trim();
  const lower = clean.toLowerCase();
  const isLegacySpaAsset =
    !clean ||
    lower.includes('svc_spa') ||
    lower.includes('ad_spa') ||
    lower.includes('spa_3d_logo') ||
    lower.includes('spa_hero_lounge_1795429769361') ||
    lower.includes('spa_massage_therapy_1795429771876') ||
    lower.includes('spa_facial_skincare_1795429770135') ||
    lower.includes('spa_salon_grooming_1795429770136');

  if (!isLegacySpaAsset) return clean;
  if (category === 'Facial & Skincare') return SPA_IMAGES.facial;
  if (category === 'Hair & Beard Grooming') return SPA_IMAGES.salon;
  if (category === 'At-Home Salon Visits') return SPA_IMAGES.heroLounge;
  return SPA_IMAGES.massage;
}

const SPA_CATEGORY_PHOTOS: Record<string, string> = {
  'Massage & Relaxation': SPA_IMAGES.massage,
  'Hair & Beard Grooming': SPA_IMAGES.salon,
  'Facial & Skincare': SPA_IMAGES.facial,
  'At-Home Salon Visits': SPA_IMAGES.heroLounge,
};

function formatLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getUpcomingDays(): Array<{ id: string; label: string; sub: string }> {
  const days: Array<{ id: string; label: string; sub: string }> = [];
  const now = new Date();
  for (let i = 0; i < 14; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const label =
      i === 0
        ? 'Today'
        : i === 1
          ? 'Tomorrow'
          : d.toLocaleDateString('en-US', { weekday: 'short' });
    const sub = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    days.push({ id: formatLocalDateKey(d), label, sub });
  }
  return days;
}

function formatDayKeyToDisplay(dateKey: string): { id: string; label: string; sub: string } {
  const parts = dateKey.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return { id: dateKey, label: 'Selected', sub: dateKey };
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  const todayKey = formatLocalDateKey(today);
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const tomorrowKey = formatLocalDateKey(tomorrow);
  const label =
    dateKey === todayKey
      ? 'Today'
      : dateKey === tomorrowKey
        ? 'Tomorrow'
        : d.toLocaleDateString('en-US', { weekday: 'short' });
  const sub = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return { id: dateKey, label, sub };
}

const BOOKING_STEPS: Array<{ key: SpaBookingStatus; label: string }> = [
  { key: 'pending', label: 'Order Placed' },
  { key: 'confirmed', label: 'Partner Assigned' },
  { key: 'en-route', label: 'On The Way' },
  { key: 'arrived', label: 'Arrived' },
  { key: 'in-session', label: 'Service Started' },
  { key: 'completed', label: 'Completed' },
];

function getSpaStatusStageRank(status: SpaBookingStatus): number {
  switch (status) {
    case 'completed':
      return 5;
    case 'in-session':
      return 4;
    case 'arrived':
      return 3;
    case 'en-route':
      return 2;
    case 'confirmed':
    case 'specialist-assigned':
      return 1;
    default:
      return 0;
  }
}

function normalizeSpaPaymentMethod(raw?: string): SpaBookingRecord['paymentMethod'] {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('wallet')) return 'Wallet';
  if (lower.includes('global')) return 'Global Bank';
  if (lower.includes('bank')) return 'Company Bank';
  if (lower.includes('mobile')) return 'Mobile Pay';
  if (lower === 'cod' || lower.includes('cash')) return 'Cash';
  return 'Card';
}

function parseSpaDurationMinutes(duration?: string): number {
  const m = String(duration || '').match(/\d+/);
  return m ? Math.max(15, Number(m[0])) : 60;
}

function formatSpaTimerHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

function cleanSpaServiceTitle(rawName: string): string {
  return rawName
    .replace(/\s*[-–—·•]?\s*(tap to press|press here|press)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function SpaCenterHomeScreen({
  service,
  session,
  onBack,
  onOrderConfirmed,
}: SpaCenterHomeScreenProps) {
  const {
    selectedCountry,
    selectedCurrency,
    selectedFlag,
    formatPrice,
  } = useGlobalCurrency();
  const { t: at } = useAppTranslations();

  const partnerSession =
    session.activeRole === 'partner' ? session.partnersByService[service.id] : undefined;
  const isPartner = Boolean(partnerSession);

  const finance = useServiceFinance();
  const spaRule = finance.rules.spa;
  const countryPay = getCountryPaymentLabels(selectedCountry.code);
  const [bottomTab, setBottomTab] = useState<SpaBottomTab>('home');
  const spaChatViewerId = (
    session.customer?.id ||
    session.customer?.mobile ||
    session.customer?.email ||
    'customer'
  )
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const { totalUnread: spaUnreadChatCount } = useOrderChatUnreadCounts(
    'customer',
    spaChatViewerId,
    'spa'
  );
  const spaTabHistRef = useRef<SpaBottomTab[]>([]);
  const spaLastTabRef = useRef<SpaBottomTab>('home');
  const spaSkipHistRef = useRef(false);
  useEffect(() => {
    if (spaLastTabRef.current !== bottomTab) {
      if (!spaSkipHistRef.current) {
        const prev = spaLastTabRef.current;
        if (spaTabHistRef.current[spaTabHistRef.current.length - 1] !== prev) {
          spaTabHistRef.current = [...spaTabHistRef.current.slice(-19), prev];
        }
      }
      spaSkipHistRef.current = false;
      spaLastTabRef.current = bottomTab;
    }
  }, [bottomTab]);
  const homeMode = 'overview' as const;
  const [visitMode, setVisitMode] = useState<SpaVisitMode>('at-home');
  const [wingFilter, setWingFilter] = useState<SpaWingFilter>('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [customTreatments, setCustomTreatments] = useState<SpaTreatment[]>(() => {
    try {
      const raw = localStorage.getItem(SPA_CUSTOM_TREATMENTS_KEY);
      return raw ? (JSON.parse(raw) as SpaTreatment[]) : [];
    } catch {
      return [];
    }
  });

  const [customSpaCategories, setCustomSpaCategories] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('sc_spa_custom_categories_v1');
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const syncCustomCats = () => {
      try {
        const raw = localStorage.getItem('sc_spa_custom_categories_v1');
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        if (Array.isArray(parsed)) {
          setCustomSpaCategories(
            parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          );
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('sc-spa-categories-updated', syncCustomCats);
    window.addEventListener('storage', syncCustomCats);
    return () => {
      window.removeEventListener('sc-spa-categories-updated', syncCustomCats);
      window.removeEventListener('storage', syncCustomCats);
    };
  }, []);

  const { panel } = useSuperAdminPanel();
  const portal = usePartnerPortal();
  const spaBanner = useServiceAppBanner('spa');
  const [spaBannerIdx, setSpaBannerIdx] = useState(0);
  const [paymentModalOrder, setPaymentModalOrder] = useState<{
    order: PaymentCollectionModalOrder;
    bookingId: string;
  } | null>(null);

  const spaHomeServiceSlides = useMemo(() => {
    const defaults = [
      {
        id: 'spa-svc-massage',
        src: SPA_IMAGES.massage,
        alt: 'Aromatherapy & Hot Stone Spa Massage Service',
        category: 'Massage & Relaxation',
      },
      {
        id: 'spa-svc-facial',
        src: SPA_IMAGES.facial,
        alt: 'HydraFacial & Skincare Spa Service',
        category: 'Facial & Skincare',
      },
      {
        id: 'spa-svc-salon',
        src: SPA_IMAGES.salon,
        alt: 'Hair Blowout & Nail Care Salon Service',
        category: 'Hair & Beard Grooming',
      },
      {
        id: 'spa-svc-hammam',
        src: SPA_IMAGES.heroLounge,
        alt: 'Moroccan Hammam & Steam Spa Suite Service',
        category: 'At-Home Salon Visits',
      },
    ];
    const rawAdminImg = (spaBanner.imageUrl || '').trim();
    const lowerAdmin = rawAdminImg.toLowerCase();
    const hasCustomPhoto =
      Boolean(rawAdminImg) &&
      spaBanner.mediaType !== 'video' &&
      !lowerAdmin.endsWith('.mp4') &&
      !lowerAdmin.startsWith('data:video/') &&
      !lowerAdmin.includes('svc_spa') &&
      !lowerAdmin.includes('ad_spa') &&
      !lowerAdmin.includes('spa_3d_logo') &&
      !lowerAdmin.includes('17954297');

    return hasCustomPhoto
      ? [
          {
            id: 'spa-admin-custom',
            src: rawAdminImg,
            alt: 'Spa Center Service Photo',
            category: 'All',
          },
          ...defaults,
        ]
      : defaults;
  }, [spaBanner.imageUrl, spaBanner.mediaType]);

  const safeSpaBannerIdx =
    spaHomeServiceSlides.length > 0 ? spaBannerIdx % spaHomeServiceSlides.length : 0;
  const activeSpaSlide = spaHomeServiceSlides[safeSpaBannerIdx] ?? spaHomeServiceSlides[0];
  const spaBannerMs = clampBannerDisplaySeconds(spaBanner.displaySeconds) * 1000;

  useEffect(() => {
    if (spaHomeServiceSlides.length <= 1 || bottomTab !== 'home' || homeMode !== 'overview') {
      return;
    }
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setSpaBannerIdx((prev) => (prev + 1) % spaHomeServiceSlides.length);
    }, spaBannerMs);
    return () => window.clearInterval(timer);
  }, [spaHomeServiceSlides.length, spaBannerMs, bottomTab, homeMode]);

  const partnerSpaTreatments = useMemo<SpaTreatment[]>(() => {
    const activeCode = (selectedCountry.code || 'AE').trim().toUpperCase();
    return (portal.catalogByService.spa || [])
      .filter(
        (item) =>
          item.available !== false &&
          (!item.countryCode || item.countryCode.trim().toUpperCase() === activeCode)
      )
      .map((item) => {
        const rawCat = String(item.category || '').trim();
        const mappedCategory =
          rawCat === 'Hair & Salon'
            ? 'Hair & Beard Grooming'
            : rawCat || 'Massage & Relaxation';
        const disc = Number(item.discountPct || 0);
        const finalPrice =
          disc > 0 ? Math.round(item.price * (1 - disc / 100) * 100) / 100 : item.price;
        return {
          id: item.id,
          category: mappedCategory,
          wing: item.wing || 'Unisex',
          name: item.name,
          description:
            item.details ||
            item.offerText ||
            `Signature Spa service · ${item.serviceTime || item.durationLabel || '60 mins'} session`,
          duration: item.serviceTime || item.durationLabel || '60 mins',
          rating: '5.0',
          reviewsCount: 1,
          priceAmount: finalPrice,
          ...(disc > 0 ? { originalPriceAmount: item.price } : {}),
          modes:
            Array.isArray(item.visitModes) && item.visitModes.length > 0
              ? item.visitModes
              : ['at-home', 'in-center'],
          imageUrl: resolveSpaServicePhoto(item.photos?.[0], mappedCategory),
          inclusions: [
            item.offerText || 'Signature Spa Lounge',
            'Sanitized Tools & Linens',
            ...(item.serviceLocation ? [item.serviceLocation] : []),
          ],
          partnerId: item.sellerCustomerId,
          partnerName: item.sellerName,
          createdAt: item.createdAt,
          featuredUntil: item.featuredUntil,
        };
      });
  }, [portal.catalogByService.spa, selectedCountry.code]);

  const allBranches = useMemo<SpaBranch[]>(() => {
    const approvedProviders = getApprovedProvidersForService(
      panel.providers,
      'spa',
      selectedCountry.code
    );
    const providerBranches: SpaBranch[] = approvedProviders.map((p, idx) => ({
      id: p.id,
      name: p.name,
      area: p.area || p.city || selectedCountry.name,
      distance: p.city ? `${p.city} Hub` : 'Local Lounge',
      rating: String(p.rating || '5.0'),
      hours: p.timing || '10:00 AM - 11:00 PM',
      amenities: ['Verified Spa Lounge', 'At-Home & Walk-In', 'Instant Confirm'],
      imageUrl: resolveSpaServicePhoto(
        p.photoUrl,
        idx % 3 === 0
          ? 'At-Home Salon Visits'
          : idx % 3 === 1
            ? 'Facial & Skincare'
            : 'Hair & Beard Grooming'
      ),
      createdAt: p.createdAt,
      approvedAt: p.approvedAt,
      featuredUntil: p.featuredUntil,
    }));
    const existingNames = new Set(providerBranches.map((b) => b.name.trim().toLowerCase()));
    const fallbackBranches = SPA_BRANCHES.filter(
      (b) => !existingNames.has(b.name.trim().toLowerCase())
    );
    return sortWithSevenDayTop([...providerBranches, ...fallbackBranches], (b) => b);
  }, [panel.providers, selectedCountry.code, selectedCountry.name]);

  const liveFirestoreSpaPartners = useLiveFirestorePartners('spa');
  const effectiveBranches = useMemo(() => {
    const liveBranches: SpaBranch[] = liveFirestoreSpaPartners.map((fp, idx) => ({
      id: fp.id,
      name: fp.name,
      area: fp.area || fp.city || `${selectedCountry.name} Live Spa`,
      distance: '1.5 km',
      rating: '5.0',
      hours: fp.isOnline ? 'Online · Instant Confirm' : '09:00 AM - 11:30 PM',
      amenities: ['Verified Spa Lounge', 'At-Home & Walk-In', 'Instant Confirm'],
      imageUrl: resolveSpaServicePhoto(
        undefined,
        idx % 2 === 0 ? 'At-Home Salon Visits' : 'Facial & Skincare'
      ),
    }));
    const seen = new Set(liveBranches.map((b) => b.id));
    return [...liveBranches, ...allBranches.filter((b) => !seen.has(b.id))];
  }, [liveFirestoreSpaPartners, allBranches, selectedCountry.name]);

  const allTreatments = useMemo(
    () =>
      sortWithSevenDayTop(
        [
          ...partnerSpaTreatments,
          ...customTreatments.map((t) => ({
            ...t,
            imageUrl: resolveSpaServicePhoto(t.imageUrl, t.category),
          })),
          ...SPA_TREATMENTS,
        ],
        (t) => t
      ),
    [partnerSpaTreatments, customTreatments]
  );

  const customerSpaCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushUnique = (cat?: string) => {
      const clean = (cat || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(clean);
    };
    SPA_CATEGORIES.forEach((c) => pushUnique(c));
    customSpaCategories.forEach((c) => pushUnique(c));
    allTreatments.forEach((t) => pushUnique(t.category));
    return list;
  }, [customSpaCategories, allTreatments]);

  const [bookingTreatment, setBookingTreatment] = useState<SpaTreatment | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<SpaBookingRecord | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingSuccessFlash, setBookingSuccessFlash] = useState(false);

  const upcomingDays = useMemo(() => getUpcomingDays(), []);
  const [selectedDayId, setSelectedDayId] = useState<string>(() => upcomingDays[0]?.id ?? 'today');
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>(SPA_TIME_SLOTS[0]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    () => allBranches[0]?.id ?? SPA_BRANCHES[0].id
  );
  const [selectedSpecialistId, setSelectedSpecialistId] = useState<string>(SPA_SPECIALISTS[0].id);
  const [specialistGenderPref, setSpecialistGenderPref] = useState<'Any' | 'Female' | 'Male' | 'Shemale / Other'>('Any');
  const [pressure, setPressure] = useState<'Light' | 'Medium' | 'Firm'>('Medium');
  const [aromaOil, setAromaOil] = useState<string>(SPA_AROMA_OILS[0]);
  const [address, setAddress] = useState('Marina Residence Tower B, Apt 1204');
  const [locatingGps, setLocatingGps] = useState(false);
  const mapsConfig = useGoogleMapsClientConfig();
  const [spaGpsCoords, setSpaGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [showSpaHomeBranchesMap, setShowSpaHomeBranchesMap] = useState(false);
  const [expandedMapBookingId, setExpandedMapBookingId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const { globalBankEnabled } = useGlobalAccountVisibility();
  const balanceVisibility = useBalanceVisibilityControl();
  const [paymentMethod, setPaymentMethod] = useState<
    'Cash' | 'Card' | 'Wallet' | 'Company Bank' | 'Mobile Pay' | 'Global Bank'
  >(spaRule.codAllowed ? 'Cash' : 'Card');
  useEffect(() => {
    if (!spaRule.codAllowed && paymentMethod === 'Cash') {
      setPaymentMethod('Card');
    } else if (!globalBankEnabled && paymentMethod === 'Global Bank') {
      setPaymentMethod('Company Bank');
    }
  }, [spaRule.codAllowed, globalBankEnabled, paymentMethod]);

  const [bookings, setBookings] = useState<SpaBookingRecord[]>(() => {
    try {
      const raw = localStorage.getItem(SPA_BOOKINGS_KEY);
      return raw ? (JSON.parse(raw) as SpaBookingRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [customerOrderFilter, setCustomerOrderFilter] = useState<BookingStatusFilter>('all');

  // Partner Studio state
  const [partnerOnline, setPartnerOnline] = useState(true);
  const [partnerAcceptsHome, setPartnerAcceptsHome] = useState(true);
  const [partnerAcceptsCenter, setPartnerAcceptsCenter] = useState(true);
  const [newTreatName, setNewTreatName] = useState('');
  const [newTreatCategory, setNewTreatCategory] =
    useState<SpaTreatment['category']>('Massage & Relaxation');
  const [newTreatDuration, setNewTreatDuration] = useState('60 mins');
  const [newTreatPrice, setNewTreatPrice] = useState('250');

  // Spa Wallet state (separate per-app Customer Wallet)
  const [walletBalance, setWalletBalance] = useState<number>(
    () => reconcileSuperAppCustomerWallet('spa').balance
  );
  const [walletTxs, setWalletTxs] = useState<SpaWalletTx[]>(
    () => reconcileSuperAppCustomerWallet('spa').txs
  );
  const [customTopUp, setCustomTopUp] = useState('');
  const [isAddFundsOpen, setIsAddFundsOpen] = useState(false);

  useEffect(() => {
    try {
      const nextJson = JSON.stringify(bookings);
      if (localStorage.getItem(SPA_BOOKINGS_KEY) !== nextJson) {
        localStorage.setItem(SPA_BOOKINGS_KEY, nextJson);
      }
    } catch {
      // ignore storage quota errors
    }
  }, [bookings]);

  useEffect(() => {
    void hydrateServiceOrdersFromServer({ notifyNew: true });
    const syncExternalBookings = () => {
      try {
        const raw = localStorage.getItem(SPA_BOOKINGS_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as SpaBookingRecord[];
        if (Array.isArray(parsed)) {
          setBookings((prev) =>
            JSON.stringify(prev) === JSON.stringify(parsed) ? prev : parsed
          );
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener(BOOKINGS_SYNCED_EVENT, syncExternalBookings);
    window.addEventListener('sc-service-finance-updated', syncExternalBookings);
    window.addEventListener('storage', syncExternalBookings);
    return () => {
      window.removeEventListener(BOOKINGS_SYNCED_EVENT, syncExternalBookings);
      window.removeEventListener('sc-service-finance-updated', syncExternalBookings);
      window.removeEventListener('storage', syncExternalBookings);
    };
  }, []);

  useEffect(() => {
    if (isPartner) {
      void hydrateServiceOrdersFromServer({ notifyNew: false });
    }

    const unsubscribe = subscribeIncomingServiceOrders((ev) => {
      const ord = ev.order;
      if (!ord) return;
      if (ord.serviceId !== 'spa' && ord.rawServiceId !== 'spa') return;

      const mappedStatus: SpaBookingStatus =
        ord.bookingStatus === 'cancelled'
          ? 'cancelled'
          : ord.bookingStatus === 'completed'
            ? 'completed'
            : ord.flowStageIndex >= 3
              ? 'completed'
              : ord.flowStageIndex === 2
                ? 'in-session'
                : ord.flowStageIndex === 1 || ord.bookingStatus === 'accepted'
                  ? 'confirmed'
                  : 'pending';

      const metaSpa = ev.meta?.spaBooking as SpaBookingRecord | undefined;
      setBookings((prev) => {
        const idx = prev.findIndex((b) => b.id === ord.id);
        if (idx >= 0) {
          const cur = prev[idx];
          if (cur.status === mappedStatus) return prev;
          return prev.map((b) =>
            b.id === ord.id
              ? {
                  ...b,
                  status: mappedStatus,
                  ...(ord.cancelledBy ? { cancelledBy: ord.cancelledBy } : {}),
                  ...(ord.cancelReason ? { cancelReason: ord.cancelReason } : {}),
                }
              : b
          );
        }
        const newEntry: SpaBookingRecord = metaSpa
          ? {
              ...metaSpa,
              id: ord.id,
              status: mappedStatus,
              items:
                Array.isArray(metaSpa.items) && metaSpa.items.length > 0
                  ? metaSpa.items
                  : [
                      {
                        id: `item-${ord.id}`,
                        name: ord.summary || 'Spa Treatment',
                        qty: 1,
                        duration: '60 mins',
                        priceAmount: ord.amount,
                      },
                    ],
            }
          : {
              id: ord.id,
              visitMode: 'in-center',
              branchName: ord.partnerName || 'Spa Partner',
              address: ord.customerAddress || ord.countryCode,
              dateLabel: 'Today',
              timeSlot: ord.createdAt || 'Now',
              specialistName: 'Assigned Specialist',
              specialistGenderPref: 'Any',
              pressure: 'Medium',
              aromaOil: 'Lavender',
              paymentMethod: normalizeSpaPaymentMethod(ord.paymentMethod),
              discountAmount: 0,
              serviceFee: 0,
              total: ord.amount,
              items: [
                {
                  id: `item-${ord.id}`,
                  name: ord.summary || 'Spa Treatment',
                  qty: 1,
                  duration: '60 mins',
                  priceAmount: ord.amount,
                },
              ],
              status: mappedStatus,
              createdAt: ord.createdAt || 'Now',
            };
        return [newEntry, ...prev];
      });
    });

    return () => {
      unsubscribe();
    };
  }, [isPartner]);

  useEffect(() => {
    try {
      localStorage.setItem(SPA_CUSTOM_TREATMENTS_KEY, JSON.stringify(customTreatments));
    } catch {
      // ignore storage quota errors
    }
  }, [customTreatments]);

  useEffect(() => {
    const rec = reconcileSuperAppCustomerWallet('spa');
    setWalletBalance(rec.balance);
    setWalletTxs(rec.txs);
    const syncWallet = () => {
      const state = getSuperAppWalletState('spa');
      setWalletBalance(state.balance);
      setWalletTxs(state.txs);
    };
    window.addEventListener(SUPERAPP_WALLET_UPDATED_EVENT, syncWallet);
    window.addEventListener('storage', syncWallet);
    return () => {
      window.removeEventListener(SUPERAPP_WALLET_UPDATED_EVENT, syncWallet);
      window.removeEventListener('storage', syncWallet);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [bottomTab]);

  const filteredTreatments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTreatments.filter((t) => {
      if (!t.modes.includes(visitMode)) return false;
      if (selectedCategory !== 'All' && t.category !== selectedCategory) return false;
      if (wingFilter !== 'All' && t.wing !== wingFilter && t.wing !== 'Unisex') return false;
      if (q) {
        const hay = `${t.name} ${t.description} ${t.category} ${t.inclusions.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allTreatments, visitMode, selectedCategory, wingFilter, searchQuery]);

  const subtotal = bookingTreatment ? bookingTreatment.priceAmount : 0;

  const serviceFee = bookingTreatment && visitMode === 'at-home' ? HOME_VISIT_KIT_FEE : 0;

  const spaVatPct =
    typeof spaRule?.vatPct === 'number' && Number.isFinite(spaRule.vatPct)
      ? Math.max(0, Math.min(100, spaRule.vatPct))
      : 5;

  const vatAmount = Math.round((subtotal + serviceFee) * (spaVatPct / 100) * 100) / 100;

  const totalBill = Math.max(0, Math.round((subtotal + serviceFee + vatAmount) * 100) / 100);

  const selectedBranch = useMemo(
    () =>
      effectiveBranches.find((b) => b.id === selectedBranchId) ??
      effectiveBranches[0] ??
      SPA_BRANCHES[0],
    [effectiveBranches, selectedBranchId]
  );

  const allSpecialists = useMemo(() => {
    const autoSpec = SPA_SPECIALISTS[0];
    const ownerPartnerId = String(
      bookingTreatment?.partnerId ||
        (selectedBranch && !/^branch-\d+$/.test(String(selectedBranch.id || ''))
          ? selectedBranch.id
          : '') ||
        ''
    ).trim();
    if (ownerPartnerId) {
      const accounts = getPartnerAccounts();
      const matched = accounts.find(
        (a) =>
          a.id === ownerPartnerId ||
          a.partnerUid === ownerPartnerId ||
          a.aliases?.includes(ownerPartnerId)
      );
      const ownerAliases = [
        ownerPartnerId,
        matched?.id,
        matched?.partnerUid,
        ...(matched?.aliases || []),
      ].filter(Boolean) as string[];
      const ownerStaff = getSpaStaffForPartner(portal.spaStaff, ownerPartnerId, ownerAliases)
        .filter((s) => s.available)
        .map((s) => ({
          id: s.id,
          name: s.name,
          role: s.role,
          gender: s.gender,
          experience: s.experience,
          rating: '5.0',
          languages: 'English, Arabic, Urdu',
          specialty: s.role,
          availableToday: true,
          photoUrl: s.photoUrl,
        }));
      return [autoSpec, ...ownerStaff];
    }
    return [autoSpec, ...SPA_SPECIALISTS.slice(1)];
  }, [portal.spaStaff, bookingTreatment?.partnerId, selectedBranch]);

  const availableSpecialists = useMemo(() => {
    if (specialistGenderPref === 'Any') return allSpecialists;
    return allSpecialists.filter(
      (s) => s.id === 'spec-auto' || s.gender === specialistGenderPref
    );
  }, [allSpecialists, specialistGenderPref]);

  const selectedSpecialist = useMemo(
    () =>
      availableSpecialists.find((s) => s.id === selectedSpecialistId) ??
      availableSpecialists[0] ??
      allSpecialists[0],
    [availableSpecialists, selectedSpecialistId, allSpecialists]
  );

  const selectedDayObj = useMemo(
    () =>
      upcomingDays.find((d) => d.id === selectedDayId) ?? formatDayKeyToDisplay(selectedDayId),
    [upcomingDays, selectedDayId]
  );

  const openTreatmentBooking = (item: SpaTreatment) => {
    setBookingSuccess(null);
    setBookingError(null);
    setBookingTreatment(item);
    if (!item.modes.includes(visitMode) && item.modes.length > 0) {
      setVisitMode(item.modes[0]);
    }
    if (item.wing === 'Gents') {
      setSpecialistGenderPref('Male');
      const maleMatch = allSpecialists.find((s) => s.id !== 'spec-auto' && s.gender === 'Male');
      if (maleMatch) setSelectedSpecialistId(maleMatch.id);
    } else if (item.wing === 'Ladies') {
      setSpecialistGenderPref('Female');
      const femaleMatch = allSpecialists.find((s) => s.id !== 'spec-auto' && s.gender === 'Female');
      if (femaleMatch) setSelectedSpecialistId(femaleMatch.id);
    }
    setBottomTab('service');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGenderPrefChange = (pref: 'Any' | 'Female' | 'Male' | 'Shemale / Other') => {
    setSpecialistGenderPref(pref);
    if (pref !== 'Any') {
      const current = allSpecialists.find((s) => s.id === selectedSpecialistId);
      if (current && current.id !== 'spec-auto' && current.gender !== pref) {
        const match = allSpecialists.find((s) => s.id !== 'spec-auto' && s.gender === pref);
        setSelectedSpecialistId(match ? match.id : 'spec-auto');
      }
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setAddress('Downtown Boulevard, Suite 14 (Verified Area)');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        const fallback = `Current GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        try {
          const res = await fetch('/api/maps/reverse-geocode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lat, lng }),
          });
          if (res.status === 429) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          const data = (await res.json().catch(() => null)) as {
            address?: string;
            quotaExceeded?: boolean;
          } | null;
          if (data?.quotaExceeded) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          if ((res.ok || res.status === 429) && data?.address && data.address.trim()) {
            setAddress(data.address.trim());
            setLocatingGps(false);
            return;
          }
        } catch {
          // ignore network errors and fall back to GPS coordinates
        }
        setAddress(fallback);
        setLocatingGps(false);
      },
      () => {
        setLocatingGps(false);
        setAddress('Verified Home Address — City Center Zone');
      },
      { timeout: 6000 }
    );
  };

  useEffect(() => {
    void hydratePartnerRegistrationsFromServer({ summary: true });
  }, []);

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bookingBusy) return;
    if (!bookingTreatment) return;
    setBookingError(null);

    if (visitMode === 'at-home' && !address.trim()) {
      setBookingError('Please enter your home or hotel address for At-Home service.');
      return;
    }

    setBookingBusy(true);
    try {
      const bookingAddr =
        visitMode === 'in-center'
          ? `${selectedBranch.name} (${selectedBranch.area})`
          : address.trim() || 'Confirmed Home Address';
      const availability = await ensureCountryPartnerAvailabilityWithServer({
        serviceId: 'spa',
        countryCode: session.customer?.countryCode || selectedCountry.code,
        city: selectedBranch.area,
        address: bookingAddr,
        preferredPartnerId:
          bookingTreatment.partnerId || partnerSession?.id || selectedBranch.id,
        preferredPartnerName:
          bookingTreatment.partnerName || partnerSession?.name || selectedBranch.name,
        specialtyHint: bookingTreatment.name,
      });
      if (!availability.matched) {
        setBookingError(availability.message);
        onOrderConfirmed(availability.message);
        return;
      }

      const bookingId = `SPA-${Math.floor(10000 + Math.random() * 89999)}`;
      const payRes = processSuperAppCustomerPayment({
        serviceLabel: 'SPA',
        serviceScope: 'spa',
        orderId: bookingId,
        amount: totalBill,
        paymentMethod,
        providerName: availability.partnerName || partnerSession?.name || bookingTreatment.partnerName || selectedBranch.name,
      });
      if (!payRes.ok) {
        setBookingError(payRes.error);
        onOrderConfirmed(payRes.error);
        return;
      }
      setWalletBalance(payRes.balance);
      setWalletTxs(payRes.txs);

    const resolvedSpecialistObj =
      selectedSpecialist.id === 'spec-auto'
        ? specialistGenderPref !== 'Any'
          ? allSpecialists.find((s) => s.id !== 'spec-auto' && s.gender === specialistGenderPref) ??
            allSpecialists[1] ??
            SPA_SPECIALISTS[1]
          : allSpecialists.find((s) => s.id !== 'spec-auto' && s.gender === 'Female') ??
            allSpecialists[1] ??
            SPA_SPECIALISTS[1]
        : selectedSpecialist;
    const customerAvatar = session.customer?.photoUrl || SPA_CUSTOMER_DEFAULT_PHOTO;
    const baseDurMins = parseSpaDurationMinutes(bookingTreatment.duration);

    const newBooking: SpaBookingRecord = {
      id: bookingId,
      visitMode,
      branchName: visitMode === 'in-center' ? selectedBranch.name : undefined,
      address: bookingAddr,
      dateLabel: `${selectedDayObj.label}, ${selectedDayObj.sub}`,
      timeSlot: selectedTimeSlot,
      specialistName: resolvedSpecialistObj.name,
      specialistGenderPref,
      specialistGender: resolvedSpecialistObj.gender,
      specialistRole: resolvedSpecialistObj.role,
      specialistPhoto: resolvedSpecialistObj.photoUrl,
      customerPhoto: customerAvatar,
      baseDurationMinutes: baseDurMins,
      pressure,
      aromaOil,
      paymentMethod,
      discountAmount: 0,
      serviceFee,
      total: totalBill,
      notes: notes.trim() || undefined,
      items: [
        {
          id: bookingTreatment.id,
          name: bookingTreatment.name,
          qty: 1,
          duration: bookingTreatment.duration,
          priceAmount: bookingTreatment.priceAmount,
          imageUrl: bookingTreatment.imageUrl,
        },
      ],
      status: 'pending',
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextBookings = [newBooking, ...bookings.filter((b) => b.id !== newBooking.id)];
    setBookings(nextBookings);
    try {
      localStorage.setItem(SPA_BOOKINGS_KEY, JSON.stringify(nextBookings));
    } catch {
      // ignore storage quota errors
    }

    const resolvedSpaPartner = resolveAssignedPartner({
      serviceId: 'spa',
      preferredPartnerId:
        bookingTreatment.partnerId ||
        availability.partnerId ||
        partnerSession?.id ||
        selectedBranch.id,
      preferredPartnerName:
        bookingTreatment.partnerName ||
        availability.partnerName ||
        partnerSession?.name ||
        selectedBranch.name,
      countryCode: availability.countryCode,
      city: selectedBranch.area,
      address: newBooking.address,
      specialtyHint: bookingTreatment.name,
    });

    recordServiceOrderToFinanceLedger({
      id: newBooking.id,
      serviceId: 'spa',
      serviceName: bookingTreatment.name || 'Smart Choice SPA',
      customerName: session.customer?.name || 'SPA Guest',
      customerPhone: session.customer?.mobile,
      customerPhoto: customerAvatar,
      customerAddress: newBooking.address,
      partnerId:
        bookingTreatment.partnerId ??
        resolvedSpaPartner.partnerId ??
        availability.partnerId ??
        partnerSession?.id,
      partnerName:
        bookingTreatment.partnerName ||
        resolvedSpaPartner.partnerName ||
        availability.partnerName ||
        partnerSession?.name ||
        selectedBranch.name,
      summary: `${bookingTreatment.name} (${bookingTreatment.duration})`,
      orderPhoto: bookingTreatment.imageUrl || selectedBranch.imageUrl,
      itemPhotos: [
        {
          name: bookingTreatment.name,
          photoUrl: bookingTreatment.imageUrl,
          qty: 1,
        },
      ],
      amount: newBooking.total,
      paymentMethod,
      countryCode: availability.countryCode,
      orderCountry: availability.orderCountry,
      orderCity:
        extractCityFromText(newBooking.address, availability.countryCode) ||
        (visitMode === 'in-center'
          ? extractCityFromText(selectedBranch.area, availability.countryCode) || selectedBranch.area
          : undefined),
      hasExplicitLocation:
        visitMode === 'in-center' ||
        Boolean(extractCityFromText(newBooking.address, availability.countryCode)),
      date: newBooking.dateLabel,
      time: newBooking.timeSlot,
      therapistName: resolvedSpecialistObj.name,
      therapistGender: resolvedSpecialistObj.gender,
      therapistRole: resolvedSpecialistObj.role,
      therapistPhoto: resolvedSpecialistObj.photoUrl,
      baseDurationMinutes: baseDurMins,
      meta: { spaBooking: newBooking },
    });

    try {
      const rawSvc = localStorage.getItem('sc_service_orders_v1');
      const existingSvc = rawSvc ? (JSON.parse(rawSvc) as Array<Record<string, unknown>>) : [];
      const svcEntry = {
        id: newBooking.id,
        serviceId: 'spa',
        serviceTitle: service.title,
        itemsSummary: `${bookingTreatment.name} (${bookingTreatment.duration})`,
        address: newBooking.address,
        total: newBooking.total,
        partnerName:
          resolvedSpaPartner.partnerName ||
          partnerSession?.name ||
          bookingTreatment.partnerName ||
          selectedBranch.name,
        partnerId: resolvedSpaPartner.partnerId ?? partnerSession?.id,
        paymentMethod,
        visitMode,
        timestamp: newBooking.createdAt,
        status: paymentMethod === 'Cash' ? 'Confirmed - Pay Cash After Service' : 'Pending',
      };
      localStorage.setItem('sc_service_orders_v1', JSON.stringify([svcEntry, ...existingSvc]));
      window.dispatchEvent(new CustomEvent('sc-admin-config-updated'));
    } catch {
      // ignore
    }

      setBookingSuccessFlash(true);
      setBookingTreatment(null);
      setBookingSuccess(newBooking);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onOrderConfirmed(
        paymentMethod === 'Cash'
          ? `Confirmed - Pay Cash After Service #${newBooking.id} · Spa Center notified: Cash Booking - Collect ${formatPrice(newBooking.total)} After Service`
          : payRes.mode === 'wallet_debit'
            ? `Booking Confirmed #${newBooking.id} · Spa Center notified (${formatPrice(newBooking.total)} from Wallet)`
            : `Booking Confirmed #${newBooking.id} · Spa Center notified (${formatPrice(newBooking.total)})`
      );
      window.setTimeout(() => setBookingSuccessFlash(false), 1200);
    } finally {
      setBookingBusy(false);
    }
  };

  const handleOpenAddFunds = () => {
    setIsAddFundsOpen(true);
  };

  const syncedBookings = useMemo<SpaBookingRecord[]>(() => {
    const mapOrderToSpaStatus = (ord: ServiceFinanceOrderRecord): SpaBookingStatus => {
      if (ord.bookingStatus === 'cancelled') return 'cancelled';
      if (ord.bookingStatus === 'completed' || ord.flowStageIndex >= 5) return 'completed';
      if (ord.flowStageIndex === 4) return 'in-session';
      if (ord.flowStageIndex === 3) return 'arrived';
      if (ord.flowStageIndex === 2) return 'en-route';
      if (ord.flowStageIndex === 1 || ord.bookingStatus === 'accepted') return 'confirmed';
      return 'pending';
    };

    const financeSpaMap = new Map<string, ServiceFinanceOrderRecord>();
    for (const ord of finance.orders) {
      if (ord.serviceId === 'spa' || ord.rawServiceId === 'spa') {
        financeSpaMap.set(ord.id, ord);
      }
    }

    const seen = new Set<string>();
    const merged: SpaBookingRecord[] = bookings.map((b) => {
      seen.add(b.id);
      const fin = financeSpaMap.get(b.id);
      if (!fin) {
        const localStarted = b.status === 'in-session' || b.status === 'completed';
        return localStarted ? b : { ...b, serviceStartedAtIso: undefined };
      }
      const finStatus = mapOrderToSpaStatus(fin);
      const bRank = getSpaStatusStageRank(b.status);
      const finRank = getSpaStatusStageRank(finStatus);
      const resolvedStatus: SpaBookingStatus =
        finStatus === 'cancelled' || finStatus === 'completed'
          ? finStatus
          : finRank >= bRank
            ? finStatus
            : b.status === 'specialist-assigned'
              ? 'confirmed'
              : b.status;
      const canShowTimerTimestamp =
        resolvedStatus === 'in-session' || resolvedStatus === 'completed';
      return {
        ...b,
        status: resolvedStatus,
        dateLabel: fin.scheduledDate || b.dateLabel,
        timeSlot: fin.scheduledTime || b.timeSlot,
        specialistName: fin.therapistName || b.specialistName,
        specialistGender: fin.therapistGender || b.specialistGender,
        specialistRole: fin.therapistRole || b.specialistRole,
        specialistPhoto: fin.therapistPhoto || b.specialistPhoto,
        customerPhoto: fin.customerPhoto || b.customerPhoto,
        serviceStartedAtIso: canShowTimerTimestamp
          ? fin.serviceStartedAtIso || b.serviceStartedAtIso
          : undefined,
        serviceTimeCompletedAtIso: canShowTimerTimestamp
          ? fin.serviceTimeCompletedAtIso || b.serviceTimeCompletedAtIso
          : undefined,
        serviceCompletedAtIso: canShowTimerTimestamp
          ? fin.serviceCompletedAtIso || b.serviceCompletedAtIso
          : undefined,
        serviceElapsedSeconds: fin.serviceElapsedSeconds ?? b.serviceElapsedSeconds,
        baseDurationMinutes: fin.baseDurationMinutes ?? b.baseDurationMinutes,
        timerEarningAmount: fin.timerEarningAmount ?? b.timerEarningAmount,
        ...(fin.cancelledBy ? { cancelledBy: fin.cancelledBy } : {}),
        ...(fin.cancelReason ? { cancelReason: fin.cancelReason } : {}),
      };
    });

    const missingFromBookings: SpaBookingRecord[] = [];
    for (const ord of financeSpaMap.values()) {
      if (seen.has(ord.id)) continue;
      const mappedStatus = mapOrderToSpaStatus(ord);
      const canShowTimerTimestamp =
        mappedStatus === 'in-session' || mappedStatus === 'completed';
      const defaultTherapist =
        allSpecialists.find(
          (s) => s.id !== 'spec-auto' && s.name === ord.therapistName
        ) ?? SPA_SPECIALISTS[1];
      missingFromBookings.push({
        id: ord.id,
        visitMode: ord.customerAddress?.toLowerCase().includes('lounge') ? 'in-center' : 'at-home',
        branchName: ord.partnerName || 'Spa Partner',
        address: ord.customerAddress || ord.countryCode || 'Spa Appointment',
        dateLabel: ord.scheduledDate || 'Today',
        timeSlot: ord.scheduledTime || ord.createdAt || 'Now',
        specialistName: ord.therapistName || defaultTherapist.name,
        specialistGenderPref: ord.therapistGender || defaultTherapist.gender,
        specialistGender: ord.therapistGender || defaultTherapist.gender,
        specialistRole: ord.therapistRole || defaultTherapist.role,
        specialistPhoto: ord.therapistPhoto || defaultTherapist.photoUrl,
        customerPhoto: ord.customerPhoto || SPA_CUSTOMER_DEFAULT_PHOTO,
        serviceStartedAtIso: canShowTimerTimestamp ? ord.serviceStartedAtIso : undefined,
        serviceTimeCompletedAtIso: canShowTimerTimestamp
          ? ord.serviceTimeCompletedAtIso
          : undefined,
        serviceCompletedAtIso: canShowTimerTimestamp ? ord.serviceCompletedAtIso : undefined,
        serviceElapsedSeconds: ord.serviceElapsedSeconds,
        baseDurationMinutes: ord.baseDurationMinutes || 60,
        timerEarningAmount: ord.timerEarningAmount,
        specialistGenderPrefBackup: undefined,
        pressure: 'Medium',
        aromaOil: 'Lavender Calm',
        paymentMethod: normalizeSpaPaymentMethod(ord.paymentMethod),
        discountAmount: 0,
        serviceFee: 0,
        total: ord.amount,
        items:
          ord.itemPhotos && ord.itemPhotos.length > 0
            ? ord.itemPhotos.map((ip, idx) => ({
                id: `fin-${ord.id}-${idx}`,
                name: ip.name || ord.summary || 'Spa Treatment',
                qty: ip.qty || 1,
                duration: `${ord.baseDurationMinutes || 60} mins`,
                priceAmount: idx === 0 ? ord.amount : 0,
                imageUrl: ip.photoUrl,
              }))
            : [
                {
                  id: `fin-${ord.id}`,
                  name: ord.summary || 'Spa Treatment',
                  qty: 1,
                  duration: `${ord.baseDurationMinutes || 60} mins`,
                  priceAmount: ord.amount,
                  imageUrl: ord.orderPhoto,
                },
              ],
        status: mapOrderToSpaStatus(ord),
        ...(ord.cancelledBy ? { cancelledBy: ord.cancelledBy } : {}),
        ...(ord.cancelReason ? { cancelReason: ord.cancelReason } : {}),
        createdAt: ord.createdAt || 'Now',
      } as SpaBookingRecord);
    }

    return [...missingFromBookings, ...merged];
  }, [bookings, finance.orders, allSpecialists]);

  const [spaTimerNowMs, setSpaTimerNowMs] = useState(() => Date.now());
  const customerTimeDoneNotifiedRef = useRef<Set<string>>(new Set());
  const hasActiveSpaSession = syncedBookings.some(
    (b) =>
      b.status === 'in-session' &&
      Boolean(b.serviceStartedAtIso) &&
      !b.serviceTimeCompletedAtIso &&
      !b.serviceCompletedAtIso
  );
  useEffect(() => {
    if (!hasActiveSpaSession) return;
    const id = window.setInterval(() => setSpaTimerNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasActiveSpaSession]);

  useEffect(() => {
    for (const b of syncedBookings) {
      if (
        b.status !== 'in-session' ||
        !b.serviceStartedAtIso ||
        b.serviceCompletedAtIso
      ) {
        continue;
      }
      const baseMins = Math.max(15, b.baseDurationMinutes || 60);
      const plannedSec = baseMins * 60;
      const elapsedSec = Math.max(
        0,
        Math.floor((spaTimerNowMs - Date.parse(b.serviceStartedAtIso)) / 1000)
      );
      if (
        (Boolean(b.serviceTimeCompletedAtIso) || elapsedSec >= plannedSec) &&
        !customerTimeDoneNotifiedRef.current.has(b.id)
      ) {
        customerTimeDoneNotifiedRef.current.add(b.id);
        playIphoneBellSound({ orderId: `cust-done-${b.id}` });
        triggerPartnerPushNotification({
          title: 'Service Time Completed',
          body: 'Your Service Time is Completed - Thank You',
          orderId: `cust-done-${b.id}`,
        });
        onOrderConfirmed('Your Service Time is Completed - Thank You');
      }
    }
  }, [syncedBookings, spaTimerNowMs, onOrderConfirmed]);

  const timeSlotList = useMemo(() => {
    const extraPartnerTimes = portal.spaSlots
      .filter((s) => s.time.trim() && s.time.trim().toLowerCase() !== 'express (45 mins)')
      .map((s) => s.time.trim());
    return Array.from(new Set([...SPA_TIME_SLOTS, ...extraPartnerTimes]));
  }, [portal.spaSlots]);

  const bookedSlotReasonMap = useMemo(() => {
    const map = new Map<string, string>();
    const selectedDateLabel = `${selectedDayObj.label}, ${selectedDayObj.sub}`;

    for (const s of portal.spaSlots) {
      if (s.date === selectedDayId && s.status === 'booked' && s.time.trim()) {
        map.set(s.time.trim(), 'Booked');
      }
    }

    for (const b of syncedBookings) {
      if (b.status === 'cancelled') continue;
      if (b.dateLabel !== selectedDateLabel) continue;
      if (selectedSpecialist.id !== 'spec-auto' && b.specialistName === selectedSpecialist.name) {
        map.set(b.timeSlot, 'Therapist Busy');
      }
    }

    return map;
  }, [portal.spaSlots, syncedBookings, selectedDayId, selectedDayObj, selectedSpecialist]);

  useEffect(() => {
    if (bookedSlotReasonMap.has(selectedTimeSlot)) {
      const firstOpen = timeSlotList.find((slot) => !bookedSlotReasonMap.has(slot));
      if (firstOpen) {
        setSelectedTimeSlot(firstOpen);
      }
    }
  }, [bookedSlotReasonMap, selectedTimeSlot, timeSlotList]);

  const handleAdvanceBookingStatus = (
    bookingId: string,
    nextStatus: SpaBookingStatus,
    actor: 'customer' | 'partner' = 'partner',
    collectedPaymentType?: CollectedPaymentType
  ) => {
    const target = syncedBookings.find((b) => b.id === bookingId);
    if (nextStatus === 'completed' && actor === 'partner' && !collectedPaymentType && target) {
      const matchedFinance = finance.orders.find((f) => f.id === target.id);
      setPaymentModalOrder({
        bookingId: target.id,
        order: {
          id: target.id,
          customerName: matchedFinance?.customerName || session.customer?.name || 'Customer',
          summary: target.items.map((i) => `${i.qty}x ${i.name}`).join(', '),
          amount: target.total,
          currentPaymentMethod: target.paymentMethod,
          serviceLabel: 'SPA CENTER',
        },
      });
      return;
    }

    if (
      nextStatus === 'cancelled' &&
      target &&
      target.status !== 'cancelled' &&
      target.paymentMethod === 'Wallet' &&
      target.total > 0
    ) {
      const refRes = creditSuperAppWalletAllowed({
        category: 'refund',
        amount: target.total,
        subtitle: `Cancelled SPA #${bookingId}`,
        serviceScope: 'spa',
      });
      if (refRes.ok) {
        setWalletBalance(refRes.balance);
        setWalletTxs(refRes.txs);
      }
    }
    const reasonText =
      nextStatus === 'cancelled'
        ? actor === 'customer'
          ? 'Cancelled by Customer'
          : 'Cancelled by Spa Partner'
        : undefined;

    setBookings((prev) => {
      const exists = prev.some((b) => b.id === bookingId);
      const sourceList = exists ? prev : target ? [target, ...prev] : prev;
      return sourceList.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: nextStatus,
              ...(collectedPaymentType
                ? {
                    paymentMethod:
                      collectedPaymentType === 'CASH'
                        ? ('Cash' as const)
                        : collectedPaymentType === 'CARD'
                          ? ('Card' as const)
                          : ('Wallet' as const),
                  }
                : {}),
              ...(nextStatus === 'cancelled'
                ? { cancelledBy: actor, cancelReason: reasonText }
                : {}),
            }
          : b
      );
    });
    if (nextStatus === 'cancelled') {
      cancelFinanceOrder({
        orderId: bookingId,
        cancelledBy: actor,
        reason: reasonText,
      });
    } else if (nextStatus === 'confirmed' || nextStatus === 'specialist-assigned') {
      acceptFinanceOrder(bookingId, partnerSession?.name || selectedBranch.name);
    } else if (nextStatus === 'completed') {
      const resolvedType: CollectedPaymentType =
        collectedPaymentType ||
        (isCashPaymentMethod(target?.paymentMethod)
          ? 'CASH'
          : (target?.paymentMethod || '').toLowerCase().includes('card')
            ? 'CARD'
            : 'ONLINE');
      completeFinanceOrderWithPayment({
        orderId: bookingId,
        collectedPaymentType: resolvedType,
        partnerName: partnerSession?.name || target?.specialistName || selectedBranch.name,
      });
    } else if (nextStatus === 'en-route') {
      setOrderLiveTrackingStage(bookingId, 2);
    } else if (nextStatus === 'arrived') {
      setOrderLiveTrackingStage(bookingId, 3);
    } else if (nextStatus === 'in-session') {
      startSpaTimedService(bookingId);
    } else {
      advanceFinanceOrderFlow(bookingId);
    }
    const nextStageLabel =
      BOOKING_STEPS.find((s) => s.key === nextStatus)?.label || nextStatus.replace('-', ' ');
    onOrderConfirmed(`Booking #${bookingId} updated to ${nextStageLabel}`);
  };

  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);

  const buildSpaBillData = (booking: SpaBookingRecord): ServiceBillData => {
    const finRec = finance.orders.find((f) => f.id === booking.id);
    return {
      orderId: booking.id,
      serviceId: 'spa',
      customerName: finRec?.customerName || session.customer?.name || 'Guest',
      customerPhone: finRec?.customerPhone || session.customer?.mobile,
      customerAddress: booking.address,
      partnerName: `${booking.specialistName} (${booking.specialistGenderPref})`,
      createdAt: `${booking.dateLabel} · ${booking.timeSlot}`,
      status: booking.status.replace('-', ' ').toUpperCase(),
      countryCode: finRec?.countryCode || selectedCountry.code,
      paymentMethod: booking.paymentMethod || finRec?.paymentMethod,
      payoutStatus: finRec?.payoutStatus,
      deliveryFee: booking.serviceFee,
      discountAmount: booking.discountAmount,
      totalAmount: booking.total,
      summary: booking.items.map((i) => `${i.qty}x ${i.name} (${i.duration})`).join(', '),
      items: booking.items.map((item) => ({
        label: `${item.name} (${item.duration})`,
        qty: item.qty,
        unitPrice: item.priceAmount,
        total: item.priceAmount * item.qty,
      })),
      viewerRole: isPartner ? 'partner' : 'customer',
    };
  };

  const handleDownloadReceipt = async (booking: SpaBookingRecord) => {
    const pdf = await generateServiceBillPdf(buildSpaBillData(booking));
    const a = document.createElement('a');
    a.href = pdf.blobUrl;
    a.download = pdf.fileName;
    a.click();
    onOrderConfirmed(`Branded PDF invoice downloaded for #${booking.id}.`);
  };

  const handleAddPartnerTreatment = (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(newTreatPrice);
    if (!newTreatName.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) return;

    const promoWindow = createSevenDayWindow();
    const item: SpaTreatment = {
      id: `spa-custom-${Date.now()}`,
      category: newTreatCategory,
      wing: 'Unisex',
      name: newTreatName.trim(),
      description: `Added by ${partnerSession?.name || 'Partner Spa Studio'} — available with sanitized care.`,
      duration: newTreatDuration.trim() || '60 mins',
      rating: '5.0',
      reviewsCount: 1,
      priceAmount: numericPrice,
      modes: [
        ...(partnerAcceptsHome ? (['at-home'] as SpaVisitMode[]) : []),
        ...(partnerAcceptsCenter ? (['in-center'] as SpaVisitMode[]) : []),
      ],
      imageUrl:
        newTreatCategory === 'Facial & Skincare'
          ? SPA_IMAGES.facial
          : newTreatCategory === 'Hair & Beard Grooming'
            ? SPA_IMAGES.salon
            : SPA_IMAGES.massage,
      inclusions: ['Signature Spa Service', 'Sanitized Tools & Linens'],
      partnerName: partnerSession?.name,
      createdAt: promoWindow.createdAt,
      featuredUntil: promoWindow.featuredUntil,
    };

    if (item.modes.length === 0) item.modes = ['at-home', 'in-center'];

    setCustomTreatments((prev) => [item, ...prev]);
    setNewTreatName('');
    onOrderConfirmed(`Added "${item.name}" to SPA CENTER + HOME catalog.`);
  };

  const getSpaPartnerNet = (grossTotal: number) =>
    Math.round(grossTotal * (spaRule.partnerSharePct / 100) * 100) / 100;

  const partnerTotalEarnings = useMemo(
    () =>
      syncedBookings
        .filter((b) => b.status !== 'cancelled')
        .reduce((sum, b) => sum + getSpaPartnerNet(b.total), 0),
    [syncedBookings, spaRule.partnerSharePct]
  );

  const spaBackRef = useRef({
    bottomTab,
    hasBookingTreatment: false,
    showSpaHomeBranchesMap,
    expandedMapBookingId,
    paymentModalOpen: false,
    isPartner: Boolean(session.activeRole === 'partner' && session.partnersByService.spa),
  });
  spaBackRef.current = {
    bottomTab,
    hasBookingTreatment: Boolean(bookingTreatment),
    showSpaHomeBranchesMap,
    expandedMapBookingId,
    paymentModalOpen: Boolean(paymentModalOrder),
    isPartner: Boolean(session.activeRole === 'partner' && session.partnersByService.spa),
  };

  const handleSpaBack = useCallback(() => {
    const st = spaBackRef.current;
    if (st.paymentModalOpen) {
      setPaymentModalOrder(null);
      return;
    }
    if (st.hasBookingTreatment) {
      setBookingTreatment(null);
      return;
    }
    if (st.showSpaHomeBranchesMap) {
      setShowSpaHomeBranchesMap(false);
      return;
    }
    if (st.expandedMapBookingId) {
      setExpandedMapBookingId(null);
      return;
    }
    while (spaTabHistRef.current.length > 0) {
      const prev = spaTabHistRef.current.pop();
      if (prev && prev !== st.bottomTab) {
        spaSkipHistRef.current = true;
        setBottomTab(prev);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    if (st.bottomTab !== 'home') {
      spaSkipHistRef.current = true;
      setBottomTab('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    onBack();
  }, [onBack]);

  useEffect(() => {
    const onHwBack = (e: Event) => {
      if (spaBackRef.current.isPartner) return;
      e.preventDefault();
      handleSpaBack();
    };
    window.addEventListener('sc-hardware-back', onHwBack);
    return () => window.removeEventListener('sc-hardware-back', onHwBack);
  }, [handleSpaBack]);

  if (session.activeRole === 'partner' && session.partnersByService.spa) {
    return (
      <PartnerAccountShell
        serviceId="spa"
        serviceTitle={service.title}
        session={session}
        onBack={onBack}
        onOrderConfirmed={onOrderConfirmed}
        theme="light"
      />
    );
  }

  return (
    <div className="spa-light-scope min-h-[100dvh] w-full overflow-x-clip flex flex-col bg-white text-slate-950 relative">
      {/* Top Header: LEFT = SPA CENTER, RIGHT = Home Service */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-xs pt-safe">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <SubAppMenuButton
              currentServiceId="spa"
              onGoHome={handleSpaBack}
              variant="light"
            />
            <h1
              className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950 uppercase truncate"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              SPA CENTER
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              setVisitMode('at-home');
              setBookingTreatment(null);
              setBookingSuccess(null);
              setSelectedCategory('All');
              setWingFilter('All');
              setBottomTab('service');
            }}
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-primary-container hover:bg-primary-container/90 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-md shadow-primary-container/25 shrink-0 cursor-pointer transition-colors"
            style={{ fontFamily: 'Space Grotesk, sans-serif' }}
          >
            <span>Home Service</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-4 pt-1.5 pb-24 space-y-2.5">
        {bottomTab === 'home' && (() => {
          const moroccanItem =
            allTreatments.find((t) => t.name.toLowerCase().includes('moroccan')) ??
            allTreatments[0];

          const marqueeItems =
            allTreatments.length > 0
              ? allTreatments
              : SPA_TREATMENTS;

          type HomePhotoTile = {
            id: string;
            title: string;
            imageUrl: string;
            icon: string;
            iconBgClass: string;
            onOpen: () => void;
          };

          const basePatternTiles: HomePhotoTile[] = [
            // Row 1 (2 Small): Massage & Relaxation | Hair & Beard Grooming
            {
              id: 'tile-cat-massage',
              title: 'Massage & Relaxation',
              imageUrl: SPA_IMAGES.massage,
              icon: 'spa',
              iconBgClass: 'bg-emerald-600 text-white',
              onOpen: () => {
                setSelectedCategory('Massage & Relaxation');
                setBottomTab('service');
              },
            },
            {
              id: 'tile-cat-hair',
              title: 'Hair & Beard Grooming',
              imageUrl: SPA_IMAGES.salon,
              icon: 'content_cut',
              iconBgClass: 'bg-amber-600 text-white',
              onOpen: () => {
                setSelectedCategory('Hair & Beard Grooming');
                setBottomTab('service');
              },
            },
            // Row 2 (1 Large Full Width): Facial & Skincare
            {
              id: 'tile-cat-facial-large',
              title: 'Facial & Skincare',
              imageUrl: SPA_IMAGES.facial,
              icon: 'face_retouching_natural',
              iconBgClass: 'bg-teal-600 text-white',
              onOpen: () => {
                setSelectedCategory('Facial & Skincare');
                setBottomTab('service');
              },
            },
            // Row 3 (2 Small): At-Home Salon Visits | Moroccan Bath
            {
              id: 'tile-cat-athome',
              title: 'At-Home Salon Visits',
              imageUrl: SPA_IMAGES.heroLounge,
              icon: 'home',
              iconBgClass: 'bg-orange-500 text-white',
              onOpen: () => {
                setVisitMode('at-home');
                setSelectedCategory('At-Home Salon Visits');
                setBottomTab('service');
              },
            },
            {
              id: 'tile-moroccan-bath',
              title: 'Moroccan Bath',
              imageUrl: moroccanItem?.imageUrl || SPA_IMAGES.heroLounge,
              icon: 'hot_tub',
              iconBgClass: 'bg-amber-700 text-white',
              onOpen: () => {
                if (moroccanItem) {
                  openTreatmentBooking(moroccanItem);
                } else {
                  setBottomTab('service');
                }
              },
            },
            // Row 4 (1 Large Full Width): Top Spa Center
            {
              id: 'tile-top-branch-large',
              title: allBranches[0]?.name || 'Serenity Royal Spa & Hammam',
              imageUrl: allBranches[0]?.imageUrl || SPA_IMAGES.heroLounge,
              icon: 'diamond',
              iconBgClass: 'bg-[#00A651] text-white',
              onOpen: () => {
                if (allBranches[0]) setSelectedBranchId(allBranches[0].id);
                setVisitMode('in-center');
                setSelectedCategory('All');
                setBottomTab('service');
              },
            },
          ];

          const extraIconCycle = [
            { icon: 'self_improvement', iconBgClass: 'bg-emerald-600 text-white' },
            { icon: 'water_drop', iconBgClass: 'bg-teal-600 text-white' },
            { icon: 'auto_awesome', iconBgClass: 'bg-amber-600 text-white' },
            { icon: 'spa', iconBgClass: 'bg-orange-500 text-white' },
          ];

          // Additional repeating groups (2 Small -> 1 Large) from treatments & centers
          const extraTreatmentTiles: HomePhotoTile[] = allTreatments
            .filter((t) => t.id !== moroccanItem?.id)
            .slice(0, 6)
            .map((t, idx) => ({
              id: `tile-treat-${t.id}`,
              title: cleanSpaServiceTitle(t.name),
              imageUrl: t.imageUrl,
              icon: extraIconCycle[idx % extraIconCycle.length].icon,
              iconBgClass: extraIconCycle[idx % extraIconCycle.length].iconBgClass,
              onOpen: () => openTreatmentBooking(t),
            }));

          const extraBranchTiles: HomePhotoTile[] = allBranches.slice(1, 3).map((b, idx) => ({
            id: `tile-branch-${b.id}`,
            title: b.name,
            imageUrl: b.imageUrl,
            icon: idx % 2 === 0 ? 'location_city' : 'workspace_premium',
            iconBgClass: idx % 2 === 0 ? 'bg-amber-700 text-white' : 'bg-emerald-700 text-white',
            onOpen: () => {
              setSelectedBranchId(b.id);
              setVisitMode('in-center');
              setSelectedCategory('All');
              setBottomTab('service');
            },
          }));

          const combinedExtras: HomePhotoTile[] = [];
          for (let i = 0; i < extraTreatmentTiles.length; i += 2) {
            if (extraTreatmentTiles[i] && extraTreatmentTiles[i + 1]) {
              combinedExtras.push(extraTreatmentTiles[i], extraTreatmentTiles[i + 1]);
              const largeTile =
                extraBranchTiles[Math.floor(i / 2)] || extraTreatmentTiles[i + 2];
              if (largeTile) combinedExtras.push(largeTile);
            }
          }

          const orderedTiles = [...basePatternTiles, ...combinedExtras];
          const patternGroups: Array<
            | { kind: 'pair'; left: HomePhotoTile; right: HomePhotoTile }
            | { kind: 'large'; item: HomePhotoTile }
          > = [];
          for (let idx = 0; idx < orderedTiles.length; idx += 3) {
            const a = orderedTiles[idx];
            const b = orderedTiles[idx + 1];
            const c = orderedTiles[idx + 2];
            if (a && b) {
              patternGroups.push({ kind: 'pair', left: a, right: b });
            } else if (a) {
              patternGroups.push({ kind: 'large', item: a });
            }
            if (c) {
              patternGroups.push({ kind: 'large', item: c });
            }
          }

          return (
            <div className="space-y-4">
              {/* Full-Fit Spa Service Photos Showcase Banner */}
              {spaBanner.enabled && activeSpaSlide && (
                <section aria-label="Spa Service Photo Gallery" className="w-full">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSelectedCategory(activeSpaSlide.category);
                      setBottomTab('service');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        setSelectedCategory(activeSpaSlide.category);
                        setBottomTab('service');
                      }
                    }}
                    className="relative w-full h-auto rounded-2xl overflow-hidden border border-outline-variant/40 bg-surface-container-lowest shadow-md cursor-pointer"
                  >
                    <ResilientImage
                      src={activeSpaSlide.src}
                      alt={activeSpaSlide.alt}
                      className="w-full h-auto max-h-[460px] object-contain mx-auto block"
                      fallbackGradient="from-emerald-950 to-slate-900"
                      fallbackIcon="spa"
                      fallbackLabel={activeSpaSlide.category}
                    />
                    {spaHomeServiceSlides.length > 1 && (
                      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-xs">
                        {spaHomeServiceSlides.map((slide, idx) => (
                          <button
                            key={slide.id}
                            type="button"
                            aria-label={`View spa service photo ${idx + 1}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSpaBannerIdx(idx);
                            }}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              idx === safeSpaBannerIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/50'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Continuous Scrolling Service Name Ticker (Premium Beige / Gold Strip) */}
              <section
                aria-label="Scrolling Spa Services"
                className="w-full overflow-hidden rounded-2xl bg-gradient-to-r from-[#F5E6C8] via-[#EEDCB4] to-[#E8D5A8] border border-[#D4B97E] py-3 shadow-md"
              >
                <div className="spa-service-ticker-track">
                  {[...marqueeItems, ...marqueeItems].map((item, idx) => {
                    const dotColors = [
                      'bg-[#00A651]',
                      'bg-[#D97706]',
                      'bg-[#92400E]',
                      'bg-[#0F766E]',
                    ];
                    const dotColor = dotColors[idx % dotColors.length];
                    return (
                      <button
                        key={`${item.id}-${idx}`}
                        type="button"
                        onClick={() => openTreatmentBooking(item)}
                        className="inline-flex items-center gap-2.5 px-3.5 text-xs sm:text-sm font-extrabold text-[#2B1D0E] hover:text-[#006837] whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <span className={`w-2 h-2 rounded-full ${dotColor} shrink-0 shadow-xs`} />
                        <span>{cleanSpaServiceTitle(item.name)}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Editorial Home Photo Grid: Repeating 2 Small -> 1 Large Full-Width Pattern */}
              <section aria-label="Spa Visual Showcase" className="space-y-3.5">
                {patternGroups.map((group, gIdx) =>
                  group.kind === 'pair' ? (
                    <div key={`pair-${gIdx}`} className="grid grid-cols-2 gap-3 items-stretch">
                      {[group.left, group.right].map((tile) => (
                        <button
                          key={tile.id}
                          type="button"
                          onClick={tile.onOpen}
                          className="group w-full h-full rounded-2xl overflow-hidden border border-[#E6D3A7] hover:border-[#C9A96E] bg-[#FFF8E7] text-left cursor-pointer shadow-md hover:shadow-lg transition-all flex flex-col p-0"
                        >
                          <div className="w-full aspect-[4/3] bg-[#EFE2C6] overflow-hidden shrink-0">
                            <ResilientImage
                              src={tile.imageUrl}
                              alt={tile.title}
                              className="w-full h-full object-cover object-center block group-hover:scale-[1.03] transition-transform duration-300"
                              fallbackGradient="from-[#F5E6C8] to-[#E8D5A8]"
                              fallbackIcon="spa"
                              fallbackLabel={tile.title}
                            />
                          </div>
                          <div className="w-full flex-1 px-3 py-3 bg-[#FFF8E7] border-t border-[#EBDAB2] flex items-center gap-2">
                            <span
                              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${tile.iconBgClass}`}
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                {tile.icon}
                              </span>
                            </span>
                            <div
                              className="text-xs sm:text-sm font-extrabold text-[#2B1D0E] leading-snug line-clamp-2"
                              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                            >
                              {cleanSpaServiceTitle(tile.title)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button
                      key={`large-${group.item.id}-${gIdx}`}
                      type="button"
                      onClick={group.item.onOpen}
                      className="group w-full rounded-2xl overflow-hidden border border-[#E6D3A7] hover:border-[#C9A96E] bg-[#FFF8E7] text-left cursor-pointer shadow-md hover:shadow-lg transition-all flex flex-col p-0"
                    >
                      <div className="w-full aspect-[16/9] bg-[#EFE2C6] overflow-hidden shrink-0">
                        <ResilientImage
                          src={group.item.imageUrl}
                          alt={group.item.title}
                          className="w-full h-full object-cover object-center block group-hover:scale-[1.02] transition-transform duration-300"
                          fallbackGradient="from-[#F5E6C8] via-[#EEDCB4] to-[#E8D5A8]"
                          fallbackIcon="spa"
                          fallbackLabel={group.item.title}
                        />
                      </div>
                      <div className="w-full px-4 py-3.5 sm:px-5 bg-[#FFF8E7] border-t border-[#EBDAB2] flex items-center gap-3">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${group.item.iconBgClass}`}
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            {group.item.icon}
                          </span>
                        </span>
                        <div
                          className="text-base sm:text-xl font-extrabold text-[#2B1D0E] leading-tight"
                          style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                        >
                          {cleanSpaServiceTitle(group.item.title)}
                        </div>
                      </div>
                    </button>
                  )
                )}
              </section>
            </div>
          );
        })()}
        {bottomTab === 'service' && bookingSuccess && (
          <section className="rounded-2xl bg-slate-50 border border-emerald-400 p-5 sm:p-6 space-y-5 shadow-md">
            <div className="flex flex-col items-center text-center space-y-2.5">
              <div className="w-16 h-16 rounded-full bg-emerald-100 border-2 border-emerald-500 flex items-center justify-center text-emerald-700">
                <span className="material-symbols-outlined text-[36px]">check_circle</span>
              </div>
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-700">
                {bookingSuccess.paymentMethod === 'Cash'
                  ? 'Confirmed - Pay Cash After Service'
                  : 'Booking Confirmed · Spa Center Notified'}
              </span>
              <h2
                className="text-xl sm:text-2xl font-extrabold text-slate-950"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                Booking ID #{bookingSuccess.id}
              </h2>
              <p className="text-xs text-slate-600 max-w-md">
                {bookingSuccess.paymentMethod === 'Cash'
                  ? `Cash Booking confirmed! Spa Center & Therapist notified: "Cash Booking - Collect ${formatPrice(bookingSuccess.total)} After Service".`
                  : 'Your appointment has been sent to the Spa Center and added to your Orders tab for live tracking.'}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 text-xs">
              {bookingSuccess.items[0]?.imageUrl && (
                <div className="w-full rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center">
                  <ResilientImage
                    src={bookingSuccess.items[0].imageUrl}
                    alt={bookingSuccess.items[0].name}
                    className="w-full h-auto max-h-[380px] object-contain mx-auto block"
                    fallbackGradient="from-emerald-100 via-teal-100 to-slate-200"
                    fallbackIcon="spa"
                    fallbackLabel={bookingSuccess.items[0].name}
                  />
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <span className="text-slate-600">Service</span>
                <span className="font-bold text-slate-950 text-right">
                  {bookingSuccess.items.map((i) => `${i.name} (${i.duration})`).join(', ')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Date &amp; Time</span>
                <span className="font-bold text-slate-950 text-right">
                  {bookingSuccess.dateLabel} · {bookingSuccess.timeSlot}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Mode</span>
                <span className="font-bold text-primary text-right">
                  {bookingSuccess.visitMode === 'at-home' ? 'At-Home Visit' : 'In-Center Lounge'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Therapist</span>
                <span className="font-bold text-slate-950 text-right">
                  {bookingSuccess.specialistName} ({bookingSuccess.specialistGenderPref})
                </span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-600 shrink-0">Location</span>
                <span className="font-semibold text-slate-950 text-right">{bookingSuccess.address}</span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <span className="text-slate-600">
                  {bookingSuccess.paymentMethod === 'Cash'
                    ? 'Payment (Cash After Service)'
                    : `Payment (${bookingSuccess.paymentMethod})`}
                </span>
                <span className="text-base font-extrabold text-secondary tabular-nums">
                  {formatPrice(bookingSuccess.total)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setBookingSuccess(null);
                  setBottomTab('order');
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-primary-container hover:bg-primary-container/90 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                <span>View in Order Tab</span>
              </button>
              <button
                type="button"
                onClick={() => setInvoiceBill(buildSpaBillData(bookingSuccess))}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                <span>Bill / Print Invoice</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadReceipt(bookingSuccess)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-secondary text-slate-900 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                <span>PDF Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBookingSuccess(null);
                  setBookingTreatment(null);
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-primary-container text-slate-700 hover:text-slate-950 text-xs font-bold cursor-pointer"
              >
                Back to All Services
              </button>
            </div>
          </section>
        )}

        {bottomTab === 'service' && !bookingSuccess && bookingTreatment && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setBookingTreatment(null);
                  setBookingError(null);
                }}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-xl bg-slate-100 border border-slate-300 hover:border-primary-container text-slate-900 text-xs font-bold cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                <span>Back to All Services</span>
              </button>
              <span className="text-xs font-bold text-secondary">
                {selectedFlag} {selectedCurrency}
              </span>
            </div>

            {/* Selected Service Detail Card (Full Edge-to-Edge 16:9 Photo + Cream Price Area) */}
            <section className="rounded-2xl overflow-hidden bg-[#FFF8E7] border border-[#E6D3A7] shadow-md">
              <div className="flex flex-col">
                <div className="relative w-full aspect-[16/9] overflow-hidden bg-[#EFE2C6] m-0 p-0">
                  <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#1E293B]/90 text-[10px] font-bold text-white shadow">
                      {bookingTreatment.duration}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-[10px] font-extrabold text-[#2B1D0E] shadow">
                      {bookingTreatment.wing === 'Gents' ? 'Men / Gents' : bookingTreatment.wing}
                    </span>
                  </div>
                  <ResilientImage
                    src={bookingTreatment.imageUrl}
                    alt={bookingTreatment.name}
                    className="w-full h-full object-cover object-center block"
                    fallbackGradient="from-emerald-950 via-teal-900 to-slate-900"
                    fallbackIcon="spa"
                    fallbackLabel={bookingTreatment.category}
                  />
                </div>
                <div className="bg-[#FFF8E7] border-t border-[#E6D3A7] p-4 space-y-2.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B4F35] font-bold">
                      <span>
                        {bookingTreatment.category} · {bookingTreatment.duration} ·{' '}
                        {bookingTreatment.wing === 'Gents' ? 'Men / Gents' : bookingTreatment.wing}
                      </span>
                      <span className="text-[#92400E] shrink-0">
                        ★ {bookingTreatment.rating} ({bookingTreatment.reviewsCount})
                      </span>
                    </div>
                    <h2
                      className="text-lg sm:text-xl font-extrabold text-[#2B1D0E] mt-1"
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      {cleanSpaServiceTitle(bookingTreatment.name)}
                    </h2>
                    <p className="text-xs text-[#5C3D22] mt-1 leading-relaxed">
                      {bookingTreatment.description}
                    </p>
                    <div className="mt-2 text-[11px] font-medium text-[#6B4F35]">
                      Includes: {bookingTreatment.inclusions.join(' · ')}
                    </div>
                  </div>
                  <div className="pt-2.5 border-t border-[#E6D3A7] flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#6B4F35]">
                      Session Price · {bookingTreatment.duration}
                    </span>
                    <span
                      className="text-lg font-extrabold text-[#3B2314] tabular-nums"
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      {formatPrice(bookingTreatment.priceAmount)}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Direct Booking Flow Form */}
            <form onSubmit={handleConfirmBooking} className="space-y-4">
              {/* 1. At-Home vs In-Center */}
              <section className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-4 space-y-3">
                <h3
                  className="text-xs sm:text-sm font-bold text-slate-950 uppercase tracking-wide"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  1. Choose Visit Type
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {bookingTreatment.modes.includes('in-center') && (
                    <button
                      type="button"
                      onClick={() => setVisitMode('in-center')}
                      className={`p-3 rounded-2xl text-left transition-all cursor-pointer flex items-start gap-2.5 bg-gradient-to-br from-pink-600 via-pink-500 to-fuchsia-600 text-white ${
                        visitMode === 'in-center'
                          ? 'border-2 border-white ring-2 ring-pink-200/80 shadow-lg opacity-100'
                          : 'border border-pink-300/40 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          visitMode === 'in-center'
                            ? 'bg-white text-pink-600 shadow-sm'
                            : 'bg-white/20 text-white'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[20px]">storefront</span>
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-white leading-tight">
                          In-Center Lounge
                        </div>
                        <div className="text-[10px] sm:text-[11px] text-white/90 mt-0.5 leading-snug">
                          Private suites · Complimentary prep
                        </div>
                      </div>
                    </button>
                  )}

                  {bookingTreatment.modes.includes('at-home') && (
                    <button
                      type="button"
                      onClick={() => setVisitMode('at-home')}
                      className={`p-3 rounded-2xl text-left transition-all cursor-pointer flex items-start gap-2.5 bg-gradient-to-br from-orange-600 via-orange-500 to-rose-400 text-white ${
                        visitMode === 'at-home'
                          ? 'border-2 border-white ring-2 ring-orange-200/75 shadow-lg opacity-100'
                          : 'border border-orange-200/40 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          visitMode === 'at-home'
                            ? 'bg-white text-orange-600 shadow-sm'
                            : 'bg-white/20 text-white'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[20px]">home</span>
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-white leading-tight">
                          At-Home Service
                        </div>
                        <div className="text-[10px] sm:text-[11px] text-white/90 mt-0.5 leading-snug">
                          Doorstep visit · +{formatPrice(HOME_VISIT_KIT_FEE)} kit
                        </div>
                      </div>
                    </button>
                  )}
                </div>

                {/* Address (At-Home) OR Branch (In-Center) */}
                {visitMode === 'at-home' ? (
                  <div className="space-y-2 pt-2 border-t border-surface-container-highest">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="spaBookingAddress"
                        className="text-xs font-bold text-slate-900"
                      >
                        Home / Hotel Address
                      </label>
                      <button
                        type="button"
                        onClick={handleUseCurrentLocation}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">my_location</span>
                        <span>{locatingGps ? 'Locating...' : 'Use GPS Location'}</span>
                      </button>
                    </div>
                    <input
                      id="spaBookingAddress"
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Villa / Apartment / Hotel Room No. & Area"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-950 placeholder-slate-400 focus:outline-none focus:border-primary-container"
                    />
                    {(() => {
                      const homeCoords =
                        spaGpsCoords ||
                        resolveEntityCoords({
                          countryCode: selectedCountry.code,
                          countryName: selectedCountry.name,
                        });
                      return (
                        <LocationPinCard
                          apiKey={mapsConfig.apiKey}
                          quotaExceeded={mapsConfig.quotaExceeded}
                          lat={homeCoords.lat}
                          lng={homeCoords.lng}
                          title="At-Home Visit Pin"
                          address={address || `${selectedCountry.name}`}
                          region={selectedCountry.code}
                          heightClass="h-40"
                          interactivePinSelect
                          onPinChange={(next) => {
                            setSpaGpsCoords(next);
                            setAddress(
                              `GPS Pin (${next.lat.toFixed(4)}, ${next.lng.toFixed(4)}) · ${selectedCountry.name}`
                            );
                          }}
                        />
                      );
                    })()}
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200">
                    <div className="text-xs font-bold text-slate-950">Select Spa Center Branch</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {effectiveBranches.map((branch) => {
                        const active = selectedBranchId === branch.id;
                        const promo = getNewBusinessPromoStatus(branch);
                        return (
                          <button
                            key={branch.id}
                            type="button"
                            onClick={() => setSelectedBranchId(branch.id)}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              active
                                ? 'bg-white border-secondary shadow-sm ring-1 ring-secondary/30'
                                : promo.isFeatured
                                  ? 'bg-emerald-50 border-emerald-400 hover:border-emerald-500'
                                  : 'bg-white border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-slate-950 leading-snug truncate">
                                {branch.name}
                              </span>
                              <span className="text-[10px] font-bold text-secondary shrink-0">
                                ★ {branch.rating}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 mt-1">
                              {branch.area} · {branch.distance}
                            </div>
                            <div className="text-[10px] text-emerald-700 font-semibold mt-1">
                              {branch.hours}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {selectedBranch && (() => {
                      const matchedProv = panel.providers.find(
                        (p) =>
                          p.id === selectedBranch.id ||
                          p.name.toLowerCase() === selectedBranch.name.toLowerCase()
                      );
                      const brCoords = resolveEntityCoords({
                        lat: matchedProv?.lat,
                        lng: matchedProv?.lng,
                        liveLocation: matchedProv?.registrationProfile?.liveLocation,
                        mapPin: matchedProv?.registrationProfile?.mapPin,
                        countryCode: selectedCountry.code,
                        countryName: selectedCountry.name,
                        city: matchedProv?.city,
                        area: selectedBranch.area,
                      });
                      return (
                        <LocationPinCard
                          apiKey={mapsConfig.apiKey}
                          quotaExceeded={mapsConfig.quotaExceeded}
                          lat={brCoords.lat}
                          lng={brCoords.lng}
                          title={selectedBranch.name}
                          address={`${selectedBranch.area} · ${selectedBranch.hours}`}
                          region={selectedCountry.code}
                          heightClass="h-40"
                        />
                      );
                    })()}
                  </div>
                )}
              </section>

              {/* 2. Select Date & Time (Free Customer Choice) */}
              <section className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3
                      className="text-xs sm:text-sm font-bold text-slate-950 uppercase tracking-wide"
                      style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                    >
                      2. Select Date &amp; Time
                    </h3>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Pick any date first, then choose any open time slot below.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-2.5 py-1.5 text-[11px] font-bold text-secondary cursor-pointer">
                    <span className="material-symbols-outlined text-[15px]">calendar_month</span>
                    <span>Calendar:</span>
                    <input
                      type="date"
                      min={upcomingDays[0]?.id}
                      value={selectedDayId}
                      onChange={(e) => {
                        if (e.target.value) setSelectedDayId(e.target.value);
                      }}
                      className="bg-transparent text-slate-950 text-[11px] font-bold focus:outline-none cursor-pointer"
                    />
                  </label>
                </div>

                {/* Date Selection (Date only — Next 14 Days) */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  {upcomingDays.map((day) => {
                    const active = selectedDayId === day.id;
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => setSelectedDayId(day.id)}
                        className={`min-h-[46px] px-3.5 py-1.5 rounded-xl border text-center shrink-0 cursor-pointer transition-colors ${
                          active
                            ? 'bg-primary-container border-primary-container text-white shadow'
                            : 'bg-white border-slate-200 text-slate-700 hover:text-slate-950 hover:border-slate-400'
                        }`}
                      >
                        <div className="text-[11px] font-bold leading-tight">{day.label}</div>
                        <div className="text-[10px] opacity-85">{day.sub}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Time Selection (Independent Custom Grid 09:00 AM - 09:00 PM) */}
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-slate-950">
                      Select Time for {selectedDayObj.label}, {selectedDayObj.sub}
                    </span>
                    <span className="font-extrabold text-secondary">{selectedTimeSlot}</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                    {timeSlotList.map((slot) => {
                      const unavailableReason = bookedSlotReasonMap.get(slot);
                      const isDisabled = Boolean(unavailableReason);
                      const active = !isDisabled && selectedTimeSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => {
                            if (!isDisabled) setSelectedTimeSlot(slot);
                          }}
                          className={`min-h-[42px] px-2 py-1.5 rounded-xl text-[11px] font-bold border transition-colors flex flex-col items-center justify-center ${
                            isDisabled
                              ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-70'
                              : active
                                ? 'bg-secondary border-secondary text-white shadow cursor-pointer'
                                : 'bg-white border-slate-200 text-slate-900 hover:border-secondary/60 cursor-pointer'
                          }`}
                        >
                          <span className={isDisabled ? 'line-through' : ''}>{slot}</span>
                          {isDisabled && (
                            <span className="text-[9px] font-semibold text-slate-500 leading-tight">
                              {unavailableReason}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 3. Select Therapist (Male / Female) & Preferences */}
              <section className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    className="text-xs sm:text-sm font-bold text-slate-950 uppercase tracking-wide"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    3. Select Therapist &amp; Session Setup
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['Any', 'Female', 'Male', 'Shemale / Other'] as const).map((pref) => (
                      <button
                        key={pref}
                        type="button"
                        onClick={() => handleGenderPrefChange(pref)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          specialistGenderPref === pref
                            ? 'bg-primary-container border-primary-container text-white'
                            : 'bg-surface-container-lowest border-surface-container-highest text-tertiary'
                        }`}
                      >
                        {pref === 'Any' ? 'Any Gender' : pref}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availableSpecialists.map((spec) => {
                    const active = selectedSpecialist.id === spec.id;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => setSelectedSpecialistId(spec.id)}
                        className={`p-2.5 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                          active
                            ? 'bg-surface-container-lowest border-primary-container'
                            : 'bg-surface-container-low border-surface-container-highest'
                        }`}
                      >
                        {spec.photoUrl ? (
                          <img
                            src={spec.photoUrl}
                            alt={spec.name}
                            className="w-10 h-10 rounded-full object-cover border border-primary-container/50 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-primary-container/20 border border-primary-container/40 flex items-center justify-center text-xs font-bold text-primary shrink-0">
                            {spec.name
                              .split(' ')
                              .slice(0, 2)
                              .map((w) => w[0])
                              .join('')}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-slate-950 truncate">
                              {spec.name}
                            </span>
                            <span className="text-[10px] font-bold text-secondary shrink-0">
                              ★ {spec.rating}
                            </span>
                          </div>
                          <div className="text-[10px] text-primary truncate">
                            {spec.role} · {spec.gender}
                          </div>
                          <div className="text-[10px] text-tertiary mt-0.5 line-clamp-1">
                            {spec.experience} · {spec.languages}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-surface-container-highest">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-tertiary">
                      Pressure Level
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['Light', 'Medium', 'Firm'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setPressure(lvl)}
                          className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            pressure === lvl
                              ? 'bg-primary-container border-primary-container text-white'
                              : 'bg-surface-container-lowest border-surface-container-highest text-tertiary'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="spaAromaSelect"
                      className="block text-[11px] font-semibold text-tertiary"
                    >
                      Essential Oil &amp; Scent
                    </label>
                    <select
                      id="spaAromaSelect"
                      value={aromaOil}
                      onChange={(e) => setAromaOil(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-950 focus:outline-none focus:border-primary-container"
                    >
                      {SPA_AROMA_OILS.map((oil) => (
                        <option key={oil} value={oil}>
                          {oil}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Special requests (allergy notes, gate code, quiet suite)..."
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-950 placeholder-slate-400 focus:outline-none focus:border-primary-container"
                />
              </section>

              {/* 4. Direct Payment Options & Confirm */}
              <section className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h3
                    className="text-xs sm:text-sm font-bold text-slate-950 uppercase tracking-wide"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    4. Payment Method &amp; Confirm
                  </h3>
                  {balanceVisibility.showCustomerBalance && (
                    <span className="text-xs font-bold text-secondary">
                      Your Balance: {formatPrice(walletBalance)}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(['Card', 'Wallet', 'Company Bank', 'Mobile Pay', 'Global Bank'] as const)
                    .filter((pm) => globalBankEnabled || pm !== 'Global Bank')
                    .map((pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(pm);
                          setBookingError(null);
                        }}
                        className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                          paymentMethod === pm
                            ? 'bg-secondary border-secondary text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:text-slate-950 hover:border-slate-400'
                        }`}
                      >
                        {pm === 'Card'
                          ? 'Card / Apple Pay'
                          : pm === 'Wallet'
                            ? 'Smart Wallet'
                            : pm}
                      </button>
                    ))}
                </div>

                {spaRule.codAllowed && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('Cash');
                      setBookingError(null);
                    }}
                    className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer transition-all ${
                      paymentMethod === 'Cash'
                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-md'
                        : 'bg-white border-emerald-400 text-slate-950 hover:border-emerald-600'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="material-symbols-outlined text-[20px]">payments</span>
                      <div>
                        <div className="text-xs sm:text-sm font-extrabold">
                          Cash Payment / Pay Cash
                        </div>
                        <div
                          className={`text-[10px] ${
                            paymentMethod === 'Cash' ? 'text-emerald-50 font-semibold' : 'text-slate-600'
                          }`}
                        >
                          Pay cash directly after your {visitMode === 'at-home' ? 'At-Home' : 'In-Center'} service · No card needed
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-extrabold shrink-0">
                      {paymentMethod === 'Cash' ? 'Selected ✓' : 'Select'}
                    </span>
                  </button>
                )}

                {paymentMethod === 'Cash' && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2.5 text-[11px] text-emerald-900 space-y-1">
                    <div className="font-extrabold text-emerald-950">
                      Confirmed Instantly — Pay Cash After Service
                    </div>
                    <div>
                      Your booking confirms immediately without online payment. Pay{' '}
                      <strong className="text-emerald-950">{formatPrice(totalBill)}</strong> in cash
                      once your Spa session is complete.
                    </div>
                  </div>
                )}

                {(paymentMethod === 'Company Bank' ||
                  paymentMethod === 'Mobile Pay' ||
                  paymentMethod === 'Global Bank') && (
                  <div className="rounded-xl bg-purple-50 border border-purple-300 px-3 py-2.5 text-[11px] text-purple-900 space-y-1">
                    <div className="font-extrabold text-purple-950">
                      {countryPay.flag} {countryPay.countryName} ({countryPay.currencyCode}) · Transfer Details
                    </div>
                    <div>
                      <strong>Banks:</strong> {countryPay.bankNames.join(', ')} ·{' '}
                      <strong>Mobile Pay:</strong> {countryPay.mobileNames.join(', ')}
                    </div>
                    <div className="text-[10px] text-purple-800">
                      You can upload your payment screenshot right after confirmation in the Order tab.
                    </div>
                  </div>
                )}

                {/* Totals */}
                <div className="space-y-1.5 text-xs pt-1">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>{bookingTreatment.name} ({bookingTreatment.duration})</span>
                    <span className="text-slate-950 font-semibold tabular-nums">
                      {formatPrice(subtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>
                      {visitMode === 'at-home'
                        ? 'Sanitized Home Kit & Travel'
                        : 'Private Suite Preparation'}
                    </span>
                    <span className="text-slate-950 font-semibold tabular-nums">
                      {visitMode === 'in-center' ? 'Complimentary' : formatPrice(serviceFee)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm font-bold">
                    <span className="text-slate-950">
                      {paymentMethod === 'Cash' ? 'Total Payable After Service' : 'Total Payable'}
                    </span>
                    <span className="text-secondary text-base tabular-nums">
                      {formatPrice(totalBill)}
                    </span>
                  </div>
                </div>

                {bookingError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2.5 text-xs text-rose-800 flex items-center justify-between gap-2 flex-wrap font-semibold">
                    <span>{bookingError}</span>
                    {paymentMethod === 'Wallet' && (
                      <button
                        type="button"
                        onClick={() => setBottomTab('wallet')}
                        className="px-3 py-1 rounded-lg bg-secondary text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        Top Up Wallet →
                      </button>
                    )}
                  </div>
                )}

                <CustomerRangeDebugBanner
                  serviceId="spa"
                  countryCode={session.customer?.countryCode || selectedCountry.code}
                  city={selectedBranch.area}
                  address={
                    visitMode === 'in-center'
                      ? `${selectedBranch.name} (${selectedBranch.area})`
                      : address.trim() || 'Confirmed Home Address'
                  }
                  preferredPartnerId={partnerSession?.id || selectedBranch.id}
                  preferredPartnerName={
                    partnerSession?.name || bookingTreatment.partnerName || selectedBranch.name
                  }
                  specialtyHint={bookingTreatment.name}
                  theme="light"
                />

                <button
                  type="submit"
                  disabled={bookingBusy}
                  aria-busy={bookingBusy}
                  className={`w-full h-12 rounded-xl ${
                    bookingSuccessFlash
                      ? 'sc-btn-success-flash'
                      : 'bg-primary-container hover:bg-primary-container/90'
                  } text-white text-sm font-extrabold shadow-lg shadow-primary-container/30 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60`}
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  {bookingBusy ? (
                    <>
                      <span className="inline-block w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
                      <span>{at.loadingWait}</span>
                    </>
                  ) : bookingSuccessFlash ? (
                    <>
                      <span className="material-symbols-outlined text-[18px]">check_circle</span>
                      <span>{at.bookingConfirmedSuccess}</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {paymentMethod === 'Cash'
                          ? `Confirm Booking (Pay Cash After Service) · ${formatPrice(totalBill)}`
                          : `Pay & Confirm Booking · ${formatPrice(totalBill)}`}
                      </span>
                      <span className="material-symbols-outlined text-[18px]">check_circle</span>
                    </>
                  )}
                </button>
              </section>
            </form>
          </div>
        )}

        {bottomTab === 'service' && !bookingSuccess && !bookingTreatment && (
          <>
            {/* In-Center vs At-Home Toggle */}
            <section className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setVisitMode('in-center')}
                className={`p-3 rounded-2xl text-left transition-all cursor-pointer flex items-start gap-2.5 bg-gradient-to-br from-pink-600 via-pink-500 to-fuchsia-600 text-white ${
                  visitMode === 'in-center'
                    ? 'border-2 border-white ring-2 ring-pink-200/80 shadow-lg opacity-100'
                    : 'border border-pink-300/40 opacity-80 hover:opacity-100'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    visitMode === 'in-center'
                      ? 'bg-white text-pink-600 shadow-sm'
                      : 'bg-white/20 text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">storefront</span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-white leading-tight">
                    In-Center Lounge
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-white/90 mt-0.5 leading-snug">
                    Private suites · Steam &amp; Sauna
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setVisitMode('at-home')}
                className={`p-3 rounded-2xl text-left transition-all cursor-pointer flex items-start gap-2.5 bg-gradient-to-br from-orange-600 via-orange-500 to-rose-400 text-white ${
                  visitMode === 'at-home'
                    ? 'border-2 border-white ring-2 ring-orange-200/75 shadow-lg opacity-100'
                    : 'border border-orange-200/40 opacity-80 hover:opacity-100'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    visitMode === 'at-home'
                      ? 'bg-white text-orange-600 shadow-sm'
                      : 'bg-white/20 text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">home</span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-white leading-tight">
                    At-Home Service
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-white/90 mt-0.5 leading-snug">
                    Sanitized kit · Doorstep visit
                  </div>
                </div>
              </button>
            </section>

            {/* Our Spa Staff & Therapists (Synced from Partner Profile -> My Staff) */}
            {allSpecialists.filter((s) => s.id !== 'spec-auto').length > 0 && (
              <section className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2
                    className="text-xs sm:text-sm font-extrabold text-slate-950 tracking-tight"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    Our Spa Staff &amp; Therapists
                  </h2>
                  <span className="text-[11px] font-bold text-secondary">
                    {allSpecialists.filter((s) => s.id !== 'spec-auto').length} Available
                  </span>
                </div>
                <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {allSpecialists
                    .filter((s) => s.id !== 'spec-auto')
                    .map((spec) => {
                      const active = selectedSpecialist.id === spec.id;
                      return (
                        <button
                          key={`team-${spec.id}`}
                          type="button"
                          onClick={() => {
                            setSpecialistGenderPref(spec.gender);
                            setSelectedSpecialistId(spec.id);
                            onOrderConfirmed(`Preferred therapist set to ${spec.name}`);
                          }}
                          className={`min-w-[168px] max-w-[190px] shrink-0 rounded-xl border p-2.5 text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                            active
                              ? 'bg-white border-secondary shadow-sm'
                              : 'bg-white border-slate-200 hover:border-primary-container/60'
                          }`}
                        >
                          {spec.photoUrl ? (
                            <img
                              src={spec.photoUrl}
                              alt={spec.name}
                              className="w-11 h-11 rounded-full object-cover border border-secondary/60 shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-orange-100 border border-orange-300 flex items-center justify-center text-xs font-extrabold text-primary shrink-0">
                              {spec.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-950 truncate">
                              {spec.name}
                            </div>
                            <div className="text-[10px] text-primary font-semibold truncate">
                              {spec.role}
                            </div>
                            <div className="text-[10px] text-tertiary truncate">
                              {spec.gender} · {spec.experience}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                </div>
              </section>
            )}

            {/* Search + Audience Wing Filter */}
            <section className="space-y-2.5">
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-tertiary text-[18px]">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search massage, hydra facial, haircut, mani-pedi..."
                  className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-3 py-2.5 text-xs text-slate-950 placeholder-slate-400 focus:outline-none focus:border-primary-container"
                />
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2
                  className="text-sm sm:text-base font-extrabold text-slate-950 tracking-tight"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  Spa - Men / Ladies Menu
                </h2>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {(['All', 'Ladies', 'Gents', 'VIP & Couples'] as SpaWingFilter[]).map((wing) => {
                    const active = wingFilter === wing;
                    return (
                      <button
                        key={wing}
                        type="button"
                        onClick={() => setWingFilter(wing)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                          active
                            ? 'bg-secondary border-secondary text-white'
                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950'
                        }`}
                      >
                        {wing === 'All'
                          ? 'All Wings'
                          : wing === 'Gents'
                            ? 'Men / Gents'
                            : `${wing} Wing`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Category Filter */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {customerSpaCategories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                        active
                          ? 'bg-primary-container border-primary-container text-white'
                          : 'bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Clean Menu & Service Grid (Only Name + Price + BOOK — Zero Press Text) */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredTreatments.length === 0 ? (
                <div className="sm:col-span-2 rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center space-y-1.5">
                  <span className="material-symbols-outlined text-[28px] text-slate-400">
                    spa
                  </span>
                  <p className="text-xs text-slate-600">
                    No treatments match this filter. Try switching wing or clearing your search.
                  </p>
                </div>
              ) : (
                filteredTreatments.map((item) => {
                  const promo = getNewBusinessPromoStatus(item);
                  const cleanTitle = cleanSpaServiceTitle(item.name);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl overflow-hidden border transition-all flex flex-col justify-between bg-[#FFF8E7] ${
                        promo.isFeatured
                          ? 'border-emerald-500 shadow-md'
                          : 'border-[#E6D3A7] hover:border-[#FF6B00]/60 shadow-sm'
                      }`}
                    >
                      <div className="relative w-full aspect-[16/9] overflow-hidden bg-[#EFE2C6] m-0 p-0">
                        <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 flex-wrap">
                          {promo.isFeatured && (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-wider shadow">
                              {promo.badgeLabel}
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 rounded-full bg-[#1E293B]/90 text-[10px] font-bold text-white shadow">
                            {item.duration}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-[10px] font-extrabold text-[#2B1D0E] shadow">
                            {item.wing === 'Gents' ? 'Men / Gents' : item.wing}
                          </span>
                        </div>
                        <ResilientImage
                          src={item.imageUrl}
                          alt={cleanTitle}
                          className="w-full h-full object-cover object-center block"
                          fallbackGradient="from-emerald-100 via-teal-100 to-slate-200"
                          fallbackIcon="spa"
                          fallbackLabel={item.category}
                        />
                      </div>

                      <div className="bg-[#FFF8E7] border-t border-[#E6D3A7] p-3.5 flex-1 flex flex-col justify-between gap-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-extrabold text-[#2B1D0E] leading-snug">
                              {cleanTitle}
                            </h3>
                            <div className="text-[11px] font-semibold text-[#6B4F35] mt-0.5">
                              {item.duration} · {item.category}
                            </div>
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-[#E6D3A7]/80 flex items-center justify-between gap-3">
                          <span
                            className="text-base font-extrabold text-[#3B2314] tabular-nums block"
                            style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                          >
                            {formatPrice(item.priceAmount)}
                          </span>

                          <button
                            type="button"
                            onClick={() => openTreatmentBooking(item)}
                            className="min-h-[40px] px-5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-extrabold uppercase tracking-wider shadow-md shadow-orange-500/25 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                            style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                          >
                            BOOK
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </>
        )}

        {bottomTab === 'order' && (() => {
          const spaCounts = {
            total: syncedBookings.length,
            accepted: syncedBookings.filter((b) => b.status !== 'pending' && b.status !== 'cancelled').length,
            pending: syncedBookings.filter((b) => b.status === 'pending').length,
            cancelled: syncedBookings.filter((b) => b.status === 'cancelled').length,
            inProgress: syncedBookings.filter(
              (b) =>
                b.status === 'specialist-assigned' ||
                b.status === 'en-route' ||
                b.status === 'in-session'
            ).length,
          };
          const filteredSpaBookings = syncedBookings.filter((b) => {
            if (customerOrderFilter === 'all') return true;
            if (customerOrderFilter === 'pending') return b.status === 'pending';
            if (customerOrderFilter === 'cancelled') return b.status === 'cancelled';
            if (customerOrderFilter === 'in_progress') {
              return (
                b.status === 'specialist-assigned' ||
                b.status === 'en-route' ||
                b.status === 'in-session'
              );
            }
            return b.status !== 'pending' && b.status !== 'cancelled';
          });

          return (
          <section className="space-y-3">
            <div className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3
                    className="text-sm font-bold text-slate-950"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    SPA Bookings &amp; Live Status
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Only SPA Center &amp; At-Home Salon bookings appear here
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white border border-slate-300 text-[11px] font-bold text-secondary shrink-0">
                  {syncedBookings.length} SPA
                </span>
              </div>
              <BookingStatusFilterBar
                filter={customerOrderFilter}
                onChange={setCustomerOrderFilter}
                counts={spaCounts}
                theme="light"
              />
            </div>

            {syncedBookings.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center space-y-2.5">
                <span className="material-symbols-outlined text-[36px] text-primary">
                  event_available
                </span>
                <h3 className="text-sm font-bold text-slate-950">No Spa Bookings Yet</h3>
                <p className="text-xs text-slate-600 max-w-sm mx-auto">
                  Choose an At-Home Salon Visit or In-Center Luxury Suite from Service to track
                  your live appointment here.
                </p>
                <button
                  type="button"
                  onClick={() => setBottomTab('service')}
                  className="px-4 py-2 rounded-xl bg-primary-container text-white text-xs font-bold cursor-pointer"
                >
                  Browse Spa Menu
                </button>
              </div>
            ) : (
              <>
                <CustomerPaymentProofBox
                  variant="light"
                  serviceId="spa"
                  serviceName="SPA Center + Home"
                  defaultAmount={syncedBookings[0].total}
                  defaultPaymentMethod={syncedBookings[0].paymentMethod}
                  defaultOrderId={syncedBookings[0].id}
                  defaultCustomerName={session.customer?.name}
                  defaultCustomerPhone={session.customer?.mobile}
                  onProofSubmitted={(prf) =>
                    onOrderConfirmed(`Payment Screenshot #${prf.id} sent to Company!`)
                  }
                />
                {filteredSpaBookings.length === 0 ? (
                  <div className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-5 text-center text-xs text-tertiary">
                    No {customerOrderFilter.replace('_', ' ')} SPA bookings yet.
                  </div>
                ) : (
                  filteredSpaBookings.map((booking) => {
                const finRec = finance.orders.find((f) => f.id === booking.id);
                const currentIdx = BOOKING_STEPS.findIndex((s) => s.key === booking.status);
                const fallbackStage = Math.max(
                  0,
                  Math.min(5, currentIdx >= 0 ? currentIdx : booking.status === 'specialist-assigned' ? 1 : 0)
                );
                const effectiveStageIdx =
                  typeof finRec?.flowStageIndex === 'number'
                    ? Math.max(0, Math.min(5, finRec.flowStageIndex))
                    : fallbackStage;
                const isCashBooking = booking.paymentMethod === 'Cash';
                const statusBadgeLabel =
                  booking.status === 'cancelled'
                    ? 'Cancelled'
                    : isCashBooking && effectiveStageIdx === 0
                      ? 'Order Placed · Cash'
                      : SPA_LIVE_TRACKING_STEPS[effectiveStageIdx] || 'Order Placed';
                return (
                  <div
                    key={booking.id}
                    className={`rounded-2xl border p-4 space-y-3 shadow-xs ${
                      booking.status === 'cancelled'
                        ? 'bg-rose-50 border-rose-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-extrabold text-slate-950">#{booking.id}</span>
                        <span className="text-[11px] text-slate-600 ml-2">
                          {booking.visitMode === 'at-home' ? 'At-Home Visit' : 'In-Center Suite'}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                          booking.status === 'cancelled'
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : isCashBooking && (booking.status === 'pending' || booking.status === 'confirmed')
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : booking.status === 'pending'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : booking.status === 'completed' || booking.status === 'confirmed'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : 'bg-orange-100 text-orange-800 border border-orange-300'
                        }`}
                      >
                        {statusBadgeLabel}
                      </span>
                    </div>

                    {booking.status === 'cancelled' && (
                      <div className="rounded-xl bg-rose-100 border border-rose-300 px-3 py-2 text-xs text-rose-800 font-semibold">
                        Booking Cancelled
                        {booking.cancelledBy ? ` (${booking.cancelledBy})` : ''}
                        {booking.cancelReason ? `: ${booking.cancelReason}` : ''}
                      </div>
                    )}

                    {isCashBooking && booking.status !== 'cancelled' && booking.status !== 'completed' && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-[11px] text-emerald-800 font-semibold">
                        Cash Booking — Collect / Pay {formatPrice(booking.total)} After Service
                      </div>
                    )}

                    {!isCashBooking && booking.status === 'pending' && (
                      <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] text-amber-900 font-semibold">
                        Waiting for Spa Center / Specialist to accept your booking.
                      </div>
                    )}

                    {/* SPA 6-Stage Live Tracking Bar */}
                    {(() => {
                      const payBadge = finRec
                        ? getOrderPaymentBadgeType(finRec)
                        : isCashBooking
                          ? 'CASH'
                          : (booking.paymentMethod || '').toLowerCase().includes('card')
                            ? 'CARD'
                            : 'ONLINE';
                      const clearLabel = finRec ? getOrderPaymentClearLabel(finRec) : undefined;
                      return (
                        <LiveOrderTrackingBar
                          compact
                          serviceId="spa"
                          steps={SPA_LIVE_TRACKING_STEPS}
                          stageIndex={effectiveStageIdx}
                          bookingStatus={booking.status === 'cancelled' ? 'cancelled' : finRec?.bookingStatus}
                          collectedPaymentType={payBadge}
                          paymentClearStatus={clearLabel}
                        />
                      );
                    })()}

                    <div className="space-y-2.5 text-xs">
                      {booking.items[0]?.imageUrl && (
                        <div className="w-full rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center">
                          <ResilientImage
                            src={booking.items[0].imageUrl}
                            alt={booking.items[0].name}
                            className="w-full h-auto max-h-[300px] object-contain mx-auto block"
                            fallbackGradient="from-emerald-100 via-teal-100 to-slate-200"
                            fallbackIcon="spa"
                            fallbackLabel={booking.items[0].name}
                          />
                        </div>
                      )}
                      <div className="text-slate-950 font-semibold">
                        {booking.items.map((i) => `${i.qty}x ${i.name} (${i.duration})`).join(', ')}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {booking.dateLabel} · {booking.timeSlot}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-tertiary">
                        <span className="truncate">Location: {booking.address}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMapBookingId((prev) =>
                              prev === booking.id ? null : booking.id
                            )
                          }
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                            expandedMapBookingId === booking.id
                              ? 'bg-primary-container border-primary-container text-white'
                              : 'bg-surface-container-lowest border-surface-container-highest text-secondary hover:border-secondary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[12px]">location_on</span>
                          <span>
                            {expandedMapBookingId === booking.id ? 'Hide Map' : 'Live Map'}
                          </span>
                        </button>
                      </div>
                      {expandedMapBookingId === booking.id && (() => {
                        const bCoords = resolveEntityCoords({
                          countryCode: selectedCountry.code,
                          countryName: selectedCountry.name,
                          area: booking.address,
                        });
                        return (
                          <LocationPinCard
                            apiKey={mapsConfig.apiKey}
                            quotaExceeded={mapsConfig.quotaExceeded}
                            lat={bCoords.lat}
                            lng={bCoords.lng}
                            title={`Booking #${booking.id}`}
                            address={booking.address}
                            region={selectedCountry.code}
                            heightClass="h-40"
                          />
                        );
                      })()}
                      <div className="rounded-xl bg-white border border-slate-200 p-2.5 flex items-center gap-2.5">
                        <img
                          src={
                            booking.specialistPhoto ||
                            allSpecialists.find((s) => s.name === booking.specialistName)?.photoUrl ||
                            SPA_SPECIALISTS[1].photoUrl
                          }
                          alt={booking.specialistName}
                          className="w-10 h-10 rounded-full object-cover border border-primary-container/50 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-950 truncate">
                              {booking.specialistName}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-orange-100 border border-orange-300 text-[10px] font-bold text-orange-800">
                              {booking.specialistGender || booking.specialistGenderPref || 'Female'}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-600 truncate">
                            {booking.specialistRole || 'Senior Holistic & Facial Therapist'}
                          </div>
                        </div>
                      </div>
                      {(booking.status === 'confirmed' ||
                        booking.status === 'specialist-assigned' ||
                        booking.status === 'en-route' ||
                        booking.status === 'arrived') && (
                        <div className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-slate-700 font-semibold text-xs">
                            <span className="material-symbols-outlined text-[16px] text-slate-500">
                              timer
                            </span>
                            <span>Service Timer starts on &ldquo;Service Started&rdquo;</span>
                          </div>
                          <span className="font-mono text-xs font-extrabold text-slate-600 tabular-nums">
                            00:00:00
                          </span>
                        </div>
                      )}
                      {booking.status === 'in-session' && booking.serviceStartedAtIso && (() => {
                        const baseMins = Math.max(15, booking.baseDurationMinutes || 60);
                        const plannedSec = baseMins * 60;
                        const elapsedSec = Math.max(
                          0,
                          Math.floor((spaTimerNowMs - Date.parse(booking.serviceStartedAtIso)) / 1000)
                        );
                        const isCustTimeDone =
                          Boolean(booking.serviceTimeCompletedAtIso) || elapsedSec >= plannedSec;
                        return isCustTimeDone ? (
                          <div className="rounded-xl bg-amber-50 border border-amber-400 px-3 py-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                              <span className="material-symbols-outlined text-[16px]">alarm_on</span>
                              <span>Service Time Completed - Thank You</span>
                            </div>
                            <span className="font-mono text-sm font-extrabold text-slate-950 tabular-nums">
                              {formatSpaTimerHMS(plannedSec)}
                            </span>
                          </div>
                        ) : (
                          <div className="rounded-xl bg-emerald-50 border border-emerald-400 px-3 py-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping shrink-0" />
                              <span>Service Timer Running</span>
                            </div>
                            <span className="font-mono text-sm font-extrabold text-slate-950 tabular-nums">
                              {formatSpaTimerHMS(elapsedSec)}
                            </span>
                          </div>
                        );
                      })()}
                      {booking.status === 'completed' && booking.serviceElapsedSeconds !== undefined && (
                        <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-emerald-800 font-bold">
                            Session Duration: {formatSpaTimerHMS(booking.serviceElapsedSeconds)}
                          </span>
                          <span className="text-secondary font-extrabold tabular-nums">
                            {formatPrice(booking.total)}
                          </span>
                        </div>
                      )}
                      <div className="text-[11px] text-slate-600">
                        Setup: {booking.pressure} pressure · {booking.aromaOil} · {booking.paymentMethod}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-surface-container-highest flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-secondary tabular-nums">
                        {formatPrice(booking.total)}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isPartner && (
                          <>
                            {booking.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceBookingStatus(booking.id, 'confirmed', 'partner')}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-black text-[11px] font-extrabold cursor-pointer"
                              >
                                Partner Assigned
                              </button>
                            )}
                            {(booking.status === 'confirmed' || booking.status === 'specialist-assigned') && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceBookingStatus(booking.id, 'en-route', 'partner')}
                                className="px-2.5 py-1.5 rounded-lg bg-primary-container text-white text-[11px] font-bold cursor-pointer"
                              >
                                Mark On The Way
                              </button>
                            )}
                            {booking.status === 'en-route' && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceBookingStatus(booking.id, 'arrived', 'partner')}
                                className="px-2.5 py-1.5 rounded-lg bg-primary-container text-white text-[11px] font-bold cursor-pointer"
                              >
                                Mark Arrived
                              </button>
                            )}
                            {booking.status === 'arrived' && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceBookingStatus(booking.id, 'in-session', 'partner')}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-black text-[11px] font-extrabold cursor-pointer"
                              >
                                Start Service
                              </button>
                            )}
                            {booking.status === 'in-session' && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceBookingStatus(booking.id, 'completed', 'partner')}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                              >
                                Complete Service
                              </button>
                            )}
                          </>
                        )}
                        {!isPartner && booking.status === 'completed' && (() => {
                          const finRec = finance.orders.find((f) => f.id === booking.id);
                          if (finRec?.customerRating) {
                            return (
                              <span className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-extrabold inline-flex items-center gap-1">
                                <span>★ {finRec.customerRating}/5</span>
                                {finRec.customerReview ? (
                                  <span className="font-normal text-amber-800 truncate max-w-[140px]">
                                    · &ldquo;{finRec.customerReview}&rdquo;
                                  </span>
                                ) : null}
                              </span>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => openCustomerRatingModal(booking.id)}
                              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-[14px]">star</span>
                              <span>Rate &amp; Review</span>
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => setInvoiceBill(buildSpaBillData(booking))}
                          className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]">receipt_long</span>
                          <span>Bill / Print</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadReceipt(booking)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-900 text-[11px] font-bold hover:border-secondary cursor-pointer inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]">download</span>
                          <span>PDF Receipt</span>
                        </button>
                        {booking.status !== 'cancelled' && booking.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAdvanceBookingStatus(
                                booking.id,
                                'cancelled',
                                isPartner ? 'partner' : 'customer'
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-error-container/50 text-on-error-container text-[11px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  );
                })
                )}
              </>
            )}
          </section>
          );
        })()}

        {bottomTab === 'chat' && (() => {
          const viewerId = (
            session.customer?.id ||
            session.customer?.mobile ||
            session.customer?.email ||
            'customer'
          )
            .trim()
            .replace(/[^a-zA-Z0-9_-]/g, '');
          const customerName = session.customer?.name || 'Spa Customer';
          const spaRooms =
            syncedBookings.length > 0
              ? syncedBookings.map((b) => ({
                  orderId: b.id,
                  serviceId: 'spa',
                  customerName,
                  customerPhone: session.customer?.mobile || '',
                  customerPhoto: b.customerPhoto || session.customer?.photoUrl || undefined,
                  partnerName: b.specialistName || selectedBranch?.name || undefined,
                  partnerPhoto:
                    b.specialistPhoto ||
                    allSpecialists.find((s) => s.name === b.specialistName)?.photoUrl ||
                    undefined,
                  orderSummary: b.items.map((i) => i.name).join(', ') || 'Spa Session',
                  orderStatus: b.status.replace(/-/g, ' '),
                  countryCode: selectedCountry.code,
                  createdAtIso: b.createdAt,
                }))
              : [
                  {
                    orderId: `SPA-CHAT-${viewerId || 'guest'}`,
                    serviceId: 'spa',
                    customerName,
                    customerPhone: session.customer?.mobile || '',
                    partnerName: selectedBranch?.name || undefined,
                    orderSummary: 'SPA Center Customer & Partner Chat',
                    orderStatus: 'Active',
                    countryCode: selectedCountry.code,
                  },
                ];
          return (
            <section className="space-y-3" aria-label="SPA Center Chat">
              <OrderGroupChatView
                viewerRole="customer"
                viewerId={viewerId}
                viewerName={customerName}
                theme="light"
                serviceFilter="spa"
                customerNameFilter={customerName}
                initialOrderId={spaRooms[0]?.orderId}
                fallbackRooms={spaRooms}
                hasBottomNav={true}
                onToast={onOrderConfirmed}
                emptyTitle="No SPA Chats Yet"
                emptySubtitle="Book a spa session or start messaging below to chat live with your therapist."
              />
            </section>
          );
        })()}

        {bottomTab === 'wallet' && (
          <section className="space-y-4">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-orange-100 border border-orange-300 text-primary font-extrabold text-sm flex items-center justify-center shrink-0 overflow-hidden">
                  {session.customer?.photoUrl ? (
                    <img
                      src={session.customer.photoUrl}
                      alt={session.customer.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (session.customer?.name || 'SP').slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-950 truncate">
                    {session.customer?.name || 'Smart Choice Member'}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {session.customer?.mobile
                      ? `${session.customer.mobile} · ${selectedCountry.name}`
                      : `SPA Center + Home Profile`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-900">
                  {selectedFlag} {selectedCurrency}
                </span>
                {session.activeRole === 'customer' && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('sc-open-logout-confirm'))}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">logout</span>
                    <span>Logout</span>
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-gradient-to-br from-orange-50 via-amber-50 to-white border border-amber-300 shadow-sm space-y-4">
              {balanceVisibility.showCustomerBalance && (
                <div className="flex items-center justify-between gap-2">
                  <h3
                    className="text-2xl sm:text-3xl font-extrabold text-slate-950 tabular-nums"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    Your Balance: {formatPrice(walletBalance)}
                  </h3>
                  <span className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-900">
                    {selectedFlag} {selectedCurrency}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {[100, 250, 500].map((amt) => {
                  const selected = Number(customTopUp) === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCustomTopUp(String(amt))}
                      className={`py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#FF6B00] border-[#FF6B00] text-white shadow'
                          : 'bg-white hover:bg-orange-50 border-slate-300 text-slate-900'
                      }`}
                    >
                      + {formatPrice(amt)}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleOpenAddFunds();
                }}
                className="flex gap-2"
              >
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={customTopUp}
                  onChange={(e) => setCustomTopUp(e.target.value)}
                  placeholder="Select or enter amount..."
                  className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-950 placeholder-slate-400 focus:outline-none focus:border-primary-container"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-primary-container hover:bg-primary-container/90 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Add Funds
                </button>
              </form>
            </div>

            <WalletTopUpHistoryList
              ownerRole="customer"
              onNotify={onOrderConfirmed}
            />

            <CustomerBonusReferralCard
              variant="light"
              serviceScope="spa"
              session={session}
              customerName={session.customer?.name}
              customerPhone={session.customer?.mobile}
              onWalletCredited={(amt) => {
                setWalletBalance((prev) => Math.round((prev + amt) * 100) / 100);
              }}
              onNotify={onOrderConfirmed}
            />

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
              <h4
                className="text-xs font-bold text-slate-950 uppercase tracking-wide"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                Recent Wallet Activity
              </h4>
              <div className="divide-y divide-slate-200">
                {walletTxs.map((tx) => (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-950 truncate">{tx.title}</div>
                      <div className="text-[11px] text-slate-600">{tx.date}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`font-extrabold tabular-nums block ${
                          tx.type === 'credit'
                            ? 'text-emerald-700'
                            : tx.type === 'neutral'
                              ? 'text-slate-600'
                              : 'text-rose-700'
                        }`}
                      >
                        {tx.type === 'credit' ? '+' : tx.type === 'debit' ? '-' : ''}
                        {formatPrice(tx.amount)}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500 block">
                        {tx.type === 'credit'
                          ? 'Balance PLUS'
                          : tx.type === 'debit'
                            ? 'Balance MINUS'
                            : 'Wallet Unchanged'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Company Account Details — Bottom (Last) of SPA Wallet */}
            <CompanyPaymentBanner
              variant="light"
              serviceId="spa"
              serviceName="SPA Center + Home"
              defaultAmount={bookingTreatment ? totalBill : syncedBookings[0]?.total ?? 280}
              defaultPaymentMethod={paymentMethod}
              defaultCustomerName={session.customer?.name}
              defaultCustomerPhone={session.customer?.mobile}
            />
          </section>
        )}
      </main>

      {/* Persistent 5-Button Bottom Navigation inside SPA CENTER + HOME */}
      <nav
        aria-label="SPA CENTER + HOME Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] pb-safe"
      >
        <div className="max-w-4xl mx-auto px-1 sm:px-4 h-16 grid grid-cols-5 items-center">
          {(
            [
              { id: 'home', label: 'Home', icon: 'home' },
              { id: 'service', label: 'Service', icon: 'spa' },
              { id: 'chat', label: 'Chat', icon: 'chat' },
              { id: 'order', label: 'Order', icon: 'receipt_long' },
              { id: 'wallet', label: 'Wallet', icon: 'account_balance_wallet' },
            ] as const
          ).map((item) => {
            const isActive = bottomTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setBookingSuccess(null);
                  setBookingError(null);
                  if (item.id === 'service' && bottomTab === 'service') {
                    setBookingTreatment(null);
                  }
                  setBottomTab(item.id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative h-full min-w-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer select-none ${
                  isActive
                    ? 'text-[#ff6b35] font-bold'
                    : 'text-slate-600 hover:text-slate-950 font-medium'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-b-full bg-[#ff6b35]" />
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
                  {item.id === 'chat' && spaUnreadChatCount > 0 && (
                    <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center leading-none tabular-nums shadow">
                      {spaUnreadChatCount > 99 ? '99+' : spaUnreadChatCount}
                    </span>
                  )}
                  {item.id === 'order' && syncedBookings.length > 0 && (
                    <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#ff6b35] text-white text-[9px] font-extrabold flex items-center justify-center leading-none">
                      {syncedBookings.length > 99 ? '99+' : syncedBookings.length}
                    </span>
                  )}
                </div>
                <span
                  className="text-[10px] sm:text-[11px] leading-tight whitespace-nowrap tracking-tight"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      <PartnerPaymentCollectionModal
        isOpen={Boolean(paymentModalOrder)}
        order={paymentModalOrder?.order ?? null}
        onClose={() => setPaymentModalOrder(null)}
        onConfirm={(paymentType) => {
          if (!paymentModalOrder) return;
          handleAdvanceBookingStatus(
            paymentModalOrder.bookingId,
            'completed',
            'partner',
            paymentType
          );
          setPaymentModalOrder(null);
        }}
      />
      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
        onNotify={onOrderConfirmed}
      />
      <WalletAddFundsModal
        isOpen={isAddFundsOpen}
        onClose={() => setIsAddFundsOpen(false)}
        ownerRole="customer"
        ownerId={session.customer?.id}
        serviceId="spa"
        serviceTitle="Smart Choice Spa Center"
        initialAmount={Number(customTopUp) > 0 ? Number(customTopUp) : 100}
        onNotify={onOrderConfirmed}
      />
    </div>
  );
}
