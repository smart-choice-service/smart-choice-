import React, { useEffect, useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { useSmartDrive } from '../context/SmartDriveContext';
import { clearRecaptchaVerifier, confirmFirebasePhoneOtp, sendFirebasePhoneOtp } from '../firebase';
import type { ScreenId } from '../types';
import { useCompanyWhatsApp } from '../utils/adminPanelStore';
import { formatToE164, getCountryBankingConfig, tr } from '../utils/i18nAndCurrency';
import { silencePartnerOrderRing, stopPartnerOrderRingLoop } from '../utils/notificationSound';

export const SmartImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
  fallbackText?: string;
  fallbackSrc?: string;
}> = ({ src, alt, className = '', fallbackText, fallbackSrc }) => {
  const [stage, setStage] = useState<'primary' | 'backup' | 'card'>('primary');

  useEffect(() => {
    setStage('primary');
  }, [src, fallbackSrc]);

  const trimmed = (src || '').trim();
  const backupTrimmed = (fallbackSrc || '').trim();
  const isKnownBrokenUrl = (u: string) =>
    Boolean(
      u &&
        (u.includes('lh3.googleusercontent.com/aida/') ||
          u.includes('/assets/aistudio/file_00000000') ||
          u.includes('/src/assets/images/smartdrive_') ||
          u.includes('/assets/services/svc_drive.jpg'))
    );

  const effectivePrimary = !trimmed || isKnownBrokenUrl(trimmed) ? '' : trimmed;
  const effectiveBackup =
    backupTrimmed && !isKnownBrokenUrl(backupTrimmed) && backupTrimmed !== effectivePrimary
      ? backupTrimmed
      : '';

  const activeSrc =
    stage === 'primary'
      ? effectivePrimary || effectiveBackup
      : stage === 'backup'
        ? effectiveBackup
        : '';

  if (stage === 'card' || !activeSrc) {
    const label = (fallbackText || alt || 'SD').trim();
    const lowerLabel = label.toLowerCase();
    const lowerAlt = (alt || '').toLowerCase();
    const isLogoSlot =
      label.toUpperCase() === 'SD' ||
      lowerAlt.includes('smart drive') ||
      lowerAlt.includes('app logo');
    const vehicleIcon =
      lowerLabel.includes('bike') || lowerAlt.includes('bike')
        ? 'two_wheeler'
        : lowerLabel.includes('car') || lowerAlt.includes('car')
          ? 'directions_car'
          : 'local_shipping';

    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-navy via-[#1E355C] to-orange text-white font-headline font-bold text-center px-2 py-1 select-none ${className}`}
        aria-label={alt}
      >
        {isLogoSlot ? (
          <div className="flex flex-col items-center justify-center leading-none">
            <span className="text-sm font-black tracking-tight text-orange leading-none">SD</span>
          </div>
        ) : (
          <>
            <span className="material-symbols-outlined text-2xl text-orange leading-none mb-1 drop-shadow-xs">
              {vehicleIcon}
            </span>
            <span className="text-xs font-extrabold leading-tight line-clamp-2 drop-shadow-xs text-white">
              {label}
            </span>
          </>
        )}
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => {
        if (stage === 'primary' && effectiveBackup && activeSrc !== effectiveBackup) {
          setStage('backup');
        } else {
          setStage('card');
        }
      }}
    />
  );
};

export const BottomNav: React.FC<{ active: ScreenId }> = ({ active }) => {
  const { navigate, role, language, setChatThreadId, chats, chatReadMap } = useSmartDrive();

  const hasUnreadChat = React.useMemo(() => {
    const byThread = new Map<string, (typeof chats)[number]>();
    for (const msg of chats) {
      const prev = byThread.get(msg.orderId);
      if (!prev || (msg.createdAt || '') >= (prev.createdAt || '')) {
        byThread.set(msg.orderId, msg);
      }
    }
    const myRole = role === 'driver' ? 'driver' : role === 'admin' ? 'admin' : 'customer';
    for (const [tid, lastMsg] of byThread.entries()) {
      if (lastMsg.senderRole === myRole) continue;
      const readIso = chatReadMap[tid] || '';
      if (!readIso || (lastMsg.createdAt || '') > readIso) {
        return true;
      }
    }
    return false;
  }, [chats, chatReadMap, role]);

  const homeTarget: ScreenId = role === 'driver' ? 'driver-home' : 'customer-home';
  const items: Array<{ id: ScreenId; key: string; label: string; icon: string; badge?: boolean }> = [
    { id: homeTarget, key: 'home', label: tr('navHome', language), icon: 'home' },
    { id: 'map', key: 'map', label: tr('navMap', language), icon: 'map' },
    { id: 'chat', key: 'chat', label: tr('navChat', language), icon: 'chat', badge: hasUnreadChat },
    { id: 'orders', key: 'orders', label: role !== 'driver' ? 'Order List' : tr('navOrders', language), icon: 'receipt_long' },
    { id: 'wallet', key: 'wallet', label: tr('navWallet', language), icon: 'account_balance_wallet' },
  ];

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 w-full bg-white border-t border-slate-200 pb-safe z-40 shadow-lg"
      aria-label="Primary Bottom Navigation"
    >
      <div className="max-w-2xl lg:max-w-4xl mx-auto px-1 py-1.5 grid grid-cols-5 items-center">
      {items.map((item) => {
        const isActive =
          item.id === active ||
          (item.key === 'home' && (active === 'customer-home' || active === 'driver-home'));
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              if (item.id === 'chat' && role !== 'driver') {
                setChatThreadId(null);
              }
              navigate(item.id);
            }}
            className={`flex flex-col items-center justify-center min-w-[44px] min-h-[44px] px-1 relative transition-colors cursor-pointer ${
              isActive ? 'text-orange font-bold' : 'text-navy hover:text-orange'
            }`}
          >
            <span className="material-symbols-outlined text-xl">{item.icon}</span>
            {item.badge && <span className="w-2 h-2 rounded-full bg-red-500 absolute top-1.5 right-3" />}
            <span className="font-label text-[10px] leading-tight whitespace-nowrap">{item.label}</span>
          </button>
        );
      })}
      </div>
    </nav>
  );
};

