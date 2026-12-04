import { Component, type ErrorInfo, type ReactNode } from 'react';
import {createRoot} from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import App from './App.tsx';
import './index.css';
import { safeVibrate } from './utils/safeVibrate';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : String(error || 'Unexpected error'),
    };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('App render error caught by boundary:', error, info.componentStack);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  handleResetAndOpen = (): void => {
    try {
      window.localStorage.clear();
      window.sessionStorage.clear();
    } catch {
      // ignore storage access issues
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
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
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}
