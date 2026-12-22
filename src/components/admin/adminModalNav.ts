import { ALL_COUNTRIES, CountryItem, DEFAULT_COUNTRY } from '../../data/countriesData';

export type AdminPanelTab =
  | 'owner-live'
  | 'dashboard'
  | 'live-orders'
  | 'my-commission'
  | 'company-accounts'
  | 'wallet-topups'
  | 'payment-proofs'
  | 'roles'
  | 'managers'
  | 'credit-udhar'
  | 'settlement-48h'
  | 'partner-warning'
  | 'referral-tracking'
  | 'customer-partner-accounts'
  | 'users-partners'
  | 'partner-management'
  | 'users'
  | 'providers'
  | 'manage-services'
  | 'manage-home-services'
  | 'services-hub'
  | 'km-range'
  | 'spa'
  | 'drive'
  | 'eats'
  | 'marketplace'
  | 'homeservices'
  | 'mart'
  | 'taxi'
  | 'delivery-boys'
  | 'delivery-cash'
  | 'delivery-emergency'
  | 'delivery-accidents'
  | 'payments'
  | 'payment-settings'
  | 'commission-settings'
  | 'payouts'
  | 'promos'
  | 'notifications'
  | 'support'
  | 'reviews'
  | 'city-settings'
  | 'reports'
  | (string & {});

export interface NavEntry {
  id: AdminPanelTab;
  label: string;
  icon: string;
  group: 'Core' | '8 Services' | 'Operations';
}

export const ALL_NAV_ITEMS: NavEntry[] = [
  { id: 'owner-live', label: '00. Owner Live Dashboard (Firestore)', icon: 'monitoring', group: 'Core' },
  { id: 'roles', label: '01. Roles & Sub-Admin', icon: 'admin_panel_settings', group: 'Core' },
  { id: 'managers', label: '01a. Company Managers', icon: 'manage_accounts', group: 'Core' },
  { id: 'commission-settings', label: 'Commission Settings', icon: 'percent', group: 'Core' },
  { id: 'manage-services', label: 'Add & Edit Services', icon: 'add_business', group: 'Core' },
  { id: 'manage-home-services', label: 'Manage Home Services', icon: 'home_repair_service', group: 'Core' },
  { id: 'company-accounts', label: 'Company Bank Accounts', icon: 'account_balance', group: 'Core' },
  { id: 'wallet-topups', label: 'Wallet Top-up Requests', icon: 'account_balance_wallet', group: 'Core' },
  { id: 'payment-proofs', label: 'Customer Payment Photos', icon: 'photo_library', group: 'Core' },
  { id: 'dashboard', label: '02. Main Dashboard', icon: 'dashboard', group: 'Core' },
  { id: 'live-orders', label: 'Live Orders (All 8)', icon: 'local_shipping', group: 'Core' },
  { id: 'delivery-cash', label: 'Delivery > Cash Collection', icon: 'payments', group: 'Core' },
  { id: 'delivery-emergency', label: 'Emergency (SOS)', icon: 'emergency', group: 'Core' },
  { id: 'delivery-accidents', label: 'Delivery > Accident Reports', icon: 'personal_injury', group: 'Core' },
  { id: 'my-commission', label: 'MY COMMISSION EARNING', icon: 'account_balance_wallet', group: 'Core' },
  { id: 'settlement-48h', label: '48h Payment Control', icon: 'gavel', group: 'Core' },
  { id: 'partner-warning', label: 'Partner Warning / Announcement Control', icon: 'campaign', group: 'Core' },
  { id: 'credit-udhar', label: 'Credit / Udhar (1 Month Due)', icon: 'receipt_long', group: 'Core' },
  { id: 'referral-tracking', label: 'Referrals (Send & Join)', icon: 'group_add', group: 'Core' },
  { id: 'customer-partner-accounts', label: 'Customer & Partner Accounts', icon: 'how_to_reg', group: 'Core' },
  { id: 'users-partners', label: 'Users Management - Customer and Partner', icon: 'manage_accounts', group: 'Core' },
  { id: 'partner-management', label: 'Partner Management (All 8)', icon: 'storefront', group: 'Core' },
  { id: 'users', label: '03. User Management', icon: 'group', group: 'Core' },
  { id: 'providers', label: '04. Provider & Docs', icon: 'verified_user', group: 'Core' },
  { id: 'services-hub', label: '05a. All 8 Services Hub & Controls', icon: 'apps', group: '8 Services' },
  { id: 'km-range', label: '05b. Kilometer Range (8 Services)', icon: 'radar', group: '8 Services' },
  { id: 'eats', label: '05. Smart Eats', icon: 'restaurant', group: '8 Services' },
  { id: 'mart', label: '06. MART', icon: 'shopping_cart', group: '8 Services' },
  { id: 'spa', label: '07. SPA Center', icon: 'spa', group: '8 Services' },
  { id: 'marketplace', label: '08. Marketplace', icon: 'storefront', group: '8 Services' },
  { id: 'taxi', label: '09. Taxi Service', icon: 'local_taxi', group: '8 Services' },
  { id: 'delivery-boys', label: '10. Delivery Boy (Riders & Map)', icon: 'two_wheeler', group: '8 Services' },
  { id: 'homeservices', label: '11. Home Service', icon: 'home_repair_service', group: '8 Services' },
  { id: 'drive', label: '12. Smart Drive', icon: 'directions_car', group: '8 Services' },
  { id: 'payments', label: '11. Payment & Commission', icon: 'payments', group: 'Operations' },
  { id: 'payment-settings', label: 'Payment Settings', icon: 'credit_card', group: 'Operations' },
  { id: 'payouts', label: '12. Service Payouts (8 Services)', icon: 'account_balance_wallet', group: 'Operations' },
  { id: 'promos', label: '13. Promo & Coupons', icon: 'redeem', group: 'Operations' },
  { id: 'notifications', label: '14. Push & Banners', icon: 'campaign', group: 'Operations' },
  { id: 'support', label: '15. Support & Chat', icon: 'support_agent', group: 'Operations' },
  { id: 'reviews', label: '16. Ratings & Reviews', icon: 'star', group: 'Operations' },
  { id: 'city-settings', label: '17. Map, Zone & Settings', icon: 'map', group: 'Operations' },
  { id: 'reports', label: '18. Reports (CSV/PDF)', icon: 'analytics', group: 'Operations' },
];