export const GlobalCountriesFooter: React.FC = () => null;

export const CompanyContactCard: React.FC<{ title?: string }> = ({
  title = 'SMART DRIVE Company Contact',
}) => {
  const { companyContact } = useSmartDrive();
  const liveWhatsApp = useCompanyWhatsApp();
  const displayWa = liveWhatsApp || companyContact.whatsapp;
  const [waCopied, setWaCopied] = useState(false);
  const cleanWa = displayWa.replace(/[^0-9]/g, '');
  const cleanPhone = companyContact.phone.replace(/[^0-9+]/g, '');

  const copyWa = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      void navigator.clipboard?.writeText(displayWa);
    } catch {
      // ignore
    }
    setWaCopied(true);
    window.setTimeout(() => setWaCopied(false), 1800);
  };

  return (
    <section className="bg-white border-2 border-navy/20 rounded-xl p-3.5 shadow-sm space-y-2.5 text-xs">
      <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
        <span className="font-headline font-bold text-navy text-xs flex items-center gap-1.5">
          <span className="material-symbols-outlined text-orange text-base">support_agent</span>
          {title}
        </span>
        <span className="text-[9px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded">
          Official Support
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <a
          href={`mailto:${companyContact.email}`}
          className="p-2 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 block truncate group"
        >
          <span className="text-slate-400 text-[9px] uppercase font-bold flex items-center gap-1">
            <span className="material-symbols-outlined text-xs text-red-500">mail</span> Email
          </span>
          <strong className="text-navy group-hover:text-orange truncate block">{companyContact.email}</strong>
        </a>

        <div className="p-2 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 flex items-center justify-between gap-1 group">
          <a
            href={`https://wa.me/${cleanWa}`}
            target="_blank"
            rel="noreferrer"
            className="min-w-0 flex-1 block truncate"
          >
            <span className="text-emerald-700 text-[9px] uppercase font-bold flex items-center gap-1">
              <span className="material-symbols-outlined text-xs text-emerald-600">chat</span> WhatsApp
            </span>
            <strong className="text-emerald-900 group-hover:text-emerald-700 truncate block font-mono">
              {displayWa}
            </strong>
          </a>
          <button
            type="button"
            onClick={copyWa}
            className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-bold cursor-pointer shrink-0"
          >
            {waCopied ? 'Copied!' : 'Copy'}
          </button>
        </div>

        <a
          href={`tel:${cleanPhone}`}
          className="p-2 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 block truncate group"
        >
          <span className="text-slate-400 text-[9px] uppercase font-bold flex items-center gap-1">
            <span className="material-symbols-outlined text-xs text-blue-500">call</span> Phone
          </span>
          <strong className="text-navy group-hover:text-blue-600 truncate block font-mono">
            {companyContact.phone}
          </strong>
        </a>

        <div className="p-2 bg-slate-50 rounded-lg border border-slate-200 block truncate">
          <span className="text-slate-400 text-[9px] uppercase font-bold flex items-center gap-1">
            <span className="material-symbols-outlined text-xs text-orange">location_on</span> Office HQ
          </span>
          <strong className="text-navy truncate block">{companyContact.address}</strong>
        </div>
      </div>
    </section>
  );
};

