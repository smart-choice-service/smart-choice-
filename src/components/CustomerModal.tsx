import { useEffect, useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { translateDynamicMessage, useAppTranslations } from '../utils/appTranslations';
import { CountryItem, DEFAULT_COUNTRY } from '../data/countriesData';
import { syncAuthenticatedUserDoc } from '../firebase';
import { upsertCustomerAccountFromServer } from '../utils/authStorage';
import { clearRecaptchaVerifier, sendRealPhoneOtp, verifyRealPhoneOtp } from '../utils/phoneOtpAuth';
import { syncCustomerAccountToServer } from '../utils/realtimeOrderSync';
import { CountrySelector } from './CountrySelector';

interface CustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (identifier: string) => void;
}

export function CustomerModal({ isOpen, onClose, onLoginSuccess }: CustomerModalProps) {
  const { selectedCountry: globalCountry } = useGlobalCurrency();
  const { t: at, language } = useAppTranslations();
  const [selectedCountry, setSelectedCountry] = useState<CountryItem>(globalCountry ?? DEFAULT_COUNTRY);
  const manualCountryRef = useRef(false);
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'info' | 'error' | 'success' } | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const otpConfirmRef = useRef<ConfirmationResult | null>(null);
  const otpE164Ref = useRef('');

  useEffect(() => {
    if (!isOpen) return;
    if (!manualCountryRef.current && globalCountry) {
      setSelectedCountry(globalCountry);
    }
  }, [isOpen, globalCountry]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSendOtp = async () => {
    if (busy) return;
    const cleanMobile = mobile.trim();
    if (!cleanMobile || cleanMobile.replace(/\D/g, '').length < 6) {
      setStatusMessage({ text: 'Please enter a valid mobile number first.', type: 'error' });
      return;
    }
    setBusy(true);
    try {
      const smsRes = await sendRealPhoneOtp({
        rawMobile: cleanMobile,
        dialCode: selectedCountry.dialCode,
        containerId: 'customer-modal-otp-recaptcha',
      });
      if (!smsRes.ok || !smsRes.confirmationResult) {
        otpConfirmRef.current = null;
        setStatusMessage({ text: smsRes.error || 'Could not send 6-digit SMS OTP.', type: 'error' });
        return;
      }
      otpConfirmRef.current = smsRes.confirmationResult;
      otpE164Ref.current = smsRes.e164Phone;
      setOtp(['', '', '', '', '', '']);
      setOtpSent(true);
      setStatusMessage({
        text: `${at.otpSentHelp} ${smsRes.e164Phone}`,
        type: 'info',
      });
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } finally {
      setBusy(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const digitsOnly = value.replace(/\D/g, '');
    if (digitsOnly.length > 1) {
      const next = [...otp];
      for (let i = 0; i < 6; i++) {
        next[i] = digitsOnly[i] ?? '';
      }
      setOtp(next);
      otpRefs.current[Math.min(digitsOnly.length, 5)]?.focus();
      return;
    }
    const digit = digitsOnly.slice(-1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    if (busy) return;
    const cleanMobile = mobile.trim();
    const cleanEmail = email.trim();
    const code = otp.join('');
    if (!cleanMobile) {
      setStatusMessage({ text: 'Please enter your mobile number.', type: 'error' });
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setStatusMessage({ text: 'Please enter all 6 digits of the SMS OTP code.', type: 'error' });
      return;
    }
    setBusy(true);
    try {
      const res = await verifyRealPhoneOtp({
        confirmationResult: otpConfirmRef.current,
        otpCode: code,
        phoneE164: otpE164Ref.current,
      });
      if (!res.ok) {
        setStatusMessage({ text: res.error || 'Incorrect 6-digit SMS OTP.', type: 'error' });
        return;
      }
      const formattedMobile =
        otpE164Ref.current ||
        (cleanMobile.startsWith('+')
          ? cleanMobile
          : `${selectedCountry.dialCode} ${cleanMobile.replace(/\D/g, '').replace(/^0+/, '')}`);
      const derivedName =
        fullName.trim() ||
        (res.user?.displayName || '').trim() ||
        (cleanEmail ? cleanEmail.split('@')[0] : '') ||
        `Customer ${formattedMobile.replace(/\D/g, '').slice(-4) || 'User'}`;
      if (res.user) {
        void syncAuthenticatedUserDoc(res.user, 'customer', {
          name: derivedName,
          fullName: derivedName,
          mobileNumber: formattedMobile,
          ...(cleanEmail ? { email: cleanEmail } : {}),
          country: selectedCountry.code.toUpperCase() === 'AE' ? 'UAE' : selectedCountry.name,
          countryCode: selectedCountry.code,
          currency: selectedCountry.currency,
          status: 'approved',
          profileCompleted: true,
        }).catch((err) => {
          console.warn('[CustomerModal] Firestore users sync warning:', err);
        });
        upsertCustomerAccountFromServer({
          id: res.user.uid,
          name: derivedName,
          mobile: formattedMobile,
          ...(cleanEmail ? { email: cleanEmail } : {}),
          countryCode: selectedCountry.code,
          dialCode: selectedCountry.dialCode,
          customerCountry: selectedCountry.name,
          customerCountryCode: selectedCountry.dialCode,
          currency: selectedCountry.currency,
          approvalStatus: 'approved',
          otpVerified: true,
          source: 'phone_otp',
        });
        void syncCustomerAccountToServer({
          id: res.user.uid,
          name: derivedName,
          mobile: formattedMobile,
          ...(cleanEmail ? { email: cleanEmail } : {}),
          countryCode: selectedCountry.code,
          approvalStatus: 'approved',
          autoVerified: true,
          otpVerified: true,
          source: 'phone_otp',
        });
      }
      setStatusMessage({ text: at.authSuccessDone, type: 'success' });
      const identifier = cleanMobile
        ? cleanMobile.startsWith('+')
          ? cleanMobile
          : `${selectedCountry.dialCode} ${cleanMobile}`
        : cleanEmail;
      setTimeout(() => {
        onLoginSuccess(identifier);
        setOtp(['', '', '', '', '', '']);
        setFullName('');
        otpConfirmRef.current = null;
        clearRecaptchaVerifier();
        setOtpSent(false);
        setStatusMessage(null);
        onClose();
      }, 550);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="customerModalTitle"
    >
      <div className="bg-[#FFFFFF] border border-[#E0E0E0] rounded-2xl w-full max-w-sm p-6 shadow-2xl relative text-[#000000]">
        <div className="flex items-center justify-between pb-4 border-b border-[#E0E0E0]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-300 flex items-center justify-center text-[#ff6b35]">
              <span className="material-symbols-outlined text-[18px]">person</span>
            </div>
            <div>
              <h3 id="customerModalTitle" className="text-[16px] font-bold text-[#000000] tracking-tight" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                {at.customerAccountLabel} — {at.loginBtn}
              </h3>
              <p className="text-[11px] text-[#333333]">{at.selectHowToContinue}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={at.close}
            className="w-10 h-10 rounded-full bg-[#F5F5F5] hover:bg-[#E0E0E0] flex items-center justify-center text-[#333333] hover:text-[#000000] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form
          className="mt-4 space-y-3"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            handleVerify();
          }}
        >
          <CountrySelector
            selectedCountry={selectedCountry}
            onSelect={(c) => {
              manualCountryRef.current = true;
              setSelectedCountry(c);
              setMobile('');
              setOtpSent(false);
              setOtp(['', '', '', '', '', '']);
              otpConfirmRef.current = null;
              clearRecaptchaVerifier();
              setStatusMessage(null);
            }}
            variant="customer"
            theme="light"
            label={at.selectCountry}
          />

          <div className="space-y-1 text-left">
            <label htmlFor="customerFullName" className="block text-xs font-semibold text-[#333333]">
              {at.fullNameLabel}
            </label>
            <input
              id="customerFullName"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={at.enterYourName}
              className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3 py-2 text-xs text-[#000000] placeholder-[#777777] focus:outline-none focus:border-primary-container"
            />
          </div>

          <div className="space-y-1 text-left">
            <label htmlFor="customerMobile" className="block text-xs font-semibold text-[#333333]">
              {at.mobileNumberLabel}
            </label>
            <div className="flex gap-2">
              <CountrySelector
                selectedCountry={selectedCountry}
                onSelect={(c) => {
                  manualCountryRef.current = true;
                  setSelectedCountry(c);
                  setMobile('');
                  setOtpSent(false);
                  setOtp(['', '', '', '', '', '']);
                  otpConfirmRef.current = null;
                  clearRecaptchaVerifier();
                  setStatusMessage(null);
                }}
                variant="customer"
                theme="light"
                renderTrigger={({ open, country }) => (
                  <button
                    type="button"
                    onClick={open}
                    aria-label={at.selectCountryCode}
                    className="inline-flex items-center gap-1 px-2.5 rounded-xl bg-[#F5F5F5] hover:bg-[#EAEAEA] border border-[#E0E0E0] hover:border-[#000000]/40 text-xs text-[#000000] font-bold shrink-0 cursor-pointer transition-colors"
                  >
                    <span>{country.flag}</span>
                    <span>{country.dialCode}</span>
                    <span className="material-symbols-outlined text-[14px] text-[#333333]">
                      expand_more
                    </span>
                  </button>
                )}
              />
              <input
                id="customerMobile"
                name="sc-customer-modal-mobile"
                type="tel"
                inputMode="tel"
                autoComplete="one-time-code"
                data-lpignore="true"
                data-form-type="other"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="Enter Mobile Number"
                className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3 py-2 text-xs text-[#000000] placeholder-[#9CA3AF] focus:outline-none focus:border-primary-container"
              />
            </div>
          </div>

          <div className="space-y-1 text-left">
            <label htmlFor="customerEmail" className="block text-xs font-semibold text-[#333333]">
              {at.emailLabel}
            </label>
            <input
              id="customerEmail"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={at.enterEmailAddress}
              className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3 py-2 text-xs text-[#000000] placeholder-[#777777] focus:outline-none focus:border-primary-container"
            />
          </div>

          <button
            type="button"
            onClick={handleSendOtp}
            className="w-full py-2.5 bg-[#F5F5F5] border border-primary-container/50 hover:bg-orange-50 text-[#ea580c] font-semibold text-xs rounded-xl transition-all cursor-pointer"
          >
            {otpSent ? at.resendOtpBtn : at.sendOtpBtn}
          </button>

          <div id="customer-modal-otp-recaptcha" className="flex justify-center" />
          <div className="space-y-1 text-left pt-1">
            <label className="block text-xs font-semibold text-[#333333]">{at.otpCodeLabel}</label>
            <div className="flex gap-1.5 justify-center">
              {otp.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    otpRefs.current[index] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  aria-label={`OTP digit ${index + 1}`}
                  value={digit}
                  onChange={(e) => handleOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  className="w-10 h-11 text-center bg-[#F5F5F5] border border-[#D0D0D0] rounded-lg text-[#000000] font-bold text-sm focus:border-primary-container focus:outline-none"
                />
              ))}
            </div>
          </div>

          {statusMessage && (
            <div
              className={`text-xs py-2 px-3 rounded-lg text-center font-medium border ${
                statusMessage.type === 'error'
                  ? 'bg-red-50 border-red-300 text-red-900'
                  : statusMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-blue-50 border-blue-300 text-blue-900'
              }`}
            >
              {translateDynamicMessage(statusMessage.text, language)}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              className="w-full h-11 bg-primary-container hover:bg-primary-container/90 active:scale-[0.98] text-white text-sm font-semibold rounded-xl shadow-lg shadow-primary-container/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              <span>{at.verifyOtpBtn}</span>
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
