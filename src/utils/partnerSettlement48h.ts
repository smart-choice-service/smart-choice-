import { useEffect, useState } from 'react';
import type { OrderRecord } from '../types';
import type { AdminProviderRecord, SuperAdminPanelState } from './adminPanelStore';
import { getAdminPortalHeaders } from './adminPanelStore';
import type { PartnerAccount } from './authStorage';
import {
  buildAdminPartnerCompanyCommissionSummary,
  buildPartnerCompanyCommissionSummary,
} from './companyCommissionLedger';
import { resolveCountryMeta } from './countryMatching';
import type { DeliveryBoyStoreState } from './deliveryBoyStore';
import type { PaymentProofRecord } from './paymentProofStore';
import type { ServiceFinanceOrderRecord, ServiceFinanceState } from './serviceFinanceStore';
import type { TaxiRideRecord } from './taxiAdminStore';

export const SETTLEMENT_48H_STORAGE_KEY = 'sc_partner_settlement_48h_v1';
export const SETTLEMENT_48H_POPUP_SNOOZE_KEY = 'sc_partner_48h_popup_snooze_v1';
export const SETTLEMENT_48H_UPDATED_EVENT = 'sc-partner-settlement-48h-updated';

export interface Settlement48hPolicy {
  windowHours: number;
  autoWarnOnPartnerScreen: boolean;
  autoRestrictAfterHours: number | null;
  warningHeadline: string;
  warningMessage: string;
  updatedAtIso: string;
}

export interface PartnerSettlementControlEntry {
  partnerId: string;
  warningActive: boolean;
  warningMessage?: string;
  warningSentAtIso?: string;
  warningSentBy?: string;
  clearedAtIso?: string;
  lastAction?: 'warn' | 'clear_warning' | 'mark_paid' | 'suspend' | 'block' | 'unblock' | 'delete';
  lastActionAtIso?: string;
}

export interface Partner48hControlStoreState {
  policy: Settlement48hPolicy;
  controlsByPartnerId: Record<string, PartnerSettlementControlEntry>;
  updatedAtIso: string;
}

export type Partner48hWarningSeverity =
  | 'restricted'
  | 'critical_overdue'
  | 'warning_manual'
  | 'upcoming_48h'
  | 'clear';

export interface Partner48hDueSummary {
  partnerId: string;
  serviceKey: string;
  serviceLabel: string;
  partnerName: string;
  shopName: string;
  mobile: string;
  whatsappNumber: string;
  countryCode: string;
  currencyCode: string;
  city: string;
  approvalStatus: string;
  totalPendingDue: number;
  overdueAmount: number;
  unpaidOrderIds: string[];
  unpaidOrderCount: number;
  oldestUnpaidAtMs: number;
  hoursElapsed: number;
  hoursRemaining: number;
  hoursOverdue: number;
  isOverdue48h: boolean;
  isWithin48hPending: boolean;
  hasManualWarning: boolean;
  isRestricted: boolean;
  restrictReason?: string;
  warningSeverity: Partner48hWarningSeverity;
  shouldShowWarningBanner: boolean;
  windowHours?: number;
  globalWarningEnabled?: boolean;
  isGlobalAnnouncement?: boolean;
  activeWarningHeadline: string;
  activeWarningMessage: string;
  warningSentAtIso?: string;
  pendingProofCount: number;
}

export const DEFAULT_SETTLEMENT_48H_POLICY: Settlement48hPolicy = {
  windowHours: 48,
  autoWarnOnPartnerScreen: true,
  autoRestrictAfterHours: null,
  warningHeadline: '⚠️ URGENT COMPANY PAYMENT WARNING (48-HOUR RULE)',
  warningMessage:
    '48 hours have passed since your unpaid company earnings. Please deposit your pending company payment immediately into the Company Account and upload your payment proof, otherwise your partner account will be Disabled, Blocked, or Deleted. (48 ghanty pooray ho chukay hain — furan company account mein payment jama karwayein warna account Disable, Block ya Delete kar diya jayega.)',
  updatedAtIso: new Date(0).toISOString(),
};

const DEFAULT_STORE_STATE: Partner48hControlStoreState = {
  policy: DEFAULT_SETTLEMENT_48H_POLICY,
  controlsByPartnerId: {},
  updatedAtIso: new Date(0).toISOString(),
};

let inMemorySettlement48hState: Partner48hControlStoreState | null = null;

function roundMoney(v: number): number {
  return Math.round((Number.isFinite(v) ? v : 0) * 100) / 100;
}

