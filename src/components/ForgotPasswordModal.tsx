import { useEffect, useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { CountryItem, DEFAULT_COUNTRY, findCountryByCode } from '../data/countriesData';
import { getAllManagedServicesWithTaxi } from '../utils/adminServicesStore';
import { translateDynamicMessage, useAppTranslations } from '../utils/appTranslations';
import {
  formatFullMobile,
  getCustomerAccounts,
  inferCountryFromPhone,
  resetCustomerPasswordViaServer,
  resetPartnerPasswordViaServer,
  verifyCustomerMobileForReset,
  verifyPartnerMobileForReset,
} from '../utils/authStorage';
import { normalizePartnerServiceKey } from '../utils/countryMatching';
import { clearRecaptchaVerifier, sendRealPhoneOtp, verifyRealPhoneOtp } from '../utils/phoneOtpAuth';
import { sendFirebaseEmailPasswordReset } from '../firebase';
import {
  hydrateCustomersFromServer,
  hydratePartnerRegistrationsFromServer,
} from '../utils/realtimeOrderSync';
import { CountrySelector } from './CountrySelector';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  accountType: 'customer' | 'partner';
  serviceId?: string;
  serviceTitle?: string;
  initialCountry: CountryItem | null;
  initialMobile?: string;
  onClose: () => void;
  onComplete: (country: CountryItem, verifiedMobile: string) => void;
}

const getServiceTitleById = (id: string): string => {
  return getAllManagedServicesWithTaxi().find((s) => s.id === id)?.title ?? id.toUpperCase();
};

