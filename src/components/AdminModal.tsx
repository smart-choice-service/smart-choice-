import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { AdminCurrencyProvider } from '../context/CurrencyContext';
import { TAXI_SERVICE_ITEM, type ServiceItem } from '../data/servicesData';
import {
  type AdminStaffAccount,
  formatAdminRoleLabel,
  getAdminActiveCurrencyInfo,
  getAdminPortalHeaders,
  getDefaultAllowedSectionsForRole,
  hydrateUdharRemindersFromServer,
  isCreditUdharOneMonthDue,
  runUdharReminderDispatchCycle,
  saveActiveAdminStaffSession,
  setAdminCountryFilterMode,
  sortCreditUdharPriority,
  syncAdminStaffListToStore,
  syncUdharStateToServer,
  updateSuperAdminState,
  useReferralActivityLogs,
  useSuperAdminPanel,
  type SuperAdminPanelState,
} from '../utils/adminPanelStore';
import {
  clearAdminSession,
  resetAllAdminOverrides,
  useAdminPlatformData,
} from '../utils/adminServicesStore';
import type { CustomerAccount, PartnerAccount } from '../utils/authStorage';
import {
  activateDeliveryBoyFirestoreSync,
  hydrateDeliveryStateFromServer,
  playAdminSosAlarmSound,
  useDeliveryBoyStore,
  type DeliverySosAlert,
} from '../utils/deliveryBoyStore';
import { usePaymentProofs } from '../utils/paymentProofStore';
import {
  hydrateCustomersFromServer,
  hydratePartnerRegistrationsFromServer,
  hydrateServiceOrdersFromServer,
} from '../utils/realtimeOrderSync';
import { useServiceFinance } from '../utils/serviceFinanceStore';
import { useAllTaxiReferralAdminData } from '../utils/taxiAdminStore';
import { useZoneControl } from '../utils/zoneControlStore';
import { CountryFlagBadge } from './CountryFlagBadge';
import { ActionButton } from './ui/ActionButton';
import type { AdminGlobalSearchItem } from './admin/AdminGlobalSearchBar';
import { AdminSectionErrorBoundary } from './admin/AdminSectionErrorBoundary';
import type { ServiceSubTab } from './admin/AdminSectionServices';
import type { TaxiAdminSubTab } from './admin/AdminSectionTaxi';
import {
  ALL_NAV_ITEMS,
  formatCurrentLoginClock,
  getTabBadgeStyle,
  type AdminPanelTab,
  type NavEntry,
} from './admin/adminModalNav';

const AdminAuthGate = lazy(() =>
  import('./admin/AdminAuthGate').then((m) => ({ default: m.AdminAuthGate }))
);
const AdminGlobalSearchBar = lazy(() =>
  import('./admin/AdminGlobalSearchBar').then((m) => ({ default: m.AdminGlobalSearchBar }))
);
const AdminTopCreditUdharAlertBanner = lazy(() =>
  import('./admin/AdminTopCreditUdharAlertBanner').then((m) => ({
    default: m.AdminTopCreditUdharAlertBanner,
  }))
);
const AdminServicesHubView = lazy(() =>
  import('./admin/AdminServicesHubView').then((m) => ({ default: m.AdminServicesHubView }))
);
const AdminEmergencySosPopup = lazy(() =>
  import('./admin/AdminModalsOverlay').then((m) => ({ default: m.AdminEmergencySosPopup }))
);
const AdminOwnMobileModal = lazy(() =>
  import('./admin/AdminModalsOverlay').then((m) => ({ default: m.AdminOwnMobileModal }))
);

const AdminSectionDashboard = lazy(() =>
  import('./admin/AdminSectionDashboard').then((m) => ({ default: m.AdminSectionDashboard }))
);
const AdminLiveOrdersPanel = lazy(() =>
  import('./admin/AdminLiveOrdersPanel').then((m) => ({ default: m.AdminLiveOrdersPanel }))
);
const AdminSectionKmRange = lazy(() =>
  import('./admin/AdminSectionKmRange').then((m) => ({ default: m.AdminSectionKmRange }))
);
const AdminSectionPaymentSettings = lazy(() =>
  import('./admin/AdminSectionPaymentSettings').then((m) => ({
    default: m.AdminSectionPaymentSettings,
  }))
);
const AdminCommissionSettingsSection = lazy(() =>
  import('./admin/AdminCommissionSettingsSection').then((m) => ({
    default: m.AdminCommissionSettingsSection,
  }))
);
const AdminCommissionDashboard = lazy(() =>
  import('./admin/AdminCommissionDashboard').then((m) => ({ default: m.AdminCommissionDashboard }))
);
const AdminSectionCreditUdhar = lazy(() =>
  import('./admin/AdminSectionCreditUdhar').then((m) => ({ default: m.AdminSectionCreditUdhar }))
);
const AdminCompanyBankAccounts = lazy(() =>
  import('./admin/AdminCompanyBankAccounts').then((m) => ({ default: m.AdminCompanyBankAccounts }))
);
const AdminPaymentProofsPanel = lazy(() =>
  import('./admin/AdminPaymentProofsPanel').then((m) => ({ default: m.AdminPaymentProofsPanel }))
);
const AdminSectionRoles = lazy(() =>
  import('./admin/AdminSectionRoles').then((m) => ({ default: m.AdminSectionRoles }))
);
const AdminSectionManageServices = lazy(() =>
  import('./admin/AdminSectionManageServices').then((m) => ({
    default: m.AdminSectionManageServices,
  }))
);
const AdminSectionReferralTracking = lazy(() =>
  import('./admin/AdminSectionReferralTracking').then((m) => ({
    default: m.AdminSectionReferralTracking,
  }))
);
const AdminSectionCustomerPartnerAccounts = lazy(() =>
  import('./admin/AdminSectionCustomerPartnerAccounts').then((m) => ({
    default: m.AdminSectionCustomerPartnerAccounts,
  }))
);
const AdminSectionUsersPartnersHub = lazy(() =>
  import('./admin/AdminSectionUsersPartnersHub').then((m) => ({
    default: m.AdminSectionUsersPartnersHub,
  }))
);
const AdminSectionPartnerManagement = lazy(() =>
  import('./admin/AdminSectionPartnerManagement').then((m) => ({
    default: m.AdminSectionPartnerManagement,
  }))
);
const AdminSectionUsersProviders = lazy(() =>
  import('./admin/AdminSectionUsersProviders').then((m) => ({
    default: m.AdminSectionUsersProviders,
  }))
);
const AdminSectionServices = lazy(() =>
  import('./admin/AdminSectionServices').then((m) => ({ default: m.AdminSectionServices }))
);
const AdminSectionTaxi = lazy(() =>
  import('./admin/AdminSectionTaxi').then((m) => ({ default: m.AdminSectionTaxi }))
);
const AdminSectionDeliveryBoys = lazy(() =>
  import('./admin/AdminSectionDeliveryBoys').then((m) => ({ default: m.AdminSectionDeliveryBoys }))
);
const AdminSectionOperations = lazy(() =>
  import('./admin/AdminSectionOperations').then((m) => ({ default: m.AdminSectionOperations }))
);

