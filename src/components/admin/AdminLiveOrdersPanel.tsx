import { useMemo, useState } from 'react';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { CountryFlagBadge } from '../CountryFlagBadge';
import {
  ALL_COMMISSION_SERVICE_KEYS,
  type CollectedPaymentType,
  type CommissionServiceKey,
  UNIFIED_LIVE_TRACKING_STEPS,
  adminAdjustOrderCommission,
  adminSetOrderPaymentClearStatus,
  cancelFinanceOrder,
  completeFinanceOrderWithPayment,
  getAdminOrderPaymentMethod,
  getCommissionSettingForService,
  getLiveTrackingStepLabel,
  getLiveTrackingStepsForService,
  getOrderBalanceToPay,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  getOrderServiceDisplayLabel,
  isSpaServiceId,
  setOrderLiveTrackingStage,
  startSpaTimedService,
  updateCommissionSettingForService,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import { AdminBalanceVisibilityControlCard } from './AdminBalanceVisibilityControlCard';
import { AdminPaginationBar } from './AdminPaginationBar';
import {
  adminManualAssignDeliveryRider,
  getAllDeliveryRidersMerged,
  updateDeliveryAdminSettings,
  useDeliveryBoyStore,
} from '../../utils/deliveryBoyStore';
import { ActionButton } from '../ui/ActionButton';
import { matchesAdminDateFilter, useAdminDateFilter } from '../../utils/adminDateFilter';
import {
  LiveOrderTrackingBar,
  resolvePaymentBadgeClass,
  resolvePaymentClearClass,
} from '../LiveOrderTrackingBar';

interface AdminLiveOrdersPanelProps {
  onNotify: (msg: string) => void;
  onJumpToCommission?: () => void;
}

type ServiceFilterKey =
  | 'all'
  | 'eats'
  | 'mart'
  | 'spa'
  | 'marketplace'
  | 'taxi'
  | 'delivery'
  | 'homeservices'
  | 'drive';

type StatusFilterKey = 'all' | 'pending' | 'live' | 'cash_due' | 'completed' | 'cancelled';

const SERVICE_FILTER_TABS: Array<{ id: ServiceFilterKey; label: string; icon: string }> = [
  { id: 'all', label: 'All 8 Services', icon: 'apps' },
  { id: 'eats', label: 'EATS Delivery', icon: 'restaurant' },
  { id: 'mart', label: 'MART Delivery', icon: 'shopping_cart' },
  { id: 'spa', label: 'SPA Center', icon: 'spa' },
  { id: 'marketplace', label: 'Marketplace', icon: 'storefront' },
  { id: 'taxi', label: 'Taxi Service', icon: 'local_taxi' },
  { id: 'delivery', label: 'Delivery Boy', icon: 'two_wheeler' },
  { id: 'homeservices', label: 'Home Service', icon: 'home_repair_service' },
  { id: 'drive', label: 'Smart Drive', icon: 'directions_car' },
];

export function AdminLiveOrdersPanel({
  onNotify,
  onJumpToCommission,
}: AdminLiveOrdersPanelProps) {
  const finance = useServiceFinance();
  const deliveryStore = useDeliveryBoyStore();
  const { dateRange } = useAdminDateFilter();

  const [serviceFilter, setServiceFilter] = useState<ServiceFilterKey>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingOrderCommId, setEditingOrderCommId] = useState<string | null>(null);
  const [commPctInput, setCommPctInput] = useState('10');
  const [completingOrderId, setCompletingOrderId] = useState<string | null>(null);
  const [editingRuleServiceId, setEditingRuleServiceId] = useState<CommissionServiceKey | null>(null);
  const [rulePctInput, setRulePctInput] = useState('15');
  const [manualRiderPick, setManualRiderPick] = useState<Record<string, string>>({});
  const [ordersPage, setOrdersPage] = useState(1);
  const [cashPage, setCashPage] = useState(1);
  const ORDERS_PAGE_SIZE = 20;

  const dateFilteredOrders = useMemo(() => {
    if (!dateRange.active) return finance.orders;
    return finance.orders.filter((ord) => matchesAdminDateFilter(ord, dateRange));
  }, [finance.orders, dateRange]);

  const approvedRiders = useMemo(() => {
    return getAllDeliveryRidersMerged().filter(
      (r) => r.approvalStatus === 'approved' && !r.isAutoBlocked
    );
  }, [deliveryStore.riders, deliveryStore.wallets]);

  const matchesServiceTab = (
    ord: (typeof finance.orders)[number],
    tab: ServiceFilterKey
  ): boolean => {
    if (tab === 'all') return true;
    const raw = (ord.rawServiceId || '').toLowerCase();
    const isTaxi = raw === 'taxi';
    const isDeliveryOrder =
      raw === 'delivery' ||
      Boolean(ord.assignedRiderId) ||
      Boolean(deliveryStore.dispatchOrders[ord.id]);
    if (tab === 'taxi') return isTaxi;
    if (tab === 'delivery') return isDeliveryOrder;
    if (tab === 'drive') return ord.serviceId === 'drive' && !isTaxi;
    return ord.serviceId === tab;
  };

  const resolveOrdMeta = (ord: (typeof finance.orders)[number]) =>
    resolveCountryMeta({
      countryCode: ord.countryCode,
      phone: ord.customerPhone,
      city: ord.orderCity || ord.customerAddress,
      address: ord.customerAddress,
    });

  const formatCurrencyBuckets = (buckets: Record<string, number>): string => {
    const entries = Object.entries(buckets).filter(([, v]) => Math.abs(v) > 0.001);
    if (entries.length === 0) return 'AED 0.00';
    return entries.map(([cur, val]) => formatAmountForCountry(val, cur)).join(' · ');
  };

  const stats = useMemo(() => {
    let liveActive = 0;
    let completed = 0;
    const cashByCurrency: Record<string, number> = {};
    const cardByCurrency: Record<string, number> = {};
    const onlineByCurrency: Record<string, number> = {};
    const commByCurrency: Record<string, number> = {};
    let pendingClearCount = 0;

    for (const ord of dateFilteredOrders) {
      const isCancelled = ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded';
      if (isCancelled) continue;
      const isDone = ord.bookingStatus === 'completed' || (ord.flowStageIndex ?? 0) >= 5;
      if (isDone) completed += 1;
      else liveActive += 1;

      const cur = resolveCountryMeta({
        countryCode: ord.countryCode,
        phone: ord.customerPhone,
        city: ord.orderCity || ord.customerAddress,
        address: ord.customerAddress,
      }).currency;

      const payType = getOrderPaymentBadgeType(ord);
      if (payType === 'CASH') cashByCurrency[cur] = (cashByCurrency[cur] || 0) + Number(ord.amount || 0);
      else if (payType === 'CARD') cardByCurrency[cur] = (cardByCurrency[cur] || 0) + Number(ord.amount || 0);
      else onlineByCurrency[cur] = (onlineByCurrency[cur] || 0) + Number(ord.amount || 0);

      const clearLabel = getOrderPaymentClearLabel(ord);
      if (clearLabel !== 'Clear' && clearLabel !== 'Refunded') {
        pendingClearCount += 1;
      }
      commByCurrency[cur] = (commByCurrency[cur] || 0) + Number(ord.eatsCommissionAmount || 0);
    }

    return {
      total: dateFilteredOrders.length,
      liveActive,
      completed,
      cashText: formatCurrencyBuckets(cashByCurrency),
      cardText: formatCurrencyBuckets(cardByCurrency),
      onlineText: formatCurrencyBuckets(onlineByCurrency),
      commText: formatCurrencyBuckets(commByCurrency),
      pendingClearCount,
    };
  }, [dateFilteredOrders]);

  const cashCollectedOrders = useMemo(() => {
    return dateFilteredOrders.filter((ord) => {
      const isCancelled = ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded';
      if (isCancelled) return false;
      return getOrderPaymentBadgeType(ord) === 'CASH';
    });
  }, [dateFilteredOrders]);

  const pendingOrdersCount = useMemo(() => {
    return dateFilteredOrders.filter((ord) => {
      const isCancelled = ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded';
      const isDone = !isCancelled && (ord.bookingStatus === 'completed' || (ord.flowStageIndex ?? 0) >= 5);
      if (isCancelled || isDone) return false;
      const dOrd = deliveryStore.dispatchOrders[ord.id];
      const awaitingDelivery =
        (ord.serviceId === 'eats' || ord.serviceId === 'mart' || ord.serviceId === 'marketplace') &&
        ord.fulfillmentType !== 'pickup' &&
        (!ord.assignedRiderId || dOrd?.stage === 'awaiting_store' || Boolean(dOrd?.needsAdminManualAssign));
      return awaitingDelivery || ord.bookingStatus === 'pending';
    }).length;
  }, [dateFilteredOrders, deliveryStore.dispatchOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dateFilteredOrders.filter((ord) => {
      if (!matchesServiceTab(ord, serviceFilter)) return false;
      const isCancelled = ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded';
      const isDone = !isCancelled && (ord.bookingStatus === 'completed' || (ord.flowStageIndex ?? 0) >= 5);
      if (statusFilter === 'pending') {
        if (isCancelled || isDone) return false;
        const dOrd = deliveryStore.dispatchOrders[ord.id];
        const awaitingDelivery =
          (ord.serviceId === 'eats' || ord.serviceId === 'mart' || ord.serviceId === 'marketplace') &&
          ord.fulfillmentType !== 'pickup' &&
          (!ord.assignedRiderId || dOrd?.stage === 'awaiting_store' || Boolean(dOrd?.needsAdminManualAssign));
        if (!awaitingDelivery && ord.bookingStatus !== 'pending') return false;
      }
      if (statusFilter === 'live' && (isCancelled || isDone)) return false;
      if (statusFilter === 'cash_due' && (isCancelled || getOrderPaymentBadgeType(ord) !== 'CASH')) {
        return false;
      }
      if (statusFilter === 'completed' && !isDone) return false;
      if (statusFilter === 'cancelled' && !isCancelled) return false;

      if (q) {
        const payBadge = getOrderPaymentBadgeType(ord);
        const clearLabel = getOrderPaymentClearLabel(ord);
        const serviceName = getOrderServiceDisplayLabel(ord);
        const blob = `${ord.id} ${ord.customerName} ${ord.partnerName} ${ord.collectedByPartnerName || ''} ${ord.summary} ${serviceName} ${payBadge} ${clearLabel}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [dateFilteredOrders, deliveryStore.dispatchOrders, serviceFilter, statusFilter, searchQuery]);

  const handleSaveRuleCommission = (serviceKey: CommissionServiceKey) => {
    const nextPct = Math.max(0, Math.min(95, Number(rulePctInput) || 0));
    updateCommissionSettingForService(serviceKey, {
      commissionType: 'percentage',
      commissionValue: nextPct,
      active: true,
    });
    if (serviceKey === 'delivery') {
      updateDeliveryAdminSettings({
        commissionType: 'percentage',
        commissionValue: nextPct,
      });
    }
    setEditingRuleServiceId(null);
    const label = getCommissionSettingForService(serviceKey, finance).serviceName;
    onNotify(
      `Updated ${label} default Commission to ${nextPct}% (Partner ${100 - nextPct}%).`
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Header + Live Sync Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-4 sm:p-5 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-black">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>LIVE SYNC &lt;1s ACTIVE — ADMIN + PARTNER + CUSTOMER</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black tracking-tight">
              Live Orders &amp; Payment Clear Control (All 8 Services)
            </h3>
            <p className="text-xs text-slate-300">
              Order Placed → Partner Assigned → Partner On The Way → Picked Up → On Delivery → Delivered / Completed
            </p>
          </div>
          {onJumpToCommission && (
            <ActionButton
              variant="save"
              size="sm"
              flashSuccess={false}
              onClick={onJumpToCommission}
              className="shrink-0"
            >
              Open Full Commission Ledger →
            </ActionButton>
          )}
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="rounded-xl bg-white/10 border border-white/15 p-2.5">
            <div className="text-[10px] font-bold uppercase text-orange-300">Live Active</div>
            <div className="text-lg font-black tabular-nums">{stats.liveActive}</div>
            <div className="text-[10px] text-slate-300">In Progress</div>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 p-2.5">
            <div className="text-[10px] font-bold uppercase text-emerald-300">Completed</div>
            <div className="text-lg font-black tabular-nums">{stats.completed}</div>
            <div className="text-[10px] text-slate-300">Delivered</div>
          </div>
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 p-2.5">
            <div className="text-[10px] font-bold uppercase text-rose-200">CASH Orders</div>
            <div className="text-sm sm:text-base font-black tabular-nums break-words">{stats.cashText}</div>
            <div className="text-[10px] text-rose-200">{stats.pendingClearCount} Clear Due</div>
          </div>
          <div className="rounded-xl bg-blue-500/15 border border-blue-400/40 p-2.5">
            <div className="text-[10px] font-bold uppercase text-blue-200">CARD Orders</div>
            <div className="text-sm sm:text-base font-black tabular-nums break-words">{stats.cardText}</div>
            <div className="text-[10px] text-blue-200">POS / Card</div>
          </div>
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 p-2.5">
            <div className="text-[10px] font-bold uppercase text-emerald-200">ONLINE Paid</div>
            <div className="text-sm sm:text-base font-black tabular-nums break-words">{stats.onlineText}</div>
            <div className="text-[10px] text-emerald-200">Wallet / Online</div>
          </div>
          <div className="rounded-xl bg-amber-500/20 border border-amber-400/50 p-2.5">
            <div className="text-[10px] font-bold uppercase text-amber-200">EATS Commission</div>
            <div className="text-sm sm:text-base font-black text-amber-300 tabular-nums break-words">
              {stats.commText}
            </div>
            <div className="text-[10px] text-amber-100">Admin Controlled</div>
          </div>
        </div>
      </section>

      <AdminBalanceVisibilityControlCard onNotify={onNotify} compact />

      {/* Prominent CASH Payments Collected by Partners Alert */}
      {cashCollectedOrders.length > 0 && (
        <section className="rounded-2xl bg-gradient-to-r from-amber-50 via-rose-50 to-amber-50 border-2 border-amber-400 p-4 shadow-sm space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">payments</span>
              </span>
              <div>
                <h4 className="text-xs sm:text-sm font-black text-slate-950 uppercase tracking-wide">
                  CASH Payments Collected by Partners ({cashCollectedOrders.length})
                </h4>
                <p className="text-[11px] font-semibold text-amber-900">
                  Kis Customer se kis Partner ne Cash Payment liya — Clear Status &amp; Settlement Control
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'cash_due' ? 'all' : 'cash_due')}
              className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-extrabold cursor-pointer hover:bg-slate-800"
            >
              {statusFilter === 'cash_due' ? 'Show All Orders' : 'Filter Only CASH Orders'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5">
            {cashCollectedOrders
              .slice(
                (Math.min(cashPage, Math.max(1, Math.ceil(cashCollectedOrders.length / ORDERS_PAGE_SIZE))) - 1) *
                  ORDERS_PAGE_SIZE,
                Math.min(cashPage, Math.max(1, Math.ceil(cashCollectedOrders.length / ORDERS_PAGE_SIZE))) *
                  ORDERS_PAGE_SIZE
              )
              .map((ord) => {
              const ordMeta = resolveOrdMeta(ord);
              const clearLabel = getOrderPaymentClearLabel(ord);
              const collector = ord.collectedByPartnerName || ord.partnerName;
              const isClear = clearLabel === 'Clear';
              return (
                <div
                  key={`cash-alert-${ord.id}`}
                  className={`rounded-xl border p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                    isClear
                      ? 'bg-white border-emerald-300'
                      : 'bg-white border-amber-400 shadow-xs'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CountryFlagBadge code={ordMeta.code} flag={ordMeta.flag} name={ordMeta.name} size={14} />
                      <span className="font-mono font-black text-slate-950">#{ord.id}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-800 text-[9.5px] font-black">
                        {ordMeta.code} · {ordMeta.currency}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[9.5px] font-black uppercase">
                        {getOrderServiceDisplayLabel(ord)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${resolvePaymentClearClass(
                          clearLabel,
                          false
                        )}`}
                      >
                        {isClear ? 'Cash Clear ✓' : clearLabel}
                      </span>
                    </div>
                    <div className="text-[11px] font-extrabold text-rose-900">
                      Partner <span className="text-blue-700">{collector}</span> ne Customer{' '}
                      <span className="text-slate-950">{ord.customerName}</span> se{' '}
                      <span className="text-amber-700">
                        {formatAmountForCountry(ord.amount, ordMeta.currency)}
                      </span>{' '}
                      CASH Payment liya
                    </div>
                  </div>
                  {!isClear && (
                    <ActionButton
                      variant="save"
                      size="xs"
                      onClick={() => {
                        const res = adminSetOrderPaymentClearStatus(
                          ord.id,
                          'Clear',
                          `Cash settlement from ${collector} verified by Admin`
                        );
                        if (res.ok) {
                          onNotify(`Cash order #${ord.id} (${collector}) marked Clear ✓`);
                        }
                      }}
                    >
                      Mark Cash Clear ✓
                    </ActionButton>
                  )}
                </div>
              );
            })}
          </div>
          <AdminPaginationBar
            page={Math.min(cashPage, Math.max(1, Math.ceil(cashCollectedOrders.length / ORDERS_PAGE_SIZE)))}
            totalItems={cashCollectedOrders.length}
            pageSize={ORDERS_PAGE_SIZE}
            itemLabel="cash orders"
            onPageChange={setCashPage}
          />
        </section>
      )}

      {/* Quick Service Commission Rates Bar (All 8 Services Separately) */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] text-orange-600">percent</span>
            <span>Admin Commission % Control — All 8 Services (Instant Live Rate)</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Click any service rate to edit default commission %
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-2">
          {ALL_COMMISSION_SERVICE_KEYS.map((svcKey) => {
            const setting = getCommissionSettingForService(svcKey, finance);
            const isEditingRule = editingRuleServiceId === svcKey;
            return (
              <div
                key={svcKey}
                className="rounded-xl bg-slate-50 border border-slate-200 p-2 text-xs space-y-1.5"
              >
                <div className="font-extrabold text-slate-900 truncate">
                  {setting.serviceName}
                </div>
                {isEditingRule ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={95}
                      step={0.5}
                      value={rulePctInput}
                      onChange={(e) => setRulePctInput(e.target.value)}
                      className="w-16 bg-white border border-orange-400 rounded px-1.5 py-0.5 text-xs font-black text-black"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveRuleCommission(svcKey)}
                      className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-black text-orange-700">
                      {setting.commissionValue}% EATS
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRuleServiceId(svcKey);
                        setRulePctInput(String(setting.commissionValue));
                      }}
                      className="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-[10px] font-bold text-slate-700 hover:bg-orange-50 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Filters & Search */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SERVICE_FILTER_TABS.map((tab) => {
            const active = serviceFilter === tab.id;
            const count = finance.orders.filter((o) => matchesServiceTab(o, tab.id)).length;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setServiceFilter(tab.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer transition-colors ${
                  active
                    ? 'bg-orange-500 border-orange-600 text-white shadow-xs'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]">{tab.icon}</span>
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    active ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Orders' },
                { id: 'pending', label: `Pending Orders (${pendingOrdersCount})` },
                { id: 'live', label: `Live Active (${stats.liveActive})` },
                { id: 'cash_due', label: `CASH Collected (${cashCollectedOrders.length})` },
                { id: 'completed', label: `Completed (${stats.completed})` },
                { id: 'cancelled', label: 'Cancelled' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatusFilter(s.id)}
                className={`px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                  statusFilter === s.id
                    ? s.id === 'pending'
                      ? 'bg-rose-600 border-rose-700 text-white'
                      : 'bg-slate-900 border-slate-900 text-white'
                    : s.id === 'pending' && pendingOrdersCount > 0
                      ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <span className="material-symbols-outlined text-[16px] text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Order ID, Partner, Customer, CASH/CARD..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-3 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>
      </section>

      {/* Live Orders List */}
      <section className="space-y-3">
        {filteredOrders.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500 font-semibold">
            No orders match the selected service or status filter.
          </div>
        ) : (
          filteredOrders
            .slice(
              (Math.min(ordersPage, Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PAGE_SIZE))) - 1) *
                ORDERS_PAGE_SIZE,
              Math.min(ordersPage, Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PAGE_SIZE))) *
                ORDERS_PAGE_SIZE
            )
            .map((ord) => {
            const ordMeta = resolveOrdMeta(ord);
            const formattedPhone = ord.customerPhone
              ? formatPhoneWithCountryCode(ord.customerPhone, ordMeta.code)
              : '';
            const payBadge = getOrderPaymentBadgeType(ord);
            const clearLabel = getOrderPaymentClearLabel(ord);
            const serviceLabel = getOrderServiceDisplayLabel(ord);
            const isCancelled = ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded';
            const isCompleted =
              !isCancelled && (ord.bookingStatus === 'completed' || (ord.flowStageIndex ?? 0) >= 5);
            const isSpaOrd = isSpaServiceId(ord.rawServiceId || ord.serviceId);
            const ordSteps = getLiveTrackingStepsForService(ord.rawServiceId || ord.serviceId);
            const nextStageIdx = Math.min(5, Math.max(0, (ord.flowStageIndex ?? 0) + 1));
            const nextStageLabel = getLiveTrackingStepLabel(
              ord.rawServiceId || ord.serviceId,
              nextStageIdx,
              isSpaOrd ? 'Completed' : 'Delivered / Completed'
            );
            const isEditingComm = editingOrderCommId === ord.id;
            const isSelectingPayForComplete = completingOrderId === ord.id;

            return (
              <div
                key={ord.id}
                className={`rounded-2xl bg-white border-2 p-4 space-y-3 shadow-sm ${
                  isCancelled
                    ? 'border-rose-200 bg-rose-50/20'
                    : isCompleted
                      ? 'border-emerald-200'
                      : 'border-orange-300'
                }`}
              >
                {/* Header Row: Order ID, Service, Customer, Partner, Amount, Payment Badge, Clear Badge */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CountryFlagBadge code={ordMeta.code} flag={ordMeta.flag} name={ordMeta.name} size={14} />
                      <span className="font-mono font-black text-sm text-slate-950">
                        #{ord.id}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-800 text-[10px] font-black">
                        {ordMeta.code} ({ordMeta.dialCode}) · {ordMeta.currency}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-black uppercase">
                        {serviceLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-black uppercase ${resolvePaymentBadgeClass(
                          payBadge,
                          false
                        )}`}
                      >
                        Payment: {payBadge}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${resolvePaymentClearClass(
                          clearLabel,
                          false
                        )}`}
                      >
                        {clearLabel === 'Clear' ? 'Payment Clear ✓' : clearLabel}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-slate-800">
                      Customer: <span className="text-black">{ord.customerName}</span>
                      {formattedPhone && formattedPhone !== '—' ? (
                        <span className="font-mono text-slate-600 ml-1">({formattedPhone})</span>
                      ) : null}{' '}
                      · Partner: <span className="text-blue-700">{ord.partnerName}</span>
                    </div>
                    <div className="text-xs text-slate-600">
                      {ord.summary}
                      {ord.customerAddress ? ` · ${ord.customerAddress}` : ''}
                    </div>
                  </div>

                  {/* Financial Split Box */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 shrink-0">
                    <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-1.5 text-right">
                      <div className="text-[10px] font-bold text-blue-700">Payment Method</div>
                      <div className="text-sm font-black text-blue-900">
                        {getAdminOrderPaymentMethod(ord)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-100 border border-slate-200 px-3 py-1.5 text-right">
                      <div className="text-[10px] font-bold text-slate-500">Order Amount</div>
                      <div className="text-sm font-black text-slate-950 tabular-nums">
                        {formatAmountForCountry(ord.amount, ordMeta.currency)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-orange-50 border border-orange-200 px-3 py-1.5 text-right">
                      <div className="text-[10px] font-bold text-orange-700">
                        Company Share ({ord.commissionPct}%)
                      </div>
                      <div className="text-sm font-black text-orange-700 tabular-nums">
                        {formatAmountForCountry(ord.eatsCommissionAmount, ordMeta.currency)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-right">
                      <div className="text-[10px] font-bold text-emerald-700">Partner Share</div>
                      <div className="text-sm font-black text-emerald-700 tabular-nums">
                        {formatAmountForCountry(ord.partnerEarningAmount, ordMeta.currency)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-1.5 text-right col-span-2 sm:col-span-1">
                      <div className="text-[10px] font-bold text-rose-700">Balance to Pay</div>
                      <div className="text-sm font-black text-rose-700 tabular-nums">
                        {formatAmountForCountry(getOrderBalanceToPay(ord), ordMeta.currency)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Explicit Cash Payment Status Callout for Admin */}
                {payBadge === 'CASH' && !isCancelled && (
                  <div
                    className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold ${
                      clearLabel === 'Clear'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-amber-50 border-amber-400 text-rose-900'
                    }`}
                  >
                    <span>
                      CASH Status: Partner{' '}
                      <span className="text-blue-700">
                        {ord.collectedByPartnerName || ord.partnerName}
                      </span>{' '}
                      ne Customer <span className="text-slate-950">{ord.customerName}</span> se{' '}
                      {formatAmountForCountry(ord.amount, ordMeta.currency)} CASH Payment liya
                    </span>
                    <span className="text-[10px] font-black uppercase">
                      {clearLabel === 'Clear' ? 'Settled / Clear ✓' : clearLabel}
                    </span>
                  </div>
                )}

                {/* Unified 6-Stage Live Tracking Bar */}
                <LiveOrderTrackingBar
                  serviceId={ord.rawServiceId || ord.serviceId}
                  steps={ordSteps}
                  stageIndex={ord.flowStageIndex}
                  bookingStatus={ord.bookingStatus}
                  collectedPaymentType={payBadge}
                  paymentClearStatus={clearLabel}
                  showPaymentSummary={false}
                />

                {typeof ord.customerRating === 'number' && ord.customerRating > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-extrabold text-amber-700">
                        Customer Rating: {'★'.repeat(ord.customerRating)}
                        <span className="opacity-30">
                          {'★'.repeat(Math.max(0, 5 - ord.customerRating))}
                        </span>{' '}
                        ({ord.customerRating}/5)
                      </div>
                      {ord.customerReview && (
                        <p className="text-[11px] italic text-slate-700">
                          &ldquo;{ord.customerReview}&rdquo;
                        </p>
                      )}
                    </div>
                    {ord.ratedAtIso && (
                      <span className="text-[10px] font-semibold text-slate-500">
                        Rated {new Date(ord.ratedAtIso).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                )}

                {/* Admin Controls Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isCancelled && !isCompleted && (
                      <>
                        <ActionButton
                          variant="approve"
                          size="xs"
                          flashSuccess={false}
                          onClick={() => {
                            if (nextStageIdx === 5) {
                              setCompletingOrderId(
                                isSelectingPayForComplete ? null : ord.id
                              );
                              return;
                            }
                            const res =
                              isSpaOrd && nextStageIdx === 4
                                ? startSpaTimedService(ord.id)
                                : setOrderLiveTrackingStage(ord.id, nextStageIdx);
                            if (res.ok) {
                              onNotify(
                                `#${ord.id} updated to "${nextStageLabel}" (Synced Live <1s)`
                              );
                            }
                          }}
                        >
                          {nextStageIdx === 5
                            ? isSpaOrd
                              ? 'Complete Service →'
                              : 'Mark Delivered / Completed →'
                            : `Next: ${nextStageLabel}`}
                        </ActionButton>

                        <select
                          aria-label={`Set live stage for ${ord.id}`}
                          value={ord.flowStageIndex}
                          onChange={(e) => {
                            const idx = Number(e.target.value);
                            if (idx === 5) {
                              setCompletingOrderId(ord.id);
                              return;
                            }
                            const res =
                              isSpaOrd && idx === 4
                                ? startSpaTimedService(ord.id)
                                : setOrderLiveTrackingStage(ord.id, idx);
                            if (res.ok) {
                              onNotify(
                                `#${ord.id} stage set to "${ordSteps[idx] || UNIFIED_LIVE_TRACKING_STEPS[idx]}"`
                              );
                            }
                          }}
                          className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-800"
                        >
                          {ordSteps.map((st, idx) => (
                            <option key={st} value={idx}>
                              {idx + 1}. {st}
                            </option>
                          ))}
                        </select>
                      </>
                    )}

                    {!isCancelled && clearLabel !== 'Clear' && (
                      <ActionButton
                        variant="save"
                        size="xs"
                        onClick={() => {
                          const res = adminSetOrderPaymentClearStatus(
                            ord.id,
                            'Clear',
                            'Verified Clear in Live Orders Admin Panel'
                          );
                          if (res.ok) {
                            onNotify(`Order #${ord.id} marked Payment Clear ✓`);
                          }
                        }}
                      >
                        Mark Payment Clear ✓
                      </ActionButton>
                    )}

                    <ActionButton
                      variant="edit"
                      size="xs"
                      flashSuccess={false}
                      onClick={() => {
                        if (isEditingComm) {
                          setEditingOrderCommId(null);
                        } else {
                          setEditingOrderCommId(ord.id);
                          setCommPctInput(String(ord.commissionPct));
                        }
                      }}
                    >
                      {isEditingComm ? 'Close Commission' : `Edit Comm (${ord.commissionPct}%)`}
                    </ActionButton>

                    {!isCancelled &&
                      !isCompleted &&
                      (ord.serviceId === 'eats' ||
                        ord.serviceId === 'mart' ||
                        ord.serviceId === 'marketplace') &&
                      ord.fulfillmentType !== 'pickup' && (
                        <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-300 rounded-lg px-2 py-1">
                          <span className="text-[10px] font-black text-amber-900">
                            {ord.assignedRiderId
                              ? `Rider: ${ord.assignedRiderName}`
                              : deliveryStore.dispatchOrders[ord.id]?.needsAdminManualAssign
                                ? 'No Rider Accepted:'
                                : 'Rider:'}
                          </span>
                          <select
                            aria-label={`Assign rider for ${ord.id}`}
                            value={manualRiderPick[ord.id] || approvedRiders[0]?.id || ''}
                            onChange={(e) =>
                              setManualRiderPick((prev) => ({
                                ...prev,
                                [ord.id]: e.target.value,
                              }))
                            }
                            className="rounded border border-amber-300 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-900"
                          >
                            {approvedRiders.length === 0 ? (
                              <option value="">No Rider</option>
                            ) : (
                              approvedRiders.map((r) => (
                                <option key={`lo-r-${ord.id}-${r.id}`} value={r.id}>
                                  {r.name} ({r.isOnline ? 'ONLINE' : 'Off'})
                                </option>
                              ))
                            )}
                          </select>
                          <button
                            type="button"
                            disabled={approvedRiders.length === 0}
                            onClick={() => {
                              const targetRiderId =
                                manualRiderPick[ord.id] || approvedRiders[0]?.id || '';
                              if (!targetRiderId) return;
                              const res = adminManualAssignDeliveryRider(ord.id, targetRiderId);
                              if (res.ok) {
                                onNotify(`Order #${ord.id} assigned to Rider ${res.rider?.name}!`);
                              } else if (res.error) {
                                onNotify(res.error);
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-[10px] font-black cursor-pointer"
                          >
                            Assign Rider
                          </button>
                        </div>
                      )}
                  </div>

                  {!isCancelled && !isCompleted && (
                    <ActionButton
                      variant="delete"
                      size="xs"
                      onClick={() => {
                        cancelFinanceOrder({
                          orderId: ord.id,
                          cancelledBy: 'admin',
                          reason: 'Cancelled by Admin from Live Orders',
                        });
                        onNotify(`Order #${ord.id} cancelled.`);
                      }}
                    >
                      Cancel Order
                    </ActionButton>
                  )}
                </div>

                {/* Inline Admin Completion Payment Picker */}
                {isSelectingPayForComplete && !isCancelled && !isCompleted && (
                  <div className="rounded-xl bg-emerald-50 border-2 border-emerald-400 p-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-emerald-950">
                      Complete #{ord.id} — Payment Kaise Li?
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['CASH', 'CARD', 'ONLINE'] as CollectedPaymentType[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            const res = completeFinanceOrderWithPayment({
                              orderId: ord.id,
                              collectedPaymentType: mode,
                              partnerName: ord.partnerName,
                            });
                            setCompletingOrderId(null);
                            if (res.ok) {
                              onNotify(
                                `Completed #${ord.id} with ${mode} Payment — Live Updated ✓`
                              );
                            } else if (res.error) {
                              onNotify(res.error);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                            mode === 'CASH'
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : mode === 'CARD'
                                ? 'bg-blue-600 text-white hover:bg-blue-500'
                                : 'bg-emerald-600 text-white hover:bg-emerald-500'
                          }`}
                        >
                          {mode === 'CASH'
                            ? 'CASH Liya'
                            : mode === 'CARD'
                              ? 'CARD Liya'
                              : 'ONLINE Payment Hua'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Inline Commission % Editor */}
                {isEditingComm && (
                  <div className="rounded-xl bg-blue-50 border-2 border-blue-400 p-3 flex flex-wrap items-center gap-3 text-xs">
                    <label className="flex items-center gap-1.5 font-extrabold text-slate-900">
                      <span>Commission %:</span>
                      <input
                        type="number"
                        min={0}
                        max={95}
                        step={0.5}
                        value={commPctInput}
                        onChange={(e) => setCommPctInput(e.target.value)}
                        className="w-20 rounded-lg border border-blue-400 bg-white px-2 py-1 font-black text-black"
                      />
                    </label>
                    <span className="font-bold text-orange-700">
                      EATS:{' '}
                      {formatAmountForCountry(
                        Math.round(
                          ord.amount *
                            (Math.max(0, Math.min(95, Number(commPctInput) || 0)) / 100) *
                            100
                        ) / 100,
                        ordMeta.currency
                      )}
                    </span>
                    <span className="font-bold text-emerald-700">
                      Partner:{' '}
                      {formatAmountForCountry(
                        Math.max(
                          0,
                          ord.amount -
                            Math.round(
                              ord.amount *
                                (Math.max(0, Math.min(95, Number(commPctInput) || 0)) / 100) *
                                100
                            ) /
                              100
                        ),
                        ordMeta.currency
                      )}
                    </span>
                    <ActionButton
                      variant="save"
                      size="xs"
                      onClick={() => {
                        const res = adminAdjustOrderCommission({
                          orderId: ord.id,
                          newCommissionPct: Math.max(0, Math.min(95, Number(commPctInput) || 0)),
                          note: `Commission adjusted to ${commPctInput}% in Live Orders`,
                        });
                        if (res.ok) {
                          setEditingOrderCommId(null);
                          onNotify(
                            `Updated #${ord.id} Commission to ${commPctInput}% (EATS ${formatAmountForCountry(
                              res.eatsCommissionAmount || 0,
                              ordMeta.currency
                            )})`
                          );
                        }
                      }}
                    >
                      Save Commission
                    </ActionButton>
                  </div>
                )}
              </div>
            );
          })
        )}
        <AdminPaginationBar
          page={Math.min(ordersPage, Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PAGE_SIZE)))}
          totalItems={filteredOrders.length}
          pageSize={ORDERS_PAGE_SIZE}
          itemLabel="orders"
          onPageChange={setOrdersPage}
        />
      </section>
    </div>
  );
}
