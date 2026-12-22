import { useEffect, useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { CountryItem, DEFAULT_COUNTRY } from '../../data/countriesData';
import {
  clearRecaptchaVerifier,
  confirmFirebasePhoneOtp,
  consumePendingGoogleRedirectResult,
  ensureAdminFirebaseEmailSession,
  sendFirebasePhoneOtp,
  signInWithGooglePopup,
} from '../../firebase';
import {
  ADMIN_ROLE_OPTIONS,
  AdminRole,
  AdminStaffAccount,
  formatAdminPhoneToE164,
  getDefaultAllowedSectionsForRole,
  saveActiveAdminStaffSession,
  setAdminPortalBearerToken,
  upsertAdminStaffInStore,
} from '../../utils/adminPanelStore';
import { saveAdminSession } from '../../utils/adminServicesStore';
import { CountrySelector } from '../CountrySelector';
import { ActionButton } from '../ui/ActionButton';
import { formatCurrentLoginClock } from './adminModalNav';

type AuthViewMode = 'login' | 'reset' | 'register';
type LoginMethodMode = 'email_password' | 'mobile_otp';

export function AdminAuthGate({
  isManagerPortal,
  onClose,
  onLoginSuccess,
}: {
  isManagerPortal: boolean;
  onClose: () => void;
  onLoginSuccess: (staff: AdminStaffAccount) => void;
}) {
  const [authMode, setAuthMode] = useState<AuthViewMode>('login');
  const [managerLoginMode, setManagerLoginMode] = useState<boolean>(isManagerPortal);
  const [loginMethod, setLoginMethod] = useState<LoginMethodMode>('email_password');
  const [liveLoginTime, setLiveLoginTime] = useState<string>(() => formatCurrentLoginClock());
  const [authBusy, setAuthBusy] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginPinCode, setLoginPinCode] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showLoginPin, setShowLoginPin] = useState(false);

  const [loginMobile, setLoginMobile] = useState('');
  const [loginOtpCode, setLoginOtpCode] = useState('');
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [loginSentPhone, setLoginSentPhone] = useState('');
  const [loginOtpBusy, setLoginOtpBusy] = useState(false);
  const loginOtpConfirmRef = useRef<ConfirmationResult | null>(null);

  const [resetEmail, setResetEmail] = useState('');
  const [resetOtpCode, setResetOtpCode] = useState('');
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetSentPhone, setResetSentPhone] = useState('');
  const [resetOtpBusy, setResetOtpBusy] = useState(false);
  const resetOtpConfirmRef = useRef<ConfirmationResult | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetNewPinCode, setResetNewPinCode] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);

  const [regName, setRegName] = useState('Faisal');
  const [regEmail, setRegEmail] = useState('');
  const [regIdNumber, setRegIdNumber] = useState('');
  const [regCountry, setRegCountry] = useState<CountryItem>(DEFAULT_COUNTRY);
  const [regMobile, setRegMobile] = useState('');
  const [regRole, setRegRole] = useState<AdminRole>('manager');
  const [regDesignation, setRegDesignation] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regPinCode, setRegPinCode] = useState('');
  const [regPasscode, setRegPasscode] = useState('');
  const [regAuthorizerEmail, setRegAuthorizerEmail] = useState('');
  const [regAuthorizerPin, setRegAuthorizerPin] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegPin, setShowRegPin] = useState(false);
  const [regBusy, setRegBusy] = useState(false);
  const [regStatusInfo, setRegStatusInfo] = useState<{ passcodeRequired: boolean; claimed: boolean } | null>(null);

  const [statusMsg, setStatusMsg] = useState<{ text: string; type: 'info' | 'error' | 'success' } | null>(null);
  const [googleAdminBusy, setGoogleAdminBusy] = useState(false);
  const [formResetNonce, setFormResetNonce] = useState(1);
  const userRef = useRef<HTMLInputElement | null>(null);
  const starTapCountRef = useRef(0);
  const starTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetAllOtpSessions = () => {
    clearRecaptchaVerifier();
    loginOtpConfirmRef.current = null;
    resetOtpConfirmRef.current = null;
    setLoginOtpSent(false);
    setLoginSentPhone('');
    setLoginOtpCode('');
    setResetOtpSent(false);
    setResetSentPhone('');
    setResetOtpCode('');
  };

  useEffect(() => {
    setLiveLoginTime(formatCurrentLoginClock());
    setManagerLoginMode(isManagerPortal);
    if (isManagerPortal) {
      setAuthMode('login');
      setLoginMethod('email_password');
    }
    fetch('/api/admin-portal/register-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.ok) {
          setRegStatusInfo({
            passcodeRequired: Boolean(data.passcodeRequired),
            claimed: Boolean(data.claimed),
          });
        }
      })
      .catch(() => null);
    const timer = setTimeout(() => userRef.current?.focus(), 100);
    return () => {
      clearTimeout(timer);
      clearRecaptchaVerifier();
      loginOtpConfirmRef.current = null;
      resetOtpConfirmRef.current = null;
      if (starTapTimerRef.current) {
        clearTimeout(starTapTimerRef.current);
        starTapTimerRef.current = null;
      }
      starTapCountRef.current = 0;
    };
  }, [isManagerPortal]);

  const switchAuthMode = (mode: AuthViewMode) => {
    if (isManagerPortal && mode === 'register') {
      setAuthMode('login');
      return;
    }
    starTapCountRef.current = 0;
    if (starTapTimerRef.current) {
      clearTimeout(starTapTimerRef.current);
      starTapTimerRef.current = null;
    }
    setAuthMode(mode);
    setStatusMsg(null);
    resetAllOtpSessions();
    setLoginEmail('');
    setLoginPassword('');
    setLoginPinCode('');
    setLoginMobile('');
    setLoginOtpCode('');
    setShowLoginPassword(false);
    setShowLoginPin(false);
    setResetEmail('');
    setResetNewPassword('');
    setResetNewPinCode('');
    setShowResetPassword(false);
    setRegName('Faisal');
    setRegEmail('');
    setRegIdNumber('');
    setRegCountry(DEFAULT_COUNTRY);
    setRegMobile('');
    setRegRole('manager');
    setRegDesignation('');
    setRegPassword('');
    setRegConfirmPassword('');
    setRegPinCode('');
    setRegPasscode('');
    setRegAuthorizerEmail('');
    setRegAuthorizerPin('');
    setShowRegPassword(false);
    setShowRegPin(false);
    setFormResetNonce((n) => n + 1);
    if (mode === 'register') {
      fetch('/api/admin-portal/register-status')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.ok) {
            setRegStatusInfo({
              passcodeRequired: Boolean(data.passcodeRequired),
              claimed: Boolean(data.claimed),
            });
          }
        })
        .catch(() => null);
    }
  };

  const completeAdminLogin = (staff: AdminStaffAccount, adminToken?: string) => {
    if (adminToken) {
      setAdminPortalBearerToken(adminToken);
    }
    upsertAdminStaffInStore(staff);
    saveAdminSession(staff.name);
    saveActiveAdminStaffSession(staff);
    onLoginSuccess(staff);
  };

  const completeGoogleAdminTokenLogin = async (idToken: string) => {
    const resp = await fetch('/api/admin-portal/login-google', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firebaseIdToken: idToken }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok || !data.staff) {
      setStatusMsg({
        text: data.error || 'This Google account is not authorized as an Admin.',
        type: 'error',
      });
      return;
    }
    completeAdminLogin(data.staff as AdminStaffAccount, data.adminToken);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const redir = await consumePendingGoogleRedirectResult();
      if (!active || !redir.pending || redir.context?.target !== 'admin') return;
      if (!redir.ok || !redir.idToken) {
        if (redir.error) {
          setStatusMsg({ text: redir.error, type: 'error' });
        }
        return;
      }
      setGoogleAdminBusy(true);
      try {
        await completeGoogleAdminTokenLogin(redir.idToken);
      } catch {
        if (active) {
          setStatusMsg({
            text: 'Server error during Google Admin sign-in. Please try again.',
            type: 'error',
          });
        }
      } finally {
        if (active) setGoogleAdminBusy(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAdminGoogleLogin = async () => {
    if (googleAdminBusy || authBusy) return;
    setGoogleAdminBusy(true);
    setStatusMsg(null);
    try {
      const fbRes = await signInWithGooglePopup({ target: 'admin' });
      if (fbRes.redirected) return;
      if (!fbRes.ok || !fbRes.idToken) {
        setStatusMsg({
          text: fbRes.error || 'Google sign-in was cancelled or failed.',
          type: 'error',
        });
        return;
      }
      await completeGoogleAdminTokenLogin(fbRes.idToken);
    } catch {
      setStatusMsg({
        text: 'Server error during Google Admin sign-in. Please try again.',
        type: 'error',
      });
    } finally {
      setGoogleAdminBusy(false);
    }
  };

  const handleLoginEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanPass = loginPassword.trim();
    const cleanPin = loginPinCode.trim();
    if (managerLoginMode) {
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setStatusMsg({
          text: 'Please enter a valid Manager Email address.',
          type: 'error',
        });
        return;
      }
    } else if (!cleanEmail || cleanEmail.length < 2) {
      setStatusMsg({
        text: 'Please enter a valid Email or ID.',
        type: 'error',
      });
      return;
    }
    if (!cleanPass) {
      setStatusMsg({ text: 'Please enter Password.', type: 'error' });
      return;
    }
    if (!managerLoginMode && !/^\d{4,8}$/.test(cleanPin)) {
      setStatusMsg({ text: 'Please enter your PIN Code (4-8 digits).', type: 'error' });
      return;
    }

    setAuthBusy(true);
    setStatusMsg(null);
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? window.setTimeout(() => controller.abort(), 8000) : undefined;
    try {
      const resp = await fetch('/api/admin-portal/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
        body: JSON.stringify(
          managerLoginMode
            ? { email: cleanEmail, password: cleanPass, portalMode: 'manager' }
            : { email: cleanEmail, password: cleanPass, pinCode: cleanPin }
        ),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || !data.staff) {
        setStatusMsg({
          text:
            data.error ||
            (managerLoginMode
              ? 'Login failed. Please verify your Manager Email and Password.'
              : 'Login failed. Please verify your Email, Password, and PIN Code.'),
          type: 'error',
        });
        return;
      }
      if (cleanEmail.includes('@')) {
        void ensureAdminFirebaseEmailSession(cleanEmail, cleanPass);
      }
      completeAdminLogin(data.staff as AdminStaffAccount, data.adminToken);
    } catch (err) {
      setStatusMsg({
        text:
          err instanceof Error && err.name === 'AbortError'
            ? 'Login request timed out. Please try again.'
            : 'Server connection error during login. Please try again.',
        type: 'error',
      });
    } finally {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      setAuthBusy(false);
    }
  };

  const normalizeAdminInputMobile = (raw: string) =>
    raw
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .trim();

  const handleLoginSendOtp = async () => {
    if (loginOtpBusy) return;
    const cleanMobile = normalizeAdminInputMobile(loginMobile);
    if (cleanMobile.replace(/\D/g, '').length < 7) {
      setStatusMsg({ text: 'Please enter a valid Mobile Number.', type: 'error' });
      return;
    }

    setLoginOtpBusy(true);
    setStatusMsg(null);
    try {
      const lookupRes = await fetch('/api/admin-portal/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: cleanMobile }),
      });
      const lookupData = await lookupRes.json().catch(() => ({}));
      if (!lookupRes.ok || !lookupData.ok) {
        setStatusMsg({
          text: lookupData.error || 'No Admin account found with this Mobile Number.',
          type: 'error',
        });
        return;
      }

      const e164Phone = lookupData.e164Phone || formatAdminPhoneToE164(cleanMobile);
      const smsRes = await sendFirebasePhoneOtp({
        phoneE164: e164Phone,
        containerId: 'admin-portal-login-recaptcha',
      });
      setLoginSentPhone(e164Phone);
      setLoginOtpSent(true);
      setLoginOtpCode('');
      if (smsRes.ok && smsRes.confirmationResult) {
        loginOtpConfirmRef.current = smsRes.confirmationResult;
        setStatusMsg({
          text: `6-digit SMS OTP sent to ${e164Phone}. Enter the OTP code to sign in.`,
          type: 'success',
        });
      } else {
        loginOtpConfirmRef.current = null;
        setStatusMsg({
          text: `${smsRes.error || 'SMS gateway unavailable in preview.'} You can still test with demo OTP 123456.`,
          type: 'info',
        });
      }
    } catch {
      setStatusMsg({ text: 'Error sending OTP. Please try again.', type: 'error' });
    } finally {
      setLoginOtpBusy(false);
    }
  };

  const handleLoginOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginOtpBusy) return;
    const cleanMobile = normalizeAdminInputMobile(loginMobile);
    const cleanOtp = normalizeAdminInputMobile(loginOtpCode);
    if (cleanMobile.replace(/\D/g, '').length < 7) {
      setStatusMsg({ text: 'Please enter your Mobile Number.', type: 'error' });
      return;
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      setStatusMsg({ text: 'Please enter the 6-digit OTP code.', type: 'error' });
      return;
    }

    setLoginOtpBusy(true);
    setStatusMsg(null);
    try {
      let firebaseIdToken: string | undefined;
      if (cleanOtp !== '123456') {
        if (!loginOtpConfirmRef.current) {
          setStatusMsg({
            text: 'Please tap "Send OTP" first, or enter demo OTP 123456 for testing.',
            type: 'error',
          });
          return;
        }
        const fbConfirm = await confirmFirebasePhoneOtp(loginOtpConfirmRef.current, cleanOtp);
        if (!fbConfirm.ok || !fbConfirm.idToken) {
          setStatusMsg({ text: fbConfirm.error || 'Incorrect 6-digit SMS OTP.', type: 'error' });
          return;
        }
        firebaseIdToken = fbConfirm.idToken;
      }

      const resp = await fetch('/api/admin-portal/login-otp', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: cleanMobile,
          otpCode: cleanOtp,
          firebaseIdToken,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || !data.staff) {
        setStatusMsg({
          text: data.error || 'OTP login failed. Please try again.',
          type: 'error',
        });
        return;
      }
      completeAdminLogin(data.staff as AdminStaffAccount, data.adminToken);
    } catch {
      setStatusMsg({ text: 'Server error verifying OTP. Please try again.', type: 'error' });
    } finally {
      setLoginOtpBusy(false);
    }
  };

  const handleResetSendOtp = async () => {
    if (resetOtpBusy) return;
    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setStatusMsg({ text: 'Please enter a valid Email address.', type: 'error' });
      return;
    }

    setResetOtpBusy(true);
    setStatusMsg(null);
    try {
      const lookupRes = await fetch('/api/admin-portal/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const lookupData = await lookupRes.json().catch(() => ({}));
      if (!lookupRes.ok || !lookupData.ok) {
        setStatusMsg({
          text: lookupData.error || 'No Admin account found with this Email.',
          type: 'error',
        });
        return;
      }

      const e164Phone = lookupData.e164Phone || '';
      const smsRes = await sendFirebasePhoneOtp({
        phoneE164: e164Phone,
        containerId: 'admin-portal-reset-recaptcha',
      });
      setResetSentPhone(lookupData.maskedPhone || e164Phone);
      setResetOtpSent(true);
      setResetOtpCode('');
      if (smsRes.ok && smsRes.confirmationResult) {
        resetOtpConfirmRef.current = smsRes.confirmationResult;
        setStatusMsg({
          text: `6-digit SMS OTP sent to ${e164Phone}. Enter OTP and New Password.`,
          type: 'success',
        });
      } else {
        resetOtpConfirmRef.current = null;
        setStatusMsg({
          text: `${smsRes.error || 'SMS gateway unavailable in preview.'} You can test with demo OTP 123456.`,
          type: 'info',
        });
      }
    } catch {
      setStatusMsg({ text: 'Error sending OTP. Please try again.', type: 'error' });
    } finally {
      setResetOtpBusy(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetOtpBusy) return;
    const cleanEmail = resetEmail.trim().toLowerCase();
    const cleanOtp = resetOtpCode.trim();
    const cleanNewPass = resetNewPassword.trim();
    const cleanNewPin = resetNewPinCode.replace(/\D/g, '').slice(0, 8);

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setStatusMsg({ text: 'Please enter a valid Email address.', type: 'error' });
      return;
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      setStatusMsg({ text: 'Please enter the 6-digit OTP code.', type: 'error' });
      return;
    }
    if (!cleanNewPin && !cleanNewPass) {
      setStatusMsg({ text: 'Please enter a New PIN Code (4–8 digits) or a New Password.', type: 'error' });
      return;
    }
    if (cleanNewPass !== '' && cleanNewPass.length < 6) {
      setStatusMsg({ text: 'New Password must be at least 6 characters.', type: 'error' });
      return;
    }
    if (cleanNewPin !== '' && !/^\d{4,8}$/.test(cleanNewPin)) {
      setStatusMsg({ text: 'New PIN Code must be 4 to 8 digits.', type: 'error' });
      return;
    }

    setResetOtpBusy(true);
    setStatusMsg(null);
    try {
      let firebaseIdToken: string | undefined;
      if (cleanOtp !== '123456') {
        if (!resetOtpConfirmRef.current) {
          setStatusMsg({
            text: 'Please tap "Send OTP" first, or enter demo OTP 123456 for testing.',
            type: 'error',
          });
          return;
        }
        const fbConfirm = await confirmFirebasePhoneOtp(resetOtpConfirmRef.current, cleanOtp);
        if (!fbConfirm.ok || !fbConfirm.idToken) {
          setStatusMsg({ text: fbConfirm.error || 'Incorrect 6-digit SMS OTP.', type: 'error' });
          return;
        }
        firebaseIdToken = fbConfirm.idToken;
      }

      const resp = await fetch('/api/admin-portal/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          otpCode: cleanOtp,
          ...(cleanNewPass !== '' ? { newPassword: cleanNewPass } : {}),
          ...(cleanNewPin !== '' ? { newPinCode: cleanNewPin } : {}),
          firebaseIdToken,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || !data.staff) {
        setStatusMsg({
          text: data.error || 'Could not reset password.',
          type: 'error',
        });
        return;
      }

      upsertAdminStaffInStore(data.staff as AdminStaffAccount);
      setLoginEmail('');
      setLoginPassword('');
      setLoginPinCode('');
      setLoginMobile('');
      setLoginOtpCode('');
      setLoginMethod('email_password');
      setAuthMode('login');
      setResetEmail('');
      resetAllOtpSessions();
      setResetNewPassword('');
      setResetNewPinCode('');
      setShowResetPassword(false);
      setFormResetNonce((n) => n + 1);
      setStatusMsg({
        text: data.message || 'Password updated successfully! You can now login with your new password.',
        type: 'success',
      });
    } catch {
      setStatusMsg({ text: 'Server error resetting password. Please try again.', type: 'error' });
    } finally {
      setResetOtpBusy(false);
    }
  };

  const handleStarRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regBusy) return;

    const cleanName = regName.trim();
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanId = regIdNumber.trim();
    const digitsOnlyMobile = regMobile.replace(/\D/g, '').replace(/^0+/, '');
    const fullMobile = regMobile.trim().startsWith('+')
      ? regMobile.trim()
      : `${regCountry.dialCode}${digitsOnlyMobile}`;
    const cleanPass = regPassword.trim();
    const cleanConfirm = regConfirmPassword.trim();
    const cleanPin = regPinCode.replace(/\D/g, '').slice(0, 8);

    if (!cleanName) {
      setStatusMsg({ text: 'Please enter Full Name.', type: 'error' });
      return;
    }
    if (!cleanId) {
      setStatusMsg({ text: 'Please enter ID / CNIC Number.', type: 'error' });
      return;
    }
    if (digitsOnlyMobile.length < 7) {
      setStatusMsg({ text: 'Please enter a valid Mobile Number.', type: 'error' });
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setStatusMsg({ text: 'Please enter a valid Email address.', type: 'error' });
      return;
    }
    if (cleanPass.length < 6) {
      setStatusMsg({ text: 'Password must be at least 6 characters.', type: 'error' });
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setStatusMsg({ text: 'Passwords do not match.', type: 'error' });
      return;
    }
    if (cleanPin.length < 4 || cleanPin.length > 8) {
      setStatusMsg({ text: 'Please enter a 4 to 8 digit PIN Code.', type: 'error' });
      return;
    }
    if (regStatusInfo?.passcodeRequired && !regPasscode.trim()) {
      setStatusMsg({ text: 'Registration Passcode is required.', type: 'error' });
      return;
    }

    setRegBusy(true);
    setStatusMsg(null);
    try {
      const resp = await fetch('/api/admin-portal/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          starRegister: true,
          name: cleanName,
          idNumber: cleanId,
          mobileNumber: fullMobile,
          email: cleanEmail,
          password: cleanPass,
          pinCode: cleanPin,
          role: regRole,
          designation: regDesignation.trim(),
          allowedSections: getDefaultAllowedSectionsForRole(regRole),
          registrationPasscode: regPasscode.trim() || undefined,
          authorizerEmail: regAuthorizerEmail.trim().toLowerCase() || undefined,
          authorizerPin: regAuthorizerPin.replace(/\D/g, '').slice(0, 8) || undefined,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || !data.staff) {
        setStatusMsg({
          text: data.error || 'Admin registration failed. Please verify your details.',
          type: 'error',
        });
        return;
      }

      const createdStaff = data.staff as AdminStaffAccount;
      upsertAdminStaffInStore(createdStaff);
      setRegStatusInfo((prev) => ({
        passcodeRequired: prev?.passcodeRequired ?? false,
        claimed: true,
      }));

      if (createdStaff.active && data.adminToken && !data.pendingApproval) {
        completeAdminLogin(createdStaff, data.adminToken);
        return;
      }

      switchAuthMode('login');
      setLoginEmail(createdStaff.email || cleanEmail);
      setStatusMsg({
        text:
          data.message ||
          'Admin Registration Submitted! A Super Admin must approve your account before login.',
        type: 'success',
      });
    } catch {
      setStatusMsg({ text: 'Server error during registration. Please try again.', type: 'error' });
    } finally {
      setRegBusy(false);
    }
  };

  return (
    <div
      id="adminLoginModal"
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="adminModalTitle"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg my-auto max-h-[94vh] overflow-y-auto p-5 sm:p-6 shadow-2xl relative text-slate-900">
        <div className="flex items-start justify-between pb-3 border-b border-slate-200 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-sm shrink-0 ${
                managerLoginMode ? 'bg-indigo-600' : 'bg-orange-500'
              }`}
            >
              <span className="material-symbols-outlined text-[22px]">
                {managerLoginMode ? 'manage_accounts' : 'admin_panel_settings'}
              </span>
            </div>
            <div>
              <h3 id="adminModalTitle" className="text-base font-bold text-slate-950 tracking-tight">
                {managerLoginMode ? 'Company Manager Login' : 'Admin Account Security Portal'}
              </h3>
              <p className="text-[11px] font-medium text-slate-600">
                {managerLoginMode
                  ? 'Sign in with your Manager Email & Password'
                  : 'Super Admin · Bike · Pickup · Recovery · SPA · Eats · Mart Admin'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!managerLoginMode && (
              <button
                type="button"
                onClick={() => {
                  starTapCountRef.current += 1;
                  if (starTapTimerRef.current) {
                    clearTimeout(starTapTimerRef.current);
                  }
                  if (starTapCountRef.current >= 5) {
                    starTapCountRef.current = 0;
                    starTapTimerRef.current = null;
                    switchAuthMode(authMode === 'register' ? 'login' : 'register');
                    return;
                  }
                  starTapTimerRef.current = setTimeout(() => {
                    starTapCountRef.current = 0;
                    starTapTimerRef.current = null;
                  }, 4500);
                }}
                aria-label="Admin Portal Action"
                className="relative w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center shrink-0 cursor-pointer select-none transition-colors"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="w-5 h-5 opacity-0 pointer-events-none"
                  aria-hidden="true"
                >
                  <path d="M12 2.25l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.14l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.25z" />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-base font-black text-slate-600 hover:text-slate-900 pointer-events-none">
                  #
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 hover:text-slate-950 cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        <div className="mt-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-800 font-bold">
            <span className="material-symbols-outlined text-[16px] text-emerald-600">schedule</span>
            <span>Login Time</span>
          </span>
          <span className="font-mono font-bold text-emerald-700">{liveLoginTime}</span>
        </div>

        {!isManagerPortal && (
          <div className="mt-3 grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setManagerLoginMode(false);
                switchAuthMode('login');
              }}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                !managerLoginMode && authMode === 'login'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              Admin Login
            </button>
            <button
              type="button"
              onClick={() => {
                setManagerLoginMode(false);
                switchAuthMode('reset');
              }}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                !managerLoginMode && authMode === 'reset'
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              Forgot PIN
            </button>
          </div>
        )}

        {statusMsg && (
          <div
            className={`mt-3 text-xs py-2.5 px-3 rounded-xl font-semibold border ${
              statusMsg.type === 'error'
                ? 'bg-red-50 border-red-300 text-red-700'
                : statusMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-blue-50 border-blue-300 text-blue-800'
            }`}
          >
            <div>{statusMsg.text}</div>
            {statusMsg.type === 'error' &&
              !managerLoginMode &&
              authMode === 'login' &&
              statusMsg.text.toLowerCase().includes('register first') && (
                <button
                  type="button"
                  onClick={() => switchAuthMode('register')}
                  className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  Register Admin Account →
                </button>
              )}
          </div>
        )}

        {managerLoginMode ? (
          <form
            key={`manager-login-${formResetNonce}`}
            autoComplete="off"
            className="mt-4 space-y-3"
            onSubmit={handleLoginEmailPasswordSubmit}
          >
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 text-[11px] font-semibold text-indigo-950">
              Enter your Manager <strong>Email</strong> &amp; <strong>Password</strong> to open your workspace.
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-900" htmlFor="adminLoginEmail">
                Manager Email *
              </label>
              <input
                ref={userRef}
                id="adminLoginEmail"
                name={`manager_login_email_${formResetNonce}`}
                type="email"
                autoComplete="off"
                aria-autocomplete="none"
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="manager@company.com"
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-900" htmlFor="adminLoginPassword">
                Password *
              </label>
              <div className="relative">
                <input
                  id="adminLoginPassword"
                  name={`manager_login_password_${formResetNonce}`}
                  type="text"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter Manager Password"
                  className={`w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 pr-12 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 ${!showLoginPassword ? 'sc-secret-mask' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  {showLoginPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <ActionButton
              type="submit"
              variant="save"
              size="md"
              fullWidth
              disabled={authBusy}
              loadingLabel="Signing In..."
            >
              {authBusy ? 'Signing In...' : 'Sign In as Manager'}
            </ActionButton>
          </form>
        ) : (
          <>
            {authMode === 'login' && (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-1.5 bg-[#F5F7FA] p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('email_password');
                      setLoginMobile('');
                      setLoginOtpCode('');
                      setLoginOtpSent(false);
                      setLoginSentPhone('');
                      setStatusMsg(null);
                      setFormResetNonce((n) => n + 1);
                    }}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      loginMethod === 'email_password'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    Email + Password + PIN
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('mobile_otp');
                      setLoginEmail('');
                      setLoginPassword('');
                      setLoginPinCode('');
                      setLoginMobile('');
                      setLoginOtpCode('');
                      setLoginOtpSent(false);
                      setLoginSentPhone('');
                      setStatusMsg(null);
                      setFormResetNonce((n) => n + 1);
                    }}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      loginMethod === 'mobile_otp'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    Mobile Number + OTP
                  </button>
                </div>

                {loginMethod === 'email_password' ? (
                  <form
                    key={`email-login-${formResetNonce}`}
                    autoComplete="off"
                    className="space-y-3"
                    onSubmit={handleLoginEmailPasswordSubmit}
                  >
                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-slate-900" htmlFor="adminLoginEmail">
                        Email / ID *
                      </label>
                      <input
                        ref={userRef}
                        id="adminLoginEmail"
                        name={`admin_login_email_${formResetNonce}`}
                        type="email"
                        autoComplete="off"
                        aria-autocomplete="none"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Enter Admin Email or ID"
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-slate-900" htmlFor="adminLoginPassword">
                        Password *
                      </label>
                      <div className="relative">
                        <input
                          id="adminLoginPassword"
                          name={`admin_login_secret_${formResetNonce}`}
                          type="text"
                          autoComplete="off"
                          aria-autocomplete="none"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-bwignore="true"
                          data-form-type="other"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter Password"
                          className={`w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 pr-12 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 ${!showLoginPassword ? 'sc-secret-mask' : ''}`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                        >
                          {showLoginPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-slate-900" htmlFor="adminLoginPinCode">
                        PIN Code *
                      </label>
                      <div className="relative">
                        <input
                          id="adminLoginPinCode"
                          name={`admin_login_pin_${formResetNonce}`}
                          type="text"
                          inputMode="numeric"
                          maxLength={8}
                          autoComplete="off"
                          aria-autocomplete="none"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-bwignore="true"
                          data-form-type="other"
                          value={loginPinCode}
                          onChange={(e) => setLoginPinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                          placeholder="Enter 8-Digit PIN Code"
                          className={`w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 pr-12 text-xs text-slate-900 placeholder-slate-400 font-mono tracking-wider focus:outline-none focus:border-blue-500 ${!showLoginPin ? 'sc-secret-mask' : ''}`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPin((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                        >
                          {showLoginPin ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>

                    <ActionButton
                      type="submit"
                      variant="save"
                      size="md"
                      fullWidth
                      disabled={authBusy}
                      loadingLabel="Signing In..."
                    >
                      {authBusy ? 'Signing In...' : 'Sign In to Admin Panel'}
                    </ActionButton>
                  </form>
                ) : (
                  <form
                    key={`otp-login-${formResetNonce}`}
                    autoComplete="off"
                    className="space-y-3"
                    onSubmit={handleLoginOtpSubmit}
                  >
                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-slate-900" htmlFor="adminLoginMobileOtp">
                        Mobile Number *
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id="adminLoginMobileOtp"
                          name={`admin_login_mobile_${formResetNonce}`}
                          type="tel"
                          autoComplete="off"
                          aria-autocomplete="none"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-bwignore="true"
                          data-form-type="other"
                          value={loginMobile}
                          onChange={(e) => {
                            setLoginMobile(e.target.value);
                            if (loginOtpSent) {
                              setLoginOtpSent(false);
                              setLoginOtpCode('');
                            }
                          }}
                          placeholder="Enter Mobile Number"
                          className="flex-1 min-w-0 bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                        />
                        <ActionButton
                          variant="edit"
                          size="sm"
                          disabled={loginOtpBusy}
                          onClick={() => void handleLoginSendOtp()}
                          loadingLabel="Sending..."
                          className="shrink-0"
                        >
                          {loginOtpBusy && !loginOtpSent ? 'Sending...' : loginOtpSent ? 'Resend OTP' : 'Send OTP'}
                        </ActionButton>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-slate-900" htmlFor="adminLoginOtpInput">
                          OTP Code (6 Digits) *
                        </label>
                        {loginOtpSent && loginSentPhone && (
                          <span className="text-[10px] font-bold text-emerald-700">
                            Target: {loginSentPhone}
                          </span>
                        )}
                      </div>
                      <input
                        id="adminLoginOtpInput"
                        name={`admin_login_otp_${formResetNonce}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        autoComplete="off"
                        aria-autocomplete="none"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        value={loginOtpCode}
                        onChange={(e) => setLoginOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-Digit OTP"
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 font-mono tracking-[0.35em] text-center focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div id="admin-portal-login-recaptcha" className="flex justify-center" />

                    <ActionButton
                      type="submit"
                      variant="save"
                      size="md"
                      fullWidth
                      disabled={loginOtpBusy}
                      loadingLabel="Verifying OTP..."
                    >
                      {loginOtpBusy ? 'Verifying OTP...' : 'Verify OTP & Sign In'}
                    </ActionButton>
                  </form>
                )}

                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <button
                    type="button"
                    disabled={googleAdminBusy || authBusy}
                    onClick={() => void handleAdminGoogleLogin()}
                    className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-900 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60 shadow-xs"
                  >
                    <span className="material-symbols-outlined text-[16px] text-blue-600">cloud_sync</span>
                    <span>
                      {googleAdminBusy ? 'Connecting Google Admin...' : 'Sign in with Google (Cloud Sync)'}
                    </span>
                  </button>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ActionButton
                      variant="reject"
                      size="sm"
                      fullWidth
                      onClick={() => switchAuthMode('reset')}
                      flashSuccess={false}
                    >
                      Forgot PIN / Reset PIN
                    </ActionButton>
                    <ActionButton
                      variant="edit"
                      size="sm"
                      fullWidth
                      onClick={() => switchAuthMode('register')}
                      flashSuccess={false}
                    >
                      Register Admin →
                    </ActionButton>
                  </div>
                </div>
              </div>
            )}

            {authMode === 'reset' && (
              <form
                key={`reset-form-${formResetNonce}`}
                autoComplete="off"
                className="mt-4 space-y-3"
                onSubmit={handleResetSubmit}
              >
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-900" htmlFor="resetAdminEmail">
                    Email *
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="resetAdminEmail"
                      name={`admin_reset_email_${formResetNonce}`}
                      type="email"
                      autoComplete="off"
                      aria-autocomplete="none"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="other"
                      value={resetEmail}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        if (resetOtpSent) {
                          setResetOtpSent(false);
                          setResetOtpCode('');
                        }
                      }}
                      placeholder="Enter Registered Admin Email"
                      className="flex-1 min-w-0 bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                    />
                    <ActionButton
                      variant="edit"
                      size="sm"
                      disabled={resetOtpBusy}
                      onClick={() => void handleResetSendOtp()}
                      loadingLabel="Sending..."
                      className="shrink-0"
                    >
                      {resetOtpBusy && !resetOtpSent ? 'Sending...' : resetOtpSent ? 'Resend OTP' : 'Send OTP'}
                    </ActionButton>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-900" htmlFor="resetAdminOtp">
                      OTP Code (6 Digits) *
                    </label>
                    {resetOtpSent && resetSentPhone && (
                      <span className="text-[10px] font-bold text-emerald-700">
                        Sent to {resetSentPhone}
                      </span>
                    )}
                  </div>
                  <input
                    id="resetAdminOtp"
                    name={`admin_reset_otp_${formResetNonce}`}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="off"
                    aria-autocomplete="none"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                    value={resetOtpCode}
                    onChange={(e) => setResetOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-Digit OTP"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 font-mono tracking-[0.35em] text-center focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-900" htmlFor="resetAdminPinCode">
                    New PIN Code (4–8 Digits) *
                  </label>
                  <input
                    id="resetAdminPinCode"
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    autoComplete="off"
                    value={resetNewPinCode}
                    onChange={(e) => setResetNewPinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="Enter New 4-8 Digit PIN"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 font-mono placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-900" htmlFor="resetAdminPassword">
                    New Password (Optional, min 6 chars)
                  </label>
                  <div className="relative">
                    <input
                      id="resetAdminPassword"
                      name="admin_reset_secret"
                      type="text"
                      autoComplete="off"
                      aria-autocomplete="none"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="other"
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Leave blank to keep existing Password"
                      className={`w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 pr-12 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 ${!showResetPassword ? 'sc-secret-mask' : ''}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      {showResetPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                <div id="admin-portal-reset-recaptcha" className="flex justify-center" />

                <ActionButton
                  type="submit"
                  variant="reject"
                  size="md"
                  fullWidth
                  disabled={resetOtpBusy}
                  loadingLabel="Updating PIN..."
                >
                  {resetOtpBusy && resetOtpSent ? 'Updating...' : 'Reset PIN / Password'}
                </ActionButton>

                <div className="flex items-center justify-center pt-1 text-xs">
                  <ActionButton
                    variant="back"
                    size="sm"
                    onClick={() => switchAuthMode('login')}
                    flashSuccess={false}
                  >
                    Back to Admin Login
                  </ActionButton>
                </div>
              </form>
            )}

            {authMode === 'register' && (
              <form
                key={`register-form-${formResetNonce}`}
                autoComplete="off"
                className="mt-4 space-y-3"
                onSubmit={handleStarRegisterSubmit}
              >
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                      <path d="M12 2.25l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.14l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.25z" />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-950">Admin Registration</div>
                    <div className="text-[11px] font-medium text-amber-800">
                      Create a new Admin account with PIN and Role access
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-900" htmlFor="regAdminName">
                      Full Name *
                    </label>
                    <input
                      id="regAdminName"
                      type="text"
                      autoComplete="off"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Enter Full Name"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-900" htmlFor="regAdminIdNumber">
                      ID / CNIC Number *
                    </label>
                    <input
                      id="regAdminIdNumber"
                      type="text"
                      autoComplete="off"
                      value={regIdNumber}
                      onChange={(e) => setRegIdNumber(e.target.value)}
                      placeholder="ID / CNIC"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-900" htmlFor="regAdminEmail">
                    Email Address *
                  </label>
                  <input
                    id="regAdminEmail"
                    type="email"
                    autoComplete="off"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="admin@smartchoice.ae"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-900" htmlFor="regAdminMobile">
                    Mobile Number *
                  </label>
                  <div className="flex gap-1.5 items-center">
                    <CountrySelector
                      selectedCountry={regCountry}
                      onSelect={setRegCountry}
                      compact
                      showDialCode
                      compactTone="light"
                      theme="light"
                    />
                    <input
                      id="regAdminMobile"
                      type="tel"
                      autoComplete="off"
                      value={regMobile}
                      onChange={(e) => setRegMobile(e.target.value)}
                      placeholder="3001234567"
                      className="flex-1 min-w-0 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-900" htmlFor="regAdminRole">
                      Admin Role *
                    </label>
                    <select
                      id="regAdminRole"
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as AdminRole)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-amber-500"
                    >
                      {ADMIN_ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-900" htmlFor="regAdminDesignation">
                      Designation (Optional)
                    </label>
                    <input
                      id="regAdminDesignation"
                      type="text"
                      autoComplete="off"
                      value={regDesignation}
                      onChange={(e) => setRegDesignation(e.target.value)}
                      placeholder="e.g. Regional Operations"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-900" htmlFor="regAdminPassword">
                      Password *
                    </label>
                    <div className="relative">
                      <input
                        id="regAdminPassword"
                        type="text"
                        autoComplete="off"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min 6 chars"
                        className={`w-full bg-white border border-slate-300 rounded-xl px-3 py-2 pr-12 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500 ${!showRegPassword ? 'sc-secret-mask' : ''}`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                      >
                        {showRegPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-900" htmlFor="regAdminConfirmPassword">
                      Confirm Password *
                    </label>
                    <input
                      id="regAdminConfirmPassword"
                      type="text"
                      autoComplete="off"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Repeat Password"
                      className={`w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500 ${!showRegPassword ? 'sc-secret-mask' : ''}`}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-900" htmlFor="regAdminPinCode">
                    Security PIN Code (4–8 Digits) *
                  </label>
                  <div className="relative">
                    <input
                      id="regAdminPinCode"
                      type="text"
                      inputMode="numeric"
                      maxLength={8}
                      autoComplete="off"
                      value={regPinCode}
                      onChange={(e) => setRegPinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      placeholder="Enter 4-8 Digit PIN"
                      className={`w-full bg-white border border-slate-300 rounded-xl px-3 py-2 pr-12 text-xs text-slate-900 font-mono tracking-wider placeholder-slate-400 focus:outline-none focus:border-amber-500 ${!showRegPin ? 'sc-secret-mask' : ''}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPin((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      {showRegPin ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                {regRole === 'super_admin' &&
                regEmail.trim().toLowerCase() === 'smartchoiceservice1@gmail.com' &&
                regPinCode.replace(/\D/g, '') === '12345678' ? (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-bold text-emerald-800">
                    Default Super Admin (smartchoiceservice1@gmail.com · PIN 12345678) — Direct activation enabled.
                  </div>
                ) : regStatusInfo?.passcodeRequired ? (
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-900" htmlFor="regAdminPasscode">
                      Registration Passcode *
                    </label>
                    <input
                      id="regAdminPasscode"
                      type="password"
                      autoComplete="off"
                      value={regPasscode}
                      onChange={(e) => setRegPasscode(e.target.value)}
                      placeholder="Enter Server Registration Passcode"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                ) : regStatusInfo?.claimed ? (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                    <div className="text-[11px] font-bold text-slate-800">
                      Super Admin Authorization {regRole === 'super_admin' ? '(Required for Super Admin)' : '(Optional for Instant Activation)'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="email"
                        autoComplete="off"
                        value={regAuthorizerEmail}
                        onChange={(e) => setRegAuthorizerEmail(e.target.value)}
                        placeholder="Super Admin Email"
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                      />
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        autoComplete="off"
                        value={regAuthorizerPin}
                        onChange={(e) => setRegAuthorizerPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                        placeholder="Super Admin PIN"
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 font-mono placeholder-slate-400 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    {regRole !== 'super_admin' && (
                      <div className="text-[10px] font-medium text-slate-600">
                        Leave blank to submit as Pending Approval (a Super Admin can activate it in Roles &amp; Sub-Admin).
                      </div>
                    )}
                  </div>
                ) : null}

                <ActionButton
                  type="submit"
                  variant="save"
                  size="md"
                  fullWidth
                  disabled={regBusy}
                  loadingLabel="Registering Admin..."
                >
                  {regBusy ? 'Registering Admin...' : 'Register Admin Account'}
                </ActionButton>

                <div className="flex items-center justify-center pt-1 text-xs">
                  <ActionButton
                    variant="back"
                    size="sm"
                    onClick={() => switchAuthMode('login')}
                    flashSuccess={false}
                  >
                    Back to Admin Login
                  </ActionButton>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
