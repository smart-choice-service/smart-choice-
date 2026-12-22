import React, { useEffect, useMemo, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations } from '../utils/appTranslations';
import {
  BOOKINGS_SYNCED_EVENT,
  cancelFinanceOrder,
  CustomerBookingStatusInfo,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  openCustomerRatingModal,
  UnifiedCustomerBookingItem,
  useServiceFinance,
  useUnifiedCustomerBookings,
} from '../utils/serviceFinanceStore';
import { LiveOrderTrackingBar } from './LiveOrderTrackingBar';
import type { ServiceBillData } from '../utils/pdfGenerator';
import { ServiceInvoiceModal } from './ServiceInvoiceModal';

export function BookingDecisionBadge({
  statusInfo,
  compact = false,
}: {
  statusInfo: CustomerBookingStatusInfo;
  compact?: boolean;
}) {
  const palette =
    statusInfo.tone === 'red'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : statusInfo.tone === 'emerald'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : statusInfo.tone === 'blue'
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : statusInfo.tone === 'amber'
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : 'bg-slate-100 text-slate-700 border-slate-200';

  const icon =
    statusInfo.status === 'cancelled'
      ? 'cancel'
      : statusInfo.status === 'accepted'
        ? 'check_circle'
        : statusInfo.status === 'completed'
          ? 'verified'
          : statusInfo.status === 'in_progress'
            ? 'local_shipping'
            : 'schedule';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-bold whitespace-nowrap ${palette} ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      }`}
    >
      <span className="material-symbols-outlined text-[13px] leading-none">{icon}</span>
      <span>{statusInfo.label}</span>
    </span>
  );
}

export type BookingStatusFilter = 'all' | 'accepted' | 'pending' | 'cancelled' | 'in_progress';

export interface BookingFilterCounts {
  total: number;
  accepted: number;
  pending: number;
  cancelled: number;
  inProgress: number;
}

export function BookingStatusFilterBar({
  filter,
  onChange,
  counts,
  theme = 'light',
  variant = 'default',
}: {
  filter: BookingStatusFilter;
  onChange: (next: BookingStatusFilter) => void;
  counts: BookingFilterCounts;
  theme?: 'light' | 'dark';
  variant?: 'default' | 'colored';
}) {
  if (variant === 'colored') {
    const coloredTabs: Array<{
      id: BookingStatusFilter;
      label: string;
      baseClass: string;
      activeClass: string;
    }> = [
      {
        id: 'accepted',
        label: `New Order (${counts.accepted})`,
        baseClass: 'bg-emerald-600/90 hover:bg-emerald-600 border-emerald-700 text-white opacity-90',
        activeClass: 'bg-emerald-700 border-emerald-900 text-white ring-2 ring-emerald-400 ring-offset-1 shadow-md opacity-100',
      },
      {
        id: 'pending',
        label: `Pending (${counts.pending})`,
        baseClass: 'bg-amber-500/90 hover:bg-amber-500 border-amber-600 text-white opacity-90',
        activeClass: 'bg-amber-600 border-amber-800 text-white ring-2 ring-amber-300 ring-offset-1 shadow-md opacity-100',
      },
      {
        id: 'cancelled',
        label: `Cancelled (${counts.cancelled})`,
        baseClass: 'bg-red-600/90 hover:bg-red-600 border-red-700 text-white opacity-90',
        activeClass: 'bg-red-700 border-red-900 text-white ring-2 ring-red-400 ring-offset-1 shadow-md opacity-100',
      },
      {
        id: 'all',
        label: `All Orders (${counts.total})`,
        baseClass: 'bg-blue-700/90 hover:bg-blue-700 border-blue-800 text-white opacity-90',
        activeClass: 'bg-blue-800 border-blue-950 text-white ring-2 ring-blue-400 ring-offset-1 shadow-md opacity-100',
      },
    ];

    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {coloredTabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              aria-pressed={active}
              className={`min-h-[42px] px-3 py-2 rounded-xl border text-[12px] font-extrabold tracking-tight text-white transition-all cursor-pointer flex items-center justify-center text-center whitespace-nowrap ${
                active ? tab.activeClass : tab.baseClass
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    );
  }

  const tabs: Array<{ id: BookingStatusFilter; label: string }> = [
    { id: 'all', label: `All (${counts.total})` },
    { id: 'accepted', label: `Accepted (${counts.accepted})` },
    { id: 'pending', label: `Pending (${counts.pending})` },
    { id: 'cancelled', label: `Cancelled (${counts.cancelled})` },
    { id: 'in_progress', label: `In Progress (${counts.inProgress})` },
  ];

  return (
    <div
      className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar ${
        theme === 'dark' ? 'py-1' : ''
      }`}
    >
      {tabs.map((tab) => {
        const active = filter === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
              active
                ? theme === 'dark'
                  ? 'bg-[#FF6B35] text-white border border-[#FF6B35]'
                  : 'bg-slate-900 text-white border border-slate-900'
                : theme === 'dark'
                  ? 'bg-surface-container-lowest text-slate-300 border border-surface-container-highest hover:text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

interface CustomerBookingsStatusSectionProps {
  serviceIdFilter?: string;
  titleOverride?: string;
  subtitleOverride?: string;
  theme?: 'light' | 'dark';
  activeCustomerName?: string | null;
  onOpenService: (serviceId: string) => void;
  onNotify?: (msg: string) => void;
}

export const CustomerBookingsStatusSection: React.FC<CustomerBookingsStatusSectionProps> = ({
  serviceIdFilter,
  titleOverride,
  subtitleOverride,
  theme = 'light',
  activeCustomerName,
  onOpenService,
  onNotify,
}) => {
  const unifiedBookings = useUnifiedCustomerBookings();
  const finance = useServiceFinance();
  const { formatPrice } = useGlobalCurrency();
  const [filter, setFilter] = useState<BookingStatusFilter>('all');
  const [expanded, setExpanded] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [driveApiItems, setDriveApiItems] = useState<UnifiedCustomerBookingItem[]>([]);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);

  useEffect(() => {
    if (serviceIdFilter && serviceIdFilter !== 'drive') {
      setDriveApiItems([]);
      return;
    }
    let active = true;
    const loadDriveOrders = async () => {
      try {
        const res = await fetch('/api/bootstrap');
        if (!res.ok) return;
        const payload = (await res.json()) as {
          orders?: Array<{
            id: string;
            customerName?: string;
            driverName?: string;
            pickup?: string;
            dropoff?: string;
            pickupLocation?: string;
            dropoffLocation?: string;
            vehicleLabel?: string;
            vehicleType?: string;
            totalAmount?: number;
            estimatedPrice?: number;
            status?: string;
            startTime?: string;
            createdAt?: string;
            cancelledBy?: 'customer' | 'partner' | 'admin';
            cancelReason?: string;
          }>;
        };
        const data = Array.isArray(payload?.orders) ? payload.orders : [];
        if (!active) return;
        const mapped: UnifiedCustomerBookingItem[] = data.map((o) => {
          const st = (o.status || 'pending').toLowerCase();
          const statusInfo: CustomerBookingStatusInfo =
            st === 'cancelled'
              ? {
                  status: 'cancelled',
                  label: 'Cancelled',
                  shortLabel: 'Cancelled',
                  subLabel: o.cancelReason || 'Smart Drive ride cancelled',
                  tone: 'red',
                  isAccepted: false,
                  isCancelled: true,
                  isPending: false,
                  isCompleted: false,
                  cancelledBy: o.cancelledBy,
                  cancelReason: o.cancelReason,
                }
              : st === 'completed'
                ? {
                    status: 'completed',
                    label: 'Completed',
                    shortLabel: 'Completed',
                    subLabel: 'Ride completed',
                    tone: 'emerald',
                    isAccepted: true,
                    isCancelled: false,
                    isPending: false,
                    isCompleted: true,
                  }
                : st === 'in_transit'
                  ? {
                      status: 'in_progress',
                      label: 'In Progress',
                      shortLabel: 'In Progress',
                      subLabel: 'Driver en route / trip in transit',
                      tone: 'blue',
                      isAccepted: true,
                      isCancelled: false,
                      isPending: false,
                      isCompleted: false,
                    }
                  : st === 'accepted'
                    ? {
                        status: 'accepted',
                        label: 'Accepted',
                        shortLabel: 'Accepted',
                        subLabel: o.driverName
                          ? `Accepted by Driver ${o.driverName}`
                          : 'Accepted by Driver',
                        tone: 'emerald',
                        isAccepted: true,
                        isCancelled: false,
                        isPending: false,
                        isCompleted: false,
                      }
                    : {
                        status: 'pending',
                        label: 'Pending Acceptance',
                        shortLabel: 'Pending',
                        subLabel: 'Waiting for Driver to accept ride',
                        tone: 'amber',
                        isAccepted: false,
                        isCancelled: false,
                        isPending: true,
                        isCompleted: false,
                      };

          const pickupText = o.pickup || o.pickupLocation || 'Pickup';
          const dropoffText = o.dropoff || o.dropoffLocation || 'Dropoff';
          const vehicleText = o.vehicleLabel || o.vehicleType || 'Ride';
          const amountVal = Number(o.totalAmount ?? o.estimatedPrice ?? 0);
          return {
            id: o.id,
            serviceId: 'drive',
            serviceTitle: 'Smart Drive',
            customerName: o.customerName || 'Customer',
            partnerName: o.driverName || 'Assigned Driver',
            summary: `${vehicleText}: ${pickupText.split(',')[0]} → ${dropoffText.split(',')[0]}`,
            amount: amountVal,
            countryCode: 'AE',
            createdAt: o.startTime || (o.createdAt ? new Date(o.createdAt).toLocaleString() : 'Recent'),
            sortTimestamp: o.createdAt ? Date.parse(o.createdAt) || Date.now() : Date.now(),
            statusInfo,
          };
        });
        setDriveApiItems(mapped);
      } catch {
        // offline or api unavailable
      }
    };

    void loadDriveOrders();
    const onSync = () => void loadDriveOrders();
    window.addEventListener(BOOKINGS_SYNCED_EVENT, onSync);
    window.addEventListener('sc-service-finance-updated', onSync);
    return () => {
      active = false;
      window.removeEventListener(BOOKINGS_SYNCED_EVENT, onSync);
      window.removeEventListener('sc-service-finance-updated', onSync);
    };
  }, [serviceIdFilter]);

  const allBookings = useMemo(() => {
    const map = new Map<string, UnifiedCustomerBookingItem>();
    for (const item of unifiedBookings) {
      if (serviceIdFilter && item.serviceId !== serviceIdFilter) continue;
      map.set(item.id, item);
    }
    for (const d of driveApiItems) {
      if (serviceIdFilter && d.serviceId !== serviceIdFilter) continue;
      if (!map.has(d.id)) {
        map.set(d.id, d);
      } else {
        const existing = map.get(d.id)!;
        if (d.statusInfo.status === 'cancelled' || existing.statusInfo.status === 'pending') {
          map.set(d.id, { ...existing, statusInfo: d.statusInfo, partnerName: d.partnerName || existing.partnerName });
        }
      }
    }
    const merged = Array.from(map.values()).sort((a, b) => b.sortTimestamp - a.sortTimestamp);
    if (activeCustomerName && activeCustomerName.trim().length > 1) {
      const target = activeCustomerName.trim().toLowerCase();
      const mine = merged.filter(
        (b) =>
          b.customerName.toLowerCase() === target ||
          b.customerName.toLowerCase() === 'customer'
      );
      return mine.length > 0 ? mine : merged;
    }
    return merged;
  }, [unifiedBookings, driveApiItems, activeCustomerName, serviceIdFilter]);

  const { t: at } = useAppTranslations();

  const counts = useMemo<BookingFilterCounts>(() => {
    let pending = 0;
    let accepted = 0;
    let cancelled = 0;
    let inProgress = 0;
    for (const b of allBookings) {
      if (b.statusInfo.status === 'pending') pending += 1;
      else if (b.statusInfo.status === 'cancelled') cancelled += 1;
      else {
        accepted += 1;
        if (b.statusInfo.status === 'in_progress') inProgress += 1;
      }
    }
    return { total: allBookings.length, pending, accepted, cancelled, inProgress };
  }, [allBookings]);

  const filteredBookings = useMemo(() => {
    if (filter === 'all') return allBookings;
    if (filter === 'pending') return allBookings.filter((b) => b.statusInfo.status === 'pending');
    if (filter === 'cancelled') return allBookings.filter((b) => b.statusInfo.status === 'cancelled');
    if (filter === 'in_progress') return allBookings.filter((b) => b.statusInfo.status === 'in_progress');
    return allBookings.filter(
      (b) =>
        b.statusInfo.status === 'accepted' ||
        b.statusInfo.status === 'in_progress' ||
        b.statusInfo.status === 'completed'
    );
  }, [allBookings, filter]);

  const visibleBookings = expanded ? filteredBookings : filteredBookings.slice(0, 3);

  const handleCustomerCancel = async (item: UnifiedCustomerBookingItem) => {
    cancelFinanceOrder({
      orderId: item.id,
      cancelledBy: 'customer',
      reason: 'Cancelled by Customer',
    });
    if (item.serviceId === 'drive') {
      try {
        await fetch(`/api/orders/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'cancelled' }),
        });
      } catch {
        // ignore network errors
      }
    }
    setConfirmCancelId(null);
    onNotify?.(`Booking ${item.id} cancelled`);
  };

  if (allBookings.length === 0) return null;

  return (
    <section
      aria-label="Service Bookings Status"
      className={`w-full rounded-xl border shadow-sm overflow-hidden ${
        theme === 'dark'
          ? 'bg-surface-container-high border-outline-variant/40 text-white'
          : 'bg-white border-slate-200'
      }`}
    >
      <div className="px-3.5 py-3 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-orange-500/20 border border-orange-400/40 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[18px] text-orange-300">
              receipt_long
            </span>
          </div>
          <div className="min-w-0">
            <h3
              className="text-xs sm:text-sm font-bold tracking-tight text-white truncate"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              {titleOverride || 'My Bookings & Live Status'}
            </h3>
            <p className="text-[10px] sm:text-[11px] text-slate-300 truncate">
              {subtitleOverride || 'Check if your service booking is Accepted, Pending, In Progress, or Cancelled'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] font-bold">
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
            {counts.accepted} Accepted
          </span>
          {counts.inProgress > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30">
              {counts.inProgress} In Progress
            </span>
          )}
          {counts.pending > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30">
              {counts.pending} Pending
            </span>
          )}
          {counts.cancelled > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/30">
              {counts.cancelled} Cancelled
            </span>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div
        className={`px-3.5 py-2 border-b ${
          theme === 'dark'
            ? 'bg-surface-container-lowest border-surface-container-highest'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        <BookingStatusFilterBar
          filter={filter}
          onChange={setFilter}
          counts={counts}
          theme={theme}
        />
      </div>

      {/* Booking Rows */}
      <div className="divide-y divide-slate-100">
        {visibleBookings.length === 0 ? (
          <div className="px-4 py-5 text-center text-xs text-slate-500">
            No bookings in this status filter yet.
          </div>
        ) : (
          visibleBookings.map((item) => {
            const isConfirming = confirmCancelId === item.id;
            return (
              <div
                key={item.id}
                className="px-3.5 py-3 flex flex-col gap-2 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {item.orderPhoto && (
                      <div className="w-16 sm:w-20 min-h-[48px] max-h-28 rounded-lg bg-slate-900/5 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                        <img
                          src={item.orderPhoto}
                          alt={item.summary}
                          className="w-full h-auto max-h-28 object-contain block"
                        />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          {item.serviceTitle}
                        </span>
                        <span className="text-[11px] font-mono font-bold text-slate-500">
                          #{item.id}
                        </span>
                        <span className="text-[10px] text-slate-400">· {item.createdAt}</span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1 line-clamp-1">
                        {item.summary}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Partner: <span className="font-semibold text-slate-700">{item.partnerName}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <BookingDecisionBadge statusInfo={item.statusInfo} compact />
                    <span className="text-xs font-extrabold text-slate-900">
                      {formatPrice(item.amount)}
                    </span>
                  </div>
                </div>

                {(() => {
                  const finRec = finance.orders.find((f) => f.id === item.id);
                  const fallbackStage =
                    item.statusInfo.status === 'completed'
                      ? 5
                      : item.statusInfo.status === 'in_progress'
                        ? item.serviceId === 'spa'
                          ? 4
                          : 3
                        : item.statusInfo.status === 'accepted'
                          ? 1
                          : 0;
                  const payBadge = finRec ? getOrderPaymentBadgeType(finRec) : undefined;
                  const clearLabel = finRec ? getOrderPaymentClearLabel(finRec) : undefined;
                  return (
                    <LiveOrderTrackingBar
                      compact
                      dark={theme === 'dark'}
                      serviceId={finRec?.rawServiceId || finRec?.serviceId || item.serviceId}
                      stageIndex={
                        typeof finRec?.flowStageIndex === 'number'
                          ? finRec.flowStageIndex
                          : fallbackStage
                      }
                      bookingStatus={
                        item.statusInfo.isCancelled ? 'cancelled' : finRec?.bookingStatus
                      }
                      collectedPaymentType={payBadge}
                      paymentClearStatus={clearLabel}
                    />
                  );
                })()}

                {/* Clear Accept / Cancel Status Callout */}
                <div
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium flex flex-wrap items-center justify-between gap-2 border ${
                    item.statusInfo.isCancelled
                      ? 'bg-rose-50/80 border-rose-200 text-rose-800'
                      : item.statusInfo.isPending
                        ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                        : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="material-symbols-outlined text-[15px] shrink-0">
                      {item.statusInfo.isCancelled
                        ? 'info'
                        : item.statusInfo.isPending
                          ? 'hourglass_empty'
                          : 'task_alt'}
                    </span>
                    <span className="truncate">
                      <strong className="font-bold">
                        {item.statusInfo.isCancelled
                          ? `${at.cancel}:`
                          : item.statusInfo.isPending
                            ? `${at.findingPartner}:`
                            : `${at.confirm}:`}
                      </strong>{' '}
                      {item.statusInfo.isPending
                        ? 'Waiting for online partner to accept'
                        : item.statusInfo.subLabel}
                      {!item.statusInfo.isPending && !item.statusInfo.isCancelled && (() => {
                        const fin = finance.orders.find((f) => f.id === item.id);
                        const vehBits = [fin?.vehicleLabel || fin?.vehicleType, fin?.plateNumber]
                          .filter(Boolean)
                          .join(' · ');
                        return vehBits ? ` · ${vehBits}` : '';
                      })()}
                      {item.deliveryOtp && item.statusInfo.isAccepted && !item.statusInfo.isCompleted
                        ? ` · OTP: ${item.deliveryOtp}`
                        : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.statusInfo.isCompleted && (
                      item.customerRating ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-800 font-bold text-[10px] inline-flex items-center gap-1">
                          <span>★ {item.customerRating}/5</span>
                          {item.customerReview ? (
                            <span className="max-w-[120px] truncate font-normal">
                              · &ldquo;{item.customerReview}&rdquo;
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openCustomerRatingModal(item.id)}
                          className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[10px] cursor-pointer"
                        >
                          Rate ★
                        </button>
                      )
                    )}
                    {item.statusInfo.isPending && !isConfirming && (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(item.id)}
                        className="px-2 py-0.5 rounded bg-white border border-rose-300 text-rose-700 font-bold text-[10px] hover:bg-rose-50 cursor-pointer"
                      >
                        {at.cancel}
                      </button>
                    )}
                    {isConfirming && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleCustomerCancel(item)}
                          className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold text-[10px] hover:bg-rose-700 cursor-pointer"
                        >
                          {at.yesCancelBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-600 font-bold text-[10px] cursor-pointer"
                        >
                          {at.keepBookingBtn}
                        </button>
                      </>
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
                          payoutStatus: finRec?.payoutStatus,
                          deliveryOtp: finRec?.deliveryOtp || item.deliveryOtp,
                          distanceKm: finRec?.distanceKm,
                          summary: finRec?.summary || item.summary,
                          totalAmount: item.amount,
                          viewerRole: 'customer',
                        });
                      }}
                      className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[10px] inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[12px]">receipt_long</span>
                      <span>Bill / Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenService(item.serviceId)}
                      className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold text-[10px] hover:bg-slate-800 cursor-pointer"
                    >
                      Open →
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {filteredBookings.length > 3 && (
        <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 flex justify-center">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-bold text-[#ea580c] hover:underline cursor-pointer flex items-center gap-1"
          >
            <span>
              {expanded
                ? 'Show Fewer Bookings'
                : `View All ${filteredBookings.length} Bookings`}
            </span>
            <span className="material-symbols-outlined text-[15px]">
              {expanded ? 'expand_less' : 'expand_more'}
            </span>
          </button>
        </div>
      )}
      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
        onNotify={onNotify}
      />
    </section>
  );
};
