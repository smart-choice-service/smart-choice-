import { useEffect, useState } from 'react';
import { playIphoneBellSound } from './notificationSound';
import { safeVibrate } from './safeVibrate';

const WAKE_LOCK_PREF_KEY = 'sc_partner_wakelock_enabled_v1';

export interface PartnerPushReadinessState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  endpoint: string | null;
  isStandalone: boolean;
  wakeLockSupported: boolean;
  wakeLockEnabled: boolean;
  wakeLockActive: boolean;
  syncing: boolean;
  lastSyncedAt: number | null;
  lastError: string | null;
}

let cachedVapidPublicKey: string | null = null;
let activeWakeLockSentinel: WakeLockSentinel | null = null;
let wakeLockDesiredActive = false;
let swBridgeInitialized = false;
const listeners = new Set<() => void>();

function readWakeLockPref(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(WAKE_LOCK_PREF_KEY);
    if (raw === 'false' || raw === '0') return false;
    return true;
  } catch {
    return true;
  }
}

let currentState: PartnerPushReadinessState = {
  supported:
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window,
  permission:
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  subscribed: false,
  endpoint: null,
  isStandalone:
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true),
  wakeLockSupported: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
  wakeLockEnabled: readWakeLockPref(),
  wakeLockActive: false,
  syncing: false,
  lastSyncedAt: null,
  lastError: null,
};

