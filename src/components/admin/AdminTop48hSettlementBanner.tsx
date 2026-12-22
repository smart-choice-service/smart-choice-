import { useState } from 'react';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import {
  format48hDurationShort,
  type AdminSettlement48hAction,
  type Partner48hDueSummary,
} from '../../utils/partnerSettlement48h';
import { CountryFlagBadge } from '../CountryFlagBadge';

export function AdminTop48hSettlementBanner({
  summaries,
  onOpenSection,
  onQuickAction,
}: {
  summaries: Partner48hDueSummary[];
  onOpenSection: () => void;
  onQuickAction: (action: AdminSettlement48hAction, summary: Partner48hDueSummary) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const urgentList = summaries.filter(
    (s) => s.isOverdue48h || (s.hasManualWarning && s.totalPendingDue > 0)
  );
  if (urgentList.length === 0) return null;

  const totalsByCurrency = new Map<string, number>();
  urgentList.forEach((s) => {
    totalsByCurrency.set(
      s.currencyCode,
      (totalsByCurrency.get(s.currencyCode) || 0) + s.totalPendingDue
    );
  });
  const totalSummaryText = Array.from(totalsByCurrency.entries())
    .map(([cur, amt]) => formatAmountForCountry(amt, cur))
    .join(' · ');

  return (
    <section className="rounded-2xl bg-gradient-to-r from-rose-600/10 via-amber-50 to-white border-2 border-rose-500 shadow-sm p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="material-symbols-outlined text-[20px] text-rose-600 animate-pulse shrink-0">
            warning
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-extrabold text-rose-950">
              48-Hour Payment Overdue Alert ({urgentList.length} Partner
              {urgentList.length === 1 ? '' : 's'} · {totalSummaryText || 'Due'})
            </div>
            <div className="text-[11px] font-semibold text-rose-800">
              Partners who crossed 48 hours without depositing company dues — Warn, Mark Paid, Disable, Block, or Delete:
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
            Open 48h Payment Control
          </button>
        </div>
      </div>

      {expanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {urgentList.slice(0, 6).map((item) => {
            const meta = resolveCountryMeta({
              countryCode: item.countryCode,
              city: item.city,
              contactNumber: item.mobile,
            });
            const formattedPhone = formatPhoneWithCountryCode(item.mobile, meta.code);
            return (
              <div
                key={`48h-top-${item.partnerId}`}
                className="rounded-xl bg-white border border-rose-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-orange-500 text-white text-[10px] font-black uppercase">
                      {item.serviceLabel}
                    </span>
                    <CountryFlagBadge
                      code={meta.code}
                      flag={meta.flag}
                      name={meta.name}
                      size={14}
                    />
                    <span className="font-extrabold text-slate-950 truncate">
                      {item.shopName || item.partnerName}
                    </span>
                    {item.isOverdue48h ? (
                      <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-black">
                        +{format48hDurationShort(item.hoursOverdue)} (&gt;48h)
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black">
                        WARNED
                      </span>
                    )}
                    {item.isRestricted && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-black uppercase">
                        {item.approvalStatus}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 font-semibold truncate">
                    {formattedPhone} · {item.city || meta.name}
                    {item.pendingProofCount > 0
                      ? ` · ${item.pendingProofCount} receipt(s) pending`
                      : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <span className="font-black text-rose-700 tabular-nums mr-1">
                    {formatAmountForCountry(item.totalPendingDue, item.currencyCode)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onQuickAction('warn', item)}
                    className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-black cursor-pointer"
                  >
                    ⚠️ Warn
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickAction('mark_paid', item)}
                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer"
                  >
                    Mark Paid
                  </button>
                  {!item.isRestricted ? (
                    <button
                      type="button"
                      onClick={() => onQuickAction('block', item)}
                      className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-extrabold cursor-pointer"
                    >
                      Block
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onQuickAction('unblock', item)}
                      className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-extrabold cursor-pointer"
                    >
                      Activate
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
