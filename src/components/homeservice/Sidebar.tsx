import { HsResilientImage } from './HsResilientImage';
import { SMART_CHOICE_LOGO } from './initialData';
import { PWAInstallButton } from './PWAInstallButton';
import type { ScreenId } from './types';

interface SidebarProps {
  portalMode: 'mobile' | 'admin';
  isAdminUnlocked?: boolean;
  isPartnerView?: boolean;
  activeSection: ScreenId;
  activeMobileScreen: 'home' | 'booking' | 'country-selector' | 'join-pro';
  activeMobileTab?: string;
  onSelectAdminSection: (section: ScreenId) => void;
  onSelectMobileScreen: (
    screen: 'home' | 'booking' | 'country-selector' | 'join-pro',
  ) => void;
  onSelectMobileTab?: (tab: string) => void;
  onExitAdmin?: () => void;
  onBackToSuperApp?: () => void;
  pendingApplicationsCount: number;
  pendingOthersRequestsCount?: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  portalMode,
  isAdminUnlocked = false,
  isPartnerView = false,
  activeSection,
  activeMobileScreen,
  activeMobileTab = 'home',
  onSelectAdminSection,
  onSelectMobileScreen,
  onSelectMobileTab,
  onExitAdmin,
  onBackToSuperApp,
  pendingApplicationsCount,
  pendingOthersRequestsCount = 0,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const showAdminSidebar = isAdminUnlocked && portalMode === 'admin';

  const adminNavItems: {
    id: ScreenId;
    label: string;
    icon: string;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Overview', icon: 'dashboard' },
    { id: 'bookings', label: 'Bookings', icon: 'calendar_month' },
    {
      id: 'applications',
      label: 'Applications',
      icon: 'person_add',
      badge: pendingApplicationsCount,
    },
    { id: 'partners', label: 'Smart Partners', icon: 'verified_user' },
    { id: 'payouts', label: 'Financials & Payouts', icon: 'payments' },
    { id: 'manage-home-services', label: 'Manage Home Services', icon: 'home_repair_service' },
    { id: 'hs-commission', label: 'Service Commission (Admin)', icon: 'percent' },
    {
      id: 'others-requests',
      label: 'OTHERS REQUEST',
      icon: 'help_center',
      badge: pendingOthersRequestsCount,
    },
    { id: 'ads', label: 'Manage Ads / Banners', icon: 'campaign' },
    { id: 'countries', label: 'Global Countries', icon: 'public' },
  ];

  const mobileNavItems: {
    id: 'home' | 'booking' | 'country-selector' | 'join-pro';
    label: string;
    icon: string;
  }[] = [
    { id: 'home', label: 'Customer Home', icon: 'smartphone' },
    { id: 'booking', label: 'Book a Service', icon: 'home_repair_service' },
    {
      id: 'country-selector',
      label: 'Country & Currency',
      icon: 'currency_exchange',
    },
    ...(isPartnerView
      ? [{ id: 'join-pro' as const, label: 'Join as Professional', icon: 'engineering' }]
      : []),
  ];

  const partnerTabItems = [
    { id: 'grab-order', label: 'Grab Order', icon: 'bolt' },
    { id: 'order-list', label: 'Order List', icon: 'receipt_long' },
    { id: 'bonus', label: 'Bonus', icon: 'workspace_premium' },
    { id: 'messages', label: 'Messages', icon: 'chat' },
    { id: 'profile', label: 'Profile', icon: 'person' },
  ];

  const roleSubtitle = showAdminSidebar
    ? activeSection === 'applications'
      ? 'Verification Lead'
      : activeSection === 'payouts'
        ? 'Main Admin Authority'
        : activeSection === 'overview'
          ? 'Global Operations'
          : 'Console Access'
    : isPartnerView
      ? 'Professional Portal'
      : 'Customer App';

  const brandSubtitle = showAdminSidebar
    ? activeSection === 'ads' || activeSection === 'applications'
      ? 'Partner Console'
      : 'Operations Console'
    : isPartnerView
      ? 'Grab Order · Orders · Bonus'
      : 'Home Services App';

  const handleAdminClick = (id: ScreenId) => {
    onSelectAdminSection(id);
    onCloseMobile();
  };

  const handleMobileClick = (
    id: 'home' | 'booking' | 'country-selector' | 'join-pro',
  ) => {
    onSelectMobileScreen(id);
    onCloseMobile();
  };

