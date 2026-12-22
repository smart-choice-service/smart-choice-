import { useState } from 'react';
import {
  type CreditUdharEntry,
  getCreditUdharAgeDays,
  getCreditUdharRemaining,
} from '../../utils/adminPanelStore';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { CountryFlagBadge } from '../CountryFlagBadge';

export function AdminTopCreditUdharAlertBanner({
  entries,
  onOpenSection,
  onMarkPaid,
}: {
  entries: CreditUdharEntry[];
  onOpenSection: () => void;
  onMarkPaid: (entry: CreditUdharEntry) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  if (entries.length === 0) return null;

  const entryMetas = entries.map((e) =>
    resolveCountryMeta({
      countryCode: e.countryCode,
      city: e.city,
      mobile: e.mobile,
    })
  );
  const totalsByCurrency = new Map<string, number>();
  entries.forEach((e, idx) => {
    const cur = entryMetas[idx].currency;
    totalsByCurrency.set(cur, (totalsByCurrency.get(cur) || 0) + getCreditUdharRemaining(e));
  });
  const totalSummaryText = Array.from(totalsByCurrency.entries())
    .map(([cur, amt]) => formatAmountForCountry(amt, cur))
    .join(' · ');

  return (
    <section className="rounded-2xl bg-gradient-to-r from-rose-50 via-amber-50 to-white border-2 border-rose-400 shadow-sm p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-600 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-extrabold text-rose-950">
              1 Month Credit / Udhar Alert ({entries.length} Partner/Customer Due · {totalSummaryText})
            </div>
            <div className="text-[11px] font-semibold text-rose-800">
              Automatic Top Screen List — Jin Partner / Customer ka 1 Month poora ho gaya hai:
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-[11px] font-bold text-rose-900 cursor-pointer"
          >
            {expanded ? 'Minimize' : 'Show List'}
          </button>
          <button
            type="button"
            onClick={onOpenSection}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer shadow-xs"
          >
            Open Credit / Udhar
          </button>
        </div>
      </div>

      {expanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {entries.map((entry, idx) => {
            const ageDays = getCreditUdharAgeDays(entry);
            const remaining = getCreditUdharRemaining(entry);
            const eMeta = entryMetas[idx];
            const formattedPhone = formatPhoneWithCountryCode(entry.mobile, eMeta.code);
            return (
              <div
                key={`banner-${entry.id}`}
                className="rounded-xl bg-white border border-rose-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                        entry.accountType === 'partner'
                          ? 'bg-orange-500 text-white'
                          : 'bg-blue-600 text-white'
                      }`}
                    >
                      {entry.accountType === 'partner' ? 'Partner' : 'Customer'}
                    </span>
                    <CountryFlagBadge code={eMeta.code} flag={eMeta.flag} name={eMeta.name} size={14} />
                    <span className="font-extrabold text-slate-950 truncate">{entry.fullName}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-black">
                      {eMeta.code} ({eMeta.dialCode}) · {eMeta.currency}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-black">
                      {ageDays} Days (1M+)
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 font-semibold truncate">
                    {formattedPhone} · {entry.city} · Due: {entry.dueDate}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-black text-rose-700">
                    {formatAmountForCountry(remaining, eMeta.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onMarkPaid(entry)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer"
                  >
                    Mark Paid
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
