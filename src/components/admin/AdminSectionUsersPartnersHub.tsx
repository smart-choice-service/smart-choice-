import { useEffect, useMemo, useState } from 'react';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { ALL_COUNTRIES, findCountryByCode } from '../../data/countriesData';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import {
  clearAuthSession,
  getAuthSession,
  type CustomerAccount,
  type CustomerApprovalStatus,
  type PartnerAccount,
  type PartnerRegistrationProfile,
  updateCustomerAccountFromAdmin,
  updatePartnerAccountFromAdmin,
} from '../../utils/authStorage';
import {
  deleteCustomerAccountOnServer,
  patchCustomerApprovalOnServer,
  patchPartnerApprovalOnServer,
} from '../../utils/realtimeOrderSync';
import { removeCustomerAccountById } from '../../utils/adminServicesStore';
import {
  AdminProviderRecord,
  AdminStaffAccount,
  AdminUserOverride,
  buildProviderRecordFromPartnerAccount,
  hasAdminPermission,
  resolveRecordCountryCode,
  runSixHourAutoApproveSweepNow,
  setAutoApproveDocs6HoursEnabled,
  SuperAdminPanelState,
  updateSuperAdminState,
  useAutoApproveDocs6Hours,
} from '../../utils/adminPanelStore';
import { createSevenDayWindow } from '../../utils/newBusinessPromo';
import {
  getServiceDefaultFallbackPhoto,
  isDummyOrMissingPhotoUrl,
  normalizeDocPhotoUrl,
} from '../../utils/partnerDocumentsFirebase';
import { ResilientImage } from '../ResilientImage';
import { ActionButton } from '../ui/ActionButton';
import {
  LocationPinCard,
  resolveEntityCoords,
  useGoogleMapsClientConfig,
} from '../GoogleMapsWidgets';
import { AdminPaginationBar } from './AdminPaginationBar';
import { PartnerDocumentsSection } from './PartnerDocumentsSection';
import { useServiceFinance } from '../../utils/serviceFinanceStore';
import { resolvePartnerIdAccountInfo } from '../../utils/partnerIdAccount';

export type PartnerCategoryTag =
  | 'EATS'
  | 'SPA'
  | 'GROCERY'
  | 'MARKETPLACE'
  | 'SERVICES'
  | 'RIDES'
  | 'TAXI'
  | 'DELIVERY';

const SERVICE_TO_PARTNER_TYPE: Record<AdminProviderRecord['serviceId'], PartnerCategoryTag> = {
  eats: 'EATS',
  spa: 'SPA',
  mart: 'GROCERY',
  marketplace: 'MARKETPLACE',
  homeservices: 'SERVICES',
  drive: 'RIDES',
  delivery: 'DELIVERY',
};

const PARTNER_TYPE_FILTER_OPTIONS: Array<{ value: 'ALL' | PartnerCategoryTag; label: string }> = [
  { value: 'ALL', label: 'All Partner Types' },
  { value: 'EATS', label: 'EATS' },
  { value: 'SPA', label: 'SPA' },
  { value: 'GROCERY', label: 'GROCERY' },
  { value: 'MARKETPLACE', label: 'MARKETPLACE' },
  { value: 'SERVICES', label: 'SERVICES' },
  { value: 'RIDES', label: 'RIDES' },
  { value: 'TAXI', label: 'TAXI' },
  { value: 'DELIVERY', label: 'DELIVERY BOY' },
];

type UnifiedAccountStatus = 'active' | 'blocked' | 'pending' | 'rejected' | 'more_docs';

interface CustomerListRow {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  countryCode: string;
  countryName: string;
  countryFlag: string;
  dialCode: string;
  currencyCode: string;
  cityName: string;
  photoUrl: string;
  accountBalance: number;
  bankDetails: {
    bankName: string;
    accountTitle: string;
    accountNumber: string;
  };
  mobilePaymentDetails: {
    jazzcash: string;
    easypaisa: string;
    paypal: string;
    bankTransfer: string;
  };
  totalOrders: number;
  totalSpent: number;
  status: UnifiedAccountStatus;
  autoVerified?: boolean;
  rejectReason?: string;
  idNumber?: string;
  idExpiryDate?: string;
  profilePhoto?: string;
  idFrontPhoto?: string;
  idBackPhoto?: string;
  passportPhoto?: string;
  drivingLicenseOrVisaPhoto?: string;
  selfiePhoto?: string;
  documents?: CustomerAccount['documents'];
  otpVerified?: boolean;
  source?: string;
  joinDate: string;
  rawOverride?: AdminUserOverride;
}

interface PartnerListRow {
  id: string;
  idAccountNumber: string;
  idNumber?: string;
  fullName: string;
  mobile: string;
  email: string;
  countryCode: string;
  countryName: string;
  countryFlag: string;
  dialCode: string;
  currencyCode: string;
  cityName: string;
  areaName: string;
  partnerType: PartnerCategoryTag;
  photoUrl: string;
  accountBalance: number;
  bankDetails: {
    bankName: string;
    accountTitle: string;
    accountNumber: string;
  };
  mobilePaymentDetails: {
    jazzcash: string;
    easypaisa: string;
    paypal: string;
    bankTransfer: string;
  };
  totalJobs: number;
  totalEarning: number;
  status: UnifiedAccountStatus;
  autoVerified?: boolean;
  rejectReason?: string;
  rawProvider: AdminProviderRecord;
}

interface AdminSectionUsersPartnersHubProps {
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  customers: CustomerAccount[];
  partners: PartnerAccount[];
  onNotify: (msg: string) => void;
}

function getStatusBadgeMeta(status: UnifiedAccountStatus): { label: string; badgeClass: string } {
  switch (status) {
    case 'active':
      return {
        label: 'Active',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      };
    case 'blocked':
      return {
        label: 'Blocked',
        badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
      };
    case 'rejected':
      return {
        label: 'Rejected',
        badgeClass: 'bg-red-100 text-red-900 border-red-300',
      };
    case 'more_docs':
      return {
        label: 'More Docs',
        badgeClass: 'bg-blue-100 text-blue-900 border-blue-300',
      };
    case 'pending':
    default:
      return {
        label: 'Pending',
        badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
      };
  }
}

function extractMobilePaymentMap(
  method?: string,
  number?: string,
  applePay?: string
): { jazzcash: string; easypaisa: string; paypal: string; bankTransfer: string } {
  const m = (method || '').trim().toLowerCase();
  const n = (number || '').trim();
  const ap = (applePay || '').trim();

  const res = {
    jazzcash: '',
    easypaisa: '',
    paypal: '',
    bankTransfer: '',
  };

  if (n) {
    if (m.includes('jazz')) res.jazzcash = n;
    else if (m.includes('easy')) res.easypaisa = n;
    else if (m.includes('paypal')) res.paypal = n;
    else if (m.includes('bank') || m.includes('transfer') || m.includes('iban')) {
      res.bankTransfer = n;
    } else if (m) {
      // Preserve other named mobile wallets under Bank Transfer / Mobile Pay display safely
      res.bankTransfer = `${method}: ${n}`;
    } else {
      res.bankTransfer = n;
    }
  }

  if (ap && !res.paypal && m.includes('paypal')) {
    res.paypal = ap;
  }

  return res;
}

function formatMobilePaymentBadges(mp: {
  jazzcash: string;
  easypaisa: string;
  paypal: string;
  bankTransfer: string;
}): Array<{ label: string; value: string }> {
  const list: Array<{ label: string; value: string }> = [];
  if (mp.jazzcash) list.push({ label: 'JazzCash', value: mp.jazzcash });
  if (mp.easypaisa) list.push({ label: 'EasyPaisa', value: mp.easypaisa });
  if (mp.paypal) list.push({ label: 'PayPal', value: mp.paypal });
  if (mp.bankTransfer) list.push({ label: 'Bank Transfer', value: mp.bankTransfer });
  return list;
}