export const FloatingContactButtons: React.FC = () => {
  const { companyContact, showToast } = useSmartDrive();
  const liveWhatsApp = useCompanyWhatsApp();
  const displayWa = liveWhatsApp || companyContact.whatsapp;
  const cleanWa = displayWa.replace(/[^0-9]/g, '');

  return (
    <div className="fixed right-4 bottom-20 z-30 flex flex-col gap-2.5">
      <a
        href={`https://wa.me/${cleanWa}`}
        target="_blank"
        rel="noreferrer"
        onClick={() => showToast('WhatsApp Support', `Opening chat with ${displayWa}`, 'success')}
        className="w-11 h-11 bg-whatsapp hover:bg-emerald-600 text-white rounded-full shadow-xl flex items-center justify-center transition-transform active:scale-90"
        title={`WhatsApp Support (${displayWa})`}
      >
        <span className="material-symbols-outlined text-xl">chat</span>
      </a>
      <a
        href={`mailto:${companyContact.email}`}
        onClick={() => showToast('Email Support', `Composing email to ${companyContact.email}`, 'info')}
        className="w-11 h-11 bg-email hover:bg-red-600 text-white rounded-full shadow-xl flex items-center justify-center transition-transform active:scale-90"
        title="Email Support"
      >
        <span className="material-symbols-outlined text-xl">mail</span>
      </a>
    </div>
  );
};

