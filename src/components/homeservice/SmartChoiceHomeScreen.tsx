import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SubAppMenuButton } from '../SubAppMenuButton';
import {
  type CollectedPaymentType,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  UDHAAR_BLOCK_THRESHOLD,
  getPartnerWalletSummary,
  openCustomerRatingModal,
  payPartnerUdhaar,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import {
  getHomeServiceCommissionPct,
  markAllCustomerNotificationsRead,
  useHomeServiceConfig,
} from '../../utils/homeServiceConfigStore';
import { clampBannerDisplaySeconds } from '../../data/servicesData';
import { useGlobalAccountVisibility } from '../../utils/adminPanelStore';
import { useServiceAppBanner } from '../../utils/adminServicesStore';
import { getNewBusinessPromoStatus } from '../../utils/newBusinessPromo';
import { getCustomerOrdersCountryBanner } from '../../utils/countryMatching';
import { getAuthSession } from '../../utils/authStorage';
import {
  buildPartnerIdAliasSet,
  isPlaceholderOrOpenPartnerId,
} from '../../utils/realtimeOrderSync';
import { usePartnerPortal } from '../../utils/partnerPortalStore';
import { CompanyWhatsAppBadge } from '../CompanyWhatsAppBadge';
import {
  type BookingStatusFilter,
  BookingStatusFilterBar,
} from '../CustomerBookingsStatusSection';
import { CustomerPaymentProofBox } from '../CustomerPaymentProofBox';
import { LiveOrderTrackingBar } from '../LiveOrderTrackingBar';
import {
  PartnerPaymentCollectionModal,
  type PaymentCollectionModalOrder,
} from '../PartnerPaymentCollectionModal';
import { ServiceInvoiceModal } from '../ServiceInvoiceModal';
import type { ServiceBillData } from '../../utils/pdfGenerator';
import { HsResilientImage } from './HsResilientImage';
import {
  BANNER_IMAGES,
  BOOKING_SERVICE_OPTIONS,
  getCountryDisplayHub,
  getPartnersForCountry,
  getServicesForCountry,
  HOME_IMAGES,
  HOME_SERVICE_CARDS,
  PARTNER_AVATARS,
} from './initialData';
import type { NewPartnerApplicationPayload } from './JoinAsProfessionalScreen';
import { LiveMapWidget } from './LiveMapWidget';
import { useOrderChatUnreadCounts } from '../../utils/orderGroupChatStore';
import { OrderGroupChatView } from '../OrderGroupChatView';
import { PlasterWallIcon } from './PlasterWallIcon';
import { ProfileTabView } from './ProfileTabView';
import type {
  AdBanner,
  BookingItem,
  BookingStatus,
  ChatMessage,
  ChatThread,
  CountryItem,
  CustomerRecord,
  HomeServiceCard,
  MobileHomeTab,
  PreferredPayMethod,
  SmartPartner,
  UserProfile,
} from './types';

interface SmartChoiceHomeScreenProps {
  activeCountry: CountryItem;
  ads: AdBanner[];
  bookings: BookingItem[];
  customers: CustomerRecord[];
  partners: SmartPartner[];
  chatThreads: ChatThread[];
  activeChatThreadId: string | null;
  userProfile: UserProfile;
  preferredPayMethod: PreferredPayMethod;
  customerLocation: { label: string; lat: number; lng: number };
  savedServiceIds: string[];
  activeTab: MobileHomeTab;
  onChangeTab: (tab: MobileHomeTab) => void;
  onSelectChatThread: (id: string | null) => void;
  onChangePayMethod: (method: PreferredPayMethod) => void;
  onChangeCustomerLocation: (loc: { label: string; lat: number; lng: number }) => void;
  onToggleSavedService: (serviceId: string) => void;
  onSendChatMessage: (
    threadId: string,
    msg: Omit<ChatMessage, 'id' | 'timestamp'>,
  ) => void;
  onUpdateProfile: (next: UserProfile) => void;
  onUpdateBookingStatus: (
    bookingId: string,
    status: BookingStatus,
    otpCode?: string,
    collectedPaymentType?: CollectedPaymentType,
  ) => void | boolean;
  onConfirmCashPayment: (bookingId: string) => void;
  onPartnerRejectBooking: (bookingId: string) => void;
  onToggleSelfPartnerAvailability: () => void;
  onChatWithPeer: (
    peerName: string,
    roleLabel: string,
    serviceKey?: string,
    avatarUrl?: string | null,
  ) => void;
  onRegisterProfessional: (payload: NewPartnerApplicationPayload) => void;
  onRegisterCustomer: (c: {
    name: string;
    phone: string;
    email: string;
    address: string;
    residencyType?: string;
  }) => void;
  onOpenBooking: (serviceKey: string) => void;
  onOpenCountrySelector: () => void;
  onOpenJoinPro?: () => void;
  onVerifyAdminLogin: (phone: string, secret: string) => boolean;
  onOpenAdmin?: () => void;
  onOpenPartnerStudio?: () => void;
  onBackToSuperApp?: () => void;
}

export function SmartChoiceHomeScreen({
  activeCountry,
  ads: _ads,
  bookings,
  customers,
  partners,
  chatThreads,
  activeChatThreadId,
  userProfile,
  preferredPayMethod,
  customerLocation,
  savedServiceIds,
  activeTab,
  onChangeTab,
  onSelectChatThread,
  onChangePayMethod,
  onChangeCustomerLocation,
  onToggleSavedService,
  onSendChatMessage,
  onUpdateProfile,
  onUpdateBookingStatus,
  onConfirmCashPayment,
  onPartnerRejectBooking,
  onToggleSelfPartnerAvailability,
  onChatWithPeer,
  onRegisterProfessional,
  onRegisterCustomer,
  onOpenBooking,
  onOpenCountrySelector,
  onOpenJoinPro,
  onVerifyAdminLogin,
  onOpenAdmin,
  onOpenPartnerStudio,
  onBackToSuperApp,
}: SmartChoiceHomeScreenProps) {
  const { globalBankEnabled } = useGlobalAccountVisibility();
  useEffect(() => {
    if (!globalBankEnabled && preferredPayMethod === 'company_global') {
      onChangePayMethod('company_bank');
    }
  }, [globalBankEnabled, preferredPayMethod, onChangePayMethod]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showCoverageDetail, setShowCoverageDetail] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [activeInAppCallId, setActiveInAppCallId] = useState<string | null>(null);
  const [earlyCashWarnId, setEarlyCashWarnId] = useState<string | null>(null);
  const [otpByBooking, setOtpByBooking] = useState<Record<string, string>>({});
  const [otpErrByBooking, setOtpErrByBooking] = useState<Record<string, string>>({});
  const [requestStatusFilter, setRequestStatusFilter] = useState<BookingStatusFilter>('all');
  const [udhaarPayMethod, setUdhaarPayMethod] = useState<'Card' | 'Apple Pay' | 'Mobile Pay'>('Card');
  const [udhaarFeedback, setUdhaarFeedback] = useState<string | null>(null);
  const [paymentModalBooking, setPaymentModalBooking] = useState<{
    order: PaymentCollectionModalOrder;
    bookingId: string;
    otpCode?: string;
  } | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);

  const finance = useServiceFinance();
  const homeConfig = useHomeServiceConfig();
  const portal = usePartnerPortal();
  const homeBanner = useServiceAppBanner('homeservices');
  const [bannerSlideIdx, setBannerSlideIdx] = useState(0);
  const [bannerVideoErr, setBannerVideoErr] = useState(false);
  const homeBannerVideoRef = useRef<HTMLVideoElement | null>(null);
  const homePartnerWallet = getPartnerWalletSummary(finance, 'homeservices', {
    partnerName: userProfile.fullName,
  });
  const unreadNotifCount = homeConfig.customerNotifications.filter((n) => !n.read).length;

  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminPhone, setAdminPhone] = useState('');
  const [adminSecret, setAdminSecret] = useState('');
  const [adminOtpCode, setAdminOtpCode] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);

  const isPartnerView = userProfile.role === 'Partner';
  const effectiveTab: MobileHomeTab =
    isPartnerView && (activeTab === 'home' || activeTab === 'saved') ? 'requests' : activeTab;

  const [countdownNowMs, setCountdownNowMs] = useState(() => Date.now());
  const hasPartnerPendingDeadlines =
    isPartnerView &&
    bookings.some((b) => b.status === 'Pending' && Boolean(b.acceptDeadlineIso));

  useEffect(() => {
    if (!hasPartnerPendingDeadlines) return;
    setCountdownNowMs(Date.now());
    const id = window.setInterval(() => setCountdownNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasPartnerPendingDeadlines]);

  const hsChatViewerId = (userProfile.phone || userProfile.email || userProfile.fullName || 'customer')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const { totalUnread: hsUnreadChatCount } = useOrderChatUnreadCounts(
    isPartnerView ? 'partner' : 'customer',
    hsChatViewerId,
    'homeservices',
    {
      partnerNameFilter: isPartnerView ? userProfile.fullName : undefined,
      customerNameFilter: !isPartnerView ? userProfile.fullName : undefined,
      fallbackOrderIds: bookings.map((b) => b.id),
    }
  );

  useEffect(() => {
    if (isPartnerView && (activeTab === 'home' || activeTab === 'saved')) {
      onChangeTab('grab-order');
    }
  }, [isPartnerView, activeTab, onChangeTab]);

  const prevAvailabilityRef = useRef(userProfile.availability);
  useEffect(() => {
    const prevAvail = prevAvailabilityRef.current;
    prevAvailabilityRef.current = userProfile.availability;
    if (
      isPartnerView &&
      prevAvail !== 'Online' &&
      userProfile.availability === 'Online' &&
      bookings.some((b) => b.status === 'Pending')
    ) {
      setRequestStatusFilter('pending');
    }
  }, [isPartnerView, userProfile.availability, bookings]);

  const handleSendAdminOtp = () => {
    if (!adminPhone.replace(/\D+/g, '').endsWith('501000001')) {
      setAdminError('Unauthorized number for console access.');
      return;
    }
    const code = String(Math.floor(1000 + Math.random() * 9000));
    setAdminOtpCode(code);
    setAdminError(null);
  };

  const handleHiddenAdminSubmit = (e: FormEvent) => {
    e.preventDefault();
    const okByOtp =
      Boolean(adminOtpCode) &&
      adminSecret.trim() === adminOtpCode &&
      adminPhone.replace(/\D+/g, '').endsWith('501000001');
    const okByPassword = onVerifyAdminLogin(adminPhone.trim(), adminSecret.trim());
    if (okByOtp || okByPassword) {
      setAdminModalOpen(false);
      setAdminPhone('');
      setAdminSecret('');
      setAdminOtpCode(null);
      setAdminError(null);
      onOpenAdmin?.();
    } else {
      setAdminError('Invalid mobile number or password/OTP.');
    }
  };

  const countryServices = useMemo<HomeServiceCard[]>(() => {
    const configById = new Map(homeConfig.services.map((s) => [s.id, s]));
    const configByBookingKey = new Map(homeConfig.services.map((s) => [s.bookingKey, s]));
    const countryBaseCards = getServicesForCountry(activeCountry);
    const countryCardById = new Map(countryBaseCards.map((c) => [c.id, c]));

    // Build managed cards respecting Admin order, edits, hide, and delete flags
    const managedOrderedCards: HomeServiceCard[] = [...homeConfig.services]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .filter((cfg) => !cfg.isHidden && !cfg.isDeleted)
      .filter((cfg) => cfg.isCustom || countryCardById.has(cfg.id))
      .map((cfg) => {
        const base = countryCardById.get(cfg.id);
        if (base) {
          return {
            ...base,
            title: cfg.name || base.title,
            subtitle:
              cfg.details && cfg.details !== `${base.title} — Verified Smart Choice Home Service`
                ? cfg.details
                : base.subtitle,
            serviceCategory: cfg.serviceCategory || base.serviceCategory,
            priceAed: cfg.priceAed,
            imageUrl: cfg.imageUrl || base.imageUrl,
            priceUnitLabel: cfg.priceUnitLabel || base.priceUnitLabel,
          };
        }
        return {
          id: cfg.id,
          title: cfg.name,
          subtitle: cfg.details || undefined,
          imageUrl: cfg.imageUrl,
          bookingKey: cfg.bookingKey,
          serviceCategory: cfg.serviceCategory,
          priceAed: cfg.priceAed,
          priceUnitLabel: cfg.priceUnitLabel,
          isCustomAdded: true,
        };
      });

    // Ensure any country-only card missing from config still appears unless hidden/deleted
    const includedIds = new Set(managedOrderedCards.map((c) => c.id));
    const missingBaseCards = countryBaseCards.filter((card) => {
      if (includedIds.has(card.id)) return false;
      const cfg = configById.get(card.id) || configByBookingKey.get(card.bookingKey);
      return !cfg;
    });

    const coreCards = [...managedOrderedCards, ...missingBaseCards];
    const existingNames = new Set(coreCards.map((c) => c.title.trim().toLowerCase()));
    const activeIsoUpper = activeCountry.isoCode.trim().toUpperCase();
    const partnerPortalCards: HomeServiceCard[] = (portal.catalogByService.homeservices || [])
      .filter(
        (item) =>
          item.available !== false &&
          (!item.countryCode || item.countryCode.trim().toUpperCase() === activeIsoUpper) &&
          !existingNames.has(item.name.trim().toLowerCase()),
      )
      .map((item) => {
        const disc = Math.min(95, Math.max(0, Number(item.discountPct) || 0));
        const finalPrice =
          disc > 0 ? Math.round(item.price * (1 - disc / 100) * 100) / 100 : item.price;
        return {
          id: item.id,
          title: item.name,
          subtitle: item.serviceLocation || item.category || undefined,
          imageUrl: item.photos?.[0] || coreCards[0]?.imageUrl || HOME_IMAGES.acService,
          bookingKey: item.id,
          serviceCategory: item.category || item.name,
          priceAed: finalPrice,
          priceUnitLabel:
            disc > 0
              ? `${disc}% OFF${item.offerText ? ` · ${item.offerText}` : ''}`
              : item.offerText || item.serviceTime || undefined,
          isCustomAdded: true,
        };
      });
    const list: HomeServiceCard[] = [...partnerPortalCards, ...coreCards];
    if (homeConfig.others.enabled) {
      list.push({
        id: 'srv-others',
        title: 'OTHERS - Other Service',
        imageUrl: '',
        bookingKey: 'others',
        serviceCategory: 'Others',
        isOthersCard: true,
      });
    }
    return list;
  }, [activeCountry, homeConfig.services, homeConfig.others.enabled, portal.catalogByService.homeservices]);
  const countryPartners = useMemo(
    () => getPartnersForCountry(partners, activeCountry),
    [partners, activeCountry],
  );
  const onlineCountryPartners = useMemo(
    () => countryPartners.filter((p) => p.availability === 'Online'),
    [countryPartners],
  );
  const leadPartner = onlineCountryPartners[0] ?? countryPartners[0];

  const partnerMapPins = useMemo(() => {
    const offsets = [
      { dLat: 0.014, dLng: 0.018 },
      { dLat: -0.019, dLng: -0.014 },
      { dLat: 0.025, dLng: -0.021 },
    ];
    return countryPartners.slice(0, 3).map((p, idx) => ({
      id: p.id,
      name: p.name,
      trade: p.trade,
      lat: Number((customerLocation.lat + offsets[idx].dLat).toFixed(4)),
      lng: Number((customerLocation.lng + offsets[idx].dLng).toFixed(4)),
      online: p.availability === 'Online',
    }));
  }, [countryPartners, customerLocation.lat, customerLocation.lng]);

  const bannerMediaSlides = useMemo(() => {
    if (!homeBanner.enabled) return [];
    const slides: Array<{
      id: string;
      type: 'photo' | 'video';
      src: string;
      poster: string;
      alt: string;
      service: string;
    }> = [];
    const customVid = homeBanner.videoUrl?.trim() || '';
    const customImg = homeBanner.imageUrl?.trim() || '';
    if (homeBanner.updatedAt) {
      if (homeBanner.mediaType === 'video' && customVid) {
        slides.push({
          id: 'home-admin-video',
          type: 'video',
          src: customVid,
          poster: customImg || '/assets/services/ad_homeservices.jpg',
          alt: homeBanner.title || 'Home Services',
          service: 'Cleaning',
        });
      } else if (customImg) {
        slides.push({
          id: 'home-admin-photo',
          type: 'photo',
          src: customImg,
          poster: customImg,
          alt: homeBanner.title || 'Home Services',
          service: 'Cleaning',
        });
      }
    }
    const defaults: Array<{
      id: string;
      type: 'photo' | 'video';
      src: string;
      poster: string;
      alt: string;
      service: string;
    }> = [
      {
        id: 'home-banner-team',
        type: 'photo',
        src: '/assets/services/ad_homeservices.jpg',
        poster: '/assets/services/ad_homeservices.jpg',
        alt: 'Home Services Team',
        service: 'Cleaning',
      },
      {
        id: 'home-banner-ac',
        type: 'photo',
        src: BANNER_IMAGES.ac,
        poster: BANNER_IMAGES.ac,
        alt: 'AC Service & Repair',
        service: 'AC Service',
      },
      {
        id: 'home-banner-cleaning',
        type: 'photo',
        src: BANNER_IMAGES.cleaning,
        poster: BANNER_IMAGES.cleaning,
        alt: 'Home Deep Cleaning',
        service: 'Cleaning',
      },
      {
        id: 'home-banner-plumbing',
        type: 'photo',
        src: HOME_IMAGES.plumbing,
        poster: HOME_IMAGES.plumbing,
        alt: 'Plumbing Services',
        service: 'Plumbing',
      },
      {
        id: 'home-banner-cctv',
        type: 'photo',
        src: HOME_IMAGES.cctv,
        poster: HOME_IMAGES.cctv,
        alt: 'CCTV & Smart Security',
        service: 'CCTV Camera',
      },
      {
        id: 'home-banner-svc',
        type: 'photo',
        src: '/assets/services/svc_homeservices.jpg',
        poster: '/assets/services/svc_homeservices.jpg',
        alt: 'Verified Home Technicians',
        service: 'AC Service',
      },
    ];
    for (const item of defaults) {
      if (!slides.some((s) => s.src === item.src && s.type === item.type)) {
        slides.push(item);
      }
    }
    return slides;
  }, [homeBanner]);

  const safeBannerIdx =
    bannerMediaSlides.length > 0 ? bannerSlideIdx % bannerMediaSlides.length : 0;
  const activeBannerSlide = bannerMediaSlides[safeBannerIdx] ?? null;

  useEffect(() => {
    setBannerVideoErr(false);
  }, [activeBannerSlide?.src, activeBannerSlide?.type]);

  useEffect(() => {
    if (bannerMediaSlides.length <= 1 || !activeBannerSlide) return;
    const ms =
      activeBannerSlide.type === 'video'
        ? clampBannerDisplaySeconds(homeBanner.displaySeconds) * 1000
        : 4000;
    const timer = window.setTimeout(() => {
      setBannerSlideIdx((prev) => (prev + 1) % bannerMediaSlides.length);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [bannerMediaSlides.length, bannerSlideIdx, activeBannerSlide, homeBanner.displaySeconds]);

  useEffect(() => {
    const vid = homeBannerVideoRef.current;
    if (!vid || activeBannerSlide?.type !== 'video' || bannerVideoErr) return;
    vid.muted = true;
    vid.defaultMuted = true;
    vid.playsInline = true;
    void vid.play().catch(() => {});
  }, [activeBannerSlide?.src, activeBannerSlide?.type, bannerVideoErr]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const nonOthers = countryServices.filter((s) => !s.isOthersCard);
    const othersCard = countryServices.find((s) => s.isOthersCard);
    if (!q) {
      return othersCard ? [...nonOthers, othersCard] : nonOthers;
    }
    const matchedNonOthers = nonOthers.filter((s) => s.title.toLowerCase().includes(q));
    if (
      othersCard &&
      (othersCard.title.toLowerCase().includes(q) ||
        'price on request'.includes(q) ||
        matchedNonOthers.length === 0)
    ) {
      return [...matchedNonOthers, othersCard];
    }
    return matchedNonOthers;
  }, [searchQuery, countryServices]);

  const savedServices = useMemo<HomeServiceCard[]>(
    () =>
      [...homeConfig.services]
        .filter((s) => savedServiceIds.includes(s.id) && !s.isHidden && !s.isDeleted)
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((s) => {
          const base = HOME_SERVICE_CARDS.find((c) => c.id === s.id);
          return {
            id: s.id,
            title: s.name || base?.title || 'Service',
            subtitle: s.details || base?.subtitle,
            imageUrl: s.imageUrl || base?.imageUrl || '',
            bookingKey: s.bookingKey || base?.bookingKey || s.id,
            serviceCategory: s.serviceCategory || base?.serviceCategory || s.name,
            priceAed: s.priceAed,
            priceUnitLabel: s.priceUnitLabel || base?.priceUnitLabel,
          };
        }),
    [savedServiceIds, homeConfig.services],
  );

  const locationDisplay = getCountryDisplayHub(activeCountry);

  const formatPrice = (amountAed: number) => {
    if (activeCountry.currency === 'AED') return `AED ${amountAed}`;
    const converted = Math.round((amountAed / 3.6725) * activeCountry.fxRatePerUsd);
    return `${activeCountry.currency} ${converted.toLocaleString()}`;
  };

  const getBasePriceForCard = (
    bookingKey: string,
    overridePrice?: number,
    isOthers?: boolean,
    priceUnitLabel?: string,
  ) => {
    if (isOthers || bookingKey === 'others') {
      return 'Others - AED - Price On Request';
    }
    let formatted = '';
    if (typeof overridePrice === 'number' && Number.isFinite(overridePrice)) {
      formatted = formatPrice(overridePrice);
    } else {
      const cfg = homeConfig.services.find((s) => s.bookingKey === bookingKey);
      if (cfg) {
        formatted = formatPrice(cfg.priceAed);
      } else {
        const opt = BOOKING_SERVICE_OPTIONS.find((o) => o.key === bookingKey);
        formatted = formatPrice(opt?.baseFeeAed ?? 99);
      }
    }
    return priceUnitLabel ? `${formatted} · ${priceUnitLabel}` : formatted;
  };

  const countryBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          (b.countryIso ?? 'AE') === activeCountry.isoCode ||
          (userProfile.role === 'Partner' && b.status === 'Pending'),
      ),
    [bookings, activeCountry.isoCode, userProfile.role],
  );

  const visibleRequests = useMemo(() => {
    if (userProfile.role === 'Partner') {
      const fullLower = userProfile.fullName.trim().toLowerCase();
      const firstName = (userProfile.fullName.split(' ')[0] || '').toLowerCase();
      const companyLower = (userProfile.companyName || '').toLowerCase();
      const tradeWord = (userProfile.trade.split(' ')[0] || '').toLowerCase();
      const liveAuth = getAuthSession();
      const hsPartnerId = liveAuth.partnersByService?.homeservices?.id || '';
      const selfAliases = buildPartnerIdAliasSet(hsPartnerId, [
        userProfile.phone,
        userProfile.fullName,
      ]);
      const matching = countryBookings.filter((b) => {
        if (b.status === 'Pending') {
          if (
            Array.isArray(b.rejectedPartnerIds) &&
            b.rejectedPartnerIds.some((rid) => selfAliases.has(String(rid).trim()))
          ) {
            return false;
          }
          if (
            b.partnerId &&
            !isPlaceholderOrOpenPartnerId(b.partnerId) &&
            selfAliases.size > 0 &&
            !selfAliases.has(b.partnerId)
          ) {
            return false;
          }
          return true;
        }
        return Boolean(
          (companyLower &&
            (b.companyName?.toLowerCase().includes(companyLower) ||
              b.partnerName?.toLowerCase().includes(companyLower))) ||
            (fullLower && b.partnerName?.toLowerCase().includes(fullLower)) ||
            (firstName && b.partnerName?.toLowerCase().includes(firstName)) ||
            (tradeWord && b.service.toLowerCase().includes(tradeWord)),
        );
      });
      return matching.length > 0 ? matching : countryBookings.filter((b) => b.status !== 'Pending');
    }
    return countryBookings;
  }, [
    countryBookings,
    userProfile.role,
    userProfile.fullName,
    userProfile.companyName,
    userProfile.trade,
    userProfile.phone,
  ]);

  const getEffectiveRequestStatus = useCallback(
    (b: BookingItem) => {
      const finRec = finance.orders.find((f) => f.id === b.id);
      const fallbackStageIdx =
        b.status === 'Completed'
          ? 5
          : b.status === 'In Progress'
            ? 4
            : b.status === 'Scheduled'
              ? 1
              : 0;
      const liveStageIdx =
        finRec && typeof finRec.flowStageIndex === 'number'
          ? Math.max(finRec.flowStageIndex, b.status === 'Completed' ? 5 : 0)
          : fallbackStageIdx;
      const liveBookingStatus: BookingStatus =
        finRec?.bookingStatus === 'cancelled' || b.status === 'Cancelled'
          ? 'Cancelled'
          : finRec?.bookingStatus === 'completed' || liveStageIdx >= 5 || b.status === 'Completed'
            ? 'Completed'
            : finRec?.bookingStatus === 'in_progress' || liveStageIdx >= 2 || b.status === 'In Progress'
              ? 'In Progress'
              : finRec?.bookingStatus === 'accepted' || liveStageIdx >= 1 || b.status === 'Scheduled'
                ? 'Scheduled'
                : 'Pending';
      return { finRec, liveStageIdx, liveBookingStatus };
    },
    [finance.orders],
  );

  const isStrictNewOrder = useCallback(
    (b: BookingItem) => {
      const { liveStageIdx, liveBookingStatus } = getEffectiveRequestStatus(b);
      if (liveBookingStatus === 'Completed' || liveBookingStatus === 'Cancelled') return false;
      if (liveBookingStatus === 'In Progress' || liveStageIdx >= 2) return false;
      return liveStageIdx === 0 || liveStageIdx === 1;
    },
    [getEffectiveRequestStatus],
  );

  const requestFilterCounts = useMemo(() => {
    let accepted = 0;
    let pending = 0;
    let cancelled = 0;
    let inProgress = 0;
    for (const b of visibleRequests) {
      const { liveBookingStatus } = getEffectiveRequestStatus(b);
      if (isStrictNewOrder(b)) accepted += 1;
      if (liveBookingStatus === 'Pending') pending += 1;
      if (liveBookingStatus === 'Cancelled') cancelled += 1;
      if (liveBookingStatus === 'In Progress') inProgress += 1;
    }
    return {
      total: visibleRequests.length,
      accepted,
      pending,
      cancelled,
      inProgress,
    };
  }, [visibleRequests, getEffectiveRequestStatus, isStrictNewOrder]);

  const filteredRequests = useMemo(() => {
    if (requestStatusFilter === 'all') return visibleRequests;
    if (requestStatusFilter === 'pending') {
      return visibleRequests.filter((b) => getEffectiveRequestStatus(b).liveBookingStatus === 'Pending');
    }
    if (requestStatusFilter === 'cancelled') {
      return visibleRequests.filter((b) => getEffectiveRequestStatus(b).liveBookingStatus === 'Cancelled');
    }
    if (requestStatusFilter === 'in_progress') {
      return visibleRequests.filter((b) => getEffectiveRequestStatus(b).liveBookingStatus === 'In Progress');
    }
    return visibleRequests.filter((b) => isStrictNewOrder(b));
  }, [visibleRequests, requestStatusFilter, getEffectiveRequestStatus, isStrictNewOrder]);

  const getBookingServiceKey = (serviceName: string) => {
    return (
      BOOKING_SERVICE_OPTIONS.find(
        (o) =>
          o.label.toLowerCase().includes(serviceName.toLowerCase()) ||
          serviceName.toLowerCase().includes(o.key),
      )?.key ?? 'ac'
    );
  };

  const activeTabTitle =
    effectiveTab === 'requests' || effectiveTab === 'grab-order' || effectiveTab === 'order-list'
      ? 'My Service Requests'
      : effectiveTab === 'messages'
        ? 'Messages'
        : effectiveTab === 'saved'
          ? 'Saved Services'
          : effectiveTab === 'profile'
            ? 'Profile & Settings'
            : 'Home Services';

  return (
    <div className="w-full md:max-w-3xl lg:max-w-5xl mx-auto bg-surface min-h-[100dvh] md:rounded-2xl md:border md:border-outline-variant md:shadow-sm overflow-x-clip flex flex-col relative">
      {/* Inline Sticky Top Header with Back Button */}
      <header className="sticky top-0 z-30 bg-surface border-b border-outline-variant/70 px-3 py-2 flex items-center gap-2 shrink-0">
        {onBackToSuperApp && (
          <SubAppMenuButton
            currentServiceId="homeservices"
            onGoHome={onBackToSuperApp}
            variant="dark"
            className="h-8 rounded-lg"
          />
        )}

        {!isPartnerView && effectiveTab === 'home' ? (
          <div className="relative flex-1 min-w-0">
            <span
              className="material-symbols-outlined text-[16px] text-outline absolute left-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search services (${activeCountry.currency})...`}
              className="w-full rounded-full bg-surface-container-low border border-outline-variant pl-8 pr-3 py-1.5 font-body text-[12px] text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        ) : (
          <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
            <span className="font-headline text-[13px] font-bold text-on-surface truncate">
              {activeTabTitle}
            </span>
            <span className="text-[10px] font-mono bg-surface-container border border-outline-variant px-1.5 py-0.5 rounded shrink-0">
              {activeCountry.flag} {activeCountry.isoCode}
            </span>
          </div>
        )}

        {isPartnerView && onOpenPartnerStudio && (
          <button
            type="button"
            onClick={onOpenPartnerStudio}
            className="inline-flex items-center gap-1 rounded-full bg-[#0F172A] px-2.5 py-1.5 font-label text-[10px] font-bold text-white hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[13px]">handyman</span>
            <span>Studio</span>
          </button>
        )}

        {!isPartnerView && (
          <button
            type="button"
            onClick={() => {
              const nextOpen = !showNotifications;
              setShowNotifications(nextOpen);
              if (nextOpen && unreadNotifCount > 0) {
                markAllCustomerNotificationsRead();
              }
            }}
            aria-label="Toggle notifications"
            className="relative p-1.5 rounded-full bg-surface-container text-on-surface hover:bg-surface-container-high cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              notifications
            </span>
            {unreadNotifCount > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-accent" />
            )}
          </button>
        )}
      </header>

      {!isPartnerView && showNotifications && (
        <div className="bg-primary-container/50 border-b border-outline-variant px-4 py-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-[12px] font-bold text-primary">
              Alerts &amp; Offers · {activeCountry.flag} {activeCountry.name}
            </span>
            <button
              type="button"
              onClick={() => setShowNotifications(false)}
              className="font-label text-[11px] font-semibold text-on-surface-variant cursor-pointer"
            >
              Close
            </button>
          </div>
          {homeConfig.customerNotifications.slice(0, 4).map((notif) => (
            <div
              key={notif.id}
              className={`rounded-lg px-2.5 py-2 border text-[11px] ${
                notif.tone === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : notif.tone === 'error'
                    ? 'bg-red-50 border-red-300 text-red-900'
                    : 'bg-surface border-outline-variant text-on-surface'
              }`}
            >
              <div className="font-bold">{notif.message}</div>
              <div className="text-[10px] opacity-75">{notif.title} · {notif.createdAt}</div>
            </div>
          ))}
          <p className="font-body text-[12px] text-on-surface-variant">
            {leadPartner?.name || 'Local Specialist'} &amp; {onlineCountryPartners.length} verified
            Smart Partners are online in {locationDisplay}.
          </p>
        </div>
      )}

      <div
        className={`flex-1 overflow-y-auto px-4 pt-3 ${
          effectiveTab === 'messages' && isChatOpen ? 'pb-4 overflow-hidden' : 'pb-24'
        } flex flex-col gap-4`}
      >
        {!isPartnerView && effectiveTab === 'home' && (
          <>
            <div className="rounded-xl px-3.5 py-2 bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-bold flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-emerald-700">public</span>
                <span>{getCustomerOrdersCountryBanner(activeCountry.isoCode)}</span>
              </span>
              <span className="text-[10px] font-mono bg-white border border-emerald-200 px-1.5 py-0.5 rounded shrink-0">
                {activeCountry.isoCode}
              </span>
            </div>
            {homeBanner.enabled && activeBannerSlide && (
              <section aria-label="Home Services Media Banner" className="w-full">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    onOpenBooking(
                      countryServices.find((s) => s.serviceCategory === activeBannerSlide.service)
                        ?.bookingKey ??
                        countryServices[0]?.bookingKey ??
                        'ac',
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      onOpenBooking(
                        countryServices.find((s) => s.serviceCategory === activeBannerSlide.service)
                          ?.bookingKey ??
                          countryServices[0]?.bookingKey ??
                          'ac',
                      );
                    }
                  }}
                  className="relative w-full aspect-video max-h-[250px] rounded-2xl overflow-hidden border border-outline-variant bg-surface-container shadow-sm cursor-pointer"
                >
                  {activeBannerSlide.type === 'video' && !bannerVideoErr ? (
                    <video
                      ref={homeBannerVideoRef}
                      key={activeBannerSlide.src}
                      src={activeBannerSlide.src}
                      poster={activeBannerSlide.poster}
                      autoPlay
                      muted
                      loop={bannerMediaSlides.length <= 1}
                      playsInline
                      preload="auto"
                      onCanPlay={(e) => {
                        const vid = e.currentTarget;
                        vid.muted = true;
                        vid.defaultMuted = true;
                        void vid.play().catch(() => {});
                      }}
                      onEnded={() => {
                        if (bannerMediaSlides.length > 1) {
                          setBannerSlideIdx((prev) => (prev + 1) % bannerMediaSlides.length);
                        }
                      }}
                      onError={() => setBannerVideoErr(true)}
                      className="w-full h-full object-cover block"
                    />
                  ) : (
                    <HsResilientImage
                      src={
                        activeBannerSlide.type === 'video'
                          ? activeBannerSlide.poster
                          : activeBannerSlide.src
                      }
                      alt={activeBannerSlide.alt}
                      className="w-full h-full object-cover block"
                      fallbackIcon="home_repair_service"
                    />
                  )}
                  {bannerMediaSlides.length > 1 && (
                    <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-xs">
                      {bannerMediaSlides.map((slide, idx) => (
                        <button
                          key={slide.id}
                          type="button"
                          aria-label={`View banner ${idx + 1}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setBannerSlideIdx(idx);
                          }}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            idx === safeBannerIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/50'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            <section aria-label="Services in Selected Country" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-[17px] font-bold text-on-surface">
                    Services in {activeCountry.name}
                  </h2>
                  <p className="font-body text-[11px] text-on-surface-variant">
                    Local verified teams · Prices in {activeCountry.currency} (
                    {activeCountry.currencySymbol})
                  </p>
                </div>
                <span className="font-label text-[12px] font-semibold text-primary tabular-nums shrink-0">
                  {filteredServices.length} Available
                </span>
              </div>

              {filteredServices.length === 0 ? (
                <div className="rounded-lg bg-surface-container-low border border-outline-variant p-6 text-center">
                  <p className="font-body text-[13px] text-on-surface-variant">
                    No services matched “{searchQuery}” in {activeCountry.name}.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  {filteredServices.map((srv) => {
                    const isSaved = savedServiceIds.includes(srv.id);
                    return (
                      <div
                        key={srv.id}
                        className={`rounded-lg overflow-hidden flex flex-col relative group border ${
                          srv.isOthersCard
                            ? 'bg-amber-50/80 border-amber-300'
                            : 'bg-surface-container-low border-outline-variant'
                        }`}
                      >
                        {!srv.isOthersCard && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleSavedService(srv.id);
                            }}
                            aria-label={
                              isSaved ? `Remove ${srv.title} from saved` : `Save ${srv.title}`
                            }
                            className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-surface-container-low/90 flex items-center justify-center text-accent shadow-xs cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              {isSaved ? 'bookmark' : 'bookmark_border'}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenBooking(srv.bookingKey)}
                          className="flex flex-col text-left flex-1 cursor-pointer hover:bg-surface-container/60 transition-colors"
                        >
                          <div className="h-[80px] w-full bg-surface-container overflow-hidden relative">
                            {srv.isOthersCard ? (
                              <div className="w-full h-full bg-gradient-to-br from-amber-100 via-orange-50 to-amber-200 flex items-center justify-center gap-1.5 group-hover:scale-[1.04] transition-transform">
                                <span className="text-[24px] leading-none" aria-hidden="true">
                                  ❓
                                </span>
                                <span className="text-[20px] leading-none" aria-hidden="true">
                                  ➕
                                </span>
                              </div>
                            ) : (
                              <>
                                <HsResilientImage
                                  src={srv.imageUrl}
                                  alt={srv.title}
                                  className={`w-full h-full group-hover:scale-[1.03] transition-transform ${
                                    srv.id === 'srv-hourly'
                                      ? 'object-contain p-1.5 bg-white'
                                      : 'object-cover'
                                  }`}
                                  fallbackIcon="handyman"
                                />
                                {srv.iconKey === 'plaster_wall' && (
                                  <span
                                    title="Wall Plastering / Plaster Work"
                                    className="absolute bottom-1.5 left-1.5 w-6 h-6 rounded-md bg-slate-900/80 text-amber-300 flex items-center justify-center shadow-xs border border-white/25"
                                  >
                                    <PlasterWallIcon className="w-4 h-4" />
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          <div className="p-2 flex flex-col items-center justify-center text-center gap-0.5 flex-1">
                            <span className="font-label text-[11px] leading-[14px] font-semibold text-on-surface line-clamp-2">
                              {srv.title}
                            </span>
                            {srv.subtitle && (
                              <span className="font-body text-[9px] leading-[11px] text-on-surface-variant line-clamp-1">
                                {srv.subtitle}
                              </span>
                            )}
                            <span
                              className={`font-mono text-[10px] font-bold leading-tight ${
                                srv.isOthersCard ? 'text-amber-800' : 'text-primary'
                              }`}
                            >
                              {getBasePriceForCard(
                                srv.bookingKey,
                                srv.priceAed,
                                srv.isOthersCard,
                                srv.priceUnitLabel,
                              )}
                            </span>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-xl bg-surface-container-low border border-outline-variant p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-headline text-[14px] font-bold text-on-surface">
                    {activeCountry.flag} Top Specialists in {activeCountry.name}
                  </h3>
                  <p className="font-body text-[11px] text-on-surface-variant">
                    {onlineCountryPartners.length} online now · {activeCountry.language} support
                  </p>
                </div>
                <span className="rounded-full bg-success-container text-on-success-container px-2 py-0.5 font-label text-[10px] font-bold">
                  {countryPartners.length} Local
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {countryPartners.slice(0, 3).map((p) => {
                  const promo = getNewBusinessPromoStatus(p);
                  return (
                    <div
                      key={p.id}
                      className={`rounded-lg border p-2.5 flex items-center justify-between gap-2.5 ${
                        promo.isFeatured
                          ? 'bg-emerald-50/70 border-emerald-400'
                          : 'bg-surface border-outline-variant'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <HsResilientImage
                          src={p.avatarUrl || PARTNER_AVATARS.tariq}
                          alt={p.name}
                          className="w-10 h-10 rounded-full object-cover border border-outline-variant shrink-0"
                          fallbackIcon="engineering"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-title text-[13px] font-bold text-on-surface truncate">
                              {p.name}
                            </p>
                            {promo.isFeatured && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-extrabold uppercase tracking-wider shrink-0">
                                {promo.badgeLabel}
                              </span>
                            )}
                          </div>
                          <p className="font-body text-[11px] text-on-surface-variant truncate">
                            {p.isCompany && p.companyName ? '🏢 Company · ' : ''}
                            {p.trade} · {p.serviceArea || p.city} · ★ {p.rating}
                          </p>
                        </div>
                      </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onChatWithPeer(
                            p.name,
                            `${p.trade} · ${p.city}`,
                            getBookingServiceKey(p.trade),
                            p.avatarUrl,
                          )
                        }
                        className="rounded-md bg-primary-container text-primary px-2 py-1 font-label text-[10px] font-bold cursor-pointer"
                      >
                        Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenBooking(getBookingServiceKey(p.trade))}
                        className="rounded-md bg-primary text-on-primary px-2.5 py-1 font-label text-[10px] font-bold cursor-pointer"
                      >
                        Book
                      </button>
                    </div>
                    </div>
                  );
                })}
              </div>

              {isPartnerView && onOpenJoinPro && (
                <button
                  type="button"
                  onClick={onOpenJoinPro}
                  className="mt-1 w-full rounded-lg border border-primary/30 bg-primary-container/40 text-primary py-2 font-label text-[12px] font-bold hover:bg-primary-container/70 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    engineering
                  </span>
                  <span>Join as Smart Professional</span>
                </button>
              )}
            </section>

            <section className="rounded-xl bg-surface-container-low border border-outline-variant overflow-hidden">
              <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="rounded-full bg-success-container text-on-success-container px-2 py-0.5 font-mono text-[10px] font-bold shrink-0">
                    LIVE GPS
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-headline text-[14px] font-bold text-on-surface truncate">
                      Live Service Map
                    </h3>
                    <p className="font-body text-[11px] text-on-surface-variant truncate">
                      {leadPartner?.name || 'Local Specialist'} ({leadPartner?.trade || 'AC'}) ·{' '}
                      {locationDisplay}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCoverageDetail((v) => !v)}
                  className="font-label text-[12px] font-semibold text-primary hover:underline whitespace-nowrap cursor-pointer"
                >
                  {showCoverageDetail ? 'Hide' : 'Details'}
                </button>
              </div>
              <div className="p-3">
                <LiveMapWidget
                  activeCountry={activeCountry}
                  customerLabel={customerLocation.label}
                  customerLat={customerLocation.lat}
                  customerLng={customerLocation.lng}
                  partnerPins={partnerMapPins}
                  activePartnerName={leadPartner?.name}
                  pinDropEnabled
                  showNavigateButton
                  compact
                  onSelectLocation={onChangeCustomerLocation}
                />
              </div>
              {showCoverageDetail && (
                <div className="px-4 py-3 bg-surface text-[12px] font-body flex flex-col gap-1.5 border-t border-outline-variant">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">Customer Pin</span>
                    <span className="font-semibold text-on-surface truncate">
                      {customerLocation.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant">Nearest Specialist</span>
                    <span className="font-semibold text-accent">
                      {leadPartner?.name} · {leadPartner?.trade} (In-App Chat Only)
                    </span>
                  </div>
                </div>
              )}
            </section>

            <section
              aria-label="Payment Methods"
              className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-headline text-[14px] font-bold text-on-surface">
                    Payment Methods
                  </h3>
                  <p className="font-body text-[11px] text-on-surface-variant">
                    Tap to select default checkout option
                  </p>
                </div>
                <span className="font-mono text-[11px] font-semibold text-primary">
                  {activeCountry.currency}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'visa', title: 'Visa', sub: '•••• 4242', icon: 'credit_card' },
                    { id: 'apple', title: 'Apple Pay', sub: 'Express', icon: 'contactless' },
                    {
                      id: 'wallet',
                      title: 'Smart Wallet',
                      sub: `AED ${Number(userProfile.walletBalanceAed ?? 0).toFixed(0)}`,
                      icon: 'account_balance_wallet',
                    },
                    { id: 'cash', title: 'Cash', sub: 'On Visit', icon: 'payments' },
                    { id: 'company_bank', title: 'Company Bank', sub: 'IBAN Transfer', icon: 'account_balance' },
                    { id: 'company_mobile', title: 'Mobile Pay', sub: 'Wallet / No.', icon: 'smartphone' },
                    ...(globalBankEnabled
                      ? [{ id: 'company_global' as const, title: 'Global Bank', sub: '195 Countries', icon: 'public' }]
                      : []),
                  ] as const
                ).map((method) => {
                  const selected = preferredPayMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => onChangePayMethod(method.id)}
                      className={`rounded-xl border p-2.5 flex flex-col items-center text-center gap-1 transition-colors cursor-pointer ${
                        selected
                          ? 'border-primary bg-primary text-on-primary'
                          : 'border-outline-variant bg-surface text-on-surface hover:bg-surface-container'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        {method.icon}
                      </span>
                      <span className="font-title text-[12px] font-bold">{method.title}</span>
                      <span
                        className={`font-mono text-[10px] ${
                          selected ? 'text-white/85' : 'text-on-surface-variant'
                        }`}
                      >
                        {method.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {effectiveTab === 'requests' && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-[18px] font-bold text-on-surface">
                  {isPartnerView ? 'My Bookings' : 'My Service Requests'}
                </h2>
                <p className="font-body text-[12px] text-on-surface-variant">
                  {isPartnerView
                    ? `${activeCountry.flag} ${activeCountry.name} · Customer Profile, Map Pin & Order Time`
                    : `${activeCountry.flag} ${activeCountry.name} · Live status & map tracking`}
                </p>
              </div>
              {!isPartnerView && (
                <button
                  type="button"
                  onClick={() => onOpenBooking('direct')}
                  className="rounded-md bg-accent text-white px-3 py-1.5 font-label text-[12px] font-semibold whitespace-nowrap cursor-pointer"
                >
                  + New Booking
                </button>
              )}
            </div>

            {userProfile.role === 'Partner' && (
              <>
                <div className="rounded-xl bg-primary text-on-primary p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-title text-[14px] font-bold truncate">
                      {userProfile.fullName} · {userProfile.trade}
                    </p>
                    <p className="font-body text-[11px] text-white/80 truncate">
                      Wallet: {homePartnerWallet.displaySignedWallet < 0 ? `-${formatPrice(Math.abs(homePartnerWallet.displaySignedWallet))}` : formatPrice(homePartnerWallet.displaySignedWallet)} · Area: {userProfile.serviceArea || locationDisplay}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleSelfPartnerAvailability}
                    className={`rounded-full px-3 py-1.5 font-label text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                      userProfile.availability === 'Online'
                        ? 'bg-success text-white'
                        : 'bg-warning text-white'
                    }`}
                  >
                    {userProfile.availability === 'Online' ? '● Online (ON)' : '○ Offline (OFF)'}
                  </button>
                </div>

                {userProfile.availability !== 'Online' && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] font-semibold text-amber-900">
                    {requestFilterCounts.pending > 0
                      ? `You are Offline (OFF). ${requestFilterCounts.pending} booking(s) saved in Pending — switch Online (ON) to alert & accept.`
                      : 'You are Offline (OFF). New customer bookings are saved to Pending and will alert you when you switch Online (ON).'}
                  </div>
                )}

                <CompanyWhatsAppBadge variant="compact" audience="Partner" />

                {homePartnerWallet.udhaarBalance > 0 && (
                  <div className="rounded-xl bg-red-50 border-2 border-red-400 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-headline text-[13px] font-extrabold text-red-700">
                          You Owe EATS {formatPrice(homePartnerWallet.udhaarBalance)} - Pay Now
                        </p>
                        <p className="font-body text-[10px] font-semibold text-red-600">
                          {homePartnerWallet.isBlockedByUdhaar
                            ? `Clear Your Dues To Get New Work (Account Blocked > ${formatPrice(UDHAAR_BLOCK_THRESHOLD)})`
                            : 'Pay by Card / Apple Pay / Mobile Pay OR auto-cut from next Online job'}
                        </p>
                      </div>
                      <span className="rounded-full bg-red-600 text-white px-2 py-0.5 font-mono text-[10px] font-bold shrink-0">
                        -{formatPrice(homePartnerWallet.udhaarBalance)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['Card', 'Apple Pay', 'Mobile Pay'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setUdhaarPayMethod(m)}
                          className={`rounded-md px-2 py-1 text-[10px] font-bold border cursor-pointer active:scale-95 transition-transform ${
                            udhaarPayMethod === m
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-red-200'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const targetName =
                            homePartnerWallet.udhaarAccount?.partnerName || userProfile.fullName;
                          const targetId = homePartnerWallet.udhaarAccount?.partnerId;
                          const res = payPartnerUdhaar({
                            serviceId: 'homeservices',
                            partnerId: targetId,
                            partnerName: targetName,
                            amount: homePartnerWallet.udhaarBalance,
                            paymentMethod: udhaarPayMethod,
                          });
                          if (res.ok) {
                            setUdhaarFeedback(
                              `Paid ${formatPrice(homePartnerWallet.udhaarBalance)} via ${udhaarPayMethod}. Dues cleared!`,
                            );
                          }
                        }}
                        className="ml-auto rounded-md bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition-transform text-white px-3 py-1 font-label text-[11px] font-bold cursor-pointer"
                      >
                        Pay Now
                      </button>
                    </div>
                    {udhaarFeedback && (
                      <p className="text-[10px] font-bold text-emerald-700">{udhaarFeedback}</p>
                    )}
                  </div>
                )}
              </>
            )}

            {!isPartnerView && homeConfig.othersRequests.length > 0 && (
              <div className="space-y-2">
                <span className="font-label text-[11px] font-bold uppercase tracking-wide text-primary">
                  Custom Service Requests (Others)
                </span>
                {homeConfig.othersRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl bg-surface-container-low border border-outline-variant p-3 space-y-1.5 text-[12px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title font-bold text-on-surface">
                        {req.serviceName}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-label text-[10px] font-bold ${
                          req.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'Rejected'
                              ? 'bg-red-100 text-red-800'
                              : req.status === 'Completed'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-on-surface-variant">{req.details}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-outline-variant/60">
                      <span>Your Budget: AED {req.budgetAed}</span>
                      {req.status === 'Approved' && req.finalPriceAed ? (
                        <span className="font-bold text-emerald-700">
                          Your Request Approved - Price {req.finalPriceAed} AED
                        </span>
                      ) : req.status === 'Rejected' && req.rejectionReason ? (
                        <span className="font-bold text-red-600">
                          Rejected: {req.rejectionReason}
                        </span>
                      ) : (
                        <span className="font-semibold text-primary">
                          Your Request Sent, Admin Will Call You Soon
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <BookingStatusFilterBar
              filter={requestStatusFilter}
              onChange={setRequestStatusFilter}
              counts={requestFilterCounts}
              theme="light"
              variant="colored"
            />

            {filteredRequests.length === 0 ? (
              <div className="rounded-xl bg-surface-container-low border border-outline-variant p-6 text-center flex flex-col gap-3">
                <p className="font-title text-[14px] font-bold text-on-surface">
                  {visibleRequests.length === 0
                    ? isPartnerView
                      ? `No incoming bookings in ${activeCountry.name} yet`
                      : `No active bookings in ${activeCountry.name} yet`
                    : `No ${requestStatusFilter === 'accepted' ? 'New Order' : requestStatusFilter.replace('_', ' ')} Home Service bookings yet`}
                </p>
                {!isPartnerView && visibleRequests.length === 0 && (
                  <>
                    <p className="font-body text-[12px] text-on-surface-variant">
                      Tap below to schedule a verified specialist in {locationDisplay} (
                      {activeCountry.currency}).
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenBooking('direct')}
                      className="self-center rounded-lg bg-primary text-on-primary px-4 py-2 font-label text-[12px] font-bold cursor-pointer"
                    >
                      Book Service in {activeCountry.name}
                    </button>
                  </>
                )}
              </div>
            ) : (
              filteredRequests.slice(0, 15).map((b) => {
                const { finRec, liveStageIdx, liveBookingStatus } = getEffectiveRequestStatus(b);
                const livePartnerName =
                  (finRec?.partnerName && !/searching nearby/i.test(finRec.partnerName)
                    ? finRec.partnerName
                    : '') ||
                  (b.partnerName && !/searching nearby/i.test(b.partnerName) ? b.partnerName : '') ||
                  '';
                const liveStageLabels = [
                  'Order Placed',
                  'Partner Assigned',
                  'Partner On The Way',
                  'Arrived',
                  'Service Started',
                  'Completed',
                ];
                const liveStageLabel =
                  liveBookingStatus === 'Cancelled'
                    ? 'Cancelled'
                    : liveStageLabels[Math.max(0, Math.min(5, liveStageIdx))];
                const matchedPartner = partners.find((p) => p.name === livePartnerName) ?? null;
                const matchedCustomer =
                  customers.find(
                    (c) =>
                      c.name.toLowerCase() === b.customerName.toLowerCase() ||
                      c.phone.replace(/\D+/g, '') === b.customerPhone.replace(/\D+/g, ''),
                  ) ?? null;
                const partnerAvatar =
                  b.partnerPhoto || matchedPartner?.avatarUrl || PARTNER_AVATARS.tariq;
                const isExpanded = selectedBookingId === b.id;
                const isInAppCallActive = activeInAppCallId === b.id;

                if (!isExpanded) {
                  return (
                    <div
                      key={b.id}
                      className="w-full rounded-xl bg-surface-container-low border border-outline-variant px-3.5 py-3 flex flex-col gap-2 hover:border-primary/60 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedBookingId(b.id)}
                        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-primary shrink-0">
                              #{b.id}
                            </span>
                            <p className="font-title text-[13px] font-bold text-on-surface truncate">
                              {isPartnerView
                                ? `${b.customerName} - ${b.service}${b.subService ? ` (${b.subService})` : ''}`
                                : liveBookingStatus === 'Pending' || (!livePartnerName && liveStageIdx === 0)
                                  ? `${b.service} - Waiting for Partner`
                                  : livePartnerName
                                    ? `${b.service} - ${livePartnerName}`
                                    : `${b.service} - ${liveStageLabel}`}
                            </p>
                          </div>
                          <p className="font-body text-[11px] text-on-surface-variant truncate mt-0.5">
                            {b.scheduledDate} · {b.scheduledTime} · {b.area}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`rounded-full px-2 py-0.5 font-label text-[10px] font-semibold whitespace-nowrap ${
                              liveBookingStatus === 'Completed'
                                ? 'bg-success-container text-on-success-container'
                                : liveBookingStatus === 'Cancelled'
                                  ? 'bg-error-container text-on-error-container'
                                  : liveStageIdx === 4
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : liveStageIdx === 3
                                      ? 'bg-purple-100 text-purple-800'
                                      : liveStageIdx === 2
                                        ? 'bg-blue-100 text-blue-800'
                                        : liveStageIdx === 1
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {liveStageLabel}
                          </span>
                          <span className="rounded-md bg-primary text-on-primary px-2 py-0.5 font-label text-[10px] font-bold">
                            Details
                          </span>
                        </div>
                      </button>
                      {isPartnerView && b.status === 'Pending' && (
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-outline-variant/60">
                          <span className="font-mono text-[11px] font-bold text-primary tabular-nums">
                            {formatPrice(b.amountAed)} · {b.paymentMethod?.toUpperCase() || 'CARD'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {homePartnerWallet.isBlockedByUdhaar ? (
                              <span className="rounded-md bg-red-600 text-white px-2 py-1 font-label text-[10px] font-bold">
                                Clear Dues First
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onUpdateBookingStatus(b.id, 'Scheduled')}
                                className="rounded-md bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 font-label text-[11px] font-bold cursor-pointer"
                              >
                                Accept Job
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onPartnerRejectBooking(b.id)}
                              className="rounded-md bg-error-container text-on-error-container px-2.5 py-1 font-label text-[11px] font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div
                    key={b.id}
                    className="rounded-xl bg-surface-container-low border border-primary/50 p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[12px] font-bold text-primary shrink-0">
                          {b.id}
                        </span>
                        {b.paymentMethod && (
                          <span className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[10px] font-semibold text-on-surface-variant uppercase">
                            {b.paymentMethod}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-label text-[11px] font-semibold ${
                            b.status === 'Completed' || b.status === 'Scheduled'
                              ? 'bg-success-container text-on-success-container'
                              : b.status === 'In Progress'
                                ? 'bg-primary-container text-on-primary-container'
                                : b.status === 'Cancelled'
                                  ? 'bg-error-container text-on-error-container'
                                  : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          {b.status === 'Scheduled'
                            ? isPartnerView
                              ? 'Accepted · Scheduled'
                              : 'Booking Confirmed · Accepted'
                            : b.status === 'Pending'
                              ? isPartnerView
                                ? 'Pending Acceptance'
                                : 'Waiting for Confirmation'
                              : b.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedBookingId(null)}
                          aria-label="Close booking details"
                          className="rounded-md bg-surface-container text-on-surface px-2 py-0.5 font-label text-[10px] font-bold cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </div>

                    {b.status === 'Cancelled' && (
                      <div className="rounded-lg bg-error-container/70 border border-error/30 px-3 py-2 text-[11px] font-semibold text-on-error-container">
                        Cancelled — This service booking has been cancelled.
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-[14px] font-semibold text-on-surface">
                        {b.service}
                        {b.subService ? ` · ${b.subService}` : ''}
                      </span>
                      <span className="font-mono text-[13px] font-bold text-on-surface tabular-nums text-right">
                        {(() => {
                          if (!isPartnerView) return formatPrice(b.amountAed);
                          if (b.status !== 'Completed') {
                            return `Collect from Customer: ${formatPrice(b.amountAed)}`;
                          }
                          const matchedFinOrd = finance.orders.find((o) => o.id === b.id);
                          const serviceCommPct = getHomeServiceCommissionPct(b.service);
                          const commAmt = matchedFinOrd
                            ? (matchedFinOrd.eatsCommissionAmount || 0)
                            : Math.round(b.amountAed * (serviceCommPct / 100) * 100) / 100;
                          const workerEarning = Math.max(
                            0,
                            Math.round((b.amountAed - commAmt) * 100) / 100
                          );
                          return (
                            <span className="block text-[11px] leading-tight">
                              <span className="block text-emerald-700">
                                Total Received: + {formatPrice(b.amountAed)}
                              </span>
                              <span className="block text-rose-600">
                                Company Commission: - {formatPrice(commAmt)}
                              </span>
                              <span className="block font-extrabold text-on-surface">
                                Your Net Earning: {formatPrice(workerEarning)}
                              </span>
                            </span>
                          );
                        })()}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[12px] font-body text-on-surface-variant">
                      <span className="inline-flex items-center gap-1 font-semibold text-primary">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          schedule
                        </span>
                        {b.scheduledDate} at {b.scheduledTime}
                      </span>
                      <span>· {b.area}</span>
                    </div>

                    {b.description && isPartnerView && (
                      <p className="rounded-md bg-surface px-2.5 py-1.5 border border-outline-variant/60 font-body text-[11px] text-on-surface-variant">
                        Kaam Details: {b.description}
                      </p>
                    )}

                    {b.issuePhotoUrl && (
                      <div className="rounded-lg overflow-hidden border border-outline-variant bg-surface">
                        <HsResilientImage
                          src={b.issuePhotoUrl}
                          alt={`${b.service} issue photo`}
                          className="w-full h-36 object-cover"
                          fallbackIcon="photo_camera"
                        />
                      </div>
                    )}

                    {(() => {
                      const payBadge = finRec
                        ? getOrderPaymentBadgeType(finRec)
                        : (b.paymentMethod || '').toLowerCase().includes('cash')
                          ? 'CASH'
                          : (b.paymentMethod || '').toLowerCase().includes('card')
                            ? 'CARD'
                            : 'ONLINE';
                      const clearLabel = finRec ? getOrderPaymentClearLabel(finRec) : undefined;
                      return (
                        <div className="space-y-1.5 pt-1">
                          <LiveOrderTrackingBar
                            compact
                            serviceId="homeservices"
                            stageIndex={liveStageIdx}
                            bookingStatus={liveBookingStatus === 'Cancelled' ? 'cancelled' : finRec?.bookingStatus}
                            collectedPaymentType={payBadge}
                            paymentClearStatus={clearLabel}
                          />
                          {liveBookingStatus === 'Completed' && payBadge === 'CASH' && (
                            <div className="rounded-lg bg-amber-50 border border-amber-300 px-2.5 py-1 text-[10px] font-bold text-amber-900">
                              Cash Collected by {finRec?.collectedByPartnerName || livePartnerName || 'Partner'} · Clear Due Admin Ledger
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {isPartnerView ? (
                      <div className="rounded-lg bg-surface border border-outline-variant p-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {b.customerName.toLowerCase() === userProfile.fullName.toLowerCase() &&
                          userProfile.photoUrl ? (
                            <HsResilientImage
                              src={userProfile.photoUrl}
                              alt={b.customerName}
                              className="w-9 h-9 rounded-full object-cover border border-outline-variant shrink-0"
                              fallbackIcon="person"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center font-headline text-[12px] font-bold shrink-0">
                              {b.customerName
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((w) => w[0]?.toUpperCase() || '')
                                .join('') || 'CU'}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-title text-[12px] font-bold text-on-surface truncate">
                              Customer: {b.customerName}
                            </p>
                            <p className="font-label text-[10px] font-semibold text-primary truncate">
                              {matchedCustomer?.residencyType || 'Verified Customer'} · In-App Chat
                              &amp; Call Only
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveInAppCallId(isInAppCallActive ? null : b.id)
                            }
                            className={`rounded-md px-2 py-1.5 font-label text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 ${
                              isInAppCallActive
                                ? 'bg-error text-white'
                                : 'bg-primary-container text-primary'
                            }`}
                          >
                            <span
                              className="material-symbols-outlined text-[14px]"
                              aria-hidden="true"
                            >
                              call
                            </span>
                            <span>{isInAppCallActive ? 'End' : 'Call'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChatWithPeer(
                                b.customerName,
                                `Customer · ${b.id}`,
                                getBookingServiceKey(b.service),
                                b.customerName.toLowerCase() === userProfile.fullName.toLowerCase()
                                  ? userProfile.photoUrl
                                  : null,
                              )
                            }
                            className="rounded-md bg-primary text-on-primary px-2.5 py-1.5 font-label text-[11px] font-bold cursor-pointer"
                          >
                            Chat
                          </button>
                        </div>
                      </div>
                    ) : liveBookingStatus === 'Pending' || (!livePartnerName && liveStageIdx === 0) ? (
                      <div className="rounded-lg bg-surface border border-outline-variant p-2.5 flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-700 border border-amber-300 flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-[18px] animate-pulse">
                            hourglass_top
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-title text-[12px] font-bold text-on-surface truncate">
                            Finding nearby available partner...
                          </p>
                          <p className="font-label text-[10px] font-semibold text-on-surface-variant">
                            Request sent to all nearby online partners. Partner details appear once accepted.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg bg-surface border border-outline-variant p-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <HsResilientImage
                            src={partnerAvatar}
                            alt={livePartnerName || 'Assigned Partner'}
                            className="w-9 h-9 rounded-full object-cover border border-outline-variant shrink-0"
                            fallbackIcon="engineering"
                          />
                          <div className="min-w-0">
                            <p className="font-title text-[12px] font-bold text-on-surface truncate">
                              {livePartnerName || 'Assigned Partner'}
                            </p>
                            {b.companyName && (
                              <p className="font-label text-[10px] font-semibold text-accent truncate">
                                Company: {b.companyName}
                              </p>
                            )}
                            <p className="font-label text-[10px] font-semibold text-primary truncate">
                              {liveStageLabel} · In-App Chat &amp; Call Only
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setActiveInAppCallId(isInAppCallActive ? null : b.id)
                              }
                              className={`rounded-md px-2 py-1 font-label text-[10px] font-bold cursor-pointer ${
                                isInAppCallActive
                                  ? 'bg-error text-white'
                                  : 'bg-surface-container text-on-surface'
                              }`}
                            >
                              {isInAppCallActive ? 'End Call' : 'In-App Call'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onChatWithPeer(
                                  livePartnerName || 'Assigned Partner',
                                  `${b.service} · ${b.id}`,
                                  getBookingServiceKey(b.service),
                                  partnerAvatar,
                                )
                              }
                              className="rounded-md bg-primary text-on-primary px-2 py-1 font-label text-[10px] font-bold cursor-pointer"
                            >
                              Chat
                            </button>
                          </div>
                      </div>
                    )}

                    {isInAppCallActive && (
                      <div className="rounded-md bg-success-container text-on-success-container px-3 py-1.5 flex items-center justify-between text-[11px] font-label font-semibold">
                        <span>● In-App Audio Connected · Personal numbers hidden</span>
                        <button
                          type="button"
                          onClick={() => setActiveInAppCallId(null)}
                          className="underline font-bold cursor-pointer"
                        >
                          End
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {isPartnerView && (
                        <>
                          {liveBookingStatus === 'Pending' && (
                            homePartnerWallet.isBlockedByUdhaar ? (
                              <span className="rounded-md bg-red-600 text-white px-2.5 py-1 font-label text-[11px] font-bold">
                                Clear Your Dues To Get New Work
                              </span>
                            ) : (
                              <>
                                {b.acceptDeadlineIso && (() => {
                                  const rem = Math.max(
                                    0,
                                    Math.ceil(
                                      (new Date(b.acceptDeadlineIso).getTime() - countdownNowMs) / 1000,
                                    ),
                                  );
                                  return (
                                    <span className="rounded-md bg-amber-100 border border-amber-300 text-amber-900 px-2 py-1 font-mono text-[10px] font-extrabold tabular-nums">
                                      {rem}s left
                                    </span>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() => onUpdateBookingStatus(b.id, 'Scheduled')}
                                  className="rounded-md bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition-transform text-white px-2.5 py-1 font-label text-[11px] font-bold cursor-pointer"
                                >
                                  Accept Job
                                </button>
                              </>
                            )
                          )}
                          {liveBookingStatus === 'Scheduled' && (
                            <button
                              type="button"
                              onClick={() => onUpdateBookingStatus(b.id, 'In Progress')}
                              className="rounded-md bg-blue-600 hover:bg-blue-700 active:scale-95 transition-transform text-white px-2.5 py-1 font-label text-[11px] font-bold cursor-pointer"
                            >
                              Start Work
                            </button>
                          )}
                          {liveBookingStatus === 'In Progress' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentModalBooking({
                                  bookingId: b.id,
                                  otpCode: undefined,
                                  order: {
                                    id: b.id,
                                    customerName: b.customerName,
                                    summary: `${b.service}${b.subService ? ` — ${b.subService}` : ''}`,
                                    amount: b.amountAed,
                                    currentPaymentMethod: b.paymentMethod || preferredPayMethod,
                                    serviceLabel: 'HOME SERVICE',
                                  },
                                });
                              }}
                              className="rounded-md bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition-transform text-white px-3 py-1.5 font-label text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              Complete Job
                            </button>
                          )}
                          {(b.status === 'Pending' || b.status === 'Scheduled') && (
                            <button
                              type="button"
                              onClick={() => onPartnerRejectBooking(b.id)}
                              className="rounded-md bg-error-container text-on-error-container px-2.5 py-1 font-label text-[11px] font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          )}
                        </>
                      )}

                      {!isPartnerView && b.status === 'Completed' && (() => {
                        const finRec = finance.orders.find((f) => f.id === b.id);
                        if (finRec?.customerRating) {
                          return (
                            <span className="rounded-md bg-amber-50 border border-amber-300 px-2.5 py-1 font-label text-[11px] font-extrabold text-amber-800 inline-flex items-center gap-1">
                              <span>★ {finRec.customerRating}/5</span>
                              {finRec.customerReview ? (
                                <span className="font-normal text-slate-600 truncate max-w-[160px]">
                                  · &ldquo;{finRec.customerReview}&rdquo;
                                </span>
                              ) : null}
                            </span>
                          );
                        }
                        return finRec ? (
                          <button
                            type="button"
                            onClick={() => openCustomerRatingModal(b.id)}
                            className="rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 px-2.5 py-1 font-label text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px]">star</span>
                            <span>Rate &amp; Review</span>
                          </button>
                        ) : null;
                      })()}

                      {!isPartnerView && b.paymentMethod === 'cash' && b.status !== 'Cancelled' && (
                        <>
                          {b.cashPaid ? (
                            <span className="rounded-md bg-success-container text-on-success-container px-2.5 py-1 font-label text-[11px] font-bold inline-flex items-center gap-1">
                              ✓ Cash Paid · OK
                            </span>
                          ) : b.status === 'Completed' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEarlyCashWarnId(null);
                                onConfirmCashPayment(b.id);
                              }}
                              className="rounded-md bg-success text-white px-2.5 py-1 font-label text-[11px] font-bold cursor-pointer"
                            >
                              Cash On Visit - Pay Now
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEarlyCashWarnId(b.id)}
                              className="rounded-md bg-surface-container border border-outline-variant text-on-surface-variant px-2.5 py-1 font-label text-[11px] font-semibold cursor-not-allowed"
                            >
                              Cash On Visit
                            </button>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setInvoiceBill({
                            orderId: b.id,
                            serviceId: 'homeservices',
                            serviceName: 'Home Services',
                            customerName: b.customerName || userProfile.fullName,
                            customerPhone: b.customerPhone || userProfile.phone,
                            customerAddress: b.area,
                            partnerName: b.partnerName || 'Smart Choice Specialist',
                            createdAt: `${b.scheduledDate} · ${b.scheduledTime}`,
                            status: b.status,
                            countryCode: b.countryIso || activeCountry.isoCode,
                            paymentMethod: b.paymentMethod || 'Card',
                            ...(isPartnerView ? {} : { deliveryOtp: b.deliveryOtp }),
                            summary: `${b.service}${b.subService ? ` — ${b.subService}` : ''}`,
                            totalAmount: b.amountAed ?? 120,
                            viewerRole: isPartnerView ? 'partner' : 'customer',
                          })
                        }
                        className="rounded-md bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 font-label text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">receipt_long</span>
                        <span>Bill / Print</span>
                      </button>

                      {!isPartnerView &&
                        (b.status === 'Pending' || b.status === 'Scheduled') && (
                          <button
                            type="button"
                            onClick={() => onUpdateBookingStatus(b.id, 'Cancelled')}
                            className="rounded-md bg-error-container text-on-error-container px-2.5 py-1 font-label text-[11px] font-bold cursor-pointer ml-auto"
                          >
                            Cancel
                          </button>
                        )}
                    </div>

                    {earlyCashWarnId === b.id && b.status !== 'Completed' && (
                      <p className="rounded-md bg-warning-container/60 border border-warning/30 px-2.5 py-1.5 font-label text-[11px] font-bold text-on-surface">
                        Service complete hone ke baad hi payment hogi
                      </p>
                    )}

                    <div className="pt-2 border-t border-outline-variant">
                      <LiveMapWidget
                        activeCountry={activeCountry}
                        customerLabel={b.area}
                        customerLat={b.customerLat ?? customerLocation.lat}
                        customerLng={b.customerLng ?? customerLocation.lng}
                        partnerPins={partnerMapPins}
                        activePartnerName={b.partnerName}
                        showNavigateButton
                        showSatelliteBar={b.status !== 'Completed' && b.status !== 'Cancelled'}
                        compact
                      />
                    </div>
                  </div>
                );
              })
            )}

            {!isPartnerView && bookings.length > 0 && (
              <CustomerPaymentProofBox
                compact
                serviceId="homeservices"
                serviceName="Home Services"
                countryCode={activeCountry.isoCode}
                defaultAmount={bookings[0]?.amountAed}
                defaultOrderId={bookings[0]?.id}
                defaultCustomerName={userProfile.fullName}
                defaultCustomerPhone={userProfile.phone}
              />
            )}
          </section>
        )}

        {effectiveTab === 'messages' && (() => {
          const viewerId = (userProfile.phone || userProfile.email || userProfile.fullName || 'customer')
            .trim()
            .replace(/[^a-zA-Z0-9_-]/g, '');
          const customerKey = viewerId || 'guest';
          const hsRooms =
            bookings.length > 0
              ? bookings.map((b) => {
                  const matchedPartner = partners.find(
                    (p) => p.id === b.partnerId || (b.partnerName && p.name === b.partnerName),
                  );
                  return {
                    orderId: b.id,
                    serviceId: 'homeservices',
                    customerName: b.customerName || userProfile.fullName || 'Customer',
                    customerPhone: b.customerPhone || userProfile.phone || '',
                    customerPhoto: b.customerPhoto || undefined,
                    partnerId: b.partnerId || undefined,
                    partnerName: b.partnerName || undefined,
                    partnerPhoto: b.partnerPhoto || matchedPartner?.avatarUrl || undefined,
                    orderSummary: `${b.service}${b.subService ? ` · ${b.subService}` : ''}`,
                    orderStatus: b.status,
                    countryCode: b.countryIso || activeCountry.isoCode,
                  };
                })
              : [
                  {
                    orderId: `HS-CHAT-${customerKey}`,
                    serviceId: 'homeservices',
                    customerName: userProfile.fullName || 'Customer',
                    customerPhone: userProfile.phone || '',
                    orderSummary: 'Home Services Customer & Partner Chat',
                    orderStatus: 'Active',
                    countryCode: activeCountry.isoCode,
                  },
                ];
          const matchedInitial =
            activeChatThreadId && hsRooms.some((r) => r.orderId === activeChatThreadId)
              ? activeChatThreadId
              : undefined;
          return (
            <section className="space-y-3" aria-label="Home Services Messages">
              <OrderGroupChatView
                viewerRole={isPartnerView ? 'partner' : 'customer'}
                viewerId={viewerId}
                viewerName={userProfile.fullName || (isPartnerView ? 'Partner' : 'Customer')}
                theme="light"
                serviceFilter="homeservices"
                customerNameFilter={!isPartnerView ? userProfile.fullName : undefined}
                partnerNameFilter={isPartnerView ? userProfile.fullName : undefined}
                initialOrderId={matchedInitial}
                fallbackRooms={hsRooms}
                hasBottomNav={true}
                emptyTitle="No Home Service Chats Yet"
                emptySubtitle="Book a home service or send a message below to chat directly with your assigned partner."
              />
            </section>
          );
        })()}

        {!isPartnerView && effectiveTab === 'saved' && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[18px] font-bold text-on-surface">
                Saved Services
              </h2>
              <span className="font-label text-[12px] font-semibold text-primary">
                {savedServices.length} Saved
              </span>
            </div>

            {savedServices.length === 0 ? (
              <div className="rounded-lg bg-surface-container-low border border-outline-variant p-6 text-center flex flex-col gap-2">
                <p className="font-body text-[13px] text-on-surface-variant">
                  Tap the bookmark icon on any service card to save it here for quick rebooking.
                </p>
                <button
                  type="button"
                  onClick={() => onChangeTab('home')}
                  className="self-center rounded-md bg-primary text-on-primary px-4 py-2 font-label text-[12px] font-semibold cursor-pointer"
                >
                  Browse Services
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {savedServices.map((srv) => (
                  <div
                    key={srv.id}
                    className="rounded-lg bg-surface-container-low border border-outline-variant overflow-hidden flex flex-col"
                  >
                    <div className="h-24 w-full bg-surface-container">
                      <HsResilientImage
                        src={srv.imageUrl}
                        alt={srv.title}
                        className="w-full h-full object-cover"
                        fallbackIcon="handyman"
                      />
                    </div>
                    <div className="p-2.5 flex flex-col gap-2">
                      <span className="font-title text-[13px] font-semibold text-on-surface">
                        {srv.title}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenBooking(srv.bookingKey)}
                          className="flex-1 rounded bg-primary text-on-primary py-1.5 font-label text-[11px] font-semibold cursor-pointer"
                        >
                          Book
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleSavedService(srv.id)}
                          className="rounded border border-outline-variant px-2 py-1.5 font-label text-[11px] text-on-surface-variant cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {effectiveTab === 'profile' && (
          <ProfileTabView
            profile={userProfile}
            activeCountry={activeCountry}
            preferredPayMethod={preferredPayMethod}
            bookings={bookings}
            customers={customers}
            partners={partners}
            onChangePayMethod={onChangePayMethod}
            onUpdateProfile={onUpdateProfile}
            onToggleSelfPartnerAvailability={onToggleSelfPartnerAvailability}
            onRegisterProfessional={onRegisterProfessional}
            onRegisterCustomer={onRegisterCustomer}
            onOpenCountrySelector={onOpenCountrySelector}
          />
        )}
      </div>

      <nav
        aria-label={isPartnerView ? 'Professional mobile navigation' : 'Customer mobile navigation'}
        className="sticky bottom-0 z-30 bg-surface-container-low border-t border-outline-variant px-2 py-1.5 grid grid-cols-5"
      >
        {(isPartnerView
          ? ([
              { id: 'grab-order', label: 'Grab Order', icon: 'bolt' },
              { id: 'order-list', label: 'Order List', icon: 'receipt_long' },
              { id: 'bonus', label: 'Bonus', icon: 'workspace_premium' },
              { id: 'messages', label: 'Messages', icon: 'chat' },
              { id: 'profile', label: 'Profile', icon: 'person' },
            ] as const)
          : ([
              { id: 'home', label: 'Home', icon: 'home' },
              { id: 'requests', label: 'Requests', icon: 'assignment' },
              { id: 'messages', label: 'Messages', icon: 'chat_bubble_outline' },
              { id: 'saved', label: 'Saved', icon: 'bookmark' },
              { id: 'profile', label: 'Profile', icon: 'person' },
            ] as const)
        ).map((item) => {
          const active = effectiveTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`flex flex-col items-center justify-center py-1 rounded-md transition-colors cursor-pointer ${
                active ? 'text-primary' : 'text-outline hover:text-on-surface'
              }`}
            >
              <div className="relative flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {item.icon}
                </span>
                {item.id === 'messages' && hsUnreadChatCount > 0 && (
                  <span className="absolute -top-1 -right-2.5 min-w-[15px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center leading-none tabular-nums shadow">
                    {hsUnreadChatCount > 99 ? '99+' : hsUnreadChatCount}
                  </span>
                )}
              </div>
              <span className="font-label text-[10px] font-semibold mt-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {adminModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/60"
          role="dialog"
          aria-modal="true"
          aria-label="Authorized Console Access"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container-low border border-outline-variant p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[17px] font-bold text-on-surface">Admin Login</h3>
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="p-1 rounded-md text-outline cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <form onSubmit={handleHiddenAdminSubmit} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Admin Mobile Number
                </span>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    required
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="+971 50 100 0001"
                    className="flex-1 rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={handleSendAdminOtp}
                    className="rounded-md bg-primary-container text-primary px-2.5 py-2 font-label text-[11px] font-bold whitespace-nowrap cursor-pointer"
                  >
                    Send OTP
                  </button>
                </div>
              </label>

              {adminOtpCode && (
                <div className="rounded-md bg-success-container text-on-success-container px-3 py-2 font-body text-[12px]">
                  OTP Code: <span className="font-mono font-bold">{adminOtpCode}</span>
                </div>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Password or OTP
                </span>
                <input
                  type="text"
                  name="sc-hs-admin-secret"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  required
                  value={adminSecret}
                  onChange={(e) => setAdminSecret(e.target.value)}
                  placeholder="Enter password or OTP"
                  className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] sc-secret-mask"
                />
              </label>

              {adminError && (
                <p className="font-label text-[11px] font-semibold text-error">{adminError}</p>
              )}

              <button
                type="submit"
                className="w-full rounded-lg bg-primary text-on-primary py-2.5 font-label text-[13px] font-bold cursor-pointer"
              >
                Unlock Admin Console
              </button>
            </form>
          </div>
        </div>
      )}

      <PartnerPaymentCollectionModal
        isOpen={Boolean(paymentModalBooking)}
        order={paymentModalBooking?.order ?? null}
        onClose={() => setPaymentModalBooking(null)}
        onConfirm={(paymentType) => {
          if (!paymentModalBooking) return;
          const ok = onUpdateBookingStatus(
            paymentModalBooking.bookingId,
            'Completed',
            paymentModalBooking.otpCode,
            paymentType,
          );
          if (ok !== false) {
            setPaymentModalBooking(null);
          }
        }}
      />

      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
      />
    </div>
  );
}