export function ForgotPasswordModal({
  isOpen,
  accountType,
  serviceId,
  serviceTitle,
  initialCountry,
  initialMobile = '',
  onClose,
  onComplete,
}: ForgotPasswordModalProps) {
  const { t: at, language } = useAppTranslations();
  const [resetStep, setResetStep] = useState<1 | 2 | 3 | 4>(1);
  const [country, setCountry] = useState<CountryItem | null>(initialCountry);
  const [mobile, setMobile] = useState(initialMobile);
  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const [sentPhoneDisplay, setSentPhoneDisplay] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emailResetSentTo, setEmailResetSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const otpConfirmRef = useRef<ConfirmationResult | null>(null);
  const otpE164Ref = useRef<string>('');
  const otpDialCodeRef = useRef<string>('+971');
  const otpRawPhoneRef = useRef<string>('');
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setResetStep(1);
    setCountry(initialCountry);
    setMobile(initialMobile);
    setOtp(['', '', '', '', '', '']);
    setSentPhoneDisplay('');
    otpConfirmRef.current = null;
    otpE164Ref.current = '';
    clearRecaptchaVerifier();
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setErrorMsg(null);
    setEmailResetSentTo(null);
    setBusy(false);
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
      clearRecaptchaVerifier();
    };
  }, [isOpen, initialCountry, initialMobile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isCustomer = accountType === 'customer';
  const accentBtnClass = isCustomer
    ? 'bg-primary-container hover:bg-primary-container/90 text-white shadow-primary-container/30'
    : 'bg-secondary hover:bg-secondary-fixed text-black';
  const focusBorderClass = isCustomer
    ? 'focus:border-primary-container'
    : 'focus:border-secondary';

  const lookupCustomerForReset = ():
    | { ok: true; cleanMobile: string; resolvedCountry: CountryItem }
    | { ok: false; error: string } => {
    const clean = mobile.trim();
    if (clean.includes('@')) {
      const matched = getCustomerAccounts().find(
        (acc) => acc.email && acc.email.trim().toLowerCase() === clean.toLowerCase()
      );
      if (!matched) {
        return { ok: false, error: 'No customer account found with this email address.' };
      }
      const resolvedCountry =
        inferCountryFromPhone(matched.mobile, matched.countryCode) ??
        country ??
        DEFAULT_COUNTRY;
      return { ok: true, cleanMobile: clean, resolvedCountry };
    }
    return verifyCustomerMobileForReset(country, mobile);
  };

  const handleSendOtpStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const canonicalServiceId = normalizePartnerServiceKey(serviceId ?? '');
      const trimmedInput = mobile.trim();
      const isEmailEntry = trimmedInput.includes('@');
      const hasIntlPrefix =
        !isEmailEntry && (trimmedInput.startsWith('+') || trimmedInput.startsWith('00'));
      const lookupCountry =
        (hasIntlPrefix ? inferCountryFromPhone(trimmedInput) : null) ??
        country ??
        DEFAULT_COUNTRY;

      if (isEmailEntry) {
        const emailResetRes = await sendFirebaseEmailPasswordReset(trimmedInput);
        if (!emailResetRes.ok) {
          setErrorMsg(emailResetRes.error || 'Could not send Gmail password reset link.');
          return;
        }
        setEmailResetSentTo(trimmedInput.toLowerCase());
        return;
      }

      let serverRegisteredPhone = '';
      let check:
        | { ok: true; cleanMobile?: string; resolvedCountry: CountryItem }
        | { ok: false; error: string } = isCustomer
        ? lookupCustomerForReset()
        : verifyPartnerMobileForReset(
            canonicalServiceId,
            serviceTitle ?? 'Service',
            lookupCountry,
            trimmedInput,
            getServiceTitleById
          );

      if (!check.ok) {
        if (isCustomer) {
          await hydrateCustomersFromServer();
          check = lookupCustomerForReset();
        } else {
          await hydratePartnerRegistrationsFromServer();
          check = verifyPartnerMobileForReset(
            canonicalServiceId,
            serviceTitle ?? 'Service',
            lookupCountry,
            trimmedInput,
            getServiceTitleById
          );

          if (!check.ok && trimmedInput) {
            try {
              const formattedId = isEmailEntry
                ? trimmedInput
                : formatFullMobile(lookupCountry, trimmedInput);
              const res = await fetch('/api/auth/partner-reset-lookup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  serviceId: canonicalServiceId,
                  identifier: formattedId,
                  rawIdentifier: trimmedInput,
                  countryCode: lookupCountry.code,
                  dialCode: lookupCountry.dialCode,
                }),
              });
              const data = (await res.json().catch(() => null)) as {
                ok?: boolean;
                error?: string;
                countryCode?: string;
                registeredPhone?: string;
              } | null;
              if (res.ok && data?.ok) {
                const resolvedCountry =
                  (data.countryCode ? findCountryByCode(data.countryCode) : null) ??
                  lookupCountry;
                if (data.registeredPhone) serverRegisteredPhone = data.registeredPhone;
                check = { ok: true, resolvedCountry };
              } else if (data?.error) {
                check = { ok: false, error: data.error };
              }
            } catch {
              // keep local verification result on network failure
            }
          }
        }
      }

      if (!check.ok) {
        setErrorMsg(check.error);
        return;
      }

      let targetPhone = trimmedInput;
      if (trimmedInput.includes('@')) {
        if (isCustomer) {
          const matchedCust = getCustomerAccounts().find(
            (acc) => acc.email && acc.email.trim().toLowerCase() === trimmedInput.toLowerCase()
          );
          targetPhone = matchedCust?.mobile || '';
        } else {
          targetPhone = serverRegisteredPhone || check.cleanMobile || '';
        }
        if (!targetPhone || targetPhone.replace(/\D/g, '').length < 6) {
          setErrorMsg('Please enter your registered mobile number to receive the 6-digit SMS OTP.');
          return;
        }
      }

      otpRawPhoneRef.current = targetPhone;
      otpDialCodeRef.current = check.resolvedCountry.dialCode;
      const smsRes = await sendRealPhoneOtp({
        rawMobile: targetPhone,
        dialCode: check.resolvedCountry.dialCode,
        containerId: 'forgot-pwd-otp-recaptcha',
      });
      if (!smsRes.ok || !smsRes.confirmationResult) {
        otpConfirmRef.current = null;
        setErrorMsg(smsRes.error || 'Could not send 6-digit SMS OTP.');
        return;
      }
      otpConfirmRef.current = smsRes.confirmationResult;
      otpE164Ref.current = smsRes.e164Phone;
      setSentPhoneDisplay(smsRes.e164Phone);
      setOtp(['', '', '', '', '', '']);
      setCountry(check.resolvedCountry);
      setResetStep(2);
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to verify account right now. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOtpDigitChange = (index: number, value: string) => {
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

  const handleVerifyOtpStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg(null);
    const entered = otp.join('');
    if (!/^\d{6}$/.test(entered)) {
      setErrorMsg('Please enter all 6 digits of the SMS OTP code.');
      return;
    }
    setBusy(true);
    try {
      const res = await verifyRealPhoneOtp({
        confirmationResult: otpConfirmRef.current,
        otpCode: entered,
        phoneE164: otpE164Ref.current,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Incorrect 6-digit SMS OTP code.');
        return;
      }
      setResetStep(3);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNewPasswordStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg(null);

    if (!country) {
      setErrorMsg('Please select your Country first.');
      return;
    }
    if (newPassword.length < 4) {
      setErrorMsg('New password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please confirm your new password.');
      return;
    }

    setBusy(true);
    try {
      const res = isCustomer
        ? await resetCustomerPasswordViaServer({
            country,
            identifier: mobile,
            newPassword,
          })
        : await resetPartnerPasswordViaServer({
            serviceId: serviceId ?? '',
            country,
            identifier: mobile,
            newPassword,
          });

      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }

      setResetStep(4);
      redirectTimerRef.current = setTimeout(() => {
        onComplete(country, mobile);
      }, 1500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reset password. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const displayError = errorMsg ? translateDynamicMessage(errorMsg, language) : null;

  return (
    <div
      data-sc-forgot-modal="true"
      className="fixed inset-0 bg-black/80 z-[70] overflow-y-auto sc-touch-scroll pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="forgotPasswordTitle"
    >
      <div className="min-h-full w-full flex items-start sm:items-center justify-center p-4">
        <div className="bg-[#FFFFFF] border border-[#E0E0E0] rounded-2xl w-full max-w-sm p-5 sm:p-6 shadow-2xl relative text-[#000000] my-auto">
        <div className="flex items-center justify-between pb-3.5 border-b border-[#E0E0E0]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-300 flex items-center justify-center text-[#ff6b35] shrink-0">
              <span className="material-symbols-outlined text-[18px]">lock_reset</span>
            </div>
            <div className="min-w-0">
              <h3
                id="forgotPasswordTitle"
                className="text-[15px] font-bold text-[#000000] tracking-tight truncate"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                {at.forgotTitle}
              </h3>
              <p className="text-[11px] text-[#333333] truncate">
                {isCustomer
                  ? at.customerRecoverySub
                  : `${serviceTitle ?? at.partnerAccountLabel} · ${at.partnerRecoverySub}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={at.close}
            className="w-9 h-9 rounded-full bg-[#F5F5F5] hover:bg-[#E0E0E0] flex items-center justify-center text-[#333333] hover:text-[#000000] transition-colors shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Step Indicator */}
        {resetStep < 4 && (
          <div className="flex items-center gap-1.5 mt-3.5">
            {[1, 2, 3].map((stepNum) => (
              <div
                key={stepNum}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  resetStep >= stepNum ? 'bg-[#ff6b35]' : 'bg-[#E0E0E0]'
                }`}
              />
            ))}
          </div>
        )}

        {/* Step 1: Select Country + Enter Mobile Number + [ Send OTP ] */}
        {resetStep === 1 && (
          <form className="mt-4 space-y-3 text-left" autoComplete="off" onSubmit={handleSendOtpStep}>
            {(() => {
              const isEmailEntry = !isCustomer && mobile.includes('@');
              const trimmedPhone = mobile.trim();
              const activeResetCountry =
                (!isEmailEntry && (trimmedPhone.startsWith('+') || trimmedPhone.startsWith('00'))
                  ? inferCountryFromPhone(trimmedPhone)
                  : null) ??
                country ??
                DEFAULT_COUNTRY;
              const handleSelectResetCountry = (next: CountryItem) => {
                setCountry(next);
                setErrorMsg(null);
              };
              return (
                <>
                  <CountrySelector
                    selectedCountry={activeResetCountry}
                    onSelect={handleSelectResetCountry}
                    variant={isCustomer ? 'customer' : 'partner'}
                    theme="light"
                    label={at.selectCountry}
                  />

                  <div className="space-y-1">
                    <label htmlFor="resetMobileInput" className="block text-xs font-semibold text-[#333333]">
                      {at.step1EnterMobileOrEmail}
                    </label>
                    <div className="flex items-stretch gap-2">
                      <CountrySelector
                        selectedCountry={activeResetCountry}
                        onSelect={handleSelectResetCountry}
                        variant={isCustomer ? 'customer' : 'partner'}
                        theme="light"
                        renderTrigger={({ open, country: c }) => (
                          <button
                            type="button"
                            onClick={open}
                            aria-label={at.selectCountryCode}
                            className="min-h-[42px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-[#F5F5F5] hover:bg-[#EAEAEA] border border-[#E0E0E0] hover:border-[#000000]/40 text-xs text-[#000000] font-bold shrink-0 cursor-pointer transition-colors"
                          >
                            {isEmailEntry ? (
                              <span>@ {at.emailTab}</span>
                            ) : (
                              <>
                                <span>{c.flag}</span>
                                <span>{c.dialCode}</span>
                                <span className="material-symbols-outlined text-[14px] text-[#333333]">
                                  expand_more
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      />
                      <input
                        id="resetMobileInput"
                        name="sc-reset-mobile"
                        type="text"
                        inputMode="email"
                        autoComplete="one-time-code"
                        data-lpignore="true"
                        data-form-type="other"
                        value={mobile}
                        onChange={(e) => {
                          setMobile(e.target.value);
                          setErrorMsg(null);
                          setEmailResetSentTo(null);
                        }}
                        placeholder={at.mobileOrEmailLabel}
                        className={`flex-1 min-w-0 bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3 py-2.5 text-xs text-[#000000] placeholder-[#777777] focus:outline-none ${focusBorderClass}`}
                      />
                    </div>
                  </div>
                </>
              );
            })()}

            {emailResetSentTo && (
              <div className="text-xs py-2.5 px-3 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-medium space-y-1">
                <div className="font-bold">Password reset email sent to {emailResetSentTo}</div>
                <p className="text-[11px] text-emerald-800">
                  Check your Gmail inbox (and Spam folder), open the link to set your new password, then sign in with your Gmail and new password.
                </p>
              </div>
            )}

            {displayError && (
              <div className="text-xs py-2 px-3 rounded-lg bg-red-50 border border-red-300 text-red-900 font-medium">
                {displayError}
              </div>
            )}

            <div id="forgot-pwd-otp-recaptcha" className="flex justify-center" />
            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className={`w-full h-11 text-xs sm:text-sm font-bold rounded-xl shadow-lg flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 ${accentBtnClass}`}
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              <span>
                {busy
                  ? at.checkingAccount
                  : mobile.includes('@')
                    ? 'Send Reset Link to Gmail'
                    : at.sendOtpBtn}
              </span>
              <span className="material-symbols-outlined text-[18px]">
                {mobile.includes('@') ? 'mail' : 'sms'}
              </span>
            </button>
          </form>
        )}

        {/* Step 2: Enter 6-digit SMS OTP boxes + [ Verify OTP ] */}
        {resetStep === 2 && (
          <form className="mt-4 space-y-3.5 text-left" onSubmit={handleVerifyOtpStep}>
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-[#333333] text-center">
                {at.step2EnterOtpSentTo}{' '}
                {sentPhoneDisplay ||
                  (country ? formatFullMobile(country, mobile.trim()) : mobile.trim())}
              </label>
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
                <span>6-digit SMS OTP sent via Firebase</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (busy) return;
                    setBusy(true);
                    setErrorMsg(null);
                    try {
                      const smsRes = await sendRealPhoneOtp({
                        rawMobile: otpRawPhoneRef.current || mobile.trim(),
                        dialCode: otpDialCodeRef.current || country?.dialCode || '+971',
                        containerId: 'forgot-pwd-otp-recaptcha',
                      });
                      if (smsRes.ok && smsRes.confirmationResult) {
                        otpConfirmRef.current = smsRes.confirmationResult;
                        otpE164Ref.current = smsRes.e164Phone;
                        setSentPhoneDisplay(smsRes.e164Phone);
                        setOtp(['', '', '', '', '', '']);
                        setTimeout(() => otpRefs.current[0]?.focus(), 30);
                      } else {
                        setErrorMsg(smsRes.error || 'Could not resend 6-digit SMS OTP.');
                      }
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer disabled:opacity-50"
                >
                  Resend SMS OTP
                </button>
              </div>
              <div id="forgot-pwd-otp-recaptcha" className="flex justify-center" />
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
                    aria-label={`${at.otpCodeLabel} ${index + 1}`}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(index, e)}
                    className={`w-10 h-11 text-center bg-[#F5F5F5] border border-[#D0D0D0] rounded-lg text-[#000000] font-bold text-sm focus:outline-none ${focusBorderClass}`}
                  />
                ))}
              </div>
            </div>

            {displayError && (
              <div className="text-xs py-2 px-3 rounded-lg bg-red-50 border border-red-300 text-red-900 font-medium">
                {displayError}
              </div>
            )}

            <button
              type="submit"
              className={`w-full h-11 text-xs sm:text-sm font-bold rounded-xl shadow-lg flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer ${accentBtnClass}`}
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              <span>{at.verifyOtpBtn}</span>
              <span className="material-symbols-outlined text-[18px]">verified</span>
            </button>
          </form>
        )}

        {/* Step 3: Enter New Password + Confirm New Password + [ Save New Password ] */}
        {resetStep === 3 && (
          <form className="mt-4 space-y-3 text-left" autoComplete="off" onSubmit={handleSaveNewPasswordStep}>
            <div className="space-y-1">
              <label htmlFor="resetNewPass" className="block text-xs font-semibold text-[#333333]">
                {at.forgotNewPasswordLabel}
              </label>
              <div className="relative">
                <input
                  id="resetNewPass"
                  name="sc-reset-new-secret"
                  type="text"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder={at.minFourChars}
                  className={`w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl pl-3 pr-10 py-2.5 text-xs text-[#000000] placeholder-[#777777] focus:outline-none ${focusBorderClass} ${!showNewPassword ? 'sc-secret-mask' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#000000] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showNewPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="resetConfirmPass" className="block text-xs font-semibold text-[#333333]">
                {at.forgotConfirmPasswordLabel}
              </label>
              <div className="relative">
                <input
                  id="resetConfirmPass"
                  name="sc-reset-confirm-secret"
                  type="text"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder={at.reenterNewPassword}
                  className={`w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl pl-3 pr-10 py-2.5 text-xs text-[#000000] placeholder-[#777777] focus:outline-none ${focusBorderClass} ${!showConfirmPassword ? 'sc-secret-mask' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#000000] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showConfirmPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {displayError && (
              <div className="text-xs py-2 px-3 rounded-lg bg-red-50 border border-red-300 text-red-900 font-medium">
                {displayError}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className={`w-full h-11 text-xs sm:text-sm font-bold rounded-xl shadow-lg flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60 ${accentBtnClass}`}
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              <span>{busy ? at.savingPassword : at.forgotResetBtn}</span>
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </button>
          </form>
        )}

        {/* Step 4: Password Changed Successfully -> back to Login screen */}
        {resetStep === 4 && (
          <div className="mt-5 py-3 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-300 flex items-center justify-center mx-auto text-emerald-600">
              <span className="material-symbols-outlined text-[28px]">check_circle</span>
            </div>
            <div className="space-y-1">
              <h4
                className="text-sm font-bold text-[#000000]"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                {at.forgotSuccessTitle}
              </h4>
              <p className="text-[11px] text-[#333333]">{at.returningToLogin}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
                if (country) onComplete(country, mobile);
              }}
              className={`w-full h-10 text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer ${accentBtnClass}`}
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              {at.forgotSuccessBtn}
            </button>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
