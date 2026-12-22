import React, { useEffect, useState } from 'react';
import { useSmartDrive } from '../context/SmartDriveContext';
import { IMAGES } from '../data/smartDriveData';
import type { ScreenId } from '../types';
import { useCompanyWhatsApp } from '../utils/adminPanelStore';
import { getAppTranslations } from '../utils/appTranslations';
import { getCountryByCode, isRtlLanguage, tr } from '../utils/i18nAndCurrency';
import { usePWAInstall } from '../utils/pwaInstallManager';
import { translateUiText } from '../utils/uiPhraseDictionary';
import { PWAInstallModal } from './PWAStatusBar';
import { SmartImage } from './SharedWidgets';

interface MainMenuButtonProps {
  lightHeader?: boolean;
  showLabel?: boolean;
  className?: string;
}

export const MainMenuButton: React.FC<MainMenuButtonProps> = ({
  lightHeader = false,
  showLabel = true,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const { language } = useSmartDrive();
  const at = getAppTranslations(language);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={at.menuTitle}
        title={at.menuTitle}
        className={`h-8 ${showLabel ? 'px-2.5' : 'w-8'} rounded-lg flex items-center justify-center gap-1 font-headline font-bold text-[11px] transition-all cursor-pointer shrink-0 shadow-xs ${
          lightHeader
            ? 'bg-white/90 hover:bg-white text-navy border border-navy/20'
            : 'bg-slate-900/55 hover:bg-slate-900/80 text-white border border-white/20 backdrop-blur-xs'
        } ${className}`}
      >
        <span className="material-symbols-outlined text-base text-orange leading-none">menu</span>
        {showLabel && <span>{at.menuTitle}</span>}
      </button>

      {open && <MainMenuDrawer onClose={() => setOpen(false)} />}
    </>
  );
};

