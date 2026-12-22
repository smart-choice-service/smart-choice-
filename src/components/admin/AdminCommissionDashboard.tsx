import { useEffect, useMemo, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import { getPartnerAccounts } from '../../utils/authStorage';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import {
  ALL_COMMISSION_SERVICE_KEYS,
  AppServiceId,
  CommissionServiceKey,
  UDHAAR_BLOCK_THRESHOLD,
  adminAdjustOrderCommission,
  adminAdjustPartnerUdhaar,
  adminEditFinanceOrderAmount,
  adminSetOrderPaymentClearStatus,
  getAdminOrderPaymentMethod,
  getCommissionDashboardStats,
  getCommissionSettingForService,
  getOrderBalanceToPay,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  getOrderPayoutProgress,
  getOrderServiceDisplayLabel,
  isCashPaymentMethod,
  payPartnerUdhaar,
  payServiceOrderPartialOrFull,
  releaseHoldOrderToWorkerWallet,
  toggleOrderComplaint,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import { CountryFlagBadge } from '../CountryFlagBadge';
import {
  LiveOrderTrackingBar,
  resolvePaymentBadgeClass,
  resolvePaymentClearClass,
} from '../LiveOrderTrackingBar';
import { ActionButton } from '../ui/ActionButton';
import {
  InlineEditableAmount,
  PartialPayModalTarget,
  PayoutPartialPayModal,
  PayoutProgressAndHistoryBlock,
} from './AdminPayoutPartialControls';
import { AdminPaginationBar } from './AdminPaginationBar';
import { matchesAdminDateFilter, useAdminDateFilter } from '../../utils/adminDateFilter';

interface AdminCommissionDashboardProps {
  onNotify: (msg: string) => void;
  onJumpToServiceFinance?: (serviceId: AppServiceId) => void;
}

const SERVICE_SHORT_LABEL: Record<CommissionServiceKey, string> = {
  eats: 'Eats',
  mart: 'Mart',
  spa: 'SPA Center',
  marketplace: 'Marketplace',
  taxi: 'Taxi Service',
  delivery: 'Delivery Boy',
  homeservices: 'Home Service',
  drive: 'Smart Drive',
};

export function AdminCommissionDashboard({
  onNotify,
  onJumpToServiceFinance,
}: AdminCommissionDashboardProps) {
  const { formatPrice, selectedCountry } = useGlobalCurrency();
  const finance = useServiceFinance();
  const { dateRange } = useAdminDateFilter();
  const dateFilteredOrders = useMemo(
    () => (dateRange.active ? finance.orders.filter((o) => matchesAdminDateFilter(o, dateRange)) : finance.orders),
    [finance.orders, dateRange]
  );
  const stats = getCommissionDashboardStats(finance, dateFilteredOrders);

  const [serviceFilter, setServiceFilter] = useState<CommissionServiceKey | 'all'>('all');
  const [editUdhaarKey, setEditUdhaarKey] = useState<string | null>(null);
  const [editUdhaarVal, setEditUdhaarVal] = useState<string>('0');
  const [editOrderId, setEditOrderId] = useState<string | null>(null);
  const [editOrderCommPct, setEditOrderCommPct] = useState<string>('10');
  const [editOrderCommAmt, setEditOrderCommAmt] = useState<string>('0');
  const [partialPayOrderId, setPartialPayOrderId] = useState<string | null>(null);
  const [partnersPage, setPartnersPage] = useState(1);
  const [heldPage, setHeldPage] = useState(1);
  const [ordersPage, setOrdersPage] = useState(1);

  useEffect(() => {
    setPartnersPage(1);
    setHeldPage(1);
    setOrdersPage(1);
  }, [serviceFilter, dateRange.fromDate, dateRange.toDate, dateRange.mode]);

  const matchesCommissionFilter = (
    ord: (typeof finance.orders)[number],
    filter: CommissionServiceKey | 'all'
  ): boolean => {
    if (filter === 'all') return true;
    const raw = (ord.rawServiceId || '').toLowerCase();
    const isTaxi = raw === 'taxi';
    const isDelivery = raw === 'delivery' || Boolean(ord.assignedRiderId);
    if (filter === 'taxi') return isTaxi;
    if (filter === 'delivery') return isDelivery;
    if (filter === 'drive') return ord.serviceId === 'drive' && !isTaxi;
    return ord.serviceId === filter;
  };

  const filteredOrders = dateFilteredOrders.filter((o) => matchesCommissionFilter(o, serviceFilter));

  const filteredPartners =
    serviceFilter === 'all'
      ? stats.udhaarList
      : serviceFilter === 'taxi'
        ? stats.udhaarList.filter((u) => u.serviceId === 'drive')
        : serviceFilter === 'delivery'
          ? stats.udhaarList.filter((u) => u.serviceId === 'eats')
          : stats.udhaarList.filter((u) => u.serviceId === serviceFilter);

  const partnerCountryById = useMemo(() => {
    const map = new Map<string, string>();
    getPartnerAccounts().forEach((pt) => {
      if (pt.id && pt.countryCode) {
        map.set(pt.id, pt.countryCode);
      }
    });
    finance.orders.forEach((o) => {
      if (o.partnerId && o.countryCode && !map.has(o.partnerId)) {
        map.set(o.partnerId, o.countryCode);
      }
    });
    return map;
  }, [finance.orders]);

  const resolveOrderMeta = (ord: (typeof finance.orders)[number]) =>
    resolveCountryMeta({
      countryCode: ord.countryCode,
      country: ord.orderCountry,
      phone: ord.customerPhone,
      city: ord.orderCity || ord.customerAddress,
    });

  const resolvePartnerAcctMeta = (acct: (typeof filteredPartners)[number]) => {
    const matchedOrder = finance.orders.find((o) => o.partnerId === acct.partnerId);
    return resolveCountryMeta({
      countryCode: partnerCountryById.get(acct.partnerId) || matchedOrder?.countryCode,
      city: matchedOrder?.orderCity,
      fallback: selectedCountry.code === 'ALL' ? 'AE' : selectedCountry.code,
    });
  };

  const formatOrderBuckets = (
    orders: typeof finance.orders,
    getVal: (o: (typeof finance.orders)[number]) => number
  ) => {
    const buckets = new Map<string, number>();
    for (const o of orders) {
      const val = Number(getVal(o) || 0);
      if (val === 0) continue;
      const meta = resolveOrderMeta(o);
      buckets.set(meta.currency, (buckets.get(meta.currency) || 0) + val);
    }
    if (buckets.size === 0) return formatPrice(0);
    return Array.from(buckets.entries())
      .map(([cur, amt]) => formatAmountForCountry(amt, cur))
      .join(' · ');
  };

  const activeModalOrder = partialPayOrderId
    ? finance.orders.find((o) => o.id === partialPayOrderId) ?? null
    : null;
  const activeModalTarget: PartialPayModalTarget | null = (() => {
    if (!activeModalOrder) return null;
    const ordMeta = resolveOrderMeta(activeModalOrder);
    const prog = getOrderPayoutProgress(activeModalOrder);
    return {
      title: `Edit & Partial Pay — Order #${activeModalOrder.id}`,
      subtitle: `${SERVICE_SHORT_LABEL[activeModalOrder.serviceId]} · ${activeModalOrder.partnerName} · Order Total ${formatAmountForCountry(activeModalOrder.amount, ordMeta.currency)}`,
      amountLabel: 'Worker / Partner Share',
      originalAmount: prog.originalWorkerShare,
      totalAmount: prog.workerShareTotal,
      paidAmount: prog.paidAmount,
      remainingAmount: prog.remainingAmount,
      history: prog.history,
      countryCode: ordMeta.code,
      currencyCode: ordMeta.currency,
      onEditTotal: (nextShare) => {
        const res = adminEditFinanceOrderAmount({
          orderId: activeModalOrder.id,
          newWorkerShare: nextShare,
          note: 'Edited Worker Share in Commission Dashboard',
        });
        if (res.ok) {
          onNotify(
            `Updated #${activeModalOrder.id} Worker Share to ${formatAmountForCountry(nextShare, ordMeta.currency)}.`
          );
        }
      },
      onSubmitPay: (payAmount, allowExceedTotal, note) => {
        const res = payServiceOrderPartialOrFull({
          orderId: activeModalOrder.id,
          payAmount,
          allowExceedTotal,
          note,
        });
        if (res.ok) {
          onNotify(
            res.isFullyPaid
              ? `#${activeModalOrder.id} Fully Paid (${formatAmountForCountry(payAmount, ordMeta.currency)})!`
              : `Paid ${formatAmountForCountry(payAmount, ordMeta.currency)} on #${activeModalOrder.id} · Remaining ${formatAmountForCountry(res.remainingAmount || 0, ordMeta.currency)}.`
          );
        }
        return res;
      },
    };
  })();

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-xl bg-white border-2 border-blue-500 shadow-sm p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base sm:text-lg font-black text-black flex items-center gap-2">
              <span className="material-symbols-outlined text-[22px] text-blue-600">
                account_balance
              </span>
              <span>MY COMMISSION EARNING — EATS Central Auto-Cut Ledger</span>
            </h3>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              Paisa pehle EATS ke Main Wallet me aata hai → Commission auto-cut hoke Worker / Partner Wallet me jata hai. Cash/COD par Udhaar automatically chadhta hai.
            </p>
          </div>
          <span className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-extrabold self-start">
            {selectedCountry.flag} {selectedCountry.currency} · Auto-Block Limit:{' '}
            {formatPrice(UDHAAR_BLOCK_THRESHOLD)}
          </span>
        </div>

        {/* Period KPI Grid: Today / Week / Month / EATS Wallet / Total Udhaar (RED) */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="rounded-xl bg-orange-50 border-2 border-orange-300 p-3">
            <div className="text-[11px] font-bold uppercase text-orange-800">
              {dateRange.active ? 'Selected Dates Commission' : "Today's Commission"}
            </div>
            <div className="text-xl font-black text-orange-700 mt-1 tabular-nums">
              {formatPrice(dateRange.active ? stats.allTimeCommission : stats.todayCommission)}
            </div>
            <div className="text-[11px] font-semibold text-orange-800">
              {dateRange.active ? dateRange.label : 'Aaj ki Commission'}
            </div>
          </div>

          <div className="rounded-xl bg-blue-50 border-2 border-blue-300 p-3">
            <div className="text-[11px] font-bold uppercase text-blue-800">
              This Week Commission
            </div>
            <div className="text-xl font-black text-blue-700 mt-1 tabular-nums">
              {formatPrice(stats.weekCommission)}
            </div>
            <div className="text-[11px] font-semibold text-blue-800">Is Hafte ki Commission</div>
          </div>

          <div className="rounded-xl bg-emerald-50 border-2 border-emerald-400 p-3">
            <div className="text-[11px] font-bold uppercase text-emerald-900">
              This Month Commission
            </div>
            <div className="text-xl font-black text-emerald-700 mt-1 tabular-nums">
              {formatPrice(stats.monthCommission)}
            </div>
            <div className="text-[11px] font-semibold text-emerald-800">Is Mahine ki Commission</div>
          </div>

          <div className="rounded-xl bg-slate-900 text-white p-3">
            <div className="text-[11px] font-bold uppercase text-slate-300">
              EATS Main Wallet
            </div>
            <div className="text-xl font-black text-amber-300 mt-1 tabular-nums">
              {formatPrice(stats.eatsMainWalletTotal)}
            </div>
            <div className="text-[11px] font-semibold text-slate-300">
              Online 100% Collected First
            </div>
          </div>

          <div className="rounded-xl bg-red-50 border-2 border-red-500 p-3">
            <div className="text-[11px] font-bold uppercase text-red-700">
              Worker / Partner Udhaar
            </div>
            <div className="text-xl font-black text-red-600 mt-1 tabular-nums">
              -{formatPrice(stats.totalPendingUdhaar)}
            </div>
            <div className="text-[11px] font-extrabold text-red-700">
              {stats.blockedPartnersCount} Account Blocked (&gt;{formatPrice(UDHAAR_BLOCK_THRESHOLD)})
            </div>
          </div>
        </div>
        <AdminPaginationBar
          page={Math.min(partnersPage, Math.max(1, Math.ceil(filteredPartners.length / 20)))}
          totalItems={filteredPartners.length}
          pageSize={20}
          itemLabel="partners"
          onPageChange={setPartnersPage}
        />
      </section>

      {/* All 8 Services Individual Commission Cards */}
      <section className="rounded-xl bg-white border border-slate-300 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-black text-black uppercase tracking-wide">
            All 8 Services Commission Breakdown
          </h4>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setServiceFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                serviceFilter === 'all'
                  ? 'bg-black border-black text-white'
                  : 'bg-white border-slate-300 text-black hover:bg-slate-100'
              }`}
            >
              All 8 Services
            </button>
            {ALL_COMMISSION_SERVICE_KEYS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setServiceFilter(id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                  serviceFilter === id
                    ? 'bg-blue-600 border-blue-700 text-white'
                    : 'bg-white border-slate-300 text-black hover:bg-slate-100'
                }`}
              >
                {SERVICE_SHORT_LABEL[id]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ALL_COMMISSION_SERVICE_KEYS.map((svcKey) => {
            const setting = getCommissionSettingForService(svcKey, finance);
            const matchedOrders = finance.orders.filter(
              (o) =>
                o.bookingStatus !== 'cancelled' &&
                o.payoutStatus !== 'Refunded' &&
                matchesCommissionFilter(o, svcKey)
            );
            const grossTotal = matchedOrders.reduce((s, o) => s + Number(o.amount || 0), 0);
            const totalEatsCommission = matchedOrders.reduce(
              (s, o) => s + Number(o.eatsCommissionAmount || 0),
              0
            );
            const totalPartnerEarning = matchedOrders.reduce(
              (s, o) => s + Number(o.partnerEarningAmount || 0),
              0
            );
            const appId: AppServiceId =
              svcKey === 'taxi' ? 'drive' : svcKey === 'delivery' ? 'eats' : (svcKey as AppServiceId);
            const appSvcStat = stats.byService.find((b) => b.serviceId === appId);
            const partnerRoleLabel =
              svcKey === 'taxi'
                ? 'Taxi Captain'
                : svcKey === 'delivery'
                  ? 'Delivery Rider'
                  : appSvcStat?.rule.partnerRoleLabel || 'Partner';
            const serviceUdhaarTotal = appSvcStat?.serviceUdhaarTotal ?? 0;

            return (
              <div
                key={svcKey}
                className="rounded-xl bg-[#F5F7FA] border-2 border-slate-200 p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-sm text-black">
                    {SERVICE_SHORT_LABEL[svcKey]}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-orange-100 border border-orange-300 text-orange-900 font-black">
                    {setting.commissionType === 'percentage'
                      ? `${setting.commissionValue}% EATS / ${Math.max(0, 100 - setting.commissionValue)}%`
                      : `Fixed ${formatPrice(setting.commissionValue)}`}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="bg-white rounded-lg border border-slate-200 p-2">
                    <span className="text-[10px] font-bold text-slate-500 block">Total</span>
                    <strong className="text-black tabular-nums text-[11px]">
                      {formatOrderBuckets(matchedOrders, (o) => Number(o.amount || 0)) || formatPrice(grossTotal)}
                    </strong>
                  </div>
                  <div className="bg-white rounded-lg border border-orange-300 p-2">
                    <span className="text-[10px] font-bold text-orange-700 block">EATS Comm.</span>
                    <strong className="text-orange-700 tabular-nums text-[11px]">
                      {formatOrderBuckets(matchedOrders, (o) => Number(o.eatsCommissionAmount || 0)) || formatPrice(totalEatsCommission)}
                    </strong>
                  </div>
                  <div className="bg-white rounded-lg border border-emerald-300 p-2">
                    <span className="text-[10px] font-bold text-emerald-700 block">
                      {partnerRoleLabel}
                    </span>
                    <strong className="text-emerald-700 tabular-nums text-[11px]">
                      {formatOrderBuckets(matchedOrders, (o) => Number(o.partnerEarningAmount || 0)) || formatPrice(totalPartnerEarning)}
                    </strong>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="font-extrabold text-red-600">
                    Udhaar: {serviceUdhaarTotal > 0 ? `-${formatPrice(serviceUdhaarTotal)}` : formatPrice(0)}
                  </span>
                  {onJumpToServiceFinance && (
                    <ActionButton
                      variant="save"
                      size="xs"
                      flashSuccess={false}
                      onClick={() => onJumpToServiceFinance(appId)}
                    >
                      Edit Rules
                    </ActionButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <AdminPaginationBar
          page={Math.min(ordersPage, Math.max(1, Math.ceil(filteredOrders.length / 20)))}
          totalItems={filteredOrders.length}
          pageSize={20}
          itemLabel="orders"
          onPageChange={setOrdersPage}
        />
      </section>

      {/* Worker / Driver / Partner Udhaar & Commission Record */}
      <section className="rounded-xl bg-white border-2 border-red-300 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <div>
            <h4 className="text-sm font-black text-black">
              Worker / Driver / Partner Commission &amp; Udhaar (Dues) Record
            </h4>
            <p className="text-xs font-semibold text-red-700">
              Cash/COD ka commission RED me Udhaar show hota hai. {formatPrice(UDHAAR_BLOCK_THRESHOLD)} se zyada Udhaar par account AUTOMATIC BLOCK ho jata hai.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded bg-red-100 border border-red-300 text-red-700 text-xs font-black">
            {filteredPartners.length} Partners Tracked
          </span>
        </div>

        <div className="space-y-2.5">
          {filteredPartners
            .slice(
              (Math.min(partnersPage, Math.max(1, Math.ceil(filteredPartners.length / 20))) - 1) * 20,
              Math.min(partnersPage, Math.max(1, Math.ceil(filteredPartners.length / 20))) * 20
            )
            .map((acct) => {
            const hasDebt = acct.udhaarBalance > 0;
            const isEditing = editUdhaarKey === acct.partnerKey;
            const acctMeta = resolvePartnerAcctMeta(acct);
            return (
              <div
                key={acct.partnerKey}
                className={`rounded-xl border-2 p-3.5 text-xs space-y-2 ${
                  acct.isBlocked
                    ? 'bg-red-50 border-red-500'
                    : hasDebt
                      ? 'bg-rose-50/60 border-red-300'
                      : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-sm text-black">{acct.partnerName}</span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-[10px] font-black text-slate-800">
                        <CountryFlagBadge code={acctMeta.code} flag={acctMeta.flag} name={acctMeta.name} size={13} />
                        <span>{acctMeta.code} · {acctMeta.currency}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-bold text-[10px] uppercase">
                        {SERVICE_SHORT_LABEL[acct.serviceId]}
                      </span>
                      {acct.isBlocked && (
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white font-black text-[10px] uppercase">
                          BLOCKED (&gt;{formatAmountForCountry(UDHAAR_BLOCK_THRESHOLD, acctMeta.currency)})
                        </span>
                      )}
                    </div>
                    <div className="text-slate-600 font-semibold mt-0.5">
                      ID: {acct.partnerId} · EATS Commission Generated:{' '}
                      <strong className="text-orange-700">
                        {formatAmountForCountry(acct.totalCommissionEarnedByEats, acctMeta.currency)}
                      </strong>{' '}
                      · Repaid:{' '}
                      <strong className="text-emerald-700">
                        {formatAmountForCountry(acct.totalUdhaarRepaid, acctMeta.currency)}
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className={`px-3 py-1.5 rounded-lg border font-black text-sm tabular-nums ${
                        hasDebt
                          ? 'bg-red-600 border-red-700 text-white'
                          : 'bg-emerald-100 border-emerald-400 text-emerald-900'
                      }`}
                    >
                      {hasDebt
                        ? `Udhaar: -${formatAmountForCountry(acct.udhaarBalance, acctMeta.currency)}`
                        : `Udhaar Clear (${acctMeta.currency} 0)`}
                    </div>

                    {hasDebt && (
                      <ActionButton
                        variant="approve"
                        size="xs"
                        onClick={() => {
                          const res = payPartnerUdhaar({
                            serviceId: acct.serviceId,
                            partnerId: acct.partnerId,
                            partnerName: acct.partnerName,
                            amount: acct.udhaarBalance,
                            paymentMethod: 'Admin Verified Payment',
                          });
                          onNotify(
                            res.unblocked
                              ? `Approved & cleared Udhaar for ${acct.partnerName}. Account UNBLOCKED!`
                              : `Cleared ${acct.partnerName} Udhaar.`
                          );
                        }}
                      >
                        Approve Full Pay
                      </ActionButton>
                    )}

                    <ActionButton
                      variant="save"
                      size="xs"
                      flashSuccess={false}
                      onClick={() => {
                        setEditUdhaarKey(isEditing ? null : acct.partnerKey);
                        setEditUdhaarVal(String(acct.udhaarBalance));
                      }}
                    >
                      {isEditing ? 'Close' : 'Edit Dues'}
                    </ActionButton>

                    {hasDebt && (
                      <ActionButton
                        variant="delete"
                        size="xs"
                        onClick={() => {
                          adminAdjustPartnerUdhaar({
                            partnerKey: acct.partnerKey,
                            newBalance: 0,
                            note: 'Admin waived / cleared Udhaar dues',
                          });
                          onNotify(`Waived Udhaar dues for ${acct.partnerName}.`);
                        }}
                      >
                        Delete Dues
                      </ActionButton>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-red-200">
                    <label className="flex items-center gap-2 font-bold text-black">
                      <span>Set Udhaar Amount:</span>
                      <input
                        type="number"
                        min={0}
                        value={editUdhaarVal}
                        onChange={(e) => setEditUdhaarVal(e.target.value)}
                        className="w-28 bg-white border border-slate-300 rounded-lg px-2 py-1 font-black text-black"
                      />
                    </label>
                    <ActionButton
                      variant="save"
                      size="xs"
                      onClick={() => {
                        const val = Math.max(0, Number(editUdhaarVal) || 0);
                        adminAdjustPartnerUdhaar({
                          partnerKey: acct.partnerKey,
                          newBalance: val,
                          note: `Admin set Udhaar balance to ${val}`,
                        });
                        setEditUdhaarKey(null);
                        onNotify(`Updated ${acct.partnerName} Udhaar to ${formatAmountForCountry(val, acctMeta.currency)}.`);
                      }}
                    >
                      Save Udhaar
                    </ActionButton>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Hold Days Release Queue (Home Service 3-Day Hold & Marketplace) */}
      {stats.heldOrders.length > 0 && (
        <section className="rounded-xl bg-white border-2 border-amber-400 shadow-sm p-4 space-y-3">
          <h4 className="text-sm font-black text-black">
            Hold Window Payouts ({stats.heldOrders.length}) — Release After Hold Days / Check Complaints
          </h4>
          <div className="space-y-2">
            {stats.heldOrders
              .slice(
                (Math.min(heldPage, Math.max(1, Math.ceil(stats.heldOrders.length / 20))) - 1) * 20,
                Math.min(heldPage, Math.max(1, Math.ceil(stats.heldOrders.length / 20))) * 20
              )
              .map((ord) => {
              const prog = getOrderPayoutProgress(ord);
              const ordMeta = resolveOrderMeta(ord);
              return (
                <div
                  key={ord.id}
                  className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-2 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-black text-black flex flex-wrap items-center gap-1.5">
                        <span>#{ord.id} · {SERVICE_SHORT_LABEL[ord.serviceId]} · {ord.partnerName}</span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-amber-300 text-[10px] font-black text-slate-800">
                          <CountryFlagBadge code={ordMeta.code} flag={ordMeta.flag} name={ordMeta.name} size={12} />
                          <span>{ordMeta.code} · {ordMeta.currency}</span>
                        </span>
                      </div>
                      <div className="text-slate-700 flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <span>Worker Share:</span>
                          <InlineEditableAmount
                            value={prog.workerShareTotal}
                            valueClassName="font-black text-emerald-700"
                            countryCode={ordMeta.code}
                            currencyCode={ordMeta.currency}
                            onSave={(nextShare) => {
                              const res = adminEditFinanceOrderAmount({
                                orderId: ord.id,
                                newWorkerShare: nextShare,
                                note: 'Edited held order Worker Share',
                              });
                              if (res.ok) {
                                onNotify(
                                  `Updated #${ord.id} Worker Share to ${formatAmountForCountry(nextShare, ordMeta.currency)}.`
                                );
                              }
                            }}
                          />
                        </span>
                        <span>
                          · Remaining:{' '}
                          <strong className="text-rose-700">
                            {formatAmountForCountry(prog.remainingAmount, ordMeta.currency)}
                          </strong>
                        </span>
                        <span>
                          · Hold Remaining: <strong>{ord.holdDaysRemaining ?? 0} Day(s)</strong>
                        </span>
                        {ord.hasComplaint && (
                          <span className="font-black text-red-600">
                            · COMPLAINT FLAGGED ({ord.complaintNote})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <ActionButton
                        variant="payout"
                        size="xs"
                        flashSuccess={false}
                        onClick={() => setPartialPayOrderId(ord.id)}
                      >
                        Edit &amp; Partial Pay
                      </ActionButton>
                      <ActionButton
                        variant="approve"
                        size="xs"
                        onClick={() => {
                          const res = releaseHoldOrderToWorkerWallet(ord.id);
                          if (!res.ok) {
                            onNotify(res.error || 'Could not release hold.');
                            return false;
                          }
                          onNotify(
                            `Released #${ord.id} to Worker Wallet (${formatAmountForCountry(res.netCredited || 0, ordMeta.currency)} net${
                              res.udhaarDeducted ? `, ${formatAmountForCountry(res.udhaarDeducted, ordMeta.currency)} Udhaar auto-cut` : ''
                            }).`
                          );
                        }}
                      >
                        Approve &amp; Release Hold
                      </ActionButton>
                      <ActionButton
                        variant={ord.hasComplaint ? 'save' : 'delete'}
                        size="xs"
                        onClick={() => {
                          toggleOrderComplaint(ord.id, !ord.hasComplaint);
                          onNotify(
                            ord.hasComplaint
                              ? `Cleared complaint flag on #${ord.id}.`
                              : `Flagged customer complaint on #${ord.id} — payout held.`
                          );
                        }}
                      >
                        {ord.hasComplaint ? 'Resolve Complaint' : 'Flag Complaint'}
                      </ActionButton>
                    </div>
                  </div>
                  <PayoutProgressAndHistoryBlock
                    originalAmount={prog.originalWorkerShare}
                    currentTotal={prog.workerShareTotal}
                    paidAmount={prog.paidAmount}
                    remainingAmount={prog.remainingAmount}
                    isFullyPaid={prog.isFullyPaid}
                    isPartiallyPaid={prog.isPartiallyPaid}
                    history={prog.history}
                    countryCode={ordMeta.code}
                    currencyCode={ordMeta.currency}
                    compact
                  />
                </div>
              );
            })}
          </div>
          <AdminPaginationBar
            page={Math.min(heldPage, Math.max(1, Math.ceil(stats.heldOrders.length / 20)))}
            totalItems={stats.heldOrders.length}
            pageSize={20}
            itemLabel="held payouts"
            onPageChange={setHeldPage}
          />
        </section>
      )}

      {/* Per-Order Split Table (Total | EATS Commission | Worker Earning in Distinct Colors) */}
      <section className="rounded-xl bg-white border border-slate-300 shadow-sm p-4 space-y-3">
        <h4 className="text-sm font-black text-black">
          All Orders Split Ledger ({filteredOrders.length}) — Distinct Color Split
        </h4>
        <div className="space-y-2">
          {filteredOrders
            .slice(
              (Math.min(ordersPage, Math.max(1, Math.ceil(filteredOrders.length / 20))) - 1) * 20,
              Math.min(ordersPage, Math.max(1, Math.ceil(filteredOrders.length / 20))) * 20
            )
            .map((ord) => {
            const cashMode = isCashPaymentMethod(ord.paymentMethod);
            const isEditingOrder = editOrderId === ord.id;
            const prog = getOrderPayoutProgress(ord);
            const payBadge = getOrderPaymentBadgeType(ord);
            const clearLabel = getOrderPaymentClearLabel(ord);
            const ordMeta = resolveOrderMeta(ord);
            const formattedCustomerPhone = ord.customerPhone
              ? formatPhoneWithCountryCode(ord.customerPhone, ordMeta.code)
              : '';
            return (
              <div
                key={ord.id}
                className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-black text-black">#{ord.id}</span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-[10px] font-black text-slate-800">
                      <CountryFlagBadge code={ordMeta.code} flag={ordMeta.flag} name={ordMeta.name} size={13} />
                      <span>{ordMeta.code} ({ordMeta.dialCode}) · {ordMeta.currency}</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 font-bold text-black text-[10px]">
                      {getOrderServiceDisplayLabel(ord)}
                    </span>
                    <span className="font-bold text-slate-800">
                      {ord.customerName}
                      {formattedCustomerPhone && formattedCustomerPhone !== '—' ? ` (${formattedCustomerPhone})` : ''} → {ord.partnerName}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-black uppercase ${resolvePaymentBadgeClass(
                        payBadge,
                        false
                      )}`}
                    >
                      {payBadge}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${resolvePaymentClearClass(
                        clearLabel,
                        false
                      )}`}
                    >
                      {clearLabel === 'Clear' ? 'Payment Clear ✓' : clearLabel}
                    </span>
                    <span className={cashMode ? 'text-red-600 font-semibold' : 'text-blue-700 font-semibold'}>
                      ({ord.paymentMethod})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase border ${
                        prog.isFullyPaid
                          ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                          : prog.isPartiallyPaid
                            ? 'bg-amber-100 border-amber-300 text-amber-900'
                            : 'bg-slate-100 border-slate-300 text-slate-700'
                      }`}
                    >
                      {prog.isFullyPaid ? 'Fully Paid ✓' : ord.payoutStatus}
                    </span>
                    {clearLabel !== 'Clear' && clearLabel !== 'Refunded' && (
                      <ActionButton
                        variant="approve"
                        size="xs"
                        onClick={() => {
                          const res = adminSetOrderPaymentClearStatus(
                            ord.id,
                            'Clear',
                            'Cleared from Commission Ledger'
                          );
                          if (res.ok) {
                            onNotify(`Marked #${ord.id} Payment Clear ✓`);
                          }
                        }}
                      >
                        Mark Clear ✓
                      </ActionButton>
                    )}
                    <ActionButton
                      variant="payout"
                      size="xs"
                      flashSuccess={false}
                      onClick={() => setPartialPayOrderId(ord.id)}
                    >
                      {prog.remainingAmount > 0 ? 'Edit & Partial Pay' : 'Pay / History'}
                    </ActionButton>
                    <ActionButton
                      variant="save"
                      size="xs"
                      flashSuccess={false}
                      onClick={() => {
                        if (isEditingOrder) {
                          setEditOrderId(null);
                        } else {
                          setEditOrderId(ord.id);
                          setEditOrderCommPct(String(ord.commissionPct));
                          setEditOrderCommAmt(String(ord.eatsCommissionAmount));
                        }
                      }}
                    >
                      {isEditingOrder ? 'Close' : 'Admin Adjust'}
                    </ActionButton>
                  </div>
                </div>

                <LiveOrderTrackingBar
                  serviceId={ord.rawServiceId || ord.serviceId}
                  stageIndex={ord.flowStageIndex}
                  bookingStatus={ord.bookingStatus}
                  collectedPaymentType={payBadge}
                  paymentClearStatus={clearLabel}
                  compact
                  showPaymentSummary={false}
                />

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <div className="rounded-lg bg-blue-50 border border-blue-200 p-2">
                    <span className="text-[10px] font-bold text-blue-800 block">Payment Method</span>
                    <strong className="text-sm font-black text-blue-950">
                      {getAdminOrderPaymentMethod(ord)}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-300 p-2">
                    <span className="text-[10px] font-bold text-slate-500 block">Order Amount</span>
                    <InlineEditableAmount
                      value={ord.amount}
                      valueClassName="text-sm font-black text-black"
                      countryCode={ordMeta.code}
                      currencyCode={ordMeta.currency}
                      onSave={(nextAmt) => {
                        const res = adminEditFinanceOrderAmount({
                          orderId: ord.id,
                          newTotalAmount: nextAmt,
                          note: 'Edited Order Total in Commission Ledger',
                        });
                        if (res.ok) {
                          onNotify(
                            `Updated #${ord.id} Order Amount to ${formatAmountForCountry(nextAmt, ordMeta.currency)}.`
                          );
                        }
                      }}
                    />
                  </div>
                  <div className="rounded-lg bg-orange-50 border border-orange-300 p-2">
                    <span className="text-[10px] font-bold text-orange-800 block">
                      Company Share ({ord.commissionPct}%)
                    </span>
                    <strong className="text-sm font-black text-orange-700 tabular-nums">
                      {formatAmountForCountry(ord.eatsCommissionAmount, ordMeta.currency)}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-emerald-50 border border-emerald-300 p-2">
                    <span className="text-[10px] font-bold text-emerald-800 block">
                      Partner Share ({Math.max(0, Number((100 - ord.commissionPct).toFixed(2)))}%)
                    </span>
                    <InlineEditableAmount
                      value={prog.workerShareTotal}
                      valueClassName="text-sm font-black text-emerald-700"
                      countryCode={ordMeta.code}
                      currencyCode={ordMeta.currency}
                      onSave={(nextShare) => {
                        const res = adminEditFinanceOrderAmount({
                          orderId: ord.id,
                          newWorkerShare: nextShare,
                          note: 'Edited Partner Share in Commission Ledger',
                        });
                        if (res.ok) {
                          onNotify(
                            `Updated #${ord.id} Partner Share to ${formatAmountForCountry(nextShare, ordMeta.currency)}.`
                          );
                        }
                      }}
                    />
                  </div>
                  <div className="rounded-lg bg-rose-50 border border-rose-300 p-2">
                    <span className="text-[10px] font-bold text-rose-800 block">
                      Balance to Pay
                    </span>
                    <strong
                      className={`text-sm font-black tabular-nums ${
                        getOrderBalanceToPay(ord) > 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatAmountForCountry(getOrderBalanceToPay(ord), ordMeta.currency)}
                    </strong>
                    {prog.paidAmount > 0 && (
                      <span className="block text-[10px] font-bold text-emerald-700">
                        Paid: {formatAmountForCountry(prog.paidAmount, ordMeta.currency)}
                      </span>
                    )}
                  </div>
                  <div
                    className={`rounded-lg border p-2 ${
                      (ord.udhaarAddedAmount ?? 0) > 0
                        ? 'bg-red-50 border-red-400'
                        : (ord.udhaarDeductedAmount ?? 0) > 0
                          ? 'bg-blue-50 border-blue-300'
                          : 'bg-white border-slate-200'
                    }`}
                  >
                    <span className="text-[10px] font-bold text-slate-600 block">
                      Udhaar / Auto-Cut
                    </span>
                    <strong
                      className={`text-xs font-black tabular-nums ${
                        (ord.udhaarAddedAmount ?? 0) > 0
                          ? 'text-red-600'
                          : (ord.udhaarDeductedAmount ?? 0) > 0
                            ? 'text-blue-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {(ord.udhaarAddedAmount ?? 0) > 0
                        ? `+${formatAmountForCountry(ord.udhaarAddedAmount || 0, ordMeta.currency)} Udhaar`
                        : (ord.udhaarDeductedAmount ?? 0) > 0
                          ? `-${formatAmountForCountry(ord.udhaarDeductedAmount || 0, ordMeta.currency)} Udhaar Cut`
                          : 'No Dues'}
                    </strong>
                  </div>
                </div>

                <PayoutProgressAndHistoryBlock
                  originalAmount={prog.originalWorkerShare}
                  currentTotal={prog.workerShareTotal}
                  paidAmount={prog.paidAmount}
                  remainingAmount={prog.remainingAmount}
                  isFullyPaid={prog.isFullyPaid}
                  isPartiallyPaid={prog.isPartiallyPaid}
                  history={prog.history}
                  countryCode={ordMeta.code}
                  currencyCode={ordMeta.currency}
                  compact
                />

                {isEditingOrder && (
                  <div className="rounded-lg bg-white border-2 border-blue-400 p-2.5 flex flex-wrap items-center gap-2.5">
                    <label className="flex items-center gap-1.5 font-bold text-black">
                      <span>Commission %:</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={editOrderCommPct}
                        onChange={(e) => {
                          const pctVal = e.target.value;
                          setEditOrderCommPct(pctVal);
                          const pctNum = Math.max(0, Math.min(100, Number(pctVal) || 0));
                          setEditOrderCommAmt(
                            String(Math.round(((ord.amount * pctNum) / 100) * 100) / 100)
                          );
                        }}
                        className="w-20 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 font-black text-black"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 font-bold text-black">
                      <span>OR EATS Amt:</span>
                      <input
                        type="number"
                        min={0}
                        max={ord.amount}
                        step="any"
                        value={editOrderCommAmt}
                        onChange={(e) => {
                          const amtVal = e.target.value;
                          setEditOrderCommAmt(amtVal);
                          const amtNum = Math.max(0, Math.min(ord.amount, Number(amtVal) || 0));
                          const calcPct =
                            ord.amount > 0 ? Math.round((amtNum / ord.amount) * 10000) / 100 : 0;
                          setEditOrderCommPct(String(calcPct));
                        }}
                        className="w-24 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 font-black text-black"
                      />
                    </label>
                    <span className="font-bold text-emerald-700">
                      Partner Share:{' '}
                      {formatAmountForCountry(
                        Math.max(0, ord.amount - (Number(editOrderCommAmt) || 0)),
                        ordMeta.currency
                      )}
                    </span>
                    <div className="ml-auto flex items-center gap-1.5">
                      <ActionButton
                        variant="save"
                        size="xs"
                        onClick={() => {
                          const res = adminAdjustOrderCommission({
                            orderId: ord.id,
                            newEatsCommissionAmount: Number(editOrderCommAmt) || 0,
                          });
                          if (!res.ok) {
                            onNotify(res.error || 'Failed to update order commission.');
                            return false;
                          }
                          setEditOrderId(null);
                          onNotify(
                            `Admin adjusted #${ord.id}: EATS ${formatAmountForCountry(res.eatsCommissionAmount || 0, ordMeta.currency)} | Partner ${formatAmountForCountry(res.partnerEarningAmount || 0, ordMeta.currency)}`
                          );
                        }}
                      >
                        Save Adjustment
                      </ActionButton>
                      <ActionButton
                        variant="approve"
                        size="xs"
                        onClick={() => {
                          const res = adminAdjustOrderCommission({
                            orderId: ord.id,
                            newCommissionPct: 0,
                            note: `Admin waived commission to 0% for #${ord.id}`,
                          });
                          if (res.ok) {
                            setEditOrderId(null);
                            onNotify(
                              `Waived commission for #${ord.id} — 100% credited to ${ord.partnerName}.`
                            );
                          }
                        }}
                      >
                        0% Commission (Approve)
                      </ActionButton>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <PayoutPartialPayModal
        target={activeModalTarget}
        onClose={() => setPartialPayOrderId(null)}
      />
    </div>
  );
}
