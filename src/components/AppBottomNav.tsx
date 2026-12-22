import { useAppTranslations } from '../utils/appTranslations';
import { useOrderChatUnreadCounts } from '../utils/orderGroupChatStore';

export type MainBottomTab = 'home' | 'services' | 'chat' | 'orders' | 'wallet';

interface AppBottomNavProps {
  activeTab: MainBottomTab;
  onSelectTab: (tab: MainBottomTab) => void;
  ordersCount?: number;
  unreadChatCount?: number;
  viewerId?: string;
}

export function AppBottomNav({
  activeTab,
  onSelectTab,
  ordersCount = 0,
  unreadChatCount,
  viewerId,
}: AppBottomNavProps) {
  const { t: at } = useAppTranslations();
  const { totalUnread } = useOrderChatUnreadCounts('customer', viewerId);
  const resolvedUnreadChat = typeof unreadChatCount === 'number' ? unreadChatCount : totalUnread;
  const navItems: Array<{
    id: MainBottomTab;
    label: string;
    icon: string;
  }> = [
    { id: 'home', label: at.navHome, icon: 'home' },
    { id: 'services', label: at.navService, icon: 'grid_view' },
    { id: 'chat', label: at.navChat, icon: 'chat' },
    { id: 'orders', label: at.navOrders, icon: 'receipt_long' },
    { id: 'wallet', label: at.navWallet, icon: 'account_balance_wallet' },
  ];

  return (
    <nav
      aria-label="Primary Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#1C2541] border-t border-white/10 shadow-[0_-8px_28px_rgba(11,19,43,0.45)] pb-safe"
    >
      <div className="max-w-4xl mx-auto px-1 sm:px-4 h-16 grid grid-cols-5 items-center">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative h-full min-w-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer select-none ${
                isActive
                  ? 'text-[#FF6B35] font-bold'
                  : 'text-[#94A3B8] hover:text-white font-medium'
              }`}
            >
              <div className="relative flex items-center justify-center">
                <span
                  className="material-symbols-outlined text-[22px] leading-none"
                  style={{
                    fontVariationSettings: isActive
                      ? "'FILL' 1, 'wght' 600"
                      : "'FILL' 0, 'wght' 400",
                  }}
                >
                  {item.icon}
                </span>
                {item.id === 'chat' && resolvedUnreadChat > 0 && (
                  <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center leading-none tabular-nums shadow">
                    {resolvedUnreadChat > 99 ? '99+' : resolvedUnreadChat}
                  </span>
                )}
                {item.id === 'orders' && ordersCount > 0 && (
                  <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FF6B35] text-white text-[9px] font-extrabold flex items-center justify-center leading-none tabular-nums shadow">
                    {ordersCount > 99 ? '99+' : ordersCount}
                  </span>
                )}
              </div>
              <span
                className="text-[10px] sm:text-[11px] leading-tight whitespace-nowrap tracking-tight"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                {item.label}
              </span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-[#FF6B35] shadow-[0_0_8px_#FF6B35]"
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