export const MainMenuDrawer: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const {
    screen,
    navigate,
    role,
    setRole,
    setPartnerLoggedIn,
    setAdminModalOpen,
    activeCustomer,
    activeDriver,
    countryCode,
    language,
    masterConfig,
    companyContact,
  } = useSmartDrive();

  const selectedCountry = getCountryByCode(countryCode);
  const currentUser = role === 'driver' ? activeDriver : activeCustomer;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const go = (target: ScreenId, nextRole?: 'customer' | 'driver') => {
    if (nextRole) {
      setRole(nextRole);
      if (nextRole === 'driver') {
        setPartnerLoggedIn(true);
      }
    }
    navigate(target);
    onClose();
  };

  const portalItems: Array<{
    id: ScreenId;
    label: string;
    subtitle: string;
    icon: string;
    roleHint?: 'customer' | 'driver';
    isAdmin?: boolean;
    isManager?: boolean;
  }> = [
    {
      id: 'customer-home',
      label: translateUiText('Customer Booking', language),
      subtitle: translateUiText('Book Bike, Car, Pickup or Recovery', language),
      icon: 'local_shipping',
      roleHint: 'customer',
    },
    {
      id: 'driver-home',
      label: tr('driverPortal', language),
      subtitle: translateUiText('Accept Orders, Earnings & GPS Radar', language),
      icon: 'drive_eta',
      roleHint: 'driver',
    },
    {
      id: 'admin',
      label: translateUiText('Super Admin Portal', language),
      subtitle: translateUiText('Mobile + PIN Control Center', language),
      icon: 'admin_panel_settings',
      isAdmin: true,
    },
    {
      id: 'admin',
      label: translateUiText('Company Manager Portal', language),
      subtitle: translateUiText('Sign in with Email & Password', language),
      icon: 'manage_accounts',
      isManager: true,
    },
  ];

  const appSections: Array<{ id: ScreenId; label: string; icon: string }> = [
    { id: 'map', label: tr('navMap', language), icon: 'map' },
    { id: 'orders', label: tr('navOrders', language), icon: 'receipt_long' },
    { id: 'chat', label: tr('navChat', language), icon: 'chat' },
    { id: 'wallet', label: tr('navWallet', language), icon: 'account_balance_wallet' },
  ];

  const liveWa = useCompanyWhatsApp();
  const [waCopied, setWaCopied] = useState(false);
  const { isInstallable, isInstalled, triggerNativeInstall } = usePWAInstall();
  const [showInstallModal, setShowInstallModal] = useState(false);
  const displayWa = liveWa || companyContact.whatsapp;
  const cleanWa = displayWa.replace(/[^0-9]/g, '');

  const handleInstallPhoneApp = async () => {
    if (isInstallable) {
      const outcome = await triggerNativeInstall();
      if (outcome === 'accepted') {
        onClose();
        return;
      }
    }
    setShowInstallModal(true);
  };

  return (
    <div
      dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex"
      role="dialog"
      aria-modal="true"
      aria-label="Main Menu"
      onClick={onClose}
    >
      <aside
        className="w-80 max-w-[86vw] h-full bg-white text-navy shadow-2xl flex flex-col justify-between overflow-y-auto border-r-2 border-orange"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-4 p-4">
          {/* Drawer Brand Header */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white border border-orange/40 p-1 shadow-xs shrink-0 overflow-hidden">
                <SmartImage
                  src={masterConfig.logoUrl || IMAGES.logo}
                  alt={(masterConfig.appName || 'SMART DRIVE').toUpperCase()}
                  className="w-full h-full object-contain rounded-lg"
                  fallbackText="SD"
                />
              </div>
              <div className="min-w-0">
                <strong className="font-headline font-bold text-navy text-sm block truncate uppercase">
                  {(masterConfig.appName || 'SMART DRIVE').toUpperCase()}
                </strong>
                <span className="text-[10px] font-bold text-orange uppercase tracking-wider block">
                  {getAppTranslations(language).menuTitle} • {selectedCountry.flag} {selectedCountry.code}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Main Menu"
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-navy font-bold flex items-center justify-center text-xs cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>

          {/* Active User Card */}
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full overflow-hidden border border-orange shrink-0">
                <SmartImage
                  src={currentUser.photo}
                  alt={currentUser.name}
                  className="w-full h-full object-cover"
                  fallbackText={currentUser.name.slice(0, 2).toUpperCase()}
                />
              </div>
              <div className="min-w-0">
                <strong className="text-xs text-navy font-bold block truncate">{currentUser.name}</strong>
                <span className="text-[10px] text-slate-500 font-mono block truncate">{currentUser.phone}</span>
              </div>
            </div>
            <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded bg-navy text-white shrink-0">
              {role === 'customer'
                ? translateUiText('Customer', language)
                : role === 'driver'
                  ? translateUiText('Partner', language)
                  : role}
            </span>
          </div>

          {/* Portals */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1 block">
              {translateUiText('Portals & Modes', language)}
            </span>
            {portalItems
              .filter((item) => role !== 'customer' || item.roleHint === 'customer')
              .map((item) => {
              const isActive = !item.isManager && screen === item.id;
              return (
                <button
                  key={`${item.id}-${item.label}`}
                  type="button"
                  onClick={() => {
                    if (item.isManager) {
                      onClose();
                      window.dispatchEvent(new CustomEvent('sc-open-manager-portal'));
                      return;
                    }
                    if (item.isAdmin) {
                      onClose();
                      if (role === 'admin') {
                        navigate('admin');
                      } else {
                        setAdminModalOpen(true);
                      }
                      return;
                    }
                    go(item.id, item.roleHint);
                  }}
                  className={`w-full p-2.5 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-orange/10 border-orange text-navy shadow-xs'
                      : 'bg-white border-slate-200 hover:border-orange text-navy'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isActive ? 'bg-orange text-white' : 'bg-slate-100 text-navy'
                    }`}
                  >
                    <span className="material-symbols-outlined text-lg">{item.icon}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <strong className="font-headline text-xs font-bold block truncate">{item.label}</strong>
                    <span className="text-[10px] text-slate-500 block truncate">{item.subtitle}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* App Screens */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1 block">
              {translateUiText('Navigation', language)}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {appSections.map((sec) => {
                const isActive = screen === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => go(sec.id)}
                    className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-navy text-white border-navy'
                        : 'bg-slate-50 hover:bg-slate-100 text-navy border-slate-200'
                    }`}
                  >
                    <span className={`material-symbols-outlined text-base ${isActive ? 'text-orange' : 'text-navy'}`}>
                      {sec.icon}
                    </span>
                    <span className="font-headline font-bold text-[11px] truncate">{sec.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {!isInstalled && (
            <button
              type="button"
              onClick={handleInstallPhoneApp}
              className="w-full p-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white flex items-center gap-3 text-left shadow-xs cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-lg">install_mobile</span>
              </div>
              <div className="min-w-0 flex-1">
                <strong className="font-headline text-xs font-bold block truncate text-amber-300">
                  {translateUiText('Install Phone App', language)}
                </strong>
                <span className="text-[10px] text-slate-300 block truncate">
                  {translateUiText('Open standalone without Chrome bar', language)}
                </span>
              </div>
            </button>
          )}
        </div>

        {/* Footer Support */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-2 text-xs">
          <div className="flex items-center justify-between text-[10px] text-slate-500 font-bold">
            <span>{translateUiText('24/7 Dispatch Support', language)}</span>
            <span className="text-emerald-600">{translateUiText('Online', language)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <a
              href={`https://wa.me/${cleanWa}`}
              target="_blank"
              rel="noreferrer"
              className="flex-1 py-2 px-3 rounded-xl bg-whatsapp hover:bg-emerald-600 text-white font-headline font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs truncate"
            >
              <span className="material-symbols-outlined text-base">chat</span>
              <span className="truncate">WhatsApp ({displayWa})</span>
            </a>
            <button
              type="button"
              onClick={() => {
                try {
                  void navigator.clipboard?.writeText(displayWa);
                } catch {
                  // ignore
                }
                setWaCopied(true);
                window.setTimeout(() => setWaCopied(false), 1800);
              }}
              className="py-2 px-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold text-xs cursor-pointer shrink-0"
            >
              {waCopied ? translateUiText('Copied!', language) : translateUiText('Copy', language)}
            </button>
          </div>
        </div>
      </aside>
      <PWAInstallModal isOpen={showInstallModal} onClose={() => setShowInstallModal(false)} />
    </div>
  );
};
