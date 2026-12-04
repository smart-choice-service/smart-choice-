import React, { useMemo, useState } from 'react';
import { LiveOrderTrackingBar } from '../components/LiveOrderTrackingBar';
import { MainMenuButton } from '../components/MainMenuDrawer';
import { BottomNav, RefundRequestModal } from '../components/SharedWidgets';
import { useSmartDrive } from '../context/SmartDriveContext';
import type { OrderRecord } from '../types';
import { useAppTranslations } from '../utils/appTranslations';
import { formatDuration, tr } from '../utils/i18nAndCurrency';
import {
  calculateCommissionSplit,
  getCountryPaymentLabels,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  openCustomerRatingModal,
  recordServiceOrderToFinanceLedger,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import { ServiceInvoiceModal } from '../components/ServiceInvoiceModal';
import type { ServiceBillData } from '../utils/pdfGenerator';

type CustomerOrderFilter = 'all' | 'pending' | 'accepted' | 'completed' | 'cancelled';
type CustomerTimeFilter = 'all' | 'daily' | 'weekly' | 'monthly';

function isOrderInTimeRange(createdAtIso: string | undefined, range: CustomerTimeFilter): boolean {
  if (range === 'all') return true;
  if (!createdAtIso) return true;
  const dt = new Date(createdAtIso);
  if (Number.isNaN(dt.getTime())) return true;
  const now = new Date();
  if (range === 'daily') {
    return (
      dt.getFullYear() === now.getFullYear() &&
      dt.getMonth() === now.getMonth() &&
      dt.getDate() === now.getDate()
    );
  }
  const diffMs = now.getTime() - dt.getTime();
  if (range === 'weekly') {
    return diffMs <= 7 * 86400 * 1000;
  }
  return (
    diffMs <= 30 * 86400 * 1000 ||
    (dt.getFullYear() === now.getFullYear() && dt.getMonth() === now.getMonth())
  );
}

function getOrderStatusMeta(status?: string, driverName?: string) {
  const st = (status || 'pending').toLowerCase();
  if (st === 'cancelled') {
    return {
      key: 'cancelled' as const,
      label: 'Cancelled',
      headerBadge: 'bg-rose-500 text-white',
      bodyBadge: 'bg-rose-100 text-rose-800 border border-rose-200',
      bannerCls: 'bg-rose-50 border-rose-200 text-rose-900',
      bannerText: 'This booking was cancelled.',
    };
  }
  if (st === 'completed') {
    return {
      key: 'completed' as const,
      label: 'Completed',
      headerBadge: 'bg-emerald-500 text-white',
      bodyBadge: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
      bannerCls: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      bannerText: `Completed with Driver ${driverName || ''}`.trim(),
    };
  }
  if (st === 'in_transit') {
    return {
      key: 'accepted' as const,
      label: 'Accepted · In Transit',
      headerBadge: 'bg-blue-500 text-white',
      bodyBadge: 'bg-blue-100 text-blue-800 border border-blue-200',
      bannerCls: 'bg-blue-50 border-blue-200 text-blue-900',
      bannerText: `Accepted by Driver ${driverName || ''} — trip in transit.`,
    };
  }
  if (st === 'accepted') {
    return {
      key: 'accepted' as const,
      label: 'Accepted',
      headerBadge: 'bg-emerald-500 text-white',
      bodyBadge: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
      bannerCls: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      bannerText: `Accepted by Driver ${driverName || ''}`.trim(),
    };
  }
  return {
    key: 'pending' as const,
    label: 'Pending',
    headerBadge: 'bg-amber-500 text-white',
    bodyBadge: 'bg-amber-100 text-amber-800 border border-amber-200',
    bannerCls: 'bg-amber-50 border-amber-200 text-amber-900',
    bannerText: 'Waiting for Driver to accept your booking.',
  };
}

export const OrderDetailsScreen: React.FC = () => {
  const {
    navigate,
    role,
    language,
    vatPct,
    orders,
    activeOrder,
    setActiveOrderId,
    setChatThreadId,
    updateOrder,
    showToast,
    refundRequests,
    countryCode,
    formatAmount,
  } = useSmartDrive();
  const { t: at } = useAppTranslations();

  const finance = useServiceFinance();
  const driveRule = finance.rules.drive;
  const countryPay = getCountryPaymentLabels(countryCode);

  const [refundOpen, setRefundOpen] = useState(false);
  const [refundOrderId, setRefundOrderId] = useState<string | undefined>(activeOrder.id);
  const [timeFilter, setTimeFilter] = useState<CustomerTimeFilter>('monthly');
  const [statusFilter, setStatusFilter] = useState<CustomerOrderFilter>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);

  const isDriver = role === 'driver';
  const isAdmin = role === 'admin';

  const sortedCustomerOrders = useMemo(() => {
    return [...orders].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [orders]);

  const timeScopedOrders = useMemo(() => {
    return sortedCustomerOrders.filter((o) => isOrderInTimeRange(o.createdAt, timeFilter));
  }, [sortedCustomerOrders, timeFilter]);

  const timeCounts = useMemo(() => {
    return {
      daily: sortedCustomerOrders.filter((o) => isOrderInTimeRange(o.createdAt, 'daily')).length,
      weekly: sortedCustomerOrders.filter((o) => isOrderInTimeRange(o.createdAt, 'weekly')).length,
      monthly: sortedCustomerOrders.filter((o) => isOrderInTimeRange(o.createdAt, 'monthly')).length,
      all: sortedCustomerOrders.length,
    };
  }, [sortedCustomerOrders]);

  const counts = useMemo(() => {
    let pending = 0;
    let accepted = 0;
    let completed = 0;
    let cancelled = 0;
    for (const o of timeScopedOrders) {
      const st = (o.status || 'pending').toLowerCase();
      if (st === 'pending') pending += 1;
      else if (st === 'accepted' || st === 'in_transit') accepted += 1;
      else if (st === 'completed') completed += 1;
      else if (st === 'cancelled') cancelled += 1;
    }
    return { all: timeScopedOrders.length, pending, accepted, completed, cancelled };
  }, [timeScopedOrders]);

  const filteredCustomerOrders = useMemo(() => {
    return timeScopedOrders.filter((o) => {
      const st = (o.status || 'pending').toLowerCase();
      if (statusFilter === 'all') return true;
      if (statusFilter === 'pending') return st === 'pending';
      if (statusFilter === 'accepted') return st === 'accepted' || st === 'in_transit';
      if (statusFilter === 'completed') return st === 'completed';
      if (statusFilter === 'cancelled') return st === 'cancelled';
      return true;
    });
  }, [timeScopedOrders, statusFilter]);

  const filteredTotalAmount = useMemo(() => {
    return filteredCustomerOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
  }, [filteredCustomerOrders]);

  if (!isDriver && !isAdmin) {
    const filterTabs: Array<{ id: CustomerOrderFilter; label: string; count: number }> = [
      { id: 'all', label: 'All', count: counts.all },
      { id: 'pending', label: 'Pending', count: counts.pending },
      { id: 'accepted', label: 'Accepted', count: counts.accepted },
      { id: 'completed', label: 'Completed', count: counts.completed },
      ...(counts.cancelled > 0
        ? [{ id: 'cancelled' as const, label: 'Cancelled', count: counts.cancelled }]
        : []),
    ];

    const renderOrderCard = (ord: OrderRecord) => {
      const meta = getOrderStatusMeta(ord.status, ord.driverName);
      const isExpanded = expandedOrderId === ord.id;
      const ordSubtotal = ord.baseFare + ord.distanceCharge;
      const ordVatPct = ord.vatPct ?? vatPct;
      const ordRefunds = refundRequests.filter((r) => r.orderId === ord.id);
      const rawSt = (ord.status || 'pending').toLowerCase();

      return (
        <article
          key={ord.id}
          className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition-all ${
            isExpanded ? 'border-orange ring-1 ring-orange/30' : 'border-light-outline'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setActiveOrderId(ord.id);
              setExpandedOrderId((curr) => (curr === ord.id ? null : ord.id));
            }}
            className="w-full p-4 text-left space-y-2.5 cursor-pointer hover:bg-slate-50/70 transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-headline text-sm font-extrabold text-navy block leading-snug">
                  Order #{ord.id} - {ord.vehicleLabel} - {ord.driverName || 'Assigning Driver'}
                </span>
                {ord.createdAt && (
                  <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                    {new Date(ord.createdAt).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}{' '}
                    • {ord.startTime}
                  </span>
                )}
              </div>
              <span
                className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase shrink-0 ${meta.bodyBadge}`}
              >
                {meta.label}
              </span>
            </div>

            <div className="space-y-1 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-200/80">
              <div className="flex items-start gap-1.5 text-navy font-semibold">
                <span className="material-symbols-outlined text-emerald-600 text-sm mt-0.5 shrink-0">
                  radio_button_checked
                </span>
                <span className="leading-snug">
                  <strong className="text-slate-500 font-bold">Pickup:</strong> {ord.pickup}
                </span>
              </div>
              <div className="flex items-start gap-1.5 text-navy font-semibold">
                <span className="material-symbols-outlined text-orange text-sm mt-0.5 shrink-0">
                  location_on
                </span>
                <span className="leading-snug">
                  <strong className="text-slate-500 font-bold">Drop:</strong> {ord.dropoff}
                </span>
              </div>
            </div>

            {(() => {
              const finRec = finance.orders.find((f) => f.id === ord.id);
              const fallbackStage =
                rawSt === 'completed'
                  ? 5
                  : rawSt === 'in_transit'
                    ? 4
                    : rawSt === 'accepted'
                      ? 1
                      : 0;
              const payBadge = finRec
                ? getOrderPaymentBadgeType(finRec)
                : ord.collectedPaymentType ||
                  (ord.paymentMethod === 'cash'
                    ? 'CASH'
                    : ord.paymentMethod === 'card'
                      ? 'CARD'
                      : 'ONLINE');
              const clearLabel = finRec
                ? getOrderPaymentClearLabel(finRec)
                : ord.paymentClearStatus;
              return (
                <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                  <LiveOrderTrackingBar
                    compact
                    stageIndex={
                      typeof finRec?.flowStageIndex === 'number'
                        ? finRec.flowStageIndex
                        : typeof ord.flowStageIndex === 'number'
                          ? ord.flowStageIndex
                          : fallbackStage
                    }
                    bookingStatus={rawSt === 'cancelled' ? 'cancelled' : finRec?.bookingStatus}
                    collectedPaymentType={payBadge}
                    paymentClearStatus={clearLabel}
                  />
                </div>
              );
            })()}

            <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
              <span className="font-mono font-bold text-navy truncate">
                {ord.distanceKm} KM - {formatDuration(ord.durationMins)} -{' '}
                <span className="text-orange font-extrabold">{formatAmount(ord.totalAmount)}</span>
              </span>
              <span className="font-bold text-navy flex items-center gap-0.5 shrink-0 bg-slate-100 px-2 py-1 rounded-lg">
                <span>{isExpanded ? 'Hide Details' : 'View Details'}</span>
                <span className="material-symbols-outlined text-sm">
                  {isExpanded ? 'expand_less' : 'expand_more'}
                </span>
              </span>
            </div>
            {rawSt === 'completed' && (() => {
              const finMatch = finance.orders.find((f) => f.id === ord.id);
              const existingRating =
                finMatch?.customerRating ??
                (typeof ord.rating === 'number' && ord.rating >= 1 && (ord.ratedAtIso || ord.reviewText || finMatch?.customerRating)
                  ? ord.rating
                  : undefined);
              const existingReview = finMatch?.customerReview ?? ord.reviewText;
              return (
                <div
                  className="pt-1 flex items-center justify-between gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  {existingRating ? (
                    <div className="w-full rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] flex items-center justify-between gap-2">
                      <span className="font-extrabold text-amber-800">
                        Your Rating: {'★'.repeat(existingRating)}{'☆'.repeat(5 - existingRating)} ({existingRating}/5)
                      </span>
                      {existingReview ? (
                        <span className="text-slate-600 truncate max-w-[55%]">
                          &ldquo;{existingReview}&rdquo;
                        </span>
                      ) : null}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!finMatch) {
                          recordServiceOrderToFinanceLedger({
                            id: ord.id,
                            serviceId: 'drive',
                            serviceName: `Smart Drive (${ord.vehicleLabel})`,
                            customerName: ord.customerName || 'Customer',
                            customerAddress: `${ord.pickup} → ${ord.dropoff}`,
                            partnerId: ord.driverId,
                            partnerName: ord.driverName || 'Smart Drive Driver',
                            summary: `${ord.pickup} → ${ord.dropoff} (${ord.vehicleLabel})`,
                            amount: ord.totalAmount,
                            paymentMethod: ord.paymentMethod === 'cash' ? 'Cash' : 'Card',
                            countryCode: (ord.regionCode || 'AE').toUpperCase(),
                            skipRemoteSync: true,
                          });
                        }
                        openCustomerRatingModal(ord.id);
                      }}
                      className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">star</span>
                      <span>Rate &amp; Review Delivery</span>
                    </button>
                  )}
                </div>
              );
            })()}
          </button>

          {isExpanded && (
            <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3 bg-slate-50/40">
              <div
                className={`rounded-xl border px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 ${meta.bannerCls}`}
              >
                <span>{meta.bannerText}</span>
                {rawSt === 'pending' && (
                  <button
                    type="button"
                    onClick={() => {
                      void updateOrder(ord.id, { status: 'cancelled' }).then(() => {
                        showToast('Booking Cancelled', `Order #${ord.id} cancelled.`, 'warning');
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-700 font-bold text-[11px] hover:bg-rose-50 shrink-0 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>

              <div className="bg-white rounded-xl p-3 border border-slate-200 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Price</span>
                  <strong className="font-mono text-navy">
                    {formatAmount(isAdmin ? ordSubtotal : ord.totalAmount)}
                  </strong>
                </div>
                {isAdmin && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">
                      {tr('vatLabel', language)} ({ordVatPct}%)
                    </span>
                    <strong className="font-mono text-navy">{formatAmount(ord.vatAmount)}</strong>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-slate-200 pt-1.5">
                  <span className="font-bold text-navy">
                    {ord.paymentMethod === 'cash' ? 'Total Payable (Cash)' : 'Total Paid'}
                  </span>
                  <strong className="font-headline font-black text-orange text-base font-mono">
                    {formatAmount(ord.totalAmount)}
                  </strong>
                </div>
                <div className="text-[10px] text-slate-500 pt-0.5">
                  Payment: {ord.paymentLabel || ord.paymentMethod}
                </div>
              </div>

              {ordRefunds.length > 0 && (
                <div className="space-y-1.5">
                  {ordRefunds.map((ref) => (
                    <div
                      key={ref.id}
                      className={`p-2.5 rounded-xl border text-xs ${
                        ref.status === 'pending'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-emerald-50 border-emerald-400 text-emerald-950'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>
                          {ref.status === 'pending'
                            ? 'Refund Request Pending'
                            : ref.status === 'approved_bank'
                              ? `Refund of ${ref.amountAed} AED Done by Bank`
                              : `Refund of ${ref.amountAed} AED Done by Cash`}
                        </span>
                        <span className="font-mono">{formatAmount(ref.amountAed)}</span>
                      </div>
                      <p className="text-[11px] opacity-85 mt-0.5">Reason: {ref.reason}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveOrderId(ord.id);
                    setChatThreadId(ord.id);
                    navigate('chat');
                  }}
                  className="py-2.5 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm text-orange">chat</span>
                  <span>Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveOrderId(ord.id);
                    navigate('map');
                  }}
                  className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-navy font-headline text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm text-orange">near_me</span>
                  <span>Track Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRefundOrderId(ord.id);
                    setRefundOpen(true);
                  }}
                  className="py-2.5 rounded-xl bg-orange/10 hover:bg-orange/20 border border-orange text-navy font-headline text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm text-orange">currency_exchange</span>
                  <span>Refund</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  setInvoiceBill({
                    orderId: ord.id,
                    serviceId: 'drive',
                    serviceName: 'Smart Drive',
                    customerName: ord.customerName || 'Customer',
                    customerAddress: `${ord.pickup} → ${ord.dropoff}`,
                    partnerName: ord.driverName || 'Smart Drive Driver',
                    vehicleInfo: ord.vehicleLabel,
                    createdAt: ord.startTime || ord.createdAt,
                    status: meta.label,
                    countryCode: ord.regionCode || countryCode,
                    paymentMethod: ord.paymentLabel || ord.paymentMethod,
                    distanceKm: ord.distanceKm,
                    summary: `${ord.vehicleLabel}: ${ord.pickup} → ${ord.dropoff}`,
                    totalAmount: ord.totalAmount,
                    viewerRole: 'customer',
                  })
                }
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">receipt_long</span>
                <span>Bill / Print Invoice</span>
              </button>
            </div>
          )}
        </article>
      );
    };

    return (
      <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased flex flex-col justify-between pb-24">
        <header className="bg-navy text-white px-4 pt-3 pb-3 sticky top-0 z-30 shadow-md">
          <div className="max-w-md mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => navigate('customer-home')}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Back"
              >
                <span className="material-symbols-outlined text-lg">arrow_back</span>
              </button>
              <MainMenuButton showLabel={false} />
              <div className="min-w-0">
                <h1 className="font-headline text-headline-md tracking-wide text-white leading-tight">
                  Order List
                </h1>
                <p className="font-body text-[11px] text-orange font-semibold">
                  Pending • Accepted • Completed
                </p>
              </div>
            </div>

            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/15 text-white">
              {orders.length} Orders
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 max-w-md mx-auto w-full space-y-3">
          {/* Daily / Weekly / Monthly / All Filters */}
          <div className="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
            {(
              [
                { id: 'daily', label: 'Daily', count: timeCounts.daily },
                { id: 'weekly', label: 'Weekly', count: timeCounts.weekly },
                { id: 'monthly', label: 'Monthly', count: timeCounts.monthly },
                { id: 'all', label: 'All', count: timeCounts.all },
              ] as Array<{ id: CustomerTimeFilter; label: string; count: number }>
            ).map((tf) => {
              const active = timeFilter === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeFilter(tf.id)}
                  className={`py-2 px-1 rounded-xl text-[11px] font-headline font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                    active
                      ? 'bg-orange text-white shadow-xs'
                      : 'text-navy hover:bg-slate-100'
                  }`}
                >
                  <span>{tf.label}</span>
                  <span
                    className={`text-[9px] px-1.5 py-0.2 rounded-full font-mono ${
                      active ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tf.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {filterTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-navy text-white border-navy shadow-xs'
                      : 'bg-white text-navy border-slate-200 hover:border-orange'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                      active ? 'bg-orange text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {filteredCustomerOrders.length === 0 ? (
            <section className="bg-white rounded-2xl p-6 border border-light-outline shadow-sm text-center space-y-2">
              <span className="material-symbols-outlined text-3xl text-slate-400">receipt_long</span>
              <p className="font-headline font-bold text-sm text-navy">
                {orders.length === 0 ? 'No orders yet' : `No orders for ${timeFilter} / ${statusFilter}`}
              </p>
              <p className="text-xs text-slate-500">
                Try switching between Daily, Weekly, Monthly, or All to view your rides.
              </p>
              <button
                type="button"
                onClick={() => navigate('customer-home')}
                className="mt-2 px-4 py-2 rounded-xl bg-orange text-white font-headline text-xs font-bold cursor-pointer"
              >
                Book a Ride
              </button>
            </section>
          ) : (
            <div className="space-y-3">
              {filteredCustomerOrders.map((ord) => renderOrderCard(ord))}
            </div>
          )}

          {/* TOTAL ORDERS & TOTAL AMOUNT BAR */}
          <section className="bg-navy text-white rounded-2xl p-3.5 shadow-md border border-navy-dark flex items-center justify-between gap-2 text-xs">
            <div>
              <span className="text-[10px] text-slate-300 uppercase font-bold block">Total Orders</span>
              <strong className="font-headline font-black text-base text-white">
                Total Orders: {filteredCustomerOrders.length}
              </strong>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-orange uppercase font-bold block">Total Amount</span>
              <strong className="font-mono font-black text-base text-emerald-300">
                {formatAmount(filteredTotalAmount)}
              </strong>
            </div>
          </section>
        </main>

        <RefundRequestModal
          open={refundOpen}
          onClose={() => setRefundOpen(false)}
          requesterRole="customer"
          initialOrderId={refundOrderId}
        />

        <ServiceInvoiceModal
          open={Boolean(invoiceBill)}
          onClose={() => setInvoiceBill(null)}
          bill={invoiceBill}
          onNotify={(msg) => showToast('Invoice', msg, 'info')}
        />

        <BottomNav active="orders" />
      </div>
    );
  }

  // Driver / Admin single-order detail view
  const driveSplit = calculateCommissionSplit(
    activeOrder.totalAmount,
    driveRule.platformCommissionPct
  );
  const priceSubtotal = activeOrder.baseFare + activeOrder.distanceCharge;
  const orderVatPct = activeOrder.vatPct ?? vatPct;
  const orderRefunds = refundRequests.filter((r) => r.orderId === activeOrder.id);
  const rawSt = (activeOrder.status || 'pending').toLowerCase();
  const orderDecisionMeta = getOrderStatusMeta(activeOrder.status, activeOrder.driverName);

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased flex flex-col justify-between pb-24">
      <header className="bg-navy text-white px-4 pt-3 pb-3 sticky top-0 z-30 shadow-md">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate(isDriver ? 'driver-home' : 'admin')}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Back"
            >
              <span className="material-symbols-outlined text-lg">arrow_back</span>
            </button>
            <MainMenuButton showLabel={false} />
            <div className="min-w-0">
              <h1 className="font-headline text-headline-md tracking-wide text-white leading-tight">
                {tr('navOrders', language)}
              </h1>
              <p className="font-body text-[11px] text-orange font-semibold">
                Order #{activeOrder.id}
              </p>
            </div>
          </div>

          <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase ${orderDecisionMeta.headerBadge}`}>
            {orderDecisionMeta.label}
          </span>
        </div>
      </header>

      <main className="flex-1 p-4 max-w-md mx-auto w-full flex flex-col justify-center">
        <section className="bg-white rounded-2xl p-5 border border-light-outline shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <span className="font-label text-[11px] text-slate-400 uppercase tracking-wider block">
                Order ID
              </span>
              <p className="font-headline text-title-lg text-navy font-extrabold">
                #{activeOrder.id}
              </p>
            </div>
            <div className="text-right">
              <span className="font-label text-[11px] text-slate-400 uppercase tracking-wider block">
                Status
              </span>
              <span className={`inline-block mt-0.5 text-xs font-bold px-2.5 py-1 rounded-lg uppercase font-mono ${orderDecisionMeta.bodyBadge}`}>
                {orderDecisionMeta.label}
              </span>
            </div>
          </div>

          <div className={`rounded-xl border px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 ${orderDecisionMeta.bannerCls}`}>
            <span>{orderDecisionMeta.bannerText}</span>
            {rawSt === 'pending' && !isDriver && !isAdmin && (
              <button
                type="button"
                onClick={() => {
                  void updateOrder(activeOrder.id, { status: 'cancelled' }).then(() => {
                    showToast('Booking Cancelled', `Order #${activeOrder.id} cancelled.`, 'warning');
                  });
                }}
                className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-700 font-bold text-[11px] hover:bg-rose-50 shrink-0 cursor-pointer"
              >
                {at.cancelBookingBtn}
              </button>
            )}
          </div>

          <div className="space-y-2.5 text-xs border-b border-slate-100 pb-3">
            <div className="flex items-start gap-2.5">
              <span className="material-symbols-outlined text-emerald-600 text-lg mt-0.5 shrink-0">
                radio_button_checked
              </span>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Pickup</span>
                <p className="font-semibold text-navy text-sm">{activeOrder.pickup}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="material-symbols-outlined text-orange text-lg mt-0.5 shrink-0">
                location_on
              </span>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Drop</span>
                <p className="font-semibold text-navy text-sm">{activeOrder.dropoff}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs border-b border-slate-100 pb-3">
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Driver Name</span>
              <strong className="font-headline text-sm text-navy font-bold block mt-0.5">
                {activeOrder.driverName}
              </strong>
            </div>
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Vehicle</span>
              <strong className="font-headline text-sm text-orange font-bold block mt-0.5">
                {activeOrder.vehicleLabel}
              </strong>
            </div>
          </div>

          <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 font-semibold">Road Distance &amp; Traffic Time</span>
              <strong className="font-mono text-navy font-bold">
                {activeOrder.distanceKm} KM • {formatDuration(activeOrder.durationMins)}
              </strong>
            </div>

            {isDriver ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-2">
                <div>
                  <span className="font-headline font-bold text-emerald-800 text-xs block">
                    Amount Received
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-700">
                    You Received {formatAmount(driveSplit.partnerEarningAmount)} for this Order
                  </span>
                </div>
                <strong className="font-headline font-black text-emerald-700 text-lg font-mono">
                  {formatAmount(driveSplit.partnerEarningAmount)}
                </strong>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-semibold">Price</span>
                  <strong className="font-mono text-navy font-bold">
                    {formatAmount(isAdmin ? priceSubtotal : activeOrder.totalAmount)}
                  </strong>
                </div>
                {isAdmin && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 font-semibold">
                      {tr('vatLabel', language)} ({orderVatPct}%)
                    </span>
                    <strong className="font-mono text-navy font-bold">{formatAmount(activeOrder.vatAmount)}</strong>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-slate-300 pt-2">
                  <span className="font-headline font-bold text-navy text-sm">
                    Total Amount Paid
                  </span>
                  <strong className="font-headline font-black text-orange text-lg font-mono">
                    {formatAmount(activeOrder.totalAmount)}
                  </strong>
                </div>
              </>
            )}

            {isAdmin && (
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-white border border-slate-200 p-2 text-[10px]">
                <div>
                  <span className="text-slate-500 block">Total</span>
                  <strong className="text-navy">{formatAmount(driveSplit.totalAmount)}</strong>
                </div>
                <div>
                  <span className="text-orange font-bold block">
                    EATS ({driveSplit.commissionPct}%)
                  </span>
                  <strong className="text-orange">{formatAmount(driveSplit.eatsCommissionAmount)}</strong>
                </div>
                <div>
                  <span className="text-emerald-700 font-bold block">
                    Driver ({100 - driveSplit.commissionPct}%)
                  </span>
                  <strong className="text-emerald-700">
                    {formatAmount(driveSplit.partnerEarningAmount)}
                  </strong>
                </div>
              </div>
            )}

            <div className="text-[10px] text-slate-600 flex flex-wrap items-center justify-between gap-1 pt-0.5">
              <span>
                {countryPay.flag} {countryPay.primaryBank} / {countryPay.primaryMobile} ·{' '}
                {driveRule.payoutScheduleLabel}
              </span>
              <span className="text-slate-500 font-semibold">Powered by Google Maps</span>
            </div>
          </div>

          {orderRefunds.length > 0 && (
            <div className="space-y-1.5">
              {orderRefunds.map((ref) => (
                <div
                  key={ref.id}
                  className={`p-3 rounded-xl border text-xs ${
                    ref.status === 'pending'
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-emerald-50 border-emerald-400 text-emerald-950'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>
                      {ref.status === 'pending'
                        ? 'Refund Request Pending'
                        : ref.status === 'approved_bank'
                          ? `Your Refund of ${ref.amountAed} AED is Done by Bank`
                          : `Your Refund of ${ref.amountAed} AED is Done by Cash`}
                    </span>
                    <span className="font-mono">{formatAmount(ref.amountAed)}</span>
                  </div>
                  <p className="text-[11px] opacity-85 mt-0.5">Reason: {ref.reason}</p>
                  {ref.status === 'approved_bank' && ref.bankName && (
                    <p className="text-[10px] font-mono mt-0.5">
                      Bank: {ref.bankName} • Acc: {ref.accountNumber}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => navigate('map')}
              className="w-full py-3.5 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline text-xs font-bold shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base text-orange">near_me</span>
              <span>{tr('openLiveMapTracking', language)}</span>
            </button>

            {!isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setRefundOrderId(activeOrder.id);
                  setRefundOpen(true);
                }}
                className="w-full py-3 rounded-xl bg-orange/10 hover:bg-orange/20 border-2 border-orange text-navy font-headline text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-base text-orange">currency_exchange</span>
                <span>Refund Request</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setInvoiceBill({
                  orderId: activeOrder.id,
                  serviceId: 'drive',
                  serviceName: 'Smart Drive',
                  customerName: activeOrder.customerName || 'Customer',
                  customerAddress: `${activeOrder.pickup} → ${activeOrder.dropoff}`,
                  partnerName: activeOrder.driverName || 'Smart Drive Driver',
                  vehicleInfo: activeOrder.vehicleLabel,
                  createdAt: activeOrder.startTime || activeOrder.createdAt,
                  status: orderDecisionMeta.label,
                  countryCode: activeOrder.regionCode || countryCode,
                  paymentMethod: activeOrder.paymentLabel || activeOrder.paymentMethod,
                  distanceKm: activeOrder.distanceKm,
                  summary: `${activeOrder.vehicleLabel}: ${activeOrder.pickup} → ${activeOrder.dropoff}`,
                  totalAmount: activeOrder.totalAmount,
                  partnerEarningAmount:
                    isDriver || isAdmin ? activeOrder.driverNet : undefined,
                  adminCommissionAmount:
                    isDriver || isAdmin
                      ? activeOrder.adminCommission ?? driveSplit.eatsCommissionAmount
                      : undefined,
                  viewerRole: isAdmin ? 'admin' : isDriver ? 'partner' : 'customer',
                })
              }
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline text-xs font-bold shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">receipt_long</span>
              <span>Bill / Print Invoice</span>
            </button>
          </div>
        </section>
      </main>

      <RefundRequestModal
        open={refundOpen}
        onClose={() => setRefundOpen(false)}
        requesterRole={isDriver ? 'driver' : 'customer'}
        initialOrderId={refundOrderId}
      />

      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
        onNotify={(msg) => showToast('Invoice', msg, 'info')}
      />

      <BottomNav active="orders" />
    </div>
  );
};
