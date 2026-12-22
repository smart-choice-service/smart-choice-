import { useEffect, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import { formatAmountForCountry } from '../../utils/countryMatching';
import { ActionButton } from '../ui/ActionButton';

export interface GenericPayoutHistoryItem {
  id: string;
  date: string;
  originalAmount: number;
  paidAmount: number;
  cumulativePaidAmount?: number;
  remainingAmount: number;
  note?: string;
}

export function OverpaymentWarningModal({
  isOpen,
  title = 'Warning: Amount Exceeds Total',
  itemLabel,
  payAmount,
  maxAmount,
  onCancel,
  onConfirm,
  countryCode,
  currencyCode,
}: {
  isOpen: boolean;
  title?: string;
  itemLabel: string;
  payAmount: number;
  maxAmount: number;
  onCancel: () => void;
  onConfirm: () => void;
  countryCode?: string;
  currencyCode?: string;
}) {
  const { formatPrice } = useGlobalCurrency();
  const fmt = (amt: number) =>
    currencyCode || countryCode
      ? formatAmountForCountry(amt, currencyCode || countryCode)
      : formatPrice(amt);
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[260] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white border-2 border-red-500 shadow-2xl p-5 space-y-4 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-2.5">
          <span className="material-symbols-outlined text-[24px] text-red-600 shrink-0">
            warning
          </span>
          <div>
            <h4 className="text-sm font-black text-red-700">{title}</h4>
            <p className="text-slate-700 font-semibold mt-1">
              {itemLabel}: Pay amount (
              <strong className="text-red-700">{fmt(payAmount)}</strong>) is MORE than the
              Remaining / Total Amount (
              <strong className="text-slate-950">{fmt(maxAmount)}</strong>).
            </p>
            <p className="text-[11px] text-slate-600 mt-1">
              Paying more than Total Amount is blocked by default. Please cancel to adjust, or confirm if you intentionally want to pay extra.
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <ActionButton variant="back" size="sm" flashSuccess={false} onClick={onCancel}>
            Cancel (Edit Amount)
          </ActionButton>
          <ActionButton variant="delete" size="sm" flashSuccess={false} onClick={onConfirm}>
            Yes, Pay {fmt(payAmount)} Anyway
          </ActionButton>
        </div>
      </div>
    </div>
  );
}

export function InlineEditableAmount({
  value,
  onSave,
  valueClassName = 'text-sm font-black text-black',
  buttonLabel = 'Edit',
  disabled = false,
  countryCode,
  currencyCode,
}: {
  value: number;
  onSave: (nextAmount: number) => void;
  valueClassName?: string;
  buttonLabel?: string;
  disabled?: boolean;
  countryCode?: string;
  currencyCode?: string;
}) {
  const { formatPrice } = useGlobalCurrency();
  const fmt = (amt: number) =>
    currencyCode || countryCode
      ? formatAmountForCountry(amt, currencyCode || countryCode)
      : formatPrice(amt);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    if (!editing) {
      setDraft(String(value));
    }
  }, [value, editing]);

  if (editing) {
    return (
      <div className="inline-flex flex-wrap items-center gap-1 mt-0.5">
        <input
          type="number"
          min={0}
          step="any"
          value={draft}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setDraft(e.target.value)}
          className="w-24 bg-white border-2 border-blue-500 rounded-md px-2 py-0.5 text-xs font-black text-black tabular-nums focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            const parsed = Number(draft);
            if (!Number.isFinite(parsed) || parsed < 0 || draft.trim() === '') return;
            onSave(Math.round(parsed * 100) / 100);
            setEditing(false);
          }}
          className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer"
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => {
            setDraft(String(value));
            setEditing(false);
          }}
          className="px-2 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 text-[10px] font-bold cursor-pointer"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span className={`${valueClassName} tabular-nums`}>{fmt(value)}</span>
      {!disabled && (
        <button
          type="button"
          onClick={() => {
            setDraft(String(value));
            setEditing(true);
          }}
          className="px-1.5 py-0.5 rounded bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-700 text-[10px] font-extrabold cursor-pointer inline-flex items-center gap-0.5 shrink-0"
          title="Edit Amount"
        >
          <span className="material-symbols-outlined text-[11px]">edit</span>
          <span>{buttonLabel}</span>
        </button>
      )}
    </div>
  );
}

