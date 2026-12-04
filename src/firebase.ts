import { initializeApp } from 'firebase/app';
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
  type Analytics,
} from 'firebase/analytics';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfigJson from '../firebase-applet-config.json';
import type { FirebaseWebConfig } from './types';

export const firebaseConfig = {
  apiKey: firebaseConfigJson.apiKey,
  authDomain: firebaseConfigJson.authDomain,
  projectId: firebaseConfigJson.projectId,
  storageBucket: firebaseConfigJson.storageBucket,
  messagingSenderId: firebaseConfigJson.messagingSenderId,
  appId: firebaseConfigJson.appId,
  ...(firebaseConfigJson.measurementId ? { measurementId: firebaseConfigJson.measurementId } : {}),
};

export const DEFAULT_FIREBASE_WEB_CONFIG: FirebaseWebConfig = {
  projectId: firebaseConfigJson.projectId,
  appId: firebaseConfigJson.appId,
  apiKey: firebaseConfigJson.apiKey,
  authDomain: firebaseConfigJson.authDomain,
  firestoreDatabaseId: firebaseConfigJson.firestoreDatabaseId || '',
  storageBucket: firebaseConfigJson.storageBucket,
  messagingSenderId: firebaseConfigJson.messagingSenderId,
  measurementId: firebaseConfigJson.measurementId || '',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
function createFirestoreClient() {
  const databaseId = firebaseConfigJson.firestoreDatabaseId || undefined;
  const settings = {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  };
  try {
    return databaseId
      ? initializeFirestore(app, settings, databaseId)
      : initializeFirestore(app, settings);
  } catch {
    return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  }
}
export const db = createFirestoreClient();
export const storage = getStorage(app);
export let analytics: Analytics | null = null;

if (typeof window !== 'undefined' && firebaseConfigJson.measurementId) {
  void isAnalyticsSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      // ignore unsupported analytics browsers
    });
}

export function subscribeFirebaseAuthState(
  callback: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signOutFirebase(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // ignore sign-out errors when offline or uninitialized
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testFirestoreConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testFirestoreConnection();

let activeRecaptchaVerifier: RecaptchaVerifier | null = null;

export function clearRecaptchaVerifier(targetVerifier?: RecaptchaVerifier | null) {
  if (targetVerifier && activeRecaptchaVerifier && activeRecaptchaVerifier !== targetVerifier) {
    return;
  }
  if (activeRecaptchaVerifier) {
    const toClear = activeRecaptchaVerifier;
    activeRecaptchaVerifier = null;
    try {
      toClear.clear();
    } catch {
      // ignore cleanup failures
    }
  }
}

export function getFirebaseAuthorizedDomainsInfo() {
  const currentDomain = typeof window !== 'undefined' ? window.location.hostname : '';
  const projectId = DEFAULT_FIREBASE_WEB_CONFIG.projectId;
  return {
    projectId,
    currentDomain,
    consoleUrl: `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/authentication/settings`,
  };
}

export function formatFirebaseAuthError(err: unknown): { code: string; message: string } {
  const code = (err as { code?: string })?.code || 'auth/unknown';
  const rawMsg = err instanceof Error ? err.message : 'Firebase authentication unavailable.';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  const projectId = DEFAULT_FIREBASE_WEB_CONFIG.projectId;

  let friendly = rawMsg;
  if (code === 'auth/operation-not-allowed' && rawMsg.toLowerCase().includes('region')) {
    friendly = `SMS region is not enabled in Firebase Console (${projectId}) -> Authentication -> Settings -> SMS region policy. Allow UAE (+971) / your country and save.`;
  } else if (code === 'auth/operation-not-allowed') {
    friendly = `This sign-in method is not enabled in Firebase Console (${projectId}) -> Authentication -> Sign-in method.`;
  } else if (code === 'auth/email-already-in-use') {
    friendly = 'An account with this email already exists. Please log in instead.';
  } else if (code === 'auth/invalid-email') {
    friendly = 'Please enter a valid email address.';
  } else if (code === 'auth/weak-password') {
    friendly = 'Password must be at least 6 characters.';
  } else if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    friendly = 'Incorrect email or password. Please check your details and try again.';
  } else if (code === 'auth/user-disabled') {
    friendly = 'This account has been disabled.';
  } else if (code === 'auth/unauthorized-domain') {
    friendly = `Add "${host}" to Firebase Console (${projectId}) -> Authentication -> Settings -> Authorized domains (and OAuth Authorized JavaScript origins if needed).`;
  } else if (code === 'auth/billing-not-enabled') {
    friendly = `Firebase project ${projectId} requires Blaze billing (or a Firebase Console test phone number) to deliver real SMS OTPs.`;
  } else if (code === 'auth/invalid-phone-number') {
    friendly = 'Invalid international phone number format. Enter + followed by country code and digits (e.g. +971501234567).';
  } else if (code === 'auth/invalid-verification-code') {
    friendly = 'Incorrect 6-digit SMS OTP code. Please check your SMS and try again.';
  } else if (code === 'auth/code-expired') {
    friendly = 'OTP code expired. Tap Resend OTP to receive a fresh 6-digit SMS code.';
  } else if (code === 'auth/invalid-api-key') {
    friendly = `Invalid Firebase API Key for project ${projectId}.`;
  } else if (code === 'auth/too-many-requests') {
    friendly = 'Too many attempts from this device. Wait a few minutes before retrying.';
  } else if (code === 'auth/popup-closed-by-user') {
    friendly = 'Google sign-in popup was closed before completing sign-in.';
  } else if (code === 'auth/popup-blocked') {
    friendly = 'Browser blocked the Google sign-in popup. Allow popups for this site and try again.';
  } else if (
    code === 'auth/captcha-check-failed' ||
    code === 'auth/invalid-app-credential' ||
    code === 'auth/missing-client-identifier'
  ) {
    friendly = `reCAPTCHA check failed (${code}). Complete the reCAPTCHA verification below and ensure "${host}" is in Firebase Authorized domains.`;
  }

  return { code, message: friendly };
}

export function extractFriendlyErrorMessage(
  err: unknown,
  fallback = 'Unable to complete request right now. Please try again.'
): string {
  const code = (err as { code?: string })?.code;
  if (typeof code === 'string' && code.startsWith('auth/')) {
    return formatFirebaseAuthError(err).message;
  }
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: string };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        const inner = parsed.error.trim();
        if (inner.toLowerCase().includes('permission')) {
          return 'Could not sync user profile permissions right now. Please try again.';
        }
        return inner;
      }
    } catch {
      return fallback;
    }
    return fallback;
  }
  if (trimmed.toLowerCase().includes('missing or insufficient permissions')) {
    return 'Could not save user profile permissions. Please refresh and try again.';
  }
  return trimmed;
}

