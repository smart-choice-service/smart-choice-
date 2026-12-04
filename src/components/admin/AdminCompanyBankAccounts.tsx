import { useEffect, useMemo, useState } from 'react';
import { findCountryByCode } from '../../data/countriesData';
import {
  CompanyBankAccountRecord,
  deleteCompanyBankAccount,
  getAllCompanyBankAccountsForAdmin,
  getCountryCurrencyCode,
  GLOBAL_ACCEPTED_CURRENCIES,
  isGlobalBankAccount,
  isGlobalMobileAccount,
  resolveAdminCountryKey,
  setAdminCountryFilterMode,
  SuperAdminPanelState,
  toggleCompanyBankAccountStatus,
  updateCompanyWhatsAppNumber,
  upsertCompanyBankAccount,
  useCompanyWhatsApp,
} from '../../utils/adminPanelStore';
import { getCountryBankingConfig } from '../../utils/i18nAndCurrency';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { ConfirmActionModal } from '../ui/ActionButton';
import { AdminPaginationBar } from './AdminPaginationBar';
import { AdminPaymentProofsPanel } from './AdminPaymentProofsPanel';

interface AdminCompanyBankAccountsProps {
  panel: SuperAdminPanelState;
  isSuperAdmin?: boolean;
  onNotify: (msg: string) => void;
  compact?: boolean;
}

const QUICK_COUNTRY_FILTERS: Array<{ code: string; label: string; flag: string }> = [
  { code: 'ALL', label: 'ALL', flag: '🌐' },
  { code: 'AE', label: 'UAE', flag: '🇦🇪' },
  { code: 'PK', label: 'Pakistan', flag: '🇵🇰' },
  { code: 'IR', label: 'Iran', flag: '🇮🇷' },
  { code: 'US', label: 'USA', flag: '🇺🇸' },
];

const GLOBAL_BANK_SUGGESTIONS = ['Global Bank', 'Wise', 'Payoneer', 'PayPal'];
const GLOBAL_MOBILE_SUGGESTIONS = [
  'Wise',
  'PayPal',
  'Payoneer',
  'Apple Pay',
  'JazzCash',
  'EasyPaisa',
  'e& money',
];

