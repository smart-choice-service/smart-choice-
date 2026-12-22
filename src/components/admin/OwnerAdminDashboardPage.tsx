import React, { useEffect, useMemo, useState } from 'react';
import {
  adminUpdateOrderInFirestore,
  auth,
  canCurrentFirebaseUserListUsers,
  consumePendingGoogleRedirectResult,
  extractFriendlyErrorMessage,
  type FirestoreCloudOrderDoc,
  type FirestorePartnerDoc,
  type FirestorePaymentDoc,
  type FirestoreUserProfileDoc,
  resendAdminVerificationEmail,
  signInAdminWithEmailPassword,
  signInWithGooglePopup,
  signOutFirebase,
  subscribeFirebaseAuthState,
  subscribeFirestoreOrdersForAdmin,
  subscribeFirestorePartnersForAdmin,
  subscribeFirestorePaymentsForAdmin,
  subscribeFirestoreUsersForAdmin,
  updatePaymentStatusInFirestore,
} from '../../firebase';
import {
  MultiPinServiceMapCard,
  resolveEntityCoords,
  type ServiceMapPinItem,
  useGoogleMapsClientConfig,
} from '../GoogleMapsWidgets';
import { CountryFlagBadge } from '../CountryFlagBadge';
import {
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { matchesAdminDateFilter, useAdminDateFilter } from '../../utils/adminDateFilter';
import { AdminDateFilterBar } from './AdminDateFilterBar';

type OwnerSectionTab = 'all' | 'users' | 'orders' | 'payments' | 'services';

interface OwnerAdminDashboardPageProps {
  embeddedMode?: boolean;
  onBackToApp?: () => void;
  onOpenLegacyAdmin?: () => void;
}

function toDateFromFirestore(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  if (typeof val === 'number' && Number.isFinite(val)) {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'object') {
    const ts = val as { toDate?: () => Date; seconds?: number };
    if (typeof ts.toDate === 'function') {
      const d = ts.toDate();
      return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
    }
    if (typeof ts.seconds === 'number') {
      const d = new Date(ts.seconds * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  return null;
}

function isSameLocalCalendarDay(date: Date | null, ref = new Date()): boolean {
  if (!date) return false;
  return (
    date.getFullYear() === ref.getFullYear() &&
    date.getMonth() === ref.getMonth() &&
    date.getDate() === ref.getDate()
  );
}

function formatDateTimeShort(val: unknown, fallback = '—'): string {
  const d = toDateFromFirestore(val);
  if (!d) return fallback;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatMoney(amount: number, currency = 'AED'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${currency} ${safe.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function normalizeOrderStatusBadge(status: string): string {
  const s = (status || '').trim().toLowerCase();
  if (s === 'completed' || s === 'paid' || s === 'approved' || s === 'paid to bank') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (s === 'accepted') {
    return 'bg-sky-50 text-sky-700 border-sky-200';
  }
  if (s === 'on-the-way' || s === 'in_progress') {
    return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
  if (s === 'cancelled' || s === 'rejected') {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

const ORDER_STATUS_OPTIONS = [
  'pending',
  'accepted',
  'on-the-way',
  'in_progress',
  'completed',
  'cancelled',
] as const;

export const OwnerAdminDashboardPage: React.FC<OwnerAdminDashboardPageProps> = ({
  embeddedMode = false,
  onBackToApp,
  onOpenLegacyAdmin,
}) => {
  const mapsConfig = useGoogleMapsClientConfig();
  const { dateRange } = useAdminDateFilter();

  // Admin auth state
  const [authChecking, setAuthChecking] = useState(true);
  const [isAdminAuthorized, setIsAdminAuthorized] = useState(false);
  const [adminEmailDisplay, setAdminEmailDisplay] = useState<string>('');
  const [loginEmail, setLoginEmail] = useState('smartchoiceservice1@gmail.com');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  // Live Firestore collections state (100% Firestore — zero localStorage, zero mock data)
  const [users, setUsers] = useState<FirestoreUserProfileDoc[]>([]);
  const [orders, setOrders] = useState<FirestoreCloudOrderDoc[]>([]);
  const [payments, setPayments] = useState<FirestorePaymentDoc[]>([]);
  const [partners, setPartners] = useState<FirestorePartnerDoc[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);

  // Errors & busy states
  const [listenerError, setListenerError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);

  // Filters & active tab
  const [activeTab, setActiveTab] = useState<OwnerSectionTab>('all');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'customer' | 'partner'>('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedMapPinId, setSelectedMapPinId] = useState<string | undefined>(undefined);

  // Verify Firebase Admin session on mount & auth changes
  useEffect(() => {
    let active = true;
    const unsub = subscribeFirebaseAuthState((user) => {
      if (!active) return;
      if (!user) {
        setIsAdminAuthorized(false);
        setAdminEmailDisplay('');
        setAuthChecking(false);
        return;
      }
      setAuthChecking(true);
      void canCurrentFirebaseUserListUsers().then((allowed) => {
        if (!active) return;
        setIsAdminAuthorized(allowed);
        setAdminEmailDisplay(user.email || user.uid);
        setAuthChecking(false);
      });
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Live Firestore onSnapshot subscriptions when Owner Admin is authenticated
  useEffect(() => {
    if (!isAdminAuthorized) {
      setUsers([]);
      setOrders([]);
      setPayments([]);
      setPartners([]);
      return;
    }

    setListenerError(null);
    const onSubErr = (label: string) => (err: unknown) => {
      setListenerError(
        `${label}: ${extractFriendlyErrorMessage(err, 'Firestore permission or connection error.')}`
      );
    };

    const unsubUsers = subscribeFirestoreUsersForAdmin((list) => {
      setUsers(list);
      setLastSyncAt(new Date());
    }, onSubErr('Users stream'));

    const unsubOrders = subscribeFirestoreOrdersForAdmin((list) => {
      setOrders(list);
      setLastSyncAt(new Date());
    }, onSubErr('Orders stream'));

    const unsubPayments = subscribeFirestorePaymentsForAdmin((list) => {
      setPayments(list);
      setLastSyncAt(new Date());
    }, onSubErr('Payments stream'));

    const unsubPartners = subscribeFirestorePartnersForAdmin((list) => {
      setPartners(list);
      setLastSyncAt(new Date());
    }, onSubErr('Partners stream'));

    return () => {
      unsubUsers();
      unsubOrders();
      unsubPayments();
      unsubPartners();
    };
  }, [isAdminAuthorized]);

  const handleEmailPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setVerifyNotice(null);
    setNeedsEmailVerification(false);
    setLoginBusy(true);
    try {
      const res = await signInAdminWithEmailPassword(loginEmail, loginPassword);
      if (!res.ok) {
        setLoginError(res.error || 'Admin login failed.');
        if (res.needsEmailVerification) {
          setNeedsEmailVerification(true);
        }
        return;
      }
      setIsAdminAuthorized(true);
      setAdminEmailDisplay(res.user?.email || loginEmail);
      setLoginPassword('');
    } finally {
      setLoginBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const redir = await consumePendingGoogleRedirectResult();
      if (!active || !redir.pending || redir.context?.target !== 'owner_admin') return;
      if (!redir.ok || !redir.user) {
        if (redir.error) setLoginError(redir.error);
        return;
      }
      setLoginBusy(true);
      try {
        const allowed = await canCurrentFirebaseUserListUsers();
        if (!active) return;
        if (!allowed) {
          await signOutFirebase();
          setLoginError(
            `Signed-in Google account (${redir.user.email || 'unknown'}) is not in the Owner Admin allowlist.`
          );
          return;
        }
        setIsAdminAuthorized(true);
        setAdminEmailDisplay(redir.user.email || redir.user.uid);
      } finally {
        if (active) setLoginBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleGoogleAdminLogin = async () => {
    setLoginError(null);
    setVerifyNotice(null);
    setNeedsEmailVerification(false);
    setLoginBusy(true);
    try {
      const res = await signInWithGooglePopup({ target: 'owner_admin' });
      if (res.redirected) return;
      if (!res.ok || !res.user) {
        setLoginError(res.error || 'Google Admin sign-in failed.');
        return;
      }
      const allowed = await canCurrentFirebaseUserListUsers();
      if (!allowed) {
        await signOutFirebase();
        setLoginError(
          `Signed-in Google account (${res.user.email || 'unknown'}) is not in the Owner Admin allowlist.`
        );
        return;
      }
      setIsAdminAuthorized(true);
      setAdminEmailDisplay(res.user.email || res.user.uid);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleResendVerifyEmail = async () => {
    setVerifyNotice(null);
    const res = await resendAdminVerificationEmail();
    if (res.ok) {
      setVerifyNotice('Verification email sent. Open the link in your inbox, then tap "Check Verification Status".');
    } else {
      setLoginError(res.error || 'Could not send verification email.');
    }
  };

  const handleRecheckVerification = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setLoginBusy(true);
    try {
      await user.reload();
      await user.getIdToken(true);
      const allowed = await canCurrentFirebaseUserListUsers();
      if (allowed) {
        setIsAdminAuthorized(true);
        setNeedsEmailVerification(false);
        setLoginError(null);
      } else {
        setLoginError('Email is still unverified. Click the link sent to your email or use Google Admin Sign-In.');
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminSignOut = async () => {
    await signOutFirebase();
    setIsAdminAuthorized(false);
    setAdminEmailDisplay('');
  };

  // Sorted collections
  const sortedUsers = useMemo(() => {
    return [...users].sort((a, b) => {
      const ta = toDateFromFirestore(a.createdAt || a.updatedAt)?.getTime() || 0;
      const tb = toDateFromFirestore(b.createdAt || b.updatedAt)?.getTime() || 0;
      return tb - ta;
    });
  }, [users]);

  const sortedOrders = useMemo(() => {
    return [...orders].sort((a, b) => {
      const ta = toDateFromFirestore(a.createdAt || a.createdAtIso || a.updatedAt)?.getTime() || 0;
      const tb = toDateFromFirestore(b.createdAt || b.createdAtIso || b.updatedAt)?.getTime() || 0;
      return tb - ta;
    });
  }, [orders]);

  const sortedPayments = useMemo(() => {
    return [...payments].sort((a, b) => {
      const ta = toDateFromFirestore(a.createdAt || a.date || a.updatedAt)?.getTime() || 0;
      const tb = toDateFromFirestore(b.createdAt || b.date || b.updatedAt)?.getTime() || 0;
      return tb - ta;
    });
  }, [payments]);

  const dateFilteredUsers = useMemo(() => {
    if (!dateRange.active) return sortedUsers;
    return sortedUsers.filter((u) =>
      matchesAdminDateFilter(u.createdAt || u.updatedAt, dateRange)
    );
  }, [sortedUsers, dateRange]);

  const dateFilteredOrders = useMemo(() => {
    if (!dateRange.active) return sortedOrders;
    return sortedOrders.filter((o) =>
      matchesAdminDateFilter(o.createdAt || o.createdAtIso || o.updatedAt, dateRange)
    );
  }, [sortedOrders, dateRange]);

  const dateFilteredPayments = useMemo(() => {
    if (!dateRange.active) return sortedPayments;
    return sortedPayments.filter((p) =>
      matchesAdminDateFilter(p.createdAt || p.date || p.updatedAt, dateRange)
    );
  }, [sortedPayments, dateRange]);

  // Live Overview Metrics (computed strictly from Firestore + active date range)
  const overviewStats = useMemo(() => {
    const now = new Date();
    const usersCount = dateRange.active
      ? dateFilteredUsers.length
      : sortedUsers.filter((u) => isSameLocalCalendarDay(toDateFromFirestore(u.createdAt), now))
          .length;

    const ordersCount = dateRange.active
      ? dateFilteredOrders.length
      : sortedOrders.filter((o) =>
          isSameLocalCalendarDay(toDateFromFirestore(o.createdAt || o.createdAtIso), now)
        ).length;

    const paymentReceivedPrimary = dateFilteredPayments
      .filter((p) => {
        if (p.paymentStatus !== 'paid') return false;
        if (dateRange.active) return true;
        return isSameLocalCalendarDay(
          toDateFromFirestore(p.createdAt || p.date || p.updatedAt),
          now
        );
      })
      .reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);

    const paymentPendingTotal = dateFilteredPayments
      .filter((p) => p.paymentStatus === 'pending')
      .reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);

    const pendingPaymentCount = dateFilteredPayments.filter(
      (p) => p.paymentStatus === 'pending'
    ).length;
    const totalAdminEarning = dateFilteredPayments.reduce(
      (sum, p) => sum + Number(p.adminShare || 0),
      0
    );
    const totalPartnerShare = dateFilteredPayments.reduce(
      (sum, p) => sum + Number(p.partnerShare || 0),
      0
    );
    const totalGrossPayments = dateFilteredPayments.reduce(
      (sum, p) => sum + Number(p.totalAmount || 0),
      0
    );
    const totalOrdersSales = dateFilteredOrders
      .filter((o) => (o.status || '').toLowerCase() !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.amount || 0), 0);

    return {
      usersToday: usersCount,
      ordersToday: ordersCount,
      paymentReceivedToday: paymentReceivedPrimary,
      paymentPendingTotal,
      pendingPaymentCount,
      totalAdminEarning,
      totalPartnerShare,
      totalGrossPayments,
      totalOrdersSales,
    };
  }, [dateRange.active, dateFilteredUsers, dateFilteredOrders, dateFilteredPayments, sortedUsers, sortedOrders]);

  // Filtered Users
  const filteredUsers = useMemo(() => {
    const term = userSearch.trim().toLowerCase();
    return dateFilteredUsers.filter((u) => {
      const role = (u.role || 'customer').toLowerCase();
      if (userRoleFilter === 'customer' && role !== 'customer') return false;
      if (userRoleFilter === 'partner' && role !== 'partner' && role !== 'driver') return false;
      if (!term) return true;
      const name = (u.fullName || u.name || '').toLowerCase();
      const phone = (u.mobileNumber || u.phoneNumber || '').toLowerCase();
      const email = (u.email || '').toLowerCase();
      return name.includes(term) || phone.includes(term) || email.includes(term);
    });
  }, [dateFilteredUsers, userSearch, userRoleFilter]);

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    const term = orderSearch.trim().toLowerCase();
    return dateFilteredOrders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status.toLowerCase() !== orderStatusFilter) {
        return false;
      }
      if (!term) return true;
      return (
        o.orderId.toLowerCase().includes(term) ||
        (o.userName || '').toLowerCase().includes(term) ||
        (o.userMobile || '').toLowerCase().includes(term) ||
        (o.partnerName || '').toLowerCase().includes(term) ||
        (o.serviceName || o.serviceId || '').toLowerCase().includes(term)
      );
    });
  }, [dateFilteredOrders, orderSearch, orderStatusFilter]);

  // Live Services: Active orders + Partner availability (Online NOW / Busy / Offline)
  const liveServicesState = useMemo(() => {
    const activeOrders = sortedOrders.filter((o) => {
      const s = (o.status || '').toLowerCase();
      return s === 'pending' || s === 'accepted' || s === 'on-the-way' || s === 'in_progress';
    });

    const busyPartnerIds = new Set<string>();
    for (const ord of activeOrders) {
      const s = (ord.status || '').toLowerCase();
      if (s === 'accepted' || s === 'on-the-way' || s === 'in_progress') {
        if (ord.partnerId) busyPartnerIds.add(ord.partnerId);
        if (ord.partnerUid) busyPartnerIds.add(ord.partnerUid);
        if (ord.providerId) busyPartnerIds.add(ord.providerId);
      }
    }

    const busyPartners: FirestorePartnerDoc[] = [];
    const onlinePartners: FirestorePartnerDoc[] = [];
    const offlinePartners: FirestorePartnerDoc[] = [];

    for (const p of partners) {
      const isBusy = busyPartnerIds.has(p.id) || busyPartnerIds.has(p.partnerUid);
      if (isBusy) {
        busyPartners.push(p);
      } else if (p.isOnline) {
        onlinePartners.push(p);
      } else {
        offlinePartners.push(p);
      }
    }

    const pins: ServiceMapPinItem[] = [];
    partners.forEach((p, idx) => {
      const isBusy = busyPartnerIds.has(p.id) || busyPartnerIds.has(p.partnerUid);
      const coords = resolveEntityCoords({
        countryCode: p.countryCode || 'AE',
        city: p.city || 'Dubai',
        area: p.area || undefined,
        offsetIndex: idx + 1,
      });
      pins.push({
        id: `partner-${p.id}`,
        label: p.businessName || p.name,
        subtitle: `${p.serviceId.toUpperCase()} · ${isBusy ? 'Busy' : p.isOnline ? 'Online' : 'Offline'}`,
        lat: coords.lat,
        lng: coords.lng,
        isOnline: p.isOnline,
        pinColor: isBusy ? '#ea580c' : p.isOnline ? '#059669' : '#475569',
      });
    });

    activeOrders.forEach((ord, idx) => {
      const coords = resolveEntityCoords({
        countryCode: ord.countryCode || 'AE',
        city: ord.orderCity || 'Dubai',
        area: ord.customerAddress || undefined,
        offsetIndex: idx + partners.length + 2,
      });
      pins.push({
        id: `order-${ord.orderId}`,
        label: `#${ord.orderId.slice(-6)} · ${ord.userName}`,
        subtitle: `${(ord.serviceName || ord.serviceId || 'Service').slice(0, 22)} (${ord.status})`,
        lat: coords.lat,
        lng: coords.lng,
        isOnline: true,
        pinColor: '#2563eb',
      });
    });

    const centerCoords =
      pins.length > 0
        ? { lat: pins[0].lat, lng: pins[0].lng }
        : resolveEntityCoords({ countryCode: 'AE', city: 'Dubai' });

    return {
      activeOrders,
      busyPartners,
      onlinePartners,
      offlinePartners,
      pins,
      centerCoords,
    };
  }, [partners, sortedOrders]);

  // Admin Order Mutations (strictly Firestore; real errors shown on failure)
  const handleOrderStatusChange = async (order: FirestoreCloudOrderDoc, nextStatus: string) => {
    setActionError(null);
    setActionSuccess(null);
    setBusyOrderId(order.orderId);
    try {
      await adminUpdateOrderInFirestore({
        order,
        nextStatus,
        ...(nextStatus === 'cancelled' ? { cancelReason: 'Cancelled by Owner Admin' } : {}),
      });
      setActionSuccess(
        nextStatus === 'completed'
          ? `Order ${order.orderId} marked Completed and payment record saved to Firestore.`
          : `Order ${order.orderId} status updated to "${nextStatus}".`
      );
    } catch (err) {
      setActionError(
        extractFriendlyErrorMessage(err, `Failed to update order ${order.orderId} in Firestore.`)
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleAssignPartner = async (order: FirestoreCloudOrderDoc, partnerId: string) => {
    if (!partnerId) return;
    const targetPartner = partners.find((p) => p.id === partnerId);
    if (!targetPartner) return;
    setActionError(null);
    setActionSuccess(null);
    setBusyOrderId(order.orderId);
    try {
      await adminUpdateOrderInFirestore({
        order,
        nextPartnerId: targetPartner.id,
        nextPartnerName: targetPartner.businessName || targetPartner.name,
        nextStatus: order.status === 'pending' ? 'accepted' : undefined,
      });
      setActionSuccess(
        `Assigned order ${order.orderId} to ${targetPartner.businessName || targetPartner.name}.`
      );
    } catch (err) {
      setActionError(
        extractFriendlyErrorMessage(err, `Failed to assign partner for ${order.orderId}.`)
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleTogglePaymentStatus = async (payment: FirestorePaymentDoc) => {
    const nextStatus = payment.paymentStatus === 'paid' ? 'pending' : 'paid';
    setActionError(null);
    setActionSuccess(null);
    setBusyPaymentId(payment.id);
    try {
      await updatePaymentStatusInFirestore(payment.id, nextStatus);
      setActionSuccess(`Payment ${payment.id} marked as ${nextStatus.toUpperCase()}.`);
    } catch (err) {
      setActionError(
        extractFriendlyErrorMessage(err, `Failed to update payment ${payment.id}.`)
      );
    } finally {
      setBusyPaymentId(null);
    }
  };

  // Loading auth state
  if (authChecking) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center">
        <div className="w-10 h-10 border-4 border-[#FF6B35]/20 border-t-[#FF6B35] rounded-full animate-spin mb-3" />
        <p className="text-sm font-bold text-slate-600">Checking Owner Admin session...</p>
      </div>
    );
  }

  // Owner Email + Password Gate (when not authorized yet)
  if (!isAdminAuthorized) {
    return (
      <div
        className={`${
          embeddedMode ? 'py-8 px-4' : 'min-h-screen bg-slate-950 flex items-center justify-center p-4'
        }`}
      >
        <div className="w-full max-w-md mx-auto bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
          <div className="bg-slate-900 px-6 py-5 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FF6B35] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-white text-xl">admin_panel_settings</span>
              </div>
              <div>
                <h1 className="text-base font-extrabold tracking-tight">Owner Admin Login</h1>
                <p className="text-xs text-slate-300">Live Firestore Owner Dashboard</p>
              </div>
            </div>
            {onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="text-xs font-bold text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-slate-700 cursor-pointer"
              >
                Back to App
              </button>
            )}
          </div>

          <form onSubmit={handleEmailPasswordLogin} className="p-6 space-y-4">
            {loginError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {loginError}
              </div>
            )}

            {verifyNotice && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                {verifyNotice}
              </div>
            )}

            {needsEmailVerification && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                <p className="text-xs font-bold text-amber-900">
                  Firebase requires a verified email token for Firestore Admin rules.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleResendVerifyEmail}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer"
                  >
                    Send Verification Email
                  </button>
                  <button
                    type="button"
                    onClick={handleRecheckVerification}
                    className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100 cursor-pointer"
                  >
                    Check Verification Status
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Owner Email
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="smartchoiceservice1@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF6B35]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF6B35]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  <span className="material-symbols-outlined text-lg">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF6B35] hover:bg-[#e55a28] disabled:opacity-60 text-white text-sm font-extrabold shadow-sm cursor-pointer transition-colors"
            >
              {loginBusy ? 'Signing In...' : 'Sign In as Owner Admin'}
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="px-2 text-[11px] font-bold text-slate-400 uppercase">or</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <button
              type="button"
              disabled={loginBusy}
              onClick={handleGoogleAdminLogin}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-base text-[#FF6B35]">verified_user</span>
              <span>Sign In with Verified Google Owner Account</span>
            </button>

            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('sc-open-manager-portal'))}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-base text-indigo-600">manage_accounts</span>
              <span>Company Manager Login (Email &amp; Password)</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className={embeddedMode ? 'space-y-6' : 'min-h-screen bg-slate-50 text-slate-900 pb-12'}>
      {/* Top Bar */}
      <header className="bg-slate-950 text-white border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FF6B35] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-white text-xl">monitoring</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight">
                  Owner Live Admin Dashboard
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Firestore Live
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Owner: {adminEmailDisplay}
                {lastSyncAt ? ` · Last update ${lastSyncAt.toLocaleTimeString()}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onOpenLegacyAdmin && (
              <button
                type="button"
                onClick={onOpenLegacyAdmin}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Company Managers &amp; Roles Portal
              </button>
            )}
            {onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer"
              >
                Back to App
              </button>
            )}
            <button
              type="button"
              onClick={handleAdminSignOut}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: 'Full Owner View', icon: 'dashboard' },
              { id: 'orders', label: `All Orders Live (${dateFilteredOrders.length})`, icon: 'receipt_long' },
              { id: 'users', label: `All Users (${dateFilteredUsers.length})`, icon: 'group' },
              { id: 'payments', label: `Payment IN / OUT (${dateFilteredPayments.length})`, icon: 'payments' },
              {
                id: 'services',
                label: `Live Services (${liveServicesState.activeOrders.length})`,
                icon: 'map',
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#FF6B35] text-white'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <span className="material-symbols-outlined text-sm">{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {!embeddedMode && (
          <AdminDateFilterBar className="rounded-2xl border border-slate-200 shadow-sm" />
        )}
        {/* Real Firestore Error / Status Banners */}
        {listenerError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold flex items-center justify-between gap-3">
            <span>Firestore Error: {listenerError}</span>
            <button
              type="button"
              onClick={() => setListenerError(null)}
              className="text-rose-700 underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
        {actionError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold flex items-center justify-between gap-3">
            <span>Write Error: {actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-rose-700 underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
        {actionSuccess && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold flex items-center justify-between gap-3">
            <span>{actionSuccess}</span>
            <button
              type="button"
              onClick={() => setActionSuccess(null)}
              className="text-emerald-700 underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 2. LIVE OVERVIEW - 4 Top Boxes */}
        <section aria-label="Live Overview">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                  {dateRange.active ? 'Users Joined (Filtered)' : 'Total Users Today'}
                </span>
                <span className="material-symbols-outlined text-sky-600 text-xl">person_add</span>
              </div>
              <div className="text-2xl font-black text-slate-900">{overviewStats.usersToday}</div>
              <div className="text-[11px] font-semibold text-slate-500 mt-1">
                {dateRange.active
                  ? `${dateRange.label} · ${users.length} all-time`
                  : `${users.length} total registered · ${users.filter((u) => u.isOnline).length} online now`}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                  {dateRange.active ? 'Orders (Filtered Dates)' : 'Total Orders Today'}
                </span>
                <span className="material-symbols-outlined text-[#FF6B35] text-xl">shopping_bag</span>
              </div>
              <div className="text-2xl font-black text-slate-900">{overviewStats.ordersToday}</div>
              <div className="text-[11px] font-semibold text-slate-500 mt-1">
                {dateRange.active
                  ? `Sales: ${formatMoney(overviewStats.totalOrdersSales)} · ${dateRange.label}`
                  : `${orders.length} total orders · ${liveServicesState.activeOrders.length} active right now`}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                  {dateRange.active ? 'Sales & Earnings (Filtered)' : 'Payment Received Today'}
                </span>
                <span className="material-symbols-outlined text-emerald-600 text-xl">
                  account_balance_wallet
                </span>
              </div>
              <div className="text-2xl font-black text-emerald-700">
                {formatMoney(overviewStats.paymentReceivedToday)}
              </div>
              <div className="text-[11px] font-semibold text-slate-500 mt-1">
                Admin Earning: {formatMoney(overviewStats.totalAdminEarning)}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                  {dateRange.active ? 'Pending (Filtered Dates)' : 'Total Payment Pending'}
                </span>
                <span className="material-symbols-outlined text-amber-600 text-xl">pending_actions</span>
              </div>
              <div className="text-2xl font-black text-amber-700">
                {formatMoney(overviewStats.paymentPendingTotal)}
              </div>
              <div className="text-[11px] font-semibold text-slate-500 mt-1">
                {overviewStats.pendingPaymentCount} pending settlement records
              </div>
            </div>
          </div>
        </section>

        {/* 6. LIVE SERVICES: Online NOW / Busy / Offline + Live Map & Orders */}
        {(activeTab === 'all' || activeTab === 'services') && (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Live Services & Partner Availability
                </h2>
                <p className="text-xs text-slate-500">
                  Real-time view of Online, Busy, and Offline partners plus live active orders on map
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Online NOW: {liveServicesState.onlinePartners.length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-orange-50 text-orange-700 border border-orange-200">
                  Busy: {liveServicesState.busyPartners.length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                  Offline: {liveServicesState.offlinePartners.length}
                </span>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {/* Partner 3-column Status Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                  <div className="flex items-center gap-2 mb-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <h3 className="text-xs font-extrabold uppercase text-emerald-900">
                      Online NOW ({liveServicesState.onlinePartners.length})
                    </h3>
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {liveServicesState.onlinePartners.length === 0 ? (
                      <p className="text-xs text-slate-500">No idle online partners.</p>
                    ) : (
                      liveServicesState.onlinePartners.map((p) => (
                        <div
                          key={p.id}
                          className="bg-white rounded-lg border border-emerald-200/70 px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">
                              {p.businessName || p.name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {p.serviceId.toUpperCase()} · {p.city || p.countryCode}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded shrink-0">
                            Available
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-orange-200 bg-orange-50/40 p-3.5">
                  <div className="flex items-center gap-2 mb-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                    <h3 className="text-xs font-extrabold uppercase text-orange-900">
                      Busy ({liveServicesState.busyPartners.length})
                    </h3>
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {liveServicesState.busyPartners.length === 0 ? (
                      <p className="text-xs text-slate-500">No partners currently on an order.</p>
                    ) : (
                      liveServicesState.busyPartners.map((p) => (
                        <div
                          key={p.id}
                          className="bg-white rounded-lg border border-orange-200/70 px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">
                              {p.businessName || p.name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {p.serviceId.toUpperCase()} · {p.city || p.countryCode}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-orange-700 bg-orange-50 px-2 py-0.5 rounded shrink-0">
                            On Order
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex items-center gap-2 mb-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                    <h3 className="text-xs font-extrabold uppercase text-slate-700">
                      Offline ({liveServicesState.offlinePartners.length})
                    </h3>
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {liveServicesState.offlinePartners.length === 0 ? (
                      <p className="text-xs text-slate-500">No offline partners.</p>
                    ) : (
                      liveServicesState.offlinePartners.map((p) => (
                        <div
                          key={p.id}
                          className="bg-white rounded-lg border border-slate-200 px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 truncate">
                              {p.businessName || p.name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {p.serviceId.toUpperCase()} · {p.city || p.countryCode}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded shrink-0">
                            Offline
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Map + Active Orders Side-by-Side */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-7">
                  <MultiPinServiceMapCard
                    apiKey={mapsConfig.apiKey}
                    quotaExceeded={mapsConfig.quotaExceeded}
                    title="Live Partners & Active Orders Map"
                    pins={liveServicesState.pins}
                    centerCoords={liveServicesState.centerCoords}
                    heightClass="h-72"
                    selectedPinId={selectedMapPinId}
                    onSelectPin={(pin) => setSelectedMapPinId(pin.id)}
                  />
                </div>

                <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 bg-white flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase text-slate-800">
                      Orders LIVE Right Now ({liveServicesState.activeOrders.length})
                    </h3>
                  </div>
                  <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto">
                    {liveServicesState.activeOrders.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No active orders in progress right now.
                      </div>
                    ) : (
                      liveServicesState.activeOrders.map((ord) => {
                        const ordMeta = resolveCountryMeta({
                          countryCode: ord.countryCode,
                          phone: ord.userMobile,
                          city: ord.orderCity || ord.customerAddress,
                        });
                        return (
                          <button
                            key={ord.orderId}
                            type="button"
                            onClick={() => setSelectedMapPinId(`order-${ord.orderId}`)}
                            className="w-full text-left p-3.5 hover:bg-white transition-colors cursor-pointer space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-extrabold text-slate-900">
                                  #{ord.orderId}
                                </span>
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-extrabold text-slate-700">
                                  <CountryFlagBadge code={ordMeta.code} flag={ordMeta.flag} name={ordMeta.name} size={12} />
                                  <span>{ordMeta.code} · {ordMeta.currency}</span>
                                </span>
                              </div>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${normalizeOrderStatusBadge(
                                  ord.status
                                )}`}
                              >
                                {ord.status}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-700">
                              {ord.userName} → {ord.partnerName || 'Unassigned'}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {ord.serviceName || ord.serviceId} · {ord.customerAddress || ord.orderCity || 'No address'}
                            </p>
                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 pt-0.5">
                              <span>{formatMoney(ord.amount, ordMeta.currency)}</span>
                              <span className="text-slate-400 font-normal">{ord.time}</span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 4. ALL ORDERS LIVE */}
        {(activeTab === 'all' || activeTab === 'orders') && (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  All Orders Live ({filteredOrders.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Live Firestore stream · Change status, cancel, or reassign partner immediately
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order ID, customer, phone, partner..."
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs w-60 focus:outline-none focus:ring-2 focus:ring-[#FF6B35]"
                />
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B35]"
                >
                  <option value="all">All Statuses</option>
                  {ORDER_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Booking ID</th>
                    <th className="py-3 px-4">Customer & Phone</th>
                    <th className="py-3 px-4">Partner</th>
                    <th className="py-3 px-4">Service</th>
                    <th className="py-3 px-4">Price</th>
                    <th className="py-3 px-4">Address</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500 font-semibold">
                        No orders found in Firestore matching current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((ord) => {
                      const isBusy = busyOrderId === ord.orderId;
                      const ordMeta = resolveCountryMeta({
                        countryCode: ord.countryCode,
                        phone: ord.userMobile,
                        city: ord.orderCity || ord.customerAddress,
                      });
                      const currency = ordMeta.currency;
                      const formattedUserPhone = formatPhoneWithCountryCode(
                        ord.userMobile,
                        ordMeta.code
                      );
                      const compatiblePartners = partners.filter(
                        (p) => !ord.serviceId || p.serviceId === ord.serviceId
                      );
                      const assignList =
                        compatiblePartners.length > 0 ? compatiblePartners : partners;
                      return (
                        <tr key={ord.orderId} className="hover:bg-slate-50/70 align-top">
                          <td className="py-3 px-4 font-extrabold text-slate-900 whitespace-nowrap">
                            <div>{ord.orderId}</div>
                            <div className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-extrabold text-slate-700">
                              <CountryFlagBadge code={ordMeta.code} flag={ordMeta.flag} name={ordMeta.name} size={12} />
                              <span>{ordMeta.code} · {currency}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{ord.userName}</div>
                            <div className="text-slate-500 font-mono">{formattedUserPhone}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">
                              {ord.partnerName || 'Unassigned'}
                            </div>
                            <select
                              disabled={isBusy}
                              value={ord.partnerId || ''}
                              onChange={(e) => void handleAssignPartner(ord, e.target.value)}
                              className="mt-1 px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] max-w-[160px]"
                            >
                              <option value="">Assign Partner...</option>
                              {assignList.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.businessName || p.name} ({p.serviceId})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {ord.serviceName || ord.serviceId || 'Service'}
                            </div>
                            <div className="text-[11px] text-slate-500">{ord.orderType}</div>
                          </td>
                          <td className="py-3 px-4 font-extrabold text-slate-900 whitespace-nowrap">
                            {formatMoney(ord.amount, currency)}
                          </td>
                          <td className="py-3 px-4 max-w-[200px] text-slate-600">
                            {ord.customerAddress || ord.orderCity || '—'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-bold ${normalizeOrderStatusBadge(
                                ord.status
                              )}`}
                            >
                              {ord.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                            <div>{ord.time}</div>
                            <div className="text-[10px] text-slate-400">
                              {formatDateTimeShort(ord.createdAt || ord.createdAtIso, '')}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <select
                                disabled={isBusy}
                                value={
                                  ORDER_STATUS_OPTIONS.includes(
                                    ord.status as (typeof ORDER_STATUS_OPTIONS)[number]
                                  )
                                    ? ord.status
                                    : ''
                                }
                                onChange={(e) => {
                                  if (e.target.value) {
                                    void handleOrderStatusChange(ord, e.target.value);
                                  }
                                }}
                                className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold"
                              >
                                <option value="">Set Status...</option>
                                {ORDER_STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                              {ord.status !== 'cancelled' && ord.status !== 'completed' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleOrderStatusChange(ord, 'cancelled')}
                                  className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 5. PAYMENT IN / OUT */}
        {(activeTab === 'all' || activeTab === 'payments') && (
          <section className="space-y-4">
            <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Total Earning of Admin (Commission Share)
                </p>
                <p className="text-3xl font-black text-emerald-400 mt-1">
                  {formatMoney(overviewStats.totalAdminEarning)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-6 text-xs">
                <div>
                  <span className="text-slate-400 block">Gross Money IN</span>
                  <span className="text-base font-extrabold text-white">
                    {formatMoney(overviewStats.totalGrossPayments)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Partner Share OUT</span>
                  <span className="text-base font-extrabold text-sky-300">
                    {formatMoney(overviewStats.totalPartnerShare)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Completed Payment Docs</span>
                  <span className="text-base font-extrabold text-white">{dateFilteredPayments.length}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* Table 1: Money IN (From Customer) */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-emerald-50/50 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Money IN (From Customer)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Auto-recorded in Firestore `payments` when orders complete
                    </p>
                  </div>
                  <span className="text-xs font-extrabold text-emerald-700">
                    {formatMoney(overviewStats.totalGrossPayments)}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                        <th className="py-2.5 px-3">Order ID</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Total IN</th>
                        <th className="py-2.5 px-3">Method</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {dateFilteredPayments.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            No completed payment records in Firestore `payments` for {dateRange.label}.
                          </td>
                        </tr>
                      ) : (
                        dateFilteredPayments.map((pay) => (
                          <tr key={`in-${pay.id}`} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                              {pay.orderId}
                            </td>
                            <td className="py-2.5 px-3 text-slate-800">{pay.customerName}</td>
                            <td className="py-2.5 px-3 font-extrabold text-emerald-700 whitespace-nowrap">
                              +{formatMoney(pay.totalAmount, pay.currency || 'AED')}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-700">
                              {pay.paymentMethod}
                            </td>
                            <td className="py-2.5 px-3">
                              <button
                                type="button"
                                disabled={busyPaymentId === pay.id}
                                onClick={() => void handleTogglePaymentStatus(pay)}
                                className={`px-2 py-0.5 rounded border text-[11px] font-bold cursor-pointer ${
                                  pay.paymentStatus === 'paid'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {pay.paymentStatus}
                              </button>
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                              {formatDateTimeShort(pay.date || pay.createdAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Table 2: Money OUT (To Partner) */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-sky-50/50 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Money OUT (To Partner)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Partner share vs Admin commission share per completed order
                    </p>
                  </div>
                  <span className="text-xs font-extrabold text-sky-700">
                    {formatMoney(overviewStats.totalPartnerShare)}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                        <th className="py-2.5 px-3">Order ID</th>
                        <th className="py-2.5 px-3">Partner</th>
                        <th className="py-2.5 px-3">Partner Share</th>
                        <th className="py-2.5 px-3">Admin Share</th>
                        <th className="py-2.5 px-3">Payout Status</th>
                        <th className="py-2.5 px-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {dateFilteredPayments.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            No partner payout splits in Firestore `payments` for {dateRange.label}.
                          </td>
                        </tr>
                      ) : (
                        dateFilteredPayments.map((pay) => (
                          <tr key={`out-${pay.id}`} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                              {pay.orderId}
                            </td>
                            <td className="py-2.5 px-3 text-slate-800">{pay.partnerName}</td>
                            <td className="py-2.5 px-3 font-extrabold text-sky-700 whitespace-nowrap">
                              {formatMoney(pay.partnerShare, pay.currency || 'AED')}
                            </td>
                            <td className="py-2.5 px-3 font-extrabold text-emerald-700 whitespace-nowrap">
                              {formatMoney(pay.adminShare, pay.currency || 'AED')}
                            </td>
                            <td className="py-2.5 px-3">
                              <button
                                type="button"
                                disabled={busyPaymentId === pay.id}
                                onClick={() => void handleTogglePaymentStatus(pay)}
                                className={`px-2 py-0.5 rounded border text-[11px] font-bold cursor-pointer ${
                                  pay.paymentStatus === 'paid'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {pay.paymentStatus === 'paid' ? 'paid' : 'pending'}
                              </button>
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                              {formatDateTimeShort(pay.date || pay.createdAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 3. ALL USERS LIST */}
        {(activeTab === 'all' || activeTab === 'users') && (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  All Users ({filteredUsers.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Live `users` collection showing Customer & Partner presence
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by name or phone..."
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs w-56 focus:outline-none focus:ring-2 focus:ring-[#FF6B35]"
                />
                <select
                  value={userRoleFilter}
                  onChange={(e) =>
                    setUserRoleFilter(e.target.value as 'all' | 'customer' | 'partner')
                  }
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6B35]"
                >
                  <option value="all">All Roles</option>
                  <option value="customer">Customer</option>
                  <option value="partner">Partner</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Country &amp; Currency</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Joined Date</th>
                    <th className="py-3 px-4">Online / Offline</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                        No users found in Firestore matching your search.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const displayName = u.fullName || u.name || u.email || 'User';
                      const rawPhone = u.mobileNumber || u.phoneNumber || '';
                      const uMeta = resolveCountryMeta({
                        countryCode: u.countryCode,
                        phone: rawPhone,
                      });
                      const phone = formatPhoneWithCountryCode(rawPhone, uMeta.code);
                      const role = (u.role || 'customer').toLowerCase();
                      const online = u.isOnline === true;
                      return (
                        <tr key={u.uid} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{displayName}</div>
                            {u.email && <div className="text-[11px] text-slate-500">{u.email}</div>}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-extrabold text-slate-800">
                              <CountryFlagBadge code={uMeta.code} flag={uMeta.flag} name={uMeta.name} size={13} />
                              <span>
                                {uMeta.code} ({uMeta.dialCode}) · {uMeta.currency}
                              </span>
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold font-mono text-slate-700 whitespace-nowrap">
                            {phone}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase ${
                                role === 'partner' || role === 'driver'
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : role === 'admin'
                                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                                    : 'bg-sky-50 text-sky-700 border-sky-200'
                              }`}
                            >
                              {role === 'driver' ? 'partner' : role}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            {formatDateTimeShort(u.createdAt || u.updatedAt)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                                online
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  online ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                                }`}
                              />
                              {online ? 'Online' : 'Offline'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

export default OwnerAdminDashboardPage;
