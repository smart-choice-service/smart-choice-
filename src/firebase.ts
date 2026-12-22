import { initializeApp } from 'firebase/app';
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
  type Analytics,
} from 'firebase/analytics';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  query,
  runTransaction,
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
    experimentalAutoDetectLongPolling: true,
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

export function emitFirestoreWriteError(message: string): void {
  if (typeof window === 'undefined' || !message.trim()) return;
  window.dispatchEvent(
    new CustomEvent('sc-firestore-write-error', {
      detail: { message: message.trim() },
    })
  );
}

export function emitFirestoreWriteCleared(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('sc-firestore-write-cleared'));
}

async function testFirestoreConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  const attempt = async () => {
    await getDocFromServer(doc(db, 'test', 'connection'));
  };
  try {
    await attempt();
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      try {
        await attempt();
      } catch (retryError) {
        if (retryError instanceof Error && retryError.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
      }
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
          return 'Could not sync Firestore permissions right now. Please try again.';
        }
        return inner;
      }
    } catch {
      return fallback;
    }
    return fallback;
  }
  if (trimmed.toLowerCase().includes('missing or insufficient permissions')) {
    return 'Could not sync Firestore permissions right now. Please try again.';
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

const GOOGLE_REDIRECT_CTX_KEY = 'sc_google_redirect_pending_v1';

export interface GoogleRedirectContext {
  target: 'customer' | 'partner' | 'admin' | 'owner_admin';
  serviceId?: string;
  ts: number;
}

export function peekPendingGoogleRedirectContext(): GoogleRedirectContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(GOOGLE_REDIRECT_CTX_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleRedirectContext>;
    if (!parsed.target || typeof parsed.ts !== 'number') return null;
    if (Date.now() - parsed.ts > 5 * 60 * 1000) {
      window.sessionStorage.removeItem(GOOGLE_REDIRECT_CTX_KEY);
      return null;
    }
    return {
      target: parsed.target,
      ...(parsed.serviceId ? { serviceId: parsed.serviceId } : {}),
      ts: parsed.ts,
    };
  } catch {
    return null;
  }
}

function savePendingGoogleRedirectContext(ctx: Omit<GoogleRedirectContext, 'ts'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: GoogleRedirectContext = {
      ...ctx,
      ts: Date.now(),
    };
    window.sessionStorage.setItem(GOOGLE_REDIRECT_CTX_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

function clearPendingGoogleRedirectContext(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(GOOGLE_REDIRECT_CTX_KEY);
  } catch {
    // ignore storage errors
  }
}

function canUseGoogleRedirectFlow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

function isStandaloneOrMobileWebView(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const isStandaloneDisplay =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    const ua = window.navigator.userAgent || '';
    const isAndroidWebView = /\bwv\b/i.test(ua) || /Android.*Version\/[\d.]+/i.test(ua);
    const isMobileUa = /Android|iPhone|iPad|iPod/i.test(ua);
    return Boolean(isStandaloneDisplay || isAndroidWebView || isMobileUa);
  } catch {
    return false;
  }
}

export async function signInWithGooglePopup(
  redirectContext?: Omit<GoogleRedirectContext, 'ts'>
): Promise<{
  ok: boolean;
  user?: User;
  idToken?: string;
  redirected?: boolean;
  errorCode?: string;
  error?: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  // Inside installed PWAs / PWABuilder Android APKs (outside iframes), redirect flow is far more reliable than popups.
  const canRedirect = canUseGoogleRedirectFlow();
  const preferRedirectDirect =
    canRedirect &&
    typeof window !== 'undefined' &&
    Boolean(
      window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as { standalone?: boolean }).standalone === true
    );

  if (preferRedirectDirect && redirectContext) {
    try {
      savePendingGoogleRedirectContext(redirectContext);
      await signInWithRedirect(auth, provider);
      return { ok: false, redirected: true };
    } catch {
      clearPendingGoogleRedirectContext();
      // Fall through to popup attempt if redirect fails to initiate
    }
  }

  try {
    const cred = await signInWithPopup(auth, provider);
    clearPendingGoogleRedirectContext();
    const idToken = await cred.user.getIdToken();
    return { ok: true, user: cred.user, idToken };
  } catch (err: unknown) {
    const { code, message } = formatFirebaseAuthError(err);
    const shouldFallbackToRedirect =
      canRedirect &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported' ||
        code === 'auth/internal-error' ||
        (isStandaloneOrMobileWebView() &&
          (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request')));

    if (shouldFallbackToRedirect) {
      try {
        savePendingGoogleRedirectContext(redirectContext ?? { target: 'customer' });
        await signInWithRedirect(auth, provider);
        return { ok: false, redirected: true };
      } catch (redirErr: unknown) {
        clearPendingGoogleRedirectContext();
        const formatted = formatFirebaseAuthError(redirErr);
        return { ok: false, errorCode: formatted.code, error: formatted.message };
      }
    }
    return { ok: false, errorCode: code, error: message };
  }
}

export async function consumePendingGoogleRedirectResult(): Promise<{
  pending: boolean;
  context?: GoogleRedirectContext;
  ok: boolean;
  user?: User;
  idToken?: string;
  errorCode?: string;
  error?: string;
}> {
  const ctx = peekPendingGoogleRedirectContext();
  if (!ctx) {
    return { pending: false, ok: false };
  }
  clearPendingGoogleRedirectContext();
  try {
    const cred = await getRedirectResult(auth);
    if (!cred?.user) {
      return { pending: true, context: ctx, ok: false };
    }
    const idToken = await cred.user.getIdToken();
    return { pending: true, context: ctx, ok: true, user: cred.user, idToken };
  } catch (err: unknown) {
    const { code, message } = formatFirebaseAuthError(err);
    return { pending: true, context: ctx, ok: false, errorCode: code, error: message };
  }
}

export async function sendFirebaseEmailPasswordReset(email: string): Promise<{
  ok: boolean;
  errorCode?: string;
  error?: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, errorCode: 'auth/invalid-email', error: 'Please enter a valid Gmail or email address.' };
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return { ok: true };
  } catch (err: unknown) {
    const { code, message } = formatFirebaseAuthError(err);
    return { ok: false, errorCode: code, error: message };
  }
}

export const ADMIN_FIRESTORE_EMAILS = new Set([
  'smartchoiceservice1@gmail.com',
  'saminaqueen36@gmail.com',
  'muhammadfaisalshahzad4@gmail.com',
  'daralbathaa@gmail.com',
]);

export function isCurrentFirebaseUserAdmin(): boolean {
  const user = auth.currentUser;
  if (!user) return false;
  const email = (user.email || '').trim().toLowerCase();
  return Boolean(email && user.emailVerified && ADMIN_FIRESTORE_EMAILS.has(email));
}

export async function canCurrentFirebaseUserListUsers(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  if (isCurrentFirebaseUserAdmin()) return true;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid.slice(0, 128)));
    return adminSnap.exists();
  } catch {
    return false;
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
  role?: 'customer' | 'partner' | 'driver' | 'admin';
  serviceId?: string;
  status?: 'pending' | 'approved' | 'rejected' | 'blocked';
  profileCompleted?: boolean;
  photoUrl?: string;
  isOnline?: boolean;
  lastLoginAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export async function markFirebaseUserPresence(isOnline: boolean): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser?.uid) return;
  const uid = currentUser.uid.slice(0, 128);
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      isOnline,
      ...(isOnline ? { lastLoginAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('[Firestore Presence] Could not update isOnline:', err);
  }
}

function sanitizeFirestorePhotoUrl(raw?: string): string | undefined {
  const clean = (raw || '').trim();
  if (!clean || clean.startsWith('data:') || clean.length > 2048) return undefined;
  return clean;
}

function sanitizeServiceIdForFirestore(raw?: string): string | undefined {
  const clean = (raw || '').trim().toLowerCase().slice(0, 32);
  return clean || undefined;
}

export async function rollbackNewlyCreatedFirebaseUser(uid?: string): Promise<void> {
  try {
    const cur = auth.currentUser;
    if (!cur) return;
    if (uid && cur.uid !== uid) return;
    await deleteUser(cur).catch(async () => {
      await signOut(auth).catch(() => {});
    });
  } catch {
    // ignore cleanup errors
  }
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
  createdNewUser?: boolean;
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

  let createdNewUser = false;
  let createdUid = '';
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
    createdNewUser = true;
    createdUid = cred.user.uid;
    const safePhoto = sanitizeFirestorePhotoUrl(params.photoUrl);
    if (cleanName) {
      await updateProfile(cred.user, {
        displayName: cleanName,
        ...(safePhoto ? { photoURL: safePhoto } : {}),
      }).catch(() => {});
    }

    const uid = cred.user.uid.slice(0, 128);
    const boundedName = cleanName.slice(0, 120);
    const userPayload: Record<string, unknown> = {
      uid,
      name: boundedName,
      fullName: boundedName,
      email: cleanEmail.slice(0, 160),
      ...(cleanMobile ? { mobileNumber: cleanMobile.slice(0, 32) } : {}),
      ...(cleanMobile.startsWith('+') ? { phoneNumber: cleanMobile.slice(0, 32) } : {}),
      country: (params.country || 'UAE').slice(0, 80),
      countryCode: (params.countryCode || 'AE').toUpperCase().slice(0, 16),
      currency: (params.currency || 'AED').toUpperCase().slice(0, 16),
      role: 'customer',
      status: 'approved',
      profileCompleted: true,
      isOnline: true,
      lastLoginAt: serverTimestamp(),
      ...(safePhoto ? { photoUrl: safePhoto } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'users', uid), userPayload);
    } catch (fsErr) {
      console.warn('[Firebase Email SignUp] Non-blocking users/{uid} profile sync warning:', fsErr);
    }
    return { ok: true, user: cred.user, createdNewUser };
  } catch (err: unknown) {
    if (createdNewUser && createdUid) {
      await rollbackNewlyCreatedFirebaseUser(createdUid);
    }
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
  password: string,
  expectedRole: 'customer' | 'partner' = 'customer'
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
    const uid = cred.user.uid.slice(0, 128);
    const ref = doc(db, 'users', uid);
    let userData: FirestoreUserProfileDoc | null = null;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        userData = snap.data() as FirestoreUserProfileDoc;
        await updateDoc(ref, {
          isOnline: true,
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) => console.warn('[Firebase Email Login] Presence update failed:', err));
        userData = { ...userData, isOnline: true };
      } else {
        const displayName = (
          cred.user.displayName ||
          cleanEmail.split('@')[0] ||
          (expectedRole === 'partner' ? 'Partner' : 'Customer')
        ).slice(0, 120);
        const createdPayload: Record<string, unknown> = {
          uid,
          name: displayName,
          fullName: displayName,
          email: cleanEmail.slice(0, 160),
          role: ADMIN_FIRESTORE_EMAILS.has(cleanEmail) ? 'admin' : expectedRole,
          status: 'approved',
          profileCompleted: true,
          isOnline: true,
          lastLoginAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(ref, createdPayload).catch((err) =>
          console.warn('[Firebase Email Login] User doc creation failed:', err)
        );
        userData = createdPayload as unknown as FirestoreUserProfileDoc;
      }
    } catch (readErr) {
      console.warn('[Firebase Email Login] Could not sync users/{uid}:', readErr);
    }
    return { ok: true, user: cred.user, userData };
  } catch (err: unknown) {
    const formatted = formatFirebaseAuthError(err);
    return { ok: false, errorCode: formatted.code, error: formatted.message };
  }
}

