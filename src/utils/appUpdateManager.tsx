import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { subscribeSseEvents, subscribeSseReconnect } from './sharedSseClient';

export type UpdateTargetRole = 'all' | 'customer' | 'partner';

export interface ServerAppReleaseMeta {
  releaseId: string;
  versionLabel: string;
  title: string;
  message: string;
  targetRole: UpdateTargetRole;
  publishedAt: string;
}

export interface ServerAppBuildInfo {
  ok?: boolean;
  appVersion?: string;
  codeFingerprint?: string;
  buildSignature?: string;
  entryScript?: string;
  release?: ServerAppReleaseMeta | null;
  checkedAt?: string;
}

export interface ActiveAppUpdateInfo {
  signature: string;
  versionLabel: string;
  title: string;
  message: string;
  targetRole: UpdateTargetRole;
  publishedAt?: string;
  releaseId?: string;
  source: 'sw' | 'build' | 'release';
}

interface AppUpdateContextValue {
  isOnline: boolean;
  hasUpdate: boolean;
  isApplyingUpdate: boolean;
  updateInfo: ActiveAppUpdateInfo | null;
  serverInfo: ServerAppBuildInfo | null;
  justUpdatedVersion: string | null;
  dismissJustUpdatedToast: () => void;
  applyAppUpdate: () => Promise<void>;
  snoozeCurrentUpdate: () => void;
  checkForUpdatesNow: () => Promise<void>;
  isUpdateVisibleForRole: (activeRole?: 'customer' | 'partner' | null) => boolean;
}

const APPLIED_RELEASE_STORAGE_KEY = 'sc_applied_release_id_v1';
const LAST_UPDATED_FP_STORAGE_KEY = 'sc_last_updated_fp_v1';
const SNOOZED_SIG_SESSION_KEY = 'sc_update_snoozed_sig_v1';
const JUST_UPDATED_SESSION_KEY = 'sc_just_updated_version_v1';

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null);

function getRunningDomEntryScript(): string {
  if (typeof document === 'undefined') return '';
  const scripts = Array.from(document.querySelectorAll('script[type="module"][src]'));
  for (const s of scripts) {
    const src = s.getAttribute('src') || '';
    if (src.includes('/assets/')) return src;
  }
  return '';
}

function readLocalStorageSafe(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeLocalStorageSafe(key: string, val: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, val);
  } catch {
    // ignore storage quota errors
  }
}

function readSessionStorageSafe(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeSessionStorageSafe(key: string, val: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, val);
  } catch {
    // ignore
  }
}