interface AdminModalProps {
  isOpen: boolean;
  portalMode?: 'admin' | 'manager';
  onClose: () => void;
  onAdminLoginSuccess: (username: string) => void;
  onOpenService?: (service: ServiceItem) => void;
}

const SECTION_FALLBACK = (
  <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs font-bold text-slate-600 shadow-sm">
    Loading section...
  </div>
);

interface AdminAuthenticatedShellProps {
  activeStaff: AdminStaffAccount;
  panel: SuperAdminPanelState;
  customers: CustomerAccount[];
  partners: PartnerAccount[];
  orders: ReturnType<typeof useSuperAdminPanel>['orders'];
  services: ReturnType<typeof useSuperAdminPanel>['services'];
  adSlides: ReturnType<typeof useSuperAdminPanel>['adSlides'];
  onClose: () => void;
  onOpenService?: (service: ServiceItem) => void;
}

function AdminAuthenticatedShell({
  activeStaff,
  panel,
  customers,
  partners,
  orders,
  services,
  adSlides,
  onClose,
  onOpenService,
}: AdminAuthenticatedShellProps) {
  const paymentProofs = usePaymentProofs();
  const pendingProofCount = useMemo(
    () => paymentProofs.filter((p) => p.status === 'Pending Review').length,
    [paymentProofs]
  );
  const taxiReferralAdmin = useAllTaxiReferralAdminData();
  const referralLogs = useReferralActivityLogs();
  const referralLogsCount = referralLogs.length;
  const pendingTaxiWithdrawCount = useMemo(
    () =>
      taxiReferralAdmin.withdrawals.filter(
        (w) => w.status === 'Pending' || w.status === 'Approved'
      ).length,
    [taxiReferralAdmin.withdrawals]
  );
  const deliveryStore = useDeliveryBoyStore();
  const pendingDeliveryReceiptsCount = useMemo(
    () => deliveryStore.depositReceipts.filter((r) => r.status === 'Pending').length,
    [deliveryStore.depositReceipts]
  );
  const pendingSosAlerts = useMemo(
    () => deliveryStore.sosAlerts.filter((s) => s.status === 'Pending'),
    [deliveryStore.sosAlerts]
  );
  const pendingSosCount = pendingSosAlerts.length;
  const pendingAccidentsCount = useMemo(
    () => deliveryStore.accidentReports.filter((a) => a.status === 'Pending').length,
    [deliveryStore.accidentReports]
  );

  const zoneControlState = useZoneControl();
  const { services: platformServices, taxiService, deliveryService } = useAdminPlatformData();
  const finance = useServiceFinance();

  const [activeEmergencyPopup, setActiveEmergencyPopup] = useState<DeliverySosAlert | null>(null);
  const seenSosIdsRef = useRef<Set<string>>(new Set());
  const [liveLoginTime] = useState<string>(() => formatCurrentLoginClock());
  const [activeTab, setActiveTab] = useState<AdminPanelTab>('dashboard');
  const [serviceInitialSubTab, setServiceInitialSubTab] = useState<ServiceSubTab | undefined>(
    undefined
  );
  const [taxiInitialSubTab, setTaxiInitialSubTab] = useState<TaxiAdminSubTab | undefined>(
    undefined
  );
  const [toast, setToast] = useState<string | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const [isOwnMobileModalOpen, setIsOwnMobileModalOpen] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  const adminSearchRef = useRef<HTMLDivElement | null>(null);
  const adminSearchInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const pendingCustomersCount = useMemo(
    () =>
      customers.filter((c) => {
        const ov = panel.userOverrides[c.id];
        const st = ov?.accountStatus ?? (ov?.blocked ? 'blocked' : c.approvalStatus ?? 'approved');
        return st === 'pending';
      }).length,
    [customers, panel.userOverrides]
  );

  const pendingPartnersCount = useMemo(() => {
    const providerIds = new Set(panel.providers.map((p) => p.id));
    const provPending = panel.providers.filter(
      (p) => p.status === 'pending' || p.status === 'more_docs_requested'
    ).length;
    const extraPending = partners.filter(
      (pt) =>
        !providerIds.has(pt.id) &&
        (pt.approvalStatus === 'pending' || pt.approvalStatus === 'more_docs_requested')
    ).length;
    return provPending + extraPending;
  }, [panel.providers, partners]);

  const liveActiveOrdersCount = useMemo(
    () =>
      finance.orders.filter(
        (o) =>
          o.bookingStatus !== 'cancelled' &&
          o.payoutStatus !== 'Refunded' &&
          o.bookingStatus !== 'completed' &&
          (o.flowStageIndex ?? 0) < 5
      ).length,
    [finance.orders]
  );

  const allNavItemsWithCustom = useMemo<NavEntry[]>(() => {
    const customEntries: NavEntry[] = platformServices
      .filter((s) => s.isCustom)
      .map((s) => ({
        id: s.id,
        label: s.title,
        icon: s.iconName || 'category',
        group: '8 Services' as const,
      }));
    if (customEntries.length === 0) return ALL_NAV_ITEMS;
    const driveIndex = ALL_NAV_ITEMS.findIndex((i) => i.id === 'drive');
    if (driveIndex === -1) return [...ALL_NAV_ITEMS, ...customEntries];
    return [
      ...ALL_NAV_ITEMS.slice(0, driveIndex + 1),
      ...customEntries,
      ...ALL_NAV_ITEMS.slice(driveIndex + 1),
    ];
  }, [platformServices]);

  const isCommissionSettingsAdmin =
    activeStaff.role === 'super_admin' || activeStaff.role === 'account_admin';

  const visibleNavItems = useMemo(() => {
    if (activeStaff.role === 'super_admin') {
      return allNavItemsWithCustom;
    }
    const allowedList = Array.isArray(activeStaff.allowedSections)
      ? activeStaff.allowedSections
      : getDefaultAllowedSectionsForRole(activeStaff.role);
    const allowedSet = new Set(allowedList);
    if (activeStaff.role === 'account_admin') {
      allowedSet.add('commission-settings');
    } else {
      allowedSet.delete('commission-settings');
    }
    return allNavItemsWithCustom.filter(
      (item) =>
        (item.id !== 'commission-settings' || isCommissionSettingsAdmin) &&
        allowedSet.has(item.id)
    );
  }, [activeStaff, allNavItemsWithCustom, isCommissionSettingsAdmin]);

  const canAccessSosPopup =
    activeStaff.role === 'super_admin' ||
    visibleNavItems.some((item) => item.id === 'delivery-emergency' || item.id === 'delivery-boys');

  const oneMonthDueCredits = useMemo(
    () =>
      sortCreditUdharPriority(panel.creditUdharLedger || []).filter((e) =>
        isCreditUdharOneMonthDue(e)
      ),
    [panel.creditUdharLedger]
  );

  const showNotice = (msg: string) => {
    setToast(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
      noticeTimerRef.current = null;
    }, 2000);
  };

  const clearActiveAdminAuth = () => {
    void fetch('/api/admin-portal/logout', {
      method: 'POST',
      credentials: 'include',
      headers: getAdminPortalHeaders(),
    }).catch(() => null);
    clearAdminSession();
    saveActiveAdminStaffSession(null);
    setGlobalSearchQuery('');
    setIsSearchDropdownOpen(false);
    setIsOwnMobileModalOpen(false);
  };

  const handleBackAndLogout = () => {
    clearActiveAdminAuth();
    onClose();
  };

  const handleSignOut = () => {
    clearActiveAdminAuth();
  };

  useEffect(() => {
    activateDeliveryBoyFirestoreSync();
    fetch('/api/admin-portal/staff', {
      credentials: 'include',
      headers: getAdminPortalHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.ok && Array.isArray(data.staff)) {
          syncAdminStaffListToStore(data.staff as AdminStaffAccount[]);
        }
      })
      .catch(() => null);

    void hydrateUdharRemindersFromServer().then(() => syncUdharStateToServer());
    void hydrateCustomersFromServer();
    void hydratePartnerRegistrationsFromServer();
    void hydrateDeliveryStateFromServer();

    if (activeStaff.role === 'super_admin') {
      void runUdharReminderDispatchCycle({ forceManual: false });
    }

    if (typeof window !== 'undefined') {
      (window as unknown as { __SC_ADMIN_MODAL_OPEN__?: boolean }).__SC_ADMIN_MODAL_OPEN__ = true;
    }
    return () => {
      if (typeof window !== 'undefined') {
        (window as unknown as { __SC_ADMIN_MODAL_OPEN__?: boolean }).__SC_ADMIN_MODAL_OPEN__ = false;
      }
    };
  }, [activeStaff.id, activeStaff.role]);

  useEffect(() => {
    if (!canAccessSosPopup || pendingSosAlerts.length === 0) {
      setActiveEmergencyPopup(null);
      return;
    }
    const unseen = pendingSosAlerts.find((a) => !seenSosIdsRef.current.has(a.id));
    if (unseen) {
      seenSosIdsRef.current.add(unseen.id);
      playAdminSosAlarmSound();
      setActiveEmergencyPopup(unseen);
    }
  }, [canAccessSosPopup, pendingSosAlerts]);

  useEffect(() => {
    if (!canAccessSosPopup) return;
    const onSosEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<DeliverySosAlert>).detail;
      if (detail && detail.status === 'Pending') {
        seenSosIdsRef.current.add(detail.id);
        playAdminSosAlarmSound();
        setActiveEmergencyPopup(detail);
      }
    };
    window.addEventListener('sc-delivery-sos-alert', onSosEvent);
    return () => window.removeEventListener('sc-delivery-sos-alert', onSosEvent);
  }, [canAccessSosPopup]);

  useEffect(() => {
    if (visibleNavItems.length === 0) return;
    if (!visibleNavItems.some((item) => item.id === activeTab)) {
      setActiveTab(visibleNavItems[0].id);
    }
  }, [visibleNavItems, activeTab]);

  const handleBackRef = useRef(handleBackAndLogout);
  handleBackRef.current = handleBackAndLogout;
  const isSearchActiveRef = useRef(false);
  isSearchActiveRef.current = isSearchDropdownOpen || globalSearchQuery.trim().length > 0;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isSearchActiveRef.current) {
          e.preventDefault();
          setGlobalSearchQuery('');
          setIsSearchDropdownOpen(false);
          adminSearchInputRef.current?.blur();
          return;
        }
        handleBackRef.current();
      }
    };
    const handleMouseDown = (e: MouseEvent) => {
      if (
        adminSearchRef.current &&
        e.target instanceof Node &&
        !adminSearchRef.current.contains(e.target)
      ) {
        setIsSearchDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleMouseDown);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

  const handleManualRefreshAdminData = async () => {
    if (isManualRefreshing) return;
    setIsManualRefreshing(true);
    try {
      await Promise.allSettled([
        hydrateCustomersFromServer(),
        hydratePartnerRegistrationsFromServer(),
        hydrateDeliveryStateFromServer(),
        hydrateServiceOrdersFromServer(),
      ]);
      showNotice('Admin data refreshed.');
    } finally {
      setIsManualRefreshing(false);
    }
  };

  const handleSelectAdminSearchResult = (item: AdminGlobalSearchItem) => {
    setServiceInitialSubTab(item.serviceSubTab);
    setTaxiInitialSubTab(item.taxiSubTab);
    setActiveTab(item.targetTab);
    setIsSearchDropdownOpen(false);
    showNotice(`Opened ${item.category}: ${item.title}`);
  };

  const isTabAllowed = visibleNavItems.some((item) => item.id === activeTab);
  const activeService = isTabAllowed ? (services.find((s) => s.id === activeTab) ?? null) : null;
  const activeNavMeta = visibleNavItems.find((n) => n.id === activeTab) ?? visibleNavItems[0];
  const activeCurrencyInfo = getAdminActiveCurrencyInfo(panel);
  const allowedSectionIdsForView =
    activeStaff.role === 'super_admin' ? undefined : visibleNavItems.map((n) => n.id);

  const safeNavigateToTab = (targetTab: AdminPanelTab) => {
    if (activeStaff.role === 'super_admin' || visibleNavItems.some((n) => n.id === targetTab)) {
      setActiveTab(targetTab);
      return;
    }
    showNotice('Access denied: Only services ticked by Admin are enabled for your account.');
  };

  const badgeCounts = {
    pendingProofCount,
    oneMonthDueCount: oneMonthDueCredits.length,
    pendingDeliveryReceiptsCount,
    pendingSosCount,
    pendingAccidentsCount,
  };

  const renderTabBadge = (tabId: AdminPanelTab, shrinkBadge = false) => {
    const shrinkCls = shrinkBadge ? ' shrink-0' : '';
    if (tabId === 'referral-tracking' && referralLogsCount > 0) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black leading-none${shrinkCls}`}
        >
          {referralLogsCount}
        </span>
      );
    }
    if (
      tabId === 'customer-partner-accounts' &&
      pendingCustomersCount + pendingPartnersCount > 0
    ) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-none${shrinkCls}`}
        >
          {pendingCustomersCount + pendingPartnersCount}
        </span>
      );
    }
    if ((tabId === 'users-partners' || tabId === 'users') && pendingCustomersCount > 0) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black leading-none${shrinkCls}`}
        >
          {pendingCustomersCount}
        </span>
      );
    }
    if (
      (tabId === 'providers' || tabId === 'services-hub' || tabId === 'partner-management') &&
      pendingPartnersCount > 0
    ) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-none${shrinkCls}`}
        >
          {pendingPartnersCount}
        </span>
      );
    }
    if (tabId === 'payment-proofs' && pendingProofCount > 0) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-black leading-none${shrinkCls}`}
        >
          {pendingProofCount}
        </span>
      );
    }
    if (tabId === 'live-orders' && liveActiveOrdersCount > 0) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black leading-none${shrinkCls}`}
        >
          {liveActiveOrdersCount}
        </span>
      );
    }
    if (tabId === 'taxi' && pendingTaxiWithdrawCount > 0) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black leading-none${shrinkCls}`}
        >
          {pendingTaxiWithdrawCount}
        </span>
      );
    }
    if (tabId === 'delivery-cash' && pendingDeliveryReceiptsCount > 0) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none${shrinkCls}`}
        >
          {pendingDeliveryReceiptsCount}
        </span>
      );
    }
    if (tabId === 'delivery-emergency' && pendingSosCount > 0) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full bg-white text-rose-700 text-[10px] font-black leading-none${shrinkCls}`}
        >
          {pendingSosCount}
        </span>
      );
    }
    if (tabId === 'delivery-accidents' && pendingAccidentsCount > 0) {
      return (
        <span
          className={`px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-black leading-none${shrinkCls}`}
        >
          {pendingAccidentsCount}
        </span>
      );
    }
    return null;
  };

  return (
    <AdminCurrencyProvider
      countryCode={panel.selectedMasterCountry}
      currencyCode={activeCurrencyInfo.currencyCode}
    >
      <div
        id="adminControlCenterModal"
        className="fixed inset-0 bg-[#F5F7FA] z-50 flex flex-col overflow-hidden text-slate-900"
        role="dialog"
        aria-modal="true"
        aria-labelledby="adminDashboardTitle"
      >
        <header className="shrink-0 bg-gradient-to-r from-orange-500 to-amber-500 border-b border-orange-600/30 px-3 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2 pt-safe shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <ActionButton
              variant="signout"
              size="sm"
              onClick={handleSignOut}
              flashSuccess={false}
              className="shrink-0 shadow-sm"
            >
              Log Out
            </ActionButton>
            {activeStaff.photoUrl ? (
              <img
                src={activeStaff.photoUrl}
                alt={activeStaff.name}
                className="w-9 h-9 rounded-full object-cover border-2 border-white shadow-sm shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-white/95 text-orange-600 flex items-center justify-center shadow-sm shrink-0">
                <span className="material-symbols-outlined text-[20px]">admin_panel_settings</span>
              </div>
            )}
            <div className="min-w-0">
              <h2
                id="adminDashboardTitle"
                className="text-sm sm:text-base font-extrabold text-white leading-tight drop-shadow-xs"
              >
                {activeNavMeta?.label ?? 'Admin Portal'}
              </h2>
              <p className="text-[11px] font-semibold text-orange-50 leading-snug">
                {activeStaff.name} ·{' '}
                {formatAdminRoleLabel(activeStaff.role, activeStaff.designation).toUpperCase()} ·
                ID: {activeStaff.idNumber} · Mobile: {activeStaff.mobileNumber || 'Not set'} · Login
                Time: {activeStaff.lastLoginAt || liveLoginTime}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void handleManualRefreshAdminData();
              }}
              disabled={isManualRefreshing}
              title="Manually refresh Customers, Partners, Orders & Delivery Riders"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-orange-50 disabled:opacity-60 text-slate-900 border border-orange-200 text-xs font-extrabold shadow-xs cursor-pointer transition-colors shrink-0"
            >
              <span
                className={`material-symbols-outlined text-[15px] text-orange-600 ${
                  isManualRefreshing ? 'animate-spin' : ''
                }`}
              >
                refresh
              </span>
              <span>{isManualRefreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsOwnMobileModalOpen(true)}
              title={`Current Mobile: ${activeStaff.mobileNumber || 'Not set'} — Click to change your Admin Mobile Number`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-orange-50 text-slate-900 border border-orange-200 text-xs font-extrabold shadow-xs cursor-pointer transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[15px] text-orange-600">
                phone_iphone
              </span>
              <span>Change Mobile</span>
            </button>
            <div
              className="inline-flex items-center rounded-lg bg-white/95 border border-orange-200 p-0.5 gap-0.5 shadow-xs"
              role="group"
              aria-label="Admin Country Mode"
            >
              <button
                type="button"
                onClick={() => {
                  setAdminCountryFilterMode('automatic');
                  showNotice(
                    activeCurrencyInfo.isGlobal
                      ? 'Automatic Mode ON — Follow top Country filter'
                      : `Automatic Mode ON — Showing ${activeCurrencyInfo.countryName} only`
                  );
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-extrabold cursor-pointer transition-colors ${
                  panel.adminCountryFilterMode !== 'manual'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Automatic
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminCountryFilterMode('manual');
                  showNotice('Manual Mode ON — Switch filters manually anytime');
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-extrabold cursor-pointer transition-colors ${
                  panel.adminCountryFilterMode === 'manual'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Manual
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                if (activeStaff.role === 'super_admin' || visibleNavItems.some((n) => n.id === 'roles')) {
                  setActiveTab('roles');
                }
              }}
              title="Selected Admin Country & Currency"
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white text-black border border-orange-200 text-xs font-extrabold shadow-xs ${
                activeStaff.role === 'super_admin' || visibleNavItems.some((n) => n.id === 'roles')
                  ? 'cursor-pointer hover:bg-slate-50'
                  : 'cursor-default'
              }`}
            >
              <CountryFlagBadge
                code={activeCurrencyInfo.countryCode}
                flag={activeCurrencyInfo.countryFlag}
                name={activeCurrencyInfo.countryName}
                size={24}
              />
              <span className="whitespace-normal break-words max-w-[160px] text-left leading-tight">
                {activeCurrencyInfo.isGlobal ? 'ALL' : activeCurrencyInfo.countryName}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-400 text-emerald-950 font-black">
                {activeCurrencyInfo.currencyCode}
              </span>
            </button>
            {activeStaff.role === 'super_admin' && (
              <ActionButton
                variant="edit"
                size="sm"
                onClick={() => {
                  resetAllAdminOverrides();
                  showNotice('Service overrides reset to defaults.');
                }}
                className="hidden sm:inline-flex shrink-0"
              >
                Reset Services
              </ActionButton>
            )}
            <ActionButton
              variant="back"
              size="sm"
              onClick={handleBackAndLogout}
              flashSuccess={false}
              className="shrink-0"
            >
              Done
            </ActionButton>
          </div>
        </header>

        <Suspense fallback={null}>
          <AdminGlobalSearchBar
            searchRef={adminSearchRef}
            inputRef={adminSearchInputRef}
            globalSearchQuery={globalSearchQuery}
            setGlobalSearchQuery={setGlobalSearchQuery}
            isSearchDropdownOpen={isSearchDropdownOpen}
            setIsSearchDropdownOpen={setIsSearchDropdownOpen}
            visibleNavItems={visibleNavItems}
            services={services}
            taxiService={taxiService}
            customers={customers}
            partners={partners}
            orders={orders}
            panel={panel}
            zoneControlState={zoneControlState}
            onSelectResult={handleSelectAdminSearchResult}
          />
        </Suspense>

        <div className="shrink-0 bg-white border-b border-slate-200 px-3 sm:px-6 py-2 overflow-x-auto no-scrollbar shadow-xs">
          <div className="flex items-center gap-2">
            {visibleNavItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setServiceInitialSubTab(undefined);
                    setTaxiInitialSubTab(undefined);
                    setActiveTab(item.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer touch-manipulation transition-colors ${getTabBadgeStyle(
                    item.id,
                    isActive,
                    badgeCounts
                  )}`}
                >
                  <span className="material-symbols-outlined text-[15px]">{item.icon}</span>
                  <span>{item.label}</span>
                  {renderTabBadge(item.id)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 flex overflow-hidden bg-[#F5F7FA]">
          <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white border-r border-slate-200 overflow-y-auto p-3 space-y-4">
            {(['Core', '8 Services', 'Operations'] as const).map((groupName) => {
              const items = visibleNavItems.filter((n) => n.group === groupName);
              if (items.length === 0) return null;
              return (
                <div key={groupName} className="space-y-1.5">
                  <div className="px-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    {groupName}
                  </div>
                  {items.map((item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setServiceInitialSubTab(undefined);
                          setTaxiInitialSubTab(undefined);
                          setActiveTab(item.id);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs font-bold text-left transition-colors cursor-pointer touch-manipulation ${getTabBadgeStyle(
                          item.id,
                          isActive,
                          badgeCounts
                        )}`}
                      >
                        <span className="material-symbols-outlined text-[17px] shrink-0">
                          {item.icon}
                        </span>
                        <span className="truncate flex-1">{item.label}</span>
                        {renderTabBadge(item.id, true)}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </aside>

          <main className="flex-1 overflow-y-auto p-3 sm:p-6 pb-14 bg-[#F5F7FA]">
            <div className="max-w-6xl mx-auto space-y-4">
              {toast && (
                <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[130] pointer-events-none max-w-[92vw] rounded-xl bg-emerald-600 border border-emerald-400 px-4 py-2.5 text-xs font-bold text-white flex items-center gap-2 shadow-xl">
                  <span className="material-symbols-outlined text-[18px] text-white shrink-0">
                    check_circle
                  </span>
                  <span className="break-words">{toast}</span>
                </div>
              )}

              {visibleNavItems.length === 0 && (
                <div className="rounded-2xl bg-white border border-rose-200 p-6 text-center space-y-2 shadow-sm">
                  <span className="material-symbols-outlined text-3xl text-rose-500">lock</span>
                  <h3 className="text-sm font-extrabold text-slate-950">No Services Assigned</h3>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    Super Admin has not enabled any services for this account yet. Only services
                    ticked by Super Admin are accessible.
                  </p>
                </div>
              )}

              {isTabAllowed &&
                activeTab !== 'credit-udhar' &&
                oneMonthDueCredits.length > 0 &&
                visibleNavItems.some((i) => i.id === 'credit-udhar') && (
                  <Suspense fallback={null}>
                    <AdminTopCreditUdharAlertBanner
                      entries={oneMonthDueCredits}
                      onOpenSection={() => safeNavigateToTab('credit-udhar')}
                      onMarkPaid={(entry) => {
                        const nextState = updateSuperAdminState((prev) => ({
                          ...prev,
                          creditUdharLedger: (prev.creditUdharLedger || []).map((item) =>
                            item.id === entry.id
                              ? { ...item, paidAmount: item.amount, status: 'settled' }
                              : item
                          ),
                        }));
                        void syncUdharStateToServer(nextState);
                        showNotice(`Marked ${entry.fullName} Credit / Udhar as Paid`);
                      }}
                    />
                  </Suspense>
                )}

              <AdminSectionErrorBoundary
                resetKey={activeTab}
                sectionTitle={activeNavMeta?.label ?? String(activeTab)}
                onRetry={() => {
                  void handleManualRefreshAdminData();
                }}
              >
                <Suspense fallback={SECTION_FALLBACK}>
                  {isTabAllowed && activeTab === 'dashboard' && (
                    <AdminSectionDashboard
                      panel={panel}
                      services={services}
                      orders={orders}
                      totalCustomers={customers.length}
                      customers={customers}
                      allowedSectionIds={allowedSectionIdsForView}
                      onNavigate={(tab) => {
                        setServiceInitialSubTab(undefined);
                        setTaxiInitialSubTab(undefined);
                        safeNavigateToTab(tab as AdminPanelTab);
                      }}
                      onNotify={showNotice}
                    />
                  )}

                  {isTabAllowed && activeTab === 'live-orders' && (
                    <AdminLiveOrdersPanel
                      onNotify={showNotice}
                      onJumpToCommission={() => safeNavigateToTab('my-commission')}
                    />
                  )}

                  {isTabAllowed && activeTab === 'services-hub' && (
                    <AdminServicesHubView
                      services={services}
                      taxiService={taxiService}
                      deliveryService={deliveryService}
                      visibleNavItems={visibleNavItems}
                      panel={panel}
                      pendingPartnersCount={pendingPartnersCount}
                      deliveryDispatchCount={
                        deliveryStore.dispatchOrders
                          ? Object.keys(deliveryStore.dispatchOrders).length
                          : 0
                      }
                      allowedSectionIdsForView={allowedSectionIdsForView}
                      onSelectService={(tabId) => {
                        setServiceInitialSubTab(undefined);
                        setTaxiInitialSubTab(undefined);
                        setActiveTab(tabId);
                      }}
                      onSelectDeliverySubTab={(tabId) => {
                        setServiceInitialSubTab(undefined);
                        setTaxiInitialSubTab(undefined);
                        setActiveTab(tabId);
                      }}
                      onSelectTaxiSubTab={(svcId, subTab) => {
                        setTaxiInitialSubTab(subTab);
                        setServiceInitialSubTab(undefined);
                        setActiveTab(svcId);
                      }}
                      onSelectStandardSubTab={(svcId, subTab) => {
                        setServiceInitialSubTab(subTab);
                        setTaxiInitialSubTab(undefined);
                        setActiveTab(svcId);
                      }}
                      onJumpToSection={safeNavigateToTab}
                      onNotify={showNotice}
                    />
                  )}

                  {isTabAllowed && activeTab === 'km-range' && (
                    <AdminSectionKmRange
                      panel={panel}
                      onNotify={showNotice}
                      onJumpToSection={(t) => safeNavigateToTab(t as AdminPanelTab)}
                    />
                  )}

                  {isTabAllowed && activeTab === 'payment-settings' && (
                    <AdminSectionPaymentSettings
                      onNotify={showNotice}
                      onJumpToSection={(t) => safeNavigateToTab(t as AdminPanelTab)}
                    />
                  )}

                  {isTabAllowed && activeTab === 'commission-settings' && (
                    <AdminCommissionSettingsSection
                      isAdmin={isCommissionSettingsAdmin}
                      onNotify={showNotice}
                    />
                  )}

                  {isTabAllowed && activeTab === 'my-commission' && (
                    <AdminCommissionDashboard
                      onNotify={showNotice}
                      onJumpToServiceFinance={() => safeNavigateToTab('payments')}
                    />
                  )}

                  {isTabAllowed && activeTab === 'credit-udhar' && (
                    <AdminSectionCreditUdhar
                      panel={panel}
                      customers={customers}
                      partners={partners}
                      onNotify={showNotice}
                    />
                  )}

                  {isTabAllowed && activeTab === 'company-accounts' && (
                    <AdminCompanyBankAccounts
                      panel={panel}
                      isSuperAdmin={
                        activeStaff.role === 'super_admin' || activeStaff.role === 'account_admin'
                      }
                      onNotify={showNotice}
                    />
                  )}

                  {isTabAllowed && activeTab === 'payment-proofs' && (
                    <AdminPaymentProofsPanel
                      onNotify={showNotice}
                      title="All Customer Payment Screenshots & Photos — Company Verification Inbox"
                    />
                  )}

                  {isTabAllowed && activeTab === 'roles' && (
                    <AdminSectionRoles
                      panel={panel}
                      activeStaff={activeStaff}
                      services={services}
                      onNotify={showNotice}
                      onOpenManageServices={() => safeNavigateToTab('manage-services')}
                    />
                  )}

                  {isTabAllowed && activeTab === 'manage-services' && (
                    <AdminSectionManageServices
                      panel={panel}
                      activeStaff={activeStaff}
                      onNotify={showNotice}
                      onOpenServiceTab={(svcId) => {
                        setServiceInitialSubTab(undefined);
                        setTaxiInitialSubTab(undefined);
                        safeNavigateToTab(svcId);
                      }}
                      onOpenServiceScreen={onOpenService}
                    />
                  )}

                  {isTabAllowed && activeTab === 'referral-tracking' && (
                    <AdminSectionReferralTracking
                      panel={panel}
                      customers={customers}
                      partners={partners}
                      onNotify={showNotice}
                    />
                  )}

                  {isTabAllowed && activeTab === 'customer-partner-accounts' && (
                    <AdminSectionCustomerPartnerAccounts
                      panel={panel}
                      activeStaff={activeStaff}
                      customers={customers}
                      partners={partners}
                      onNotify={showNotice}
                    />
                  )}

                  {isTabAllowed && activeTab === 'users-partners' && (
                    <AdminSectionUsersPartnersHub
                      panel={panel}
                      activeStaff={activeStaff}
                      customers={customers}
                      partners={partners}
                      onNotify={showNotice}
                    />
                  )}

                  {isTabAllowed && activeTab === 'partner-management' && (
                    <AdminSectionPartnerManagement
                      panel={panel}
                      activeStaff={activeStaff}
                      partners={partners}
                      onNotify={showNotice}
                    />
                  )}

                  {isTabAllowed && (activeTab === 'users' || activeTab === 'providers') && (
                    <AdminSectionUsersProviders
                      mode={activeTab === 'users' ? 'users' : 'providers'}
                      panel={panel}
                      activeStaff={activeStaff}
                      customers={customers}
                      partners={partners}
                      onNotify={showNotice}
                      onJumpToServiceCommission={(svcId) =>
                        safeNavigateToTab(svcId as AdminPanelTab)
                      }
                    />
                  )}

                  {isTabAllowed && activeService && (
                    <AdminSectionServices
                      service={activeService}
                      panel={panel}
                      activeStaff={activeStaff}
                      orders={orders}
                      initialSubTab={serviceInitialSubTab}
                      onBackToServicesHub={() => {
                        setServiceInitialSubTab(undefined);
                        safeNavigateToTab('services-hub');
                      }}
                      onNotify={showNotice}
                      onOpenService={onOpenService}
                      onJumpToTab={(t) => safeNavigateToTab(t as AdminPanelTab)}
                    />
                  )}

                  {isTabAllowed && activeTab === 'taxi' && (
                    <AdminSectionTaxi
                      onNotify={showNotice}
                      initialSubTab={taxiInitialSubTab}
                      onBackToServicesHub={() => {
                        setTaxiInitialSubTab(undefined);
                        safeNavigateToTab('services-hub');
                      }}
                      onOpenTaxiApp={
                        onOpenService ? () => onOpenService(TAXI_SERVICE_ITEM) : undefined
                      }
                    />
                  )}

                  {isTabAllowed &&
                    (activeTab === 'delivery-boys' ||
                      activeTab === 'delivery-cash' ||
                      activeTab === 'delivery-emergency' ||
                      activeTab === 'delivery-accidents') && (
                      <AdminSectionDeliveryBoys
                        section={
                          activeTab as
                            | 'delivery-boys'
                            | 'delivery-cash'
                            | 'delivery-emergency'
                            | 'delivery-accidents'
                        }
                        adminName={activeStaff.name || 'Super Admin'}
                        onNotify={showNotice}
                        onJumpToTab={(t) => safeNavigateToTab(t)}
                      />
                    )}

                  {isTabAllowed &&
                    (activeTab === 'payments' ||
                      activeTab === 'payouts' ||
                      activeTab === 'promos' ||
                      activeTab === 'notifications' ||
                      activeTab === 'support' ||
                      activeTab === 'reviews' ||
                      activeTab === 'city-settings' ||
                      activeTab === 'reports') && (
                      <AdminSectionOperations
                        section={
                          activeTab as
                            | 'payments'
                            | 'payouts'
                            | 'promos'
                            | 'notifications'
                            | 'support'
                            | 'reviews'
                            | 'city-settings'
                            | 'reports'
                        }
                        panel={panel}
                        activeStaff={activeStaff}
                        services={services}
                        adSlides={adSlides}
                        orders={orders}
                        totalCustomers={customers.length}
                        onNotify={showNotice}
                      />
                    )}
                </Suspense>
              </AdminSectionErrorBoundary>
            </div>
          </main>
        </div>

        {activeEmergencyPopup && activeEmergencyPopup.status === 'Pending' && (
          <Suspense fallback={null}>
            <AdminEmergencySosPopup
              alert={activeEmergencyPopup}
              adminName={activeStaff.name || 'Admin'}
              onClose={() => setActiveEmergencyPopup(null)}
              onOpenEmergencyTab={(tab) => setActiveTab(tab)}
              onNotify={showNotice}
            />
          </Suspense>
        )}

        {isOwnMobileModalOpen && (
          <Suspense fallback={null}>
            <AdminOwnMobileModal
              activeStaff={activeStaff}
              onClose={() => setIsOwnMobileModalOpen(false)}
              onNotify={showNotice}
            />
          </Suspense>
        )}
      </div>
    </AdminCurrencyProvider>
  );
}

