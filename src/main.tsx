import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import App from './App.tsx';
import './index.css';
import { initPWAInstallCapture } from './utils/pwaInstallManager';
import { safeVibrate } from './utils/safeVibrate';

const BOOT_AUTO_RECOVER_KEY = 'sc_boot_auto_recover_once_v3';

// Clean any cache-busting query param once mounted cleanly
if (typeof window !== 'undefined') {
  try {
    const currentUrl = new URL(window.location.href);
    if (currentUrl.searchParams.has('_sc_recover') || currentUrl.searchParams.has('_sc_updated')) {
      currentUrl.searchParams.delete('_sc_recover');
      currentUrl.searchParams.delete('_sc_updated');
      window.history.replaceState(null, '', currentUrl.toString());
    }
  } catch {
    // ignore URL manipulation issues
  }
}

async function purgeCachesAndNavigate(options?: { clearStorage?: boolean }): Promise<void> {
  const clearStorage = Boolean(options?.clearStorage);
  if (clearStorage) {
    try {
      window.localStorage.clear();
      window.sessionStorage.clear();
    } catch {
      // ignore storage clear errors
    }
  }
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
    }
  } catch {
    // ignore SW unregister errors
  }
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => false)));
    }
  } catch {
    // ignore cache storage errors
  }
  try {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('_sc_recover', String(Date.now()));
    window.location.replace(nextUrl.toString());
    return;
  } catch {
    window.location.reload();
  }
}

function isStaleBundleOrChunkError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes('before initialization') ||
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('loading chunk') ||
    lower.includes('chunkloaderror')
  );
}

function tryAutoRecoverStaleBundle(reason: string): boolean {
  if (typeof window === 'undefined' || !isStaleBundleOrChunkError(reason)) return false;
  try {
    if (window.sessionStorage.getItem(BOOT_AUTO_RECOVER_KEY)) return false;
    window.sessionStorage.setItem(BOOT_AUTO_RECOVER_KEY, String(Date.now()));
  } catch {
    return false;
  }
  void purgeCachesAndNavigate({ clearStorage: false });
  return true;
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    tryAutoRecoverStaleBundle('Failed to fetch dynamically imported module');
  });
  window.addEventListener('error', (event) => {
    const msg =
      (event.error instanceof Error ? event.error.message : '') ||
      String(event.message || '');
    if (msg) {
      tryAutoRecoverStaleBundle(msg);
    }
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error ? reason.message : String(reason || '');
    if (msg) {
      tryAutoRecoverStaleBundle(msg);
    }
  });
  if (import.meta.env.DEV && 'serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) =>
        Promise.all(
          regs
            .filter((r) => {
              const scriptUrl = r.active?.scriptURL || r.waiting?.scriptURL || r.installing?.scriptURL || '';
              let scopePath = '';
              try {
                scopePath = new URL(r.scope).pathname;
              } catch {
                scopePath = '';
              }
              return scriptUrl.includes('dev-sw.js') || (scriptUrl.includes('/push-sw.js') && scopePath === '/');
            })
            .map((r) => r.unregister().catch(() => false))
        )
      )
      .catch(() => undefined);
  }
}

try {
  initPWAInstallCapture();
} catch {
  // ignore PWA install capture errors during restricted startup
}

