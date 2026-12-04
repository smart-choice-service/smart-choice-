import { useCallback, useEffect, useRef, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations } from '../utils/appTranslations';
import { CountryItem } from '../data/countriesData';
import { ServiceItem } from '../data/servicesData';
import {
  AuthSession,
  getCustomerAccounts,
  updateCustomerAccountFromAdmin,
} from '../utils/authStorage';
import {
  getApprovedProvidersForService,
  isGlobalBankAccount,
  isGlobalMobileAccount,
  useAdminReferralAmounts,
  useCompanyBankAccounts,
  useGlobalAccountVisibility,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import { getCountryBankingConfig } from '../utils/i18nAndCurrency';
import { getNewBusinessPromoStatus, sortWithSevenDayTop } from '../utils/newBusinessPromo';
import { usePartnerPortal } from '../utils/partnerPortalStore';
import { openDeviceAppMicrophoneSettings } from '../utils/microphonePermission';
import {
  resolveAssignedPartner,
  syncCustomerAccountToServer,
} from '../utils/realtimeOrderSync';
import { useTaxiReferralUser } from '../utils/taxiAdminStore';
import {
  advanceFinanceOrderFlow,
  cancelFinanceOrder,
  checkCountryPartnerAvailability,
  type CollectedPaymentType,
  completeFinanceOrderWithPayment,
  getCountryPaymentLabels,
  getCustomerBookingStatusInfo,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  openCustomerRatingModal,
  PaymentMethodOption,
  recordServiceOrderToFinanceLedger,
  setOrderLiveTrackingStage,
  UNIFIED_LIVE_TRACKING_STEPS,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import { getCustomerOrdersCountryBanner } from '../utils/countryMatching';
import { calculateDeliveryCharge, useDeliveryBoyStore } from '../utils/deliveryBoyStore';
import { getServiceRadiusKm } from '../utils/zoneControlStore';
import { processSuperAppCustomerPayment } from '../utils/customerWalletLedger';
import {
  BookingDecisionBadge,
  type BookingStatusFilter,
  BookingStatusFilterBar,
} from './CustomerBookingsStatusSection';
import { CustomerAssignedRiderCard } from './CustomerAssignedRiderCard';
import { LiveOrderTrackingBar } from './LiveOrderTrackingBar';
import { OrderGroupChatView } from './OrderGroupChatView';
import { PartnerAccountShell } from './PartnerAccountShell';
import {
  PartnerPaymentCollectionModal,
  type PaymentCollectionModalOrder,
} from './PartnerPaymentCollectionModal';
import { ServiceWalletProfileModal } from './ServiceWalletProfileModal';
import {
  LocationPinCard,
  MultiPinServiceMapCard,
  resolveEntityCoords,
  type ServiceMapPinItem,
  useGoogleMapsClientConfig,
} from './GoogleMapsWidgets';
import type { ServiceBillData } from '../utils/pdfGenerator';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';

interface EatsScreenProps {
  service: ServiceItem;
  session: AuthSession;
  onBack: () => void;
  onCountryChange: (country: CountryItem) => void;
  onOrderConfirmed: (message: string) => void;
}

export function EatsScreen({
  service,
  session,
  onBack,
  onOrderConfirmed,
}: EatsScreenProps) {
  const {
    selectedCountry,
    formatPrice,
  } = useGlobalCurrency();
  const { t: at } = useAppTranslations();

  const finance = useServiceFinance();
  const { panel } = useSuperAdminPanel();
  const portal = usePartnerPortal();
  const mapsConfig = useGoogleMapsClientConfig();
  const [showTopEatsMap, setShowTopEatsMap] = useState(false);
  const [expandedEatsOrderMapId, setExpandedEatsOrderMapId] = useState<string | null>(null);
  const { globalBankEnabled } = useGlobalAccountVisibility();
  const companyBankList = useCompanyBankAccounts(selectedCountry.code);
  const { customerAmount, customerWelcomeAmount } = useAdminReferralAmounts();
  const { profile: referralProfile } = useTaxiReferralUser({
    userId: session.customer?.id,
    userName: session.customer?.name || 'Customer',
    userPhone: session.customer?.mobile || '',
  });
  const eatsRule = finance.rules.eats;
  const countryPay = getCountryPaymentLabels(selectedCountry.code);
  const countryRestaurants = getApprovedProvidersForService(
    panel.providers,
    'eats',
    selectedCountry.code
  );
  const partnerEatsItems = sortWithSevenDayTop(
    (portal.catalogByService.eats || []).filter(
      (item) =>
        item.available !== false &&
        (!item.countryCode ||
          item.countryCode.trim().toUpperCase() === selectedCountry.code.trim().toUpperCase())
    ),
    (item) => item
  );
  const partnerSession =
    session.activeRole === 'partner' ? session.partnersByService[service.id] : undefined;

  const eatsOrders = finance.orders.filter(
    (o) =>
      o.serviceId === 'eats' &&
      (Boolean(partnerSession) ||
        !o.countryCode ||
        o.countryCode.toUpperCase() === selectedCountry.code.toUpperCase())
  );

  const [isFrameLoaded, setIsFrameLoaded] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isGroupChatOpen, setIsGroupChatOpen] = useState(false);
  const [eatsChatOrderId, setEatsChatOrderId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<BookingStatusFilter>('all');
  const [paymentModalOrder, setPaymentModalOrder] = useState<PaymentCollectionModalOrder | null>(null);
  const [eatsOrderBusy, setEatsOrderBusy] = useState(false);
  const [eatsOrderSuccess, setEatsOrderSuccess] = useState(false);
  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number>(4);
  const deliveryBoyState = useDeliveryBoyStore();
  void deliveryBoyState.settings;
  const eatsDeliveryFee =
    fulfillmentType === 'delivery' ? calculateDeliveryCharge(deliveryDistanceKm) : 0;
  const eatsOrderLockRef = useRef(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const eatsBackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eatsUiRef = useRef({
    paymentModalOpen: false,
    isProfileModalOpen: false,
    isGroupChatOpen: false,
    isDrawerOpen: false,
    showTopEatsMap: false,
    expandedEatsOrderMapId: null as string | null,
    isFrameLoaded: false,
  });
  eatsUiRef.current = {
    paymentModalOpen: Boolean(paymentModalOrder),
    isProfileModalOpen,
    isGroupChatOpen,
    isDrawerOpen,
    showTopEatsMap,
    expandedEatsOrderMapId,
    isFrameLoaded,
  };

  const handleEatsBack = useCallback(() => {
    const ui = eatsUiRef.current;
    if (ui.paymentModalOpen) {
      setPaymentModalOrder(null);
      return;
    }
    if (ui.isProfileModalOpen) {
      setIsProfileModalOpen(false);
      return;
    }
    if (ui.isGroupChatOpen) {
      setIsGroupChatOpen(false);
      return;
    }
    if (ui.isDrawerOpen) {
      setIsDrawerOpen(false);
      return;
    }
    if (ui.showTopEatsMap) {
      setShowTopEatsMap(false);
      return;
    }
    if (ui.expandedEatsOrderMapId) {
      setExpandedEatsOrderMapId(null);
      return;
    }
    if (ui.isFrameLoaded && iframeRef.current?.contentWindow) {
      if (eatsBackTimerRef.current) clearTimeout(eatsBackTimerRef.current);
      eatsBackTimerRef.current = setTimeout(() => {
        eatsBackTimerRef.current = null;
        onBackRef.current();
      }, 220);
      try {
        iframeRef.current.contentWindow.postMessage({ type: 'SC_EATS_BACK_REQUEST' }, '*');
        return;
      } catch {
        if (eatsBackTimerRef.current) {
          clearTimeout(eatsBackTimerRef.current);
          eatsBackTimerRef.current = null;
        }
      }
    }
    onBackRef.current();
  }, []);

  const handleEatsTopBackButton = useCallback(() => {
    const ui = eatsUiRef.current;
    if (ui.paymentModalOpen) {
      setPaymentModalOrder(null);
      return;
    }
    if (ui.isProfileModalOpen) {
      setIsProfileModalOpen(false);
      return;
    }
    if (ui.isGroupChatOpen) {
      setIsGroupChatOpen(false);
      return;
    }
    if (ui.isDrawerOpen) {
      setIsDrawerOpen(false);
      return;
    }
    if (ui.showTopEatsMap) {
      setShowTopEatsMap(false);
      return;
    }
    if (ui.expandedEatsOrderMapId) {
      setExpandedEatsOrderMapId(null);
      return;
    }
    if (eatsBackTimerRef.current) {
      clearTimeout(eatsBackTimerRef.current);
      eatsBackTimerRef.current = null;
    }
    onBackRef.current();
  }, []);

  useEffect(() => {
    const onHwBack = (e: Event) => {
      if (session.activeRole === 'partner' && session.partnersByService.eats) {
        return;
      }
      e.preventDefault();
      handleEatsBack();
    };
    window.addEventListener('sc-hardware-back', onHwBack);
    return () => {
      window.removeEventListener('sc-hardware-back', onHwBack);
      if (eatsBackTimerRef.current) {
        clearTimeout(eatsBackTimerRef.current);
        eatsBackTimerRef.current = null;
      }
    };
  }, [handleEatsBack, session.activeRole, session.partnersByService.eats]);

  const postCustomerSessionToFrame = useCallback(() => {
    try {
      const matchedCust = session.customer
        ? getCustomerAccounts().find(
            (c) =>
              c.id === session.customer?.id ||
              (session.customer?.mobile && c.mobile === session.customer.mobile)
          )
        : undefined;
      const lookupCode = (selectedCountry.code || 'AE').trim().toUpperCase();
      const bankingCfg = getCountryBankingConfig(lookupCode);
      const rawCountryBanks = companyBankList.filter((a) => !isGlobalBankAccount(a));
      const primaryBank = rawCountryBanks[0] ?? null;
      const extraAccounts = [
        ...rawCountryBanks.slice(1),
        ...companyBankList.filter((a) => isGlobalBankAccount(a)),
      ].map((a) => {
        const isGlbMob = isGlobalMobileAccount(a);
        const isGlb = isGlobalBankAccount(a);
        return {
          id: a.id,
          isMobile: isGlbMob,
          title: isGlbMob
            ? `Global Mobile (${a.mobileName || a.mobilePayProvider || a.bankName})`
            : isGlb
              ? `Global Bank (${a.bankName})`
              : `${a.countryFlag} ${a.bankName}`,
          accountTitle: a.accountTitle,
          accountNumber: isGlbMob
            ? a.paymentNumber || a.mobilePayNumber || a.contactNumber || a.accountNumber
            : a.iban || a.accountNumber,
          swiftCode: a.swiftCode || '',
          branch: a.branch || (isGlb ? 'All 195 Countries' : `${bankingCfg.countryName} Main Branch`),
          currencyCode: a.currencyCode || (isGlb ? 'MULTI' : bankingCfg.currencyCode),
        };
      });

      iframeRef.current?.contentWindow?.postMessage(
        {
          type: 'SC_SYNC_CUSTOMER_SESSION',
          customer: session.customer
            ? {
                id: session.customer.id,
                name: session.customer.name,
                phone: session.customer.mobile,
                email: session.customer.email || matchedCust?.email || '',
                photo: session.customer.photoUrl || matchedCust?.photoUrl || '',
              }
            : null,
          referral: {
            code: referralProfile.referralCode,
            availableBonusLabel: formatPrice(referralProfile.availableBonusAed),
            rewardPerInviteLabel: formatPrice(customerAmount),
            welcomeBonusLabel: formatPrice(customerWelcomeAmount),
            totalEarnedLabel: formatPrice(referralProfile.totalEarnedAed),
            invitedCount: referralProfile.invitedCount,
          },
          companyBank: {
            countryFlag: primaryBank?.countryFlag || bankingCfg.flag,
            countryName: primaryBank?.countryName || bankingCfg.countryName,
            currencyCode: primaryBank?.currencyCode || bankingCfg.currencyCode,
            companyName: primaryBank?.companyName || '',
            bankName: primaryBank?.bankName || '',
            accountTitle: primaryBank?.accountTitle || '',
            accountNumber: primaryBank ? primaryBank.iban || primaryBank.accountNumber : '',
            branch: primaryBank?.branch || '',
            swiftCode: primaryBank?.swiftCode || '',
            mobilePayProvider: primaryBank?.mobilePayProvider || '',
            mobilePayNumber: primaryBank?.mobilePayNumber || '',
            globalAccounts: extraAccounts,
          },
        },
        '*'
      );
    } catch {
      // ignore cross-frame post error
    }
  }, [
    session.customer,
    selectedCountry.code,
    companyBankList,
    referralProfile.referralCode,
    referralProfile.availableBonusAed,
    referralProfile.totalEarnedAed,
    referralProfile.invitedCount,
    customerAmount,
    customerWelcomeAmount,
    formatPrice,
  ]);

  useEffect(() => {
    postCustomerSessionToFrame();
  }, [postCustomerSessionToFrame, isFrameLoaded]);

  const [customerName, setCustomerName] = useState(
    session.customer?.name || 'Customer'
  );
  const [restaurantName, setRestaurantName] = useState(
    () => countryRestaurants[0]?.name || `${selectedCountry.name} Kitchen`
  );
  const [orderSummary, setOrderSummary] = useState('1x Family Platter, 2x Garlic Sauce, 2x Drinks');
  const [orderAmount, setOrderAmount] = useState('120');
  const [deliveryVehicleType, setDeliveryVehicleType] = useState<'bike' | 'car' | ''>('bike');
  const [eatsCustomerCoords, setEatsCustomerCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodOption>(
    eatsRule.allowedMethods[0] || 'Card'
  );

  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          setEatsCustomerCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
        { timeout: 4000, maximumAge: 60000 }
      );
    }
  }, []);

  useEffect(() => {
    if (countryRestaurants[0]?.name) {
      setRestaurantName(countryRestaurants[0].name);
    } else {
      setRestaurantName(`${selectedCountry.name} Kitchen`);
    }
  }, [selectedCountry.code, countryRestaurants[0]?.id, countryRestaurants[0]?.name]);

  useEffect(() => {
    const fallback = setTimeout(() => setIsFrameLoaded(true), 2500);
    return () => clearTimeout(fallback);
  }, []);

  useEffect(() => {
    const seenBridgeIds = new Set<string>();
    const onMsg = (ev: MessageEvent) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'SC_EATS_BACK_HANDLED') {
        if (eatsBackTimerRef.current) {
          clearTimeout(eatsBackTimerRef.current);
          eatsBackTimerRef.current = null;
        }
        return;
      }
      if (ev.data.type === 'SC_EATS_EXIT_TO_MAIN') {
        if (eatsBackTimerRef.current) {
          clearTimeout(eatsBackTimerRef.current);
          eatsBackTimerRef.current = null;
        }
        onBackRef.current();
        return;
      }
      if (ev.data.type === 'SC_REQUEST_LOGOUT_CONFIRM') {
        window.dispatchEvent(new CustomEvent('sc-open-logout-confirm'));
        return;
      }
      if (ev.data.type === 'SC_EATS_OPEN_GROUP_CHAT') {
        setEatsChatOrderId(typeof ev.data.orderId === 'string' ? ev.data.orderId : null);
        setIsGroupChatOpen(true);
        return;
      }
      if (ev.data.type === 'SC_OPEN_MIC_SETTINGS') {
        openDeviceAppMicrophoneSettings();
        return;
      }
      if (ev.data.type === 'SC_CUSTOMER_PROFILE_UPDATED' && ev.data.profile) {
        const prof = ev.data.profile as {
          name?: string;
          phone?: string;
          email?: string;
          photo?: string;
        };
        const targetId = session.customer?.id;
        const cleanName = typeof prof.name === 'string' ? prof.name.trim() : undefined;
        const cleanPhone = typeof prof.phone === 'string' ? prof.phone.trim() : undefined;
        const cleanEmail = typeof prof.email === 'string' ? prof.email.trim() : undefined;
        const cleanPhoto = typeof prof.photo === 'string' ? prof.photo.trim() : undefined;
        if (targetId) {
          updateCustomerAccountFromAdmin(targetId, {
            ...(cleanName ? { name: cleanName } : {}),
            ...(cleanPhone ? { mobile: cleanPhone } : {}),
            ...(cleanEmail !== undefined ? { email: cleanEmail } : {}),
            ...(cleanPhoto ? { photoUrl: cleanPhoto } : {}),
          });
          void syncCustomerAccountToServer({
            id: targetId,
            name: cleanName || session.customer?.name || 'Customer',
            mobile: cleanPhone || session.customer?.mobile || '',
            email: cleanEmail !== undefined ? cleanEmail : session.customer?.email || '',
            photoUrl: cleanPhoto || session.customer?.photoUrl || '',
            countryCode: selectedCountry.code,
            approvalStatus: 'approved',
          });
        }
        onOrderConfirmed('Customer profile updated.');
        return;
      }
      if (ev.data.type === 'SC_EATS_ORDER_PLACED' && ev.data.order) {
        const rawOrder = ev.data.order as {
          id?: string;
          restaurantId?: string;
          restaurantName?: string;
          summary?: string;
          amount?: number;
          paymentMethod?: string;
          customerName?: string;
          customerPhoto?: string;
          orderPhoto?: string;
          itemPhotos?: Array<{ name?: string; photoUrl?: string; qty?: number }>;
          address?: string;
        };
        const ordId = (rawOrder.id || `EB-${Math.floor(1000 + Math.random() * 8999)}`).replace(/^#/, '');
        if (seenBridgeIds.has(ordId)) return;
        seenBridgeIds.add(ordId);

        const amt = Number(rawOrder.amount || 0);
        if (!Number.isFinite(amt) || amt <= 0) return;

        const chosenCustomer =
          session.customer?.name ||
          (customerName.trim() !== 'Customer' ? customerName.trim() : rawOrder.customerName) ||
          'Customer';

        const orderFulfillment: 'delivery' | 'pickup' =
          (rawOrder as { fulfillmentType?: string }).fulfillmentType === 'pickup'
            ? 'pickup'
            : fulfillmentType;
        const rawDistKm =
          typeof (rawOrder as { distanceKm?: number }).distanceKm === 'number'
            ? Number((rawOrder as { distanceKm?: number }).distanceKm)
            : deliveryDistanceKm;
        const availability = checkCountryPartnerAvailability({
          serviceId: 'eats',
          countryCode: session.customer?.countryCode || selectedCountry.code,
          address: rawOrder.address,
          customerLat: eatsCustomerCoords?.lat,
          customerLng: eatsCustomerCoords?.lng,
          distanceKm: orderFulfillment === 'pickup' ? 0 : rawDistKm,
          preferredPartnerId: rawOrder.restaurantId,
          preferredPartnerName: rawOrder.restaurantName || restaurantName || 'Restaurant Partner',
        });
        if (!availability.matched) {
          onOrderConfirmed(availability.message);
          return;
        }

        const resolvedEatsPartner = resolveAssignedPartner({
          serviceId: 'eats',
          preferredPartnerId: availability.partnerId ?? rawOrder.restaurantId,
          preferredPartnerName: availability.partnerName || rawOrder.restaurantName || restaurantName || 'Restaurant Partner',
          countryCode: availability.countryCode,
          address: rawOrder.address,
          customerLat: eatsCustomerCoords?.lat,
          customerLng: eatsCustomerCoords?.lng,
        });

        const normalizedItemPhotos = Array.isArray(rawOrder.itemPhotos)
          ? rawOrder.itemPhotos
              .filter((p) => p && typeof p.photoUrl === 'string' && p.photoUrl.trim().length > 0)
              .map((p) => ({
                name: p.name,
                photoUrl: p.photoUrl!.trim(),
                qty: p.qty,
              }))
          : undefined;
        const resolvedOrderPhoto =
          (typeof rawOrder.orderPhoto === 'string' && rawOrder.orderPhoto.trim()) ||
          normalizedItemPhotos?.[0]?.photoUrl ||
          '/assets/services/svc_eats.jpg';
        const resolvedCustomerPhoto =
          (typeof rawOrder.customerPhoto === 'string' && rawOrder.customerPhoto.trim()) ||
          session.customer?.photoUrl ||
          undefined;

        const orderDeliveryFee =
          orderFulfillment === 'pickup' ? 0 : calculateDeliveryCharge(rawDistKm);

        const rec = recordServiceOrderToFinanceLedger({
          id: ordId,
          serviceId: 'eats',
          serviceName: rawOrder.restaurantName || restaurantName || 'Smart Choice Eats',
          customerName: chosenCustomer,
          customerPhone: session.customer?.mobile,
          customerPhoto: resolvedCustomerPhoto,
          customerAddress: rawOrder.address || selectedCountry.name,
          partnerId: resolvedEatsPartner.partnerId ?? availability.partnerId,
          partnerName: resolvedEatsPartner.partnerName || availability.partnerName || rawOrder.restaurantName || restaurantName || 'Restaurant Partner',
          summary: rawOrder.summary || 'EATS Food Order',
          orderPhoto: resolvedOrderPhoto,
          itemPhotos: normalizedItemPhotos,
          amount: amt,
          paymentMethod: rawOrder.paymentMethod || paymentMethod || 'Card',
          countryCode: availability.countryCode,
          orderCountry: availability.orderCountry,
          orderCity: resolvedEatsPartner.partnerCity ?? availability.partnerCity,
          vehicleType: deliveryVehicleType || undefined,
          vehicleLabel:
            deliveryVehicleType === 'bike'
              ? 'EATS Bike'
              : deliveryVehicleType === 'car'
                ? 'Car Delivery'
                : undefined,
          customerLat: eatsCustomerCoords?.lat,
          customerLng: eatsCustomerCoords?.lng,
          fulfillmentType: orderFulfillment,
          deliveryCharge: orderDeliveryFee,
          distanceKm: orderFulfillment === 'delivery' ? deliveryDistanceKm : 0,
        });

        try {
          const rawSvc = localStorage.getItem('sc_service_orders_v1');
          const existingSvc = rawSvc ? (JSON.parse(rawSvc) as Array<Record<string, unknown>>) : [];
          if (!existingSvc.some((x) => x.id === rec.id)) {
            localStorage.setItem(
              'sc_service_orders_v1',
              JSON.stringify([
                {
                  id: rec.id,
                  serviceId: 'eats',
                  serviceTitle: service.title,
                  itemsSummary: rec.summary,
                  address: rawOrder.address || selectedCountry.name,
                  total: rec.amount,
                  timestamp: rec.createdAt,
                  status: 'Pending',
                },
                ...existingSvc,
              ])
            );
            window.dispatchEvent(new CustomEvent('sc-admin-config-updated'));
          }
        } catch {
          // ignore
        }

        onOrderConfirmed(
          `EATS #${rec.id} sent to ${rec.partnerName} (OTP: ${rec.deliveryOtp}) · Total ${formatPrice(rec.amount)}`
        );
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [
    selectedCountry.code,
    selectedCountry.name,
    session.customer?.id,
    session.customer?.name,
    session.customer?.mobile,
    session.customer?.email,
    session.customer?.photoUrl,
    customerName,
    restaurantName,
    paymentMethod,
    service.title,
    formatPrice,
    onOrderConfirmed,
  ]);

  useEffect(() => {
    const allowedSet = new Set(
      globalBankEnabled
        ? eatsRule.allowedMethods
        : eatsRule.allowedMethods.filter((m) => m !== 'Global Bank')
    );
    if (globalBankEnabled && paymentMethod === 'Global Bank') return;
    if (!allowedSet.has(paymentMethod)) {
      const nextFallback = eatsRule.allowedMethods.find((m) => m !== 'Global Bank') || 'Card';
      setPaymentMethod(nextFallback);
    }
  }, [eatsRule.allowedMethods, paymentMethod, globalBankEnabled]);

  const eatsVatPct =
    typeof eatsRule?.vatPct === 'number' && Number.isFinite(eatsRule.vatPct)
      ? Math.max(0, Math.min(100, eatsRule.vatPct))
      : 5;
  const baseOrderAmount = Math.max(0, Number(orderAmount) || 0);
  const eatsVatAmount = Math.round(baseOrderAmount * (eatsVatPct / 100) * 100) / 100;
  const totalOrderAmount =
    Math.round((baseOrderAmount + eatsVatAmount + eatsDeliveryFee) * 100) / 100;

  const handleLogEatsOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (eatsOrderLockRef.current || eatsOrderBusy) return;
    const rawAmt = Number(orderAmount);
    if (!Number.isFinite(rawAmt) || rawAmt <= 0) return;
    eatsOrderLockRef.current = true;
    setEatsOrderBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 140));
      const availability = checkCountryPartnerAvailability({
        serviceId: 'eats',
        countryCode: session.customer?.countryCode || selectedCountry.code,
        customerLat: eatsCustomerCoords?.lat,
        customerLng: eatsCustomerCoords?.lng,
        distanceKm: fulfillmentType === 'pickup' ? 0 : deliveryDistanceKm,
        preferredPartnerName: restaurantName.trim() || 'Restaurant Partner',
      });
      if (!availability.matched) {
        onOrderConfirmed(availability.message);
        return;
      }
      const amt = totalOrderAmount > 0 ? totalOrderAmount : rawAmt;
      const preOrderId = `EAT-${Math.floor(1000 + Math.random() * 8999)}`;
      const walletRes = processSuperAppCustomerPayment({
        serviceLabel: 'EATS',
        orderId: preOrderId,
        amount: amt,
        paymentMethod,
        providerName: availability.partnerName || restaurantName.trim() || 'Restaurant Partner',
      });
      if (!walletRes.ok) {
        onOrderConfirmed(walletRes.error);
        return;
      }
      const resolvedEatsPartner = resolveAssignedPartner({
        serviceId: 'eats',
        preferredPartnerId: availability.partnerId,
        preferredPartnerName: availability.partnerName || restaurantName.trim() || 'Restaurant Partner',
        countryCode: availability.countryCode,
        customerLat: eatsCustomerCoords?.lat,
        customerLng: eatsCustomerCoords?.lng,
      });
      const rec = recordServiceOrderToFinanceLedger({
        id: preOrderId,
        serviceId: 'eats',
        serviceName: restaurantName.trim() || 'Smart Choice Eats',
        customerName: customerName.trim() || 'Customer',
        customerPhone: session.customer?.mobile,
        customerPhoto: session.customer?.photoUrl,
        partnerId: resolvedEatsPartner.partnerId ?? availability.partnerId,
        partnerName: resolvedEatsPartner.partnerName || availability.partnerName || restaurantName.trim() || 'Restaurant Partner',
        summary: orderSummary.trim() || 'EATS Food Order',
        orderPhoto: '/assets/services/svc_eats.jpg',
        amount: amt,
        paymentMethod,
        countryCode: availability.countryCode,
        orderCountry: availability.orderCountry,
        orderCity: resolvedEatsPartner.partnerCity ?? availability.partnerCity,
        vehicleType: deliveryVehicleType || undefined,
        vehicleLabel:
          deliveryVehicleType === 'bike'
            ? 'EATS Bike'
            : deliveryVehicleType === 'car'
              ? 'Car Delivery'
              : undefined,
        customerLat: eatsCustomerCoords?.lat,
        customerLng: eatsCustomerCoords?.lng,
        fulfillmentType,
        deliveryCharge: eatsDeliveryFee,
        distanceKm: fulfillmentType === 'delivery' ? deliveryDistanceKm : 0,
      });
      try {
        const rawSvc = localStorage.getItem('sc_service_orders_v1');
        const existingSvc = rawSvc ? (JSON.parse(rawSvc) as Array<Record<string, unknown>>) : [];
        localStorage.setItem(
          'sc_service_orders_v1',
          JSON.stringify([
            {
              id: rec.id,
              serviceId: 'eats',
              serviceTitle: service.title,
              itemsSummary: rec.summary,
              address: `${selectedCountry.name}`,
              total: rec.amount,
              timestamp: rec.createdAt,
              status: 'Pending',
            },
            ...existingSvc,
          ])
        );
        window.dispatchEvent(new CustomEvent('sc-admin-config-updated'));
      } catch {
        // ignore
      }
      setEatsOrderSuccess(true);
      setTimeout(() => setEatsOrderSuccess(false), 1800);
      onOrderConfirmed(
        walletRes.mode === 'wallet_debit'
          ? `EATS #${rec.id} placed (OTP: ${rec.deliveryOtp}) · Deducted ${formatPrice(rec.amount)} from Smart Choice Wallet`
          : `EATS #${rec.id} placed (OTP: ${rec.deliveryOtp}) · Total ${formatPrice(rec.amount)}`
      );
    } finally {
      eatsOrderLockRef.current = false;
      setEatsOrderBusy(false);
    }
  };

  if (session.activeRole === 'partner' && session.partnersByService.eats) {
    return (
      <PartnerAccountShell
        serviceId="eats"
        serviceTitle={service.title}
        session={session}
        onBack={onBack}
        onOrderConfirmed={onOrderConfirmed}
        theme="light"
      />
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-white text-on-surface overflow-hidden relative">
      {/* Inline Top Header with Back Button + Country Strip + Actions */}
      <header className="sticky top-0 z-40 px-2.5 py-1.5 bg-emerald-50 border-b border-emerald-200 text-emerald-900 text-[11px] font-bold flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleEatsTopBackButton}
            aria-label="Back to Menu"
            className="h-7 px-2.5 rounded-lg bg-[#050d25] hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[15px]">arrow_back</span>
            <span>Back</span>
          </button>
          <span className="truncate hidden sm:inline">
            {getCustomerOrdersCountryBanner(session.customer?.countryCode || selectedCountry.code)}
          </span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar shrink">
          <button
            type="button"
            onClick={() =>
              setFulfillmentType((prev) => (prev === 'delivery' ? 'pickup' : 'delivery'))
            }
            className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              fulfillmentType === 'delivery'
                ? 'bg-amber-400 border-amber-500 text-black'
                : 'bg-white border-emerald-300 text-emerald-900'
            }`}
          >
            <span className="material-symbols-outlined text-[13px]">
              {fulfillmentType === 'delivery' ? 'delivery_dining' : 'storefront'}
            </span>
            <span>
              {fulfillmentType === 'delivery'
                ? `Rider (${formatPrice(calculateDeliveryCharge(deliveryDistanceKm))})`
                : 'Pickup (Free)'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setIsProfileModalOpen(true)}
            className="px-2 py-0.5 rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-900 hover:bg-indigo-100 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span className="material-symbols-outlined text-[13px] text-indigo-600">
              qr_code_2
            </span>
            <span>Profile &amp; QR</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEatsChatOrderId(eatsOrders[0]?.id || null);
              setIsGroupChatOpen(true);
            }}
            className="px-2 py-0.5 rounded-lg border border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span className="material-symbols-outlined text-[13px] text-[#FF6B35]">
              forum
            </span>
            <span>Group Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTopEatsMap((v) => !v)}
            className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              showTopEatsMap
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <span className="material-symbols-outlined text-[13px] text-[#FF6B35]">
              location_on
            </span>
            <span>{showTopEatsMap ? 'Hide Map' : 'Live Map'}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsDrawerOpen((v) => !v)}
            className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              isDrawerOpen
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-orange-300 text-orange-900 hover:bg-orange-50'
            }`}
          >
            <span className="material-symbols-outlined text-[13px] text-[#FF6B35]">
              receipt_long
            </span>
            <span>Orders ({eatsOrders.length})</span>
          </button>
          <span className="text-[10px] font-mono bg-white border border-emerald-200 px-1.5 py-0.5 rounded shrink-0">
            {selectedCountry.flag} {selectedCountry.code}
          </span>
        </div>
      </header>

      {showTopEatsMap && (() => {
        const centerCoords = resolveEntityCoords({
          countryCode: selectedCountry.code,
          countryName: selectedCountry.name,
        });
        const kitchenPins: ServiceMapPinItem[] =
          countryRestaurants.length > 0
            ? countryRestaurants.map((rest, idx) => {
                const c = resolveEntityCoords({
                  lat: rest.lat,
                  lng: rest.lng,
                  liveLocation: rest.registrationProfile?.liveLocation,
                  mapPin: rest.registrationProfile?.mapPin,
                  countryCode: selectedCountry.code,
                  countryName: selectedCountry.name,
                  city: rest.city,
                  area: rest.area,
                  offsetIndex: idx,
                });
                return {
                  id: rest.id,
                  label: rest.name,
                  subtitle: rest.area || rest.city || selectedCountry.name,
                  lat: c.lat,
                  lng: c.lng,
                  isOnline: rest.online,
                };
              })
            : [
                {
                  id: `eats-hub-${selectedCountry.code}`,
                  label: `${selectedCountry.name} EATS Kitchen Hub`,
                  subtitle: selectedCountry.name,
                  lat: centerCoords.lat,
                  lng: centerCoords.lng,
                  isOnline: true,
                },
              ];
        return (
          <div className="p-2.5 bg-white border-b border-slate-200 shadow-md shrink-0">
            <MultiPinServiceMapCard
              apiKey={mapsConfig.apiKey}
              quotaExceeded={mapsConfig.quotaExceeded}
              title={`EATS Live Kitchens & Delivery Map (${selectedCountry.name})`}
              pins={kitchenPins}
              centerCoords={centerCoords}
              region={selectedCountry.code}
              heightClass="h-52"
              onSelectPin={(pin) => {
                setRestaurantName(pin.label);
              }}
            />
          </div>
        );
      })()}

      {/* Complete Full-Screen Embedded Smart Choice Eats App */}
      <div className="relative flex-1 min-h-0 w-full bg-white overflow-hidden">
        {!isFrameLoaded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-white text-slate-900">
            <div className="w-11 h-11 rounded-2xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-[#ff7a00] animate-pulse">
              <span className="material-symbols-outlined text-[24px]">restaurant</span>
            </div>
            <div className="text-xs font-bold tracking-wide text-slate-700">
              Opening Smart Choice Eats...
            </div>
          </div>
        )}
        <iframe
          ref={iframeRef}
          src="/assets/aistudio/smart-choice-eats_46e957e3.html"
          title="SMART CHOICE EATS"
          onLoad={() => {
            setIsFrameLoaded(true);
            postCustomerSessionToFrame();
          }}
          className="absolute inset-0 w-full h-full border-0 bg-white block"
          allow="camera; microphone; geolocation; clipboard-write"
        />
      </div>

      {/* Bottom Floating Bookings & Wallet Controls */}
      {(() => {
        const eatsPairs = eatsOrders.map((ord) => ({
          ord,
          statusInfo: getCustomerBookingStatusInfo(ord, eatsRule),
        }));
        const eatsCounts = {
          total: eatsPairs.length,
          accepted: eatsPairs.filter((p) => !p.statusInfo.isPending && !p.statusInfo.isCancelled).length,
          pending: eatsPairs.filter((p) => p.statusInfo.isPending).length,
          cancelled: eatsPairs.filter((p) => p.statusInfo.isCancelled).length,
          inProgress: eatsPairs.filter((p) => p.statusInfo.status === 'in_progress').length,
        };
        const filteredEats = eatsPairs.filter(({ statusInfo }) => {
          if (statusFilter === 'all') return true;
          if (statusFilter === 'pending') return statusInfo.isPending;
          if (statusFilter === 'cancelled') return statusInfo.isCancelled;
          if (statusFilter === 'in_progress') return statusInfo.status === 'in_progress';
          return !statusInfo.isPending && !statusInfo.isCancelled;
        });
        return (
          <>
            {isDrawerOpen && (
              <div className="fixed inset-x-0 bottom-[70px] max-h-[72dvh] overflow-y-auto bg-white text-black border-t-2 border-orange-400 shadow-2xl z-40 rounded-t-2xl">
                <div className="max-w-5xl mx-auto p-3 sm:p-4 space-y-3">
                  {/* EATS Bookings Drawer Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0d1836] text-white rounded-xl px-3 py-2">
                    <span className="text-[11px] font-extrabold text-orange-300 uppercase tracking-wide">
                      EATS Bookings &amp; Live Status
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsDrawerOpen(false)}
                        className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Close ✕
                      </button>
                    </div>
                  </div>

                  {/* Top & Newly Added Restaurants */}
                  {(countryRestaurants.length > 0 || partnerEatsItems.length > 0) && (
                    <div className="rounded-xl bg-[#0d1736] border border-outline-variant/40 px-3 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar">
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#ff7a00]/15 border border-[#ff7a00]/40 text-[#ffb066] text-[10px] font-extrabold uppercase tracking-wide shrink-0">
                        <span className="material-symbols-outlined text-[13px]">trending_up</span>
                        Featured Kitchens
                      </span>
                      {countryRestaurants.map((rest) => {
                        const promo = getNewBusinessPromoStatus(rest);
                        return (
                          <button
                            key={rest.id}
                            type="button"
                            onClick={() => setRestaurantName(rest.name)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-left transition-colors cursor-pointer shrink-0 ${
                              promo.isFeatured
                                ? 'bg-gradient-to-r from-[#ff7a00]/20 to-amber-500/10 border-[#ff7a00]/60 text-white'
                                : 'bg-surface-container-high border-outline-variant/40 text-slate-200 hover:border-white/30'
                            }`}
                          >
                            {promo.isFeatured && (
                              <span className="px-1.5 py-0.5 rounded bg-[#ff7a00] text-white text-[9px] font-extrabold uppercase tracking-wider">
                                {promo.badgeLabel}
                              </span>
                            )}
                            <span className="text-[11px] font-bold truncate max-w-[140px]">{rest.name}</span>
                            <span className="text-[10px] text-amber-300 font-semibold">★ {rest.rating}</span>
                          </button>
                        );
                      })}
                      {partnerEatsItems.slice(0, 6).map((item) => {
                        const promo = getNewBusinessPromoStatus(item);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setOrderSummary(`1x ${item.name}`);
                              setOrderAmount(String(item.price));
                            }}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-left transition-colors cursor-pointer shrink-0 ${
                              promo.isFeatured
                                ? 'bg-emerald-500/15 border-emerald-400/50 text-white'
                                : 'bg-surface-container-high border-outline-variant/40 text-slate-200 hover:border-white/30'
                            }`}
                          >
                            {promo.isFeatured && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[9px] font-extrabold uppercase tracking-wider">
                                {promo.badgeLabel}
                              </span>
                            )}
                            <span className="text-[11px] font-bold truncate max-w-[130px]">{item.name}</span>
                            <span className="text-[10px] text-secondary font-bold">{formatPrice(item.price)}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Live Kitchens & Delivery Google Map Card inside EATS Drawer */}
                  {countryRestaurants.length > 0 && (() => {
                    const centerCoords = resolveEntityCoords({
                      countryCode: selectedCountry.code,
                      countryName: selectedCountry.name,
                    });
                    const pins: ServiceMapPinItem[] = countryRestaurants.map((rest, idx) => {
                      const c = resolveEntityCoords({
                        lat: rest.lat,
                        lng: rest.lng,
                        liveLocation: rest.registrationProfile?.liveLocation,
                        mapPin: rest.registrationProfile?.mapPin,
                        countryCode: selectedCountry.code,
                        countryName: selectedCountry.name,
                        city: rest.city,
                        area: rest.area,
                        offsetIndex: idx,
                      });
                      return {
                        id: rest.id,
                        label: rest.name,
                        subtitle: rest.area || rest.city || selectedCountry.name,
                        lat: c.lat,
                        lng: c.lng,
                        isOnline: rest.online,
                      };
                    });
                    return (
                      <MultiPinServiceMapCard
                        apiKey={mapsConfig.apiKey}
                        quotaExceeded={mapsConfig.quotaExceeded}
                        title={`Active Kitchens Live Map (${selectedCountry.name})`}
                        pins={pins}
                        centerCoords={centerCoords}
                        region={selectedCountry.code}
                        heightClass="h-44"
                        onSelectPin={(pin) => setRestaurantName(pin.label)}
                      />
                    );
                  })()}

                  <div className="flex flex-wrap items-center justify-between gap-2 bg-orange-50 border border-orange-200 rounded-xl p-3">
                    <div>
                      <div className="text-xs font-extrabold text-orange-900">
                        EATS Flow: {eatsRule.flowSteps.join(' → ')}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {countryPay.flag} {countryPay.countryName} ({countryPay.currencyCode}) Banks:{' '}
                        <strong>{countryPay.bankNames.join(', ')}</strong> · Mobile:{' '}
                        <strong>{countryPay.mobileNames.join(', ')}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Quick Order Checkout with Live Commission Split */}
                  <form
                    onSubmit={handleLogEatsOrder}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900">
                        Place EATS Food Order
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700 tabular-nums">
                        Subtotal: {formatPrice(baseOrderAmount)} ·{' '}
                        {fulfillmentType === 'delivery'
                          ? `Rider Delivery: ${formatPrice(eatsDeliveryFee)}`
                          : 'Pickup: Free'}{' '}
                        · Total: {formatPrice(totalOrderAmount)}
                      </span>
                    </div>

                    {/* Fulfillment Mode: Delivery by Smart Choice Rider vs Pickup by Customer */}
                    <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
                      <div className="text-[11px] font-extrabold text-slate-900">
                        Delivery Option
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setFulfillmentType('delivery')}
                          className={`px-3 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                            fulfillmentType === 'delivery'
                              ? 'bg-[#FACC15] border-slate-950 text-black font-extrabold'
                              : 'bg-slate-50 border-slate-200 text-slate-700 font-bold'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 text-xs">
                            <span className="material-symbols-outlined text-[17px]">delivery_dining</span>
                            <span>Delivery by Smart Choice Rider</span>
                          </span>
                          <span className="text-xs font-black tabular-nums">
                            {formatPrice(calculateDeliveryCharge(deliveryDistanceKm))}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFulfillmentType('pickup')}
                          className={`px-3 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                            fulfillmentType === 'pickup'
                              ? 'bg-slate-900 border-slate-950 text-white font-extrabold'
                              : 'bg-slate-50 border-slate-200 text-slate-700 font-bold'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 text-xs">
                            <span className="material-symbols-outlined text-[17px]">storefront</span>
                            <span>Pickup by Customer</span>
                          </span>
                          <span className="text-xs font-black">Free</span>
                        </button>
                      </div>
                      {fulfillmentType === 'delivery' && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-bold text-slate-600">
                            Estimated Distance (Max {getServiceRadiusKm('eats')} km):
                          </span>
                          {[2, 4, 7, 12].map((km) => (
                            <button
                              key={km}
                              type="button"
                              onClick={() => setDeliveryDistanceKm(km)}
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer ${
                                deliveryDistanceKm === km
                                  ? 'bg-orange-600 border-orange-600 text-white'
                                  : 'bg-slate-50 border-slate-300 text-slate-700'
                              }`}
                            >
                              {km} km ({formatPrice(calculateDeliveryCharge(km))})
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Customer Name"
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2"
                      />
                      <input
                        type="text"
                        value={restaurantName}
                        onChange={(e) => setRestaurantName(e.target.value)}
                        placeholder="Restaurant Name"
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2"
                      />
                      <input
                        type="text"
                        value={orderSummary}
                        onChange={(e) => setOrderSummary(e.target.value)}
                        placeholder="Food Items"
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2"
                      />
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={orderAmount}
                        onChange={(e) => setOrderAmount(e.target.value)}
                        placeholder={`Amount (${countryPay.currencyCode})`}
                        className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-bold text-slate-700">Delivery Vehicle:</span>
                      {(
                        [
                          { id: 'bike', label: '🏍️ EATS Bike' },
                          { id: 'car', label: '🚗 Car Delivery' },
                          { id: '', label: '⚡ Any Online Partner' },
                        ] as const
                      ).map((veh) => (
                        <button
                          key={veh.id || 'any'}
                          type="button"
                          onClick={() => setDeliveryVehicleType(veh.id)}
                          className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                            deliveryVehicleType === veh.id
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-300 text-slate-700 hover:border-slate-500'
                          }`}
                        >
                          {veh.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(globalBankEnabled
                          ? eatsRule.allowedMethods.includes('Global Bank')
                            ? eatsRule.allowedMethods
                            : [...eatsRule.allowedMethods, 'Global Bank' as const]
                          : eatsRule.allowedMethods.filter((m) => m !== 'Global Bank')
                        ).map((method) => {
                          const label =
                            method === 'Bank Transfer'
                              ? `Company Bank (${countryPay.primaryBank})`
                              : method === 'Mobile Pay'
                                ? `Mobile Pay (${countryPay.primaryMobile})`
                                : method === 'Global Bank'
                                  ? '🌍 Global Bank'
                                  : method;
                          return (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setPaymentMethod(method)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border-2 cursor-pointer inline-flex items-center gap-1 ${
                                paymentMethod === method
                                  ? 'bg-orange-600 border-slate-950 ring-2 ring-emerald-500/40 text-white shadow-sm'
                                  : 'bg-white border-slate-300 text-slate-600 opacity-75'
                              }`}
                            >
                              {paymentMethod === method && (
                                <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-emerald-500 text-white text-[9px] font-black">
                                  ✓
                                </span>
                              )}
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="submit"
                        disabled={eatsOrderBusy}
                        className={`px-4 py-1.5 rounded-lg text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-75 disabled:cursor-not-allowed ${
                          eatsOrderSuccess
                            ? 'bg-emerald-700 sc-btn-success-flash'
                            : 'bg-emerald-600 hover:bg-emerald-500'
                        }`}
                      >
                        {eatsOrderBusy ? (
                          <>
                            <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                            <span>{at.loadingWait}</span>
                          </>
                        ) : eatsOrderSuccess ? (
                          <span>{at.orderPlacedSuccess}</span>
                        ) : (
                          <span>Place EATS Order ({formatPrice(totalOrderAmount)})</span>
                        )}
                      </button>
                    </div>
                  </form>

                  {/* EATS Bookings & Live Status Filter Tabs + List */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                        EATS Bookings &amp; Live Status ({eatsOrders.length})
                      </h3>
                    </div>
                    <BookingStatusFilterBar
                      filter={statusFilter}
                      onChange={setStatusFilter}
                      counts={eatsCounts}
                      theme="light"
                    />
                  </div>

                  {/* Live EATS Orders with Accept/Cancel Decision Status & OTP */}
                  <div className="space-y-2">
                    {filteredEats.length === 0 ? (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                        {eatsOrders.length === 0
                          ? 'No EATS bookings placed yet.'
                          : `No ${statusFilter.replace('_', ' ')} EATS bookings yet.`}
                      </div>
                    ) : (
                      filteredEats.map(({ ord, statusInfo }) => {
                        return (
                          <div
                            key={ord.id}
                            className={`rounded-xl border p-3 space-y-2 text-xs ${
                              statusInfo.isCancelled
                                ? 'border-rose-200 bg-rose-50/40'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-extrabold text-slate-900">#{ord.id}</span>
                                <span className="text-slate-600 ml-2">
                                  {ord.customerName} → <strong>{ord.partnerName}</strong>
                                </span>
                                <span className="ml-2 px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-bold text-[10px]">
                                  {ord.paymentMethod}
                                </span>
                                {ord.deliveryOtp && !statusInfo.isCancelled && (
                                  <span className="ml-2 px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-extrabold text-[10px]">
                                    OTP: {ord.deliveryOtp}
                                  </span>
                                )}
                                <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[10px]">
                                  {ord.fulfillmentType === 'pickup'
                                    ? 'Pickup by Customer'
                                    : 'Smart Choice Rider'}
                                </span>
                                {ord.assignedRiderName && (
                                  <span className="ml-2 px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-extrabold text-[10px]">
                                    Rider: {ord.assignedRiderName}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <BookingDecisionBadge statusInfo={statusInfo} compact />
                                {!statusInfo.isCancelled &&
                                  ord.flowStageIndex < UNIFIED_LIVE_TRACKING_STEPS.length - 1 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextIdx = Math.min(
                                          UNIFIED_LIVE_TRACKING_STEPS.length - 1,
                                          (ord.flowStageIndex ?? 0) + 1
                                        );
                                        if (nextIdx >= UNIFIED_LIVE_TRACKING_STEPS.length - 1) {
                                          setPaymentModalOrder({
                                            id: ord.id,
                                            customerName: ord.customerName,
                                            summary: ord.summary,
                                            amount: ord.amount,
                                            deliveryOtp: ord.deliveryOtp,
                                            currentPaymentMethod: ord.paymentMethod,
                                            serviceLabel: 'EATS DELIVERY',
                                          });
                                          return;
                                        }
                                        const res = setOrderLiveTrackingStage(ord.id, nextIdx);
                                        if (res.ok) {
                                          onOrderConfirmed(
                                            `EATS #${ord.id} updated to "${UNIFIED_LIVE_TRACKING_STEPS[nextIdx]}"`
                                          );
                                        }
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      {ord.flowStageIndex + 1 >= UNIFIED_LIVE_TRACKING_STEPS.length - 1
                                        ? 'Deliver & Collect Payment'
                                        : `Advance: ${UNIFIED_LIVE_TRACKING_STEPS[ord.flowStageIndex + 1]}`}
                                    </button>
                                  )}
                                {statusInfo.isPending && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      cancelFinanceOrder({
                                        orderId: ord.id,
                                        cancelledBy: 'customer',
                                        reason: 'Cancelled by Customer',
                                      });
                                      onOrderConfirmed(`EATS order #${ord.id} cancelled.`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </div>
                            <LiveOrderTrackingBar
                              compact
                              stageIndex={ord.flowStageIndex}
                              bookingStatus={ord.bookingStatus}
                              collectedPaymentType={getOrderPaymentBadgeType(ord)}
                              paymentClearStatus={getOrderPaymentClearLabel(ord)}
                            />
                            <div
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                                statusInfo.isCancelled
                                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                  : statusInfo.isPending
                                    ? 'bg-amber-50 text-amber-900 border border-amber-200'
                                    : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                              }`}
                            >
                              {statusInfo.subLabel}
                            </div>
                            <CustomerAssignedRiderCard
                              orderId={ord.id}
                              serviceOrder={ord}
                              fulfillmentType={ord.fulfillmentType || 'delivery'}
                              bookingStatus={ord.bookingStatus}
                              customerLat={eatsCustomerCoords?.lat}
                              customerLng={eatsCustomerCoords?.lng}
                              onOpenGroupChat={(oid) => {
                                setEatsChatOrderId(oid);
                                setIsGroupChatOpen(true);
                              }}
                              compact
                            />
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-[11px] text-slate-600 truncate">{ord.summary}</div>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedEatsOrderMapId((prev) =>
                                    prev === ord.id ? null : ord.id
                                  )
                                }
                                className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                                  expandedEatsOrderMapId === ord.id
                                    ? 'bg-slate-900 border-slate-900 text-white'
                                    : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[12px]">
                                  location_on
                                </span>
                                <span>
                                  {expandedEatsOrderMapId === ord.id ? 'Hide Map' : 'Live Map'}
                                </span>
                              </button>
                            </div>
                            {expandedEatsOrderMapId === ord.id && (() => {
                              const partnerMatch = countryRestaurants.find(
                                (r) =>
                                  r.id === ord.partnerId ||
                                  r.name.toLowerCase() === ord.partnerName.toLowerCase()
                              );
                              const ordCoords = resolveEntityCoords({
                                lat: partnerMatch?.lat,
                                lng: partnerMatch?.lng,
                                liveLocation: partnerMatch?.registrationProfile?.liveLocation,
                                mapPin: partnerMatch?.registrationProfile?.mapPin,
                                countryCode: ord.countryCode || selectedCountry.code,
                                countryName: ord.orderCountry || selectedCountry.name,
                                city: ord.orderCity || partnerMatch?.city,
                                area: partnerMatch?.area,
                              });
                              return (
                                <LocationPinCard
                                  apiKey={mapsConfig.apiKey}
                                  quotaExceeded={mapsConfig.quotaExceeded}
                                  lat={ordCoords.lat}
                                  lng={ordCoords.lng}
                                  title={ord.partnerName || `EATS #${ord.id}`}
                                  address={ord.customerAddress || ord.orderCity || selectedCountry.name}
                                  region={ord.countryCode || selectedCountry.code}
                                  heightClass="h-40"
                                />
                              );
                            })()}
                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[11px] flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="text-slate-500 font-semibold">Total Amount:</span>
                                <strong className="text-slate-900 text-xs">{formatPrice(ord.amount)}</strong>
                              </div>
                              <div className="flex items-center gap-2 flex-wrap">
                                {statusInfo.isCompleted && (
                                  ord.customerRating ? (
                                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 font-extrabold text-[11px] inline-flex items-center gap-1">
                                      <span>★ {ord.customerRating}/5</span>
                                      {ord.customerReview ? (
                                        <span className="font-normal text-slate-600 truncate max-w-[160px]">
                                          · &ldquo;{ord.customerReview}&rdquo;
                                        </span>
                                      ) : null}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openCustomerRatingModal(ord.id)}
                                      className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <span className="material-symbols-outlined text-[14px]">star</span>
                                      <span>Rate &amp; Review</span>
                                    </button>
                                  )
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInvoiceBill({
                                      orderId: ord.id,
                                      serviceId: 'eats',
                                      customerName: ord.customerName || customerName || 'Customer',
                                      customerPhone: ord.customerPhone || session.customer?.mobile,
                                      customerAddress: ord.customerAddress || ord.orderCity || selectedCountry.name,
                                      partnerName: ord.partnerName || restaurantName,
                                      riderName: ord.assignedRiderName || deliveryBoyState.dispatchOrders[ord.id]?.assignedRiderName,
                                      createdAt: ord.createdAt,
                                      status: statusInfo.label,
                                      countryCode: ord.countryCode || selectedCountry.code,
                                      paymentMethod: ord.paymentMethod,
                                      payoutStatus: ord.payoutStatus,
                                      deliveryOtp: ord.deliveryOtp,
                                      distanceKm: ord.distanceKm,
                                      summary: ord.summary,
                                      totalAmount: ord.amount,
                                      viewerRole: 'customer',
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[13px] text-amber-400">
                                    receipt_long
                                  </span>
                                  <span>Bill / Print</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}
            {isGroupChatOpen && (
              <div
                className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
                onClick={() => setIsGroupChatOpen(false)}
              >
                <div
                  className="w-full sm:max-w-lg bg-slate-50 rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[88dvh] flex flex-col shadow-2xl p-3 space-y-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between px-1 shrink-0">
                    <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-[#FF6B35]">
                        forum
                      </span>
                      <span>EATS Order Group Chat (Customer · Restaurant · Delivery Boy)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsGroupChatOpen(false)}
                      className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                    <OrderGroupChatView
                      viewerRole="customer"
                      viewerId={session.customer?.id || session.customer?.email || 'customer'}
                      viewerName={customerName || session.customer?.name || 'Customer'}
                      serviceFilter="eats"
                      initialOrderId={eatsChatOrderId}
                      inModal
                      fallbackRooms={eatsOrders.map((ord) => {
                        const disp = deliveryBoyState.dispatchOrders[ord.id];
                        return {
                          orderId: ord.id,
                          serviceId: 'eats',
                          customerName: ord.customerName || customerName || 'Customer',
                          customerPhone: ord.customerPhone || session.customer?.mobile,
                          customerPhoto: ord.customerPhoto || session.customer?.photoUrl,
                          partnerId: ord.partnerId || disp?.storePartnerId,
                          partnerName: ord.partnerName || disp?.storeName || 'Restaurant Partner',
                          riderId: disp?.assignedRiderId || ord.assignedRiderId || '',
                          riderName: disp?.assignedRiderName || ord.assignedRiderName || '',
                          riderMobile: disp?.assignedRiderMobile || ord.assignedRiderMobile || '',
                          orderSummary: ord.summary,
                          orderStatus: ord.bookingStatus,
                          countryCode: ord.countryCode || selectedCountry.code,
                        };
                      })}
                      onToast={onOrderConfirmed}
                    />
                  </div>
                </div>
              </div>
            )}
          </>
        );
      })()}
      <PartnerPaymentCollectionModal
        isOpen={Boolean(paymentModalOrder)}
        order={paymentModalOrder}
        onClose={() => setPaymentModalOrder(null)}
        onConfirm={(paymentType: CollectedPaymentType) => {
          if (!paymentModalOrder) return;
          const res = completeFinanceOrderWithPayment({
            orderId: paymentModalOrder.id,
            collectedPaymentType: paymentType,
            partnerName: partnerSession?.name,
          });
          setPaymentModalOrder(null);
          if (res.ok) {
            onOrderConfirmed(`EATS #${paymentModalOrder.id} delivered (${paymentType} Payment synced live ✓)`);
          } else if (res.error) {
            onOrderConfirmed(res.error);
          }
        }}
      />
      <ServiceWalletProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        serviceId={service.id}
        serviceTitle={service.title}
        session={session}
        onNotify={onOrderConfirmed}
      />
      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
        onNotify={onOrderConfirmed}
      />
    </div>
  );
}

