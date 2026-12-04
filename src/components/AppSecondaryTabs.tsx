import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDynamicCurrency, useGlobalCurrency } from '../context/CurrencyContext';
import { MartOrderRecord, MartOrderStatus } from '../data/martData';
import { SERVICE_ITEMS, ServiceItem, SPECIAL_OFFERS } from '../data/servicesData';
import { SpaBookingRecord } from '../data/spaData';
import { resolveTaxiRatesForCountry, useTaxiFleetRates } from '../utils/taxiAdminStore';
import {
  AuthSession,
  fetchServerNotificationsForAccount,
  getAuthSession,
  getCustomerAccounts,
  getCustomerNotifications,
  resizeProfilePhotoFile,
  runAutoVerifyDocumentsOnServer,
  type UploadedMediaAsset,
  updateActiveCustomerPhoto,
  updateCustomerAccountFromAdmin,
} from '../utils/authStorage';
import {
  useAutoVerifyDocuments,
  useBalanceVisibilityControl,
} from '../utils/adminPanelStore';
import { analyzeImageFileQuality } from '../utils/documentSharpness';
import {
  PARTNER_PHOTO_MAX_BYTES,
  PARTNER_PHOTO_MAX_DIM,
  compressPartnerPhoto,
} from '../utils/fastImageCompress';
import { syncCustomerAccountToServer } from '../utils/realtimeOrderSync';
import {
  getSuperAppCustomerWithdraws,
  getSuperAppWalletState,
  reconcileSuperAppCustomerWallet,
  submitSuperAppCustomerWithdraw,
  SUPERAPP_CUSTOMER_WITHDRAWS_UPDATED_EVENT,
  SUPERAPP_WALLET_UPDATED_EVENT,
  type SuperAppCustomerWithdrawRecord,
  type SuperAppWalletTx,
} from '../utils/customerWalletLedger';
import {
  acceptFinanceOrder,
  advanceFinanceOrderFlow,
  BOOKINGS_SYNCED_EVENT,
  cancelFinanceOrder,
  type CollectedPaymentType,
  completeFinanceOrderWithPayment,
  type CustomerBookingStatusInfo,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  openCustomerRatingModal,
  setOrderLiveTrackingStage,
  useServiceFinance,
  useUnifiedCustomerBookings,
} from '../utils/serviceFinanceStore';
import { useDeliveryBoyStore } from '../utils/deliveryBoyStore';
import { CompanyPaymentBanner } from './CompanyPaymentBanner';
import { CustomerAssignedRiderCard } from './CustomerAssignedRiderCard';
import { CustomerBonusReferralCard } from './CustomerBonusReferralCard';
import { BookingDecisionBadge } from './CustomerBookingsStatusSection';
import { CompanyWhatsAppBadge } from './CompanyWhatsAppBadge';
import { LiveOrderTrackingBar } from './LiveOrderTrackingBar';
import { OrderGroupChatView } from './OrderGroupChatView';
import {
  PartnerPaymentCollectionModal,
  type PaymentCollectionModalOrder,
} from './PartnerPaymentCollectionModal';
import { ResilientImage } from './ResilientImage';
import type { ServiceBillData } from '../utils/pdfGenerator';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';

export interface StoredServiceOrder {
  id: string;
  serviceId: string;
  serviceTitle: string;
  itemsSummary: string;
  address: string;
  total: number;
  timestamp: string;
  status?: string;
  cancelledBy?: 'customer' | 'partner' | 'admin';
  cancelReason?: string;
}

type WalletTransaction = SuperAppWalletTx;

const DELIVERY_STATUS_STEPS: Array<{
  key: MartOrderStatus;
  label: string;
  detail: string;
  icon: string;
}> = [
  { key: 'confirmed', label: 'Confirmed', detail: 'Order verified by store', icon: 'check_circle' },
  { key: 'packing', label: 'Packing', detail: 'Packed & sealed at hub', icon: 'inventory_2' },
  { key: 'dispatched', label: 'Dispatched', detail: 'Rider picked up parcel', icon: 'two_wheeler' },
  { key: 'out_for_delivery', label: 'Out for Delivery', detail: 'Arriving near your pin', icon: 'local_shipping' },
  { key: 'delivered', label: 'Delivered', detail: 'Handed over safely', icon: 'home' },
];

export const SERVICE_ORDERS_STORAGE_KEY = 'sc_service_orders_v1';
const SPA_BOOKINGS_KEY = 'sc_spa_bookings_v1';
const MART_ORDERS_KEY = 'sc_mart_orders_v1';
const WITHDRAW_HISTORY_KEY = 'sc_wallet_withdraws_v1';

export function getCombinedOrdersCount(): number {
  const seenIds = new Set<string>();
  try {
    const rawSvc = localStorage.getItem(SERVICE_ORDERS_STORAGE_KEY);
    if (rawSvc) {
      for (const o of JSON.parse(rawSvc) as StoredServiceOrder[]) {
        if (o?.id) seenIds.add(o.id);
      }
    }
  } catch {
    // ignore
  }
  try {
    const rawMart = localStorage.getItem(MART_ORDERS_KEY);
    if (rawMart) {
      for (const m of JSON.parse(rawMart) as Array<{ id?: string }>) {
        if (m?.id) seenIds.add(m.id);
      }
    }
  } catch {
    // ignore
  }
  try {
    const rawSpa = localStorage.getItem(SPA_BOOKINGS_KEY);
    if (rawSpa) {
      for (const b of JSON.parse(rawSpa) as SpaBookingRecord[]) {
        if (b?.id) seenIds.add(b.id);
      }
    }
  } catch {
    // ignore
  }
  return seenIds.size;
}