function StartupLoadingFallback({ message = 'Loading Smart Choice Services...' }: { message?: string }) {
  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 gap-4">
      <div className="w-10 h-10 rounded-full border-3 border-orange-500 border-t-transparent animate-spin" />
      <div className="text-center space-y-1">
        <h1 className="text-sm font-extrabold tracking-wide text-white">SMART CHOICE SERVICES</h1>
        <p className="text-xs text-slate-300">{message}</p>
      </div>
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  isRecovering: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, isRecovering: false, errorMessage: '' };
  private recoverTimer: number | null = null;

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const errorMessage =
      error instanceof Error ? error.message : String(error || 'Unexpected error');
    let shouldAutoRecover = false;
    if (isStaleBundleOrChunkError(errorMessage)) {
      try {
        const alreadyTried = window.sessionStorage.getItem(BOOT_AUTO_RECOVER_KEY);
        if (!alreadyTried) {
          shouldAutoRecover = true;
        }
      } catch {
        shouldAutoRecover = false;
      }
    }
    return {
      hasError: true,
      isRecovering: shouldAutoRecover,
      errorMessage,
    };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('App render error caught by boundary:', error, info.componentStack);
    if (!this.state.isRecovering) return;
    try {
      window.sessionStorage.setItem(BOOT_AUTO_RECOVER_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    this.recoverTimer = window.setTimeout(() => {
      this.setState({ isRecovering: false });
    }, 3500);
    void purgeCachesAndNavigate({ clearStorage: false });
  }

  componentWillUnmount(): void {
    if (this.recoverTimer !== null) {
      window.clearTimeout(this.recoverTimer);
    }
  }

  handleReload = (): void => {
    this.setState({ hasError: false, isRecovering: false, errorMessage: '' });
  };

  handleResetAndOpen = (): void => {
    this.setState({ isRecovering: true });
    this.recoverTimer = window.setTimeout(() => {
      this.setState({ isRecovering: false });
    }, 4000);
    void purgeCachesAndNavigate({ clearStorage: true });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.state.isRecovering) {
        return <StartupLoadingFallback message="Restoring app session, please wait..." />;
      }
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-orange-100 text-orange-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-[26px]">refresh</span>
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-slate-900">SMART CHOICE SERVICES</h1>
              <p className="text-xs text-slate-600">
                A temporary loading issue occurred. Tap Retry or Reset Cache to open the app cleanly.
              </p>
              {this.state.errorMessage && (
                <p className="text-[11px] font-mono text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 break-words mt-2">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
              >
                Retry App
              </button>
              <button
                type="button"
                onClick={this.handleResetAndOpen}
                className="flex-1 py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Reset Cache &amp; Open
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Tier 1: Google Maps JavaScript API auth & quota error detection
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  (window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded = true;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    (window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded = true;
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

function initGlobalButtonPressFeedback() {
  if (typeof document === 'undefined') return;
  const PRESS_SELECTOR =
    'button, [role="button"], input[type="submit"], input[type="button"], label.cursor-pointer, .sc-action-btn, .sc-pressable';
  let activeEl: HTMLElement | null = null;
  let pressedAt = 0;
  let releaseTimer: number | null = null;

  const isDisabled = (el: HTMLElement) =>
    (el as HTMLButtonElement).disabled === true ||
    el.getAttribute('aria-disabled') === 'true' ||
    el.classList.contains('no-press-effect');

  const clearActive = (immediate = false) => {
    const target = activeEl;
    if (!target) return;
    if (releaseTimer !== null) {
      window.clearTimeout(releaseTimer);
      releaseTimer = null;
    }
    const elapsed = Date.now() - pressedAt;
    const delay = immediate ? 0 : Math.max(0, 130 - elapsed);
    if (delay === 0) {
      target.classList.remove('sc-btn-pressed');
      if (activeEl === target) activeEl = null;
    } else {
      releaseTimer = window.setTimeout(() => {
        target.classList.remove('sc-btn-pressed');
        if (activeEl === target) activeEl = null;
        releaseTimer = null;
      }, delay);
    }
  };

  const handlePressStart = (ev: Event) => {
    const rawTarget = ev.target as HTMLElement | null;
    if (!rawTarget || typeof rawTarget.closest !== 'function') return;
    const btn = rawTarget.closest(PRESS_SELECTOR) as HTMLElement | null;
    if (!btn || isDisabled(btn)) return;

    if (activeEl && activeEl !== btn) {
      activeEl.classList.remove('sc-btn-pressed');
    }
    if (releaseTimer !== null) {
      window.clearTimeout(releaseTimer);
      releaseTimer = null;
    }
    activeEl = btn;
    pressedAt = Date.now();
    btn.classList.add('sc-btn-pressed');

    if (ev.type === 'touchstart' || (ev as PointerEvent).pointerType === 'touch') {
      safeVibrate(12);
    }
  };

  document.addEventListener('pointerdown', handlePressStart, { capture: true, passive: true });
  document.addEventListener('touchstart', handlePressStart, { capture: true, passive: true });
  document.addEventListener('pointerup', () => clearActive(false), { capture: true, passive: true });
  document.addEventListener('pointercancel', () => clearActive(true), { capture: true, passive: true });
  document.addEventListener('touchend', () => clearActive(false), { capture: true, passive: true });
  document.addEventListener('touchcancel', () => clearActive(true), { capture: true, passive: true });
  window.addEventListener('blur', () => clearActive(true));
}

try {
  initGlobalButtonPressFeedback();
} catch {
  // ignore setup failure in restricted environments
}

const rootEl = document.getElementById('root');
if (rootEl) {
  try {
    createRoot(rootEl).render(
      <AppErrorBoundary>
        <Suspense fallback={<StartupLoadingFallback />}>
          <App />
        </Suspense>
      </AppErrorBoundary>
    );
  } catch {
    rootEl.innerHTML =
      '<div style="min-height:100vh;background:#020617;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:sans-serif;gap:12px;"><div style="width:36px;height:36px;border:3px solid #f97316;border-top-color:transparent;border-radius:9999px;animation:spin 1s linear infinite;"></div><div style="font-size:13px;font-weight:700;">Loading Smart Choice Services...</div></div>';
  }
}
