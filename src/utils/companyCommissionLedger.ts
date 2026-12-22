import type { OrderRecord } from '../types';
import type { AdminProviderRecord, SuperAdminPanelState } from './adminPanelStore';
import {
  extractCityFromText,
  getCountryDisplayName,
  normalizeCountryIso,
} from './countryMatching';
import {
  getOrderServiceDisplayLabel,
  getServiceRule,
  type ServiceFinanceOrderRecord,
  type ServiceFinanceState,
} from './serviceFinanceStore';
import type { TaxiRideRecord } from './taxiAdminStore';

const roundMoney = (val: number): number =>
  Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;

export type CompanyCommissionPaymentCategory = 'Cash' | 'Bank' | 'Online' | 'Mobile Pay';

export type CompanyCommissionPaymentFilter = 'All' | CompanyCommissionPaymentCategory;

export interface CompanyCommissionOrderRow {
  orderId: string;
  serviceName: string;
  paymentCategory: CompanyCommissionPaymentCategory;
  paymentMethodLabel: string;
  rawPaymentMethod: string;
  orderAmount: number;
  companyCommission: number;
  isPaid: boolean;
  status: 'Paid' | 'Unpaid';
  date: string;
  sortTimestamp: number;
  country: string;
  countryCode: string;
  city: string;
  paidAt?: string;
  paidBy?: string;
}

export interface CompanyCommissionSummary {
  rows: CompanyCommissionOrderRow[];
  totalCompanyKoLenaHai: number;
  totalPaid: number;
  totalPending: number;
  paidCount: number;
  unpaidCount: number;
}

export const COMMISSION_PAYMENT_FILTER_OPTIONS: CompanyCommissionPaymentFilter[] = [
  'All',
  'Cash',
  'Bank',
  'Online',
  'Mobile Pay',
];

export function normalizeCommissionPaymentCategory(
  rawMethod?: string
): CompanyCommissionPaymentCategory {
  const val = (rawMethod || '').trim().toLowerCase();
  if (!val) return 'Online';
  if (/(cash|cod|cash on delivery)/i.test(val)) return 'Cash';
  if (/(bank|iban|wire|transfer)/i.test(val)) return 'Bank';
  if (
    /(mobile|apple\s*pay|google\s*pay|gpay|jazzcash|easypaisa|e&\s*money|botim|payby|stc\s*pay|careem\s*pay)/i.test(
      val
    )
  ) {
    return 'Mobile Pay';
  }
  return 'Online';
}

export function formatCommissionPaymentMethodDisplay(
  rawMethod?: string,
  category?: CompanyCommissionPaymentCategory
): string {
  const cat = category ?? normalizeCommissionPaymentCategory(rawMethod);
  const raw = (rawMethod || '').trim();
  if (!raw) return cat;
  const rawLower = raw.toLowerCase();
  if (cat === 'Cash') return rawLower === 'cod' ? 'Cash (COD)' : 'Cash';
  if (cat === 'Bank') return rawLower === 'bank' ? 'Bank' : `Bank (${raw})`;
  if (cat === 'Mobile Pay') {
    if (rawLower === 'mobile pay' || rawLower === 'mobile') return 'Mobile Pay';
    return `Mobile Pay (${raw})`;
  }
  if (rawLower === 'online') return 'Online';
  return `Online (${raw})`;
}

function formatCommissionOrderDate(createdAtIso?: string, createdAt?: string): {
  label: string;
  ts: number;
} {
  const isoMs = createdAtIso ? Date.parse(createdAtIso) : NaN;
  if (Number.isFinite(isoMs) && isoMs > 0) {
    const d = new Date(isoMs);
    const label = d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    return { label, ts: isoMs };
  }
  const createdMs = createdAt ? Date.parse(createdAt) : NaN;
  if (Number.isFinite(createdMs) && createdMs > 0) {
    const d = new Date(createdMs);
    return {
      label: d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      ts: createdMs,
    };
  }
  return {
    label: (createdAt || '').trim() || 'Recent',
    ts: 0,
  };
}