  const handlePartnerTabClick = (tab: string) => {
    onSelectMobileTab?.(tab);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full overflow-y-auto">
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-2 px-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <HsResilientImage
              src={SMART_CHOICE_LOGO}
              alt="Smart Choice Home Logo"
              className="h-10 w-10 rounded-sm object-contain shrink-0"
              fallbackIcon="home_repair_service"
            />
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-[18px] leading-[24px] font-bold text-on-surface truncate">
                Smart Choice
              </span>
              <span
                className={`font-label text-[11px] leading-[14px] font-semibold tracking-[0.25px] truncate ${
                  showAdminSidebar ? 'text-accent' : 'text-outline'
                }`}
              >
                {brandSubtitle}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="md:hidden p-2 rounded-md text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {onBackToSuperApp && (
          <button
            type="button"
            onClick={onBackToSuperApp}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md border border-outline-variant bg-surface text-primary font-label text-[12px] font-semibold hover:bg-surface-container transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_back
            </span>
            <span className="truncate">Back to Smart Choice Cards</span>
          </button>
        )}

        {showAdminSidebar && (
          <div className="flex flex-col gap-1">
            <span className="px-3 pb-1 font-label text-[10px] font-bold uppercase tracking-[0.5px] text-outline">
              Admin Console
            </span>
            <nav aria-label="Admin navigation" className="flex flex-col gap-1">
              {adminNavItems.map((item) => {
                const isActive =
                  portalMode === 'admin' && activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAdminClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md font-label text-[13px] leading-[18px] font-semibold transition-colors duration-150 text-left whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${
                      isActive
                        ? 'bg-primary-container text-on-primary-container'
                        : 'text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="material-symbols-outlined text-[18px] shrink-0"
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-primary text-on-primary font-label text-[11px] leading-[14px] font-semibold tabular-nums shrink-0">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        <div
          className={`${
            showAdminSidebar ? 'pt-3 border-t border-outline-variant' : ''
          } flex flex-col gap-1`}
        >
          <span className="px-3 pb-1 font-label text-[10px] font-bold uppercase tracking-[0.5px] text-outline">
            {isPartnerView && !showAdminSidebar
              ? 'Professional Portal'
              : 'Customer App'}
          </span>

          {isPartnerView && !showAdminSidebar ? (
            <nav
              aria-label="Professional navigation"
              className="flex flex-col gap-1"
            >
              {partnerTabItems.map((item) => {
                const isActive =
                  portalMode === 'mobile' &&
                  activeMobileScreen === 'home' &&
                  activeMobileTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handlePartnerTabClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md font-label text-[13px] leading-[18px] font-semibold transition-colors duration-150 text-left whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${
                      isActive
                        ? 'bg-accent-container text-accent'
                        : 'text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[18px] shrink-0"
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          ) : (
            <nav
              aria-label="Mobile app navigation"
              className="flex flex-col gap-1"
            >
              {mobileNavItems.map((item) => {
                const isActive =
                  portalMode === 'mobile' && activeMobileScreen === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMobileClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md font-label text-[13px] leading-[18px] font-semibold transition-colors duration-150 text-left whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${
                      isActive
                        ? 'bg-accent-container text-accent'
                        : 'text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[18px] shrink-0"
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </div>

      <div className="pt-4 mt-4 border-t border-outline-variant flex flex-col gap-3 shrink-0">
        {!(isPartnerView && !showAdminSidebar) && <PWAInstallButton />}

        {showAdminSidebar ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3 px-2">
              <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center font-label text-[12px] font-semibold shrink-0">
                KM
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-label text-[12px] leading-[16px] font-semibold text-on-surface truncate">
                  Khalid Al-Maktoum
                </span>
                <span className="font-body text-[11px] leading-[16px] text-accent truncate">
                  {roleSubtitle}
                </span>
              </div>
            </div>
            {onExitAdmin && (
              <button
                type="button"
                onClick={() => {
                  onExitAdmin();
                  onCloseMobile();
                }}
                className="w-full rounded-md border border-outline-variant bg-surface px-3 py-1.5 font-label text-[12px] font-semibold text-on-surface hover:bg-surface-container cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  lock
                </span>
                <span>Lock &amp; Exit to Customer App</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-3 px-2">
            <div className="w-9 h-9 rounded-full bg-accent text-white flex items-center justify-center font-label text-[12px] font-semibold shrink-0">
              SC
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-[12px] leading-[16px] font-semibold text-on-surface truncate">
                Smart Choice Home
              </span>
              <span className="font-body text-[11px] leading-[16px] text-on-surface-variant truncate">
                {roleSubtitle}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:flex w-60 shrink-0 min-h-screen sticky top-0 h-screen bg-surface-container-low border-r border-outline-variant p-4 flex-col justify-between">
        {sidebarContent}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-on-surface/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] h-full bg-surface-container-low border-r border-outline-variant p-4 flex flex-col justify-between">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
