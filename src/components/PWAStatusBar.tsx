import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
      return;
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (isInstalled || !deferredPrompt) return null;

  const handleInstall = async () => {
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  return (
    <button
      type="button"
      onClick={handleInstall}
      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-amber-300 text-[10px] font-extrabold shadow-xs shrink-0 cursor-pointer"
      title="Install Smart Choice App"
    >
      <span className="material-symbols-outlined text-[13px]">download</span>
      <span className="hidden xs:inline">Install App</span>
    </button>
  );
}

export function OfflineAndUpdateBar() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error: unknown) {
      console.warn('[PWA] Service Worker registration warning:', error);
    },
  });

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (isOnline && !needRefresh) return null;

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
      {needRefresh && (
        <div
          role="alert"
          className="fixed bottom-4 left-4 right-4 max-w-md mx-auto z-[91] rounded-xl bg-[#0F172A] border border-amber-400/50 text-white px-3.5 py-2.5 shadow-xl flex items-center justify-between gap-3 text-xs"
        >
          <span className="font-bold">New app version available</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => updateServiceWorker(true)}
              className="px-2.5 py-1 rounded-lg bg-amber-400 text-black font-extrabold cursor-pointer"
            >
              Update
            </button>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 font-bold cursor-pointer"
            >
              Later
            </button>
          </div>
        </div>
      )}
    </>
  );
}
