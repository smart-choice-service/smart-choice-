import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useCompanyBankAccounts } from '../utils/adminPanelStore';
import { getAuthSession } from '../utils/authStorage';
import { compressPartnerPhoto } from '../utils/fastImageCompress';
import {
  createFailedWalletTopUp,
  createPendingWalletTopUp,
  getWalletTopUpTxs,
  markWalletTopUpFailed,
  WALLET_TOPUP_TXS_UPDATED_EVENT,
  type WalletTopUpMethod,
  type WalletTopUpTx,
} from '../utils/customerWalletLedger';

interface WalletAddFundsModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerRole: 'customer' | 'partner';
  ownerId?: string;
  customerName?: string;
  customerPhone?: string;
  serviceId?: string;
  serviceTitle?: string;
  initialAmount: number;
  onNotify?: (message: string) => void;
  onTxRecorded?: (tx: WalletTopUpTx) => void;
}

const PAYMENT_METHODS: ReadonlyArray<{
  id: WalletTopUpMethod;
  label: string;
  subtitle: string;
  icon: string;
}> = [
  {
    id: 'Bank Transfer',
    label: 'Bank Transfer',
    subtitle: 'Transfer to Company Bank Account & upload proof',
    icon: 'account_balance',
  },
  {
    id: 'Card Payment',
    label: 'Card Payment',
    subtitle: 'Debit / Credit Card — Company receives first',
    icon: 'credit_card',
  },
  {
    id: 'Apple Pay / Google Pay',
    label: 'Apple Pay / Google Pay',
    subtitle: 'Mobile wallet payment — Company receives first',
    icon: 'contactless',
  },
];

