import { useMemo, type RefObject } from 'react';
import {
  formatAdminRoleLabel,
  useSuperAdminPanel,
  type SuperAdminPanelState,
} from '../../utils/adminPanelStore';
import type { ManagedServiceItem } from '../../utils/adminServicesStore';
import type { CustomerAccount, PartnerAccount } from '../../utils/authStorage';
import type { ZoneControlState } from '../../utils/zoneControlStore';
import type { ServiceSubTab } from './AdminSectionServices';
import type { TaxiAdminSubTab } from './AdminSectionTaxi';
import type { AdminPanelTab, NavEntry } from './adminModalNav';

export interface AdminGlobalSearchItem {
  id: string;
  category:
    | 'Section'
    | 'Service'
    | 'Catalog Item'
    | 'Customer'
    | 'Partner'
    | 'Order'
    | 'Zone'
    | 'Staff'
    | 'Credit / Udhar'
    | 'Coupon';
  title: string;
  subtitle: string;
  icon: string;
  targetTab: AdminPanelTab;
  serviceSubTab?: ServiceSubTab;
  taxiSubTab?: TaxiAdminSubTab;
  searchBlob: string;
}

const SECTION_KEYWORDS: Record<string, string> = {
  roles: 'roles sub admin staff permissions access',
  'manage-services': 'add edit services custom service toggle status on off',
  'company-accounts': 'company bank accounts iban swift mobile pay',
  'payment-proofs': 'customer payment photos screenshots verification receipt',
  dashboard: 'main dashboard overview summary stats',
  'live-orders': 'live orders tracking cash card online payment clear delivery status all 7 services',
  'my-commission': 'my commission earning profit income wallet',
  'credit-udhar': 'credit udhar 1 month due balance recovery ledger',
  'referral-tracking': 'referrals send join sender joiner customer partner invite link code qr bonus',
  'customer-partner-accounts': 'customer partner accounts name mobile email accept reject delete documents photos',
  'users-partners': 'users management customer partner approvals directory',
  'partner-management': 'partner management all 7 eats mart marketplace smart drive home service spa taxi partner details commission approve reject block',
  users: 'user management customers list block wallet',
  providers: 'provider docs documents license emirates id verification',
  'services-hub': 'all services icons hub sub services directory',
  spa: 'spa center salon staff slots massage beauty',
  drive: 'smart drive vehicles pickup recovery truck driver',
  eats: 'smart eats restaurant food menu rider delivery',
  marketplace: 'marketplace shop seller products returns',
  homeservices: 'home service plumber electrician ac technician cleaner',
  mart: 'mart grocery store supermarket items',
  taxi: 'taxi service cab captain meter rides km rates referral',
  'commission-settings': 'commission settings percentage fixed aed minimum commission eats spa mart taxi home service marketplace',
  payments: 'payment commission rates charges finance',
  payouts: 'service payouts bank transfer partner settlement',
  promos: 'promo coupons discount code voucher',
  notifications: 'push banners ads slides notifications',
  support: 'support chat tickets help complaint',
  reviews: 'ratings reviews feedback stars',
  'city-settings': 'map zone km radius control service radius configured zones settings area pins',
  reports: 'reports csv pdf export analytics download',
  'delivery-boys': 'delivery boy rider bike settings base fare per km rate commission auto block cash limit live map online riders eats mart marketplace incentive bonus penalty fine rating duty shift fake gps geofence',
  'delivery-cash': 'delivery cash collection settlement due company bank receipt approve cash received office drop auto adjust card earnings',
  'delivery-emergency': 'emergency sos alert rider accident robbery breakdown medical call live map resolved pending',
  'delivery-accidents': 'accident reports insurance claim amount photos description delivery safety',
};

