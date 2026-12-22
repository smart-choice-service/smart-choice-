import { useCallback, useEffect, useRef, useState } from 'react';
import { SubAppMenuButton } from './SubAppMenuButton';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { CountryItem, findCountryByCode } from '../data/countriesData';
import { ServiceItem } from '../data/servicesData';
import {
  AuthSession,
  getAuthSession,
  getCustomerAccounts,
  upsertCustomerCompleteRecordToAdmin,
} from '../utils/authStorage';
import {
  getApprovedProvidersForService,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import { processSuperAppCustomerPayment } from '../utils/customerWalletLedger';
import { openDeviceAppMicrophoneSettings } from '../utils/microphonePermission';
import {
  hydratePartnerRegistrationsFromServer,
  resolveAssignedPartner,
  syncCustomerAccountToServer,
} from '../utils/realtimeOrderSync';
import {
  acceptFinanceOrder,
  advanceFinanceOrderFlow,
  BOOKINGS_SYNCED_EVENT,
  ensureCountryPartnerAvailabilityWithServer,
  getServiceFinanceState,
  PaymentMethodOption,
  recordServiceOrderToFinanceLedger,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import {
  extractCityFromText,
  getNoPartnerAvailableMessage,
  isSameCountry,
} from '../utils/countryMatching';
import {
  calculateDeliveryCharge,
  connectOrderToAvailableDeliveryBoys,
  useDeliveryBoyStore,
} from '../utils/deliveryBoyStore';
import { CustomerAssignedRiderCard } from './CustomerAssignedRiderCard';
import { useOrderChatUnreadCounts } from '../utils/orderGroupChatStore';
import { OrderGroupChatView } from './OrderGroupChatView';
import { ServiceWalletProfileModal } from './ServiceWalletProfileModal';
import {
  MultiPinServiceMapCard,
  resolveEntityCoords,
  type ServiceMapPinItem,
  useGoogleMapsClientConfig,
} from './GoogleMapsWidgets';
import type { ServiceBillData } from '../utils/pdfGenerator';
import { PartnerAccountShell } from './PartnerAccountShell';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';

interface MarketplaceScreenProps {
  service: ServiceItem;
  session: AuthSession;
  onBack: () => void;
  onCountryChange: (country: CountryItem) => void;
  onOrderConfirmed: (message: string) => void;
}

function normalizeMarketplacePaymentMethod(raw?: string): PaymentMethodOption {
  const lower = (raw || '').trim().toLowerCase();
  if (lower === 'cash on delivery' || lower === 'cod' || lower === 'cash') {
    return 'COD';
  }
  if (lower === 'wallet') return 'Wallet';
  if (lower === 'apple pay') return 'Apple Pay';
  if (lower === 'bank transfer') return 'Bank Transfer';
  if (lower === 'mobile pay') return 'Mobile Pay';
  if (lower === 'global bank') return 'Global Bank';
  return 'Card';
}

export function MarketplaceScreen({
  service,
  session,
  onBack,
  onCountryChange,
  onOrderConfirmed,
}: MarketplaceScreenProps) {
  if (session.activeRole === 'partner' && session.partnersByService.marketplace) {
    return (
      <PartnerAccountShell
        serviceId="marketplace"
        serviceTitle={service.title}
        session={session}
        onBack={onBack}
        onOrderConfirmed={onOrderConfirmed}
        theme="light"
      />
    );
  }
  return (
    <MarketplaceCustomerView
      service={service}
      session={session}
      onBack={onBack}
      onCountryChange={onCountryChange}
      onOrderConfirmed={onOrderConfirmed}
    />
  );
}

function MarketplaceCustomerView({
  service,
  session,
  onBack,
  onOrderConfirmed,
}: MarketplaceScreenProps) {
  const { selectedCountry, formatPrice, language } = useGlobalCurrency();
  const mapsConfig = useGoogleMapsClientConfig();
  const [liveSession, setLiveSession] = useState<AuthSession>(() => getAuthSession());
  const [showLiveShopMap, setShowLiveShopMap] = useState(false);
  const [showMktOrdersDrawer, setShowMktOrdersDrawer] = useState(false);
  const [mktGroupChatOpen, setMktGroupChatOpen] = useState(false);
  const [mktChatOrderId, setMktChatOrderId] = useState<string | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);
  const [isFrameLoaded, setIsFrameLoaded] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const mktBackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mktUiRef = useRef({
    isProfileModalOpen: false,
    mktGroupChatOpen: false,
    showMktOrdersDrawer: false,
    showLiveShopMap: false,
    isFrameLoaded: false,
  });
  mktUiRef.current = {
    isProfileModalOpen,
    mktGroupChatOpen,
    showMktOrdersDrawer,
    showLiveShopMap,
    isFrameLoaded,
  };

  const handleMarketplaceBack = useCallback(() => {
    const ui = mktUiRef.current;
    if (ui.isProfileModalOpen) {
      setIsProfileModalOpen(false);
      return;
    }
    if (ui.mktGroupChatOpen) {
      setMktGroupChatOpen(false);
      return;
    }
    if (ui.showMktOrdersDrawer) {
      setShowMktOrdersDrawer(false);
      return;
    }
    if (ui.showLiveShopMap) {
      setShowLiveShopMap(false);
      return;
    }
    if (ui.isFrameLoaded && iframeRef.current?.contentWindow) {
      if (mktBackTimerRef.current) clearTimeout(mktBackTimerRef.current);
      mktBackTimerRef.current = setTimeout(() => {
        mktBackTimerRef.current = null;
        onBackRef.current();
      }, 220);
      try {
        iframeRef.current.contentWindow.postMessage({ type: 'SC_MKT_BACK_REQUEST' }, '*');
        return;
      } catch {
        if (mktBackTimerRef.current) {
          clearTimeout(mktBackTimerRef.current);
          mktBackTimerRef.current = null;
        }
      }
    }
    onBackRef.current();
  }, []);

  const handleMarketplaceTopBackButton = useCallback(() => {
    const ui = mktUiRef.current;
    if (ui.isProfileModalOpen) {
      setIsProfileModalOpen(false);
      return;
    }
    if (ui.mktGroupChatOpen) {
      setMktGroupChatOpen(false);
      return;
    }
    if (ui.showMktOrdersDrawer) {
      setShowMktOrdersDrawer(false);
      return;
    }
    if (ui.showLiveShopMap) {
      setShowLiveShopMap(false);
      return;
    }
    if (mktBackTimerRef.current) {
      clearTimeout(mktBackTimerRef.current);
      mktBackTimerRef.current = null;
    }
    onBackRef.current();
  }, []);

  useEffect(() => {
    const onHwBack = (e: Event) => {
      e.preventDefault();
      handleMarketplaceBack();
    };
    window.addEventListener('sc-hardware-back', onHwBack);
    return () => {
      window.removeEventListener('sc-hardware-back', onHwBack);
      if (mktBackTimerRef.current) {
        clearTimeout(mktBackTimerRef.current);
        mktBackTimerRef.current = null;
      }
    };
  }, [handleMarketplaceBack]);

  const deliveryStore = useDeliveryBoyStore();
  const adminMarketplaceDeliveryFee = calculateDeliveryCharge(5);

  useEffect(() => {
    setLiveSession(session);
  }, [session]);

  useEffect(() => {
    const refreshSession = () => {
      setLiveSession(getAuthSession());
    };
    window.addEventListener('sc-auth-session-updated', refreshSession);
    window.addEventListener('sc-customer-account-updated', refreshSession);
    return () => {
      window.removeEventListener('sc-auth-session-updated', refreshSession);
      window.removeEventListener('sc-customer-account-updated', refreshSession);
    };
  }, []);

  const unifiedCustomer = liveSession.customer ?? session.customer;
  const activeCustomerId = unifiedCustomer?.id;
  const activeCustomerName = unifiedCustomer?.name || 'Customer';
  const activeCustomerEmail = unifiedCustomer?.email || '';
  const activeCustomerMobile = unifiedCustomer?.mobile || '';
  const activeCustomerPhoto = unifiedCustomer?.photoUrl || '';
  const activeCustomerCountryCode = unifiedCustomer?.countryCode || selectedCountry.code;

  useEffect(() => {
    if (!unifiedCustomer?.id) return;
    const countryObj =
      (unifiedCustomer.countryCode && findCountryByCode(unifiedCustomer.countryCode)) ||
      selectedCountry;
    const existingAcc = getCustomerAccounts().find((a) => a.id === unifiedCustomer.id);
    const synced = upsertCustomerCompleteRecordToAdmin({
      id: unifiedCustomer.id,
      name: unifiedCustomer.name,
      email: unifiedCustomer.email,
      mobile: unifiedCustomer.mobile,
      country: countryObj,
      otpVerified: existingAcc?.otpVerified,
      source: existingAcc?.source || 'app',
      photoUrl: unifiedCustomer.photoUrl || existingAcc?.photoUrl,
      approvalStatus: existingAcc?.approvalStatus || 'approved',
      createdAt: existingAcc?.createdAt,
    });
    void syncCustomerAccountToServer({
      id: synced.id,
      name: synced.name,
      mobile: synced.mobile,
      phone: synced.mobile,
      email: synced.email,
      photoUrl: synced.photoUrl,
      countryCode: synced.countryCode,
      approvalStatus: synced.approvalStatus || 'approved',
      otpVerified: synced.otpVerified,
      source: synced.source || 'app',
      createdAt: synced.createdAt,
    });
  }, [
    unifiedCustomer?.id,
    unifiedCustomer?.name,
    unifiedCustomer?.email,
    unifiedCustomer?.mobile,
    unifiedCustomer?.photoUrl,
    unifiedCustomer?.countryCode,
    selectedCountry,
  ]);

  const finance = useServiceFinance();
  const marketplaceOrders = finance.orders.filter(
    (o) =>
      o.serviceId === 'marketplace' &&
      (!o.countryCode || o.countryCode.toUpperCase() === selectedCountry.code.toUpperCase())
  );
  const { totalUnread: mktUnreadChatCount } = useOrderChatUnreadCounts(
    'customer',
    session.customer?.id || session.customer?.email || 'customer',
    'marketplace',
    { fallbackOrderIds: marketplaceOrders.map((o) => o.id) }
  );
  const { panel } = useSuperAdminPanel();
  const marketRule = finance.rules.marketplace;

  useEffect(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        {
          type: 'SC_SYNC_DELIVERY_CHARGE',
          deliveryFee: adminMarketplaceDeliveryFee,
        },
        '*'
      );
      iframeRef.current?.contentWindow?.postMessage(
        {
          type: 'SC_MKT_SYNC_USER_PROFILE',
          profile: {
            id: activeCustomerId || '',
            name: activeCustomerName,
            email: activeCustomerEmail,
            phone: activeCustomerMobile,
            photoUrl: activeCustomerPhoto,
            countryCode: activeCustomerCountryCode,
          },
        },
        '*'
      );
    } catch {
      // ignore cross-frame post error
    }
  }, [
    adminMarketplaceDeliveryFee,
    deliveryStore.settings,
    activeCustomerId,
    activeCustomerName,
    activeCustomerEmail,
    activeCustomerMobile,
    activeCustomerPhoto,
    activeCustomerCountryCode,
  ]);

  const countrySellers = getApprovedProvidersForService(
    panel.providers,
    'marketplace',
    selectedCountry.code
  );

  const defaultSellerName =
    countrySellers[0]?.name || `${selectedCountry.name} Marketplace`;
  const defaultPaymentMethod =
    (marketRule.codAllowed
      ? marketRule.allowedMethods
      : marketRule.allowedMethods.filter((m) => m !== 'COD' && m !== 'Cash'))[0] ||
    'Card';

  useEffect(() => {
    void hydratePartnerRegistrationsFromServer({ summary: true });
  }, []);

  useEffect(() => {
    const seenBridgeIds = new Set<string>();
    const pendingBridgeIds = new Set<string>();
    const onMsg = async (ev: MessageEvent) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'SC_MKT_BACK_HANDLED') {
        if (mktBackTimerRef.current) {
          clearTimeout(mktBackTimerRef.current);
          mktBackTimerRef.current = null;
        }
        return;
      }
      if (ev.data.type === 'SC_MKT_BACK') {
        if (mktBackTimerRef.current) {
          clearTimeout(mktBackTimerRef.current);
          mktBackTimerRef.current = null;
        }
        onBackRef.current();
        return;
      }
      if (ev.data.type === 'SC_REQUEST_LOGOUT_CONFIRM') {
        window.dispatchEvent(new CustomEvent('sc-open-logout-confirm'));
        return;
      }
      if (ev.data.type === 'SC_MKT_OPEN_ORDER_GROUP_CHAT') {
        setMktChatOrderId(typeof ev.data.orderId === 'string' ? ev.data.orderId : null);
        setMktGroupChatOpen(true);
        return;
      }
      if (ev.data.type === 'SC_MKT_SCREEN' && ev.data.screen === 'account') {
        setIsProfileModalOpen(true);
        return;
      }
      if (ev.data.type === 'SC_MARKETPLACE_CONNECT_DELIVERY_BOY') {
        const ordId = typeof ev.data.orderId === 'string' ? ev.data.orderId : '';
        if (!ordId) return;
        const finRec = getServiceFinanceState().orders.find((o) => o.id === ordId);
        const res = connectOrderToAvailableDeliveryBoys({
          orderId: ordId,
          sourceServiceId: 'marketplace',
          storePartnerId: finRec?.partnerId,
          storeName:
            finRec?.partnerName ||
            (typeof ev.data.sellerName === 'string' ? ev.data.sellerName : defaultSellerName),
          customerId: session.customer?.id,
          customerName: finRec?.customerName || activeCustomerName,
          customerPhone: finRec?.customerPhone || activeCustomerMobile,
          customerAddress:
            finRec?.customerAddress ||
            (typeof ev.data.address === 'string' ? ev.data.address : selectedCountry.name),
          countryCode: finRec?.countryCode || session.customer?.countryCode || selectedCountry.code,
          summary:
            finRec?.summary ||
            (typeof ev.data.title === 'string' ? ev.data.title : `Marketplace Order #${ordId}`),
          orderTotal: finRec?.amount || Number(ev.data.total || 0),
          paymentMethod:
            finRec?.paymentMethod ||
            (typeof ev.data.paymentMethod === 'string' ? ev.data.paymentMethod : defaultPaymentMethod),
        });
        onOrderConfirmed(res.message);
        return;
      }
      if (ev.data.type === 'SC_OPEN_MIC_SETTINGS') {
        openDeviceAppMicrophoneSettings();
        return;
      }
      if (ev.data.type === 'SC_MARKETPLACE_ORDER_STATUS') {
        const ordId = typeof ev.data.orderId === 'string' ? ev.data.orderId : '';
        const nextStatus = typeof ev.data.status === 'string' ? ev.data.status : '';
        if (!ordId || !nextStatus) return;

        if (nextStatus === 'Confirmed') {
          acceptFinanceOrder(ordId);
        } else if (
          nextStatus === 'Preparing' ||
          nextStatus === 'Packed' ||
          nextStatus === 'Ready' ||
          nextStatus === 'Shipped' ||
          nextStatus === 'Delivered'
        ) {
          advanceFinanceOrderFlow(ordId);
        }

        try {
          const rawSvc = localStorage.getItem('sc_service_orders_v1');
          const existingSvc = rawSvc ? (JSON.parse(rawSvc) as Array<Record<string, unknown>>) : [];
          const mappedStatus =
            nextStatus === 'Confirmed'
              ? 'Confirmed'
              : nextStatus === 'Shipped' ||
                  nextStatus === 'Preparing' ||
                  nextStatus === 'Packed' ||
                  nextStatus === 'Ready'
                ? 'In Progress'
                : nextStatus === 'Delivered'
                  ? 'Delivered'
                  : nextStatus;
          const updatedSvc = existingSvc.map((row) =>
            row.id === ordId ? { ...row, status: mappedStatus } : row
          );
          localStorage.setItem('sc_service_orders_v1', JSON.stringify(updatedSvc));
          window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
          window.dispatchEvent(new CustomEvent('sc-admin-config-updated'));
        } catch {
          // ignore
        }
        return;
      }
      if (ev.data.type === 'SC_MARKETPLACE_ORDER_PLACED' && ev.data.order) {
        const rawOrder = ev.data.order as {
          id?: string;
          sellerName?: string;
          sellerMart?: string;
          sellerCountry?: string;
          category?: string;
          title?: string;
          qty?: number;
          deliveryFee?: number;
          deliveryAddress?: string;
          customerName?: string;
          customerPhone?: string;
          img?: string;
          photos?: string[];
          orderPhoto?: string;
          itemPhotos?: Array<{ name?: string; photoUrl?: string; qty?: number }>;
          customerPhoto?: string;
          amount?: number;
          paymentMethod?: string;
          fulfillmentType?: 'delivery' | 'pickup';
          distanceKm?: number;
        };
        const ordId = rawOrder.id || `MKT-${Math.floor(1000 + Math.random() * 8999)}`;
        if (seenBridgeIds.has(ordId) || pendingBridgeIds.has(ordId)) return;

        const amt = Number(rawOrder.amount || 0);
        if (!Number.isFinite(amt) || amt <= 0) return;

        const buyerCountryCode = session.customer?.countryCode || selectedCountry.code;
        if (
          rawOrder.sellerCountry &&
          !isSameCountry(rawOrder.sellerCountry, buyerCountryCode)
        ) {
          onOrderConfirmed(getNoPartnerAvailableMessage(buyerCountryCode));
          return;
        }

        const preferredPartner =
          rawOrder.sellerMart || rawOrder.sellerName || defaultSellerName;
        pendingBridgeIds.add(ordId);
        let mktAvailability: Awaited<ReturnType<typeof ensureCountryPartnerAvailabilityWithServer>>;
        try {
          mktAvailability = await ensureCountryPartnerAvailabilityWithServer({
            serviceId: 'marketplace',
            countryCode: buyerCountryCode,
            address: rawOrder.deliveryAddress,
            distanceKm:
              typeof rawOrder.distanceKm === 'number' ? rawOrder.distanceKm : undefined,
            preferredPartnerName: preferredPartner,
          });
        } finally {
          pendingBridgeIds.delete(ordId);
        }
        const hasListingSeller = Boolean(rawOrder.sellerName || rawOrder.sellerMart);
        if (!mktAvailability.matched && !hasListingSeller) {
          onOrderConfirmed(mktAvailability.message);
          return;
        }
        seenBridgeIds.add(ordId);

        const normalizedMethod = normalizeMarketplacePaymentMethod(
          rawOrder.paymentMethod || defaultPaymentMethod
        );
        const qtyCount = Math.max(1, Number(rawOrder.qty || 1));

        if (normalizedMethod === 'Wallet') {
          try {
            processSuperAppCustomerPayment({
              serviceLabel: 'Marketplace',
              serviceScope: 'marketplace',
              orderId: ordId,
              amount: amt,
              paymentMethod: 'Wallet',
              providerName: mktAvailability.partnerName || preferredPartner,
            });
          } catch {
            // keep marketplace order flowing even if standalone wallet state is separate
          }
        }

        const categoryComm =
          rawOrder.category &&
          typeof panel.marketplaceCategoryCommissions?.[rawOrder.category] === 'number'
            ? panel.marketplaceCategoryCommissions[rawOrder.category]
            : undefined;

        const resolvedMktPartner = resolveAssignedPartner({
          serviceId: 'marketplace',
          preferredPartnerId: mktAvailability.partnerId,
          preferredPartnerName: mktAvailability.partnerName || preferredPartner,
          countryCode: mktAvailability.countryCode,
          address: rawOrder.deliveryAddress,
        });

        const rawPhotosList = Array.isArray(rawOrder.photos)
          ? rawOrder.photos.filter(
              (p): p is string => typeof p === 'string' && p.trim().length > 0
            )
          : [];
        const resolvedItemPhotos =
          Array.isArray(rawOrder.itemPhotos) && rawOrder.itemPhotos.length > 0
            ? rawOrder.itemPhotos
                .filter((p) => p && typeof p.photoUrl === 'string' && p.photoUrl.trim().length > 0)
                .map((p) => ({ name: p.name, photoUrl: p.photoUrl!.trim(), qty: p.qty }))
            : rawPhotosList.length > 0
              ? rawPhotosList.map((p, idx) => ({
                  name:
                    idx === 0
                      ? rawOrder.title || 'Marketplace Product'
                      : `${rawOrder.title || 'Product'} (${idx + 1})`,
                  photoUrl: p.trim(),
                  qty: idx === 0 ? qtyCount : 1,
                }))
              : undefined;
        const resolvedOrderPhoto =
          (typeof rawOrder.orderPhoto === 'string' && rawOrder.orderPhoto.trim()) ||
          (typeof rawOrder.img === 'string' && rawOrder.img.trim()) ||
          resolvedItemPhotos?.[0]?.photoUrl ||
          '/assets/services/svc_marketplace.jpg';
        const resolvedCustPhoto =
          (typeof rawOrder.customerPhoto === 'string' && rawOrder.customerPhoto.trim()) ||
          activeCustomerPhoto ||
          undefined;

        const deliveryAddr = rawOrder.deliveryAddress?.trim() || selectedCountry.name;
        const delivFee = Number(rawOrder.deliveryFee || 0);
        const orderSummaryText = `${qtyCount}x ${rawOrder.title || 'Marketplace Product'}${
          delivFee > 0 ? ` (+ ${formatPrice(delivFee)} delivery)` : ' (Free Shipping)'
        }`;

        const explicitMktCity =
          extractCityFromText(deliveryAddr, buyerCountryCode) || undefined;
        const rec = recordServiceOrderToFinanceLedger({
          id: ordId,
          serviceId: 'marketplace',
          serviceName: rawOrder.title || 'Marketplace Order',
          customerName: rawOrder.customerName || activeCustomerName || 'Buyer',
          customerPhone: rawOrder.customerPhone || activeCustomerMobile || undefined,
          customerPhoto: resolvedCustPhoto,
          customerAddress: deliveryAddr,
          partnerId: resolvedMktPartner.partnerId,
          partnerName:
            rawOrder.sellerName || rawOrder.sellerMart || resolvedMktPartner.partnerName || defaultSellerName,
          category: rawOrder.category,
          commissionPctOverride: categoryComm,
          summary: orderSummaryText,
          orderPhoto: resolvedOrderPhoto,
          itemPhotos: resolvedItemPhotos,
          amount: amt,
          paymentMethod: normalizedMethod,
          countryCode: buyerCountryCode,
          orderCountry: selectedCountry.name,
          orderCity: explicitMktCity,
          hasExplicitLocation: false,
          fulfillmentType: rawOrder.fulfillmentType === 'pickup' ? 'pickup' : 'delivery',
          deliveryCharge: rawOrder.fulfillmentType === 'pickup' ? 0 : delivFee,
          distanceKm:
            rawOrder.fulfillmentType === 'pickup'
              ? 0
              : typeof rawOrder.distanceKm === 'number'
                ? rawOrder.distanceKm
                : 5,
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
                  serviceId: 'marketplace',
                  serviceTitle: service.title,
                  itemsSummary: rec.summary,
                  address: deliveryAddr,
                  total: rec.amount,
                  paymentMethod: normalizedMethod,
                  orderPhoto: resolvedOrderPhoto,
                  timestamp: rec.createdAt,
                  status: 'Pending',
                },
                ...existingSvc,
              ])
            );
            window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
            window.dispatchEvent(new CustomEvent('sc-admin-config-updated'));
          }
        } catch {
          // ignore
        }

        onOrderConfirmed(
          `Order #${rec.id} placed with ${rec.partnerName} (${formatPrice(rec.amount)})`
        );
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [
    selectedCountry.code,
    selectedCountry.name,
    session.customer?.id,
    session.customer?.countryCode,
    activeCustomerName,
    activeCustomerMobile,
    activeCustomerPhoto,
    defaultSellerName,
    defaultPaymentMethod,
    service.title,
    panel.marketplaceCategoryCommissions,
    formatPrice,
    onBack,
    onOrderConfirmed,
  ]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('sc-sync-translation'));
  }, [language, isFrameLoaded]);

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#f7f9fb] text-on-surface overflow-hidden relative">
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 px-3 sm:px-4 h-14 flex items-center gap-2.5 shrink-0 shadow-2xs">
        <SubAppMenuButton
          currentServiceId="marketplace"
          onGoHome={handleMarketplaceTopBackButton}
          variant="dark"
        />
        <h1
          className="text-sm sm:text-[15px] font-extrabold tracking-tight text-slate-900 uppercase whitespace-nowrap truncate"
          style={{ fontFamily: 'Space Grotesk, sans-serif' }}
        >
          SMART CHOICE MARKETPLACE
        </h1>
      </header>

      {showLiveShopMap && (() => {
        const centerCoords = resolveEntityCoords({
          countryCode: selectedCountry.code,
          countryName: selectedCountry.name,
        });
        const sellerPins: ServiceMapPinItem[] =
          countrySellers.length > 0
            ? countrySellers.map((seller, idx) => {
                const coords = resolveEntityCoords({
                  lat: seller.lat,
                  lng: seller.lng,
                  liveLocation: seller.registrationProfile?.liveLocation,
                  mapPin: seller.registrationProfile?.mapPin,
                  countryCode: selectedCountry.code,
                  countryName: selectedCountry.name,
                  city: seller.city,
                  area: seller.area,
                  offsetIndex: idx,
                });
                return {
                  id: seller.id,
                  label: seller.name,
                  subtitle: seller.area || seller.city || selectedCountry.name,
                  lat: coords.lat,
                  lng: coords.lng,
                  isOnline: seller.online,
                };
              })
            : [
                {
                  id: `mkt-hub-${selectedCountry.code}`,
                  label: `${selectedCountry.name} Marketplace Hub`,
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
              title={`Marketplace Live Google Map (${selectedCountry.name})`}
              pins={sellerPins}
              centerCoords={centerCoords}
              region={selectedCountry.code}
              heightClass="h-52"
            />
          </div>
        );
      })()}

      {/* Embedded Smart Choice Marketplace */}
      <div className="relative flex-1 min-h-0 w-full bg-[#f7f9fb] overflow-hidden">
        {!isFrameLoaded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-[#f7f9fb] text-slate-900">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-700 animate-pulse">
              <span className="material-symbols-outlined text-[24px]">storefront</span>
            </div>
            <div className="text-xs font-bold tracking-wide text-slate-700">
              Opening Smart Choice Marketplace...
            </div>
          </div>
        )}
        <iframe
          ref={iframeRef}
          onLoad={() => {
            setIsFrameLoaded(true);
            try {
              iframeRef.current?.contentWindow?.postMessage(
                {
                  type: 'SC_SYNC_DELIVERY_CHARGE',
                  deliveryFee: adminMarketplaceDeliveryFee,
                },
                '*'
              );
              iframeRef.current?.contentWindow?.postMessage(
                {
                  type: 'SC_MKT_SYNC_USER_PROFILE',
                  profile: {
                    name: activeCustomerName,
                    email: activeCustomerEmail,
                    phone: activeCustomerMobile,
                  },
                },
                '*'
              );
              window.dispatchEvent(new CustomEvent('sc-sync-translation'));
            } catch {
              // ignore
            }
          }}
          src="/assets/aistudio/SmartChoiceMarketplace_ac10d379.html"
          title="Smart Choice Marketplace"
          className="absolute inset-0 w-full h-full border-0 bg-[#f7f9fb] block"
          allow="camera; microphone; geolocation; clipboard-write"
        />
      </div>

      {showMktOrdersDrawer && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowMktOrdersDrawer(false)}
        >
          <div
            className="w-full sm:max-w-lg bg-slate-50 rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[88dvh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0F172A] text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold truncate">
                  Marketplace Orders &amp; Delivery Boy Status
                </h3>
                <p className="text-[11px] text-slate-300 truncate">
                  Exact assigned Delivery Boy details + Connect available rider
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMktOrdersDrawer(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {marketplaceOrders.length === 0 ? (
                <div className="rounded-xl bg-white border border-slate-200 p-6 text-center text-xs text-slate-500">
                  No Marketplace orders placed yet in {selectedCountry.name}.
                </div>
              ) : (
                marketplaceOrders.map((ord) => {
                  const disp = deliveryStore.dispatchOrders[ord.id];
                  const hasRider = Boolean(
                    (disp?.assignedRiderId && disp.stage !== 'awaiting_store') ||
                      (ord.assignedRiderId && ord.deliveryDispatchStatus && ord.deliveryDispatchStatus !== 'awaiting_store')
                  );
                  return (
                    <div
                      key={ord.id}
                      className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2.5 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 truncate">
                            #{ord.id} · {ord.partnerName}
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">
                            {ord.summary}
                          </div>
                        </div>
                        <span className="text-xs font-extrabold text-emerald-700 shrink-0">
                          {formatPrice(ord.amount)}
                        </span>
                      </div>

                      <CustomerAssignedRiderCard
                        orderId={ord.id}
                        serviceOrder={ord}
                        fulfillmentType={ord.fulfillmentType || 'delivery'}
                        bookingStatus={ord.bookingStatus}
                        onOpenGroupChat={(oid) => {
                          setShowMktOrdersDrawer(false);
                          setMktChatOrderId(oid);
                          setMktGroupChatOpen(true);
                        }}
                        compact
                      />

                      {!hasRider && ord.bookingStatus !== 'completed' && ord.bookingStatus !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = connectOrderToAvailableDeliveryBoys({
                              orderId: ord.id,
                              sourceServiceId: 'marketplace',
                              storePartnerId: ord.partnerId,
                              storeName: ord.partnerName,
                              customerId: session.customer?.id,
                              customerName: ord.customerName || activeCustomerName,
                              customerPhone: ord.customerPhone || activeCustomerMobile,
                              customerAddress: ord.customerAddress || selectedCountry.name,
                              countryCode: ord.countryCode || selectedCountry.code,
                              summary: ord.summary,
                              orderTotal: ord.amount,
                              paymentMethod: ord.paymentMethod,
                            });
                            onOrderConfirmed(res.message);
                          }}
                          className="w-full py-2 px-3 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            delivery_dining
                          </span>
                          <span>Connect Delivery Boy (Notify Available Riders)</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setInvoiceBill({
                            orderId: ord.id,
                            serviceId: 'marketplace',
                            customerName: ord.customerName || activeCustomerName,
                            customerPhone: ord.customerPhone || activeCustomerMobile,
                            customerAddress: ord.customerAddress || selectedCountry.name,
                            partnerName: ord.partnerName || defaultSellerName,
                            riderName: disp?.assignedRiderName || ord.assignedRiderName,
                            createdAt: ord.createdAt,
                            status: ord.flowStageLabel || (ord.bookingStatus || 'pending').toUpperCase(),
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
                        className="w-full py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">receipt_long</span>
                        <span>Bill / Print Invoice</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {mktGroupChatOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setMktGroupChatOpen(false)}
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
                <span>Order Chat</span>
              </div>
              <button
                type="button"
                onClick={() => setMktGroupChatOpen(false)}
                className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <OrderGroupChatView
                viewerRole="customer"
                viewerId={session.customer?.id || session.customer?.email || 'customer'}
                viewerName={activeCustomerName || 'Customer'}
                serviceFilter="marketplace"
                initialOrderId={mktChatOrderId}
                inModal
                fallbackRooms={marketplaceOrders.map((ord) => {
                  const disp = deliveryStore.dispatchOrders[ord.id];
                  return {
                    orderId: ord.id,
                    serviceId: 'marketplace',
                    customerName: ord.customerName || activeCustomerName || 'Customer',
                    customerPhone: ord.customerPhone || activeCustomerMobile,
                    customerPhoto: ord.customerPhoto || activeCustomerPhoto,
                    partnerId: ord.partnerId || disp?.storePartnerId,
                    partnerName: ord.partnerName || disp?.storeName || defaultSellerName,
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
      <ServiceWalletProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        serviceId={service.id}
        serviceTitle={service.title}
        headerTitle="SMART CHOICE MARKETPLACE — Profile"
        session={session}
        onNotify={onOrderConfirmed}
        profileTopSection={
          <div className="space-y-3">
            {/* 1. My Profile & QR Code */}
            <section className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-white border border-indigo-200 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[32px] text-slate-900">
                    qr_code_2
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-indigo-950 truncate">
                    My Profile &amp; QR Code
                  </div>
                  <div className="text-[11px] font-mono font-bold text-indigo-700 truncate">
                    SC-{(session.customer?.id || activeCustomerName || 'MEMBER').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}
                  </div>
                  <div className="text-[10px] text-indigo-900/75 truncate">
                    {selectedCountry.flag} {selectedCountry.name} · Verified Member
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsProfileModalOpen(false);
                  setMktChatOrderId(marketplaceOrders[0]?.id || null);
                  setMktGroupChatOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-900 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[15px] text-[#FF6B35]">forum</span>
                <span>Chat{mktUnreadChatCount > 0 ? ` (${mktUnreadChatCount})` : ''}</span>
              </button>
            </section>

            {/* 2. My Orders (Moved from top bar into Profile) */}
            <section className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[19px] text-emerald-700">
                    shopping_bag
                  </span>
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                    My Orders ({marketplaceOrders.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileModalOpen(false);
                    setShowMktOrdersDrawer(true);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  View All Orders
                </button>
              </div>
              {marketplaceOrders.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No Marketplace orders placed yet in {selectedCountry.name}.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {marketplaceOrders.slice(0, 3).map((ord) => (
                    <div
                      key={ord.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          #{ord.id} · {ord.partnerName}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">{ord.summary}</div>
                      </div>
                      <span className="font-extrabold text-emerald-700 shrink-0 tabular-nums">
                        {formatPrice(ord.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 3. My Referral Header (pairs directly with Referral card below) */}
            <div className="px-1 text-[11px] font-extrabold uppercase tracking-wide text-amber-800">
              My Referral — Invite &amp; Earn AED 20 &amp; My Wallet Balance
            </div>
          </div>
        }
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