export async function syncOrCreateGoogleUserDoc(
  user: User,
  role: 'customer' | 'partner' | 'driver' | 'admin',
  defaults?: { country?: string; countryCode?: string; currency?: string; serviceId?: string }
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
  const docPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const sanitizedPhone = user.phoneNumber ? user.phoneNumber.trim().slice(0, 32) : '';
  const sanitizedEmail = user.email ? user.email.trim().toLowerCase().slice(0, 160) : '';
  const fallbackName = (
    (user.displayName || '').trim() ||
    (sanitizedEmail ? sanitizedEmail.split('@')[0] : '') ||
    'Smart Choice User'
  ).slice(0, 120);
  const safePhoto = sanitizeFirestorePhotoUrl(user.photoURL || undefined);
  const cleanServiceId = sanitizeServiceIdForFirestore(defaults?.serviceId);

  const fallbackUserData: FirestoreUserProfileDoc = {
    uid,
    name: fallbackName,
    fullName: fallbackName,
    email: sanitizedEmail || undefined,
    mobileNumber: sanitizedPhone || undefined,
    country: (defaults?.country || 'UAE').slice(0, 80),
    countryCode: (defaults?.countryCode || 'AE').toUpperCase().slice(0, 16),
    currency: (defaults?.currency || 'AED').toUpperCase().slice(0, 16),
    role,
    ...(cleanServiceId ? { serviceId: cleanServiceId } : {}),
    status: 'approved',
    profileCompleted: true,
    isOnline: true,
    photoUrl: safePhoto,
  };

  try {
    await user.getIdToken();
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const newPayload: Record<string, unknown> = {
        uid,
        name: fallbackName,
        fullName: fallbackName,
        ...(sanitizedEmail ? { email: sanitizedEmail } : {}),
        ...(sanitizedPhone ? { mobileNumber: sanitizedPhone, phoneNumber: sanitizedPhone } : {}),
        country: (defaults?.country || 'UAE').slice(0, 80),
        countryCode: (defaults?.countryCode || 'AE').toUpperCase().slice(0, 16),
        currency: (defaults?.currency || 'AED').toUpperCase().slice(0, 16),
        role,
        ...(cleanServiceId ? { serviceId: cleanServiceId } : {}),
        status: 'approved',
        profileCompleted: true,
        isOnline: true,
        lastLoginAt: serverTimestamp(),
        ...(safePhoto ? { photoUrl: safePhoto } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(ref, newPayload);
      } catch (fsErr) {
        console.warn(`[Firebase Google Sync] Non-blocking create warning for ${docPath}:`, fsErr);
      }
      return {
        ok: true,
        created: true,
        needsProfileCompletion: false,
        userData: fallbackUserData,
      };
    }

    const existingData = snap.data() as FirestoreUserProfileDoc & { createdAt?: unknown };
    const resolvedRole =
      existingData.role === 'admin'
        ? 'admin'
        : role === 'partner' || role === 'driver'
          ? role
          : existingData.role || role;
    const updatePayload: Record<string, unknown> = {
      uid,
      role: resolvedRole,
      isOnline: true,
      lastLoginAt: serverTimestamp(),
      ...(existingData.status === 'pending' || !existingData.status ? { status: 'approved' } : {}),
      ...(existingData.profileCompleted !== true ? { profileCompleted: true } : {}),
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
    if (!existingData.name && (existingData.fullName || fallbackName)) {
      updatePayload.name = (existingData.fullName || fallbackName).slice(0, 120);
    }
    if (cleanServiceId && !existingData.serviceId) {
      updatePayload.serviceId = cleanServiceId;
    }
    if (safePhoto && !existingData.photoUrl) {
      updatePayload.photoUrl = safePhoto;
    }
    try {
      await updateDoc(ref, updatePayload);
    } catch (fsErr) {
      console.warn(`[Firebase Google Sync] Non-blocking update warning for ${docPath}:`, fsErr);
    }

    const resolvedStatus =
      existingData.status === 'rejected' || existingData.status === 'blocked'
        ? existingData.status
        : 'approved';

    return {
      ok: true,
      created: false,
      needsProfileCompletion: false,
      userData: {
        ...existingData,
        uid,
        name: existingData.name || existingData.fullName || fallbackName,
        fullName: existingData.fullName || existingData.name || fallbackName,
        email: existingData.email || sanitizedEmail || undefined,
        mobileNumber: existingData.mobileNumber || existingData.phoneNumber || sanitizedPhone || undefined,
        role: resolvedRole,
        status: resolvedStatus,
        profileCompleted: true,
      },
    };
  } catch (err: unknown) {
    console.warn(`[Firebase Google Sync] Non-blocking read/sync warning for ${docPath}:`, err);
    return {
      ok: true,
      created: false,
      needsProfileCompletion: false,
      userData: fallbackUserData,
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
  role: 'customer' | 'partner' | 'driver';
  serviceId?: string;
  status?: 'pending' | 'approved' | 'rejected' | 'blocked';
  photoUrl?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const uid = params.uid.trim().slice(0, 128);
  if (!uid) return { ok: false, error: 'Missing user ID.' };
  const docPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    const cleanEmail = params.email ? params.email.trim().toLowerCase().slice(0, 160) : undefined;
    const cleanMobile = params.mobileNumber.trim().slice(0, 32);
    const cleanName = params.fullName.trim().slice(0, 120);
    const cleanServiceId = sanitizeServiceIdForFirestore(params.serviceId);
    const safePhoto = sanitizeFirestorePhotoUrl(params.photoUrl);
    const payload: Record<string, unknown> = {
      uid,
      name: cleanName,
      fullName: cleanName,
      ...(cleanEmail ? { email: cleanEmail } : {}),
      mobileNumber: cleanMobile,
      ...(cleanMobile.startsWith('+') ? { phoneNumber: cleanMobile } : {}),
      country: params.country.trim().slice(0, 80),
      countryCode: params.countryCode.trim().toUpperCase().slice(0, 16),
      currency: params.currency.trim().toUpperCase().slice(0, 16),
      role: params.role,
      ...(cleanServiceId ? { serviceId: cleanServiceId } : {}),
      status: params.status || 'approved',
      profileCompleted: true,
      isOnline: true,
      lastLoginAt: serverTimestamp(),
      ...(safePhoto ? { photoUrl: safePhoto } : {}),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      payload.createdAt = serverTimestamp();
      try {
        await setDoc(ref, payload);
      } catch (fsErr) {
        console.warn(`[Firebase Complete Profile] Non-blocking create warning for ${docPath}:`, fsErr);
      }
    } else {
      const existingData = snap.data() as { createdAt?: unknown };
      if (!existingData.createdAt) {
        payload.createdAt = serverTimestamp();
      }
      try {
        await updateDoc(ref, payload);
      } catch (fsErr) {
        console.warn(`[Firebase Complete Profile] Non-blocking update warning for ${docPath}:`, fsErr);
      }
    }
    return { ok: true };
  } catch (err: unknown) {
    console.warn('[Firebase Complete Profile] Non-blocking sync warning for users/{uid}:', err);
    return { ok: true };
  }
}

export async function syncAuthenticatedUserDoc(
  user: User,
  role: 'customer' | 'partner' | 'driver' | 'admin',
  profile?: {
    name?: string;
    fullName?: string;
    mobileNumber?: string;
    email?: string;
    country?: string;
    countryCode?: string;
    currency?: string;
    serviceId?: string;
    status?: 'pending' | 'approved' | 'rejected' | 'blocked' | 'suspended';
    photoUrl?: string;
    profileCompleted?: boolean;
  }
): Promise<void> {
  if (!user?.uid) return;
  const uid = user.uid.slice(0, 128);
  const docPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  const sanitizedPhone = user.phoneNumber ? user.phoneNumber.trim().slice(0, 32) : undefined;
  const sanitizedEmail = (profile?.email || user.email || '').trim().toLowerCase().slice(0, 160) || undefined;
  const cleanName = (profile?.fullName || profile?.name || user.displayName || '').trim().slice(0, 120);
  const cleanMobile = (profile?.mobileNumber || sanitizedPhone || '').trim().slice(0, 32);
  const cleanCountry = (profile?.country || '').trim().slice(0, 80);
  const cleanCountryCode = (profile?.countryCode || '').trim().toUpperCase().slice(0, 16);
  const cleanCurrency = (profile?.currency || '').trim().toUpperCase().slice(0, 16);
  const cleanServiceId = sanitizeServiceIdForFirestore(profile?.serviceId);
  const safePhoto = sanitizeFirestorePhotoUrl(profile?.photoUrl || user.photoURL || undefined);

  let exists = false;
  let existingData: (FirestoreUserProfileDoc & { createdAt?: unknown }) | null = null;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
    existingData = exists ? (snap.data() as FirestoreUserProfileDoc & { createdAt?: unknown }) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  const resolvedName =
    cleanName ||
    (sanitizedEmail ? sanitizedEmail.split('@')[0] : '') ||
    (cleanMobile ? `${role === 'partner' || role === 'driver' ? 'Partner' : 'Customer'} ${cleanMobile.replace(/\D/g, '').slice(-4) || 'User'}` : '');

  const safeUserStatus: 'pending' | 'approved' | 'rejected' | 'blocked' | undefined =
    profile?.status === 'suspended' ? 'blocked' : profile?.status;
  const derivedOnline = !safeUserStatus || safeUserStatus === 'approved';

  if (!exists) {
    const payload: Record<string, unknown> = {
      uid,
      role,
      status: safeUserStatus || 'approved',
      isOnline: derivedOnline,
      lastLoginAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (resolvedName) {
      payload.name = resolvedName.slice(0, 120);
      payload.fullName = resolvedName.slice(0, 120);
    }
    if (cleanMobile) payload.mobileNumber = cleanMobile;
    if (sanitizedPhone || cleanMobile.startsWith('+')) {
      payload.phoneNumber = (sanitizedPhone || cleanMobile).slice(0, 32);
    }
    if (sanitizedEmail) payload.email = sanitizedEmail;
    if (cleanCountry) payload.country = cleanCountry;
    if (cleanCountryCode) payload.countryCode = cleanCountryCode;
    if (cleanCurrency) payload.currency = cleanCurrency;
    if (cleanServiceId) payload.serviceId = cleanServiceId;
    if (safePhoto) payload.photoUrl = safePhoto;
    if (profile?.profileCompleted !== undefined) {
      payload.profileCompleted = Boolean(profile.profileCompleted);
    }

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
    isOnline: derivedOnline,
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (!existingData?.createdAt) updatePayload.createdAt = serverTimestamp();
  if (cleanName) {
    updatePayload.name = cleanName;
    updatePayload.fullName = cleanName;
  }
  if (cleanMobile) updatePayload.mobileNumber = cleanMobile;
  if (sanitizedPhone || cleanMobile.startsWith('+')) {
    updatePayload.phoneNumber = (sanitizedPhone || cleanMobile).slice(0, 32);
  }
  if (sanitizedEmail) updatePayload.email = sanitizedEmail;
  if (cleanCountry) updatePayload.country = cleanCountry;
  if (cleanCountryCode) updatePayload.countryCode = cleanCountryCode;
  if (cleanCurrency) updatePayload.currency = cleanCurrency;
  if (cleanServiceId) updatePayload.serviceId = cleanServiceId;
  if (safePhoto) updatePayload.photoUrl = safePhoto;
  if (profile?.profileCompleted !== undefined) {
    updatePayload.profileCompleted = Boolean(profile.profileCompleted);
  }
  if (safeUserStatus) {
    updatePayload.status = safeUserStatus;
  } else if (!existingData?.status || existingData.status === 'pending') {
    updatePayload.status = 'approved';
  }

  try {
    await updateDoc(ref, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function ensurePartnerFirebaseAuthAndSaveUserDoc(params: {
  name: string;
  mobileNumber: string;
  email?: string;
  password?: string;
  country?: string;
  countryCode?: string;
  currency?: string;
  serviceId?: string;
  photoUrl?: string;
  whatsappNumber?: string;
  status?: 'pending' | 'approved' | 'rejected' | 'blocked' | 'suspended';
}): Promise<{ ok: boolean; uid?: string; errorCode?: string; error?: string }> {
  const cleanEmail = (params.email || '').trim().toLowerCase();
  const cleanPassword = (params.password || '').trim();
  const cleanName = (params.name || '').trim().slice(0, 120);
  const cleanMobile = (params.mobileNumber || '').trim().slice(0, 32);
  const mobileDigits = cleanMobile.replace(/\D/g, '');
  const authEmail =
    cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
      ? cleanEmail
      : mobileDigits.length >= 6
        ? `partner_${mobileDigits}@smartchoice.app`
        : '';

  try {
    let targetUser = auth.currentUser;
    const currentEmail = (targetUser?.email || '').trim().toLowerCase();
    const currentPhoneDigits = (targetUser?.phoneNumber || '').replace(/\D/g, '');
    const sameOtpPhoneSession =
      Boolean(targetUser && !currentEmail && currentPhoneDigits && mobileDigits && currentPhoneDigits === mobileDigits);
    const bridgeSeed = (mobileDigits || cleanEmail.replace(/[^a-z0-9]/g, '')).slice(0, 24);
    const bridgeEmail = bridgeSeed ? `bridge_p_${bridgeSeed}@smartchoice.app` : '';
    const bridgePass = bridgeSeed ? `ScBridge#${bridgeSeed}#2026!` : '';
    const matchesTargetPartnerAuth =
      Boolean(targetUser) &&
      (sameOtpPhoneSession ||
        (Boolean(authEmail) && currentEmail === authEmail) ||
        (Boolean(bridgeEmail) && currentEmail === bridgeEmail));

    // Avoid bleeding a previous unrelated signed-in user into this partner session
    if (targetUser && !matchesTargetPartnerAuth && (authEmail || bridgeEmail)) {
      await signOut(auth).catch(() => {});
      targetUser = null;
    }

    if (!targetUser && authEmail && cleanPassword.length >= 6) {
      try {
        const signInCred = await signInWithEmailAndPassword(auth, authEmail, cleanPassword);
        targetUser = signInCred.user;
      } catch {
        try {
          const cred = await createUserWithEmailAndPassword(auth, authEmail, cleanPassword);
          targetUser = cred.user;
        } catch {
          targetUser = auth.currentUser;
        }
      }
    }

    // Fallback 1: deterministic bridge email session when password differs (e.g. phone/Express login)
    if (!targetUser && bridgeEmail && bridgePass) {
      try {
        const bridgeIn = await signInWithEmailAndPassword(auth, bridgeEmail, bridgePass);
        targetUser = bridgeIn.user;
      } catch {
        try {
          const bridgeUp = await createUserWithEmailAndPassword(auth, bridgeEmail, bridgePass);
          targetUser = bridgeUp.user;
        } catch {
          targetUser = auth.currentUser;
        }
      }
    }

    // Fallback 2: anonymous Firebase Auth session so Firestore listeners & writes always have request.auth != null
    if (!targetUser) {
      try {
        const anonCred = await signInAnonymously(auth);
        targetUser = anonCred.user;
      } catch (anonErr) {
        console.warn('[Firebase Partner Sync] Anonymous bridge unavailable:', anonErr);
      }
    }

    if (!targetUser) {
      return { ok: false, error: 'No Firebase Auth session active for partner profile.' };
    }

    const safePhoto = sanitizeFirestorePhotoUrl(params.photoUrl);
    if (cleanName && !targetUser.displayName) {
      await updateProfile(targetUser, {
        displayName: cleanName,
        ...(safePhoto ? { photoURL: safePhoto } : {}),
      }).catch(() => {});
    }

    try {
      await syncAuthenticatedUserDoc(targetUser, 'partner', {
        name: cleanName,
        fullName: cleanName,
        mobileNumber: cleanMobile,
        email: cleanEmail || undefined,
        country: params.country,
        countryCode: params.countryCode,
        currency: params.currency,
        serviceId: params.serviceId,
        status: params.status || 'approved',
        photoUrl: safePhoto,
        profileCompleted: true,
      });
    } catch (userSyncErr) {
      console.warn('[Firebase Partner Sync] Non-blocking users/{uid} sync warning:', userSyncErr);
    }

    const rawSvc = (params.serviceId || '').trim().toLowerCase();
    const validPartnerSvcs = new Set([
      'mart',
      'eats',
      'marketplace',
      'drive',
      'homeservices',
      'spa',
      'taxi',
      'delivery',
    ]);
    const normalizedPartnerSvc =
      rawSvc === 'home_services' || rawSvc === 'home-services' || rawSvc === 'home'
        ? 'homeservices'
        : rawSvc === 'smartdrive' || rawSvc === 'smart_drive' || rawSvc === 'smart-drive'
          ? 'drive'
          : rawSvc;
    if (normalizedPartnerSvc && validPartnerSvcs.has(normalizedPartnerSvc)) {
      try {
        const partnerDocRef = doc(db, 'partners', targetUser.uid);
        const existingPartnerSnap = await getDoc(partnerDocRef);
        const rawPartnerCc = (params.countryCode || 'AE').trim().toUpperCase().slice(0, 8);
        const safePartnerCc = rawPartnerCc.length >= 2 ? rawPartnerCc : 'AE';
        const safeWhatsapp = (params.whatsappNumber || '').trim().slice(0, 32);
        const resolvedPartnerStatus: 'pending' | 'approved' | 'rejected' | 'blocked' | 'suspended' =
          params.status === 'pending' ||
          params.status === 'rejected' ||
          params.status === 'blocked' ||
          params.status === 'suspended'
            ? params.status
            : 'approved';
        const partnerCanGoOnline = resolvedPartnerStatus === 'approved';
        const partnerPayload = {
          id: targetUser.uid,
          partnerUid: targetUser.uid,
          serviceId: normalizedPartnerSvc,
          name: (cleanName || targetUser.displayName || 'Partner').trim().slice(0, 80) || 'Partner',
          countryCode: safePartnerCc,
          ...(safeWhatsapp ? { whatsappNumber: safeWhatsapp } : {}),
          isOnline: partnerCanGoOnline,
          approvalStatus: resolvedPartnerStatus,
          updatedAt: serverTimestamp(),
        };
        if (!existingPartnerSnap.exists()) {
          if (
            resolvedPartnerStatus !== 'rejected' &&
            resolvedPartnerStatus !== 'blocked' &&
            resolvedPartnerStatus !== 'suspended'
          ) {
            await setDoc(partnerDocRef, {
              ...partnerPayload,
              createdAt: serverTimestamp(),
            });
          }
        } else {
          await updateDoc(partnerDocRef, {
            serviceId: partnerPayload.serviceId,
            name: partnerPayload.name,
            countryCode: partnerPayload.countryCode,
            ...(safeWhatsapp ? { whatsappNumber: safeWhatsapp } : {}),
            isOnline: partnerPayload.isOnline,
            approvalStatus: partnerPayload.approvalStatus,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (partnerErr) {
        console.warn('[Firebase Partner Sync] Could not ensure partners/{uid} doc:', partnerErr);
      }
    }

    emitFirestoreWriteCleared();
    return { ok: true, uid: targetUser.uid };
  } catch (err) {
    console.warn('[Firebase Partner Sync] Partner auth warning:', err);
    return { ok: false, error: extractFriendlyErrorMessage(err) };
  }
}

export async function ensureCustomerFirebaseAuthSession(params: {
  name: string;
  mobileNumber: string;
  email?: string;
  password?: string;
  country?: string;
  countryCode?: string;
  currency?: string;
  photoUrl?: string;
}): Promise<{ ok: boolean; uid?: string }> {
  const cleanEmail = (params.email || '').trim().toLowerCase();
  const cleanPassword = (params.password || '').trim();
  const cleanName = (params.name || '').trim().slice(0, 120);
  const cleanMobile = (params.mobileNumber || '').trim().slice(0, 32);
  const mobileDigits = cleanMobile.replace(/\D/g, '');
  const authEmail =
    cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
      ? cleanEmail
      : mobileDigits.length >= 6
        ? `customer_${mobileDigits}@smartchoice.app`
        : '';

  try {
    let targetUser = auth.currentUser;
    const currentEmail = (targetUser?.email || '').trim().toLowerCase();
    const currentPhoneDigits = (targetUser?.phoneNumber || '').replace(/\D/g, '');
    const sameOtpPhoneSession =
      Boolean(targetUser && !currentEmail && currentPhoneDigits && mobileDigits && currentPhoneDigits === mobileDigits);
    const bridgeSeed = (mobileDigits || cleanEmail.replace(/[^a-z0-9]/g, '')).slice(0, 24);
    const bridgeEmail = bridgeSeed ? `bridge_c_${bridgeSeed}@smartchoice.app` : '';
    const bridgePass = bridgeSeed ? `ScBridge#${bridgeSeed}#2026!` : '';
    const matchesTargetCustomerAuth =
      Boolean(targetUser) &&
      (sameOtpPhoneSession ||
        (Boolean(authEmail) && currentEmail === authEmail) ||
        (Boolean(bridgeEmail) && currentEmail === bridgeEmail));

    if (targetUser && !matchesTargetCustomerAuth && (authEmail || bridgeEmail)) {
      await signOut(auth).catch(() => {});
      targetUser = null;
    }

    if (!targetUser && authEmail && cleanPassword.length >= 6) {
      try {
        const signInCred = await signInWithEmailAndPassword(auth, authEmail, cleanPassword);
        targetUser = signInCred.user;
      } catch {
        try {
          const cred = await createUserWithEmailAndPassword(auth, authEmail, cleanPassword);
          targetUser = cred.user;
        } catch {
          targetUser = auth.currentUser;
        }
      }
    }

    if (!targetUser && bridgeEmail && bridgePass) {
      try {
        const bridgeIn = await signInWithEmailAndPassword(auth, bridgeEmail, bridgePass);
        targetUser = bridgeIn.user;
      } catch {
        try {
          const bridgeUp = await createUserWithEmailAndPassword(auth, bridgeEmail, bridgePass);
          targetUser = bridgeUp.user;
        } catch {
          targetUser = auth.currentUser;
        }
      }
    }

    if (!targetUser) {
      try {
        const anonCred = await signInAnonymously(auth);
        targetUser = anonCred.user;
      } catch {
        // ignore if anonymous auth disabled
      }
    }

    if (!targetUser) return { ok: false };

    const safePhoto = sanitizeFirestorePhotoUrl(params.photoUrl);
    try {
      await syncAuthenticatedUserDoc(targetUser, 'customer', {
        name: cleanName,
        fullName: cleanName,
        mobileNumber: cleanMobile,
        email: cleanEmail || undefined,
        country: params.country,
        countryCode: params.countryCode,
        currency: params.currency,
        status: 'approved',
        photoUrl: safePhoto,
        profileCompleted: true,
      });
    } catch (userSyncErr) {
      console.warn('[Firebase Customer Sync] Non-blocking users/{uid} sync warning:', userSyncErr);
    }
    emitFirestoreWriteCleared();
    return { ok: true, uid: targetUser.uid };
  } catch {
    return { ok: false };
  }
}

export async function updateFirestoreUserStatusAsAdmin(
  uid: string,
  status: 'pending' | 'approved' | 'rejected' | 'blocked'
): Promise<boolean> {
  const cleanUid = (uid || '').trim().slice(0, 128);
  if (!cleanUid || !(await canCurrentFirebaseUserListUsers())) return false;
  const docPath = `users/${cleanUid}`;
  try {
    await updateDoc(doc(db, 'users', cleanUid), {
      status,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    } catch {
      // surfaced via handleFirestoreError log
    }
    return false;
  }
}

export async function fetchFirestoreUsersForAdmin(): Promise<FirestoreUserProfileDoc[]> {
  if (!(await canCurrentFirebaseUserListUsers())) {
    return [];
  }
  const usersPath = 'users';
  try {
    const q = query(collection(db, usersPath), limit(500));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => {
      const data = docSnap.data() as FirestoreUserProfileDoc;
      return {
        ...data,
        uid: (data.uid || docSnap.id).slice(0, 128),
      };
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, usersPath);
    } catch {
      // logged via handleFirestoreError
    }
    return [];
  }
}

export function subscribeFirestoreUsersForAdmin(
  onUsers: (users: FirestoreUserProfileDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  let cancelled = false;
  let innerUnsub: (() => void) | null = null;
  const usersPath = 'users';

  void canCurrentFirebaseUserListUsers().then((allowed) => {
    if (cancelled) return;
    if (!allowed) {
      onError?.(new Error('Admin Firestore access denied or email not verified.'));
      return;
    }
    const q = query(collection(db, usersPath), limit(500));
    innerUnsub = onSnapshot(
      q,
      (snapshot) => {
        const list: FirestoreUserProfileDoc[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as FirestoreUserProfileDoc;
          return {
            ...data,
            uid: (data.uid || docSnap.id).slice(0, 128),
          };
        });
        onUsers(list);
      },
      (error) => {
        onError?.(error);
        try {
          handleFirestoreError(error, OperationType.LIST, usersPath);
        } catch {
          // surfaced cleanly via handleFirestoreError
        }
      }
    );
  });

  return () => {
    cancelled = true;
    if (innerUnsub) {
      try {
        innerUnsub();
      } catch {
        // ignore unsubscribe errors
      }
      innerUnsub = null;
    }
  };
}

export interface FirestoreCloudOrderDoc {
  orderId: string;
  userUid: string;
  userRole: 'customer' | 'partner' | 'driver' | 'admin';
  orderType: 'order' | 'request' | 'withdrawal';
  userName: string;
  userMobile: string;
  userEmail?: string;
  amount: number;
  status: string;
  time: string;
  serviceId?: string;
  rawServiceId?: string;
  serviceName?: string;
  summary?: string;
  countryCode?: string;
  orderCountry?: string;
  orderCity?: string;
  customerAddress?: string;
  paymentMethod?: string;
  collectedPaymentType?: 'CASH' | 'CARD' | 'ONLINE';
  paymentClearStatus?: 'Pending' | 'Pending Cash Settlement' | 'On Hold' | 'Clear' | 'Refunded';
  flowStageIndex?: number;
  flowStageLabel?: string;
  partnerId?: string;
  partnerUid?: string;
  partnerName?: string;
  providerId?: string;
  vehicleType?: string;
  vehicleLabel?: string;
  plateNumber?: string;
  category?: string;
  fulfillmentType?: string;
  deliveryCharge?: number;
  distanceKm?: number;
  customerLat?: number;
  customerLng?: number;
  commissionPct?: number;
  payoutStatus?: string;
  withdrawScope?:
    | 'customer_wallet'
    | 'taxi_referral'
    | 'partner_payout'
    | 'smartdrive_withdraw'
    | 'smartdrive_mobile_send';
  destinationType?: string;
  providerName?: string;
  accountDetail?: string;
  referralCode?: string;
  paidAmount?: number;
  remainingAmount?: number;
  adminNote?: string;
  cancelledBy?: 'customer' | 'partner' | 'admin';
  cancelReason?: string;
  acceptedBy?: string;
  assignedAt?: unknown;
  passedBy?: string[];
  passedAt?: unknown;
  createdAtIso?: string;
  updatedAtIso?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

const VALID_CLOUD_ORDER_STATUSES = new Set([
  'pending',
  'accepted',
  'on-the-way',
  'in_progress',
  'completed',
  'cancelled',
  'Pending',
  'Accepted',
  'Approved',
  'Paid',
  'Partially Paid',
  'Paid to Bank',
  'Rejected',
]);

export function sanitizeFirestoreCloudOrderId(rawId: string): string {
  const cleaned = (rawId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `ORD_${Date.now()}`;
}

export async function ensureAdminFirebaseEmailSession(
  email: string,
  password: string
): Promise<{ ok: boolean; canListCloudUsers: boolean }> {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanPass = (password || '').trim();
  if (isCurrentFirebaseUserAdmin()) {
    return { ok: true, canListCloudUsers: true };
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanPass.length < 6) {
    return { ok: false, canListCloudUsers: await canCurrentFirebaseUserListUsers() };
  }
  try {
    await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
    return { ok: true, canListCloudUsers: await canCurrentFirebaseUserListUsers() };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/user-not-found') {
      try {
        await createUserWithEmailAndPassword(auth, cleanEmail, cleanPass);
        return { ok: true, canListCloudUsers: await canCurrentFirebaseUserListUsers() };
      } catch {
        return { ok: false, canListCloudUsers: await canCurrentFirebaseUserListUsers() };
      }
    }
    return { ok: false, canListCloudUsers: await canCurrentFirebaseUserListUsers() };
  }
}

export async function ensureFirebaseSessionForWrites(): Promise<User | null> {
  if (auth.currentUser?.uid) return auth.currentUser;
  try {
    const cred = await signInAnonymously(auth);
    return cred.user || auth.currentUser;
  } catch (err) {
    console.warn('[Firestore Auth] Could not auto-start anonymous session for sync:', err);
    return auth.currentUser;
  }
}

export async function saveOrderOrRequestToFirestore(
  order: Omit<FirestoreCloudOrderDoc, 'createdAt' | 'updatedAt' | 'userUid'> & { userUid?: string }
): Promise<boolean> {
  const currentUser = auth.currentUser?.uid ? auth.currentUser : await ensureFirebaseSessionForWrites();
  if (!currentUser?.uid) {
    console.warn('[Firestore Orders] Skipping cloud order write because Firebase user is not signed in:', order.orderId);
    return false;
  }

  const orderId = sanitizeFirestoreCloudOrderId(order.orderId);
  const path = `orders/${orderId}`;
  const docRef = doc(db, 'orders', orderId);
  const cleanUid = (currentUser.uid || order.userUid || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const rawStatus = VALID_CLOUD_ORDER_STATUSES.has(order.status) ? order.status : 'pending';
  const statusStr = rawStatus === 'Pending' ? 'pending' : rawStatus;
  const safeAmount =
    typeof order.amount === 'number' && Number.isFinite(order.amount)
      ? Math.max(0, Math.min(10000000, Math.round(order.amount * 100) / 100))
      : 0;
  const safeRole =
    order.userRole === 'partner' || order.userRole === 'driver' || order.userRole === 'admin'
      ? order.userRole
      : 'customer';
  const safeType =
    order.orderType === 'request' || order.orderType === 'withdrawal' ? order.orderType : 'order';

  const payload: Record<string, unknown> = {
    orderId,
    userUid: cleanUid || currentUser.uid.slice(0, 128),
    userRole: safeRole,
    orderType: safeType,
    userName: (order.userName || 'Customer').trim().slice(0, 120) || 'Customer',
    userMobile: (order.userMobile || currentUser.phoneNumber || '').trim().slice(0, 32),
    amount: safeAmount,
    status: statusStr,
    time: (order.time || new Date().toISOString()).trim().slice(0, 64) || new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (order.userEmail && order.userEmail.trim()) {
    payload.userEmail = order.userEmail.trim().toLowerCase().slice(0, 160);
  }
  if (order.serviceId) payload.serviceId = order.serviceId.trim().toLowerCase().slice(0, 32);
  if (order.rawServiceId) payload.rawServiceId = order.rawServiceId.trim().toLowerCase().slice(0, 32);
  if (order.serviceName) payload.serviceName = order.serviceName.trim().slice(0, 120);
  if (order.summary) payload.summary = order.summary.trim().slice(0, 240);
  if (order.countryCode) payload.countryCode = order.countryCode.trim().toUpperCase().slice(0, 8);
  if (order.orderCountry) payload.orderCountry = order.orderCountry.trim().slice(0, 80);
  if (order.orderCity) payload.orderCity = order.orderCity.trim().slice(0, 64);
  if (order.customerAddress) payload.customerAddress = order.customerAddress.trim().slice(0, 240);
  if (order.paymentMethod) payload.paymentMethod = order.paymentMethod.trim().slice(0, 48);
  if (
    order.collectedPaymentType === 'CASH' ||
    order.collectedPaymentType === 'CARD' ||
    order.collectedPaymentType === 'ONLINE'
  ) {
    payload.collectedPaymentType = order.collectedPaymentType;
  }
  if (
    order.paymentClearStatus === 'Pending' ||
    order.paymentClearStatus === 'Pending Cash Settlement' ||
    order.paymentClearStatus === 'On Hold' ||
    order.paymentClearStatus === 'Clear' ||
    order.paymentClearStatus === 'Refunded'
  ) {
    payload.paymentClearStatus = order.paymentClearStatus;
  }
  if (
    typeof order.flowStageIndex === 'number' &&
    Number.isInteger(order.flowStageIndex) &&
    order.flowStageIndex >= 0 &&
    order.flowStageIndex <= 10
  ) {
    payload.flowStageIndex = order.flowStageIndex;
  }
  if (order.flowStageLabel) payload.flowStageLabel = order.flowStageLabel.trim().slice(0, 64);
  if (order.partnerId) payload.partnerId = order.partnerId.trim().slice(0, 128);
  if (order.partnerUid) payload.partnerUid = order.partnerUid.trim().slice(0, 128);
  if (order.partnerName) payload.partnerName = order.partnerName.trim().slice(0, 120);
  if (order.providerId && order.providerId.trim().toLowerCase() !== 'ahmed123456789') {
    payload.providerId = order.providerId.trim().slice(0, 128);
  }
  if (order.vehicleType) payload.vehicleType = order.vehicleType.trim().slice(0, 48);
  if (order.vehicleLabel) payload.vehicleLabel = order.vehicleLabel.trim().slice(0, 64);
  if (order.plateNumber) payload.plateNumber = order.plateNumber.trim().slice(0, 32);
  if (order.category) payload.category = order.category.trim().slice(0, 80);
  if (order.fulfillmentType) payload.fulfillmentType = order.fulfillmentType.trim().slice(0, 32);
  if (typeof order.deliveryCharge === 'number' && Number.isFinite(order.deliveryCharge)) {
    payload.deliveryCharge = Math.max(0, Math.min(50000, Math.round(order.deliveryCharge * 100) / 100));
  }
  if (typeof order.distanceKm === 'number' && Number.isFinite(order.distanceKm)) {
    payload.distanceKm = Math.max(0, Math.min(5000, Math.round(order.distanceKm * 100) / 100));
  }
  if (
    typeof order.customerLat === 'number' &&
    Number.isFinite(order.customerLat) &&
    order.customerLat >= -90 &&
    order.customerLat <= 90
  ) {
    payload.customerLat = order.customerLat;
  }
  if (
    typeof order.customerLng === 'number' &&
    Number.isFinite(order.customerLng) &&
    order.customerLng >= -180 &&
    order.customerLng <= 180
  ) {
    payload.customerLng = order.customerLng;
  }
  if (typeof order.commissionPct === 'number' && Number.isFinite(order.commissionPct)) {
    payload.commissionPct = Math.max(0, Math.min(100, Math.round(order.commissionPct * 100) / 100));
  }
  if (order.payoutStatus) payload.payoutStatus = order.payoutStatus.trim().slice(0, 48);
  if (order.withdrawScope) payload.withdrawScope = order.withdrawScope;
  if (order.destinationType) payload.destinationType = order.destinationType.trim().slice(0, 32);
  if (order.providerName) payload.providerName = order.providerName.trim().slice(0, 64);
  if (order.accountDetail) payload.accountDetail = order.accountDetail.trim().slice(0, 160);
  if (order.referralCode) payload.referralCode = order.referralCode.trim().slice(0, 32);
  if (typeof order.paidAmount === 'number' && Number.isFinite(order.paidAmount)) {
    payload.paidAmount = Math.max(0, Math.min(10000000, Math.round(order.paidAmount * 100) / 100));
  }
  if (typeof order.remainingAmount === 'number' && Number.isFinite(order.remainingAmount)) {
    payload.remainingAmount = Math.max(
      0,
      Math.min(10000000, Math.round(order.remainingAmount * 100) / 100)
    );
  }
  if (order.adminNote) payload.adminNote = order.adminNote.trim().slice(0, 240);
  if (order.createdAtIso) payload.createdAtIso = order.createdAtIso.trim().slice(0, 48);
  if (order.updatedAtIso) payload.updatedAtIso = order.updatedAtIso.trim().slice(0, 48);

  try {
    await setDoc(docRef, payload);
    emitFirestoreWriteCleared();
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      // logged via handleFirestoreError
    }
    return false;
  }
}

export async function updateOrderStatusInFirestore(
  rawOrderId: string,
  patch: Partial<FirestoreCloudOrderDoc>
): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser?.uid) {
    return false;
  }
  const orderId = sanitizeFirestoreCloudOrderId(rawOrderId);
  const path = `orders/${orderId}`;
  const docRef = doc(db, 'orders', orderId);

  let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
  try {
    existingSnap = await getDoc(docRef);
  } catch {
    existingSnap = null;
  }
  if (existingSnap && !existingSnap.exists()) {
    return false;
  }

  const existingData = (existingSnap?.data() as Record<string, unknown> | undefined) || undefined;
  const existingStatus = typeof existingData?.status === 'string' ? existingData.status : '';
  if (
    existingStatus === 'cancelled' ||
    existingStatus === 'Rejected' ||
    existingStatus === 'Paid' ||
    existingStatus === 'Paid to Bank'
  ) {
    return true;
  }

  const nowIso = (patch.updatedAtIso || new Date().toISOString()).trim().slice(0, 48);
  if (existingStatus === 'completed') {
    const completedPatch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
      updatedAtIso: nowIso,
    };
    let hasAllowedFieldChange = false;
    if (
      patch.collectedPaymentType &&
      patch.collectedPaymentType !== existingData?.collectedPaymentType
    ) {
      completedPatch.collectedPaymentType = patch.collectedPaymentType;
      hasAllowedFieldChange = true;
    }
    if (patch.paymentClearStatus && patch.paymentClearStatus !== existingData?.paymentClearStatus) {
      completedPatch.paymentClearStatus = patch.paymentClearStatus;
      hasAllowedFieldChange = true;
    }
    if (patch.payoutStatus && patch.payoutStatus !== existingData?.payoutStatus) {
      completedPatch.payoutStatus = patch.payoutStatus.trim().slice(0, 48);
      hasAllowedFieldChange = true;
    }
    if (!hasAllowedFieldChange) {
      return true;
    }
    try {
      await updateDoc(docRef, completedPatch);
      emitFirestoreWriteCleared();
      return true;
    } catch {
      return false;
    }
  }

  const safePatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
    updatedAtIso: nowIso,
  };
  if (patch.status && VALID_CLOUD_ORDER_STATUSES.has(patch.status)) {
    safePatch.status = patch.status;
  }
  if (typeof patch.amount === 'number' && Number.isFinite(patch.amount)) {
    safePatch.amount = Math.max(0, Math.min(10000000, Math.round(patch.amount * 100) / 100));
  }
  if (typeof patch.paidAmount === 'number' && Number.isFinite(patch.paidAmount)) {
    safePatch.paidAmount = Math.max(0, Math.min(10000000, Math.round(patch.paidAmount * 100) / 100));
  }
  if (typeof patch.remainingAmount === 'number' && Number.isFinite(patch.remainingAmount)) {
    safePatch.remainingAmount = Math.max(
      0,
      Math.min(10000000, Math.round(patch.remainingAmount * 100) / 100)
    );
  }
  if (
    typeof patch.flowStageIndex === 'number' &&
    Number.isInteger(patch.flowStageIndex) &&
    patch.flowStageIndex >= 0 &&
    patch.flowStageIndex <= 10
  ) {
    safePatch.flowStageIndex = patch.flowStageIndex;
  }
  if (patch.flowStageLabel) safePatch.flowStageLabel = patch.flowStageLabel.trim().slice(0, 64);
  if (patch.collectedPaymentType) safePatch.collectedPaymentType = patch.collectedPaymentType;
  if (patch.paymentClearStatus) safePatch.paymentClearStatus = patch.paymentClearStatus;
  if (patch.partnerId) safePatch.partnerId = patch.partnerId.trim().slice(0, 128);
  if (patch.partnerUid) safePatch.partnerUid = patch.partnerUid.trim().slice(0, 128);
  if (patch.partnerName) safePatch.partnerName = patch.partnerName.trim().slice(0, 120);
  if (patch.providerId && patch.providerId.trim().toLowerCase() !== 'ahmed123456789') {
    safePatch.providerId = patch.providerId.trim().slice(0, 128);
  }
  if (patch.payoutStatus) safePatch.payoutStatus = patch.payoutStatus.trim().slice(0, 48);
  if (typeof patch.commissionPct === 'number' && Number.isFinite(patch.commissionPct)) {
    safePatch.commissionPct = Math.max(0, Math.min(100, Math.round(patch.commissionPct * 100) / 100));
  }
  if (patch.adminNote) safePatch.adminNote = patch.adminNote.trim().slice(0, 240);
  if (patch.cancelledBy) safePatch.cancelledBy = patch.cancelledBy;
  if (patch.cancelReason) safePatch.cancelReason = patch.cancelReason.trim().slice(0, 160);

  try {
    await updateDoc(docRef, safePatch);
    emitFirestoreWriteCleared();
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      // logged via handleFirestoreError
    }
    return false;
  }
}

export async function fetchFirestoreOrdersForAdmin(): Promise<FirestoreCloudOrderDoc[]> {
  if (!(await canCurrentFirebaseUserListUsers())) {
    return [];
  }
  const ordersPath = 'orders';
  try {
    const q = query(collection(db, ordersPath), limit(500));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => {
      const data = docSnap.data() as FirestoreCloudOrderDoc;
      return {
        ...data,
        orderId: (data.orderId || docSnap.id).slice(0, 128),
      };
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, ordersPath);
    } catch {
      // logged via handleFirestoreError
    }
    return [];
  }
}

export function subscribeFirestoreOrdersForAdmin(
  onOrders: (orders: FirestoreCloudOrderDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  let cancelled = false;
  let innerUnsub: (() => void) | null = null;
  const ordersPath = 'orders';

  void canCurrentFirebaseUserListUsers().then((allowed) => {
    if (cancelled) return;
    if (!allowed) {
      onError?.(new Error('Admin Firestore access denied or email not verified.'));
      return;
    }
    const q = query(collection(db, ordersPath), limit(500));
    innerUnsub = onSnapshot(
      q,
      (snapshot) => {
        const list: FirestoreCloudOrderDoc[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as FirestoreCloudOrderDoc;
          return {
            ...data,
            orderId: (data.orderId || docSnap.id).slice(0, 128),
          };
        });
        onOrders(list);
      },
      (error) => {
        onError?.(error);
        try {
          handleFirestoreError(error, OperationType.LIST, ordersPath);
        } catch {
          // surfaced cleanly via handleFirestoreError
        }
      }
    );
  });

  return () => {
    cancelled = true;
    if (innerUnsub) {
      try {
        innerUnsub();
      } catch {
        // ignore unsubscribe errors
      }
      innerUnsub = null;
    }
  };
}

export interface FirestorePaymentDoc {
  id: string;
  orderId: string;
  customerName: string;
  partnerName: string;
  partnerId?: string;
  totalAmount: number;
  partnerShare: number;
  adminShare: number;
  paymentMethod: 'Cash' | 'Card' | 'Online';
  paymentStatus: 'paid' | 'pending';
  date: string;
  currency?: string;
  serviceId?: string;
  createdByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FirestorePartnerDoc {
  id: string;
  partnerUid: string;
  serviceId: string;
  name: string;
  businessName?: string;
  countryCode: string;
  city?: string;
  area?: string;
  specialty?: string;
  vehicleType?: string;
  isOnline: boolean;
  approvalStatus: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function normalizePaymentMethodForFirestore(
  raw?: string
): 'Cash' | 'Card' | 'Online' {
  const clean = (raw || '').trim().toLowerCase();
  if (clean.includes('cash')) return 'Cash';
  if (clean.includes('card') || clean.includes('apple') || clean.includes('stripe')) {
    return 'Card';
  }
  if (clean.includes('online') || clean.includes('wallet') || clean.includes('bank')) {
    return 'Online';
  }
  return 'Cash';
}

export async function createOrSyncOrderPaymentInFirestore(input: {
  orderId: string;
  customerName: string;
  partnerName?: string;
  partnerId?: string;
  totalAmount: number;
  partnerShare?: number;
  adminShare?: number;
  commissionPct?: number;
  paymentMethod?: string;
  paymentStatus?: 'paid' | 'pending';
  date?: string;
  currency?: string;
  serviceId?: string;
  createdByUid?: string;
}): Promise<{ ok: boolean; paymentId?: string; error?: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser?.uid) {
    const errMsg = 'Cannot create payment record in Firestore: Firebase user is not signed in.';
    return { ok: false, error: errMsg };
  }

  const orderId = sanitizeFirestoreCloudOrderId(input.orderId);
  const paymentId = sanitizeFirestoreCloudOrderId(`pay_${orderId}`);
  const path = `payments/${paymentId}`;
  const docRef = doc(db, 'payments', paymentId);

  const safeTotal =
    typeof input.totalAmount === 'number' && Number.isFinite(input.totalAmount)
      ? Math.max(0, Math.min(10000000, Math.round(input.totalAmount * 100) / 100))
      : 0;
  const pct =
    typeof input.commissionPct === 'number' && Number.isFinite(input.commissionPct)
      ? Math.max(0, Math.min(100, input.commissionPct))
      : 20;
  const computedAdmin =
    typeof input.adminShare === 'number' && Number.isFinite(input.adminShare)
      ? Math.max(0, Math.min(safeTotal, Math.round(input.adminShare * 100) / 100))
      : Math.round(safeTotal * (pct / 100) * 100) / 100;
  const computedPartner =
    typeof input.partnerShare === 'number' && Number.isFinite(input.partnerShare)
      ? Math.max(0, Math.min(safeTotal, Math.round(input.partnerShare * 100) / 100))
      : Math.max(0, Math.round((safeTotal - computedAdmin) * 100) / 100);

  const method = normalizePaymentMethodForFirestore(input.paymentMethod);
  const status: 'paid' | 'pending' =
    input.paymentStatus === 'paid' || input.paymentStatus === 'pending'
      ? input.paymentStatus
      : method === 'Cash'
        ? 'pending'
        : 'paid';

  const cleanPartnerId = (input.partnerId || '').trim().slice(0, 128);
  const cleanCreator = (input.createdByUid || currentUser.uid).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

  const basePayload: Record<string, unknown> = {
    id: paymentId,
    orderId,
    customerName: (input.customerName || 'Customer').trim().slice(0, 120) || 'Customer',
    partnerName: (input.partnerName || 'Assigned Partner').trim().slice(0, 120) || 'Assigned Partner',
    ...(cleanPartnerId && cleanPartnerId.toLowerCase() !== 'ahmed123456789'
      ? { partnerId: cleanPartnerId }
      : {}),
    totalAmount: safeTotal,
    partnerShare: computedPartner,
    adminShare: computedAdmin,
    paymentMethod: method,
    paymentStatus: status,
    date: (input.date || new Date().toISOString()).trim().slice(0, 48),
    ...(input.currency ? { currency: input.currency.trim().toUpperCase().slice(0, 16) } : {}),
    ...(input.serviceId ? { serviceId: input.serviceId.trim().toLowerCase().slice(0, 32) } : {}),
    createdByUid: cleanCreator || currentUser.uid.slice(0, 128),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, basePayload);
    }
    emitFirestoreWriteCleared();
    return { ok: true, paymentId };
  } catch (error) {
    const msg = extractFriendlyErrorMessage(
      error,
      `Failed to save payment record for order ${orderId}.`
    );
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // logged via handleFirestoreError
    }
    return { ok: false, error: msg };
  }
}

export async function updatePaymentStatusInFirestore(
  rawPaymentId: string,
  paymentStatus: 'paid' | 'pending'
): Promise<void> {
  const paymentId = sanitizeFirestoreCloudOrderId(rawPaymentId);
  const path = `payments/${paymentId}`;
  try {
    await updateDoc(doc(db, 'payments', paymentId), {
      paymentStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateOrderInFirestore(params: {
  order: FirestoreCloudOrderDoc;
  nextStatus?: string;
  nextPartnerId?: string;
  nextPartnerName?: string;
  cancelReason?: string;
}): Promise<void> {
  if (!(await canCurrentFirebaseUserListUsers())) {
    throw new Error('Admin Firestore authentication required.');
  }
  const orderId = sanitizeFirestoreCloudOrderId(params.order.orderId);
  const orderPath = `orders/${orderId}`;
  const orderRef = doc(db, 'orders', orderId);
  const nextStatus = params.nextStatus || params.order.status;
  const nowIso = new Date().toISOString();

  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
    updatedAtIso: nowIso.slice(0, 48),
  };

  if (nextStatus && VALID_CLOUD_ORDER_STATUSES.has(nextStatus)) {
    patch.status = nextStatus;
    const statusLabelMap: Record<string, string> = {
      pending: 'Order Placed',
      accepted: 'Partner Accepted',
      'on-the-way': 'Partner On The Way',
      in_progress: 'In Progress',
      completed: 'Completed',
      cancelled: 'Cancelled by Admin',
    };
    if (statusLabelMap[nextStatus]) {
      patch.flowStageLabel = statusLabelMap[nextStatus];
    }
    if (nextStatus === 'cancelled') {
      patch.cancelledBy = 'admin';
      if (params.cancelReason) {
        patch.cancelReason = params.cancelReason.trim().slice(0, 160);
      }
    }
  }

  if (params.nextPartnerId !== undefined) {
    const cleanPid = params.nextPartnerId.trim().slice(0, 128);
    if (cleanPid) {
      patch.partnerId = cleanPid;
      patch.partnerUid = cleanPid;
      patch.providerId = cleanPid;
    }
  }
  if (params.nextPartnerName !== undefined) {
    const cleanPName = params.nextPartnerName.trim().slice(0, 120);
    if (cleanPName) {
      patch.partnerName = cleanPName;
    }
  }

  try {
    await updateDoc(orderRef, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, orderPath);
  }

  const bookingRef = doc(db, 'bookings', orderId);
  try {
    const bookingSnap = await getDoc(bookingRef);
    if (bookingSnap.exists()) {
      const bookingPatch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (
        nextStatus &&
        ['pending', 'accepted', 'on-the-way', 'in_progress', 'completed', 'cancelled'].includes(
          nextStatus
        )
      ) {
        bookingPatch.status = nextStatus;
      }
      if (typeof patch.flowStageLabel === 'string') {
        bookingPatch.flowStageLabel = patch.flowStageLabel.slice(0, 64);
      }
      if (patch.cancelledBy) bookingPatch.cancelledBy = patch.cancelledBy;
      if (patch.cancelReason) bookingPatch.cancelReason = patch.cancelReason;
      if (typeof patch.partnerId === 'string' && patch.partnerId) {
        bookingPatch.partnerId = patch.partnerId;
        bookingPatch.partnerUid = patch.partnerId;
        bookingPatch.providerId = patch.partnerId;
      }
      if (typeof patch.partnerName === 'string' && patch.partnerName) {
        bookingPatch.partnerName = patch.partnerName.slice(0, 80);
        bookingPatch.providerName = patch.partnerName.slice(0, 80);
      }
      await updateDoc(bookingRef, bookingPatch);
    }
  } catch (bookingErr) {
    console.warn('[Admin Orders] Booking mirror update warning:', bookingErr);
  }

  if (nextStatus === 'completed') {
    const resolvedAmount = Number(params.order.amount || 0);
    const pct =
      typeof params.order.commissionPct === 'number' && Number.isFinite(params.order.commissionPct)
        ? params.order.commissionPct
        : 20;
    const payRes = await createOrSyncOrderPaymentInFirestore({
      orderId,
      customerName: params.order.userName || 'Customer',
      partnerName: params.nextPartnerName || params.order.partnerName || 'Assigned Partner',
      partnerId: params.nextPartnerId || params.order.partnerId || params.order.partnerUid || params.order.providerId,
      totalAmount: resolvedAmount,
      commissionPct: pct,
      paymentMethod: params.order.collectedPaymentType || params.order.paymentMethod || 'Cash',
      paymentStatus:
        params.order.paymentClearStatus === 'Clear'
          ? 'paid'
          : normalizePaymentMethodForFirestore(params.order.collectedPaymentType || params.order.paymentMethod) === 'Cash'
            ? 'pending'
            : 'paid',
      date: nowIso,
      currency: params.order.countryCode === 'PK' ? 'PKR' : 'AED',
      serviceId: params.order.serviceId,
      createdByUid: params.order.userUid || auth.currentUser?.uid,
    });
    if (!payRes.ok) {
      throw new Error(payRes.error || 'Failed to record payment in Firestore.');
    }
  }
}

export function subscribeFirestorePaymentsForAdmin(
  onPayments: (payments: FirestorePaymentDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  let cancelled = false;
  let innerUnsub: (() => void) | null = null;
  const paymentsPath = 'payments';

  void canCurrentFirebaseUserListUsers().then((allowed) => {
    if (cancelled) return;
    if (!allowed) {
      onError?.(new Error('Admin Firestore access denied or email not verified.'));
      return;
    }
    const q = query(collection(db, paymentsPath), limit(500));
    innerUnsub = onSnapshot(
      q,
      (snapshot) => {
        const list: FirestorePaymentDoc[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as FirestorePaymentDoc;
          return {
            ...data,
            id: (data.id || docSnap.id).slice(0, 128),
          };
        });
        onPayments(list);
      },
      (error) => {
        onError?.(error);
        try {
          handleFirestoreError(error, OperationType.LIST, paymentsPath);
        } catch {
          // surfaced cleanly via handleFirestoreError
        }
      }
    );
  });

  return () => {
    cancelled = true;
    if (innerUnsub) {
      try {
        innerUnsub();
      } catch {
        // ignore unsubscribe errors
      }
      innerUnsub = null;
    }
  };
}

export async function fetchFirestorePartnersForAdmin(): Promise<FirestorePartnerDoc[]> {
  if (!(await canCurrentFirebaseUserListUsers())) {
    return [];
  }
  const partnersPath = 'partners';
  try {
    const q = query(collection(db, partnersPath), limit(500));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => {
      const data = docSnap.data() as FirestorePartnerDoc;
      return {
        ...data,
        id: (data.id || docSnap.id).slice(0, 128),
      };
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, partnersPath);
    } catch {
      // logged via handleFirestoreError
    }
    return [];
  }
}

export function subscribeFirestorePartnersForAdmin(
  onPartners: (partners: FirestorePartnerDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  let cancelled = false;
  let innerUnsub: (() => void) | null = null;
  const partnersPath = 'partners';

  void canCurrentFirebaseUserListUsers().then((allowed) => {
    if (cancelled) return;
    if (!allowed) {
      onError?.(new Error('Admin Firestore access denied or email not verified.'));
      return;
    }
    const q = query(collection(db, partnersPath), limit(500));
    innerUnsub = onSnapshot(
      q,
      (snapshot) => {
        const list: FirestorePartnerDoc[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as FirestorePartnerDoc;
          return {
            ...data,
            id: (data.id || docSnap.id).slice(0, 128),
          };
        });
        onPartners(list);
      },
      (error) => {
        onError?.(error);
        try {
          handleFirestoreError(error, OperationType.LIST, partnersPath);
        } catch {
          // surfaced cleanly via handleFirestoreError
        }
      }
    );
  });

  return () => {
    cancelled = true;
    if (innerUnsub) {
      try {
        innerUnsub();
      } catch {
        // ignore unsubscribe errors
      }
      innerUnsub = null;
    }
  };
}

export async function signInAdminWithEmailPassword(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  user?: User;
  isAuthorizedAdmin?: boolean;
  needsEmailVerification?: boolean;
  error?: string;
}> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid admin email address.' };
  }
  if (!password) {
    return { ok: false, error: 'Please enter your admin password.' };
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    await cred.user.reload().catch(() => {});
    const allowed = await canCurrentFirebaseUserListUsers();
    if (allowed) {
      return { ok: true, user: cred.user, isAuthorizedAdmin: true, needsEmailVerification: false };
    }
    if (ADMIN_FIRESTORE_EMAILS.has(cleanEmail) && !cred.user.emailVerified) {
      return {
        ok: false,
        user: cred.user,
        isAuthorizedAdmin: false,
        needsEmailVerification: true,
        error:
          'Admin email is not verified yet in Firebase Authentication. Verify your email or sign in with Google below so Firestore allows live Owner access.',
      };
    }
    return {
      ok: false,
      user: cred.user,
      isAuthorizedAdmin: false,
      needsEmailVerification: false,
      error: 'Access denied: this account does not have Owner Admin permissions in Firestore.',
    };
  } catch (err) {
    const formatted = formatFirebaseAuthError(err);
    return { ok: false, error: formatted.message };
  }
}

export async function resendAdminVerificationEmail(): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'No signed-in admin account found.' };
  try {
    await sendEmailVerification(user);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatFirebaseAuthError(err).message };
  }
}

export const DEFAULT_GLOBAL_SERVICE_RADIUS_KM = 100;

export interface FirestoreServiceConfigDoc {
  maxServiceRadiusKm: number;
  serviceRadiusKm?: Record<string, number>;
  updatedAtIso?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

const VALID_SERVICE_RADIUS_KEYS = new Set([
  'mart',
  'eats',
  'marketplace',
  'drive',
  'homeservices',
  'spa',
  'taxi',
  'delivery',
]);

function clampRadiusKmSafe(val: unknown, fallback = DEFAULT_GLOBAL_SERVICE_RADIUS_KM): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.max(1, Math.min(5000, Math.round(num)));
}

export function subscribeGlobalServiceConfigFromFirestore(
  onConfig: (config: FirestoreServiceConfigDoc) => void,
  onError?: (err: unknown) => void
): () => void {
  const docRef = doc(db, 'settings', 'serviceConfig');
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onConfig({ maxServiceRadiusKm: DEFAULT_GLOBAL_SERVICE_RADIUS_KM });
        return;
      }
      const d = snapshot.data() as Record<string, unknown>;
      const maxKm = clampRadiusKmSafe(d.maxServiceRadiusKm, DEFAULT_GLOBAL_SERVICE_RADIUS_KM);
      const rawMap =
        d.serviceRadiusKm && typeof d.serviceRadiusKm === 'object'
          ? (d.serviceRadiusKm as Record<string, unknown>)
          : undefined;
      const cleanMap: Record<string, number> = {};
      if (rawMap) {
        for (const [k, v] of Object.entries(rawMap)) {
          if (VALID_SERVICE_RADIUS_KEYS.has(k)) {
            cleanMap[k] = clampRadiusKmSafe(v, maxKm);
          }
        }
      }
      onConfig({
        maxServiceRadiusKm: maxKm,
        ...(Object.keys(cleanMap).length > 0 ? { serviceRadiusKm: cleanMap } : {}),
        updatedAtIso: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : undefined,
        updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
        updatedAt: d.updatedAt,
      });
    },
    (error) => {
      onError?.(error);
    }
  );
}