export function WalletAddFundsModal({
  isOpen,
  onClose,
  ownerRole,
  ownerId,
  customerName,
  customerPhone,
  serviceId,
  serviceTitle,
  initialAmount,
  onNotify,
  onTxRecorded,
}: WalletAddFundsModalProps) {
  const { selectedCountry, selectedCurrency, selectedFlag, formatPrice } = useGlobalCurrency();
  const companyAccounts = useCompanyBankAccounts(selectedCountry.code);

  const [amountInput, setAmountInput] = useState<string>(
    initialAmount > 0 ? String(initialAmount) : ''
  );
  const [selectedMethod, setSelectedMethod] = useState<WalletTopUpMethod>('Bank Transfer');
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [paymentRef, setPaymentRef] = useState('');
  const [proofDataUrl, setProofDataUrl] = useState<string>('');
  const [proofBusy, setProofBusy] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'pending' | 'error';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAmountInput(initialAmount > 0 ? String(initialAmount) : '');
    setSelectedMethod('Bank Transfer');
    setSelectedBankId(companyAccounts[0]?.id || '');
    setPaymentRef('');
    setProofDataUrl('');
    setCopiedField(null);
    setFeedback(null);
  }, [isOpen, initialAmount, companyAccounts]);

  if (!isOpen) return null;

  const activeBank =
    companyAccounts.find((a) => a.id === selectedBankId) || companyAccounts[0] || null;

  const parsedAmount = Math.round(Number(amountInput) * 100) / 100;
  const isValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const roleLabel = ownerRole === 'partner' ? 'Partner Wallet' : 'Customer Wallet';

  const handleCopy = (label: string, value: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedField(label);
    onNotify?.(`${label} copied.`);
    window.setTimeout(() => setCopiedField(null), 1600);
  };

  const handleProofUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    setProofBusy(true);
    try {
      const compressed = await compressPartnerPhoto(file, {
        maxDim: 1200,
        maxBytes: 220 * 1024,
      });
      setProofDataUrl(compressed.dataUrl);
      setFeedback(null);
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Could not read image. Please upload a valid JPG or PNG screenshot.',
      });
    } finally {
      setProofBusy(false);
    }
  };

  const handleProceedPayment = () => {
    if (!isValidAmount) {
      setFeedback({
        tone: 'error',
        text: 'Enter a valid amount greater than 0.',
      });
      return;
    }

    if (selectedMethod === 'Bank Transfer' && !paymentRef.trim() && !proofDataUrl) {
      setFeedback({
        tone: 'error',
        text: 'Enter your Transaction Reference Number or upload payment proof screenshot.',
      });
      return;
    }

    const authSess = getAuthSession();
    const resolvedName =
      customerName || authSess.customer?.name || (ownerRole === 'partner' ? 'Partner' : 'Customer');
    const resolvedPhone = customerPhone || authSess.customer?.mobile || '';

    const res = createPendingWalletTopUp({
      ownerRole,
      ownerId: ownerId || authSess.customer?.id,
      customerName: resolvedName,
      customerPhone: resolvedPhone,
      countryCode: selectedCountry.code,
      serviceId,
      serviceTitle,
      amount: parsedAmount,
      currency: selectedCurrency,
      method: selectedMethod,
      bankName: activeBank?.bankName,
      accountTitle: activeBank?.accountTitle || activeBank?.companyName || 'SMART CHOICE SERVICES LLC',
      accountNumber: activeBank?.accountNumber,
      iban: activeBank?.iban,
      proofImageUrl: proofDataUrl || undefined,
      paymentRef: paymentRef.trim() || undefined,
    });

    if (!res.ok || !res.tx) {
      setFeedback({
        tone: 'error',
        text: res.error || 'Could not submit payment request. Please try again.',
      });
      return;
    }

    onTxRecorded?.(res.tx);
    const msg =
      'Pending - Waiting for Company Confirmation. Your balance will update ONLY after Admin confirms receipt & approves.';
    setFeedback({ tone: 'pending', text: msg });
    onNotify?.(
      `Submitted ${formatPrice(parsedAmount)}${
        activeBank?.bankName ? ` (${activeBank.bankName})` : ''
      }: Pending - Waiting for Company Confirmation.`
    );
  };

  const handleCancelPayment = () => {
    if (isValidAmount && !feedback) {
      const failedTx = createFailedWalletTopUp({
        ownerRole,
        ownerId,
        serviceId,
        serviceTitle,
        amount: parsedAmount,
        currency: selectedCurrency,
        method: selectedMethod,
        reason: 'Payment Failed - Cancelled',
      });
      if (failedTx) {
        onTxRecorded?.(failedTx);
      }
      onNotify?.('Payment Failed — Cancelled. Balance unchanged.');
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0F172A] text-white px-4 py-3.5 flex items-center justify-between gap-2 sticky top-0 z-10">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-[#FF6B35]">
                account_balance
              </span>
              <h3
                className="text-sm font-extrabold truncate"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                Add Funds — {roleLabel}
              </h3>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5 truncate">
              {selectedFlag} {selectedCountry.name} ({selectedCurrency}) · Company receives payment first
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Amount box */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600">
              Top-Up Amount ({selectedCurrency})
            </label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                if (feedback?.tone === 'error') setFeedback(null);
              }}
              placeholder="Enter amount..."
              className="w-full h-11 rounded-lg bg-white border border-slate-300 px-3 text-base font-extrabold text-slate-900 tabular-nums focus:outline-none focus:border-[#FF6B35]"
            />
            {isValidAmount && (
              <div className="text-[11px] font-semibold text-slate-600">
                Payable to Company: <strong className="text-slate-900">{formatPrice(parsedAmount)}</strong>
              </div>
            )}
          </div>

          {/* Payment Method Selection */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
              Select Payment Method
            </div>
            <div className="space-y-2">
              {PAYMENT_METHODS.map((m) => {
                const active = selectedMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMethod(m.id)}
                    className={`w-full p-3 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      active
                        ? 'bg-orange-50 border-[#FF6B35] shadow-xs'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                        active ? 'bg-[#FF6B35] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">{m.icon}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-slate-900">{m.label}</div>
                      <div className="text-[11px] text-slate-600">{m.subtitle}</div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        active ? 'border-[#FF6B35]' : 'border-slate-300'
                      }`}
                    >
                      {active && <span className="w-2 h-2 rounded-full bg-[#FF6B35]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* LIVE Company Bank Accounts from Admin Panel */}
          <div className="rounded-2xl bg-emerald-50 border border-emerald-300 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-emerald-700">
                  account_balance
                </span>
                <span>Company Bank Accounts ({companyAccounts.length})</span>
              </div>
              <span className="text-[10px] font-bold text-emerald-800 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                Live from Admin
              </span>
            </div>

            {companyAccounts.length === 0 ? (
              <div className="rounded-xl bg-white border border-emerald-200 p-3 text-xs text-slate-700">
                No active Company Bank Account added yet for {selectedCountry.name}. Admin can add
                FAB, ADCB, Emirates NBD, or Mashreq in{' '}
                <strong>Admin Panel &gt; Payment Settings / Company Bank Accounts</strong>.
              </div>
            ) : (
              <>
                {companyAccounts.length > 1 && (
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {companyAccounts.map((acc) => {
                      const active = activeBank?.id === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setSelectedBankId(acc.id)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold whitespace-nowrap border cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-700 border-emerald-800 text-white'
                              : 'bg-white border-emerald-300 text-emerald-900'
                          }`}
                        >
                          {acc.bankName || acc.accountName || 'Company Bank'}
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeBank && (
                  <div className="rounded-xl bg-white border border-emerald-200 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 font-semibold">Bank Name:</span>
                      <span className="font-extrabold text-slate-900 text-right">
                        {activeBank.bankName || '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 font-semibold">Account Title:</span>
                      <span className="font-extrabold text-slate-900 text-right">
                        {activeBank.accountTitle || activeBank.companyName || 'SMART CHOICE SERVICES LLC'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 font-semibold">Account Number:</span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono font-bold text-slate-900 truncate">
                          {activeBank.accountNumber || '—'}
                        </span>
                        {activeBank.accountNumber && (
                          <button
                            type="button"
                            onClick={() => handleCopy('Account Number', activeBank.accountNumber)}
                            className="px-2 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[10px] font-extrabold cursor-pointer shrink-0"
                          >
                            {copiedField === 'Account Number' ? 'Copied' : 'Copy'}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 font-semibold">IBAN:</span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono font-bold text-slate-900 text-[11px] truncate">
                          {activeBank.iban || '—'}
                        </span>
                        {activeBank.iban && (
                          <button
                            type="button"
                            onClick={() => handleCopy('IBAN', activeBank.iban)}
                            className="px-2 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[10px] font-extrabold cursor-pointer shrink-0"
                          >
                            {copiedField === 'IBAN' ? 'Copied' : 'Copy'}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 font-semibold">Branch:</span>
                      <span className="font-bold text-slate-800 text-right">
                        {activeBank.branch || '—'}
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-2 text-[11px] font-bold text-rose-800 flex items-start gap-1.5">
              <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">warning</span>
              <span>
                Transfer to above Company Account only. Do NOT transfer to any personal account.
              </span>
            </div>
          </div>

          {/* Transaction Reference + Payment Proof Upload */}
          <div className="space-y-2.5">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700">
                Transaction Reference Number{' '}
                {selectedMethod === 'Bank Transfer' ? '*' : '(optional)'}
              </label>
              <input
                type="text"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="e.g. TRX-984512 / Bank Ref No"
                className="w-full h-10 rounded-lg bg-slate-50 border border-slate-300 px-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#FF6B35]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-700">
                Upload Payment Proof / Receipt Screenshot
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleProofUpload}
                className="hidden"
              />
              {proofDataUrl ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 flex items-center gap-3">
                  <img
                    src={proofDataUrl}
                    alt="Uploaded payment proof"
                    className="w-16 h-16 rounded-lg object-cover border border-slate-300 shrink-0"
                  />
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="font-bold text-emerald-700">Payment proof ready ✓</div>
                    <div className="text-[11px] text-slate-500">Will be sent to Admin Inbox</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProofDataUrl('')}
                    className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={proofBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[44px] rounded-xl border-2 border-dashed border-slate-300 hover:border-[#FF6B35] bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px] text-[#FF6B35]">
                    upload_file
                  </span>
                  <span>{proofBusy ? 'Compressing proof...' : 'Upload Payment Proof Photo'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Honest Company-First Notice */}
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-[11px] text-amber-950">
            <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0 mt-0.5">
              verified_user
            </span>
            <div>
              <strong>Company Receives Payment First:</strong> Your {roleLabel.toLowerCase()} balance
              does <strong>NOT</strong> increase yet. Status becomes{' '}
              <strong>Pending - Waiting for Company Confirmation</strong> until Admin approves in
              Wallet Top-up Requests.
            </div>
          </div>

          {feedback && (
            <div
              className={`rounded-xl p-3 text-xs font-bold border ${
                feedback.tone === 'pending'
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-rose-50 border-rose-300 text-rose-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2 pt-1">
            {feedback?.tone === 'pending' ? (
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[44px] rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
              >
                Done — View Top-up History
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCancelPayment}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleProceedPayment}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#FF6B35] hover:bg-[#EA580C] text-white text-xs font-extrabold shadow-md cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px]">send</span>
                  <span>
                    Submit Payment Proof ({isValidAmount ? formatPrice(parsedAmount) : 'Amount'})
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface WalletTopUpHistoryListProps {
  ownerRole: 'customer' | 'partner';
  variant?: 'light' | 'dark';
  onNotify?: (message: string) => void;
}

export function WalletTopUpHistoryList({
  ownerRole,
  variant = 'light',
  onNotify,
}: WalletTopUpHistoryListProps) {
  const { formatPrice } = useGlobalCurrency();
  const [txs, setTxs] = useState<WalletTopUpTx[]>(() => getWalletTopUpTxs(ownerRole));

  useEffect(() => {
    const sync = () => setTxs(getWalletTopUpTxs(ownerRole));
    sync();
    window.addEventListener(WALLET_TOPUP_TXS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(WALLET_TOPUP_TXS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [ownerRole]);

  const isDark = variant === 'dark';
  const roleLabel = ownerRole === 'partner' ? 'Partner' : 'Customer';

  const statusBadgeClass = (status: WalletTopUpTx['status']) => {
    if (status === 'Approved' || status === 'Success') {
      return 'bg-emerald-100 text-emerald-800';
    }
    if (status === 'Rejected' || status === 'Failed') {
      return 'bg-rose-100 text-rose-700';
    }
    return 'bg-amber-100 text-amber-800';
  };

  return (
    <div
      className={`rounded-2xl border p-4 space-y-2.5 ${
        isDark
          ? 'bg-slate-900/80 border-white/15 text-white'
          : 'bg-white border-slate-200 text-slate-900 shadow-xs'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h4
          className={`text-xs font-extrabold uppercase tracking-wide ${
            isDark ? 'text-white' : 'text-slate-800'
          }`}
          style={{ fontFamily: 'Space Grotesk, sans-serif' }}
        >
          {roleLabel} Top-up History
        </h4>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {txs.length} {txs.length === 1 ? 'record' : 'records'}
        </span>
      </div>

      {txs.length === 0 ? (
        <p className={`text-xs py-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          No top-up requests yet. Select an amount and tap Add Funds to view Company Bank Accounts.
        </p>
      ) : (
        <div className={`divide-y ${isDark ? 'divide-white/10' : 'divide-slate-100'}`}>
          {txs.slice(0, 12).map((tx) => (
            <div key={tx.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
              <div className="min-w-0 space-y-0.5">
                <div className={`font-bold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {tx.bankName || tx.method}
                </div>
                <div
                  className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}
                >
                  {tx.date} · {tx.method}
                  {tx.paymentRef ? ` · Ref: ${tx.paymentRef}` : ''}
                </div>
                <div
                  className={`text-[10px] font-bold ${
                    tx.status === 'Approved' || tx.status === 'Success'
                      ? 'text-emerald-600'
                      : tx.status === 'Rejected' || tx.status === 'Failed'
                        ? 'text-rose-600'
                        : 'text-amber-600'
                  }`}
                >
                  {tx.statusDetail}
                </div>
              </div>

              <div className="text-right shrink-0 space-y-1">
                <div className="font-extrabold tabular-nums">{formatPrice(tx.amount)}</div>
                <div className="flex items-center justify-end gap-1.5">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold ${statusBadgeClass(
                      tx.status
                    )}`}
                  >
                    {tx.status}
                  </span>
                  {tx.status === 'Pending' && (
                    <button
                      type="button"
                      onClick={() => {
                        markWalletTopUpFailed({
                          ownerRole,
                          txId: tx.id,
                          reason: 'Payment Failed - Cancelled',
                        });
                        onNotify?.('Payment Failed — Cancelled. Balance unchanged.');
                      }}
                      className={`text-[10px] font-bold underline cursor-pointer ${
                        isDark ? 'text-rose-300' : 'text-rose-600'
                      }`}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
