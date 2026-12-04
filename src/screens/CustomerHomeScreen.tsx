import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LiveRouteMap, type Coords } from '../components/GoogleMapsWidgets';
import { ResilientImage } from '../components/ResilientImage';
import { MainMenuButton } from '../components/MainMenuDrawer';
import {
  BottomNav,
  CompanyContactCard,
  SmartImage,
} from '../components/SharedWidgets';
import { useSmartDrive } from '../context/SmartDriveContext';
import { clampBannerDisplaySeconds } from '../data/servicesData';
import { IMAGES } from '../data/smartDriveData';
import type { PaymentMethodType, VehicleTypeId } from '../types';
import {
  calculateFareBreakdown,
  describeCoordsNearby,
  estimateRouteFromCoords,
  formatDuration,
  getCountryBankingConfig,
  getDefaultRouteForCountry,
  getResolvedVehicleSpec,
  isRtlLanguage,
  matchKnownPlaces,
  resolvePlaceCoords,
  tr,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
} from '../utils/i18nAndCurrency';
import {
  useBalanceVisibilityControl,
  useGlobalAccountVisibility,
} from '../utils/adminPanelStore';
import { getCombinedCustomerBalance } from '../utils/customerWalletLedger';
import { useServiceAppBanner } from '../utils/adminServicesStore';
import { getAppTranslations } from '../utils/appTranslations';
import { getCustomerOrdersCountryBanner } from '../utils/countryMatching';
import { playIphoneBellSound } from '../utils/notificationSound';
import { getServiceRadiusKm } from '../utils/zoneControlStore';

interface GoogleRouteMetrics {
  source: string;
  distanceKm: number;
  distanceText?: string;
  durationMins: number;
  durationText?: string;
  staticDurationMins?: number;
  trafficSummary?: string;
  encodedPolyline?: string;
  routePath?: Coords[];
  pickupCoords: Coords;
  dropoffCoords: Coords;
}

interface PlaceSuggestion {
  id: string;
  placeId?: string;
  title: string;
  subtitle: string;
  fullText: string;
  lat?: number;
  lng?: number;
  source: 'google_places' | 'preset';
}