function resolveCommissionAmount(
  amount: number,
  explicitCommission?: number,
  commissionPct?: number,
  fallbackServiceId?: string
): number {
  const cleanExplicit = Number(explicitCommission);
  if (Number.isFinite(cleanExplicit) && cleanExplicit > 0) {
    return roundMoney(cleanExplicit);
  }
  const cleanAmount = Number(amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) return 0;
  const pct =
    typeof commissionPct === 'number' && Number.isFinite(commissionPct) && commissionPct > 0
      ? commissionPct
      : fallbackServiceId
        ? getServiceRule(fallbackServiceId).platformCommissionPct
        : 0;
  return roundMoney((cleanAmount * pct) / 100);
}

function serviceOrderToCommissionRow(
  ord: ServiceFinanceOrderRecord,
  finance: ServiceFinanceState,
  defaultCountryCode?: string,
  defaultCity?: string
): CompanyCommissionOrderRow {
  const settlement = finance.companyCommissionSettlements?.[ord.id];
  const isPaid = Boolean(ord.companyCommissionPaid || settlement?.paid);
  const rawMethod = String(ord.paymentMethod || ord.collectedPaymentType || 'Online');
  const paymentCategory = normalizeCommissionPaymentCategory(rawMethod);
  const cc =
    normalizeCountryIso(ord.countryCode || ord.orderCountry || defaultCountryCode) || 'AE';
  const country = getCountryDisplayName(cc);
  const city =
    (
      ord.orderCity ||
      extractCityFromText(ord.customerAddress, cc) ||
      defaultCity ||
      ''
    ).trim() || '—';
  const orderAmount = roundMoney(Number(ord.amount || 0));
  const companyCommission = resolveCommissionAmount(
    orderAmount,
    ord.eatsCommissionAmount,
    ord.commissionPct,
    ord.rawServiceId || ord.serviceId
  );
  const { label: date, ts } = formatCommissionOrderDate(ord.createdAtIso, ord.createdAt);

  return {
    orderId: ord.id,
    serviceName: getOrderServiceDisplayLabel(ord),
    paymentCategory,
    paymentMethodLabel: formatCommissionPaymentMethodDisplay(rawMethod, paymentCategory),
    rawPaymentMethod: rawMethod,
    orderAmount,
    companyCommission,
    isPaid,
    status: isPaid ? 'Paid' : 'Unpaid',
    date,
    sortTimestamp: ts,
    country,
    countryCode: cc,
    city,
    paidAt: ord.companyCommissionPaidAt || settlement?.paidAt,
    paidBy: ord.companyCommissionPaidBy || settlement?.paidBy,
  };
}

function summarizeRows(rows: CompanyCommissionOrderRow[]): CompanyCommissionSummary {
  const sorted = [...rows].sort((a, b) => b.sortTimestamp - a.sortTimestamp);
  let totalCompanyKoLenaHai = 0;
  let totalPaid = 0;
  let totalPending = 0;
  let paidCount = 0;
  let unpaidCount = 0;

  for (const r of sorted) {
    totalCompanyKoLenaHai = roundMoney(totalCompanyKoLenaHai + r.companyCommission);
    if (r.isPaid) {
      totalPaid = roundMoney(totalPaid + r.companyCommission);
      paidCount += 1;
    } else {
      totalPending = roundMoney(totalPending + r.companyCommission);
      unpaidCount += 1;
    }
  }

  return {
    rows: sorted,
    totalCompanyKoLenaHai,
    totalPaid,
    totalPending,
    paidCount,
    unpaidCount,
  };
}