export async function saveGlobalServiceRadiusToFirestore(
  maxServiceRadiusKm: number,
  perServiceMap?: Record<string, number>
): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser?.uid) return false;
  const maxKm = clampRadiusKmSafe(maxServiceRadiusKm, DEFAULT_GLOBAL_SERVICE_RADIUS_KM);
  const cleanMap: Record<string, number> = {};
  if (perServiceMap) {
    for (const key of VALID_SERVICE_RADIUS_KEYS) {
      cleanMap[key] = clampRadiusKmSafe(perServiceMap[key], maxKm);
    }
  } else {
    for (const key of VALID_SERVICE_RADIUS_KEYS) {
      cleanMap[key] = maxKm;
    }
  }
  const payload: Record<string, unknown> = {
    maxServiceRadiusKm: maxKm,
    serviceRadiusKm: cleanMap,
    updatedAtIso: new Date().toISOString().slice(0, 48),
    updatedBy: (currentUser.email || currentUser.uid || 'admin').slice(0, 120),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'settings', 'serviceConfig'), payload);
    return true;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, 'settings/serviceConfig');
    } catch {
      // logged via handleFirestoreError
    }
    return false;
  }
}

export async function acceptOrderWithFirestoreTransaction(params: {
  orderId: string;
  partnerId?: string;
  partnerName?: string;
  flowStageIndex?: number;
  flowStageLabel?: string;
}): Promise<{
  ok: boolean;
  error?: string;
  skippedNotFound?: boolean;
  isConflict?: boolean;
  isTransientOrPermissionError?: boolean;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser?.uid) {
    return { ok: true, skippedNotFound: true };
  }
  const cleanOrderId = sanitizeFirestoreCloudOrderId(params.orderId);
  const bookingId = String(params.orderId || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .slice(0, 128) || cleanOrderId;
  const uid = currentUser.uid.slice(0, 128);
  const effectivePartnerId = (params.partnerId || uid).trim().slice(0, 128) || uid;
  const cleanPartnerName = (params.partnerName || '').trim().slice(0, 120);
  const nextStageIdx =
    typeof params.flowStageIndex === 'number' && Number.isInteger(params.flowStageIndex)
      ? Math.max(1, Math.min(10, params.flowStageIndex))
      : 1;
  const nextStageLabel = (params.flowStageLabel || 'Accepted').trim().slice(0, 64) || 'Accepted';
  const nowIso = new Date().toISOString().slice(0, 48);

  const orderRef = doc(db, 'orders', cleanOrderId);
  const bookingRef = doc(db, 'bookings', bookingId);

  const isOwnedByCaller = (data: Record<string, unknown>): boolean => {
    const dPartnerUid = String(data.partnerUid || '').trim();
    const dPartnerId = String(data.partnerId || '').trim();
    const dProviderId = String(data.providerId || '').trim();
    const dAcceptedBy = String(data.acceptedBy || '').trim();
    return (
      dPartnerUid === uid ||
      dPartnerId === uid ||
      dProviderId === effectivePartnerId ||
      dAcceptedBy === effectivePartnerId
    );
  };

  try {
    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutTimer = setTimeout(() => {
        const timeoutErr = new Error(`Order confirmation timed out for #${cleanOrderId}.`);
        (timeoutErr as Error & { code?: string }).code = 'deadline-exceeded';
        reject(timeoutErr);
      }, 4500);
    });

    const txResult = await Promise.race([
      runTransaction(db, async (tx) => {
        const [orderSnap, bookingSnap] = await Promise.all([tx.get(orderRef), tx.get(bookingRef)]);
        if (!orderSnap.exists() && !bookingSnap.exists()) {
          return { ok: true, skippedNotFound: true } as const;
        }

        let orderAlreadyOwnedByCaller = false;
        let bookingAlreadyOwnedByCaller = false;

        if (orderSnap.exists()) {
          const od = orderSnap.data() as Record<string, unknown>;
          const currentStatus = String(od.status || 'pending').trim().toLowerCase();
          if (currentStatus === 'expired') {
            return {
              ok: false,
              isConflict: true,
              error: `Order #${cleanOrderId} has expired and is no longer available.`,
            } as const;
          }
          if (currentStatus !== 'pending') {
            if (isOwnedByCaller(od) && currentStatus !== 'cancelled') {
              orderAlreadyOwnedByCaller = true;
            } else {
              return {
                ok: false,
                isConflict: true,
                error: `Order #${cleanOrderId} is already ${currentStatus}.`,
              } as const;
            }
          }
        }
        if (bookingSnap.exists()) {
          const bd = bookingSnap.data() as Record<string, unknown>;
          const bStatus = String(bd.status || 'pending').trim().toLowerCase();
          if (bStatus === 'expired') {
            return {
              ok: false,
              isConflict: true,
              error: `Order #${cleanOrderId} has expired and is no longer available.`,
            } as const;
          }
          if (bStatus !== 'pending') {
            if (isOwnedByCaller(bd) && bStatus !== 'cancelled') {
              bookingAlreadyOwnedByCaller = true;
            } else {
              return {
                ok: false,
                isConflict: true,
                error: `Order #${cleanOrderId} is already ${bStatus}.`,
              } as const;
            }
          }
        }

        if (orderSnap.exists() && !orderAlreadyOwnedByCaller) {
          tx.update(orderRef, {
            status: 'accepted',
            flowStageIndex: nextStageIdx,
            flowStageLabel: nextStageLabel,
            providerId: effectivePartnerId,
            partnerId: uid,
            partnerUid: uid,
            acceptedBy: effectivePartnerId,
            assignedAt: serverTimestamp(),
            updatedAtIso: nowIso,
            updatedAt: serverTimestamp(),
            ...(cleanPartnerName ? { partnerName: cleanPartnerName } : {}),
          });
        }

        if (bookingSnap.exists() && !bookingAlreadyOwnedByCaller) {
          tx.update(bookingRef, {
            status: 'accepted',
            flowStageIndex: nextStageIdx,
            flowStageLabel: nextStageLabel,
            providerId: effectivePartnerId,
            partnerId: uid,
            partnerUid: uid,
            acceptedBy: effectivePartnerId,
            assignedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            ...(cleanPartnerName ? { partnerName: cleanPartnerName.slice(0, 80) } : {}),
          });
        }

        return { ok: true } as const;
      }),
      timeoutPromise,
    ]).finally(() => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
    });

    return { ...txResult };
  } catch (error) {
    const code = String((error as { code?: unknown })?.code || '').toLowerCase();
    const isTransientOrPerm =
      code.includes('permission-denied') ||
      code.includes('unavailable') ||
      code.includes('deadline-exceeded') ||
      code.includes('aborted') ||
      code.includes('failed-precondition');
    const msg = extractFriendlyErrorMessage(
      error,
      `Could not confirm order #${cleanOrderId} right now.`
    );
    return {
      ok: false,
      isConflict: false,
      isTransientOrPermissionError: isTransientOrPerm,
      error: msg,
    };
  }
}