export function ServicesTabView({
  onSelectService,
}: {
  onSelectService: (service: ServiceItem) => void;
}) {
  const { formatPrice, selectedCountry } = useGlobalCurrency();
  const taxiFleetRates = useTaxiFleetRates();
  const resolvedTaxi = useMemo(
    () =>
      resolveTaxiRatesForCountry(
        taxiFleetRates,
        selectedCountry.code,
        selectedCountry.currency
      ),
    [taxiFleetRates, selectedCountry.code, selectedCountry.currency]
  );
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SERVICE_ITEMS;
    return SERVICE_ITEMS.filter((s) =>
      `${s.title} ${s.subtitle} ${s.description} ${s.highlights.join(' ')}`.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1
              className="text-lg font-bold text-[#0f172a] uppercase tracking-tight"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              All Smart Choice Services
            </h1>
            <p className="text-xs text-slate-500">
              Select any category below to book, order, or manage partner tools.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[#ea580c] text-[11px] font-bold whitespace-nowrap">
            24/7 Active
          </span>
        </div>

        <div className="relative">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
            search
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Eats, Spa Center + Home, Mart, Smart Drive..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#ff6b35]"
          />
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {filtered.map((service) => (
          <button
            key={service.id}
            type="button"
            onClick={() => onSelectService(service)}
            className="bg-white rounded-xl p-3 border border-slate-200 shadow-sm hover:shadow-md transition-all text-left flex gap-3 items-center cursor-pointer group"
          >
            <div className="w-24 h-20 rounded-xl overflow-hidden shrink-0 border border-slate-200 bg-slate-900">
              <ResilientImage
                src={service.imageUrl}
                alt={service.alt}
                className="w-full h-full object-contain block"
                fallbackGradient={service.fallbackGradient}
                fallbackIcon={service.iconName}
                fallbackLabel={service.title}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-sm font-extrabold text-[#0f172a] truncate"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  {service.title}
                </h2>
                <span className="material-symbols-outlined text-[18px] text-[#ff6b35] shrink-0 group-hover:translate-x-0.5 transition-transform">
                  arrow_forward
                </span>
              </div>
              <p className="text-[11px] font-semibold text-[#ea580c] truncate">{service.subtitle}</p>
              <p className="text-[11px] text-slate-500 line-clamp-2 leading-snug">
                {service.description}
              </p>
              <div className="text-[10px] font-bold text-slate-600 pt-0.5">
                {service.id === 'taxi'
                  ? (() => {
                      const enabledCls = resolvedTaxi.classes.filter((c) => c.enabled);
                      const pool = enabledCls.length > 0 ? enabledCls : resolvedTaxi.classes;
                      const minTotal =
                        pool.length > 0
                          ? Math.min(
                              ...pool.map(
                                (c) =>
                                  Math.round(
                                    c.baseFareAed * (1 + (resolvedTaxi.vatPct || 0) / 100) * 100
                                  ) / 100
                              )
                            )
                          : service.basePricePkr;
                      return `ETA: ${service.eta} · Total from ${formatDynamicCurrency(minTotal, resolvedTaxi.currencyCode)}`;
                    })()
                  : `ETA: ${service.eta} · From ${formatPrice(service.basePricePkr)}`}
              </div>
            </div>
          </button>
        ))}
      </section>
    </div>
  );
}

export function ChatTabView({
  session,
  onToast,
  initialOrderId,
}: {
  session: AuthSession;
  onToast: (msg: string) => void;
  initialOrderId?: string | null;
}) {
  const { selectedCountry } = useGlobalCurrency();
  const finance = useServiceFinance();
  const deliveryStore = useDeliveryBoyStore();
  const customerName = session.customer?.name || 'Customer';

  const customerFallbackRooms = useMemo(
    () =>
      finance.orders.map((o) => {
        const disp = deliveryStore.dispatchOrders[o.id];
        const hasAcceptedRider =
          Boolean(disp?.assignedRiderId && disp.stage !== 'awaiting_store') ||
          Boolean(o.assignedRiderId && o.deliveryDispatchStatus !== 'awaiting_store');
        return {
          orderId: o.id,
          serviceId: o.rawServiceId || o.serviceId,
          customerName: o.customerName || customerName,
          customerPhone: o.customerPhone,
          partnerId: o.partnerId,
          partnerName: o.partnerName,
          riderId: hasAcceptedRider ? (disp?.assignedRiderId || o.assignedRiderId) : undefined,
          riderName: hasAcceptedRider ? (disp?.assignedRiderName || o.assignedRiderName) : undefined,
          riderMobile: hasAcceptedRider ? (disp?.assignedRiderMobile || o.assignedRiderMobile) : undefined,
          orderSummary: o.summary,
          orderStatus: o.flowStageLabel || o.bookingStatus || 'Order Placed',
          countryCode: o.countryCode || selectedCountry.code,
        };
      }),
    [finance.orders, deliveryStore.dispatchOrders, customerName, selectedCountry.code]
  );

  return (
    <div className="space-y-4">
      <CompanyWhatsAppBadge variant="light" audience="Customer" />
      <OrderGroupChatView
        viewerRole="customer"
        viewerId={session.customer?.id}
        viewerName={customerName}
        customerNameFilter={customerName}
        theme="light"
        initialOrderId={initialOrderId}
        fallbackRooms={customerFallbackRooms}
        onToast={onToast}
        emptyTitle="No Order Group Chats Yet"
        emptySubtitle="Place any Mart, Eats, Marketplace or Service order to chat together with Partner & Delivery Boy in one WhatsApp-style Group."
      />
    </div>
  );
}

function readMartDecisionInfo(o: MartOrderRecord): CustomerBookingStatusInfo {
  if (o.status === 'cancelled') {
    const actor =
      o.cancelledBy === 'customer'
        ? 'Cancelled by you'
        : o.cancelledBy === 'admin'
          ? 'Cancelled by Admin'
          : 'Cancelled by Mart Partner';
    return {
      status: 'cancelled',
      label: 'Cancelled',
      shortLabel: 'Cancelled',
      subLabel: o.cancelReason ? `${actor} — ${o.cancelReason}` : actor,
      tone: 'red',
      isAccepted: false,
      isCancelled: true,
      isPending: false,
      isCompleted: false,
      cancelledBy: o.cancelledBy,
      cancelReason: o.cancelReason,
    };
  }
  if (o.status === 'delivered') {
    return {
      status: 'completed',
      label: 'Delivered',
      shortLabel: 'Delivered',
      subLabel: 'Accepted & delivered to your address',
      tone: 'emerald',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: true,
    };
  }
  if (o.status === 'pending') {
    return {
      status: 'pending',
      label: 'Pending Acceptance',
      shortLabel: 'Pending',
      subLabel: 'Waiting for Mart hub to accept your order',
      tone: 'amber',
      isAccepted: false,
      isCancelled: false,
      isPending: true,
      isCompleted: false,
    };
  }
  if (o.status === 'confirmed') {
    return {
      status: 'accepted',
      label: 'Accepted',
      shortLabel: 'Accepted',
      subLabel: 'Order accepted by Mart hub',
      tone: 'emerald',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: false,
    };
  }
  return {
    status: 'in_progress',
    label: 'Accepted · In Progress',
    shortLabel: 'In Progress',
    subLabel:
      DELIVERY_STATUS_STEPS.find((s) => s.key === o.status)?.detail || 'Order accepted & on the way',
    tone: 'blue',
    isAccepted: true,
    isCancelled: false,
    isPending: false,
    isCompleted: false,
  };
}

function readSpaDecisionInfo(b: SpaBookingRecord): CustomerBookingStatusInfo {
  if (b.status === 'cancelled') {
    const actor =
      b.cancelledBy === 'customer'
        ? 'Cancelled by you'
        : b.cancelledBy === 'admin'
          ? 'Cancelled by Admin'
          : 'Cancelled by Spa Partner';
    return {
      status: 'cancelled',
      label: 'Cancelled',
      shortLabel: 'Cancelled',
      subLabel: b.cancelReason ? `${actor} — ${b.cancelReason}` : actor,
      tone: 'red',
      isAccepted: false,
      isCancelled: true,
      isPending: false,
      isCompleted: false,
      cancelledBy: b.cancelledBy,
      cancelReason: b.cancelReason,
    };
  }
  if (b.status === 'completed') {
    return {
      status: 'completed',
      label: 'Completed',
      shortLabel: 'Completed',
      subLabel: 'Spa session completed',
      tone: 'emerald',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: true,
    };
  }
  if (b.status === 'pending') {
    return {
      status: 'pending',
      label: 'Pending Acceptance',
      shortLabel: 'Pending',
      subLabel: 'Waiting for Spa Partner to accept your slot',
      tone: 'amber',
      isAccepted: false,
      isCancelled: false,
      isPending: true,
      isCompleted: false,
    };
  }
  if (b.status === 'confirmed') {
    return {
      status: 'accepted',
      label: 'Accepted',
      shortLabel: 'Accepted',
      subLabel: 'Slot accepted by Spa Partner',
      tone: 'emerald',
      isAccepted: true,
      isCancelled: false,
      isPending: false,
      isCompleted: false,
    };
  }
  return {
    status: 'in_progress',
    label: 'Accepted · In Progress',
    shortLabel: 'In Progress',
    subLabel: `Accepted · ${b.status.replace(/-/g, ' ')}`,
    tone: 'blue',
    isAccepted: true,
    isCancelled: false,
    isPending: false,
    isCompleted: false,
  };
}

export function OrdersTabView({
  onOpenServiceById,
}: {
  onOpenServiceById: (serviceId: string) => void;
}) {
  const { formatPrice } = useGlobalCurrency();
  const finance = useServiceFinance();
  const unifiedBookings = useUnifiedCustomerBookings();
  const [historyFilter, setHistoryFilter] = useState<
    'all' | 'accepted' | 'pending' | 'cancelled' | 'history'
  >('all');
  const [paymentModalOrder, setPaymentModalOrder] = useState<PaymentCollectionModalOrder | null>(
    null
  );
  const [groupChatOrderId, setGroupChatOrderId] = useState<string | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);
  const authSess = getAuthSession();

  const readStoredMart = (): MartOrderRecord[] => {
    try {
      const raw = localStorage.getItem(MART_ORDERS_KEY);
      return raw ? (JSON.parse(raw) as MartOrderRecord[]) : [];
    } catch {
      return [];
    }
  };
  const readStoredSpa = (): SpaBookingRecord[] => {
    try {
      const raw = localStorage.getItem(SPA_BOOKINGS_KEY);
      return raw ? (JSON.parse(raw) as SpaBookingRecord[]) : [];
    } catch {
      return [];
    }
  };
  const readStoredService = (): StoredServiceOrder[] => {
    try {
      const raw = localStorage.getItem(SERVICE_ORDERS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as StoredServiceOrder[]) : [];
    } catch {
      return [];
    }
  };

  const [martOrders, setMartOrders] = useState<MartOrderRecord[]>(readStoredMart);
  const [spaBookings, setSpaBookings] = useState<SpaBookingRecord[]>(readStoredSpa);
  const [serviceOrders, setServiceOrders] = useState<StoredServiceOrder[]>(readStoredService);

  useEffect(() => {
    const syncAll = () => {
      setMartOrders(readStoredMart());
      setSpaBookings(readStoredSpa());
      setServiceOrders(readStoredService());
    };
    window.addEventListener(BOOKINGS_SYNCED_EVENT, syncAll);
    window.addEventListener('sc-service-finance-updated', syncAll);
    window.addEventListener('sc-admin-config-updated', syncAll);
    window.addEventListener('storage', syncAll);
    return () => {
      window.removeEventListener(BOOKINGS_SYNCED_EVENT, syncAll);
      window.removeEventListener('sc-service-finance-updated', syncAll);
      window.removeEventListener('sc-admin-config-updated', syncAll);
      window.removeEventListener('storage', syncAll);
    };
  }, []);

  const martOrderIds = useMemo(() => new Set(martOrders.map((m) => m.id)), [martOrders]);
  const spaBookingIds = useMemo(() => new Set(spaBookings.map((s) => s.id)), [spaBookings]);
  const nonMartServiceOrders = useMemo(
    () => serviceOrders.filter((o) => !martOrderIds.has(o.id) && !spaBookingIds.has(o.id)),
    [serviceOrders, martOrderIds, spaBookingIds]
  );
  const handledIds = useMemo(() => {
    const set = new Set<string>();
    martOrders.forEach((m) => set.add(m.id));
    spaBookings.forEach((s) => set.add(s.id));
    nonMartServiceOrders.forEach((o) => set.add(o.id));
    return set;
  }, [martOrders, spaBookings, nonMartServiceOrders]);

  const extraUnifiedBookings = useMemo(
    () => unifiedBookings.filter((u) => !handledIds.has(u.id)),
    [unifiedBookings, handledIds]
  );

  const advanceMartOrderStatus = (
    orderId: string,
    collectedPaymentType?: CollectedPaymentType
  ) => {
    const seq: MartOrderStatus[] = [
      'pending',
      'confirmed',
      'packing',
      'dispatched',
      'out_for_delivery',
      'delivered',
    ];
    const targetOrder = martOrders.find((o) => o.id === orderId);
    if (!targetOrder || targetOrder.status === 'cancelled' || targetOrder.status === 'delivered') {
      return;
    }
    const curIdx = Math.max(0, seq.indexOf(targetOrder.status));
    const computedNext = seq[Math.min(seq.length - 1, curIdx + 1)];
    if (computedNext === 'delivered' && !collectedPaymentType) {
      const matchedFinance = finance.orders.find((f) => f.id === targetOrder.id);
      setPaymentModalOrder({
        id: targetOrder.id,
        customerName: matchedFinance?.customerName || 'Customer',
        summary: targetOrder.itemsSummary,
        amount: targetOrder.total,
        currentPaymentMethod: targetOrder.paymentMethod,
        serviceLabel: 'MART DELIVERY',
      });
      return;
    }

    let becameConfirmed = false;
    setMartOrders((prev) => {
      const updated = prev.map((o) => {
        if (o.id !== orderId || o.status === 'cancelled') return o;
        const idx = Math.max(0, seq.indexOf(o.status));
        const nextStatus = seq[Math.min(seq.length - 1, idx + 1)];
        if (o.status === 'pending' && nextStatus === 'confirmed') becameConfirmed = true;
        const stepMeta = DELIVERY_STATUS_STEPS.find((s) => s.key === nextStatus);
        const nextEvent = {
          status: nextStatus,
          label: stepMeta?.label || nextStatus,
          detail: stepMeta?.detail || 'Status updated',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        return {
          ...o,
          status: nextStatus,
          ...(collectedPaymentType
            ? {
                paymentMethod:
                  collectedPaymentType === 'CASH'
                    ? ('Cash on Delivery' as const)
                    : collectedPaymentType === 'CARD'
                      ? ('Card' as const)
                      : ('Smart Wallet' as const),
              }
            : {}),
          acceptedAt: o.acceptedAt || new Date().toISOString(),
          statusHistory: [...(o.statusHistory || []), nextEvent],
        };
      });
      try {
        localStorage.setItem(MART_ORDERS_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
    if (becameConfirmed) {
      acceptFinanceOrder(orderId);
    } else if (computedNext === 'delivered' && collectedPaymentType) {
      completeFinanceOrderWithPayment({
        orderId,
        collectedPaymentType,
      });
    } else if (computedNext === 'packing') {
      setOrderLiveTrackingStage(orderId, 2);
    } else if (computedNext === 'dispatched') {
      setOrderLiveTrackingStage(orderId, 3);
    } else if (computedNext === 'out_for_delivery') {
      setOrderLiveTrackingStage(orderId, 4);
    } else {
      advanceFinanceOrderFlow(orderId);
    }
    window.dispatchEvent(new CustomEvent(BOOKINGS_SYNCED_EVENT));
  };

  const handleCancelOrder = (orderId: string) => {
    cancelFinanceOrder({
      orderId,
      cancelledBy: 'customer',
      reason: 'Cancelled by Customer',
    });
    setMartOrders(readStoredMart());
    setSpaBookings(readStoredSpa());
    setServiceOrders(readStoredService());
  };

  const resolveServiceOrderStatus = (o: StoredServiceOrder): CustomerBookingStatusInfo => {
    const financeOrder = finance.orders.find((f) => f.id === o.id);
    if (financeOrder?.bookingStatus === 'cancelled' || o.status?.toLowerCase() === 'cancelled') {
      const actor =
        (financeOrder?.cancelledBy || o.cancelledBy) === 'customer'
          ? 'Cancelled by you'
          : (financeOrder?.cancelledBy || o.cancelledBy) === 'admin'
            ? 'Cancelled by Admin'
            : (financeOrder?.cancelledBy || o.cancelledBy) === 'partner'
              ? 'Cancelled by Partner'
              : 'Booking cancelled';
      const reason = financeOrder?.cancelReason || o.cancelReason;
      return {
        status: 'cancelled',
        label: 'Cancelled',
        shortLabel: 'Cancelled',
        subLabel: reason ? `${actor} — ${reason}` : actor,
        tone: 'red',
        isAccepted: false,
        isCancelled: true,
        isPending: false,
        isCompleted: false,
      };
    }
    const raw = (financeOrder?.bookingStatus || o.status || 'pending').toLowerCase();
    if (raw === 'completed' || raw === 'delivered') {
      return {
        status: 'completed',
        label: 'Completed',
        shortLabel: 'Completed',
        subLabel: financeOrder?.flowStageLabel || 'Service completed',
        tone: 'emerald',
        isAccepted: true,
        isCancelled: false,
        isPending: false,
        isCompleted: true,
      };
    }
    if (raw === 'in_progress') {
      return {
        status: 'in_progress',
        label: 'Accepted · In Progress',
        shortLabel: 'In Progress',
        subLabel: financeOrder?.flowStageLabel || 'Partner working on your order',
        tone: 'blue',
        isAccepted: true,
        isCancelled: false,
        isPending: false,
        isCompleted: false,
      };
    }
    if (raw === 'accepted' || raw === 'confirmed') {
      return {
        status: 'accepted',
        label: 'Accepted',
        shortLabel: 'Accepted',
        subLabel: `Accepted by ${financeOrder?.partnerName || 'Partner'}`,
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
      subLabel: 'Waiting for partner to accept your booking',
      tone: 'amber',
      isAccepted: false,
      isCancelled: false,
      isPending: true,
      isCompleted: false,
    };
  };

  const matchesFilter = (info: CustomerBookingStatusInfo) => {
    if (historyFilter === 'all') return true;
    if (historyFilter === 'pending') return info.isPending;
    if (historyFilter === 'cancelled') return info.isCancelled;
    if (historyFilter === 'history') return info.isCompleted || info.isCancelled;
    return info.isAccepted && !info.isCompleted;
  };

  const filteredMartOrders = useMemo(
    () => martOrders.filter((o) => matchesFilter(readMartDecisionInfo(o))),
    [martOrders, historyFilter]
  );
  const filteredSpaBookings = useMemo(
    () => spaBookings.filter((b) => matchesFilter(readSpaDecisionInfo(b))),
    [spaBookings, historyFilter]
  );
  const filteredServiceOrders = useMemo(
    () => nonMartServiceOrders.filter((o) => matchesFilter(resolveServiceOrderStatus(o))),
    [nonMartServiceOrders, finance.orders, historyFilter]
  );
  const filteredExtraUnified = useMemo(
    () => extraUnifiedBookings.filter((u) => matchesFilter(u.statusInfo)),
    [extraUnifiedBookings, historyFilter]
  );

  const allInfos = [
    ...martOrders.map(readMartDecisionInfo),
    ...spaBookings.map(readSpaDecisionInfo),
    ...nonMartServiceOrders.map(resolveServiceOrderStatus),
    ...extraUnifiedBookings.map((u) => u.statusInfo),
  ];
  const totalCount = allInfos.length;
  const acceptedCount = allInfos.filter((i) => i.isAccepted).length;
  const pendingCount = allInfos.filter((i) => i.isPending).length;
  const cancelledCount = allInfos.filter((i) => i.isCancelled).length;

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1
              className="text-lg font-bold text-[#0f172a] uppercase tracking-tight"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              My Orders &amp; Booking Status
            </h1>
            <p className="text-xs text-slate-500">
              See which bookings were Accepted, Pending Acceptance, Completed, or Cancelled.
            </p>
          </div>
          <span className="px-3 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-extrabold text-slate-800 whitespace-nowrap">
            {totalCount} Total
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl">
          {(
            [
              { id: 'all', label: `All (${totalCount})` },
              { id: 'accepted', label: `Accepted (${acceptedCount})` },
              { id: 'pending', label: `Pending (${pendingCount})` },
              { id: 'cancelled', label: `Cancelled (${cancelledCount})` },
              { id: 'history', label: 'Completed / History' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setHistoryFilter(f.id)}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                historyFilter === f.id
                  ? 'bg-[#1E293B] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </section>

      {totalCount === 0 ? (
        <section className="bg-white rounded-xl p-6 border border-slate-200 shadow-sm text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-orange-50 border border-orange-200 text-[#ff6b35] flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[26px]">receipt_long</span>
          </div>
          <h2 className="text-sm font-bold text-[#0f172a]">No Orders Placed Yet</h2>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Open Mart, Spa Center + Home, Eats, Home Services, or Smart Drive to book and view live
            Accepted / Cancelled status here.
          </p>
          <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
            <button
              type="button"
              onClick={() => onOpenServiceById('mart')}
              className="px-3.5 py-2 rounded-xl bg-[#ff6b35] text-white text-xs font-bold cursor-pointer"
            >
              Shop Smart Choice Mart
            </button>
            <button
              type="button"
              onClick={() => onOpenServiceById('spa')}
              className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Book Spa Center + Home
            </button>
          </div>
        </section>
      ) : (
        <section className="space-y-3">
          {filteredMartOrders.map((o) => {
            const statusInfo = readMartDecisionInfo(o);
            const currentIdx = DELIVERY_STATUS_STEPS.findIndex((s) => s.key === o.status);
            return (
              <div
                key={o.id}
                className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-orange-50 text-[#ea580c] text-[10px] font-bold">
                      SMART CHOICE MART
                    </span>
                    <span className="text-xs font-bold text-slate-900">#{o.id}</span>
                  </div>
                  <BookingDecisionBadge statusInfo={statusInfo} compact />
                </div>

                <div className="text-xs font-semibold text-slate-800">{o.itemsSummary}</div>
                <div className="text-[11px] text-slate-500">
                  {o.createdAt} · {o.deliverySlot} · {o.paymentMethod} · {o.address}
                </div>

                <div
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium border flex items-center justify-between gap-2 ${
                    statusInfo.isCancelled
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : statusInfo.isPending
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <span>{statusInfo.subLabel}</span>
                  {statusInfo.isPending && (
                    <button
                      type="button"
                      onClick={() => handleCancelOrder(o.id)}
                      className="px-2 py-0.5 rounded bg-white border border-rose-300 text-rose-700 font-bold text-[10px] hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {(() => {
                  const finRec = finance.orders.find((f) => f.id === o.id);
                  const payBadge = finRec
                    ? getOrderPaymentBadgeType(finRec)
                    : (o.paymentMethod || '').toLowerCase().includes('cash')
                      ? 'CASH'
                      : (o.paymentMethod || '').toLowerCase().includes('card')
                        ? 'CARD'
                        : 'ONLINE';
                  const clearLabel = finRec ? getOrderPaymentClearLabel(finRec) : undefined;
                  return (
                    <>
                      <LiveOrderTrackingBar
                        compact
                        stageIndex={
                          typeof finRec?.flowStageIndex === 'number'
                            ? finRec.flowStageIndex
                            : Math.max(0, currentIdx)
                        }
                        bookingStatus={statusInfo.isCancelled ? 'cancelled' : finRec?.bookingStatus}
                        collectedPaymentType={payBadge}
                        paymentClearStatus={clearLabel}
                      />
                      <CustomerAssignedRiderCard
                        orderId={o.id}
                        serviceOrder={finRec}
                        fulfillmentType={finRec?.fulfillmentType || 'delivery'}
                        bookingStatus={statusInfo.isCancelled ? 'cancelled' : finRec?.bookingStatus}
                        onOpenGroupChat={(oid) => setGroupChatOrderId(oid)}
                        compact
                      />
                    </>
                  );
                })()}

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#ea580c] tabular-nums">
                    {formatPrice(o.total)}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {statusInfo.isCompleted && (() => {
                      const finMatch = finance.orders.find((f) => f.id === o.id);
                      if (finMatch?.customerRating) {
                        return (
                          <span className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-extrabold">
                            ★ {finMatch.customerRating}/5
                          </span>
                        );
                      }
                      return finMatch ? (
                        <button
                          type="button"
                          onClick={() => openCustomerRatingModal(o.id)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                        >
                          Rate &amp; Review ★
                        </button>
                      ) : null;
                    })()}
                    {o.status !== 'delivered' && o.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => advanceMartOrderStatus(o.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {o.status === 'pending' ? 'Accept Order' : 'Next Delivery Status'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const finMatch = finance.orders.find((f) => f.id === o.id);
                        setInvoiceBill({
                          orderId: o.id,
                          serviceId: 'mart',
                          customerName: finMatch?.customerName || authSess.customer?.name || 'Customer',
                          customerPhone: o.phone || finMatch?.customerPhone,
                          customerAddress: o.address || finMatch?.customerAddress,
                          partnerName: finMatch?.partnerName || 'Smart Choice Mart',
                          riderName: finMatch?.assignedRiderName,
                          createdAt: o.createdAt,
                          status: statusInfo.label,
                          countryCode: finMatch?.countryCode || authSess.customer?.countryCode || 'AE',
                          paymentMethod: o.paymentMethod,
                          deliveryFee: o.deliveryFee,
                          vatAmount: o.vatAmount,
                          discountAmount: o.discountAmount,
                          subtotal: o.subtotal,
                          items: o.items.map((it) => ({
                            label: `${it.name}${it.variant ? ` (${it.variant})` : ''}`,
                            qty: it.qty,
                            unitPrice: it.unitPrice,
                            total: it.unitPrice * it.qty,
                          })),
                          summary: o.itemsSummary,
                          totalAmount: o.total,
                          deliveryOtp: finMatch?.deliveryOtp,
                          viewerRole: 'customer',
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[13px]">receipt_long</span>
                      <span>Bill / Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenServiceById('mart')}
                      className="text-xs font-bold text-[#ff6b35] hover:underline cursor-pointer"
                    >
                      Track in Mart →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {filteredSpaBookings.map((b) => {
            const statusInfo = readSpaDecisionInfo(b);
            const matchedFin = finance.orders.find((f) => f.id === b.id);
            const spaPhoto =
              b.items?.[0]?.imageUrl || matchedFin?.orderPhoto || matchedFin?.itemPhotos?.[0]?.photoUrl;
            return (
              <div
                key={b.id}
                className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-orange-50 text-[#ea580c] text-[10px] font-bold">
                      SPA CENTER + HOME
                    </span>
                    <span className="text-xs font-bold text-slate-900">#{b.id}</span>
                  </div>
                  <BookingDecisionBadge statusInfo={statusInfo} compact />
                </div>
                {spaPhoto && (
                  <div className="w-full rounded-xl bg-slate-950/90 border border-slate-200 overflow-hidden flex items-center justify-center">
                    <img
                      src={spaPhoto}
                      alt={b.items?.[0]?.name || 'Spa Service'}
                      className="w-full h-auto max-h-[260px] object-contain mx-auto block"
                    />
                  </div>
                )}
                <div className="text-xs font-semibold text-slate-800">
                  {b.items.map((i) => `${i.qty}x ${i.name} (${i.duration})`).join(', ')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {b.dateLabel} · {b.timeSlot} · {b.address}
                </div>
                <div
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium border flex items-center justify-between gap-2 ${
                    statusInfo.isCancelled
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : statusInfo.isPending
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <span>{statusInfo.subLabel}</span>
                  {statusInfo.isPending && (
                    <button
                      type="button"
                      onClick={() => handleCancelOrder(b.id)}
                      className="px-2 py-0.5 rounded bg-white border border-rose-300 text-rose-700 font-bold text-[10px] hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <LiveOrderTrackingBar
                  compact
                  stageIndex={
                    typeof matchedFin?.flowStageIndex === 'number'
                      ? matchedFin.flowStageIndex
                      : statusInfo.isCompleted
                        ? 5
                        : statusInfo.isPending
                          ? 0
                          : 2
                  }
                  bookingStatus={statusInfo.isCancelled ? 'cancelled' : matchedFin?.bookingStatus}
                  collectedPaymentType={matchedFin ? getOrderPaymentBadgeType(matchedFin) : undefined}
                  paymentClearStatus={matchedFin ? getOrderPaymentClearLabel(matchedFin) : undefined}
                />
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#ea580c]">
                    {formatPrice(b.total)}
                  </span>
                  <div className="flex items-center gap-2">
                    {statusInfo.isCompleted && (
                      matchedFin?.customerRating ? (
                        <span className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-extrabold">
                          ★ {matchedFin.customerRating}/5
                        </span>
                      ) : matchedFin ? (
                        <button
                          type="button"
                          onClick={() => openCustomerRatingModal(b.id)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                        >
                          Rate &amp; Review ★
                        </button>
                      ) : null
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setInvoiceBill({
                          orderId: b.id,
                          serviceId: 'spa',
                          customerName: matchedFin?.customerName || authSess.customer?.name || 'Customer',
                          customerPhone: matchedFin?.customerPhone,
                          customerAddress: b.address,
                          partnerName: b.specialistName || matchedFin?.partnerName || 'Spa Partner',
                          createdAt: `${b.dateLabel} · ${b.timeSlot}`,
                          status: statusInfo.label,
                          countryCode: matchedFin?.countryCode || authSess.customer?.countryCode || 'AE',
                          paymentMethod: b.paymentMethod || matchedFin?.paymentMethod,
                          deliveryFee: b.serviceFee,
                          discountAmount: b.discountAmount,
                          items: b.items.map((it) => ({
                            label: `${it.name} (${it.duration})`,
                            qty: it.qty,
                            unitPrice: it.priceAmount,
                            total: it.priceAmount * it.qty,
                          })),
                          summary: b.items.map((i) => `${i.qty}x ${i.name}`).join(', '),
                          totalAmount: b.total,
                          viewerRole: 'customer',
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[13px]">receipt_long</span>
                      <span>Bill / Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenServiceById('spa')}
                      className="text-xs font-bold text-[#ff6b35] hover:underline cursor-pointer"
                    >
                      Manage in Spa →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {filteredServiceOrders.map((o) => {
            const statusInfo = resolveServiceOrderStatus(o);
            const matchedFin = finance.orders.find((f) => f.id === o.id);
            const svcPhoto = matchedFin?.orderPhoto || matchedFin?.itemPhotos?.[0]?.photoUrl;
            return (
              <div
                key={o.id}
                className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {o.serviceTitle}
                    </span>
                    <span className="text-xs font-bold text-slate-900">#{o.id}</span>
                  </div>
                  <BookingDecisionBadge statusInfo={statusInfo} compact />
                </div>
                {svcPhoto && (
                  <div className="w-full rounded-xl bg-slate-950/90 border border-slate-200 overflow-hidden flex items-center justify-center">
                    <img
                      src={svcPhoto}
                      alt={o.itemsSummary}
                      className="w-full h-auto max-h-[260px] object-contain mx-auto block"
                    />
                  </div>
                )}
                <div className="text-xs font-semibold text-slate-800">{o.itemsSummary}</div>
                <div className="text-[11px] text-slate-500">
                  {o.timestamp} · Address: {o.address}
                </div>
                <div
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium border flex items-center justify-between gap-2 ${
                    statusInfo.isCancelled
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : statusInfo.isPending
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <span>{statusInfo.subLabel}</span>
                  {statusInfo.isPending && (
                    <button
                      type="button"
                      onClick={() => handleCancelOrder(o.id)}
                      className="px-2 py-0.5 rounded bg-white border border-rose-300 text-rose-700 font-bold text-[10px] hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <LiveOrderTrackingBar
                  compact
                  stageIndex={
                    typeof matchedFin?.flowStageIndex === 'number'
                      ? matchedFin.flowStageIndex
                      : statusInfo.isCompleted
                        ? 5
                        : statusInfo.isPending
                          ? 0
                          : 2
                  }
                  bookingStatus={statusInfo.isCancelled ? 'cancelled' : matchedFin?.bookingStatus}
                  collectedPaymentType={matchedFin ? getOrderPaymentBadgeType(matchedFin) : undefined}
                  paymentClearStatus={matchedFin ? getOrderPaymentClearLabel(matchedFin) : undefined}
                />
                {(o.serviceId === 'mart' || o.serviceId === 'eats' || o.serviceId === 'marketplace') && (
                  <CustomerAssignedRiderCard
                    orderId={o.id}
                    serviceOrder={matchedFin}
                    fulfillmentType={matchedFin?.fulfillmentType || 'delivery'}
                    bookingStatus={statusInfo.isCancelled ? 'cancelled' : matchedFin?.bookingStatus}
                    onOpenGroupChat={(oid) => setGroupChatOrderId(oid)}
                    compact
                  />
                )}
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#ea580c]">
                    {formatPrice(o.total)}
                  </span>
                  <div className="flex items-center gap-2">
                    {statusInfo.isCompleted && (
                      matchedFin?.customerRating ? (
                        <span className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-extrabold">
                          ★ {matchedFin.customerRating}/5
                        </span>
                      ) : matchedFin ? (
                        <button
                          type="button"
                          onClick={() => openCustomerRatingModal(o.id)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                        >
                          Rate &amp; Review ★
                        </button>
                      ) : null
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setInvoiceBill({
                          orderId: o.id,
                          serviceId: matchedFin?.rawServiceId || o.serviceId,
                          serviceName: o.serviceTitle,
                          customerName: matchedFin?.customerName || authSess.customer?.name || 'Customer',
                          customerPhone: matchedFin?.customerPhone,
                          customerAddress: o.address || matchedFin?.customerAddress,
                          partnerName: matchedFin?.partnerName || o.serviceTitle,
                          riderName: matchedFin?.assignedRiderName,
                          createdAt: o.timestamp,
                          status: statusInfo.label,
                          countryCode: matchedFin?.countryCode || authSess.customer?.countryCode || 'AE',
                          paymentMethod: matchedFin?.paymentMethod,
                          deliveryOtp: matchedFin?.deliveryOtp,
                          distanceKm: matchedFin?.distanceKm,
                          summary: o.itemsSummary,
                          totalAmount: o.total,
                          viewerRole: 'customer',
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[13px]">receipt_long</span>
                      <span>Bill / Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenServiceById(o.serviceId)}
                      className="text-xs font-bold text-[#ff6b35] hover:underline cursor-pointer"
                    >
                      Open {o.serviceTitle} →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {filteredExtraUnified.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                    {item.serviceTitle}
                  </span>
                  <span className="text-xs font-bold text-slate-900">#{item.id}</span>
                </div>
                <BookingDecisionBadge statusInfo={item.statusInfo} compact />
              </div>
              {item.orderPhoto && (
                <div className="w-full rounded-xl bg-slate-950/90 border border-slate-200 overflow-hidden flex items-center justify-center">
                  <img
                    src={item.orderPhoto}
                    alt={item.summary}
                    className="w-full h-auto max-h-[260px] object-contain mx-auto block"
                  />
                </div>
              )}
              <div className="text-xs font-semibold text-slate-800">{item.summary}</div>
              <div className="text-[11px] text-slate-500">
                {item.createdAt} · Partner: {item.partnerName}
              </div>
              <div
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium border flex items-center justify-between gap-2 ${
                  item.statusInfo.isCancelled
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : item.statusInfo.isPending
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <span>
                  {item.statusInfo.subLabel}
                  {item.deliveryOtp && item.statusInfo.isAccepted && !item.statusInfo.isCompleted
                    ? ` · OTP: ${item.deliveryOtp}`
                    : ''}
                </span>
                  {item.statusInfo.isPending && (
                  <button
                    type="button"
                    onClick={() => handleCancelOrder(item.id)}
                    className="px-2 py-0.5 rounded bg-white border border-rose-300 text-rose-700 font-bold text-[10px] hover:bg-rose-50 cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                )}
              </div>
              {(() => {
                const finRec = finance.orders.find((f) => f.id === item.id);
                return (
                  <>
                    <LiveOrderTrackingBar
                      compact
                      stageIndex={
                        typeof finRec?.flowStageIndex === 'number'
                          ? finRec.flowStageIndex
                          : item.statusInfo.isCompleted
                            ? 5
                            : item.statusInfo.isPending
                              ? 0
                              : 2
                      }
                      bookingStatus={
                        item.statusInfo.isCancelled ? 'cancelled' : finRec?.bookingStatus
                      }
                      collectedPaymentType={finRec ? getOrderPaymentBadgeType(finRec) : undefined}
                      paymentClearStatus={finRec ? getOrderPaymentClearLabel(finRec) : undefined}
                    />
                    {(item.serviceId === 'mart' ||
                      item.serviceId === 'eats' ||
                      item.serviceId === 'marketplace') && (
                      <CustomerAssignedRiderCard
                        orderId={item.id}
                        serviceOrder={finRec}
                        fulfillmentType={finRec?.fulfillmentType || 'delivery'}
                        bookingStatus={
                          item.statusInfo.isCancelled ? 'cancelled' : finRec?.bookingStatus
                        }
                        onOpenGroupChat={(oid) => setGroupChatOrderId(oid)}
                        compact
                      />
                    )}
                  </>
                );
              })()}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-[#ea580c]">
                  {formatPrice(item.amount)}
                </span>
                <div className="flex items-center gap-2">
                  {item.statusInfo.isCompleted && (
                    item.customerRating ? (
                      <span className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-extrabold">
                        ★ {item.customerRating}/5
                        {item.customerReview ? ` · "${item.customerReview}"` : ''}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCustomerRatingModal(item.id)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                      >
                        Rate &amp; Review ★
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const finRec = finance.orders.find((f) => f.id === item.id);
                      setInvoiceBill({
                        orderId: item.id,
                        serviceId: finRec?.rawServiceId || item.serviceId,
                        serviceName: item.serviceTitle,
                        customerName: finRec?.customerName || item.customerName || 'Customer',
                        customerPhone: finRec?.customerPhone,
                        customerAddress: finRec?.customerAddress,
                        partnerName: finRec?.partnerName || item.partnerName,
                        riderName: finRec?.assignedRiderName,
                        vehicleInfo:
                          [finRec?.vehicleLabel || finRec?.vehicleType, finRec?.plateNumber]
                            .filter(Boolean)
                            .join(' · ') || undefined,
                        createdAt: item.createdAt,
                        status: item.statusInfo.label,
                        countryCode: finRec?.countryCode || item.countryCode || 'AE',
                        paymentMethod: finRec?.paymentMethod,
                        deliveryOtp: finRec?.deliveryOtp || item.deliveryOtp,
                        distanceKm: finRec?.distanceKm,
                        summary: finRec?.summary || item.summary,
                        totalAmount: item.amount,
                        viewerRole: 'customer',
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[13px]">receipt_long</span>
                    <span>Bill / Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenServiceById(item.serviceId)}
                    className="text-xs font-bold text-[#ff6b35] hover:underline cursor-pointer"
                  >
                    Open {item.serviceTitle} →
                  </button>
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      <PartnerPaymentCollectionModal
        isOpen={Boolean(paymentModalOrder)}
        order={paymentModalOrder}
        onClose={() => setPaymentModalOrder(null)}
        onConfirm={(paymentType) => {
          if (!paymentModalOrder) return;
          advanceMartOrderStatus(paymentModalOrder.id, paymentType);
          setPaymentModalOrder(null);
        }}
      />

      {groupChatOrderId && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setGroupChatOrderId(null)}
        >
          <div
            className="w-full sm:max-w-2xl bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[90dvh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#1E293B] text-white flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-extrabold uppercase tracking-wide">
                Order #{groupChatOrderId} · 3-Way Group Chat
              </span>
              <button
                type="button"
                onClick={() => setGroupChatOrderId(null)}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                Close ✕
              </button>
            </div>
            <div className="p-3 flex-1 min-h-0 flex flex-col overflow-hidden">
              <OrderGroupChatView
                viewerRole="customer"
                viewerId={authSess.customer?.id}
                viewerName={authSess.customer?.name || 'Customer'}
                theme="light"
                initialOrderId={groupChatOrderId}
                inModal
              />
            </div>
          </div>
        </div>
      )}
      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
      />
    </div>
  );
}

type WalletWithdrawRecord = SuperAppCustomerWithdrawRecord;

export function WalletTabView({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const { selectedCountry, formatPrice } = useGlobalCurrency();
  const balanceVisibility = useBalanceVisibilityControl();
  const [authSession, setAuthSession] = useState<AuthSession>(() => getAuthSession());
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [balance, setBalance] = useState<number>(() => reconcileSuperAppCustomerWallet().balance);

  const [transactions, setTransactions] = useState<WalletTransaction[]>(
    () => reconcileSuperAppCustomerWallet().txs
  );

  const [withdraws, setWithdraws] = useState<WalletWithdrawRecord[]>(() =>
    getSuperAppCustomerWithdraws()
  );

  const [wdMethod, setWdMethod] = useState<'bank' | 'mobile' | 'global'>('bank');
  const [wdAmount, setWdAmount] = useState('');
  const [wdErr, setWdErr] = useState<string | null>(null);

  const [bankName, setBankName] = useState('Meezan Bank / HBL');
  const [bankHolder, setBankHolder] = useState('');
  const [bankIban, setBankIban] = useState('');

  const [mobProvider, setMobProvider] = useState('JazzCash / Easypaisa');
  const [mobNumber, setMobNumber] = useState('');
  const [mobTitle, setMobTitle] = useState('');

  const [globProvider, setGlobProvider] = useState('PayPal');
  const [globCurrency, setGlobCurrency] = useState('USD');
  const [globAccount, setGlobAccount] = useState('');

  useEffect(() => {
    const rec = reconcileSuperAppCustomerWallet();
    setBalance(rec.balance);
    setTransactions(rec.txs);
    const syncWallet = () => {
      const state = getSuperAppWalletState();
      setBalance(state.balance);
      setTransactions(state.txs);
    };
    const syncWithdraws = () => {
      setWithdraws(getSuperAppCustomerWithdraws());
    };
    const syncAuth = () => {
      setAuthSession(getAuthSession());
    };
    window.addEventListener(SUPERAPP_WALLET_UPDATED_EVENT, syncWallet);
    window.addEventListener(SUPERAPP_CUSTOMER_WITHDRAWS_UPDATED_EVENT, syncWithdraws);
    window.addEventListener('sc-auth-session-updated', syncAuth);
    window.addEventListener('storage', syncWallet);
    window.addEventListener('storage', syncWithdraws);
    return () => {
      window.removeEventListener(SUPERAPP_WALLET_UPDATED_EVENT, syncWallet);
      window.removeEventListener(SUPERAPP_CUSTOMER_WITHDRAWS_UPDATED_EVENT, syncWithdraws);
      window.removeEventListener('sc-auth-session-updated', syncAuth);
      window.removeEventListener('storage', syncWallet);
      window.removeEventListener('storage', syncWithdraws);
    };
  }, []);

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setWdErr(null);
    const amt = Number(wdAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setWdErr('Enter a valid withdrawal amount.');
      return;
    }
    if (amt > balance) {
      setWdErr(`Amount exceeds available wallet balance (${formatPrice(balance)}).`);
      return;
    }

    let methodLabel: WalletWithdrawRecord['method'] = 'Bank Account';
    let providerLabel = bankName;
    let refLabel = '';

    if (wdMethod === 'bank') {
      if (!bankHolder.trim() || !bankIban.trim()) {
        setWdErr('Please fill Account Holder Name and IBAN / Account Number.');
        return;
      }
      refLabel = `${bankHolder.trim()} · ${bankIban.trim().slice(-6)}`;
    } else if (wdMethod === 'mobile') {
      if (!mobNumber.trim()) {
        setWdErr('Please enter your Mobile Number / Wallet ID.');
        return;
      }
      methodLabel = 'Mobile Payment';
      providerLabel = mobProvider;
      refLabel = `${mobTitle.trim() ? `${mobTitle.trim()} · ` : ''}${mobNumber.trim()}`;
    } else {
      if (!globAccount.trim()) {
        setWdErr('Please enter your Global Account Email / ID.');
        return;
      }
      methodLabel = 'Global Payment';
      providerLabel = `${globProvider} (${globCurrency})`;
      refLabel = globAccount.trim();
    }

    const wdRes = submitSuperAppCustomerWithdraw({
      serviceId: 'wallet',
      customerId: authSession.customer?.id,
      customerName: authSession.customer?.name || 'Smart Choice Customer',
      customerMobile: authSession.customer?.mobile,
      countryCode: selectedCountry.code,
      method: methodLabel,
      provider: providerLabel,
      accountRef: refLabel,
      amount: amt,
    });
    if (!wdRes.ok || !wdRes.record) {
      setWdErr(wdRes.error || 'Could not process withdraw request.');
      return;
    }

    if (typeof wdRes.balance === 'number') setBalance(wdRes.balance);
    if (wdRes.txs) setTransactions(wdRes.txs);
    setWithdraws(getSuperAppCustomerWithdraws());
    setWdAmount('');
    onToast(`Withdraw request #${wdRes.record.id} submitted (Pending).`);
  };

  const customerName = authSession.customer?.name || 'Smart Choice Member';
  const customerMobile = authSession.customer?.mobile || '';
  const customerPhoto = authSession.customer?.photoUrl || '';
  const customerId = authSession.customer?.id || '';
  const autoVerifyDocsEnabled = useAutoVerifyDocuments();
  const [custTick, setCustTick] = useState(0);
  const [custServerNotifs, setCustServerNotifs] = useState<
    Array<{ id: string; title: string; message: string; createdAt: string }>
  >([]);
  const matchedCustomerAccount = useMemo(
    () => (customerId ? getCustomerAccounts().find((c) => c.id === customerId) ?? null : null),
    [customerId, custTick]
  );
  const [custDocNumber, setCustDocNumber] = useState(matchedCustomerAccount?.idNumber || '');
  const [custDocExpiry, setCustDocExpiry] = useState(matchedCustomerAccount?.idExpiryDate || '');
  const [custFrontDoc, setCustFrontDoc] = useState<UploadedMediaAsset | null>(
    matchedCustomerAccount?.idFrontPhoto || null
  );
  const [custBackDoc, setCustBackDoc] = useState<UploadedMediaAsset | null>(
    matchedCustomerAccount?.idBackPhoto || null
  );
  const [custDocBusy, setCustDocBusy] = useState(false);

  useEffect(() => {
    if (!customerId) return;
    void fetchServerNotificationsForAccount(customerId).then((list) => {
      if (list.length > 0) setCustServerNotifs(list);
    });
  }, [customerId, custTick]);

  const handleCustWalletIdUpload = async (slot: 'front' | 'back', file?: File) => {
    if (!file) return;
    try {
      const compressed = await compressPartnerPhoto(file, {
        maxDim: PARTNER_PHOTO_MAX_DIM,
        maxBytes: PARTNER_PHOTO_MAX_BYTES,
        originalBytesHint: file.size,
      });
      const quality = await analyzeImageFileQuality(file, compressed.dataUrl);
      const asset: UploadedMediaAsset = {
        url: compressed.dataUrl,
        filePath: `customer_id_${slot}/${file.name}`,
        width: quality.width,
        height: quality.height,
        blurScore: quality.blurScore,
        compressedBytes: compressed.compressedBytes,
        originalBytes: compressed.originalBytes,
      };
      if (slot === 'front') setCustFrontDoc(asset);
      else setCustBackDoc(asset);
    } catch {
      onToast('Could not read selected ID photo.');
    }
  };

  const custStatus = matchedCustomerAccount?.approvalStatus || 'approved';
  const custAutoVerified = Boolean(matchedCustomerAccount?.autoVerified);
  const custLocalNotifs = customerId ? getCustomerNotifications(customerId) : [];

  return (
    <div className="space-y-4">
      {/* Customer Profile Card + Profile Picture Upload */}
      <section className="rounded-2xl p-4 bg-white border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full overflow-hidden bg-[#0B132B] text-white font-extrabold text-sm flex items-center justify-center border border-slate-300 shrink-0">
              {customerPhoto ? (
                <img src={customerPhoto} alt={customerName} className="w-full h-full object-cover" />
              ) : (
                customerName.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-sm font-extrabold text-slate-900 truncate">{customerName}</div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                    custStatus === 'approved'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : custStatus === 'rejected'
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                  }`}
                >
                  {custStatus === 'approved'
                    ? custAutoVerified
                      ? 'Auto Verified'
                      : 'Verified'
                    : custStatus === 'rejected'
                      ? 'Rejected'
                      : 'Pending Review'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {customerMobile ? `${customerMobile} · ${selectedCountry.name}` : 'Customer Account'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={photoInputRef}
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
                    onToast('Profile picture updated!');
                  })
                  .catch(() => onToast('Could not upload profile picture.'));
              }}
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="min-h-[38px] px-3 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px] text-[#FF6B35]">photo_camera</span>
              <span>Upload Photo</span>
            </button>
          </div>
        </div>

        {/* ID / CNIC Document Verification & Re-upload */}
        {customerId && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-slate-900">
                ID / CNIC Verification Documents
              </div>
              {autoVerifyDocsEnabled && (
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase">
                  Auto Verify ON
                </span>
              )}
            </div>
            {matchedCustomerAccount?.rejectReason && (
              <div className="rounded-lg bg-rose-50 border border-rose-300 p-2 text-rose-800 font-semibold">
                Rejected Reason: {matchedCustomerAccount.rejectReason}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={custDocNumber}
                onChange={(e) => setCustDocNumber(e.target.value)}
                placeholder="ID / CNIC Number"
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
              />
              <input
                type="date"
                value={custDocExpiry}
                onChange={(e) => setCustDocExpiry(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="min-h-[40px] rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1.5 flex items-center justify-center gap-1 font-bold text-slate-800 cursor-pointer">
                <span className="material-symbols-outlined text-[15px]">badge</span>
                <span>{custFrontDoc?.url ? 'ID Front Ready ✓' : 'Upload ID Front'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.currentTarget.value = '';
                    void handleCustWalletIdUpload('front', f);
                  }}
                />
              </label>
              <label className="min-h-[40px] rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1.5 flex items-center justify-center gap-1 font-bold text-slate-800 cursor-pointer">
                <span className="material-symbols-outlined text-[15px]">credit_card</span>
                <span>{custBackDoc?.url ? 'ID Back Ready ✓' : 'Upload ID Back'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.currentTarget.value = '';
                    void handleCustWalletIdUpload('back', f);
                  }}
                />
              </label>
            </div>
            <button
              type="button"
              disabled={custDocBusy}
              onClick={async () => {
                if (!custFrontDoc?.url && !custBackDoc?.url) {
                  onToast('Please upload ID / CNIC photo first.');
                  return;
                }
                setCustDocBusy(true);
                try {
                  const docsPatch = {
                    ...(custDocNumber.trim() ? { idNumber: custDocNumber.trim() } : {}),
                    ...(custDocExpiry.trim() ? { idExpiryDate: custDocExpiry.trim() } : {}),
                    ...(custFrontDoc ? { idFrontPhoto: custFrontDoc } : {}),
                    ...(custBackDoc ? { idBackPhoto: custBackDoc } : {}),
                  };
                  updateCustomerAccountFromAdmin(customerId, {
                    ...(autoVerifyDocsEnabled ? {} : { approvalStatus: 'pending' }),
                    ...docsPatch,
                  });
                  await syncCustomerAccountToServer({
                    id: customerId,
                    name: customerName,
                    mobile: customerMobile,
                    email: authSession.customer?.email,
                    countryCode: selectedCountry.code,
                    ...docsPatch,
                  });
                  if (autoVerifyDocsEnabled) {
                    const autoRes = await runAutoVerifyDocumentsOnServer({
                      role: 'customer',
                      userId: customerId,
                      name: customerName,
                      mobile: customerMobile,
                      countryCode: selectedCountry.code,
                      customerDocs: docsPatch,
                      documents: [
                        {
                          docKey: 'id_front',
                          docType: 'ID / CNIC Front',
                          required: true,
                          expiryDate: custDocExpiry.trim() || undefined,
                          documentNumber: custDocNumber.trim() || undefined,
                          asset: custFrontDoc || undefined,
                        },
                        {
                          docKey: 'id_back',
                          docType: 'ID / CNIC Back',
                          required: true,
                          expiryDate: custDocExpiry.trim() || undefined,
                          documentNumber: custDocNumber.trim() || undefined,
                          asset: custBackDoc || undefined,
                        },
                      ],
                    });
                    if (autoRes.decision === 'auto_verified') {
                      onToast('ID / CNIC Auto Verified!');
                    } else if (autoRes.decision === 'rejected') {
                      onToast(autoRes.rejectReason || 'Document rejected.');
                    }
                  } else {
                    onToast('Documents saved for Admin review.');
                  }
                  setCustTick((t) => t + 1);
                } finally {
                  setCustDocBusy(false);
                }
              }}
              className="w-full min-h-[38px] rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
            >
              {custDocBusy
                ? 'Checking...'
                : autoVerifyDocsEnabled
                  ? 'Upload & Auto Verify ID / CNIC'
                  : 'Save ID / CNIC Documents'}
            </button>
            {(custServerNotifs.length > 0 || custLocalNotifs.length > 0) && (
              <div className="rounded-lg bg-white border border-slate-200 p-2 space-y-1">
                <div className="text-[10px] font-extrabold uppercase text-slate-500">
                  Account &amp; WhatsApp Alerts
                </div>
                {(custServerNotifs.length > 0 ? custServerNotifs : custLocalNotifs)
                  .slice(0, 3)
                  .map((n) => (
                    <div key={n.id} className="text-[11px] text-slate-800">
                      <span className="font-bold">{n.title}: </span>
                      <span>{n.message}</span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </section>

      {balanceVisibility.showCustomerBalance && (
        <section className="rounded-2xl p-5 bg-gradient-to-br from-[#0B132B] via-[#1C2541] to-[#2A365B] text-white shadow-lg border border-white/10">
          <div className="flex items-center justify-between gap-2">
            <h1
              className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              Your Balance: {formatPrice(balance)}
            </h1>
            <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-[#D4AF37]/35 text-xs font-bold">
              {selectedCountry.flag} {selectedCountry.currency}
            </div>
          </div>
        </section>
      )}

      <CustomerBonusReferralCard
        variant="light"
        session={authSession}
        customerName={customerName}
        customerPhone={customerMobile}
        onNotify={onToast}
      />

      {/* Withdraw Funds Section */}
      <section className="rounded-2xl p-4 sm:p-5 bg-[#1C2541] border border-white/10 text-white shadow-lg space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2
            className="text-sm sm:text-base font-bold text-white flex items-center gap-2"
            style={{ fontFamily: 'Space Grotesk, sans-serif' }}
          >
            <span className="material-symbols-outlined text-[#FF6B35] text-[20px]">payments</span>
            <span>Withdraw Funds</span>
          </h2>
          <span className="text-[11px] font-bold text-[#D4AF37]">Select Method</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'bank', label: 'Bank Account', icon: 'account_balance' },
              { id: 'mobile', label: 'Mobile Payment', icon: 'smartphone' },
              { id: 'global', label: 'Global Payment', icon: 'public' },
            ] as const
          ).map((tab) => {
            const active = wdMethod === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setWdMethod(tab.id);
                  setWdErr(null);
                }}
                className={`min-h-[56px] py-2 px-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FF6B35]/15 border-[#FF6B35] text-[#FF6B35] font-bold'
                    : 'bg-[#161F36] border-[#334155] text-slate-300 hover:text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
                <span className="text-[10px] sm:text-[11px] leading-tight whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleWithdrawSubmit} className="space-y-3">
          {wdMethod === 'bank' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="min-h-[42px] bg-[#161F36] border border-[#334155] rounded-xl px-3 text-xs text-white focus:outline-none focus:border-[#FF6B35]"
              >
                <option value="Meezan Bank / HBL">Meezan Bank / HBL</option>
                <option value="Emirates NBD">Emirates NBD</option>
                <option value="Dubai Islamic Bank (DIB)">Dubai Islamic Bank (DIB)</option>
                <option value="First Abu Dhabi Bank (FAB)">First Abu Dhabi Bank (FAB)</option>
                <option value="Mashreq Bank">Mashreq Bank</option>
                <option value="Other Local / Intl Bank">Other Local / Intl Bank</option>
              </select>
              <input
                type="text"
                value={bankHolder}
                onChange={(e) => setBankHolder(e.target.value)}
                placeholder="Account Holder Name *"
                className="min-h-[42px] bg-[#161F36] border border-[#334155] rounded-xl px-3 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
              />
              <input
                type="text"
                value={bankIban}
                onChange={(e) => setBankIban(e.target.value)}
                placeholder="IBAN / Account No. *"
                className="min-h-[42px] bg-[#161F36] border border-[#334155] rounded-xl px-3 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
              />
            </div>
          )}

          {wdMethod === 'mobile' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={mobProvider}
                onChange={(e) => setMobProvider(e.target.value)}
                className="min-h-[42px] bg-[#161F36] border border-[#334155] rounded-xl px-3 text-xs text-white focus:outline-none focus:border-[#FF6B35]"
              >
                <option value="JazzCash / Easypaisa">JazzCash / Easypaisa</option>
                <option value="Apple Pay / Wallet">Apple Pay / Wallet</option>
                <option value="Payit Wallet">Payit Wallet</option>
                <option value="Careem Pay">Careem Pay</option>
                <option value="STC Pay">STC Pay</option>
              </select>
              <input
                type="tel"
                value={mobNumber}
                onChange={(e) => setMobNumber(e.target.value)}
                placeholder="Mobile Number / Wallet ID *"
                className="min-h-[42px] bg-[#161F36] border border-[#334155] rounded-xl px-3 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
              />
              <input
                type="text"
                value={mobTitle}
                onChange={(e) => setMobTitle(e.target.value)}
                placeholder="Registered Name"
                className="min-h-[42px] bg-[#161F36] border border-[#334155] rounded-xl px-3 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
              />
            </div>
          )}

          {wdMethod === 'global' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={globProvider}
                onChange={(e) => setGlobProvider(e.target.value)}
                className="min-h-[42px] bg-[#161F36] border border-[#334155] rounded-xl px-3 text-xs text-white focus:outline-none focus:border-[#FF6B35]"
              >
                <option value="PayPal">PayPal</option>
                <option value="Wise">Wise (TransferWise)</option>
                <option value="Payoneer">Payoneer</option>
                <option value="Western Union">Western Union</option>
                <option value="Visa / Mastercard Direct">Visa / Mastercard Direct</option>
              </select>
              <select
                value={globCurrency}
                onChange={(e) => setGlobCurrency(e.target.value)}
                className="min-h-[42px] bg-[#161F36] border border-[#334155] rounded-xl px-3 text-xs text-white focus:outline-none focus:border-[#FF6B35]"
              >
                <option value="USD">USD ($)</option>
                <option value="AED">AED</option>
                <option value="PKR">PKR (Rs)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="SAR">SAR</option>
              </select>
              <input
                type="text"
                value={globAccount}
                onChange={(e) => setGlobAccount(e.target.value)}
                placeholder="Account Email / ID *"
                className="min-h-[42px] bg-[#161F36] border border-[#334155] rounded-xl px-3 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              min="1"
              step="any"
              value={wdAmount}
              onChange={(e) => setWdAmount(e.target.value)}
              placeholder="Withdraw Amount"
              className="flex-1 min-w-[140px] min-h-[44px] bg-[#161F36] border border-[#334155] rounded-xl px-3 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
            />
            {[50, 100, 250].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setWdAmount(String(Math.min(balance, amt)))}
                className="min-h-[40px] px-2.5 rounded-lg bg-[#161F36] border border-[#334155] hover:border-[#D4AF37] text-[11px] font-bold text-slate-200 cursor-pointer tabular-nums"
              >
                {amt}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setWdAmount(String(balance))}
              className="min-h-[40px] px-3 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[11px] font-extrabold text-[#D4AF37] cursor-pointer"
            >
              Max
            </button>
          </div>

          {wdErr && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-medium">
              {wdErr}
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#FF6B35] hover:bg-[#F77F00] border-t border-white/20 text-white text-xs sm:text-sm font-bold shadow-[0_8px_24px_-2px_rgba(255,107,53,0.35)] flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-[18px]">outbox</span>
            <span>Request Withdraw</span>
          </button>
        </form>

        {withdraws.length > 0 && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
              Recent Withdraw Requests
            </div>
            <div className="space-y-1.5">
              {withdraws.slice(0, 4).map((w) => (
                <div
                  key={w.id}
                  className="p-2.5 rounded-xl bg-[#0B132B]/70 border border-white/10 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      {w.method} · {w.provider}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      #{w.id} · {w.accountRef} · {w.date}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-extrabold text-[#D4AF37] tabular-nums">
                      -{formatPrice(w.amount)}
                    </div>
                    <span
                      className={`inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                        w.status === 'Accepted'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : w.status === 'Rejected'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                      }`}
                    >
                      {w.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm space-y-2.5">
        <h2
          className="text-sm font-bold text-[#0f172a] uppercase tracking-wide"
          style={{ fontFamily: 'Space Grotesk, sans-serif' }}
        >
          Active Cashback Vouchers
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SPECIAL_OFFERS.slice(0, 2).map((offer) => (
            <div
              key={offer.id}
              className="p-3 rounded-xl bg-orange-50/70 border border-orange-200 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#0f172a] truncate">{offer.title}</div>
                <div className="text-[11px] text-[#ea580c] font-semibold">Code: {offer.code}</div>
              </div>
              <span className="px-2 py-1 rounded-lg bg-[#ff6b35] text-white text-[10px] font-bold shrink-0">
                {offer.discount}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm space-y-2.5">
        <h2
          className="text-sm font-bold text-[#0f172a] uppercase tracking-wide"
          style={{ fontFamily: 'Space Grotesk, sans-serif' }}
        >
          Recent Wallet Activity
        </h2>
        <div className="divide-y divide-slate-100">
          {transactions.map((tx) => (
            <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-slate-800 truncate">{tx.title}</div>
                <div className="text-[11px] text-slate-400">{tx.date}</div>
              </div>
              <div className="text-right shrink-0">
                <span
                  className={`font-extrabold tabular-nums block ${
                    tx.type === 'credit'
                      ? 'text-emerald-600'
                      : tx.type === 'neutral'
                        ? 'text-slate-700'
                        : 'text-rose-600'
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
      </section>

      {/* Company Bank, Mobile Payment, Global Bank & Payment Screenshot Upload — Bottom of Page */}
      <CompanyPaymentBanner
        variant="light"
        serviceId="wallet"
        serviceName="Smart Choice Wallet — Pay Company"
      />
    </div>
  );
}
