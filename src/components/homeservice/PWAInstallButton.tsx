import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      nav.standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt,
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center gap-1 rounded-full bg-primary text-on-primary px-2.5 py-1.5 font-label text-[11px] font-semibold hover:bg-on-primary-container transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary text-on-primary px-4 py-2.5 font-label text-[13px] font-semibold hover:bg-on-primary-container transition-colors whitespace-nowrap cursor-pointer'
        }
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          install_mobile
        </span>
        <span>{compact ? 'Install' : 'Install Mobile App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50"
          role="dialog"
          aria-modal="true"
          aria-label="Install Smart Choice Mobile App"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container-low border border-outline-variant p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[17px] font-bold text-on-surface">
                {isIOS ? 'Install on iPhone / iPad' : 'Install Smart Choice App'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1 rounded-md text-outline hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {isIOS ? (
              <ol className="font-body text-[13px] text-on-surface-variant leading-[20px] list-decimal pl-5 flex flex-col gap-1.5">
                <li>
                  Tap the <strong className="text-on-surface">Share</strong> button
                  in the Safari toolbar.
                </li>
                <li>
                  Scroll down and tap{' '}
                  <strong className="text-on-surface">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-on-surface">Add</strong> to launch
                  Smart Choice in full-screen app mode.
                </li>
              </ol>
            ) : (
              <ol className="font-body text-[13px] text-on-surface-variant leading-[20px] list-decimal pl-5 flex flex-col gap-1.5">
                <li>
                  Open this app directly in its own mobile browser tab (Chrome /
                  Edge / Safari).
                </li>
                <li>
                  Tap the browser menu (<strong className="text-on-surface">⋮</strong>
                  ) and choose <strong className="text-on-surface">Install App</strong>{' '}
                  or <strong className="text-on-surface">Add to Home screen</strong>.
                </li>
                <li>
                  Smart Choice launches standalone with offline support enabled.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-1 w-full rounded-lg bg-primary text-on-primary py-2.5 font-label text-[13px] font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