export function PayoutProgressAndHistoryBlock({
  originalAmount,
  currentTotal,
  paidAmount,
  remainingAmount,
  isFullyPaid,
  isPartiallyPaid,
  history,
  compact = false,
  countryCode,
  currencyCode,
}: {
  originalAmount: number;
  currentTotal: number;
  paidAmount: number;
  remainingAmount: number;
  isFullyPaid: boolean;
  isPartiallyPaid: boolean;
  history: GenericPayoutHistoryItem[];
  compact?: boolean;
  countryCode?: string;
  currencyCode?: string;
}) {
  const { formatPrice } = useGlobalCurrency();
  const fmt = (amt: number) =>
    currencyCode || countryCode
      ? formatAmountForCountry(amt, currencyCode || countryCode)
      : formatPrice(amt);
  const [showHistory, setShowHistory] = useState(false);

  const hasDifference = Math.abs(originalAmount - currentTotal) > 0.009;
  const hasActivity = paidAmount > 0 || history.length > 0 || hasDifference;
  if (!hasActivity) return null;

  return (
    <div className={`rounded-lg bg-white border border-slate-200 ${compact ? 'p-2' : 'p-2.5'} space-y-1.5 text-[11px]`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 font-bold">
          <span className="text-slate-600">
            Original: <strong className="text-slate-950">{fmt(originalAmount)}</strong>
          </span>
          <span className="text-emerald-700">
            Paid: <strong>{fmt(paidAmount)}</strong>
          </span>
          <span className={remainingAmount > 0 ? 'text-rose-700' : 'text-emerald-700'}>
            Remaining: <strong>{fmt(remainingAmount)}</strong>
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
              isFullyPaid
                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                : isPartiallyPaid
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : 'bg-slate-100 text-slate-700 border border-slate-300'
            }`}
          >
            {isFullyPaid ? 'Fully Paid ✓' : isPartiallyPaid ? 'Partially Paid' : 'Pending'}
          </span>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[10px] font-extrabold text-slate-800 cursor-pointer"
          >
            {showHistory ? `Hide History (${history.length})` : `History (${history.length})`}
          </button>
        )}
      </div>

      {showHistory && history.length > 0 && (
        <div className="pt-1.5 border-t border-slate-200 space-y-1 max-h-40 overflow-y-auto">
          {history.map((h) => (
            <div
              key={h.id}
              className="rounded bg-slate-50 border border-slate-200 px-2 py-1 flex flex-wrap items-center justify-between gap-1.5 text-[10px]"
            >
              <div className="text-slate-700 font-semibold">
                <span className="font-mono text-slate-500">{h.date}</span>
                {h.note ? ` · ${h.note}` : ''}
              </div>
              <div className="flex flex-wrap items-center gap-2 font-bold tabular-nums">
                <span className="text-slate-600">Orig: {fmt(h.originalAmount)}</span>
                <span className="text-emerald-700">Paid: {fmt(h.paidAmount)}</span>
                <span className="text-rose-700">Rem: {fmt(h.remainingAmount)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export interface PartialPayModalTarget {
  title: string;
  subtitle?: string;
  amountLabel?: string;
  countryCode?: string;
  currencyCode?: string;
  originalAmount: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  history: GenericPayoutHistoryItem[];
  onEditTotal?: (nextTotal: number) => void;
  onSubmitPay: (
    payAmount: number,
    allowExceedTotal: boolean,
    note: string
  ) => {
    ok: boolean;
    requiresWarning?: boolean;
    warningMessage?: string;
    error?: string;
  };
}

export function PayoutPartialPayModal({
  target,
  onClose,
}: {
  target: PartialPayModalTarget | null;
  onClose: () => void;
}) {
  const { formatPrice } = useGlobalCurrency();
  const fmt = (amt: number) =>
    target?.currencyCode || target?.countryCode
      ? formatAmountForCountry(amt, target.currencyCode || target.countryCode)
      : formatPrice(amt);
  const [payInput, setPayInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningPending, setWarningPending] = useState<{
    payAmount: number;
    maxAmount: number;
    note: string;
  } | null>(null);

  useEffect(() => {
    if (target) {
      const defAmt = target.remainingAmount > 0 ? target.remainingAmount : target.totalAmount;
      setPayInput(String(defAmt));
      setNoteInput('');
      setErrorMsg(null);
      setWarningPending(null);
    }
  }, [target]);

  if (!target) return null;

  const numericPay = Number(payInput);
  const validPay = Number.isFinite(numericPay) && numericPay > 0;
  const maxWithoutWarning =
    target.remainingAmount > 0 ? target.remainingAmount : target.totalAmount;
  const projectedRemaining = validPay
    ? Math.max(0, Math.round((maxWithoutWarning - numericPay) * 100) / 100)
    : maxWithoutWarning;

  const handleConfirm = (allowExceed: boolean) => {
    if (!validPay) {
      setErrorMsg('Please enter a valid payment amount greater than 0.');
      return;
    }
    if (!allowExceed && numericPay > maxWithoutWarning) {
      setWarningPending({
        payAmount: Math.round(numericPay * 100) / 100,
        maxAmount: maxWithoutWarning,
        note: noteInput.trim(),
      });
      return;
    }
    const res = target.onSubmitPay(
      Math.round(numericPay * 100) / 100,
      allowExceed,
      noteInput.trim()
    );
    if (res.requiresWarning) {
      setWarningPending({
        payAmount: Math.round(numericPay * 100) / 100,
        maxAmount: maxWithoutWarning,
        note: noteInput.trim(),
      });
      return;
    }
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not process payment.');
      return;
    }
    setWarningPending(null);
    onClose();
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-[240] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-md rounded-2xl bg-white border-2 border-blue-500 shadow-2xl p-5 space-y-4 text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
            <div>
              <h4 className="text-sm font-black text-slate-950">{target.title}</h4>
              {target.subtitle && (
                <p className="text-[11px] font-semibold text-slate-600 mt-0.5">{target.subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          {/* Summary Grid: Original | Total | Paid | Remaining */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Original</div>
              <div className="font-black text-slate-950 tabular-nums">
                {fmt(target.originalAmount)}
              </div>
            </div>
            <div className="rounded-lg bg-blue-50 border border-blue-200 p-2">
              <div className="text-[10px] font-bold text-blue-700 uppercase">
                {target.amountLabel || 'Payable Total'}
              </div>
              {target.onEditTotal ? (
                <InlineEditableAmount
                  value={target.totalAmount}
                  countryCode={target.countryCode}
                  currencyCode={target.currencyCode}
                  valueClassName="font-black text-blue-950"
                  onSave={(next) => {
                    target.onEditTotal?.(next);
                  }}
                />
              ) : (
                <div className="font-black text-blue-950 tabular-nums">
                  {fmt(target.totalAmount)}
                </div>
              )}
            </div>
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2">
              <div className="text-[10px] font-bold text-emerald-700 uppercase">Paid</div>
              <div className="font-black text-emerald-800 tabular-nums">
                {fmt(target.paidAmount)}
              </div>
            </div>
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-2">
              <div className="text-[10px] font-bold text-rose-700 uppercase">Remaining</div>
              <div className="font-black text-rose-700 tabular-nums">
                {fmt(target.remainingAmount)}
              </div>
            </div>
          </div>

          {/* Editable Pay Amount */}
          <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
            <label className="block space-y-1">
              <span className="font-extrabold text-slate-900 block">
                Enter Pay Amount (Can Pay Less / Partial or Full):
              </span>
              <input
                type="number"
                min={0.01}
                step="any"
                value={payInput}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  setPayInput(e.target.value);
                  setErrorMsg(null);
                }}
                className="w-full bg-white border-2 border-blue-500 rounded-xl px-3 py-2 text-sm font-black text-black tabular-nums focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              {maxWithoutWarning > 0 && (
                <button
                  type="button"
                  onClick={() => setPayInput(String(maxWithoutWarning))}
                  className="px-2 py-1 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[10px] font-extrabold cursor-pointer"
                >
                  Full Remaining ({fmt(maxWithoutWarning)})
                </button>
              )}
              {maxWithoutWarning > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setPayInput(String(Math.round((maxWithoutWarning / 2) * 100) / 100))
                  }
                  className="px-2 py-1 rounded bg-blue-100 hover:bg-blue-200 text-blue-900 text-[10px] font-extrabold cursor-pointer"
                >
                  50% ({fmt(Math.round((maxWithoutWarning / 2) * 100) / 100)})
                </button>
              )}
            </div>

            {validPay && (
              <div
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border ${
                  numericPay > maxWithoutWarning
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : projectedRemaining <= 0
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                {numericPay > maxWithoutWarning
                  ? `⚠️ Warning: ${fmt(numericPay)} exceeds Remaining (${fmt(maxWithoutWarning)})!`
                  : projectedRemaining <= 0
                    ? `After this payment: Remaining = ${fmt(0)} → Status: Fully Paid ✓`
                    : `After paying ${fmt(numericPay)}: Remaining = ${fmt(projectedRemaining)} (Partially Paid)`}
              </div>
            )}

            <label className="block space-y-1">
              <span className="font-bold text-slate-700 block">Payment Note (Optional)</span>
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="e.g. Partial bank transfer, remaining later..."
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-red-50 border border-red-300 px-3 py-2 text-xs font-extrabold text-red-700">
              {errorMsg}
            </div>
          )}

          {target.history.length > 0 && (
            <div className="space-y-1 max-h-36 overflow-y-auto">
              <div className="text-[11px] font-extrabold text-slate-700 uppercase">
                Payment History ({target.history.length})
              </div>
              {target.history.map((h) => (
                <div
                  key={h.id}
                  className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px]"
                >
                  <span className="font-mono text-slate-600">
                    {h.date} {h.note ? `· ${h.note}` : ''}
                  </span>
                  <span className="font-extrabold text-slate-900 tabular-nums">
                    Orig: {fmt(h.originalAmount)} · Paid: {fmt(h.paidAmount)} · Rem:{' '}
                    {fmt(h.remainingAmount)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <ActionButton variant="back" size="sm" flashSuccess={false} onClick={onClose}>
              Cancel
            </ActionButton>
            <ActionButton variant="payout" size="sm" onClick={() => handleConfirm(false)}>
              Confirm &amp; Pay
            </ActionButton>
          </div>
        </div>
      </div>

      <OverpaymentWarningModal
        isOpen={Boolean(warningPending)}
        itemLabel={target.title}
        payAmount={warningPending?.payAmount ?? 0}
        maxAmount={warningPending?.maxAmount ?? 0}
        countryCode={target.countryCode}
        currencyCode={target.currencyCode}
        onCancel={() => setWarningPending(null)}
        onConfirm={() => {
          setWarningPending(null);
          handleConfirm(true);
        }}
      />
    </>
  );
}