export const CustomerHomeScreen: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const {
    navigate,
    users,
    activeCustomer,
    setActiveCustomerId,
    setAdminModalOpen,
    savedCards,
    createOrder,
    showToast,
    countryCode,
    language,
    formatAmount,
    masterConfig,
    vatPct,
    mapsApiKey,
    quotaExceeded,
    liveGpsCoords,
    gpsStatus,
    requestLiveGps,
    appNotifications,
    markNotificationRead,
    browserNotifPermission,
    requestBrowserNotifications,
  } = useSmartDrive();
  const at = getAppTranslations(language);
  const balanceVisibility = useBalanceVisibilityControl();

  const initialCountryRoute = useMemo(() => getDefaultRouteForCountry(countryCode), []);
  const [pickupAddress, setPickupAddress] = useState(initialCountryRoute.pickup);
  const [dropoffAddress, setDropoffAddress] = useState(initialCountryRoute.dropoff);
  const [pickupPinCoords, setPickupPinCoords] = useState<Coords | null>(initialCountryRoute.pickupCoords);
  const [dropoffPinCoords, setDropoffPinCoords] = useState<Coords | null>(initialCountryRoute.dropoffCoords);
  const [mapPickerTarget, setMapPickerTarget] = useState<'pickup' | 'dropoff' | null>(null);
  const [mapModalSearch, setMapModalSearch] = useState('');
  const [focusedField, setFocusedField] = useState<'pickup' | 'dropoff' | null>(null);
  const [remoteSuggestions, setRemoteSuggestions] = useState<PlaceSuggestion[]>([]);
  const [acLoading, setAcLoading] = useState(false);
  const sessionTokenRef = useRef<string | null>(null);
  const [routeMetrics, setRouteMetrics] = useState<GoogleRouteMetrics | null>(() => {
    const est = estimateRouteFromCoords(
      initialCountryRoute.pickupCoords,
      initialCountryRoute.dropoffCoords,
      initialCountryRoute.pickup,
      initialCountryRoute.dropoff
    );
    return {
      source: 'coordinate_pin_route',
      distanceKm: est.distanceKm,
      durationMins: est.durationMins,
      trafficSummary: 'Exact Pickup & Drop-off pins ready',
      routePath: est.routePath,
      pickupCoords: est.pickupCoords,
      dropoffCoords: est.dropoffCoords,
    };
  });
  const [routeError, setRouteError] = useState('');
  const [calcLoading, setCalcLoading] = useState(false);
  const [routeRefreshTick, setRouteRefreshTick] = useState(0);
  const [gpsWarningMsg, setGpsWarningMsg] = useState<string | null>(null);

  useEffect(() => {
    if (liveGpsCoords && gpsStatus === 'active') {
      setGpsWarningMsg(null);
    }
  }, [liveGpsCoords, gpsStatus]);

  const bankingConfig = getCountryBankingConfig(countryCode);
  const savedMobileAccounts = savedCards.filter((c) => c.network === 'MOBILE_ACCOUNT');
  const [selectedMobileProvider, setSelectedMobileProvider] = useState<string>(() => bankingConfig.defaultMobileAccount);
  const [selectedMobileNumber, setSelectedMobileNumber] = useState<string>(
    () => savedMobileAccounts[0]?.accountNumber || ''
  );

  useEffect(() => {
    setSelectedMobileProvider(getCountryBankingConfig(countryCode).defaultMobileAccount);
  }, [countryCode]);

  const visibleVehicles = VEHICLE_ORDER.map((id) =>
    getResolvedVehicleSpec(id, masterConfig.vehiclePricing)
  ).filter((spec) => spec.active);
  const [selectedVehicleId, setSelectedVehicleId] = useState<VehicleTypeId>('pickup1ton');
  const effectiveVehicleId: VehicleTypeId = visibleVehicles.some((v) => v.id === selectedVehicleId)
    ? selectedVehicleId
    : visibleVehicles[0]?.id || 'pickup1ton';

  const { globalBankEnabled } = useGlobalAccountVisibility();
  const [selectedPayMethod, setSelectedPayMethod] = useState<PaymentMethodType>('cash');
  useEffect(() => {
    if (!globalBankEnabled && selectedPayMethod === 'company_global') {
      setSelectedPayMethod('company_bank');
    }
  }, [globalBankEnabled, selectedPayMethod]);
  const [selectedCardId, setSelectedCardId] = useState<string>(
    () => savedCards.find((c) => c.isDefault)?.id || savedCards[0]?.id || ''
  );
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingSuccessFlash, setBookingSuccessFlash] = useState(false);
  const bookingSubmitRef = useRef(false);

  const driveBanner = useServiceAppBanner('drive');
  const driveBannerSlides = useMemo(() => {
    const slides: Array<{ id: string; type: 'video' | 'photo'; src: string; poster: string }> = [];
    const adminVideo = driveBanner.videoUrl?.trim() || '';
    const adminImage = driveBanner.imageUrl?.trim() || '';
    const headerVideo =
      masterConfig.headerMedia?.mode === 'video' ? masterConfig.headerMedia?.videoUrl?.trim() || '' : '';

    if (driveBanner.mediaType === 'video' && adminVideo) {
      slides.push({
        id: 'drive-admin-video',
        type: 'video',
        src: adminVideo,
        poster: adminImage || IMAGES.car,
      });
    }
    if (headerVideo) {
      slides.push({
        id: 'drive-header-video',
        type: 'video',
        src: headerVideo,
        poster: IMAGES.car,
      });
    }

    const defaultVideos: Array<{ id: string; type: 'video' | 'photo'; src: string; poster: string }> = [
      {
        id: 'drive-fleet-day',
        type: 'video',
        src: IMAGES.headerVideoDay,
        poster: IMAGES.car,
      },
      {
        id: 'drive-ad-promo',
        type: 'video',
        src: IMAGES.adPromoVideo,
        poster: '/assets/services/ad_drive.jpg',
      },
      {
        id: 'drive-express-video',
        type: 'video',
        src: IMAGES.adExpressVideo,
        poster: IMAGES.pickup1Ton,
      },
      {
        id: 'drive-fleet-night',
        type: 'video',
        src: IMAGES.headerVideoNight,
        poster: IMAGES.pickup3Ton,
      },
    ];

    for (const item of defaultVideos) {
      if (!slides.some((s) => s.src === item.src)) {
        slides.push(item);
      }
    }

    if (driveBanner.mediaType === 'photo' && adminImage && !slides.some((s) => s.src === adminImage)) {
      slides.push({
        id: 'drive-admin-photo',
        type: 'photo',
        src: adminImage,
        poster: adminImage,
      });
    }

    return slides;
  }, [
    driveBanner.imageUrl,
    driveBanner.mediaType,
    driveBanner.videoUrl,
    masterConfig.headerMedia?.mode,
    masterConfig.headerMedia?.videoUrl,
  ]);
  const [driveBannerIdx, setDriveBannerIdx] = useState(0);
  const [driveVideoErr, setDriveVideoErr] = useState(false);
  const driveBannerVideoRef = useRef<HTMLVideoElement | null>(null);
  const safeDriveSlideIdx =
    driveBannerSlides.length > 0 ? driveBannerIdx % driveBannerSlides.length : 0;
  const activeDriveSlide = driveBannerSlides[safeDriveSlideIdx] ?? null;

  useEffect(() => {
    setDriveVideoErr(false);
  }, [activeDriveSlide?.src, activeDriveSlide?.type]);

  useEffect(() => {
    if (driveBannerSlides.length <= 1 || !activeDriveSlide) return;
    const ms =
      activeDriveSlide.type === 'video'
        ? clampBannerDisplaySeconds(driveBanner.displaySeconds) * 1000
        : 4500;
    const timer = window.setTimeout(() => {
      setDriveBannerIdx((prev) => (prev + 1) % driveBannerSlides.length);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [driveBannerSlides.length, driveBannerIdx, activeDriveSlide, driveBanner.displaySeconds]);

  useEffect(() => {
    const vid = driveBannerVideoRef.current;
    if (!vid || activeDriveSlide?.type !== 'video' || driveVideoErr) return;
    vid.muted = true;
    vid.defaultMuted = true;
    vid.playsInline = true;
    void vid.play().catch(() => {});
  }, [activeDriveSlide?.src, activeDriveSlide?.type, driveVideoErr]);

  const fetchRealGoogleRoute = useCallback(
    async (
      pickup: string,
      dropoff: string,
      pPin: Coords | null,
      dPin: Coords | null,
      signal?: AbortSignal
    ) => {
      if (!pPin && !dPin && (!pickup.trim() || !dropoff.trim())) {
        setRouteMetrics(null);
        setRouteError('');
        setCalcLoading(false);
        return;
      }

      const effectiveP = pPin || resolvePlaceCoords(pickup);
      const effectiveD = dPin || resolvePlaceCoords(dropoff);

      setCalcLoading(true);
      setRouteError('');
      try {
        const res = await fetch('/api/maps/route', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pickup: pickup.trim(),
            dropoff: dropoff.trim(),
            regionCode: countryCode,
            pickupCoords: pPin || undefined,
            dropoffCoords: dPin || undefined,
          }),
          signal,
        });
        const data = await res.json().catch(() => ({}));
        if (signal?.aborted) return;

        if (res.status === 429 || data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        if (typeof data.distanceKm !== 'number' || typeof data.durationMins !== 'number') {
          const est = estimateRouteFromCoords(effectiveP, effectiveD, pickup, dropoff);
          setRouteMetrics({
            source: 'coordinate_pin_route',
            distanceKm: est.distanceKm,
            durationMins: est.durationMins,
            trafficSummary: 'Exact pin-to-pin route & KM',
            routePath: est.routePath,
            pickupCoords: est.pickupCoords,
            dropoffCoords: est.dropoffCoords,
          });
          setRouteError('');
          return;
        }

        setRouteMetrics({
          source: data.source || 'google_routes_matrix_and_directions',
          distanceKm: data.distanceKm,
          distanceText: data.distanceText,
          durationMins: data.durationMins,
          durationText: data.durationText,
          staticDurationMins: data.staticDurationMins,
          trafficSummary: data.trafficSummary,
          encodedPolyline: data.encodedPolyline,
          routePath: Array.isArray(data.routePath) ? data.routePath : undefined,
          pickupCoords: data.pickupCoords || effectiveP,
          dropoffCoords: data.dropoffCoords || effectiveD,
        });
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || signal?.aborted) return;
        const est = estimateRouteFromCoords(effectiveP, effectiveD, pickup, dropoff);
        setRouteMetrics({
          source: 'coordinate_pin_route',
          distanceKm: est.distanceKm,
          durationMins: est.durationMins,
          trafficSummary: 'Exact pin-to-pin route & KM',
          routePath: est.routePath,
          pickupCoords: est.pickupCoords,
          dropoffCoords: est.dropoffCoords,
        });
        setRouteError('');
      } finally {
        if (!signal?.aborted) setCalcLoading(false);
      }
    },
    [countryCode]
  );

  // Live Road Distance, Route, Pins & Dynamic Fare recalculation whenever Pickup/Dropoff or Pins change
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchRealGoogleRoute(pickupAddress, dropoffAddress, pickupPinCoords, dropoffPinCoords, controller.signal);
    }, 380);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [pickupAddress, dropoffAddress, pickupPinCoords, dropoffPinCoords, routeRefreshTick, fetchRealGoogleRoute]);

  // Auto-move map pin coordinates when user types Pickup or Drop-off
  useEffect(() => {
    const q = pickupAddress.trim();
    if (q.length < 3 || pickupPinCoords) return;
    const localMatch = matchKnownPlaces(q, countryCode, 1)[0];
    if (localMatch) {
      setPickupPinCoords({ lat: localMatch.lat, lng: localMatch.lng });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/maps/place-details', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address: q, regionCode: countryCode, languageCode: language }),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const data = (await res.json().catch(() => ({}))) as {
          lat?: number;
          lng?: number;
          source?: string;
          quotaExceeded?: boolean;
        };
        if (res.status === 429 || data.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (typeof data.lat === 'number' && typeof data.lng === 'number' && data.source !== 'local_fallback') {
          setPickupPinCoords({ lat: data.lat, lng: data.lng });
        }
      } catch {
        // ignore abort/network errors
      }
    }, 550);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [pickupAddress, pickupPinCoords, countryCode, language]);

  useEffect(() => {
    const q = dropoffAddress.trim();
    if (q.length < 3 || dropoffPinCoords) return;
    const localMatch = matchKnownPlaces(q, countryCode, 1)[0];
    if (localMatch) {
      setDropoffPinCoords({ lat: localMatch.lat, lng: localMatch.lng });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/maps/place-details', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address: q, regionCode: countryCode, languageCode: language }),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const data = (await res.json().catch(() => ({}))) as {
          lat?: number;
          lng?: number;
          source?: string;
          quotaExceeded?: boolean;
        };
        if (res.status === 429 || data.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (typeof data.lat === 'number' && typeof data.lng === 'number' && data.source !== 'local_fallback') {
          setDropoffPinCoords({ lat: data.lat, lng: data.lng });
        }
      } catch {
        // ignore abort/network errors
      }
    }, 550);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [dropoffAddress, dropoffPinCoords, countryCode, language]);

  const activeQueryText =
    focusedField === 'pickup' ? pickupAddress : focusedField === 'dropoff' ? dropoffAddress : '';

  // Live Google Places (New) Autocomplete fetch as user types in Pickup or Drop-off box
  useEffect(() => {
    if (!focusedField) {
      setRemoteSuggestions([]);
      setAcLoading(false);
      return;
    }
    const q = activeQueryText.trim();
    if (q.length < 2) {
      setRemoteSuggestions([]);
      setAcLoading(false);
      return;
    }

    if (!sessionTokenRef.current) {
      sessionTokenRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `sd_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }

    const controller = new AbortController();
    setAcLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/maps/autocomplete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: q,
            sessionToken: sessionTokenRef.current,
            regionCode: countryCode,
            languageCode: language,
          }),
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as {
          suggestions?: PlaceSuggestion[];
          quotaExceeded?: boolean;
        };
        if (controller.signal.aborted) return;
        if (res.status === 429 || data.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (Array.isArray(data.suggestions)) {
          setRemoteSuggestions(data.suggestions);
        }
      } catch {
        // Keep local fallback suggestions
      } finally {
        if (!controller.signal.aborted) setAcLoading(false);
      }
    }, 220);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [focusedField, activeQueryText, countryCode, language]);

  const handleMapPinSelect = useCallback(
    async (target: 'pickup' | 'dropoff', coords: Coords) => {
      const fallbackLabel = describeCoordsNearby(coords.lat, coords.lng);
      if (target === 'pickup') {
        setPickupPinCoords(coords);
        setPickupAddress(fallbackLabel);
      } else {
        setDropoffPinCoords(coords);
        setDropoffAddress(fallbackLabel);
      }

      try {
        const res = await fetch('/api/maps/reverse-geocode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: coords.lat, lng: coords.lng }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          address?: string;
          quotaExceeded?: boolean;
        };
        if (res.status === 429 || data.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (data.address) {
          if (target === 'pickup') setPickupAddress(data.address);
          else setDropoffAddress(data.address);
        }
      } catch {
        // keep coordinate label
      }
      showToast(
        target === 'pickup' ? 'Pickup Pin Updated 📍' : 'Drop-off Pin Updated 🏁',
        'Route, KM & all vehicle prices recalculated automatically.',
        'success'
      );
    },
    [showToast]
  );

  const handleUseMyGps = useCallback(
    (target: 'pickup' | 'dropoff') => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setGpsWarningMsg('Please Turn ON GPS For Live Location');
        showToast('Please Turn ON GPS For Live Location', 'Turn ON device GPS to center on your live location.', 'warning');
        return;
      }
      requestLiveGps(false);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsWarningMsg(null);
          void handleMapPinSelect(target, {
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
          });
        },
        () => {
          setGpsWarningMsg('Please Turn ON GPS For Live Location');
          showToast('Please Turn ON GPS For Live Location', 'GPS is OFF or blocked — keeping current route ready.', 'warning');
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 5000 }
      );
    },
    [handleMapPinSelect, requestLiveGps, showToast]
  );

  const getLocationSuggestions = useCallback(
    (query: string) => {
      return matchKnownPlaces(query, countryCode, 10);
    },
    [countryCode]
  );

  const getMergedSuggestions = useCallback(
    (target: 'pickup' | 'dropoff', query: string): PlaceSuggestion[] => {
      const localItems: PlaceSuggestion[] = getLocationSuggestions(query).map((p) => ({
        id: `local:${p.name}`,
        title: p.name.split(',')[0],
        subtitle: p.name.includes(',') ? p.name.split(',').slice(1).join(',').trim() : p.name,
        fullText: p.name,
        lat: p.lat,
        lng: p.lng,
        source: 'preset',
      }));
      if (focusedField !== target || query.trim().length < 2) {
        return localItems;
      }
      const seen = new Set(remoteSuggestions.map((s) => s.fullText.toLowerCase()));
      return [...remoteSuggestions, ...localItems.filter((l) => !seen.has(l.fullText.toLowerCase()))].slice(0, 10);
    },
    [focusedField, getLocationSuggestions, remoteSuggestions]
  );

  const handleSelectSuggestion = useCallback(
    async (target: 'pickup' | 'dropoff', item: PlaceSuggestion) => {
      if (target === 'pickup') {
        setPickupAddress(item.fullText);
      } else {
        setDropoffAddress(item.fullText);
      }
      setFocusedField(null);
      setRemoteSuggestions([]);

      if (typeof item.lat === 'number' && typeof item.lng === 'number') {
        const coords = { lat: item.lat, lng: item.lng };
        if (target === 'pickup') setPickupPinCoords(coords);
        else setDropoffPinCoords(coords);
        sessionTokenRef.current = null;
        return;
      }

      try {
        const res = await fetch('/api/maps/place-details', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            placeId: item.placeId,
            address: item.fullText,
            sessionToken: sessionTokenRef.current || undefined,
            regionCode: countryCode,
            languageCode: language,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          address?: string;
          lat?: number;
          lng?: number;
          quotaExceeded?: boolean;
        };
        if (res.status === 429 || data.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (typeof data.lat === 'number' && typeof data.lng === 'number') {
          const coords = { lat: data.lat, lng: data.lng };
          const bestAddress =
            data.address && data.address.trim().length >= item.fullText.trim().length
              ? data.address.trim()
              : item.fullText;
          if (target === 'pickup') {
            setPickupAddress(bestAddress);
            setPickupPinCoords(coords);
          } else {
            setDropoffAddress(bestAddress);
            setDropoffPinCoords(coords);
          }
        }
      } catch {
        // Route computation will resolve address on fallback
      } finally {
        sessionTokenRef.current = null;
      }
    },
    [countryCode, language]
  );

  const handleLocationKeyDown = useCallback(
    (target: 'pickup' | 'dropoff', e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const q = target === 'pickup' ? pickupAddress : dropoffAddress;
      const list = getMergedSuggestions(target, q);
      if (list.length > 0 && q.trim().length >= 2) {
        void handleSelectSuggestion(target, list[0]);
        return;
      }
      setFocusedField(null);
      if (q.trim().length >= 2) {
        void handleSelectSuggestion(target, {
          id: `manual:${q}`,
          title: q.trim(),
          subtitle: '',
          fullText: q.trim(),
          source: 'preset',
        });
      }
    },
    [dropoffAddress, getMergedSuggestions, handleSelectSuggestion, pickupAddress]
  );

  const activeDistanceKm = routeMetrics?.distanceKm ?? 0;
  const fare = routeMetrics
    ? calculateFareBreakdown(effectiveVehicleId, activeDistanceKm, vatPct, masterConfig.vehiclePricing)
    : null;
  const countryBankMatch = savedCards.find(
    (c) => (c.countryCode || 'ae').toLowerCase() === countryCode.toLowerCase() && c.network !== 'MOBILE_ACCOUNT'
  );
  const chosenCard = savedCards.find((c) => c.id === selectedCardId) || countryBankMatch || savedCards[0];
  const displayBankName =
    countryCode === 'ae' || (chosenCard?.countryCode || '').toLowerCase() === countryCode.toLowerCase()
      ? chosenCard?.bank || bankingConfig.defaultBank
      : bankingConfig.defaultBank;
  const customerList = users.filter((u) => u.role === 'customer');
  const isLockedByAdmin = activeCustomer.approvalStatus !== 'approved';

  const handleConfirmBooking = async () => {
    if (bookingSubmitRef.current || bookingBusy) return;
    if (isLockedByAdmin) {
      showToast(tr('pendingAdminApproval', language), 'Super Admin must approve your account before booking.', 'warning');
      return;
    }
    if (!pickupAddress.trim() || !dropoffAddress.trim()) {
      showToast('Address Required', 'Tap Pickup and Drop-off to drop exact Map Pins.', 'warning');
      return;
    }
    if (!routeMetrics || !fare) {
      showToast(
        'Live Route Required',
        'Please wait for route distance calculation to complete.',
        'warning'
      );
      return;
    }
    const maxDriveKm = getServiceRadiusKm('drive');
    if (routeMetrics.distanceKm > maxDriveKm) {
      showToast(
        'Outside Service KM Range',
        `SMART DRIVE distance is ${routeMetrics.distanceKm.toFixed(1)} km, which exceeds Admin's ${maxDriveKm} km limit.`,
        'warning'
      );
      return;
    }

    const activeMobileLabel = selectedMobileNumber.trim() || activeCustomer.phone || bankingConfig.defaultMobilePlaceholder;
    const payLabel =
      selectedPayMethod === 'cash'
        ? `Cash Payment — Pay ${formatAmount(fare.totalAmount)} Cash to Driver`
        : selectedPayMethod === 'mobile_account'
          ? `Mobile Account (${selectedMobileProvider} · ${activeMobileLabel})`
          : selectedPayMethod === 'card'
            ? `Card — ${displayBankName} (•••• ${chosenCard?.last4 || '4820'})`
            : selectedPayMethod === 'apple'
              ? 'Apple Pay Express'
              : selectedPayMethod === 'company_bank'
                ? 'Company Bank Account Transfer'
                : selectedPayMethod === 'company_mobile'
                  ? 'Company Mobile Payment'
                  : selectedPayMethod === 'company_global'
                    ? 'Global Bank Account (All 195 Countries)'
                    : `SMART DRIVE Wallet / ${bankingConfig.defaultBank}`;

    bookingSubmitRef.current = true;
    setBookingBusy(true);
    setBookingSuccessFlash(false);
    try {
      const created = await createOrder({
        vehicleType: effectiveVehicleId,
        pickup: pickupAddress.trim(),
        dropoff: dropoffAddress.trim(),
        pickupLat: routeMetrics.pickupCoords.lat,
        pickupLng: routeMetrics.pickupCoords.lng,
        dropoffLat: routeMetrics.dropoffCoords.lat,
        dropoffLng: routeMetrics.dropoffCoords.lng,
        distanceKm: routeMetrics.distanceKm,
        durationMins: routeMetrics.durationMins,
        encodedPolyline: routeMetrics.encodedPolyline,
        paymentMethod: selectedPayMethod,
        paymentLabel: payLabel,
      });
      if (created) {
        setBookingSuccessFlash(true);
        const maxKmLimit = created.matchedRadiusKm ?? created.searchRadiusKm ?? getServiceRadiusKm('drive');
        const distPart =
          typeof created.driverDistanceKm === 'number' ? ` (${created.driverDistanceKm} KM away)` : '';
        const dispatchMsg = `Driver ${created.driverName} matched within ${maxKmLimit} KM${distPart}`;
        showToast(
          `Booking Confirmed: ${fare.spec.shortName}`,
          selectedPayMethod === 'cash'
            ? `Pay ${formatAmount(fare.totalAmount)} Cash on Delivery · ${dispatchMsg}`
            : `${formatAmount(fare.totalAmount)} confirmed · ${dispatchMsg}`,
          'success'
        );
        window.setTimeout(() => navigate('map'), 250);
      }
    } finally {
      bookingSubmitRef.current = false;
      setBookingBusy(false);
    }
  };

  return (
    <div
      dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
      className="min-h-[100dvh] w-full overflow-x-clip bg-light-surface text-light-on-surface font-body antialiased flex flex-col justify-between pb-24"
    >
      <header className="sticky top-0 z-30 bg-navy text-white px-3 py-2.5 shadow-md">
        <div className="max-w-2xl lg:max-w-4xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to Menu"
                className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                <span>Back</span>
              </button>
            )}
            <MainMenuButton />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="font-headline font-black text-xs tracking-wider text-white">
              SMART DRIVE
            </span>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-white/15 border border-white/20 text-orange">
              {bankingConfig.flag} {countryCode.toUpperCase()}
            </span>
          </div>
        </div>
      </header>

      {/* MAIN HOME CONTENT: TOP VEHICLE VIDEO BANNER + BOOKING */}
      <main className="flex-1 px-4 pt-3.5 pb-4 space-y-3.5 max-w-2xl lg:max-w-4xl mx-auto w-full">
        {/* TOP VEHICLE VIDEO BANNER */}
        {driveBanner.enabled !== false && activeDriveSlide && (
          <section
            aria-label="Smart Drive Vehicle Video Banner"
            className="w-full h-40 sm:h-44 rounded-2xl overflow-hidden shadow-md border border-navy/15 bg-navy relative"
          >
            {activeDriveSlide.type === 'video' && !driveVideoErr ? (
              <video
                ref={driveBannerVideoRef}
                key={activeDriveSlide.src}
                src={activeDriveSlide.src}
                poster={activeDriveSlide.poster}
                autoPlay
                muted
                loop={driveBannerSlides.length <= 1}
                playsInline
                preload="metadata"
                onCanPlay={(e) => {
                  const vid = e.currentTarget;
                  vid.muted = true;
                  vid.defaultMuted = true;
                  void vid.play().catch(() => {});
                }}
                onEnded={() => {
                  if (driveBannerSlides.length > 1) {
                    setDriveBannerIdx((prev) => (prev + 1) % driveBannerSlides.length);
                  }
                }}
                onError={() => setDriveVideoErr(true)}
                className="w-full h-full object-cover block"
              />
            ) : (
              <ResilientImage
                src={activeDriveSlide.type === 'video' ? activeDriveSlide.poster : activeDriveSlide.src}
                alt={driveBanner.title || 'Smart Drive Fleet'}
                className="w-full h-full object-cover block"
                fallbackIcon="local_shipping"
                fallbackLabel="SMART DRIVE"
              />
            )}

            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy/90 via-navy/25 to-transparent flex flex-col justify-between p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded-md bg-orange text-white text-[10px] font-extrabold uppercase tracking-wider shadow-xs">
                  {driveBanner.badgeLabel?.trim() || 'SMART DRIVE'}
                </span>
              </div>
              <div className="pr-14 space-y-0.5">
                <h2 className="text-xs sm:text-sm font-extrabold text-white leading-tight truncate drop-shadow-xs">
                  {driveBanner.title?.trim() || 'SMART DRIVE — Rides, Pickups & Recovery'}
                </h2>
                <p className="text-[10px] sm:text-[11px] text-slate-200 truncate">
                  {driveBanner.subtitle?.trim() || 'Instant Bike, Car, 1-10 Ton Trucks & 24/7 Recovery'}
                </p>
              </div>
            </div>

            {driveBannerSlides.length > 1 && (
              <div className="absolute bottom-2.5 right-3 flex items-center gap-1 px-2 py-1 rounded-full bg-black/45 backdrop-blur-xs">
                {driveBannerSlides.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    aria-label={`Vehicle video slide ${idx + 1}`}
                    onClick={() => setDriveBannerIdx(idx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === safeDriveSlideIdx ? 'w-4 bg-orange' : 'w-1.5 bg-white/60'
                    }`}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {isLockedByAdmin ? (
          <section className="bg-white rounded-2xl p-5 border-2 border-amber-400 shadow-lg space-y-4 text-center">
            <div className="w-16 h-16 rounded-full mx-auto bg-amber-100 text-amber-600 flex items-center justify-center border-2 border-amber-300">
              <span className="material-symbols-outlined text-3xl">
                {activeCustomer.approvalStatus === 'rejected' ? 'gpp_bad' : 'pending_actions'}
              </span>
            </div>
            <div className="space-y-1">
              <span
                className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase font-mono ${
                  activeCustomer.approvalStatus === 'rejected'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {activeCustomer.approvalStatus === 'rejected'
                  ? 'Account Rejected by Admin'
                  : tr('pendingAdminApproval', language)}
              </span>
              <h2 className="font-headline font-bold text-navy text-base">
                {activeCustomer.approvalStatus === 'rejected'
                  ? 'Customer Account Rejected'
                  : 'Your Customer Account Is Under Admin Review'}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {activeCustomer.approvalStatus === 'rejected'
                  ? activeCustomer.rejectionReason
                    ? 'Super Admin sent the following rejection reason to your App & WhatsApp:'
                    : 'Super Admin rejected this registration. Contact support or open Admin Review Gateway.'
                  : 'Booking is locked until Super Admin approves your new Customer account & Face photo verification.'}
              </p>
              {activeCustomer.approvalStatus === 'rejected' && activeCustomer.rejectionReason && (
                <div className="p-3 rounded-xl bg-red-50 border-2 border-red-300 text-left text-xs text-red-950 space-y-1">
                  <strong className="text-[10px] font-headline uppercase text-red-700 flex items-center gap-1">
                    <span className="material-symbols-outlined text-sm">report</span>
                    <span>Admin Message (Rejection Reason):</span>
                  </strong>
                  <p className="font-semibold leading-snug">{activeCustomer.rejectionReason}</p>
                </div>
              )}
            </div>
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 text-left text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Customer Name:</span>
                <strong className="text-navy">{activeCustomer.name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Mobile:</span>
                <strong className="font-mono text-navy">{activeCustomer.phone}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status:</span>
                <strong
                  className={`uppercase ${
                    activeCustomer.approvalStatus === 'rejected' ? 'text-red-700' : 'text-amber-700'
                  }`}
                >
                  {activeCustomer.approvalStatus}
                </strong>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="py-2.5 rounded-xl bg-navy text-white font-headline text-xs font-bold cursor-pointer"
              >
                Admin Review Gateway
              </button>
              <button
                type="button"
                onClick={() => {
                  const approved = customerList.find((c) => c.approvalStatus === 'approved');
                  if (approved) {
                    setActiveCustomerId(approved.id);
                    showToast('Switched Customer', `Viewing approved customer ${approved.name}.`, 'info');
                  } else {
                    showToast('No Approved Customer', 'Please ask Admin to approve a customer profile.', 'warning');
                  }
                }}
                className="py-2.5 rounded-xl bg-orange text-white font-headline text-xs font-bold cursor-pointer"
              >
                Switch Approved Customer
              </button>
            </div>
          </section>
        ) : (
          <>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-2 text-xs text-emerald-900 font-semibold">
              <span className="material-symbols-outlined text-base text-emerald-600">public</span>
              <span>{getCustomerOrdersCountryBanner(activeCustomer.countryCode || countryCode)}</span>
            </div>

            {/* STEP 1: SEARCH BOXES ON TOP - JUST BELOW LOGO (PICKUP & DROP-OFF + LIVE GOOGLE KM & ETA) */}
            <section className="bg-white rounded-xl p-3.5 shadow-sm border border-light-outline space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                <span className="font-headline text-sm text-navy font-bold flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-navy text-white text-[11px] flex items-center justify-center font-bold">
                    1
                  </span>
                  {tr('bookRouteTitle', language)}
                </span>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  Live Traffic KM
                </span>
              </div>

              {/* PICKUP GREEN SEARCH BOX — BIG, CLEAR & EASY TO TAP */}
              <div className="relative">
                <div className="bg-emerald-50/85 border-2 border-emerald-500 rounded-xl p-2.5 focus-within:ring-2 focus-within:ring-emerald-400/50 focus-within:bg-emerald-50 transition-all space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="pickup-location-input"
                      className="font-label text-[11px] font-bold uppercase tracking-wide text-emerald-800 flex items-center gap-1.5 min-w-0 truncate"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                      <span className="truncate">{tr('pickupLabel', language)}</span>
                      {pickupPinCoords && <span className="text-[11px] leading-none shrink-0">📍</span>}
                    </label>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUseMyGps('pickup')}
                        className="py-1 px-2 rounded-md bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] leading-none font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span className="material-symbols-outlined text-xs leading-none text-emerald-600">
                          my_location
                        </span>
                        <span>My GPS</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMapModalSearch('');
                          setMapPickerTarget('pickup');
                        }}
                        className="py-1 px-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] leading-none font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span className="material-symbols-outlined text-xs leading-none">add_location_alt</span>
                        <span>Set Pickup Pin</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center bg-white border border-emerald-300 focus-within:border-emerald-600 rounded-lg px-3 py-2.5 gap-2 shadow-2xs">
                    <span className="material-symbols-outlined text-emerald-600 text-base shrink-0">
                      radio_button_checked
                    </span>
                    <input
                      id="pickup-location-input"
                      type="text"
                      value={pickupAddress}
                      onFocus={() => setFocusedField('pickup')}
                      onBlur={() =>
                        window.setTimeout(() => setFocusedField((f) => (f === 'pickup' ? null : f)), 220)
                      }
                      onChange={(e) => {
                        setPickupAddress(e.target.value);
                        setPickupPinCoords(null);
                        setFocusedField('pickup');
                      }}
                      onKeyDown={(e) => handleLocationKeyDown('pickup', e)}
                      placeholder="Type Pickup location..."
                      autoComplete="off"
                      className="bg-transparent w-full text-navy font-semibold text-sm placeholder:text-slate-400 placeholder:font-normal focus:outline-none leading-snug"
                    />
                    {pickupAddress && (
                      <button
                        type="button"
                        onClick={() => {
                          setPickupAddress('');
                          setPickupPinCoords(null);
                          setFocusedField('pickup');
                        }}
                        className="w-5 h-5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="Clear pickup location"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {focusedField === 'pickup' && (acLoading || getMergedSuggestions('pickup', pickupAddress).length > 0) && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white border-2 border-emerald-400 rounded-xl shadow-xl z-30 max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {acLoading && (
                      <div className="px-3 py-2 text-[11px] text-emerald-700 font-semibold flex items-center gap-1.5 bg-emerald-50/50">
                        <span className="material-symbols-outlined text-xs animate-spin">progress_activity</span>
                        <span>Searching places...</span>
                      </div>
                    )}
                    {getMergedSuggestions('pickup', pickupAddress).map((item) => (
                      <button
                        key={`p-${item.id}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          void handleSelectSuggestion('pickup', item);
                        }}
                        className="w-full px-3 py-2.5 text-left hover:bg-emerald-50 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <span className="material-symbols-outlined text-emerald-600 text-base mt-0.5 shrink-0">
                            {item.source === 'google_places' ? 'location_on' : 'pin_drop'}
                          </span>
                          <div className="min-w-0 flex-1">
                            <span className="font-bold text-navy block whitespace-normal break-words leading-snug">
                              {item.title}
                            </span>
                            {item.subtitle && (
                              <span className="text-[10px] text-slate-500 block whitespace-normal break-words leading-snug">
                                {item.subtitle}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                          Select
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* DROP-OFF ORANGE SEARCH BOX — BIG, CLEAR & EASY TO TAP */}
              <div className="relative">
                <div className="bg-orange/10 border-2 border-orange rounded-xl p-2.5 focus-within:ring-2 focus-within:ring-orange/40 focus-within:bg-orange/5 transition-all space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="dropoff-location-input"
                      className="font-label text-[11px] font-bold uppercase tracking-wide text-orange-dark flex items-center gap-1.5 min-w-0 truncate"
                    >
                      <span className="w-2 h-2 rounded-full bg-orange shrink-0" />
                      <span className="truncate">{tr('dropoffLabel', language)}</span>
                      {dropoffPinCoords && <span className="text-[11px] leading-none shrink-0">🏁</span>}
                    </label>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUseMyGps('dropoff')}
                        className="py-1 px-2 rounded-md bg-white hover:bg-orange/15 text-orange-dark border border-orange/50 text-[10px] leading-none font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span className="material-symbols-outlined text-xs leading-none text-orange">
                          my_location
                        </span>
                        <span>My GPS</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMapModalSearch('');
                          setMapPickerTarget('dropoff');
                        }}
                        className="py-1 px-2 rounded-md bg-orange hover:bg-orange-dark text-white text-[10px] leading-none font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span className="material-symbols-outlined text-xs leading-none">add_location_alt</span>
                        <span>Set Drop-off Pin</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center bg-white border border-orange/50 focus-within:border-orange rounded-lg px-3 py-2.5 gap-2 shadow-2xs">
                    <span className="material-symbols-outlined text-orange text-base shrink-0">location_on</span>
                    <input
                      id="dropoff-location-input"
                      type="text"
                      value={dropoffAddress}
                      onFocus={() => setFocusedField('dropoff')}
                      onBlur={() =>
                        window.setTimeout(() => setFocusedField((f) => (f === 'dropoff' ? null : f)), 220)
                      }
                      onChange={(e) => {
                        setDropoffAddress(e.target.value);
                        setDropoffPinCoords(null);
                        setFocusedField('dropoff');
                      }}
                      onKeyDown={(e) => handleLocationKeyDown('dropoff', e)}
                      placeholder="Type Drop-off location..."
                      autoComplete="off"
                      className="bg-transparent w-full text-navy font-semibold text-sm placeholder:text-slate-400 placeholder:font-normal focus:outline-none leading-snug"
                    />
                    {dropoffAddress && (
                      <button
                        type="button"
                        onClick={() => {
                          setDropoffAddress('');
                          setDropoffPinCoords(null);
                          setFocusedField('dropoff');
                        }}
                        className="w-5 h-5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="Clear drop-off location"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {focusedField === 'dropoff' && (acLoading || getMergedSuggestions('dropoff', dropoffAddress).length > 0) && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white border-2 border-orange rounded-xl shadow-xl z-30 max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {acLoading && (
                      <div className="px-3 py-2 text-[11px] text-orange-dark font-semibold flex items-center gap-1.5 bg-orange/5">
                        <span className="material-symbols-outlined text-xs animate-spin">progress_activity</span>
                        <span>Searching places...</span>
                      </div>
                    )}
                    {getMergedSuggestions('dropoff', dropoffAddress).map((item) => (
                      <button
                        key={`d-${item.id}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          void handleSelectSuggestion('dropoff', item);
                        }}
                        className="w-full px-3 py-2.5 text-left hover:bg-orange/10 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <span className="material-symbols-outlined text-orange text-base mt-0.5 shrink-0">
                            {item.source === 'google_places' ? 'location_on' : 'pin_drop'}
                          </span>
                          <div className="min-w-0 flex-1">
                            <span className="font-bold text-navy block whitespace-normal break-words leading-snug">
                              {item.title}
                            </span>
                            {item.subtitle && (
                              <span className="text-[10px] text-slate-500 block whitespace-normal break-words leading-snug">
                                {item.subtitle}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-orange/15 text-orange-dark shrink-0">
                          Select
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Single-Line Distance & ETA */}
              {calcLoading ? (
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-navy flex items-center justify-center gap-1.5 font-semibold">
                  <span className="material-symbols-outlined text-sm text-orange animate-spin">progress_activity</span>
                  <span>Calculating Distance &amp; ETA...</span>
                </div>
              ) : routeError ? (
                <div className="bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 text-xs text-red-800 flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{routeError}</span>
                  <button
                    type="button"
                    onClick={() => setRouteRefreshTick((n) => n + 1)}
                    className="px-2 py-0.5 rounded bg-navy text-white text-[10px] font-bold shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : routeMetrics ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs text-emerald-950 flex items-center justify-center gap-2 font-bold whitespace-nowrap">
                  <span>
                    {tr('distance', language)}: <span className="text-navy font-mono">{routeMetrics.distanceKm} KM</span>
                  </span>
                  <span className="text-emerald-400">|</span>
                  <span>
                    ETA: <span className="text-navy font-mono">{formatDuration(routeMetrics.durationMins)}</span>
                  </span>
                </div>
              ) : null}

              {(gpsWarningMsg || gpsStatus === 'denied' || gpsStatus === 'unavailable') ? (
                <div className="bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-2 text-[11px] text-amber-950 flex items-center justify-between gap-2 font-bold">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="material-symbols-outlined text-sm text-amber-600 shrink-0">location_off</span>
                    <span className="truncate">{gpsWarningMsg || 'Please Turn ON GPS For Live Location'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleUseMyGps('pickup')}
                    className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                  >
                    Turn ON GPS
                  </button>
                </div>
              ) : liveGpsCoords ? (
                <div className="bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5 text-[11px] text-blue-900 flex items-center justify-between gap-2 font-semibold">
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full bg-blue-600 animate-ping shrink-0" />
                    <span className="truncate">
                      Live GPS Active ({liveGpsCoords.lat.toFixed(4)}, {liveGpsCoords.lng.toFixed(4)})
                    </span>
                  </span>
                  <span className="text-[10px] font-bold text-blue-700 shrink-0">Blue Dot Live</span>
                </div>
              ) : null}
            </section>

            {/* STEP 2: CHOOSE VEHICLE BELOW SEARCH BOXES */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-title-md text-navy font-bold flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-navy text-white text-xs flex items-center justify-center font-bold">
                    2
                  </span>
                  {tr('chooseVehicle', language)}
                </h3>
                <span className="text-[11px] text-slate-500 font-semibold">
                  {routeMetrics ? `Real Google KM (${routeMetrics.distanceKm} KM)` : 'Real Google KM Rates'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                {visibleVehicles.map((item) => {
                  const vFare = calculateFareBreakdown(
                    item.id,
                    routeMetrics ? routeMetrics.distanceKm : 1,
                    vatPct,
                    masterConfig.vehiclePricing
                  );
                  const isSelected = effectiveVehicleId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedVehicleId(item.id)}
                      className={`border-2 rounded-2xl text-left transition-all flex flex-col justify-between group shadow-md overflow-hidden cursor-pointer ${
                        isSelected
                          ? 'border-orange bg-orange/5 ring-2 ring-orange/40'
                          : 'border-slate-200 hover:border-orange bg-white'
                      }`}
                    >
                      <div className="relative w-full aspect-video bg-white flex items-center justify-center overflow-hidden border-b border-slate-100">
                        <SmartImage
                          src={item.photo}
                          fallbackSrc={VEHICLE_SPECS[item.id]?.defaultPhoto || IMAGES.pickup1Ton}
                          alt={vFare.spec.shortName}
                          className="w-full h-full object-cover object-center"
                          fallbackText={vFare.spec.shortName}
                        />
                      </div>
                      <div className="p-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="font-headline text-sm text-navy font-extrabold leading-tight truncate">
                            {vFare.spec.shortName}
                          </div>
                          <span className="bg-navy/10 text-navy text-[9px] font-bold px-1.5 py-0.5 rounded font-mono shrink-0">
                            ETA {vFare.spec.eta}
                          </span>
                        </div>
                        <div className="font-headline text-lg text-orange font-black font-mono leading-tight">
                          {routeMetrics ? formatAmount(vFare.totalAmount, 2) : calcLoading ? '...' : '--'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {browserNotifPermission === 'default' && (
              <section className="rounded-xl px-3 py-2 border border-amber-300 bg-amber-50 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <strong className="font-headline font-bold text-navy block text-[11px]">
                    Enable Booking Bell &amp; Push Alerts
                  </strong>
                  <span className="text-[10px] text-amber-900 block truncate">
                    Get booking, driver arrived &amp; message alerts with iPhone bell sound.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playIphoneBellSound({ bypassDebounce: true });
                    void requestBrowserNotifications();
                    showToast('Bell Alerts Active ✓', 'Booking & driver notifications will ring with iPhone bell sound.', 'success');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-orange text-white font-headline font-bold text-[10px] shrink-0 cursor-pointer"
                >
                  ENABLE 🔔
                </button>
              </section>
            )}
            {appNotifications
              .filter((n) => n.userId === activeCustomer.id && !n.readAt)
              .slice(0, 1)
              .map((notif) => (
                <section
                  key={notif.id}
                  className={`rounded-xl p-3 border-2 shadow-sm flex items-start justify-between gap-2 text-xs ${
                    notif.kind === 'rejection'
                      ? 'bg-red-50 border-red-300 text-red-950'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  }`}
                >
                  <div className="space-y-0.5">
                    <strong className="font-headline font-bold block">{notif.title}</strong>
                    <p className="text-[11px] leading-snug">{notif.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => markNotificationRead(notif.id)}
                    className="text-[10px] font-bold px-2 py-1 rounded bg-white border border-slate-200 shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </section>
              ))}

            {/* STEP 3: LIVE VEHICLE PRICE BOX + PAYMENT METHOD (CASH DEFAULT) + BOOK NOW */}
            <section className="bg-navy text-white rounded-xl p-4 shadow-lg space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-orange font-bold tracking-wider uppercase flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-orange text-white text-[9px] flex items-center justify-center font-bold">
                    3
                  </span>
                  {tr('bookingPayment', language)}
                </span>
                <span className="inline-block bg-emerald-500/20 text-emerald-400 font-label text-label-sm px-2 py-0.5 rounded border border-emerald-500/40">
                  Real Google KM Fare
                </span>
              </div>

              {/* LIVE VEHICLE PRICE SUMMARY BOX IMMEDIATELY ABOVE PAYMENT & BOOKING */}
              <div className="bg-white text-navy rounded-xl p-3 border-2 border-orange shadow-md space-y-1.5 text-xs">
                {fare && routeMetrics ? (
                  <>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <strong className="font-headline text-sm text-navy">
                        {fare.spec.shortName} — {routeMetrics.distanceKm} KM
                      </strong>
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded">
                        Traffic ETA {formatDuration(routeMetrics.durationMins)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      {pickupAddress.split(',')[0]} ➜ {dropoffAddress.split(',')[0]} • Powered by Google Maps
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px] bg-slate-50 p-2 rounded-lg border border-slate-200">
                      <div>
                        <span className="text-slate-400 block">Base Fare</span>
                        <strong className="font-mono text-navy">{formatAmount(fare.baseFare)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">
                          {routeMetrics.distanceKm} KM × {formatAmount(fare.spec.perKmAed)}
                        </span>
                        <strong className="font-mono text-navy">{formatAmount(fare.distanceCharge)}</strong>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-bold text-slate-600">Total Price:</span>
                      <span className="font-headline font-extrabold text-lg text-orange font-mono">
                        {formatAmount(fare.totalAmount)}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="py-3 text-center text-slate-500 font-semibold">
                    {calcLoading
                      ? 'Calculating fare on Real Google Maps road distance...'
                      : 'Enter valid Pickup and Drop-off locations to calculate fare.'}
                  </div>
                )}
              </div>

              {/* PAYMENT OPTIONS: CASH, COUNTRY BANK/CARD, MOBILE ACCOUNT (UPI/PAYTM/JAZZCASH), APPLE PAY, WALLET */}
              <div className="bg-white/10 p-3 rounded-xl border border-white/15 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-headline font-bold text-orange uppercase tracking-wider">
                    {tr('paymentMethod', language)} ({bankingConfig.flag} {bankingConfig.countryName})
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('wallet')}
                    className="text-[10px] text-emerald-300 underline cursor-pointer font-bold"
                  >
                    Manage Banks
                  </button>
                </div>

                <div className="space-y-1.5 text-xs">
                  {[
                    {
                      id: 'cash' as const,
                      title: tr('cashPayment', language),
                      icon: 'local_atm',
                      badge: 'Default',
                    },
                    {
                      id: 'mobile_account' as const,
                      title: `Mobile Account (${bankingConfig.mobileAccounts.map((m) => m.name).join(' / ')})`,
                      icon: 'smartphone',
                      badge: 'Instant',
                    },
                    {
                      id: 'card' as const,
                      title: `${tr('cardPayment', language)} (${displayBankName} •••• ${chosenCard?.last4 || '4820'})`,
                      icon: 'credit_card',
                    },
                    { id: 'apple' as const, title: tr('applePay', language), icon: 'phone_iphone' },
                    {
                      id: 'wallet' as const,
                      title: balanceVisibility.showCustomerBalance
                        ? `Wallet / ${bankingConfig.defaultBank} (Your Balance: ${formatAmount(getCombinedCustomerBalance(activeCustomer.walletBalance, activeCustomer.bonusBalance), 0)})`
                        : `Wallet / ${bankingConfig.defaultBank}`,
                      icon: 'account_balance_wallet',
                    },
                    {
                      id: 'company_bank' as const,
                      title: 'Company Bank Account (Direct Transfer / IBAN)',
                      icon: 'account_balance',
                      badge: 'Company',
                    },
                    {
                      id: 'company_mobile' as const,
                      title: 'Company Mobile Payment (Wallet / Mobile No.)',
                      icon: 'mobile_friendly',
                      badge: 'Company',
                    },
                    ...(globalBankEnabled
                      ? [
                          {
                            id: 'company_global' as const,
                            title: 'Global Bank Account (All 195 Countries · Multi-Currency)',
                            icon: 'public',
                            badge: 'Global',
                          },
                        ]
                      : []),
                  ].map((opt) => {
                    const active = selectedPayMethod === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition-all ${
                          active ? 'border-orange bg-white/15' : 'border-white/15 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="radio"
                            name="booking-payment-method"
                            checked={active}
                            onChange={() => setSelectedPayMethod(opt.id)}
                            className="accent-orange"
                          />
                          <span className="material-symbols-outlined text-sm text-orange shrink-0">{opt.icon}</span>
                          <span className="font-semibold text-white text-[11px] truncate">{opt.title}</span>
                        </div>
                        {opt.badge && (
                          <span className="text-[9px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded font-bold shrink-0">
                            {opt.badge}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>

                {selectedPayMethod === 'mobile_account' && (
                  <div className="pt-1 space-y-1.5 bg-navy-dark/80 p-2.5 rounded-lg border border-emerald-400/30 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {bankingConfig.mobileAccounts.map((m) => (
                        <button
                          key={m.name}
                          type="button"
                          onClick={() => setSelectedMobileProvider(m.name)}
                          className={`px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                            selectedMobileProvider === m.name
                              ? 'bg-emerald-500 text-white'
                              : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          📱 {m.name}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={selectedMobileNumber}
                      onChange={(e) => setSelectedMobileNumber(e.target.value)}
                      placeholder={
                        bankingConfig.mobileAccounts.find((m) => m.name === selectedMobileProvider)?.placeholder ||
                        bankingConfig.defaultMobilePlaceholder
                      }
                      className="w-full bg-white text-navy rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold outline-none"
                    />
                  </div>
                )}

                {selectedPayMethod === 'card' && savedCards.length > 0 && (
                  <div className="pt-1">
                    <select
                      value={selectedCardId}
                      onChange={(e) => setSelectedCardId(e.target.value)}
                      className="w-full bg-navy-dark border border-white/20 rounded-lg px-2.5 py-1.5 text-xs text-white font-semibold outline-none"
                    >
                      {savedCards.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.bank} •••• {c.last4} ({c.exp})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={bookingBusy || bookingSuccessFlash || calcLoading || !fare || !routeMetrics}
                aria-busy={bookingBusy}
                onClick={handleConfirmBooking}
                className={`w-full ${
                  bookingSuccessFlash ? 'sc-btn-success-flash' : 'bg-orange hover:bg-orange-dark'
                } text-white font-headline text-title-md py-3.5 rounded-lg shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55`}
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
                    <span className="material-symbols-outlined">electric_bolt</span>
                    <span>
                      {fare
                        ? `${tr('bookNow', language)} (${formatAmount(fare.totalAmount)})`
                        : tr('bookNow', language)}
                    </span>
                  </>
                )}
              </button>
            </section>
          </>
        )}

        <CompanyContactCard />
      </main>

      {/* INTERACTIVE CLICK-TO-PIN MAP MODAL (ZERO TYPING NEEDED FOR PICKUP & DROP-OFF) */}
      {mapPickerTarget && (
        <div className="fixed inset-0 z-50 bg-navy/80 backdrop-blur-sm p-3 flex items-center justify-center">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border-2 border-orange flex flex-col max-h-[92vh]">
            <div className="bg-navy text-white px-4 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-headline font-bold text-sm flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-orange text-base">
                    {mapPickerTarget === 'pickup' ? 'add_location_alt' : 'flag'}
                  </span>
                  <span>
                    {mapPickerTarget === 'pickup' ? 'Drop Pickup Pin on Map 📍' : 'Drop Drop-off Pin on Map 🏁'}
                  </span>
                </h3>
                <span className="text-[10px] text-emerald-300 font-semibold block">
                  Tap anywhere on map — location auto-fills above!
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMapPickerTarget(null)}
                className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3 space-y-2.5 overflow-y-auto">
              {/* Target Switcher + My GPS */}
              <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setMapPickerTarget('pickup')}
                  className={`py-2 px-2 rounded-lg border cursor-pointer ${
                    mapPickerTarget === 'pickup'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-navy border-slate-200'
                  }`}
                >
                  📍 Pickup Pin
                </button>
                <button
                  type="button"
                  onClick={() => setMapPickerTarget('dropoff')}
                  className={`py-2 px-2 rounded-lg border cursor-pointer ${
                    mapPickerTarget === 'dropoff'
                      ? 'bg-orange text-white border-orange'
                      : 'bg-slate-50 text-navy border-slate-200'
                  }`}
                >
                  🏁 Drop-off Pin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
                      requestLiveGps(false);
                      navigator.geolocation.getCurrentPosition(
                        (pos) => {
                          setGpsWarningMsg(null);
                          void handleMapPinSelect(mapPickerTarget, {
                            lat: Number(pos.coords.latitude.toFixed(5)),
                            lng: Number(pos.coords.longitude.toFixed(5)),
                          });
                        },
                        () => {
                          setGpsWarningMsg('Please Turn ON GPS For Live Location');
                          showToast('Please Turn ON GPS For Live Location', 'Turn ON device GPS or tap directly on map.', 'warning');
                        },
                        { enableHighAccuracy: true, timeout: 6000, maximumAge: 5000 }
                      );
                    } else {
                      setGpsWarningMsg('Please Turn ON GPS For Live Location');
                      showToast('Please Turn ON GPS For Live Location', 'Turn ON device GPS to center on your live location.', 'warning');
                    }
                  }}
                  className="py-2 px-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer flex items-center justify-center gap-0.5"
                >
                  <span className="material-symbols-outlined text-xs">my_location</span>
                  <span>My GPS</span>
                </button>
              </div>

              {/* Optional quick landmark chips + optional search */}
              <input
                type="text"
                value={mapModalSearch}
                onChange={(e) => setMapModalSearch(e.target.value)}
                placeholder="Search area e.g. Rashidiya 1, Ras Al Khor 2, Al Quoz..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-navy outline-none focus:border-navy"
              />
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {getLocationSuggestions(mapModalSearch).map((place) => (
                  <button
                    key={`modal-${place.name}`}
                    type="button"
                    onClick={() => {
                      const coords = { lat: place.lat, lng: place.lng };
                      if (mapPickerTarget === 'pickup') {
                        setPickupAddress(place.name);
                        setPickupPinCoords(coords);
                      } else {
                        setDropoffAddress(place.name);
                        setDropoffPinCoords(coords);
                      }
                      showToast(
                        mapPickerTarget === 'pickup' ? 'Pickup Pin Set 📍' : 'Drop-off Pin Set 🏁',
                        `${place.name} selected automatically.`,
                        'success'
                      );
                    }}
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-orange/10 border border-slate-200 text-navy text-[10px] font-bold whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {mapPickerTarget === 'pickup' ? '📍' : '🏁'} {place.name.split(',').slice(0, 2).join(', ')}
                  </button>
                ))}
              </div>

              {/* Interactive Real GPS Google Map */}
              <LiveRouteMap
                apiKey={mapsApiKey}
                quotaExceeded={quotaExceeded}
                pickupLabel={pickupAddress || 'Pickup'}
                dropoffLabel={dropoffAddress || 'Drop-off'}
                pickupCoords={
                  pickupPinCoords || routeMetrics?.pickupCoords || resolvePlaceCoords(pickupAddress || 'Dubai')
                }
                dropoffCoords={
                  dropoffPinCoords || routeMetrics?.dropoffCoords || resolvePlaceCoords(dropoffAddress || 'Abu Dhabi')
                }
                routePath={routeMetrics?.routePath}
                encodedPolyline={routeMetrics?.encodedPolyline}
                driverProgress={0}
                showDriverMarker={false}
                liveGpsCoords={liveGpsCoords}
                onRequestLiveGps={requestLiveGps}
                language={language}
                region={countryCode}
                heightClass="h-64"
                pinSelectMode={mapPickerTarget}
                onMapPinSelect={(target, coords) => {
                  void handleMapPinSelect(target, coords);
                }}
              />

              {/* Auto-filled Pin Readout + Confirm */}
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">
                  {mapPickerTarget === 'pickup' ? 'Selected Pickup Location:' : 'Selected Drop-off Location:'}
                </span>
                <strong className="text-navy block truncate">
                  {mapPickerTarget === 'pickup' ? pickupAddress : dropoffAddress}
                </strong>
                {routeMetrics && (
                  <span className="text-[11px] font-bold text-emerald-700 block">
                    Route: {routeMetrics.distanceKm} KM · {formatDuration(routeMetrics.durationMins)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMapPickerTarget(mapPickerTarget === 'pickup' ? 'dropoff' : 'pickup')}
                  className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-navy font-headline font-bold text-xs cursor-pointer"
                >
                  {mapPickerTarget === 'pickup' ? 'Next: Drop-off Pin 🏁' : 'Change Pickup Pin 📍'}
                </button>
                <button
                  type="button"
                  onClick={() => setMapPickerTarget(null)}
                  className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-bold text-xs shadow cursor-pointer"
                >
                  ✓ Confirm Pin
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <BottomNav active="customer-home" />
    </div>
  );
};
