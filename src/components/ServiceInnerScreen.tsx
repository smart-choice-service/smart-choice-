import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SubAppMenuButton } from './SubAppMenuButton';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { CountryItem } from '../data/countriesData';
import { getCitiesForCountry } from '../data/countryCityAreasData';
import { ServiceCatalogItem, ServiceItem } from '../data/servicesData';
import {
  getApprovedProvidersForService,
  type AdminProviderRecord,
  useBalanceVisibilityControl,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import { getNewBusinessPromoStatus, sortWithSevenDayTop } from '../utils/newBusinessPromo';
import {
  setPartnerNotificationsEnabled,
  usePartnerPortal,
} from '../utils/partnerPortalStore';
import { AuthSession, getAuthSession, getPartnerAccounts } from '../utils/authStorage';
import { auth } from '../firebase';
import {
  getNotificationModeForService,
  playIncomingAlertForService,
  silencePartnerOrderRing,
  syncPartnerOrderRingLoop,
} from '../utils/notificationSound';
import {
  buildPartnerIdAliasSet,
  doesPendingOrderMatchPartner,
  findLatestUnalertedPendingOrder,
  getPartnerCoordinatesForKmCheck,
  hydratePartnerRegistrationsFromServer,
  hydrateServiceOrdersFromServer,
  markPartnerOrderAlerted,
  resolveAssignedPartner,
  subscribeIncomingServiceOrders,
} from '../utils/realtimeOrderSync';
import {
  acceptFinanceOrder,
  ALL_SERVICE_IDS,
  type AppServiceId,
  BOOKINGS_SYNCED_EVENT,
  cancelFinanceOrder,
  type CustomerBookingStatusInfo,
  ensureCountryPartnerAvailabilityWithServer,
  getServiceFinanceState,
  recordServiceOrderToFinanceLedger,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import {
  extractCityFromText,
  getCustomerOrdersCountryBanner,
  getShowingOrdersForCountryBanner,
  isSameCountry,
  normalizeCountryIso,
} from '../utils/countryMatching';
import {
  reconcileSuperAppCustomerWallet,
  SUPERAPP_WALLET_UPDATED_EVENT,
  type SuperAppWalletTx,
} from '../utils/customerWalletLedger';
import { SERVICE_ORDERS_STORAGE_KEY, StoredServiceOrder } from './AppSecondaryTabs';
import { CompanyPaymentBanner } from './CompanyPaymentBanner';
import { CountrySelector } from './CountrySelector';
import { CustomerRangeDebugBanner } from './CustomerRangeDebugBanner';
import {
  BookingDecisionBadge,
  type BookingStatusFilter,
  BookingStatusFilterBar,
} from './CustomerBookingsStatusSection';
import { CustomerBonusReferralCard } from './CustomerBonusReferralCard';
import { CustomerPaymentProofBox } from './CustomerPaymentProofBox';
import { PartnerAccountShell } from './PartnerAccountShell';
import { AppUpdateNotificationCard } from './PWAStatusBar';
import { ResilientImage } from './ResilientImage';
import { activateDeliveryBoyFirestoreSync } from '../utils/deliveryBoyStore';
import { getHomeTranslation } from '../utils/homeTranslations';

const EatsScreen = lazy(() =>
  import('./EatsScreen').then((m) => ({ default: m.EatsScreen }))
);
const HomeServicesScreen = lazy(() =>
  import('./homeservice/HomeServicesScreen').then((m) => ({ default: m.HomeServicesScreen }))
);
const MarketplaceScreen = lazy(() =>
  import('./MarketplaceScreen').then((m) => ({ default: m.MarketplaceScreen }))
);
const MartScreen = lazy(() =>
  import('./MartScreen').then((m) => ({ default: m.MartScreen }))
);
const SmartDriveScreen = lazy(() =>
  import('./SmartDriveScreen').then((m) => ({ default: m.SmartDriveScreen }))
);
const SpaCenterHomeScreen = lazy(() =>
  import('./SpaCenterHomeScreen').then((m) => ({ default: m.SpaCenterHomeScreen }))
);
const TaxiServiceScreen = lazy(() =>
  import('./TaxiServiceScreen').then((m) => ({ default: m.TaxiServiceScreen }))
);
const DeliveryBoyDashboard = lazy(() =>
  import('./DeliveryBoyDashboard').then((m) => ({ default: m.DeliveryBoyDashboard }))
);
import {
  LocationPinCard,
  MultiPinServiceMapCard,
  resolveEntityCoords,
  type ServiceMapPinItem,
  useGoogleMapsClientConfig,
} from './GoogleMapsWidgets';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';
import { WalletAddFundsModal, WalletTopUpHistoryList } from './WalletAddFundsModal';
import type { ServiceBillData } from '../utils/pdfGenerator';

interface ServiceInnerScreenProps {
  service: ServiceItem;
  session: AuthSession;
  onBack: () => void;
  onLogout?: () => void;
  onCountryChange: (country: CountryItem) => void;
  onOrderConfirmed: (message: string) => void;
}

interface PlacedOrder {
  id: string;
  itemsSummary: string;
  address: string;
  total: number;
  timestamp: string;
  status?: string;
  cancelledBy?: 'customer' | 'partner' | 'admin';
  cancelReason?: string;
  orderPhoto?: string;
  customerPhoto?: string;
}

function getStandardOrderStatusInfo(order: PlacedOrder): CustomerBookingStatusInfo {
  const s = (order.status || 'Pending').toLowerCase();
  if (s === 'cancelled' || s === 'rejected') {
    const actor =
      order.cancelledBy === 'customer'
        ? 'Cancelled by you'
        : order.cancelledBy === 'admin'
          ? 'Cancelled by Support'
          : order.cancelledBy === 'partner'
            ? 'Booking declined'
            : 'Booking cancelled';
    return {
      status: 'cancelled',
      label: 'Cancelled',
      shortLabel: 'Cancelled',
      subLabel: order.cancelReason ? `${actor} — ${order.cancelReason}` : actor,
      tone: 'red',
      isAccepted: false,
      isCancelled: true,
      isPending: false,
      isCompleted: false,
      cancelledBy: order.cancelledBy,
      cancelReason: order.cancelReason,
    };
  }
  if (s === 'completed' || s === 'delivered') {
    return {
      status: 'completed',
      label: 'Completed',
      shortLabel: 'Completed',
      subLabel: 'Service completed',
      tone: 'emerald',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: true,
    };
  }
  if (s === 'accepted' || s === 'confirmed') {
    return {
      status: 'accepted',
      label: 'Accepted',
      shortLabel: 'Accepted',
      subLabel: 'Booking confirmed',
      tone: 'emerald',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: false,
    };
  }
  return {
    status: 'pending',
    label: 'Pending Acceptance',
    shortLabel: 'Pending',
    subLabel: 'Waiting for booking confirmation',
    tone: 'amber',
    isAccepted: false,
    isCancelled: false,
    isPending: true,
    isCompleted: false,
  };
}

const DELIVERY_SERVICE_FEE = 20.0;

function ScreenLoadingFallbackView() {
  const { language } = useGlobalCurrency();
  const ht = getHomeTranslation(language);
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-950 text-white">
      <div className="w-8 h-8 rounded-full border-2 border-orange-500 border-t-transparent animate-spin" />
      <span className="text-xs font-semibold text-slate-300">{ht.loadingService}</span>
    </div>
  );
}

const ScreenLoadingFallback = <ScreenLoadingFallbackView />;

export function ServiceInnerScreen({
  service,
  session,
  onBack,
  onLogout,
  onCountryChange,
  onOrderConfirmed,
}: ServiceInnerScreenProps) {
  useEffect(() => {
    if (service.id === 'delivery') {
      activateDeliveryBoyFirestoreSync();
    }
  }, [service.id]);

  if (service.id === 'eats') {
    return (
      <Suspense fallback={ScreenLoadingFallback}>
        <EatsScreen
          service={service}
          session={session}
          onBack={onBack}
          onCountryChange={onCountryChange}
          onOrderConfirmed={onOrderConfirmed}
        />
      </Suspense>
    );
  }

  if (service.id === 'drive') {
    return (
      <Suspense fallback={ScreenLoadingFallback}>
        <SmartDriveScreen
          service={service}
          session={session}
          onBack={onBack}
          onCountryChange={onCountryChange}
          onOrderConfirmed={onOrderConfirmed}
        />
      </Suspense>
    );
  }

  if (service.id === 'spa') {
    return (
      <Suspense fallback={ScreenLoadingFallback}>
        <SpaCenterHomeScreen
          service={service}
          session={session}
          onBack={onBack}
          onCountryChange={onCountryChange}
          onOrderConfirmed={onOrderConfirmed}
        />
      </Suspense>
    );
  }

  if (service.id === 'marketplace') {
    return (
      <Suspense fallback={ScreenLoadingFallback}>
        <MarketplaceScreen
          service={service}
          session={session}
          onBack={onBack}
          onCountryChange={onCountryChange}
          onOrderConfirmed={onOrderConfirmed}
        />
      </Suspense>
    );
  }

  if (service.id === 'mart') {
    return (
      <Suspense fallback={ScreenLoadingFallback}>
        <MartScreen
          service={service}
          session={session}
          onBack={onBack}
          onCountryChange={onCountryChange}
          onOrderConfirmed={onOrderConfirmed}
        />
      </Suspense>
    );
  }

  if (service.id === 'homeservices') {
    return (
      <Suspense fallback={ScreenLoadingFallback}>
        <HomeServicesScreen
          service={service}
          session={session}
          onBack={onBack}
          onCountryChange={onCountryChange}
          onOrderConfirmed={onOrderConfirmed}
        />
      </Suspense>
    );
  }

  if (service.id === 'taxi') {
    return (
      <Suspense fallback={ScreenLoadingFallback}>
        <TaxiServiceScreen
          service={service}
          session={session}
          onBack={onBack}
          onCountryChange={onCountryChange}
          onOrderConfirmed={onOrderConfirmed}
        />
      </Suspense>
    );
  }

  if (service.id === 'delivery') {
    return (
      <Suspense fallback={ScreenLoadingFallback}>
        <DeliveryBoyDashboard
          service={service}
          session={session}
          onBack={onBack}
          onLogout={onLogout}
          onCountryChange={onCountryChange}
          onOrderConfirmed={onOrderConfirmed}
        />
      </Suspense>
    );
  }

  return (
    <StandardServiceScreen
      service={service}
      session={session}
      onBack={onBack}
      onCountryChange={onCountryChange}
      onOrderConfirmed={onOrderConfirmed}
    />
  );
}

function StandardServiceScreen({
  service,
  session,
  onBack,
  onOrderConfirmed,
}: ServiceInnerScreenProps) {
  const {
    selectedCountry,
    selectedCurrency,
    selectedFlag,
    isCountryLocked,
    setGlobalCountry,
    lockedMessage,
    notifyLockedCountry,
    formatPrice,
    language,
  } = useGlobalCurrency();
  const { panel } = useSuperAdminPanel();
  const portal = usePartnerPortal();
  const finance = useServiceFinance();

  const approvedServiceProviders = useMemo(() => {
    const validIds: Array<AdminProviderRecord['serviceId']> = [
      'spa',
      'drive',
      'eats',
      'marketplace',
      'homeservices',
      'mart',
    ];
    if (!validIds.includes(service.id as AdminProviderRecord['serviceId'])) return [];
    return getApprovedProvidersForService(
      panel.providers,
      service.id as AdminProviderRecord['serviceId'],
      selectedCountry.code
    );
  }, [panel.providers, service.id, selectedCountry.code]);

  const countryCatalog = useMemo(() => {
    const activeCode = (selectedCountry.code || 'AE').trim().toUpperCase();
    const baseItems = service.catalog.filter((item) => {
      const ov = panel.itemOverrides[item.id];
      if (ov?.available === false) return false;
      const itemCountry = (ov?.countryCode || item.countryCode || '').trim().toUpperCase();
      if (itemCountry && itemCountry !== activeCode) return false;
      return true;
    });

    const portalRaw = portal.catalogByService[service.id as keyof typeof portal.catalogByService] || [];
    const portalItems: ServiceCatalogItem[] = portalRaw
      .filter(
        (item) =>
          item.available !== false &&
          (!item.countryCode || item.countryCode.trim().toUpperCase() === activeCode)
      )
      .map((item) => {
        const disc = Number(item.discountPct || 0);
        const finalPrice =
          disc > 0 ? Math.round(item.price * (1 - disc / 100) * 100) / 100 : item.price;
        return {
          id: item.id,
          category: item.category || service.highlights[0] || 'Featured',
          name: item.name,
          description:
            item.details ||
            item.offerText ||
            `${item.serviceTime ? `${item.serviceTime} · ` : ''}${item.durationLabel || service.eta}`,
          eta: item.durationLabel || service.eta,
          rating: '5.0',
          priceAmount: finalPrice,
          iconName: service.iconName,
          countryCode: item.countryCode,
          createdAt: item.createdAt,
          featuredUntil: item.featuredUntil,
        };
      });

    return sortWithSevenDayTop([...portalItems, ...baseItems], (item) => item);
  }, [service.catalog, service.id, service.highlights, service.eta, service.iconName, panel.itemOverrides, portal.catalogByService, selectedCountry.code]);

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [quantities, setQuantities] = useState<Record<string, number>>(() => {
    const first = countryCatalog[0];
    return first ? { [first.id]: 1 } : {};
  });
  const [address, setAddress] = useState(() => {
    const firstCity = getCitiesForCountry(selectedCountry.code)[0]?.name || selectedCountry.name;
    return `${firstCity}, ${selectedCountry.name}`;
  });
  const [notes, setNotes] = useState('');
  const [activeView, setActiveView] = useState<'catalog' | 'orders' | 'wallet'>('catalog');
  const stdViewHistRef = useRef<Array<'catalog' | 'orders' | 'wallet'>>([]);
  const stdLastViewRef = useRef<'catalog' | 'orders' | 'wallet'>('catalog');
  const stdSkipHistRef = useRef(false);
  useEffect(() => {
    if (stdLastViewRef.current !== activeView) {
      if (!stdSkipHistRef.current) {
        const prev = stdLastViewRef.current;
        if (stdViewHistRef.current[stdViewHistRef.current.length - 1] !== prev) {
          stdViewHistRef.current = [...stdViewHistRef.current.slice(-19), prev];
        }
      }
      stdSkipHistRef.current = false;
      stdLastViewRef.current = activeView;
    }
  }, [activeView]);
  const [showProvidersMap, setShowProvidersMap] = useState(false);
  const [expandedOrderMapId, setExpandedOrderMapId] = useState<string | null>(null);
  const mapsConfig = useGoogleMapsClientConfig();
  const [checkoutPin, setCheckoutPin] = useState<{ lat: number; lng: number } | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);
  const checkoutLockRef = useRef(false);
  useEffect(() => {
    void hydratePartnerRegistrationsFromServer({ summary: true });
  }, []);
  const stdBackRef = useRef({
    activeView,
    showProvidersMap,
    expandedOrderMapId,
    isPartner: Boolean(session.activeRole === 'partner' && session.partnersByService[service.id]),
  });
  stdBackRef.current = {
    activeView,
    showProvidersMap,
    expandedOrderMapId,
    isPartner: Boolean(session.activeRole === 'partner' && session.partnersByService[service.id]),
  };

  const handleStdBack = useCallback(() => {
    const st = stdBackRef.current;
    if (st.showProvidersMap) {
      setShowProvidersMap(false);
      return;
    }
    if (st.expandedOrderMapId) {
      setExpandedOrderMapId(null);
      return;
    }
    while (stdViewHistRef.current.length > 0) {
      const prev = stdViewHistRef.current.pop();
      if (prev && prev !== st.activeView) {
        stdSkipHistRef.current = true;
        setActiveView(prev);
        return;
      }
    }
    if (st.activeView !== 'catalog') {
      stdSkipHistRef.current = true;
      setActiveView('catalog');
      return;
    }
    onBack();
  }, [onBack]);

  useEffect(() => {
    const onHwBack = (e: Event) => {
      if (stdBackRef.current.isPartner) return;
      e.preventDefault();
      handleStdBack();
    };
    window.addEventListener('sc-hardware-back', onHwBack);
    return () => window.removeEventListener('sc-hardware-back', onHwBack);
  }, [handleStdBack]);
  const balanceVisibility = useBalanceVisibilityControl();
  const [walletBalance, setWalletBalance] = useState<number>(() => reconcileSuperAppCustomerWallet(service.id).balance);
  const [walletTxs, setWalletTxs] = useState<SuperAppWalletTx[]>(() => reconcileSuperAppCustomerWallet(service.id).txs);
  const [customTopUp, setCustomTopUp] = useState('');
  const [isAddFundsOpen, setIsAddFundsOpen] = useState(false);

  useEffect(() => {
    const syncWallet = () => {
      const rec = reconcileSuperAppCustomerWallet(service.id);
      setWalletBalance(rec.balance);
      setWalletTxs(rec.txs);
    };
    syncWallet();
    window.addEventListener(SUPERAPP_WALLET_UPDATED_EVENT, syncWallet);
    window.addEventListener('storage', syncWallet);
    return () => {
      window.removeEventListener(SUPERAPP_WALLET_UPDATED_EVENT, syncWallet);
      window.removeEventListener('storage', syncWallet);
    };
  }, [service.id]);

  const handleOpenAddFunds = () => {
    setIsAddFundsOpen(true);
  };
  const [statusFilter, setStatusFilter] = useState<BookingStatusFilter>('all');
  const [incomingStdAlert, setIncomingStdAlert] = useState<{
    id: string;
    customerName: string;
    summary: string;
    amount: number;
    partnerEarningAmount: number;
    orderPhoto?: string;
    customerPhoto?: string;
  } | null>(null);
  const [localPlacedOrders, setPlacedOrders] = useState<PlacedOrder[]>(() => {
    try {
      const raw = localStorage.getItem(SERVICE_ORDERS_STORAGE_KEY);
      if (!raw) return [];
      const all = JSON.parse(raw) as StoredServiceOrder[];
      return all
        .filter((o) => o.serviceId === service.id)
        .map((o) => ({
          id: o.id,
          itemsSummary: o.itemsSummary,
          address: o.address,
          total: o.total,
          timestamp: o.timestamp,
          status: o.status || 'Pending',
          cancelledBy: o.cancelledBy,
          cancelReason: o.cancelReason,
        }));
    } catch {
      return [];
    }
  });

  const placedOrders = useMemo<PlacedOrder[]>(() => {
    const byId = new Map<string, PlacedOrder>();
    for (const o of localPlacedOrders) {
      byId.set(o.id, o);
    }
    for (const fo of finance.orders) {
      if ((fo.rawServiceId || fo.serviceId) !== service.id) continue;
      const mappedStatus =
        fo.bookingStatus === 'cancelled'
          ? 'Cancelled'
          : fo.bookingStatus === 'completed' || fo.flowStageIndex >= 3
            ? 'Completed'
            : fo.bookingStatus === 'accepted' || fo.flowStageIndex >= 1
              ? 'Accepted'
              : 'Pending';
      byId.set(fo.id, {
        id: fo.id,
        itemsSummary: fo.summary || `${service.title} Order`,
        address: fo.customerAddress || 'Service Address',
        total: fo.amount,
        timestamp: fo.createdAt || 'Just now',
        status: mappedStatus,
        cancelledBy: fo.cancelledBy,
        cancelReason: fo.cancelReason,
      });
    }
    return Array.from(byId.values());
  }, [localPlacedOrders, finance.orders, service.id, service.title]);

  useEffect(() => {
    const reloadOrders = () => {
      try {
        const raw = localStorage.getItem(SERVICE_ORDERS_STORAGE_KEY);
        if (!raw) return;
        const all = JSON.parse(raw) as StoredServiceOrder[];
        setPlacedOrders(
          all
            .filter((o) => o.serviceId === service.id)
            .map((o) => ({
              id: o.id,
              itemsSummary: o.itemsSummary,
              address: o.address,
              total: o.total,
              timestamp: o.timestamp,
              status: o.status || 'Pending',
              cancelledBy: o.cancelledBy,
              cancelReason: o.cancelReason,
            }))
        );
      } catch {
        // ignore storage errors
      }
    };

    const checkPendingStdForPartner = () => {
      const liveAuth = getAuthSession();
      const activePartner = liveAuth.partnersByService?.[service.id];
      const partnerActiveNow =
        liveAuth.activeRole === 'partner' && Boolean(activePartner);
      if (!partnerActiveNow) return;
      const partnerCountryIso = normalizeCountryIso(
        activePartner?.countryCode || selectedCountry.code,
        'AE'
      );
      const scopeKey = `${service.id}:${activePartner?.id || 'partner'}`;
      const serviceOrders = getServiceFinanceState().orders.filter(
        (o) =>
          (o.rawServiceId || o.serviceId) === service.id &&
          isSameCountry(o.countryCode || o.orderCountry, partnerCountryIso)
      );
      const unalerted = findLatestUnalertedPendingOrder(
        serviceOrders,
        [service.id],
        scopeKey,
        partnerCountryIso,
        activePartner?.id
      );
      if (unalerted) {
        markPartnerOrderAlerted(scopeKey, unalerted.id);
        if (activePartner?.id) {
          setPartnerNotificationsEnabled(service.id, activePartner.id, true);
        }
        playIncomingAlertForService({ orderId: unalerted.id, serviceId: service.id });
        setIncomingStdAlert({
          id: unalerted.id,
          customerName: unalerted.customerName || 'Customer',
          summary: unalerted.summary || `${service.title} Order`,
          amount: unalerted.amount,
          partnerEarningAmount: unalerted.partnerEarningAmount,
        });
        onOrderConfirmed(
          `Naya ${service.title} Order #${unalerted.id} (${unalerted.customerName}) — ${unalerted.summary}`
        );
      }
    };

    void hydrateServiceOrdersFromServer({ notifyNew: true }).then(() => {
      checkPendingStdForPartner();
    });
    checkPendingStdForPartner();

    const onFinUpdated = () => {
      reloadOrders();
      checkPendingStdForPartner();
    };
    window.addEventListener(BOOKINGS_SYNCED_EVENT, reloadOrders);
    window.addEventListener('sc-service-finance-updated', onFinUpdated);
    window.addEventListener('storage', reloadOrders);

    const unsubscribe = subscribeIncomingServiceOrders((ev) => {
      const ord = ev.order;
      if (!ord) return;
      if ((ord.rawServiceId || ord.serviceId) !== service.id) return;
      if (ev.type === 'created' && ord.bookingStatus !== 'cancelled') {
        const liveAuth = getAuthSession();
        const activePartner = liveAuth.partnersByService?.[service.id];
        const partnerActiveNow =
          liveAuth.activeRole === 'partner' && Boolean(activePartner);
        if (partnerActiveNow) {
          const partnerCountryIso = normalizeCountryIso(
            activePartner?.countryCode || selectedCountry.code,
            'AE'
          );
          const matchedStdAcc = activePartner?.id
            ? getPartnerAccounts().find(
                (a) =>
                  a.id === activePartner.id ||
                  a.partnerUid === activePartner.id ||
                  a.aliases?.includes(activePartner.id)
              )
            : undefined;
          const stdAliases = Array.from(
            buildPartnerIdAliasSet(activePartner?.id, [
              auth.currentUser?.uid,
              matchedStdAcc?.id,
              matchedStdAcc?.partnerUid,
              ...(matchedStdAcc?.aliases || []),
            ])
          );
          const pCoords = getPartnerCoordinatesForKmCheck(activePartner, partnerCountryIso);
          if (
            !doesPendingOrderMatchPartner(ord, {
              serviceIds: [service.id],
              partnerCountryCode: partnerCountryIso,
              partnerId: activePartner?.id,
              partnerAliases: stdAliases,
              partnerCoords: pCoords,
              partnerCity: pCoords?.city || activePartner?.partnerCity,
            })
          ) {
            return;
          }
          const scopeKey = `${service.id}:${activePartner?.id || 'partner'}`;
          markPartnerOrderAlerted(scopeKey, ord.id);
          if (activePartner?.id) {
            setPartnerNotificationsEnabled(service.id, activePartner.id, true);
          }
          playIncomingAlertForService({ orderId: ord.id, serviceId: service.id });
          setIncomingStdAlert({
            id: ord.id,
            customerName: ord.customerName || 'Customer',
            summary: ord.summary || `${service.title} Order`,
            amount: ord.amount,
            partnerEarningAmount: ord.partnerEarningAmount,
          });
          onOrderConfirmed(
            `Naya ${service.title} Order #${ord.id} (${ord.customerName}) — ${ord.summary}`
          );
        }
      }
    });

    return () => {
      window.removeEventListener(BOOKINGS_SYNCED_EVENT, reloadOrders);
      window.removeEventListener('sc-service-finance-updated', onFinUpdated);
      window.removeEventListener('storage', reloadOrders);
      unsubscribe();
    };
  }, [service.id, service.title, onOrderConfirmed]);

  const categories = useMemo(() => ['All', ...service.highlights], [service.highlights]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'All') return countryCatalog;
    return countryCatalog.filter((item) => item.category === selectedCategory);
  }, [countryCatalog, selectedCategory]);

  const cartLines = useMemo(() => {
    return countryCatalog
      .map((item) => ({ item, qty: quantities[item.id] ?? 0 }))
      .filter((entry) => entry.qty > 0);
  }, [countryCatalog, quantities]);

  const subtotal = useMemo(() => {
    return cartLines.reduce((sum, entry) => sum + entry.item.priceAmount * entry.qty, 0);
  }, [cartLines]);

  const totalBill = cartLines.length > 0 ? subtotal + DELIVERY_SERVICE_FEE : 0;

  const partnerSession =
    session.activeRole === 'partner' ? session.partnersByService[service.id] : undefined;

  useEffect(() => {
    if (session.activeRole !== 'partner' || !partnerSession) {
      syncPartnerOrderRingLoop('standard-service-partner', []);
      return;
    }
    const pKey = `${service.id}::${partnerSession.id}`;
    const pNormKey = `${service.id === 'taxi' ? 'drive' : service.id}::${partnerSession.id}`;
    const isOnlineNow =
      (portal.shopOpenByKey[pKey] ?? portal.shopOpenByKey[pNormKey] ?? true) !== false;
    const soundOn =
      (portal.notificationsByKey[pKey] ?? portal.notificationsByKey[pNormKey] ?? true) !== false;
    if (!isOnlineNow || !soundOn) {
      syncPartnerOrderRingLoop('standard-service-partner', []);
      return;
    }
    const partnerCountryIso = normalizeCountryIso(
      partnerSession.countryCode || selectedCountry.code,
      'AE'
    );
    const matchedStdAcc = getPartnerAccounts().find(
      (a) =>
        a.id === partnerSession.id ||
        a.partnerUid === partnerSession.id ||
        a.aliases?.includes(partnerSession.id)
    );
    const stdAliases = Array.from(
      buildPartnerIdAliasSet(partnerSession.id, [
        auth.currentUser?.uid,
        matchedStdAcc?.id,
        matchedStdAcc?.partnerUid,
        ...(matchedStdAcc?.aliases || []),
      ])
    );
    const pCoords = getPartnerCoordinatesForKmCheck(partnerSession, partnerCountryIso);
    const mode = getNotificationModeForService(service.id);
    const pendingStdTargets = finance.orders
      .filter((ord) =>
        doesPendingOrderMatchPartner(ord, {
          serviceIds: [service.id],
          partnerCountryCode: partnerCountryIso,
          partnerId: partnerSession.id,
          partnerAliases: stdAliases,
          partnerCoords: pCoords,
          partnerCity: pCoords?.city || partnerSession.partnerCity,
        })
      )
      .map((ord) => ({ id: ord.id, mode }));
    syncPartnerOrderRingLoop('standard-service-partner', pendingStdTargets);
  }, [
    session.activeRole,
    partnerSession,
    service.id,
    selectedCountry.code,
    finance.orders,
    portal.shopOpenByKey,
    portal.notificationsByKey,
  ]);

  useEffect(() => () => syncPartnerOrderRingLoop('standard-service-partner', []), []);

  const updateItemQty = (item: ServiceCatalogItem, delta: number) => {
    setQuantities((prev) => {
      const current = prev[item.id] ?? 0;
      const next = Math.max(0, current + delta);
      return { ...prev, [item.id]: next };
    });
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartLines.length === 0 || checkoutLockRef.current) return;
    checkoutLockRef.current = true;
    try {
      const normalizedFinanceId: AppServiceId = ALL_SERVICE_IDS.includes(service.id as AppServiceId)
        ? (service.id as AppServiceId)
        : 'eats';
      const availability = await ensureCountryPartnerAvailabilityWithServer({
        serviceId: service.id,
        countryCode: session.customer?.countryCode || selectedCountry.code,
        address: address.trim(),
        customerLat: checkoutPin?.lat,
        customerLng: checkoutPin?.lng,
        preferredPartnerId: partnerSession?.id,
        preferredPartnerName: partnerSession?.name || `${service.title} Partner`,
      });
      if (!availability.matched) {
        onOrderConfirmed(availability.message);
        return;
      }

      const summary = cartLines.map((l) => `${l.qty}x ${l.item.name}`).join(', ');
      const resolvedItemPhotos = cartLines
        .map((l) => ({
          name: l.item.name,
          photoUrl: l.item.imageUrl || service.imageUrl || '',
          qty: l.qty,
        }))
        .filter((x) => Boolean(x.photoUrl));
      const resolvedOrderPhoto =
        cartLines[0]?.item.imageUrl || service.imageUrl || resolvedItemPhotos[0]?.photoUrl;
      const newOrder: PlacedOrder = {
        id: `${service.id.toUpperCase()}-${Math.floor(1000 + Math.random() * 8999)}`,
        itemsSummary: summary,
        address: address.trim() || `${selectedCountry.name}`,
        total: totalBill,
        timestamp: 'Just now',
        status: 'Pending',
        orderPhoto: resolvedOrderPhoto,
        customerPhoto: session.customer?.photoUrl,
      };

      setPlacedOrders((prev) => [newOrder, ...prev]);
      const resolvedStdPartner = resolveAssignedPartner({
        serviceId: service.id,
        preferredPartnerId: availability.partnerId ?? partnerSession?.id,
        preferredPartnerName: availability.partnerName ?? partnerSession?.name ?? `${service.title} Partner`,
        countryCode: availability.countryCode,
        address: newOrder.address,
        customerLat: checkoutPin?.lat,
        customerLng: checkoutPin?.lng,
      });
      recordServiceOrderToFinanceLedger({
        id: newOrder.id,
        serviceId: normalizedFinanceId,
        rawServiceId: service.id,
        serviceName: service.title,
        customerName: session.customer?.name || 'Customer',
        customerPhone: session.customer?.mobile,
        customerPhoto: session.customer?.photoUrl,
        customerAddress: newOrder.address,
        partnerId: resolvedStdPartner.partnerId ?? availability.partnerId ?? partnerSession?.id,
        partnerName: resolvedStdPartner.partnerName || availability.partnerName || partnerSession?.name || `${service.title} Partner`,
        summary: newOrder.itemsSummary,
        orderPhoto: resolvedOrderPhoto,
        itemPhotos: resolvedItemPhotos.length > 0 ? resolvedItemPhotos : undefined,
        amount: newOrder.total,
        paymentMethod: 'Card',
        countryCode: availability.countryCode,
        orderCountry: availability.orderCountry,
        orderCity: extractCityFromText(newOrder.address, availability.countryCode) || undefined,
        customerLat: checkoutPin?.lat,
        customerLng: checkoutPin?.lng,
        hasExplicitLocation: Boolean(checkoutPin),
        meta: { serviceTitle: service.title },
      });
      try {
        const raw = localStorage.getItem(SERVICE_ORDERS_STORAGE_KEY);
        const existing: StoredServiceOrder[] = raw ? (JSON.parse(raw) as StoredServiceOrder[]) : [];
        const storedEntry: StoredServiceOrder = {
          id: newOrder.id,
          serviceId: service.id,
          serviceTitle: service.title,
          itemsSummary: newOrder.itemsSummary,
          address: newOrder.address,
          total: newOrder.total,
          timestamp: newOrder.timestamp,
          status: 'Pending',
        };
        localStorage.setItem(SERVICE_ORDERS_STORAGE_KEY, JSON.stringify([storedEntry, ...existing]));
        window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
      } catch {
        // ignore storage quota errors
      }
      setActiveView('orders');
      onOrderConfirmed(`${service.title} booking placed (${formatPrice(totalBill)}) — waiting for acceptance`);
    } finally {
      checkoutLockRef.current = false;
    }
  };

  const handleCancelStandardOrder = (orderId: string) => {
    const cancelReason = 'Cancelled by Customer';
    setPlacedOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, status: 'Cancelled', cancelledBy: 'customer', cancelReason } : o
      )
    );
    try {
      const raw = localStorage.getItem(SERVICE_ORDERS_STORAGE_KEY);
      const existing: StoredServiceOrder[] = raw ? (JSON.parse(raw) as StoredServiceOrder[]) : [];
      const updated = existing.map((o) =>
        o.id === orderId ? { ...o, status: 'Cancelled', cancelledBy: 'customer' as const, cancelReason } : o
      );
      localStorage.setItem(SERVICE_ORDERS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
    cancelFinanceOrder({ orderId, cancelledBy: 'customer', reason: cancelReason });
    window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
    onOrderConfirmed(`Booking #${orderId} cancelled`);
  };

  if (session.activeRole === 'partner' && partnerSession) {
    return (
      <PartnerAccountShell
        serviceId={service.id}
        serviceTitle={service.title}
        session={session}
        onBack={onBack}
        onOrderConfirmed={onOrderConfirmed}
        theme="dark"
      />
    );
  }

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip flex flex-col bg-[#0a122a] text-on-surface">
      {/* Top Bar with Back -> Main Home & Global Currency */}
      <header className="sticky top-0 z-40 bg-[#050d25] border-b border-outline-variant/40 pt-safe">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <SubAppMenuButton
              currentServiceId={service.id}
              onGoHome={handleStdBack}
              variant="dark"
            />
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-primary-container/20 border border-primary-container/40 flex items-center justify-center text-primary shrink-0">
                <span className="material-symbols-outlined text-[18px]">{service.iconName}</span>
              </div>
              <div className="min-w-0">
                <h1
                  className="text-sm sm:text-base font-bold text-white tracking-tight truncate leading-tight"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  {service.title}
                </h1>
                <div className="text-[10px] text-tertiary truncate">
                  {session.activeRole === 'partner' && partnerSession
                    ? `Partner: ${partnerSession.name}`
                    : service.subtitle}
                </div>
              </div>
            </div>
          </div>

          {isCountryLocked ? (
            <button
              type="button"
              onClick={() => notifyLockedCountry()}
              title={lockedMessage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border bg-surface-container-high border-primary-container/40 text-white text-[11px] font-bold shrink-0 cursor-default"
            >
              <span>{selectedCountry.flag}</span>
              <span className="truncate max-w-[110px]">{selectedCountry.name}</span>
              <span className="text-secondary font-extrabold">{selectedCountry.currency}</span>
              <span className="material-symbols-outlined text-[13px] text-tertiary leading-none">
                lock
              </span>
            </button>
          ) : (
            <CountrySelector
              compact
              showCountryName
              compactTone="dark"
              selectedCountry={selectedCountry}
              onSelect={(country) => {
                setGlobalCountry(country);
              }}
            />
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-4 py-4 pb-10 space-y-4">
        <div className="rounded-xl px-3.5 py-2 bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[15px]">public</span>
            <span>
              {session.activeRole === 'partner' && partnerSession
                ? getShowingOrdersForCountryBanner(partnerSession.countryCode || selectedCountry.code, language)
                : getCustomerOrdersCountryBanner(session.customer?.countryCode || selectedCountry.code, language)}
            </span>
          </span>
          <span className="text-[10px] font-mono opacity-90">{selectedCountry.code}</span>
        </div>
        <AppUpdateNotificationCard
          audienceRole={session.activeRole}
          tone="dark"
        />
        {session.activeRole === 'partner' && incomingStdAlert && (
          <div className="rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 text-white p-3.5 shadow-lg flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {(incomingStdAlert.orderPhoto || service.imageUrl) && (
                <ResilientImage
                  src={incomingStdAlert.orderPhoto || service.imageUrl}
                  alt={incomingStdAlert.summary}
                  className="w-12 h-12 rounded-xl object-cover border border-white/40 shrink-0"
                  fallbackIcon={service.iconName || 'inventory_2'}
                />
              )}
              <div className="min-w-0">
                <div className="text-[11px] font-black uppercase tracking-wider text-amber-100">
                  Naya {service.title} Order Aaya Hai!
                </div>
                <div className="text-xs sm:text-sm font-extrabold truncate flex items-center gap-1.5">
                  {incomingStdAlert.customerPhoto && (
                    <ResilientImage
                      src={incomingStdAlert.customerPhoto}
                      alt={incomingStdAlert.customerName}
                      className="w-4 h-4 rounded-full object-cover border border-white/60 shrink-0"
                      fallbackIcon="person"
                    />
                  )}
                  <span className="truncate">
                    #{incomingStdAlert.id} · {incomingStdAlert.customerName} · Collect from Customer:{' '}
                    {formatPrice(incomingStdAlert.amount)}
                  </span>
                </div>
                <div className="text-[11px] text-amber-50 truncate">{incomingStdAlert.summary}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  silencePartnerOrderRing(incomingStdAlert.id);
                  const res = acceptFinanceOrder(
                    incomingStdAlert.id,
                    partnerSession?.name || `${service.title} Partner`
                  );
                  if (res.ok) {
                    setIncomingStdAlert(null);
                    setActiveView('orders');
                    onOrderConfirmed(`Order #${incomingStdAlert.id} accepted!`);
                  } else {
                    onOrderConfirmed(res.error || 'Could not accept order.');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-white text-orange-700 text-xs font-black cursor-pointer hover:bg-amber-50"
              >
                Accept Order
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveView('orders');
                  setIncomingStdAlert(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/20 text-white text-xs font-bold cursor-pointer hover:bg-white/30"
              >
                View
              </button>
            </div>
          </div>
        )}

        {/* Sub-view Switcher: Catalog vs Placed Orders vs Wallet & Profile */}
        <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-surface-container-lowest border border-surface-container-highest">
          <button
            type="button"
            onClick={() => setActiveView('catalog')}
            className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeView === 'catalog'
                ? 'bg-primary-container text-white'
                : 'text-tertiary hover:text-white'
            }`}
          >
            Browse &amp; Checkout
          </button>
          <button
            type="button"
            onClick={() => setActiveView('orders')}
            className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeView === 'orders'
                ? 'bg-primary-container text-white'
                : 'text-tertiary hover:text-white'
            }`}
          >
            Orders ({placedOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('wallet')}
            className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeView === 'wallet'
                ? 'bg-primary-container text-white'
                : 'text-tertiary hover:text-white'
            }`}
          >
            Wallet &amp; Profile
          </button>
        </div>

        {activeView === 'catalog' ? (
          <>
            {approvedServiceProviders.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  <button
                    type="button"
                    onClick={() => setShowProvidersMap((v) => !v)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      showProvidersMap
                        ? 'bg-primary-container border-primary-container text-white'
                        : 'bg-surface-container-low border-secondary/50 text-secondary hover:bg-surface-container-high'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]">location_on</span>
                    <span>{showProvidersMap ? 'Hide Map' : 'Live Map'}</span>
                  </button>
                  {approvedServiceProviders.map((prov) => {
                    const promo = getNewBusinessPromoStatus(prov);
                    return (
                      <div
                        key={prov.id}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                          promo.isFeatured
                            ? 'bg-emerald-500/15 border-emerald-400/60 text-white'
                            : 'bg-surface-container-low border-surface-container-highest text-tertiary'
                        }`}
                      >
                        {promo.isFeatured && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[9px] font-extrabold uppercase tracking-wider">
                            {promo.badgeLabel}
                          </span>
                        )}
                        <span>{prov.name}</span>
                        <span className="text-secondary text-[10px]">★ {prov.rating}</span>
                      </div>
                    );
                  })}
                </div>
                {showProvidersMap && (() => {
                  const centerCoords = resolveEntityCoords({
                    countryCode: selectedCountry.code,
                    countryName: selectedCountry.name,
                  });
                  const pins: ServiceMapPinItem[] = approvedServiceProviders.map((prov, idx) => {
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
                  });
                  return (
                    <MultiPinServiceMapCard
                      apiKey={mapsConfig.apiKey}
                      quotaExceeded={mapsConfig.quotaExceeded}
                      title={`${service.title} Active Providers (${selectedCountry.name})`}
                      pins={pins}
                      centerCoords={centerCoords}
                      userGps={checkoutPin}
                      region={selectedCountry.code}
                      heightClass="h-48"
                      darkTheme
                    />
                  );
                })()}
              </div>
            )}

            {/* Category Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                      active
                        ? 'bg-primary-container border-primary-container text-white'
                        : 'bg-surface-container-low border-surface-container-highest text-tertiary hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Catalog Items */}
            {filteredItems.length === 0 ? (
              <section className="rounded-2xl bg-surface-container-low border border-surface-container-highest p-6 text-center space-y-2">
                <span className="material-symbols-outlined text-3xl text-secondary">
                  {service.iconName || 'category'}
                </span>
                <h3 className="text-sm font-bold text-white">
                  {service.title} — {service.subtitle}
                </h3>
                <p className="text-xs text-tertiary max-w-md mx-auto">
                  No packages or items are listed for this category yet. Please check another category or try again shortly.
                </p>
              </section>
            ) : (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredItems.map((item) => {
                const qty = quantities[item.id] ?? 0;
                const promo = getNewBusinessPromoStatus(item);
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                      qty > 0
                        ? 'bg-surface-container-high border-primary-container/70'
                        : promo.isFeatured
                          ? 'bg-surface-container-low border-emerald-400/60'
                          : 'bg-surface-container-low border-surface-container-highest'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {item.imageUrl ? (
                        <ResilientImage
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-12 h-12 rounded-xl object-cover border border-primary-container/30 shrink-0"
                          fallbackIcon={item.iconName}
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-primary-container/15 border border-primary-container/30 flex items-center justify-center text-primary shrink-0">
                          <span className="material-symbols-outlined text-[22px]">
                            {item.iconName}
                          </span>
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {promo.isFeatured && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[9px] font-extrabold uppercase tracking-wider shrink-0">
                                {promo.badgeLabel}
                              </span>
                            )}
                            <span className="text-[10px] font-bold uppercase text-secondary truncate">
                              {item.category}
                            </span>
                          </div>
                          <span className="text-[10px] text-tertiary shrink-0">
                            ★ {item.rating} · {item.eta}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-white mt-0.5 leading-snug">
                          {item.name}
                        </h3>
                        <p className="text-[11px] text-tertiary mt-1 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-surface-container-highest flex items-center justify-between gap-2">
                      <span
                        className="text-sm font-extrabold text-secondary"
                        style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                      >
                        {formatPrice(item.priceAmount)}
                      </span>

                      {qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => updateItemQty(item, 1)}
                          className="px-3 py-1.5 rounded-xl bg-primary-container hover:bg-primary-container/90 text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                          + Select
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 bg-surface-container-lowest border border-primary-container/40 rounded-xl px-2 py-1">
                          <button
                            type="button"
                            onClick={() => updateItemQty(item, -1)}
                            className="w-6 h-6 rounded-lg bg-surface-container-high text-white text-xs font-bold cursor-pointer"
                          >
                            -
                          </button>
                          <span className="text-xs font-bold text-white min-w-[16px] text-center">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateItemQty(item, 1)}
                            className="w-6 h-6 rounded-lg bg-primary-container text-white text-xs font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
            )}

            {/* Checkout & Total Bill Box */}
            <form
              onSubmit={handleCheckoutSubmit}
              className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-4 space-y-3 shadow-lg"
            >
              <div className="flex items-center justify-between">
                <h3
                  className="text-sm font-bold text-white uppercase tracking-wide"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  Checkout &amp; Total Bill
                </h3>
                <span className="text-xs font-bold text-secondary">
                  {selectedFlag} {selectedCurrency}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Delivery / Service Address"
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-xl px-3 py-2.5 text-xs text-white placeholder-tertiary/50 focus:outline-none focus:border-primary-container"
                />
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional instructions..."
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-xl px-3 py-2.5 text-xs text-white placeholder-tertiary/50 focus:outline-none focus:border-primary-container"
                />
              </div>

              {(() => {
                const pinCoords =
                  checkoutPin ||
                  resolveEntityCoords({
                    countryCode: selectedCountry.code,
                    countryName: selectedCountry.name,
                  });
                return (
                  <LocationPinCard
                    apiKey={mapsConfig.apiKey}
                    quotaExceeded={mapsConfig.quotaExceeded}
                    lat={pinCoords.lat}
                    lng={pinCoords.lng}
                    title={`${service.title} Pin`}
                    address={address || `${selectedCountry.name}`}
                    region={selectedCountry.code}
                    heightClass="h-40"
                    interactivePinSelect
                    onPinChange={(next) => {
                      setCheckoutPin(next);
                      setAddress(
                        `Pinned (${next.lat.toFixed(4)}, ${next.lng.toFixed(4)}) · ${selectedCountry.name}`
                      );
                    }}
                    darkTheme
                  />
                );
              })()}

              <div className="space-y-1.5 text-xs pt-1">
                <div className="flex items-center justify-between text-tertiary">
                  <span>Items Subtotal ({cartLines.length})</span>
                  <span className="text-white font-semibold">{formatPrice(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-tertiary">
                  <span>Service &amp; Express Delivery</span>
                  <span className="text-white font-semibold">
                    {formatPrice(cartLines.length > 0 ? DELIVERY_SERVICE_FEE : 0)}
                  </span>
                </div>
                <div className="pt-2 border-t border-surface-container-highest flex items-center justify-between text-sm font-bold">
                  <span className="text-white">Total Bill</span>
                  <span className="text-secondary text-base">{formatPrice(totalBill)}</span>
                </div>
              </div>

              <CustomerRangeDebugBanner
                serviceId={service.id}
                countryCode={session.customer?.countryCode || selectedCountry.code}
                address={address.trim()}
                lat={checkoutPin?.lat}
                lng={checkoutPin?.lng}
                preferredPartnerId={partnerSession?.id}
                preferredPartnerName={partnerSession?.name || `${service.title} Partner`}
                theme="dark"
              />

              <button
                type="submit"
                disabled={cartLines.length === 0}
                className="w-full h-11 rounded-xl bg-primary-container hover:bg-primary-container/90 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-bold shadow-lg shadow-primary-container/30 flex items-center justify-center gap-2 transition-all cursor-pointer"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                <span>
                  {cartLines.length > 0
                    ? `Confirm ${service.title} · ${formatPrice(totalBill)}`
                    : 'Select an item above to proceed'}
                </span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </button>
            </form>
          </>
        ) : activeView === 'wallet' ? (
          <section className="space-y-4">
            <div className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-primary-container/20 border border-primary-container/50 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                  {(session.customer?.name || 'Member').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">
                    {session.customer?.name || 'Smart Choice Member'}
                  </div>
                  <div className="text-[11px] text-tertiary truncate">
                    {session.customer?.mobile
                      ? `${session.customer.mobile} · ${selectedCountry.name}`
                      : `${service.title} Profile`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-xs font-bold text-white">
                  {selectedFlag} {selectedCurrency}
                </span>
                {session.activeRole === 'customer' && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('sc-open-logout-confirm'))}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">logout</span>
                    <span>Logout</span>
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-gradient-to-br from-[#171e37] via-[#131a33] to-[#050d25] border border-secondary/35 shadow-lg space-y-4">
              {balanceVisibility.showCustomerBalance && (
                <div className="flex items-center justify-between gap-2">
                  <h3
                    className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums"
                    style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    Your Balance: {formatPrice(walletBalance)}
                  </h3>
                  <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-white">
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
                          ? 'bg-[#FF6B35] border-[#FF6B35] text-white shadow'
                          : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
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
                  className="flex-1 bg-black/30 border border-white/20 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-primary-container"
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
              variant="dark"
              onNotify={onOrderConfirmed}
            />

            <CustomerBonusReferralCard
              variant="dark"
              serviceScope={service.id}
              session={session}
              customerName={session.customer?.name}
              customerPhone={session.customer?.mobile}
              onWalletCredited={(amt) =>
                setWalletBalance((prev) => Math.round((prev + amt) * 100) / 100)
              }
              onNotify={onOrderConfirmed}
            />

            {walletTxs.length > 0 && (
              <div className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-4 space-y-2">
                <h4
                  className="text-xs font-bold text-white uppercase tracking-wide"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  Recent Wallet Activity
                </h4>
                <div className="divide-y divide-surface-container-highest">
                  {walletTxs.slice(0, 5).map((tx) => (
                    <div key={tx.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{tx.title}</div>
                        <div className="text-[11px] text-tertiary">{tx.date}</div>
                      </div>
                      <span
                        className={`font-extrabold tabular-nums shrink-0 ${
                          tx.type === 'credit'
                            ? 'text-emerald-400'
                            : tx.type === 'neutral'
                              ? 'text-slate-300'
                              : 'text-rose-400'
                        }`}
                      >
                        {tx.type === 'credit' ? '+' : tx.type === 'debit' ? '-' : ''}
                        {formatPrice(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Company Account Details — Bottom (Last) of Wallet & Profile */}
            <CompanyPaymentBanner
              variant="dark"
              serviceId={service.id}
              serviceName={service.title}
              defaultAmount={totalBill}
              defaultCustomerName={session.customer?.name}
              defaultCustomerPhone={session.customer?.mobile}
            />
          </section>
        ) : (() => {
          const pairs = placedOrders.map((order) => ({
            order,
            statusInfo: getStandardOrderStatusInfo(order),
          }));
          const stdCounts = {
            total: pairs.length,
            accepted: pairs.filter((p) => !p.statusInfo.isPending && !p.statusInfo.isCancelled).length,
            pending: pairs.filter((p) => p.statusInfo.isPending).length,
            cancelled: pairs.filter((p) => p.statusInfo.isCancelled).length,
            inProgress: pairs.filter((p) => p.statusInfo.status === 'in_progress').length,
          };
          const filteredPairs = pairs.filter(({ statusInfo }) => {
            if (statusFilter === 'all') return true;
            if (statusFilter === 'pending') return statusInfo.isPending;
            if (statusFilter === 'cancelled') return statusInfo.isCancelled;
            if (statusFilter === 'in_progress') return statusInfo.status === 'in_progress';
            return !statusInfo.isPending && !statusInfo.isCancelled;
          });
          return (
          <section className="space-y-3">
            <div className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3
                  className="text-sm font-bold text-white"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  {service.title} Bookings &amp; Live Status
                </h3>
                <span className="text-[11px] font-bold text-secondary">
                  {placedOrders.length} Orders
                </span>
              </div>
              <BookingStatusFilterBar
                filter={statusFilter}
                onChange={setStatusFilter}
                counts={stdCounts}
                theme="dark"
              />
            </div>

            {filteredPairs.length === 0 ? (
              <div className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-6 text-center space-y-2">
                <span className="material-symbols-outlined text-[32px] text-tertiary">
                  receipt_long
                </span>
                <p className="text-xs text-tertiary">
                  {placedOrders.length === 0
                    ? `No ${service.title} orders placed yet. Select items from Browse & Checkout to place an order.`
                    : `No ${statusFilter.replace('_', ' ')} ${service.title} orders yet.`}
                </p>
              </div>
            ) : (
              filteredPairs.map(({ order, statusInfo }) => {
                const finOrd = finance.orders.find((o) => o.id === order.id);
                const displayPhoto = order.orderPhoto || finOrd?.orderPhoto || service.imageUrl;
                return (
                  <div
                    key={order.id}
                    className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">#{order.id}</span>
                      <BookingDecisionBadge statusInfo={statusInfo} compact />
                    </div>
                    <div className="flex items-start gap-3">
                      {displayPhoto && (
                        <ResilientImage
                          src={displayPhoto}
                          alt={order.itemsSummary}
                          className="w-14 h-14 rounded-xl object-cover border border-outline-variant/50 shrink-0"
                          fallbackIcon={service.iconName || 'inventory_2'}
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-xs text-white/90">{order.itemsSummary}</div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-tertiary">
                          <span className="truncate">Address: {order.address}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedOrderMapId((prev) =>
                                prev === order.id ? null : order.id
                              )
                            }
                            className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                              expandedOrderMapId === order.id
                                ? 'bg-primary-container border-primary-container text-white'
                                : 'bg-surface-container-lowest border-surface-container-highest text-secondary hover:border-secondary'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[12px]">
                              location_on
                            </span>
                            <span>{expandedOrderMapId === order.id ? 'Hide Map' : 'Live Map'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                    {expandedOrderMapId === order.id && (() => {
                      const ordCoords =
                        checkoutPin ||
                        resolveEntityCoords({
                          countryCode: selectedCountry.code,
                          countryName: selectedCountry.name,
                          area: order.address,
                        });
                      return (
                        <LocationPinCard
                          apiKey={mapsConfig.apiKey}
                          quotaExceeded={mapsConfig.quotaExceeded}
                          lat={ordCoords.lat}
                          lng={ordCoords.lng}
                          title={`Order #${order.id}`}
                          address={order.address}
                          region={selectedCountry.code}
                          heightClass="h-40"
                          darkTheme
                        />
                      );
                    })()}
                    <div
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium border flex items-center justify-between gap-2 ${
                        statusInfo.isCancelled
                          ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                          : statusInfo.isPending
                            ? 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                            : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                      }`}
                    >
                      <span>{statusInfo.subLabel}</span>
                      {statusInfo.isPending && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {partnerSession && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = acceptFinanceOrder(order.id, partnerSession.name);
                                if (res.ok) {
                                  onOrderConfirmed(`Order #${order.id} accepted!`);
                                } else {
                                  onOrderConfirmed(res.error || 'Could not accept order.');
                                }
                              }}
                              className="px-2.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-emerald-100 font-bold text-[10px] hover:bg-emerald-500/35 cursor-pointer"
                            >
                              Accept
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCancelStandardOrder(order.id)}
                            className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold text-[10px] hover:bg-rose-500/30 cursor-pointer shrink-0"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="pt-2 border-t border-surface-container-highest flex items-center justify-between gap-2 text-xs">
                      <span className="text-tertiary">{order.timestamp}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setInvoiceBill({
                              orderId: order.id,
                              serviceId: service.id,
                              serviceName: service.title,
                              customerName: session.customer?.name || 'Customer',
                              customerPhone: session.customer?.mobile,
                              customerAddress: order.address,
                              partnerName: service.title,
                              createdAt: order.timestamp,
                              status: statusInfo.label,
                              countryCode: selectedCountry.code,
                              summary: order.itemsSummary,
                              totalAmount: order.total,
                              viewerRole: partnerSession ? 'partner' : 'customer',
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[13px]">receipt_long</span>
                          <span>Bill / Print</span>
                        </button>
                        <span className="font-extrabold text-secondary">
                          {formatPrice(order.total)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {placedOrders.length > 0 && (
              <CustomerPaymentProofBox
                variant="dark"
                compact
                serviceId={service.id}
                serviceName={service.title}
                defaultAmount={placedOrders[0]?.total}
                defaultOrderId={placedOrders[0]?.id}
                defaultCustomerName={session.customer?.name}
                defaultCustomerPhone={session.customer?.mobile}
              />
            )}
          </section>
          );
        })()}
      </main>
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
        serviceId={service.id}
        serviceTitle={service.title}
        initialAmount={Number(customTopUp) > 0 ? Number(customTopUp) : 100}
        onNotify={onOrderConfirmed}
      />
    </div>
  );
}