function normalizeStoreState(raw: unknown): Partner48hControlStoreState {
  if (!raw || typeof raw !== 'object') {
    return {
      policy: { ...DEFAULT_SETTLEMENT_48H_POLICY },
      controlsByPartnerId: {},
      updatedAtIso: new Date().toISOString(),
    };
  }
  const rec = raw as Partial<Partner48hControlStoreState>;
  const rawPol = (rec.policy || {}) as Partial<Settlement48hPolicy>;
  const windowHours =
    typeof rawPol.windowHours === 'number' && Number.isFinite(rawPol.windowHours) && rawPol.windowHours >= 1
      ? Math.min(720, Math.round(rawPol.windowHours))
      : 48;
  const autoRestrictAfterHours =
    typeof rawPol.autoRestrictAfterHours === 'number' &&
    Number.isFinite(rawPol.autoRestrictAfterHours) &&
    rawPol.autoRestrictAfterHours >= 1
      ? Math.min(720, Math.round(rawPol.autoRestrictAfterHours))
      : null;

  return {
    policy: {
      windowHours,
      autoWarnOnPartnerScreen:
        typeof rawPol.autoWarnOnPartnerScreen === 'boolean'
          ? rawPol.autoWarnOnPartnerScreen
          : true,
      autoRestrictAfterHours,
      warningHeadline:
        typeof rawPol.warningHeadline === 'string' && rawPol.warningHeadline.trim()
          ? rawPol.warningHeadline.trim()
          : DEFAULT_SETTLEMENT_48H_POLICY.warningHeadline,
      warningMessage:
        typeof rawPol.warningMessage === 'string' && rawPol.warningMessage.trim()
          ? rawPol.warningMessage.trim()
          : DEFAULT_SETTLEMENT_48H_POLICY.warningMessage,
      updatedAtIso:
        typeof rawPol.updatedAtIso === 'string' && rawPol.updatedAtIso
          ? rawPol.updatedAtIso
          : DEFAULT_SETTLEMENT_48H_POLICY.updatedAtIso,
    },
    controlsByPartnerId:
      rec.controlsByPartnerId && typeof rec.controlsByPartnerId === 'object'
        ? { ...rec.controlsByPartnerId }
        : {},
    updatedAtIso:
      typeof rec.updatedAtIso === 'string' && rec.updatedAtIso
        ? rec.updatedAtIso
        : new Date().toISOString(),
  };
}

export function getSettlement48hState(): Partner48hControlStoreState {
  if (typeof window === 'undefined') return DEFAULT_STORE_STATE;
  if (inMemorySettlement48hState) return inMemorySettlement48hState;
  try {
    const raw = window.localStorage.getItem(SETTLEMENT_48H_STORAGE_KEY);
    if (!raw) {
      inMemorySettlement48hState = normalizeStoreState(null);
      return inMemorySettlement48hState;
    }
    inMemorySettlement48hState = normalizeStoreState(JSON.parse(raw));
    return inMemorySettlement48hState;
  } catch {
    inMemorySettlement48hState = normalizeStoreState(null);
    return inMemorySettlement48hState;
  }
}

export function writeSettlement48hState(next: Partner48hControlStoreState): Partner48hControlStoreState {
  const normalized = normalizeStoreState(next);
  inMemorySettlement48hState = normalized;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SETTLEMENT_48H_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore localStorage quota errors
    }
    window.dispatchEvent(new CustomEvent(SETTLEMENT_48H_UPDATED_EVENT));
  }
  return normalized;
}

export function applyServerSettlement48hPayload(payload: {
  policy?: Partial<Settlement48hPolicy>;
  controlsByPartnerId?: Record<string, PartnerSettlementControlEntry>;
  updatedAtIso?: string;
}): Partner48hControlStoreState {
  const current = getSettlement48hState();
  return writeSettlement48hState({
    policy: payload.policy
      ? { ...current.policy, ...payload.policy }
      : current.policy,
    controlsByPartnerId:
      payload.controlsByPartnerId && typeof payload.controlsByPartnerId === 'object'
        ? payload.controlsByPartnerId
        : current.controlsByPartnerId,
    updatedAtIso: payload.updatedAtIso || new Date().toISOString(),
  });
}