function updateState(patch: Partial<PartnerPushReadinessState>): void {
  currentState = { ...currentState, ...patch };
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getPartnerPushReadinessSnapshot(): PartnerPushReadinessState {
  if (typeof window !== 'undefined') {
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (perm !== currentState.permission || standalone !== currentState.isStandalone) {
      currentState = {
        ...currentState,
        permission: perm,
        isStandalone: standalone,
      };
    }
  }
  return currentState;
}

export function usePartnerPushReadiness(): PartnerPushReadinessState {
  const [snap, setSnap] = useState<PartnerPushReadinessState>(() =>
    getPartnerPushReadinessSnapshot()
  );

  useEffect(() => {
    const refresh = () => setSnap(getPartnerPushReadinessSnapshot());
    listeners.add(refresh);
    refresh();
    return () => {
      listeners.delete(refresh);
    };
  }, []);

  return snap;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function fetchVapidPublicKey(): Promise<string> {
  if (cachedVapidPublicKey) return cachedVapidPublicKey;
  const res = await fetch('/api/push/vapid-public-key');
  if (!res.ok) {
    throw new Error('Failed to load Web Push server key.');
  }
  const data = (await res.json()) as { ok?: boolean; publicKey?: string };
  if (!data?.publicKey) {
    throw new Error('Server did not return VAPID public key.');
  }
  cachedVapidPublicKey = data.publicKey;
  return cachedVapidPublicKey;
}

async function waitForRegistrationActive(
  reg: ServiceWorkerRegistration,
  timeoutMs = 4000
): Promise<ServiceWorkerRegistration> {
  if (reg.active) return reg;
  const worker = reg.installing || reg.waiting;
  if (!worker) return reg;
  await Promise.race([
    new Promise<void>((resolve) => {
      const onState = () => {
        if (worker.state === 'activated' || worker.state === 'redundant') {
          worker.removeEventListener('statechange', onState);
          resolve();
        }
      };
      worker.addEventListener('statechange', onState);
    }),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
  return reg;
}

async function getOrRegisterPushServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service Worker not supported in this browser.');
  }
  const existingRootReg = await navigator.serviceWorker.getRegistration('/');
  if (existingRootReg) {
    if (existingRootReg.active) return existingRootReg;
    const readyExisting = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    if (readyExisting) return readyExisting;
  }

  // Prefer the full PWA service worker (/sw.js) in production so offline caching stays active;
  // only fall back to /push-sw.js under its own /push-sw/ scope if /sw.js is unavailable (e.g. dev mode).
  try {
    const swCheck = await fetch('/sw.js', { method: 'HEAD' });
    const ct = swCheck.headers.get('content-type') || '';
    if (swCheck.ok && !ct.includes('text/html')) {
      const pwaReg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      return await waitForRegistrationActive(pwaReg);
    }
  } catch {
    // ignore /sw.js probe failure and try /push-sw.js
  }

  const existingPushReg = await navigator.serviceWorker.getRegistration('/push-sw/');
  if (existingPushReg?.active) {
    return existingPushReg;
  }
  const fallbackReg = await navigator.serviceWorker.register('/push-sw.js', {
    scope: '/push-sw/',
  });
  return await waitForRegistrationActive(fallbackReg);
}

export interface PartnerPushSyncParams {
  partnerId: string;
  partnerAliases?: string[];
  partnerUid?: string;
  serviceId: string;
  countryCode?: string;
  vehicleType?: string;
  city?: string;
  lat?: number;
  lng?: number;
  isOnline: boolean;
  approvalStatus?: string;
  soundEnabled?: boolean;
  requestPermissionIfDefault?: boolean;
}

export async function syncPartnerWebPushSubscription(
  params: PartnerPushSyncParams
): Promise<{ ok: boolean; subscribed: boolean; error?: string }> {
  if (typeof window === 'undefined') return { ok: false, subscribed: false };
  const supported =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) {
    updateState({
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      lastError: 'Push notifications are not supported in this browser.',
    });
    return { ok: false, subscribed: false, error: 'Unsupported browser' };
  }

  updateState({ syncing: true, lastError: null, permission: Notification.permission });

  try {
    let perm = Notification.permission;
    if (perm === 'default' && params.requestPermissionIfDefault) {
      perm = await Notification.requestPermission();
      updateState({ permission: perm });
    }
    if (perm !== 'granted') {
      updateState({
        syncing: false,
        subscribed: false,
        permission: perm,
        lastError:
          perm === 'denied'
            ? 'Notification permission is blocked in browser/phone settings.'
            : 'Allow notifications so orders wake your phone even when screen is off.',
      });
      return { ok: false, subscribed: false, error: 'Permission not granted' };
    }

    const reg = await getOrRegisterPushServiceWorker();
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      const publicKey = await fetchVapidPublicKey();
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const subJson = subscription.toJSON();
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subJson,
        partnerId: params.partnerId,
        partnerAliases: params.partnerAliases || [params.partnerId],
        partnerUid: params.partnerUid,
        serviceId: params.serviceId,
        countryCode: params.countryCode || 'AE',
        vehicleType: params.vehicleType,
        city: params.city,
        lat: params.lat,
        lng: params.lng,
        isOnline: params.isOnline,
        approvalStatus: params.approvalStatus || 'approved',
        soundEnabled: params.soundEnabled !== false,
      }),
    });

    if (!res.ok) {
      throw new Error('Failed to sync push subscription with server.');
    }

    updateState({
      supported: true,
      permission: 'granted',
      subscribed: true,
      endpoint: subscription.endpoint,
      syncing: false,
      lastSyncedAt: Date.now(),
      lastError: null,
    });
    return { ok: true, subscribed: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err || 'Push registration failed');
    updateState({
      syncing: false,
      lastError: message,
    });
    return { ok: false, subscribed: false, error: message };
  }
}

export async function markPartnerPushOfflineOnServer(partnerId?: string): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    let endpoint = currentState.endpoint;
    if (!endpoint && 'serviceWorker' in navigator) {
      const reg =
        (await navigator.serviceWorker.getRegistration('/')) ||
        (await navigator.serviceWorker.getRegistration('/push-sw/'));
      const sub = await reg?.pushManager?.getSubscription();
      endpoint = sub?.endpoint || null;
    }
    if (!endpoint && !partnerId) return;
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint, partnerId }),
    });
  } catch {
    // non-fatal
  }
}

export async function triggerTestLockScreenPush(
  params: PartnerPushSyncParams & { delayMs?: number }
): Promise<{ ok: boolean; scheduledInMs?: number; error?: string }> {
  const syncRes = await syncPartnerWebPushSubscription({
    ...params,
    isOnline: true,
    requestPermissionIfDefault: true,
  });
  if (!syncRes.ok) {
    return { ok: false, error: syncRes.error || 'Enable Notification permission first.' };
  }
  try {
    const endpoint = currentState.endpoint;
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint,
        partnerId: params.partnerId,
        delayMs: params.delayMs ?? 5000,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      scheduledInMs?: number;
      error?: string;
    } | null;
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Failed to schedule test push.' };
    }
    return { ok: true, scheduledInMs: data.scheduledInMs ?? params.delayMs ?? 5000 };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export function notifyServerHighPriorityOrderPush(order: Record<string, unknown>): void {
  if (typeof window === 'undefined' || !order?.id) return;
  fetch('/api/push/notify-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ order }),
  }).catch(() => {
    // non-fatal push trigger
  });
}