export function AdminGlobalSearchBar({
  searchRef,
  inputRef,
  globalSearchQuery,
  setGlobalSearchQuery,
  isSearchDropdownOpen,
  setIsSearchDropdownOpen,
  visibleNavItems,
  services,
  taxiService,
  customers,
  partners,
  orders,
  panel,
  zoneControlState,
  onSelectResult,
}: {
  searchRef: RefObject<HTMLDivElement | null>;
  inputRef: RefObject<HTMLInputElement | null>;
  globalSearchQuery: string;
  setGlobalSearchQuery: (q: string) => void;
  isSearchDropdownOpen: boolean;
  setIsSearchDropdownOpen: (open: boolean) => void;
  visibleNavItems: NavEntry[];
  services: ManagedServiceItem[];
  taxiService: ManagedServiceItem;
  customers: CustomerAccount[];
  partners: PartnerAccount[];
  orders: ReturnType<typeof useSuperAdminPanel>['orders'];
  panel: SuperAdminPanelState;
  zoneControlState: ZoneControlState;
  onSelectResult: (item: AdminGlobalSearchItem) => void;
}) {
  const adminSearchResults = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q) return { items: [] as AdminGlobalSearchItem[], totalMatches: 0 };

    const allowedTabSet = new Set(visibleNavItems.map((n) => n.id));
    const pickAllowedTab = (candidates: AdminPanelTab[]): AdminPanelTab | null =>
      candidates.find((c) => allowedTabSet.has(c)) ?? null;

    const pool: AdminGlobalSearchItem[] = [];

    visibleNavItems.forEach((nav) => {
      pool.push({
        id: `nav-${nav.id}`,
        category: 'Section',
        title: nav.label,
        subtitle: `${nav.group} · Admin Section`,
        icon: nav.icon,
        targetTab: nav.id,
        searchBlob: `${nav.label} ${nav.id} ${nav.group} ${SECTION_KEYWORDS[nav.id] || ''}`.toLowerCase(),
      });
    });

    [...services, taxiService].forEach((svc) => {
      const target = pickAllowedTab([svc.id, 'services-hub', 'manage-services']);
      if (!target) return;
      pool.push({
        id: `svc-${svc.id}`,
        category: 'Service',
        title: svc.title,
        subtitle: `${svc.subtitle} · Status: ${svc.enabled ? 'ON' : 'OFF'} · ${svc.catalog.length} Items`,
        icon: svc.id === 'mart' ? 'shopping_cart' : svc.iconName || 'category',
        targetTab: target,
        searchBlob: `${svc.title} ${svc.id} ${svc.subtitle} ${svc.description} ${svc.enabled ? 'on active' : 'off disabled'}`.toLowerCase(),
      });

      svc.catalog.forEach((cat) => {
        pool.push({
          id: `cat-${svc.id}-${cat.id}`,
          category: 'Catalog Item',
          title: cat.name,
          subtitle: `${svc.title} · ${cat.category || 'Catalog'} · ${cat.priceAmount} · ${cat.eta}`,
          icon: 'inventory_2',
          targetTab: target,
          serviceSubTab: svc.id !== 'taxi' && target === svc.id ? 'catalog-pricing' : undefined,
          taxiSubTab: svc.id === 'taxi' && target === 'taxi' ? 'rates' : undefined,
          searchBlob: `${cat.name} ${cat.category || ''} ${cat.description || ''} ${cat.priceAmount} ${svc.title} ${svc.id}`.toLowerCase(),
        });
      });
    });

    const customerTab = pickAllowedTab(['users-partners', 'users']);
    if (customerTab) {
      customers.forEach((c) => {
        const ov = panel.userOverrides[c.id];
        pool.push({
          id: `cust-${c.id}`,
          category: 'Customer',
          title: c.name,
          subtitle: `${c.mobile} · ${c.email || 'No Email'} · ${ov?.city || c.customerCountry || c.countryCode}`,
          icon: 'person',
          targetTab: customerTab,
          searchBlob: `${c.name} ${c.id} ${c.mobile} ${c.email || ''} ${ov?.city || ''} ${c.customerCountry || ''} ${c.countryCode}`.toLowerCase(),
        });
      });
    }

    const seenPartnerIds = new Set<string>();
    panel.providers.forEach((p) => {
      seenPartnerIds.add(p.id);
      const isTaxi = p.originalServiceId === 'taxi' || Boolean(p.registrationProfile?.taxiDetails);
      const svcTabId: AdminPanelTab = isTaxi ? 'taxi' : p.serviceId;
      const target = pickAllowedTab(['providers', 'users-partners', svcTabId]);
      if (!target) return;
      pool.push({
        id: `prov-${p.id}`,
        category: 'Partner',
        title: p.name,
        subtitle: `${p.roleLabel} · ${p.contactNumber} · ${p.city}${p.area ? `, ${p.area}` : ''} · ${p.status}`,
        icon: 'badge',
        targetTab: target,
        serviceSubTab: target === svcTabId && target !== 'taxi' ? 'partners-approvals' : undefined,
        taxiSubTab: target === 'taxi' ? 'partners' : undefined,
        searchBlob: `${p.name} ${p.id} ${p.roleLabel} ${p.serviceId} ${p.originalServiceId || ''} ${p.email} ${p.contactNumber} ${p.city} ${p.area} ${p.skill || ''} ${p.plateNumber || ''} ${p.vehicleModel || ''} ${p.registrationProfile?.businessName || ''} ${p.status}`.toLowerCase(),
      });
    });
    partners.forEach((pt) => {
      if (seenPartnerIds.has(pt.id)) return;
      const target = pickAllowedTab(['users-partners', 'providers', pt.serviceId]);
      if (!target) return;
      pool.push({
        id: `partner-${pt.id}`,
        category: 'Partner',
        title: pt.name,
        subtitle: `${pt.serviceId.toUpperCase()} · ${pt.mobile} · ${pt.partnerCity || pt.partnerCountry || pt.countryCode}`,
        icon: 'storefront',
        targetTab: target,
        searchBlob: `${pt.name} ${pt.id} ${pt.serviceId} ${pt.email || ''} ${pt.mobile} ${pt.partnerCity || ''} ${pt.partnerCountry || ''} ${pt.registrationProfile?.businessName || ''}`.toLowerCase(),
      });
    });

    orders.forEach((ord) => {
      const target = pickAllowedTab(['live-orders', ord.serviceId, 'payments', 'payouts', 'reports']);
      if (!target) return;
      pool.push({
        id: `ord-${ord.id}`,
        category: 'Order',
        title: `${ord.serviceTitle} · ${ord.id}`,
        subtitle: `${ord.itemsSummary} · ${ord.address} · ${ord.status || 'Pending'}`,
        icon: 'receipt_long',
        targetTab: target,
        serviceSubTab: target === ord.serviceId && target !== 'taxi' ? 'orders-bookings' : undefined,
        taxiSubTab: target === 'taxi' ? 'rides' : undefined,
        searchBlob: `${ord.id} ${ord.serviceTitle} ${ord.serviceId} ${ord.itemsSummary} ${ord.address} ${ord.status || ''}`.toLowerCase(),
      });
    });

    if (allowedTabSet.has('city-settings')) {
      zoneControlState.zones.forEach((z) => {
        pool.push({
          id: `zone-${z.id}`,
          category: 'Zone',
          title: z.name,
          subtitle: `${z.city} (${z.countryCode}) · ${z.radiusKm} KM · ${z.enabled ? 'Active' : 'Off'}`,
          icon: 'location_on',
          targetTab: 'city-settings',
          searchBlob: `${z.name} ${z.city} ${z.countryCode} ${z.id} zone map radius`.toLowerCase(),
        });
      });
    }

    if (allowedTabSet.has('roles')) {
      (panel.staff || []).forEach((st) => {
        pool.push({
          id: `staff-${st.id}`,
          category: 'Staff',
          title: st.name,
          subtitle: `${formatAdminRoleLabel(st.role, st.designation)} · ${st.mobileNumber} · ID: ${st.idNumber}`,
          icon: 'admin_panel_settings',
          targetTab: 'roles',
          searchBlob: `${st.name} ${st.email} ${st.mobileNumber} ${st.idNumber} ${st.role} ${st.designation || ''}`.toLowerCase(),
        });
      });
    }

    if (allowedTabSet.has('credit-udhar')) {
      (panel.creditUdharLedger || []).forEach((u) => {
        pool.push({
          id: `udhar-${u.id}`,
          category: 'Credit / Udhar',
          title: u.fullName,
          subtitle: `${u.accountType.toUpperCase()} · ${u.mobile} · ${u.city} · Due: ${u.dueDate}`,
          icon: 'account_balance_wallet',
          targetTab: 'credit-udhar',
          searchBlob: `${u.fullName} ${u.mobile} ${u.city} ${u.accountType} ${u.note || ''} ${u.status}`.toLowerCase(),
        });
      });
    }

    if (allowedTabSet.has('promos')) {
      (panel.coupons || []).forEach((cp) => {
        const svcList = (cp.services || []).join(', ') || 'All Services';
        pool.push({
          id: `coupon-${cp.id}`,
          category: 'Coupon',
          title: cp.code,
          subtitle: `${cp.title} · ${cp.discountPct}% OFF · ${svcList}`,
          icon: 'redeem',
          targetTab: 'promos',
          searchBlob: `${cp.code} ${cp.title} ${svcList} ${(cp.cities || []).join(' ')} ${cp.festivalName || ''} promo coupon discount`.toLowerCase(),
        });
      });
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const matches = pool.filter((item) => tokens.every((t) => item.searchBlob.includes(t)));
    return { items: matches.slice(0, 24), totalMatches: matches.length };
  }, [
    globalSearchQuery,
    visibleNavItems,
    services,
    taxiService,
    customers,
    panel.userOverrides,
    panel.providers,
    panel.staff,
    panel.creditUdharLedger,
    panel.coupons,
    partners,
    orders,
    zoneControlState.zones,
  ]);

  return (
    <div
      ref={searchRef}
      className="shrink-0 bg-slate-50 border-b border-slate-200 px-3 sm:px-6 py-2 relative z-40"
    >
      <div className="max-w-4xl relative flex items-center gap-2">
        <div className="relative flex-1">
          <span className="material-symbols-outlined text-[18px] text-orange-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
            search
          </span>
          <input
            ref={inputRef}
            id="adminGlobalSearchInput"
            type="text"
            value={globalSearchQuery}
            onFocus={() => setIsSearchDropdownOpen(true)}
            onChange={(e) => {
              setGlobalSearchQuery(e.target.value);
              setIsSearchDropdownOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && adminSearchResults.items.length > 0) {
                e.preventDefault();
                onSelectResult(adminSearchResults.items[0]);
              }
            }}
            placeholder="Search anything in Admin (Sections, Services, Customers, Partners, Mobile, Orders, Zones, Udhar...)"
            aria-label="Search Admin Account"
            autoComplete="off"
            className="w-full bg-white border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 rounded-xl pl-9 pr-20 py-2 text-xs sm:text-sm font-semibold text-slate-900 placeholder-slate-400 outline-none shadow-xs"
          />
          {globalSearchQuery.trim() && (
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-extrabold">
                {adminSearchResults.totalMatches}
              </span>
              <button
                type="button"
                onClick={() => {
                  setGlobalSearchQuery('');
                  setIsSearchDropdownOpen(false);
                  inputRef.current?.focus();
                }}
                title="Clear Search"
                className="w-5 h-5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {isSearchDropdownOpen && globalSearchQuery.trim().length > 0 && (
        <div className="absolute left-3 right-3 sm:left-6 sm:right-6 top-full mt-1 max-w-4xl z-50 rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[60vh] flex flex-col">
          <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Search Results for &ldquo;{globalSearchQuery.trim()}&rdquo;</span>
            <span>
              {adminSearchResults.totalMatches} match{adminSearchResults.totalMatches === 1 ? '' : 'es'}
              {adminSearchResults.totalMatches > adminSearchResults.items.length
                ? ` (showing top ${adminSearchResults.items.length})`
                : ''}
            </span>
          </div>

          {adminSearchResults.items.length === 0 ? (
            <div className="p-5 text-center space-y-1">
              <span className="material-symbols-outlined text-2xl text-slate-400">search_off</span>
              <p className="text-xs font-bold text-slate-700">
                No matching section, service, user, partner, order, or zone found.
              </p>
              <p className="text-[11px] text-slate-500">
                Try another name, service title, mobile number, order ID, or city.
              </p>
            </div>
          ) : (
            <div className="overflow-y-auto divide-y divide-slate-100">
              {adminSearchResults.items.map((item) => {
                const badgeColor =
                  item.category === 'Section'
                    ? 'bg-orange-100 text-orange-800 border-orange-200'
                    : item.category === 'Service'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : item.category === 'Catalog Item'
                        ? 'bg-teal-100 text-teal-800 border-teal-200'
                        : item.category === 'Customer'
                          ? 'bg-blue-100 text-blue-800 border-blue-200'
                          : item.category === 'Partner'
                            ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                            : item.category === 'Order'
                              ? 'bg-amber-100 text-amber-900 border-amber-200'
                              : item.category === 'Zone'
                                ? 'bg-purple-100 text-purple-800 border-purple-200'
                                : item.category === 'Credit / Udhar'
                                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                                  : 'bg-slate-100 text-slate-800 border-slate-200';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectResult(item)}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-orange-50/70 transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {item.title}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-black uppercase shrink-0 ${badgeColor}`}
                        >
                          {item.category}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-slate-600 truncate">
                        {item.subtitle}
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[16px] text-slate-400 shrink-0">
                      arrow_forward
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
