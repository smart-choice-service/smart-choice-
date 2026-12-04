import { useMemo, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations } from '../utils/appTranslations';
import {
  GLOBAL_ACCEPTED_CURRENCIES,
  isGlobalBankAccount,
  isGlobalMobileAccount,
  useCompanyBankAccounts,
} from '../utils/adminPanelStore';
import { getCountryBankingConfig } from '../utils/i18nAndCurrency';
import { CustomerPaymentProofBox } from './CustomerPaymentProofBox';

interface CompanyPaymentBannerProps {
  variant?: 'light' | 'dark' | 'strip';
  serviceName?: string;
  serviceId?: string;
  countryCode?: string;
  allowProofUpload?: boolean;
  defaultAmount?: number;
  defaultPaymentMethod?: string;
  defaultOrderId?: string;
  defaultCustomerName?: string;
  defaultCustomerPhone?: string;
}

export function CompanyPaymentBanner({
  variant = 'light',
  serviceName,
  serviceId,
  countryCode,
  allowProofUpload = true,
  defaultAmount,
  defaultPaymentMethod,
  defaultOrderId,
  defaultCustomerName,
  defaultCustomerPhone,
}: CompanyPaymentBannerProps) {
  const { selectedCountry } = useGlobalCurrency();
  const { t: at } = useAppTranslations();
  const resolvedCode = (countryCode || selectedCountry.code || 'AE').trim().toUpperCase();
  const lookupCode = resolvedCode === 'ALL' ? 'AE' : resolvedCode;
  const activeAccounts = useCompanyBankAccounts(lookupCode);
  const bankingCfg = getCountryBankingConfig(lookupCode);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [stripExpanded, setStripExpanded] = useState(false);
  const [stripProofOpen, setStripProofOpen] = useState(false);

  // Strictly display ONLY accounts turned ON in Admin (no fallback synthesis)
  const {
    displayAccounts,
    countryPrimary,
    globalBankPrimary,
    globalMobilePrimary,
    localMobileProvider,
    localMobileNumber,
    localMobileNote,
  } = useMemo(() => {
    const rawCountry = activeAccounts.find((a) => !isGlobalBankAccount(a)) ?? null;
    const rawGlobalBanks = activeAccounts.filter(
      (a) => isGlobalBankAccount(a) && !isGlobalMobileAccount(a)
    );
    const rawGlobalMobiles = activeAccounts.filter(
      (a) => isGlobalBankAccount(a) && isGlobalMobileAccount(a)
    );

    const primaryGlobalBank = rawGlobalBanks[0] ?? null;
    const primaryGlobalMobile = rawGlobalMobiles[0] ?? null;

    const mobProvider = rawCountry?.mobilePayProvider?.trim() || '';
    const mobNumber = rawCountry?.mobilePayNumber?.trim() || '';
    const mobNote =
      rawCountry?.mobilePayNote?.trim() ||
      (mobProvider ? `Send payment to Company Mobile Account (${mobProvider}) & upload screenshot.` : '');

    return {
      displayAccounts: activeAccounts,
      countryPrimary: rawCountry,
      globalBankPrimary: primaryGlobalBank,
      globalMobilePrimary: primaryGlobalMobile,
      localMobileProvider: mobProvider,
      localMobileNumber: mobNumber,
      localMobileNote: mobNote,
    };
  }, [activeAccounts]);

  const copyValue = (key: string, val: string) => {
    if (!val) return;
    try {
      void navigator.clipboard?.writeText(val);
    } catch {
      // ignore clipboard errors
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const isDark = variant === 'dark';
  const countryAccNumber = countryPrimary ? countryPrimary.iban || countryPrimary.accountNumber : '';
  const globalBankAccNumber = globalBankPrimary
    ? globalBankPrimary.iban || globalBankPrimary.accountNumber
    : '';
  const globalMobilePayId = globalMobilePrimary
    ? globalMobilePrimary.paymentNumber ||
      globalMobilePrimary.mobilePayNumber ||
      globalMobilePrimary.contactNumber ||
      globalMobilePrimary.accountNumber
    : '';

  if (variant === 'strip') {
    return (
      <div className="shrink-0 bg-gradient-to-r from-blue-50 via-white to-indigo-50 border-b border-slate-200 px-3 sm:px-4 py-1.5 text-slate-900">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
            <span className="inline-flex items-center gap-1 font-extrabold text-blue-700">
              <span>{countryPrimary?.countryFlag || bankingCfg.flag}</span>
              <span>Company Pay ({countryPrimary?.currencyCode || bankingCfg.currencyCode}):</span>
            </span>

            {displayAccounts.length === 0 ? (
              <span className="text-slate-500 font-semibold">
                No Company Bank Accounts currently visible
              </span>
            ) : (
              <>
                {/* 1) Company Bank Account (Only when ON in Admin) */}
                {countryPrimary && countryAccNumber && (
                  <span className="inline-flex items-center gap-1 text-slate-800 font-semibold">
                    <span className="font-bold">🏦 {countryPrimary.bankName}</span>
                    <span className="font-mono text-slate-950 font-bold bg-white border border-slate-300 rounded px-1.5 py-0.5">
                      {countryAccNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyValue('strip-bank', countryAccNumber)}
                      className="px-1.5 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {copiedKey === 'strip-bank' ? at.ibanCopiedBadge : at.copyBtn}
                    </button>
                  </span>
                )}

                {/* 2) Company Mobile Payment (Only when Country account is ON and has Mobile Pay) */}
                {countryPrimary && localMobileNumber && (
                  <span className="inline-flex items-center gap-1 text-slate-800 font-semibold">
                    <span className="text-emerald-700 font-bold">
                      📱 {localMobileProvider || 'Mobile Pay'}:
                    </span>
                    <span className="font-mono text-slate-950 font-bold bg-white border border-slate-300 rounded px-1.5 py-0.5">
                      {localMobileNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyValue('strip-mobile', localMobileNumber)}
                      className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {copiedKey === 'strip-mobile' ? 'Copied!' : 'Copy'}
                    </button>
                  </span>
                )}

                {/* 3) Global Bank Account (Shown ONLY when ON in Admin) */}
                {globalBankPrimary && (
                  <span className="inline-flex items-center gap-1 text-indigo-950 font-semibold">
                    <span className="font-extrabold text-indigo-800">
                      🌍 Global Bank ({globalBankPrimary.bankName}):
                    </span>
                    <span className="font-mono text-indigo-950 font-bold bg-indigo-50 border border-indigo-300 rounded px-1.5 py-0.5">
                      {globalBankAccNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyValue('strip-global', globalBankAccNumber)}
                      className="px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {copiedKey === 'strip-global' ? 'Copied!' : 'Copy'}
                    </button>
                  </span>
                )}

                {/* 4) Global Mobile Payment (Shown ONLY when ON in Admin) */}
                {globalMobilePrimary && globalMobilePayId && (
                  <span className="inline-flex items-center gap-1 text-teal-950 font-semibold">
                    <span className="font-extrabold text-teal-800">
                      📱 Global Mobile ({globalMobilePrimary.mobileName || globalMobilePrimary.bankName}):
                    </span>
                    <span className="font-mono text-teal-950 font-bold bg-teal-50 border border-teal-300 rounded px-1.5 py-0.5">
                      {globalMobilePayId}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyValue('strip-global-mobile', globalMobilePayId)}
                      className="px-1.5 py-0.5 rounded bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {copiedKey === 'strip-global-mobile' ? 'Copied!' : 'Copy'}
                    </button>
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {allowProofUpload && (
              <button
                type="button"
                onClick={() => setStripProofOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-extrabold cursor-pointer shadow-xs"
              >
                <span className="material-symbols-outlined text-[13px]">photo_camera</span>
                <span>{stripProofOpen ? 'Close Photo Box' : 'Send Payment Photo'}</span>
              </button>
            )}
            {displayAccounts.length > 0 && (
              <button
                type="button"
                onClick={() => setStripExpanded((v) => !v)}
                className="text-[10px] font-extrabold text-orange-700 hover:underline cursor-pointer shrink-0"
              >
                {stripExpanded
                  ? 'Hide Details ▲'
                  : `All Accounts (${displayAccounts.length}) ▼`}
              </button>
            )}
          </div>
        </div>

        {stripExpanded && displayAccounts.length > 0 && (
          <div className="max-w-5xl mx-auto mt-2 pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
            {displayAccounts.map((acc) => {
              const isGlbMobile = isGlobalMobileAccount(acc);
              const isGlb = isGlobalBankAccount(acc);
              const accNo = isGlbMobile
                ? acc.paymentNumber || acc.mobilePayNumber || acc.iban || acc.accountNumber
                : acc.iban || acc.accountNumber;
              const mobName = acc.mobileName || acc.mobilePayProvider || acc.bankName;
              const mobContact = acc.contactNumber || acc.accountNumber;
              return (
                <div
                  key={acc.id}
                  className={`rounded-lg p-2.5 space-y-1 border ${
                    isGlbMobile
                      ? 'bg-teal-50/90 border-teal-300'
                      : isGlb
                        ? 'bg-indigo-50/80 border-indigo-300'
                        : 'bg-white border-blue-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`font-extrabold ${
                        isGlbMobile ? 'text-teal-900' : isGlb ? 'text-indigo-900' : 'text-blue-800'
                      }`}
                    >
                      {isGlbMobile
                        ? '📱 GLOBAL MOBILE PAYMENT - All 195 Countries'
                        : isGlb
                          ? '🌍 GLOBAL BANK ACCOUNT - All 195 Countries'
                          : `${acc.countryFlag} ${acc.countryName} — ${acc.bankName} (${acc.currencyCode})`}
                    </div>
                    <button
                      type="button"
                      onClick={() => copyValue(`strip-${acc.id}`, accNo)}
                      className={`px-1.5 py-0.5 rounded text-white text-[10px] font-bold cursor-pointer shrink-0 ${
                        isGlbMobile ? 'bg-teal-600 hover:bg-teal-700' : 'bg-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      {copiedKey === `strip-${acc.id}` ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  {isGlbMobile ? (
                    <>
                      <div className="text-slate-700">
                        Bank / Mobile Name: <strong className="text-slate-950">{mobName}</strong>
                      </div>
                      <div className="text-slate-700">
                        Account Title: <strong className="text-slate-950">{acc.accountTitle}</strong>
                      </div>
                      <div className="text-slate-700">
                        Number: <span className="font-mono font-bold text-slate-950 break-all">{mobContact}</span>
                      </div>
                      <div className="text-slate-700">
                        Account Number / IBAN:{' '}
                        <span className="font-mono font-bold text-teal-900 break-all">{accNo}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-slate-700">
                        Bank Name: <strong className="text-slate-950">{acc.bankName}</strong>
                      </div>
                      <div className="text-slate-700">
                        Account Title: <strong className="text-slate-950">{acc.accountTitle}</strong>
                        {acc.swiftCode ? ` · SWIFT: ${acc.swiftCode}` : ''}
                      </div>
                      <div className="text-slate-700">
                        Account Number / IBAN:{' '}
                        <span className="font-mono font-bold text-slate-950 break-all">{accNo}</span>
                      </div>
                      {acc.mobilePayNumber && (
                        <div className="text-emerald-800 font-semibold">
                          📱 {acc.mobilePayProvider || 'Mobile Pay'}:{' '}
                          <span className="font-mono font-bold">{acc.mobilePayNumber}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {allowProofUpload && stripProofOpen && (
          <div className="max-w-5xl mx-auto mt-2 pt-2 border-t border-slate-200">
            <CustomerPaymentProofBox
              variant="light"
              serviceId={serviceId}
              serviceName={serviceName || 'Smart Choice'}
              countryCode={lookupCode}
              defaultAmount={defaultAmount}
              defaultPaymentMethod={defaultPaymentMethod}
              defaultOrderId={defaultOrderId}
              defaultCustomerName={defaultCustomerName}
              defaultCustomerPhone={defaultCustomerPhone}
              compact
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl p-3 space-y-2.5 border ${
        isDark
          ? 'bg-slate-900/75 border-sky-400/35 text-white'
          : 'bg-[#F5F7FA] border-blue-200 text-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`material-symbols-outlined text-[17px] ${
              isDark ? 'text-sky-300' : 'text-blue-600'
            }`}
          >
            account_balance
          </span>
          <span
            className={`text-[11px] font-extrabold uppercase tracking-wide ${
              isDark ? 'text-white' : 'text-slate-950'
            }`}
          >
            {bankingCfg.flag} Company Bank Accounts
            {serviceName ? ` (${serviceName})` : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
              isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {bankingCfg.countryName} · {bankingCfg.currencyCode}
          </span>
          {(globalBankPrimary || globalMobilePrimary) && (
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                isDark ? 'bg-indigo-500/30 text-indigo-200' : 'bg-indigo-100 text-indigo-900'
              }`}
            >
              🌍 Global (195 Countries) · MULTI CURRENCY
            </span>
          )}
        </div>
      </div>

      {displayAccounts.length === 0 ? (
        <div
          className={`rounded-lg p-3 border text-xs font-semibold ${
            isDark
              ? 'bg-white/5 border-white/15 text-slate-300'
              : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          No Company Bank Accounts are currently visible (turned OFF in Admin).
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
          {displayAccounts.map((acc) => {
            const isGlbMobile = isGlobalMobileAccount(acc);
            const isGlb = isGlobalBankAccount(acc);
            const accNumberVal = isGlbMobile
              ? acc.paymentNumber || acc.mobilePayNumber || acc.iban || acc.accountNumber
              : acc.iban || acc.accountNumber;
            const mobName = acc.mobileName || acc.mobilePayProvider || acc.bankName;
            const mobContact = acc.contactNumber || acc.accountNumber;
            return (
              <div
                key={acc.id}
                className={`rounded-lg p-2.5 border space-y-1 ${
                  isGlbMobile
                    ? isDark
                      ? 'bg-teal-950/60 border-teal-400/50'
                      : 'bg-gradient-to-br from-teal-50 to-white border-teal-300 shadow-xs'
                    : isGlb
                      ? isDark
                        ? 'bg-indigo-950/60 border-indigo-400/50'
                        : 'bg-gradient-to-br from-indigo-50 to-white border-indigo-300 shadow-xs'
                      : isDark
                        ? 'bg-white/10 border-white/15'
                        : 'bg-white border-blue-200 shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-extrabold ${
                      isGlbMobile
                        ? isDark
                          ? 'text-teal-200'
                          : 'text-teal-900'
                        : isGlb
                          ? isDark
                            ? 'text-indigo-200'
                            : 'text-indigo-900'
                          : isDark
                            ? 'text-sky-300'
                            : 'text-blue-700'
                    }`}
                  >
                    {isGlbMobile
                      ? '📱 GLOBAL MOBILE PAYMENT - All 195 Countries'
                      : isGlb
                        ? '🌍 GLOBAL BANK ACCOUNT - All 195 Countries'
                        : `🏦 ${acc.countryFlag} ${acc.bankName}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue(`iban-${acc.id}`, accNumberVal)}
                    className={`px-2 py-0.5 rounded text-white text-[10px] font-bold cursor-pointer shrink-0 ${
                      isGlbMobile ? 'bg-teal-600 hover:bg-teal-700' : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {copiedKey === `iban-${acc.id}`
                      ? at.ibanCopiedBadge
                      : isGlbMobile
                        ? 'Copy Pay ID'
                        : at.copyBtn}
                  </button>
                </div>
                {isGlbMobile ? (
                  <>
                    <div className={isDark ? 'text-slate-200' : 'text-slate-700'}>
                      Bank / Mobile Name:{' '}
                      <strong className={isDark ? 'text-white' : 'text-slate-950'}>{mobName}</strong>
                    </div>
                    <div className={isDark ? 'text-slate-200' : 'text-slate-700'}>
                      Account Title:{' '}
                      <strong className={isDark ? 'text-white' : 'text-slate-950'}>{acc.accountTitle}</strong>
                    </div>
                    <div className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                      Number:{' '}
                      <span className={`font-mono font-bold ${isDark ? 'text-white' : 'text-slate-950'}`}>
                        {mobContact}
                      </span>
                    </div>
                    <div className={`font-mono font-bold break-all ${isDark ? 'text-amber-300' : 'text-teal-950'}`}>
                      <span className={`font-sans font-semibold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                        Account Number / IBAN:{' '}
                      </span>
                      {accNumberVal}
                    </div>
                  </>
                ) : (
                  <>
                    <div className={isDark ? 'text-slate-200' : 'text-slate-700'}>
                      Bank Name:{' '}
                      <strong className={isDark ? 'text-white' : 'text-slate-950'}>{acc.bankName}</strong>
                    </div>
                    <div className={isDark ? 'text-slate-200' : 'text-slate-700'}>
                      Account Title:{' '}
                      <strong className={isDark ? 'text-white' : 'text-slate-950'}>{acc.accountTitle}</strong>
                      {acc.swiftCode ? ` · SWIFT: ${acc.swiftCode}` : ''}
                    </div>
                    <div className={`font-mono font-bold break-all ${isDark ? 'text-amber-300' : 'text-slate-950'}`}>
                      <span className={`font-sans font-semibold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                        Account Number / IBAN:{' '}
                      </span>
                      {accNumberVal}
                    </div>
                    {acc.accountNumber && acc.iban && acc.accountNumber !== acc.iban && (
                      <div className={`font-mono text-[10px] break-all ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                        Account Number: {acc.accountNumber}
                      </div>
                    )}
                    <div className={isDark ? 'text-slate-300' : 'text-slate-600'}>
                      {isGlb ? 'Coverage: ' : 'Branch: '}
                      <strong className={isDark ? 'text-white' : 'text-slate-950'}>
                        {isGlb
                          ? `ALL 195 COUNTRIES (${(acc.acceptedCurrencies || GLOBAL_ACCEPTED_CURRENCIES).join(', ')})`
                          : acc.branch}
                      </strong>{' '}
                      · {acc.currencyCode}
                    </div>
                  </>
                )}
              </div>
            );
          })}

          {/* Local Country Company Mobile Payment Card — Shown ONLY if Country account is ON & has Mobile Pay */}
          {countryPrimary && localMobileNumber && (
            <div
              className={`rounded-lg p-2.5 border space-y-1 ${
                isDark ? 'bg-white/10 border-emerald-400/35' : 'bg-white border-emerald-200 shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`font-extrabold ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                  📱 {countryPrimary.countryName} Company Mobile Payment
                </span>
                <button
                  type="button"
                  onClick={() => copyValue('mobile', localMobileNumber)}
                  className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer shrink-0"
                >
                  {copiedKey === 'mobile' ? at.ibanCopiedBadge : at.copyBtn}
                </button>
              </div>
              <div className={isDark ? 'text-slate-200' : 'text-slate-700'}>
                Mobile Apps:{' '}
                <strong className={isDark ? 'text-white' : 'text-slate-950'}>
                  {localMobileProvider || 'Mobile Pay'}
                </strong>
              </div>
              <div className={`font-mono font-extrabold text-xs ${isDark ? 'text-amber-300' : 'text-slate-950'}`}>
                {localMobileNumber}
              </div>
              {localMobileNote && (
                <div className={`text-[10px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  {localMobileNote}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Camera / Gallery Payment Screenshot Box (Shown to All Customers) */}
      {allowProofUpload && (
        <CustomerPaymentProofBox
          variant={variant}
          serviceId={serviceId}
          serviceName={serviceName || 'Smart Choice'}
          countryCode={lookupCode}
          defaultAmount={defaultAmount}
          defaultPaymentMethod={defaultPaymentMethod}
          defaultOrderId={defaultOrderId}
          defaultCustomerName={defaultCustomerName}
          defaultCustomerPhone={defaultCustomerPhone}
          compact
        />
      )}
    </div>
  );
}
