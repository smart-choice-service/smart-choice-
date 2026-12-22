import React, { useEffect, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import type { CollectedPaymentType } from '../utils/serviceFinanceStore';

export interface PaymentCollectionModalOrder {
  id: string;
  customerName: string;
  summary: string;
  amount: number;
  countryCode?: string;
  deliveryOtp?: string;
  currentPaymentMethod?: string;
  serviceLabel?: string;
}

interface PartnerPaymentCollectionModalProps {
  order: PaymentCollectionModalOrder | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (paymentType: CollectedPaymentType, otpCode?: string) => Promise<void> | void;
  requireOtp?: boolean;
  dark?: boolean;
}

export const PartnerPaymentCollectionModal: React.FC<PartnerPaymentCollectionModalProps> = ({
  order,
  isOpen,
  onClose,
  onConfirm,
  requireOtp = false,
  dark = false,
}) => {
  const { formatPrice } = useGlobalCurrency();
  const [otpInput, setOtpInput] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [submittingType, setSubmittingType] = useState<CollectedPaymentType | null>(null);

  useEffect(() => {
    if (isOpen && order) {
      setOtpInput('');
      setErrorText(null);
      setSubmittingType(null);
    }
  }, [isOpen, order?.id]);

  if (!isOpen || !order) return null;

  const needsOtp = false;

  const handleSelect = async (paymentType: CollectedPaymentType) => {
    const cleanOtp = otpInput.trim();
    setErrorText(null);
    setSubmittingType(paymentType);
    try {
      await onConfirm(paymentType, cleanOtp || undefined);
    } finally {
      setSubmittingType(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paymentCollectionModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submittingType) onClose();
      }}
    >
      <div
        className={`w-full max-w-md rounded-2xl border-2 p-5 shadow-2xl space-y-4 my-auto ${
          dark
            ? 'bg-slate-900 border-emerald-500/60 text-white'
            : 'bg-white border-emerald-500 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <span className="material-symbols-outlined text-[24px]">payments</span>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-black uppercase tracking-wider text-emerald-500">
                Delivered / Complete Order
              </div>
              <h3
                id="paymentCollectionModalTitle"
                className="text-lg font-black leading-tight"
              >
                Payment Kaise Li?
              </h3>
            </div>
          </div>
          <button
            type="button"
            disabled={Boolean(submittingType)}
            onClick={onClose}
            aria-label="Close"
            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
              dark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Order Summary */}
        <div
          className={`rounded-xl border p-3 space-y-1 text-xs ${
            dark ? 'bg-slate-800/80 border-slate-700' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono font-black text-orange-500">#{order.id}</span>
            <span className="text-base font-black text-emerald-500 tabular-nums">
              Collect from Customer: {formatPrice(order.amount)}
            </span>
          </div>
          <div className="font-bold truncate">
            Customer: {order.customerName}
            {order.serviceLabel ? ` · ${order.serviceLabel}` : ''}
          </div>
          <div className={`truncate ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
            {order.summary}
          </div>
          {order.currentPaymentMethod && (
            <div className={`text-[11px] font-semibold ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
              Booked as: {order.currentPaymentMethod}
            </div>
          )}
          <div
            className={`mt-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold leading-snug ${
              dark
                ? 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-200'
                : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
            }`}
          >
            Collect FULL {formatPrice(order.amount)} from customer. Full amount enters your balance first, then company commission is deducted automatically in your Wallet Ledger.
          </div>
        </div>

        {/* OTP Input when needed */}
        {needsOtp && (
          <div className="space-y-1">
            <label className="block text-xs font-extrabold">
              Customer Service OTP *
            </label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpInput}
              onChange={(e) => {
                setOtpInput(e.target.value.replace(/\D/g, ''));
                if (errorText) setErrorText(null);
              }}
              placeholder="Ask customer & enter 4-digit OTP"
              className={`w-full rounded-xl border-2 px-3 py-2.5 text-sm font-mono font-black tracking-widest ${
                dark
                  ? 'bg-slate-800 border-slate-600 text-white placeholder-slate-400'
                  : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400'
              }`}
            />
            <p className={`text-[10px] font-semibold ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
              Ask the customer for the 4-digit Service OTP shown in their Customer App.
            </p>
          </div>
        )}

        {errorText && (
          <div className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">
            {errorText}
          </div>
        )}

        {/* 3 Mandatory Collection Buttons */}
        <div className="space-y-2.5">
          <div className={`text-[11px] font-bold uppercase tracking-wide ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
            Confirm Payment Received &amp; Order Completed:
          </div>

          <button
            type="button"
            disabled={Boolean(submittingType)}
            onClick={() => void handleSelect('CASH')}
            className="w-full min-h-[50px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-black text-sm flex items-center justify-between gap-3 cursor-pointer shadow-md transition-all disabled:opacity-60"
          >
            <span className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[22px]">payments</span>
              <span>Cash Received / Order Completed</span>
            </span>
            <span className="text-[11px] font-extrabold bg-black/15 px-2.5 py-1 rounded-lg">
              {submittingType === 'CASH' ? 'Saving...' : 'CASH Liya'}
            </span>
          </button>

          <button
            type="button"
            disabled={Boolean(submittingType)}
            onClick={() => void handleSelect('CARD')}
            className="w-full min-h-[50px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white font-black text-sm flex items-center justify-between gap-3 cursor-pointer shadow-md transition-all disabled:opacity-60"
          >
            <span className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[22px]">credit_card</span>
              <span>CARD Liya</span>
            </span>
            <span className="text-[11px] font-extrabold bg-white/20 px-2.5 py-1 rounded-lg">
              {submittingType === 'CARD' ? 'Saving...' : 'POS / Card'}
            </span>
          </button>

          <button
            type="button"
            disabled={Boolean(submittingType)}
            onClick={() => void handleSelect('ONLINE')}
            className="w-full min-h-[50px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-black text-sm flex items-center justify-between gap-3 cursor-pointer shadow-md transition-all disabled:opacity-60"
          >
            <span className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[22px]">account_balance_wallet</span>
              <span>ONLINE Payment Hua</span>
            </span>
            <span className="text-[11px] font-extrabold bg-white/20 px-2.5 py-1 rounded-lg">
              {submittingType === 'ONLINE' ? 'Saving...' : 'Wallet / Online'}
            </span>
          </button>
        </div>

        <button
          type="button"
          disabled={Boolean(submittingType)}
          onClick={onClose}
          className={`w-full min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
            dark
              ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
              : 'border-slate-300 text-slate-600 hover:bg-slate-100'
          }`}
        >
          Cancel
        </button>
      </div>
    </div>
  );
};
