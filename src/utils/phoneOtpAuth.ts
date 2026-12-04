import type { ConfirmationResult, User } from 'firebase/auth';
import {
  clearRecaptchaVerifier,
  confirmFirebasePhoneOtp,
  getFirebaseAuthorizedDomainsInfo,
  sendFirebasePhoneOtp,
} from '../firebase';

export function buildPhoneE164(rawMobile: string, dialCode: string): string {
  const trimmed = (rawMobile || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('+')) {
    const digits = trimmed.replace(/\D/g, '');
    return digits ? `+${digits}` : '';
  }
  if (trimmed.startsWith('00')) {
    const digits = trimmed.slice(2).replace(/\D/g, '');
    return digits ? `+${digits}` : '';
  }
  const dialDigits = (dialCode || '+971').replace(/\D/g, '');
  let localDigits = trimmed.replace(/\D/g, '');
  if (dialDigits && localDigits.startsWith(dialDigits) && localDigits.length > dialDigits.length + 5) {
    return `+${localDigits}`;
  }
  localDigits = localDigits.replace(/^0+/, '');
  if (!localDigits) return '';
  return `+${dialDigits}${localDigits}`;
}

export async function sendRealPhoneOtp(params: {
  rawMobile: string;
  dialCode: string;
  containerId: string;
}): Promise<{
  ok: boolean;
  e164Phone: string;
  confirmationResult?: ConfirmationResult;
  usedVisibleRecaptcha?: boolean;
  errorCode?: string;
  error?: string;
  domainHelp?: ReturnType<typeof getFirebaseAuthorizedDomainsInfo>;
}> {
  const e164Phone = buildPhoneE164(params.rawMobile, params.dialCode);
  if (!e164Phone || !/^\+\d{7,15}$/.test(e164Phone)) {
    return {
      ok: false,
      e164Phone,
      errorCode: 'auth/invalid-phone-number',
      error: 'Please enter a valid mobile number with country code.',
    };
  }

  let res = await sendFirebasePhoneOtp({
    phoneE164: e164Phone,
    containerId: params.containerId,
    recaptchaSize: 'invisible',
  });

  let usedVisibleRecaptcha = false;
  if (
    !res.ok &&
    (res.errorCode === 'auth/captcha-check-failed' ||
      res.errorCode === 'auth/invalid-app-credential' ||
      res.errorCode === 'auth/missing-client-identifier')
  ) {
    usedVisibleRecaptcha = true;
    res = await sendFirebasePhoneOtp({
      phoneE164: e164Phone,
      containerId: params.containerId,
      recaptchaSize: 'normal',
    });
  }

  if (!res.ok || !res.confirmationResult) {
    return {
      ok: false,
      e164Phone,
      usedVisibleRecaptcha,
      errorCode: res.errorCode,
      error: res.error || 'Could not send 6-digit SMS OTP. Please try again.',
      domainHelp:
        res.errorCode === 'auth/unauthorized-domain'
          ? getFirebaseAuthorizedDomainsInfo()
          : undefined,
    };
  }

  return {
    ok: true,
    e164Phone,
    confirmationResult: res.confirmationResult,
    usedVisibleRecaptcha,
  };
}

export async function verifyRealPhoneOtp(params: {
  confirmationResult: ConfirmationResult | null;
  otpCode: string;
  phoneE164: string;
}): Promise<{
  ok: boolean;
  user?: User;
  idToken?: string;
  errorCode?: string;
  error?: string;
}> {
  const cleanCode = (params.otpCode || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      ok: false,
      errorCode: 'auth/invalid-verification-code',
      error: 'Please enter the 6-digit SMS OTP code sent to your mobile number.',
    };
  }

  const fbConfirm = await confirmFirebasePhoneOtp(params.confirmationResult, cleanCode);
  if (!fbConfirm.ok || !fbConfirm.idToken) {
    return {
      ok: false,
      errorCode: fbConfirm.errorCode,
      error: fbConfirm.error || 'Incorrect 6-digit SMS OTP code.',
    };
  }

  try {
    const resp = await fetch('/api/auth/check-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: params.phoneE164 || fbConfirm.user?.phoneNumber || '',
        firebaseIdToken: fbConfirm.idToken,
      }),
    });
    if (resp.status === 401 || resp.status === 400) {
      const errJson = (await resp.json().catch(() => null)) as { error?: string } | null;
      return {
        ok: false,
        error: errJson?.error || 'Server could not verify Firebase Phone OTP token.',
      };
    }
  } catch {
    // Allow client-verified Firebase confirmation when local relay check is unreachable
  }

  clearRecaptchaVerifier();
  return {
    ok: true,
    user: fbConfirm.user,
    idToken: fbConfirm.idToken,
  };
}

export { clearRecaptchaVerifier };