async function acquireWakeLockNow(): Promise<void> {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
    updateState({ wakeLockSupported: false, wakeLockActive: false });
    return;
  }
  if (!wakeLockDesiredActive || !currentState.wakeLockEnabled) return;
  if (document.visibilityState !== 'visible') return;
  if (activeWakeLockSentinel && !activeWakeLockSentinel.released) {
    updateState({ wakeLockActive: true });
    return;
  }
  try {
    const sentinel = await navigator.wakeLock.request('screen');
    activeWakeLockSentinel = sentinel;
    updateState({ wakeLockActive: true });
    sentinel.addEventListener('release', () => {
      if (activeWakeLockSentinel === sentinel) {
        activeWakeLockSentinel = null;
      }
      updateState({ wakeLockActive: false });
    });
  } catch {
    updateState({ wakeLockActive: false });
  }
}

async function releaseWakeLockNow(): Promise<void> {
  try {
    if (activeWakeLockSentinel && !activeWakeLockSentinel.released) {
      await activeWakeLockSentinel.release();
    }
  } catch {
    // ignore release error
  } finally {
    activeWakeLockSentinel = null;
    updateState({ wakeLockActive: false });
  }
}

export function setPartnerWakeLockPreference(enabled: boolean): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(WAKE_LOCK_PREF_KEY, enabled ? 'true' : 'false');
    } catch {
      // ignore storage error
    }
  }
  updateState({ wakeLockEnabled: enabled });
  if (enabled && wakeLockDesiredActive) {
    void acquireWakeLockNow();
  } else {
    void releaseWakeLockNow();
  }
}

export function syncPartnerScreenWakeLock(shouldKeepAwake: boolean): void {
  wakeLockDesiredActive = shouldKeepAwake;
  if (shouldKeepAwake && currentState.wakeLockEnabled) {
    void acquireWakeLockNow();
  } else {
    void releaseWakeLockNow();
  }
}

export function initServiceWorkerPushBridge(onHydrateOrders?: () => void): () => void {
  if (typeof window === 'undefined' || swBridgeInitialized) return () => {};
  swBridgeInitialized = true;

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      if (wakeLockDesiredActive && currentState.wakeLockEnabled) {
        void acquireWakeLockNow();
      }
      if ('Notification' in window) {
        updateState({ permission: Notification.permission });
      }
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const onSwMessage = (event: MessageEvent) => {
    const msg = event.data as
      | {
          type?: string;
          payload?: { orderId?: string; serviceId?: string; soundEnabled?: boolean };
          orderId?: string;
          serviceId?: string;
          action?: string;
        }
      | undefined;
    if (!msg?.type) return;

    if (msg.type === 'NEW_ORDER_PUSH') {
      const oid = String(msg.payload?.orderId || `push-${Date.now()}`);
      if (msg.payload?.soundEnabled !== false) {
        safeVibrate([400, 140, 400, 140, 500]);
        playIphoneBellSound({ bypassDebounce: true, orderId: oid });
      }
      onHydrateOrders?.();
      window.dispatchEvent(new CustomEvent('sc-new-order-push-received', { detail: msg.payload }));
    } else if (msg.type === 'OPEN_PARTNER_ORDER_FROM_PUSH') {
      safeVibrate(80);
      onHydrateOrders?.();
      window.dispatchEvent(
        new CustomEvent('sc-open-partner-order-from-push', {
          detail: {
            orderId: msg.orderId,
            serviceId: msg.serviceId,
            action: msg.action || 'open',
          },
        })
      );
    }
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', onSwMessage);
  }

  return () => {
    swBridgeInitialized = false;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    }
  };
}