function removeSessionStorageSafe(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function AppUpdateProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [serverInfo, setServerInfo] = useState<ServerAppBuildInfo | null>(null);
  const [buildMismatchDetected, setBuildMismatchDetected] = useState(false);
  const [snoozedSig, setSnoozedSig] = useState<string>(() =>
    readSessionStorageSafe(SNOOZED_SIG_SESSION_KEY)
  );
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  const [justUpdatedVersion, setJustUpdatedVersion] = useState<string | null>(() => {
    const val = readSessionStorageSafe(JUST_UPDATED_SESSION_KEY);
    if (val) {
      removeSessionStorageSafe(JUST_UPDATED_SESSION_KEY);
      return val;
    }
    return null;
  });

  const initialCodeFingerprintRef = useRef<string | null>(null);
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const swIntervalRef = useRef<number | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const applyingRef = useRef(false);

  const {
    needRefresh: [swNeedRefresh, setSwNeedRefresh],
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      swRegistrationRef.current = registration;
      if (registration.waiting) {
        setSwNeedRefresh(true);
      }
      if (swIntervalRef.current !== null) {
        window.clearInterval(swIntervalRef.current);
      }
      const runSwCheck = () => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        registration.update().catch(() => {});
      };
      swIntervalRef.current = window.setInterval(runSwCheck, 2 * 60 * 1000);
    },
    onRegisterError(error: unknown) {
      console.warn('[PWA] Service Worker registration warning:', error);
    },
  });

  useEffect(() => {
    return () => {
      if (swIntervalRef.current !== null) {
        window.clearInterval(swIntervalRef.current);
        swIntervalRef.current = null;
      }
    };
  }, []);

  const processServerBuildInfo = useCallback((incoming: ServerAppBuildInfo | null) => {
    if (!incoming || typeof incoming !== 'object') return;
    setServerInfo(incoming);

    const fp = String(incoming.codeFingerprint || '').trim();
    const serverEntry = String(incoming.entryScript || '').trim();
    const domEntry = getRunningDomEntryScript();

    // Production cached index.html mismatch vs live server dist/index.html
    if (serverEntry && domEntry && serverEntry !== domEntry) {
      setBuildMismatchDetected(true);
    }

    if (fp) {
      if (initialCodeFingerprintRef.current === null) {
        initialCodeFingerprintRef.current = fp;
      } else if (fp !== initialCodeFingerprintRef.current) {
        setBuildMismatchDetected(true);
      }
    }
  }, []);

  const checkForUpdatesNow = useCallback(async () => {
    if (typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const now = Date.now();
    if (now - lastCheckAtRef.current < 4000) return;
    lastCheckAtRef.current = now;

    if (swRegistrationRef.current) {
      swRegistrationRef.current.update().catch(() => {});
    }

    try {
      const res = await fetch('/api/app-version', {
        cache: 'no-store',
        credentials: 'include',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as ServerAppBuildInfo | null;
      processServerBuildInfo(data);
    } catch {
      // ignore transient offline/network error
    }
  }, [processServerBuildInfo]);

  useEffect(() => {
    const goOnline = () => {
      setIsOnline(true);
      void checkForUpdatesNow();
    };
    const goOffline = () => setIsOnline(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdatesNow();
      }
    };
    const onFocus = () => {
      void checkForUpdatesNow();
    };

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    void checkForUpdatesNow();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdatesNow();
      }
    }, 45_000);

    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [checkForUpdatesNow]);

  useEffect(() => {
    const unsubEvents = subscribeSseEvents({
      connected: (ev) => {
        try {
          const data = JSON.parse(String(ev.data || '{}')) as ServerAppBuildInfo;
          if (data.codeFingerprint || data.release !== undefined) {
            processServerBuildInfo(data);
          }
        } catch {
          // ignore
        }
      },
      'app:update-available': (ev) => {
        try {
          const data = JSON.parse(String(ev.data || '{}')) as ServerAppBuildInfo;
          processServerBuildInfo(data);
          setSnoozedSig('');
          removeSessionStorageSafe(SNOOZED_SIG_SESSION_KEY);
        } catch {
          void checkForUpdatesNow();
        }
      },
      'app:update-cleared': (ev) => {
        try {
          const data = JSON.parse(String(ev.data || '{}')) as ServerAppBuildInfo;
          setServerInfo(data);
        } catch {
          void checkForUpdatesNow();
        }
      },
    });

    const unsubReconnect = subscribeSseReconnect(({ isReconnect }) => {
      if (isReconnect) {
        void checkForUpdatesNow();
      }
    });

    return () => {
      unsubEvents();
      unsubReconnect();
    };
  }, [checkForUpdatesNow, processServerBuildInfo]);

  const updateInfo = useMemo<ActiveAppUpdateInfo | null>(() => {
    const release = serverInfo?.release || null;
    const appliedReleaseId = readLocalStorageSafe(APPLIED_RELEASE_STORAGE_KEY);
    const hasUnappliedRelease = Boolean(
      release && release.releaseId && release.releaseId !== appliedReleaseId
    );

    if (hasUnappliedRelease && release) {
      const sig = `rel:${release.releaseId}:${serverInfo?.codeFingerprint || ''}:${swNeedRefresh ? '1' : '0'}`;
      if (snoozedSig === sig) return null;
      return {
        signature: sig,
        versionLabel: release.versionLabel || serverInfo?.appVersion || 'Latest',
        title: release.title || 'New App Update Available',
        message:
          release.message ||
          'A newer version of Smart Choice is ready. Tap Update Now for the latest features & fixes.',
        targetRole: release.targetRole || 'all',
        publishedAt: release.publishedAt,
        releaseId: release.releaseId,
        source: 'release',
      };
    }

    if (swNeedRefresh) {
      const fp = serverInfo?.codeFingerprint || 'sw';
      const sig = `sw:${fp}`;
      if (snoozedSig === sig) return null;
      return {
        signature: sig,
        versionLabel: serverInfo?.appVersion || 'Latest',
        title: 'New App Update Available',
        message: 'A new app version is ready. Tap Update Now to load the latest updates.',
        targetRole: 'all',
        publishedAt: serverInfo?.checkedAt,
        source: 'sw',
      };
    }

    if (buildMismatchDetected && serverInfo?.codeFingerprint) {
      const lastUpdatedFp = readLocalStorageSafe(LAST_UPDATED_FP_STORAGE_KEY);
      // Guard against edge-case same-fingerprint repeats in same session
      if (lastUpdatedFp && lastUpdatedFp === serverInfo.codeFingerprint && !getRunningDomEntryScript()) {
        return null;
      }
      const sig = `build:${serverInfo.codeFingerprint}`;
      if (snoozedSig === sig) return null;
      return {
        signature: sig,
        versionLabel: serverInfo.appVersion || 'Latest',
        title: 'New App Update Available',
        message: 'New features and improvements have been deployed. Tap Update Now to refresh.',
        targetRole: 'all',
        publishedAt: serverInfo.checkedAt,
        source: 'build',
      };
    }

    return null;
  }, [buildMismatchDetected, serverInfo, snoozedSig, swNeedRefresh]);

  const isUpdateVisibleForRole = useCallback(
    (activeRole?: 'customer' | 'partner' | null) => {
      if (!updateInfo) return false;
      if (updateInfo.targetRole === 'all') return true;
      if (updateInfo.targetRole === 'partner') {
        return activeRole === 'partner';
      }
      if (updateInfo.targetRole === 'customer') {
        return activeRole !== 'partner';
      }
      return true;
    },
    [updateInfo]
  );

  const snoozeCurrentUpdate = useCallback(() => {
    if (!updateInfo) return;
    setSnoozedSig(updateInfo.signature);
    writeSessionStorageSafe(SNOOZED_SIG_SESSION_KEY, updateInfo.signature);
    if (swNeedRefresh) {
      setSwNeedRefresh(false);
    }
  }, [setSwNeedRefresh, swNeedRefresh, updateInfo]);

  const applyAppUpdate = useCallback(async () => {
    if (applyingRef.current || isApplyingUpdate) return;
    applyingRef.current = true;
    setIsApplyingUpdate(true);

    const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
      Promise.race([
        promise.catch(() => fallback),
        new Promise<T>((resolve) => window.setTimeout(() => resolve(fallback), ms)),
      ]);

    // Ensure button never freezes in disabled state if navigation is somehow interrupted
    const unlockTimer = window.setTimeout(() => {
      applyingRef.current = false;
      setIsApplyingUpdate(false);
    }, 4500);

    try {
      // Refresh /api/app-version quickly so releaseId & codeFingerprint recorded before reload are exact
      let latestServer = serverInfo;
      try {
        const res = await withTimeout(
          fetch('/api/app-version', {
            cache: 'no-store',
            credentials: 'include',
            headers: { 'Cache-Control': 'no-cache' },
          }),
          700,
          null as Response | null
        );
        if (res && res.ok) {
          const parsed = (await res.json().catch(() => null)) as ServerAppBuildInfo | null;
          if (parsed && typeof parsed === 'object') {
            latestServer = parsed;
          }
        }
      } catch {
        // continue with known serverInfo
      }

      if (latestServer?.release?.releaseId) {
        writeLocalStorageSafe(APPLIED_RELEASE_STORAGE_KEY, latestServer.release.releaseId);
      }
      if (latestServer?.codeFingerprint) {
        writeLocalStorageSafe(LAST_UPDATED_FP_STORAGE_KEY, latestServer.codeFingerprint);
      }
      removeSessionStorageSafe(SNOOZED_SIG_SESSION_KEY);
      writeSessionStorageSafe(
        JUST_UPDATED_SESSION_KEY,
        updateInfo?.versionLabel || latestServer?.appVersion || 'Latest'
      );

      // 1) Activate any waiting SW & unregister stale root '/' SWs so reload cannot serve cached old HTML
      if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
        const regs = await withTimeout(navigator.serviceWorker.getRegistrations(), 700, []);
        await withTimeout(
          Promise.all(
            regs.map(async (r) => {
              try {
                if (r.waiting) {
                  r.waiting.postMessage({ type: 'SKIP_WAITING' });
                }
              } catch {
                // ignore postMessage errors
              }
              try {
                const scopePath = new URL(r.scope).pathname;
                if (scopePath === '/') {
                  await r.unregister().catch(() => false);
                }
              } catch {
                // ignore unregister errors
              }
            })
          ),
          800,
          undefined
        );
      }

      // 2) Purge old caches after root SWs are unregistered so Workbox cannot re-serve stale bundle
      if ('caches' in window && window.caches?.keys) {
        const keys = await withTimeout(window.caches.keys(), 600, [] as string[]);
        await withTimeout(
          Promise.all(keys.map((k) => window.caches.delete(k).catch(() => false))),
          700,
          undefined
        );
      }

      // 3) Bypass HTTP cache for entry document before navigating
      await withTimeout(
        fetch(window.location.pathname || '/', {
          method: 'GET',
          cache: 'reload',
          credentials: 'include',
        }).catch(() => null),
        600,
        null
      );
    } finally {
      // Perform a single cache-busted reload, with hard reload backup in standalone PWAs/WebViews
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete('_sc_recover');
        nextUrl.searchParams.set('_sc_updated', String(Date.now()).slice(-7));
        window.setTimeout(() => {
          try {
            window.location.reload();
          } catch {
            // ignore
          }
        }, 1500);
        window.location.replace(nextUrl.toString());
      } catch {
        window.location.reload();
      }
    }
  }, [isApplyingUpdate, serverInfo, updateInfo]);

  const dismissJustUpdatedToast = useCallback(() => {
    setJustUpdatedVersion(null);
  }, []);

  const value = useMemo<AppUpdateContextValue>(
    () => ({
      isOnline,
      hasUpdate: Boolean(updateInfo),
      isApplyingUpdate,
      updateInfo,
      serverInfo,
      justUpdatedVersion,
      dismissJustUpdatedToast,
      applyAppUpdate,
      snoozeCurrentUpdate,
      checkForUpdatesNow,
      isUpdateVisibleForRole,
    }),
    [
      applyAppUpdate,
      checkForUpdatesNow,
      dismissJustUpdatedToast,
      isApplyingUpdate,
      isOnline,
      isUpdateVisibleForRole,
      justUpdatedVersion,
      serverInfo,
      snoozeCurrentUpdate,
      updateInfo,
    ]
  );

  return <AppUpdateContext.Provider value={value}>{children}</AppUpdateContext.Provider>;
}

export function useAppUpdate(): AppUpdateContextValue {
  const ctx = useContext(AppUpdateContext);
  if (!ctx) {
    return {
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      hasUpdate: false,
      isApplyingUpdate: false,
      updateInfo: null,
      serverInfo: null,
      justUpdatedVersion: null,
      dismissJustUpdatedToast: () => {},
      applyAppUpdate: async () => {},
      snoozeCurrentUpdate: () => {},
      checkForUpdatesNow: async () => {},
      isUpdateVisibleForRole: () => false,
    };
  }
  return ctx;
}
