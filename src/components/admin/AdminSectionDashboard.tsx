import { useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import type { CustomerAccount } from '../../utils/authStorage';
import {
  saveManagedService,
  useAdminPlatformData,
  type ManagedServiceItem,
  type AdminStoredServiceOrder,
} from '../../utils/adminServicesStore';
import {
  clearServiceCountryOverrides,
  getEffectiveAdminCountryFilter,
  isServiceEnabledForCountry,
  matchesAdminCountryFilter,
  setAllServicesVisibilityForScope,
  setServiceCountryVisibility,
  type SuperAdminPanelState,
} from '../../utils/adminPanelStore';
import {
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import { ActionButton } from '../ui/ActionButton';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { formatAmountForCountry, resolveCountryMeta } from '../../utils/countryMatching';
import { matchesAdminDateFilter, useAdminDateFilter } from '../../utils/adminDateFilter';
import { AdminBalanceVisibilityControlCard } from './AdminBalanceVisibilityControlCard';
import { AdminFrontWithdrawalsLedger } from './AdminFrontWithdrawalsLedger';
import { AdminSplashPhotoPanel } from './AdminSplashPhotoPanel';
import { ServiceCountryVisibilityModal } from './ServiceCountryVisibilityModal';

interface AdminSectionDashboardProps {
  panel: SuperAdminPanelState;
  services: ManagedServiceItem[];
  orders: AdminStoredServiceOrder[];
  totalCustomers: number;
  customers?: CustomerAccount[];
  allowedSectionIds?: string[];
  cloudUsersAdminConnected?: boolean;
  cloudSyncBusy?: boolean;
  onRefreshCloudUsers?: () => void;
  onNavigate: (tab: string) => void;
  onNotify?: (msg: string) => void;
}

const SERVICE_DAILY_SERIES: Record<string, number[]> = {
  spa: [4200, 4800, 5100, 4700, 6200, 7400, 6850],
  drive: [5600, 6100, 5900, 6800, 7300, 8100, 7950],
  eats: [4900, 5300, 5800, 6100, 7500, 8600, 8200],
  marketplace: [6100, 5800, 6400, 7100, 6900, 8800, 9100],
  homeservices: [3100, 3400, 3900, 3750, 4300, 4800, 4600],
  mart: [2900, 3200, 3500, 3600, 4100, 4600, 4450],
  taxi: [3800, 4100, 4300, 4650, 5200, 5900, 5700],
  delivery: [2600, 2950, 3200, 3400, 3900, 4400, 4250],
};

export function AdminSectionDashboard({
  panel,
  services,
  orders,
  totalCustomers,
  customers = [],
  allowedSectionIds,
  cloudUsersAdminConnected = false,
  cloudSyncBusy = false,
  onRefreshCloudUsers,
  onNavigate,
  onNotify,
}: AdminSectionDashboardProps) {
  const { formatPrice, selectedCountry } = useGlobalCurrency();
  const { taxiService, deliveryService } = useAdminPlatformData();
  const finance = useServiceFinance();
  const { dateRange } = useAdminDateFilter();
  const [chartWindow, setChartWindow] = useState<'7d' | '30d'>('7d');
  const [chartService, setChartService] = useState<string>('all');
  const [visibilityModalSvc, setVisibilityModalSvc] = useState<ManagedServiceItem | null>(null);
  const [visibilityScope, setVisibilityScope] = useState<'ALL' | 'CURRENT'>('ALL');
  const allowedSet = allowedSectionIds ? new Set(allowedSectionIds) : null;
  const allServicesWithTaxi = [...services, taxiService, deliveryService].filter((svc) => {
    if (!allowedSet) return true;
    return allowedSet.has(svc.id === 'delivery' ? 'delivery-boys' : svc.id);
  });
  const canOpenLiveOrders = !allowedSet || allowedSet.has('live-orders');
  const activeTargetCountry =
    selectedCountry.code !== 'ALL'
      ? selectedCountry
      : window.__SMART_CHOICE_GLOBAL_CURRENCY__?.country ?? selectedCountry;
  const activeScopeCode = visibilityScope === 'ALL' ? 'ALL' : activeTargetCountry.code;
  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  const countryFilter = getEffectiveAdminCountryFilter(panel);
  const countryProviders = panel.providers.filter((p) => matchesAdminCountryFilter(p, countryFilter));
  const countryRiders = panel.eatsRiders.filter((r) => matchesAdminCountryFilter(r, countryFilter));
  const countryRides = panel.driveRides.filter((r) => matchesAdminCountryFilter(r, countryFilter));
  const countryTxns = panel.transactions.filter((t) => matchesAdminCountryFilter(t, countryFilter));
  const countryReturns = panel.marketplaceReturns.filter((r) => matchesAdminCountryFilter(r, countryFilter));
  const countryTickets = panel.tickets.filter((t) => matchesAdminCountryFilter(t, countryFilter));

  const dateFilteredFinanceOrders = dateRange.active
    ? finance.orders.filter((o) => matchesAdminDateFilter(o, dateRange))
    : finance.orders;
  const dateFilteredOrders = dateRange.active
    ? orders.filter((o) => matchesAdminDateFilter(o, dateRange))
    : orders;
  const dateFilteredRides = dateRange.active
    ? countryRides.filter((r) => matchesAdminDateFilter(r, dateRange))
    : countryRides;
  const dateFilteredHomeJobs = dateRange.active
    ? panel.homeJobs.filter((j) => matchesAdminDateFilter(j, dateRange))
    : panel.homeJobs;
  const dateFilteredTxns = dateRange.active
    ? countryTxns.filter((t) => matchesAdminDateFilter(t, dateRange))
    : countryTxns;
  const dateFilteredReturns = dateRange.active
    ? countryReturns.filter((r) => matchesAdminDateFilter(r, dateRange))
    : countryReturns;
  const dateFilteredTickets = dateRange.active
    ? countryTickets.filter((t) => matchesAdminDateFilter(t, dateRange))
    : countryTickets;
  const dateFilteredCustomers = dateRange.active
    ? customers.filter((c) => matchesAdminDateFilter(c, dateRange))
    : customers;

  const onlineDrivers = countryProviders.filter((p) => p.serviceId === 'drive' && p.online).length;
  const onlineRiders = countryRiders.filter((r) => r.online).length;
  const onlineTechs = countryProviders.filter((p) => p.serviceId === 'homeservices' && p.online).length;

  const pendingProviders = countryProviders.filter((p) => p.status === 'pending').length;
  const pendingCustomersCount = customers.filter((c) => {
    const ov = panel.userOverrides[c.id];
    const st = ov?.accountStatus ?? (ov?.blocked ? 'blocked' : c.approvalStatus ?? 'approved');
    return st === 'pending';
  }).length;
  const pendingDocs = countryProviders.reduce(
    (acc, p) => acc + p.documents.filter((d) => d.status === 'pending').length,
    0
  );

  const cancelledRides = dateFilteredRides.filter((r) => r.status === 'Cancelled').length;
  const cancelledFinOrders = dateFilteredFinanceOrders.filter(
    (o) => o.bookingStatus === 'cancelled' || o.payoutStatus === 'Refunded'
  ).length;
  const cancelledOrders = dateRange.active
    ? cancelledFinOrders +
      dateFilteredOrders.filter(
        (o) => o.status === 'Cancelled' && !dateFilteredFinanceOrders.some((f) => f.id === o.id)
      ).length +
      cancelledRides
    : orders.filter((o) => o.status === 'Cancelled').length + cancelledRides;
  const refundRequests =
    dateFilteredTxns.filter((t) => t.type === 'Refund' && t.status === 'Pending').length +
    dateFilteredReturns.filter((r) => r.status === 'Pending').length;
  const openComplaints = dateFilteredTickets.filter((t) => t.status !== 'Solved').length;

  const finOrderIdSet = new Set(dateFilteredFinanceOrders.map((f) => f.id));
  const extraStoredOrders = dateFilteredOrders.filter((o) => !finOrderIdSet.has(o.id));
  const nonCancelledFinOrders = dateFilteredFinanceOrders.filter(
    (o) => o.bookingStatus !== 'cancelled' && o.payoutStatus !== 'Refunded'
  );
  const finOrdersSales = nonCancelledFinOrders.reduce((s, o) => s + (o.amount || 0), 0);
  const finOrdersCommission = nonCancelledFinOrders.reduce(
    (s, o) => s + (o.eatsCommissionAmount || 0),
    0
  );
  const extraOrdersRevenue = extraStoredOrders
    .filter((o) => o.status !== 'Cancelled')
    .reduce((s, o) => s + (o.total || 0), 0);
  const ridesRevenue = dateFilteredRides
    .filter((r) => r.status !== 'Cancelled')
    .reduce((s, r) => s + (r.fare || 0), 0);
  const homeJobsRevenue = dateFilteredHomeJobs
    .filter((j) => j.status !== 'Cancelled')
    .reduce((s, j) => s + (j.totalAmount || 0), 0);

  const liveOrderRevenue = dateFilteredOrders.reduce((s, o) => s + (o.total || 0), 0);
  const txnRevenue = dateFilteredTxns
    .filter((t) => t.type === 'Payment')
    .reduce((s, t) => s + t.amount, 0);

  const totalOrdersCount = dateRange.active
    ? dateFilteredFinanceOrders.length +
      extraStoredOrders.length +
      dateFilteredRides.length +
      dateFilteredHomeJobs.length
    : orders.length + panel.driveRides.length + panel.homeJobs.length;

  const todayEarning = dateRange.active
    ? Math.round((finOrdersSales + extraOrdersRevenue + ridesRevenue + homeJobsRevenue + txnRevenue) * 100) / 100
    : 12840 + liveOrderRevenue + txnRevenue;
  const todayCommission = dateRange.active
    ? Math.round(
        (finOrdersCommission + (extraOrdersRevenue + ridesRevenue + homeJobsRevenue + txnRevenue) * 0.145) *
          100
      ) / 100
    : Math.round(todayEarning * 0.145);

  const serviceBreakdown = services.map((svc) => {
    const svcProviders = countryProviders.filter((p) => p.serviceId === svc.id);
    const provTotal = dateRange.active ? 0 : svcProviders.reduce((s, p) => s + p.totalEarning, 0);
    const svcFinOrders = nonCancelledFinOrders.filter((o) => o.serviceId === svc.id);
    const svcFinTotal = svcFinOrders.reduce((s, o) => s + (o.amount || 0), 0);
    const svcOrdersTotal = extraStoredOrders
      .filter((o) => o.serviceId === svc.id && o.status !== 'Cancelled')
      .reduce((s, o) => s + o.total, 0);
    return {
      id: svc.id,
      title: svc.title,
      enabled: svc.enabled,
      earning: dateRange.active ? svcFinTotal + svcOrdersTotal : provTotal + svcOrdersTotal + svcFinTotal,
      commissionPct: svc.commissionPct,
      providersCount: svcProviders.length,
    };
  });

  const top5Services = [...serviceBreakdown].sort((a, b) => b.earning - a.earning).slice(0, 5);
  const maxTopEarning = Math.max(...top5Services.map((s) => s.earning), 1);

  const labels =
    chartWindow === '7d'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6', 'Current'];

  const activeSeries = labels.map((_, idx) => {
    if (dateRange.active) {
      const targetOrders = nonCancelledFinOrders.filter(
        (o) => chartService === 'all' || o.serviceId === chartService || o.rawServiceId === chartService
      );
      const bucketSum = targetOrders.reduce((sum, o) => {
        const d = new Date(o.createdAtIso || o.createdAt || '');
        const bucketIdx = Number.isNaN(d.getTime())
          ? 0
          : chartWindow === '7d'
            ? (d.getDay() + 6) % 7
            : Math.min(6, Math.floor((d.getDate() - 1) / 5));
        return bucketIdx === idx ? sum + (o.amount || 0) : sum;
      }, 0);
      return Math.round(bucketSum);
    }
    const multiplier = chartWindow === '30d' ? 4.1 : 1;
    if (chartService === 'all') {
      return Math.round(
        Object.values(SERVICE_DAILY_SERIES).reduce((sum, arr) => sum + (arr[idx] ?? 0), 0) *
          multiplier
      );
    }
    return Math.round((SERVICE_DAILY_SERIES[chartService]?.[idx] ?? 2000) * multiplier);
  });
  const maxSeriesVal = Math.max(...activeSeries, 1);

  return (
    <div className="space-y-6">
      {/* Live Cloud Sync Bar for Cross-Device Firestore Users & Orders */}
      {onRefreshCloudUsers && (
        <section className="rounded-2xl bg-white border-2 border-blue-200 shadow-sm p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                cloudUsersAdminConnected
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-blue-100 text-blue-700'
              }`}
            >
              <span className="material-symbols-outlined text-[22px]">
                {cloudUsersAdminConnected ? 'cloud_done' : 'cloud_sync'}
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-slate-950 flex flex-wrap items-center gap-2">
                <span>Firebase Cloud Sync (Users &amp; Orders)</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    cloudUsersAdminConnected
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                  }`}
                >
                  {cloudUsersAdminConnected ? 'LIVE CONNECTED' : 'CLICK REFRESH TO CONNECT'}
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-600">
                Fetch all Customer &amp; Partner signups, orders, requests, and withdrawals from Firestore across devices.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefreshCloudUsers}
              disabled={cloudSyncBusy}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer shadow-sm inline-flex items-center gap-1.5 transition-colors"
            >
              <span
                className={`material-symbols-outlined text-[16px] ${
                  cloudSyncBusy ? 'animate-spin' : ''
                }`}
              >
                sync
              </span>
              <span>{cloudSyncBusy ? 'Refreshing Cloud Users...' : 'Refresh Cloud Users'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Live All 8 Services Withdrawals & IN / OUT / PENDING Front Screen Ledger */}
      <AdminFrontWithdrawalsLedger
        panel={panel}
        onNotify={notify}
        onNavigateToService={(svc) => onNavigate(svc)}
      />

      <AdminBalanceVisibilityControlCard onNotify={notify} compact />

      {/* Live Orders Quick Launch Bar + Cash Alert */}
      {(() => {
        const activeOrders = dateFilteredFinanceOrders.filter(
          (o) =>
            o.bookingStatus !== 'cancelled' &&
            o.payoutStatus !== 'Refunded' &&
            o.bookingStatus !== 'completed' &&
            (o.flowStageIndex ?? 0) < 5
        );
        const cashCollected = dateFilteredFinanceOrders.filter(
          (o) =>
            o.bookingStatus !== 'cancelled' &&
            o.payoutStatus !== 'Refunded' &&
            getOrderPaymentBadgeType(o) === 'CASH'
        );
        const pendingCashClear = cashCollected.filter(
          (o) => getOrderPaymentClearLabel(o) !== 'Clear'
        );
        const latestCash = cashCollected[0];
        return (
          <section className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-4 shadow-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">local_shipping</span>
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-black tracking-tight flex flex-wrap items-center gap-2">
                    <span>Live Orders Monitor (All 8 Services)</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-black">
                      LIVE &lt;1s · {activeOrders.length} Active
                    </span>
                    {cashCollected.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/25 border border-amber-400/60 text-amber-200 text-[10px] font-black">
                        {cashCollected.length} CASH ({pendingCashClear.length} Clear Due)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 truncate">
                    Track 6 unified stages, CASH / CARD / ONLINE payments, Mark Payment Clear &amp; edit Commission %
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(!allowedSet || allowedSet.has('managers')) && (
                  <button
                    type="button"
                    onClick={() => onNavigate('managers')}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black cursor-pointer shadow-sm inline-flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[15px]">manage_accounts</span>
                    <span>Company Managers</span>
                  </button>
                )}
                {(!allowedSet || allowedSet.has('km-range')) && (
                  <button
                    type="button"
                    onClick={() => onNavigate('km-range')}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black cursor-pointer shadow-sm inline-flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[15px]">radar</span>
                    <span>KM Range (8 Services)</span>
                  </button>
                )}
                {(!allowedSet || allowedSet.has('payment-settings')) && (
                  <button
                    type="button"
                    onClick={() => onNavigate('payment-settings')}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer shadow-sm inline-flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[15px]">credit_card</span>
                    <span>Payment Settings</span>
                  </button>
                )}
                {canOpenLiveOrders && (
                  <button
                    type="button"
                    onClick={() => onNavigate('live-orders')}
                    className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-black cursor-pointer shrink-0 shadow-sm"
                  >
                    Open Live Orders →
                  </button>
                )}
              </div>
            </div>
            {latestCash && (() => {
              const cashMeta = resolveCountryMeta({
                countryCode: latestCash.countryCode,
                city: latestCash.customerAddress,
                phone: latestCash.customerPhone,
              });
              return (
                <div className="rounded-xl bg-amber-500/15 border border-amber-400/50 px-3 py-2 text-xs font-bold text-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <CountryFlagBadge
                      code={cashMeta.code}
                      flag={cashMeta.flag}
                      name={cashMeta.name}
                      size={13}
                    />
                    <span>
                      Latest Cash Payment: Partner{' '}
                      <strong className="text-white">
                        {latestCash.collectedByPartnerName || latestCash.partnerName}
                      </strong>{' '}
                      ne Customer <strong className="text-white">{latestCash.customerName}</strong> se{' '}
                      <strong className="text-amber-300">
                        {formatAmountForCountry(latestCash.amount, cashMeta.currency)}
                      </strong>{' '}
                      CASH liya (#{latestCash.id})
                    </span>
                  </span>
                  {canOpenLiveOrders && (
                    <button
                      type="button"
                      onClick={() => onNavigate('live-orders')}
                      className="text-[11px] font-black underline text-white cursor-pointer"
                    >
                      Review Cash &amp; Clear →
                    </button>
                  )}
                </div>
              );
            })()}
          </section>
        );
      })()}

      {/* Quick Splash Screen Photo Editor (2s Intro) */}
      {!allowedSet && <AdminSplashPhotoPanel compact canEdit onNotify={notify} />}

      {/* All Services Quick Show / Hide Control Bar */}
      {allServicesWithTaxi.length > 0 && (
      <section className="rounded-2xl bg-white border-2 border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-950 flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-orange-600">
                visibility
              </span>
              <span>All Services Show / Hide Control ({allServicesWithTaxi.length} Services)</span>
            </h3>
            <p className="text-xs text-slate-600">
              Har service ko yahan se ek click me App par Show ya Hide karein (Global ya Country-wise).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg bg-slate-100 border border-slate-300 p-0.5 text-[11px] font-extrabold">
              <button
                type="button"
                onClick={() => setVisibilityScope('ALL')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  visibilityScope === 'ALL' ? 'bg-slate-900 text-white' : 'text-slate-700'
                }`}
              >
                🌐 All Countries
              </button>
              <button
                type="button"
                onClick={() => setVisibilityScope('CURRENT')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  visibilityScope === 'CURRENT' ? 'bg-blue-600 text-white' : 'text-slate-700'
                }`}
              >
                {activeTargetCountry.flag}{' '}
                {activeTargetCountry.code === 'ALL' ? 'All' : `${activeTargetCountry.code} Only`}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                const ids = allServicesWithTaxi.map((s) => s.id);
                setAllServicesVisibilityForScope(ids, activeScopeCode, true);
                notify(
                  `All ${allServicesWithTaxi.length} services SHOWN (${activeScopeCode === 'ALL' ? 'All Countries' : activeScopeCode}).`
                );
              }}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px]">visibility</span>
              <span>Show All</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const ids = allServicesWithTaxi.map((s) => s.id);
                setAllServicesVisibilityForScope(ids, activeScopeCode, false);
                notify(
                  `All ${allServicesWithTaxi.length} services HIDDEN (${activeScopeCode === 'ALL' ? 'All Countries' : activeScopeCode}).`
                );
              }}
              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px]">visibility_off</span>
              <span>Hide All</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {allServicesWithTaxi.map((svc) => {
            const isShown =
              activeScopeCode === 'ALL'
                ? svc.enabled
                : isServiceEnabledForCountry(svc, activeScopeCode, panel);
            return (
              <div
                key={svc.id}
                className={`rounded-xl border-2 p-2.5 flex items-center justify-between gap-2 transition-colors ${
                  isShown
                    ? 'bg-emerald-50/60 border-emerald-300'
                    : 'bg-rose-50/70 border-rose-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined text-[18px] text-orange-600 shrink-0">
                    {svc.iconName || 'category'}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-950 truncate">
                      {svc.title}
                    </div>
                    <div
                      className={`text-[10px] font-bold ${
                        isShown ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {isShown ? 'SHOWN · ON' : 'HIDDEN · OFF'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setVisibilityModalSvc(svc)}
                    title="Select from 195 Countries"
                    className="w-7 h-7 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">public</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isShown;
                      if (activeScopeCode === 'ALL') {
                        saveManagedService(svc.id, { enabled: next });
                        clearServiceCountryOverrides(svc.id);
                        notify(
                          `${svc.title} ${next ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} across All Countries.`
                        );
                      } else {
                        setServiceCountryVisibility(svc.id, activeScopeCode, next);
                        notify(
                          `${svc.title} ${next ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} in ${activeScopeCode}.`
                        );
                      }
                    }}
                    className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-extrabold cursor-pointer flex items-center gap-1 ${
                      isShown
                        ? 'bg-emerald-600 text-white hover:bg-rose-600'
                        : 'bg-rose-600 text-white hover:bg-emerald-600'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[13px]">
                      {isShown ? 'visibility' : 'visibility_off'}
                    </span>
                    <span>{isShown ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      )}

      {/* Row 1: Primary KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('users')}
          className="rounded-xl bg-blue-50 border-2 border-blue-300 shadow-sm p-4 text-left hover:bg-blue-100/70 transition-colors cursor-pointer"
        >
          <div className="text-xs font-bold text-blue-800">
            {dateRange.active ? 'Users Joined (Filtered)' : 'Total Users'}
          </div>
          <div className="text-2xl font-extrabold text-slate-950 mt-1 tabular-nums">
            {dateRange.active
              ? dateFilteredCustomers.length
              : totalCustomers + Object.keys(panel.userOverrides).length}
          </div>
          <div className="text-[11px] font-bold text-emerald-700 mt-1">
            {dateRange.active ? dateRange.label : 'View user wallets & history'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('providers')}
          className="rounded-xl bg-purple-50 border-2 border-purple-300 shadow-sm p-4 text-left hover:bg-purple-100/70 transition-colors cursor-pointer"
        >
          <div className="text-xs font-bold text-purple-800">Total Providers</div>
          <div className="text-2xl font-extrabold text-slate-950 mt-1 tabular-nums">
            {panel.providers.length}
          </div>
          <div className="text-[11px] font-bold text-amber-700 mt-1">
            {pendingProviders} pending · {pendingDocs} docs
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('live-orders')}
          className="rounded-xl bg-orange-50 border-2 border-orange-300 shadow-sm p-4 text-left hover:bg-orange-100/70 transition-colors cursor-pointer"
        >
          <div className="text-xs font-bold text-orange-800">
            {dateRange.active ? 'Orders (Selected Dates)' : 'Total Orders Today'}
          </div>
          <div className="text-2xl font-extrabold text-slate-950 mt-1 tabular-nums">
            {totalOrdersCount}
          </div>
          <div className="text-[11px] font-semibold text-slate-700 mt-1">
            {dateRange.active ? dateRange.label : 'Across 8 active services'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('payments')}
          className="rounded-xl bg-emerald-50 border-2 border-emerald-400 shadow-sm p-4 text-left hover:bg-emerald-100/70 transition-colors cursor-pointer"
        >
          <div className="text-xs font-bold text-emerald-800">
            {dateRange.active ? 'Sales / Earning (Filtered)' : 'Today Total Earning'}
          </div>
          <div className="text-xl font-extrabold text-slate-950 mt-1 tabular-nums">
            {formatPrice(todayEarning)}
          </div>
          <div className={`text-[11px] font-bold mt-1 ${panel.globalPayoutHold ? 'text-red-700' : 'text-emerald-700'}`}>
            {dateRange.active
              ? dateRange.label
              : panel.globalPayoutHold
                ? 'Payouts on Hold'
                : 'Payouts Active'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="rounded-xl bg-teal-50 border-2 border-teal-400 shadow-sm p-4 text-left hover:bg-teal-100/70 transition-colors cursor-pointer col-span-2 lg:col-span-1"
        >
          <div className="text-xs font-bold text-teal-800">
            {dateRange.active ? 'Commission (Filtered)' : 'Today Commission'}
          </div>
          <div className="text-xl font-extrabold text-slate-950 mt-1 tabular-nums">
            {formatPrice(todayCommission)}
          </div>
          <div className="text-[11px] font-semibold text-slate-700 mt-1">
            {dateRange.active ? dateRange.label : 'Per-item commission active'}
          </div>
        </button>
      </section>

      {/* Row 2: Live Fleet + Action Alerts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h3 className="text-sm font-bold text-slate-950">Live Online Workforce</h3>
            <ActionButton
              variant="view"
              size="xs"
              onClick={() => onNavigate('city-settings')}
              flashSuccess={false}
            >
              View on Area Map
            </ActionButton>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg bg-emerald-50 p-3 border border-emerald-200">
              <div className="text-[11px] font-semibold text-slate-700">Drivers Online</div>
              <div className="text-xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
                {onlineDrivers}
              </div>
            </div>
            <div className="rounded-lg bg-sky-50 p-3 border border-sky-200">
              <div className="text-[11px] font-semibold text-slate-700">Riders Online</div>
              <div className="text-xl font-extrabold text-blue-700 tabular-nums mt-0.5">
                {onlineRiders}
              </div>
            </div>
            <div className="rounded-lg bg-amber-50 p-3 border border-amber-200">
              <div className="text-[11px] font-semibold text-slate-700">Technicians Online</div>
              <div className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">
                {onlineTechs}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h3 className="text-sm font-bold text-slate-950">Pending Approvals &amp; Alerts</h3>
            <ActionButton
              variant="edit"
              size="xs"
              onClick={() => onNavigate('users-partners')}
              flashSuccess={false}
            >
              Review Queue
            </ActionButton>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('users-partners')}
              className="rounded-lg bg-indigo-50 p-2.5 border border-indigo-200 text-left cursor-pointer hover:border-indigo-400"
            >
              <div className="text-[11px] font-semibold text-slate-700">Pending Customers</div>
              <div className="text-lg font-extrabold text-indigo-700 tabular-nums">{pendingCustomersCount}</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('providers')}
              className="rounded-lg bg-amber-50 p-2.5 border border-amber-200 text-left cursor-pointer hover:border-amber-400"
            >
              <div className="text-[11px] font-semibold text-slate-700">Pending Providers</div>
              <div className="text-lg font-extrabold text-amber-700 tabular-nums">{pendingProviders}</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('drive')}
              className="rounded-lg bg-red-50 p-2.5 border border-red-200 text-left cursor-pointer hover:border-red-400"
            >
              <div className="text-[11px] font-semibold text-slate-700">Cancelled</div>
              <div className="text-lg font-extrabold text-red-700 tabular-nums">{cancelledOrders}</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="rounded-lg bg-blue-50 p-2.5 border border-blue-200 text-left cursor-pointer hover:border-blue-400"
            >
              <div className="text-[11px] font-semibold text-slate-700">Refund Requests</div>
              <div className="text-lg font-extrabold text-blue-700 tabular-nums">{refundRequests}</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('support')}
              className="rounded-lg bg-orange-50 p-2.5 border border-orange-200 text-left cursor-pointer hover:border-orange-400"
            >
              <div className="text-[11px] font-semibold text-slate-700">Complaints</div>
              <div className="text-lg font-extrabold text-orange-700 tabular-nums">{openComplaints}</div>
            </button>
          </div>
        </div>
      </section>

      {/* Row 2b: Clickable Service Icons Launcher */}
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div>
            <h3 className="text-sm font-bold text-slate-950">All Services (Click Any Icon to Open)</h3>
            <p className="text-[11px] font-medium text-slate-600">
              Select a service icon to open its sub-services, catalog, pricing, partners &amp; approvals
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('services-hub')}
            className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-extrabold cursor-pointer"
          >
            Open Services Icons Hub
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {allServicesWithTaxi.map((svc) => {
            const svcPartners = countryProviders.filter((p) =>
              svc.id === 'taxi'
                ? p.originalServiceId === 'taxi' || Boolean(p.registrationProfile?.taxiDetails)
                : svc.id === 'delivery'
                  ? p.originalServiceId === 'delivery' ||
                    p.serviceId === 'delivery' ||
                    Boolean(p.registrationProfile?.deliveryDetails)
                  : p.serviceId === svc.id &&
                    p.originalServiceId !== 'taxi' &&
                    p.originalServiceId !== 'delivery'
            );
            const svcPending = svcPartners.filter((p) => p.status === 'pending').length;
            const navTarget = svc.id === 'delivery' ? 'delivery-boys' : svc.id;
            return (
              <button
                key={`dash-icon-${svc.id}`}
                type="button"
                onClick={() => onNavigate(navTarget)}
                className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-orange-50 hover:border-orange-400 p-3 text-left transition-all cursor-pointer flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="w-9 h-9 rounded-lg bg-orange-500 text-white flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">
                      {svc.id === 'mart' ? 'shopping_cart' : svc.iconName || 'category'}
                    </span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                      svc.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {svc.enabled ? 'ON' : 'OFF'}
                  </span>
                </div>
                <div className="text-xs font-extrabold text-slate-950 truncate">{svc.title}</div>
                <div className="text-[10px] font-semibold text-slate-600 flex items-center justify-between">
                  <span>{svcPartners.length} Partners</span>
                  {svcPending > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black">
                      {svcPending}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Row 3: 7-Day / 30-Day Earning Graph + Top 5 Services */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-950">Service Revenue Performance</h3>
              <p className="text-[11px] font-medium text-slate-600">
                Compare 7-day and 30-day earnings per service
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={chartService}
                onChange={(e) => setChartService(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-900"
              >
                <option value="all">All 8 Services</option>
                {allServicesWithTaxi.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-300">
                <button
                  type="button"
                  onClick={() => setChartWindow('7d')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    chartWindow === '7d' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-700'
                  }`}
                >
                  7 Days
                </button>
                <button
                  type="button"
                  onClick={() => setChartWindow('30d')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    chartWindow === '30d' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-700'
                  }`}
                >
                  30 Days
                </button>
              </div>
            </div>
          </div>

          {/* Clean Bar Visualization */}
          <div className="h-48 flex items-end gap-2 sm:gap-3 pt-4">
            {activeSeries.map((val, idx) => {
              const pct = Math.max(8, Math.round((val / maxSeriesVal) * 100));
              return (
                <div key={labels[idx]} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] text-slate-800 font-mono font-bold tabular-nums">
                    {Math.round(val / 1000)}k
                  </span>
                  <div className="w-full max-w-[44px] flex-1 flex items-end bg-slate-100 rounded-t-lg overflow-hidden border border-slate-200/70">
                    <div
                      className="w-full bg-gradient-to-t from-blue-600 via-orange-500 to-amber-400 rounded-t-lg transition-all duration-200"
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-slate-700 font-semibold">{labels[idx]}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top 5 Revenue Services */}
        <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="border-b border-slate-200 pb-2.5">
            <h3 className="text-sm font-bold text-slate-950">Top 5 Revenue Services</h3>
            <p className="text-[11px] font-medium text-slate-600">Click any service to configure</p>
          </div>
          <div className="space-y-3">
            {top5Services.map((svc, idx) => {
              const widthPct = Math.max(12, Math.round((svc.earning / maxTopEarning) * 100));
              const barColor =
                idx === 0
                  ? 'bg-emerald-500'
                  : idx === 1
                    ? 'bg-blue-500'
                    : idx === 2
                      ? 'bg-purple-500'
                      : idx === 3
                        ? 'bg-orange-500'
                        : 'bg-teal-500';
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => onNavigate(svc.id)}
                  className="w-full text-left space-y-1 hover:opacity-90 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 truncate">
                      {idx + 1}. {svc.title}
                    </span>
                    <span className="font-mono tabular-nums text-emerald-700 font-extrabold">
                      {formatPrice(svc.earning)}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                    <div
                      className={`h-full ${barColor} rounded-full`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {visibilityModalSvc && (
        <ServiceCountryVisibilityModal
          service={visibilityModalSvc}
          panel={panel}
          onClose={() => setVisibilityModalSvc(null)}
          onNotify={notify}
        />
      )}
    </div>
  );
}