export function buildPartnerCompanyCommissionSummary(params: {
  finance: ServiceFinanceState;
  serviceOrders: ServiceFinanceOrderRecord[];
  smartDriveOrders?: OrderRecord[];
  defaultCountryCode?: string;
  defaultCity?: string;
}): CompanyCommissionSummary {
  const { finance, serviceOrders, smartDriveOrders, defaultCountryCode, defaultCity } = params;
  const rows: CompanyCommissionOrderRow[] = [];
  const seenIds = new Set<string>();

  for (const ord of serviceOrders) {
    if (!ord || !ord.id) continue;
    if (ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded') continue;
    if (seenIds.has(ord.id)) continue;
    seenIds.add(ord.id);
    rows.push(serviceOrderToCommissionRow(ord, finance, defaultCountryCode, defaultCity));
  }

  if (Array.isArray(smartDriveOrders)) {
    for (const sd of smartDriveOrders) {
      if (!sd || !sd.id || seenIds.has(sd.id)) continue;
      if (sd.status === 'cancelled') continue;
      seenIds.add(sd.id);
      const settlement = finance.companyCommissionSettlements?.[sd.id];
      const isPaid = Boolean(settlement?.paid);
      const rawMethod = String(sd.paymentLabel || sd.paymentMethod || 'Online');
      const paymentCategory = normalizeCommissionPaymentCategory(rawMethod);
      const cc = normalizeCountryIso(sd.regionCode || defaultCountryCode) || 'AE';
      const country = getCountryDisplayName(cc);
      const city =
        (extractCityFromText(sd.pickup || sd.dropoff, cc) || defaultCity || '').trim() || '—';
      const orderAmount = roundMoney(Number(sd.totalAmount || 0));
      const companyCommission = resolveCommissionAmount(
        orderAmount,
        sd.adminCommission,
        sd.adminCommissionPct,
        'drive'
      );
      const { label: date, ts } = formatCommissionOrderDate(sd.createdAt, sd.startTime);

      rows.push({
        orderId: sd.id,
        serviceName: 'Smart Drive',
        paymentCategory,
        paymentMethodLabel: formatCommissionPaymentMethodDisplay(rawMethod, paymentCategory),
        rawPaymentMethod: rawMethod,
        orderAmount,
        companyCommission,
        isPaid,
        status: isPaid ? 'Paid' : 'Unpaid',
        date,
        sortTimestamp: ts,
        country,
        countryCode: cc,
        city,
        paidAt: settlement?.paidAt,
        paidBy: settlement?.paidBy,
      });
    }
  }

  return summarizeRows(rows);
}

export function buildAdminPartnerCompanyCommissionSummary(params: {
  partner: AdminProviderRecord;
  partnerAccountId?: string;
  shopName?: string;
  serviceKey: string;
  partnerCountryCode: string;
  partnerCity?: string;
  finance: ServiceFinanceState;
  panel: SuperAdminPanelState;
  taxiRides: TaxiRideRecord[];
}): CompanyCommissionSummary {
  const {
    partner,
    partnerAccountId,
    shopName,
    serviceKey,
    partnerCountryCode,
    partnerCity,
    finance,
    panel,
    taxiRides,
  } = params;

  const norm = (v?: string) => (v || '').trim().toLowerCase();
  const targetNames = new Set(
    [partner.name, shopName].map((n) => norm(n)).filter(Boolean)
  );
  const targetIds = new Set(
    [partner.id, partnerAccountId].map((id) => (id || '').trim()).filter(Boolean)
  );
  const rows: CompanyCommissionOrderRow[] = [];
  const seenIds = new Set<string>();

  if (serviceKey === 'taxi') {
    for (const r of taxiRides) {
      if (!r || !r.id || r.status === 'cancelled') continue;
      const samePartner =
        (norm(r.captainName) && targetNames.has(norm(r.captainName))) ||
        (partner.plateNumber && norm(r.plateNumber) === norm(partner.plateNumber)) ||
        (partner.contactNumber &&
          norm(r.captainPhone).replace(/\D/g, '') &&
          norm(r.captainPhone).replace(/\D/g, '') ===
            norm(partner.contactNumber).replace(/\D/g, ''));
      if (!samePartner) continue;
      seenIds.add(r.id);

      const settlement = finance.companyCommissionSettlements?.[r.id];
      const finMatch = finance.orders.find((o) => o.id === r.id);
      const isPaid = Boolean(finMatch?.companyCommissionPaid || settlement?.paid);
      const rawMethod = String(r.paymentMethod || 'Cash');
      const paymentCategory = normalizeCommissionPaymentCategory(rawMethod);
      const cc = normalizeCountryIso(r.countryCode || partnerCountryCode) || 'AE';
      const orderAmount = roundMoney(Number(r.totalAed ?? 0));
      const companyCommission = resolveCommissionAmount(
        orderAmount,
        finMatch?.eatsCommissionAmount,
        finMatch?.commissionPct,
        'drive'
      );
      const { label: date, ts } = formatCommissionOrderDate(r.createdAtIso, r.createdAt);

      rows.push({
        orderId: r.id,
        serviceName: 'Taxi Service',
        paymentCategory,
        paymentMethodLabel: formatCommissionPaymentMethodDisplay(rawMethod, paymentCategory),
        rawPaymentMethod: rawMethod,
        orderAmount,
        companyCommission,
        isPaid,
        status: isPaid ? 'Paid' : 'Unpaid',
        date,
        sortTimestamp: ts,
        country: getCountryDisplayName(cc),
        countryCode: cc,
        city:
          (extractCityFromText(`${r.pickup} ${r.dropoff}`, cc) || partnerCity || '').trim() || '—',
        paidAt: finMatch?.companyCommissionPaidAt || settlement?.paidAt,
        paidBy: finMatch?.companyCommissionPaidBy || settlement?.paidBy,
      });
    }
  }

  for (const ord of finance.orders) {
    if (!ord || !ord.id || seenIds.has(ord.id)) continue;
    if (ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded') continue;

    const isOrderTaxi = ord.rawServiceId === 'taxi' || ord.serviceId === 'drive';
    const matchesService =
      serviceKey === 'taxi'
        ? isOrderTaxi
        : ord.serviceId === serviceKey && ord.rawServiceId !== 'taxi';

    const matchesId =
      (ord.partnerId && targetIds.has(ord.partnerId)) ||
      (ord.sellerCustomerId && targetIds.has(ord.sellerCustomerId));
    const matchesName =
      matchesService && Boolean(norm(ord.partnerName) && targetNames.has(norm(ord.partnerName)));

    if (!matchesId && !matchesName) continue;
    seenIds.add(ord.id);

    rows.push(serviceOrderToCommissionRow(ord, finance, partnerCountryCode, partnerCity));
  }

  if (serviceKey === 'drive') {
    for (const dr of panel.driveRides || []) {
      if (!dr || !dr.id || seenIds.has(dr.id)) continue;
      if (dr.status === 'Cancelled') continue;
      if (!norm(dr.driverName) || !targetNames.has(norm(dr.driverName))) continue;
      seenIds.add(dr.id);

      const settlement = finance.companyCommissionSettlements?.[dr.id];
      const isPaid = Boolean(settlement?.paid);
      const rawMethod = String(dr.paymentMethod || 'Card');
      const paymentCategory = normalizeCommissionPaymentCategory(rawMethod);
      const cc = normalizeCountryIso(dr.countryCode || partnerCountryCode) || 'AE';
      const orderAmount = roundMoney(Number(dr.fare ?? 0));
      const companyCommission = resolveCommissionAmount(orderAmount, undefined, undefined, 'drive');

      rows.push({
        orderId: dr.id,
        serviceName: 'Smart Drive',
        paymentCategory,
        paymentMethodLabel: formatCommissionPaymentMethodDisplay(rawMethod, paymentCategory),
        rawPaymentMethod: rawMethod,
        orderAmount,
        companyCommission,
        isPaid,
        status: isPaid ? 'Paid' : 'Unpaid',
        date: 'Recent',
        sortTimestamp: 0,
        country: getCountryDisplayName(cc),
        countryCode: cc,
        city:
          (extractCityFromText(`${dr.pickup} ${dr.drop}`, cc) || partnerCity || '').trim() || '—',
        paidAt: settlement?.paidAt,
        paidBy: settlement?.paidBy,
      });
    }
  }

  return summarizeRows(rows);
}