export function AdminSectionUsersPartnersHub({
  panel,
  activeStaff,
  customers,
  partners,
  onNotify,
}: AdminSectionUsersPartnersHubProps) {
  const mapsConfig = useGoogleMapsClientConfig();
  const finance = useServiceFinance();
  const auto6hEnabled = useAutoApproveDocs6Hours();

  const canBlock = hasAdminPermission(activeStaff, 'canBlockUnblock') || activeStaff.role === 'super_admin';
  const canVerify =
    hasAdminPermission(activeStaff, 'canVerifyDocuments') || activeStaff.role === 'super_admin';

  // Two top tabs
  const [activeSubTab, setActiveSubTab] = useState<'customers' | 'partners'>('customers');

  // Shared Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [cityFilter, setCityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | UnifiedAccountStatus>('ALL');
  const [partnerTypeFilter, setPartnerTypeFilter] = useState<'ALL' | PartnerCategoryTag>('ALL');
  const [customersPage, setCustomersPage] = useState(1);
  const [partnersPage, setPartnersPage] = useState(1);

  useEffect(() => {
    setCustomersPage(1);
    setPartnersPage(1);
  }, [searchQuery, countryFilter, cityFilter, statusFilter, partnerTypeFilter, activeSubTab]);

  // Modals: Full Photo, Reject Reason, View Full Details
  const [photoPreviewModal, setPhotoPreviewModal] = useState<{
    title: string;
    subtitle: string;
    src: string;
    storagePath?: string;
    docKey?: string;
    serviceId?: string;
  } | null>(null);
  const [photoZoomIdx, setPhotoZoomIdx] = useState(2); // 0:50%, 1:75%, 2:100%, 3:125%, 4:150%, 5:200%, 6:250%
  const [lightboxImgError, setLightboxImgError] = useState(false);

  const [rejectModalTarget, setRejectModalTarget] = useState<{
    kind: 'customer' | 'partner';
    id: string;
    name: string;
    customerRow?: CustomerListRow;
    partnerRow?: PartnerListRow;
  } | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const [detailModalTarget, setDetailModalTarget] = useState<{
    kind: 'customer' | 'partner';
    id: string;
  } | null>(null);

  const [moreDocsModalTarget, setMoreDocsModalTarget] = useState<PartnerListRow | null>(null);
  const [moreDocsNoteInput, setMoreDocsNoteInput] = useState('');
  const [moreDocsError, setMoreDocsError] = useState<string | null>(null);
  const [confirmDeleteCustomerId, setConfirmDeleteCustomerId] = useState<string | null>(null);

  useEffect(() => {
    setPhotoZoomIdx(2);
    setLightboxImgError(false);
  }, [photoPreviewModal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (photoPreviewModal) setPhotoPreviewModal(null);
        else if (rejectModalTarget) setRejectModalTarget(null);
        else if (moreDocsModalTarget) setMoreDocsModalTarget(null);
        else if (detailModalTarget) setDetailModalTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photoPreviewModal, rejectModalTarget, moreDocsModalTarget, detailModalTarget]);

  // Build unified CUSTOMER rows without dropping any old data
  const customerRows = useMemo<CustomerListRow[]>(() => {
    const byId = new Map<string, CustomerListRow>();

    const mapCustomerApprovalToUnified = (
      status?: CustomerApprovalStatus
    ): UnifiedAccountStatus | undefined => {
      if (status === 'approved') return 'active';
      if (status === 'pending') return 'pending';
      if (status === 'rejected') return 'rejected';
      if (status === 'blocked') return 'blocked';
      return undefined;
    };

    const toRow = (
      id: string,
      name: string,
      mobile: string,
      email: string,
      rawCountryCode: string | undefined,
      rawCity: string | undefined,
      photoUrl: string,
      createdAt: string,
      ov?: AdminUserOverride,
      rawApprovalStatus?: CustomerApprovalStatus,
      rawRejectReason?: string,
      rawCustomer?: CustomerAccount
    ): CustomerListRow => {
      const cc = resolveRecordCountryCode({
        countryCode: ov?.countryCode ?? rawCountryCode,
        city: ov?.city ?? rawCity,
        mobile: ov?.contactOverride ?? mobile,
      });
      const countryMeta = resolveCountryMeta({
        countryCode: cc,
        city: ov?.city ?? rawCity,
        phone: ov?.contactOverride ?? mobile,
      });
      const cityName =
        (rawCustomer?.city && rawCustomer.city.trim()) ||
        (ov?.city && ov.city.trim()) ||
        (rawCity && rawCity.trim() && rawCity.toUpperCase() !== cc ? rawCity.trim() : '') ||
        (cc === 'PK' ? 'Lahore' : cc === 'AE' ? 'Dubai' : countryMeta?.name || 'City N/A');

      const custPhoneDigits = String(ov?.contactOverride || mobile || '').replace(/\D/g, '');
      const custNameLower = name.trim().toLowerCase();
      let liveOrdCount = 0;
      let liveSpent = 0;
      for (const ord of finance.orders) {
        const ordPhoneDigits = String(ord.customerPhone || '').replace(/\D/g, '');
        const ordNameLower = String(ord.customerName || '').trim().toLowerCase();
        const matchPhone =
          custPhoneDigits.length >= 6 &&
          ordPhoneDigits.length >= 6 &&
          (ordPhoneDigits.endsWith(custPhoneDigits.slice(-7)) ||
            custPhoneDigits.endsWith(ordPhoneDigits.slice(-7)));
        const matchName =
          custNameLower.length >= 3 && ordNameLower === custNameLower && !ordPhoneDigits;
        if (matchPhone || matchName) {
          liveOrdCount += 1;
          if (ord.bookingStatus !== 'cancelled') {
            liveSpent += Number(ord.amount || 0);
          }
        }
      }

      const serverWalletTotal =
        Number(rawCustomer?.walletBalance ?? 0) + Number(rawCustomer?.bonusBalance ?? 0);
      const resolvedBalance =
        ov && typeof ov.walletBalance === 'number' && ov.walletBalance > 0
          ? ov.walletBalance
          : serverWalletTotal;

      const accountStatus = mapCustomerApprovalToUnified(rawApprovalStatus);
      const resolvedStatus: UnifiedAccountStatus =
        ov?.accountStatus ?? (ov?.blocked ? 'blocked' : accountStatus ?? 'active');

      return {
        id,
        fullName: name,
        mobile: formatPhoneWithCountryCode(ov?.contactOverride || mobile || '', countryMeta.code) || '—',
        email: ov?.email || email || '—',
        countryCode: countryMeta.code,
        countryName: countryMeta.name,
        countryFlag: countryMeta.flag,
        dialCode: countryMeta.dialCode,
        currencyCode: countryMeta.currency,
        cityName,
        photoUrl: ov?.photoUrl || photoUrl || '',
        accountBalance: resolvedBalance,
        bankDetails: {
          bankName: ov?.bankDetails?.bankName || '',
          accountTitle: ov?.bankDetails?.accountTitle || '',
          accountNumber: ov?.bankDetails?.accountNumber || ov?.bankDetails?.iban || '',
        },
        mobilePaymentDetails: {
          jazzcash: ov?.mobilePaymentDetails?.jazzcash || '',
          easypaisa: ov?.mobilePaymentDetails?.easypaisa || '',
          paypal: ov?.mobilePaymentDetails?.paypal || '',
          bankTransfer: ov?.mobilePaymentDetails?.bankTransfer || '',
        },
        totalOrders: Math.max(
          Number(ov?.ordersCount ?? 0),
          Number(rawCustomer?.ordersCount ?? 0),
          liveOrdCount
        ),
        totalSpent: Math.max(
          Number(ov?.totalSpent ?? 0),
          Number(rawCustomer?.totalSpent ?? 0),
          Number(liveSpent.toFixed(2))
        ),
        status: resolvedStatus,
        autoVerified:
          resolvedStatus === 'active'
            ? Boolean(ov?.autoVerified ?? rawCustomer?.autoVerified)
            : false,
        rejectReason: ov?.rejectReason || rawRejectReason,
        idNumber: rawCustomer?.idNumber,
        idExpiryDate: rawCustomer?.idExpiryDate,
        profilePhoto: rawCustomer?.documents?.profile_photo || rawCustomer?.profilePhoto?.url || ov?.photoUrl || photoUrl,
        idFrontPhoto: rawCustomer?.documents?.emirates_id_front || rawCustomer?.idFrontPhoto?.url,
        idBackPhoto: rawCustomer?.documents?.emirates_id_back || rawCustomer?.idBackPhoto?.url,
        passportPhoto: rawCustomer?.documents?.passport_photo || rawCustomer?.passportPhoto?.url,
        drivingLicenseOrVisaPhoto: rawCustomer?.documents?.driving_license_or_visa || rawCustomer?.drivingLicenseOrVisaPhoto?.url,
        selfiePhoto: rawCustomer?.documents?.live_selfie || rawCustomer?.selfiePhoto?.url,
        documents: rawCustomer?.documents,
        otpVerified: rawCustomer?.otpVerified,
        source: rawCustomer?.source,
        joinDate: createdAt.slice(0, 10),
        rawOverride: ov,
      };
    };

    customers.forEach((c) => {
      const ov = panel.userOverrides[c.id];
      const resolvedEmail =
        (ov?.email && ov.email.trim()) ||
        (c.email && c.email.trim()) ||
        '';
      byId.set(
        c.id,
        toRow(
          c.id,
          c.name,
          c.mobile,
          resolvedEmail,
          c.countryCode,
          c.city || ov?.city,
          c.photoUrl ?? '',
          c.createdAt,
          ov,
          c.approvalStatus,
          c.rejectReason,
          c
        )
      );
    });

    Object.values(panel.userOverrides).forEach((ov) => {
      if (!byId.has(ov.userId)) {
        const inferredName =
          ov.bankDetails?.accountTitle ||
          (ov.userId === 'demo-user-pk'
            ? 'Ali Raza'
            : ov.userId === 'demo-user-1'
              ? 'Fatima Zahra'
              : ov.email?.split('@')[0] || ov.userId);
        byId.set(
          ov.userId,
          toRow(
            ov.userId,
            inferredName,
            ov.contactOverride || (ov.userId.startsWith('demo-user') ? '+971 50 881 2045' : '—'),
            ov.email || '',
            ov.countryCode,
            ov.city,
            ov.photoUrl,
            '2026-10-14',
            ov
          )
        );
      }
    });

    return Array.from(byId.values());
  }, [customers, panel.userOverrides, finance.orders]);

  // Build unified PARTNER rows merging panel.providers + registered partners
  const partnerRows = useMemo<PartnerListRow[]>(() => {
    const partnerById = new Map(partners.map((pt) => [pt.id, pt]));
    const existingIds = new Set(panel.providers.map((p) => p.id));
    const extras: AdminProviderRecord[] = partners
      .filter((pt) => !existingIds.has(pt.id))
      .map((pt) => buildProviderRecordFromPartnerAccount(pt));

    const mergedProviders = panel.providers.map((prov) => {
      const accountMatch = partnerById.get(prov.id);
      if (!accountMatch) return prov;
      const mergedRp =
        accountMatch.registrationProfile || prov.registrationProfile
          ? {
              ...(prov.registrationProfile || {}),
              ...(accountMatch.registrationProfile || {}),
              documentStatuses: {
                ...(prov.registrationProfile?.documentStatuses || {}),
                ...(accountMatch.registrationProfile?.documentStatuses || {}),
              },
            }
          : undefined;
      return {
        ...prov,
        ...(typeof accountMatch.autoVerified === 'boolean'
          ? { autoVerified: accountMatch.autoVerified }
          : {}),
        ...(accountMatch.photoUrl && isDummyOrMissingPhotoUrl(prov.photoUrl)
          ? { photoUrl: accountMatch.photoUrl }
          : {}),
        ...(accountMatch.photoFilePath && !prov.photoFilePath
          ? { photoFilePath: accountMatch.photoFilePath }
          : {}),
        ...(mergedRp ? { registrationProfile: mergedRp as AdminProviderRecord['registrationProfile'] } : {}),
      };
    });

    const allProviders = [...mergedProviders, ...extras];

    return allProviders.map((prov) => {
      const cc = resolveRecordCountryCode({
        countryCode: prov.countryCode,
        city: prov.city,
        area: prov.area,
        mobile: prov.contactNumber,
      });
      const countryMeta = resolveCountryMeta({
        countryCode: cc,
        city: prov.city,
        area: prov.area,
        phone: prov.contactNumber,
      });
      const regBank = prov.registrationProfile?.bankDetails;
      const mp = extractMobilePaymentMap(
        prov.registrationProfile?.mobilePaymentMethod,
        prov.registrationProfile?.mobilePaymentNumber,
        prov.registrationProfile?.applePayAccount
      );

      const mappedStatus: UnifiedAccountStatus =
        prov.status === 'approved'
          ? 'active'
          : prov.status === 'blocked' || prov.status === 'suspended'
            ? 'blocked'
            : prov.status === 'rejected'
              ? 'rejected'
              : prov.status === 'more_docs_requested'
                ? 'more_docs'
                : 'pending';

      const resolvedPartnerType: PartnerCategoryTag =
        prov.originalServiceId === 'taxi' || prov.registrationProfile?.taxiDetails
          ? 'TAXI'
          : SERVICE_TO_PARTNER_TYPE[prov.serviceId] || 'SERVICES';

      const savedBankFallback = (prov.registrationProfile?.savedPayoutAccounts || []).find(
        (a) => a.type === 'Bank Account' && a.isDefault
      ) || (prov.registrationProfile?.savedPayoutAccounts || []).find((a) => a.type === 'Bank Account');
      const bankNameDisplay = regBank?.bankName || savedBankFallback?.bankName || '';
      const bankTitleDisplay = regBank?.accountHolderName || savedBankFallback?.holderName || '';
      const bankNumDisplay =
        regBank?.accountNumber || regBank?.iban || savedBankFallback?.accountNumber || '';

      const acctMatch = partnerById.get(prov.id);
      const partnerIdNum = (
        prov.registrationProfile?.idNumber ||
        acctMatch?.registrationProfile?.idNumber ||
        acctMatch?.vehicleDetails?.idNumber ||
        ''
      ).trim();
      const idAcctInfo = resolvePartnerIdAccountInfo({
        partnerId: prov.id,
        idAccountNumber: prov.idAccountNumber || acctMatch?.idAccountNumber,
        idNumber: partnerIdNum,
        serviceId: prov.originalServiceId || prov.serviceId,
        countryCode: countryMeta.code,
      });

      return {
        id: prov.id,
        idAccountNumber: idAcctInfo.idAccountNumber,
        idNumber: partnerIdNum || undefined,
        fullName: prov.name,
        mobile: formatPhoneWithCountryCode(prov.contactNumber || '', countryMeta.code) || '—',
        email: prov.email || '—',
        countryCode: countryMeta.code,
        countryName: countryMeta.name,
        countryFlag: countryMeta.flag,
        dialCode: countryMeta.dialCode,
        currencyCode: countryMeta.currency,
        cityName: prov.city || '—',
        areaName: prov.area || '',
        partnerType: resolvedPartnerType,
        photoUrl: prov.photoFilePath || prov.photoUrl || '',
        accountBalance: Number(prov.pendingPayout ?? 0),
        bankDetails: {
          bankName: bankNameDisplay,
          accountTitle: bankTitleDisplay,
          accountNumber: bankNumDisplay,
        },
        mobilePaymentDetails: mp,
        totalJobs: Number(prov.totalJobs ?? 0),
        totalEarning: Number(prov.totalEarning ?? 0),
        status: mappedStatus,
        autoVerified: mappedStatus === 'active' ? Boolean(prov.autoVerified) : false,
        rejectReason: prov.rejectReason,
        rawProvider: prov,
      };
    });
  }, [panel.providers, partners]);

  // All 195+ countries available for selection, merged with masterCountries & record countries
  const countryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const source = activeSubTab === 'customers' ? customerRows : partnerRows;
    source.forEach((row) => {
      const code = row.countryCode.toUpperCase();
      counts.set(code, (counts.get(code) ?? 0) + 1);
    });
    return counts;
  }, [activeSubTab, customerRows, partnerRows]);

  const availableCountries = useMemo(() => {
    const map = new Map<string, { code: string; name: string; flag: string }>();
    for (const c of ALL_COUNTRIES) {
      const code = c.code.toUpperCase();
      map.set(code, { code, name: c.name, flag: c.flag });
    }
    for (const mc of panel.masterCountries || []) {
      const code = mc.code.trim().toUpperCase();
      if (!code || code === 'ALL' || map.has(code)) continue;
      const iso = findCountryByCode(code);
      map.set(code, {
        code,
        name: mc.name || iso?.name || code,
        flag: mc.flag || iso?.flag || '🌍',
      });
    }
    const source = activeSubTab === 'customers' ? customerRows : partnerRows;
    source.forEach((row) => {
      const code = row.countryCode.toUpperCase();
      if (code && code !== 'ALL' && !map.has(code)) {
        map.set(code, {
          code,
          name: row.countryName,
          flag: row.countryFlag,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [activeSubTab, customerRows, partnerRows, panel.masterCountries]);

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    const source = activeSubTab === 'customers' ? customerRows : partnerRows;
    source.forEach((row) => {
      if (countryFilter !== 'ALL' && row.countryCode !== countryFilter) return;
      if (row.cityName && row.cityName !== '—') set.add(row.cityName);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeSubTab, customerRows, partnerRows, countryFilter]);

  useEffect(() => {
    if (cityFilter !== 'ALL' && !availableCities.includes(cityFilter)) {
      setCityFilter('ALL');
    }
  }, [availableCities, cityFilter]);

  const pendingCustomersCount = useMemo(
    () => customerRows.filter((r) => r.status === 'pending').length,
    [customerRows]
  );

  const pendingPartnersCount = useMemo(
    () => partnerRows.filter((r) => r.status === 'pending' || r.status === 'more_docs').length,
    [partnerRows]
  );

  const partnerServiceIconCards = useMemo(() => {
    const iconMeta: Array<{
      type: 'ALL' | PartnerCategoryTag;
      label: string;
      icon: string;
      accent: string;
    }> = [
      { type: 'ALL', label: 'All Services', icon: 'apps', accent: 'bg-slate-800 text-white' },
      { type: 'EATS', label: 'Smart Eats', icon: 'restaurant', accent: 'bg-orange-500 text-white' },
      { type: 'SPA', label: 'SPA Center', icon: 'spa', accent: 'bg-pink-500 text-white' },
      { type: 'GROCERY', label: 'MART', icon: 'shopping_cart', accent: 'bg-emerald-600 text-white' },
      { type: 'SERVICES', label: 'Home Service', icon: 'home_repair_service', accent: 'bg-blue-600 text-white' },
      { type: 'RIDES', label: 'Smart Drive', icon: 'directions_car', accent: 'bg-indigo-600 text-white' },
      { type: 'TAXI', label: 'Taxi Service', icon: 'local_taxi', accent: 'bg-amber-500 text-slate-950' },
      { type: 'MARKETPLACE', label: 'Marketplace', icon: 'storefront', accent: 'bg-purple-600 text-white' },
    ];
    return iconMeta.map((m) => {
      const matching =
        m.type === 'ALL' ? partnerRows : partnerRows.filter((p) => p.partnerType === m.type);
      const pending = matching.filter(
        (p) => p.status === 'pending' || p.status === 'more_docs'
      ).length;
      return { ...m, total: matching.length, pending };
    });
  }, [partnerRows]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customerRows
      .filter((row) => {
        if (countryFilter !== 'ALL' && row.countryCode !== countryFilter) return false;
        if (cityFilter !== 'ALL' && row.cityName.toLowerCase() !== cityFilter.toLowerCase()) {
          return false;
        }
        if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
        if (!q) return true;
        return (
          row.fullName.toLowerCase().includes(q) ||
          row.id.toLowerCase().includes(q) ||
          row.mobile.toLowerCase().includes(q) ||
          row.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const score = (st: UnifiedAccountStatus) => (st === 'pending' ? 0 : st === 'rejected' ? 1 : 2);
        return score(a.status) - score(b.status);
      });
  }, [customerRows, searchQuery, countryFilter, cityFilter, statusFilter]);

  const filteredPartners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return partnerRows
      .filter((row) => {
        if (countryFilter !== 'ALL' && row.countryCode !== countryFilter) return false;
        if (cityFilter !== 'ALL' && row.cityName.toLowerCase() !== cityFilter.toLowerCase()) {
          return false;
        }
        if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
        if (partnerTypeFilter !== 'ALL' && row.partnerType !== partnerTypeFilter) return false;
        if (!q) return true;
        return (
          row.fullName.toLowerCase().includes(q) ||
          row.id.toLowerCase().includes(q) ||
          row.idAccountNumber.toLowerCase().includes(q) ||
          (row.idNumber || '').toLowerCase().includes(q) ||
          row.mobile.toLowerCase().includes(q) ||
          row.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const score = (st: UnifiedAccountStatus) =>
          st === 'pending' ? 0 : st === 'more_docs' ? 1 : st === 'rejected' ? 2 : 3;
        return score(a.status) - score(b.status);
      });
  }, [partnerRows, searchQuery, countryFilter, cityFilter, statusFilter, partnerTypeFilter]);

  // Actions: Customer Accept / Block / Unblock / Reject
  const updateCustomerAccountStatus = (
    row: CustomerListRow,
    nextStatus: UnifiedAccountStatus,
    reason?: string
  ) => {
    const nextRejectReason =
      nextStatus === 'rejected' || nextStatus === 'blocked'
        ? reason || (nextStatus === 'rejected' ? 'Rejected by Admin' : row.rejectReason || '')
        : '';

    updateSuperAdminState((prev) => {
      const existing: AdminUserOverride = prev.userOverrides[row.id] ?? {
        userId: row.id,
        email: row.email,
        city: row.cityName,
        countryCode: row.countryCode,
        photoUrl: row.photoUrl,
        contactOverride: row.mobile,
        blocked: false,
        walletBalance: row.accountBalance,
        ordersCount: row.totalOrders,
        totalSpent: row.totalSpent,
        cancelCount: 0,
        promoHistory: [],
      };
      return {
        ...prev,
        userOverrides: {
          ...prev.userOverrides,
          [row.id]: {
            ...existing,
            blocked: nextStatus === 'blocked' || nextStatus === 'rejected',
            accountStatus: nextStatus,
            autoVerified: false,
            rejectReason: nextRejectReason,
          },
        },
      };
    });

    const mappedCustomerStatus: CustomerApprovalStatus =
      nextStatus === 'active'
        ? 'approved'
        : nextStatus === 'blocked'
          ? 'blocked'
          : nextStatus === 'rejected'
            ? 'rejected'
            : 'pending';

    updateCustomerAccountFromAdmin(row.id, {
      approvalStatus: mappedCustomerStatus,
      autoVerified: false,
      rejectReason: nextRejectReason,
    });

    void patchCustomerApprovalOnServer({
      customerId: row.id,
      approvalStatus: mappedCustomerStatus,
      rejectionReason: nextRejectReason || undefined,
    });

    if (nextStatus === 'blocked' || nextStatus === 'rejected') {
      const sess = getAuthSession();
      if (sess.activeRole === 'customer' && sess.customer?.id === row.id) {
        clearAuthSession();
      }
    }
  };

  const deleteCustomerAccount = (row: CustomerListRow) => {
    removeCustomerAccountById(row.id);
    updateSuperAdminState((prev) => {
      const nextOverrides = { ...prev.userOverrides };
      delete nextOverrides[row.id];
      return { ...prev, userOverrides: nextOverrides };
    });
    const sess = getAuthSession();
    if (sess.activeRole === 'customer' && sess.customer?.id === row.id) {
      clearAuthSession();
    }
    if (detailModalTarget?.kind === 'customer' && detailModalTarget.id === row.id) {
      setDetailModalTarget(null);
    }
    setConfirmDeleteCustomerId(null);
    void deleteCustomerAccountOnServer(row.id);
    onNotify(`Customer "${row.fullName}" deleted permanently.`);
  };

  // Actions: Partner Accept / Ask Docs / Block / Unblock / Reject
  const updatePartnerAccountStatus = (
    row: PartnerListRow,
    nextAdminStatus: AdminProviderRecord['status'],
    reason?: string,
    moreDocsNote?: string
  ) => {
    const prov = row.rawProvider;
    const promoWindow = createSevenDayWindow();
    const shouldStampPromo =
      nextAdminStatus === 'approved' &&
      (prov.status !== 'approved' || !prov.approvedAt || !prov.featuredUntil);
    const promoPatch = shouldStampPromo
      ? {
          createdAt: prov.createdAt || promoWindow.createdAt,
          approvedAt: promoWindow.approvedAt,
          featuredUntil: promoWindow.featuredUntil,
        }
      : {};
    updateSuperAdminState((prev) => {
      const exists = prev.providers.some((p) => p.id === prov.id);
      const patch: Partial<AdminProviderRecord> = {
        status: nextAdminStatus,
        autoVerified: false,
        rejectReason: nextAdminStatus === 'rejected' ? reason || 'Rejected by Admin' : undefined,
        moreDocsRequestNote:
          nextAdminStatus === 'more_docs_requested' ? moreDocsNote || '' : undefined,
        requestedDocs:
          nextAdminStatus === 'more_docs_requested' && moreDocsNote ? [moreDocsNote] : undefined,
        online: nextAdminStatus === 'approved' ? prov.online : false,
        ...promoPatch,
      };
      const nextList = exists
        ? prev.providers.map((p) => (p.id === prov.id ? { ...p, ...patch } : p))
        : [...prev.providers, { ...prov, ...patch }];
      return { ...prev, providers: nextList };
    });
    updatePartnerAccountFromAdmin(prov.id, {
      approvalStatus: nextAdminStatus,
      autoVerified: false,
      rejectReason: nextAdminStatus === 'rejected' ? reason || 'Rejected by Admin' : '',
      ...(nextAdminStatus === 'more_docs_requested' && moreDocsNote
        ? { moreDocsRequestNote: moreDocsNote, requestedDocs: [moreDocsNote] }
        : nextAdminStatus === 'approved'
          ? { moreDocsRequestNote: '', requestedDocs: [] }
          : {}),
      ...(shouldStampPromo
        ? {
            approvedAt: promoWindow.approvedAt,
            featuredUntil: promoWindow.featuredUntil,
          }
        : {}),
    });
    void patchPartnerApprovalOnServer({
      partnerId: prov.id,
      approvalStatus: nextAdminStatus,
      rejectReason: nextAdminStatus === 'rejected' ? reason || 'Rejected by Admin' : undefined,
      moreDocsRequestNote:
        nextAdminStatus === 'more_docs_requested' ? moreDocsNote || '' : undefined,
      requestedDocs:
        nextAdminStatus === 'more_docs_requested' && moreDocsNote ? [moreDocsNote] : undefined,
    });
  };

  const handleOpenRejectModal = (
    target:
      | { kind: 'customer'; row: CustomerListRow }
      | { kind: 'partner'; row: PartnerListRow }
  ) => {
    setRejectError(null);
    setRejectReasonInput(
      target.kind === 'customer'
        ? target.row.rejectReason || ''
        : target.row.rejectReason || ''
    );
    if (target.kind === 'customer') {
      setRejectModalTarget({
        kind: 'customer',
        id: target.row.id,
        name: target.row.fullName,
        customerRow: target.row,
      });
    } else {
      setRejectModalTarget({
        kind: 'partner',
        id: target.row.id,
        name: target.row.fullName,
        partnerRow: target.row,
      });
    }
  };

  const handleConfirmReject = () => {
    if (!rejectModalTarget) return;
    const reason = rejectReasonInput.trim();
    if (!reason) {
      setRejectError('Please write a rejection reason first.');
      return;
    }
    if (rejectModalTarget.kind === 'customer' && rejectModalTarget.customerRow) {
      updateCustomerAccountStatus(rejectModalTarget.customerRow, 'rejected', reason);
      onNotify(`Customer "${rejectModalTarget.name}" marked Rejected (${reason}).`);
    } else if (rejectModalTarget.kind === 'partner' && rejectModalTarget.partnerRow) {
      updatePartnerAccountStatus(rejectModalTarget.partnerRow, 'rejected', reason);
      onNotify(`Partner "${rejectModalTarget.name}" marked Rejected (${reason}).`);
    }
    setRejectModalTarget(null);
    setRejectReasonInput('');
    setRejectError(null);
  };

  const activeDetailCustomer = useMemo(
    () =>
      detailModalTarget?.kind === 'customer'
        ? customerRows.find((c) => c.id === detailModalTarget.id) || null
        : null,
    [detailModalTarget, customerRows]
  );

  const activeDetailPartner = useMemo(
    () =>
      detailModalTarget?.kind === 'partner'
        ? partnerRows.find((p) => p.id === detailModalTarget.id) || null
        : null,
    [detailModalTarget, partnerRows]
  );

  return (
    <div className="space-y-4">
      {/* Header + Top 2 Separate Tabs */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">
              Users Management - Customer and Partner
            </h2>
            <p className="text-xs text-slate-600">
              Full customer &amp; partner accounts directory with banking, mobile payment methods, balances, and instant status controls
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <button
              type="button"
              disabled={!canVerify}
              onClick={() => {
                const next = !auto6hEnabled;
                setAutoApproveDocs6HoursEnabled(next);
                onNotify(
                  next
                    ? '6-Hour Auto-Approve Docs ON — Pending Customer & Partner documents auto-approve after 6 hours.'
                    : '6-Hour Auto-Approve Docs OFF — Manual approval required.'
                );
              }}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer disabled:opacity-50 ${
                auto6hEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-900'
              }`}
            >
              ⏱️ 6h Auto-Approve: {auto6hEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              disabled={!canVerify}
              onClick={async () => {
                const res = await runSixHourAutoApproveSweepNow({ forceIncludeRecent: true });
                onNotify(
                  res.totalApproved > 0
                    ? `Auto-approved ${res.totalApproved} pending account(s) & documents ✅`
                    : 'All pending Customer & Partner documents checked (0 pending remaining).'
                );
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-900 text-amber-300 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
            >
              Auto-Approve All Docs Now
            </button>
            <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200">
              Customers: {customerRows.length}
            </span>
            {pendingCustomersCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveSubTab('customers');
                  setStatusFilter('pending');
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 cursor-pointer"
              >
                Pending Customers: {pendingCustomersCount}
              </button>
            )}
            <span className="px-2.5 py-1 rounded-lg bg-orange-50 text-orange-800 border border-orange-200">
              Partners: {partnerRows.length}
            </span>
            {pendingPartnersCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveSubTab('partners');
                  setStatusFilter('pending');
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 cursor-pointer"
              >
                Pending Partners: {pendingPartnersCount}
              </button>
            )}
          </div>
        </div>

        {/* 2 Separate Tabs on Top */}
        <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveSubTab('customers')}
            className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-extrabold transition-colors cursor-pointer touch-manipulation flex items-center justify-center gap-2 ${
              activeSubTab === 'customers'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-transparent text-slate-700 hover:bg-white'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">person</span>
            <span>CUSTOMER LIST ({filteredCustomers.length})</span>
            {pendingCustomersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-none">
                {pendingCustomersCount} Pending
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('partners')}
            className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-extrabold transition-colors cursor-pointer touch-manipulation flex items-center justify-center gap-2 ${
              activeSubTab === 'partners'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'bg-transparent text-slate-700 hover:bg-white'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">storefront</span>
            <span>PARTNER LIST ({filteredPartners.length})</span>
            {pendingPartnersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-none">
                {pendingPartnersCount} Pending
              </span>
            )}
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="sm:col-span-2 lg:col-span-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Name, ID Account, Partner ID, ID Card, or Mobile..."
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by Country"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-bold text-slate-900 cursor-pointer"
          >
            <option value="ALL">All Countries ({availableCountries.length})</option>
            {availableCountries.map((c) => {
              const cnt = countryCounts.get(c.code) ?? 0;
              return (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name}
                  {cnt > 0 ? ` (${cnt})` : ''}
                </option>
              );
            })}
          </select>

          <select
            aria-label="Filter by City"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-bold text-slate-900 cursor-pointer"
          >
            <option value="ALL">All Cities</option>
            {availableCities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | UnifiedAccountStatus)
            }
            className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-bold text-slate-900 cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="more_docs">More Docs Requested</option>
            <option value="blocked">Blocked</option>
            <option value="rejected">Rejected</option>
          </select>

          {activeSubTab === 'partners' ? (
            <select
              aria-label="Filter by Partner Type"
              value={partnerTypeFilter}
              onChange={(e) =>
                setPartnerTypeFilter(e.target.value as 'ALL' | PartnerCategoryTag)
              }
              className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-bold text-slate-900 cursor-pointer"
            >
              {PARTNER_TYPE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCountryFilter('ALL');
                setCityFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 font-bold cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      </section>

      {/* ==================== TAB 1: CUSTOMER LIST ==================== */}
      {activeSubTab === 'customers' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-bold">
            <span className="text-slate-600">Quick Status:</span>
            {(
              [
                { id: 'ALL', label: `All (${customerRows.length})` },
                { id: 'pending', label: `Pending Approval (${pendingCustomersCount})` },
                {
                  id: 'active',
                  label: `Active (${customerRows.filter((r) => r.status === 'active').length})`,
                },
                {
                  id: 'rejected',
                  label: `Rejected (${customerRows.filter((r) => r.status === 'rejected').length})`,
                },
                {
                  id: 'blocked',
                  label: `Blocked (${customerRows.filter((r) => r.status === 'blocked').length})`,
                },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                  statusFilter === pill.id
                    ? pill.id === 'pending'
                      ? 'bg-amber-500 text-slate-950 border-amber-600'
                      : 'bg-blue-600 text-white border-blue-700'
                    : pill.id === 'pending' && pendingCustomersCount > 0
                      ? 'bg-amber-50 text-amber-900 border-amber-300'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {filteredCustomers.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-600">
              No customers match your search or filter criteria.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {filteredCustomers
                .slice(
                  (Math.min(customersPage, Math.max(1, Math.ceil(filteredCustomers.length / 20))) - 1) * 20,
                  Math.min(customersPage, Math.max(1, Math.ceil(filteredCustomers.length / 20))) * 20
                )
                .map((cust) => {
                const statusMeta = getStatusBadgeMeta(cust.status);
                const mobilePayList = formatMobilePaymentBadges(cust.mobilePaymentDetails);
                const hasBank =
                  cust.bankDetails.bankName ||
                  cust.bankDetails.accountTitle ||
                  cust.bankDetails.accountNumber;

                return (
                  <article
                    key={cust.id}
                    className={`rounded-2xl bg-white border shadow-sm p-4 space-y-3 ${
                      cust.status === 'pending'
                        ? 'border-amber-400 ring-2 ring-amber-200/70'
                        : 'border-slate-200'
                    }`}
                  >
                    {/* Top Identity Row */}
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoPreviewModal({
                            title: cust.fullName,
                            subtitle: `Customer ID: ${cust.id} · ${cust.countryFlag} ${cust.countryName}`,
                            src: cust.photoUrl,
                            docKey: 'profile_photo',
                            serviceId: 'customer',
                          })
                        }
                        title="Click to view full size photo"
                        className="w-16 h-16 rounded-xl overflow-hidden border-2 border-slate-300 hover:border-blue-500 bg-slate-100 shrink-0 cursor-pointer transition-transform hover:scale-105"
                      >
                        <ResilientImage
                          src={cust.photoUrl}
                          alt={cust.fullName}
                          className="w-full h-full object-cover"
                          fallbackIcon="person"
                          fallbackGradient="from-blue-600 to-slate-800"
                        />
                      </button>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-extrabold text-slate-950 truncate">
                            {cust.fullName}
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {cust.status === 'active' && cust.autoVerified && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-0.5">
                                <span className="material-symbols-outlined text-[12px]">verified</span>
                                <span>Auto Verified</span>
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                        </div>
                        <div className="text-[11px] font-mono font-bold text-blue-700 break-all">
                          Customer ID: {cust.id}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-700 font-semibold">
                          <span>📱 {cust.mobile}</span>
                          {cust.email && cust.email !== 'customer@smartchoice.ae' && (
                            <span className="truncate">✉️ {cust.email}</span>
                          )}
                          {cust.otpVerified && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold">
                              OTP Verified ✓
                            </span>
                          )}
                          {cust.source && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-extrabold uppercase">
                              {cust.source}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <CountryFlagBadge
                              code={cust.countryCode}
                              flag={cust.countryFlag}
                              name={cust.countryName}
                              size={14}
                            />
                            <span>
                              {cust.countryName} ({cust.countryCode} {cust.dialCode} · {cust.currencyCode})
                            </span>
                          </span>
                          <span>🏙️ {cust.cityName}</span>
                          {cust.idNumber && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-800 font-mono text-[10px] font-bold">
                              🪪 ID: {cust.idNumber}
                            </span>
                          )}
                        </div>
                        {(cust.status === 'rejected' || cust.status === 'blocked') && cust.rejectReason && (
                          <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                            Reject Reason: {cust.rejectReason}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Metrics Row: Account Balance, Total Orders, Total Spent */}
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
                        <div className="text-[10px] font-bold text-emerald-700 uppercase">
                          Account Balance
                        </div>
                        <div className="text-sm font-black text-emerald-900">
                          {formatAmountForCountry(cust.accountBalance, cust.currencyCode)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                        <div className="text-[10px] font-bold text-slate-600 uppercase">
                          Total Orders
                        </div>
                        <div className="text-sm font-black text-slate-950">
                          {cust.totalOrders}
                        </div>
                      </div>
                      <div className="rounded-xl bg-blue-50 border border-blue-200 p-2.5">
                        <div className="text-[10px] font-bold text-blue-700 uppercase">
                          Total Spent
                        </div>
                        <div className="text-sm font-black text-blue-900">
                          {formatAmountForCountry(cust.totalSpent, cust.currencyCode)}
                        </div>
                      </div>
                    </div>

                    {/* Bank & Mobile Payment Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                      <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-2.5 space-y-1">
                        <div className="font-extrabold text-slate-900">
                          🏦 Bank Account Details
                        </div>
                        {hasBank ? (
                          <div className="space-y-0.5 text-slate-700">
                            <div>
                              <span className="font-semibold">Bank Name:</span>{' '}
                              {cust.bankDetails.bankName || '—'}
                            </div>
                            <div>
                              <span className="font-semibold">Account Title:</span>{' '}
                              {cust.bankDetails.accountTitle || '—'}
                            </div>
                            <div className="font-mono break-all">
                              <span className="font-sans font-semibold">Account No:</span>{' '}
                              {cust.bankDetails.accountNumber || '—'}
                            </div>
                          </div>
                        ) : (
                          <div className="text-slate-500">Not added</div>
                        )}
                      </div>

                      <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-2.5 space-y-1">
                        <div className="font-extrabold text-slate-900">
                          📲 Mobile Payment Details
                        </div>
                        {mobilePayList.length > 0 ? (
                          <div className="space-y-0.5 text-slate-700">
                            {mobilePayList.map((mp) => (
                              <div key={mp.label} className="break-all">
                                <span className="font-bold text-slate-900">{mp.label}:</span>{' '}
                                <span className="font-mono">{mp.value}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-slate-500">Not added</div>
                        )}
                      </div>
                    </div>

                    {/* Buttons: Accept, Reject, Block, Unblock, View Full Details */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                      <ActionButton
                        variant="approve"
                        size="xs"
                        disabled={!canVerify || cust.status === 'active'}
                        onClick={() => {
                          updateCustomerAccountStatus(cust, 'active');
                          onNotify(`Customer "${cust.fullName}" Accepted & Active ✅`);
                        }}
                      >
                        Accept
                      </ActionButton>
                      <ActionButton
                        variant="reject"
                        size="xs"
                        disabled={!canVerify}
                        flashSuccess={false}
                        onClick={() => handleOpenRejectModal({ kind: 'customer', row: cust })}
                      >
                        Reject
                      </ActionButton>
                      <ActionButton
                        variant="block"
                        size="xs"
                        disabled={!canBlock || cust.status === 'blocked'}
                        onClick={() => {
                          updateCustomerAccountStatus(cust, 'blocked');
                          onNotify(`Customer "${cust.fullName}" Blocked immediately.`);
                        }}
                      >
                        Block
                      </ActionButton>
                      <ActionButton
                        variant="add"
                        size="xs"
                        disabled={!canBlock || cust.status !== 'blocked'}
                        onClick={() => {
                          updateCustomerAccountStatus(cust, 'active');
                          onNotify(`Customer "${cust.fullName}" Unblocked & Active ✅`);
                        }}
                      >
                        Unblock
                      </ActionButton>
                      {confirmDeleteCustomerId === cust.id ? (
                        <>
                          <ActionButton
                            variant="delete"
                            size="xs"
                            disabled={!canBlock}
                            flashSuccess={false}
                            onClick={() => deleteCustomerAccount(cust)}
                          >
                            Confirm Delete
                          </ActionButton>
                          <ActionButton
                            variant="back"
                            size="xs"
                            flashSuccess={false}
                            onClick={() => setConfirmDeleteCustomerId(null)}
                          >
                            Cancel
                          </ActionButton>
                        </>
                      ) : (
                        <ActionButton
                          variant="delete"
                          size="xs"
                          disabled={!canBlock}
                          flashSuccess={false}
                          onClick={() => setConfirmDeleteCustomerId(cust.id)}
                        >
                          Delete
                        </ActionButton>
                      )}
                      <ActionButton
                        variant="view"
                        size="xs"
                        className="ml-auto"
                        flashSuccess={false}
                        onClick={() => setDetailModalTarget({ kind: 'customer', id: cust.id })}
                      >
                        View Full Details
                      </ActionButton>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <AdminPaginationBar
            page={Math.min(customersPage, Math.max(1, Math.ceil(filteredCustomers.length / 20)))}
            totalItems={filteredCustomers.length}
            pageSize={20}
            itemLabel="customers"
            onPageChange={setCustomersPage}
          />
        </section>
      )}

      {/* ==================== TAB 2: PARTNER LIST ==================== */}
      {activeSubTab === 'partners' && (
        <section className="space-y-3">
          {/* Clickable Service Icons Selector (Open any service's partners directly) */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-extrabold text-slate-900">
              <span>Select Service Icon to Open Service Partners &amp; Approvals:</span>
              {partnerTypeFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setPartnerTypeFilter('ALL')}
                  className="text-blue-600 hover:underline cursor-pointer"
                >
                  Show All Services
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {partnerServiceIconCards.map((card) => {
                const isSelected = partnerTypeFilter === card.type;
                return (
                  <button
                    key={card.type}
                    type="button"
                    onClick={() => setPartnerTypeFilter(card.type)}
                    className={`rounded-xl p-2.5 border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                      isSelected
                        ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-200 shadow-sm'
                        : 'border-slate-200 bg-slate-50 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${card.accent}`}
                      >
                        <span className="material-symbols-outlined text-[18px]">{card.icon}</span>
                      </div>
                      {card.pending > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-none">
                          {card.pending}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-extrabold text-slate-950 truncate">
                      {card.label}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-600">
                      {card.total} {card.total === 1 ? 'Partner' : 'Partners'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {filteredPartners.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-600">
              No partners match your search or filter criteria.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {filteredPartners
                .slice(
                  (Math.min(partnersPage, Math.max(1, Math.ceil(filteredPartners.length / 20))) - 1) * 20,
                  Math.min(partnersPage, Math.max(1, Math.ceil(filteredPartners.length / 20))) * 20
                )
                .map((pt) => {
                const statusMeta = getStatusBadgeMeta(pt.status);
                const mobilePayList = formatMobilePaymentBadges(pt.mobilePaymentDetails);
                const hasBank =
                  pt.bankDetails.bankName ||
                  pt.bankDetails.accountTitle ||
                  pt.bankDetails.accountNumber;

                return (
                  <article
                    key={pt.id}
                    onClick={() => setDetailModalTarget({ kind: 'partner', id: pt.id })}
                    className="rounded-2xl bg-white border border-slate-200 hover:border-orange-400 hover:shadow-md shadow-sm p-4 space-y-3 cursor-pointer transition-all"
                    title="Click to open Partner Profile & Uploaded Documents"
                  >
                    {/* Top Identity Row */}
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPhotoPreviewModal({
                            title: pt.fullName,
                            subtitle: `Partner ID: ${pt.id} · ${pt.partnerType} · ${pt.countryFlag} ${pt.countryName}`,
                            src: pt.photoUrl,
                          });
                        }}
                        title="Click to view full size photo"
                        className="w-16 h-16 rounded-xl overflow-hidden border-2 border-slate-300 hover:border-orange-500 bg-slate-100 shrink-0 cursor-pointer transition-transform hover:scale-105"
                      >
                        <ResilientImage
                          src={pt.photoUrl}
                          alt={pt.fullName}
                          className="w-full h-full object-cover"
                          fallbackIcon="storefront"
                          fallbackGradient="from-orange-500 to-slate-800"
                        />
                      </button>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <h3 className="text-sm font-extrabold text-slate-950 truncate">
                            {pt.fullName}
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 text-[10px] font-black uppercase">
                              {pt.partnerType}
                            </span>
                            {pt.status === 'active' && pt.autoVerified && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-0.5">
                                <span className="material-symbols-outlined text-[12px]">verified</span>
                                <span>Auto Verified</span>
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-bold break-all">
                          <span className="px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 font-black">
                            ID Account: {pt.idAccountNumber}
                          </span>
                          <span className="text-orange-700">
                            Partner ID: {pt.id}
                          </span>
                          {pt.idNumber && (
                            <span className="text-slate-700">· ID Card: {pt.idNumber}</span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-700 font-semibold">
                          <span>📱 {pt.mobile}</span>
                          <span className="inline-flex items-center gap-1">
                            <CountryFlagBadge
                              code={pt.countryCode}
                              flag={pt.countryFlag}
                              name={pt.countryName}
                              size={14}
                            />
                            <span>
                              {pt.countryName} ({pt.countryCode} {pt.dialCode} · {pt.currencyCode})
                            </span>
                          </span>
                          <span>🏙️ {pt.cityName}</span>
                        </div>
                        {pt.status === 'rejected' && pt.rejectReason && (
                          <div className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                            Reject Reason: {pt.rejectReason}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Metrics Row: Account Balance, Total Jobs, Total Earning */}
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5">
                        <div className="text-[10px] font-bold text-amber-800 uppercase">
                          Account Balance
                        </div>
                        <div className="text-sm font-black text-amber-950">
                          {formatAmountForCountry(pt.accountBalance, pt.currencyCode)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                        <div className="text-[10px] font-bold text-slate-600 uppercase">
                          Total Jobs
                        </div>
                        <div className="text-sm font-black text-slate-950">{pt.totalJobs}</div>
                      </div>
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
                        <div className="text-[10px] font-bold text-emerald-700 uppercase">
                          Total Earning
                        </div>
                        <div className="text-sm font-black text-emerald-900">
                          {formatAmountForCountry(pt.totalEarning, pt.currencyCode)}
                        </div>
                      </div>
                    </div>

                    {/* Bank & Mobile Payment Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                      <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-2.5 space-y-1">
                        <div className="font-extrabold text-slate-900">
                          🏦 Bank Account Details
                        </div>
                        {hasBank ? (
                          <div className="space-y-0.5 text-slate-700">
                            <div>
                              <span className="font-semibold">Bank Name:</span>{' '}
                              {pt.bankDetails.bankName || '—'}
                            </div>
                            <div>
                              <span className="font-semibold">Account Title:</span>{' '}
                              {pt.bankDetails.accountTitle || '—'}
                            </div>
                            <div className="font-mono break-all">
                              <span className="font-sans font-semibold">Account No:</span>{' '}
                              {pt.bankDetails.accountNumber || '—'}
                            </div>
                          </div>
                        ) : (
                          <div className="text-slate-500">Not added</div>
                        )}
                      </div>

                      <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-2.5 space-y-1">
                        <div className="font-extrabold text-slate-900">
                          📲 Mobile Payment Details
                        </div>
                        {mobilePayList.length > 0 ? (
                          <div className="space-y-0.5 text-slate-700">
                            {mobilePayList.map((mp) => (
                              <div key={mp.label} className="break-all">
                                <span className="font-bold text-slate-900">{mp.label}:</span>{' '}
                                <span className="font-mono">{mp.value}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-slate-500">Not added</div>
                        )}
                      </div>
                    </div>

                    {/* Buttons: Accept, Ask Docs, Reject, Block, Unblock, View Profile & Docs */}
                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ActionButton
                        variant="approve"
                        size="xs"
                        disabled={!canVerify || pt.status === 'active'}
                        onClick={() => {
                          updatePartnerAccountStatus(pt, 'approved');
                          onNotify(
                            `Partner "${pt.fullName}" Approved! SMS & Email sent: Your Account Is Active`
                          );
                        }}
                      >
                        Approve
                      </ActionButton>
                      <ActionButton
                        variant="edit"
                        size="xs"
                        disabled={!canVerify}
                        flashSuccess={false}
                        onClick={() => {
                          setMoreDocsError(null);
                          setMoreDocsNoteInput(pt.rawProvider.moreDocsRequestNote || '');
                          setMoreDocsModalTarget(pt);
                        }}
                      >
                        Ask Docs
                      </ActionButton>
                      <ActionButton
                        variant="reject"
                        size="xs"
                        disabled={!canVerify}
                        flashSuccess={false}
                        onClick={() => handleOpenRejectModal({ kind: 'partner', row: pt })}
                      >
                        Reject
                      </ActionButton>
                      <ActionButton
                        variant="block"
                        size="xs"
                        disabled={!canBlock || pt.status === 'blocked'}
                        onClick={() => {
                          updatePartnerAccountStatus(pt, 'blocked');
                          onNotify(`Partner "${pt.fullName}" Blocked immediately.`);
                        }}
                      >
                        Block
                      </ActionButton>
                      <ActionButton
                        variant="add"
                        size="xs"
                        disabled={!canBlock || pt.status !== 'blocked'}
                        onClick={() => {
                          updatePartnerAccountStatus(pt, 'approved');
                          onNotify(`Partner "${pt.fullName}" Unblocked & Active ✅`);
                        }}
                      >
                        Unblock
                      </ActionButton>
                      <ActionButton
                        variant="view"
                        size="xs"
                        className="ml-auto"
                        flashSuccess={false}
                        onClick={() => setDetailModalTarget({ kind: 'partner', id: pt.id })}
                      >
                        View Profile &amp; Docs
                      </ActionButton>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <AdminPaginationBar
            page={Math.min(partnersPage, Math.max(1, Math.ceil(filteredPartners.length / 20)))}
            totalItems={filteredPartners.length}
            pageSize={20}
            itemLabel="partners"
            onPageChange={setPartnersPage}
          />
        </section>
      )}

      {/* ==================== MODAL 1: FULL-SIZE PHOTO LIGHTBOX WITH ZOOM ==================== */}
      {photoPreviewModal && (() => {
        const ZOOM_PRESETS = [
          { label: '50%', imgCls: 'max-h-[40vh] max-w-[50%]' },
          { label: '75%', imgCls: 'max-h-[55vh] max-w-[75%]' },
          { label: '100%', imgCls: 'max-h-[68vh] max-w-full' },
          { label: '125%', imgCls: 'w-[125%] max-w-none' },
          { label: '150%', imgCls: 'w-[150%] max-w-none' },
          { label: '200%', imgCls: 'w-[200%] max-w-none' },
          { label: '250%', imgCls: 'w-[250%] max-w-none' },
        ];
        const activeZoom = ZOOM_PRESETS[photoZoomIdx] || ZOOM_PRESETS[2];
        const fallbackDocSrc = getServiceDefaultFallbackPhoto(
          photoPreviewModal.serviceId ||
            (activeDetailCustomer ? 'customer' : activeDetailPartner?.rawProvider.serviceId || 'drive'),
          photoPreviewModal.docKey
        );
        const normalizedModalSrc = normalizeDocPhotoUrl(
          photoPreviewModal.src,
          photoPreviewModal.serviceId ||
            (activeDetailCustomer ? 'customer' : activeDetailPartner?.rawProvider.serviceId || 'drive')
        );
        const resolvedLightboxSrc =
          !lightboxImgError &&
          normalizedModalSrc &&
          !isDummyOrMissingPhotoUrl(normalizedModalSrc)
            ? normalizedModalSrc
            : fallbackDocSrc;
        const hasValidSrc = Boolean(resolvedLightboxSrc);

        return (
          <div
            className="fixed inset-0 z-[150] bg-slate-950/88 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setPhotoPreviewModal(null)}
          >
            <div
              className="w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-slate-50">
                <div className="min-w-0">
                  <h4 className="text-sm font-extrabold text-slate-950 truncate">
                    {photoPreviewModal.title}
                  </h4>
                  <p className="text-[11px] text-slate-600 truncate">
                    {photoPreviewModal.subtitle}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={photoZoomIdx <= 0}
                    onClick={() => setPhotoZoomIdx((z) => Math.max(0, z - 1))}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-900 text-xs font-extrabold cursor-pointer disabled:opacity-40"
                    title="Zoom Out"
                  >
                    − Zoom Out
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoZoomIdx(2)}
                    className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-900 text-xs font-mono font-bold cursor-pointer"
                    title="Reset Zoom to 100%"
                  >
                    {activeZoom.label}
                  </button>
                  <button
                    type="button"
                    disabled={photoZoomIdx >= ZOOM_PRESETS.length - 1}
                    onClick={() => setPhotoZoomIdx((z) => Math.min(ZOOM_PRESETS.length - 1, z + 1))}
                    className="px-2.5 py-1 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-black text-xs font-extrabold cursor-pointer disabled:opacity-40"
                    title="Zoom In"
                  >
                    + Zoom In
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!hasValidSrc) return;
                      const safeName = `${photoPreviewModal.title || 'document'}`
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '_')
                        .replace(/^_+|_+$/g, '');
                      const extMatch = resolvedLightboxSrc.match(/\.(png|webp|jpeg|jpg|pdf)(?:[?#]|$)/i);
                      const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
                      const filename = `${safeName}.${ext}`;
                      try {
                        const resp = await fetch(resolvedLightboxSrc);
                        if (resp.ok) {
                          const blob = await resp.blob();
                          const objUrl = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = objUrl;
                          a.download = filename;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
                          onNotify(`Downloaded ${filename}`);
                          return;
                        }
                      } catch {
                        // fallback anchor below
                      }
                      const a = document.createElement('a');
                      a.href = resolvedLightboxSrc;
                      a.download = filename;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      onNotify(`Downloading ${filename}`);
                    }}
                    disabled={!hasValidSrc}
                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[14px]">download</span>
                    <span>Download Document</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoPreviewModal(null)}
                    className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer ml-1"
                  >
                    Close
                  </button>
                </div>
              </div>
              <div className="bg-slate-950 flex-1 flex items-center justify-center max-h-[75vh] overflow-auto p-4">
                <img
                  src={resolvedLightboxSrc}
                  alt={photoPreviewModal.title}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (!lightboxImgError) {
                      setLightboxImgError(true);
                      e.currentTarget.src = fallbackDocSrc;
                    }
                  }}
                  className={`${activeZoom.imgCls} object-contain rounded-xl shadow-lg transition-all`}
                />
              </div>
              {photoPreviewModal.storagePath && (
                <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 text-[11px] font-mono text-slate-600 break-all">
                  Firebase Storage: {photoPreviewModal.storagePath}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ==================== MODAL 2: REJECT WITH REASON ==================== */}
      {rejectModalTarget && (
        <div
          className="fixed inset-0 z-[145] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRejectModalTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h4 className="text-base font-extrabold text-slate-950">
                Reject {rejectModalTarget.kind === 'customer' ? 'Customer' : 'Partner'} Account
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                {rejectModalTarget.name} (ID: {rejectModalTarget.id})
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 block">
                Rejection Reason *
              </label>
              <textarea
                rows={3}
                value={rejectReasonInput}
                onChange={(e) => {
                  setRejectReasonInput(e.target.value);
                  if (rejectError) setRejectError(null);
                }}
                placeholder="Write clear rejection reason (e.g. Invalid ID, Unverified mobile, Policy violation)..."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-none"
              />
              {rejectError && (
                <p className="text-xs font-bold text-red-600">{rejectError}</p>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Incomplete profile details',
                'Invalid bank/payment info',
                'Unverified phone or ID',
                'Policy violation',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setRejectReasonInput(preset);
                    setRejectError(null);
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[10px] font-bold text-slate-800 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <ActionButton
                variant="back"
                size="sm"
                flashSuccess={false}
                onClick={() => setRejectModalTarget(null)}
              >
                Cancel
              </ActionButton>
              <ActionButton
                variant="reject"
                size="sm"
                flashSuccess={false}
                onClick={handleConfirmReject}
              >
                Confirm Reject
              </ActionButton>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 3: VIEW FULL DETAILS ==================== */}
      {(activeDetailCustomer || activeDetailPartner) && (
        <div
          className="fixed inset-0 z-[140] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setDetailModalTarget(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {activeDetailCustomer && (() => {
              const c = activeDetailCustomer;
              const statusMeta = getStatusBadgeMeta(c.status);
              const mobilePayList = formatMobilePaymentBadges(c.mobilePaymentDetails);
              return (
                <>
                  <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoPreviewModal({
                            title: c.fullName,
                            subtitle: `Customer ID: ${c.id}`,
                            src: c.photoUrl,
                          })
                        }
                        className="w-20 h-20 rounded-xl overflow-hidden border-2 border-blue-400 shrink-0 cursor-pointer"
                      >
                        <ResilientImage
                          src={c.photoUrl}
                          alt={c.fullName}
                          className="w-full h-full object-cover"
                          fallbackIcon="person"
                          fallbackGradient="from-blue-600 to-slate-800"
                        />
                      </button>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-extrabold text-slate-950">
                            {c.fullName}
                          </h4>
                          {c.status === 'active' && c.autoVerified && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-0.5">
                              <span className="material-symbols-outlined text-[12px]">verified</span>
                              <span>Auto Verified</span>
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <div className="text-xs font-mono font-bold text-blue-700 break-all">
                          Customer ID: {c.id}
                        </div>
                        <div className="text-xs text-slate-600">
                          Joined: {c.joinDate} · Email: {c.email}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailModalTarget(null)}
                      className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      Close
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                      <div className="font-extrabold text-slate-900">Profile &amp; Location</div>
                      <div><strong>Full Name:</strong> {c.fullName}</div>
                      <div><strong>Email:</strong> {c.email}</div>
                      <div><strong>Mobile Number:</strong> {c.mobile} {c.otpVerified ? '(OTP Verified ✓)' : ''}</div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <strong>Country:</strong>
                        <CountryFlagBadge
                          code={c.countryCode}
                          flag={c.countryFlag}
                          name={c.countryName}
                          size={14}
                        />
                        <span>{c.countryName} ({c.countryCode} {c.dialCode} · {c.currencyCode})</span>
                      </div>
                      <div><strong>City Name:</strong> {c.cityName}</div>
                      {c.source && (
                        <div><strong>Source:</strong> {c.source.toUpperCase()}</div>
                      )}
                      <div><strong>Account Status:</strong> {statusMeta.label}</div>
                      {c.status === 'rejected' && c.rejectReason && (
                        <div className="text-red-700 font-bold">
                          <strong>Rejection Reason:</strong> {c.rejectReason}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                      <div className="font-extrabold text-slate-900">Wallet &amp; Order Summary</div>
                      <div>
                        <strong>Account Balance:</strong>{' '}
                        <span className="text-emerald-700 font-black">
                          {formatAmountForCountry(c.accountBalance, c.currencyCode)}
                        </span>
                      </div>
                      <div><strong>Total Orders:</strong> {c.totalOrders}</div>
                      <div>
                        <strong>Total Spent:</strong>{' '}
                        <span className="text-blue-700 font-black">
                          {formatAmountForCountry(c.totalSpent, c.currencyCode)}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-1">
                      <div className="font-extrabold text-slate-900">Bank Account Details</div>
                      <div><strong>Bank Name:</strong> {c.bankDetails.bankName || 'Not added'}</div>
                      <div><strong>Account Title:</strong> {c.bankDetails.accountTitle || 'Not added'}</div>
                      <div className="font-mono break-all">
                        <strong className="font-sans">Account Number:</strong>{' '}
                        {c.bankDetails.accountNumber || 'Not added'}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-1">
                      <div className="font-extrabold text-slate-900">Mobile Payment Details</div>
                      {mobilePayList.length > 0 ? (
                        mobilePayList.map((mp) => (
                          <div key={mp.label} className="break-all">
                            <strong>{mp.label}:</strong>{' '}
                            <span className="font-mono">{mp.value}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-slate-500">
                          No JazzCash, EasyPaisa, PayPal, or Bank Transfer added.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ==================== ALL 6 CUSTOMER KYC DOCUMENTS ==================== */}
                  {(c.idNumber || c.idExpiryDate) && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      {c.idNumber && (
                        <span>
                          <strong>ID / CNIC Number:</strong>{' '}
                          <span className="font-mono text-slate-800">{c.idNumber}</span>
                        </span>
                      )}
                      {c.idExpiryDate && (
                        <span>
                          <strong>ID Expiry:</strong>{' '}
                          <span className="text-slate-800">{c.idExpiryDate}</span>
                        </span>
                      )}
                    </div>
                  )}
                  <PartnerDocumentsSection
                    partnerId={c.id}
                    partnerName={c.fullName}
                    serviceId="customer"
                    registrationProfile={{
                      role: 'customer',
                      serviceId: 'customer',
                      fullName: c.fullName,
                      mobile: c.mobile,
                      email: c.email,
                      countryCode: c.countryCode,
                      countryName: c.countryName,
                      city: c.cityName,
                      area: '',
                      businessName: c.fullName,
                      idNumber: c.idNumber || '',
                      idExpiryDate: c.idExpiryDate || '',
                      profilePhoto: c.profilePhoto
                        ? { url: c.profilePhoto, fileName: 'profile.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: c.profilePhoto }
                        : undefined,
                      idFrontPhoto: c.idFrontPhoto
                        ? { url: c.idFrontPhoto, fileName: 'id_front.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: c.idFrontPhoto }
                        : undefined,
                      idBackPhoto: c.idBackPhoto
                        ? { url: c.idBackPhoto, fileName: 'id_back.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: c.idBackPhoto }
                        : undefined,
                      passportPhoto: c.passportPhoto
                        ? { url: c.passportPhoto, fileName: 'passport.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: c.passportPhoto }
                        : undefined,
                      drivingLicenseOrVisaPhoto: c.drivingLicenseOrVisaPhoto
                        ? { url: c.drivingLicenseOrVisaPhoto, fileName: 'visa_or_license.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: c.drivingLicenseOrVisaPhoto }
                        : undefined,
                      selfiePhoto: c.selfiePhoto
                        ? { url: c.selfiePhoto, fileName: 'selfie.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: c.selfiePhoto }
                        : undefined,
                    } as unknown as PartnerRegistrationProfile}
                    fallbackPhotoUrl={c.profilePhoto || c.photoUrl}
                    canVerify={canVerify}
                    onNotify={onNotify}
                    onOpenFullSizePhoto={(payload) =>
                      setPhotoPreviewModal({
                        title: payload.title,
                        subtitle: payload.subtitle || '',
                        src: payload.src,
                        storagePath: payload.storagePath,
                        docKey: payload.docKey,
                      })
                    }
                  />

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                    <ActionButton
                      variant="approve"
                      size="sm"
                      disabled={!canVerify || c.status === 'active'}
                      onClick={() => {
                        updateCustomerAccountStatus(c, 'active');
                        onNotify(`Customer "${c.fullName}" Accepted & Active ✅`);
                      }}
                    >
                      Accept
                    </ActionButton>
                    <ActionButton
                      variant="reject"
                      size="sm"
                      disabled={!canVerify}
                      flashSuccess={false}
                      onClick={() => handleOpenRejectModal({ kind: 'customer', row: c })}
                    >
                      Reject
                    </ActionButton>
                    <ActionButton
                      variant="block"
                      size="sm"
                      disabled={!canBlock || c.status === 'blocked'}
                      onClick={() => {
                        updateCustomerAccountStatus(c, 'blocked');
                        onNotify(`Customer "${c.fullName}" Blocked immediately.`);
                      }}
                    >
                      Block
                    </ActionButton>
                    <ActionButton
                      variant="add"
                      size="sm"
                      disabled={!canBlock || c.status !== 'blocked'}
                      onClick={() => {
                        updateCustomerAccountStatus(c, 'active');
                        onNotify(`Customer "${c.fullName}" Unblocked & Active ✅`);
                      }}
                    >
                      Unblock
                    </ActionButton>
                    {confirmDeleteCustomerId === c.id ? (
                      <>
                        <ActionButton
                          variant="delete"
                          size="sm"
                          disabled={!canBlock}
                          flashSuccess={false}
                          onClick={() => deleteCustomerAccount(c)}
                        >
                          Confirm Delete
                        </ActionButton>
                        <ActionButton
                          variant="back"
                          size="sm"
                          flashSuccess={false}
                          onClick={() => setConfirmDeleteCustomerId(null)}
                        >
                          Cancel
                        </ActionButton>
                      </>
                    ) : (
                      <ActionButton
                        variant="delete"
                        size="sm"
                        disabled={!canBlock}
                        flashSuccess={false}
                        onClick={() => setConfirmDeleteCustomerId(c.id)}
                      >
                        Delete
                      </ActionButton>
                    )}
                  </div>
                </>
              );
            })()}

            {activeDetailPartner && (() => {
              const p = activeDetailPartner;
              const statusMeta = getStatusBadgeMeta(p.status);
              const mobilePayList = formatMobilePaymentBadges(p.mobilePaymentDetails);
              return (
                <>
                  <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoPreviewModal({
                            title: p.fullName,
                            subtitle: `Partner ID: ${p.id} · ${p.partnerType}`,
                            src: p.photoUrl,
                          })
                        }
                        className="w-20 h-20 rounded-xl overflow-hidden border-2 border-orange-400 shrink-0 cursor-pointer"
                      >
                        <ResilientImage
                          src={p.photoUrl}
                          alt={p.fullName}
                          className="w-full h-full object-cover"
                          fallbackIcon="storefront"
                          fallbackGradient="from-orange-500 to-slate-800"
                        />
                      </button>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-extrabold text-slate-950">
                            {p.fullName}
                          </h4>
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 text-[10px] font-black uppercase">
                            {p.partnerType}
                          </span>
                          {p.status === 'active' && p.autoVerified && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-0.5">
                              <span className="material-symbols-outlined text-[12px]">verified</span>
                              <span>Auto Verified</span>
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono font-bold break-all">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-black">
                            ID Account: {p.idAccountNumber}
                          </span>
                          <span className="text-orange-700">
                            Partner ID: {p.id}
                          </span>
                          {p.idNumber && (
                            <span className="text-slate-700">· ID Card: {p.idNumber}</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600">
                          Email: {p.email} {p.areaName ? `· Area: ${p.areaName}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailModalTarget(null)}
                      className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      Close
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                      <div className="font-extrabold text-slate-900">Partner Profile</div>
                      <div><strong>Full Name:</strong> {p.fullName}</div>
                      <div><strong>Partner Type:</strong> {p.partnerType}</div>
                      <div><strong>Mobile Number:</strong> {p.mobile}</div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <strong>Country:</strong>
                        <CountryFlagBadge
                          code={p.countryCode}
                          flag={p.countryFlag}
                          name={p.countryName}
                          size={14}
                        />
                        <span>{p.countryName} ({p.countryCode} {p.dialCode} · {p.currencyCode})</span>
                      </div>
                      <div><strong>City Name:</strong> {p.cityName}</div>
                      <div><strong>Account Status:</strong> {statusMeta.label}</div>
                      {p.status === 'rejected' && p.rejectReason && (
                        <div className="text-red-700 font-bold">
                          <strong>Rejection Reason:</strong> {p.rejectReason}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                      <div className="font-extrabold text-slate-900">Earnings &amp; Jobs</div>
                      <div>
                        <strong>Account Balance:</strong>{' '}
                        <span className="text-amber-800 font-black">
                          {formatAmountForCountry(p.accountBalance, p.currencyCode)}
                        </span>
                      </div>
                      <div><strong>Total Jobs:</strong> {p.totalJobs}</div>
                      <div>
                        <strong>Total Earning:</strong>{' '}
                        <span className="text-emerald-700 font-black">
                          {formatAmountForCountry(p.totalEarning, p.currencyCode)}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-1">
                      <div className="font-extrabold text-slate-900">
                        Bank Account Details (For Withdrawal)
                      </div>
                      <div><strong>Bank Name:</strong> {p.bankDetails.bankName || 'Not added'}</div>
                      <div><strong>Account Title:</strong> {p.bankDetails.accountTitle || 'Not added'}</div>
                      <div className="font-mono break-all">
                        <strong className="font-sans">Account / IBAN:</strong>{' '}
                        {p.bankDetails.accountNumber || 'Not added'}
                      </div>
                      {Array.isArray(p.rawProvider.registrationProfile?.savedPayoutAccounts) &&
                        p.rawProvider.registrationProfile.savedPayoutAccounts.length > 0 && (
                          <div className="pt-1.5 mt-1.5 border-t border-slate-200 space-y-1">
                            <div className="text-[10px] font-extrabold uppercase text-slate-600">
                              Saved Withdraw Accounts ({p.rawProvider.registrationProfile.savedPayoutAccounts.length})
                            </div>
                            {p.rawProvider.registrationProfile.savedPayoutAccounts.map((sa) => (
                              <div key={sa.id} className="text-[11px] bg-white border border-slate-200 rounded px-2 py-1">
                                <strong>{sa.bankName}</strong> ({sa.holderName}) ·{' '}
                                <span className="font-mono">{sa.accountNumber || sa.mobileNumber || '—'}</span>
                                {sa.isDefault ? ' [Default]' : ''}
                              </div>
                            ))}
                          </div>
                        )}
                    </div>

                    <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-1">
                      <div className="font-extrabold text-slate-900">Mobile Payment Details</div>
                      {mobilePayList.length > 0 ? (
                        mobilePayList.map((mp) => (
                          <div key={mp.label} className="break-all">
                            <strong>{mp.label}:</strong>{' '}
                            <span className="font-mono">{mp.value}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-slate-500">
                          No JazzCash, EasyPaisa, PayPal, or Bank Transfer added.
                        </div>
                      )}
                    </div>
                  </div>

                  {(() => {
                    const rp = p.rawProvider.registrationProfile;
                    const coords = resolveEntityCoords({
                      lat: p.rawProvider.lat,
                      lng: p.rawProvider.lng,
                      liveLocation: rp?.liveLocation,
                      mapPin: rp?.mapPin,
                      countryCode: p.countryCode || rp?.countryCode,
                      countryName: p.countryName || rp?.countryName,
                      city: p.cityName || rp?.city,
                      area: p.rawProvider.area || rp?.area,
                    });
                    return (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span>Live Google Map Location ({p.partnerType})</span>
                        </div>
                        <LocationPinCard
                          apiKey={mapsConfig.apiKey}
                          quotaExceeded={mapsConfig.quotaExceeded}
                          lat={coords.lat}
                          lng={coords.lng}
                          title={p.fullName}
                          address={
                            [p.rawProvider.area || rp?.area, p.cityName, p.countryName]
                              .filter(Boolean)
                              .join(', ') || p.countryName
                          }
                          region={p.countryCode || 'AE'}
                          heightClass="h-44"
                        />
                      </div>
                    );
                  })()}

                  {/* ==================== UNIFIED UPLOADED DOCUMENTS - PHOTOS SECTION ==================== */}
                  <PartnerDocumentsSection
                    partnerId={p.id}
                    partnerName={p.fullName}
                    serviceId={p.rawProvider.originalServiceId || p.rawProvider.serviceId}
                    registrationProfile={p.rawProvider.registrationProfile}
                    providerDocuments={p.rawProvider.documents}
                    fallbackPhotoUrl={p.rawProvider.photoFilePath || p.rawProvider.photoUrl}
                    canVerify={canVerify}
                    onNotify={onNotify}
                    onOpenFullSizePhoto={(payload) =>
                      setPhotoPreviewModal({
                        title: payload.title,
                        subtitle: payload.subtitle || '',
                        src: payload.src,
                        storagePath: payload.storagePath,
                        docKey: payload.docKey,
                      })
                    }
                  />

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                    <ActionButton
                      variant="approve"
                      size="sm"
                      disabled={!canVerify || p.status === 'active'}
                      onClick={() => {
                        updatePartnerAccountStatus(p, 'approved');
                        onNotify(
                          `Partner "${p.fullName}" Approved! SMS & Email sent: Your Account Is Active`
                        );
                      }}
                    >
                      Approve
                    </ActionButton>
                    <ActionButton
                      variant="edit"
                      size="sm"
                      disabled={!canVerify}
                      flashSuccess={false}
                      onClick={() => {
                        setMoreDocsError(null);
                        setMoreDocsNoteInput(p.rawProvider.moreDocsRequestNote || '');
                        setMoreDocsModalTarget(p);
                      }}
                    >
                      Ask For More Document
                    </ActionButton>
                    <ActionButton
                      variant="reject"
                      size="sm"
                      disabled={!canVerify}
                      flashSuccess={false}
                      onClick={() => handleOpenRejectModal({ kind: 'partner', row: p })}
                    >
                      Reject
                    </ActionButton>
                    <ActionButton
                      variant="block"
                      size="sm"
                      disabled={!canBlock || p.status === 'blocked'}
                      onClick={() => {
                        updatePartnerAccountStatus(p, 'blocked');
                        onNotify(`Partner "${p.fullName}" Blocked immediately.`);
                      }}
                    >
                      Block
                    </ActionButton>
                    <ActionButton
                      variant="add"
                      size="sm"
                      disabled={!canBlock || p.status !== 'blocked'}
                      onClick={() => {
                        updatePartnerAccountStatus(p, 'approved');
                        onNotify(`Partner "${p.fullName}" Unblocked & Active ✅`);
                      }}
                    >
                      Unblock
                    </ActionButton>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* ==================== MODAL 4: ASK FOR MORE DOCUMENT ==================== */}
      {moreDocsModalTarget && (
        <div
          className="fixed inset-0 z-[146] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setMoreDocsModalTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h4 className="text-base font-extrabold text-slate-950">
                Ask Partner For More Documents
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                {moreDocsModalTarget.fullName} (ID: {moreDocsModalTarget.id})
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 block">
                Required Document Note *
              </label>
              <textarea
                rows={3}
                value={moreDocsNoteInput}
                onChange={(e) => {
                  setMoreDocsNoteInput(e.target.value);
                  if (moreDocsError) setMoreDocsError(null);
                }}
                placeholder="Write which document needs to be uploaded (e.g. Clearer Trade License photo, Mulkiya Front+Back)..."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              {moreDocsError && (
                <p className="text-xs font-bold text-red-600">{moreDocsError}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Upload clearer ID Front & Back',
                'Upload valid Trade License photo',
                'Upload Mulkiya Front & Back',
                'Upload 3 Spa Center inside photos',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setMoreDocsNoteInput(preset);
                    setMoreDocsError(null);
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[10px] font-bold text-slate-800 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <ActionButton
                variant="back"
                size="sm"
                flashSuccess={false}
                onClick={() => setMoreDocsModalTarget(null)}
              >
                Cancel
              </ActionButton>
              <ActionButton
                variant="edit"
                size="sm"
                flashSuccess={false}
                onClick={() => {
                  const note = moreDocsNoteInput.trim();
                  if (!note) {
                    setMoreDocsError('Please write which additional document is required.');
                    return;
                  }
                  updatePartnerAccountStatus(
                    moreDocsModalTarget,
                    'more_docs_requested',
                    undefined,
                    note
                  );
                  onNotify(
                    `Requested additional documents from "${moreDocsModalTarget.fullName}".`
                  );
                  setMoreDocsModalTarget(null);
                  setMoreDocsNoteInput('');
                  setMoreDocsError(null);
                }}
              >
                Send Document Request
              </ActionButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
