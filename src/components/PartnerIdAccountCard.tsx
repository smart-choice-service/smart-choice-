import { useState } from 'react';
import { resolvePartnerIdAccountInfo, type PartnerIdAccountInput } from '../utils/partnerIdAccount';

interface PartnerIdAccountCardProps {
  account: PartnerIdAccountInput;
  theme?: 'light' | 'dark';
  compact?: boolean;
  walletBalanceLabel?: string;
  pendingDueLabel?: string;
  approvalStatusLabel?: string;
  onNotify?: (msg: string) => void;
}

export function PartnerIdAccountCard({
  account,
  theme = 'light',
  compact = false,
  walletBalanceLabel,
  pendingDueLabel,
  approvalStatusLabel,
  onNotify,
}: PartnerIdAccountCardProps) {
  const [copiedField, setCopiedField] = useState<'account' | 'id' | null>(null);
  const info = resolvePartnerIdAccountInfo(account);
  const isDark = theme === 'dark';

  const copyValue = async (val: string, field: 'account' | 'id', label: string) => {
    if (!val || val === '—') return;
    try {
      await navigator.clipboard.writeText(val);
    } catch {
      // ignore clipboard fallback failure
    }
    setCopiedField(field);
    onNotify?.(`${label} copied: ${val}`);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === field ? null : prev));
    }, 2000);
  };

  if (compact) {
    return (
      <div
        className={`rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
          isDark
            ? 'bg-[#081230] border-amber-400/40 text-white'
            : 'bg-gradient-to-r from-slate-900 to-slate-800 border-slate-700 text-white'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1">
            <span className="material-symbols-outlined text-[13px]">badge</span>
            <span>Partner ID Account ({info.serviceLabel})</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="font-mono font-black text-sm text-white tracking-wide">
              {info.idAccountNumber}
            </span>
            <span className="text-[11px] font-mono text-slate-300">
              Partner ID: {info.partnerId}
            </span>
            {info.idNumber && (
              <span className="text-[11px] font-mono text-emerald-300">
                ID Card: {info.idNumber}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void copyValue(info.idAccountNumber, 'account', 'Partner ID Account')}
          className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black cursor-pointer shrink-0 inline-flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[13px]">
            {copiedField === 'account' ? 'check' : 'content_copy'}
          </span>
          <span>{copiedField === 'account' ? 'Copied' : 'Copy ID Account'}</span>
        </button>
      </div>
    );
  }

  return (
    <section
      className={`rounded-2xl border p-4 space-y-3 shadow-sm ${
        isDark
          ? 'bg-gradient-to-br from-[#0b173a] via-[#0f204e] to-[#081028] border-amber-400/40 text-white'
          : 'bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 border-slate-700 text-white'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
            <span className="material-symbols-outlined text-[14px]">account_box</span>
            <span>Partner ID Account · {info.serviceLabel}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="font-mono text-lg sm:text-xl font-black text-white tracking-wider">
              {info.idAccountNumber}
            </span>
            {approvalStatusLabel && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-black text-emerald-200 uppercase">
                {approvalStatusLabel}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void copyValue(info.idAccountNumber, 'account', 'ID Account No')}
            className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black cursor-pointer inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[13px]">
              {copiedField === 'account' ? 'check' : 'content_copy'}
            </span>
            <span>{copiedField === 'account' ? 'Copied' : 'Copy Account ID'}</span>
          </button>
          <button
            type="button"
            onClick={() => void copyValue(info.partnerId, 'id', 'Partner ID')}
            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[13px]">
              {copiedField === 'id' ? 'check' : 'badge'}
            </span>
            <span>{copiedField === 'id' ? 'Copied ID' : 'Copy Partner ID'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
        <div className="rounded-xl bg-white/10 border border-white/10 px-3 py-2">
          <div className="text-[10px] font-bold uppercase text-slate-300">Partner ID</div>
          <div className="font-mono font-extrabold text-white break-all mt-0.5">
            {info.partnerId}
          </div>
        </div>
        <div className="rounded-xl bg-white/10 border border-white/10 px-3 py-2">
          <div className="text-[10px] font-bold uppercase text-slate-300">ID Card / License No</div>
          <div className="font-mono font-extrabold text-amber-200 break-all mt-0.5">
            {info.idNumber || 'Not Provided'}
          </div>
        </div>
        <div className="rounded-xl bg-white/10 border border-white/10 px-3 py-2">
          <div className="text-[10px] font-bold uppercase text-slate-300">Mobile &amp; Country</div>
          <div className="font-mono font-bold text-white break-all mt-0.5">
            {info.mobile || '—'} · {info.countryCode}
          </div>
        </div>
        <div className="rounded-xl bg-white/10 border border-white/10 px-3 py-2">
          <div className="text-[10px] font-bold uppercase text-slate-300">Gmail / Email</div>
          <div className="font-bold text-white break-all mt-0.5">
            {info.email || '—'}
          </div>
        </div>
      </div>

      {(walletBalanceLabel || pendingDueLabel || info.bankSummary || info.mobilePaySummary) && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-0.5">
          {walletBalanceLabel && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-emerald-200">
                ID Account Balance
              </div>
              <div className="text-sm font-black text-white tabular-nums mt-0.5">
                {walletBalanceLabel}
              </div>
            </div>
          )}
          {pendingDueLabel && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-amber-200">
                Company Due Pending
              </div>
              <div className="text-sm font-black text-amber-200 tabular-nums mt-0.5">
                {pendingDueLabel}
              </div>
            </div>
          )}
          {(info.bankSummary || info.mobilePaySummary) && (
            <div className="rounded-xl bg-white/10 border border-white/10 px-3 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-300">
                Linked Payout Account
              </div>
              <div className="text-[11px] font-bold text-white break-words mt-0.5">
                {info.bankSummary || info.mobilePaySummary}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
