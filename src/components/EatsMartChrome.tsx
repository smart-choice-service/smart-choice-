import { useState } from 'react';
import { SubAppMenuButton } from './SubAppMenuButton';
import { useGlobalCurrency } from '../context/CurrencyContext';

export type EatsMartNavTab = 'home' | 'bookings' | 'wallet' | 'chat' | 'profile';

interface EatsMartTopBarProps {
  currentServiceId: 'eats' | 'mart';
  title: string;
  onGoHome: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
}

export function EatsMartTopBar({
  currentServiceId,
  title,
  onGoHome,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
}: EatsMartTopBarProps) {
  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 px-3 sm:px-4 py-2 shrink-0 shadow-2xs">
      <div className="w-full max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <SubAppMenuButton
            currentServiceId={currentServiceId}
            onGoHome={onGoHome}
            variant="dark"
          />
          <h1
            className="text-sm sm:text-[15px] font-extrabold tracking-tight text-slate-900 whitespace-nowrap truncate"
            style={{ fontFamily: 'Space Grotesk, sans-serif' }}
          >
            {title}
          </h1>
        </div>

        <div className="relative flex-1 min-w-0">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px] pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full h-9 bg-slate-50 border border-slate-200 rounded-full pl-9 pr-8 text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#FF6B35] transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

interface EatsMartBottomNavProps {
  activeTab: EatsMartNavTab;
  onSelectTab: (tab: EatsMartNavTab) => void;
  bookingsCount?: number;
  unreadChatCount?: number;
  ariaLabel?: string;
}

const EATS_MART_NAV_ITEMS: ReadonlyArray<{
  id: EatsMartNavTab;
  label: string;
  icon: string;
}> = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'bookings', label: 'Bookings', icon: 'receipt_long' },
  { id: 'wallet', label: 'Wallet', icon: 'account_balance_wallet' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
  { id: 'profile', label: 'Profile', icon: 'person' },
];