export async function sendFirebasePhoneOtp(params: {
  phoneE164: string;
  containerId: string;
  recaptchaSize?: 'invisible' | 'normal';
  overrideConfig?: Partial<FirebaseWebConfig>;
}): Promise<{
  ok: boolean;
  confirmationResult?: ConfirmationResult;
  errorCode?: string;
  error?: string;
}> {
  const { phoneE164, containerId, recaptchaSize = 'invisible' } = params;
  if (!phoneE164 || !/^\+\d{7,15}$/.test(phoneE164)) {
    return {
      ok: false,
      errorCode: 'auth/invalid-phone-number',
      error: 'Invalid international phone number. Include + country dial code and digits.',
    };
  }

  let mountEl: HTMLDivElement | null = null;
  let verifier: RecaptchaVerifier | null = null;

  try {
    auth.useDeviceLanguage();
    clearRecaptchaVerifier();

    const containerEl = document.getElementById(containerId);
    if (!containerEl) {
      return { ok: false, errorCode: 'auth/missing-container', error: 'reCAPTCHA container missing.' };
    }

    // Always mount RecaptchaVerifier on a fresh child element so resends/tab switches never collide.
    containerEl.innerHTML = '';
    mountEl = document.createElement('div');
    mountEl.id = `recaptcha-mount-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    containerEl.appendChild(mountEl);

    verifier = new RecaptchaVerifier(auth, mountEl, {
      size: recaptchaSize,
      callback: () => {
        // reCAPTCHA solved
      },
      'expired-callback': () => {
        clearRecaptchaVerifier(verifier);
      },
      'error-callback': () => {
        clearRecaptchaVerifier(verifier);
      },
    });
    activeRecaptchaVerifier = verifier;

    await verifier.render();
    const confirmationResult = await signInWithPhoneNumber(auth, phoneE164, verifier);
    return { ok: true, confirmationResult };
  } catch (err: unknown) {
    clearRecaptchaVerifier(verifier);
    if (mountEl && mountEl.parentNode) {
      mountEl.parentNode.removeChild(mountEl);
    }
    const { code, message } = formatFirebaseAuthError(err);
    console.warn('[Firebase Phone Auth] signInWithPhoneNumber failed:', code, message);
    return { ok: false, errorCode: code, error: message };
  }
}

export async function confirmFirebasePhoneOtp(
  confirmationResult: ConfirmationResult | null,
  code: string
): Promise<{
  ok: boolean;
  user?: User;
  idToken?: string;
  errorCode?: string;
  error?: string;
}> {
  if (!confirmationResult) {
    return {
      ok: false,
      errorCode: 'auth/missing-verification-id',
      error: 'OTP session expired or not sent yet. Please request a new SMS OTP.',
    };
  }
  const cleanCode = (code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      ok: false,
      errorCode: 'auth/invalid-verification-code',
      error: 'Please enter the 6-digit SMS OTP code.',
    };
  }
  try {
    const credential = await confirmationResult.confirm(cleanCode);
    const idToken = await credential.user.getIdToken();
    return { ok: true, user: credential.user, idToken };
  } catch (err: unknown) {
    const { code: errorCode, message } = formatFirebaseAuthError(err);
    return { ok: false, errorCode, error: message };
  }
}

export async function signInWithGooglePopup(_overrideConfig?: Partial<FirebaseWebConfig>): Promise<{
  ok: boolean;
  user?: User;
  idToken?: string;
  errorCode?: string;
  error?: string;
}> {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();
    return { ok: true, user: cred.user, idToken };
  } catch (err: unknown) {
    const { code, message } = formatFirebaseAuthError(err);
    return { ok: false, errorCode: code, error: message };
  }
}

export interface FirestoreUserProfileDoc {
  uid: string;
  fullName?: string;
  name?: string;
  email?: string;
  mobileNumber?: string;
  phoneNumber?: string;
  country?: string;
  countryCode?: string;
  currency?: string;
  role?: 'customer' | 'driver' | 'admin';
  status?: 'pending' | 'approved' | 'rejected' | 'blocked';
  profileCompleted?: boolean;
  photoUrl?: string;
}

export async function signUpCustomerWithEmailPassword(params: {
  email: string;
  password: string;
  fullName: string;
  mobileNumber: string;
  country: string;
  countryCode: string;
  currency: string;
  photoUrl?: string;
}): Promise<{
  ok: boolean;
  user?: User;
  errorCode?: string;
  error?: string;
}> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.fullName.trim();
  const cleanMobile = params.mobileNumber.trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, errorCode: 'auth/invalid-email', error: 'Please enter a valid email address.' };
  }
  if (!params.password || params.password.length < 6) {
    return { ok: false, errorCode: 'auth/weak-password', error: 'Password must be at least 6 characters.' };
  }

  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
    const safePhoto =
      params.photoUrl && params.photoUrl.startsWith('https://') && params.photoUrl.length <= 2048
        ? params.photoUrl
        : undefined;
    if (cleanName) {
      await updateProfile(cred.user, {
        displayName: cleanName,
        ...(safePhoto ? { photoURL: safePhoto } : {}),
      }).catch(() => {});
    }

    const uid = cred.user.uid.slice(0, 128);
    const userPayload: Record<string, unknown> = {
      uid,
      fullName: cleanName.slice(0, 120),
      email: cleanEmail.slice(0, 160),
      mobileNumber: cleanMobile.slice(0, 32),
      ...(cleanMobile.startsWith('+') ? { phoneNumber: cleanMobile.slice(0, 32) } : {}),
      country: (params.country || 'UAE').slice(0, 80),
      countryCode: (params.countryCode || 'AE').toUpperCase().slice(0, 16),
      currency: (params.currency || 'AED').toUpperCase().slice(0, 16),
      role: 'customer',
      status: 'approved',
      profileCompleted: true,
      ...(safePhoto ? { photoUrl: safePhoto } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid), userPayload);
    return { ok: true, user: cred.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (typeof code === 'string' && code.startsWith('auth/')) {
      const formatted = formatFirebaseAuthError(err);
      return { ok: false, errorCode: formatted.code, error: formatted.message };
    }
    console.error('[Firebase Email SignUp] Firestore/auth error:', err);
    return {
      ok: false,
      error: extractFriendlyErrorMessage(err, 'Unable to create customer account. Please try again.'),
    };
  }
}

export async function signInCustomerWithEmailPassword(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  user?: User;
  userData?: FirestoreUserProfileDoc | null;
  errorCode?: string;
  error?: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, errorCode: 'auth/invalid-email', error: 'Please enter a valid email address.' };
  }
  if (!password) {
    return { ok: false, errorCode: 'auth/missing-password', error: 'Please enter your password.' };
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    let userData: FirestoreUserProfileDoc | null = null;
    try {
      const snap = await getDoc(doc(db, 'users', cred.user.uid.slice(0, 128)));
      if (snap.exists()) {
        userData = snap.data() as FirestoreUserProfileDoc;
      }
    } catch (readErr) {
      console.warn('[Firebase Email Login] Could not read users/{uid}:', readErr);
    }
    return { ok: true, user: cred.user, userData };
  } catch (err: unknown) {
    const formatted = formatFirebaseAuthError(err);
    return { ok: false, errorCode: formatted.code, error: formatted.message };
  }
}

export async function syncOrCreateGoogleUserDoc(
  user: User,
  role: 'customer' | 'driver' | 'admin',
  defaults?: { country?: string; countryCode?: string; currency?: string }
): Promise<{
  ok: boolean;
  created: boolean;
  needsProfileCompletion: boolean;
  userData?: FirestoreUserProfileDoc;
  error?: string;
}> {
  if (!user?.uid) {
    return {
      ok: false,
      created: false,
      needsProfileCompletion: false,
      error: 'Missing authenticated Google user session.',
    };
  }
  const uid = user.uid.slice(0, 128);
  const ref = doc(db, 'users', uid);
  const sanitizedPhone = user.phoneNumber ? user.phoneNumber.trim().slice(0, 32) : '';
  const sanitizedEmail = user.email ? user.email.trim().toLowerCase().slice(0, 160) : '';
  const fallbackName = (
    (user.displayName || '').trim() ||
    (sanitizedEmail ? sanitizedEmail.split('@')[0] : '') ||
    'Smart Choice User'
  ).slice(0, 120);
  const safePhoto =
    user.photoURL && user.photoURL.startsWith('https://') && user.photoURL.length <= 2048
      ? user.photoURL
      : undefined;

  try {
    await user.getIdToken();
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const newPayload: Record<string, unknown> = {
        uid,
        fullName: fallbackName,
        ...(sanitizedEmail ? { email: sanitizedEmail } : {}),
        ...(sanitizedPhone ? { mobileNumber: sanitizedPhone, phoneNumber: sanitizedPhone } : {}),
        country: (defaults?.country || 'UAE').slice(0, 80),
        countryCode: (defaults?.countryCode || 'AE').toUpperCase().slice(0, 16),
        currency: (defaults?.currency || 'AED').toUpperCase().slice(0, 16),
        role,
        status: role === 'customer' ? 'approved' : 'pending',
        profileCompleted: false,
        ...(safePhoto ? { photoUrl: safePhoto } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, newPayload);
      return {
        ok: true,
        created: true,
        needsProfileCompletion: true,
        userData: {
          uid,
          fullName: fallbackName,
          email: sanitizedEmail || undefined,
          mobileNumber: sanitizedPhone || undefined,
          country: (defaults?.country || 'UAE').slice(0, 80),
          countryCode: (defaults?.countryCode || 'AE').toUpperCase().slice(0, 16),
          currency: (defaults?.currency || 'AED').toUpperCase().slice(0, 16),
          role,
          status: role === 'customer' ? 'approved' : 'pending',
          profileCompleted: false,
          photoUrl: safePhoto,
        },
      };
    }

    const existingData = snap.data() as FirestoreUserProfileDoc & { createdAt?: unknown };
    const updatePayload: Record<string, unknown> = {
      uid,
      role: existingData.role || role,
      updatedAt: serverTimestamp(),
    };
    if (!existingData.createdAt) {
      updatePayload.createdAt = serverTimestamp();
    }
    if (sanitizedEmail && !existingData.email) {
      updatePayload.email = sanitizedEmail;
    }
    if (sanitizedPhone && !existingData.mobileNumber) {
      updatePayload.mobileNumber = sanitizedPhone;
      updatePayload.phoneNumber = sanitizedPhone;
    }
    if (!existingData.fullName && fallbackName) {
      updatePayload.fullName = fallbackName;
    }
    if (safePhoto && !existingData.photoUrl) {
      updatePayload.photoUrl = safePhoto;
    }
    await updateDoc(ref, updatePayload);

    const hasMobile = Boolean((existingData.mobileNumber || existingData.phoneNumber || sanitizedPhone || '').trim());
    const needsProfileCompletion =
      existingData.profileCompleted === false || !hasMobile;

    return {
      ok: true,
      created: false,
      needsProfileCompletion,
      userData: {
        ...existingData,
        uid,
        fullName: existingData.fullName || fallbackName,
        email: existingData.email || sanitizedEmail || undefined,
        mobileNumber: existingData.mobileNumber || existingData.phoneNumber || sanitizedPhone || undefined,
        role: existingData.role || role,
      },
    };
  } catch (err: unknown) {
    console.error('[Firebase Google Sync] Error syncing users/{uid}:', err);
    return {
      ok: false,
      created: false,
      needsProfileCompletion: false,
      error: extractFriendlyErrorMessage(err, 'Could not sync your Google profile. Please try again.'),
    };
  }
}

export async function saveCompletedUserProfileInFirestore(params: {
  uid: string;
  fullName: string;
  email?: string;
  mobileNumber: string;
  country: string;
  countryCode: string;
  currency: string;
  role: 'customer' | 'driver';
  status?: 'pending' | 'approved' | 'rejected' | 'blocked';
  photoUrl?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const uid = params.uid.trim().slice(0, 128);
  if (!uid) return { ok: false, error: 'Missing user ID.' };
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    const cleanEmail = params.email ? params.email.trim().toLowerCase().slice(0, 160) : undefined;
    const cleanMobile = params.mobileNumber.trim().slice(0, 32);
    const safePhoto =
      params.photoUrl && params.photoUrl.startsWith('https://') && params.photoUrl.length <= 2048
        ? params.photoUrl
        : undefined;
    const payload: Record<string, unknown> = {
      uid,
      fullName: params.fullName.trim().slice(0, 120),
      ...(cleanEmail ? { email: cleanEmail } : {}),
      mobileNumber: cleanMobile,
      ...(cleanMobile.startsWith('+') ? { phoneNumber: cleanMobile } : {}),
      country: params.country.trim().slice(0, 80),
      countryCode: params.countryCode.trim().toUpperCase().slice(0, 16),
      currency: params.currency.trim().toUpperCase().slice(0, 16),
      role: params.role,
      status: params.status || (params.role === 'customer' ? 'approved' : 'pending'),
      profileCompleted: true,
      ...(safePhoto ? { photoUrl: safePhoto } : {}),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      const existingData = snap.data() as { createdAt?: unknown };
      if (!existingData.createdAt) {
        payload.createdAt = serverTimestamp();
      }
      await updateDoc(ref, payload);
    }
    return { ok: true };
  } catch (err: unknown) {
    console.error('[Firebase Complete Profile] Error saving users/{uid}:', err);
    return {
      ok: false,
      error: extractFriendlyErrorMessage(err, 'Could not save profile details. Please try again.'),
    };
  }
}

export async function syncAuthenticatedUserDoc(
  user: User,
  role: 'customer' | 'driver' | 'admin'
): Promise<void> {
  if (!user?.uid) return;
  const uid = user.uid.slice(0, 128);
  const docPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  const sanitizedPhone = user.phoneNumber ? user.phoneNumber.slice(0, 32) : undefined;
  const sanitizedEmail = user.email ? user.email.slice(0, 160) : undefined;

  let exists = false;
  let hasCreatedAt = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
    hasCreatedAt = exists && Boolean(snap.data()?.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (!exists) {
    const payload: Record<string, unknown> = {
      uid,
      role,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (sanitizedPhone) payload.phoneNumber = sanitizedPhone;
    if (sanitizedEmail) payload.email = sanitizedEmail;

    try {
      await setDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
    return;
  }

  const updatePayload: Record<string, unknown> = {
    uid,
    role,
    updatedAt: serverTimestamp(),
  };
  if (!hasCreatedAt) updatePayload.createdAt = serverTimestamp();
  if (sanitizedPhone) updatePayload.phoneNumber = sanitizedPhone;
  if (sanitizedEmail) updatePayload.email = sanitizedEmail;

  try {
    await updateDoc(ref, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}
