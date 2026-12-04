import React, { useMemo, useState } from 'react';
import {
  COMMISSION_PAYMENT_FILTER_OPTIONS,
  type CompanyCommissionOrderRow,
  type CompanyCommissionPaymentFilter,
  type CompanyCommissionSummary,
} from '../utils/companyCommissionLedger';

interface PartnerCompanyCommissionBoxProps {
  summary: CompanyCommissionSummary;
  formatMoney: (amount: number) => string;
  theme?: 'light' | 'dark';
}

export const PartnerCompanyCommissionBox: React.FC<PartnerCompanyCommissionBoxProps> = ({
  summary,
  formatMoney,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';

  return (
    <section
      aria-label="Company Ko Dena Hai"
      className={`rounded-2xl border overflow-hidden shadow-xs ${
        isDark
          ? 'bg-slate-900 border-slate-800 text-slate-100'
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      {/* TOP BOX: Company Ko Dena Hai */}
      <div
        className={`p-4 flex flex-wrap items-center justify-between gap-3 border-b ${
          summary.totalPending > 0
            ? isDark
              ? 'bg-amber-500/15 border-amber-500/30'
              : 'bg-amber-50 border-amber-200'
            : isDark
              ? 'bg-emerald-500/15 border-emerald-500/30'
              : 'bg-emerald-50 border-emerald-200'
        }`}
      >
        <div className="space-y-0.5">
          <div className="text-base sm:text-lg font-extrabold tracking-tight tabular-nums">
            Settlement Summary:{' '}
            <span
              className={
                summary.totalPending > 0
                  ? isDark
                    ? 'text-amber-300'
                    : 'text-amber-900'
                  : isDark
                    ? 'text-emerald-300'
                    : 'text-emerald-800'
              }
            >
              {formatMoney(summary.totalPending)}
            </span>
          </div>
          <p
            className={`text-xs font-medium ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            Total order settlements from all orders (Cash, Bank Transfer, Online Payment, Mobile Pay / Apple Pay / Google Pay)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
          <span
            className={`px-2.5 py-1 rounded-lg border ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-slate-200'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            Orders: {summary.rows.length}
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg border ${
              isDark
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            Pending: {summary.unpaidCount}
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg border ${
              isDark
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            Settled: {summary.paidCount} ({formatMoney(summary.totalPaid)})
          </span>
        </div>
      </div>

      {/* BELOW BOX: Full Order-wise List */}
      {summary.rows.length > 0 ? (
        <div className="overflow-x-auto max-h-[320px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[780px]">
            <thead
              className={`sticky top-0 z-10 border-b font-bold ${
                isDark
                  ? 'bg-slate-800/95 border-slate-700 text-slate-300'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <tr>
                <th className="px-3 py-2.5 whitespace-nowrap">Order ID</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Service Name</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Payment Method</th>
                <th className="px-3 py-2.5 whitespace-nowrap text-right">Order Amount</th>
                <th className="px-3 py-2.5 whitespace-nowrap text-right">Settlement Due</th>
                <th className="px-3 py-2.5 whitespace-nowrap text-center">Status</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Date</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Country</th>
                <th className="px-3 py-2.5 whitespace-nowrap">City</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y ${
                isDark ? 'divide-slate-800' : 'divide-slate-100'
              }`}
            >
              {summary.rows.map((row) => (
                <tr
                  key={row.orderId}
                  className={
                    isDark ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50/80'
                  }
                >
                  <td className="px-3 py-2 font-mono font-bold whitespace-nowrap">
                    #{row.orderId}
                  </td>
                  <td className="px-3 py-2 font-semibold whitespace-nowrap">
                    {row.serviceName}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className="font-semibold">{row.paymentMethodLabel}</span>
                  </td>
                  <td className="px-3 py-2 text-right font-bold tabular-nums whitespace-nowrap">
                    {formatMoney(row.orderAmount)}
                  </td>
                  <td className="px-3 py-2 text-right font-extrabold tabular-nums whitespace-nowrap">
                    {formatMoney(row.companyCommission)}
                  </td>
                  <td className="px-3 py-2 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${
                        row.isPaid
                          ? isDark
                            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : isDark
                            ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-[11px] opacity-85">
                    {row.date}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{row.country}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{row.city}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className={`px-4 py-5 text-center text-xs font-medium ${
            isDark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          No settlement records yet.
        </div>
      )}
    </section>
  );
};

interface AdminPartnerCompanyCommissionSectionProps {
  partnerName: string;
  shopName: string;
  countryName: string;
  cityName: string;
  summary: CompanyCommissionSummary;
  formatMoney: (amount: number) => string;
  onMarkAsPaid: (row: CompanyCommissionOrderRow) => void;
}

export const AdminPartnerCompanyCommissionSection: React.FC<
  AdminPartnerCompanyCommissionSectionProps
> = ({
  partnerName,
  shopName,
  countryName,
  cityName,
  summary,
  formatMoney,
  onMarkAsPaid,
}) => {
  const [paymentFilter, setPaymentFilter] = useState<CompanyCommissionPaymentFilter>('All');

  const countsByFilter = useMemo(() => {
    const counts: Record<CompanyCommissionPaymentFilter, number> = {
      All: summary.rows.length,
      Cash: 0,
      Bank: 0,
      Online: 0,
      'Mobile Pay': 0,
    };
    for (const r of summary.rows) {
      counts[r.paymentCategory] += 1;
    }
    return counts;
  }, [summary.rows]);

  const filteredRows = useMemo(() => {
    if (paymentFilter === 'All') return summary.rows;
    return summary.rows.filter((r) => r.paymentCategory === paymentFilter);
  }, [summary.rows, paymentFilter]);

  return (
    <section
      aria-label="Company Commission Settlement Ledger"
      className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4"
    >
      {/* Header + Partner / Shop / Country / City */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="space-y-1">
          <h3 className="text-base font-extrabold text-slate-950">
            Company Commission Ledger (Company Ko Lena Hai)
          </h3>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
            <span>
              <strong className="text-slate-950">Partner Name:</strong> {partnerName || '—'}
            </span>
            <span>
              <strong className="text-slate-950">Shop Name:</strong> {shopName || partnerName || '—'}
            </span>
            <span>
              <strong className="text-slate-950">Country:</strong> {countryName || '—'}
            </span>
            <span>
              <strong className="text-slate-950">City:</strong> {cityName || '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Totals: Total Company Ko Lena Hai, Total Paid, Total Pending */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-[11px] font-bold text-slate-600 uppercase">
            Total Company Ko Lena Hai
          </div>
          <div className="text-xl font-extrabold text-slate-950 tabular-nums mt-1">
            {formatMoney(summary.totalCompanyKoLenaHai)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {summary.rows.length} orders total
          </div>
        </div>

        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[11px] font-bold text-emerald-800 uppercase">
            Total Paid
          </div>
          <div className="text-xl font-extrabold text-emerald-950 tabular-nums mt-1">
            {formatMoney(summary.totalPaid)}
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5 tabular-nums">
            {summary.paidCount} orders paid
          </div>
        </div>

        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-[11px] font-bold text-amber-900 uppercase">
            Total Pending
          </div>
          <div className="text-xl font-extrabold text-amber-950 tabular-nums mt-1">
            {formatMoney(summary.totalPending)}
          </div>
          <div className="text-[11px] text-amber-800 mt-0.5 tabular-nums">
            {summary.unpaidCount} orders unpaid
          </div>
        </div>
      </div>

      {/* Payment Method Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-700 mr-1">Payment Method:</span>
          {COMMISSION_PAYMENT_FILTER_OPTIONS.map((opt) => {
            const active = paymentFilter === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setPaymentFilter(opt)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                {opt} ({countsByFilter[opt]})
              </button>
            );
          })}
        </div>
      </div>

      {/* Order-wise Full List */}
      {filteredRows.length > 0 ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[920px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2.5 whitespace-nowrap">Order ID</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Service Name</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Payment Method</th>
                <th className="px-3 py-2.5 whitespace-nowrap text-right">Order Amount</th>
                <th className="px-3 py-2.5 whitespace-nowrap text-right">Company Commission</th>
                <th className="px-3 py-2.5 whitespace-nowrap text-center">Status</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Date</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Country</th>
                <th className="px-3 py-2.5 whitespace-nowrap">City</th>
                <th className="px-3 py-2.5 whitespace-nowrap text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row) => (
                <tr key={row.orderId} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2 font-mono font-bold text-slate-950 whitespace-nowrap">
                    #{row.orderId}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-800 whitespace-nowrap">
                    {row.serviceName}
                  </td>
                  <td className="px-3 py-2 text-slate-800 whitespace-nowrap font-semibold">
                    {row.paymentMethodLabel}
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-slate-950 tabular-nums whitespace-nowrap">
                    {formatMoney(row.orderAmount)}
                  </td>
                  <td className="px-3 py-2 text-right font-extrabold text-slate-950 tabular-nums whitespace-nowrap">
                    {formatMoney(row.companyCommission)}
                  </td>
                  <td className="px-3 py-2 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${
                        row.isPaid
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-700 whitespace-nowrap text-[11px]">
                    {row.date}
                  </td>
                  <td className="px-3 py-2 text-slate-800 whitespace-nowrap">{row.country}</td>
                  <td className="px-3 py-2 text-slate-800 whitespace-nowrap">{row.city}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {row.isPaid ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <span className="material-symbols-outlined text-[14px]">check_circle</span>
                        Paid
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onMarkAsPaid(row)}
                        className="min-h-[30px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer transition-colors"
                      >
                        Mark as Paid
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-500 text-center">
          No matching orders found for this payment filter.
        </div>
      )}
    </section>
  );
};
