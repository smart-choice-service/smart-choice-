import { useEffect, useState } from 'react';
import { useAppUpdate } from '../utils/appUpdateManager';
import { usePWAInstall } from '../utils/pwaInstallManager';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PWAInstallModal({ isOpen, onClose }: PWAInstallModalProps) {
  const { isInstallable, isIOS, isInIframe, triggerNativeInstall } = usePWAInstall();
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const currentUrl =
    typeof window !== 'undefined' ? window.location.origin + '/' : '/';

  const handleCopyUrl = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(currentUrl);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDirectInstall = async () => {
    const outcome = await triggerNativeInstall();
    if (outcome === 'accepted') {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Install Smart Choice App"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4 text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-amber-300 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]">install_mobile</span>
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                Install Smart Choice App
              </h3>
              <p className="text-[11px] font-semibold text-slate-500">
                Opens full-screen like a real phone app — no Chrome bar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {isInstallable && (
          <button
            type="button"
            onClick={handleDirectInstall}
            className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Install Now (1-Tap)</span>
          </button>
        )}

        {isInIframe && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2">
            <p className="text-xs font-bold text-amber-950">
              Preview window detected — open directly in Chrome or Safari to install on your phone:
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[160px] py-2 px-3 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1.5 text-center"
              >
                <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                <span>Open in Chrome / Safari</span>
              </a>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-amber-300 text-slate-800 text-xs font-bold cursor-pointer"
              >
                {copied ? 'Link Copied!' : 'Copy Link'}
              </button>
            </div>
          </div>
        )}

        {isIOS ? (
          <ol className="text-xs text-slate-700 leading-relaxed list-decimal pl-5 space-y-2">
            <li>
              Open this link in <strong>Safari</strong> on your iPhone / iPad.
            </li>
            <li>
              Tap the <strong>Share</strong> icon (square with upward arrow) at the bottom.
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
              <strong>Add</strong>.
            </li>
            <li>
              Launch <strong>SmartChoice</strong> from your Home Screen — it opens full-screen as an app.
            </li>
          </ol>
        ) : (
          <ol className="text-xs text-slate-700 leading-relaxed list-decimal pl-5 space-y-2">
            <li>
              Open this page in <strong>Google Chrome</strong> (outside preview frames).
            </li>
            <li>
              Tap the Chrome menu (<strong>⋮</strong> top-right) and select{' '}
              <strong>Install app</strong> (or <strong>Add to Home screen → Install</strong>).
            </li>
            <li>
              Tap <strong>Install</strong> to place the <strong>SmartChoice</strong> app icon on your phone.
            </li>
            <li>
              Open it from your Home Screen — it opens standalone without Chrome&apos;s address bar.
            </li>
          </ol>
        )}

        {!isInIframe && (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <span className="text-[11px] font-mono text-slate-500 truncate">{currentUrl}</span>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold shrink-0 cursor-pointer"
            >
              {copied ? 'Copied!' : 'Copy Link'}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

export function PWAInstallButton() {
  const { isInstallable, isInstalled, triggerNativeInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleInstall = async () => {
    if (isInstallable) {
      const result = await triggerNativeInstall();
      if (result === 'accepted') return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstall}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-amber-300 text-[10px] font-extrabold shadow-xs shrink-0 cursor-pointer"
        title="Install Smart Choice Phone App"
      >
        <span className="material-symbols-outlined text-[14px]">install_mobile</span>
        <span>Install App</span>
      </button>
      <PWAInstallModal isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </>
  );
}

export function PWAInstallBanner() {
  const { isInstallable, isInstalled, triggerNativeInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem('sc_install_banner_dismissed_v1') === '1';
    } catch {
      return false;
    }
  });
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem('sc_install_banner_dismissed_v1', '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await triggerNativeInstall();
      if (outcome === 'accepted') return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <div className="max-w-4xl mx-auto w-full px-3 sm:px-4 pt-2.5">
        <div className="rounded-xl bg-[#0F172A] text-white px-3 py-2.5 shadow-sm border border-amber-400/30 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]">smartphone</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-white truncate">
                Open Smart Choice as a Phone App
              </p>
              <p className="text-[10px] text-slate-300 truncate">
                Install on Home Screen so it launches full-screen, not inside Chrome tabs
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleInstallClick}
              className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-extrabold whitespace-nowrap cursor-pointer"
            >
              {isInstallable ? 'Install Now' : 'Get App'}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install banner"
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">close</span>
            </button>
          </div>
        </div>
      </div>
      <PWAInstallModal isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </>
  );
}

interface AppUpdateNotificationCardProps {
  audienceRole?: 'customer' | 'partner' | null;
  tone?: 'light' | 'dark';
  className?: string;
}

export function AppUpdateNotificationCard({
  audienceRole = null,
  tone = 'light',
  className = '',
}: AppUpdateNotificationCardProps) {
  const {
    updateInfo,
    isApplyingUpdate,
    applyAppUpdate,
    snoozeCurrentUpdate,
    isUpdateVisibleForRole,
  } = useAppUpdate();

  if (!updateInfo || !isUpdateVisibleForRole(audienceRole)) {
    return null;
  }

  const audienceText =
    updateInfo.targetRole === 'partner'
      ? 'Partner Update'
      : updateInfo.targetRole === 'customer'
        ? 'Customer Update'
        : audienceRole === 'partner'
          ? 'Partner Update'
          : audienceRole === 'customer'
            ? 'Customer Update'
            : 'Customer & Partner Update';

  const isDark = tone === 'dark';

  return (
    <section
      role="region"
      aria-label="App Update Notification"
      data-testid="app-update-notification-card"
      className={`w-full rounded-2xl border p-3.5 sm:p-4 transition-colors ${
        isDark
          ? 'bg-[#0f1b3d] border-amber-400/45 text-white shadow-md'
          : 'bg-white border-orange-200 text-slate-900 shadow-sm'
      } ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              isDark
                ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
                : 'bg-orange-50 text-[#ea580c] border border-orange-200'
            }`}
          >
            <span className="material-symbols-outlined text-[22px]">system_update</span>
          </div>

          <div className="min-w-0 space-y-0.5">
            <h3
              className={`text-sm sm:text-[15px] font-bold leading-snug ${
                isDark ? 'text-white' : 'text-slate-950'
              }`}
            >
              {updateInfo.title}
            </h3>
            <div
              className={`flex flex-wrap items-center gap-1.5 text-[11px] font-medium ${
                isDark ? 'text-amber-200/85' : 'text-slate-500'
              }`}
            >
              <span className="tabular-nums">Version {updateInfo.versionLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{audienceText}</span>
            </div>
            <p
              className={`text-xs leading-relaxed pt-0.5 ${
                isDark ? 'text-slate-200' : 'text-slate-600'
              }`}
            >
              {updateInfo.message}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-stretch sm:self-center">
          <button
            type="button"
            disabled={isApplyingUpdate}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void applyAppUpdate();
            }}
            className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl bg-[#ff6b35] hover:bg-[#ea580c] disabled:opacity-70 text-white text-xs sm:text-sm font-bold shadow-xs flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation select-none active:scale-[0.98] transition-all"
          >
            <span
              className={`material-symbols-outlined text-[18px] ${
                isApplyingUpdate ? 'animate-spin' : ''
              }`}
            >
              {isApplyingUpdate ? 'progress_activity' : 'refresh'}
            </span>
            <span>{isApplyingUpdate ? 'Updating...' : 'Update Now'}</span>
          </button>

          <button
            type="button"
            disabled={isApplyingUpdate}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              snoozeCurrentUpdate();
            }}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer touch-manipulation select-none transition-colors ${
              isDark
                ? 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
            }`}
          >
            Later
          </button>
        </div>
      </div>
    </section>
  );
}

export function OfflineAndUpdateBar({
  audienceRole = null,
  showFloatingUpdate = true,
}: {
  audienceRole?: 'customer' | 'partner' | null;
  showFloatingUpdate?: boolean;
}) {
  const {
    isOnline,
    updateInfo,
    isApplyingUpdate,
    justUpdatedVersion,
    dismissJustUpdatedToast,
    applyAppUpdate,
    snoozeCurrentUpdate,
    isUpdateVisibleForRole,
  } = useAppUpdate();

  useEffect(() => {
    if (!justUpdatedVersion) return;
    const timer = window.setTimeout(() => {
      dismissJustUpdatedToast();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [dismissJustUpdatedToast, justUpdatedVersion]);

  const showFloating =
    showFloatingUpdate && Boolean(updateInfo) && isUpdateVisibleForRole(audienceRole);

  if (isOnline && !showFloating && !justUpdatedVersion) return null;

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 left-4 right-4 max-w-md mx-auto z-[90] rounded-xl bg-amber-600 text-white px-3.5 py-2 shadow-lg flex items-center justify-between gap-2 text-xs font-bold"
        >
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px]">wifi_off</span>
            <span>You are offline — showing saved view</span>
          </span>
        </div>
      )}

      {justUpdatedVersion && isOnline && !showFloating && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 max-w-md mx-auto z-[90] rounded-xl bg-emerald-700 text-white px-3.5 py-2.5 shadow-lg flex items-center justify-between gap-2 text-xs font-semibold"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] shrink-0">check_circle</span>
            <span className="truncate">
              App updated to latest version ({justUpdatedVersion})
            </span>
          </span>
          <button
            type="button"
            onClick={dismissJustUpdatedToast}
            aria-label="Close updated notice"
            className="w-7 h-7 rounded-lg hover:bg-emerald-600 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {showFloating && updateInfo && (
        <div
          role="alert"
          className="fixed bottom-4 left-4 right-4 max-w-md mx-auto z-[91] rounded-2xl bg-[#0F172A] border border-amber-400/50 text-white px-3.5 py-3 shadow-xl flex items-center justify-between gap-3 text-xs"
        >
          <div className="min-w-0">
            <div className="font-bold text-white truncate">{updateInfo.title}</div>
            <div className="text-[11px] text-slate-300 truncate">
              Version {updateInfo.versionLabel}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isApplyingUpdate}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void applyAppUpdate();
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#ff6b35] hover:bg-[#ea580c] disabled:opacity-70 text-white font-bold whitespace-nowrap cursor-pointer touch-manipulation select-none"
            >
              {isApplyingUpdate ? 'Updating...' : 'Update Now'}
            </button>
            <button
              type="button"
              disabled={isApplyingUpdate}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                snoozeCurrentUpdate();
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 font-semibold whitespace-nowrap cursor-pointer touch-manipulation select-none"
            >
              Later
            </button>
          </div>
        </div>
      )}
    </>
  );
}