export function EatsMartBottomNav({
  activeTab,
  onSelectTab,
  bookingsCount = 0,
  unreadChatCount = 0,
  ariaLabel = 'App Navigation',
}: EatsMartBottomNavProps) {
  return (
    <nav
      aria-label={ariaLabel}
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] pb-safe"
    >
      <div className="max-w-5xl mx-auto px-1 sm:px-4 h-16 grid grid-cols-5 items-center">
        {EATS_MART_NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const badgeCount =
            item.id === 'bookings'
              ? bookingsCount
              : item.id === 'chat'
                ? unreadChatCount
                : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative h-full min-w-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer select-none ${
                isActive
                  ? 'text-[#0F172A] font-extrabold'
                  : 'text-slate-500 hover:text-slate-900 font-medium'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-b-full bg-[#FF6B35]" />
              )}
              <div className="relative flex items-center justify-center">
                <span
                  className={`material-symbols-outlined text-[21px] leading-none ${
                    isActive ? 'text-[#FF6B35]' : ''
                  }`}
                  style={{
                    fontVariationSettings: isActive
                      ? "'FILL' 1, 'wght' 600"
                      : "'FILL' 0, 'wght' 400",
                  }}
                >
                  {item.icon}
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-extrabold flex items-center justify-center leading-none tabular-nums ${
                      item.id === 'chat' ? 'bg-red-600 shadow' : 'bg-[#FF6B35]'
                    }`}
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </div>
              <span
                className="text-[10px] sm:text-[11px] leading-tight whitespace-nowrap tracking-tight"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

interface ProfileRiderSectionCardProps {
  memberName: string;
  memberId?: string;
  riderFeeLabel?: string;
  fulfillmentType?: 'delivery' | 'pickup';
  onToggleFulfillment?: () => void;
  onOpenProfileQr?: () => void;
  onOpenSettings?: () => void;
  onOpenWallet?: () => void;
}

export function ProfileRiderSectionCard({
  memberName,
  memberId,
  riderFeeLabel,
  fulfillmentType,
  onToggleFulfillment,
  onOpenProfileQr,
  onOpenSettings,
  onOpenWallet,
}: ProfileRiderSectionCardProps) {
  const { selectedCountry, selectedFlag, selectedCurrency, formatPrice } = useGlobalCurrency();
  const [showQrPanel, setShowQrPanel] = useState(false);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);
  const displayFee = riderFeeLabel || formatPrice(16);
  const memberCode = `SC-${(memberId || memberName || 'MEMBER')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 8)
    .toUpperCase()}`;

  const handleOpenRiderApp = () => {
    window.dispatchEvent(new CustomEvent('sc-open-service', { detail: { serviceId: 'delivery' } }));
  };

  return (
    <section className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
          Rider, Profile &amp; QR, Settings
        </div>
        <span className="text-[10px] font-bold text-slate-500">
          {selectedFlag} {selectedCurrency}
        </span>
      </div>

      {/* 1. Become a Rider / Rider Earnings */}
      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={handleOpenRiderApp}
          className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-900 flex items-center justify-center shrink-0 shadow-xs">
            <span className="material-symbols-outlined text-[22px]">delivery_dining</span>
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-[13px] font-extrabold text-slate-900 leading-snug">
              Become a Rider / Rider Earnings ({displayFee})
            </div>
            <div className="text-[11px] text-amber-900/80 font-medium">
              Open Delivery Boy app &amp; start earning per order
            </div>
          </div>
        </button>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onToggleFulfillment && fulfillmentType && (
            <button
              type="button"
              onClick={onToggleFulfillment}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                fulfillmentType === 'delivery'
                  ? 'bg-white border-amber-300 text-slate-900'
                  : 'bg-emerald-600 border-emerald-700 text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">
                {fulfillmentType === 'delivery' ? 'delivery_dining' : 'storefront'}
              </span>
              <span>{fulfillmentType === 'delivery' ? 'Delivery' : 'Pickup (Free)'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenRiderApp}
            className="px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Open</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
          </button>
        </div>
      </div>

      {/* 2. Profile & QR + 3. Settings */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            if (onOpenProfileQr) {
              onOpenProfileQr();
            } else {
              setShowQrPanel((v) => !v);
              setShowSettingsPanel(false);
            }
          }}
          className="p-3 rounded-xl bg-indigo-50 hover:bg-indigo-100/80 border border-indigo-200 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">qr_code_2</span>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-indigo-950 truncate">Profile &amp; QR</div>
              <div className="text-[10px] text-indigo-800/80 truncate">{memberCode}</div>
            </div>
          </div>
          <span className="material-symbols-outlined text-[18px] text-indigo-600 shrink-0">
            {showQrPanel ? 'expand_less' : 'chevron_right'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (onOpenSettings) {
              onOpenSettings();
            } else {
              setShowSettingsPanel((v) => !v);
              setShowQrPanel(false);
            }
          }}
          className="p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">settings</span>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-slate-900 truncate">Settings</div>
              <div className="text-[10px] text-slate-500 truncate">
                Country, Currency &amp; Account
              </div>
            </div>
          </div>
          <span className="material-symbols-outlined text-[18px] text-slate-500 shrink-0">
            {showSettingsPanel ? 'expand_less' : 'chevron_right'}
          </span>
        </button>
      </div>

      {showQrPanel && (
        <div className="rounded-xl bg-indigo-50/60 border border-indigo-200 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-14 h-14 rounded-xl bg-white border border-indigo-200 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[38px] text-slate-900">
                qr_code_2
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-slate-900 truncate">{memberName}</div>
              <div className="text-[11px] font-mono font-bold text-indigo-700">{memberCode}</div>
              <div className="text-[10px] text-slate-600">
                {selectedFlag} {selectedCountry.name} · Verified Member QR
              </div>
            </div>
          </div>
        </div>
      )}

      {showSettingsPanel && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-600">Active Country</span>
            <span className="font-extrabold text-slate-900">
              {selectedFlag} {selectedCountry.name} ({selectedCurrency})
            </span>
          </div>
          {onOpenWallet && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-900 font-bold flex items-center justify-between cursor-pointer"
            >
              <span>Manage Wallet &amp; Payments</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('sc-go-customer-home'))}
            className="w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-900 font-bold flex items-center justify-between cursor-pointer"
          >
            <span>Switch Country / All Apps</span>
            <span className="material-symbols-outlined text-[16px]">apps</span>
          </button>
        </div>
      )}
    </section>
  );
}
