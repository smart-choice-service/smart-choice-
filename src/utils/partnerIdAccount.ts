export interface PartnerIdAccountInput {
  partnerId?: string | null;
  idAccountNumber?: string | null;
  idNumber?: string | null;
  serviceId?: string | null;
  countryCode?: string | null;
  partnerName?: string | null;
  mobile?: string | null;
  email?: string | null;
  bankSummary?: string | null;
  mobilePaySummary?: string | null;
}

export interface PartnerIdAccountInfo {
  partnerId: string;
  idAccountNumber: string;
  idNumber: string;
  serviceId: string;
  serviceCode: string;
  serviceLabel: string;
  countryCode: string;
  partnerName: string;
  mobile: string;
  email: string;
  bankSummary: string;
  mobilePaySummary: string;
}

const SERVICE_SHORT_CODES: Record<string, { code: string; label: string }> = {
  eats: { code: 'EATS', label: 'Smart Eats' },
  mart: { code: 'MART', label: 'MART' },
  spa: { code: 'SPA', label: 'SPA Center' },
  homeservices: { code: 'HOME', label: 'Home Service' },
  drive: { code: 'DRV', label: 'Smart Drive' },
  taxi: { code: 'TAXI', label: 'Taxi Service' },
  delivery: { code: 'DLV', label: 'Delivery Boy' },
  marketplace: { code: 'MKT', label: 'Marketplace' },
};

export function normalizePartnerAccountServiceCode(serviceId?: string | null): {
  serviceId: string;
  serviceCode: string;
  serviceLabel: string;
} {
  const clean = (serviceId || '').trim().toLowerCase();
  if (clean && SERVICE_SHORT_CODES[clean]) {
    return {
      serviceId: clean,
      serviceCode: SERVICE_SHORT_CODES[clean].code,
      serviceLabel: SERVICE_SHORT_CODES[clean].label,
    };
  }
  const fallbackCode = clean
    ? clean.replace(/[^a-z0-9]/g, '').slice(0, 4).toUpperCase() || 'PRT'
    : 'PRT';
  return {
    serviceId: clean || 'partner',
    serviceCode: fallbackCode,
    serviceLabel: clean ? clean.toUpperCase() : 'Partner',
  };
}

function deterministicNumericSuffix(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positive = (hash >>> 0) % 900000;
  return String(100000 + positive);
}

export function buildPartnerIdAccountNumber(params: {
  partnerId?: string | null;
  idNumber?: string | null;
  serviceId?: string | null;
  countryCode?: string | null;
}): string {
  const cc = (params.countryCode || 'AE').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2) || 'AE';
  const { serviceCode, serviceId } = normalizePartnerAccountServiceCode(params.serviceId);
  const cleanId = (params.partnerId || '').trim();
  const cleanIdCard = (params.idNumber || '').trim();
  const seed = cleanId ? `${cleanId}:${serviceId}` : cleanIdCard ? `card:${cleanIdCard}:${serviceId}` : `anon:${serviceId}:${cc}`;
  const digits = deterministicNumericSuffix(seed);
  return `ID-${cc}-${serviceCode}-${digits}`;
}

export function resolvePartnerIdAccountInfo(input: PartnerIdAccountInput): PartnerIdAccountInfo {
  const cc = (input.countryCode || 'AE').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2) || 'AE';
  const svc = normalizePartnerAccountServiceCode(input.serviceId);
  const partnerId = (input.partnerId || '').trim();
  const idNumber = (input.idNumber || '').trim();
  const explicitAcc = (input.idAccountNumber || '').trim();
  const idAccountNumber =
    explicitAcc ||
    buildPartnerIdAccountNumber({
      partnerId,
      idNumber,
      serviceId: svc.serviceId,
      countryCode: cc,
    });

  return {
    partnerId: partnerId || '—',
    idAccountNumber,
    idNumber,
    serviceId: svc.serviceId,
    serviceCode: svc.serviceCode,
    serviceLabel: svc.serviceLabel,
    countryCode: cc,
    partnerName: (input.partnerName || 'Partner').trim(),
    mobile: (input.mobile || '').trim(),
    email: (input.email || '').trim(),
    bankSummary: (input.bankSummary || '').trim(),
    mobilePaySummary: (input.mobilePaySummary || '').trim(),
  };
}
