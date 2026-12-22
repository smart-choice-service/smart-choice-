import React, { useEffect, useMemo, useState } from 'react';
import {
  type AdminPaymentPrepMode,
  type AdminPayoutPrepSchedule,
  type CountryPayoutRailId,
  type PaymentBusinessCountryCode,
  type PaymentGatewayProviderId,
  useAdminPaymentPrepSettings,
  useSuperAdminPanel,
} from '../../utils/adminPanelStore';
import { getPartnerAccounts } from '../../utils/authStorage';
import {
  getAdminOrderPaymentMethod,
  getOrderBalanceToPay,
  getOrderPayoutProgress,
  isCashPaymentMethod,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import { AdminBalanceVisibilityControlCard } from './AdminBalanceVisibilityControlCard';
import { AdminPaginationBar } from './AdminPaginationBar';

interface AdminSectionPaymentSettingsProps {
  onNotify: (msg: string) => void;
  onJumpToSection?: (tab: string) => void;
}

interface ProviderOptionMeta {
  id: PaymentGatewayProviderId;
  countryCode: PaymentBusinessCountryCode;
  name: string;
  badge: string;
  statusLabel: string;
  description: string;
  methods: string[];
  payoutNote: string;
  placeholderText: string;
}

const COUNTRY_GATEWAY_PROVIDERS: Record<PaymentBusinessCountryCode, ProviderOptionMeta[]> = {
  PK: [
    {
      id: 'paymob_pk',
      countryCode: 'PK',
      name: 'Paymob Pakistan',
      badge: 'Primary Choice · Split Payments',
      statusLabel: 'Not Connected',
      description:
        'SBP-regulated gateway supporting Marketplace split payments (commission vs partner share), local & eligible international Visa/Mastercard, PayPak, JazzCash, and Easypaisa.',
      methods: ['Visa / Mastercard', 'PayPak', 'JazzCash', 'Easypaisa'],
      payoutNote: 'Supports native Split Amount routing & Pakistan PKR bank/wallet payouts (subject to KYB).',
      placeholderText: 'Connect Paymob Pakistan later to enable online payment',
    },
    {
      id: 'safepay_pk',
      countryCode: 'PK',
      name: 'Safepay Pakistan',
      badge: '2nd Option · Raast Payouts',
      statusLabel: 'Not Connected',
      description:
        'SBP-licensed PSP/PSO for modern Pakistani card & mobile wallet checkouts plus Raastwire instant IBAN payouts.',
      methods: ['Visa / Mastercard', 'JazzCash', 'Easypaisa', 'Bank / Raast'],
      payoutNote: 'Supports instant PKR disbursements via Raastwire API for Pakistani IBANs/wallets.',
      placeholderText: 'Connect Safepay Pakistan later to enable online payment',
    },
  ],
  AE: [
    {
      id: 'stripe_ae',
      countryCode: 'AE',
      name: 'Stripe UAE',
      badge: 'Primary Choice · UAE',
      statusLabel: 'Not Connected',
      description:
        'Global cards, Apple Pay, and multi-currency international customer checkout for UAE Trade License entities.',
      methods: ['Visa / Mastercard', 'Apple Pay', 'Multi-Currency Cards'],
      payoutNote: 'Supports UAE AED corporate settlement & eligible Stripe Connect payouts.',
      placeholderText: 'Connect Stripe later to enable online payment',
    },
    {
      id: 'paytabs_ae',
      countryCode: 'AE',
      name: 'PayTabs UAE',
      badge: 'MENA Regional Option',
      statusLabel: 'Not Connected',
      description:
        'Regional UAE & GCC payment orchestrator supporting AED settlement, Apple Pay, and international cards.',
      methods: ['Visa / Mastercard', 'Apple Pay', 'GCC Cards'],
      payoutNote: 'Settles to UAE corporate AED IBAN on approved merchant schedule.',
      placeholderText: 'Connect PayTabs UAE later to enable online payment',
    },
    {
      id: 'network_ae',
      countryCode: 'AE',
      name: 'Network International (N-Genius)',
      badge: 'UAE Acquirer Option',
      statusLabel: 'Not Connected',
      description:
        'Direct UAE bank acquiring for cards and Apple Pay under UAE entity KYB.',
      methods: ['Visa / Mastercard', 'Apple Pay'],
      payoutNote: 'Settles directly to UAE corporate ENBD / local IBAN.',
      placeholderText: 'Connect Network International later to enable online payment',
    },
  ],
};

const COUNTRY_CURRENCIES: Record<PaymentBusinessCountryCode, string[]> = {
  PK: ['PKR', 'USD', 'GBP', 'EUR'],
  AE: ['AED', 'USD', 'EUR', 'GBP'],
};

const PAYOUT_RAIL_OPTIONS: Record<
  PaymentBusinessCountryCode,
  Array<{ id: CountryPayoutRailId; label: string; note: string }>
> = {
  PK: [
    {
      id: 'PAYMOB_SPLIT_PK',
      label: 'Paymob Pakistan Split Settlement (PKR)',
      note: 'Automatic platform commission split + partner settlement once Paymob KYB is live.',
    },
    {
      id: 'PK_IBAN_RAAST',
      label: 'Pakistan Bank IBAN / Raast Instant (PKR)',
      note: 'Disbursements to Pakistani partner IBANs via Safepay Raastwire or corporate bank.',
    },
    {
      id: 'JAZZCASH_EASYPAISA_BULK',
      label: 'JazzCash / Easypaisa Partner Wallet (PKR)',
      note: 'Direct domestic PKR disbursements to verified Pakistani partner mobile wallets.',
    },
    {
      id: 'PAYONEER_CROSS_BORDER',
      label: 'Payoneer Business (Cross-Border Only — Limited)',
      note: 'Optional cross-border rail only where Payoneer Business underwriting approves. Does NOT support domestic PKR checkout or all 195 countries.',
    },
  ],
  AE: [
    {
      id: 'UAE_IBAN',
      label: 'UAE Corporate Bank IBAN Transfer (AED)',
      note: 'Standard AED IBAN payout to verified UAE partners and riders.',
    },
    {
      id: 'STRIPE_CONNECT_AE',
      label: 'Stripe Connect Express / Custom (Eligible Corridors)',
      note: 'Automated split & payouts for approved UAE/Stripe-supported partners only.',
    },
  ],
};

function formatCountryMoney(amount: number, currency: 'AED' | 'PKR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${currency} ${safe.toLocaleString(undefined, {
    minimumFractionDigits: currency === 'PKR' ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export const AdminSectionPaymentSettings: React.FC<AdminSectionPaymentSettingsProps> = ({
  onNotify,
  onJumpToSection,
}) => {
  const [settings, updateSettings, updateCountryProfile, resetSettings] =
    useAdminPaymentPrepSettings();
  const finance = useServiceFinance();
  const { panel } = useSuperAdminPanel();

  const [activeCountry, setActiveCountry] = useState<PaymentBusinessCountryCode>(
    settings.selectedCountryCode || 'PK'
  );
  const [viewTab, setViewTab] = useState<'settings' | 'records'>('settings');
  const [recordsScope, setRecordsScope] = useState<'PK' | 'AE' | 'ALL'>(
    settings.selectedCountryCode || 'PK'
  );

  const countryProfile = settings.countries[activeCountry];

  const [businessEntityName, setBusinessEntityName] = useState(countryProfile.businessEntityName);
  const [registrationTypeLabel, setRegistrationTypeLabel] = useState(
    countryProfile.registrationTypeLabel
  );
  const [selectedProvider, setSelectedProvider] = useState<PaymentGatewayProviderId>(
    countryProfile.selectedProvider
  );
  const [supportedCurrencies, setSupportedCurrencies] = useState<string[]>(
    countryProfile.supportedCurrencies
  );
  const [internationalCardsEnabled, setInternationalCardsEnabled] = useState<boolean>(
    countryProfile.internationalCardsEnabled
  );
  const [paymentMode, setPaymentMode] = useState<AdminPaymentPrepMode>(countryProfile.paymentMode);
  const [onlinePaymentEnabled, setOnlinePaymentEnabled] = useState<boolean>(
    countryProfile.onlinePaymentEnabled
  );
  const [methodsDraft, setMethodsDraft] = useState(countryProfile.enabledCustomerMethods);
  const [commissionInput, setCommissionInput] = useState<string>(
    String(countryProfile.commissionPct)
  );
  const [payoutSchedule, setPayoutSchedule] = useState<AdminPayoutPrepSchedule>(
    countryProfile.payoutSchedule
  );
  const [minPayoutInput, setMinPayoutInput] = useState<string>(
    String(countryProfile.minPayoutAmount)
  );
  const [payoutHoldHours, setPayoutHoldHours] = useState<number>(countryProfile.payoutHoldHours);
  const [payoutRail, setPayoutRail] = useState<CountryPayoutRailId>(countryProfile.payoutRail);
  const [autoDeductCashCommission, setAutoDeductCashCommission] = useState<boolean>(
    countryProfile.autoDeductCashCommission
  );
  const [ordersPage, setOrdersPage] = useState(1);
  const [providersPage, setProvidersPage] = useState(1);

  useEffect(() => {
    setOrdersPage(1);
    setProvidersPage(1);
  }, [recordsScope]);

  useEffect(() => {
    const p = settings.countries[activeCountry];
    setBusinessEntityName(p.businessEntityName);
    setRegistrationTypeLabel(p.registrationTypeLabel);
    setSelectedProvider(p.selectedProvider);
    setSupportedCurrencies(p.supportedCurrencies);
    setInternationalCardsEnabled(p.internationalCardsEnabled);
    setPaymentMode(p.paymentMode);
    setOnlinePaymentEnabled(p.onlinePaymentEnabled);
    setMethodsDraft(p.enabledCustomerMethods);
    setCommissionInput(String(p.commissionPct));
    setPayoutSchedule(p.payoutSchedule);
    setMinPayoutInput(String(p.minPayoutAmount));
    setPayoutHoldHours(p.payoutHoldHours);
    setPayoutRail(p.payoutRail);
    setAutoDeductCashCommission(p.autoDeductCashCommission);
  }, [activeCountry, settings]);

  const providersForActiveCountry = COUNTRY_GATEWAY_PROVIDERS[activeCountry];
  const selectedProviderMeta =
    providersForActiveCountry.find((p) => p.id === selectedProvider) || providersForActiveCountry[0];

  const handleSelectCountry = (code: PaymentBusinessCountryCode) => {
    setActiveCountry(code);
    setRecordsScope(code);
    updateSettings({ selectedCountryCode: code });
  };

  const handleSelectProvider = (providerId: PaymentGatewayProviderId) => {
    setSelectedProvider(providerId);
    const nextRail: CountryPayoutRailId | undefined =
      providerId === 'paymob_pk'
        ? 'PAYMOB_SPLIT_PK'
        : providerId === 'safepay_pk'
          ? 'PK_IBAN_RAAST'
          : undefined;
    if (nextRail) setPayoutRail(nextRail);
    updateCountryProfile(activeCountry, {
      selectedProvider: providerId,
      ...(nextRail ? { payoutRail: nextRail } : {}),
    });
    const meta = providersForActiveCountry.find((p) => p.id === providerId);
    onNotify(
      `${countryProfile.countryName} gateway preference set to ${meta?.name || providerId} (Not Connected — UI prep only).`
    );
  };

  const handleToggleOnlinePayment = () => {
    const nextVal = !onlinePaymentEnabled;
    setOnlinePaymentEnabled(nextVal);
    updateCountryProfile(activeCountry, { onlinePaymentEnabled: nextVal });
    onNotify(
      nextVal
        ? `${countryProfile.countryName} Online Payment UI preference set ON (${selectedProviderMeta.name} not connected yet — Cash on Delivery stays active).`
        : `${countryProfile.countryName} Online Payment is OFF — Cash on Delivery remains active.`
    );
  };

  const handleTogglePaymentMode = (nextMode: AdminPaymentPrepMode) => {
    setPaymentMode(nextMode);
    updateCountryProfile(activeCountry, { paymentMode: nextMode });
    onNotify(
      nextMode === 'LIVE'
        ? `${countryProfile.countryName} Payment Mode preview set to LIVE (${selectedProviderMeta.name} Not Connected — no live charges active).`
        : `${countryProfile.countryName} Payment Mode set to TEST.`
    );
  };

  const handleToggleCurrency = (curr: string) => {
    if (curr === countryProfile.primaryCurrency) return;
    setSupportedCurrencies((prev) =>
      prev.includes(curr) ? prev.filter((c) => c !== curr) : [...prev, curr]
    );
  };

  const handleSaveCountrySettings = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPct = Number(commissionInput);
    const safePct = Number.isFinite(parsedPct)
      ? Math.min(100, Math.max(0, Number(parsedPct.toFixed(2))))
      : countryProfile.commissionPct;

    const parsedMinPayout = Number(minPayoutInput);
    const safeMinPayout = Number.isFinite(parsedMinPayout)
      ? Math.max(0, Number(parsedMinPayout.toFixed(2)))
      : countryProfile.minPayoutAmount;

    updateCountryProfile(activeCountry, {
      businessEntityName: businessEntityName.trim() || countryProfile.businessEntityName,
      registrationTypeLabel: registrationTypeLabel.trim() || countryProfile.registrationTypeLabel,
      selectedProvider,
      supportedCurrencies,
      internationalCardsEnabled,
      paymentMode,
      onlinePaymentEnabled,
      enabledCustomerMethods: { ...methodsDraft, cod: true },
      commissionPct: safePct,
      payoutSchedule,
      minPayoutAmount: safeMinPayout,
      payoutHoldHours,
      payoutRail,
      autoDeductCashCommission,
    });

    setCommissionInput(String(safePct));
    setMinPayoutInput(String(safeMinPayout));
    onNotify(
      `${countryProfile.countryFlag} ${countryProfile.countryName} Payment Settings saved (UI preparation only — Cash on Delivery remains active).`
    );
  };

  const handleResetDefaults = () => {
    resetSettings();
    onNotify(
      'UAE and Pakistan Payment Settings reset to safe defaults (Online Payment OFF, TEST mode, Cash on Delivery active).'
    );
  };

  // Country-filtered Commission Records & Partner Payout Tracking (read-only from existing stores)
  const partnerAccounts = useMemo(() => getPartnerAccounts(), []);

  const filteredOrders = useMemo(() => {
    return finance.orders
      .filter((o) => {
        if (o.bookingStatus === 'cancelled') return false;
        const code = String(o.countryCode || 'AE').trim().toUpperCase();
        if (recordsScope === 'ALL') return code === 'AE' || code === 'PK';
        return code === recordsScope;
      });
  }, [finance.orders, recordsScope]);

  const filteredProviders = useMemo(() => {
    const mergedMap = new Map<
      string,
      {
        id: string;
        name: string;
        serviceId: string;
        countryCode: string;
        status: string;
        pendingPayout: number;
        paidTotal: number;
        commissionPct: number;
        payoutDestination: string;
      }
    >();

    for (const p of panel.providers) {
      const code = String(p.countryCode || 'AE').trim().toUpperCase();
      if (recordsScope !== 'ALL' && code !== recordsScope) continue;
      if (recordsScope === 'ALL' && code !== 'AE' && code !== 'PK') continue;
      const dest = p.registrationProfile?.bankDetails?.iban
        ? `${p.registrationProfile.bankDetails.bankName || 'Bank'} (${p.registrationProfile.bankDetails.iban})`
        : p.registrationProfile?.mobilePaymentNumber
          ? `${p.registrationProfile.mobilePaymentMethod || 'Mobile Wallet'} (${p.registrationProfile.mobilePaymentNumber})`
          : code === 'PK'
            ? 'PKR Bank IBAN / JazzCash / Easypaisa'
            : 'UAE IBAN / Partner Wallet';

      mergedMap.set(p.id, {
        id: p.id,
        name: p.name,
        serviceId: p.serviceId,
        countryCode: code,
        status: p.payoutHeld ? 'On Hold' : p.status,
        pendingPayout: Number(p.pendingPayout || 0),
        paidTotal: Number(p.payoutPaidTotal || 0),
        commissionPct: Number(p.commissionPct ?? settings.countries[code === 'PK' ? 'PK' : 'AE'].commissionPct),
        payoutDestination: dest,
      });
    }

    for (const acc of partnerAccounts) {
      const code = String(acc.countryCode || 'AE').trim().toUpperCase();
      if (recordsScope !== 'ALL' && code !== recordsScope) continue;
      if (recordsScope === 'ALL' && code !== 'AE' && code !== 'PK') continue;
      if (mergedMap.has(acc.id)) continue;
      const rp = acc.registrationProfile;
      const dest = rp?.bankDetails?.iban
        ? `${rp.bankDetails.bankName || 'Bank'} (${rp.bankDetails.iban})`
        : rp?.mobilePaymentNumber
          ? `${rp.mobilePaymentMethod || 'Wallet'} (${rp.mobilePaymentNumber})`
          : code === 'PK'
            ? 'PKR Bank / Raast / Wallet'
            : 'UAE IBAN / Partner Wallet';

      mergedMap.set(acc.id, {
        id: acc.id,
        name: rp?.businessName || acc.name,
        serviceId: acc.serviceId,
        countryCode: code,
        status: acc.approvalStatus || 'pending',
        pendingPayout: 0,
        paidTotal: 0,
        commissionPct: settings.countries[code === 'PK' ? 'PK' : 'AE'].commissionPct,
        payoutDestination: dest,
      });
    }

    // Aggregate order earnings & payouts per partner ID/name
    for (const ord of finance.orders) {
      const code = String(ord.countryCode || 'AE').trim().toUpperCase();
      if (recordsScope !== 'ALL' && code !== recordsScope) continue;
      if (recordsScope === 'ALL' && code !== 'AE' && code !== 'PK') continue;
      if (ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded') continue;

      const existing = mergedMap.get(ord.partnerId);
      const prog = getOrderPayoutProgress(ord);
      if (existing) {
        existing.pendingPayout = Number((existing.pendingPayout + prog.remainingAmount).toFixed(2));
        existing.paidTotal = Number((existing.paidTotal + prog.paidAmount).toFixed(2));
      }
    }

    return Array.from(mergedMap.values()).slice(0, 25);
  }, [finance.orders, panel.providers, partnerAccounts, recordsScope, settings.countries]);

  const financeSummaryByCountry = useMemo(() => {
    const calc = (code: PaymentBusinessCountryCode) => {
      const orders = finance.orders.filter(
        (o) =>
          String(o.countryCode || 'AE').trim().toUpperCase() === code &&
          o.bookingStatus !== 'cancelled' &&
          o.payoutStatus !== 'Refunded'
      );
      const gross = orders.reduce((sum, o) => sum + (o.amount || 0), 0);
      const commission = orders.reduce((sum, o) => sum + (o.eatsCommissionAmount || 0), 0);
      const pendingPayout = orders
        .filter((o) => o.payoutStatus !== 'Paid to Bank' && !isCashPaymentMethod(o.paymentMethod))
        .reduce((sum, o) => sum + getOrderPayoutProgress(o).remainingAmount, 0);
      const paidPayout = orders.reduce((sum, o) => sum + getOrderPayoutProgress(o).paidAmount, 0);
      const codOrders = orders.filter((o) => isCashPaymentMethod(o.paymentMethod)).length;
      const udhaarTotal = Object.values(finance.udhaarAccounts || {})
        .filter((u) => {
          const matchedOrder = orders.find(
            (o) => o.partnerId === u.partnerId || o.partnerName === u.partnerName
          );
          return Boolean(matchedOrder) || (code === 'AE' && !orders.length);
        })
        .reduce((sum, u) => sum + (u.udhaarBalance || 0), 0);

      return {
        orderCount: orders.length,
        codOrders,
        gross,
        commission,
        pendingPayout,
        paidPayout,
        udhaarTotal,
      };
    };

    return {
      AE: calc('AE'),
      PK: calc('PK'),
    };
  }, [finance.orders, finance.udhaarAccounts]);

  const activeSummary =
    recordsScope === 'AE' ? financeSummaryByCountry.AE : financeSummaryByCountry.PK;
  const activeCurrency: 'AED' | 'PKR' = recordsScope === 'AE' ? 'AED' : 'PKR';

  return (
    <div className="space-y-5">
      {/* Top Dark Header with Country Isolation & View Switch */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0a122a] via-[#131d3d] to-[#1e293b] text-white p-5 shadow-md space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-[10px] font-black uppercase tracking-wider">
                COD / Cash Active (UAE &amp; Pakistan)
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-black uppercase tracking-wider">
                {countryProfile.countryName} Gateway: Not Connected
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/20 text-slate-200 text-[10px] font-black uppercase tracking-wider">
                Phase 1 · UI Preparation Only
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-2">
              <span className="material-symbols-outlined text-orange-400 text-[24px]">
                credit_card
              </span>
              <span>Payment Settings — UAE &amp; Pakistan</span>
            </h2>
            <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
              Separate business and payment setup for <strong className="text-white">UAE (AED)</strong>{' '}
              and <strong className="text-white">Pakistan (PKR)</strong>.{' '}
              <strong className="text-emerald-300">Cash on Delivery / Cash Payment</strong> stays active
              in both countries; no live keys, API calls, or checkout changes are active.
            </p>
            {onJumpToSection && (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onJumpToSection('company-accounts')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                >
                  <span className="material-symbols-outlined text-[16px]">account_balance</span>
                  <span>Manage Company Bank Accounts (Add / Edit / Delete)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToSection('wallet-topups')}
                  className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                >
                  <span className="material-symbols-outlined text-[16px]">account_balance_wallet</span>
                  <span>Wallet Top-up Requests (Approve / Reject)</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onJumpToSection && (
              <button
                type="button"
                onClick={() => onJumpToSection('payouts')}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white cursor-pointer"
              >
                Service Payouts →
              </button>
            )}
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Reset Safe Defaults
            </button>
          </div>
        </div>

        {/* Separate Country Business Switcher (Pakistan vs UAE) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(['PK', 'AE'] as PaymentBusinessCountryCode[]).map((code) => {
            const prof = settings.countries[code];
            const isSelected = activeCountry === code;
            const provName =
              COUNTRY_GATEWAY_PROVIDERS[code].find((p) => p.id === prof.selectedProvider)?.name ||
              prof.selectedProvider;
            return (
              <button
                key={code}
                type="button"
                onClick={() => handleSelectCountry(code)}
                className={`text-left rounded-xl p-3.5 border-2 transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-white/15 border-orange-400 shadow-sm'
                    : 'bg-white/5 border-white/10 hover:bg-white/10'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg">{prof.countryFlag}</span>
                    <span className="text-sm font-black text-white">
                      {prof.countryName} ({prof.primaryCurrency})
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 text-[10px] font-black">
                      COD Active
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    Provider: <strong className="text-white">{provName}</strong> ·{' '}
                    <span className="text-amber-300 font-bold">Not Connected</span>
                  </div>
                </div>
                <div className="shrink-0 text-right space-y-1">
                  <div className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-900/70 text-slate-200">
                    {prof.paymentMode} · {prof.onlinePaymentEnabled ? 'ON (Prep)' : 'OFF'}
                  </div>
                  <div className="text-[11px] font-bold text-orange-300">
                    {prof.commissionPct}% Comm
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Placeholder Notice Bar + Internal View Switch */}
        <div className="rounded-xl bg-amber-500/15 border border-amber-300/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-amber-300 text-[20px]">info</span>
            <p className="text-xs sm:text-sm font-extrabold text-amber-100">
              {activeCountry === 'AE'
                ? 'Connect Stripe later to enable online payment'
                : `${selectedProviderMeta.placeholderText} (Checkout remains Cash on Delivery)`}
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-950/60 border border-white/15 p-1 gap-1">
            <button
              type="button"
              onClick={() => setViewTab('settings')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                viewTab === 'settings' ? 'bg-orange-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Country Settings ({activeCountry})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('records')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                viewTab === 'records' ? 'bg-orange-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Commission &amp; Payout Tracking
            </button>
          </div>
        </div>
      </section>

      <AdminBalanceVisibilityControlCard onNotify={onNotify} />

      {viewTab === 'settings' ? (
        <form onSubmit={handleSaveCountrySettings} className="space-y-5">
          {/* Business Entity + Gateway Status + Mode + Online Payment Toggle */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {/* Business Profile */}
            <section className="rounded-2xl bg-white border-2 border-slate-200 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Separate Business
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[11px] font-black">
                  {countryProfile.countryFlag} {countryProfile.countryCode} · {countryProfile.primaryCurrency}
                </span>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="payment-business-entity"
                  className="block text-[11px] font-extrabold text-slate-700"
                >
                  Registered Business Entity ({countryProfile.countryName})
                </label>
                <input
                  id="payment-business-entity"
                  type="text"
                  value={businessEntityName}
                  onChange={(e) => setBusinessEntityName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 bg-slate-50 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="payment-business-reg"
                  className="block text-[11px] font-extrabold text-slate-700"
                >
                  Registration &amp; Bank Scope
                </label>
                <input
                  id="payment-business-reg"
                  type="text"
                  value={registrationTypeLabel}
                  onChange={(e) => setRegistrationTypeLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </section>

            {/* Gateway Status */}
            <section className="rounded-2xl bg-white border-2 border-slate-200 p-4 shadow-xs flex flex-col justify-between space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Gateway Status
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-black">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    Not Connected
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-950">{selectedProviderMeta.name}</h3>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {selectedProviderMeta.placeholderText}. No live secret keys configured.
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-extrabold text-emerald-900 flex items-center justify-between">
                <span>Cash on Delivery / Cash</span>
                <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px]">
                  ACTIVE
                </span>
              </div>
            </section>

            {/* Payment Mode TEST / LIVE */}
            <section className="rounded-2xl bg-white border-2 border-slate-200 p-4 shadow-xs flex flex-col justify-between space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    {countryProfile.countryCode} Mode
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                      paymentMode === 'TEST'
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    }`}
                  >
                    {paymentMode} MODE
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-950">Payment Mode</h3>
                <p className="text-[11px] text-slate-600">
                  Separate TEST / LIVE preview for {countryProfile.countryName} only.
                </p>
              </div>
              <div className="space-y-2">
                <div
                  role="group"
                  aria-label="Payment Mode"
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200"
                >
                  <button
                    type="button"
                    onClick={() => handleTogglePaymentMode('TEST')}
                    className={`py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      paymentMode === 'TEST'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    TEST
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePaymentMode('LIVE')}
                    className={`py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      paymentMode === 'LIVE'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    LIVE
                  </button>
                </div>
                {paymentMode === 'LIVE' && (
                  <p className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                    Gateway Not Connected — live charges stay disabled.
                  </p>
                )}
              </div>
            </section>

            {/* Online Payment ON/OFF Toggle (OFF by default) */}
            <section className="rounded-2xl bg-white border-2 border-slate-200 p-4 shadow-xs flex flex-col justify-between space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Online Checkout
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                      onlinePaymentEnabled
                        ? 'bg-blue-50 border-blue-300 text-blue-800'
                        : 'bg-slate-100 border-slate-300 text-slate-700'
                    }`}
                  >
                    {onlinePaymentEnabled ? 'ON (Prep)' : 'OFF (Default)'}
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-950">Online Payment Toggle</h3>
                <p className="text-[11px] text-slate-600">
                  Keep <strong>OFF</strong> until {selectedProviderMeta.name} approval. COD stays active.
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold text-slate-900">
                    {onlinePaymentEnabled ? 'Online Payment: ON' : 'Online Payment: OFF'}
                  </div>
                  <div className="text-[10px] text-slate-500 font-semibold">
                    Cash on Delivery Active
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={onlinePaymentEnabled}
                  aria-label="Enable or Disable Online Payment"
                  onClick={handleToggleOnlinePayment}
                  className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full border-2 transition-colors cursor-pointer ${
                    onlinePaymentEnabled
                      ? 'bg-emerald-600 border-emerald-700'
                      : 'bg-slate-300 border-slate-400'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      onlinePaymentEnabled ? 'translate-x-6' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </section>
          </div>

          {/* Gateway Provider Selection + Supported Currencies & Methods */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Approved Country Gateway Provider Selection */}
            <section className="rounded-2xl bg-white border-2 border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-950">
                    {countryProfile.countryFlag} {countryProfile.countryName} Approved Payment Providers
                  </h3>
                  <p className="text-xs text-slate-600">
                    {activeCountry === 'PK'
                      ? 'Target Paymob Pakistan first (Split Payments + Cards + JazzCash/Easypaisa), with Safepay as 2nd option.'
                      : 'UAE providers remain separate from Pakistan. Stripe UAE is not natively supported in Pakistan.'}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {providersForActiveCountry.map((prov) => {
                  const chosen = selectedProvider === prov.id;
                  return (
                    <button
                      key={prov.id}
                      type="button"
                      onClick={() => handleSelectProvider(prov.id)}
                      className={`w-full text-left rounded-xl p-3.5 border-2 transition-all cursor-pointer space-y-2 ${
                        chosen
                          ? 'border-orange-500 bg-orange-50/60'
                          : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                              chosen ? 'border-orange-600' : 'border-slate-400'
                            }`}
                          >
                            {chosen && <span className="w-2 h-2 rounded-full bg-orange-600" />}
                          </span>
                          <span className="text-sm font-black text-slate-950">{prov.name}</span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-black">
                            {prov.badge}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black">
                          {prov.statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">{prov.description}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {prov.methods.map((m) => (
                          <span
                            key={m}
                            className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-800"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        Payout Support: {prov.payoutNote}
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeCountry === 'PK' && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-950 space-y-1">
                  <div className="font-black flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-amber-700">
                      warning
                    </span>
                    <span>Payoneer &amp; Global Payout Limitation Note</span>
                  </div>
                  <p className="font-medium leading-relaxed">
                    Payoneer Checkout does <strong>not</strong> process domestic PKR or
                    JazzCash/Easypaisa and is not assumed for all 195 countries. Paymob Pakistan (1st)
                    &amp; Safepay (2nd) handle Pakistan PKR + eligible international Visa/Mastercard;
                    Payoneer stays optional for approved cross-border payouts only.
                  </p>
                </div>
              )}
            </section>

            {/* Supported Currencies & Customer Payment Methods */}
            <section className="rounded-2xl bg-white border-2 border-slate-200 p-5 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-base font-black text-slate-950">
                  Supported Currencies &amp; Payment Methods ({countryProfile.countryName})
                </h3>
                <p className="text-xs text-slate-600">
                  Select currencies and customer payment rails prepared for{' '}
                  <strong>{countryProfile.countryName}</strong>. Cash on Delivery is locked ON.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-slate-800">
                  Supported Currencies (Primary: {countryProfile.primaryCurrency})
                </div>
                <div className="flex flex-wrap gap-2">
                  {COUNTRY_CURRENCIES[activeCountry].map((curr) => {
                    const isPrimary = curr === countryProfile.primaryCurrency;
                    const active = isPrimary || supportedCurrencies.includes(curr);
                    return (
                      <button
                        key={curr}
                        type="button"
                        disabled={isPrimary}
                        onClick={() => handleToggleCurrency(curr)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all ${
                          isPrimary
                            ? 'bg-slate-900 text-white border-slate-900 cursor-default'
                            : active
                              ? 'bg-orange-600 text-white border-orange-600 cursor-pointer'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        {curr} {isPrimary ? '(Primary)' : active ? '✓' : '+'}
                      </button>
                    );
                  })}
                </div>
                <label className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs font-bold text-slate-800">
                    Allow International Customer Cards (where provider permits)
                  </span>
                  <input
                    type="checkbox"
                    checked={internationalCardsEnabled}
                    onChange={(e) => setInternationalCardsEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-orange-600"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-slate-800">
                  Customer Payment Methods ({countryProfile.countryName})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="rounded-xl border-2 border-emerald-400 bg-emerald-50 px-3 py-2 flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-950">
                      Cash on Delivery / Cash
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black">
                      ACTIVE NOW
                    </span>
                  </div>

                  <label className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between cursor-pointer">
                    <span className="text-xs font-bold text-slate-800">
                      {activeCountry === 'PK' ? 'Bank Cards (Visa/MC/PayPak)' : 'Bank Cards (Visa/MC)'}
                    </span>
                    <input
                      type="checkbox"
                      checked={methodsDraft.cards}
                      onChange={(e) =>
                        setMethodsDraft((prev) => ({ ...prev, cards: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-orange-600"
                    />
                  </label>

                  {activeCountry === 'PK' ? (
                    <>
                      <label className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between cursor-pointer">
                        <span className="text-xs font-bold text-slate-800">JazzCash Wallet</span>
                        <input
                          type="checkbox"
                          checked={methodsDraft.jazzcash}
                          onChange={(e) =>
                            setMethodsDraft((prev) => ({ ...prev, jazzcash: e.target.checked }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-orange-600"
                        />
                      </label>
                      <label className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between cursor-pointer">
                        <span className="text-xs font-bold text-slate-800">Easypaisa Wallet</span>
                        <input
                          type="checkbox"
                          checked={methodsDraft.easypaisa}
                          onChange={(e) =>
                            setMethodsDraft((prev) => ({ ...prev, easypaisa: e.target.checked }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-orange-600"
                        />
                      </label>
                      <label className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between cursor-pointer sm:col-span-2">
                        <span className="text-xs font-bold text-slate-800">
                          Raast / Local Bank Transfer
                        </span>
                        <input
                          type="checkbox"
                          checked={methodsDraft.raastBank}
                          onChange={(e) =>
                            setMethodsDraft((prev) => ({ ...prev, raastBank: e.target.checked }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-orange-600"
                        />
                      </label>
                    </>
                  ) : (
                    <label className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between cursor-pointer sm:col-span-2">
                      <span className="text-xs font-bold text-slate-800">Apple Pay (UAE)</span>
                      <input
                        type="checkbox"
                        checked={methodsDraft.applePay}
                        onChange={(e) =>
                          setMethodsDraft((prev) => ({ ...prev, applePay: e.target.checked }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-orange-600"
                      />
                    </label>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Commission % & Country Payout Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Commission % Input Box */}
            <section className="rounded-2xl bg-white border-2 border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-950 flex items-center gap-2">
                    <span className="material-symbols-outlined text-orange-600 text-[20px]">
                      percent
                    </span>
                    <span>{countryProfile.countryName} Commission %</span>
                  </h3>
                  <p className="text-xs text-slate-600">
                    Admin-controlled platform commission % for {countryProfile.countryName} (
                    {countryProfile.primaryCurrency}).
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 text-xs font-black">
                  {commissionInput || '0'}%
                </span>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="payment-settings-commission-pct"
                  className="block text-xs font-extrabold text-slate-800"
                >
                  Default Commission % (0 – 100%)
                </label>
                <div className="relative">
                  <input
                    id="payment-settings-commission-pct"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={commissionInput}
                    onChange={(e) => setCommissionInput(e.target.value)}
                    placeholder="Enter commission %"
                    className="w-full rounded-xl border-2 border-slate-200 focus:border-orange-500 focus:outline-none px-3.5 py-2.5 pr-10 text-sm font-extrabold text-slate-950 bg-slate-50"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-black text-slate-500">
                    %
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[5, 10, 15, 20, 25].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCommissionInput(String(preset))}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer ${
                        Number(commissionInput) === preset
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Country Payout Settings */}
            <section className="rounded-2xl bg-white border-2 border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-950 flex items-center gap-2">
                    <span className="material-symbols-outlined text-emerald-600 text-[20px]">
                      account_balance_wallet
                    </span>
                    <span>{countryProfile.countryName} Payout Settings</span>
                  </h3>
                  <p className="text-xs text-slate-600">
                    Separate settlement rail &amp; rules for {countryProfile.countryName} partners.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-black uppercase">
                  {payoutSchedule} · {countryProfile.primaryCurrency}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="payment-settings-payout-rail"
                    className="block text-xs font-extrabold text-slate-800"
                  >
                    Eligible Partner Payout Rail ({countryProfile.countryName})
                  </label>
                  <select
                    id="payment-settings-payout-rail"
                    value={payoutRail}
                    onChange={(e) => setPayoutRail(e.target.value as CountryPayoutRailId)}
                    className="w-full rounded-xl border-2 border-slate-200 focus:border-orange-500 focus:outline-none px-3 py-2.5 text-xs font-bold text-slate-900 bg-slate-50"
                  >
                    {PAYOUT_RAIL_OPTIONS[activeCountry].map((rail) => (
                      <option key={rail.id} value={rail.id}>
                        {rail.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {PAYOUT_RAIL_OPTIONS[activeCountry].find((r) => r.id === payoutRail)?.note}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="payment-settings-payout-schedule"
                    className="block text-xs font-extrabold text-slate-800"
                  >
                    Payout Schedule
                  </label>
                  <select
                    id="payment-settings-payout-schedule"
                    value={payoutSchedule}
                    onChange={(e) => setPayoutSchedule(e.target.value as AdminPayoutPrepSchedule)}
                    className="w-full rounded-xl border-2 border-slate-200 focus:border-orange-500 focus:outline-none px-3 py-2.5 text-xs font-bold text-slate-900 bg-slate-50"
                  >
                    <option value="manual">Manual Approval</option>
                    <option value="daily">Daily Settlement</option>
                    <option value="weekly">Weekly Settlement</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="payment-settings-min-payout"
                    className="block text-xs font-extrabold text-slate-800"
                  >
                    Minimum Payout ({countryProfile.primaryCurrency})
                  </label>
                  <input
                    id="payment-settings-min-payout"
                    type="number"
                    min={0}
                    step="1"
                    value={minPayoutInput}
                    onChange={(e) => setMinPayoutInput(e.target.value)}
                    placeholder={activeCountry === 'PK' ? '1000' : '100'}
                    className="w-full rounded-xl border-2 border-slate-200 focus:border-orange-500 focus:outline-none px-3 py-2.5 text-xs font-extrabold text-slate-900 bg-slate-50"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="payment-settings-hold-hours"
                    className="block text-xs font-extrabold text-slate-800"
                  >
                    Settlement Hold Window
                  </label>
                  <select
                    id="payment-settings-hold-hours"
                    value={payoutHoldHours}
                    onChange={(e) => setPayoutHoldHours(Number(e.target.value))}
                    className="w-full rounded-xl border-2 border-slate-200 focus:border-orange-500 focus:outline-none px-3 py-2.5 text-xs font-bold text-slate-900 bg-slate-50"
                  >
                    <option value={0}>Immediate after Completion</option>
                    <option value={24}>24 Hours Hold</option>
                    <option value={48}>48 Hours Hold</option>
                    <option value={72}>72 Hours Hold</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <label className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2.5 flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoDeductCashCommission}
                      onChange={(e) => setAutoDeductCashCommission(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                    />
                    <span className="text-xs font-bold text-slate-800">
                      Auto-adjust COD cash commission
                    </span>
                  </label>
                </div>
              </div>
            </section>
          </div>

          {/* Save Bar */}
          <section className="rounded-2xl bg-white border-2 border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-slate-900">
                UI Preparation Only — Cash on Delivery / Cash Payment Remains Active ({countryProfile.countryName})
              </div>
              <div className="text-[11px] text-slate-600">
                {countryProfile.updatedAt
                  ? `${countryProfile.countryName} last saved: ${countryProfile.updatedAt}`
                  : `${selectedProviderMeta.placeholderText}.`}
              </div>
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-black shadow-sm cursor-pointer inline-flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">save</span>
              <span>Save {countryProfile.countryName} Settings</span>
            </button>
          </section>
        </form>
      ) : (
        /* Commission Records & Partner Payout Tracking UI */
        <div className="space-y-5">
          {/* Country Filter Bar */}
          <section className="rounded-2xl bg-white border-2 border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-950">
                Country-Wise Commission Records &amp; Partner Payout Tracking
              </h3>
              <p className="text-xs text-slate-600">
                Live overview across <strong>Pakistan (PKR)</strong> and <strong>UAE (AED)</strong>.
                COD orders &amp; manual payout tools continue working normally.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 border border-slate-200 p-1 gap-1">
              {(['PK', 'AE', 'ALL'] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setRecordsScope(scope)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                    recordsScope === scope
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  {scope === 'PK' ? '🇵🇰 Pakistan' : scope === 'AE' ? '🇦🇪 UAE' : 'Both (PK + AE)'}
                </button>
              ))}
            </div>
          </section>

          {/* KPI Summary Cards */}
          {recordsScope === 'ALL' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(['PK', 'AE'] as PaymentBusinessCountryCode[]).map((code) => {
                const s = financeSummaryByCountry[code];
                const cur: 'AED' | 'PKR' = code === 'PK' ? 'PKR' : 'AED';
                return (
                  <section
                    key={code}
                    className="rounded-2xl bg-white border-2 border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-black text-slate-950">
                        {code === 'PK' ? '🇵🇰 Pakistan Summary (PKR)' : '🇦🇪 UAE Summary (AED)'}
                      </h4>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold">
                        {s.orderCount} Orders ({s.codOrders} COD)
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-200">
                        <div className="text-[10px] font-bold text-slate-500">Gross</div>
                        <div className="font-black text-slate-950">
                          {formatCountryMoney(s.gross, cur)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-orange-50 p-2.5 border border-orange-200">
                        <div className="text-[10px] font-bold text-orange-700">Commission</div>
                        <div className="font-black text-orange-900">
                          {formatCountryMoney(s.commission, cur)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-amber-50 p-2.5 border border-amber-200">
                        <div className="text-[10px] font-bold text-amber-700">Pending Payout</div>
                        <div className="font-black text-amber-900">
                          {formatCountryMoney(s.pendingPayout, cur)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-emerald-50 p-2.5 border border-emerald-200">
                        <div className="text-[10px] font-bold text-emerald-700">Paid Out</div>
                        <div className="font-black text-emerald-900">
                          {formatCountryMoney(s.paidPayout, cur)}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="rounded-2xl bg-white border-2 border-slate-200 p-4">
                <div className="text-[11px] font-bold text-slate-500">Orders (COD Active)</div>
                <div className="text-lg font-black text-slate-950">{activeSummary.orderCount}</div>
                <div className="text-[11px] text-emerald-700 font-bold">
                  {activeSummary.codOrders} COD / Cash
                </div>
              </div>
              <div className="rounded-2xl bg-white border-2 border-slate-200 p-4">
                <div className="text-[11px] font-bold text-slate-500">Gross Volume</div>
                <div className="text-lg font-black text-slate-950">
                  {formatCountryMoney(activeSummary.gross, activeCurrency)}
                </div>
              </div>
              <div className="rounded-2xl bg-orange-50 border-2 border-orange-200 p-4">
                <div className="text-[11px] font-bold text-orange-700">Admin Commission</div>
                <div className="text-lg font-black text-orange-950">
                  {formatCountryMoney(activeSummary.commission, activeCurrency)}
                </div>
              </div>
              <div className="rounded-2xl bg-amber-50 border-2 border-amber-200 p-4">
                <div className="text-[11px] font-bold text-amber-700">Pending Payouts</div>
                <div className="text-lg font-black text-amber-950">
                  {formatCountryMoney(activeSummary.pendingPayout, activeCurrency)}
                </div>
              </div>
              <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-200 p-4">
                <div className="text-[11px] font-bold text-emerald-700">Paid to Partners</div>
                <div className="text-lg font-black text-emerald-950">
                  {formatCountryMoney(activeSummary.paidPayout, activeCurrency)}
                </div>
              </div>
            </div>
          )}

          {/* Commission Records Table */}
          <section className="rounded-2xl bg-white border-2 border-slate-200 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm sm:text-base font-black text-slate-950">
                  Commission Records ({filteredOrders.length})
                </h4>
                <p className="text-xs text-slate-600">
                  Per-order commission split recorded under existing service rules.
                </p>
              </div>
              {onJumpToSection && (
                <button
                  type="button"
                  onClick={() => onJumpToSection('my-commission')}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Open Full Commission Dashboard →
                </button>
              )}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-6 text-center text-xs font-semibold text-slate-500">
                No orders recorded yet for{' '}
                {recordsScope === 'PK'
                  ? 'Pakistan (PK)'
                  : recordsScope === 'AE'
                    ? 'UAE (AE)'
                    : 'Pakistan / UAE'}
                .
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-black uppercase text-[10px]">
                      <th className="py-2 pr-3">Order</th>
                      <th className="py-2 pr-3">Country</th>
                      <th className="py-2 pr-3">Service</th>
                      <th className="py-2 pr-3">Payment Method</th>
                      <th className="py-2 pr-3 text-right">Order Amount</th>
                      <th className="py-2 pr-3 text-right">Company Share</th>
                      <th className="py-2 pr-3 text-right">Partner Share</th>
                      <th className="py-2 pr-3 text-right">Balance to Pay</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders
                      .slice(
                        (Math.min(ordersPage, Math.max(1, Math.ceil(filteredOrders.length / 20))) - 1) * 20,
                        Math.min(ordersPage, Math.max(1, Math.ceil(filteredOrders.length / 20))) * 20
                      )
                      .map((o) => {
                      const code = String(o.countryCode || 'AE').trim().toUpperCase();
                      const cur: 'AED' | 'PKR' = code === 'PK' ? 'PKR' : 'AED';
                      const balanceToPay = getOrderBalanceToPay(o);
                      const methodLabel = getAdminOrderPaymentMethod(o);
                      return (
                        <tr key={o.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-bold text-slate-900">
                            <div>#{o.id}</div>
                            <div className="text-[10px] text-slate-500 font-medium">
                              {o.partnerName || 'Partner'}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 font-black">{code}</td>
                          <td className="py-2.5 pr-3 uppercase font-bold text-slate-700">
                            {o.serviceId}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-800">
                              {methodLabel}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-bold text-slate-900 tabular-nums">
                            {formatCountryMoney(o.amount, cur)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-black text-orange-700 tabular-nums">
                            {formatCountryMoney(o.eatsCommissionAmount, cur)} ({o.commissionPct}%)
                          </td>
                          <td className="py-2.5 pr-3 text-right font-black text-emerald-700 tabular-nums">
                            {formatCountryMoney(
                              o.netPartnerCreditedAmount ?? o.partnerEarningAmount,
                              cur
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-black text-rose-700 tabular-nums">
                            {formatCountryMoney(balanceToPay, cur)}
                          </td>
                          <td className="py-2.5">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-black">
                              {o.payoutStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <AdminPaginationBar
                  page={Math.min(ordersPage, Math.max(1, Math.ceil(filteredOrders.length / 20)))}
                  totalItems={filteredOrders.length}
                  pageSize={20}
                  itemLabel="orders"
                  onPageChange={setOrdersPage}
                />
              </div>
            )}
          </section>

          {/* Partner Payout Tracking Table */}
          <section className="rounded-2xl bg-white border-2 border-slate-200 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm sm:text-base font-black text-slate-950">
                  Partner Payout Tracking ({filteredProviders.length})
                </h4>
                <p className="text-xs text-slate-600">
                  Partner settlement balances, destination accounts, and payout status separated by
                  country.
                </p>
              </div>
              {onJumpToSection && (
                <button
                  type="button"
                  onClick={() => onJumpToSection('payouts')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Process Manual Payouts →
                </button>
              )}
            </div>

            {filteredProviders.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-6 text-center text-xs font-semibold text-slate-500">
                No partners found in this country scope yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-black uppercase text-[10px]">
                      <th className="py-2 pr-3">Partner</th>
                      <th className="py-2 pr-3">Country</th>
                      <th className="py-2 pr-3">Service</th>
                      <th className="py-2 pr-3">Payout Destination</th>
                      <th className="py-2 pr-3 text-right">Pending</th>
                      <th className="py-2 pr-3 text-right">Paid Total</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProviders
                      .slice(
                        (Math.min(providersPage, Math.max(1, Math.ceil(filteredProviders.length / 20))) - 1) * 20,
                        Math.min(providersPage, Math.max(1, Math.ceil(filteredProviders.length / 20))) * 20
                      )
                      .map((p) => {
                      const cur: 'AED' | 'PKR' = p.countryCode === 'PK' ? 'PKR' : 'AED';
                      return (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-bold text-slate-900">{p.name}</td>
                          <td className="py-2.5 pr-3 font-black">{p.countryCode}</td>
                          <td className="py-2.5 pr-3 uppercase font-bold text-slate-700">
                            {p.serviceId}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700 font-medium">
                            {p.payoutDestination}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-black text-amber-700">
                            {formatCountryMoney(p.pendingPayout, cur)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-black text-emerald-700">
                            {formatCountryMoney(p.paidTotal, cur)}
                          </td>
                          <td className="py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                p.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <AdminPaginationBar
                  page={Math.min(providersPage, Math.max(1, Math.ceil(filteredProviders.length / 20)))}
                  totalItems={filteredProviders.length}
                  pageSize={20}
                  itemLabel="partners"
                  onPageChange={setProvidersPage}
                />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