export async function passOrderInFirestore(params: {
  orderId: string;
  partnerAliases: string[];
}): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser?.uid) return false;
  const cleanAliases = Array.from(
    new Set(
      [currentUser.uid, ...(params.partnerAliases || [])]
        .map((id) => String(id || '').trim().slice(0, 128))
        .filter(Boolean)
    )
  ).slice(0, 12);
  if (cleanAliases.length === 0) return false;

  const cleanOrderId = sanitizeFirestoreCloudOrderId(params.orderId);
  const bookingId =
    String(params.orderId || '')
      .replace(/[^a-zA-Z0-9_\-]/g, '-')
      .slice(0, 128) || cleanOrderId;
  const nowIso = new Date().toISOString().slice(0, 48);

  let anyUpdated = false;
  try {
    const orderRef = doc(db, 'orders', cleanOrderId);
    const orderSnap = await getDoc(orderRef).catch(() => null);
    if (orderSnap?.exists()) {
      const status = String((orderSnap.data() as Record<string, unknown>).status || '').toLowerCase();
      if (status === 'pending') {
        await updateDoc(orderRef, {
          passedBy: arrayUnion(...cleanAliases),
          passedAt: serverTimestamp(),
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        });
        anyUpdated = true;
      }
    }
  } catch {
    // non-fatal if booking doc succeeds or local pass cache persists
  }

  try {
    const bookingRef = doc(db, 'bookings', bookingId);
    const bookingSnap = await getDoc(bookingRef).catch(() => null);
    if (bookingSnap?.exists()) {
      const status = String((bookingSnap.data() as Record<string, unknown>).status || '').toLowerCase();
      if (status === 'pending') {
        await updateDoc(bookingRef, {
          passedBy: arrayUnion(...cleanAliases),
          passedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        anyUpdated = true;
      }
    }
  } catch {
    // non-fatal if orders doc succeeded or local pass cache persists
  }

  return anyUpdated;
}


