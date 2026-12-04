import { useMemo } from 'react';
import { getCountryBankingConfig } from '../utils/i18nAndCurrency';
import { useAppTranslations } from '../utils/appTranslations';

export const STANDARD_PARTNER_BANKS = [
  'HBL',
  'Meezan Bank',
  'Bank Al Habib',
  'UBL',
  'MCB',
  'Allied Bank',
  'Bank Alfalah',
  'Emirates NBD',
  'ADCB',
  'Dubai Islamic Bank',
  'First Abu Dhabi Bank (FAB)',
  'Mashreq Bank',
  'RAKBANK',
  'Al Rajhi Bank',
  'HDFC Bank',
  'State Bank of India (SBI)',
  'Dutch-Bangla Bank',
  'Other',
] as const;

export interface PartnerBankYesNoSectionProps {
  hasBankAccount: boolean | null;
  onChangeHasBankAccount: (val: boolean) => void;
  bankName: string;
  onChangeBankName: (val: string) => void;
  accountHolderName: string;
  onChangeAccountHolderName: (val: string) => void;
  accountNumberOrIban: string;
  onChangeAccountNumberOrIban: (val: string) => void;
  branchName: string;
  onChangeBranchName: (val: string) => void;
  countryCode?: string;
  theme?: 'light' | 'dark';
  compact?: boolean;
}