export function AdminModal({
  isOpen,
  portalMode = 'admin',
  onClose,
  onAdminLoginSuccess,
  onOpenService,
}: AdminModalProps) {
  const isManagerPortal = portalMode === 'manager';
  const { panel, activeStaff, customers, partners, orders, services, adSlides } =
    useSuperAdminPanel();

  useEffect(() => {
    if (!isOpen || activeStaff) return;
    if (typeof window !== 'undefined') {
      (window as unknown as { __SC_ADMIN_MODAL_OPEN__?: boolean }).__SC_ADMIN_MODAL_OPEN__ = true;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (typeof window !== 'undefined') {
        (window as unknown as { __SC_ADMIN_MODAL_OPEN__?: boolean }).__SC_ADMIN_MODAL_OPEN__ =
          false;
      }
    };
  }, [isOpen, activeStaff, onClose]);

  if (!isOpen) return null;

  if (!activeStaff) {
    return (
      <Suspense
        fallback={
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center text-white text-xs font-semibold">
            Loading Admin Security Portal...
          </div>
        }
      >
        <AdminAuthGate
          isManagerPortal={isManagerPortal}
          onClose={onClose}
          onLoginSuccess={(staff) => {
            onAdminLoginSuccess(staff.name);
          }}
        />
      </Suspense>
    );
  }

  return (
    <AdminAuthenticatedShell
      activeStaff={activeStaff}
      panel={panel}
      customers={customers}
      partners={partners}
      orders={orders}
      services={services}
      adSlides={adSlides}
      onClose={onClose}
      onOpenService={onOpenService}
    />
  );
}
