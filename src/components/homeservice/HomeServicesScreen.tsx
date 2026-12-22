import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import type { CountryItem as SuperAppCountryItem } from '../../data/countriesData';
import { getDefaultCoordsForCountry } from '../../data/countryCityAreasData';
import type { ServiceItem } from '../../data/servicesData';
import { type AuthSession, getAuthSession, getPartnerAccounts } from '../../utils/authStorage';
import {
  playIphoneBellSound,
  requestPartnerNotificationPermission,
  silencePartnerOrderRing,
  triggerPartnerPushNotification,
} from '../../utils/notificationSound';
import {
  setPartnerNotificationsEnabled,
  setPartnerOnlineStatus,
} from '../../utils/partnerPortalStore';
import {
  buildPartnerIdAliasSet,
  doesPendingOrderMatchPartner,
  findLatestUnalertedPendingOrder,
  getPartnerCoordinatesForKmCheck,
  hasPartnerOrderBeenAlerted,
  hydratePartnerRegistrationsFromServer,
  hydrateServiceOrdersFromServer,
  markPartnerOrderAlerted,
  resolveAssignedPartner,
  subscribeIncomingServiceOrders,
  syncPartnerAccountToServer,
  upsertPartnerDirectoryToFirestore,
  useLiveFirestorePartners,
} from '../../utils/realtimeOrderSync';
import { auth } from '../../firebase';
import {
  acceptFinanceOrder,
  advanceFinanceOrderFlow,
  BOOKINGS_SYNCED_EVENT,
  cancelFinanceOrder,
  checkCountryPartnerAvailability,
  type CollectedPaymentType,
  completeFinanceOrderWithPayment,
  declineAndReassignServiceOrder,
  getPartnerWalletSummary,
  getServiceFinanceState,
  getServiceRule,
  isCashPaymentMethod,
  recordServiceOrderToFinanceLedger,
  type ServiceFinanceOrderRecord,
  setOrderLiveTrackingStage,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import {
  extractCityFromText,
  isSameCountry,
  normalizeCountryIso,
} from '../../utils/countryMatching';
import {
  getHomeServiceCommissionPct,
  type OthersRequestRecord,
  updateOthersServiceRequest,
  useHomeServiceConfig,
} from '../../utils/homeServiceConfigStore';
import {
  getApprovedProvidersForService,
  useSuperAdminPanel,
} from '../../utils/adminPanelStore';
import { createSevenDayWindow, sortWithSevenDayTop } from '../../utils/newBusinessPromo';
import {
  appendHomeServiceWalletEntry,
  reconcileHomeServiceCustomerWallet,
} from '../../utils/customerWalletLedger';
import { AdminHomeServiceCommissionAndOthers } from '../admin/AdminHomeServiceCommissionAndOthers';
import { AdminManageHomeServicesPage } from '../admin/AdminManageHomeServicesPage';
import { PartnerAccountShell, type PartnerTabId } from '../PartnerAccountShell';
import { PartnerPortalModal } from '../PartnerPortalModal';
import { ApplicationsScreen } from './ApplicationsScreen';
import { BookingsScreen } from './BookingsScreen';
import { COUNTRY_PRIMARY_CITY } from './countries195';
import { CountriesScreen } from './CountriesScreen';
import { CountrySelectorScreen } from './CountrySelectorScreen';
import { HsResilientImage } from './HsResilientImage';
import {
  BANNER_IMAGES,
  DOC_THUMBNAILS,
  getPartnersForCountry,
  HOME_IMAGES,
  INITIAL_ACTIVITY,
  INITIAL_ADS,
  INITIAL_APPEALS,
  INITIAL_APPLICATIONS,
  INITIAL_AREAS,
  INITIAL_BOOKINGS,
  INITIAL_CHAT_THREADS,
  INITIAL_COUNTRIES,
  INITIAL_CUSTOMERS,
  INITIAL_MANAGERS,
  INITIAL_PARTNER_ZONES,
  INITIAL_PARTNERS,
  INITIAL_TRANSACTIONS,
  INITIAL_USER_PROFILE,
  PARTNER_AVATARS,
  SMART_CHOICE_LOGO,
  TRADE_DEFAULT_PHOTOS,
} from './initialData';
import {
  JoinAsProfessionalScreen,
  type NewPartnerApplicationPayload,
} from './JoinAsProfessionalScreen';
import { ManageAdsScreen } from './ManageAdsScreen';
import { OverviewScreen } from './OverviewScreen';
import { OthersServiceRequestScreen } from './OthersServiceRequestScreen';
import { PartnersScreen } from './PartnersScreen';
import { PayoutsScreen } from './PayoutsScreen';
import { type BookingSubmitPayload, ServiceBookingScreen } from './ServiceBookingScreen';
import { Sidebar } from './Sidebar';
import { SmartChoiceHomeScreen } from './SmartChoiceHomeScreen';
import type {
  ActivityLogItem,
  AdBanner,
  AppealItem,
  BookingItem,
  BookingStatus,
  ChatMessage,
  ChatThread,
  CountryItem,
  CountryManager,
  CustomerRecord,
  MobileHomeTab,
  PartnerApplication,
  PartnerAvailability,
  PartnerZoneAssignment,
  PreferredPayMethod,
  ScreenId,
  SmartPartner,
  TransactionRecord,
  UserProfile,
  ZoneArea,
} from './types';

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadCountriesMerged(): CountryItem[] {
  const stored = loadStored<CountryItem[]>('sc_admin_v3_countries', []);
  if (!stored || stored.length === 0) return INITIAL_COUNTRIES;
  const statusByIso = new Map(stored.map((c) => [c.isoCode, c.status]));
  const merged = INITIAL_COUNTRIES.map((base) => ({
    ...base,
    status: statusByIso.get(base.isoCode) ?? base.status,
  }));
  const knownIsos = new Set(merged.map((c) => c.isoCode));
  for (const extra of stored) {
    if (extra.isoCode && !knownIsos.has(extra.isoCode)) merged.push(extra);
  }
  return merged;
}

function isBrokenLegacyImageUrl(url?: string | null) {
  return Boolean(url && url.includes('lh3.googleusercontent.com/aida/'));
}

function fixImageUrl(url: string | undefined, fallback: string): string {
  if (!url || isBrokenLegacyImageUrl(url)) return fallback;
  return url;
}

function fixOptionalImageUrl(url: string | undefined, fallback: string): string | undefined {
  if (!url) return fallback;
  if (isBrokenLegacyImageUrl(url)) return fallback;
  return url;
}

function loadAdsSanitized(): AdBanner[] {
  return loadStored<AdBanner[]>('sc_admin_v3_ads', INITIAL_ADS).map((ad) => {
    const fallback =
      INITIAL_ADS.find((base) => base.id === ad.id || base.service === ad.service)?.imageUrl ||
      TRADE_DEFAULT_PHOTOS[ad.service] ||
      BANNER_IMAGES.cleaning;
    return {
      ...ad,
      imageUrl: fixImageUrl(ad.imageUrl, fallback),
    };
  });
}

function loadBookingsSanitized(): BookingItem[] {
  const stored = loadStored<BookingItem[]>('sc_admin_v3_bookings', INITIAL_BOOKINGS);
  let baseList = stored;
  if (typeof window !== 'undefined' && window.localStorage.getItem('sc_plaster_bookings_v1') !== '1') {
    const ids = new Set(stored.map((b) => b.id));
    const missing = INITIAL_BOOKINGS.filter((b) => b.service === 'Plaster' && !ids.has(b.id));
    if (missing.length > 0) baseList = [...missing, ...stored];
    try {
      window.localStorage.setItem('sc_plaster_bookings_v1', '1');
    } catch {
      // ignore storage errors
    }
  }
  return baseList.map((b) => {
    const partnerFallback =
      INITIAL_BOOKINGS.find((base) => base.id === b.id)?.partnerPhoto || PARTNER_AVATARS.tariq;
    const issueFallback = TRADE_DEFAULT_PHOTOS[b.service] || HOME_IMAGES.acService;
    return {
      ...b,
      partnerPhoto: b.partnerPhoto ? fixImageUrl(b.partnerPhoto, partnerFallback) : b.partnerPhoto,
      issuePhotoUrl: fixOptionalImageUrl(b.issuePhotoUrl, issueFallback),
    };
  });
}

function loadApplicationsSanitized(): PartnerApplication[] {
  const stored = loadStored<PartnerApplication[]>('sc_admin_v3_applications', INITIAL_APPLICATIONS);
  let baseList = stored;
  if (typeof window !== 'undefined' && window.localStorage.getItem('sc_plaster_apps_v1') !== '1') {
    const ids = new Set(stored.map((a) => a.id));
    const missing = INITIAL_APPLICATIONS.filter((a) => a.category === 'Plaster' && !ids.has(a.id));
    if (missing.length > 0) baseList = [...missing, ...stored];
    try {
      window.localStorage.setItem('sc_plaster_apps_v1', '1');
    } catch {
      // ignore storage errors
    }
  }
  return baseList.map((app) => {
    const matched = INITIAL_APPLICATIONS.find((base) => base.id === app.id);
    return {
      ...app,
      avatarUrl: fixOptionalImageUrl(app.avatarUrl, matched?.avatarUrl || PARTNER_AVATARS.tariq),
      workPhotoUrl: fixOptionalImageUrl(
        app.workPhotoUrl,
        matched?.workPhotoUrl || TRADE_DEFAULT_PHOTOS[app.category] || HOME_IMAGES.acService,
      ),
      emiratesIdDocUrl: fixImageUrl(
        app.emiratesIdDocUrl,
        matched?.emiratesIdDocUrl || DOC_THUMBNAILS.emiratesId,
      ),
      certificateDocUrl: fixOptionalImageUrl(
        app.certificateDocUrl,
        matched?.certificateDocUrl || DOC_THUMBNAILS.certificate,
      ),
    };
  });
}

function loadPartnersSanitized(): SmartPartner[] {
  const stored = loadStored<SmartPartner[]>('sc_admin_v3_partners', INITIAL_PARTNERS);
  let baseList = stored;
  if (typeof window !== 'undefined' && window.localStorage.getItem('sc_plaster_partners_v1') !== '1') {
    const ids = new Set(stored.map((p) => p.id));
    const missing = INITIAL_PARTNERS.filter((p) => p.trade === 'Plaster' && !ids.has(p.id));
    if (missing.length > 0) baseList = [...stored, ...missing];
    try {
      window.localStorage.setItem('sc_plaster_partners_v1', '1');
    } catch {
      // ignore storage errors
    }
  }
  return baseList.map((p) => {
    const matched = INITIAL_PARTNERS.find((base) => base.id === p.id);
    return {
      ...p,
      avatarUrl: fixOptionalImageUrl(p.avatarUrl, matched?.avatarUrl || PARTNER_AVATARS.tariq),
      workPhotoUrl: fixOptionalImageUrl(
        p.workPhotoUrl,
        matched?.workPhotoUrl || TRADE_DEFAULT_PHOTOS[p.trade] || HOME_IMAGES.acService,
      ),
      emiratesIdDocUrl: fixOptionalImageUrl(
        p.emiratesIdDocUrl,
        matched?.emiratesIdDocUrl || DOC_THUMBNAILS.emiratesId,
      ),
      certificateDocUrl: fixOptionalImageUrl(
        p.certificateDocUrl,
        matched?.certificateDocUrl || DOC_THUMBNAILS.certificate,
      ),
    };
  });
}

function loadChatThreadsSanitized(): ChatThread[] {
  return loadStored<ChatThread[]>('sc_admin_v4_chats', INITIAL_CHAT_THREADS).map((t) => {
    const matched = INITIAL_CHAT_THREADS.find((base) => base.id === t.id);
    return {
      ...t,
      avatarUrl: t.avatarUrl
        ? fixOptionalImageUrl(t.avatarUrl, matched?.avatarUrl || PARTNER_AVATARS.tariq)
        : matched?.avatarUrl,
      messages: t.messages.map((m) => ({
        ...m,
        imageUrl: m.imageUrl ? fixImageUrl(m.imageUrl, HOME_IMAGES.acService) : m.imageUrl,
      })),
    };
  });
}

function loadUserProfileSanitized(): UserProfile {
  const stored = loadStored<Omit<UserProfile, 'role'> & { role: string }>(
    'sc_admin_v4_profile',
    INITIAL_USER_PROFILE,
  );
  const roleFixed: UserProfile =
    stored.role === 'Admin'
      ? {
          ...stored,
          role: 'Customer',
        }
      : {
          ...stored,
          role: stored.role === 'Partner' ? 'Partner' : 'Customer',
        };
  const normalized: UserProfile = {
    ...roleFixed,
    photoUrl: fixImageUrl(roleFixed.photoUrl, INITIAL_USER_PROFILE.photoUrl),
    workPhotoUrl: fixOptionalImageUrl(
      roleFixed.workPhotoUrl,
      TRADE_DEFAULT_PHOTOS[roleFixed.trade] || HOME_IMAGES.acService,
    ),
    idDocUrl: fixOptionalImageUrl(roleFixed.idDocUrl, DOC_THUMBNAILS.emiratesId),
    certificateDocUrl: fixOptionalImageUrl(roleFixed.certificateDocUrl, DOC_THUMBNAILS.certificate),
    walletBalanceAed:
      typeof roleFixed.walletBalanceAed === 'number'
        ? roleFixed.walletBalanceAed
        : INITIAL_USER_PROFILE.walletBalanceAed,
    mobilePaymentNumber: roleFixed.mobilePaymentNumber || roleFixed.phone,
  };
  return reconcileHomeServiceCustomerWallet(normalized).profile;
}

export interface HomeServicesScreenProps {
  service: ServiceItem;
  session: AuthSession;
  onBack: () => void;
  onCountryChange: (country: SuperAppCountryItem) => void;
  onOrderConfirmed: (message: string) => void;
}

export function HomeServicesScreen({ session, onBack, onOrderConfirmed }: HomeServicesScreenProps) {
  const { selectedCountry, formatPrice } = useGlobalCurrency();
  const [portalMode, setPortalMode] = useState<'mobile' | 'admin'>('mobile');
  const [isPartnerStudioOpen, setIsPartnerStudioOpen] = useState(false);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [activeSection, setActiveSection] = useState<ScreenId>('overview');
  const [activeMobileScreen, setActiveMobileScreen] = useState<
    'home' | 'booking' | 'country-selector' | 'join-pro'
  >('home');
  const [mobileHomeTab, setMobileHomeTab] = useState<MobileHomeTab>(() =>
    session.activeRole === 'partner' ? 'grab-order' : 'home'
  );
  const hsTabHistRef = useRef<MobileHomeTab[]>([]);
  const hsLastTabRef = useRef<MobileHomeTab>(session.activeRole === 'partner' ? 'grab-order' : 'home');
  const hsSkipHistRef = useRef(false);
  useEffect(() => {
    if (hsLastTabRef.current !== mobileHomeTab) {
      if (!hsSkipHistRef.current) {
        const prev = hsLastTabRef.current;
        if (hsTabHistRef.current[hsTabHistRef.current.length - 1] !== prev) {
          hsTabHistRef.current = [...hsTabHistRef.current.slice(-19), prev];
        }
      }
      hsSkipHistRef.current = false;
      hsLastTabRef.current = mobileHomeTab;
    }
  }, [mobileHomeTab]);
  const [bookingInitialServiceKey, setBookingInitialServiceKey] = useState('ac');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const hsBackRef = useRef({
    portalMode,
    activeMobileScreen,
    mobileHomeTab,
    isPartner: Boolean(session.activeRole === 'partner' && session.partnersByService.homeservices),
  });
  hsBackRef.current = {
    portalMode,
    activeMobileScreen,
    mobileHomeTab,
    isPartner: Boolean(session.activeRole === 'partner' && session.partnersByService.homeservices),
  };

  const handleHomeServicesBack = useCallback(() => {
    const st = hsBackRef.current;
    if (st.portalMode === 'admin') {
      setPortalMode('mobile');
      return;
    }
    if (st.activeMobileScreen !== 'home') {
      setActiveMobileScreen('home');
      return;
    }
    if (!st.isPartner) {
      while (hsTabHistRef.current.length > 0) {
        const prev = hsTabHistRef.current.pop();
        if (prev && prev !== st.mobileHomeTab) {
          hsSkipHistRef.current = true;
          setMobileHomeTab(prev);
          return;
        }
      }
      if (st.mobileHomeTab !== 'home') {
        hsSkipHistRef.current = true;
        setMobileHomeTab('home');
        return;
      }
    }
    onBack();
  }, [onBack]);

  useEffect(() => {
    const onHwBack = (e: Event) => {
      if (hsBackRef.current.isPartner) return;
      e.preventDefault();
      handleHomeServicesBack();
    };
    window.addEventListener('sc-hardware-back', onHwBack);
    return () => window.removeEventListener('sc-hardware-back', onHwBack);
  }, [handleHomeServicesBack]);
  const [bookingsServiceFilter, setBookingsServiceFilter] = useState('All');

  const [ads, setAds] = useState<AdBanner[]>(loadAdsSanitized);
  const [bookings, setBookings] = useState<BookingItem[]>(loadBookingsSanitized);
  const [applications, setApplications] =
    useState<PartnerApplication[]>(loadApplicationsSanitized);
  const [appeals, setAppeals] = useState<AppealItem[]>(() =>
    loadStored('sc_admin_v3_appeals', INITIAL_APPEALS),
  );
  const [customers, setCustomers] = useState<CustomerRecord[]>(() =>
    loadStored('sc_admin_v4_customers', INITIAL_CUSTOMERS),
  );
  const [chatThreads, setChatThreads] = useState<ChatThread[]>(loadChatThreadsSanitized);
  const [activeChatThreadId, setActiveChatThreadId] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    const base = loadUserProfileSanitized();
    const hsPartner =
      session.activeRole === 'partner' ? session.partnersByService.homeservices : undefined;
    if (hsPartner) {
      return {
        ...base,
        role: 'Partner',
        availability: 'Online',
        fullName: hsPartner.name || base.fullName,
        phone: hsPartner.mobile || base.phone,
        ...(hsPartner.photoUrl ? { photoUrl: hsPartner.photoUrl } : {}),
      };
    }
    if (session.activeRole !== 'partner') {
      return {
        ...base,
        role: 'Customer',
        ...(session.customer?.name ? { fullName: session.customer.name } : {}),
        ...(session.customer?.mobile ? { phone: session.customer.mobile } : {}),
        ...(session.customer?.photoUrl ? { photoUrl: session.customer.photoUrl } : {}),
      };
    }
    return base;
  });
  const [incomingHomeAlert, setIncomingHomeAlert] = useState<{
    id: string;
    customerName: string;
    summary: string;
    amount: number;
    partnerEarningAmount: number;
    acceptDeadlineIso?: string;
  } | null>(null);
  const [incomingHomeCountdownSec, setIncomingHomeCountdownSec] = useState<number>(30);
  const incomingHomeTimeoutRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const hsPartner =
      session.activeRole === 'partner' ? session.partnersByService.homeservices : undefined;
    if (hsPartner) {
      setUserProfile((prev) =>
        prev.role === 'Partner' &&
        prev.fullName === (hsPartner.name || prev.fullName) &&
        prev.availability === 'Online'
          ? prev
          : {
              ...prev,
              role: 'Partner',
              availability: 'Online',
              fullName: hsPartner.name || prev.fullName,
              phone: hsPartner.mobile || prev.phone,
              ...(hsPartner.photoUrl ? { photoUrl: hsPartner.photoUrl } : {}),
            },
      );
    } else if (session.activeRole === 'customer') {
      setUserProfile((prev) =>
        prev.role === 'Customer'
          ? prev
          : {
              ...prev,
              role: 'Customer',
            },
      );
    }
  }, [session.activeRole, session.partnersByService.homeservices]);
  const [preferredPayMethod, setPreferredPayMethod] = useState<PreferredPayMethod>(() =>
    loadStored('sc_admin_v4_pay_method', 'visa'),
  );
  const [customerLocation, setCustomerLocation] = useState(() =>
    loadStored('sc_admin_v4_location', {
      label: 'Corniche Tower, Apt 1404, Al Majaz 2, Sharjah',
      lat: 25.3223,
      lng: 55.3885,
    }),
  );
  const [activityEvents, setActivityEvents] = useState<ActivityLogItem[]>(() =>
    loadStored('sc_admin_v3_activity', INITIAL_ACTIVITY),
  );
  const { panel } = useSuperAdminPanel();
  const liveFirestoreHomePartners = useLiveFirestorePartners('homeservices');
  const [partners, setPartners] = useState<SmartPartner[]>(loadPartnersSanitized);

  const effectivePartners = (() => {
    const convertedFirestorePros: SmartPartner[] = liveFirestoreHomePartners.map((fp) => ({
      id: fp.id,
      name: fp.name,
      trade: fp.specialty?.split(',')[0]?.trim() || 'AC Service',
      countryIso: fp.countryCode?.toUpperCase() || 'AE',
      city: fp.city || 'Dubai',
      serviceArea: fp.area || fp.city || 'Main City Zone',
      avatarUrl: PARTNER_AVATARS.tariq,
      rating: 5,
      completedJobs: 0,
      walletBalanceAed: 0,
      availability: fp.isOnline ? 'Online' : 'Busy',
      phone: '',
      skills: fp.specialty ? fp.specialty.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      joinedDate: (fp.updatedAtIso || '').slice(0, 10) || undefined,
    }));

    const approvedAdminPros = getApprovedProvidersForService(panel.providers, 'homeservices');
    const convertedAdminPros: SmartPartner[] = approvedAdminPros.map((p) => ({
      id: p.id,
      name: p.name,
      trade: p.skill?.split(',')[0]?.trim() || 'AC Service',
      countryIso: p.countryCode?.toUpperCase() || 'AE',
      city: p.city || 'Dubai',
      serviceArea: p.area || p.city || 'Main City Zone',
      avatarUrl: p.photoUrl,
      rating: Number(p.rating || 5),
      completedJobs: p.totalJobs || 0,
      walletBalanceAed: p.pendingPayout || 0,
      availability: p.online === false ? 'Busy' : 'Online',
      phone: p.contactNumber || '',
      email: p.email,
      skills: p.skill ? p.skill.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      joinedDate: (p.approvedAt || p.createdAt || '').slice(0, 10) || undefined,
      createdAt: p.createdAt,
      approvedAt: p.approvedAt,
      featuredUntil: p.featuredUntil,
    }));

    const merged: SmartPartner[] = [...convertedFirestorePros];
    const seenIds = new Set(merged.map((x) => x.id));
    const seenNames = new Set(merged.map((x) => x.name.trim().toLowerCase()));
    for (const adm of [...convertedAdminPros, ...partners]) {
      if (!seenIds.has(adm.id) && !seenNames.has(adm.name.trim().toLowerCase())) {
        merged.push(adm);
        seenIds.add(adm.id);
        seenNames.add(adm.name.trim().toLowerCase());
      }
    }
    return sortWithSevenDayTop(merged, (p) => p);
  })();
  const [transactions, setTransactions] = useState<TransactionRecord[]>(() =>
    loadStored('sc_admin_v3_transactions', INITIAL_TRANSACTIONS),
  );
  const [managers, setManagers] = useState<CountryManager[]>(() =>
    loadStored('sc_admin_v3_managers', INITIAL_MANAGERS),
  );
  const [countries, setCountries] = useState<CountryItem[]>(loadCountriesMerged);
  const [areas, setAreas] = useState<ZoneArea[]>(() =>
    loadStored('sc_admin_v3_areas', INITIAL_AREAS),
  );
  const [partnerZones, setPartnerZones] = useState<PartnerZoneAssignment[]>(() =>
    loadStored('sc_admin_v3_partner_zones', INITIAL_PARTNER_ZONES),
  );
  const [selectedCustomerCountryId, setSelectedCustomerCountryId] = useState<string>(() => {
    const hsIso =
      session.activeRole === 'partner'
        ? session.partnersByService.homeservices?.countryCode?.toUpperCase()
        : undefined;
    const targetIso = (hsIso || selectedCountry.code || 'AE').toUpperCase();
    return `CTY-${targetIso}`;
  });
  const activeCustomerCountry =
    countries.find((c) => c.id === selectedCustomerCountryId) ??
    countries[0] ??
    INITIAL_COUNTRIES[0];
  useEffect(() => {
    const hsIso =
      session.activeRole === 'partner'
        ? session.partnersByService.homeservices?.countryCode?.toUpperCase()
        : undefined;
    const targetIso = (hsIso || selectedCountry.code || '').toUpperCase();
    if (!targetIso) return;
    const matched = countries.find((c) => c.isoCode.toUpperCase() === targetIso);
    if (matched && matched.id !== selectedCustomerCountryId) {
      setSelectedCustomerCountryId(matched.id);
    }
  }, [
    session.activeRole,
    session.partnersByService.homeservices?.countryCode,
    selectedCountry.code,
    countries,
    selectedCustomerCountryId,
  ]);
  const [savedServiceIds, setSavedServiceIds] = useState<string[]>(() =>
    loadStored('sc_admin_v3_saved_services', ['srv-ac', 'srv-cleaning', 'srv-plumbing']),
  );

  useEffect(() => {
    try {
      window.localStorage.setItem('sc_admin_v3_ads', JSON.stringify(ads));
      const nextBookingsJson = JSON.stringify(bookings);
      if (window.localStorage.getItem('sc_admin_v3_bookings') !== nextBookingsJson) {
        window.localStorage.setItem('sc_admin_v3_bookings', nextBookingsJson);
      }
      window.localStorage.setItem('sc_admin_v3_applications', JSON.stringify(applications));
      window.localStorage.setItem('sc_admin_v3_appeals', JSON.stringify(appeals));
      window.localStorage.setItem('sc_admin_v4_customers', JSON.stringify(customers));
      try {
        window.localStorage.setItem('sc_admin_v4_chats', JSON.stringify(chatThreads));
      } catch {
        // Prune oldest media blobs if storage quota exceeded so recent voice notes still persist
        const compacted = chatThreads.map((t) => ({
          ...t,
          messages: t.messages.slice(-20).map((m, idx, arr) =>
            idx < arr.length - 4 && (m.voiceDataUrl || m.imageUrl)
              ? { ...m, imageUrl: undefined, voiceDataUrl: undefined }
              : m,
          ),
        }));
        try {
          window.localStorage.setItem('sc_admin_v4_chats', JSON.stringify(compacted));
        } catch {
          // ignore if quota still exceeded
        }
      }
      window.localStorage.setItem('sc_admin_v4_profile', JSON.stringify(userProfile));
      window.localStorage.setItem('sc_admin_v4_pay_method', JSON.stringify(preferredPayMethod));
      window.localStorage.setItem('sc_admin_v4_location', JSON.stringify(customerLocation));
      window.localStorage.setItem('sc_admin_v3_activity', JSON.stringify(activityEvents));
      window.localStorage.setItem('sc_admin_v3_partners', JSON.stringify(partners));
      window.localStorage.setItem('sc_admin_v3_transactions', JSON.stringify(transactions));
      window.localStorage.setItem('sc_admin_v3_managers', JSON.stringify(managers));
      window.localStorage.setItem('sc_admin_v3_countries', JSON.stringify(countries));
      window.localStorage.setItem('sc_admin_v3_areas', JSON.stringify(areas));
      window.localStorage.setItem('sc_admin_v3_partner_zones', JSON.stringify(partnerZones));
      window.localStorage.setItem(
        'sc_admin_v3_customer_country',
        JSON.stringify(selectedCustomerCountryId),
      );
      window.localStorage.setItem('sc_admin_v3_saved_services', JSON.stringify(savedServiceIds));
    } catch {
      // ignore storage errors
    }
  }, [
    ads,
    bookings,
    applications,
    appeals,
    customers,
    chatThreads,
    userProfile,
    preferredPayMethod,
    customerLocation,
    activityEvents,
    partners,
    transactions,
    managers,
    countries,
    areas,
    partnerZones,
    selectedCustomerCountryId,
    savedServiceIds,
  ]);

  useEffect(() => {
    void hydrateServiceOrdersFromServer({ notifyNew: true });
    const syncExternalBookings = () => {
      try {
        const fresh = loadBookingsSanitized();
        setBookings((prev) =>
          JSON.stringify(prev) === JSON.stringify(fresh) ? prev : fresh,
        );
      } catch {
        // ignore storage read errors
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

  const finance = useServiceFinance();

  useEffect(() => {
    const isPartnerOnlineNow = (userProfile.availability || 'Online') === 'Online';
    const notifyPartnerOfOrder = (
      scopeKey: string,
      ord: ServiceFinanceOrderRecord,
    ) => {
      const hsPartnerId = getAuthSession().partnersByService?.homeservices?.id;
      setPartnerNotificationsEnabled('homeservices', hsPartnerId, true);
      markPartnerOrderAlerted(scopeKey, ord.id);
      playIphoneBellSound({ orderId: ord.id });
      triggerPartnerPushNotification({
        title: 'New Booking Received',
        body: `#${ord.id} · ${ord.customerName || 'Customer'} · ${ord.summary || 'Home Service'}`,
        orderId: ord.id,
      });
      const isPartnerShellMounted =
        hsBackRef.current.isPartner &&
        hsBackRef.current.portalMode === 'mobile' &&
        hsBackRef.current.activeMobileScreen === 'home';
      if (!isPartnerShellMounted) {
        setIncomingHomeAlert({
          id: ord.id,
          customerName: ord.customerName || 'Customer',
          summary: ord.summary || 'Home Service Job',
          amount: ord.amount,
          partnerEarningAmount: ord.partnerEarningAmount,
          acceptDeadlineIso: ord.acceptDeadlineIso || new Date(Date.now() + 30_000).toISOString(),
        });
      }
      onOrderConfirmed(
        `New Booking Received #${ord.id} (${ord.customerName}) — ${ord.summary}`,
      );
    };

    const checkPendingHomeForPartner = () => {
      const liveAuth = getAuthSession();
      const partnerActiveNow =
        liveAuth.activeRole === 'partner' && Boolean(liveAuth.partnersByService?.homeservices);
      if (!partnerActiveNow || !isPartnerOnlineNow) return;
      const hsPartner = liveAuth.partnersByService?.homeservices;
      const partnerCountryIso = normalizeCountryIso(
        hsPartner?.countryCode || activeCustomerCountry.isoCode,
        'AE'
      );
      const hsAccount = hsPartner?.id
        ? getPartnerAccounts().find(
            (a) =>
              a.id === hsPartner.id ||
              a.partnerUid === hsPartner.id ||
              a.aliases?.includes(hsPartner.id)
          )
        : undefined;
      const hsSkills = hsAccount?.registrationProfile?.homeServiceDetails?.skills || [];
      const hsSpecialty =
        (hsSkills.length > 0 ? hsSkills.join(', ') : '') ||
        hsAccount?.registrationProfile?.businessName ||
        '';
      const scopeKey = `homeservices:${hsPartner?.id || userProfile.phone || 'partner'}`;
      const unalerted = findLatestUnalertedPendingOrder(
        getServiceFinanceState().orders,
        ['homeservices'],
        scopeKey,
        partnerCountryIso,
        hsPartner?.id,
        undefined,
        hsSpecialty
      );
      if (unalerted) {
        notifyPartnerOfOrder(scopeKey, unalerted);
      }
    };

    void hydratePartnerRegistrationsFromServer({ summary: true });

    if (userProfile.role === 'Partner' && isPartnerOnlineNow) {
      requestPartnerNotificationPermission();
      void hydrateServiceOrdersFromServer({ notifyNew: true }).then(() => {
        checkPendingHomeForPartner();
      });
      checkPendingHomeForPartner();
    } else if (userProfile.role === 'Partner') {
      void hydrateServiceOrdersFromServer({ notifyNew: false });
    }

    const onFinUpdated = () => checkPendingHomeForPartner();
    window.addEventListener('sc-service-finance-updated', onFinUpdated);

    const unsubscribe = subscribeIncomingServiceOrders((ev) => {
      const ord = ev.order;
      if (!ord) return;
      if (ord.serviceId !== 'homeservices' && ord.rawServiceId !== 'homeservices') return;

      const mappedStatus: BookingStatus =
        ord.bookingStatus === 'cancelled'
          ? 'Cancelled'
          : ord.bookingStatus === 'completed' || (ord.flowStageIndex ?? 0) >= 5
            ? 'Completed'
            : ord.bookingStatus === 'in_progress' || (ord.flowStageIndex ?? 0) >= 2
              ? 'In Progress'
              : ord.bookingStatus === 'accepted' || (ord.flowStageIndex ?? 0) >= 1
                ? 'Scheduled'
                : 'Pending';

      const metaBooking = ev.meta?.homeBooking as BookingItem | undefined;
      const cleanOrdPartnerName =
        ord.partnerName && !/searching nearby/i.test(ord.partnerName)
          ? ord.partnerName
          : undefined;
      setBookings((prev) => {
        const idx = prev.findIndex((b) => b.id === ord.id);
        if (idx >= 0) {
          const cur = prev[idx];
          const nextPartnerId = ord.partnerId || metaBooking?.partnerId || cur.partnerId;
          const nextPartnerName = cleanOrdPartnerName || metaBooking?.partnerName || cur.partnerName;
          const nextOtp = ord.deliveryOtp || cur.deliveryOtp;
          const nextRejected = ord.rejectedPartnerIds ?? cur.rejectedPartnerIds;
          const nextDeadline = ord.acceptDeadlineIso ?? cur.acceptDeadlineIso;
          const nextDispatched = ord.lastDispatchedAtIso ?? cur.lastDispatchedAtIso;
          if (
            cur.status === mappedStatus &&
            cur.partnerId === nextPartnerId &&
            cur.partnerName === nextPartnerName &&
            cur.deliveryOtp === nextOtp &&
            cur.acceptDeadlineIso === nextDeadline &&
            cur.lastDispatchedAtIso === nextDispatched &&
            JSON.stringify(cur.rejectedPartnerIds || []) === JSON.stringify(nextRejected || [])
          ) {
            return prev;
          }
          return prev.map((b) =>
            b.id === ord.id
              ? {
                  ...b,
                  status: mappedStatus,
                  partnerId: nextPartnerId,
                  partnerName: nextPartnerName,
                  deliveryOtp: nextOtp,
                  ...(nextRejected ? { rejectedPartnerIds: nextRejected } : {}),
                  ...(nextDeadline ? { acceptDeadlineIso: nextDeadline } : {}),
                  ...(nextDispatched ? { lastDispatchedAtIso: nextDispatched } : {}),
                }
              : b,
          );
        }
        const entry: BookingItem = metaBooking
          ? {
              ...metaBooking,
              id: ord.id,
              status: mappedStatus,
              partnerId: ord.partnerId ?? metaBooking.partnerId ?? null,
              partnerName: ord.partnerName ?? metaBooking.partnerName ?? null,
              deliveryOtp: ord.deliveryOtp || metaBooking.deliveryOtp || '4820',
              ...(ord.rejectedPartnerIds ? { rejectedPartnerIds: ord.rejectedPartnerIds } : {}),
              ...(ord.acceptDeadlineIso ? { acceptDeadlineIso: ord.acceptDeadlineIso } : {}),
              ...(ord.lastDispatchedAtIso ? { lastDispatchedAtIso: ord.lastDispatchedAtIso } : {}),
            }
          : {
              id: ord.id,
              customerName: ord.customerName || 'Customer',
              customerPhone: ord.customerPhone || '+971 50 000 0000',
              area: ord.customerAddress || ord.countryCode || 'Service Area',
              service: ord.summary?.split('—')[0]?.trim() || 'AC Service',
              subService: ord.summary || 'Service Visit',
              partnerId: ord.partnerId || null,
              partnerName: ord.partnerName || null,
              partnerPhone: null,
              partnerPhoto: PARTNER_AVATARS.tariq,
              countryIso: ord.countryCode || 'AE',
              amountAed: ord.amount,
              scheduledDate: 'Today',
              scheduledTime: ord.createdAt || 'Now',
              promoCode: '',
              status: mappedStatus,
              paymentMethod: ord.paymentMethod?.toLowerCase().includes('cash')
                ? 'cash'
                : ord.paymentMethod?.toLowerCase().includes('wallet')
                  ? 'wallet'
                  : 'visa',
              deliveryOtp: ord.deliveryOtp || '4820',
              ...(ord.rejectedPartnerIds ? { rejectedPartnerIds: ord.rejectedPartnerIds } : {}),
              ...(ord.acceptDeadlineIso ? { acceptDeadlineIso: ord.acceptDeadlineIso } : {}),
              ...(ord.lastDispatchedAtIso ? { lastDispatchedAtIso: ord.lastDispatchedAtIso } : {}),
            };
        return [entry, ...prev];
      });

      const liveAuth = getAuthSession();
      const partnerActiveNow =
        liveAuth.activeRole === 'partner' && Boolean(liveAuth.partnersByService?.homeservices);

      if (mappedStatus !== 'Pending') {
        setIncomingHomeAlert((prev) => (prev?.id === ord.id ? null : prev));
        return;
      }

      if (partnerActiveNow && isPartnerOnlineNow) {
        const hsPartner = liveAuth.partnersByService?.homeservices;
        const partnerCountryIso = normalizeCountryIso(
          hsPartner?.countryCode || activeCustomerCountry.isoCode,
          'AE'
        );
        const hsAccount = hsPartner?.id
          ? getPartnerAccounts().find(
              (a) =>
                a.id === hsPartner.id ||
                a.partnerUid === hsPartner.id ||
                a.aliases?.includes(hsPartner.id)
            )
          : undefined;
        const hsAliases = Array.from(
          buildPartnerIdAliasSet(hsPartner?.id, [
            auth.currentUser?.uid,
            hsAccount?.id,
            hsAccount?.partnerUid,
            ...(hsAccount?.aliases || []),
          ])
        );
        const hsSkills = hsAccount?.registrationProfile?.homeServiceDetails?.skills || [];
        const hsSpecialty =
          (hsSkills.length > 0 ? hsSkills.join(', ') : '') ||
          hsAccount?.registrationProfile?.businessName ||
          '';
        const hsCoords = getPartnerCoordinatesForKmCheck(hsPartner, partnerCountryIso);
        if (
          !doesPendingOrderMatchPartner(ord, {
            serviceIds: ['homeservices'],
            partnerCountryCode: partnerCountryIso,
            partnerId: hsPartner?.id,
            partnerAliases: hsAliases,
            partnerSpecialty: hsSpecialty,
            partnerSkills: hsSkills,
            partnerCoords: hsCoords,
            partnerCity: hsCoords?.city || hsPartner?.partnerCity,
          })
        ) {
          setIncomingHomeAlert((prev) => (prev?.id === ord.id ? null : prev));
          return;
        }
        const scopeKey = `homeservices:${hsPartner?.id || userProfile.phone || 'partner'}`;
        if (ev.type === 'created' || !hasPartnerOrderBeenAlerted(scopeKey, ord.id)) {
          notifyPartnerOfOrder(scopeKey, ord);
        }
      }
    });

    return () => {
      window.removeEventListener('sc-service-finance-updated', onFinUpdated);
      unsubscribe();
    };
  }, [userProfile.role, userProfile.phone, userProfile.availability, onOrderConfirmed]);

  const syncedBookings = useMemo<BookingItem[]>(() => {
    const mapOrderToBookingStatus = (ord: ServiceFinanceOrderRecord): BookingStatus => {
      if (ord.bookingStatus === 'cancelled') return 'Cancelled';
      if (ord.bookingStatus === 'completed' || (ord.flowStageIndex ?? 0) >= 5) return 'Completed';
      if (ord.bookingStatus === 'in_progress' || (ord.flowStageIndex ?? 0) >= 2) return 'In Progress';
      if (ord.bookingStatus === 'accepted' || (ord.flowStageIndex ?? 0) >= 1) return 'Scheduled';
      return 'Pending';
    };
    const statusRank: Record<BookingStatus, number> = {
      Pending: 0,
      Scheduled: 1,
      'In Progress': 2,
      Completed: 3,
      Cancelled: 4,
    };

    const finMap = new Map<string, ServiceFinanceOrderRecord>();
    for (const ord of finance.orders) {
      if (ord.serviceId === 'homeservices' || ord.rawServiceId === 'homeservices') {
        finMap.set(ord.id, ord);
      }
    }

    const seen = new Set<string>();
    const merged: BookingItem[] = bookings.map((b) => {
      seen.add(b.id);
      const fin = finMap.get(b.id);
      if (!fin) return b;
      const finStatus = mapOrderToBookingStatus(fin);
      const resolved: BookingStatus =
        finStatus === 'Cancelled' || finStatus === 'Completed'
          ? finStatus
          : statusRank[finStatus] > statusRank[b.status]
            ? finStatus
            : b.status;
      const cleanFinPartnerName =
        fin.partnerName && !/searching nearby/i.test(fin.partnerName)
          ? fin.partnerName
          : undefined;
      const nextPartnerId = fin.partnerId || b.partnerId;
      const nextPartnerName = cleanFinPartnerName || b.partnerName;
      const nextOtp = fin.deliveryOtp || b.deliveryOtp;
      const nextIssuePhoto = b.issuePhotoUrl || fin.orderPhoto;
      const nextCustomerPhoto = b.customerPhoto || fin.customerPhoto;
      const nextRejected = fin.rejectedPartnerIds ?? b.rejectedPartnerIds;
      const nextDeadline = fin.acceptDeadlineIso ?? b.acceptDeadlineIso;
      const nextDispatched = fin.lastDispatchedAtIso ?? b.lastDispatchedAtIso;
      if (
        resolved === b.status &&
        nextPartnerId === b.partnerId &&
        nextPartnerName === b.partnerName &&
        nextOtp === b.deliveryOtp &&
        nextIssuePhoto === b.issuePhotoUrl &&
        nextCustomerPhoto === b.customerPhoto &&
        nextDeadline === b.acceptDeadlineIso &&
        nextDispatched === b.lastDispatchedAtIso &&
        JSON.stringify(nextRejected || []) === JSON.stringify(b.rejectedPartnerIds || [])
      ) {
        return b;
      }
      return {
        ...b,
        status: resolved,
        partnerId: nextPartnerId,
        partnerName: nextPartnerName,
        deliveryOtp: nextOtp,
        ...(nextRejected ? { rejectedPartnerIds: nextRejected } : {}),
        ...(nextDeadline ? { acceptDeadlineIso: nextDeadline } : {}),
        ...(nextDispatched ? { lastDispatchedAtIso: nextDispatched } : {}),
        ...(nextIssuePhoto ? { issuePhotoUrl: nextIssuePhoto } : {}),
        ...(nextCustomerPhoto ? { customerPhoto: nextCustomerPhoto } : {}),
      };
    });

    const missing: BookingItem[] = [];
    for (const ord of finMap.values()) {
      if (seen.has(ord.id)) continue;
      missing.push({
        id: ord.id,
        customerName: ord.customerName || 'Customer',
        customerPhone: ord.customerPhone || '+971 50 000 0000',
        customerPhoto: ord.customerPhoto,
        area: ord.customerAddress || ord.countryCode || 'Service Area',
        service: ord.summary?.split('—')[0]?.trim() || 'AC Service',
        subService: ord.summary || 'Service Visit',
        issuePhotoUrl: ord.orderPhoto,
        partnerId: ord.partnerId || null,
        partnerName: ord.partnerName || null,
        partnerPhone: null,
        partnerPhoto: PARTNER_AVATARS.tariq,
        countryIso: ord.countryCode || 'AE',
        amountAed: ord.amount,
        scheduledDate: 'Today',
        scheduledTime: ord.createdAt || 'Now',
        promoCode: '',
        status: mapOrderToBookingStatus(ord),
        paymentMethod: ord.paymentMethod?.toLowerCase().includes('cash')
          ? 'cash'
          : ord.paymentMethod?.toLowerCase().includes('wallet')
            ? 'wallet'
            : 'visa',
        deliveryOtp: ord.deliveryOtp || '4820',
        ...(ord.rejectedPartnerIds ? { rejectedPartnerIds: ord.rejectedPartnerIds } : {}),
        ...(ord.acceptDeadlineIso ? { acceptDeadlineIso: ord.acceptDeadlineIso } : {}),
        ...(ord.lastDispatchedAtIso ? { lastDispatchedAtIso: ord.lastDispatchedAtIso } : {}),
      });
    }

    return [...missing, ...merged];
  }, [bookings, finance.orders]);

  const homeConfig = useHomeServiceConfig();
  const pendingApplicationsCount = applications.filter(
    (a) => a.status === 'Pending Review',
  ).length;
  const pendingOthersRequestsCount = homeConfig.othersRequests.filter(
    (r) => r.status === 'Pending' || r.status === 'Priced',
  ).length;

  const handleToggleAdStatus = (id: number) => {
    setAds((prev) => prev.map((ad) => (ad.id === id ? { ...ad, active: !ad.active } : ad)));
  };

  const handleDeleteAd = (id: number) => {
    setAds((prev) => prev.filter((ad) => ad.id !== id));
  };

  const handleSaveAd = (payload: Omit<AdBanner, 'id'>, editingId: number | null) => {
    if (editingId !== null) {
      setAds((prev) => prev.map((ad) => (ad.id === editingId ? { ...payload, id: editingId } : ad)));
    } else {
      const nextId = ads.reduce((max, ad) => Math.max(max, ad.id), 0) + 1;
      setAds((prev) => [{ ...payload, id: nextId }, ...prev]);
    }
  };

  const handleAssignPartner = (bookingId: string, partnerName: string) => {
    const partnerObj = effectivePartners.find((p) => p.name === partnerName);
    setBookings((prev) =>
      prev.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              partnerId: partnerObj?.id ?? null,
              partnerName: partnerName || null,
              partnerPhone: partnerObj?.phone ?? null,
              partnerPhoto: partnerObj?.avatarUrl ?? null,
            }
          : b,
      ),
    );
  };

  const handleUpdateBookingStatus = (
    bookingId: string,
    status: BookingStatus,
    otpCode?: string,
    collectedPaymentType?: CollectedPaymentType,
  ): boolean => {
    const targetBooking = syncedBookings.find((b) => b.id === bookingId);
    if (!targetBooking) return false;

    const financeState = getServiceFinanceState();
    const hsPartnerAuth = session.partnersByService.homeservices;
    const isSelfPartnerActing = userProfile.role === 'Partner' && portalMode !== 'admin';
    const acceptingPartnerName =
      status === 'Scheduled' && targetBooking.status === 'Pending'
        ? isSelfPartnerActing
          ? userProfile.fullName
          : targetBooking.partnerName || hsPartnerAuth?.name || 'Smart Choice Partner'
        : targetBooking.partnerName;
    const acceptingPartnerId =
      status === 'Scheduled' && targetBooking.status === 'Pending'
        ? isSelfPartnerActing
          ? hsPartnerAuth?.id ?? targetBooking.partnerId ?? null
          : targetBooking.partnerId ?? hsPartnerAuth?.id ?? null
        : targetBooking.partnerId;

    // 1. Block Worker if Udhaar > 500 AED when trying to accept a new job
    if (status === 'Scheduled' && targetBooking.status === 'Pending') {
      const walletSummary = getPartnerWalletSummary(financeState, 'homeservices', {
        partnerId: acceptingPartnerId ?? hsPartnerAuth?.id,
        partnerName: acceptingPartnerName ?? userProfile.fullName,
      });
      if (walletSummary.isBlockedByUdhaar) {
        onOrderConfirmed?.('Clear Your Dues To Get New Work');
        return false;
      }
      acceptFinanceOrder(
        bookingId,
        acceptingPartnerName || undefined,
        acceptingPartnerId || undefined,
      );
      setIncomingHomeAlert((prev) => (prev?.id === bookingId ? null : prev));
      onOrderConfirmed?.(`Booking #${bookingId} accepted & confirmed!`);
    }

    if (status === 'In Progress' && targetBooking.status !== 'In Progress') {
      const existingRec = financeState.orders.find((o) => o.id === bookingId);
      if (!existingRec || (existingRec.flowStageIndex ?? 0) < 2) {
        setOrderLiveTrackingStage(bookingId, 2);
      }
    }

    if (status === 'Cancelled' && targetBooking.status !== 'Cancelled') {
      cancelFinanceOrder({
        orderId: bookingId,
        cancelledBy:
          portalMode === 'admin'
            ? 'admin'
            : userProfile.role === 'Partner'
              ? 'partner'
              : 'customer',
        reason:
          portalMode === 'admin'
            ? 'Cancelled by Admin'
            : userProfile.role === 'Partner'
              ? 'Cancelled by Service Partner'
              : 'Cancelled by Customer',
      });
    }

    // 2. Finance settlement when completing a job (order OTP removed)
    if (status === 'Completed' && targetBooking.status !== 'Completed') {
      const existingRec = financeState.orders.find((o) => o.id === bookingId);
      const expectedOtp = targetBooking.deliveryOtp || existingRec?.deliveryOtp || '';

      const serviceCommPct = getHomeServiceCommissionPct(targetBooking.service);
      if (!existingRec) {
        recordServiceOrderToFinanceLedger({
          id: targetBooking.id,
          serviceId: 'homeservices',
          category: targetBooking.service,
          customerName: targetBooking.customerName,
          customerPhone: targetBooking.customerPhone,
          customerPhoto: targetBooking.customerPhoto,
          partnerId: targetBooking.partnerId ?? session.partnersByService.homeservices?.id,
          partnerName: targetBooking.partnerName ?? 'Home Service Worker',
          summary: `${targetBooking.service} — ${targetBooking.subService || 'Service Visit'}`,
          orderPhoto: targetBooking.issuePhotoUrl,
          amount: targetBooking.amountAed,
          paymentMethod: targetBooking.paymentMethod || preferredPayMethod || 'Card',
          countryCode: activeCustomerCountry.isoCode,
          commissionPctOverride: serviceCommPct,
        });
      }

      const resolvedCollectedType: CollectedPaymentType =
        collectedPaymentType ||
        (isCashPaymentMethod(targetBooking.paymentMethod)
          ? 'CASH'
          : (targetBooking.paymentMethod || '').toLowerCase().includes('card')
            ? 'CARD'
            : 'ONLINE');

      const flowRes = completeFinanceOrderWithPayment({
        orderId: bookingId,
        collectedPaymentType: resolvedCollectedType,
        otpCode: otpCode ?? expectedOtp,
        partnerName: targetBooking.partnerName || hsPartnerAuth?.name || userProfile.fullName,
      });

      if (!flowRes.ok) {
        onOrderConfirmed?.(flowRes.error || 'Unable to complete job right now.');
        return false;
      }

      const settledRec = flowRes.orders.find((o) => o.id === bookingId);
      const homeRule = flowRes.rules.homeservices;
      const effectivePct = settledRec?.commissionPct ?? serviceCommPct;
      const commission = settledRec?.eatsCommissionAmount ?? Math.round(
        targetBooking.amountAed * (effectivePct / 100),
      );
      const partnerShare = settledRec?.netPartnerCreditedAmount ?? Math.max(0, targetBooking.amountAed - commission);
      const isHold = settledRec?.payoutStatus === 'Hold Pending Release';
      const isCash = resolvedCollectedType === 'CASH';

      // Sync completion back to any linked Others request
      const linkedOthers = homeConfig.othersRequests.find((r) => r.bookingId === bookingId);
      if (linkedOthers && linkedOthers.status !== 'Completed') {
        updateOthersServiceRequest(linkedOthers.id, {
          status: 'Completed',
          commissionSettled: true,
        });
      }

      if (targetBooking.partnerName && !isHold && !isCash) {
        setPartners((prev) =>
          prev.map((p) =>
            p.name === targetBooking.partnerName
              ? {
                  ...p,
                  completedJobs: p.completedJobs + 1,
                  walletBalanceAed: p.walletBalanceAed + partnerShare,
                }
              : p,
          ),
        );
      } else if (targetBooking.partnerName) {
        setPartners((prev) =>
          prev.map((p) =>
            p.name === targetBooking.partnerName
              ? {
                  ...p,
                  completedJobs: p.completedJobs + 1,
                }
              : p,
          ),
        );
      }

      setTransactions((prev) => [
        {
          id: `#TXN-${Date.now().toString().slice(-4)}`,
          moduleAndMethod: `${targetBooking.service} · ${(
            targetBooking.paymentMethod || preferredPayMethod
          ).toUpperCase()} (${targetBooking.partnerName || 'Partner'})`,
          currency: activeCustomerCountry.currency,
          customerPaid: targetBooking.amountAed,
          commissionAmount: commission,
          commissionLabel: `${effectivePct}% Fee`,
          partnerPayout: partnerShare,
          status: isCash
            ? 'Cash Udhaar Recorded'
            : isHold
              ? `Hold ${homeRule.holdDays} Days`
              : 'Payout Successful',
          controlLabel: isCash ? 'Udhaar Auto-Cut' : isHold ? 'In Hold Window' : 'In Worker Wallet',
        },
        ...prev,
      ]);

      onOrderConfirmed?.(
        isCash
          ? `Work Completed (OTP Verified) for #${bookingId} · Cash payment settled`
          : isHold
            ? `Work Completed (OTP Verified) for #${bookingId} · Your Earning: ${partnerShare} ${activeCustomerCountry.currency}`
            : `Work Completed (OTP Verified) for #${bookingId} · Your Earning: ${partnerShare} ${activeCustomerCountry.currency} released`,
      );
    }

    let cancelledRefundApplied = false;
    let refundAmountAed = 0;

    if (
      status === 'Cancelled' &&
      targetBooking.status !== 'Cancelled' &&
      !targetBooking.refundedToWallet &&
      !isCashPaymentMethod(targetBooking.paymentMethod)
    ) {
      const existingRec = financeState.orders.find((o) => o.id === bookingId);
      const refundable = Number(
        existingRec?.advancePaidAmount ||
          (targetBooking.paymentMethod === 'wallet' ? targetBooking.amountAed : 0),
      );
      if (refundable > 0 && userProfile.role === 'Customer') {
        refundAmountAed = refundable;
        cancelledRefundApplied = true;
        setUserProfile((prev) => {
          const nextBal = Number((Number(prev.walletBalanceAed ?? 0) + refundable).toFixed(2));
          const updated = { ...prev, walletBalanceAed: nextBal };
          appendHomeServiceWalletEntry(
            {
              id: `WAL-REF-${bookingId}-${Date.now()}`,
              title: 'Refund Received',
              subtitle: `Cancelled Booking #${bookingId} (${targetBooking.service})`,
              amountAed: refundable,
              kind: 'credit',
              category: 'refund',
              timeLabel: 'Just now',
            },
            updated,
            'Customer',
          );
          return updated;
        });
        onOrderConfirmed?.(
          `Booking #${bookingId} cancelled · Refund Received (+${refundable} ${activeCustomerCountry.currency}) to Smart Choice Wallet.`,
        );
      }
    }

    if (status === 'Cancelled') {
      setIncomingHomeAlert((prev) => (prev?.id === bookingId ? null : prev));
    }

    setBookings((prev) => {
      const updatedItem: BookingItem = {
        ...targetBooking,
        partnerId: acceptingPartnerId ?? targetBooking.partnerId,
        partnerName: acceptingPartnerName ?? targetBooking.partnerName,
        partnerPhone:
          status === 'Scheduled' && targetBooking.status === 'Pending' && isSelfPartnerActing
            ? userProfile.phone || targetBooking.partnerPhone
            : targetBooking.partnerPhone,
        partnerPhoto:
          status === 'Scheduled' && targetBooking.status === 'Pending' && isSelfPartnerActing
            ? userProfile.photoUrl || targetBooking.partnerPhoto
            : targetBooking.partnerPhoto,
        status,
        ...(collectedPaymentType
          ? {
              paymentMethod:
                collectedPaymentType === 'CASH'
                  ? ('cash' as const)
                  : collectedPaymentType === 'CARD'
                    ? ('card' as const)
                    : ('wallet' as const),
              cashPaid: collectedPaymentType === 'CASH',
            }
          : {}),
        refundedToWallet: targetBooking.refundedToWallet || cancelledRefundApplied,
      };
      if (prev.some((b) => b.id === bookingId)) {
        return prev.map((b) => (b.id === bookingId ? updatedItem : b));
      }
      return [updatedItem, ...prev];
    });

    setActivityEvents((prev) => [
      {
        id: `ACT-${Date.now()}`,
        flag: activeCustomerCountry.flag,
        actor: targetBooking.partnerName || targetBooking.customerName,
        description: cancelledRefundApplied
          ? `Booking #${bookingId} Cancelled · Refunded AED ${refundAmountAed} to Customer Wallet`
          : `Booking #${bookingId} marked ${status}`,
        timestampLabel: 'Just now · Live Sync',
        tone: status === 'Completed' ? 'success' : 'primary',
      },
      ...prev,
    ]);
    return true;
  };

  const handleConfirmCashPayment = (bookingId: string) => {
    const targetBooking = bookings.find((b) => b.id === bookingId);
    if (!targetBooking || targetBooking.status !== 'Completed') return;

    const financeState = getServiceFinanceState();
    if (!financeState.orders.some((o) => o.id === bookingId)) {
      recordServiceOrderToFinanceLedger({
        id: targetBooking.id,
        serviceId: 'homeservices',
        category: targetBooking.service,
        customerName: targetBooking.customerName,
        customerPhone: targetBooking.customerPhone,
        customerPhoto: targetBooking.customerPhoto,
        partnerId: targetBooking.partnerId ?? session.partnersByService.homeservices?.id,
        partnerName: targetBooking.partnerName ?? 'Home Service Worker',
        summary: `${targetBooking.service} — ${targetBooking.subService || 'Service Visit'}`,
        orderPhoto: targetBooking.issuePhotoUrl,
        amount: targetBooking.amountAed,
        paymentMethod: 'Cash',
        countryCode: activeCustomerCountry.isoCode,
      });
    }
    const flowRes = advanceFinanceOrderFlow(bookingId, {
      forceComplete: true,
      markCashCollected: true,
    });
    void flowRes;

    setBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, paymentMethod: 'cash', cashPaid: true } : b)),
    );
    setActivityEvents((prev) => [
      {
        id: `ACT-${Date.now()}`,
        flag: activeCustomerCountry.flag,
        actor: targetBooking.customerName,
        description: `Cash On Visit Paid (${activeCustomerCountry.currency} ${targetBooking.amountAed}) for #${bookingId}`,
        timestampLabel: 'Just now · Payment Synced',
        tone: 'success',
      },
      ...prev,
    ]);
    onOrderConfirmed?.(
      `Cash Payment Confirmed (${targetBooking.amountAed} ${activeCustomerCountry.currency}) for #${bookingId}`,
    );
  };

  const handleVerifyAdminLogin = (phone: string, secret: string) => {
    const cleanPhoneDigits = phone.replace(/\D+/g, '');
    const cleanSecret = secret.trim();
    if (
      cleanPhoneDigits.endsWith('501000001') &&
      (cleanSecret === 'SmartAdmin@2026' || cleanSecret === 'admin2026')
    ) {
      setIsAdminAuthenticated(true);
      return true;
    }
    return false;
  };

  const handlePartnerRejectBooking = (
    bookingId: string,
    meta?: {
      reason?: 'timeout' | 'decline';
      reassigned?: boolean;
      nextPartnerId?: string;
      nextPartnerName?: string;
      rejectedPartnerIds?: string[];
      acceptDeadlineIso?: string;
    },
  ) => {
    silencePartnerOrderRing(bookingId);
    setIncomingHomeAlert((prev) => (prev?.id === bookingId ? null : prev));
    if (meta) {
      setBookings((prev) =>
        prev.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                status: 'Pending',
                partnerId: meta.nextPartnerId || null,
                partnerName: meta.nextPartnerName || null,
                ...(Array.isArray(meta.rejectedPartnerIds)
                  ? { rejectedPartnerIds: meta.rejectedPartnerIds }
                  : {}),
                ...(meta.acceptDeadlineIso
                  ? { acceptDeadlineIso: meta.acceptDeadlineIso }
                  : {}),
              }
            : b,
        ),
      );
      return;
    }

    const cur = syncedBookings.find((b) => b.id === bookingId);
    if (cur && cur.status !== 'Pending') {
      const ok = handleUpdateBookingStatus(bookingId, 'Cancelled');
      if (ok) {
        onOrderConfirmed?.(`Booking #${bookingId} rejected & synced with Customer.`);
      }
      return;
    }

    const liveAuth = getAuthSession();
    const hsPartnerId =
      liveAuth.partnersByService?.homeservices?.id ||
      auth.currentUser?.uid ||
      userProfile.phone ||
      '';
    const partnerAliases = [
      hsPartnerId,
      auth.currentUser?.uid || '',
      userProfile.phone,
    ].filter(Boolean);
    const fallbackPartners = effectivePartners.map((p) => ({
      id: p.id,
      name: p.name,
      countryCode: p.countryIso,
      availability: p.availability,
    }));

    void declineAndReassignServiceOrder(bookingId, hsPartnerId, {
      partnerAliases,
      fallbackPartners,
      reason: 'decline',
    }).then((r) => {
      setBookings((prev) =>
        prev.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                status: 'Pending',
                partnerId: r.order?.partnerId ?? null,
                partnerName: r.order?.partnerName ?? null,
                ...(r.order?.rejectedPartnerIds
                  ? { rejectedPartnerIds: r.order.rejectedPartnerIds }
                  : {}),
                ...(r.order?.acceptDeadlineIso
                  ? { acceptDeadlineIso: r.order.acceptDeadlineIso }
                  : {}),
              }
            : b,
        ),
      );
      onOrderConfirmed?.(
        r.reassigned && r.order?.partnerName
          ? `Order #${bookingId} passed & forwarded to ${r.order.partnerName}.`
          : `Order #${bookingId} passed to next online specialist.`,
      );
    });
  };

  useEffect(() => {
    if (session.activeRole !== 'partner' || !incomingHomeAlert) return;
    const alertItem = incomingHomeAlert;
    const deadlineMs = alertItem.acceptDeadlineIso
      ? Date.parse(alertItem.acceptDeadlineIso) || Date.now() + 30_000
      : Date.now() + 30_000;
    const offerKey = `${alertItem.id}:${alertItem.acceptDeadlineIso || deadlineMs}`;

    const tick = () => {
      const rem = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setIncomingHomeCountdownSec(rem);
      if (rem <= 0 && !incomingHomeTimeoutRef.current.has(offerKey)) {
        incomingHomeTimeoutRef.current.add(offerKey);
        silencePartnerOrderRing(alertItem.id);
        setIncomingHomeAlert((prev) => (prev?.id === alertItem.id ? null : prev));
        const liveAuth = getAuthSession();
        const hsPartnerId =
          liveAuth.partnersByService?.homeservices?.id ||
          auth.currentUser?.uid ||
          userProfile.phone ||
          '';
        const partnerAliases = [
          hsPartnerId,
          auth.currentUser?.uid || '',
          userProfile.phone,
        ].filter(Boolean);
        const fallbackPartners = effectivePartners.map((p) => ({
          id: p.id,
          name: p.name,
          countryCode: p.countryIso,
          availability: p.availability,
        }));
        void declineAndReassignServiceOrder(alertItem.id, hsPartnerId, {
          partnerAliases,
          fallbackPartners,
          reason: 'timeout',
        }).then((r) => {
          setBookings((prev) =>
            prev.map((b) =>
              b.id === alertItem.id
                ? {
                    ...b,
                    status: 'Pending',
                    partnerId: r.order?.partnerId ?? null,
                    partnerName: r.order?.partnerName ?? null,
                    ...(r.order?.rejectedPartnerIds
                      ? { rejectedPartnerIds: r.order.rejectedPartnerIds }
                      : {}),
                    ...(r.order?.acceptDeadlineIso
                      ? { acceptDeadlineIso: r.order.acceptDeadlineIso }
                      : {}),
                  }
                : b,
            ),
          );
          onOrderConfirmed?.(
            r.reassigned && r.order?.partnerName
              ? `30s timeout — Order #${alertItem.id} automatically forwarded to ${r.order.partnerName}.`
              : `30s timeout — Order #${alertItem.id} automatically passed to next online specialist.`,
          );
        });
      }
    };

    const guardedTick = () => {
      if (document.hidden) return;
      tick();
    };
    tick();
    const timer = window.setInterval(guardedTick, 1000);
    return () => window.clearInterval(timer);
  }, [
    session.activeRole,
    incomingHomeAlert,
    effectivePartners,
    userProfile.phone,
    onOrderConfirmed,
  ]);

  const handleCreateBooking = (payload: BookingSubmitPayload): BookingItem | null => {
    const orderCountryIso =
      normalizeCountryIso(
        session.customer?.countryCode || payload.countryIso || activeCustomerCountry.isoCode
      ) || 'AE';
    const availability = checkCountryPartnerAvailability({
      serviceId: 'homeservices',
      countryCode: orderCountryIso,
      address: payload.area,
      customerLat: payload.customerLat,
      customerLng: payload.customerLng,
      specialtyHint: payload.service,
    });
    if (!availability.matched) {
      onOrderConfirmed?.(availability.message);
      return null;
    }

    const existingIds = new Set([
      ...bookings.map((b) => b.id),
      ...getServiceFinanceState().orders.map((o) => o.id),
    ]);
    let newId = `SC-${Date.now().toString().slice(-3)}${Math.floor(10 + Math.random() * 89)}`;
    while (existingIds.has(newId)) {
      newId = `SC-${Math.floor(10000 + Math.random() * 89999)}`;
    }
    const generatedOtp = String(Math.floor(1000 + Math.random() * 9000));
    const resolvedCustomerPhoto =
      payload.customerPhoto ||
      session.customer?.photoUrl ||
      (userProfile.role === 'Customer' ? userProfile.photoUrl : undefined);
    // Do NOT pre-assign a worker before acceptance — broadcast to all nearby available partners.
    // First partner to Accept will be assigned via handleUpdateBookingStatus.
    const created: BookingItem = {
      ...payload,
      id: newId,
      customerPhoto: resolvedCustomerPhoto,
      countryIso: availability.countryCode,
      paymentMethod: payload.paymentMethod ?? preferredPayMethod,
      partnerId: null,
      partnerName: null,
      companyName: null,
      partnerPhone: null,
      partnerPhoto: null,
      status: payload.status ?? 'Pending',
      deliveryOtp: payload.deliveryOtp || generatedOtp,
    };

    const resolvedCustomerCity = extractCityFromText(created.area, availability.countryCode) || undefined;
    const financeRec = recordServiceOrderToFinanceLedger({
      id: newId,
      serviceId: 'homeservices',
      serviceName: created.service || 'Home Services',
      category: created.service,
      customerName: created.customerName,
      customerPhone: created.customerPhone || session.customer?.mobile,
      customerPhoto: created.customerPhoto,
      customerAddress: created.area,
      partnerId: undefined,
      partnerName: undefined,
      summary: `${created.service} — ${created.subService || 'Service Visit'}`,
      orderPhoto: created.issuePhotoUrl,
      amount: created.amountAed,
      paymentMethod: created.paymentMethod || 'Card',
      countryCode: availability.countryCode,
      orderCountry: availability.orderCountry,
      orderCity: resolvedCustomerCity,
      date: created.scheduledDate,
      time: created.scheduledTime,
      commissionPctOverride: getHomeServiceCommissionPct(created.service),
      deliveryOtp: created.deliveryOtp,
      customerLat: payload.customerLat,
      customerLng: payload.customerLng,
      hasExplicitLocation: Boolean(payload.hasUserPinnedLocation || resolvedCustomerCity),
      meta: { homeBooking: created },
    });

    const createdWithOtp: BookingItem = {
      ...created,
      deliveryOtp: financeRec.deliveryOtp || created.deliveryOtp || '4820',
    };

    // Strict Customer Wallet Rule & Role Isolation:
    // - Paid via Smart Choice Wallet -> DEDUCT from Customer Wallet ONLY & record "Payment Sent To Provider" (-) under Customer scope.
    // - Paid via Bank / Mobile / Card / Cash -> Customer Wallet remains UNCHANGED (money goes to Company Account -> Commission -> Partner).
    // - Partner Wallet is strictly isolated and never charged or credited by Customer checkout directly.
    const chargeAmountAed = Number(financeRec.advancePaidAmount || created.amountAed || 0);
    if (created.paymentMethod === 'wallet' && chargeAmountAed > 0) {
      setUserProfile((prev) => {
        if (prev.role === 'Partner') {
          appendHomeServiceWalletEntry(
            {
              id: `WAL-PAY-${newId}-${Date.now()}`,
              title: 'Payment Sent To Provider',
              subtitle: `Booking #${newId} (${created.partnerName || created.service}) · Paid from Customer Wallet`,
              amountAed: chargeAmountAed,
              kind: 'debit',
              category: 'payment_debit',
              timeLabel: 'Just now',
            },
            prev,
            'Customer',
          );
          return prev;
        }
        const currentBal = Number(prev.walletBalanceAed ?? 0);
        const nextBal = Math.max(0, Number((currentBal - chargeAmountAed).toFixed(2)));
        const updated = { ...prev, walletBalanceAed: nextBal };
        appendHomeServiceWalletEntry(
          {
            id: `WAL-PAY-${newId}-${Date.now()}`,
            title: 'Payment Sent To Provider',
            subtitle: `Booking #${newId} (${created.partnerName || created.service}) · Paid from Wallet`,
            amountAed: chargeAmountAed,
            kind: 'debit',
            category: 'payment_debit',
            timeLabel: 'Just now',
          },
          updated,
          'Customer',
        );
        return updated;
      });
    } else if (!isCashPaymentMethod(created.paymentMethod) && chargeAmountAed > 0) {
      appendHomeServiceWalletEntry(
        {
          id: `WAL-EXT-${newId}-${Date.now()}`,
          title: 'Payment Sent To Provider',
          subtitle: `Booking #${newId} (${created.paymentMethod || 'Online'}) → Company Account · Wallet Unchanged`,
          amountAed: chargeAmountAed,
          kind: 'neutral',
          category: 'external_payment',
          timeLabel: 'Just now',
        },
        userProfile,
        'Customer',
      );
    }

    setBookings((prev) => [createdWithOtp, ...prev.filter((b) => b.id !== created.id)]);

    try {
      const rawSvc = window.localStorage.getItem('sc_service_orders_v1');
      const existingSvc = rawSvc ? (JSON.parse(rawSvc) as Array<Record<string, unknown>>) : [];
      const svcEntry = {
        id: created.id,
        serviceId: 'homeservices',
        serviceTitle: 'Home Services',
        itemsSummary: `${created.service} — ${created.subService || 'Service Visit'}`,
        address: created.area,
        total: created.amountAed,
        timestamp: `${created.scheduledDate} ${created.scheduledTime}`,
        status: 'Pending',
      };
      window.localStorage.setItem('sc_service_orders_v1', JSON.stringify([svcEntry, ...existingSvc]));
      window.dispatchEvent(new CustomEvent('sc-admin-config-updated'));
    } catch {
      // ignore
    }

    const homeRule = getServiceRule('homeservices');
    onOrderConfirmed(
      isCashPaymentMethod(created.paymentMethod)
        ? `Home Service #${created.id} booked · Total: ${created.amountAed} ${activeCustomerCountry.currency} (Cash On Visit)`
        : created.paymentMethod === 'wallet'
          ? `Home Service #${created.id} booked · Deducted ${chargeAmountAed} ${activeCustomerCountry.currency} from Smart Choice Wallet`
          : `Home Service #${created.id} booked · ${homeRule.advancePct}% Advance Paid (${financeRec.advancePaidAmount} ${activeCustomerCountry.currency}) via ${created.paymentMethod}`
    );

    setCustomers((prev) => {
      const idx = prev.findIndex(
        (c) =>
          c.phone.replace(/\D+/g, '') === created.customerPhone.replace(/\D+/g, '') ||
          c.name.toLowerCase() === created.customerName.toLowerCase(),
      );
      if (idx >= 0) {
        return prev.map((c, i) =>
          i === idx
            ? {
                ...c,
                bookingsCount: c.bookingsCount + 1,
                area: created.area,
                lastActiveLabel: 'Active Booking',
              }
            : c,
        );
      }
      const initials = created.customerName
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('');
      return [
        {
          id: `#CU-${8820 + prev.length}`,
          initials: initials || 'CU',
          avatarColor: 'primary',
          name: created.customerName,
          phone: created.customerPhone,
          email: created.customerEmail || userProfile.email,
          address: created.area,
          residencyType: userProfile.residencyType,
          flag: activeCustomerCountry.flag,
          countryPhoneCode: `${activeCustomerCountry.name} (${activeCustomerCountry.phoneCode})`,
          city: COUNTRY_PRIMARY_CITY[activeCustomerCountry.isoCode] || activeCustomerCountry.name,
          area: created.area.split(',')[0] || 'Central',
          online: true,
          lastActiveLabel: 'Booked Now',
          registeredAt: 'Today',
          bookingsCount: 1,
          totalPaidLabel: `${activeCustomerCountry.currency} ${created.amountAed}`,
          disputesCount: 0,
          photosCount: created.issuePhotoUrl ? 1 : 0,
          status: 'Verified',
        },
        ...prev,
      ];
    });

    if (created.partnerName) {
      const assignedPartnerName = created.partnerName;
      setChatThreads((prev) => {
        if (prev.some((t) => t.name.toLowerCase() === assignedPartnerName.toLowerCase())) {
          return prev.map((t) =>
            t.name.toLowerCase() === assignedPartnerName.toLowerCase()
              ? {
                  ...t,
                  messages: [
                    ...t.messages,
                    {
                      id: `MSG-${Date.now()}`,
                      sender: 'peer',
                      type: 'text',
                      text: `Booking ${created.id} (${created.service}) confirmed for ${created.scheduledDate} at ${created.scheduledTime}. Location: ${created.area}.`,
                      timestamp: 'Just now',
                    },
                  ],
                }
              : t,
          );
        }
        const pInitials = assignedPartnerName
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() || '')
          .join('');
        return [
          {
            id: `CHAT-${created.id}`,
            name: assignedPartnerName,
            roleLabel: `${created.service} Specialist · Assigned`,
            initials: pInitials || 'SP',
            avatarUrl: created.partnerPhoto || undefined,
            online: true,
            bookingServiceKey: 'ac',
            messages: [
              {
                id: `MSG-${Date.now()}`,
                sender: 'peer',
                type: 'text',
                text: `Hello ${created.customerName}! I am assigned to your booking ${created.id} (${created.service}) at ${created.area}.`,
                timestamp: 'Just now',
              },
            ],
          },
          ...prev,
        ];
      });
    }

    setActivityEvents((prev) => [
      {
        id: `ACT-${Date.now()}`,
        flag: activeCustomerCountry.flag,
        actor: payload.customerName,
        description: `New ${payload.service} Booking (#${newId}) → ${
          created.partnerName || 'Queue'
        }`,
        timestampLabel: 'Just now · Mobile App',
        tone: 'primary',
      },
      ...prev,
    ]);

    return createdWithOtp;
  };

  const handleSubmitPartnerApplication = (payload: NewPartnerApplicationPayload) => {
    const nextId = applications.reduce((max, a) => Math.max(max, a.id), 0) + 1;
    setApplications((prev) => [{ ...payload, id: nextId, status: 'Pending Review' }, ...prev]);

    const targetIso =
      countries.find(
        (c) =>
          c.name.toLowerCase() === payload.country.toLowerCase() ||
          (payload.country === 'UAE' && c.isoCode === 'AE'),
      )?.isoCode || activeCustomerCountry.isoCode;

    const promoWindow = createSevenDayWindow();
    const todayIsoDate = promoWindow.createdAt.slice(0, 10);

    setPartners((prev) => {
      const displayName =
        payload.isCompany && payload.companyName ? payload.companyName : payload.fullName;
      if (prev.some((p) => p.name.toLowerCase() === displayName.toLowerCase())) return prev;
      return [
        {
          id: `SP-${107 + prev.length}`,
          name: displayName,
          trade: payload.category,
          countryIso: targetIso,
          city: payload.city,
          serviceArea: payload.serviceArea || payload.city,
          avatarUrl: payload.avatarUrl,
          workPhotoUrl: payload.workPhotoUrl,
          emiratesIdDocUrl: payload.emiratesIdDocUrl,
          certificateDocUrl: payload.certificateDocUrl,
          rating: 5,
          completedJobs: 0,
          walletBalanceAed: 0,
          availability: 'Online',
          phone: payload.companyPhone || payload.phone,
          email: payload.email,
          address: payload.companyAddress || payload.address,
          skills: payload.skills,
          experienceYears: payload.experienceYears,
          isCompany: payload.isCompany,
          companyName: payload.companyName,
          companyPhone: payload.companyPhone,
          companyAddress: payload.companyAddress,
          tradeLicenseNumber: payload.tradeLicenseNumber,
          teamMembers: payload.teamMembers,
          joinedDate: todayIsoDate,
          createdAt: promoWindow.createdAt,
          approvedAt: promoWindow.approvedAt,
          featuredUntil: promoWindow.featuredUntil,
        },
        ...(payload.teamMembers ?? [])
          .filter((tm) => tm.name.trim())
          .map((tm, idx) => ({
            id: `SP-${108 + prev.length + idx}`,
            name: tm.name.trim(),
            trade: tm.trade || payload.category,
            countryIso: targetIso,
            city: payload.city,
            serviceArea: payload.serviceArea || payload.city,
            avatarUrl: payload.avatarUrl,
            workPhotoUrl: payload.workPhotoUrl,
            rating: 5,
            completedJobs: 0,
            walletBalanceAed: 0,
            availability: 'Online' as PartnerAvailability,
            phone: tm.phone || payload.companyPhone || payload.phone,
            isCompany: true,
            companyName: payload.companyName,
            companyPhone: payload.companyPhone,
            joinedDate: todayIsoDate,
            createdAt: promoWindow.createdAt,
            approvedAt: promoWindow.approvedAt,
            featuredUntil: promoWindow.featuredUntil,
          })),
        ...prev,
      ];
    });

    setActivityEvents((prev) => [
      {
        id: `ACT-${Date.now()}`,
        flag: activeCustomerCountry.flag,
        actor: payload.isCompany && payload.companyName ? payload.companyName : payload.fullName,
        description: payload.isCompany
          ? `Registered Company (${payload.category}) with ${
              (payload.teamMembers?.length ?? 0) + 1
            } professionals`
          : `Registered ${payload.category} Professional`,
        timestampLabel: 'Just now · Active in App',
        tone: 'primary',
      },
      ...prev,
    ]);
  };

  const handleApprovePartner = (id: number) => {
    const target = applications.find((a) => a.id === id);
    if (!target) return;
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: 'Approved · Login Active' } : a)),
    );
    const displayName =
      target.isCompany && target.companyName ? target.companyName : target.fullName;
    if (!partners.some((p) => p.name.toLowerCase() === displayName.toLowerCase())) {
      const matchedCountry = countries.find(
        (c) =>
          c.name.toLowerCase() === target.country.toLowerCase() ||
          (target.country === 'UAE' && c.isoCode === 'AE'),
      );
      const promoWindow = createSevenDayWindow();
      setPartners((prev) => [
        {
          id: `SP-${107 + prev.length}`,
          name: displayName,
          trade: target.category,
          countryIso: matchedCountry?.isoCode || activeCustomerCountry.isoCode,
          city: target.city,
          serviceArea: target.serviceArea || target.city,
          avatarUrl: target.avatarUrl,
          workPhotoUrl: target.workPhotoUrl,
          emiratesIdDocUrl: target.emiratesIdDocUrl,
          certificateDocUrl: target.certificateDocUrl,
          rating: 5,
          completedJobs: 0,
          walletBalanceAed: 0,
          availability: 'Online',
          phone: target.companyPhone || target.phone,
          address: target.companyAddress,
          experienceYears: target.experienceYears,
          isCompany: target.isCompany,
          companyName: target.companyName,
          companyPhone: target.companyPhone,
          companyAddress: target.companyAddress,
          tradeLicenseNumber: target.tradeLicenseNumber,
          teamMembers: target.teamMembers,
          joinedDate: promoWindow.createdAt.slice(0, 10),
          createdAt: promoWindow.createdAt,
          approvedAt: promoWindow.approvedAt,
          featuredUntil: promoWindow.featuredUntil,
        },
        ...prev,
      ]);
    }
    setActivityEvents((prev) => [
      {
        id: `ACT-${Date.now()}`,
        flag: activeCustomerCountry.flag,
        actor: displayName,
        description: 'Account Approved by Main Admin · Login Active',
        timestampLabel: 'Just now · GST',
        tone: 'success',
      },
      ...prev,
    ]);
  };

  const handleRejectPartner = (id: number, reason: string) => {
    const target = applications.find((a) => a.id === id);
    if (!target) return;
    setApplications((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: 'Rejected', rejectionReason: reason } : a)),
    );
    setActivityEvents((prev) => [
      {
        id: `ACT-${Date.now()}`,
        flag: activeCustomerCountry.flag,
        actor: target.fullName,
        description: `Application Declined (${reason})`,
        timestampLabel: 'Just now · GST',
        tone: 'muted',
      },
      ...prev,
    ]);
  };

  const handleUpdateAppeal = (id: string, status: string) => {
    setAppeals((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
  };

  const handleChangePartnerAvailability = (id: string, availability: PartnerAvailability) => {
    setPartners((prev) => prev.map((p) => (p.id === id ? { ...p, availability } : p)));
  };

  const handleToggleSelfPartnerAvailability = () => {
    const nextAvailability: PartnerAvailability =
      (userProfile.availability || 'Online') === 'Online' ? 'Busy' : 'Online';
    setUserProfile((prev) => ({ ...prev, availability: nextAvailability }));
    setPartnerOnlineStatus(
      'homeservices',
      auth.currentUser?.uid || session.partnersByService.homeservices?.id,
      nextAvailability === 'Online',
    );
    void upsertPartnerDirectoryToFirestore({
      partnerId: auth.currentUser?.uid || session.partnersByService.homeservices?.id,
      serviceId: 'homeservices',
      name: userProfile.fullName,
      countryCode: activeCustomerCountry.isoCode,
      city: userProfile.serviceArea,
      area: userProfile.serviceArea,
      specialty: userProfile.trade,
      isOnline: nextAvailability === 'Online',
      approvalStatus: 'approved',
    });
    void syncPartnerAccountToServer({
      id:
        session.partnersByService.homeservices?.id ||
        auth.currentUser?.uid ||
        'partner-homeservices',
      serviceId: 'homeservices',
      name: userProfile.fullName,
      mobile: userProfile.phone,
      countryCode: activeCustomerCountry.isoCode,
      city: userProfile.serviceArea,
      address: userProfile.address,
      isOnline: nextAvailability === 'Online',
      approvalStatus: 'approved',
    });
    setPartners((prev) =>
      prev.map((p) =>
        p.name.toLowerCase() === userProfile.fullName.toLowerCase() ||
        p.phone.replace(/\D+/g, '') === userProfile.phone.replace(/\D+/g, '')
          ? { ...p, availability: nextAvailability }
          : p,
      ),
    );
    if (nextAvailability === 'Online') {
      requestPartnerNotificationPermission();
      void hydrateServiceOrdersFromServer({ notifyNew: true });
      onOrderConfirmed?.('You are now Online (ON) · Live Firestore bookings & Pending queue synced.');
    } else {
      onOrderConfirmed?.('You are Offline (OFF) · New bookings will save in Pending until you come Online.');
    }
  };

  const handleUpdateProfile = (next: UserProfile) => {
    setUserProfile(next);
    if (next.role === 'Partner' && userProfile.role !== 'Partner') {
      setActiveMobileScreen('home');
      setMobileHomeTab((prev) => (prev === 'home' || prev === 'saved' ? 'requests' : prev));
    }
    if (next.role === 'Partner') {
      const wasAlreadyPartner = userProfile.role === 'Partner';
      setPartners((prev) => {
        const idx = prev.findIndex(
          (p) =>
            p.name.toLowerCase() === userProfile.fullName.toLowerCase() ||
            p.phone.replace(/\D+/g, '') === next.phone.replace(/\D+/g, ''),
        );
        if (idx >= 0) {
          return prev.map((p, i) =>
            i === idx
              ? {
                  ...p,
                  name: next.fullName,
                  phone: next.phone,
                  email: next.email,
                  address: next.address,
                  avatarUrl: next.photoUrl,
                  trade: next.trade,
                  serviceArea: next.serviceArea || p.serviceArea,
                  workPhotoUrl: next.workPhotoUrl || p.workPhotoUrl,
                  emiratesIdDocUrl: next.idDocUrl || p.emiratesIdDocUrl,
                  certificateDocUrl: next.certificateDocUrl || p.certificateDocUrl,
                  availability: next.availability || p.availability,
                  skills: next.skills,
                  walletBalanceAed:
                    wasAlreadyPartner && typeof next.walletBalanceAed === 'number'
                      ? next.walletBalanceAed
                      : p.walletBalanceAed,
                }
              : p,
          );
        }
        return prev;
      });
    } else if (next.role === 'Customer') {
      setCustomers((prev) =>
        prev.map((c) =>
          c.name.toLowerCase() === userProfile.fullName.toLowerCase() ||
          c.phone.replace(/\D+/g, '') === next.phone.replace(/\D+/g, '')
            ? {
                ...c,
                name: next.fullName,
                phone: next.phone,
                email: next.email,
                address: next.address,
                residencyType: next.residencyType,
              }
            : c,
        ),
      );
    }
  };

  const handleChatWithPeer = (
    peerName: string,
    roleLabel: string,
    serviceKey?: string,
    avatarUrl?: string | null,
  ) => {
    const existing = chatThreads.find((t) => t.name.toLowerCase() === peerName.toLowerCase());
    if (existing) {
      setActiveChatThreadId(existing.id);
    } else {
      const newThreadId = `CHAT-${Date.now()}`;
      const newThread: ChatThread = {
        id: newThreadId,
        name: peerName,
        roleLabel,
        initials:
          peerName
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() || '')
            .join('') || 'SC',
        avatarUrl: avatarUrl || undefined,
        online: true,
        bookingServiceKey: serviceKey || 'ac',
        messages: [
          {
            id: `MSG-${Date.now()}`,
            sender: 'peer',
            type: 'text',
            text: `Hello! Connected directly with ${peerName} (${roleLabel}). Send a text, photo, voice note, or live location below.`,
            timestamp: 'Just now',
          },
        ],
      };
      setChatThreads((prev) => [newThread, ...prev]);
      setActiveChatThreadId(newThreadId);
    }
    setMobileHomeTab('messages');
    setActiveMobileScreen('home');
  };

  const handleReleaseTransaction = (id: string) => {
    setTransactions((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, status: 'Payout Successful', controlLabel: 'Released' } : t,
      ),
    );
  };

  const handleAddManager = (payload: Omit<CountryManager, 'id'>) => {
    setManagers((prev) => [...prev, { ...payload, id: `MGR-${prev.length + 1}` }]);
  };

  const handleToggleManagerCommissionAccess = (id: string) => {
    setManagers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, commissionAccess: !m.commissionAccess } : m)),
    );
  };

  const handleChangeCountryStatus = (id: string, status: CountryItem['status']) => {
    setCountries((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)));
  };

  const handleAddCountry = (payload: Omit<CountryItem, 'id'>) => {
    setCountries((prev) => [
      ...prev,
      { ...payload, id: `CTY-${payload.isoCode}-${prev.length}` },
    ]);
  };

  const handleCycleAreaKm = (id: string) => {
    const steps = [5, 10, 15, 25, 35];
    setAreas((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const idx = steps.indexOf(a.km);
        const nextKm = steps[(idx + 1) % steps.length];
        return { ...a, km: nextKm };
      }),
    );
  };

  const handleToggleAreaActive = (id: string) => {
    setAreas((prev) => prev.map((a) => (a.id === id ? { ...a, active: !a.active } : a)));
  };

  const handleAddArea = (payload: Omit<ZoneArea, 'id'>) => {
    setAreas((prev) => [...prev, { ...payload, id: `AR-${prev.length + 1}` }]);
  };

  const handleUpdatePartnerZone = (id: string, patch: Partial<PartnerZoneAssignment>) => {
    setPartnerZones((prev) => prev.map((pz) => (pz.id === id ? { ...pz, ...patch } : pz)));
  };

  const handleSyncFxRates = () => {
    setCountries((prev) =>
      prev.map((c) => {
        if (c.currency === 'USD' || c.currency === 'AED' || c.currency === 'SAR') return c;
        const delta = 1 + (Math.random() * 0.004 - 0.002);
        return { ...c, fxRatePerUsd: Number((c.fxRatePerUsd * delta).toFixed(4)) };
      }),
    );
  };

  const handleJumpToServiceBookings = (service: string) => {
    setBookingsServiceFilter(service);
    setPortalMode('admin');
    setActiveSection('bookings');
  };

  const handleToggleSavedService = (serviceId: string) => {
    setSavedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId],
    );
  };

  const handleSendChatMessage = (
    threadId: string,
    msg: Omit<ChatMessage, 'id' | 'timestamp'>,
  ) => {
    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const created: ChatMessage = {
      ...msg,
      id: `MSG-${Date.now()}`,
      timestamp: nowLabel,
    };
    setChatThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, created] } : t)),
    );
  };

  const handleRegisterCustomer = (c: {
    name: string;
    phone: string;
    email: string;
    address: string;
    residencyType?: string;
  }) => {
    const initials = c.name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    setCustomers((prev) => [
      {
        id: `#CU-${8820 + prev.length}`,
        initials: initials || 'CU',
        avatarColor: 'primary',
        name: c.name,
        phone: c.phone,
        email: c.email,
        address: c.address,
        residencyType: c.residencyType,
        flag: activeCustomerCountry.flag,
        countryPhoneCode: `${activeCustomerCountry.name} (${activeCustomerCountry.phoneCode})`,
        city: COUNTRY_PRIMARY_CITY[activeCustomerCountry.isoCode] || activeCustomerCountry.name,
        area: c.address.split(',')[0] || 'Central',
        online: true,
        lastActiveLabel: 'Online Now',
        registeredAt: 'Just now',
        bookingsCount: 0,
        totalPaidLabel: `${activeCustomerCountry.currency} 0`,
        disputesCount: 0,
        photosCount: 0,
        status: 'Verified',
      },
      ...prev,
    ]);
  };

  return (
    <div className="hs-app-scope min-h-[100dvh] w-full overflow-x-clip flex flex-col md:flex-row bg-surface text-on-surface relative">
      {portalMode === 'admin' && isAdminAuthenticated && (
        <header className="md:hidden sticky top-0 z-40 bg-surface-container-low border-b border-outline-variant px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <HsResilientImage
              src={SMART_CHOICE_LOGO}
              alt="Smart Choice Home Logo"
              className="h-8 w-8 rounded-sm object-contain shrink-0"
              fallbackIcon="home_repair_service"
            />
            <span className="font-headline text-[16px] font-bold text-on-surface truncate">
              Smart Choice
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex items-center gap-1.5 rounded-md bg-surface-container px-3 py-1.5 font-label text-[13px] font-semibold text-on-surface whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              menu
            </span>
            <span>Menu</span>
          </button>
        </header>
      )}

      <Sidebar
        portalMode={portalMode}
        isAdminUnlocked={isAdminAuthenticated && portalMode === 'admin'}
        isPartnerView={
          session.activeRole === 'partner' ||
          (session.activeRole !== 'customer' && userProfile.role === 'Partner')
        }
        activeSection={activeSection}
        activeMobileScreen={activeMobileScreen}
        activeMobileTab={mobileHomeTab}
        onSelectAdminSection={(sec) => {
          if (!isAdminAuthenticated) return;
          if (sec === 'bookings') setBookingsServiceFilter('All');
          setPortalMode('admin');
          setActiveSection(sec);
        }}
        onSelectMobileScreen={(scr) => {
          setIsAdminAuthenticated(false);
          setPortalMode('mobile');
          if (scr === 'booking') setBookingInitialServiceKey('direct');
          setActiveMobileScreen(scr);
        }}
        onSelectMobileTab={(tab) => {
          setIsAdminAuthenticated(false);
          setPortalMode('mobile');
          setActiveMobileScreen('home');
          setMobileHomeTab(tab as MobileHomeTab);
        }}
        onExitAdmin={() => {
          setIsAdminAuthenticated(false);
          setPortalMode('mobile');
          setActiveMobileScreen('home');
        }}
        onBackToSuperApp={() => {
          setIsAdminAuthenticated(false);
          setPortalMode('mobile');
          onBack();
        }}
        pendingApplicationsCount={pendingApplicationsCount}
        pendingOthersRequestsCount={pendingOthersRequestsCount}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <main
        className={`flex-1 min-w-0 max-w-[1440px] ${
          portalMode === 'mobile' ? 'p-0 md:p-6' : 'p-4 sm:p-6'
        }`}
      >
        {portalMode === 'admin' && isAdminAuthenticated ? (
          <>
            {activeSection === 'overview' && (
              <OverviewScreen
                ads={ads}
                bookings={syncedBookings}
                applications={applications}
                appeals={appeals}
                partners={effectivePartners}
                countries={countries}
                onNavigate={setActiveSection}
                onJumpToServiceBookings={handleJumpToServiceBookings}
                onManualAssignQueue={() => handleAssignPartner('SC-88413', 'Tariq Mansoori')}
              />
            )}
            {activeSection === 'bookings' && (
              <BookingsScreen
                key={bookingsServiceFilter}
                bookings={syncedBookings}
                partners={effectivePartners}
                initialServiceFilter={bookingsServiceFilter}
                onAssignPartner={handleAssignPartner}
                onUpdateStatus={handleUpdateBookingStatus}
                onCreateBooking={handleCreateBooking}
              />
            )}
            {activeSection === 'applications' && (
              <ApplicationsScreen
                applications={applications}
                appeals={appeals}
                customers={customers}
                bookings={syncedBookings}
                activityEvents={activityEvents}
                activePartnersCount={effectivePartners.length}
                onApprovePartner={handleApprovePartner}
                onRejectPartner={handleRejectPartner}
                onUpdateAppeal={handleUpdateAppeal}
              />
            )}
            {activeSection === 'partners' && (
              <PartnersScreen
                partners={effectivePartners}
                bookings={syncedBookings}
                onChangeAvailability={handleChangePartnerAvailability}
              />
            )}
            {activeSection === 'payouts' && (
              <PayoutsScreen
                transactions={transactions}
                managers={managers}
                onReleaseTransaction={handleReleaseTransaction}
                onAddManager={handleAddManager}
                onToggleManagerCommissionAccess={handleToggleManagerCommissionAccess}
              />
            )}
            {activeSection === 'manage-home-services' && (
              <AdminManageHomeServicesPage
                isAdmin={isAdminAuthenticated && portalMode === 'admin'}
                onNotify={(msg) => onOrderConfirmed?.(msg)}
              />
            )}
            {(activeSection === 'hs-commission' || activeSection === 'others-requests') && (
              <AdminHomeServiceCommissionAndOthers
                mode={activeSection === 'hs-commission' ? 'commission' : 'others'}
                partners={effectivePartners}
                onNotify={(msg) => onOrderConfirmed?.(msg)}
                onApproveCreateBooking={(req: OthersRequestRecord, finalPriceAed, partner) => {
                  const created = handleCreateBooking({
                    customerName: req.customerName,
                    customerPhone: req.customerPhone,
                    area: req.locationLabel,
                    customerLat: req.lat,
                    customerLng: req.lng,
                    service: `Others - ${req.serviceName}`,
                    subService: req.serviceName,
                    description: req.details,
                    issuePhotoUrl: req.photoUrl,
                    partnerId: partner?.id ?? null,
                    partnerName: partner?.name ?? null,
                    partnerPhone: partner?.phone ?? null,
                    partnerPhoto: partner?.avatarUrl ?? null,
                    countryIso: req.countryIso || activeCustomerCountry.isoCode,
                    amountAed: finalPriceAed,
                    scheduledDate: req.preferredDate,
                    scheduledTime: req.preferredTime,
                    promoCode: '',
                    status: 'Scheduled',
                    paymentMethod: 'visa',
                  });
                  return {
                    bookingId: created?.id || '',
                    otpCode: created?.deliveryOtp || '4820',
                  };
                }}
                onCompleteOthersBooking={(bookingId, otpCode) => {
                  handleUpdateBookingStatus(bookingId, 'Completed', otpCode);
                }}
              />
            )}
            {activeSection === 'ads' && (
              <ManageAdsScreen
                ads={ads}
                onToggleStatus={handleToggleAdStatus}
                onDeleteAd={handleDeleteAd}
                onSaveAd={handleSaveAd}
                onJumpToServiceBookings={handleJumpToServiceBookings}
              />
            )}
            {activeSection === 'countries' && (
              <CountriesScreen
                countries={countries}
                areas={areas}
                partnerZones={partnerZones}
                onChangeCountryStatus={handleChangeCountryStatus}
                onAddCountry={handleAddCountry}
                onCycleAreaKm={handleCycleAreaKm}
                onToggleAreaActive={handleToggleAreaActive}
                onAddArea={handleAddArea}
                onUpdatePartnerZone={handleUpdatePartnerZone}
                onSyncFxRates={handleSyncFxRates}
              />
            )}
          </>
        ) : (
          <div className="w-full flex flex-col items-center justify-start md:py-1">
            {activeMobileScreen === 'home' &&
              session.activeRole === 'partner' &&
              Boolean(session.partnersByService.homeservices) ? (
              <div className="w-full">
                <PartnerAccountShell
                  serviceId="homeservices"
                  serviceTitle="Home Service"
                  session={session}
                  onBack={onBack}
                  onOrderConfirmed={onOrderConfirmed}
                  theme="light"
                  activeTabOverride={
                    mobileHomeTab === 'order-list' ||
                    mobileHomeTab === 'bonus' ||
                    mobileHomeTab === 'messages' ||
                    mobileHomeTab === 'profile'
                      ? mobileHomeTab
                      : ('grab-order' as PartnerTabId)
                  }
                  onTabChangeOverride={(tab) => setMobileHomeTab(tab)}
                  homeBookings={syncedBookings}
                  homePartnersFallback={effectivePartners.map((p) => ({
                    id: p.id,
                    name: p.name,
                    countryCode: p.countryIso,
                    availability: p.availability,
                  }))}
                  onUpdateHomeBookingStatus={handleUpdateBookingStatus}
                  onPartnerRejectHomeBooking={handlePartnerRejectBooking}
                  homeChatThreads={chatThreads}
                  onSendHomeChatMessage={handleSendChatMessage}
                  homeUserProfile={userProfile}
                  onToggleHomeOnline={handleToggleSelfPartnerAvailability}
                />
              </div>
            ) : (
              activeMobileScreen === 'home' && (
                <SmartChoiceHomeScreen
                  activeCountry={activeCustomerCountry}
                  ads={ads}
                  bookings={syncedBookings}
                  customers={customers}
                  partners={effectivePartners}
                  chatThreads={chatThreads}
                  activeChatThreadId={activeChatThreadId}
                  userProfile={userProfile}
                  preferredPayMethod={preferredPayMethod}
                  customerLocation={customerLocation}
                  savedServiceIds={savedServiceIds}
                  activeTab={mobileHomeTab}
                  onChangeTab={setMobileHomeTab}
                  onSelectChatThread={setActiveChatThreadId}
                  onChangePayMethod={setPreferredPayMethod}
                  onChangeCustomerLocation={setCustomerLocation}
                  onToggleSavedService={handleToggleSavedService}
                  onSendChatMessage={handleSendChatMessage}
                  onUpdateProfile={handleUpdateProfile}
                  onUpdateBookingStatus={handleUpdateBookingStatus}
                  onConfirmCashPayment={handleConfirmCashPayment}
                  onPartnerRejectBooking={handlePartnerRejectBooking}
                  onToggleSelfPartnerAvailability={handleToggleSelfPartnerAvailability}
                  onChatWithPeer={handleChatWithPeer}
                  onRegisterProfessional={handleSubmitPartnerApplication}
                  onRegisterCustomer={handleRegisterCustomer}
                  onVerifyAdminLogin={handleVerifyAdminLogin}
                  onOpenBooking={(serviceKey) => {
                    setBookingInitialServiceKey(serviceKey);
                    setActiveMobileScreen('booking');
                  }}
                  onOpenCountrySelector={() => setActiveMobileScreen('country-selector')}
                  onOpenJoinPro={
                    session.activeRole === 'partner'
                      ? () => setActiveMobileScreen('join-pro')
                      : undefined
                  }
                  onOpenAdmin={() => {
                    setIsAdminAuthenticated(true);
                    setPortalMode('admin');
                  }}
                  onOpenPartnerStudio={
                    session.activeRole === 'partner'
                      ? () => setIsPartnerStudioOpen(true)
                      : undefined
                  }
                  onBackToSuperApp={handleHomeServicesBack}
                />
              )
            )}

            {activeMobileScreen === 'booking' && bookingInitialServiceKey === 'others' && (
              <OthersServiceRequestScreen
                activeCountry={activeCustomerCountry}
                userProfile={userProfile}
                customerLocation={customerLocation}
                partners={getPartnersForCountry(effectivePartners, activeCustomerCountry)}
                onChangeCustomerLocation={setCustomerLocation}
                onBack={() => setActiveMobileScreen('home')}
                onViewRequests={() => {
                  setMobileHomeTab('requests');
                  setActiveMobileScreen('home');
                }}
                onNotify={(msg) => onOrderConfirmed?.(msg)}
              />
            )}

            {activeMobileScreen === 'booking' && bookingInitialServiceKey !== 'others' && (
              <ServiceBookingScreen
                key={bookingInitialServiceKey}
                initialServiceKey={bookingInitialServiceKey}
                activeCountry={activeCustomerCountry}
                userProfile={userProfile}
                preferredPayMethod={preferredPayMethod}
                customerLocation={customerLocation}
                partners={getPartnersForCountry(effectivePartners, activeCustomerCountry)}
                bookings={syncedBookings}
                onChangePayMethod={setPreferredPayMethod}
                onChangeCustomerLocation={setCustomerLocation}
                onBack={() => setActiveMobileScreen('home')}
                onViewRequests={() => {
                  setMobileHomeTab('requests');
                  setActiveMobileScreen('home');
                }}
                onChatWithPartner={(partnerName, serviceKey, partnerPhoto) =>
                  handleChatWithPeer(partnerName, 'Assigned Specialist', serviceKey, partnerPhoto)
                }
                onSubmitBooking={handleCreateBooking}
              />
            )}

            {session.activeRole === 'partner' && activeMobileScreen === 'join-pro' && (
              <JoinAsProfessionalScreen
                activeCountry={activeCustomerCountry}
                onBack={() => setActiveMobileScreen('home')}
                onSubmitApplication={handleSubmitPartnerApplication}
                onPartnerLoginSuccess={(account) => {
                  setUserProfile((prev) => ({
                    ...prev,
                    role: 'Partner',
                    fullName: account.name,
                    phone: account.mobile,
                    email: account.email || prev.email,
                  }));
                  setActiveMobileScreen('home');
                  onOrderConfirmed(`Welcome ${account.name}! Home Services Partner account active.`);
                }}
              />
            )}

            {activeMobileScreen === 'country-selector' && (
              <CountrySelectorScreen
                countries={countries}
                selectedCountryId={selectedCustomerCountryId}
                onConfirmCountry={(countryId: string) => {
                  setSelectedCustomerCountryId(countryId);
                  const chosen = countries.find((c) => c.id === countryId);
                  if (chosen) {
                    const hubCity = COUNTRY_PRIMARY_CITY[chosen.isoCode] || chosen.name;
                    const coords =
                      chosen.isoCode === 'AE'
                        ? { lat: 25.3223, lng: 55.3885 }
                        : getDefaultCoordsForCountry(chosen.isoCode, chosen.name);
                    setCustomerLocation({
                      label:
                        chosen.isoCode === 'AE'
                          ? 'Corniche Tower, Apt 1404, Al Majaz 2, Sharjah'
                          : `Central District, ${hubCity}, ${chosen.name}`,
                      lat: coords.lat,
                      lng: coords.lng,
                    });
                  }
                  setActiveMobileScreen('home');
                }}
                onBack={() => setActiveMobileScreen('home')}
              />
            )}
          </div>
        )}
      </main>

      {session.activeRole === 'partner' && incomingHomeAlert && (
        <div
          role="alert"
          className="fixed top-12 right-3 left-3 sm:left-auto sm:w-96 z-50 rounded-2xl bg-emerald-950 border-2 border-emerald-400 p-3.5 shadow-2xl space-y-2 text-white"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-emerald-300 animate-bounce">
                notifications_active
              </span>
              <div>
                <div className="text-xs font-extrabold text-emerald-200 uppercase tracking-wide flex items-center gap-1.5">
                  <span>New Booking Received · #{incomingHomeAlert.id}</span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[10px] font-black tabular-nums">
                    {incomingHomeCountdownSec}s
                  </span>
                </div>
                <div className="text-[11px] text-white font-semibold">
                  {incomingHomeAlert.customerName} · {incomingHomeAlert.summary}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIncomingHomeAlert(null)}
              className="text-emerald-200/80 hover:text-white text-xs font-bold cursor-pointer"
              aria-label="Dismiss alert"
            >
              ✕
            </button>
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-200"
              style={{ width: `${Math.min(100, Math.max(0, (incomingHomeCountdownSec / 30) * 100))}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-300 tabular-nums">
              Collect from Customer: {formatPrice(incomingHomeAlert.amount)}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  silencePartnerOrderRing(incomingHomeAlert.id);
                  handleUpdateBookingStatus(incomingHomeAlert.id, 'Scheduled');
                  setIncomingHomeAlert(null);
                  setPortalMode('mobile');
                  setActiveMobileScreen('home');
                  setMobileHomeTab('requests');
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-400 text-black text-[11px] font-extrabold cursor-pointer"
              >
                Accept ({incomingHomeCountdownSec}s)
              </button>
              <button
                type="button"
                onClick={() => {
                  handlePartnerRejectBooking(incomingHomeAlert.id);
                  setIncomingHomeAlert(null);
                  setPortalMode('mobile');
                  setActiveMobileScreen('home');
                  setMobileHomeTab('requests');
                }}
                className="px-2.5 py-1 rounded-lg bg-red-500 text-white text-[11px] font-bold cursor-pointer"
              >
                Pass
              </button>
              <button
                type="button"
                onClick={() => {
                  setIncomingHomeAlert(null);
                  setPortalMode('mobile');
                  setActiveMobileScreen('home');
                  setMobileHomeTab('requests');
                }}
                className="px-2.5 py-1 rounded-lg bg-white/10 text-white text-[11px] font-bold cursor-pointer"
              >
                View Pending
              </button>
            </div>
          </div>
        </div>
      )}

      {session.activeRole === 'partner' && Boolean(session.partnersByService.homeservices) && (
        <PartnerPortalModal
          isOpen={isPartnerStudioOpen}
          onClose={() => setIsPartnerStudioOpen(false)}
          defaultServiceId="homeservices"
          partnerId={session.partnersByService.homeservices?.id}
          partnerName={session.partnersByService.homeservices?.name || 'Home Service Worker'}
          onNotify={onOrderConfirmed}
        />
      )}
    </div>
  );
}
