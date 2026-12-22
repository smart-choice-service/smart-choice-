import { useState } from 'react';
import { usePWAInstall } from '../../utils/pwaInstallManager';
import { PWAInstallModal } from '../PWAStatusBar';

export { usePWAInstall };

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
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

      <PWAInstallModal isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </>
  );
}