export function PartnerBankYesNoSection({
  hasBankAccount,
  onChangeHasBankAccount,
  bankName,
  onChangeBankName,
  accountHolderName,
  onChangeAccountHolderName,
  accountNumberOrIban,
  onChangeAccountNumberOrIban,
  branchName,
  onChangeBranchName,
  countryCode = 'AE',
  theme = 'light',
  compact = false,
}: PartnerBankYesNoSectionProps) {
  const { t: at } = useAppTranslations();
  const bankingConfig = useMemo(() => getCountryBankingConfig(countryCode), [countryCode]);

  const bankDropdownOptions = useMemo(() => {
    const countryBanks = bankingConfig.banks.map((b) => b.name);
    const trimmedSaved = bankName.trim();
    return Array.from(
      new Set([
        ...countryBanks,
        ...STANDARD_PARTNER_BANKS,
        ...(trimmedSaved ? [trimmedSaved] : []),
      ])
    );
  }, [bankingConfig.banks, bankName]);

  const isDark = theme === 'dark';
  const labelCls = isDark ? 'text-slate-300' : 'text-slate-700';
  const inputCls = isDark
    ? 'bg-[#060d20] border-slate-700 text-white placeholder-slate-400 focus:border-emerald-500'
    : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:border-slate-900';

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div
          className={`text-xs font-extrabold ${
            isDark ? 'text-white' : 'text-slate-950'
          }`}
        >
          {at.hasBankQuestion} <span className="text-rose-500">*</span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            aria-pressed={hasBankAccount === true}
            onClick={() => onChangeHasBankAccount(true)}
            className={`${
              compact ? 'min-h-[48px]' : 'min-h-[54px]'
            } sc-pressable px-2.5 sm:px-3 py-2 rounded-xl border-2 text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 sm:gap-2 text-center cursor-pointer transition-all ${
              hasBankAccount === true
                ? 'bg-emerald-600 border-slate-950 ring-2 ring-emerald-500/45 text-white shadow-md'
                : hasBankAccount === false
                  ? isDark
                    ? 'bg-[#09122b] border-slate-700 text-slate-400 opacity-55 hover:opacity-95 hover:border-emerald-500'
                    : 'bg-slate-50 border-slate-200 text-slate-500 opacity-60 hover:opacity-95 hover:border-emerald-500 hover:bg-emerald-50/60'
                  : isDark
                    ? 'bg-[#09122b] border-slate-700 text-slate-200 hover:border-emerald-500 hover:bg-emerald-950/40'
                    : 'bg-white border-slate-300 text-slate-900 hover:border-emerald-500 hover:bg-emerald-50'
            }`}
          >
            {hasBankAccount === true ? (
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-white text-emerald-700 shadow-xs shrink-0">
                <span className="material-symbols-outlined text-[15px] font-bold">check</span>
              </span>
            ) : (
              <span className="material-symbols-outlined text-[18px] shrink-0">
                account_balance
              </span>
            )}
            <span>{at.hasBankYes}</span>
          </button>

          <button
            type="button"
            aria-pressed={hasBankAccount === false}
            onClick={() => onChangeHasBankAccount(false)}
            className={`${
              compact ? 'min-h-[48px]' : 'min-h-[54px]'
            } sc-pressable px-2.5 sm:px-3 py-2 rounded-xl border-2 text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 sm:gap-2 text-center cursor-pointer transition-all ${
              hasBankAccount === false
                ? 'bg-amber-500 border-slate-950 ring-2 ring-emerald-500/45 text-slate-950 shadow-md'
                : hasBankAccount === true
                  ? isDark
                    ? 'bg-[#09122b] border-slate-700 text-slate-400 opacity-55 hover:opacity-95 hover:border-amber-500'
                    : 'bg-slate-50 border-slate-200 text-slate-500 opacity-60 hover:opacity-95 hover:border-amber-500 hover:bg-amber-50/60'
                  : isDark
                    ? 'bg-[#09122b] border-slate-700 text-slate-200 hover:border-amber-500 hover:bg-amber-950/30'
                    : 'bg-white border-slate-300 text-slate-900 hover:border-amber-500 hover:bg-amber-50'
            }`}
          >
            {hasBankAccount === false ? (
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600 text-white shadow-xs shrink-0">
                <span className="material-symbols-outlined text-[15px] font-bold">check</span>
              </span>
            ) : (
              <span className="material-symbols-outlined text-[18px] shrink-0">
                payments
              </span>
            )}
            <span>{at.hasBankNo}</span>
          </button>
        </div>
      </div>

      {hasBankAccount === true && (
        <div
          className={`rounded-xl border p-3 space-y-2.5 ${
            isDark
              ? 'bg-emerald-950/25 border-emerald-700/50'
              : 'bg-emerald-50/60 border-emerald-200'
          }`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className={`block text-[11px] font-bold mb-1 ${labelCls}`}>
                {at.bankNameLabel} <span className="text-rose-500">*</span>
              </label>
              <select
                value={bankName}
                onChange={(e) => onChangeBankName(e.target.value)}
                className={`w-full min-h-[40px] rounded-xl border px-3 text-xs font-semibold focus:outline-none ${inputCls}`}
              >
                <option value="">{at.selectBankOption}</option>
                {bankDropdownOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block text-[11px] font-bold mb-1 ${labelCls}`}>
                {at.accountHolderLabel} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={accountHolderName}
                onChange={(e) => onChangeAccountHolderName(e.target.value)}
                placeholder={at.accountHolderLabel}
                className={`w-full min-h-[40px] rounded-xl border px-3 text-xs focus:outline-none ${inputCls}`}
              />
            </div>

            <div>
              <label className={`block text-[11px] font-bold mb-1 ${labelCls}`}>
                {at.accountIbanLabel} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={accountNumberOrIban}
                onChange={(e) => onChangeAccountNumberOrIban(e.target.value.toUpperCase())}
                placeholder={bankingConfig.defaultAccountPlaceholder}
                className={`w-full min-h-[40px] rounded-xl border px-3 text-xs font-mono focus:outline-none ${inputCls}`}
              />
            </div>

            <div>
              <label className={`block text-[11px] font-bold mb-1 ${labelCls}`}>
                {at.branchOptionalLabel}
              </label>
              <input
                type="text"
                value={branchName}
                onChange={(e) => onChangeBranchName(e.target.value)}
                placeholder={at.branchOptionalLabel}
                className={`w-full min-h-[40px] rounded-xl border px-3 text-xs focus:outline-none ${inputCls}`}
              />
            </div>
          </div>
        </div>
      )}

      {hasBankAccount === false && (
        <div
          className={`rounded-xl border px-3 py-2.5 text-xs font-bold flex items-center gap-2 ${
            isDark
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0">
            payments
          </span>
          <span>{at.noBankCashNote}</span>
        </div>
      )}
    </div>
  );
}
