import { useCallback, useEffect, useMemo, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { CountryFlagBadge } from '../CountryFlagBadge';
import {
  getEffectiveAdminCountryFilter,
  matchesAdminCountryFilter,
  type SuperAdminPanelState,
} from '../../utils/adminPanelStore';
import { matchesAdminDateFilter, useAdminDateFilter } from '../../utils/adminDateFilter';
import { getPartnerAccounts, type PartnerAccount } from '../../utils/authStorage';
import {
  adminEditWithdrawalAmount,
  getOrderPayoutProgress,
  getWithdrawalProgress,
  hydratePartnerWithdrawalsFromServer,
  isCashPaymentMethod,
  markWithdrawalPaid,
  mergeRemoteWithdrawalIntoFinance,
  payWithdrawalPartialOrFull,
  useServiceFinance,
  type PartnerWithdrawalRequest,
  type ServiceFinanceOrderRecord,
} from '../../utils/serviceFinanceStore';
import {
  adminUpdateTaxiReferralWithdrawal,
  useAllTaxiReferralAdminData,
  useTaxiRidesStore,
  type TaxiReferralWithdrawStatus,
} from '../../utils/taxiAdminStore';
import {
  adminUpdateSuperAppCustomerWithdraw,
  getSuperAppCustomerWithdraws,
  SUPERAPP_CUSTOMER_WITHDRAWS_UPDATED_EVENT,
  type SuperAppCustomerWithdrawRecord,
} from '../../utils/customerWalletLedger';
import {
  PayoutPartialPayModal,
  PayoutProgressAndHistoryBlock,
  type GenericPayoutHistoryItem,
  type PartialPayModalTarget,
} from './AdminPayoutPartialControls';
import { AdminPaginationBar } from './AdminPaginationBar';
import { subscribeSseEvents } from '../../utils/sharedSseClient';
import { resolvePartnerIdAccountInfo } from '../../utils/partnerIdAccount';

export type SevenServiceId =
  | 'spa'
  | 'eats'
  | 'mart'
  | 'drive'
  | 'marketplace'
  | 'taxi'
  | 'delivery'
  | 'homeservices';

export type EightServiceId = SevenServiceId;

interface ServiceMeta {
  id: SevenServiceId;
  label: string;
  icon: string;
  accentText: string;
  accentBorder: string;
}

export const SEVEN_SERVICES_META: ServiceMeta[] = [
  {
    id: 'eats',
    label: 'Eats',
    icon: 'restaurant',
    accentText: 'text-orange-700',
    accentBorder: 'border-orange-200',
  },
  {
    id: 'mart',
    label: 'Mart',
    icon: 'shopping_cart',
    accentText: 'text-emerald-700',
    accentBorder: 'border-emerald-200',
  },
  {
    id: 'spa',
    label: 'SPA Center',
    icon: 'spa',
    accentText: 'text-pink-700',
    accentBorder: 'border-pink-200',
  },
  {
    id: 'marketplace',
    label: 'Marketplace',
    icon: 'storefront',
    accentText: 'text-purple-700',
    accentBorder: 'border-purple-200',
  },
  {
    id: 'taxi',
    label: 'Taxi Service',
    icon: 'local_taxi',
    accentText: 'text-amber-700',
    accentBorder: 'border-amber-200',
  },
  {
    id: 'delivery',
    label: 'Delivery Boy',
    icon: 'two_wheeler',
    accentText: 'text-cyan-700',
    accentBorder: 'border-cyan-200',
  },
  {
    id: 'homeservices',
    label: 'Home Service',
    icon: 'home_repair_service',
    accentText: 'text-teal-700',
    accentBorder: 'border-teal-200',
  },
  {
    id: 'drive',
    label: 'Smart Drive',
    icon: 'directions_car',
    accentText: 'text-blue-700',
    accentBorder: 'border-blue-200',
  },
];

export const EIGHT_SERVICES_META = SEVEN_SERVICES_META;

interface BootstrapDriverUser {
  id: string;
  name?: string;
  phone?: string;
  email?: string;
  idNumber?: string;
  countryCode?: string;
  role?: string;
}

interface BootstrapOrder {
  id: string;
  status?: string;
  fareAed?: number;
  commissionAed?: number;
  driverShareAed?: number;
  paymentMethod?: string;
  countryCode?: string;
  driverPaidOut?: boolean | number;
  settlementStatus?: string;
}

interface BootstrapDriverTx {
  id: string;
  userId: string;
  roleScope: string;
  txType: string;
  title?: string;
  subtitle?: string;
  amountAed: number;
  status: string;
  bank?: string;
  iban?: string;
  createdAt?: string;
}

interface ServiceSummaryRow {
  serviceId: SevenServiceId;
  label: string;
  icon: string;
  accentText: string;
  orderCount: number;
  inGross: number;
  inCommission: number;
  inOnline: number;
  inCash: number;
  outWithdrawalsPaid: number;
  outDirectOrdersPaid: number;
  outTotal: number;
  pendingWithdrawAmount: number;
  pendingWithdrawCount: number;
  pendingEscrowPayable: number;
  paidWithdrawCount: number;
}

type UnifiedWithdrawalSource = 'finance' | 'smartdrive_wallet' | 'taxi_referral' | 'superapp_customer';
type NormalizedWithdrawStatus = 'Pending' | 'Partially Paid' | 'Paid' | 'Rejected';

interface UnifiedWithdrawalRow {
  uid: string;
  source: UnifiedWithdrawalSource;
  rawId: string;
  serviceId: SevenServiceId;
  serviceLabel: string;
  partnerId: string;
  partnerIdAccountNumber?: string;
  partnerName: string;
  partnerMobile?: string;
  partnerEmail?: string;
  partnerIdNumber?: string;
  partnerContact?: string;
  countryCode: string;
  destinationType: string;
  providerName: string;
  accountDetail: string;
  originalAmount: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: NormalizedWithdrawStatus;
  rawStatusLabel: string;
  createdAtLabel: string;
  sortTimeMs: number;
  note?: string;
  history: GenericPayoutHistoryItem[];
  financeRef?: PartnerWithdrawalRequest;
}

function roundMoney(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function parseTimeMs(isoOrLabel?: string): number {
  if (!isoOrLabel) return 0;
  const parsed = Date.parse(isoOrLabel);
  if (!Number.isNaN(parsed)) return parsed;
  return 0;
}

function resolveOrderSevenServiceId(o: ServiceFinanceOrderRecord): SevenServiceId {
  const raw = (o.rawServiceId || '').toLowerCase();
  const idUpper = (o.id || '').toUpperCase();
  if (raw === 'taxi' || idUpper.startsWith('TAXI-')) return 'taxi';
  if (raw === 'delivery' || Boolean(o.assignedRiderId)) return 'delivery';
  const sid = o.serviceId as SevenServiceId;
  if (SEVEN_SERVICES_META.some((s) => s.id === sid)) return sid;
  return 'eats';
}

function resolveWithdrawalSevenServiceId(w: PartnerWithdrawalRequest): SevenServiceId {
  const raw = (w.rawServiceId || '').toLowerCase();
  const idUpper = (w.id || '').toUpperCase();
  const pidLower = (w.partnerId || '').toLowerCase();
  if (raw === 'taxi' || idUpper.startsWith('WD-TAXI-') || pidLower.includes('taxi')) {
    return 'taxi';
  }
  if (raw === 'delivery' || idUpper.startsWith('WD-DEL') || pidLower.includes('rider')) {
    return 'delivery';
  }
  const sid = w.serviceId as SevenServiceId;
  if (SEVEN_SERVICES_META.some((s) => s.id === sid)) return sid;
  return 'eats';
}

function getServiceLabel(id: SevenServiceId): string {
  return SEVEN_SERVICES_META.find((s) => s.id === id)?.label || id.toUpperCase();
}

export function AdminFrontWithdrawalsLedger({
  panel,
  onNotify,
  onNavigateToService,
}: {
  panel: SuperAdminPanelState;
  onNotify?: (msg: string) => void;
  onNavigateToService?: (tab: string) => void;
}) {
  const { formatPrice } = useGlobalCurrency();
  const finance = useServiceFinance();
  const taxiRides = useTaxiRidesStore();
  const taxiReferral = useAllTaxiReferralAdminData();
  const { dateRange } = useAdminDateFilter();

  const [driveUsers, setDriveUsers] = useState<BootstrapDriverUser[]>([]);
  const [driveOrders, setDriveOrders] = useState<BootstrapOrder[]>([]);
  const [driveWithdrawTxs, setDriveWithdrawTxs] = useState<BootstrapDriverTx[]>([]);
  const [superAppCustWithdraws, setSuperAppCustWithdraws] = useState<SuperAppCustomerWithdrawRecord[]>(() =>
    getSuperAppCustomerWithdraws()
  );
  const [refreshing, setRefreshing] = useState(false);

  const [selectedServiceFilter, setSelectedServiceFilter] = useState<'all' | SevenServiceId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [partialModalWithdrawalId, setPartialModalWithdrawalId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [withdrawalPage, setWithdrawalPage] = useState(1);
  const countryFilter = getEffectiveAdminCountryFilter(panel);
  const summaryCurrencyOverride =
    countryFilter && countryFilter !== 'ALL'
      ? resolveCountryMeta({ countryCode: countryFilter }).currency
      : '';
  const formatSummaryPrice = (amount: number) =>
    summaryCurrencyOverride
      ? formatAmountForCountry(amount, summaryCurrencyOverride)
      : formatPrice(amount);

  useEffect(() => {
    setWithdrawalPage(1);
  }, [selectedServiceFilter, statusFilter, searchQuery, countryFilter, dateRange.fromDate, dateRange.toDate, dateRange.mode]);

  const notify = useCallback(
    (msg: string) => {
      onNotify?.(msg);
    },
    [onNotify]
  );

  const loadServerData = useCallback(async () => {
    setRefreshing(true);
    try {
      await hydratePartnerWithdrawalsFromServer();
      const res = await fetch('/api/bootstrap');
      if (res.ok) {
        const data = (await res.json()) as {
          users?: BootstrapDriverUser[];
          orders?: BootstrapOrder[];
          driverTransactions?: BootstrapDriverTx[];
        };
        if (Array.isArray(data.users)) setDriveUsers(data.users);
        if (Array.isArray(data.orders)) setDriveOrders(data.orders);
        if (Array.isArray(data.driverTransactions)) {
          setDriveWithdrawTxs(
            data.driverTransactions.filter(
              (tx) =>
                (tx.roleScope === 'driver' || tx.roleScope === 'customer') &&
                (tx.txType === 'Withdraw' || tx.txType === 'Mobile Transfer')
            )
          );
        }
      }
    } catch {
      // keep existing local state when server unreachable
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadServerData();
    const syncCustomerWds = () => setSuperAppCustWithdraws(getSuperAppCustomerWithdraws());
    window.addEventListener(SUPERAPP_CUSTOMER_WITHDRAWS_UPDATED_EVENT, syncCustomerWds);
    window.addEventListener('storage', syncCustomerWds);

    const handleWithdrawalCreated = (ev: MessageEvent) => {
      try {
        const payload = JSON.parse(ev.data) as {
          withdrawal?: PartnerWithdrawalRequest;
        };
        if (payload?.withdrawal?.id) {
          mergeRemoteWithdrawalIntoFinance(payload.withdrawal);
        }
      } catch {
        // ignore parse errors
      }
      void loadServerData();
    };
    const handleAnySync = () => {
      void loadServerData();
    };

    const unsubSse = subscribeSseEvents({
      'partner-withdrawal:created': handleWithdrawalCreated,
      'partner-withdrawal:updated': handleWithdrawalCreated,
      'order:created': handleAnySync,
      'order:updated': handleAnySync,
      'service-order:created': handleAnySync,
      'service-order:updated': handleAnySync,
    });

    return () => {
      window.removeEventListener(SUPERAPP_CUSTOMER_WITHDRAWS_UPDATED_EVENT, syncCustomerWds);
      window.removeEventListener('storage', syncCustomerWds);
      unsubSse();
    };
  }, [loadServerData]);

  const driveUserById = useMemo(() => {
    const map = new Map<string, BootstrapDriverUser>();
    for (const u of driveUsers) {
      map.set(u.id, u);
    }
    return map;
  }, [driveUsers]);

  // 1. Normalize ALL withdrawals from all 3 sources across all 7 services
  const allUnifiedWithdrawals = useMemo<UnifiedWithdrawalRow[]>(() => {
    const rows: UnifiedWithdrawalRow[] = [];
    const seenIds = new Set<string>();

    const partnerAccountsList: PartnerAccount[] = getPartnerAccounts();
    const partnerById = new Map<string, PartnerAccount>();
    const partnerByName = new Map<string, PartnerAccount>();
    for (const acc of partnerAccountsList) {
      if (acc.id) partnerById.set(acc.id, acc);
      if (acc.name) partnerByName.set(acc.name.trim().toLowerCase(), acc);
    }

    // Source A: Service Finance Withdrawals (SPA, Eats, Mart, Marketplace, Home Service, Taxi, Drive)
    for (const wd of finance.withdrawals) {
      if (!matchesAdminCountryFilter(wd, countryFilter)) continue;
      if (!matchesAdminDateFilter(wd, dateRange)) continue;
      const serviceId = resolveWithdrawalSevenServiceId(wd);
      const prog = getWithdrawalProgress(wd);
      const status: NormalizedWithdrawStatus = prog.isFullyPaid
        ? 'Paid'
        : prog.isPartiallyPaid
          ? 'Partially Paid'
          : 'Pending';

      const matchedPartner =
        (wd.partnerId ? partnerById.get(wd.partnerId) : undefined) ||
        (wd.partnerName ? partnerByName.get(wd.partnerName.trim().toLowerCase()) : undefined);
      const matchedDriveUser = wd.partnerId ? driveUserById.get(wd.partnerId) : undefined;
      const resolvedMobile = (
        wd.partnerMobile ||
        matchedPartner?.mobile ||
        matchedPartner?.whatsappNumber ||
        matchedDriveUser?.phone ||
        ''
      ).trim();
      const resolvedEmail = (
        wd.partnerEmail ||
        matchedPartner?.email ||
        matchedPartner?.registrationProfile?.email ||
        matchedDriveUser?.email ||
        ''
      ).trim();
      const resolvedIdNumber = (
        wd.partnerIdNumber ||
        matchedPartner?.registrationProfile?.idNumber ||
        matchedPartner?.vehicleDetails?.idNumber ||
        matchedDriveUser?.idNumber ||
        ''
      ).trim();

      const finCountryCode = (wd.countryCode || matchedPartner?.countryCode || 'AE').toUpperCase();
      const finIdAccountNo = resolvePartnerIdAccountInfo({
        partnerId: wd.partnerId,
        idAccountNumber: wd.partnerIdAccountNumber || matchedPartner?.idAccountNumber,
        idNumber: resolvedIdNumber,
        serviceId,
        countryCode: finCountryCode,
      }).idAccountNumber;

      seenIds.add(wd.id);
      rows.push({
        uid: `fin:${wd.id}`,
        source: 'finance',
        rawId: wd.id,
        serviceId,
        serviceLabel: getServiceLabel(serviceId),
        partnerId: wd.partnerId,
        partnerIdAccountNumber: finIdAccountNo,
        partnerName: wd.partnerName,
        partnerMobile: resolvedMobile || undefined,
        partnerEmail: resolvedEmail || undefined,
        partnerIdNumber: resolvedIdNumber || undefined,
        partnerContact: resolvedMobile || undefined,
        countryCode: finCountryCode,
        destinationType: wd.destinationType,
        providerName: wd.providerName,
        accountDetail: wd.accountDetail,
        originalAmount: prog.originalAmount,
        totalAmount: prog.totalAmount,
        paidAmount: prog.paidAmount,
        remainingAmount: prog.remainingAmount,
        status,
        rawStatusLabel: wd.status,
        createdAtLabel: wd.createdAt,
        sortTimeMs: parseTimeMs(wd.createdAtIso || wd.createdAt),
        history: prog.history,
        financeRef: wd,
      });
    }

    // Source B: Smart Drive SQLite Driver Wallet Withdrawals & Mobile Transfers
    for (const tx of driveWithdrawTxs) {
      if (seenIds.has(tx.id)) continue;
      const driver = driveUserById.get(tx.userId);
      const cCode = (driver?.countryCode || 'AE').toUpperCase();
      if (!matchesAdminCountryFilter({ countryCode: cCode }, countryFilter)) continue;
      if (!matchesAdminDateFilter(tx, dateRange)) continue;

      const amt = roundMoney(Math.abs(Number(tx.amountAed || 0)));
      const stLower = (tx.status || '').toLowerCase();
      const isRejected = stLower === 'rejected';
      const isPaid =
        stLower === 'paid' || stLower === 'transferred' || stLower === 'instant paid' || stLower === 'accepted';
      const status: NormalizedWithdrawStatus = isRejected
        ? 'Rejected'
        : isPaid
          ? 'Paid'
          : 'Pending';

      const paidAmount = isPaid ? amt : 0;
      const remainingAmount = status === 'Pending' ? amt : 0;
      const isCustScope = tx.roleScope === 'customer';

      const matchedSdwPartner =
        (tx.userId ? partnerById.get(tx.userId) : undefined) ||
        (driver?.name ? partnerByName.get(driver.name.trim().toLowerCase()) : undefined);
      const sdwMobile = (
        driver?.phone ||
        matchedSdwPartner?.mobile ||
        matchedSdwPartner?.whatsappNumber ||
        ''
      ).trim();
      const sdwEmail = (
        driver?.email ||
        matchedSdwPartner?.email ||
        matchedSdwPartner?.registrationProfile?.email ||
        ''
      ).trim();
      const sdwIdNumber = (
        driver?.idNumber ||
        matchedSdwPartner?.registrationProfile?.idNumber ||
        matchedSdwPartner?.vehicleDetails?.idNumber ||
        ''
      ).trim();

      seenIds.add(tx.id);
      rows.push({
        uid: `sdw:${tx.id}`,
        source: 'smartdrive_wallet',
        rawId: tx.id,
        serviceId: 'drive',
        serviceLabel: isCustScope ? 'Smart Drive (Customer)' : 'Smart Drive',
        partnerId: tx.userId,
        partnerIdAccountNumber: !isCustScope
          ? resolvePartnerIdAccountInfo({
              partnerId: tx.userId,
              idAccountNumber: matchedSdwPartner?.idAccountNumber,
              idNumber: sdwIdNumber,
              serviceId: 'drive',
              countryCode: cCode,
            }).idAccountNumber
          : undefined,
        partnerName: driver?.name || (isCustScope ? 'Smart Drive Customer' : 'Smart Drive Captain'),
        partnerMobile: sdwMobile || undefined,
        partnerEmail: sdwEmail || undefined,
        partnerIdNumber: sdwIdNumber || undefined,
        partnerContact: sdwMobile || undefined,
        countryCode: cCode,
        destinationType: tx.txType === 'Mobile Transfer' ? 'Mobile Pay' : 'Bank / Wallet',
        providerName: tx.bank || tx.title || 'Wallet Payout',
        accountDetail: tx.iban || tx.subtitle || '-',
        originalAmount: amt,
        totalAmount: amt,
        paidAmount,
        remainingAmount,
        status,
        rawStatusLabel: isCustScope && isPaid ? 'Accepted' : tx.status,
        createdAtLabel: tx.createdAt
          ? new Date(tx.createdAt).toLocaleString([], {
              month: 'short',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })
          : 'Recent',
        sortTimeMs: parseTimeMs(tx.createdAt),
        note: tx.subtitle,
        history: [],
      });
    }

    // Source C: Taxi Service Referral & Bonus Withdrawals (taxiAdminStore)
    for (const tw of taxiReferral.withdrawals) {
      if (seenIds.has(tw.id)) continue;
      if (!matchesAdminDateFilter(tw, dateRange)) continue;
      const amt = roundMoney(Number(tw.amountAed || 0));
      const isRejected = tw.status === 'Rejected';
      const isPaid = tw.status === 'Paid';
      const status: NormalizedWithdrawStatus = isRejected
        ? 'Rejected'
        : isPaid
          ? 'Paid'
          : 'Pending';
      const paidAmount = isPaid ? amt : 0;
      const remainingAmount = status === 'Pending' ? amt : 0;

      const matchedTaxiPartner =
        (tw.userKey ? partnerById.get(tw.userKey) : undefined) ||
        (tw.userName ? partnerByName.get(tw.userName.trim().toLowerCase()) : undefined);
      const taxiEmail = (
        tw.userEmail ||
        matchedTaxiPartner?.email ||
        matchedTaxiPartner?.registrationProfile?.email ||
        ''
      ).trim();
      const taxiIdNum = (
        tw.userIdNumber ||
        matchedTaxiPartner?.registrationProfile?.idNumber ||
        matchedTaxiPartner?.vehicleDetails?.idNumber ||
        ''
      ).trim();

      seenIds.add(tw.id);
      rows.push({
        uid: `taxiref:${tw.id}`,
        source: 'taxi_referral',
        rawId: tw.id,
        serviceId: 'taxi',
        serviceLabel: 'Taxi Service (Customer)',
        partnerId: tw.userKey,
        partnerName: tw.userName,
        partnerMobile: tw.userPhone || matchedTaxiPartner?.mobile,
        partnerEmail: taxiEmail || undefined,
        partnerIdNumber: taxiIdNum || undefined,
        partnerContact: `${tw.userPhone} · Ref ${tw.referralCode}`,
        countryCode: 'AE',
        destinationType: tw.method,
        providerName: tw.method,
        accountDetail: tw.accountDetail,
        originalAmount: amt,
        totalAmount: amt,
        paidAmount,
        remainingAmount,
        status,
        rawStatusLabel: tw.status === 'Approved' || tw.status === 'Paid' ? 'Accepted' : tw.status,
        createdAtLabel: tw.createdAt
          ? new Date(tw.createdAt).toLocaleString([], {
              month: 'short',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })
          : 'Recent',
        sortTimeMs: parseTimeMs(tw.createdAt),
        note: tw.adminNote,
        history: [],
      });
    }

    // Source D: SuperApp, Mart, SPA, Eats, Home Service Customer Withdraws
    for (const cw of superAppCustWithdraws) {
      if (seenIds.has(cw.id)) continue;
      const cCode = (cw.countryCode || 'AE').toUpperCase();
      if (!matchesAdminCountryFilter({ countryCode: cCode }, countryFilter)) continue;
      if (!matchesAdminDateFilter(cw, dateRange)) continue;

      const amt = roundMoney(Number(cw.amount || 0));
      const isRejected = cw.status === 'Rejected';
      const isAccepted = cw.status === 'Accepted';
      const status: NormalizedWithdrawStatus = isRejected
        ? 'Rejected'
        : isAccepted
          ? 'Paid'
          : 'Pending';
      const sid: SevenServiceId =
        cw.serviceId === 'homeservices'
          ? 'homeservices'
          : cw.serviceId === 'mart'
            ? 'mart'
            : cw.serviceId === 'spa'
              ? 'spa'
              : cw.serviceId === 'eats'
                ? 'eats'
                : cw.serviceId === 'marketplace'
                  ? 'marketplace'
                  : 'eats';

      const matchedCustDrive = cw.customerId ? driveUserById.get(cw.customerId) : undefined;
      const matchedCustPartner =
        (cw.customerId ? partnerById.get(cw.customerId) : undefined) ||
        (cw.customerName ? partnerByName.get(cw.customerName.trim().toLowerCase()) : undefined);
      const custMobile = (
        cw.customerMobile ||
        matchedCustDrive?.phone ||
        matchedCustPartner?.mobile ||
        ''
      ).trim();
      const custEmail = (
        matchedCustDrive?.email ||
        matchedCustPartner?.email ||
        matchedCustPartner?.registrationProfile?.email ||
        ''
      ).trim();
      const custIdNum = (
        matchedCustDrive?.idNumber ||
        matchedCustPartner?.registrationProfile?.idNumber ||
        matchedCustPartner?.vehicleDetails?.idNumber ||
        ''
      ).trim();

      seenIds.add(cw.id);
      rows.push({
        uid: `custwd:${cw.id}`,
        source: 'superapp_customer',
        rawId: cw.id,
        serviceId: sid,
        serviceLabel:
          cw.serviceId === 'homeservices'
            ? 'Home Service (Customer)'
            : cw.serviceId === 'mart'
              ? 'Mart (Customer)'
              : 'Customer Wallet',
        partnerId: cw.customerId || 'Customer',
        partnerName: cw.customerName || 'Smart Choice Customer',
        partnerMobile: custMobile || undefined,
        partnerEmail: custEmail || undefined,
        partnerIdNumber: custIdNum || undefined,
        partnerContact: custMobile || cw.customerMobile,
        countryCode: cCode,
        destinationType: cw.method,
        providerName: cw.provider,
        accountDetail: cw.accountRef,
        originalAmount: amt,
        totalAmount: amt,
        paidAmount: isAccepted ? amt : 0,
        remainingAmount: status === 'Pending' ? amt : 0,
        status,
        rawStatusLabel: cw.status,
        createdAtLabel: cw.date || 'Recent',
        sortTimeMs: parseTimeMs(cw.createdAtIso),
        note: cw.adminNote,
        history: [],
      });
    }

    return rows.sort((a, b) => {
      const aPend = a.status === 'Pending' || a.status === 'Partially Paid' ? 1 : 0;
      const bPend = b.status === 'Pending' || b.status === 'Partially Paid' ? 1 : 0;
      if (aPend !== bPend) return bPend - aPend;
      return b.sortTimeMs - a.sortTimeMs;
    });
  }, [finance.withdrawals, driveWithdrawTxs, driveUserById, taxiReferral.withdrawals, superAppCustWithdraws, countryFilter, dateRange]);

  // 2. Compute exact IN / OUT / PENDING metrics across ALL 8 Services
  const serviceSummaries = useMemo<ServiceSummaryRow[]>(() => {
    const map = new Map<SevenServiceId, ServiceSummaryRow>();
    for (const meta of SEVEN_SERVICES_META) {
      map.set(meta.id, {
        serviceId: meta.id,
        label: meta.label,
        icon: meta.icon,
        accentText: meta.accentText,
        orderCount: 0,
        inGross: 0,
        inCommission: 0,
        inOnline: 0,
        inCash: 0,
        outWithdrawalsPaid: 0,
        outDirectOrdersPaid: 0,
        outTotal: 0,
        pendingWithdrawAmount: 0,
        pendingWithdrawCount: 0,
        pendingEscrowPayable: 0,
        paidWithdrawCount: 0,
      });
    }

    const seenOrderIds = new Set<string>();

    // Finance Orders (SPA, Eats, Mart, Marketplace, Home Services, Smart Drive, Taxi)
    for (const ord of finance.orders) {
      if (!matchesAdminCountryFilter(ord, countryFilter)) continue;
      if (!matchesAdminDateFilter(ord, dateRange)) continue;
      if (ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded') continue;
      const sid = resolveOrderSevenServiceId(ord);
      const row = map.get(sid);
      if (!row) continue;

      seenOrderIds.add(ord.id);
      const amt = roundMoney(ord.amount);
      const comm = roundMoney(ord.eatsCommissionAmount);
      const isCash = isCashPaymentMethod(ord.paymentMethod);
      const prog = getOrderPayoutProgress(ord);

      row.orderCount += 1;
      row.inGross = roundMoney(row.inGross + amt);
      row.inCommission = roundMoney(row.inCommission + comm);
      if (isCash) {
        row.inCash = roundMoney(row.inCash + amt);
      } else {
        row.inOnline = roundMoney(row.inOnline + amt);
      }

      if (ord.payoutStatus !== 'Cash Udhaar Recorded') {
        row.outDirectOrdersPaid = roundMoney(row.outDirectOrdersPaid + prog.paidAmount);
        if (ord.payoutStatus !== 'Paid to Bank') {
          row.pendingEscrowPayable = roundMoney(row.pendingEscrowPayable + prog.remainingAmount);
        }
      }
    }

    // Smart Drive SQLite Orders not duplicated in finance.orders
    for (const ord of driveOrders) {
      if (seenOrderIds.has(ord.id)) continue;
      if (!matchesAdminCountryFilter({ countryCode: ord.countryCode || 'AE' }, countryFilter)) continue;
      if (!matchesAdminDateFilter(ord, dateRange)) continue;
      if ((ord.status || '').toLowerCase() === 'cancelled') continue;
      const row = map.get('drive');
      if (!row) continue;

      seenOrderIds.add(ord.id);
      const fare = roundMoney(Number(ord.fareAed || 0));
      const comm = roundMoney(Number(ord.commissionAed ?? fare * 0.18));
      const drvShare = roundMoney(Number(ord.driverShareAed ?? Math.max(0, fare - comm)));
      const isCash = isCashPaymentMethod(ord.paymentMethod || 'Card');

      row.orderCount += 1;
      row.inGross = roundMoney(row.inGross + fare);
      row.inCommission = roundMoney(row.inCommission + comm);
      if (isCash) {
        row.inCash = roundMoney(row.inCash + fare);
      } else {
        row.inOnline = roundMoney(row.inOnline + fare);
      }

      const settled = Boolean(ord.driverPaidOut) || (ord.settlementStatus || '').toLowerCase() === 'settled';
      if (!isCash && drvShare > 0) {
        if (settled) {
          row.outDirectOrdersPaid = roundMoney(row.outDirectOrdersPaid + drvShare);
        } else {
          row.pendingEscrowPayable = roundMoney(row.pendingEscrowPayable + drvShare);
        }
      }
    }

    // Taxi Service Rides from taxiAdminStore not duplicated in finance.orders
    for (const ride of taxiRides) {
      if (seenOrderIds.has(ride.id)) continue;
      if (!matchesAdminCountryFilter(ride, countryFilter)) continue;
      if (!matchesAdminDateFilter(ride, dateRange)) continue;
      if (ride.status === 'cancelled') continue;
      const row = map.get('taxi');
      if (!row) continue;

      seenOrderIds.add(ride.id);
      const fare = roundMoney(Number(ride.totalAed || 0));
      const comm = roundMoney(fare * 0.15);
      const captainShare = roundMoney(Math.max(0, fare - comm));
      const isCash = isCashPaymentMethod(ride.paymentMethod);

      row.orderCount += 1;
      row.inGross = roundMoney(row.inGross + fare);
      row.inCommission = roundMoney(row.inCommission + comm);
      if (isCash) {
        row.inCash = roundMoney(row.inCash + fare);
      } else {
        row.inOnline = roundMoney(row.inOnline + fare);
      }

      if (!isCash && captainShare > 0) {
        if (ride.status === 'completed') {
          row.outDirectOrdersPaid = roundMoney(row.outDirectOrdersPaid + captainShare);
        } else {
          row.pendingEscrowPayable = roundMoney(row.pendingEscrowPayable + captainShare);
        }
      }
    }

    // Home Service jobs in panel.homeJobs not duplicated in finance.orders
    for (const job of panel.homeJobs) {
      if (seenOrderIds.has(job.id)) continue;
      if (!matchesAdminCountryFilter(job, countryFilter)) continue;
      if (!matchesAdminDateFilter(job, dateRange)) continue;
      if (job.status === 'Cancelled') continue;
      const row = map.get('homeservices');
      if (!row) continue;

      seenOrderIds.add(job.id);
      const fare = roundMoney(Number(job.totalAmount || 0));
      const comm = roundMoney(fare * 0.2);
      const workerShare = roundMoney(Math.max(0, fare - comm));
      const paid = job.status === 'Completed' ? workerShare : 0;
      const rem = roundMoney(Math.max(0, workerShare - paid));

      row.orderCount += 1;
      row.inGross = roundMoney(row.inGross + fare);
      row.inCommission = roundMoney(row.inCommission + comm);
      row.inOnline = roundMoney(row.inOnline + fare);
      row.outDirectOrdersPaid = roundMoney(row.outDirectOrdersPaid + paid);
      row.pendingEscrowPayable = roundMoney(row.pendingEscrowPayable + rem);
    }

    // Aggregate all unified Withdrawals into OUT Paid and PENDING Requested
    for (const wd of allUnifiedWithdrawals) {
      const row = map.get(wd.serviceId);
      if (!row) continue;
      if (wd.status === 'Rejected') continue;

      row.outWithdrawalsPaid = roundMoney(row.outWithdrawalsPaid + wd.paidAmount);
      if (wd.status === 'Pending' || wd.status === 'Partially Paid') {
        row.pendingWithdrawAmount = roundMoney(row.pendingWithdrawAmount + wd.remainingAmount);
        row.pendingWithdrawCount += 1;
      } else if (wd.status === 'Paid') {
        row.paidWithdrawCount += 1;
      }
    }

    const result: ServiceSummaryRow[] = [];
    for (const meta of SEVEN_SERVICES_META) {
      const row = map.get(meta.id)!;
      row.outTotal = roundMoney(row.outWithdrawalsPaid + row.outDirectOrdersPaid);
      result.push(row);
    }
    return result;
  }, [finance.orders, driveOrders, taxiRides, panel.homeJobs, allUnifiedWithdrawals, countryFilter, dateRange]);

  const grandTotals = useMemo(() => {
    return serviceSummaries.reduce(
      (acc, s) => ({
        orderCount: acc.orderCount + s.orderCount,
        inGross: roundMoney(acc.inGross + s.inGross),
        inCommission: roundMoney(acc.inCommission + s.inCommission),
        outWithdrawalsPaid: roundMoney(acc.outWithdrawalsPaid + s.outWithdrawalsPaid),
        outDirectOrdersPaid: roundMoney(acc.outDirectOrdersPaid + s.outDirectOrdersPaid),
        outTotal: roundMoney(acc.outTotal + s.outTotal),
        pendingWithdrawAmount: roundMoney(acc.pendingWithdrawAmount + s.pendingWithdrawAmount),
        pendingWithdrawCount: acc.pendingWithdrawCount + s.pendingWithdrawCount,
        pendingEscrowPayable: roundMoney(acc.pendingEscrowPayable + s.pendingEscrowPayable),
      }),
      {
        orderCount: 0,
        inGross: 0,
        inCommission: 0,
        outWithdrawalsPaid: 0,
        outDirectOrdersPaid: 0,
        outTotal: 0,
        pendingWithdrawAmount: 0,
        pendingWithdrawCount: 0,
        pendingEscrowPayable: 0,
      }
    );
  }, [serviceSummaries]);

  const filteredWithdrawals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allUnifiedWithdrawals.filter((w) => {
      if (selectedServiceFilter !== 'all' && w.serviceId !== selectedServiceFilter) return false;
      if (statusFilter === 'pending' && w.status !== 'Pending' && w.status !== 'Partially Paid') {
        return false;
      }
      if (statusFilter === 'paid' && w.status !== 'Paid') return false;
      if (statusFilter === 'rejected' && w.status !== 'Rejected') return false;
      if (!q) return true;
      return (
        w.rawId.toLowerCase().includes(q) ||
        w.partnerId.toLowerCase().includes(q) ||
        (w.partnerIdAccountNumber || '').toLowerCase().includes(q) ||
        w.partnerName.toLowerCase().includes(q) ||
        (w.partnerMobile || '').toLowerCase().includes(q) ||
        (w.partnerEmail || '').toLowerCase().includes(q) ||
        (w.partnerIdNumber || '').toLowerCase().includes(q) ||
        w.serviceLabel.toLowerCase().includes(q) ||
        w.providerName.toLowerCase().includes(q) ||
        w.accountDetail.toLowerCase().includes(q) ||
        w.countryCode.toLowerCase().includes(q)
      );
    });
  }, [allUnifiedWithdrawals, selectedServiceFilter, statusFilter, searchQuery]);

  const countByService = useMemo(() => {
    const counts: Record<string, { total: number; pending: number }> = {};
    for (const meta of SEVEN_SERVICES_META) {
      counts[meta.id] = { total: 0, pending: 0 };
    }
    for (const w of allUnifiedWithdrawals) {
      const bucket = counts[w.serviceId];
      if (!bucket) continue;
      bucket.total += 1;
      if (w.status === 'Pending' || w.status === 'Partially Paid') {
        bucket.pending += 1;
      }
    }
    return counts;
  }, [allUnifiedWithdrawals]);

  const activePartialTarget = useMemo<PartialPayModalTarget | null>(() => {
    if (!partialModalWithdrawalId) return null;
    const wd = finance.withdrawals.find((w) => w.id === partialModalWithdrawalId);
    if (!wd) return null;
    const prog = getWithdrawalProgress(wd);
    const serviceLabel = getServiceLabel(resolveWithdrawalSevenServiceId(wd));
    const wdMeta = resolveCountryMeta({ countryCode: wd.countryCode });
    return {
      title: `Withdrawal Payment · #${wd.id}`,
      subtitle: `${serviceLabel} · ${wd.partnerName} · ${wdMeta.code} (${wdMeta.currency}) · ${wd.providerName} (${wd.accountDetail})`,
      amountLabel: 'Requested Amount',
      originalAmount: prog.originalAmount,
      totalAmount: prog.totalAmount,
      paidAmount: prog.paidAmount,
      remainingAmount: prog.remainingAmount,
      countryCode: wdMeta.code,
      currencyCode: wdMeta.currency,
      history: prog.history,
      onEditTotal: (nextTotal) => {
        const res = adminEditWithdrawalAmount({ withdrawalId: wd.id, newAmount: nextTotal });
        if (res.ok) {
          notify(
            `Updated #${wd.id} withdrawal amount to ${formatAmountForCountry(nextTotal, wdMeta.currency)}.`
          );
        } else if (res.error) {
          notify(res.error);
        }
      },
      onSubmitPay: (payAmount, allowExceedTotal, note) => {
        const res = payWithdrawalPartialOrFull({
          withdrawalId: wd.id,
          payAmount,
          allowExceedTotal,
          note,
        });
        if (res.ok) {
          notify(
            res.isFullyPaid
              ? `Withdrawal #${wd.id} fully paid (${formatAmountForCountry(payAmount, wdMeta.currency)}).`
              : `Partial payout ${formatAmountForCountry(payAmount, wdMeta.currency)} paid for #${wd.id}. Remaining: ${formatAmountForCountry(
                  res.remainingAmount || 0,
                  wdMeta.currency
                )}.`
          );
        }
        return res;
      },
    };
  }, [partialModalWithdrawalId, finance.withdrawals, notify]);

  const handleMarkFinanceWithdrawalPaid = (wd: UnifiedWithdrawalRow) => {
    const wdMeta = resolveCountryMeta({ countryCode: wd.countryCode, phone: wd.partnerContact });
    markWithdrawalPaid(wd.rawId);
    notify(
      `${wd.serviceLabel} withdrawal #${wd.rawId} (${formatAmountForCountry(wd.remainingAmount || wd.totalAmount, wdMeta.currency)}) marked Paid.`
    );
  };

  const handleUpdateDriveWalletWithdraw = async (
    wd: UnifiedWithdrawalRow,
    nextStatus: 'Accepted' | 'Paid' | 'Transferred' | 'Rejected'
  ) => {
    setBusyId(wd.uid);
    try {
      const res = await fetch(`/api/admin/withdraws/${encodeURIComponent(wd.rawId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        notify(`Smart Drive withdrawal #${wd.rawId} marked ${nextStatus}.`);
        await loadServerData();
      } else {
        notify('Could not update Smart Drive withdrawal status.');
      }
    } catch {
      notify('Network error updating withdrawal status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateTaxiReferralWithdraw = (
    wd: UnifiedWithdrawalRow,
    nextStatus: TaxiReferralWithdrawStatus
  ) => {
    const res = adminUpdateTaxiReferralWithdrawal({
      requestId: wd.rawId,
      nextStatus,
    });
    notify(res.message);
  };

  const handleUpdateSuperAppCustomerWithdraw = (
    wd: UnifiedWithdrawalRow,
    nextStatus: 'Accepted' | 'Rejected'
  ) => {
    const res = adminUpdateSuperAppCustomerWithdraw({
      id: wd.rawId,
      nextStatus,
    });
    setSuperAppCustWithdraws(getSuperAppCustomerWithdraws());
    notify(res.message);
  };

  return (
    <div className="space-y-5">
      {/* Section Header + Grand IN / OUT / PENDING KPI Strip */}
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-950 tracking-tight">
              All 8 Services Live Withdrawals, Inflow (IN) &amp; Payout (OUT / Pending)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Har service ki withdrawal request aur live IN / OUT / Pending hisaab details ke saath front screen par.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadServerData()}
              disabled={refreshing}
              className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-900 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              <span>{refreshing ? 'Syncing...' : 'Refresh Live'}</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Total IN (All 8 Services)
            </div>
            <div className="text-2xl font-extrabold text-slate-950 tabular-nums mt-1">
              {formatSummaryPrice(grandTotals.inGross)}
            </div>
            <div className="text-xs font-medium text-slate-600 tabular-nums mt-1">
              Commission Earned: <strong className="text-emerald-700">{formatSummaryPrice(grandTotals.inCommission)}</strong> ·{' '}
              {grandTotals.orderCount} Orders
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
              Total OUT (Paid to Partners)
            </div>
            <div className="text-2xl font-extrabold text-slate-950 tabular-nums mt-1">
              {formatSummaryPrice(grandTotals.outTotal)}
            </div>
            <div className="text-xs font-medium text-slate-600 tabular-nums mt-1">
              Withdrawals Paid: <strong className="text-blue-700">{formatSummaryPrice(grandTotals.outWithdrawalsPaid)}</strong> · Direct:{' '}
              {formatSummaryPrice(grandTotals.outDirectOrdersPaid)}
            </div>
          </div>

          <div className="p-4 bg-amber-50/40">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Pending Withdrawals (Active Requests)
            </div>
            <div className="text-2xl font-extrabold text-amber-800 tabular-nums mt-1">
              {formatSummaryPrice(grandTotals.pendingWithdrawAmount)}
            </div>
            <div className="text-xs font-semibold text-amber-900 tabular-nums mt-1">
              {grandTotals.pendingWithdrawCount} pending withdrawal{grandTotals.pendingWithdrawCount === 1 ? '' : 's'} waiting
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              Pending Wallet &amp; Escrow Payable
            </div>
            <div className="text-2xl font-extrabold text-slate-950 tabular-nums mt-1">
              {formatSummaryPrice(grandTotals.pendingEscrowPayable)}
            </div>
            <div className="text-xs font-medium text-slate-600 mt-1">
              Partner earnings held or ready for withdrawal
            </div>
          </div>
        </div>

        {/* All 8 Services Breakdown Table */}
        <div className="border-t border-slate-200 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-2.5 px-4">Service (8 Apps)</th>
                <th className="py-2.5 px-3 text-right">Orders / Rides</th>
                <th className="py-2.5 px-3 text-right text-emerald-800">IN (Gross / Comm.)</th>
                <th className="py-2.5 px-3 text-right text-blue-800">OUT (Paid Out)</th>
                <th className="py-2.5 px-3 text-right text-amber-800">Pending Withdrawals</th>
                <th className="py-2.5 px-3 text-right text-slate-700">Wallet / Escrow Due</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {serviceSummaries.map((row) => {
                const isSelected = selectedServiceFilter === row.serviceId;
                return (
                  <tr
                    key={row.serviceId}
                    onClick={() =>
                      setSelectedServiceFilter((prev) =>
                        prev === row.serviceId ? 'all' : row.serviceId
                      )
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span className={`material-symbols-outlined text-[19px] ${row.accentText}`}>
                          {row.icon}
                        </span>
                        <div>
                          <div className="font-extrabold text-slate-950">{row.label}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            Online: {formatSummaryPrice(row.inOnline)} · Cash: {formatSummaryPrice(row.inCash)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900 tabular-nums">
                      {row.orderCount}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <div className="font-extrabold text-emerald-700">{formatSummaryPrice(row.inGross)}</div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        Comm: {formatSummaryPrice(row.inCommission)}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <div className="font-extrabold text-blue-700">{formatSummaryPrice(row.outTotal)}</div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        WD Paid: {formatSummaryPrice(row.outWithdrawalsPaid)}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <div
                        className={`font-extrabold ${
                          row.pendingWithdrawAmount > 0 ? 'text-amber-700' : 'text-slate-500'
                        }`}
                      >
                        {formatSummaryPrice(row.pendingWithdrawAmount)}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        {row.pendingWithdrawCount} pending req
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-800 tabular-nums">
                      {formatSummaryPrice(row.pendingEscrowPayable)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedServiceFilter((prev) =>
                              prev === row.serviceId ? 'all' : row.serviceId
                            )
                          }
                          className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {isSelected ? 'Showing' : 'Filter WD'}
                        </button>
                        {onNavigateToService && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateToService(
                                row.serviceId === 'delivery' ? 'delivery-boys' : row.serviceId
                              )
                            }
                            className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live Service Withdrawal Requests Queue (With Complete Details) */}
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-950">
                Withdrawal Requests Queue ({filteredWithdrawals.length} Showing · {grandTotals.pendingWithdrawCount} Pending)
              </h3>
              <p className="text-xs text-slate-600">
                Partner name, ID, Bank/Mobile App account details, requested/paid/remaining amounts, and direct payout controls.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 border border-slate-300 p-0.5 text-xs font-bold">
                {(
                  [
                    { id: 'all', label: 'All Status' },
                    { id: 'pending', label: 'Pending' },
                    { id: 'paid', label: 'Paid' },
                    { id: 'rejected', label: 'Rejected' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`min-h-[34px] px-2.5 rounded-md cursor-pointer ${
                      statusFilter === st.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, partner, bank, account..."
                className="min-h-[38px] w-56 sm:w-64 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {/* Service Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedServiceFilter('all')}
              className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold whitespace-nowrap cursor-pointer ${
                selectedServiceFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              All 8 Services ({allUnifiedWithdrawals.length})
            </button>
            {SEVEN_SERVICES_META.map((svc) => {
              const cnt = countByService[svc.id] || { total: 0, pending: 0 };
              const active = selectedServiceFilter === svc.id;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => setSelectedServiceFilter(svc.id)}
                  className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span className={`material-symbols-outlined text-[15px] ${active ? 'text-white' : svc.accentText}`}>
                    {svc.icon}
                  </span>
                  <span>{svc.label}</span>
                  <span className="tabular-nums opacity-85">
                    ({cnt.pending > 0 ? `${cnt.pending} pend / ${cnt.total}` : cnt.total})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Withdrawal Rows */}
        {filteredWithdrawals.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-600">
            No withdrawal requests match the selected service or filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredWithdrawals
              .slice(
                (Math.min(withdrawalPage, Math.max(1, Math.ceil(filteredWithdrawals.length / 20))) - 1) * 20,
                Math.min(withdrawalPage, Math.max(1, Math.ceil(filteredWithdrawals.length / 20))) * 20
              )
              .map((wd) => {
              const wdMeta = resolveCountryMeta({
                countryCode: wd.countryCode,
                phone: wd.partnerContact,
              });
              const formattedContact = wd.partnerContact
                ? formatPhoneWithCountryCode(wd.partnerContact, wdMeta.code)
                : '';
              const isExpanded = expandedUid === wd.uid;
              const isPending = wd.status === 'Pending' || wd.status === 'Partially Paid';
              const isBusy = busyId === wd.uid;
              const statusColorClass =
                wd.status === 'Paid'
                  ? 'text-emerald-700'
                  : wd.status === 'Rejected'
                    ? 'text-rose-700'
                    : wd.status === 'Partially Paid'
                      ? 'text-amber-700'
                      : 'text-amber-700';

              return (
                <div key={wd.uid} className="p-4 space-y-3 hover:bg-slate-50/70 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    {/* Left: Service, Partner & Account Details */}
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-extrabold text-slate-950">#{wd.rawId}</span>
                        <span className="font-bold text-blue-700">{wd.serviceLabel}</span>
                        <span className="text-slate-400">·</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">
                          <CountryFlagBadge code={wdMeta.code} flag={wdMeta.flag} name={wdMeta.name} size={14} />
                          <span>
                            {wdMeta.code} ({wdMeta.dialCode}) · {wdMeta.currency}
                          </span>
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">{wd.createdAtLabel}</span>
                        <span className="text-slate-400">·</span>
                        <span className={`font-extrabold ${statusColorClass}`}>
                          {wd.rawStatusLabel || wd.status}
                        </span>
                      </div>

                      <div className="text-sm font-extrabold text-slate-950 flex flex-wrap items-center gap-2">
                        <span>{wd.partnerName}</span>
                        {wd.partnerIdAccountNumber && (
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-mono text-[10px] font-black">
                            ID Account: {wd.partnerIdAccountNumber}
                          </span>
                        )}
                        <span className="text-xs font-mono font-medium text-slate-500">
                          Partner ID: {wd.partnerId}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                        <span className="inline-flex items-center gap-1 text-slate-800 font-semibold">
                          <span className="text-slate-500">Name:</span>
                          <strong className="text-slate-950">{wd.partnerName}</strong>
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="inline-flex items-center gap-1 text-slate-800 font-semibold">
                          <span className="text-slate-500">Mobile:</span>
                          <strong className="font-mono text-slate-950">
                            {(formattedContact && formattedContact !== '—' ? formattedContact : wd.partnerMobile) || '—'}
                          </strong>
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="inline-flex items-center gap-1 text-slate-800 font-semibold">
                          <span className="text-slate-500">Gmail:</span>
                          <strong className="text-slate-950">{wd.partnerEmail || '—'}</strong>
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="inline-flex items-center gap-1 text-slate-800 font-semibold">
                          <span className="text-slate-500">ID Card No:</span>
                          <strong className="font-mono text-slate-950">{wd.partnerIdNumber || '—'}</strong>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
                        <span>
                          Method: <strong className="text-slate-950">{wd.destinationType}</strong>
                        </span>
                        <span>
                          Provider: <strong className="text-slate-950">{wd.providerName}</strong>
                        </span>
                        <span>
                          Account / IBAN / Mobile:{' '}
                          <strong className="font-mono text-slate-950">{wd.accountDetail}</strong>
                        </span>
                      </div>
                      {wd.note && (
                        <div className="text-[11px] text-slate-600">{wd.note}</div>
                      )}
                    </div>

                    {/* Right: Requested / Paid / Remaining + Action Buttons */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                      <div className="grid grid-cols-3 gap-3 text-right bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs tabular-nums">
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-500">Requested</div>
                          <div className="font-extrabold text-slate-950">
                            {formatAmountForCountry(wd.totalAmount, wdMeta.currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-emerald-700">Paid Out</div>
                          <div className="font-extrabold text-emerald-700">
                            {formatAmountForCountry(wd.paidAmount, wdMeta.currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase text-amber-800">Remaining</div>
                          <div
                            className={`font-extrabold ${
                              wd.remainingAmount > 0 ? 'text-amber-800' : 'text-slate-500'
                            }`}
                          >
                            {formatAmountForCountry(wd.remainingAmount, wdMeta.currency)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {wd.source === 'finance' && isPending && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleMarkFinanceWithdrawalPaid(wd)}
                              className="min-h-[40px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => setPartialModalWithdrawalId(wd.rawId)}
                              className="min-h-[40px] px-3 rounded-lg border border-blue-600 bg-white hover:bg-blue-50 text-blue-700 text-xs font-extrabold cursor-pointer"
                            >
                              {wd.status === 'Partially Paid' ? 'Pay Remaining' : 'Partial Pay / Edit'}
                            </button>
                          </>
                        )}

                        {wd.source === 'smartdrive_wallet' && isPending && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleUpdateDriveWalletWithdraw(
                                  wd,
                                  wd.serviceLabel.includes('Customer') ? 'Accepted' : 'Paid'
                                )
                              }
                              className="min-h-[40px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                            >
                              {wd.serviceLabel.includes('Customer') ? 'Accept' : 'Mark Paid'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUpdateDriveWalletWithdraw(wd, 'Rejected')}
                              className="min-h-[40px] px-3 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-60"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {wd.source === 'taxi_referral' && isPending && (
                          <>
                            {wd.rawStatusLabel !== 'Approved' && wd.rawStatusLabel !== 'Accepted' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateTaxiReferralWithdraw(wd, 'Approved')}
                                className="min-h-[40px] px-3 rounded-lg border border-blue-600 bg-white hover:bg-blue-50 text-blue-700 text-xs font-bold cursor-pointer"
                              >
                                Accept
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleUpdateTaxiReferralWithdraw(wd, 'Paid')}
                              className="min-h-[40px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateTaxiReferralWithdraw(wd, 'Rejected')}
                              className="min-h-[40px] px-3 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {wd.source === 'superapp_customer' && isPending && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleUpdateSuperAppCustomerWithdraw(wd, 'Accepted')}
                              className="min-h-[40px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateSuperAppCustomerWithdraw(wd, 'Rejected')}
                              className="min-h-[40px] px-3 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {(wd.history.length > 0 || wd.paidAmount > 0) && (
                          <button
                            type="button"
                            onClick={() => setExpandedUid((prev) => (prev === wd.uid ? null : wd.uid))}
                            className="min-h-[40px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                          >
                            {isExpanded ? 'Hide Log' : `Details (${wd.history.length || 1})`}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {isExpanded && wd.financeRef && (
                    <PayoutProgressAndHistoryBlock
                      compact
                      originalAmount={wd.originalAmount}
                      currentTotal={wd.totalAmount}
                      paidAmount={wd.paidAmount}
                      remainingAmount={wd.remainingAmount}
                      isFullyPaid={wd.status === 'Paid'}
                      isPartiallyPaid={wd.status === 'Partially Paid'}
                      history={wd.history}
                      countryCode={wdMeta.code}
                      currencyCode={wdMeta.currency}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="px-4 pb-3">
          <AdminPaginationBar
            page={Math.min(withdrawalPage, Math.max(1, Math.ceil(filteredWithdrawals.length / 20)))}
            totalItems={filteredWithdrawals.length}
            pageSize={20}
            itemLabel="withdrawals"
            onPageChange={setWithdrawalPage}
          />
        </div>
      </section>

      <PayoutPartialPayModal
        target={activePartialTarget}
        onClose={() => setPartialModalWithdrawalId(null)}
      />
    </div>
  );
}
