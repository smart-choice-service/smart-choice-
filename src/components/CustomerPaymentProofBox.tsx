import { useEffect, useMemo, useRef, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations } from '../utils/appTranslations';
import { useGlobalAccountVisibility } from '../utils/adminPanelStore';
import {
  addPaymentProof,
  compressPaymentProofImage,
  PaymentProofRecord,
  usePaymentProofs,
} from '../utils/paymentProofStore';

interface CustomerPaymentProofBoxProps {
  variant?: 'light' | 'dark';
  serviceId?: string;
  serviceName?: string;
  countryCode?: string;
  defaultAmount?: number;
  defaultPaymentMethod?: string;
  defaultOrderId?: string;
  defaultCustomerName?: string;
  defaultCustomerPhone?: string;
  compact?: boolean;
  onProofSubmitted?: (record: PaymentProofRecord) => void;
}

const PROOF_METHOD_OPTIONS = [
  'Company Bank',
  'Mobile Payment',
  'Global Bank',
  'Global Mobile Payment',
  'Card / Apple Pay',
];

export function CustomerPaymentProofBox({
  variant = 'light',
  serviceId,
  serviceName = 'Smart Choice',
  countryCode,
  defaultAmount,
  defaultPaymentMethod,
  defaultOrderId,
  defaultCustomerName,
  defaultCustomerPhone,
  compact = false,
  onProofSubmitted,
}: CustomerPaymentProofBoxProps) {
  const { selectedCountry, formatPrice } = useGlobalCurrency();
  const { t: at } = useAppTranslations();
  const { globalBankEnabled, globalMobileEnabled } = useGlobalAccountVisibility();
  const allProofs = usePaymentProofs();

  const availableMethodOptions = useMemo(
    () =>
      PROOF_METHOD_OPTIONS.filter((opt) => {
        if (opt === 'Global Bank') return globalBankEnabled;
        if (opt === 'Global Mobile Payment') return globalMobileEnabled;
        return true;
      }),
    [globalBankEnabled, globalMobileEnabled]
  );

  const resolvedCountryCode = (countryCode || selectedCountry.code || 'AE').trim().toUpperCase();
  const resolvedServiceId = (
    serviceId ||
    serviceName.toLowerCase().replace(/[^a-z0-9]+/g, '') ||
    'general'
  ).trim();

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [captureSource, setCaptureSource] = useState<'camera' | 'gallery'>('gallery');
  const [customerName, setCustomerName] = useState<string>(defaultCustomerName || '');
  const [amountInput, setAmountInput] = useState<string>(
    typeof defaultAmount === 'number' && defaultAmount > 0 ? String(defaultAmount) : ''
  );
  const [methodInput, setMethodInput] = useState<string>(
    defaultPaymentMethod || 'Company Bank'
  );
  const [referenceNote, setReferenceNote] = useState<string>(
    defaultOrderId ? `Order #${defaultOrderId}` : ''
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof defaultAmount === 'number' && defaultAmount > 0) {
      setAmountInput(String(defaultAmount));
    }
  }, [defaultAmount]);

  useEffect(() => {
    if (defaultPaymentMethod) {
      if (defaultPaymentMethod === 'Global Bank' && !globalBankEnabled) {
        setMethodInput('Company Bank');
      } else if (defaultPaymentMethod === 'Global Mobile Payment' && !globalMobileEnabled) {
        setMethodInput('Mobile Payment');
      } else {
        setMethodInput(defaultPaymentMethod);
      }
    }
  }, [defaultPaymentMethod, globalBankEnabled, globalMobileEnabled]);

  useEffect(() => {
    if (
      (methodInput === 'Global Bank' && !globalBankEnabled) ||
      (methodInput === 'Global Mobile Payment' && !globalMobileEnabled)
    ) {
      setMethodInput('Company Bank');
    }
  }, [methodInput, globalBankEnabled, globalMobileEnabled]);

  useEffect(() => {
    if (defaultCustomerName) {
      setCustomerName(defaultCustomerName);
    }
  }, [defaultCustomerName]);

  useEffect(() => {
    if (defaultOrderId) {
      setReferenceNote(`Order #${defaultOrderId}`);
    }
  }, [defaultOrderId]);

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    source: 'camera' | 'gallery'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setSentNotice(null);
    setBusy(true);
    try {
      const compressed = await compressPaymentProofImage(file);
      setPhotoDataUrl(compressed);
      setCaptureSource(source);
    } catch {
      setErrorMsg('Could not read the selected photo. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendToCompany = () => {
    if (!photoDataUrl) {
      setErrorMsg('Please take a photo with Camera or select a screenshot from Gallery first.');
      return;
    }
    setErrorMsg(null);
    const saved = addPaymentProof({
      serviceId: resolvedServiceId,
      serviceLabel: serviceName,
      customerName: customerName.trim() || 'Customer',
      customerPhone: defaultCustomerPhone,
      countryCode: resolvedCountryCode,
      currencyCode: selectedCountry.currency || 'AED',
      amount: Number(amountInput) || 0,
      paymentMethod: methodInput,
      orderId: defaultOrderId,
      referenceNote: referenceNote.trim() || undefined,
      photoDataUrl,
      captureSource,
    });

    setPhotoDataUrl('');
    setSentNotice(
      `Screenshot / Photo #${saved.id} sent to Company! Company Admin can now view and verify your payment.`
    );
    onProofSubmitted?.(saved);
  };

  const isDark = variant === 'dark';
  const myRecentProofs = allProofs.slice(0, 3);

  return (
    <div
      className={`rounded-xl border space-y-2.5 ${compact ? 'p-2.5' : 'p-3'} ${
        isDark
          ? 'bg-slate-950/75 border-amber-400/45 text-white'
          : 'bg-gradient-to-br from-amber-50/90 via-white to-orange-50/70 border-amber-300 text-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-800'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">photo_camera</span>
          </span>
          <div className="min-w-0">
            <div
              className={`text-[11px] font-extrabold uppercase tracking-wide ${
                isDark ? 'text-amber-200' : 'text-slate-950'
              }`}
            >
              Send Payment Screenshot / Photo to Company
            </div>
            <div className={`text-[10px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {at.paymentProofInstruction}
            </div>
          </div>
        </div>
        {myRecentProofs.length > 0 && (
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {allProofs.length} Sent
          </span>
        )}
      </div>

      {/* Hidden Camera & Gallery inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleFileChange(e, 'camera')}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFileChange(e, 'gallery')}
        className="hidden"
      />

      {/* Camera & Gallery Action Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => cameraInputRef.current?.click()}
          className={`min-h-[42px] px-3 py-2 rounded-xl border font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
            isDark
              ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/60 text-amber-200'
              : 'bg-white hover:bg-amber-50 border-amber-400 text-amber-950 shadow-xs'
          }`}
        >
          <span className="material-symbols-outlined text-[17px]">photo_camera</span>
          <span>{busy ? at.loading : at.paymentProofCameraBtn}</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => galleryInputRef.current?.click()}
          className={`min-h-[42px] px-3 py-2 rounded-xl border font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
            isDark
              ? 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/60 text-sky-200'
              : 'bg-white hover:bg-blue-50 border-blue-400 text-blue-950 shadow-xs'
          }`}
        >
          <span className="material-symbols-outlined text-[17px]">photo_library</span>
          <span>{busy ? at.loading : at.paymentProofGalleryBtn}</span>
        </button>
      </div>

      {/* Preview + Details + Submit once user picks/takes photo */}
      {photoDataUrl && (
        <div
          className={`rounded-xl p-2.5 border space-y-2.5 ${
            isDark ? 'bg-slate-900 border-white/15' : 'bg-white border-amber-300'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <img
              src={photoDataUrl}
              alt="Payment proof preview"
              className="w-20 h-20 rounded-lg object-cover border border-slate-300 shrink-0 bg-slate-100"
            />
            <div className="flex-1 min-w-0 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-emerald-600">
                  {captureSource === 'camera' ? '📷 Camera Photo Ready' : '🖼️ Gallery Screenshot Ready'}
                </span>
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl('')}
                  className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your Name"
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                    isDark
                      ? 'bg-slate-800 border-slate-600 text-white placeholder-slate-400'
                      : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder={`Paid Amount (${selectedCountry.currency})`}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-mono font-bold ${
                    isDark
                      ? 'bg-slate-800 border-slate-600 text-white placeholder-slate-400'
                      : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <select
                  value={methodInput}
                  onChange={(e) => setMethodInput(e.target.value)}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold ${
                    isDark
                      ? 'bg-slate-800 border-slate-600 text-white'
                      : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                >
                  {!availableMethodOptions.includes(methodInput) &&
                    methodInput !== 'Global Bank' &&
                    methodInput !== 'Global Mobile Payment' && (
                      <option value={methodInput}>{methodInput}</option>
                    )}
                  {availableMethodOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={referenceNote}
                  onChange={(e) => setReferenceNote(e.target.value)}
                  placeholder="Ref / Transaction ID (optional)"
                  className={`rounded-lg border px-2 py-1.5 text-[11px] ${
                    isDark
                      ? 'bg-slate-800 border-slate-600 text-white placeholder-slate-400'
                      : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSendToCompany}
            className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
          >
            <span className="material-symbols-outlined text-[17px]">send</span>
            <span>Send Screenshot / Photo to Company ✓</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg bg-rose-50 border border-rose-300 px-2.5 py-1.5 text-[11px] font-bold text-rose-800">
          {errorMsg}
        </div>
      )}

      {sentNotice && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-400 px-2.5 py-2 text-[11px] font-bold text-emerald-900 flex items-center justify-between gap-2">
          <span>✓ {sentNotice}</span>
          <button
            type="button"
            onClick={() => setSentNotice(null)}
            className="text-emerald-700 font-black cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {myRecentProofs.length > 0 && (
        <div
          className={`pt-1.5 border-t space-y-1.5 ${
            isDark ? 'border-white/10' : 'border-amber-200/80'
          }`}
        >
          <div
            className={`text-[10px] font-bold uppercase tracking-wider ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            Recently Sent to Company ({allProofs.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {myRecentProofs.map((prf) => (
              <div
                key={prf.id}
                className={`inline-flex items-center gap-1.5 rounded-lg p-1 pr-2 border text-[10px] ${
                  isDark
                    ? 'bg-slate-900 border-white/15 text-slate-200'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <img
                  src={prf.photoDataUrl}
                  alt={prf.serviceLabel}
                  className="w-7 h-7 rounded object-cover border border-slate-300 shrink-0"
                />
                <div className="leading-tight">
                  <div className="font-bold truncate max-w-[120px]">
                    {prf.serviceLabel} · {prf.amount > 0 ? formatPrice(prf.amount) : prf.paymentMethod}
                  </div>
                  <div
                    className={`font-extrabold text-[9px] ${
                      prf.status === 'Verified'
                        ? 'text-emerald-600'
                        : prf.status === 'Rejected'
                          ? 'text-rose-600'
                          : 'text-amber-600'
                    }`}
                  >
                    {prf.status}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