export function useSettlement48hState(): Partner48hControlStoreState {
  const [state, setState] = useState<Partner48hControlStoreState>(() => getSettlement48hState());

  useEffect(() => {
    const refresh = () => setState(getSettlement48hState());
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === SETTLEMENT_48H_STORAGE_KEY) {
        inMemorySettlement48hState = null;
        refresh();
      }
    };
    window.addEventListener(SETTLEMENT_48H_UPDATED_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SETTLEMENT_48H_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return state;
}

export function getSnoozedPopupUntilMs(partnerId: string): number {
  if (typeof window === 'undefined' || !partnerId) return 0;
  try {
    const raw = window.localStorage.getItem(SETTLEMENT_48H_POPUP_SNOOZE_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    return Number(map[partnerId] || 0);
  } catch {
    return 0;
  }
}

export function snoozePartner48hPopupLocally(partnerId: string, minutes = 20): void {
  if (typeof window === 'undefined' || !partnerId) return;
  try {
    const raw = window.localStorage.getItem(SETTLEMENT_48H_POPUP_SNOOZE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[partnerId] = Date.now() + Math.max(1, minutes) * 60_000;
    window.localStorage.setItem(SETTLEMENT_48H_POPUP_SNOOZE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(SETTLEMENT_48H_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

export async function hydrateSettlement48hFromServer(): Promise<Partner48hControlStoreState | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch('/api/partner-settlement-control');
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      policy?: Partial<Settlement48hPolicy>;
      controlsByPartnerId?: Record<string, PartnerSettlementControlEntry>;
      updatedAtIso?: string;
    } | null;
    if (!data?.ok) return null;
    return applyServerSettlement48hPayload(data);
  } catch {
    return null;
  }
}

export async function saveSettlement48hPolicyOnServer(
  policyPatch: Partial<Settlement48hPolicy>
): Promise<{ ok: boolean; error?: string }> {
  const current = getSettlement48hState();
  const nextPolicy: Settlement48hPolicy = {
    ...current.policy,
    ...policyPatch,
    updatedAtIso: new Date().toISOString(),
  };
  writeSettlement48hState({
    ...current,
    policy: nextPolicy,
    updatedAtIso: nextPolicy.updatedAtIso,
  });

  if (typeof window === 'undefined') return { ok: true };
  try {
    const res = await fetch('/api/admin/partner-settlement-control/policy', {
      method: 'POST',
      credentials: 'include',
      headers: {
        ...getAdminPortalHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ policy: nextPolicy }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      policy?: Settlement48hPolicy;
      controlsByPartnerId?: Record<string, PartnerSettlementControlEntry>;
      updatedAtIso?: string;
    } | null;
    if (res.ok && data?.ok) {
      applyServerSettlement48hPayload(data);
      return { ok: true };
    }
    return { ok: false, error: data?.error || 'Saved locally (server offline).' };
  } catch {
    return { ok: false, error: 'Saved locally (network error).' };
  }
}

export type AdminSettlement48hAction =
  | 'warn'
  | 'clear_warning'
  | 'mark_paid'
  | 'suspend'
  | 'block'
  | 'unblock'
  | 'delete';

export async function dispatchPartner48hAdminActionOnServer(params: {
  action: AdminSettlement48hAction;
  partnerId: string;
  partnerName?: string;
  serviceId?: string;
  mobile?: string;
  whatsappNumber?: string;
  countryCode?: string;
  message?: string;
  amountDueText?: string;
  adminName?: string;
  sendWhatsApp?: boolean;
}): Promise<{ ok: boolean; whatsappSent?: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  const cur = getSettlement48hState();
  const prevEntry = cur.controlsByPartnerId[params.partnerId] || {
    partnerId: params.partnerId,
    warningActive: false,
  };

  let nextEntry: PartnerSettlementControlEntry | null = {
    ...prevEntry,
    lastAction: params.action,
    lastActionAtIso: nowIso,
  };

  if (params.action === 'warn') {
    nextEntry = {
      ...nextEntry,
      warningActive: true,
      warningMessage: (params.message || cur.policy.warningMessage).trim(),
      warningSentAtIso: nowIso,
      warningSentBy: params.adminName || 'Super Admin',
    };
  } else if (params.action === 'clear_warning') {
    nextEntry = {
      ...nextEntry,
      warningActive: false,
      warningMessage: undefined,
    };
  } else if (params.action === 'mark_paid') {
    nextEntry = {
      ...nextEntry,
      warningActive: false,
      warningMessage: undefined,
      clearedAtIso: nowIso,
    };
  } else if (params.action === 'unblock') {
    nextEntry = {
      ...nextEntry,
      warningActive: false,
      warningMessage: undefined,
    };
  } else if (params.action === 'delete') {
    nextEntry = null;
  }

  const nextMap = { ...cur.controlsByPartnerId };
  if (nextEntry) {
    nextMap[params.partnerId] = nextEntry;
  } else {
    delete nextMap[params.partnerId];
  }
  writeSettlement48hState({
    ...cur,
    controlsByPartnerId: nextMap,
    updatedAtIso: nowIso,
  });

  if (typeof window === 'undefined') return { ok: true };
  try {
    const res = await fetch('/api/admin/partner-settlement-control/partner', {
      method: 'POST',
      credentials: 'include',
      headers: {
        ...getAdminPortalHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      whatsappSent?: boolean;
      error?: string;
      policy?: Settlement48hPolicy;
      controlsByPartnerId?: Record<string, PartnerSettlementControlEntry>;
      updatedAtIso?: string;
    } | null;
    if (res.ok && data?.ok) {
      applyServerSettlement48hPayload(data);
      return { ok: true, whatsappSent: Boolean(data.whatsappSent) };
    }
    return { ok: false, error: data?.error || 'Action applied locally.' };
  } catch {
    return { ok: false, error: 'Action applied locally (offline).' };
  }
}

export function format48hDurationShort(hoursValue: number): string {
  const safeHrs = Math.max(0, Number.isFinite(hoursValue) ? hoursValue : 0);
  const totalMins = Math.round(safeHrs * 60);
  const days = Math.floor(totalMins / (24 * 60));
  const hrs = Math.floor((totalMins % (24 * 60)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hrs}h`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

function normalizeServiceCategory(raw?: string, rawOriginal?: string, roleLabel?: string): string {
  const combined = `${raw || ''} ${rawOriginal || ''} ${roleLabel || ''}`.toLowerCase();
  if (combined.includes('delivery')) return 'delivery';
  if (combined.includes('taxi')) return 'taxi';
  if (combined.includes('eats') || combined.includes('food')) return 'eats';
  if (combined.includes('mart') || combined.includes('grocery')) return 'mart';
  if (combined.includes('marketplace') || combined.includes('seller')) return 'marketplace';
  if (combined.includes('spa') || combined.includes('salon')) return 'spa';
  if (combined.includes('home') || combined.includes('technician')) return 'homeservices';
  if (combined.includes('drive')) return 'drive';
  return (raw || 'drive').toLowerCase();
}

export function getServiceDisplayLabel48h(serviceKey: string): string {
  switch (serviceKey) {
    case 'eats':
      return 'Smart Eats';
    case 'mart':
      return 'MART';
    case 'marketplace':
      return 'Marketplace';
    case 'spa':
      return 'SPA Center';
    case 'homeservices':
      return 'Home Service';
    case 'taxi':
      return 'Taxi Service';
    case 'delivery':
      return 'Delivery Boy';
    case 'drive':
      return 'Smart Drive';
    default:
      return serviceKey.toUpperCase();
  }
}

function getPartnerPendingProofCount(
  proofs: PaymentProofRecord[],
  partnerId: string,
  partnerName: string,
  mobile: string,
  deliveryStore?: DeliveryBoyStoreState,
  serviceKey?: string
): number {
  const cleanId = partnerId.trim().toLowerCase();
  const cleanName = partnerName.trim().toLowerCase();
  const cleanDigits = mobile.replace(/\D/g, '').slice(-9);
  const proofCount = proofs.filter((p) => {
    if (p.status !== 'Pending Review') return false;
    const note = (p.referenceNote || '').toLowerCase();
    const cust = (p.customerName || '').trim().toLowerCase();
    const pDigits = (p.customerPhone || '').replace(/\D/g, '').slice(-9);
    return (
      (cleanId && (note.includes(cleanId) || (p.orderId || '').toLowerCase().includes(cleanId))) ||
      (cleanName && cust === cleanName) ||
      (cleanDigits.length >= 7 && pDigits === cleanDigits)
    );
  }).length;
  const deliveryReceiptCount =
    serviceKey === 'delivery' && deliveryStore?.depositReceipts
      ? Object.values(deliveryStore.depositReceipts).filter(
          (r) => r.riderId === partnerId && r.status === 'Pending'
        ).length
      : 0;
  return proofCount + deliveryReceiptCount;
}

export function computeSinglePartner48hDueSummary(params: {
  partnerId: string;
  serviceId: string;
  partnerName: string;
  shopName?: string;
  mobile?: string;
  whatsappNumber?: string;
  countryCode?: string;
  currencyCode?: string;
  city?: string;
  approvalStatus?: string;
  rejectReason?: string;
  finance: ServiceFinanceState;
  partnerServiceOrders?: ServiceFinanceOrderRecord[];
  smartDriveOrders?: OrderRecord[];
  taxiRides?: TaxiRideRecord[];
  deliveryStore?: DeliveryBoyStoreState;
  settlementState?: Partner48hControlStoreState;
  paymentProofs?: PaymentProofRecord[];
  nowMs?: number;
}): Partner48hDueSummary {
  const nowMs = params.nowMs ?? Date.now();
  const st = params.settlementState ?? getSettlement48hState();
  const policy = st.policy;
  const controlEntry = st.controlsByPartnerId[params.partnerId];
  const serviceKey = normalizeServiceCategory(params.serviceId);
  const countryMeta = resolveCountryMeta({
    countryCode: params.countryCode,
    currency: params.currencyCode,
    city: params.city,
    contactNumber: params.mobile,
  });

  const clearedMs = controlEntry?.clearedAtIso ? Date.parse(controlEntry.clearedAtIso) : 0;
  const effectiveClearedMs = Number.isFinite(clearedMs) ? clearedMs : 0;

  let totalPendingDue = 0;
  const unpaidOrderIds: string[] = [];
  let oldestUnpaidAtMs = 0;
  const recordTimestamp = (ts: number) => {
    if (!Number.isFinite(ts) || ts <= 0) return;
    if (oldestUnpaidAtMs === 0 || ts < oldestUnpaidAtMs) {
      oldestUnpaidAtMs = ts;
    }
  };

  if (serviceKey === 'delivery' && params.deliveryStore) {
    const wallet = params.deliveryStore.wallets[params.partnerId];
    const walletDue = Math.max(0, roundMoney(wallet?.companyDue ?? 0));
    totalPendingDue = walletDue;
    if (walletDue > 0) {
      // Find oldest cash_collected ledger entry after the most recent deposit approval
      const riderLedger = params.deliveryStore.ledger.filter(
        (l) => l.riderId === params.partnerId
      );
      let lastApprovedDepositMs = effectiveClearedMs;
      for (const l of riderLedger) {
        if (l.type === 'bank_deposit_approved') {
          const ts = Date.parse(l.createdAtIso || '');
          if (Number.isFinite(ts) && ts > lastApprovedDepositMs) {
            lastApprovedDepositMs = ts;
          }
        }
      }
      for (const l of riderLedger) {
        if (l.type === 'cash_collected' && l.companyDueDelta > 0) {
          const ts = Date.parse(l.createdAtIso || '');
          if (Number.isFinite(ts) && ts > lastApprovedDepositMs) {
            recordTimestamp(ts);
            if (l.orderId) unpaidOrderIds.push(l.orderId);
          }
        }
      }
      // Fallback: check delivered cash dispatchOrders for this rider
      if (oldestUnpaidAtMs === 0) {
        for (const ord of Object.values(params.deliveryStore.dispatchOrders)) {
          if (
            ord.assignedRiderId === params.partnerId &&
            ord.stage === 'delivered' &&
            (ord.companyDueAdded || 0) > 0
          ) {
            const ts = Date.parse(ord.deliveredAtIso || ord.createdAtIso || '');
            if (Number.isFinite(ts) && ts > lastApprovedDepositMs) {
              recordTimestamp(ts);
              unpaidOrderIds.push(ord.id);
            }
          }
        }
      }
      if (oldestUnpaidAtMs === 0 && wallet?.updatedAtIso) {
        const ts = Date.parse(wallet.updatedAtIso);
        if (Number.isFinite(ts) && ts > effectiveClearedMs) {
          recordTimestamp(ts);
        }
      }
    }
  } else {
    // Standard / Eats / Mart / Marketplace / Spa / HomeServices / Taxi / Smart Drive
    const ordersList =
      params.partnerServiceOrders ??
      params.finance.orders.filter((o) => {
        if (o.bookingStatus === 'cancelled' || o.payoutStatus === 'Refunded') return false;
        if (o.partnerId && o.partnerId === params.partnerId) return true;
        if (o.sellerCustomerId && o.sellerCustomerId === params.partnerId) return true;
        return false;
      });

    const summary = buildPartnerCompanyCommissionSummary({
      finance: params.finance,
      serviceOrders: ordersList,
      smartDriveOrders: params.smartDriveOrders,
      defaultCountryCode: countryMeta.code,
      defaultCity: params.city,
    });

    for (const row of summary.rows) {
      if (row.isPaid || row.companyCommission <= 0) continue;
      if (effectiveClearedMs > 0 && row.sortTimestamp > 0 && row.sortTimestamp <= effectiveClearedMs) {
        continue;
      }
      totalPendingDue = roundMoney(totalPendingDue + row.companyCommission);
      unpaidOrderIds.push(row.orderId);
      if (row.sortTimestamp > 0) {
        recordTimestamp(row.sortTimestamp);
      }
    }

    // Also include explicit Partner Udhaar account balance if higher or non-zero
    const matchingUdhaar = Object.values(params.finance.udhaarAccounts || {}).find(
      (u) =>
        u.partnerId === params.partnerId ||
        (u.serviceId === (serviceKey === 'taxi' ? 'drive' : serviceKey) &&
          params.partnerName &&
          u.partnerName.trim().toLowerCase() === params.partnerName.trim().toLowerCase())
    );
    if (matchingUdhaar && matchingUdhaar.udhaarBalance > 0) {
      if (matchingUdhaar.udhaarBalance > totalPendingDue) {
        totalPendingDue = roundMoney(matchingUdhaar.udhaarBalance);
      }
      if (oldestUnpaidAtMs === 0) {
        for (const ent of matchingUdhaar.entries || []) {
          if (ent.type === 'cash_commission_debit' && ent.amount > 0) {
            const ts = Date.parse(ent.createdAtIso || '');
            if (Number.isFinite(ts) && ts > effectiveClearedMs) {
              recordTimestamp(ts);
            }
          }
        }
        if (oldestUnpaidAtMs === 0 && matchingUdhaar.updatedAtIso) {
          const ts = Date.parse(matchingUdhaar.updatedAtIso);
          if (Number.isFinite(ts) && ts > effectiveClearedMs) {
            recordTimestamp(ts);
          }
        }
      }
    }
  }

  const windowHours = policy.windowHours || 48;
  const globalWarningEnabled = Boolean(policy.autoWarnOnPartnerScreen);
  const hasPendingDue = totalPendingDue > 0;
  const hoursElapsed =
    hasPendingDue && oldestUnpaidAtMs > 0
      ? Math.max(0, (nowMs - oldestUnpaidAtMs) / 3_600_000)
      : 0;
  const hoursRemaining = Math.max(0, windowHours - hoursElapsed);
  const hoursOverdue = hasPendingDue ? Math.max(0, hoursElapsed - windowHours) : 0;
  const isOverdue48h = hasPendingDue && oldestUnpaidAtMs > 0 && hoursElapsed >= windowHours;
  const isWithin48hPending = hasPendingDue && !isOverdue48h;
  const hasManualWarning = Boolean(controlEntry?.warningActive);

  const normalizedStatus = String(params.approvalStatus || 'approved').toLowerCase();
  const isAutoRestrictedByPolicy = Boolean(
    policy.autoRestrictAfterHours &&
      policy.autoRestrictAfterHours > 0 &&
      hasPendingDue &&
      oldestUnpaidAtMs > 0 &&
      hoursElapsed >= policy.autoRestrictAfterHours
  );
  const isRestricted =
    normalizedStatus === 'suspended' ||
    normalizedStatus === 'blocked' ||
    isAutoRestrictedByPolicy;
  const effectiveRestrictReason =
    params.rejectReason ||
    (isAutoRestrictedByPolicy
      ? `Account auto-disabled after ${policy.autoRestrictAfterHours}h unpaid company payment. Deposit payment & upload receipt to reactivate.`
      : undefined);

  let warningSeverity: Partner48hWarningSeverity = 'clear';
  if (isRestricted) {
    warningSeverity = 'restricted';
  } else if (isOverdue48h) {
    warningSeverity = 'critical_overdue';
  } else if (hasManualWarning) {
    warningSeverity = 'warning_manual';
  } else if (hasPendingDue) {
    warningSeverity = 'upcoming_48h';
  }

  // Exact Admin Warning Rule:
  // - Admin Warning OFF -> NEVER show warning (even if due > 0)
  // - Company Due <= 0 -> NEVER show warning (even if Admin Warning is ON)
  // - Admin Warning ON + Due > 0 + (hours >= Admin hours OR manual warning OR restricted) -> SHOW warning
  const isGlobalAnnouncement = false;
  const shouldShowWarningBanner = Boolean(
    globalWarningEnabled &&
      hasPendingDue &&
      (isRestricted || isOverdue48h || hasManualWarning)
  );

  const activeWarningMessage =
    (hasManualWarning && controlEntry?.warningMessage?.trim()) ||
    policy.warningMessage;

  const pendingProofCount = getPartnerPendingProofCount(
    params.paymentProofs || [],
    params.partnerId,
    params.partnerName,
    params.mobile || '',
    params.deliveryStore,
    serviceKey
  );

  return {
    partnerId: params.partnerId,
    serviceKey,
    serviceLabel: getServiceDisplayLabel48h(serviceKey),
    partnerName: params.partnerName || 'Partner',
    shopName: params.shopName || params.partnerName || 'Partner',
    mobile: params.mobile || '',
    whatsappNumber: params.whatsappNumber || params.mobile || '',
    countryCode: countryMeta.code,
    currencyCode: countryMeta.currency,
    city: params.city || '',
    approvalStatus: normalizedStatus,
    totalPendingDue,
    overdueAmount: isOverdue48h ? totalPendingDue : 0,
    unpaidOrderIds,
    unpaidOrderCount: unpaidOrderIds.length,
    oldestUnpaidAtMs,
    hoursElapsed,
    hoursRemaining,
    hoursOverdue,
    isOverdue48h,
    isWithin48hPending,
    hasManualWarning,
    isRestricted,
    restrictReason: effectiveRestrictReason,
    warningSeverity,
    shouldShowWarningBanner,
    windowHours,
    globalWarningEnabled,
    isGlobalAnnouncement,
    activeWarningHeadline: policy.warningHeadline,
    activeWarningMessage,
    warningSentAtIso: controlEntry?.warningSentAtIso,
    pendingProofCount,
  };
}

export function computeAllPartners48hSummaries(params: {
  panel: SuperAdminPanelState;
  partners: PartnerAccount[];
  finance: ServiceFinanceState;
  taxiRides: TaxiRideRecord[];
  deliveryStore: DeliveryBoyStoreState;
  settlementState?: Partner48hControlStoreState;
  paymentProofs?: PaymentProofRecord[];
  nowMs?: number;
}): Partner48hDueSummary[] {
  const nowMs = params.nowMs ?? Date.now();
  const st = params.settlementState ?? getSettlement48hState();
  const byPartnerId = new Map<
    string,
    {
      partnerId: string;
      serviceKey: string;
      partnerName: string;
      shopName: string;
      mobile: string;
      whatsappNumber: string;
      countryCode: string;
      currencyCode?: string;
      city: string;
      approvalStatus: string;
      rejectReason?: string;
      provider?: AdminProviderRecord;
    }
  >();

  const accountMap = new Map(params.partners.map((p) => [p.id, p]));

  for (const prov of params.panel.providers) {
    const acc = accountMap.get(prov.id);
    const rp = prov.registrationProfile || acc?.registrationProfile;
    const serviceKey = normalizeServiceCategory(
      prov.serviceId,
      prov.originalServiceId || (acc as (PartnerAccount & { originalServiceId?: string }) | undefined)?.originalServiceId,
      prov.roleLabel
    );
    const shopName =
      rp?.businessName ||
      rp?.eatsDetails?.restaurantName ||
      rp?.martDetails?.storeName ||
      rp?.spaDetails?.spaName ||
      rp?.marketplaceDetails?.shopName ||
      prov.name;
    byPartnerId.set(prov.id, {
      partnerId: prov.id,
      serviceKey,
      partnerName: prov.name,
      shopName,
      mobile: prov.contactNumber || acc?.mobile || '',
      whatsappNumber:
        acc?.whatsappNumber || rp?.whatsappNumber || prov.contactNumber || acc?.mobile || '',
      countryCode: prov.countryCode || acc?.countryCode || rp?.countryCode || 'AE',
      currencyCode: acc?.currency,
      city: prov.city || acc?.partnerCity || rp?.city || '',
      approvalStatus: acc?.approvalStatus || prov.status || 'approved',
      rejectReason: acc?.rejectReason || prov.rejectReason,
      provider: prov,
    });
  }

  for (const acc of params.partners) {
    if (byPartnerId.has(acc.id)) continue;
    const rp = acc.registrationProfile;
    const serviceKey = normalizeServiceCategory(
      acc.serviceId,
      (acc as PartnerAccount & { originalServiceId?: string }).originalServiceId,
      undefined
    );
    const shopName =
      rp?.businessName ||
      rp?.eatsDetails?.restaurantName ||
      rp?.martDetails?.storeName ||
      rp?.spaDetails?.spaName ||
      rp?.marketplaceDetails?.shopName ||
      acc.name;
    byPartnerId.set(acc.id, {
      partnerId: acc.id,
      serviceKey,
      partnerName: acc.name,
      shopName,
      mobile: acc.mobile || '',
      whatsappNumber: acc.whatsappNumber || rp?.whatsappNumber || acc.mobile || '',
      countryCode: acc.countryCode || rp?.countryCode || 'AE',
      currencyCode: acc.currency,
      city: acc.partnerCity || rp?.city || '',
      approvalStatus: acc.approvalStatus || 'approved',
      rejectReason: acc.rejectReason,
    });
  }

  // Ensure any Delivery Riders in deliveryStore not yet in providers/partners are also tracked
  for (const rider of Object.values(params.deliveryStore.riders)) {
    if (!rider?.id || byPartnerId.has(rider.id)) continue;
    byPartnerId.set(rider.id, {
      partnerId: rider.id,
      serviceKey: 'delivery',
      partnerName: rider.name,
      shopName: rider.name,
      mobile: rider.mobile || '',
      whatsappNumber: rider.mobile || '',
      countryCode: rider.countryCode || 'AE',
      city: rider.city || '',
      approvalStatus: rider.isAutoBlocked ? 'blocked' : rider.approvalStatus || 'approved',
      rejectReason: rider.blockedReason,
    });
  }

  const results: Partner48hDueSummary[] = [];

  for (const entry of byPartnerId.values()) {
    if (entry.serviceKey === 'delivery') {
      results.push(
        computeSinglePartner48hDueSummary({
          partnerId: entry.partnerId,
          serviceId: 'delivery',
          partnerName: entry.partnerName,
          shopName: entry.shopName,
          mobile: entry.mobile,
          whatsappNumber: entry.whatsappNumber,
          countryCode: entry.countryCode,
          currencyCode: entry.currencyCode,
          city: entry.city,
          approvalStatus: entry.approvalStatus,
          rejectReason: entry.rejectReason,
          finance: params.finance,
          deliveryStore: params.deliveryStore,
          settlementState: st,
          paymentProofs: params.paymentProofs,
          nowMs,
        })
      );
      continue;
    }

    const fakeProv: AdminProviderRecord = entry.provider ?? {
      id: entry.partnerId,
      serviceId: (entry.serviceKey === 'taxi' ? 'drive' : entry.serviceKey) as AdminProviderRecord['serviceId'],
      originalServiceId: entry.serviceKey,
      roleLabel: entry.serviceKey.toUpperCase(),
      name: entry.partnerName,
      email: '',
      contactNumber: entry.mobile,
      photoUrl: '',
      city: entry.city,
      area: '',
      countryCode: entry.countryCode,
      lat: 25.2,
      lng: 55.27,
      status: (entry.approvalStatus || 'approved') as AdminProviderRecord['status'],
      rating: 5,
      totalJobs: 0,
      totalEarning: 0,
      pendingPayout: 0,
      payoutHeld: false,
      cancelRatePct: 0,
      online: true,
      documents: [],
    };

    const commSummary = buildAdminPartnerCompanyCommissionSummary({
      partner: fakeProv,
      partnerAccountId: entry.partnerId,
      shopName: entry.shopName,
      serviceKey: entry.serviceKey,
      partnerCountryCode: entry.countryCode,
      partnerCity: entry.city,
      finance: params.finance,
      panel: params.panel,
      taxiRides: params.taxiRides,
    });

    const controlEntry = st.controlsByPartnerId[entry.partnerId];
    const clearedMs = controlEntry?.clearedAtIso ? Date.parse(controlEntry.clearedAtIso) : 0;
    const effectiveClearedMs = Number.isFinite(clearedMs) ? clearedMs : 0;

    let totalPendingDue = 0;
    const unpaidOrderIds: string[] = [];
    let oldestUnpaidAtMs = 0;
    for (const row of commSummary.rows) {
      if (row.isPaid || row.companyCommission <= 0) continue;
      if (effectiveClearedMs > 0 && row.sortTimestamp > 0 && row.sortTimestamp <= effectiveClearedMs) {
        continue;
      }
      totalPendingDue = roundMoney(totalPendingDue + row.companyCommission);
      unpaidOrderIds.push(row.orderId);
      if (row.sortTimestamp > 0 && (oldestUnpaidAtMs === 0 || row.sortTimestamp < oldestUnpaidAtMs)) {
        oldestUnpaidAtMs = row.sortTimestamp;
      }
    }

    const matchingUdhaar = Object.values(params.finance.udhaarAccounts || {}).find(
      (u) =>
        u.partnerId === entry.partnerId ||
        (u.serviceId === (entry.serviceKey === 'taxi' ? 'drive' : entry.serviceKey) &&
          u.partnerName.trim().toLowerCase() === entry.partnerName.trim().toLowerCase())
    );
    if (matchingUdhaar && matchingUdhaar.udhaarBalance > 0) {
      if (matchingUdhaar.udhaarBalance > totalPendingDue) {
        totalPendingDue = roundMoney(matchingUdhaar.udhaarBalance);
      }
      if (oldestUnpaidAtMs === 0) {
        for (const ent of matchingUdhaar.entries || []) {
          if (ent.type === 'cash_commission_debit' && ent.amount > 0) {
            const ts = Date.parse(ent.createdAtIso || '');
            if (Number.isFinite(ts) && ts > effectiveClearedMs) {
              if (oldestUnpaidAtMs === 0 || ts < oldestUnpaidAtMs) {
                oldestUnpaidAtMs = ts;
              }
            }
          }
        }
        if (oldestUnpaidAtMs === 0 && matchingUdhaar.updatedAtIso) {
          const ts = Date.parse(matchingUdhaar.updatedAtIso);
          if (Number.isFinite(ts) && ts > effectiveClearedMs) {
            oldestUnpaidAtMs = ts;
          }
        }
      }
    }

    const windowHours = st.policy.windowHours || 48;
    const globalWarningEnabled = Boolean(st.policy.autoWarnOnPartnerScreen);
    const hasPendingDue = totalPendingDue > 0;
    const hoursElapsed =
      hasPendingDue && oldestUnpaidAtMs > 0
        ? Math.max(0, (nowMs - oldestUnpaidAtMs) / 3_600_000)
        : 0;
    const hoursRemaining = Math.max(0, windowHours - hoursElapsed);
    const hoursOverdue = hasPendingDue ? Math.max(0, hoursElapsed - windowHours) : 0;
    const isOverdue48h = hasPendingDue && oldestUnpaidAtMs > 0 && hoursElapsed >= windowHours;
    const isWithin48hPending = hasPendingDue && !isOverdue48h;
    const hasManualWarning = Boolean(controlEntry?.warningActive);
    const normalizedStatus = String(entry.approvalStatus || 'approved').toLowerCase();
    const isAutoRestrictedByPolicy = Boolean(
      st.policy.autoRestrictAfterHours &&
        st.policy.autoRestrictAfterHours > 0 &&
        hasPendingDue &&
        oldestUnpaidAtMs > 0 &&
        hoursElapsed >= st.policy.autoRestrictAfterHours
    );
    const isRestricted =
      normalizedStatus === 'suspended' ||
      normalizedStatus === 'blocked' ||
      isAutoRestrictedByPolicy;
    const effectiveRestrictReason =
      entry.rejectReason ||
      (isAutoRestrictedByPolicy
        ? `Account auto-disabled after ${st.policy.autoRestrictAfterHours}h unpaid company payment. Deposit payment & upload receipt to reactivate.`
        : undefined);
    const countryMeta = resolveCountryMeta({
      countryCode: entry.countryCode,
      currency: entry.currencyCode,
      city: entry.city,
      contactNumber: entry.mobile,
    });

    let warningSeverity: Partner48hWarningSeverity = 'clear';
    if (isRestricted) {
      warningSeverity = 'restricted';
    } else if (isOverdue48h) {
      warningSeverity = 'critical_overdue';
    } else if (hasManualWarning) {
      warningSeverity = 'warning_manual';
    } else if (hasPendingDue) {
      warningSeverity = 'upcoming_48h';
    }

    const pendingProofCount = getPartnerPendingProofCount(
      params.paymentProofs || [],
      entry.partnerId,
      entry.partnerName,
      entry.mobile,
      params.deliveryStore,
      entry.serviceKey
    );

    results.push({
      partnerId: entry.partnerId,
      serviceKey: entry.serviceKey,
      serviceLabel: getServiceDisplayLabel48h(entry.serviceKey),
      partnerName: entry.partnerName,
      shopName: entry.shopName,
      mobile: entry.mobile,
      whatsappNumber: entry.whatsappNumber,
      countryCode: countryMeta.code,
      currencyCode: countryMeta.currency,
      city: entry.city,
      approvalStatus: normalizedStatus,
      totalPendingDue,
      overdueAmount: isOverdue48h ? totalPendingDue : 0,
      unpaidOrderIds,
      unpaidOrderCount: unpaidOrderIds.length,
      oldestUnpaidAtMs,
      hoursElapsed,
      hoursRemaining,
      hoursOverdue,
      isOverdue48h,
      isWithin48hPending,
      hasManualWarning,
      isRestricted,
      restrictReason: effectiveRestrictReason,
      warningSeverity,
      shouldShowWarningBanner: Boolean(
        globalWarningEnabled &&
          hasPendingDue &&
          (isRestricted || isOverdue48h || hasManualWarning)
      ),
      windowHours,
      globalWarningEnabled,
      isGlobalAnnouncement: false,
      activeWarningHeadline: st.policy.warningHeadline,
      activeWarningMessage:
        (hasManualWarning && controlEntry?.warningMessage?.trim()) || st.policy.warningMessage,
      warningSentAtIso: controlEntry?.warningSentAtIso,
      pendingProofCount,
    });
  }

  return results.sort((a, b) => {
    const rank = (s: Partner48hDueSummary) =>
      s.isOverdue48h
        ? 0
        : s.hasManualWarning
          ? 1
          : s.isRestricted
            ? 2
            : s.totalPendingDue > 0
              ? 3
              : 4;
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    if (b.hoursOverdue !== a.hoursOverdue) return b.hoursOverdue - a.hoursOverdue;
    if (b.totalPendingDue !== a.totalPendingDue) return b.totalPendingDue - a.totalPendingDue;
    return a.partnerName.localeCompare(b.partnerName);
  });
}