export const AdminLoginModal: React.FC = () => {
  const {
    adminModalOpen,
    setAdminModalOpen,
    masterAdmin,
    setMasterAdmin,
    setManagers,
    setAdminSession,
    setAdminLastLogin,
    navigate,
    setRole,
    firebaseWebConfig,
    showToast,
  } = useSmartDrive();

  const [viewMode, setViewMode] = useState<'login' | 'forgot-otp'>('login');
  const [forgotStep, setForgotStep] = useState<'otp' | 'new-pin'>('otp');
  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  // Forgot PIN via Real Firebase Mobile OTP + Set New PIN
  const [forgotMobile, setForgotMobile] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sentPhoneE164, setSentPhoneE164] = useState('');
  const adminOtpConfirmRef = useRef<ConfirmationResult | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newResetPin, setNewResetPin] = useState('');
  const [confirmResetPin, setConfirmResetPin] = useState('');

  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!adminModalOpen) {
      setErrorMsg('');
      setPin('');
      setViewMode('login');
      setForgotStep('otp');
      setOtpSent(false);
      setSentPhoneE164('');
      adminOtpConfirmRef.current = null;
      setOtpCode('');
      setResetToken('');
      setNewResetPin('');
      setConfirmResetPin('');
    }
  }, [adminModalOpen]);

  if (!adminModalOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!mobile.trim() || mobile.replace(/\D/g, '').length < 7) {
      setErrorMsg('Please enter a valid Admin or Manager mobile number.');
      return;
    }
    if (!/^\d{4,8}$/.test(pin.trim())) {
      setErrorMsg('PIN must be 4 to 8 numeric digits.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: mobile.trim(), pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Incorrect Mobile Number or PIN.');
        return;
      }
      if (data.masterAdmin) setMasterAdmin(data.masterAdmin);
      if (Array.isArray(data.managers)) setManagers(data.managers);
      if (data.adminSession) setAdminSession(data.adminSession);
      if (data.adminLastLogin) setAdminLastLogin(data.adminLastLogin);

      setRole('admin');
      setAdminModalOpen(false);
      const isMgr = data.adminSession?.type === 'manager';
      showToast(
        isMgr ? 'Manager Logged In ✓' : 'Super Admin Opened ✓',
        `Welcome ${data.adminSession?.name || 'Admin'}!`,
        'success'
      );
      navigate('admin');
    } catch {
      setErrorMsg('Connection error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendForgotOtp = async () => {
    if (!forgotMobile.trim() || forgotMobile.replace(/\D/g, '').length < 7) {
      setErrorMsg('Enter the registered Admin +Mobile Number first.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/forgot-pin/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: forgotMobile.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not verify Admin mobile number.');
        return;
      }

      const e164Phone = formatToE164('+971', data.mobile || forgotMobile.trim());
      const smsRes = await sendFirebasePhoneOtp({
        phoneE164: e164Phone,
        containerId: 'admin-firebase-recaptcha-container',
        overrideConfig: firebaseWebConfig,
      });
      if (!smsRes.ok || !smsRes.confirmationResult) {
        setErrorMsg(smsRes.error || 'Could not send Firebase SMS OTP.');
        return;
      }

      adminOtpConfirmRef.current = smsRes.confirmationResult;
      setSentPhoneE164(e164Phone);
      setOtpSent(true);
      setOtpCode('');
      showToast('SMS OTP Sent ✓', `Real Firebase SMS OTP sent to Admin mobile ${e164Phone}.`, 'success');
    } catch {
      setErrorMsg('Error sending Firebase SMS OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyForgotOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setErrorMsg('Enter the 6-digit SMS OTP sent to Admin mobile.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const fbConfirm = await confirmFirebasePhoneOtp(adminOtpConfirmRef.current, otpCode.trim());
      if (!fbConfirm.ok || !fbConfirm.idToken) {
        setErrorMsg(fbConfirm.error || 'Incorrect 6-digit SMS OTP.');
        return;
      }

      const res = await fetch('/api/admin/forgot-pin/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: forgotMobile.trim(),
          firebaseIdToken: fbConfirm.idToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Incorrect 6-digit OTP.');
        return;
      }
      clearRecaptchaVerifier();
      adminOtpConfirmRef.current = null;
      setResetToken(data.resetToken || '');
      setForgotStep('new-pin');
      showToast('OTP Verified ✓', 'Enter your New Admin PIN.', 'success');
    } catch {
      setErrorMsg('Server error verifying OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPinViaOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(newResetPin.trim())) {
      setErrorMsg('New PIN must be 4 to 8 numeric digits.');
      return;
    }
    if (newResetPin.trim() !== confirmResetPin.trim()) {
      setErrorMsg('New PIN and confirmation do not match.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/forgot-pin/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: forgotMobile.trim(),
          resetToken,
          newPin: newResetPin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to reset Admin PIN.');
        return;
      }
      setMobile(forgotMobile.trim());
      setPin('');
      setViewMode('login');
      setForgotStep('otp');
      setOtpSent(false);
      setOtpCode('');
      setResetToken('');
      setNewResetPin('');
      setConfirmResetPin('');
      showToast('Admin PIN Updated ✓', 'Login now with your Mobile Number & new PIN.', 'success');
    } catch {
      setErrorMsg('Server error resetting PIN.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md p-4 overflow-y-auto flex items-center justify-center">
      <div className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl border-2 border-navy text-navy space-y-3.5 p-5 my-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-navy text-white flex items-center justify-center font-bold shadow-sm">
              <span className="material-symbols-outlined text-xl text-orange">admin_panel_settings</span>
            </div>
            <div>
              <h3 className="font-headline font-bold text-sm text-navy uppercase tracking-wider">
                {viewMode === 'login' ? 'Admin & Manager Login' : 'Reset Admin PIN'}
              </h3>
              <span className="text-[10px] text-slate-500">
                {viewMode === 'login'
                  ? 'Mobile + PIN Access'
                  : forgotStep === 'otp'
                    ? 'Step 1: Verify Mobile + OTP'
                    : 'Step 2: Set New Admin PIN'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAdminModalOpen(false)}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-300 text-red-700 text-xs font-bold flex items-center gap-1.5">
            <span className="material-symbols-outlined text-sm shrink-0">error</span>
            <span>{errorMsg}</span>
          </div>
        )}

        {viewMode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Admin / Manager Mobile Number:</label>
              <input
                type="tel"
                placeholder={masterAdmin.mobile || '0588070355'}
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-xs font-semibold text-navy outline-none focus:border-navy focus:bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Secret PIN (4–8 Digits):</label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  name="sc-admin-pin-entry"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  maxLength={8}
                  inputMode="numeric"
                  placeholder="Enter PIN"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, ''));
                    if (errorMsg) setErrorMsg('');
                  }}
                  required
                  className={`w-full bg-slate-50 border border-slate-300 rounded-lg px-3 pr-10 py-2.5 text-sm font-bold font-mono tracking-widest text-navy outline-none focus:border-navy focus:bg-white ${!showPin ? 'sc-secret-mask' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  className="absolute right-2.5 text-slate-400 hover:text-navy cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">
                    {showPin ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full bg-orange hover:bg-orange-dark text-white font-headline font-bold py-3 rounded-xl text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-sm">lock_open</span>
              <span>{busy ? 'OPENING ADMIN...' : 'OPEN ADMIN PANEL'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setForgotMobile(mobile.trim() || masterAdmin.mobile || '0588070355');
                setForgotStep('otp');
                setOtpSent(false);
                setResetToken('');
                setViewMode('forgot-otp');
              }}
              className="w-full py-2 text-center text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
            >
              Forgot PIN? Reset via SMS OTP →
            </button>
          </form>
        ) : (
          <div className="space-y-3 text-xs">
            {/* 2-Step Security Progress Indicator */}
            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold text-center">
              <div
                className={`py-1.5 rounded-lg border ${
                  forgotStep === 'otp'
                    ? 'bg-navy text-white border-navy'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                }`}
              >
                1. Mobile + OTP {forgotStep !== 'otp' ? '✓' : ''}
              </div>
              <div
                className={`py-1.5 rounded-lg border ${
                  forgotStep === 'new-pin'
                    ? 'bg-navy text-white border-navy'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                2. New PIN
              </div>
            </div>

            {forgotStep === 'otp' && (
              <form onSubmit={handleVerifyForgotOtp} className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Registered Super Admin Mobile:</label>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      placeholder={masterAdmin.mobile || '0588070355'}
                      value={forgotMobile}
                      onChange={(e) => {
                        setForgotMobile(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      required
                      className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-navy outline-none focus:border-navy"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSendForgotOtp}
                      className="px-3 py-2 rounded-lg bg-navy text-white font-bold text-[11px] cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {otpSent ? 'Resend' : 'Send OTP'}
                    </button>
                  </div>
                </div>

                {otpSent && (
                  <>
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-base text-emerald-600">check_circle</span>
                      <span>Firebase SMS OTP sent to {sentPhoneE164}</span>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">6-Digit OTP Code:</label>
                      <input
                        type="text"
                        maxLength={6}
                        inputMode="numeric"
                        placeholder="Enter 6-digit OTP"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                        required
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-center font-mono font-bold text-base tracking-[0.35em] text-navy outline-none focus:border-orange"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busy ? 'VERIFYING OTP...' : 'VERIFY OTP & CONTINUE →'}
                    </button>
                  </>
                )}
                <div id="admin-firebase-recaptcha-container" className="flex justify-center" />
              </form>
            )}

            {forgotStep === 'new-pin' && (
              <form onSubmit={handleResetPinViaOtp} className="space-y-3">
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-base text-emerald-600">verified_user</span>
                    <span>Firebase SMS OTP Verified ✓</span>
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">New Admin PIN (4–8 Digits):</label>
                  <input
                    type="text"
                    name="sc-admin-new-pin"
                    autoComplete="off"
                    aria-autocomplete="none"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                    maxLength={8}
                    inputMode="numeric"
                    placeholder="Enter new PIN"
                    value={newResetPin}
                    onChange={(e) => setNewResetPin(e.target.value.replace(/\D/g, ''))}
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-navy outline-none focus:border-navy sc-secret-mask"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Confirm New PIN:</label>
                  <input
                    type="text"
                    name="sc-admin-confirm-pin"
                    autoComplete="off"
                    aria-autocomplete="none"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                    maxLength={8}
                    inputMode="numeric"
                    placeholder="Confirm new PIN"
                    value={confirmResetPin}
                    onChange={(e) => setConfirmResetPin(e.target.value.replace(/\D/g, ''))}
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-navy outline-none focus:border-navy sc-secret-mask"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-bold cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'SAVING NEW PIN...' : 'SAVE NEW ADMIN PIN'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setForgotStep('otp');
                setViewMode('login');
              }}
              className="w-full py-1.5 text-center text-[11px] font-bold text-slate-600 hover:text-navy cursor-pointer"
            >
              ← Back to Mobile + PIN Login
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useSmartDrive();
  if (!toasts.length) return null;

  return (
    <div className="fixed top-4 right-4 left-4 max-w-md mx-auto z-[100] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => {
        const borderColor =
          t.variant === 'success'
            ? 'border-emerald-500'
            : t.variant === 'warning'
              ? 'border-amber-500'
              : t.variant === 'error'
                ? 'border-red-500'
                : 'border-orange';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto bg-navy text-white p-3 rounded-xl shadow-2xl border-2 ${borderColor} flex items-start justify-between gap-2 text-xs`}
          >
            <div className="space-y-0.5">
              <strong className="font-headline font-bold text-orange block">{t.title}</strong>
              <p className="text-slate-200 text-[11px] leading-snug">{t.body}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-white font-bold px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        );
      })}
    </div>
  );
};

export const RefundRequestModal: React.FC<{
  open: boolean;
  onClose: () => void;
  requesterRole: 'customer' | 'driver';
  initialOrderId?: string;
}> = ({ open, onClose, requesterRole, initialOrderId }) => {
  const {
    orders,
    activeOrder,
    activeCustomer,
    activeDriver,
    countryCode,
    submitRefundRequest,
    formatAmount,
    showToast,
  } = useSmartDrive();

  const requester = requesterRole === 'driver' ? activeDriver : activeCustomer;
  const bankingCfg = getCountryBankingConfig(countryCode);
  const relevantOrders = orders.filter((o) =>
    requesterRole === 'driver' ? o.driverId === requester.id : o.customerId === requester.id
  );
  const selectableOrders = relevantOrders.length > 0 ? relevantOrders : orders;

  const [selectedOrderId, setSelectedOrderId] = useState<string>(
    initialOrderId || activeOrder?.id || selectableOrders[0]?.id || 'GENERAL'
  );
  const [preferredMethod, setPreferredMethod] = useState<'cash' | 'bank' | 'mobile' | 'wallet'>('wallet');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [reason, setReason] = useState('');
  const [customAmount, setCustomAmount] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      const nextId = initialOrderId || activeOrder?.id || selectableOrders[0]?.id || 'GENERAL';
      setSelectedOrderId(nextId);
      const ord = selectableOrders.find((o) => o.id === nextId) || selectableOrders[0];
      setCustomAmount(ord ? String(ord.totalAmount) : '50');
      setPreferredMethod('wallet');
      setBankName('');
      setAccountNumber('');
      setReason('');
      setErrorMsg('');
    }
  }, [open, initialOrderId, activeOrder?.id]);

  if (!open) return null;

  const isGeneral = selectedOrderId === 'GENERAL';
  const chosenOrder = isGeneral ? undefined : selectableOrders.find((o) => o.id === selectedOrderId);

  const handleOrderChange = (nextId: string) => {
    setSelectedOrderId(nextId);
    if (nextId === 'GENERAL') {
      if (!customAmount || Number(customAmount) <= 0) setCustomAmount('50');
      return;
    }
    const ord = selectableOrders.find((o) => o.id === nextId);
    if (ord) setCustomAmount(String(ord.totalAmount));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amtNum = Number(customAmount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      setErrorMsg('Please enter a valid refund amount greater than 0.');
      return;
    }
    if (!reason.trim()) {
      setErrorMsg('Please write a reason for refund.');
      return;
    }
    if ((preferredMethod === 'bank' || preferredMethod === 'mobile') && (!bankName.trim() || !accountNumber.trim())) {
      setErrorMsg(
        preferredMethod === 'mobile'
          ? 'Enter your Mobile Account Provider (e.g. JazzCash / Paytm / UPI) and Mobile Number.'
          : 'Enter your Bank Name and Account / IBAN Number.'
      );
      return;
    }
    setBusy(true);
    setErrorMsg('');
    const res = await submitRefundRequest({
      orderId: chosenOrder ? chosenOrder.id : 'GENERAL',
      requesterRole,
      reason: reason.trim(),
      amountAed: amtNum,
      preferredMethod,
      bankName: bankName.trim() || undefined,
      accountNumber: accountNumber.trim() || undefined,
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not submit refund request.');
      return;
    }
    showToast(
      'Refund Request Sent ✓',
      `${chosenOrder ? `Order #${chosenOrder.id}` : 'General Wallet Refund'} request submitted to Admin.`,
      'success'
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-2xl border-2 border-orange text-navy my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-orange text-xl">currency_exchange</span>
            <div>
              <h3 className="font-headline font-bold text-navy text-sm">Refund Request</h3>
              <span className="text-[10px] text-slate-500 block">
                {requesterRole === 'driver' ? 'Driver Refund Portal' : 'Customer Refund Portal'} • {requester.name}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold cursor-pointer flex items-center justify-center"
          >
            ✕
          </button>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-300 text-red-700 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Select Order / Wallet Refund:</label>
            <select
              value={selectedOrderId}
              onChange={(e) => handleOrderChange(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold text-navy"
            >
              {selectableOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  #{o.id} • {o.vehicleLabel} • {formatAmount(o.totalAmount)} ({o.paymentMethod.toUpperCase()})
                </option>
              ))}
              <option value="GENERAL">💳 General / Wallet / Other Refund (No Order ID)</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Refund Method:</label>
            <div className="grid grid-cols-4 gap-1 text-[10px] font-bold">
              {(
                [
                  { id: 'wallet', label: '💳 Wallet' },
                  { id: 'mobile', label: '📱 Mobile' },
                  { id: 'bank', label: '🏦 Bank' },
                  { id: 'cash', label: '💵 Cash' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setPreferredMethod(m.id);
                    if (m.id === 'mobile' && !bankName) setBankName(bankingCfg.defaultMobileAccount);
                    if (m.id === 'bank' && !bankName) setBankName(bankingCfg.defaultBank);
                  }}
                  className={`py-2 px-1 rounded-lg border cursor-pointer ${
                    preferredMethod === m.id
                      ? 'bg-navy text-white border-navy'
                      : 'bg-slate-50 text-slate-700 border-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {(preferredMethod === 'bank' || preferredMethod === 'mobile') && (
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex flex-wrap gap-1">
                {(preferredMethod === 'mobile' ? bankingCfg.mobileAccounts : bankingCfg.banks).map((opt) => (
                  <button
                    key={opt.name}
                    type="button"
                    onClick={() => setBankName(opt.name)}
                    className={`px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                      bankName === opt.name
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-navy border-slate-300'
                    }`}
                  >
                    {opt.name}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder={preferredMethod === 'mobile' ? 'JazzCash / EasyPaisa / Paytm / UPI' : 'Bank Name'}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold text-navy"
              />
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder={
                  preferredMethod === 'mobile'
                    ? bankingCfg.defaultMobilePlaceholder
                    : bankingCfg.defaultAccountPlaceholder
                }
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-navy"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">Refund Amount (AED Base):</label>
            <input
              type="number"
              min={1}
              step="0.01"
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              required
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-navy"
            />
          </div>

          <div>
            <label htmlFor="refund-reason-box" className="block font-bold text-slate-700 mb-1">
              Write Reason for Refund <span className="text-red-600">*</span>
            </label>
            <textarea
              id="refund-reason-box"
              rows={3}
              required
              placeholder="Write Reason for Refund (e.g. Paid twice, trip cancelled, overcharged fare)..."
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (errorMsg && e.target.value.trim()) setErrorMsg('');
              }}
              className="w-full bg-slate-50 border-2 border-slate-300 rounded-xl px-3 py-2 text-xs text-navy font-medium outline-none focus:border-orange focus:bg-white resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-headline font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="py-2.5 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold shadow-md cursor-pointer disabled:opacity-50"
            >
              {busy ? 'SENDING...' : 'SEND REQUEST'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const DriverIncomingOrderPopup: React.FC = () => {
  const {
    incomingOrderAlert,
    incomingOrderCountdownSec,
    incomingAlertMeta,
    orderSoundMuted,
    driverSoundEnabled,
    stopOrderRingSound,
    triggerIncomingOrderAlert,
    dismissIncomingOrderAlert,
    browserNotifPermission,
    requestBrowserNotifications,
    activeDriver,
    updateOrder,
    setActiveOrderId,
    navigate,
    formatAmount,
    showToast,
  } = useSmartDrive();

  const [busyAction, setBusyAction] = useState<'accept' | 'reject' | null>(null);

  if (!incomingOrderAlert) return null;

  const handleAccept = async () => {
    if (busyAction) return;
    setBusyAction('accept');
    silencePartnerOrderRing(incomingOrderAlert.id);
    stopPartnerOrderRingLoop();
    try {
      const res = await updateOrder(incomingOrderAlert.id, { status: 'accepted' });
      dismissIncomingOrderAlert(incomingOrderAlert.id);
      if (res?.error) {
        return;
      }
      setActiveOrderId(incomingOrderAlert.id);
      showToast(
        `Order Accepted #${incomingOrderAlert.id}`,
        incomingOrderAlert.paymentMethod === 'cash'
          ? `Collect Cash ${formatAmount(incomingOrderAlert.totalAmount)} on delivery.`
          : `Your payout: +${formatAmount(incomingOrderAlert.driverNet)}.`,
        'success'
      );
      navigate('map');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReject = async () => {
    if (busyAction) return;
    setBusyAction('reject');
    silencePartnerOrderRing(incomingOrderAlert.id);
    stopPartnerOrderRingLoop();
    try {
      const res = await updateOrder(incomingOrderAlert.id, {
        action: 'driver_decline',
        driverId: activeDriver.id,
      });
      dismissIncomingOrderAlert(incomingOrderAlert.id);
      if (res.reassigned && res.order) {
        showToast(
          'Order Rejected & Reassigned',
          `Order #${incomingOrderAlert.id} forwarded to next driver (${res.order.driverName}, ${res.order.matchedRadiusKm ?? 25} KM radius).`,
          'info'
        );
      } else {
        showToast('Order Rejected', `Order #${incomingOrderAlert.id} released back to dispatch queue.`, 'info');
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Naya Order Aaya Hai"
      className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-md p-4 flex items-center justify-center overflow-y-auto"
    >
      <div className="bg-white rounded-3xl max-w-sm w-full p-4 space-y-3 shadow-2xl border-4 border-orange text-navy my-auto">
        <div className="bg-gradient-to-r from-orange to-red-600 text-white p-3.5 rounded-2xl space-y-2 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-white text-orange flex items-center justify-center font-bold shadow animate-bounce shrink-0">
                <span className="material-symbols-outlined text-2xl">notifications_active</span>
              </div>
              <div className="min-w-0">
                <h3 className="font-headline font-black text-base tracking-wide text-white leading-tight truncate">
                  Naya Order Aaya Hai 🔔
                </h3>
                <span className="text-[11px] text-orange-100 font-semibold block truncate">
                  Order #{incomingOrderAlert.id} • {incomingOrderAlert.vehicleLabel} • {incomingOrderAlert.distanceKm} KM
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`px-2 py-1 rounded-xl text-xs font-black tabular-nums ${
                  incomingOrderCountdownSec <= 10
                    ? 'bg-slate-950 text-rose-400 animate-pulse'
                    : 'bg-slate-950/85 text-amber-300'
                }`}
              >
                {incomingOrderCountdownSec}s
              </span>
              <button
                type="button"
                onClick={() => dismissIncomingOrderAlert(incomingOrderAlert.id)}
                className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold text-xs flex items-center justify-center cursor-pointer shrink-0"
                title="Minimize Popup (ringtone continues until Accept, Reject or 30s timeout)"
              >
                ✕
              </button>
            </div>
          </div>
          <div className="w-full h-1.5 rounded-full bg-black/25 overflow-hidden">
            <div
              className="h-full bg-amber-300 transition-all duration-700"
              style={{
                width: `${Math.max(0, Math.min(100, (incomingOrderCountdownSec / 30) * 100))}%`,
              }}
            />
          </div>
          <div className="text-[10px] font-bold text-amber-100 text-center">
            30s Auto-Forward Timer · Accept before {incomingOrderCountdownSec}s or sent to next driver
          </div>
        </div>

        {/* Awaaz / Sound Status + Browser Notification Prompt */}
        <div className="bg-red-50 border border-red-200 p-2.5 rounded-xl flex items-center justify-between gap-2 text-xs text-red-900">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-base text-red-600 shrink-0">
              {orderSoundMuted || !driverSoundEnabled ? 'volume_off' : 'volume_up'}
            </span>
            <span className="font-bold text-[11px] truncate">
              {orderSoundMuted || !driverSoundEnabled
                ? 'Bell muted.'
                : 'iPhone Bell ringing (Tri-tone)...'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {orderSoundMuted || !driverSoundEnabled ? (
              <button
                type="button"
                onClick={() => triggerIncomingOrderAlert(incomingOrderAlert, incomingAlertMeta || undefined)}
                className="text-[10px] font-bold text-orange underline cursor-pointer"
              >
                Play Awaaz
              </button>
            ) : (
              <button
                type="button"
                onClick={stopOrderRingSound}
                className="text-[10px] font-bold text-red-700 underline cursor-pointer"
              >
                Mute Awaaz
              </button>
            )}
          </div>
        </div>

        {/* Off-App SMS / WhatsApp / Push Alert Delivery Status */}
        <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold text-center">
          <div className="py-1.5 px-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
            App Alert ✓
          </div>
          <div
            className={`py-1.5 px-1 rounded-lg border ${
              incomingAlertMeta?.whatsappSent
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            {incomingAlertMeta?.whatsappSent
              ? 'WhatsApp ✓'
              : incomingAlertMeta?.whatsappNotConfigured
                ? 'WA Not Set'
                : 'WhatsApp Off-App'}
          </div>
          <div
            className={`py-1.5 px-1 rounded-lg border ${
              incomingAlertMeta?.smsSent
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            {incomingAlertMeta?.smsSent
              ? 'SMS Sent ✓'
              : incomingAlertMeta?.smsNotConfigured
                ? 'SMS Not Set'
                : 'SMS Off-App'}
          </div>
        </div>

        {browserNotifPermission === 'default' && (
          <button
            type="button"
            onClick={() => {
              void requestBrowserNotifications();
            }}
            className="w-full py-1.5 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm text-orange">notifications</span>
            <span>Allow Phone / Browser Alerts (when app is in background)</span>
          </button>
        )}

        {/* Route & Radius Details */}
        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 text-xs">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase block">Pickup Location:</span>
            <strong className="text-navy">{incomingOrderAlert.pickup}</strong>
          </div>
          <div className="pt-1 border-t border-slate-200">
            <span className="text-[10px] text-slate-400 font-bold uppercase block">Dropoff Location:</span>
            <strong className="text-navy">{incomingOrderAlert.dropoff}</strong>
          </div>
          {typeof incomingOrderAlert.driverDistanceKm === 'number' && (
            <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-[10px]">
              <span className="font-semibold text-slate-600">
                Pickup Distance: {incomingOrderAlert.driverDistanceKm} KM
              </span>
              <span className="font-bold px-2 py-0.5 rounded-full bg-orange/10 text-orange font-mono">
                Radius {incomingOrderAlert.matchedRadiusKm ?? 20} KM
              </span>
            </div>
          )}
        </div>

        {/* Payout Banner */}
        <div className="p-3 rounded-2xl bg-navy text-white flex items-center justify-between text-xs">
          <span>
            {incomingOrderAlert.paymentMethod === 'cash' ? 'Collect Cash from Customer:' : 'Your Net Payout:'}
          </span>
          <strong className="font-headline font-black text-lg text-emerald-400 font-mono">
            {incomingOrderAlert.paymentMethod === 'cash'
              ? formatAmount(incomingOrderAlert.totalAmount)
              : `+ ${formatAmount(incomingOrderAlert.driverNet)}`}
          </strong>
        </div>

        {/* Side-by-side Reject / Accept Buttons */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleReject}
            className="py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-headline text-xs font-bold shadow flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-sm">cancel</span>
            <span>{busyAction === 'reject' ? 'REJECTING...' : 'REJECT'}</span>
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleAccept}
            className="py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline text-xs font-bold shadow flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-sm">check_circle</span>
            <span>
              {busyAction === 'accept'
                ? 'ACCEPTING...'
                : `ACCEPT (${incomingOrderCountdownSec}s)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
