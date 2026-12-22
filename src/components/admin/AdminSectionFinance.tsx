import { useEffect, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import {
  AdminStaffAccount,
  CompanyPaymentAccountConfig,
  EIGHT_SERVICES_CATALOG,
  getActiveCompanyBankAccountsForCountry,
  getEffectiveAdminCountryFilter,
  getServiceControlModes,
  isGlobalBankAccount,
  matchesAdminCountryFilter,
  recordToLegacyCompanyPaymentConfig,
  setAllServicesControlMode,
  setServiceControlMode,
  SuperAdminPanelState,
  updateSuperAdminState,
  upsertCompanyBankAccount,
} from '../../utils/adminPanelStore';
import {
  ALL_SERVICE_IDS,
  AppServiceId,
  PaymentMethodOption,
  PayoutRuleType,
  ServiceRuleConfig,
  UDHAAR_BLOCK_THRESHOLD,
  adminEditFinanceOrderAmount,
  adminEditWithdrawalAmount,
  adminSetOrderPaymentClearStatus,
  advanceFinanceOrderFlow,
  calculateCommissionSplit,
  cancelFinanceOrder,
  getAdminOrderPaymentMethod,
  getCommissionSettingForService,
  getCountryPaymentLabels,
  getCustomerBookingStatusInfo,
  getOrderBalanceToPay,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  getOrderPayoutProgress,
  getServiceFinancialTotals,
  getServiceRule,
  getWithdrawalProgress,
  isCashPaymentMethod,
  payPartnerUdhaar,
  payServiceOrderPartialOrFull,
  payWithdrawalPartialOrFull,
  releaseHoldOrderToWorkerWallet,
  runServicePayoutAction,
  sanitizeVatPct,
  setAllServicesVatPct,
  toggleOrderComplaint,
  updateCommissionSettingForService,
  updateServiceRuleConfig,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import type { PartnerWithdrawalRequest } from '../../utils/serviceFinanceTypes';
import {
  resolveTaxiRatesForCountry,
  updateTaxiVatPct,
  useTaxiFleetRates,
} from '../../utils/taxiAdminStore';
import {
  type DeliveryRiderProfile,
  updateDeliveryAdminSettings,
  useDeliveryBoyStore,
} from '../../utils/deliveryBoyStore';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { CompanyPaymentBanner } from '../CompanyPaymentBanner';
import {
  LiveOrderTrackingBar,
  resolvePaymentBadgeClass,
  resolvePaymentClearClass,
} from '../LiveOrderTrackingBar';
import { ActionButton } from '../ui/ActionButton';
import { AdminPaginationBar } from './AdminPaginationBar';
import { AdminPaymentProofsPanel } from './AdminPaymentProofsPanel';
import {
  InlineEditableAmount,
  PartialPayModalTarget,
  PayoutPartialPayModal,
  PayoutProgressAndHistoryBlock,
} from './AdminPayoutPartialControls';
import { getPartnerAccounts, type PartnerAccount } from '../../utils/authStorage';
import { resolvePartnerIdAccountInfo } from '../../utils/partnerIdAccount';
import { matchesAdminDateFilter, useAdminDateFilter } from '../../utils/adminDateFilter';

function describePartnerPayoutDestination(
  partnerAccounts: PartnerAccount[],
  partnerId: string | undefined,
  partnerName: string | undefined,
  serviceId: AppServiceId,
  fallbackSchedule?: string
): { methodLabel: string; accountDetail: string } {
  const cleanName = (partnerName || '').trim().toLowerCase();
  const partner =
    (partnerId ? partnerAccounts.find((p) => p.id === partnerId) : undefined) ||
    partnerAccounts.find((p) => {
      if (p.serviceId !== serviceId) return false;
      const bizName =
        p.registrationProfile?.spaDetails?.spaName ||
        p.registrationProfile?.eatsDetails?.restaurantName ||
        p.registrationProfile?.martDetails?.storeName ||
        p.registrationProfile?.marketplaceDetails?.shopName ||
        p.registrationProfile?.businessName ||
        p.name;
      return (
        Boolean(cleanName) &&
        (p.name.trim().toLowerCase() === cleanName || bizName.trim().toLowerCase() === cleanName)
      );
    });

  const rp = partner?.registrationProfile;
  const savedAccounts = Array.isArray(rp?.savedPayoutAccounts) ? rp.savedPayoutAccounts : [];
  const defaultSaved = savedAccounts.find((a) => a.isDefault) || savedAccounts[0];
  const pref = rp?.defaultPayoutMethod;
  const bankName =
    rp?.bankDetails?.bankName?.trim() ||
    (defaultSaved?.type === 'Bank Account' ? defaultSaved.bankName?.trim() : '');
  const bankAcct = (
    rp?.bankDetails?.iban ||
    rp?.bankDetails?.accountNumber ||
    (defaultSaved?.type === 'Bank Account' ? defaultSaved.accountNumber : '') ||
    ''
  ).trim();
  const mobMethod =
    rp?.mobilePaymentMethod?.trim() ||
    (defaultSaved && defaultSaved.type !== 'Bank Account' ? defaultSaved.type : '');
  const mobNum =
    rp?.mobilePaymentNumber?.trim() ||
    (defaultSaved && defaultSaved.type !== 'Bank Account'
      ? (defaultSaved.mobileNumber || defaultSaved.accountNumber || '').trim()
      : '');
  const appleAcct = rp?.applePayAccount?.trim();

  if (pref === 'mobile' && (mobMethod || mobNum)) {
    return {
      methodLabel: `Mobile Pay (${mobMethod || 'Mobile Wallet'})`,
      accountDetail: mobNum || 'Mobile number saved',
    };
  }
  if (pref === 'apple_pay' && appleAcct) {
    return {
      methodLabel: 'Apple Pay',
      accountDetail: appleAcct,
    };
  }
  if (pref === 'wallet') {
    return {
      methodLabel: 'Partner Wallet',
      accountDetail: 'Credits Partner Wallet (Withdraw to Bank/Mobile anytime)',
    };
  }
  if (bankName || bankAcct) {
    return {
      methodLabel: `Bank Transfer (${bankName || 'Bank on file'})`,
      accountDetail: bankAcct || 'IBAN / Account on file',
    };
  }
  if (mobMethod || mobNum) {
    return {
      methodLabel: `Mobile Pay (${mobMethod || 'Mobile Wallet'})`,
      accountDetail: mobNum || 'Mobile number saved',
    };
  }
  if (appleAcct) {
    return {
      methodLabel: 'Apple Pay',
      accountDetail: appleAcct,
    };
  }
  return {
    methodLabel: 'Partner Wallet / Weekly Bank',
    accountDetail: fallbackSchedule || 'Settles per service payout schedule',
  };
}

function resolveAdminFinanceWithdrawalIdentity(
  wd: PartnerWithdrawalRequest,
  partnerAccounts: PartnerAccount[],
  riders: Record<string, DeliveryRiderProfile>
): { partnerId: string; idAccountNumber: string; name: string; mobile: string; email: string; idNumber: string } {
  const cleanName = (wd.partnerName || '').trim().toLowerCase();
  const matchedPartner =
    (wd.partnerId ? partnerAccounts.find((p) => p.id === wd.partnerId) : undefined) ||
    partnerAccounts.find(
      (p) => Boolean(cleanName) && p.name.trim().toLowerCase() === cleanName
    );
  const riderList = Object.values(riders);
  const matchedRider =
    (wd.partnerId ? riders[wd.partnerId] || riderList.find((r) => r.id === wd.partnerId) : undefined) ||
    riderList.find((r) => Boolean(cleanName) && r.name.trim().toLowerCase() === cleanName);

  const resolvedPartnerId = (wd.partnerId || matchedPartner?.id || matchedRider?.id || '').trim();
  const resolvedIdNumber = (
    wd.partnerIdNumber ||
    matchedPartner?.registrationProfile?.idNumber ||
    matchedPartner?.vehicleDetails?.idNumber ||
    matchedRider?.idNumber ||
    ''
  ).trim();
  const idAccountNumber = resolvePartnerIdAccountInfo({
    partnerId: resolvedPartnerId,
    idAccountNumber: wd.partnerIdAccountNumber || matchedPartner?.idAccountNumber || matchedRider?.idAccountNumber,
    idNumber: resolvedIdNumber,
    serviceId: wd.rawServiceId || wd.serviceId,
    countryCode: wd.countryCode || matchedPartner?.countryCode || matchedRider?.countryCode || 'AE',
  }).idAccountNumber;

  return {
    partnerId: resolvedPartnerId,
    idAccountNumber,
    name: (wd.partnerName || matchedPartner?.name || matchedRider?.name || 'Partner').trim(),
    mobile: (
      wd.partnerMobile ||
      matchedPartner?.mobile ||
      matchedPartner?.whatsappNumber ||
      matchedRider?.mobile ||
      ''
    ).trim(),
    email: (
      wd.partnerEmail ||
      matchedPartner?.email ||
      matchedPartner?.registrationProfile?.email ||
      matchedRider?.email ||
      ''
    ).trim(),
    idNumber: resolvedIdNumber,
  };
}

function AdminWithdrawalIdentityStrip({
  wd,
  partnerAccounts,
  riders,
}: {
  wd: PartnerWithdrawalRequest;
  partnerAccounts: PartnerAccount[];
  riders: Record<string, DeliveryRiderProfile>;
}) {
  const info = resolveAdminFinanceWithdrawalIdentity(wd, partnerAccounts, riders);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-md bg-slate-50 border border-slate-200 px-2 py-1 text-[10px] text-slate-700">
      <span className="px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 font-mono font-black">
        ID Account: {info.idAccountNumber}
      </span>
      {info.partnerId && (
        <span>
          Partner ID: <strong className="font-mono text-slate-950">{info.partnerId}</strong>
        </span>
      )}
      <span>
        Name: <strong className="text-slate-950">{info.name || '—'}</strong>
      </span>
      <span>
        Mobile: <strong className="font-mono text-slate-950">{info.mobile || '—'}</strong>
      </span>
      <span>
        Gmail: <strong className="text-slate-950">{info.email || '—'}</strong>
      </span>
      <span>
        ID Card No: <strong className="font-mono text-slate-950">{info.idNumber || '—'}</strong>
      </span>
    </div>
  );
}

const ALL_PAYMENT_METHODS: PaymentMethodOption[] = [
  'Card',
  'Apple Pay',
  'Wallet',
  'COD',
  'Cash',
  'Bank Transfer',
  'Mobile Pay',
  'Global Bank',
];

const PAYOUT_RULE_LABELS: Record<PayoutRuleType, string> = {
  weekly_monday_bank: 'Weekly — Every Monday to Bank',
  weekly_bank: 'Weekly — To Partner Bank Account',
  escrow_hold_3_days_bank: '3-Day Return Hold After Delivery → Bank',
  daily_wallet_withdraw_bank: 'Daily Driver Wallet (Withdraw to Bank Anytime)',
  on_completion_wallet: 'After Work Completion → Worker Wallet',
};

const SERVICE_SHORT_TABS: Array<{ id: AppServiceId; shortLabel: string; icon: string }> = [
  { id: 'eats', shortLabel: '1. EATS', icon: 'restaurant' },
  { id: 'mart', shortLabel: '2. MART', icon: 'shopping_cart' },
  { id: 'spa', shortLabel: '3. SPA CENTER', icon: 'spa' },
  { id: 'marketplace', shortLabel: '4. MARKETPLACE', icon: 'storefront' },
  { id: 'homeservices', shortLabel: '5. HOME SERVICE', icon: 'home_repair_service' },
  { id: 'drive', shortLabel: '6. SMART DRIVE', icon: 'directions_car' },
];

export function AdminSingleServiceFinanceCard({
  serviceId,
  onNotify,
  onOpenPayoutsTab,
}: {
  serviceId: AppServiceId;
  onNotify: (msg: string) => void;
  onOpenPayoutsTab?: () => void;
}) {
  const { selectedCountry, formatPrice } = useGlobalCurrency();
  const finance = useServiceFinance();
  const { dateRange } = useAdminDateFilter();
  const partnerAccounts = getPartnerAccounts();
  const deliveryStore = useDeliveryBoyStore();
  const rule = finance.rules[serviceId] ?? getServiceRule(serviceId);
  const dateFilteredSingleOrders = dateRange.active
    ? finance.orders.filter((o) => matchesAdminDateFilter(o, dateRange))
    : finance.orders;
  const totals = getServiceFinancialTotals(finance, serviceId, dateFilteredSingleOrders);
  const countryPay = getCountryPaymentLabels(selectedCountry.code);

  const [pctDraft, setPctDraft] = useState<string>(String(rule.platformCommissionPct));
  const [vatDraft, setVatDraft] = useState<string>(String(sanitizeVatPct(rule.vatPct, 5)));
  const [holdDraft, setHoldDraft] = useState<string>(String(rule.holdDays));
  const [advDraft, setAdvDraft] = useState<string>(String(rule.advancePct));
  const [sampleTotal, setSampleTotal] = useState<string>('1000');
  const [showServicePayoutEditor, setShowServicePayoutEditor] = useState(false);
  const [modalRef, setModalRef] = useState<
    | { kind: 'order'; id: string }
    | { kind: 'withdrawal'; id: string }
    | null
  >(null);

  const [svcWdPage, setSvcWdPage] = useState(1);
  const [svcOrdPage, setSvcOrdPage] = useState(1);

  useEffect(() => {
    setSvcWdPage(1);
    setSvcOrdPage(1);
  }, [serviceId]);

  useEffect(() => {
    setPctDraft(String(rule.platformCommissionPct));
    setVatDraft(String(sanitizeVatPct(rule.vatPct, 5)));
    setHoldDraft(String(rule.holdDays));
    setAdvDraft(String(rule.advancePct));
  }, [rule.platformCommissionPct, rule.vatPct, rule.holdDays, rule.advancePct]);

  const numericSample = Math.max(0, Number(sampleTotal) || 0);
  const previewVatPct = sanitizeVatPct(vatDraft, 0);
  const previewSplit = calculateCommissionSplit(numericSample, Number(pctDraft) || 0);

  const toggleMethod = (method: PaymentMethodOption) => {
    const exists = rule.allowedMethods.includes(method);
    const nextMethods = exists
      ? rule.allowedMethods.filter((m) => m !== method)
      : [...rule.allowedMethods, method];
    const nextCodAllowed =
      method === 'COD' || method === 'Cash'
        ? !exists || nextMethods.includes('COD') || nextMethods.includes('Cash')
        : rule.codAllowed;
    updateServiceRuleConfig(serviceId, {
      allowedMethods: nextMethods,
      codAllowed: nextCodAllowed,
    });
    onNotify(`${rule.serviceTitle}: ${method} ${exists ? 'disabled' : 'enabled'}.`);
  };

  return (
    <div className="rounded-xl bg-white border-2 border-blue-400 shadow-sm p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h4 className="text-sm sm:text-base font-extrabold text-black">
            {rule.serviceTitle} — Payment, Commission &amp; Payout Rules
          </h4>
          <p className="text-xs font-semibold text-slate-700 mt-0.5">
            {countryPay.flag} {countryPay.countryName} ({countryPay.currencyCode}) · Banks:{' '}
            {countryPay.bankNames.join(', ')} · Mobile: {countryPay.mobileNames.join(', ')}
          </p>
        </div>
        {onOpenPayoutsTab && (
          <ActionButton variant="payout" size="xs" onClick={onOpenPayoutsTab} flashSuccess={false} className="shrink-0">
            Open {rule.partnerRoleLabel} Payouts →
          </ActionButton>
        )}
      </div>

      {/* Flow Preview */}
      <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600 mb-2">
          Service Order Flow
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {rule.flowSteps.map((step, idx) => (
            <div key={step} className="inline-flex items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-lg bg-white border border-blue-300 text-xs font-bold text-black">
                {idx + 1}. {step}
              </span>
              {idx < rule.flowSteps.length - 1 && (
                <span className="text-blue-600 font-black">→</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Editable Commission + Payout Config */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl bg-orange-50 border-2 border-orange-300 p-3 space-y-2">
          <div className="text-xs font-extrabold text-black">
            Commission Split &amp; VAT % (Admin Editable)
          </div>
          <div className="flex items-center gap-2">
            <label className="flex-1 text-xs">
              <span className="font-bold text-slate-700 block mb-1">EATS %</span>
              <input
                type="number"
                min={0}
                max={95}
                step={0.5}
                value={pctDraft}
                onChange={(e) => setPctDraft(e.target.value)}
                className="w-full bg-white border-2 border-orange-400 rounded-lg px-2.5 py-1.5 text-sm font-black text-black"
              />
            </label>
            <div className="flex-1 text-xs">
              <span className="font-bold text-slate-700 block mb-1">
                {rule.partnerRoleLabel} %
              </span>
              <div className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-black text-emerald-700">
                {Math.max(0, 100 - (Number(pctDraft) || 0))}%
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-white border border-amber-300 p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold text-slate-900">VAT / Tax % (0, 1, 2, 3...)</span>
              <span className="font-black text-amber-700">{previewVatPct}% VAT</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {[0, 1, 2, 3, 5, 10].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVatDraft(String(v))}
                  className={`px-2 py-0.5 rounded text-[10px] font-black border cursor-pointer ${
                    previewVatPct === v
                      ? 'bg-amber-500 border-amber-600 text-slate-950'
                      : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-amber-50'
                  }`}
                >
                  {v}%
                </button>
              ))}
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={vatDraft}
                onChange={(e) => setVatDraft(e.target.value)}
                className="w-16 bg-white border-2 border-amber-400 rounded px-1.5 py-0.5 text-xs font-black text-black tabular-nums"
              />
            </div>
          </div>

          <ActionButton
            variant="save"
            size="sm"
            fullWidth
            onClick={() => {
              const nextPct = Math.min(95, Math.max(0, Number(pctDraft) || 0));
              const nextVat = sanitizeVatPct(vatDraft, 0);
              const nextAdv = Math.min(100, Math.max(0, Number(advDraft) || 0));
              const nextHold = Math.max(0, Math.round(Number(holdDraft) || 0));
              updateServiceRuleConfig(serviceId, {
                platformCommissionPct: nextPct,
                vatPct: nextVat,
                advancePct: nextAdv,
                remainingPct: Math.max(0, 100 - nextAdv),
                holdDays: nextHold,
                paymentRuleDescription:
                  serviceId === 'homeservices'
                    ? `${nextAdv}% Advance Online${
                        nextAdv < 100 ? ` + ${100 - nextAdv}% On Completion` : ''
                      } · Hold Days ${nextHold} · OTP Complete Lazmi · COD/Cash Allowed.`
                    : rule.paymentRuleDescription,
              });
              onNotify(
                `Saved ${rule.serviceTitle}: ${nextPct}% EATS / ${100 - nextPct}% ${rule.partnerRoleLabel}, VAT ${nextVat}%, Advance ${nextAdv}%, Hold ${nextHold}d.`
              );
            }}
          >
            Save Commission, VAT &amp; Hold Rules
          </ActionButton>
        </div>

        <div className="rounded-xl bg-blue-50 border-2 border-blue-300 p-3 space-y-2 text-xs">
          <div className="font-extrabold text-black">Payment &amp; Payout Schedule</div>
          <label className="block">
            <span className="font-bold text-slate-700 block mb-1">Payout Mode</span>
            <select
              value={rule.payoutRuleType}
              onChange={(e) => {
                const nextType = e.target.value as PayoutRuleType;
                updateServiceRuleConfig(serviceId, {
                  payoutRuleType: nextType,
                  payoutScheduleLabel: PAYOUT_RULE_LABELS[nextType],
                });
                onNotify(`${rule.serviceTitle} payout updated to ${PAYOUT_RULE_LABELS[nextType]}`);
              }}
              className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-bold text-black"
            >
              {Object.entries(PAYOUT_RULE_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="font-bold text-slate-700 block mb-0.5">Advance Online %</span>
              <input
                type="number"
                min={0}
                max={100}
                value={advDraft}
                onChange={(e) => setAdvDraft(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 font-bold text-black"
              />
            </label>
            <label>
              <span className="font-bold text-slate-700 block mb-0.5">Hold Days</span>
              <input
                type="number"
                min={0}
                max={30}
                value={holdDraft}
                onChange={(e) => setHoldDraft(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 font-bold text-black"
              />
            </label>
          </div>
          <label className="inline-flex items-center gap-2 font-bold text-black cursor-pointer pt-0.5">
            <input
              type="checkbox"
              checked={rule.codAllowed}
              onChange={(e) => {
                const allow = e.target.checked;
                updateServiceRuleConfig(serviceId, {
                  codAllowed: allow,
                  allowedMethods: allow
                    ? Array.from(new Set([...rule.allowedMethods, 'COD']))
                    : rule.allowedMethods.filter((m) => m !== 'COD' && m !== 'Cash'),
                });
                onNotify(
                  allow
                    ? `${rule.serviceTitle}: COD / Cash Enabled`
                    : `${rule.serviceTitle}: COD Blocked (Online Payment Only)`
                );
              }}
              className="accent-red-600"
            />
            <span>
              {rule.codAllowed ? 'COD / Cash Allowed' : 'COD Blocked (Fraud Protection)'}
            </span>
          </label>
        </div>

        {/* Live Split Preview + KPI */}
        <div className="rounded-xl bg-emerald-50 border-2 border-emerald-300 p-3 space-y-2 text-xs">
          <div className="font-extrabold text-black">
            Live Order Split ({countryPay.currencyCode})
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">Test Bill:</span>
            <input
              type="number"
              min={0}
              value={sampleTotal}
              onChange={(e) => setSampleTotal(e.target.value)}
              className="w-24 bg-white border border-slate-300 rounded-lg px-2 py-1 font-extrabold text-black"
            />
          </div>
          <div className="rounded-lg bg-white border border-emerald-200 p-2 space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-600 font-semibold">Total Amount:</span>
              <span className="font-black text-black">{formatPrice(previewSplit.totalAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-700 font-bold">Customer VAT ({previewVatPct}%):</span>
              <span className="font-black text-amber-700">
                +{formatPrice(Math.round(previewSplit.totalAmount * (previewVatPct / 100) * 100) / 100)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-orange-700 font-bold">
                EATS Commission ({previewSplit.commissionPct}%):
              </span>
              <span className="font-black text-orange-700">
                {formatPrice(previewSplit.eatsCommissionAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-700 font-bold">
                {rule.partnerRoleLabel} Earning ({previewSplit.partnerPct}%):
              </span>
              <span className="font-black text-emerald-700">
                {formatPrice(previewSplit.partnerEarningAmount)}
              </span>
            </div>
          </div>
          <div className="text-[11px] font-bold text-slate-700 flex flex-wrap items-center justify-between gap-2">
            <span>
              Pending: <span className="text-orange-700">{formatPrice(totals.pendingPayoutAmount)}</span> ·
              Paid: <span className="text-emerald-700"> {formatPrice(totals.paidToPartners)}</span>
            </span>
            <button
              type="button"
              onClick={() => setShowServicePayoutEditor((v) => !v)}
              className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-extrabold cursor-pointer"
            >
              {showServicePayoutEditor ? 'Hide Payout Editor' : 'Edit Payouts & Withdrawals'}
            </button>
          </div>
        </div>
      </div>

      {/* Embedded Per-Category Orders & Withdrawals Editor (Works inside all 8 Service Categories & Section 12) */}
      {showServicePayoutEditor && (() => {
        const svcOrders = dateFilteredSingleOrders.filter((o) => o.serviceId === serviceId);
        const svcWithdrawals = finance.withdrawals.filter(
          (w) => w.serviceId === serviceId && (!dateRange.active || matchesAdminDateFilter(w, dateRange))
        );
        const liveTarget: PartialPayModalTarget | null = (() => {
          if (!modalRef) return null;
          if (modalRef.kind === 'order') {
            const o = finance.orders.find((x) => x.id === modalRef.id);
            if (!o) return null;
            const oMeta = resolveCountryMeta({
              countryCode: o.countryCode,
              country: o.orderCountry,
              phone: o.customerPhone,
              city: o.orderCity || o.customerAddress,
            });
            const p = getOrderPayoutProgress(o);
            return {
              title: `Pay ${rule.partnerRoleLabel} Share — #${o.id}`,
              subtitle: `${oMeta.code} (${oMeta.currency}) · ${o.partnerName} · ${o.summary}`,
              amountLabel: 'Worker Share',
              originalAmount: p.originalWorkerShare,
              totalAmount: p.workerShareTotal,
              paidAmount: p.paidAmount,
              remainingAmount: p.remainingAmount,
              history: p.history,
              countryCode: oMeta.code,
              currencyCode: oMeta.currency,
              onEditTotal: (next) => {
                const res = adminEditFinanceOrderAmount({ orderId: o.id, newWorkerShare: next });
                if (res.ok) onNotify(`Updated #${o.id} Worker Share to ${formatAmountForCountry(next, oMeta.currency)}.`);
              },
              onSubmitPay: (payAmt, allowExceed, note) => {
                const res = payServiceOrderPartialOrFull({
                  orderId: o.id,
                  payAmount: payAmt,
                  allowExceedTotal: allowExceed,
                  note,
                });
                if (res.ok) {
                  onNotify(
                    res.isFullyPaid
                      ? `#${o.id} Fully Paid (${formatAmountForCountry(res.paidNow || payAmt, oMeta.currency)}) ✓`
                      : `Paid ${formatAmountForCountry(res.paidNow || payAmt, oMeta.currency)} on #${o.id} · Remaining: ${formatAmountForCountry(res.remainingAmount || 0, oMeta.currency)}`
                  );
                }
                return res;
              },
            };
          }
          const w = finance.withdrawals.find((x) => x.id === modalRef.id);
          if (!w) return null;
          const wMeta = resolveCountryMeta({ countryCode: w.countryCode });
          const wp = getWithdrawalProgress(w);
          return {
            title: `Pay Withdrawal — #${w.id}`,
            subtitle: `${wMeta.code} (${wMeta.currency}) · ${w.partnerName} (${w.providerName}: ${w.accountDetail})`,
            amountLabel: 'Withdrawal',
            originalAmount: wp.originalAmount,
            totalAmount: wp.totalAmount,
            paidAmount: wp.paidAmount,
            remainingAmount: wp.remainingAmount,
            history: wp.history,
            countryCode: wMeta.code,
            currencyCode: wMeta.currency,
            onEditTotal: (next) => {
              const res = adminEditWithdrawalAmount({ withdrawalId: w.id, newAmount: next });
              if (res.ok) onNotify(`Updated withdrawal #${w.id} to ${formatAmountForCountry(next, wMeta.currency)}.`);
            },
            onSubmitPay: (payAmt, allowExceed, note) => {
              const res = payWithdrawalPartialOrFull({
                withdrawalId: w.id,
                payAmount: payAmt,
                allowExceedTotal: allowExceed,
                note,
              });
              if (res.ok) {
                onNotify(
                  res.isFullyPaid
                    ? `Withdrawal #${w.id} Fully Paid ✓`
                    : `Paid ${formatAmountForCountry(res.paidNow || payAmt, wMeta.currency)} on #${w.id} · Remaining: ${formatAmountForCountry(res.remainingAmount || 0, wMeta.currency)}`
                );
              }
              return res;
            },
          };
        })();

        return (
          <div className="rounded-xl bg-slate-50 border-2 border-blue-300 p-3 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-slate-950">
                {rule.serviceTitle} — Edit Amounts &amp; Partial Payouts ({svcOrders.length} Orders · {svcWithdrawals.length} Withdrawals)
              </div>
              {onOpenPayoutsTab && (
                <button
                  type="button"
                  onClick={onOpenPayoutsTab}
                  className="text-[11px] font-extrabold text-blue-700 hover:underline cursor-pointer"
                >
                  Open Full Section 12 Payouts →
                </button>
              )}
            </div>

            {svcWithdrawals.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-black text-purple-800 uppercase">
                  Worker / {rule.partnerRoleLabel} Withdrawals
                </div>
                {svcWithdrawals
                  .slice(
                    (Math.min(svcWdPage, Math.max(1, Math.ceil(svcWithdrawals.length / 20))) - 1) * 20,
                    Math.min(svcWdPage, Math.max(1, Math.ceil(svcWithdrawals.length / 20))) * 20
                  )
                  .map((wd) => {
                  const wp = getWithdrawalProgress(wd);
                  const wdMeta = resolveCountryMeta({ countryCode: wd.countryCode });
                  return (
                    <div
                      key={wd.id}
                      className="rounded-lg bg-white border border-purple-200 p-2.5 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold text-black">#{wd.id} · {wd.partnerName}</span>
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-800">
                              <CountryFlagBadge code={wdMeta.code} flag={wdMeta.flag} name={wdMeta.name} size={12} />
                              <span>{wdMeta.code} · {wdMeta.currency}</span>
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">{wd.providerName} · {wd.accountDetail}</div>
                          <AdminWithdrawalIdentityStrip
                            wd={wd}
                            partnerAccounts={partnerAccounts}
                            riders={deliveryStore.riders}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <InlineEditableAmount
                            value={wp.totalAmount}
                            countryCode={wdMeta.code}
                            currencyCode={wdMeta.currency}
                            onSave={(next) => {
                              const res = adminEditWithdrawalAmount({ withdrawalId: wd.id, newAmount: next });
                              if (res.ok) onNotify(`Updated #${wd.id} amount to ${formatAmountForCountry(next, wdMeta.currency)}.`);
                            }}
                          />
                          {!wp.isFullyPaid ? (
                            <ActionButton
                              variant="payout"
                              size="xs"
                              flashSuccess={false}
                              onClick={() => setModalRef({ kind: 'withdrawal', id: wd.id })}
                            >
                              {wp.isPartiallyPaid ? 'Pay Remaining' : 'Edit / Partial Pay'}
                            </ActionButton>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-black text-[10px]">
                              Fully Paid ✓
                            </span>
                          )}
                        </div>
                      </div>
                      <PayoutProgressAndHistoryBlock
                        compact
                        originalAmount={wp.originalAmount}
                        currentTotal={wp.totalAmount}
                        paidAmount={wp.paidAmount}
                        remainingAmount={wp.remainingAmount}
                        isFullyPaid={wp.isFullyPaid}
                        isPartiallyPaid={wp.isPartiallyPaid}
                        history={wp.history}
                        countryCode={wdMeta.code}
                        currencyCode={wdMeta.currency}
                      />
                    </div>
                  );
                })}
                <AdminPaginationBar
                  page={Math.min(svcWdPage, Math.max(1, Math.ceil(svcWithdrawals.length / 20)))}
                  totalItems={svcWithdrawals.length}
                  pageSize={20}
                  itemLabel="withdrawals"
                  onPageChange={setSvcWdPage}
                />
              </div>
            )}

            <div className="space-y-2">
              {svcOrders
                .slice(
                  (Math.min(svcOrdPage, Math.max(1, Math.ceil(svcOrders.length / 20))) - 1) * 20,
                  Math.min(svcOrdPage, Math.max(1, Math.ceil(svcOrders.length / 20))) * 20
                )
                .map((ord) => {
                const prog = getOrderPayoutProgress(ord);
                const isCash = isCashPaymentMethod(ord.paymentMethod);
                const payBadge = getOrderPaymentBadgeType(ord);
                const clearLabel = getOrderPaymentClearLabel(ord);
                const ordMeta = resolveCountryMeta({
                  countryCode: ord.countryCode,
                  country: ord.orderCountry,
                  phone: ord.customerPhone,
                  city: ord.orderCity || ord.customerAddress,
                });
                const payoutDest = describePartnerPayoutDestination(
                  partnerAccounts,
                  ord.partnerId,
                  ord.partnerName,
                  serviceId,
                  rule.payoutScheduleLabel
                );
                return (
                  <div key={ord.id} className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-black">#{ord.id}</span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-800">
                            <CountryFlagBadge code={ordMeta.code} flag={ordMeta.flag} name={ordMeta.name} size={12} />
                            <span>{ordMeta.code} · {ordMeta.currency}</span>
                          </span>
                          <span>· {ord.partnerName} ·</span>
                          <span className="text-slate-600">{ord.summary}</span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded-full border text-[10px] font-black uppercase ${resolvePaymentBadgeClass(
                              payBadge,
                              false
                            )}`}
                          >
                            {payBadge}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full border text-[10px] font-black ${resolvePaymentClearClass(
                              clearLabel,
                              false
                            )}`}
                          >
                            {clearLabel === 'Clear' ? 'Payment Clear ✓' : clearLabel}
                          </span>
                          <span>
                            Partner Payout:{' '}
                            <strong className="text-teal-800">{payoutDest.methodLabel}</strong>{' '}
                            <span className="text-slate-500">({payoutDest.accountDetail})</span>
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {clearLabel !== 'Clear' && clearLabel !== 'Refunded' && (
                          <ActionButton
                            variant="approve"
                            size="xs"
                            onClick={() => {
                              const res = adminSetOrderPaymentClearStatus(
                                ord.id,
                                'Clear',
                                'Cleared from Service Finance Card'
                              );
                              if (res.ok) onNotify(`Order #${ord.id} Payment marked Clear ✓`);
                            }}
                          >
                            Mark Clear ✓
                          </ActionButton>
                        )}
                        {!isCash && !prog.isFullyPaid && (
                          <ActionButton
                            variant="payout"
                            size="xs"
                            flashSuccess={false}
                            onClick={() => setModalRef({ kind: 'order', id: ord.id })}
                          >
                            {prog.isPartiallyPaid ? 'Pay Remaining' : 'Edit / Partial Pay'}
                          </ActionButton>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <div className="rounded bg-slate-50 border border-slate-200 p-1.5">
                        <div className="text-[10px] font-bold text-slate-500">Total Amount</div>
                        <InlineEditableAmount
                          value={prog.totalAmount}
                          countryCode={ordMeta.code}
                          currencyCode={ordMeta.currency}
                          onSave={(next) => {
                            const res = adminEditFinanceOrderAmount({ orderId: ord.id, newTotalAmount: next });
                            if (res.ok) onNotify(`Updated #${ord.id} Total to ${formatAmountForCountry(next, ordMeta.currency)}.`);
                          }}
                        />
                      </div>
                      <div className="rounded bg-emerald-50 border border-emerald-200 p-1.5">
                        <div className="text-[10px] font-bold text-emerald-700">{rule.partnerRoleLabel} Share</div>
                        <InlineEditableAmount
                          value={prog.workerShareTotal}
                          valueClassName="text-sm font-black text-emerald-700"
                          countryCode={ordMeta.code}
                          currencyCode={ordMeta.currency}
                          onSave={(next) => {
                            const res = adminEditFinanceOrderAmount({ orderId: ord.id, newWorkerShare: next });
                            if (res.ok) onNotify(`Updated #${ord.id} Share to ${formatAmountForCountry(next, ordMeta.currency)}.`);
                          }}
                        />
                      </div>
                      <div className="rounded bg-amber-50 border border-amber-200 p-1.5">
                        <div className="text-[10px] font-bold text-amber-800">Pending / Remaining</div>
                        <InlineEditableAmount
                          value={prog.remainingAmount}
                          valueClassName="text-sm font-black text-amber-900"
                          countryCode={ordMeta.code}
                          currencyCode={ordMeta.currency}
                          onSave={(next) => {
                            const targetShare = Math.round((prog.paidAmount + next) * 100) / 100;
                            const res = adminEditFinanceOrderAmount({ orderId: ord.id, newWorkerShare: targetShare });
                            if (res.ok) onNotify(`Updated #${ord.id} Remaining to ${formatAmountForCountry(res.remainingAmount || 0, ordMeta.currency)}.`);
                          }}
                        />
                      </div>
                    </div>
                    <PayoutProgressAndHistoryBlock
                      compact
                      originalAmount={prog.originalWorkerShare}
                      currentTotal={prog.workerShareTotal}
                      paidAmount={prog.paidAmount}
                      remainingAmount={prog.remainingAmount}
                      isFullyPaid={prog.isFullyPaid}
                      isPartiallyPaid={prog.isPartiallyPaid}
                      history={prog.history}
                      countryCode={ordMeta.code}
                      currencyCode={ordMeta.currency}
                    />
                  </div>
                );
              })}
              <AdminPaginationBar
                page={Math.min(svcOrdPage, Math.max(1, Math.ceil(svcOrders.length / 20)))}
                totalItems={svcOrders.length}
                pageSize={20}
                itemLabel="orders"
                onPageChange={setSvcOrdPage}
              />
            </div>

            <PayoutPartialPayModal target={liveTarget} onClose={() => setModalRef(null)} />
          </div>
        );
      })()}

      {/* Allowed Payment Methods */}
      <div className="space-y-1.5">
        <div className="text-xs font-extrabold text-black">
          Allowed Payment Methods for {rule.serviceTitle}:
        </div>
        <div className="flex flex-wrap gap-2">
          {ALL_PAYMENT_METHODS.map((method) => {
            const active = rule.allowedMethods.includes(method);
            return (
              <button
                key={method}
                type="button"
                onClick={() => toggleMethod(method)}
                className={`px-3 py-1.5 rounded-lg border-2 text-xs font-extrabold cursor-pointer transition-colors ${
                  active
                    ? 'bg-emerald-600 border-emerald-700 text-white'
                    : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {active ? '✓ ' : '+ '}
                {method}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface AdminSectionFinanceProps {
  mode: 'commission-payments' | 'payouts';
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  onNotify: (msg: string) => void;
}

export function AdminSectionFinance({
  mode,
  panel,
  onNotify,
}: AdminSectionFinanceProps) {
  const { selectedCountry, formatPrice } = useGlobalCurrency();
  const finance = useServiceFinance();
  const { dateRange } = useAdminDateFilter();
  const partnerAccounts = getPartnerAccounts();
  const taxiFleetRates = useTaxiFleetRates();
  const deliveryStore = useDeliveryBoyStore();
  const dateFilteredFinOrders = dateRange.active
    ? finance.orders.filter((o) => matchesAdminDateFilter(o, dateRange))
    : finance.orders;
  const dateFilteredWithdrawals = dateRange.active
    ? finance.withdrawals.filter((w) => matchesAdminDateFilter(w, dateRange))
    : finance.withdrawals;
  const activeCountryCode =
    selectedCountry.code && selectedCountry.code.toUpperCase() !== 'ALL'
      ? selectedCountry.code.toUpperCase()
      : 'AE';
  const effectiveFinanceCountry = getEffectiveAdminCountryFilter(panel);
  const countryActiveAccount =
    getActiveCompanyBankAccountsForCountry(panel, activeCountryCode).find(
      (a) => !isGlobalBankAccount(a)
    ) ?? null;
  const countryPay = getCountryPaymentLabels(activeCountryCode);

  const [selectedServiceId, setSelectedServiceId] = useState<AppServiceId | 'all'>(
    mode === 'payouts' ? 'eats' : 'all'
  );
  const [selectedExtraPayoutService, setSelectedExtraPayoutService] = useState<
    'taxi' | 'delivery' | null
  >(null);
  const [extraCommDrafts, setExtraCommDrafts] = useState<Record<string, string>>({});
  const [globalVatDraft, setGlobalVatDraft] = useState<string>('5');
  const [serviceVatDrafts, setServiceVatDrafts] = useState<Record<string, string>>({});
  const [companyBankForm, setCompanyBankForm] = useState<CompanyPaymentAccountConfig>(() =>
    recordToLegacyCompanyPaymentConfig(countryActiveAccount)
  );
  const [txnMethodFilter, setTxnMethodFilter] = useState<string>('all');
  const [showAllServiceWithdrawals, setShowAllServiceWithdrawals] = useState(false);
  const [delivWdPage, setDelivWdPage] = useState(1);
  const [payoutWdPage, setPayoutWdPage] = useState(1);
  const [payoutOrdPage, setPayoutOrdPage] = useState(1);
  const [txnPage, setTxnPage] = useState(1);
  const [payoutModalRef, setPayoutModalRef] = useState<
    | { kind: 'order'; id: string }
    | { kind: 'withdrawal'; id: string }
    | { kind: 'transaction'; id: string }
    | null
  >(null);

  useEffect(() => {
    setDelivWdPage(1);
    setPayoutWdPage(1);
    setPayoutOrdPage(1);
  }, [selectedServiceId, selectedExtraPayoutService, showAllServiceWithdrawals]);

  useEffect(() => {
    setTxnPage(1);
  }, [txnMethodFilter, effectiveFinanceCountry]);

  useEffect(() => {
    const matched =
      getActiveCompanyBankAccountsForCountry(panel, activeCountryCode).find(
        (a) => !isGlobalBankAccount(a)
      ) ?? null;
    setCompanyBankForm(recordToLegacyCompanyPaymentConfig(matched));
  }, [activeCountryCode, panel.companyBankAccounts]);

  const activeServiceTab: AppServiceId =
    selectedServiceId === 'all' ? 'eats' : selectedServiceId;

  const handleLoadCountryBankingDefaults = () => {
    const firstBank = countryPay.banks[0];
    const mobileList = countryPay.mobileAccounts.map((m) => m.name).join(' / ');
    const firstMobile = countryPay.mobileAccounts[0];
    const saved = upsertCompanyBankAccount({
      id: countryActiveAccount?.id,
      countryCode: activeCountryCode,
      bankName: firstBank?.name || countryPay.primaryBank,
      accountTitle: companyBankForm.accountTitle || `EATS ${countryPay.countryName}`,
      accountNumber: firstBank?.placeholder || companyBankForm.accountNumber || '',
      iban: firstBank?.placeholder || companyBankForm.iban || '',
      branch: countryActiveAccount?.branch || `${countryPay.countryName} Main Branch`,
      companyName: companyBankForm.companyName || `EATS ${countryPay.countryName}`,
      mobilePayProvider: mobileList || countryPay.primaryMobile,
      mobilePayNumber: firstMobile?.placeholder || companyBankForm.mobilePayNumber || '',
      mobilePayNote: `Pay via ${countryPay.countryName} ${firstBank?.name} or ${mobileList} (${countryPay.currencyCode}).`,
      status: 'Active',
      showBankOnAllServices: true,
      showMobileOnAllServices: true,
    });
    setCompanyBankForm(recordToLegacyCompanyPaymentConfig(saved));
    onNotify(
      `Account Saved For ${countryPay.countryName} Only (${countryPay.bankNames.join(', ')})`
    );
  };

  if (mode === 'payouts') {
    const activeRule: ServiceRuleConfig = finance.rules[activeServiceTab];
    const svcOrders = dateFilteredFinOrders.filter((o) => o.serviceId === activeServiceTab);
    const svcWithdrawals = dateFilteredWithdrawals.filter((w) => w.serviceId === activeServiceTab);
    const totals = getServiceFinancialTotals(finance, activeServiceTab, dateFilteredFinOrders);

    return (
      <div className="space-y-5">
        {/* Top Country & Common Escrow Banner */}
        <section className="rounded-xl bg-white border-2 border-blue-400 shadow-sm p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-black flex items-center gap-2">
                <span className="material-symbols-outlined text-[22px] text-emerald-600">
                  account_balance_wallet
                </span>
                <span>8-Service Separate Payout Center</span>
              </h3>
              <p className="text-xs font-semibold text-slate-700 mt-0.5">
                Paisa pehle EATS ke paas aata hai → Har service ka alag Commission kat ke Partner ko jata hai.
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-400 text-xs font-extrabold text-black">
              {countryPay.flag} {countryPay.countryName} · {countryPay.currencyCode} · Banks:{' '}
              {countryPay.bankNames.join(' / ')} · Mobile: {countryPay.mobileNames.join(' / ')}
            </div>
          </div>

          {/* 8 Separate Payout Page Selector Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SERVICE_SHORT_TABS.map((tab) => {
              const isSelected = !selectedExtraPayoutService && activeServiceTab === tab.id;
              const tTotals = getServiceFinancialTotals(finance, tab.id, dateFilteredFinOrders);
              const tRule = finance.rules[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSelectedExtraPayoutService(null);
                    setSelectedServiceId(tab.id);
                  }}
                  className={`p-2.5 rounded-xl border-2 text-left cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-600 border-blue-700 text-white shadow-sm'
                      : 'bg-white border-slate-300 hover:bg-slate-50 text-black'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
                    <span>{tab.shortLabel}</span>
                  </div>
                  <div
                    className={`text-[11px] font-bold mt-1 ${
                      isSelected ? 'text-blue-100' : 'text-slate-600'
                    }`}
                  >
                    {tRule.platformCommissionPct}% EATS / {tRule.partnerSharePct}% Partner
                  </div>
                  <div
                    className={`text-[11px] font-black mt-0.5 ${
                      isSelected ? 'text-amber-300' : 'text-orange-700'
                    }`}
                  >
                    Pending: {formatPrice(tTotals.pendingPayoutAmount)}
                  </div>
                </button>
              );
            })}
            {(['taxi', 'delivery'] as const).map((extraKey, extraIdx) => {
              const isSelected = selectedExtraPayoutService === extraKey;
              const cfg = getCommissionSettingForService(extraKey, finance);
              const label = extraKey === 'taxi' ? '7. TAXI SERVICE' : '8. DELIVERY BOY';
              const icon = extraKey === 'taxi' ? 'local_taxi' : 'two_wheeler';
              const payMode = getServiceControlModes(panel, extraKey).paymentMode;
              return (
                <button
                  key={extraKey}
                  type="button"
                  onClick={() => setSelectedExtraPayoutService(extraKey)}
                  className={`p-2.5 rounded-xl border-2 text-left cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-600 border-blue-700 text-white shadow-sm'
                      : 'bg-white border-slate-300 hover:bg-slate-50 text-black'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-extrabold">
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="material-symbols-outlined text-[16px]">{icon}</span>
                      <span className="truncate">{label}</span>
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                        payMode === 'auto'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {payMode}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] font-bold mt-1 ${
                      isSelected ? 'text-blue-100' : 'text-slate-600'
                    }`}
                  >
                    {cfg.commissionType === 'percentage'
                      ? `${cfg.commissionValue}% EATS / ${Math.max(0, 100 - cfg.commissionValue)}% Partner`
                      : `Fixed ${formatPrice(cfg.commissionValue)} (${extraIdx + 7})`}
                  </div>
                  <div
                    className={`text-[11px] font-black mt-0.5 ${
                      isSelected ? 'text-amber-300' : 'text-blue-700'
                    }`}
                  >
                    Mode: {payMode.toUpperCase()}
                  </div>
                </button>
              );
            })}
            <AdminPaginationBar
              page={Math.min(payoutOrdPage, Math.max(1, Math.ceil(svcOrders.length / 20)))}
              totalItems={svcOrders.length}
              pageSize={20}
              itemLabel="orders"
              onPageChange={setPayoutOrdPage}
            />
          </div>
        </section>

        {selectedExtraPayoutService && (() => {
          const extraKey = selectedExtraPayoutService;
          const extraCfg = getCommissionSettingForService(extraKey, finance);
          const payMode = getServiceControlModes(panel, extraKey).paymentMode;
          const extraLabel = extraKey === 'taxi' ? 'Taxi Service' : 'Delivery Boy';
          return (
            <section className="rounded-xl bg-white border-2 border-indigo-400 shadow-sm p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                <div>
                  <h4 className="text-base font-extrabold text-black">
                    {extraLabel} — Payment &amp; Payout Settings
                  </h4>
                  <p className="text-xs text-slate-600">
                    Current Commission:{' '}
                    <strong className="text-orange-700">
                      {extraCfg.commissionType === 'percentage'
                        ? `${extraCfg.commissionValue}%`
                        : formatPrice(extraCfg.commissionValue)}
                    </strong>{' '}
                    · Settlement Mode:{' '}
                    <strong className="uppercase">{payMode}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setServiceControlMode(extraKey, 'paymentMode', 'auto');
                      onNotify(`${extraLabel} Payment mode switched to AUTO.`);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      payMode === 'auto'
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServiceControlMode(extraKey, 'paymentMode', 'manual');
                      onNotify(`${extraLabel} Payment mode switched to MANUAL.`);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      payMode === 'manual'
                        ? 'bg-amber-500 border-amber-600 text-slate-950'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-amber-50'
                    }`}
                  >
                    Manual
                  </button>
                </div>
              </div>
              <div className="text-xs text-slate-700">
                {extraKey === 'delivery'
                  ? `Delivery Rider Cash Limit: ${formatPrice(deliveryStore.settings.cashLimit)} · Base Fare: ${formatPrice(deliveryStore.settings.baseFare)} · Per KM: ${formatPrice(deliveryStore.settings.perKmRate)}`
                  : 'Taxi Captain rides settle automatically or manually via Ride Wallet, Card & Cash ledger.'}
              </div>

              {extraKey === 'delivery' && (() => {
                const deliveryWithdrawals = finance.withdrawals.filter(
                  (w) => (w.rawServiceId || '').toLowerCase() === 'delivery'
                );
                return (
                  <div className="rounded-xl bg-slate-50 border border-purple-200 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-black text-purple-900 uppercase">
                        Delivery Boy Withdrawal Requests ({deliveryWithdrawals.length})
                      </div>
                      <span className="text-[11px] text-slate-600">
                        Bank &amp; Mobile Payment Requests
                      </span>
                    </div>
                    {deliveryWithdrawals.length === 0 ? (
                      <div className="text-xs text-slate-500 py-2">
                        No Delivery Boy withdrawal requests submitted yet.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {deliveryWithdrawals
                          .slice(
                            (Math.min(delivWdPage, Math.max(1, Math.ceil(deliveryWithdrawals.length / 20))) - 1) * 20,
                            Math.min(delivWdPage, Math.max(1, Math.ceil(deliveryWithdrawals.length / 20))) * 20
                          )
                          .map((wd) => {
                          const wp = getWithdrawalProgress(wd);
                          return (
                            <div
                              key={wd.id}
                              className="rounded-lg bg-white border border-purple-200 p-2.5 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <span className="font-extrabold text-black text-xs">
                                    #{wd.id} · {wd.partnerName}
                                  </span>
                                  <div className="text-[11px] text-slate-600">
                                    {wd.destinationType} · {wd.providerName} · {wd.accountDetail} · {wd.createdAt}
                                  </div>
                                  <AdminWithdrawalIdentityStrip
                                    wd={wd}
                                    partnerAccounts={partnerAccounts}
                                    riders={deliveryStore.riders}
                                  />
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <InlineEditableAmount
                                    value={wp.totalAmount}
                                    onSave={(next) => {
                                      const res = adminEditWithdrawalAmount({
                                        withdrawalId: wd.id,
                                        newAmount: next,
                                      });
                                      if (res.ok) {
                                        onNotify(`Updated #${wd.id} amount to ${formatPrice(next)}.`);
                                      }
                                    }}
                                  />
                                  {!wp.isFullyPaid ? (
                                    <ActionButton
                                      variant="payout"
                                      size="xs"
                                      flashSuccess={false}
                                      onClick={() => setPayoutModalRef({ kind: 'withdrawal', id: wd.id })}
                                    >
                                      {wp.isPartiallyPaid ? 'Pay Remaining' : 'Edit / Partial Pay'}
                                    </ActionButton>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-black text-[10px]">
                                      Fully Paid ✓
                                    </span>
                                  )}
                                </div>
                              </div>
                              <PayoutProgressAndHistoryBlock
                                originalAmount={wp.originalAmount}
                                currentTotal={wp.totalAmount}
                                paidAmount={wp.paidAmount}
                                remainingAmount={wp.remainingAmount}
                                isFullyPaid={wp.isFullyPaid}
                                isPartiallyPaid={wp.isPartiallyPaid}
                                history={wp.history}
                              />
                            </div>
                          );
                        })}
                        <AdminPaginationBar
                          page={Math.min(delivWdPage, Math.max(1, Math.ceil(deliveryWithdrawals.length / 20)))}
                          totalItems={deliveryWithdrawals.length}
                          pageSize={20}
                          itemLabel="withdrawals"
                          onPageChange={setDelivWdPage}
                        />
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>
          );
        })()}

        {/* Active Service Payout Page */}
        <section className="rounded-xl bg-white border-2 border-slate-300 shadow-sm p-4 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h4 className="text-base font-extrabold text-black">
                {activeRule.serviceTitle} — Payout Page
              </h4>
              <p className="text-xs font-bold text-blue-700 mt-0.5">
                Payout Rule: {activeRule.payoutScheduleLabel}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">{activeRule.escrowCollectionNote}</p>
            </div>
            <ActionButton
              variant="payout"
              size="sm"
              onClick={() => {
                if (panel.globalPayoutHold) {
                  onNotify('Cannot release payouts while Global Payout Hold is active.');
                  return false;
                }
                const res = runServicePayoutAction({ serviceId: activeServiceTab });
                if (res.updatedCount === 0) {
                  onNotify(`All ${activeRule.partnerRoleLabel} payouts are already settled!`);
                  return false;
                } else {
                  onNotify(
                    `Processed ${res.updatedCount} ${activeRule.serviceTitle} payout(s) totaling ${formatPrice(res.totalAmount)} via ${countryPay.primaryBank}.`
                  );
                }
              }}
              className="shrink-0"
            >
              {activeServiceTab === 'eats'
                ? `Run Weekly Monday Restaurant Bank Payout (${countryPay.primaryBank})`
                : activeServiceTab === 'mart'
                  ? `Run Weekly Mart Shop Bank Payout (${countryPay.primaryBank})`
                  : activeServiceTab === 'marketplace'
                    ? 'Release 3-Day Return Hold to Seller'
                    : activeServiceTab === 'drive'
                      ? 'Settle Daily Driver Wallet → Bank'
                      : activeServiceTab === 'homeservices'
                        ? 'Mark Kaam Complete & Settle Worker Payout'
                        : `Run Weekly SPA Center Bank Payout (${countryPay.primaryBank})`}
            </ActionButton>
          </div>

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-300 p-3">
              <div className="text-[11px] font-bold text-slate-600 uppercase">
                Total Collected (EATS)
              </div>
              <div className="text-lg font-black text-black mt-1 tabular-nums">
                {formatPrice(totals.grossTotal)}
              </div>
              <div className="text-[11px] font-semibold text-slate-600">
                {totals.orderCount} Orders / Bookings
              </div>
            </div>
            <div className="rounded-xl bg-orange-50 border border-orange-300 p-3">
              <div className="text-[11px] font-bold text-orange-800 uppercase">
                EATS Commission ({activeRule.platformCommissionPct}%)
              </div>
              <div className="text-lg font-black text-orange-700 mt-1 tabular-nums">
                {formatPrice(totals.totalEatsCommission)}
              </div>
              <div className="text-[11px] font-semibold text-orange-800">Platform Share</div>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-400 p-3">
              <div className="text-[11px] font-bold text-amber-900 uppercase">
                {activeServiceTab === 'marketplace'
                  ? 'Pending / 3-Day Return Hold'
                  : activeServiceTab === 'drive'
                    ? 'In Driver Wallet (Pending Bank)'
                    : activeServiceTab === 'homeservices'
                      ? 'Pending / Worker Wallet'
                      : 'Pending Weekly Bank'}
              </div>
              <div className="text-lg font-black text-amber-900 mt-1 tabular-nums">
                {formatPrice(totals.pendingPayoutAmount)}
              </div>
              <div className="text-[11px] font-semibold text-amber-800">
                {activeServiceTab === 'marketplace'
                  ? `Return Hold: ${formatPrice(totals.returnHoldAmount)}`
                  : `In Wallet: ${formatPrice(totals.inPartnerWallet)}`}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-400 p-3">
              <div className="text-[11px] font-bold text-emerald-900 uppercase">
                Total Paid to {activeRule.partnerRoleLabel}
              </div>
              <div className="text-lg font-black text-emerald-700 mt-1 tabular-nums">
                {formatPrice(totals.paidToPartners)}
              </div>
              <div className="text-[11px] font-semibold text-emerald-800">
                {countryPay.primaryBank} / {countryPay.primaryMobile}
              </div>
            </div>
          </div>

          {/* Partner / Worker Withdrawal Requests (Current Service OR All 8 Categories) */}
          {(() => {
            const visibleWithdrawals = showAllServiceWithdrawals
              ? dateFilteredWithdrawals
              : svcWithdrawals;
            return (
              <div className="rounded-xl bg-purple-50 border border-purple-300 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-black">
                    {showAllServiceWithdrawals
                      ? `All 8 Services Worker / Partner Withdrawals (${visibleWithdrawals.length})`
                      : `${activeRule.partnerRoleLabel} Bank / Mobile Withdrawal Requests (${visibleWithdrawals.length}) · ${countryPay.countryName}`}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllServiceWithdrawals((v) => !v)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-purple-300 text-[11px] font-extrabold text-purple-900 cursor-pointer hover:bg-purple-100"
                  >
                    {showAllServiceWithdrawals
                      ? `Show ${activeRule.partnerRoleLabel} Only (${svcWithdrawals.length})`
                      : `Show All 8 Services (${dateFilteredWithdrawals.length})`}
                  </button>
                </div>

                {visibleWithdrawals.length === 0 ? (
                  <div className="rounded-lg bg-white border border-purple-200 p-3 text-xs text-slate-600 font-semibold">
                    No withdrawal requests under {activeRule.serviceTitle}. Click &quot;Show All 8 Services&quot; above to see withdrawals from other categories.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleWithdrawals
                      .slice(
                        (Math.min(payoutWdPage, Math.max(1, Math.ceil(visibleWithdrawals.length / 20))) - 1) * 20,
                        Math.min(payoutWdPage, Math.max(1, Math.ceil(visibleWithdrawals.length / 20))) * 20
                      )
                      .map((wd) => {
                      const wp = getWithdrawalProgress(wd);
                      const wdMeta = resolveCountryMeta({ countryCode: wd.countryCode });
                      return (
                        <div
                          key={wd.id}
                          className="rounded-lg bg-white border border-purple-200 p-3 space-y-2 text-xs"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="font-extrabold text-black flex flex-wrap items-center gap-1.5">
                                <span>
                                  #{wd.id} · {wd.partnerName} ({wd.destinationType}: {wd.providerName})
                                </span>
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-800">
                                  <CountryFlagBadge code={wdMeta.code} flag={wdMeta.flag} name={wdMeta.name} size={12} />
                                  <span>{wdMeta.code} · {wdMeta.currency}</span>
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-black uppercase">
                                  {wd.serviceId}
                                </span>
                              </div>
                              <div className="text-slate-700 font-mono mt-0.5">
                                A/C: {wd.accountDetail} · {wd.createdAt}
                              </div>
                              <AdminWithdrawalIdentityStrip
                                wd={wd}
                                partnerAccounts={partnerAccounts}
                                riders={deliveryStore.riders}
                              />
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1">
                                <div className="text-[9px] font-bold text-slate-500 uppercase">
                                  Withdrawal Amount
                                </div>
                                <InlineEditableAmount
                                  value={wp.totalAmount}
                                  valueClassName="font-black text-black text-sm"
                                  countryCode={wdMeta.code}
                                  currencyCode={wdMeta.currency}
                                  onSave={(next) => {
                                    const res = adminEditWithdrawalAmount({
                                      withdrawalId: wd.id,
                                      newAmount: next,
                                    });
                                    if (res.ok) {
                                      onNotify(
                                        `Updated ${wd.partnerName} Withdrawal Amount to ${formatAmountForCountry(next, wdMeta.currency)} (Remaining: ${formatAmountForCountry(res.remainingAmount || 0, wdMeta.currency)}).`
                                      );
                                    } else if (res.error) {
                                      onNotify(res.error);
                                    }
                                  }}
                                />
                              </div>

                              {!wp.isFullyPaid ? (
                                <>
                                  <ActionButton
                                    variant="edit"
                                    size="xs"
                                    flashSuccess={false}
                                    onClick={() =>
                                      setPayoutModalRef({ kind: 'withdrawal', id: wd.id })
                                    }
                                  >
                                    Edit &amp; Partial Pay
                                  </ActionButton>
                                  <ActionButton
                                    variant="payout"
                                    size="xs"
                                    onClick={() => {
                                      const payAmt =
                                        wp.remainingAmount > 0 ? wp.remainingAmount : wp.totalAmount;
                                      const res = payWithdrawalPartialOrFull({
                                        withdrawalId: wd.id,
                                        payAmount: payAmt,
                                      });
                                      if (res.ok) {
                                        onNotify(
                                          `Marked ${wd.partnerName} withdrawal (${formatAmountForCountry(payAmt, wdMeta.currency)}) Fully Paid ✓`
                                        );
                                      }
                                    }}
                                  >
                                    {wp.isPartiallyPaid
                                      ? `Pay Remaining (${formatAmountForCountry(wp.remainingAmount, wdMeta.currency)})`
                                      : `Pay Full to ${wd.providerName}`}
                                  </ActionButton>
                                </>
                              ) : (
                                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 font-extrabold">
                                  Fully Paid ✓
                                </span>
                              )}
                            </div>
                          </div>

                          <PayoutProgressAndHistoryBlock
                            originalAmount={wp.originalAmount}
                            currentTotal={wp.totalAmount}
                            paidAmount={wp.paidAmount}
                            remainingAmount={wp.remainingAmount}
                            isFullyPaid={wp.isFullyPaid}
                            isPartiallyPaid={wp.isPartiallyPaid}
                            history={wp.history}
                            countryCode={wdMeta.code}
                            currencyCode={wdMeta.currency}
                          />
                        </div>
                      );
                    })}
                    <AdminPaginationBar
                      page={Math.min(payoutWdPage, Math.max(1, Math.ceil(visibleWithdrawals.length / 20)))}
                      totalItems={visibleWithdrawals.length}
                      pageSize={20}
                      itemLabel="withdrawals"
                      onPageChange={setPayoutWdPage}
                    />
                  </div>
                )}
              </div>
            );
          })()}

          {/* Service Partner Udhaar Dues Summary (RED) */}
          {(() => {
            const svcUdhaar = Object.values(finance.udhaarAccounts || {}).filter(
              (a) => a.serviceId === activeServiceTab && a.udhaarBalance > 0
            );
            if (svcUdhaar.length === 0) return null;
            return (
              <div className="rounded-xl bg-red-50 border-2 border-red-400 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black text-red-700 uppercase">
                    {activeRule.partnerRoleLabel} Cash/COD Udhaar Dues ({svcUdhaar.length})
                  </span>
                  <span className="text-[11px] font-bold text-red-700">
                    Auto-Block &gt; {formatPrice(UDHAAR_BLOCK_THRESHOLD)}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {svcUdhaar.map((acct) => {
                    const matchedPt = partnerAccounts.find((pt) => pt.id === acct.partnerId);
                    const matchedOrd = finance.orders.find((o) => o.partnerId === acct.partnerId);
                    const aMeta = resolveCountryMeta({
                      countryCode: matchedPt?.countryCode || matchedOrd?.countryCode,
                      city: matchedPt?.partnerCity || matchedOrd?.orderCity,
                      mobile: matchedPt?.mobile,
                    });
                    return (
                    <div
                      key={acct.partnerKey}
                      className="rounded-lg bg-white border border-red-300 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-1.5">
                        <strong className="text-black">{acct.partnerName}</strong>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-800">
                          <CountryFlagBadge code={aMeta.code} flag={aMeta.flag} name={aMeta.name} size={11} />
                          <span>{aMeta.code} · {aMeta.currency}</span>
                        </span>
                        {acct.isBlocked && (
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-red-600 text-white font-black text-[10px]">
                            BLOCKED
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-red-600">
                          Owes EATS: -{formatAmountForCountry(acct.udhaarBalance, aMeta.currency)}
                        </span>
                        <ActionButton
                          variant="approve"
                          size="xs"
                          onClick={() => {
                            payPartnerUdhaar({
                              serviceId: acct.serviceId,
                              partnerId: acct.partnerId,
                              partnerName: acct.partnerName,
                              amount: acct.udhaarBalance,
                              paymentMethod: 'Admin Settlement',
                            });
                            onNotify(`Settled Udhaar for ${acct.partnerName}.`);
                          }}
                        >
                          Approve Paid
                        </ActionButton>
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Per-Order Breakdown (Total Amount, EATS Commission, Partner Earning) */}
          <div className="space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wide text-black">
              {activeRule.serviceTitle} Orders / Rides / Bookings ({svcOrders.length})
            </div>
            {svcOrders
              .slice(
                (Math.min(payoutOrdPage, Math.max(1, Math.ceil(svcOrders.length / 20))) - 1) * 20,
                Math.min(payoutOrdPage, Math.max(1, Math.ceil(svcOrders.length / 20))) * 20
              )
              .map((ord) => {
              const prog = getOrderPayoutProgress(ord);
              const isPaid = prog.isFullyPaid;
              const isPartial = prog.isPartiallyPaid;
              const isCash = isCashPaymentMethod(ord.paymentMethod);
              const payBadge = getOrderPaymentBadgeType(ord);
              const clearLabel = getOrderPaymentClearLabel(ord);
              const isHeld =
                !isPartial &&
                (ord.payoutStatus === 'Hold Pending Release' ||
                  ord.payoutStatus === '3-Day Return Hold');
              const ordMeta = resolveCountryMeta({
                countryCode: ord.countryCode,
                country: ord.orderCountry,
                phone: ord.customerPhone,
                city: ord.orderCity || ord.customerAddress,
              });
              const formattedCustomerPhone = ord.customerPhone
                ? formatPhoneWithCountryCode(ord.customerPhone, ordMeta.code)
                : '';
              const payoutDest = describePartnerPayoutDestination(
                partnerAccounts,
                ord.partnerId,
                ord.partnerName,
                activeServiceTab,
                activeRule.payoutScheduleLabel
              );
              return (
                <div
                  key={ord.id}
                  className="rounded-xl bg-[#F5F7FA] border border-slate-300 p-3.5 space-y-2.5 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-black text-sm flex flex-wrap items-center gap-1.5">
                        <span>#{ord.id} · {ord.summary}</span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-[10px] font-black text-slate-800">
                          <CountryFlagBadge code={ordMeta.code} flag={ordMeta.flag} name={ordMeta.name} size={12} />
                          <span>{ordMeta.code} ({ordMeta.dialCode}) · {ordMeta.currency}</span>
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
                      </div>
                      <div className="text-slate-700 font-semibold mt-0.5">
                        Customer: <strong>{ord.customerName}</strong>
                        {formattedCustomerPhone && formattedCustomerPhone !== '—' ? ` (${formattedCustomerPhone})` : ''} → {activeRule.partnerRoleLabel}:{' '}
                        <strong>{ord.partnerName}</strong> · Booked:{' '}
                        <span className={isCash ? 'font-black text-red-600' : 'font-bold text-blue-700'}>
                          {ord.paymentMethod}
                        </span>
                        {ord.deliveryOtp ? ` · Service OTP: ${ord.deliveryOtp}` : ''}
                      </div>
                      <div className="text-[11px] font-semibold text-teal-900 mt-0.5">
                        Partner Receives Payment Via: <strong>{payoutDest.methodLabel}</strong>{' '}
                        <span className="text-slate-600">({payoutDest.accountDetail})</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {clearLabel !== 'Clear' && clearLabel !== 'Refunded' && (
                        <ActionButton
                          variant="approve"
                          size="xs"
                          onClick={() => {
                            const res = adminSetOrderPaymentClearStatus(
                              ord.id,
                              'Clear',
                              'Cleared from Service Payouts'
                            );
                            if (res.ok) onNotify(`Order #${ord.id} Payment marked Clear ✓`);
                          }}
                        >
                          Mark Payment Clear ✓
                        </ActionButton>
                      )}
                      <span
                        className={`px-2.5 py-1 rounded-lg font-extrabold border ${
                          isPaid
                            ? 'bg-emerald-100 border-emerald-400 text-emerald-900'
                            : isPartial
                              ? 'bg-amber-100 border-amber-500 text-amber-950'
                              : ord.payoutStatus === 'Cash Udhaar Recorded'
                                ? 'bg-red-100 border-red-400 text-red-700'
                                : isHeld
                                  ? 'bg-amber-100 border-amber-400 text-amber-900'
                                  : 'bg-amber-100 border-amber-400 text-amber-950'
                        }`}
                      >
                        {isPaid
                          ? 'Fully Paid ✓'
                          : isPartial
                            ? `Partially Paid (${formatAmountForCountry(prog.remainingAmount, ordMeta.currency)} Rem.)`
                            : ord.payoutStatus}
                      </span>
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

                  {/* Full Admin Breakdown: Payment Method | Order Amount | Company Share | Partner Share | Balance to Pay */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <div className="rounded-lg bg-blue-50 border border-blue-200 p-2">
                      <div className="text-[10px] font-bold text-blue-800 uppercase">
                        Payment Method
                      </div>
                      <div className="text-sm font-black text-blue-950">
                        {getAdminOrderPaymentMethod(ord)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-300 p-2">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        Order Amount
                      </div>
                      <InlineEditableAmount
                        value={prog.totalAmount}
                        valueClassName="text-sm font-black text-black"
                        countryCode={ordMeta.code}
                        currencyCode={ordMeta.currency}
                        onSave={(next) => {
                          const res = adminEditFinanceOrderAmount({
                            orderId: ord.id,
                            newTotalAmount: next,
                          });
                          if (res.ok) {
                            onNotify(
                              `Updated #${ord.id} Order Amount to ${formatAmountForCountry(next, ordMeta.currency)} (Partner Share: ${formatAmountForCountry(res.workerShare || 0, ordMeta.currency)}).`
                            );
                          } else if (res.error) {
                            onNotify(res.error);
                          }
                        }}
                      />
                    </div>
                    <div className="rounded-lg bg-orange-50 border border-orange-300 p-2">
                      <div className="text-[10px] font-bold text-orange-700 uppercase">
                        Company Share ({ord.commissionPct}%)
                      </div>
                      <div className="text-sm font-black text-orange-700 tabular-nums">
                        {formatAmountForCountry(ord.eatsCommissionAmount, ordMeta.currency)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-emerald-50 border border-emerald-300 p-2">
                      <div className="text-[10px] font-bold text-emerald-700 uppercase">
                        Partner Share ({Math.max(0, Number((100 - ord.commissionPct).toFixed(2)))}%)
                      </div>
                      <InlineEditableAmount
                        value={prog.workerShareTotal}
                        valueClassName="text-sm font-black text-emerald-700"
                        countryCode={ordMeta.code}
                        currencyCode={ordMeta.currency}
                        onSave={(next) => {
                          const res = adminEditFinanceOrderAmount({
                            orderId: ord.id,
                            newWorkerShare: next,
                          });
                          if (res.ok) {
                            onNotify(
                              `Updated #${ord.id} Partner Share to ${formatAmountForCountry(next, ordMeta.currency)} (Balance to Pay: ${formatAmountForCountry(res.remainingAmount || 0, ordMeta.currency)}).`
                            );
                          } else if (res.error) {
                            onNotify(res.error);
                          }
                        }}
                      />
                      {(ord.udhaarDeductedAmount ?? 0) > 0 && (
                        <div className="text-[10px] font-bold text-blue-700">
                          Auto-Cut Udhaar: -{formatAmountForCountry(ord.udhaarDeductedAmount || 0, ordMeta.currency)}
                        </div>
                      )}
                    </div>
                    <div className="rounded-lg bg-white border border-slate-300 p-2 flex flex-col justify-between gap-1.5 col-span-2 sm:col-span-1">
                      <div>
                        <div className="text-[10px] font-bold text-rose-700 uppercase">
                          Balance to Pay
                        </div>
                        {!isCash ? (
                          <InlineEditableAmount
                            value={getOrderBalanceToPay(ord)}
                            valueClassName={`text-sm font-black ${
                              getOrderBalanceToPay(ord) > 0 ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                            countryCode={ordMeta.code}
                            currencyCode={ordMeta.currency}
                            onSave={(next) => {
                              const nextShare = Math.round((prog.paidAmount + next) * 100) / 100;
                              const res = adminEditFinanceOrderAmount({
                                orderId: ord.id,
                                newWorkerShare: nextShare,
                              });
                              if (res.ok) {
                                onNotify(
                                  `Updated #${ord.id} Balance to Pay to ${formatAmountForCountry(res.remainingAmount || 0, ordMeta.currency)}.`
                                );
                              }
                            }}
                          />
                        ) : (
                          <>
                            <div className="text-sm font-black text-rose-700 tabular-nums">
                              {formatAmountForCountry(getOrderBalanceToPay(ord), ordMeta.currency)}
                            </div>
                            <div className="text-[10px] font-bold text-red-600">
                              Cash Collect -&gt; Udhaar +{formatAmountForCountry(ord.eatsCommissionAmount, ordMeta.currency)}
                            </div>
                          </>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(() => {
                          const decisionInfo = getCustomerBookingStatusInfo(ord, activeRule);
                          if (decisionInfo.isCancelled) {
                            return (
                              <span className="px-2 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-800 text-[10px] font-extrabold">
                                Cancelled ({decisionInfo.subLabel})
                              </span>
                            );
                          }
                          return (
                            <>
                              {ord.flowStageIndex < activeRule.flowSteps.length - 1 && (
                                <ActionButton
                                  variant="approve"
                                  size="xs"
                                  onClick={() => {
                                    const res = advanceFinanceOrderFlow(ord.id, {
                                      otpCode: ord.deliveryOtp,
                                    });
                                    if (!res.ok) {
                                      onNotify(res.error || 'Could not advance order.');
                                      return false;
                                    }
                                    onNotify(`Advanced #${ord.id} flow stage.`);
                                  }}
                                >
                                  {ord.flowStageIndex === 0 ? 'Accept Order →' : 'Next Flow Step →'}
                                </ActionButton>
                              )}
                              {!decisionInfo.isCompleted && (
                                <ActionButton
                                  variant="delete"
                                  size="xs"
                                  onClick={() => {
                                    cancelFinanceOrder({
                                      orderId: ord.id,
                                      cancelledBy: 'admin',
                                      reason: 'Cancelled by Admin',
                                    });
                                    onNotify(`Cancelled order #${ord.id} and notified customer status.`);
                                  }}
                                >
                                  Cancel Order
                                </ActionButton>
                              )}
                            </>
                          );
                        })()}
                        {isHeld && (
                          <>
                            <ActionButton
                              variant="approve"
                              size="xs"
                              onClick={() => {
                                const res = releaseHoldOrderToWorkerWallet(ord.id);
                                if (!res.ok) {
                                  onNotify(res.error || 'Complaint active.');
                                  return false;
                                }
                                onNotify(`Released hold for #${ord.id} to Worker Wallet.`);
                              }}
                            >
                              Release Hold
                            </ActionButton>
                            <ActionButton
                              variant={ord.hasComplaint ? 'save' : 'delete'}
                              size="xs"
                              onClick={() => {
                                toggleOrderComplaint(ord.id, !ord.hasComplaint);
                                onNotify(
                                  ord.hasComplaint
                                    ? `Cleared complaint on #${ord.id}.`
                                    : `Complaint flagged on #${ord.id}.`
                                );
                              }}
                            >
                              {ord.hasComplaint ? 'Resolve' : 'Complaint'}
                            </ActionButton>
                          </>
                        )}
                        {!isPaid && !isCash && (
                          <>
                            <ActionButton
                              variant="edit"
                              size="xs"
                              flashSuccess={false}
                              onClick={() => setPayoutModalRef({ kind: 'order', id: ord.id })}
                            >
                              Edit &amp; Partial Pay
                            </ActionButton>
                            {!isHeld && (
                              <ActionButton
                                variant="payout"
                                size="xs"
                                onClick={() => {
                                  const payAmt =
                                    prog.remainingAmount > 0
                                      ? prog.remainingAmount
                                      : prog.workerShareTotal;
                                  const res = payServiceOrderPartialOrFull({
                                    orderId: ord.id,
                                    payAmount: payAmt,
                                  });
                                  if (res.ok) {
                                    onNotify(
                                      `Fully Paid ${formatAmountForCountry(payAmt, ordMeta.currency)} for #${ord.id} to ${ord.partnerName} ✓`
                                    );
                                  }
                                }}
                              >
                                {isPartial
                                  ? `Pay Rem. (${formatAmountForCountry(prog.remainingAmount, ordMeta.currency)})`
                                  : activeServiceTab === 'marketplace'
                                    ? 'Release 3-Day Hold'
                                    : 'Pay Partner'}
                              </ActionButton>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Original | Paid | Remaining & Dated Payment History */}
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
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* Live Partial / Custom Pay Modal for Section 12 */}
        <PayoutPartialPayModal
          target={(() => {
            if (!payoutModalRef) return null;
            if (payoutModalRef.kind === 'order') {
              const o = finance.orders.find((x) => x.id === payoutModalRef.id);
              if (!o) return null;
              const oMeta = resolveCountryMeta({
                countryCode: o.countryCode,
                country: o.orderCountry,
                phone: o.customerPhone,
                city: o.orderCity || o.customerAddress,
              });
              const r = finance.rules[o.serviceId];
              const p = getOrderPayoutProgress(o);
              return {
                title: `Pay ${r.partnerRoleLabel} — #${o.id}`,
                subtitle: `${oMeta.code} (${oMeta.currency}) · ${o.partnerName} · ${o.summary}`,
                amountLabel: 'Worker Share',
                originalAmount: p.originalWorkerShare,
                totalAmount: p.workerShareTotal,
                paidAmount: p.paidAmount,
                remainingAmount: p.remainingAmount,
                history: p.history,
                countryCode: oMeta.code,
                currencyCode: oMeta.currency,
                onEditTotal: (next) => {
                  const res = adminEditFinanceOrderAmount({ orderId: o.id, newWorkerShare: next });
                  if (res.ok) {
                    onNotify(`Updated #${o.id} Share to ${formatAmountForCountry(next, oMeta.currency)}.`);
                  }
                },
                onSubmitPay: (payAmt, allowExceed, note) => {
                  const res = payServiceOrderPartialOrFull({
                    orderId: o.id,
                    payAmount: payAmt,
                    allowExceedTotal: allowExceed,
                    note,
                  });
                  if (res.ok) {
                    onNotify(
                      res.isFullyPaid
                        ? `#${o.id} Fully Paid (${formatAmountForCountry(res.paidNow || payAmt, oMeta.currency)}) ✓`
                        : `Paid ${formatAmountForCountry(res.paidNow || payAmt, oMeta.currency)} on #${o.id} · Remaining: ${formatAmountForCountry(res.remainingAmount || 0, oMeta.currency)}`
                    );
                  }
                  return res;
                },
              };
            }
            if (payoutModalRef.kind === 'withdrawal') {
              const w = finance.withdrawals.find((x) => x.id === payoutModalRef.id);
              if (!w) return null;
              const wMeta = resolveCountryMeta({ countryCode: w.countryCode });
              const wp = getWithdrawalProgress(w);
              return {
                title: `Pay Withdrawal — #${w.id}`,
                subtitle: `${wMeta.code} (${wMeta.currency}) · ${w.partnerName} (${w.providerName}: ${w.accountDetail})`,
                amountLabel: 'Withdrawal',
                originalAmount: wp.originalAmount,
                totalAmount: wp.totalAmount,
                paidAmount: wp.paidAmount,
                remainingAmount: wp.remainingAmount,
                history: wp.history,
                countryCode: wMeta.code,
                currencyCode: wMeta.currency,
                onEditTotal: (next) => {
                  const res = adminEditWithdrawalAmount({ withdrawalId: w.id, newAmount: next });
                  if (res.ok) onNotify(`Updated withdrawal #${w.id} to ${formatAmountForCountry(next, wMeta.currency)}.`);
                },
                onSubmitPay: (payAmt, allowExceed, note) => {
                  const res = payWithdrawalPartialOrFull({
                    withdrawalId: w.id,
                    payAmount: payAmt,
                    allowExceedTotal: allowExceed,
                    note,
                  });
                  if (res.ok) {
                    onNotify(
                      res.isFullyPaid
                        ? `Withdrawal #${w.id} Fully Paid ✓`
                        : `Paid ${formatAmountForCountry(res.paidNow || payAmt, wMeta.currency)} on #${w.id} · Remaining: ${formatAmountForCountry(res.remainingAmount || 0, wMeta.currency)}`
                    );
                  }
                  return res;
                },
              };
            }
            return null;
          })()}
          onClose={() => setPayoutModalRef(null)}
        />
      </div>
    );
  }

  // ==================== MODE A: COMMISSION & PAYMENT SETTINGS (ALL 8 SERVICES + COUNTRY BANKS) ====================
  const filteredTxns = panel.transactions
    .filter((t) => matchesAdminCountryFilter(t, effectiveFinanceCountry))
    .filter((t) => (!dateRange.active ? true : matchesAdminDateFilter(t, dateRange)))
    .filter((t) => (txnMethodFilter === 'all' ? true : t.method === txnMethodFilter));

  const totalPlatformCommission = ALL_SERVICE_IDS.reduce(
    (sum, id) =>
      sum + getServiceFinancialTotals(finance, id, dateFilteredFinOrders).totalEatsCommission,
    0
  );

  return (
    <div className="space-y-5">
      {/* 1. Country-Specific Banks & Mobile Payments Bar */}
      <section className="rounded-xl bg-white border-2 border-blue-400 shadow-sm p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-black flex items-center gap-2">
              <span>{countryPay.flag}</span>
              <span>
                {countryPay.countryName} Payment Accounts ({countryPay.currencyCode}) — Country-Wise Only
              </span>
            </h3>
            <p className="text-xs font-semibold text-slate-700 mt-0.5">
              Banks: <strong>{countryPay.bankNames.join(', ')}</strong> · Mobile Pay:{' '}
              <strong>{countryPay.mobileNames.join(', ')}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              variant="add"
              size="sm"
              onClick={handleLoadCountryBankingDefaults}
            >
              Load {countryPay.countryName} Banks &amp; Mobile Pay
            </ActionButton>
            <ActionButton
              variant="save"
              size="sm"
              onClick={() => {
                if (!companyBankForm.bankName.trim() || !companyBankForm.accountTitle.trim()) {
                  onNotify('Enter Bank Name & Account Title first.');
                  return;
                }
                const saved = upsertCompanyBankAccount({
                  id: countryActiveAccount?.id,
                  countryCode: activeCountryCode,
                  bankName: companyBankForm.bankName,
                  accountTitle: companyBankForm.accountTitle,
                  accountNumber: companyBankForm.accountNumber || companyBankForm.iban,
                  iban: companyBankForm.iban || companyBankForm.accountNumber,
                  branch: countryActiveAccount?.branch || `${countryPay.countryName} Main Branch`,
                  companyName: companyBankForm.companyName || companyBankForm.accountTitle,
                  mobilePayProvider: companyBankForm.mobilePayProvider,
                  mobilePayNumber: companyBankForm.mobilePayNumber,
                  mobilePayNote: companyBankForm.mobilePayNote,
                  status: 'Active',
                  showBankOnAllServices: true,
                  showMobileOnAllServices: Boolean(companyBankForm.mobilePayNumber),
                });
                onNotify(`Account Saved For ${saved.countryName} Only`);
              }}
            >
              Save Bank &amp; Mobile Pay
            </ActionButton>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="font-bold text-slate-900 block">Company Name</span>
            <input
              type="text"
              value={companyBankForm.companyName}
              onChange={(e) => setCompanyBankForm((p) => ({ ...p, companyName: e.target.value }))}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-900 block">
              Bank Name ({countryPay.countryName})
            </span>
            <input
              type="text"
              value={companyBankForm.bankName}
              onChange={(e) => setCompanyBankForm((p) => ({ ...p, bankName: e.target.value }))}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-900 block">Account Title</span>
            <input
              type="text"
              value={companyBankForm.accountTitle}
              onChange={(e) => setCompanyBankForm((p) => ({ ...p, accountTitle: e.target.value }))}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-900 block">Account Number</span>
            <input
              type="text"
              value={companyBankForm.accountNumber}
              onChange={(e) => setCompanyBankForm((p) => ({ ...p, accountNumber: e.target.value }))}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-900 block">IBAN</span>
            <input
              type="text"
              value={companyBankForm.iban}
              onChange={(e) => setCompanyBankForm((p) => ({ ...p, iban: e.target.value }))}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-900 block">
              Mobile Payment Provider ({countryPay.mobileNames.join(' / ')})
            </span>
            <input
              type="text"
              value={companyBankForm.mobilePayProvider}
              onChange={(e) =>
                setCompanyBankForm((p) => ({ ...p, mobilePayProvider: e.target.value }))
              }
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
            />
          </label>
        </div>

        <CompanyPaymentBanner
          variant="light"
          serviceName="Live Customer Preview"
          countryCode={activeCountryCode}
          allowProofUpload={false}
        />
      </section>

      <AdminPaymentProofsPanel onNotify={onNotify} />

      {/* 1a. Payment & Payout Mode Control Across All 8 Services (Auto / Manual) */}
      <section className="rounded-xl bg-white border-2 border-purple-400 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-black flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-purple-600">payments</span>
              <span>Payment &amp; Payout Mode — All 8 Services (Auto / Manual)</span>
            </h3>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              Har service ki payment settlement alag alag Auto ya Manual mode par set karein.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAllServicesControlMode('paymentMode', 'auto');
                onNotify('All 8 Services Payment mode set to AUTO.');
              }}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer"
            >
              All 8 Auto
            </button>
            <button
              type="button"
              onClick={() => {
                setAllServicesControlMode('paymentMode', 'manual');
                onNotify('All 8 Services Payment mode set to MANUAL.');
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-extrabold cursor-pointer"
            >
              All 8 Manual
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {EIGHT_SERVICES_CATALOG.map((svc, idx) => {
            const pMode = getServiceControlModes(panel, svc.id).paymentMode;
            return (
              <div
                key={`fin-pay-mode-${svc.id}`}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-950 truncate">
                    <span className="material-symbols-outlined text-[16px] text-purple-600 shrink-0">
                      {svc.icon}
                    </span>
                    <span className="truncate">
                      {idx + 1}. {svc.label}
                    </span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                      pMode === 'auto'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {pMode}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    aria-pressed={pMode === 'auto'}
                    onClick={() => {
                      setServiceControlMode(svc.id, 'paymentMode', 'auto');
                      onNotify(`${svc.label} Payment mode switched to AUTO.`);
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                      pMode === 'auto'
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    aria-pressed={pMode === 'manual'}
                    onClick={() => {
                      setServiceControlMode(svc.id, 'paymentMode', 'manual');
                      onNotify(`${svc.label} Payment mode switched to MANUAL.`);
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                      pMode === 'manual'
                        ? 'bg-amber-500 border-amber-600 text-slate-950'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-amber-50'
                    }`}
                  >
                    Manual
                  </button>
                </div>
              </div>
            );
          })}
          <AdminPaginationBar
            page={Math.min(txnPage, Math.max(1, Math.ceil(filteredTxns.length / 20)))}
            totalItems={filteredTxns.length}
            pageSize={20}
            itemLabel="transactions"
            onPageChange={setTxnPage}
          />
        </div>
      </section>

      {/* 1b. Admin VAT / Tax (%) Manager Across All 8 Sub-App Cards (0, 1, 2, 3...) */}
      <section className="rounded-xl bg-white border-2 border-amber-400 shadow-sm p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-black flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-amber-600">
                percent
              </span>
              <span>Sub-App VAT / Tax % Control — All 8 Services (Admin Editable)</span>
            </h3>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              Set 0%, 1%, 2%, 3%, 5% or any custom VAT % globally across all 8 sub-app cards or customize each sub-app separately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[0, 1, 2, 3, 5, 10, 15].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setGlobalVatDraft(String(v))}
                className={`px-2.5 py-1 rounded-lg border text-xs font-black cursor-pointer ${
                  sanitizeVatPct(globalVatDraft, -1) === v
                    ? 'bg-amber-500 border-amber-600 text-slate-950'
                    : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-amber-50'
                }`}
              >
                {v}%
              </button>
            ))}
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              value={globalVatDraft}
              onChange={(e) => setGlobalVatDraft(e.target.value)}
              className="w-18 bg-white border-2 border-amber-400 rounded-lg px-2 py-1 text-xs font-black text-black tabular-nums"
            />
            <ActionButton
              variant="save"
              size="xs"
              onClick={() => {
                const nextVat = sanitizeVatPct(globalVatDraft, 0);
                setAllServicesVatPct(nextVat);
                updateTaxiVatPct(nextVat);
                setServiceVatDrafts({});
                onNotify(`Applied ${nextVat}% VAT / Tax to ALL 8 Sub-App Cards!`);
              }}
            >
              Apply to All 8 Sub-Apps
            </ActionButton>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            ...SERVICE_SHORT_TABS.map((t) => ({
              id: t.id as string,
              label: t.shortLabel,
              icon: t.icon,
              currentVat: sanitizeVatPct(finance.rules[t.id]?.vatPct, 5),
              onSaveVat: (nextVat: number) => {
                updateServiceRuleConfig(t.id, { vatPct: nextVat });
                onNotify(`${t.shortLabel} VAT / Tax updated to ${nextVat}%`);
              },
            })),
            {
              id: 'taxi',
              label: '7. TAXI SERVICE',
              icon: 'local_taxi',
              currentVat: sanitizeVatPct(
                resolveTaxiRatesForCountry(
                  taxiFleetRates,
                  selectedCountry.code,
                  selectedCountry.currency
                ).vatPct,
                0
              ),
              onSaveVat: (nextVat: number) => {
                updateTaxiVatPct(nextVat, selectedCountry.code);
                onNotify(`TAXI SERVICE VAT / Tax updated to ${nextVat}%`);
              },
            },
            {
              id: 'delivery',
              label: '8. DELIVERY BOY',
              icon: 'two_wheeler',
              currentVat: sanitizeVatPct(finance.commissionConfigs?.delivery?.vatPct, 0),
              onSaveVat: (nextVat: number) => {
                updateCommissionSettingForService('delivery', { vatPct: nextVat });
                onNotify(`DELIVERY BOY VAT / Tax updated to ${nextVat}%`);
              },
            },
          ].map((item) => {
            const draftVal = serviceVatDrafts[item.id] ?? String(item.currentVat);
            const numericDraft = sanitizeVatPct(draftVal, 0);
            return (
              <div
                key={item.id}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 truncate">
                    <span className="material-symbols-outlined text-[16px] text-amber-600">
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-[11px] font-black text-amber-900 shrink-0 tabular-nums">
                    {item.currentVat}%
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {[0, 1, 2, 3, 5].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setServiceVatDrafts((prev) => ({ ...prev, [item.id]: String(pct) }));
                        item.onSaveVat(pct);
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-black border cursor-pointer ${
                        item.currentVat === pct
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-amber-50'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={draftVal}
                    onChange={(e) =>
                      setServiceVatDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-extrabold text-black tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => item.onSaveVat(numericDraft)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                  >
                    Set
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Per-Service Commission Settings Page Selector (All 8 Services) */}
      <section className="rounded-xl bg-white border-2 border-orange-400 shadow-sm p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div>
            <h3 className="text-base font-extrabold text-black">
              8 Services Separate Commission &amp; Payment Settings
            </h3>
            <p className="text-xs font-semibold text-slate-700">
              Paisa pehle EATS me aayega → Har service ka alag Commission % &amp; VAT % edit karein
            </p>
          </div>
          <div className="px-3 py-1 rounded-lg bg-emerald-100 border border-emerald-400 text-xs font-black text-emerald-950">
            Total EATS Commission: {formatPrice(totalPlatformCommission)}
          </div>
        </div>

        {/* Selector Tabs: All 8 Overview OR Individual Service Commission Page */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedServiceId('all')}
            className={`px-3 py-1.5 rounded-lg border-2 text-xs font-extrabold cursor-pointer ${
              selectedServiceId === 'all'
                ? 'bg-black border-black text-white'
                : 'bg-white border-slate-300 text-black hover:bg-slate-100'
            }`}
          >
            All 8 Services Comparison
          </button>
          {SERVICE_SHORT_TABS.map((tab) => {
            const active = selectedServiceId === tab.id;
            const r = finance.rules[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedServiceId(tab.id)}
                className={`px-3 py-1.5 rounded-lg border-2 text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-orange-500 border-orange-600 text-white'
                    : 'bg-white border-slate-300 text-black hover:bg-slate-100'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">{tab.icon}</span>
                <span>
                  {tab.shortLabel} ({r.platformCommissionPct}%)
                </span>
              </button>
            );
          })}
        </div>

        {selectedServiceId === 'all' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {ALL_SERVICE_IDS.map((svcId) => {
              const r = finance.rules[svcId];
              const totals = getServiceFinancialTotals(finance, svcId, dateFilteredFinOrders);
              const svcVat = sanitizeVatPct(r.vatPct, 5);
              return (
                <div
                  key={svcId}
                  className="rounded-xl bg-[#F5F7FA] border-2 border-slate-300 p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-black">{r.serviceTitle}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-400 text-[11px] font-black text-amber-900">
                          VAT {svcVat}%
                        </span>
                        <span className="px-2 py-0.5 rounded bg-orange-100 border border-orange-400 text-xs font-black text-orange-900">
                          {r.platformCommissionPct}% / {r.partnerSharePct}%
                        </span>
                      </div>
                    </div>
                    <div className="text-xs font-bold text-blue-800">
                      Payout: {r.payoutScheduleLabel}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-700">
                      Payment: {r.paymentRuleDescription}
                    </div>
                    <div className="text-[11px] font-bold text-slate-900 pt-1">
                      Collected: {formatPrice(totals.grossTotal)} · EATS:{' '}
                      <span className="text-orange-700">{formatPrice(totals.totalEatsCommission)}</span> ·{' '}
                      {r.partnerRoleLabel}:{' '}
                      <span className="text-emerald-700">{formatPrice(totals.totalPartnerEarning)}</span>
                    </div>
                  </div>
                  <ActionButton
                    variant="edit"
                    size="sm"
                    fullWidth
                    onClick={() => setSelectedServiceId(svcId)}
                    flashSuccess={false}
                  >
                    Edit {r.partnerRoleLabel} Commission, VAT &amp; Payment →
                  </ActionButton>
                </div>
              );
            })}
            {(['taxi', 'delivery'] as const).map((extraKey) => {
              const cfg = getCommissionSettingForService(extraKey, finance);
              const draftVal = extraCommDrafts[extraKey] ?? String(cfg.commissionValue);
              const nextNum = Math.max(0, Math.min(95, Number(draftVal) || 0));
              const isTaxi = extraKey === 'taxi';
              const vatVal = isTaxi
                ? sanitizeVatPct(
                    resolveTaxiRatesForCountry(
                      taxiFleetRates,
                      selectedCountry.code,
                      selectedCountry.currency
                    ).vatPct,
                    0
                  )
                : sanitizeVatPct(finance.commissionConfigs?.delivery?.vatPct, 0);
              return (
                <div
                  key={`comp-${extraKey}`}
                  className="rounded-xl bg-[#F5F7FA] border-2 border-slate-300 p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-black">
                        {isTaxi ? 'Taxi Service' : 'Delivery Boy'}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-400 text-[11px] font-black text-amber-900">
                          VAT {vatVal}%
                        </span>
                        <span className="px-2 py-0.5 rounded bg-orange-100 border border-orange-400 text-xs font-black text-orange-900">
                          {cfg.commissionValue}% / {Math.max(0, 100 - cfg.commissionValue)}%
                        </span>
                      </div>
                    </div>
                    <div className="text-xs font-bold text-blue-800">
                      Payout: {isTaxi ? 'Ride Wallet · Card & Cash' : `Cash Limit ${formatPrice(deliveryStore.settings.cashLimit)}`}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-700">
                      Payment: Auto / Manual Admin Control
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={95}
                      step={0.5}
                      value={draftVal}
                      onChange={(e) =>
                        setExtraCommDrafts((prev) => ({ ...prev, [extraKey]: e.target.value }))
                      }
                      className="w-20 bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-black text-black tabular-nums"
                    />
                    <span className="text-xs font-bold text-slate-700">%</span>
                    <ActionButton
                      variant="save"
                      size="sm"
                      fullWidth
                      onClick={() => {
                        updateCommissionSettingForService(extraKey, {
                          commissionType: 'percentage',
                          commissionValue: nextNum,
                          active: true,
                        });
                        if (extraKey === 'delivery') {
                          updateDeliveryAdminSettings({
                            commissionType: 'percentage',
                            commissionValue: nextNum,
                          });
                        }
                        onNotify(`${cfg.serviceName} Commission updated to ${nextNum}%.`);
                      }}
                    >
                      Save Rate
                    </ActionButton>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <AdminSingleServiceFinanceCard
            key={selectedServiceId}
            serviceId={selectedServiceId}
            onNotify={onNotify}
          />
        )}
      </section>

      {/* 3. Payment Gateway Switches */}
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-950">Payment Gateway Settings</h3>
          <p className="text-xs text-slate-600">
            Toggle Stripe, PayTabs, and Network International live status
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              { key: 'stripe', label: 'Stripe Global Cards & Apple Pay' },
              { key: 'payTabs', label: 'PayTabs UAE & MENA' },
              { key: 'network', label: 'Network International' },
            ] as const
          ).map((gw) => {
            const on = panel.gateways[gw.key];
            return (
              <button
                key={gw.key}
                type="button"
                onClick={() => {
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    gateways: { ...prev.gateways, [gw.key]: !on },
                  }));
                  onNotify(`${gw.label} turned ${!on ? 'ON' : 'OFF'}.`);
                }}
                className={`p-3 rounded-lg border-2 text-left cursor-pointer ${
                  on
                    ? 'bg-emerald-50 border-emerald-400 text-slate-950'
                    : 'bg-red-50 border-red-400 text-red-800'
                }`}
              >
                <div className="text-xs font-bold">{gw.label}</div>
                <div className={`text-[11px] font-bold mt-1 ${on ? 'text-emerald-700' : 'text-red-700'}`}>
                  {on ? 'ON · Accepting Payments' : 'OFF'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Transactions & Refunds */}
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-950">
            Transactions &amp; Refund Requests ({filteredTxns.length})
          </h3>
          <select
            value={txnMethodFilter}
            onChange={(e) => setTxnMethodFilter(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-900"
          >
            <option value="all">All Methods (Card, Cash, Wallet, Apple Pay)</option>
            <option value="Card">Card</option>
            <option value="Cash">Cash</option>
            <option value="Wallet">Wallet</option>
            <option value="Apple Pay">Apple Pay</option>
          </select>
        </div>

        <div className="space-y-2">
          {filteredTxns
            .slice(
              (Math.min(txnPage, Math.max(1, Math.ceil(filteredTxns.length / 20))) - 1) * 20,
              Math.min(txnPage, Math.max(1, Math.ceil(filteredTxns.length / 20))) * 20
            )
            .map((txn) => {
            const origAmt = txn.originalAmount ?? txn.amount;
            const paidAmt =
              typeof txn.paidAmount === 'number'
                ? txn.paidAmount
                : txn.status === 'Paid'
                  ? txn.amount
                  : 0;
            const remAmt =
              typeof txn.remainingAmount === 'number'
                ? txn.remainingAmount
                : Math.max(0, Math.round((txn.amount - paidAmt) * 100) / 100);
            const isFullyPaid = txn.status === 'Paid' && remAmt <= 0;
            const isPartial = txn.status === 'Partially Paid' || (paidAmt > 0 && remAmt > 0);
            const history = Array.isArray(txn.paymentHistory) ? txn.paymentHistory : [];
            const txnMeta = resolveCountryMeta({ countryCode: txn.countryCode });

            return (
              <div
                key={txn.id}
                className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3 space-y-2 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-950 flex flex-wrap items-center gap-1.5">
                      <span>#{txn.id} · {txn.userOrProvider} ({txn.type})</span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-800">
                        <CountryFlagBadge code={txnMeta.code} flag={txnMeta.flag} name={txnMeta.name} size={11} />
                        <span>{txnMeta.code} · {txnMeta.currency}</span>
                      </span>
                    </div>
                    <div className="text-slate-600">
                      {txn.method} · {txn.serviceId.toUpperCase()} · {txn.date} · Commission:{' '}
                      {formatAmountForCountry(txn.commissionAmount, txnMeta.currency)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <InlineEditableAmount
                      value={txn.amount}
                      valueClassName="font-bold text-orange-700"
                      countryCode={txnMeta.code}
                      currencyCode={txnMeta.currency}
                      onSave={(next) => {
                        const nextRem = Math.max(0, Math.round((next - paidAmt) * 100) / 100);
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          transactions: prev.transactions.map((item) =>
                            item.id === txn.id
                              ? {
                                  ...item,
                                  originalAmount: item.originalAmount ?? item.amount,
                                  amount: next,
                                  paidAmount: paidAmt,
                                  remainingAmount: nextRem,
                                  status:
                                    paidAmt > 0
                                      ? nextRem <= 0
                                        ? 'Paid'
                                        : 'Partially Paid'
                                      : item.status,
                                }
                              : item
                          ),
                        }));
                        onNotify(`Updated transaction #${txn.id} amount to ${formatAmountForCountry(next, txnMeta.currency)}.`);
                      }}
                    />
                    <span
                      className={`font-bold ${
                        isFullyPaid || txn.status === 'Refunded'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {isFullyPaid ? 'Fully Paid ✓' : isPartial ? 'Partially Paid' : txn.status}
                    </span>
                    {!isFullyPaid && txn.status !== 'Refunded' && (
                      <ActionButton
                        variant="edit"
                        size="xs"
                        flashSuccess={false}
                        onClick={() => setPayoutModalRef({ kind: 'transaction', id: txn.id })}
                      >
                        Edit / Partial Pay
                      </ActionButton>
                    )}
                  </div>
                </div>
                <PayoutProgressAndHistoryBlock
                  compact
                  originalAmount={origAmt}
                  currentTotal={txn.amount}
                  paidAmount={paidAmt}
                  remainingAmount={remAmt}
                  isFullyPaid={isFullyPaid}
                  isPartiallyPaid={isPartial}
                  history={history}
                  countryCode={txnMeta.code}
                  currencyCode={txnMeta.currency}
                />
              </div>
            );
          })}
        </div>
      </section>

      <PayoutPartialPayModal
        target={(() => {
          if (!payoutModalRef || payoutModalRef.kind !== 'transaction') return null;
          const t = panel.transactions.find((x) => x.id === payoutModalRef.id);
          if (!t) return null;
          const tMeta = resolveCountryMeta({ countryCode: t.countryCode });
          const origAmt = t.originalAmount ?? t.amount;
          const paidAmt =
            typeof t.paidAmount === 'number' ? t.paidAmount : t.status === 'Paid' ? t.amount : 0;
          const remAmt =
            typeof t.remainingAmount === 'number'
              ? t.remainingAmount
              : Math.max(0, Math.round((t.amount - paidAmt) * 100) / 100);
          return {
            title: `Pay / Settle Transaction #${t.id}`,
            subtitle: `${tMeta.code} (${tMeta.currency}) · ${t.userOrProvider} · ${t.serviceId.toUpperCase()} (${t.type})`,
            amountLabel: 'Total Amount',
            originalAmount: origAmt,
            totalAmount: t.amount,
            paidAmount: paidAmt,
            remainingAmount: remAmt,
            history: Array.isArray(t.paymentHistory) ? t.paymentHistory : [],
            countryCode: tMeta.code,
            currencyCode: tMeta.currency,
            onEditTotal: (next) => {
              const nextRem = Math.max(0, Math.round((next - paidAmt) * 100) / 100);
              updateSuperAdminState((prev) => ({
                ...prev,
                transactions: prev.transactions.map((item) =>
                  item.id === t.id
                    ? {
                        ...item,
                        originalAmount: item.originalAmount ?? item.amount,
                        amount: next,
                        paidAmount: paidAmt,
                        remainingAmount: nextRem,
                      }
                    : item
                ),
              }));
              onNotify(`Updated #${t.id} amount to ${formatAmountForCountry(next, tMeta.currency)}.`);
            },
            onSubmitPay: (payAmt, allowExceed, note) => {
              const maxAllowed = remAmt > 0 ? remAmt : t.amount;
              if (payAmt > maxAllowed && !allowExceed) {
                return { ok: false, requiresWarning: true };
              }
              const nextPaid = Math.round((paidAmt + payAmt) * 100) / 100;
              const nextTotal = allowExceed && nextPaid > t.amount ? nextPaid : t.amount;
              const nextRem = Math.max(0, Math.round((nextTotal - nextPaid) * 100) / 100);
              const fullyPaid = nextRem <= 0;
              const dateStr = new Date().toLocaleString([], {
                year: 'numeric',
                month: 'short',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              });
              updateSuperAdminState((prev) => ({
                ...prev,
                transactions: prev.transactions.map((item) =>
                  item.id === t.id
                    ? {
                        ...item,
                        originalAmount: item.originalAmount ?? item.amount,
                        amount: nextTotal,
                        paidAmount: nextPaid,
                        remainingAmount: nextRem,
                        status: fullyPaid ? 'Paid' : 'Partially Paid',
                        paymentHistory: [
                          {
                            id: `TXN-PAY-${t.id}-${Date.now()}`,
                            date: dateStr,
                            originalAmount: origAmt,
                            paidAmount: payAmt,
                            remainingAmount: nextRem,
                            note:
                              note ||
                              (fullyPaid
                                ? 'Fully Paid'
                                : `Partial Payment (${payAmt} paid, ${nextRem} remaining)`),
                          },
                          ...(item.paymentHistory || []),
                        ],
                      }
                    : item
                ),
              }));
              onNotify(
                fullyPaid
                  ? `#${t.id} Fully Paid ✓`
                  : `Paid ${formatAmountForCountry(payAmt, tMeta.currency)} on #${t.id} · Remaining: ${formatAmountForCountry(nextRem, tMeta.currency)}`
              );
              return { ok: true };
            },
          };
        })()}
        onClose={() => setPayoutModalRef(null)}
      />
    </div>
  );
}
