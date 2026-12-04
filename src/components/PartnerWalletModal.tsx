import { useEffect, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import {
  GLOBAL_ACCEPTED_CURRENCIES,
  isGlobalBankAccount,
  isGlobalMobileAccount,
  useBalanceVisibilityControl,
  useCompanyBankAccounts,
} from '../utils/adminPanelStore';
import { hydrateServiceOrdersFromServer } from '../utils/realtimeOrderSync';
import {
  ALL_SERVICE_IDS,
  AppServiceId,
  getCountryPaymentLabels,
  getPartnerWalletSummary,
  isCashPaymentMethod,
  submitPartnerWithdrawal,
  useServiceFinance,
} from '../utils/serviceFinanceStore';
import { CompanyWhatsAppBadge } from './CompanyWhatsAppBadge';
import { getAuthSession } from '../utils/authStorage';

interface PartnerWalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultServiceId?: AppServiceId;
  partnerName?: string;
  onNotify?: (msg: string) => void;
}

export function PartnerWalletModal({
  isOpen,
  onClose,
  defaultServiceId = 'drive',
  partnerName = 'Verified Partner',
  onNotify,
}: PartnerWalletModalProps) {
  const { selectedCountry, formatPrice } = useGlobalCurrency();
  const finance = useServiceFinance();
  const countryPay = getCountryPaymentLabels(selectedCountry.code);
  const companyAccounts = useCompanyBankAccounts(selectedCountry.code);
  const balanceVisibility = useBalanceVisibilityControl();

  const authSession = getAuthSession();
  const isLockedPartner =
    authSession.activeRole === 'partner' &&
    Object.keys(authSession.partnersByService).length > 0;
  const lockedPartnerSvcRaw = isLockedPartner
    ? Object.values(authSession.partnersByService)[0]?.serviceId || defaultServiceId
    : defaultServiceId;
  const lockedWalletServiceId: AppServiceId =
    lockedPartnerSvcRaw === 'taxi' ? 'drive' : (lockedPartnerSvcRaw as AppServiceId);

  const [activeService, setActiveService] = useState<AppServiceId>(
    isLockedPartner ? lockedWalletServiceId : defaultServiceId
  );
  const [withdrawAmount, setWithdrawAmount] = useState('100');
  const [destType, setDestType] = useState<'Bank' | 'Mobile Pay'>('Bank');
  const [providerName, setProviderName] = useState<string>(countryPay.primaryBank);
  const [accountDetail, setAccountDetail] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveService(isLockedPartner ? lockedWalletServiceId : defaultServiceId);
  }, [defaultServiceId, isLockedPartner, lockedWalletServiceId]);

  useEffect(() => {
    if (!isOpen) return;
    void hydrateServiceOrdersFromServer({ notifyNew: true });
  }, [isOpen]);

  useEffect(() => {
    setProviderName(
      destType === 'Bank' ? countryPay.primaryBank : countryPay.primaryMobile
    );
  }, [destType, countryPay.primaryBank, countryPay.primaryMobile]);

  if (!isOpen) return null;

  const rule = finance.rules[activeService];
  const summary = getPartnerWalletSummary(finance, activeService, { partnerName });
  const orders = finance.orders.filter(
    (o) => o.serviceId === activeService || o.rawServiceId === activeService
  );
  const withdrawals = finance.withdrawals.filter(
    (w) =>
      w.serviceId === activeService &&
      (!w.countryCode || w.countryCode.toUpperCase() === selectedCountry.code.toUpperCase())
  );

  const handleWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setStatusMsg('Enter a valid amount to withdraw.');
      return;
    }
    if (!accountDetail.trim()) {
      setStatusMsg(`Enter your ${providerName} account / mobile number.`);
      return;
    }
    const req = submitPartnerWithdrawal({
      serviceId: activeService,
      rawServiceId: activeService,
      partnerId: `partner-${activeService}`,
      partnerName,
      countryCode: selectedCountry.code,
      amount: amt,
      destinationType: destType,
      providerName,
      accountDetail: accountDetail.trim(),
    });
    setWithdrawAmount('');
    setStatusMsg(
      `Withdrawal #${req.id} (${formatPrice(req.amount)}) requested to ${req.providerName}.`
    );
    onNotify?.(`Withdrawal #${req.id} submitted to ${req.providerName}.`);
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Partner Wallet & Earnings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-black border-2 border-slate-300 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden my-auto">
        <div className="px-4 py-3 bg-gradient-to-r from-orange-500 to-amber-500 text-white flex items-center justify-between gap-2 shrink-0">
          <div>
            <h3 className="text-base font-extrabold">
              Partner Wallet &amp; Earnings — {partnerName}
            </h3>
            <p className="text-xs font-semibold text-orange-50">
              {countryPay.flag} {countryPay.countryName} ({countryPay.currencyCode}) · Banks:{' '}
              {countryPay.bankNames.join(', ')} · Mobile: {countryPay.mobileNames.join(', ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white text-black font-black flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Service Header (Locked to logged-in Partner service) */}
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5 shrink-0">
          {isLockedPartner ? (
            <span className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px]">lock</span>
              <span>
                {rule.partnerRoleLabel} ({activeService.toUpperCase()})
              </span>
            </span>
          ) : (
            ALL_SERVICE_IDS.map((id) => {
              const r = finance.rules[id];
              const active = activeService === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveService(id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                    active
                      ? 'bg-blue-600 border-blue-700 text-white'
                      : 'bg-white border-slate-300 text-black hover:bg-slate-100'
                  }`}
                >
                  {r.partnerRoleLabel} ({id.toUpperCase()})
                </button>
              );
            })
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Official Company WhatsApp Support (Shown to Partners) */}
          <CompanyWhatsAppBadge variant="compact" audience="Partner" />

          {/* Payout Schedule Summary */}
          <div className="rounded-xl bg-blue-50 border border-blue-300 p-3 text-xs space-y-1">
            <div className="font-extrabold text-black text-sm">
              {rule.serviceTitle} · {rule.partnerRoleLabel} Wallet
            </div>
            <div className="font-bold text-blue-800">
              Payout Schedule: {rule.payoutScheduleLabel}
            </div>
          </div>

          {/* Unified Combined Balance (Cash + Card + Bank Transfer / Raast + JazzCash + Easypaisa + Online Payment) */}
          {balanceVisibility.showPartnerBalance && (
            <div className="rounded-xl border p-4 bg-emerald-50 border-emerald-400">
              <div className="text-lg sm:text-xl font-black text-emerald-800 tabular-nums">
                Your Balance: {formatPrice(summary.combinedAllMethodsBalance)}
              </div>
            </div>
          )}

          {/* Withdraw to Country Bank / Mobile Account */}
          <form
            onSubmit={handleWithdraw}
            className="rounded-xl bg-white border-2 border-emerald-400 p-3.5 space-y-2.5 text-xs"
          >
            <div className="font-extrabold text-black text-sm">
              Withdraw to {countryPay.flag} {countryPay.countryName} Bank or Mobile Account
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={destType}
                onChange={(e) => setDestType(e.target.value as 'Bank' | 'Mobile Pay')}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
              >
                <option value="Bank">Bank Account</option>
                <option value="Mobile Pay">Mobile Payment</option>
              </select>
              <select
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-black"
              >
                {(destType === 'Bank' ? countryPay.banks : countryPay.mobileAccounts).map(
                  (opt) => (
                    <option key={opt.name} value={opt.name}>
                      {opt.name}
                    </option>
                  )
                )}
              </select>
              <input
                type="text"
                value={accountDetail}
                onChange={(e) => setAccountDetail(e.target.value)}
                placeholder={
                  destType === 'Bank'
                    ? countryPay.banks[0]?.placeholder
                    : countryPay.mobileAccounts[0]?.placeholder
                }
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-black"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="Amount"
                  className="w-24 bg-white border border-slate-300 rounded-lg px-2 py-2 font-black text-black"
                />
                <button
                  type="submit"
                  className="flex-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                >
                  Withdraw
                </button>
              </div>
            </div>
            {statusMsg && (
              <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold">
                {statusMsg}
              </div>
            )}
          </form>

          {/* Order Ledger Breakdown */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wide text-black">
              Your {rule.serviceTitle} Orders ({orders.length})
            </div>
            {orders.map((ord) => {
              const cashOrder = isCashPaymentMethod(ord.paymentMethod);
              const netEarned = ord.netPartnerCreditedAmount ?? ord.partnerEarningAmount;
              return (
              <div
                key={ord.id}
                className="rounded-xl bg-slate-50 border border-slate-300 p-3 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-black">
                    #{ord.id} · {ord.summary}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      cashOrder ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-900'
                    }`}
                  >
                    {ord.flowStageLabel} · {ord.payoutStatus}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200">
                  <div>
                    <span className="text-emerald-700 font-bold block">
                      Amount Received
                    </span>
                    <strong className="text-emerald-700 text-sm">
                      {formatPrice(netEarned)}
                    </strong>
                  </div>
                  <span className="text-[11px] font-extrabold text-emerald-700">
                    You Received {formatPrice(netEarned)} for this Order
                  </span>
                </div>
              </div>
              );
            })}
          </div>

          {withdrawals.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold text-black">Withdrawal History</div>
              {withdrawals.map((w) => (
                <div
                  key={w.id}
                  className="rounded-lg bg-white border border-slate-200 px-3 py-2 flex items-center justify-between text-xs"
                >
                  <span>
                    #{w.id} → {w.providerName} ({w.accountDetail})
                  </span>
                  <span className="font-black">
                    {formatPrice(w.amount)} ·{' '}
                    <span className={w.status === 'Paid to Bank' ? 'text-emerald-700' : 'text-amber-700'}>
                      {w.status}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Active Country & Global Company Accounts — Bottom (Last) of Partner Wallet */}
          <div className="rounded-xl bg-blue-50 border border-blue-300 p-3 text-xs space-y-1.5">
            <div className="font-extrabold text-blue-900 text-xs uppercase tracking-wide">
              Company Account ({countryPay.flag} {countryPay.countryName})
            </div>
            {companyAccounts.length > 0 ? (
              <div className="pt-1 border-t border-blue-200 space-y-1.5">
                {companyAccounts.map((acc) => {
                  const isGlbMobile = isGlobalMobileAccount(acc);
                  const isGlb = isGlobalBankAccount(acc);
                  return (
                    <div
                      key={acc.id}
                      className={`text-[11px] font-bold rounded-lg px-2 py-1 ${
                        isGlbMobile
                          ? 'bg-teal-100/80 border border-teal-300 text-teal-950'
                          : isGlb
                            ? 'bg-indigo-100/80 border border-indigo-300 text-indigo-950'
                            : 'text-slate-800'
                      }`}
                    >
                      {isGlbMobile ? (
                        <>
                          <span className="font-black text-teal-900">
                            📱 GLOBAL MOBILE PAYMENT - All 195 Countries:
                          </span>{' '}
                          Bank / Mobile Name: {acc.mobileName || acc.mobilePayProvider || acc.bankName} · Account Title: {acc.accountTitle} · Number:{' '}
                          <span className="font-mono text-slate-950">
                            {acc.contactNumber || acc.accountNumber}
                          </span>{' '}
                          · Account Number / IBAN:{' '}
                          <span className="font-mono text-teal-900">
                            {acc.paymentNumber || acc.mobilePayNumber || acc.iban}
                          </span>{' '}
                          (MULTI CURRENCY: {(acc.acceptedCurrencies || GLOBAL_ACCEPTED_CURRENCIES).join(', ')})
                        </>
                      ) : isGlb ? (
                        <>
                          <span className="font-black text-indigo-900">
                            🌍 GLOBAL ACCOUNT - All 195 Countries:
                          </span>{' '}
                          Bank Name: {acc.bankName} · Account Title: {acc.accountTitle} · Account Number / IBAN:{' '}
                          <span className="font-mono text-slate-950">{acc.iban || acc.accountNumber}</span>{' '}
                          (MULTI CURRENCY: {(acc.acceptedCurrencies || GLOBAL_ACCEPTED_CURRENCIES).join(', ')})
                        </>
                      ) : (
                        <>
                          {acc.countryFlag} {acc.countryName} · Bank Name: {acc.bankName} · Account Title:{' '}
                          {acc.accountTitle} · Account Number / IBAN:{' '}
                          <span className="font-mono text-slate-950">{acc.iban || acc.accountNumber}</span>{' '}
                          ({acc.currencyCode})
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="pt-1 border-t border-blue-200 text-[11px] font-bold text-amber-800">
                {countryPay.flag} {countryPay.countryName}: No Company Bank Accounts are currently visible (turned OFF in Admin).
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