export function formatCurrentLoginClock(): string {
  return new Date().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function detectCountryAndLocalDigits(rawMobile?: string): {
  country: CountryItem;
  local: string;
} {
  const trimmed = String(rawMobile || '').trim();
  if (!trimmed) return { country: DEFAULT_COUNTRY, local: '' };
  const cleanPlus = trimmed.replace(/[\s()-]/g, '');
  const sortedByDialLength = [...ALL_COUNTRIES].sort(
    (a, b) => b.dialCode.replace(/\D/g, '').length - a.dialCode.replace(/\D/g, '').length
  );
  const matchedCountry = sortedByDialLength.find((c) => {
    const dialDigits = c.dialCode.replace(/\D/g, '');
    return (
      dialDigits.length > 0 &&
      (cleanPlus.startsWith(`+${dialDigits}`) || cleanPlus.startsWith(`00${dialDigits}`))
    );
  });
  if (matchedCountry) {
    const dialDigits = matchedCountry.dialCode.replace(/\D/g, '');
    const stripped = cleanPlus.startsWith('+')
      ? cleanPlus.slice(1 + dialDigits.length)
      : cleanPlus.slice(2 + dialDigits.length);
    return { country: matchedCountry, local: stripped };
  }
  return { country: DEFAULT_COUNTRY, local: trimmed };
}

export function getTabBadgeStyle(
  tabId: AdminPanelTab,
  isActive: boolean,
  counts: {
    pendingProofCount: number;
    oneMonthDueCount: number;
    overdue48hCount?: number;
    pendingDeliveryReceiptsCount: number;
    pendingSosCount: number;
    pendingAccidentsCount: number;
  }
): string {
  if (tabId === 'settlement-48h' && (counts.overdue48hCount ?? 0) > 0) {
    return isActive
      ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
      : 'bg-rose-100 hover:bg-rose-200 text-rose-900 border-rose-400';
  }
  if (tabId === 'partner-warning') {
    return isActive
      ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
      : 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300';
  }
  if (tabId === 'payment-proofs' && counts.pendingProofCount > 0) {
    return isActive
      ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
      : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-400';
  }
  if (tabId === 'credit-udhar' && counts.oneMonthDueCount > 0) {
    return isActive
      ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
      : 'bg-rose-100 hover:bg-rose-200 text-rose-900 border-rose-400';
  }
  if (tabId === 'roles') {
    return isActive
      ? 'bg-orange-500 text-white border-orange-600 shadow-sm'
      : 'bg-orange-100 hover:bg-orange-200 text-orange-900 border-orange-300';
  }
  if (tabId === 'managers') {
    return isActive
      ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
      : 'bg-indigo-100 hover:bg-indigo-200 text-indigo-950 border-indigo-300';
  }
  if (tabId === 'manage-services' || tabId === 'manage-home-services') {
    return isActive
      ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300';
  }
  if (tabId === 'commission-settings') {
    return isActive
      ? 'bg-orange-600 text-white border-orange-700 shadow-sm'
      : 'bg-orange-50 hover:bg-orange-100 text-orange-950 border-orange-300';
  }
  if (tabId === 'my-commission') {
    return isActive
      ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
      : 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-600 shadow-sm';
  }
  if (tabId === 'owner-live') {
    return isActive
      ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
      : 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-600 shadow-sm';
  }
  if (tabId === 'dashboard') {
    return isActive
      ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
      : 'bg-blue-500 hover:bg-blue-600 text-white border-blue-600 shadow-sm';
  }
  if (tabId === 'live-orders') {
    return isActive
      ? 'bg-orange-600 text-white border-orange-700 shadow-sm'
      : 'bg-orange-100 hover:bg-orange-200 text-orange-950 border-orange-400';
  }
  if (tabId === 'referral-tracking') {
    return isActive
      ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border-emerald-300';
  }
  if (tabId === 'customer-partner-accounts') {
    return isActive
      ? 'bg-orange-600 text-white border-orange-700 shadow-sm'
      : 'bg-orange-50 hover:bg-orange-100 text-orange-950 border-orange-300';
  }
  if (tabId === 'partner-management') {
    return isActive
      ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-950 border-indigo-300';
  }
  if (tabId === 'delivery-boys') {
    return isActive
      ? 'bg-orange-600 text-white border-orange-700 shadow-sm'
      : 'bg-orange-50 hover:bg-orange-100 text-orange-950 border-orange-300';
  }
  if (tabId === 'delivery-cash') {
    return isActive
      ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
      : counts.pendingDeliveryReceiptsCount > 0
        ? 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-400'
        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border-emerald-300';
  }
  if (tabId === 'delivery-emergency') {
    return isActive
      ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
      : counts.pendingSosCount > 0
        ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
        : 'bg-rose-50 hover:bg-rose-100 text-rose-950 border-rose-300';
  }
  if (tabId === 'delivery-accidents') {
    return isActive
      ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
      : counts.pendingAccidentsCount > 0
        ? 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-400'
        : 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300';
  }
  return isActive
    ? 'bg-orange-500 text-white border-orange-600 shadow-sm'
    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300';
}