export function AdminCompanyBankAccounts({
  panel,
  isSuperAdmin = true,
  onNotify,
  compact = false,
}: AdminCompanyBankAccountsProps) {
  const topCountryKey = resolveAdminCountryKey(panel.selectedMasterCountry, panel.masterCountries);
  const defaultFormCountry = topCountryKey === 'ALL' ? 'AE' : topCountryKey;
  const isAutoMode = panel.adminCountryFilterMode !== 'manual';

  const [manualFilter, setManualFilter] = useState<string>(topCountryKey);
  const [showForm, setShowForm] = useState(false);
  const [formMode, setFormMode] = useState<'COUNTRY' | 'GLOBAL' | 'GLOBAL_MOBILE'>('COUNTRY');
  const [editingId, setEditingId] = useState<string | null>(null);

  const [formCountry, setFormCountry] = useState<string>(defaultFormCountry);
  const [bankName, setBankName] = useState('');
  const [accountTitle, setAccountTitle] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [branch, setBranch] = useState('');
  const [mobileName, setMobileName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [paymentNumber, setPaymentNumber] = useState('');
  const [mobileProvider, setMobileProvider] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [paymentRuleNote, setPaymentRuleNote] = useState(
    'Customer Payment + Partner / Rider / Worker Payout (All 195 Countries)'
  );
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [deleteTarget, setDeleteTarget] = useState<CompanyBankAccountRecord | null>(null);
  const liveCompanyWhatsApp = useCompanyWhatsApp();
  const [waInput, setWaInput] = useState<string>(liveCompanyWhatsApp);

  useEffect(() => {
    setWaInput(liveCompanyWhatsApp);
  }, [liveCompanyWhatsApp]);

  // When top country changes & in automatic mode, sync list filter and default form country
  useEffect(() => {
    if (isAutoMode) {
      setManualFilter(topCountryKey);
    }
    if (!editingId && formMode === 'COUNTRY') {
      setFormCountry(topCountryKey === 'ALL' ? 'AE' : topCountryKey);
    }
  }, [topCountryKey, isAutoMode, editingId, formMode]);

  const effectiveFilter = isAutoMode ? topCountryKey : manualFilter;
  const [accountPage, setAccountPage] = useState(1);
  useEffect(() => {
    setAccountPage(1);
  }, [effectiveFilter]);
  const filteredAccounts = useMemo(
    () => getAllCompanyBankAccountsForAdmin(panel, effectiveFilter),
    [panel, effectiveFilter]
  );
  const ACCOUNTS_PAGE_SIZE = 20;
  const safeAccountPage = Math.min(
    accountPage,
    Math.max(1, Math.ceil(filteredAccounts.length / ACCOUNTS_PAGE_SIZE))
  );
  const pagedAccounts = filteredAccounts.slice(
    (safeAccountPage - 1) * ACCOUNTS_PAGE_SIZE,
    safeAccountPage * ACCOUNTS_PAGE_SIZE
  );

  const formCountryMeta = useMemo(() => {
    const found =
      panel.masterCountries.find((c) => c.code.toUpperCase() === formCountry.toUpperCase()) ??
      findCountryByCode(formCountry);
    return {
      code: found?.code || formCountry,
      name: found?.name || formCountry,
      flag: found?.flag || '🏳️',
      currency: getCountryCurrencyCode(formCountry),
    };
  }, [formCountry, panel.masterCountries]);

  const formBankingDefaults = useMemo(
    () => getCountryBankingConfig(formCountryMeta.code),
    [formCountryMeta.code]
  );

  const extraTopCountryPill = useMemo(() => {
    if (
      topCountryKey === 'ALL' ||
      QUICK_COUNTRY_FILTERS.some((f) => f.code === topCountryKey)
    ) {
      return null;
    }
    const found =
      panel.masterCountries.find((c) => c.code.toUpperCase() === topCountryKey) ??
      findCountryByCode(topCountryKey);
    return found ? { code: found.code.toUpperCase(), label: found.name, flag: found.flag } : null;
  }, [topCountryKey, panel.masterCountries]);

  const openAddCountryForm = () => {
    const targetCc =
      effectiveFilter !== 'ALL'
        ? effectiveFilter
        : topCountryKey !== 'ALL'
          ? topCountryKey
          : 'AE';
    const defaults = getCountryBankingConfig(targetCc);
    setFormMode('COUNTRY');
    setEditingId(null);
    setFormCountry(targetCc);
    setBankName('');
    setAccountTitle('');
    setAccountNumber('');
    setBranch('');
    setMobileName('');
    setContactNumber('');
    setPaymentNumber('');
    setMobileProvider(defaults.defaultMobileAccount || '');
    setMobileNumber('');
    setPaymentRuleNote('');
    setStatus('Active');
    setShowForm(true);
  };

  const openAddGlobalForm = () => {
    setFormMode('GLOBAL');
    setEditingId(null);
    setFormCountry('GLOBAL');
    setBankName('');
    setAccountTitle('Smart Choice Global');
    setAccountNumber('');
    setBranch('Global International Hub (All 195 Countries)');
    setMobileName('');
    setContactNumber('');
    setPaymentNumber('');
    setMobileProvider('Wise / Payoneer / PayPal');
    setMobileNumber('');
    setPaymentRuleNote('Customer Payment + Partner / Rider / Worker Payout (All 195 Countries)');
    setStatus('Active');
    setShowForm(true);
  };

  const openAddGlobalMobileForm = () => {
    setFormMode('GLOBAL_MOBILE');
    setEditingId(null);
    setFormCountry('GLOBAL');
    setBankName('');
    setAccountTitle('Smart Choice Global Mobile');
    setAccountNumber('');
    setBranch('Global Mobile Payment (All 195 Countries)');
    setMobileName('');
    setContactNumber('');
    setPaymentNumber('');
    setMobileProvider('');
    setMobileNumber('');
    setPaymentRuleNote(
      'Customer Mobile Payment + Partner / Rider / Worker Payout (All 195 Countries)'
    );
    setStatus('Active');
    setShowForm(true);
  };

  const openEditForm = (acc: CompanyBankAccountRecord) => {
    const isGlbMobile = isGlobalMobileAccount(acc);
    const isGlobal = isGlobalBankAccount(acc);
    setFormMode(isGlbMobile ? 'GLOBAL_MOBILE' : isGlobal ? 'GLOBAL' : 'COUNTRY');
    setEditingId(acc.id);
    setFormCountry(isGlobal ? 'GLOBAL' : acc.countryCode);
    setBankName(acc.bankName);
    setAccountTitle(acc.accountTitle);
    setAccountNumber(acc.iban || acc.accountNumber);
    setBranch(acc.branch || '');
    setMobileName(acc.mobileName || acc.mobilePayProvider || (isGlbMobile ? acc.bankName : ''));
    setContactNumber(acc.contactNumber || (isGlbMobile ? acc.accountNumber : ''));
    setPaymentNumber(
      acc.paymentNumber || acc.mobilePayNumber || (isGlbMobile ? acc.iban || acc.accountNumber : '')
    );
    setMobileProvider(acc.mobilePayProvider || '');
    setMobileNumber(acc.mobilePayNumber || '');
    setPaymentRuleNote(
      acc.paymentRuleNote ||
        (isGlbMobile
          ? 'Customer Mobile Payment + Partner / Rider / Worker Payout (All 195 Countries)'
          : 'Customer Payment + Partner / Rider / Worker Payout (All 195 Countries)')
    );
    setStatus(acc.status);
    setShowForm(true);
  };

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();

    if (formMode === 'GLOBAL_MOBILE') {
      if (!mobileName.trim() || !contactNumber.trim() || !paymentNumber.trim()) {
        onNotify('Please enter Mobile Name, Number, and Payment Number.');
        return;
      }

      const saved = upsertCompanyBankAccount({
        id: editingId ?? undefined,
        accountType: 'GLOBAL',
        isGlobal: true,
        isGlobalMobile: true,
        accountName: 'GLOBAL MOBILE PAYMENT',
        acceptedCurrencies: [...GLOBAL_ACCEPTED_CURRENCIES],
        countryCode: 'GLOBAL',
        bankName: mobileName.trim(),
        accountTitle: accountTitle.trim() || 'Smart Choice Global Mobile',
        accountNumber: contactNumber.trim(),
        iban: paymentNumber.trim(),
        branch: 'Global Mobile Payment (All 195 Countries)',
        companyName: accountTitle.trim() || 'Smart Choice Global Mobile Pay',
        mobileName: mobileName.trim(),
        contactNumber: contactNumber.trim(),
        paymentNumber: paymentNumber.trim(),
        mobilePayProvider: mobileName.trim(),
        mobilePayNumber: paymentNumber.trim(),
        paymentRuleNote:
          paymentRuleNote.trim() ||
          'Customer Mobile Payment + Partner / Rider / Worker Payout (All 195 Countries)',
        status,
        showBankOnAllServices: false,
        showMobileOnAllServices: status === 'Active',
      });

      setShowForm(false);
      setEditingId(null);
      setMobileName('');
      setContactNumber('');
      setPaymentNumber('');
      setAccountTitle('');
      onNotify(
        `📱 GLOBAL MOBILE PAYMENT (${saved.mobileName || saved.bankName}) saved — visible across ALL 195 COUNTRIES ✅`
      );
      return;
    }

    if (!bankName.trim() || !accountTitle.trim() || !accountNumber.trim()) {
      onNotify('Please enter Bank Name, Account Title, and Account Number / IBAN.');
      return;
    }

    if (formMode === 'GLOBAL') {
      const saved = upsertCompanyBankAccount({
        id: editingId ?? undefined,
        accountType: 'GLOBAL',
        isGlobal: true,
        isGlobalMobile: false,
        accountName: 'GLOBAL ACCOUNT',
        acceptedCurrencies: [...GLOBAL_ACCEPTED_CURRENCIES],
        countryCode: 'GLOBAL',
        bankName: bankName.trim(),
        accountTitle: accountTitle.trim(),
        accountNumber: accountNumber.trim(),
        iban: accountNumber.trim(),
        branch: branch.trim() || 'Global International Hub (All 195 Countries)',
        companyName: accountTitle.trim(),
        mobileName: mobileProvider.trim(),
        contactNumber: contactNumber.trim(),
        paymentNumber: mobileNumber.trim(),
        mobilePayProvider: mobileProvider.trim(),
        mobilePayNumber: mobileNumber.trim(),
        paymentRuleNote:
          paymentRuleNote.trim() ||
          'Customer Payment + Partner / Rider / Worker Payout (All 195 Countries)',
        status,
        showBankOnAllServices: status === 'Active',
        showMobileOnAllServices: status === 'Active' && Boolean(mobileNumber.trim()),
      });

      setShowForm(false);
      setEditingId(null);
      setBankName('');
      setAccountTitle('');
      setAccountNumber('');
      setBranch('');
      setMobileNumber('');
      setContactNumber('');
      onNotify(
        `🌍 GLOBAL ACCOUNT (${saved.bankName}) saved — visible across ALL 195 COUNTRIES ✅`
      );
      return;
    }

    const saved = upsertCompanyBankAccount({
      id: editingId ?? undefined,
      accountType: 'COUNTRY',
      isGlobal: false,
      countryCode: formCountryMeta.code,
      bankName: bankName.trim(),
      accountTitle: accountTitle.trim(),
      accountNumber: accountNumber.trim(),
      iban: accountNumber.trim(),
      branch: branch.trim() || `${formCountryMeta.name} Main Branch`,
      companyName: accountTitle.trim(),
      mobilePayProvider: mobileProvider.trim(),
      mobilePayNumber: mobileNumber.trim(),
      status,
      showBankOnAllServices: status === 'Active',
      showMobileOnAllServices: status === 'Active' && Boolean(mobileNumber.trim()),
    });

    if (!isAutoMode && manualFilter !== 'ALL' && manualFilter !== saved.countryCode) {
      setManualFilter(saved.countryCode);
    }

    setShowForm(false);
    setEditingId(null);
    setBankName('');
    setAccountTitle('');
    setAccountNumber('');
    setBranch('');
    setMobileNumber('');
    onNotify(`Account Saved For ${saved.countryName} Only`);
  };

  const filterButtons = extraTopCountryPill
    ? [...QUICK_COUNTRY_FILTERS, extraTopCountryPill]
    : QUICK_COUNTRY_FILTERS;

  return (
    <div className="space-y-4">
    <section
      className={`rounded-xl bg-white border-2 border-emerald-400 shadow-sm ${
        compact ? 'p-4 space-y-3' : 'p-4 sm:p-5 space-y-4'
      }`}
    >
      {/* Header + Auto/Manual Buttons + Add Global Account + Add New Account */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-extrabold text-slate-950 flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-emerald-600">
              account_balance
            </span>
            <span>COMPANY ACCOUNTS / BANK ACCOUNTS - ADMIN ONLY</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Country-wise accounts only appear in their own country.{' '}
            <strong className="text-indigo-700">🌍 GLOBAL ACCOUNT - All 195 Countries</strong>{' '}
            always appears across ALL 195 Countries in Admin, Customer Payment, and Partner / Rider / Worker Payouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Automatic / Manual Mode Toggle Buttons */}
          <div
            className="inline-flex items-center rounded-xl bg-slate-100 border border-slate-300 p-1 gap-1"
            role="group"
            aria-label="Country Filter Mode"
          >
            <button
              type="button"
              onClick={() => {
                setAdminCountryFilterMode('automatic');
                setManualFilter(topCountryKey);
                onNotify(
                  topCountryKey === 'ALL'
                    ? 'Automatic Country Mode ON (Showing ALL Countries).'
                    : `Automatic Country Mode ON — Synced to ${topCountryKey} + Global Account.`
                );
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                isAutoMode
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-transparent text-slate-700 hover:bg-white'
              }`}
            >
              Automatic
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminCountryFilterMode('manual');
                onNotify('Manual Country Mode ON — Pick any country filter or add account manually.');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                !isAutoMode
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-transparent text-slate-700 hover:bg-white'
              }`}
            >
              Manual
            </button>
          </div>

          <button
            type="button"
            disabled={!isSuperAdmin}
            onClick={() => {
              if (showForm && formMode === 'GLOBAL_MOBILE' && !editingId) {
                setShowForm(false);
              } else {
                openAddGlobalMobileForm();
              }
            }}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black cursor-pointer shadow-xs disabled:opacity-50"
          >
            {showForm && formMode === 'GLOBAL_MOBILE' && !editingId
              ? 'Close Mobile Form'
              : '+ Add Global Mobile Payment'}
          </button>

          <button
            type="button"
            disabled={!isSuperAdmin}
            onClick={() => {
              if (showForm && formMode === 'GLOBAL' && !editingId) {
                setShowForm(false);
              } else {
                openAddGlobalForm();
              }
            }}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer shadow-xs disabled:opacity-50"
          >
            {showForm && formMode === 'GLOBAL' && !editingId
              ? 'Close Global Form'
              : '+ Add Global Account'}
          </button>

          <button
            type="button"
            disabled={!isSuperAdmin}
            onClick={() => {
              if (showForm && formMode === 'COUNTRY' && !editingId) {
                setShowForm(false);
              } else {
                openAddCountryForm();
              }
            }}
            className="px-4 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer shadow-xs disabled:opacity-50"
          >
            {showForm && formMode === 'COUNTRY' && !editingId
              ? 'Close Form'
              : '+ Add New Account'}
          </button>
        </div>
      </div>

      {/* Mode Banner + Quick Country Filter Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#F5F7FA] border border-slate-200 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterButtons.map((btn) => {
            const isSelected = effectiveFilter === btn.code;
            return (
              <button
                key={btn.code}
                type="button"
                onClick={() => {
                  if (isAutoMode && btn.code !== topCountryKey) {
                    setAdminCountryFilterMode('manual');
                  }
                  setManualFilter(btn.code);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-slate-950 border-slate-950 text-white shadow-xs'
                    : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <span>{btn.flag}</span>
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>

        <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${
              isAutoMode
                ? 'bg-emerald-100 border-emerald-400 text-emerald-900'
                : 'bg-blue-100 border-blue-400 text-blue-900'
            }`}
          >
            {isAutoMode ? 'AUTOMATIC MODE' : 'MANUAL MODE'}
          </span>
          <span>
            Showing: <strong className="text-slate-950">{filteredAccounts.length}</strong> account(s) (includes Global Account)
          </span>
        </div>
      </div>

      {/* Company Official WhatsApp Number Setting (Visible to Customers & Partners) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!waInput.trim()) {
            onNotify('Please enter a valid Company WhatsApp number.');
            return;
          }
          const saved = updateCompanyWhatsAppNumber(waInput);
          setWaInput(saved);
          onNotify(`Company WhatsApp updated to ${saved} (Live for Customers & Partners)`);
        }}
        className="rounded-xl border-2 border-emerald-300 bg-emerald-50/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
      >
        <div className="min-w-0">
          <div className="font-extrabold text-emerald-950 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-emerald-700">chat</span>
            <span>Company Official WhatsApp Number (Customers &amp; Partners)</span>
          </div>
          <div className="text-[11px] text-emerald-800">
            Live everywhere: <strong className="font-mono">{liveCompanyWhatsApp}</strong>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="text"
            disabled={!isSuperAdmin}
            value={waInput}
            onChange={(e) => setWaInput(e.target.value)}
            placeholder="+971 50 123 4567"
            className="bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-slate-950 text-xs w-48 focus:outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            disabled={!isSuperAdmin}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
          >
            Update WhatsApp
          </button>
        </div>
      </form>

      {/* Independent Per-Account Visibility Notice */}
      <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] px-3.5 py-2.5 text-[11px] font-bold text-slate-700 flex flex-wrap items-center justify-between gap-2">
        <span>
          Use the independent <strong className="text-emerald-700">ON</strong> /{' '}
          <strong className="text-rose-700">OFF</strong> toggle button on top of each bank account card to control whether it appears on Customer &amp; Partner Account / Profile pages.
        </span>
        <span className="text-slate-950 font-extrabold">
          Visible (ON): {filteredAccounts.filter((a) => a.status === 'Active').length} / {filteredAccounts.length}
        </span>
      </div>

      {/* ==================== ADD / EDIT GLOBAL MOBILE PAYMENT FORM ==================== */}
      {showForm && formMode === 'GLOBAL_MOBILE' && (
        <form
          onSubmit={handleSaveAccount}
          className="rounded-2xl bg-gradient-to-br from-teal-50 via-white to-emerald-50 border-2 border-teal-500 p-4 sm:p-5 space-y-4 text-xs shadow-sm"
        >
          {/* Large Account Name Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 pb-3">
            <div>
              <div className="text-lg sm:text-xl font-black tracking-wide text-teal-950 flex items-center gap-2">
                <span>📱</span>
                <span>GLOBAL MOBILE PAYMENT</span>
              </div>
              <p className="text-xs font-bold text-teal-800 mt-0.5">
                {editingId
                  ? 'Edit Global Mobile Payment — Shown across ALL 195 COUNTRIES (Customer App & Partner Payout)'
                  : 'Add Global Mobile Payment — Shown in ALL 195 COUNTRIES alongside Global Bank & Country Accounts'}
              </p>
            </div>
            <span className="px-3 py-1 rounded-xl bg-teal-600 text-white font-black text-[11px] uppercase">
              📱 GLOBAL MOBILE PAYMENT - All 195 Countries
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* Fixed Account Type */}
            <div className="space-y-1">
              <span className="font-bold text-slate-900 block">Account Type (Fixed)</span>
              <div className="w-full bg-teal-100 border-2 border-teal-400 rounded-lg px-3 py-2 text-teal-950 font-black flex items-center justify-between">
                <span>GLOBAL MOBILE PAYMENT</span>
                <span className="text-[10px] uppercase bg-teal-600 text-white px-1.5 py-0.5 rounded">
                  FIXED
                </span>
              </div>
            </div>

            {/* Fixed Account Name */}
            <div className="space-y-1">
              <span className="font-bold text-slate-900 block">Account Name (Fixed)</span>
              <div className="w-full bg-teal-100 border-2 border-teal-400 rounded-lg px-3 py-2 text-teal-950 font-black">
                GLOBAL MOBILE PAYMENT
              </div>
            </div>

            {/* Fixed Country: ALL 195 COUNTRIES */}
            <div className="space-y-1">
              <span className="font-bold text-slate-900 block">Country (Fixed — No 1 Country)</span>
              <div className="w-full bg-teal-100 border-2 border-teal-400 rounded-lg px-3 py-2 text-teal-950 font-black flex items-center justify-between">
                <span>🌍 ALL 195 COUNTRIES</span>
                <span className="text-[10px] uppercase bg-teal-600 text-white px-1.5 py-0.5 rounded">
                  FIXED
                </span>
              </div>
            </div>

            {/* Mobile Name */}
            <div className="space-y-1">
              <label className="font-bold text-slate-900 block">Mobile Name *</label>
              <input
                type="text"
                required
                value={mobileName}
                onChange={(e) => setMobileName(e.target.value)}
                placeholder="e.g. Wise / PayPal / Apple Pay / JazzCash"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-950 font-bold"
              />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {GLOBAL_MOBILE_SUGGESTIONS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setMobileName(name)}
                    className="px-2 py-0.5 rounded bg-white hover:bg-teal-100 border border-teal-300 text-[10px] font-bold text-teal-900 cursor-pointer"
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            {/* Number */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Number *</span>
              <input
                type="text"
                required
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="e.g. +971 50 400 0950"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-950 font-mono font-bold"
              />
            </label>

            {/* Payment Number */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Payment Number *</span>
              <input
                type="text"
                required
                value={paymentNumber}
                onChange={(e) => setPaymentNumber(e.target.value)}
                placeholder="Payment Number / Wallet ID / Pay No."
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-950 font-mono font-bold"
              />
            </label>

            {/* Currency: MULTI CURRENCY */}
            <div className="space-y-1">
              <span className="font-bold text-slate-900 block">Currency (Multi Currency)</span>
              <div className="w-full bg-emerald-100 border-2 border-emerald-400 rounded-lg px-3 py-2 text-emerald-950 font-black">
                <div>MULTI CURRENCY</div>
                <div className="text-[10px] font-bold text-emerald-800">
                  Accepts: {GLOBAL_ACCEPTED_CURRENCIES.join(', ')} &amp; All Currencies
                </div>
              </div>
            </div>

            {/* Account Title */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Account Title</span>
              <input
                type="text"
                value={accountTitle}
                onChange={(e) => setAccountTitle(e.target.value)}
                placeholder="Smart Choice Global Mobile"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-950 font-bold"
              />
            </label>

            {/* Status */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Status *</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-950 font-extrabold"
              >
                <option value="Active">Active (Shown in ALL 195 Countries)</option>
                <option value="Inactive">Inactive (Hidden Everywhere)</option>
              </select>
            </label>

            {/* Payment Rule */}
            <label className="space-y-1 sm:col-span-2 lg:col-span-3">
              <span className="font-bold text-slate-900 block">
                Payment Rule (Customer Mobile Payment &amp; Partner / Rider / Worker Payout — Admin Editable)
              </span>
              <input
                type="text"
                value={paymentRuleNote}
                onChange={(e) => setPaymentRuleNote(e.target.value)}
                placeholder="Customer Mobile Payment + Partner / Rider / Worker Payout (All 195 Countries)"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-semibold"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-teal-200">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-black cursor-pointer shadow-sm"
            >
              {editingId ? 'Save Global Mobile Changes' : 'Save Global Mobile Payment'}
            </button>
          </div>
        </form>
      )}

      {/* ==================== ADD / EDIT GLOBAL ACCOUNT FORM ==================== */}
      {showForm && formMode === 'GLOBAL' && (
        <form
          onSubmit={handleSaveAccount}
          className="rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-emerald-50 border-2 border-indigo-500 p-4 sm:p-5 space-y-4 text-xs shadow-sm"
        >
          {/* Large Account Name Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 pb-3">
            <div>
              <div className="text-lg sm:text-xl font-black tracking-wide text-indigo-950 flex items-center gap-2">
                <span>🌍</span>
                <span>GLOBAL ACCOUNT</span>
              </div>
              <p className="text-xs font-bold text-indigo-800 mt-0.5">
                {editingId
                  ? 'Edit Global Account — Shown across ALL 195 COUNTRIES (Customer Payment & Partner Payout)'
                  : 'Add Global Account — Shown in ALL 195 COUNTRIES alongside each country account'}
              </p>
            </div>
            <span className="px-3 py-1 rounded-xl bg-indigo-600 text-white font-black text-[11px] uppercase">
              🌍 GLOBAL ACCOUNT - All 195 Countries
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* Fixed Account Type */}
            <div className="space-y-1">
              <span className="font-bold text-slate-900 block">Account Type (Fixed)</span>
              <div className="w-full bg-indigo-100 border-2 border-indigo-400 rounded-lg px-3 py-2 text-indigo-950 font-black flex items-center justify-between">
                <span>GLOBAL ACCOUNT</span>
                <span className="text-[10px] uppercase bg-indigo-600 text-white px-1.5 py-0.5 rounded">
                  FIXED
                </span>
              </div>
            </div>

            {/* Fixed Account Name */}
            <div className="space-y-1">
              <span className="font-bold text-slate-900 block">Account Name (Fixed)</span>
              <div className="w-full bg-indigo-100 border-2 border-indigo-400 rounded-lg px-3 py-2 text-indigo-950 font-black">
                GLOBAL ACCOUNT
              </div>
            </div>

            {/* Fixed Country: ALL 195 COUNTRIES */}
            <div className="space-y-1">
              <span className="font-bold text-slate-900 block">Country (Fixed — No 1 Country)</span>
              <div className="w-full bg-indigo-100 border-2 border-indigo-400 rounded-lg px-3 py-2 text-indigo-950 font-black flex items-center justify-between">
                <span>🌍 ALL 195 COUNTRIES</span>
                <span className="text-[10px] uppercase bg-indigo-600 text-white px-1.5 py-0.5 rounded">
                  FIXED
                </span>
              </div>
            </div>

            {/* Bank Name */}
            <div className="space-y-1">
              <label className="font-bold text-slate-900 block">Bank Name *</label>
              <input
                type="text"
                required
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Global Bank / Wise / Payoneer / PayPal"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-950 font-bold"
              />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {GLOBAL_BANK_SUGGESTIONS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setBankName(name)}
                    className="px-2 py-0.5 rounded bg-white hover:bg-indigo-100 border border-indigo-300 text-[10px] font-bold text-indigo-900 cursor-pointer"
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            {/* Account Title */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Account Title *</span>
              <input
                type="text"
                required
                value={accountTitle}
                onChange={(e) => setAccountTitle(e.target.value)}
                placeholder="Smart Choice Global"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-950 font-bold"
              />
            </label>

            {/* Account Number / IBAN */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Account Number / IBAN *</span>
              <input
                type="text"
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Global IBAN"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-950 font-mono font-bold"
              />
            </label>

            {/* Currency: MULTI CURRENCY */}
            <div className="space-y-1">
              <span className="font-bold text-slate-900 block">Currency (Multi Currency)</span>
              <div className="w-full bg-emerald-100 border-2 border-emerald-400 rounded-lg px-3 py-2 text-emerald-950 font-black">
                <div>MULTI CURRENCY</div>
                <div className="text-[10px] font-bold text-emerald-800">
                  Accepts: {GLOBAL_ACCEPTED_CURRENCIES.join(', ')} &amp; All Currencies
                </div>
              </div>
            </div>

            {/* Digital / Wallet Pay (Optional) */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">
                Global Wallet / Pay Email or ID (Optional)
              </span>
              <input
                type="text"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder="e.g. globalpay@smartchoice.app"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
              />
            </label>

            {/* Status */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Status *</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-950 font-extrabold"
              >
                <option value="Active">Active (Shown in ALL 195 Countries)</option>
                <option value="Inactive">Inactive (Hidden Everywhere)</option>
              </select>
            </label>

            {/* Payment Rule (Customer + Admin Edit) */}
            <label className="space-y-1 sm:col-span-2 lg:col-span-3">
              <span className="font-bold text-slate-900 block">
                Payment Rule (Customer App &amp; Partner / Rider / Worker Payout — Admin Editable)
              </span>
              <input
                type="text"
                value={paymentRuleNote}
                onChange={(e) => setPaymentRuleNote(e.target.value)}
                placeholder="Customer Payment + Partner / Rider / Worker Payout (All 195 Countries)"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-semibold"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-indigo-200">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-black cursor-pointer shadow-sm"
            >
              {editingId ? 'Save Global Account Changes' : 'Save Global Account'}
            </button>
          </div>
        </form>
      )}

      {/* ==================== ADD / EDIT COUNTRY-WISE ACCOUNT FORM ==================== */}
      {showForm && formMode === 'COUNTRY' && (
        <form
          onSubmit={handleSaveAccount}
          className="rounded-xl bg-emerald-50/70 border-2 border-emerald-400 p-4 space-y-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-2">
            <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
              <CountryFlagBadge
                code={formCountryMeta.code}
                flag={formCountryMeta.flag}
                name={formCountryMeta.name}
                size={24}
              />
              <span>
                {editingId
                  ? `Edit Bank Account — ${formCountryMeta.name} (${formCountryMeta.currency})`
                  : `Add New Account — ${formCountryMeta.name} (${formCountryMeta.currency})`}
              </span>
            </h4>
            <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-900 font-extrabold text-[11px]">
              {isAutoMode
                ? `Auto-Selected: ${formCountryMeta.name} - ${formCountryMeta.currency}`
                : `Manual Country: ${formCountryMeta.name} - ${formCountryMeta.currency}`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* 1. Country (AUTOMATIC default, editable) */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">
                1. Country (Automatic Default) *
              </span>
              <select
                value={formCountry}
                onChange={(e) => setFormCountry(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-bold"
              >
                {panel.masterCountries.map((c) => {
                  const cur = getCountryCurrencyCode(c.code);
                  return (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.name} — {cur}
                    </option>
                  );
                })}
              </select>
            </label>

            {/* 2. Bank Name */}
            <div className="space-y-1">
              <label className="font-bold text-slate-900 block">2. Bank Name *</label>
              <input
                type="text"
                required
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder={`e.g. ${formBankingDefaults.defaultBank}`}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {formBankingDefaults.banks.map((b) => (
                  <button
                    key={b.name}
                    type="button"
                    onClick={() => setBankName(b.name)}
                    className="px-2 py-0.5 rounded bg-white hover:bg-emerald-100 border border-slate-300 text-[10px] font-bold text-slate-800 cursor-pointer"
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Account Title */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">3. Account Title *</span>
              <input
                type="text"
                required
                value={accountTitle}
                onChange={(e) => setAccountTitle(e.target.value)}
                placeholder={`e.g. EATS ${formCountryMeta.name} LLC`}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </label>

            {/* 4. Account Number / IBAN */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">4. Account Number / IBAN *</span>
              <input
                type="text"
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder={formBankingDefaults.defaultAccountPlaceholder}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
              />
            </label>

            {/* 5. Branch */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">5. Branch (Optional)</span>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder={
                  formCountryMeta.code === 'AE'
                    ? 'e.g. Dubai Marina'
                    : formCountryMeta.code === 'PK'
                      ? 'e.g. DHA Phase 5 Lahore'
                      : formCountryMeta.code === 'IR'
                        ? 'e.g. Tehran Central'
                        : 'e.g. Main Branch'
                }
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </label>

            {/* 6. Currency (AUTOMATIC from Country) */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">
                6. Currency (Auto From Country)
              </span>
              <div className="w-full bg-emerald-100 border border-emerald-400 rounded-lg px-3 py-2 text-emerald-950 font-black flex items-center justify-between">
                <span>
                  {formCountryMeta.name} = {formCountryMeta.currency}
                </span>
                <span className="text-[10px] font-bold uppercase text-emerald-800">AUTO</span>
              </div>
            </label>

            {/* Optional Mobile Wallet + Status */}
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">
                Mobile Payment Wallet (Optional)
              </span>
              <input
                type="text"
                value={mobileProvider}
                onChange={(e) => setMobileProvider(e.target.value)}
                placeholder={formBankingDefaults.defaultMobileAccount}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Mobile Pay Number (Optional)</span>
              <input
                type="text"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder={formBankingDefaults.defaultMobilePlaceholder}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-bold"
              >
                <option value="Active">Active (Shown in {formCountryMeta.name})</option>
                <option value="Inactive">Inactive (Hidden Everywhere)</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-emerald-200">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer shadow-sm"
            >
              {editingId
                ? `Save Changes (${formCountryMeta.name})`
                : `Save Account (${formCountryMeta.name} - ${formCountryMeta.currency})`}
            </button>
          </div>
        </form>
      )}

      {/* ==================== GLOBAL + COUNTRY-WISE ACCOUNT LIST ==================== */}
      {filteredAccounts.length === 0 ? (
        <div className="rounded-xl bg-[#F5F7FA] border border-dashed border-slate-300 p-6 text-center space-y-2">
          <p className="text-xs font-bold text-slate-800">
            No company bank accounts saved for {effectiveFilter === 'ALL' ? 'any country' : effectiveFilter} yet.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={!isSuperAdmin}
              onClick={openAddGlobalMobileForm}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-black cursor-pointer disabled:opacity-50"
            >
              + Add Global Mobile Payment
            </button>
            <button
              type="button"
              disabled={!isSuperAdmin}
              onClick={openAddGlobalForm}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer disabled:opacity-50"
            >
              + Add Global Account
            </button>
            <button
              type="button"
              disabled={!isSuperAdmin}
              onClick={openAddCountryForm}
              className="px-4 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              + Add New Account For {effectiveFilter === 'ALL' ? 'Selected Country' : effectiveFilter}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {pagedAccounts.map((acc) => {
            const isActive = acc.status === 'Active';
            const isGlbMobile = isGlobalMobileAccount(acc);
            const isGlobal = isGlobalBankAccount(acc);
            const dispMobileName = acc.mobileName || acc.mobilePayProvider || acc.bankName;
            const dispNumber = acc.contactNumber || acc.accountNumber;
            const dispPayNumber = acc.paymentNumber || acc.mobilePayNumber || acc.iban;
            return (
              <div
                key={acc.id}
                className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                  isGlbMobile
                    ? isActive
                      ? 'bg-gradient-to-br from-teal-50 via-white to-emerald-50 border-2 border-teal-500 shadow-xs'
                      : 'bg-slate-100 border-2 border-teal-200 opacity-85'
                    : isGlobal
                      ? isActive
                        ? 'bg-gradient-to-br from-indigo-50 via-white to-emerald-50 border-2 border-indigo-400 shadow-xs'
                        : 'bg-slate-100 border-2 border-indigo-200 opacity-85'
                      : isActive
                        ? 'bg-[#F8FAFC] border-emerald-300'
                        : 'bg-slate-100 border-slate-300 opacity-85'
                }`}
              >
                {/* TOP VISIBILITY BAR: Separate ON / OFF Toggle Button ON TOP of this Account */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isActive ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                    />
                    <span className="text-[11px] font-extrabold text-slate-800 truncate">
                      {isActive
                        ? 'Visible on Customer & Partner Profile'
                        : 'Hidden on Customer & Partner Profile'}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    disabled={!isSuperAdmin}
                    aria-checked={isActive}
                    aria-label={`Toggle visibility for ${acc.bankName}`}
                    onClick={() => {
                      const toggled = toggleCompanyBankAccountStatus(acc.id);
                      if (toggled) {
                        const scopeLabel =
                          isGlbMobile || isGlobal
                            ? 'ALL 195 Countries (Customers & Partners)'
                            : toggled.countryName;
                        onNotify(
                          toggled.status === 'Active'
                            ? `${toggled.countryFlag} ${toggled.bankName} turned ON — Shown in ${scopeLabel} ✅`
                            : `${toggled.countryFlag} ${toggled.bankName} turned OFF — Hidden in ${scopeLabel}`
                        );
                      }
                    }}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[11px] font-black border cursor-pointer disabled:opacity-50 transition-colors shrink-0 ${
                      isActive
                        ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700 shadow-xs'
                        : 'bg-rose-600 border-rose-700 text-white hover:bg-rose-700 shadow-xs'
                    }`}
                  >
                    <span
                      className={`w-6 h-3.5 rounded-full p-0.5 flex items-center transition-all ${
                        isActive ? 'bg-white/30 justify-end' : 'bg-black/25 justify-start'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-white" />
                    </span>
                    <span>{isActive ? 'ON' : 'OFF'}</span>
                  </button>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isGlbMobile ? (
                      <div className="w-8 h-8 rounded-full bg-teal-600 text-white flex items-center justify-center text-base shrink-0 shadow-xs">
                        📱
                      </div>
                    ) : isGlobal ? (
                      <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center text-base shrink-0 shadow-xs">
                        🌍
                      </div>
                    ) : (
                      <CountryFlagBadge
                        code={acc.countryCode}
                        flag={acc.countryFlag}
                        name={acc.countryName}
                        size={28}
                      />
                    )}
                    <div className="min-w-0">
                      {isGlbMobile ? (
                        <>
                          <div className="text-sm sm:text-base font-black text-teal-950 break-words">
                            📱 GLOBAL MOBILE PAYMENT - All 195 Countries
                          </div>
                          <div className="text-xs font-extrabold text-teal-800">
                            {dispMobileName} · MULTI CURRENCY ({(acc.acceptedCurrencies || GLOBAL_ACCEPTED_CURRENCIES).join(', ')})
                          </div>
                        </>
                      ) : isGlobal ? (
                        <>
                          <div className="text-sm sm:text-base font-black text-indigo-950 break-words">
                            🌍 GLOBAL ACCOUNT - All 195 Countries
                          </div>
                          <div className="text-xs font-extrabold text-indigo-800">
                            {acc.bankName} · MULTI CURRENCY ({(acc.acceptedCurrencies || GLOBAL_ACCEPTED_CURRENCIES).join(', ')})
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-xs sm:text-sm font-extrabold text-slate-950 break-words">
                            {acc.countryFlag} {acc.countryName} - {acc.bankName}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-600">
                            Branch: {acc.branch || 'Main Branch'} · Currency:{' '}
                            <span className="font-extrabold text-emerald-800">{acc.currencyCode}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 ${
                      isActive ? 'bg-[#22C55E] text-white' : 'bg-red-600 text-white'
                    }`}
                  >
                    {isActive ? 'ON · Active' : 'OFF · Inactive'}
                  </span>
                </div>

                {isGlbMobile ? (
                  <div className="rounded-lg bg-white border border-teal-200 p-2.5 text-xs space-y-1">
                    <div>
                      <span className="text-slate-500 font-semibold">Bank / Mobile Name: </span>
                      <strong className="text-slate-950">{dispMobileName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 font-semibold">Account Title: </span>
                      <strong className="text-slate-950">{acc.accountTitle}</strong>
                    </div>
                    <div className="font-mono font-bold text-slate-900 break-all">
                      <span className="font-sans text-slate-500 font-semibold">Number: </span>
                      {dispNumber}
                    </div>
                    <div className="font-mono font-bold text-teal-900 break-all">
                      <span className="font-sans text-slate-500 font-semibold">Account Number / IBAN: </span>
                      {dispPayNumber}
                    </div>
                    <div className="text-[11px] font-bold text-teal-800">
                      Payment Rule: {acc.paymentRuleNote || 'Customer Mobile Payment + Partner Payout (All 195 Countries)'}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg bg-white border border-slate-200 p-2.5 text-xs space-y-1">
                    <div>
                      <span className="text-slate-500 font-semibold">Bank Name: </span>
                      <strong className="text-slate-950">{acc.bankName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 font-semibold">Account Title: </span>
                      <strong className="text-slate-950">{acc.accountTitle}</strong>
                    </div>
                    <div className="font-mono font-bold text-slate-900 break-all">
                      <span className="font-sans text-slate-500 font-semibold">Account Number / IBAN: </span>
                      {acc.iban || acc.accountNumber}
                    </div>
                    {acc.accountNumber && acc.iban && acc.accountNumber !== acc.iban && (
                      <div className="font-mono text-[11px] text-slate-700 break-all">
                        <span className="font-sans text-slate-500 font-semibold">Account Number: </span>
                        {acc.accountNumber}
                      </div>
                    )}
                    {isGlobal && (
                      <div className="text-[11px] font-bold text-indigo-800">
                        Payment Rule: {acc.paymentRuleNote || 'Customer Payment + Partner Payout (All 195 Countries)'}
                      </div>
                    )}
                    {acc.mobilePayNumber && (
                      <div className="text-[11px] text-emerald-800 font-semibold">
                        {isGlobal ? 'Global Wallet' : 'Mobile Pay'}:{' '}
                        {acc.mobilePayProvider || 'Wallet'} ·{' '}
                        <span className="font-mono font-bold">{acc.mobilePayNumber}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={!isSuperAdmin}
                    onClick={() => openEditForm(acc)}
                    className="px-3 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-black text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={!isSuperAdmin}
                    onClick={() => setDeleteTarget(acc)}
                    className="px-3 py-1.5 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <AdminPaginationBar
        page={safeAccountPage}
        totalItems={filteredAccounts.length}
        pageSize={ACCOUNTS_PAGE_SIZE}
        itemLabel="bank accounts"
        onPageChange={setAccountPage}
      />

      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Company Bank Account?"
        message={
          deleteTarget
            ? `Delete ${deleteTarget.countryFlag} ${deleteTarget.countryName} — ${deleteTarget.bankName} (${deleteTarget.iban || deleteTarget.accountNumber})?`
            : ''
        }
        confirmVariant="delete"
        confirmLabel="Yes, Delete Account"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteCompanyBankAccount(deleteTarget.id);
            onNotify(`Deleted bank account for ${deleteTarget.countryName}.`);
          }
          setDeleteTarget(null);
        }}
      />
    </section>

    <AdminPaymentProofsPanel onNotify={onNotify} />
    </div>
  );
}
