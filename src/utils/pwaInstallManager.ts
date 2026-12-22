import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PWAInstallSnapshot {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
}

let initialized = false;
const listeners = new Set<() => void>();

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    if (nav.standalone === true) return true;
    if (window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.matchMedia('(display-mode: fullscreen)').matches) return true;
    if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) {
      return true;
    }
  } catch {
    // ignore media query issues
  }
  return false;
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isTouchMac =
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;
  return /iphone|ipad|ipod/.test(ua) || isTouchMac;
}

function detectAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  return /android/i.test(window.navigator.userAgent);
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

let state: PWAInstallSnapshot = {
  deferredPrompt: null,
  isInstalled: detectStandalone(),
  isIOS: detectIOS(),
  isAndroid: detectAndroid(),
  isInIframe: detectInIframe(),
};

function notify(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  });
}

function updateSnapshot(patch: Partial<PWAInstallSnapshot>): void {
  state = { ...state, ...patch };
  notify();
}

export function initPWAInstallCapture(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  updateSnapshot({
    isInstalled: detectStandalone(),
    isIOS: detectIOS(),
    isAndroid: detectAndroid(),
    isInIframe: detectInIframe(),
  });

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    updateSnapshot({
      deferredPrompt: e as BeforeInstallPromptEvent,
      isInstalled: detectStandalone(),
    });
  });

  window.addEventListener('appinstalled', () => {
    updateSnapshot({
      deferredPrompt: null,
      isInstalled: true,
    });
  });

  try {
    const mq = window.matchMedia('(display-mode: standalone)');
    const onModeChange = () => {
      updateSnapshot({ isInstalled: detectStandalone() });
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onModeChange);
    }
  } catch {
    // ignore matchMedia listener issues
  }
}

export function getPWAInstallSnapshot(): PWAInstallSnapshot {
  if (typeof window !== 'undefined') {
    const standaloneNow = detectStandalone();
    if (standaloneNow && !state.isInstalled) {
      state = { ...state, isInstalled: true, deferredPrompt: null };
    }
  }
  return state;
}

export async function triggerNativePWAInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const promptEvt = state.deferredPrompt;
  if (!promptEvt) return 'unavailable';
  try {
    await promptEvt.prompt();
    const { outcome } = await promptEvt.userChoice;
    if (outcome === 'accepted') {
      updateSnapshot({ deferredPrompt: null, isInstalled: true });
      return 'accepted';
    }
    updateSnapshot({ deferredPrompt: null });
    return 'dismissed';
  } catch {
    return 'unavailable';
  }
}

export function usePWAInstall() {
  const [snap, setSnap] = useState<PWAInstallSnapshot>(() => {
    initPWAInstallCapture();
    return getPWAInstallSnapshot();
  });

  useEffect(() => {
    initPWAInstallCapture();
    const refresh = () => setSnap(getPWAInstallSnapshot());
    listeners.add(refresh);
    refresh();
    return () => {
      listeners.delete(refresh);
    };
  }, []);

  const install = useCallback(async () => {
    const res = await triggerNativePWAInstall();
    return res === 'accepted';
  }, []);

  return {
    isInstallable: Boolean(snap.deferredPrompt),
    isInstalled: snap.isInstalled,
    isIOS: snap.isIOS,
    isAndroid: snap.isAndroid,
    isInIframe: snap.isInIframe,
    install,
    triggerNativeInstall: triggerNativePWAInstall,
  };
}
