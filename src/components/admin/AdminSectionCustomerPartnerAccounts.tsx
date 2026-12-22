import { useEffect, useMemo, useState } from 'react';
import { findCountryByCode } from '../../data/countriesData';
import {
  clearAuthSession,
  type CustomerAccount,
  type CustomerApprovalStatus,
  getAuthSession,
  type PartnerAccount,
  type PartnerRegistrationProfile,
  rollbackLocalPartnerAccount,
  updateCustomerAccountFromAdmin,
  updatePartnerAccountFromAdmin,
} from '../../utils/authStorage';
import {
  deleteCustomerAccountOnServer,
  deletePartnerAccountOnServer,
  patchCustomerApprovalOnServer,
  patchPartnerApprovalOnServer,
} from '../../utils/realtimeOrderSync';
import { updateFirestoreUserStatusAsAdmin } from '../../firebase';
import { removeCustomerAccountById, removePartnerAccountById } from '../../utils/adminServicesStore';
import {
  type AdminProviderRecord,
  type AdminStaffAccount,
  type AdminUserOverride,
  buildProviderRecordFromPartnerAccount,
  hasAdminPermission,
  resolveRecordCountryCode,
  type SuperAdminPanelState,
  updateSuperAdminState,
} from '../../utils/adminPanelStore';
import { createSevenDayWindow } from '../../utils/newBusinessPromo';
import {
  getServiceDefaultFallbackPhoto,
  isDummyOrMissingPhotoUrl,
  normalizeDocPhotoUrl,
} from '../../utils/partnerDocumentsFirebase';
import { ResilientImage } from '../ResilientImage';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { AdminPaginationBar } from './AdminPaginationBar';
import { PartnerDocumentsSection } from './PartnerDocumentsSection';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { resolvePartnerIdAccountInfo } from '../../utils/partnerIdAccount';

interface AdminSectionCustomerPartnerAccountsProps {
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  customers: CustomerAccount[];
  partners: PartnerAccount[];
  onNotify: (msg: string) => void;
}

type AccountRoleFilter = 'all' | 'customer' | 'partner';
type AccountStatusFilter = 'all' | 'pending' | 'approved' | 'rejected';

interface InlinePhotoItem {
  key: string;
  label: string;
  src: string;
}

interface UnifiedAccountCard {
  uid: string;
  role: 'customer' | 'partner';
  name: string;
  mobile: string;
  email: string;
  countryCode: string;
  countryFlag: string;
  countryName: string;
  countryCurrency: string;
  dialCode: string;
  city: string;
  serviceId: string;
  serviceLabel: string;
  partnerId?: string;
  idAccountNumber?: string;
  idNumber?: string;
  status: 'pending' | 'approved' | 'rejected' | 'blocked';
  rejectReason?: string;
  photoUrl: string;
  createdAt: string;
  walletOrEarningSummary: string;
  rawCustomer?: CustomerAccount;
  rawOverride?: AdminUserOverride;
  rawProvider?: AdminProviderRecord;
  inlinePhotos: InlinePhotoItem[];
}

function formatServiceTitle(serviceId: string, originalServiceId?: string, rp?: PartnerRegistrationProfile): string {
  const s = (originalServiceId || serviceId || '').trim().toLowerCase();
  if (s === 'taxi' || rp?.taxiDetails) return 'Taxi Service';
  if (s === 'delivery' || rp?.deliveryDetails) return 'Delivery Boy';
  if (s === 'eats') return 'Smart Eats';
  if (s === 'mart') return 'MART';
  if (s === 'spa') return 'SPA Center';
  if (s === 'homeservices') return 'Home Service';
  if (s === 'drive') return 'Smart Drive';
  if (s === 'marketplace') return 'Marketplace';
  return s ? s.toUpperCase() : 'Partner';
}

function collectInlinePartnerPhotos(
  prov: AdminProviderRecord
): InlinePhotoItem[] {
  const items: InlinePhotoItem[] = [];
  const seenUrls = new Set<string>();
  const sid = prov.originalServiceId || prov.serviceId || 'drive';

  const pushPhoto = (key: string, label: string, rawUrl?: string) => {
    const clean = normalizeDocPhotoUrl(rawUrl, sid);
    if (!clean || isDummyOrMissingPhotoUrl(clean) || seenUrls.has(clean)) return;
    seenUrls.add(clean);
    items.push({ key, label, src: clean });
  };

  const rp = prov.registrationProfile;
  pushPhoto('profile', 'Profile Photo', rp?.profilePhoto?.firebaseUrl || rp?.profilePhoto?.url || prov.photoUrl);
  pushPhoto('selfie', 'Selfie Photo', rp?.selfiePhoto?.firebaseUrl || rp?.selfiePhoto?.url || rp?.homeServiceDetails?.personalPhoto?.url);
  pushPhoto('id_front', 'ID Front', rp?.idFrontPhoto?.firebaseUrl || rp?.idFrontPhoto?.url);
  pushPhoto('id_back', 'ID Back', rp?.idBackPhoto?.firebaseUrl || rp?.idBackPhoto?.url);
  pushPhoto('passport', 'Passport', rp?.passportPhoto?.firebaseUrl || rp?.passportPhoto?.url);
  pushPhoto('dl_visa', 'License / Visa', rp?.drivingLicenseOrVisaPhoto?.firebaseUrl || rp?.drivingLicenseOrVisaPhoto?.url);
  pushPhoto('trade_license', 'Trade License', rp?.tradeLicensePhoto?.firebaseUrl || rp?.tradeLicensePhoto?.url);

  if (rp?.driveDetails) {
    pushPhoto('drv_dl_f', 'Driving License Front', rp.driveDetails.drivingLicenseFrontPhoto?.url);
    pushPhoto('drv_dl_b', 'Driving License Back', rp.driveDetails.drivingLicenseBackPhoto?.url);
    pushPhoto('drv_mul_f', 'Vehicle Mulkiya Front', rp.driveDetails.mulkiyaFrontPhoto?.url);
    pushPhoto('drv_mul_b', 'Vehicle Mulkiya Back', rp.driveDetails.mulkiyaBackPhoto?.url);
    pushPhoto('drv_veh_f', 'Vehicle Front', rp.driveDetails.vehiclePhotos?.front?.url);
    pushPhoto('drv_veh_b', 'Vehicle Back', rp.driveDetails.vehiclePhotos?.back?.url);
    pushPhoto('drv_veh_i', 'Vehicle Inside', rp.driveDetails.vehiclePhotos?.inside?.url);
    pushPhoto('drv_selfie_car', 'Selfie With Car', rp.driveDetails.selfieWithCarPhoto?.url);
    rp.driveDetails.selfiePhotos?.forEach((p, idx) =>
      pushPhoto(`drv_selfie_${idx}`, `Driver Selfie ${idx + 1}`, p?.url)
    );
  }
  if (rp?.taxiDetails) {
    pushPhoto('tax_dl_f', 'Taxi License Front', rp.taxiDetails.drivingLicenseFrontPhoto?.url);
    pushPhoto('tax_dl_b', 'Taxi License Back', rp.taxiDetails.drivingLicenseBackPhoto?.url);
    pushPhoto('tax_mul_f', 'Taxi Mulkiya Front', rp.taxiDetails.mulkiyaFrontPhoto?.url);
    pushPhoto('tax_mul_b', 'Taxi Mulkiya Back', rp.taxiDetails.mulkiyaBackPhoto?.url);
    pushPhoto('tax_veh_f', 'Taxi Front', rp.taxiDetails.vehiclePhotos?.front?.url);
    pushPhoto('tax_veh_b', 'Taxi Back', rp.taxiDetails.vehiclePhotos?.back?.url);
    pushPhoto('tax_veh_i', 'Taxi Inside', rp.taxiDetails.vehiclePhotos?.inside?.url);
  }
  if (rp?.deliveryDetails) {
    pushPhoto('del_dl', 'Rider License', rp.deliveryDetails.drivingLicenseFrontPhoto?.url);
    pushPhoto('del_bike', 'Bike Papers', rp.deliveryDetails.bikePapersPhoto?.url);
  }
  if (rp?.eatsDetails) {
    pushPhoto('eats_trade', 'Restaurant Trade License', rp.eatsDetails.tradeLicensePhoto?.url);
    pushPhoto('eats_food', 'Food Safety Certificate', rp.eatsDetails.foodLicensePhoto?.url);
    pushPhoto('eats_front', 'Shop Front', rp.eatsDetails.frontPhoto?.url);
    pushPhoto('eats_kitchen', 'Kitchen Photo', rp.eatsDetails.kitchenPhoto?.url);
    rp.eatsDetails.shopOutsidePhotos?.forEach((p, idx) =>
      pushPhoto(`eats_out_${idx}`, `Shop Outside ${idx + 1}`, p?.url)
    );
    rp.eatsDetails.shopInsidePhotos?.forEach((p, idx) =>
      pushPhoto(`eats_in_${idx}`, `Shop Inside ${idx + 1}`, p?.url)
    );
  }
  if (rp?.martDetails) {
    pushPhoto('mart_trade', 'Store Trade License', rp.martDetails.tradeLicensePhoto?.url);
    pushPhoto('mart_food', 'Food Safety', rp.martDetails.foodLicensePhoto?.url);
    pushPhoto('mart_out', 'Store Outside', rp.martDetails.storeFrontPhoto?.url);
    pushPhoto('mart_in', 'Store Inside', rp.martDetails.storeInsidePhoto?.url);
    rp.martDetails.photos?.forEach((p, idx) =>
      pushPhoto(`mart_ph_${idx}`, `Store Photo ${idx + 1}`, p?.url)
    );
  }
  if (rp?.spaDetails) {
    pushPhoto('spa_trade', 'Spa Trade License', rp.spaDetails.tradeLicensePhoto?.url);
    rp.spaDetails.insidePhotos?.forEach((p, idx) =>
      pushPhoto(`spa_in_${idx}`, `Spa Inside ${idx + 1}`, p?.url)
    );
    rp.spaDetails.outsidePhotos?.forEach((p, idx) =>
      pushPhoto(`spa_out_${idx}`, `Spa Outside ${idx + 1}`, p?.url)
    );
    rp.spaDetails.photos?.forEach((p, idx) =>
      pushPhoto(`spa_ph_${idx}`, `Spa Photo ${idx + 1}`, p?.url)
    );
  }
  if (rp?.homeServiceDetails) {
    pushPhoto('home_tools', 'Tools Photo', rp.homeServiceDetails.toolsPhoto?.url);
    rp.homeServiceDetails.workPhotos?.forEach((p, idx) =>
      pushPhoto(`home_work_${idx}`, `Work Photo ${idx + 1}`, p?.url)
    );
  }
  if (rp?.marketplaceDetails) {
    pushPhoto('mkt_trade', 'Seller Trade License', rp.marketplaceDetails.tradeLicensePhoto?.url);
    rp.marketplaceDetails.photos?.forEach((p, idx) =>
      pushPhoto(`mkt_ph_${idx}`, `Shop Photo ${idx + 1}`, p?.url)
    );
  }
  if (rp?.documentStatuses) {
    Object.entries(rp.documentStatuses).forEach(([k, st]) => {
      pushPhoto(`docst_${k}`, k.replace(/_/g, ' '), st?.downloadUrl);
    });
  }
  if (Array.isArray(prov.documents)) {
    prov.documents.forEach((doc, idx) => {
      pushPhoto(`provdoc_f_${idx}`, doc.type || `Document ${idx + 1}`, doc.frontImageUrl || doc.imageUrl);
      pushPhoto(`provdoc_b_${idx}`, `${doc.type || 'Document'} Back`, doc.backImageUrl);
    });
  }

  return items;
}

function collectInlineCustomerPhotos(cust?: CustomerAccount, ov?: AdminUserOverride): InlinePhotoItem[] {
  const items: InlinePhotoItem[] = [];
  const seen = new Set<string>();
  const push = (key: string, label: string, raw?: string) => {
    const clean = normalizeDocPhotoUrl(raw, 'customer');
    if (!clean || isDummyOrMissingPhotoUrl(clean) || seen.has(clean)) return;
    seen.add(clean);
    items.push({ key, label, src: clean });
  };

  push('profile', 'Profile Photo', cust?.documents?.profile_photo || cust?.profilePhoto?.url || ov?.photoUrl || cust?.photoUrl);
  push('id_front', 'ID Front', cust?.documents?.emirates_id_front || cust?.idFrontPhoto?.url);
  push('id_back', 'ID Back', cust?.documents?.emirates_id_back || cust?.idBackPhoto?.url);
  push('passport', 'Passport', cust?.documents?.passport_photo || cust?.passportPhoto?.url);
  push('dl_visa', 'License / Visa', cust?.documents?.driving_license_or_visa || cust?.drivingLicenseOrVisaPhoto?.url);
  push('selfie', 'Selfie', cust?.documents?.live_selfie || cust?.selfiePhoto?.url);
  if (cust?.documents) {
    Object.entries(cust.documents).forEach(([k, url]) => {
      push(`cdoc_${k}`, k.replace(/_/g, ' '), url);
    });
  }
  return items;
}

export function AdminSectionCustomerPartnerAccounts({
  panel,
  activeStaff,
  customers,
  partners,
  onNotify,
}: AdminSectionCustomerPartnerAccountsProps) {
  const canVerify = hasAdminPermission(activeStaff, 'canVerifyDocuments');
  const canBlock = hasAdminPermission(activeStaff, 'canBlockUnblock');

  const [roleFilter, setRoleFilter] = useState<AccountRoleFilter>('all');
  const [statusFilter, setStatusFilter] = useState<AccountStatusFilter>('all');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDocsKeys, setExpandedDocsKeys] = useState<Record<string, boolean>>({});
  const [expandedInlinePhotosKeys, setExpandedInlinePhotosKeys] = useState<Record<string, boolean>>({});
  const [accountPage, setAccountPage] = useState(1);
  const [rejectingKey, setRejectingKey] = useState<string | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<{ title: string; subtitle?: string; src: string } | null>(null);

  useEffect(() => {
    setAccountPage(1);
  }, [roleFilter, statusFilter, countryFilter, searchQuery]);

  const unifiedAccounts = useMemo<UnifiedAccountCard[]>(() => {
    const cards: UnifiedAccountCard[] = [];
    const seenCustomerIds = new Set<string>();

    // 1. Customers from authStorage + userOverrides
    customers.forEach((c) => {
      seenCustomerIds.add(c.id);
      const ov = panel.userOverrides[c.id];
      const rawMobile = (ov?.contactOverride && ov.contactOverride.trim()) || c.mobile || '';
      const cc = resolveRecordCountryCode({
        countryCode: ov?.countryCode || c.countryCode,
        city: ov?.city || c.city,
        mobile: rawMobile,
      });
      const cMeta = resolveCountryMeta({
        countryCode: cc,
        city: ov?.city || c.city,
        mobile: rawMobile,
      });
      const rawStatus =
        ov?.accountStatus === 'blocked' || ov?.blocked
          ? 'blocked'
          : ov?.accountStatus === 'rejected' || c.approvalStatus === 'rejected'
            ? 'rejected'
            : ov?.accountStatus === 'pending' || c.approvalStatus === 'pending'
              ? 'pending'
              : 'approved';
      const email = (ov?.email && ov.email.trim()) || (c.email && c.email.trim()) || 'No Email';
      const mobile = formatPhoneWithCountryCode(rawMobile, cMeta.code);
      const walletBal = Number(ov?.walletBalance ?? 0);

      cards.push({
        uid: `customer:${c.id}`,
        role: 'customer',
        name: c.name,
        mobile,
        email,
        countryCode: cMeta.code,
        countryFlag: cMeta.flag,
        countryName: cMeta.name,
        countryCurrency: cMeta.currency,
        dialCode: cMeta.dialCode,
        city: ov?.city || c.city || '—',
        serviceId: 'customer',
        serviceLabel: 'Customer Account',
        status: rawStatus,
        rejectReason: ov?.rejectReason || c.rejectReason,
        photoUrl: ov?.photoUrl || c.photoUrl || '',
        createdAt: c.createdAt || '',
        walletOrEarningSummary: `Wallet: ${formatAmountForCountry(walletBal, cMeta.code)}`,
        rawCustomer: c,
        rawOverride: ov,
        inlinePhotos: collectInlineCustomerPhotos(c, ov),
      });
    });

    Object.values(panel.userOverrides).forEach((ov) => {
      if (seenCustomerIds.has(ov.userId)) return;
      const cc = resolveRecordCountryCode({
        countryCode: ov.countryCode,
        city: ov.city,
        mobile: ov.contactOverride,
      });
      const cMeta = resolveCountryMeta({
        countryCode: cc,
        city: ov.city,
        mobile: ov.contactOverride,
      });
      const inferredName =
        ov.bankDetails?.accountTitle ||
        (ov.userId === 'demo-user-pk'
          ? 'Ali Raza'
          : ov.userId === 'demo-user-1'
            ? 'Fatima Zahra'
            : ov.email?.split('@')[0] || ov.userId);
      const rawStatus =
        ov.blocked || ov.accountStatus === 'blocked'
          ? 'blocked'
          : ov.accountStatus === 'rejected'
            ? 'rejected'
            : ov.accountStatus === 'pending'
              ? 'pending'
              : 'approved';

      cards.push({
        uid: `customer:${ov.userId}`,
        role: 'customer',
        name: inferredName,
        mobile: formatPhoneWithCountryCode(ov.contactOverride, cMeta.code),
        email: ov.email || 'No Email',
        countryCode: cMeta.code,
        countryFlag: cMeta.flag,
        countryName: cMeta.name,
        countryCurrency: cMeta.currency,
        dialCode: cMeta.dialCode,
        city: ov.city || '—',
        serviceId: 'customer',
        serviceLabel: 'Customer Account',
        status: rawStatus,
        rejectReason: ov.rejectReason,
        photoUrl: ov.photoUrl || '',
        createdAt: '2026-10-14',
        walletOrEarningSummary: `Wallet: ${formatAmountForCountry(Number(ov.walletBalance ?? 0), cMeta.code)}`,
        rawOverride: ov,
        inlinePhotos: collectInlineCustomerPhotos(undefined, ov),
      });
    });

    // 2. Partners from panel.providers + partners
    const partnerById = new Map(partners.map((pt) => [pt.id, pt]));
    const existingProviderIds = new Set(panel.providers.map((p) => p.id));
    const extras: AdminProviderRecord[] = partners
      .filter((pt) => !existingProviderIds.has(pt.id))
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
        ...(accountMatch.email && !prov.email ? { email: accountMatch.email } : {}),
        ...(accountMatch.mobile && !prov.contactNumber ? { contactNumber: accountMatch.mobile } : {}),
        ...(accountMatch.photoUrl && isDummyOrMissingPhotoUrl(prov.photoUrl)
          ? { photoUrl: accountMatch.photoUrl }
          : {}),
        ...(accountMatch.photoFilePath && !prov.photoFilePath
          ? { photoFilePath: accountMatch.photoFilePath }
          : {}),
        ...(mergedRp ? { registrationProfile: mergedRp as AdminProviderRecord['registrationProfile'] } : {}),
      };
    });

    [...mergedProviders, ...extras].forEach((prov) => {
      const acctMatch = partnerById.get(prov.id);
      const rawMobile = prov.contactNumber || acctMatch?.mobile || '';
      const cc = resolveRecordCountryCode({
        countryCode: prov.countryCode || acctMatch?.countryCode || prov.registrationProfile?.countryCode,
        city: prov.city || acctMatch?.partnerCity,
        area: prov.area,
        mobile: rawMobile,
      });
      const cMeta = resolveCountryMeta({
        countryCode: cc,
        city: prov.city || acctMatch?.partnerCity,
        area: prov.area,
        mobile: rawMobile,
      });
      const email =
        (prov.email && prov.email.trim()) ||
        (acctMatch?.email && acctMatch.email.trim()) ||
        (prov.registrationProfile?.email && prov.registrationProfile.email.trim()) ||
        'No Email';
      const mobile = formatPhoneWithCountryCode(rawMobile, cMeta.code);
      const mappedStatus: UnifiedAccountCard['status'] =
        prov.status === 'approved'
          ? 'approved'
          : prov.status === 'blocked' || prov.status === 'suspended'
            ? 'blocked'
            : prov.status === 'rejected'
              ? 'rejected'
              : 'pending';

      const partnerIdNumber = (
        prov.registrationProfile?.idNumber ||
        acctMatch?.registrationProfile?.idNumber ||
        acctMatch?.vehicleDetails?.idNumber ||
        ''
      ).trim();
      const idAcctInfo = resolvePartnerIdAccountInfo({
        partnerId: prov.id,
        idAccountNumber: prov.idAccountNumber || acctMatch?.idAccountNumber,
        idNumber: partnerIdNumber,
        serviceId: prov.originalServiceId || prov.serviceId,
        countryCode: cMeta.code,
      });

      cards.push({
        uid: `partner:${prov.id}`,
        role: 'partner',
        name: prov.name,
        mobile,
        email,
        countryCode: cMeta.code,
        countryFlag: cMeta.flag,
        countryName: cMeta.name,
        countryCurrency: cMeta.currency,
        dialCode: cMeta.dialCode,
        city: prov.city || acctMatch?.partnerCity || '—',
        serviceId: prov.originalServiceId || prov.serviceId,
        serviceLabel: formatServiceTitle(prov.serviceId, prov.originalServiceId, prov.registrationProfile),
        partnerId: prov.id,
        idAccountNumber: idAcctInfo.idAccountNumber,
        idNumber: partnerIdNumber || undefined,
        status: mappedStatus,
        rejectReason: prov.rejectReason,
        photoUrl: prov.photoFilePath || prov.photoUrl || acctMatch?.photoUrl || '',
        createdAt: prov.createdAt || acctMatch?.createdAt || '',
        walletOrEarningSummary: `Earning: ${formatAmountForCountry(Number(prov.totalEarning ?? 0), cMeta.code)} · Pending: ${formatAmountForCountry(Number(prov.pendingPayout ?? 0), cMeta.code)}`,
        rawProvider: prov,
        inlinePhotos: collectInlinePartnerPhotos(prov),
      });
    });

    return cards;
  }, [customers, partners, panel.userOverrides, panel.providers]);

  const counts = useMemo(() => {
    const totalCustomers = unifiedAccounts.filter((a) => a.role === 'customer').length;
    const totalPartners = unifiedAccounts.filter((a) => a.role === 'partner').length;
    const pendingCount = unifiedAccounts.filter((a) => a.status === 'pending').length;
    return {
      total: unifiedAccounts.length,
      customers: totalCustomers,
      partners: totalPartners,
      pending: pendingCount,
    };
  }, [unifiedAccounts]);

  const countryOptions = useMemo(() => {
    const map = new Map<string, { code: string; name: string; flag: string; count: number }>();
    for (const acc of unifiedAccounts) {
      const code = (acc.countryCode || 'AE').toUpperCase();
      const prev = map.get(code);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(code, {
          code,
          name: acc.countryName || code,
          flag: acc.countryFlag || '🌍',
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [unifiedAccounts]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedAccounts
      .filter((item) => {
        if (roleFilter !== 'all' && item.role !== roleFilter) return false;
        if (countryFilter !== 'ALL' && (item.countryCode || '').toUpperCase() !== countryFilter) {
          return false;
        }
        if (statusFilter === 'pending' && item.status !== 'pending') return false;
        if (statusFilter === 'approved' && item.status !== 'approved') return false;
        if (
          statusFilter === 'rejected' &&
          item.status !== 'rejected' &&
          item.status !== 'blocked'
        ) {
          return false;
        }
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.mobile.toLowerCase().includes(q) ||
          item.email.toLowerCase().includes(q) ||
          item.serviceLabel.toLowerCase().includes(q) ||
          item.city.toLowerCase().includes(q) ||
          item.countryCode.toLowerCase().includes(q) ||
          item.countryName.toLowerCase().includes(q) ||
          item.countryCurrency.toLowerCase().includes(q) ||
          (item.idAccountNumber || '').toLowerCase().includes(q) ||
          (item.partnerId || '').toLowerCase().includes(q) ||
          (item.idNumber || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rank = (s: UnifiedAccountCard['status']) =>
          s === 'pending' ? 0 : s === 'rejected' || s === 'blocked' ? 1 : 2;
        const diff = rank(a.status) - rank(b.status);
        if (diff !== 0) return diff;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [unifiedAccounts, roleFilter, countryFilter, statusFilter, searchQuery]);

  const getEntityId = (card: UnifiedAccountCard) =>
    card.uid.replace(/^(customer|partner):/, '');

  const handleAccept = (card: UnifiedAccountCard) => {
    if (!canVerify && !canBlock) {
      onNotify('Permission required to accept accounts.');
      return;
    }
    const entityId = getEntityId(card);

    if (card.role === 'customer') {
      updateSuperAdminState((prev) => {
        const existing: AdminUserOverride = card.rawOverride ?? {
          userId: entityId,
          email: card.email === 'No Email' ? '' : card.email,
          city: card.city,
          countryCode: card.countryCode,
          photoUrl: card.photoUrl,
          contactOverride: card.mobile,
          blocked: false,
          walletBalance: Number(card.rawCustomer?.walletBalance ?? 0),
          ordersCount: 0,
          totalSpent: Number(card.rawCustomer?.totalSpent ?? 0),
          cancelCount: 0,
          promoHistory: [],
        };
        return {
          ...prev,
          userOverrides: {
            ...prev.userOverrides,
            [entityId]: {
              ...existing,
              blocked: false,
              accountStatus: 'active',
              autoVerified: false,
              rejectReason: '',
            },
          },
        };
      });
      updateCustomerAccountFromAdmin(entityId, {
        approvalStatus: 'approved',
        autoVerified: false,
        rejectReason: '',
        approvedAt: new Date().toISOString(),
      });
      void patchCustomerApprovalOnServer({
        customerId: entityId,
        approvalStatus: 'approved',
      });
      void updateFirestoreUserStatusAsAdmin(entityId, 'approved');
      setRejectingKey(null);
      onNotify(`Customer "${card.name}" Accepted ✓`);
      return;
    }

    const prov = card.rawProvider;
    if (!prov) return;
    const promoWindow = createSevenDayWindow();
    const shouldStampPromo = prov.status !== 'approved' || !prov.approvedAt || !prov.featuredUntil;

    updateSuperAdminState((prev) => {
      const exists = prev.providers.some((p) => p.id === prov.id);
      const patch: Partial<AdminProviderRecord> = {
        status: 'approved',
        autoVerified: false,
        rejectReason: undefined,
        moreDocsRequestNote: undefined,
        requestedDocs: undefined,
        online: prov.online,
        ...(shouldStampPromo
          ? {
              createdAt: prov.createdAt || promoWindow.createdAt,
              approvedAt: promoWindow.approvedAt,
              featuredUntil: promoWindow.featuredUntil,
            }
          : {}),
      };
      const nextList = exists
        ? prev.providers.map((p) => (p.id === prov.id ? { ...p, ...patch } : p))
        : [...prev.providers, { ...prov, ...patch }];
      return { ...prev, providers: nextList };
    });

    updatePartnerAccountFromAdmin(prov.id, {
      approvalStatus: 'approved',
      autoVerified: false,
      rejectReason: '',
      moreDocsRequestNote: '',
      requestedDocs: [],
      ...(shouldStampPromo
        ? {
            approvedAt: promoWindow.approvedAt,
            featuredUntil: promoWindow.featuredUntil,
          }
        : {}),
    });

    void patchPartnerApprovalOnServer({
      partnerId: prov.id,
      approvalStatus: 'approved',
    });
    void updateFirestoreUserStatusAsAdmin(prov.id, 'approved');

    setRejectingKey(null);
    onNotify(`Partner "${card.name}" Accepted ✓`);
  };

  const handleRejectConfirm = (card: UnifiedAccountCard, customReason?: string) => {
    if (!canVerify && !canBlock) {
      onNotify('Permission required to reject accounts.');
      return;
    }
    const entityId = getEntityId(card);
    const reason = (customReason ?? rejectReasonInput).trim() || 'Rejected by Admin';

    if (card.role === 'customer') {
      updateSuperAdminState((prev) => {
        const existing: AdminUserOverride = card.rawOverride ?? {
          userId: entityId,
          email: card.email === 'No Email' ? '' : card.email,
          city: card.city,
          countryCode: card.countryCode,
          photoUrl: card.photoUrl,
          contactOverride: card.mobile,
          blocked: true,
          walletBalance: Number(card.rawCustomer?.walletBalance ?? 0),
          ordersCount: 0,
          totalSpent: Number(card.rawCustomer?.totalSpent ?? 0),
          cancelCount: 0,
          promoHistory: [],
        };
        return {
          ...prev,
          userOverrides: {
            ...prev.userOverrides,
            [entityId]: {
              ...existing,
              blocked: true,
              accountStatus: 'rejected',
              autoVerified: false,
              rejectReason: reason,
            },
          },
        };
      });
      const mappedStatus: CustomerApprovalStatus = 'rejected';
      updateCustomerAccountFromAdmin(entityId, {
        approvalStatus: mappedStatus,
        autoVerified: false,
        rejectReason: reason,
      });
      void patchCustomerApprovalOnServer({
        customerId: entityId,
        approvalStatus: mappedStatus,
        rejectionReason: reason,
      });
      void updateFirestoreUserStatusAsAdmin(entityId, 'rejected');
      const sess = getAuthSession();
      if (sess.activeRole === 'customer' && sess.customer?.id === entityId) {
        clearAuthSession();
      }
      setRejectingKey(null);
      setRejectReasonInput('');
      onNotify(`Customer "${card.name}" Rejected (${reason}).`);
      return;
    }

    const prov = card.rawProvider;
    if (!prov) return;
    updateSuperAdminState((prev) => {
      const exists = prev.providers.some((p) => p.id === prov.id);
      const patch: Partial<AdminProviderRecord> = {
        status: 'rejected',
        autoVerified: false,
        rejectReason: reason,
        moreDocsRequestNote: undefined,
        requestedDocs: undefined,
        online: false,
      };
      const nextList = exists
        ? prev.providers.map((p) => (p.id === prov.id ? { ...p, ...patch } : p))
        : [...prev.providers, { ...prov, ...patch }];
      return { ...prev, providers: nextList };
    });
    updatePartnerAccountFromAdmin(prov.id, {
      approvalStatus: 'rejected',
      autoVerified: false,
      rejectReason: reason,
    });
    void patchPartnerApprovalOnServer({
      partnerId: prov.id,
      approvalStatus: 'rejected',
      rejectReason: reason,
    });
    void updateFirestoreUserStatusAsAdmin(prov.id, 'rejected');

    const sess = getAuthSession();
    if (
      sess.activeRole === 'partner' &&
      Object.values(sess.partnersByService).some((p) => p.id === prov.id)
    ) {
      clearAuthSession();
    }

    setRejectingKey(null);
    setRejectReasonInput('');
    onNotify(`Partner "${card.name}" Rejected (${reason}).`);
  };

  const handleDeleteConfirm = (card: UnifiedAccountCard) => {
    const entityId = getEntityId(card);

    if (card.role === 'customer') {
      removeCustomerAccountById(entityId);
      updateSuperAdminState((prev) => {
        const nextOverrides = { ...prev.userOverrides };
        delete nextOverrides[entityId];
        return { ...prev, userOverrides: nextOverrides };
      });
      const sess = getAuthSession();
      if (sess.activeRole === 'customer' && sess.customer?.id === entityId) {
        clearAuthSession();
      }
      void deleteCustomerAccountOnServer(entityId);
      setConfirmDeleteKey(null);
      onNotify(`Customer "${card.name}" Deleted.`);
      return;
    }

    removePartnerAccountById(entityId);
    rollbackLocalPartnerAccount(entityId);
    updateSuperAdminState((prev) => ({
      ...prev,
      providers: prev.providers.filter((p) => p.id !== entityId),
    }));
    const sess = getAuthSession();
    if (
      sess.activeRole === 'partner' &&
      Object.values(sess.partnersByService).some((p) => p.id === entityId)
    ) {
      clearAuthSession();
    }
    void deletePartnerAccountOnServer(entityId);
    setConfirmDeleteKey(null);
    onNotify(`Partner "${card.name}" Deleted.`);
  };

  return (
    <div className="space-y-4">
      {/* Section Header & Rule Summary */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
              <span className="material-symbols-outlined text-[22px] text-orange-600">
                how_to_reg
              </span>
              <span>Customer &amp; Partner Accounts</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              One Mobile Number + One Email = Only One Account across Customer &amp; Partner. Review details, Partner documents &amp; photos, and Accept, Reject, or Delete accounts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white">
              Total: {counts.total}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200">
              Customers: {counts.customers}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-orange-50 text-orange-900 border border-orange-200">
              Partners: {counts.partners}
            </span>
            {counts.pending > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 border border-amber-300">
                Pending: {counts.pending}
              </span>
            )}
          </div>
        </div>

        {/* Filters & Search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${counts.total})` },
                { id: 'customer', label: `Customers (${counts.customers})` },
                { id: 'partner', label: `Partners (${counts.partners})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                  roleFilter === tab.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as AccountStatusFilter)}
              aria-label="Filter by Status"
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white border border-slate-300 text-slate-800 focus:outline-none focus:border-orange-500"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Accepted / Approved</option>
              <option value="rejected">Rejected / Blocked</option>
            </select>

            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              aria-label="Filter by Country"
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white border border-slate-300 text-slate-800 focus:outline-none focus:border-orange-500"
            >
              <option value="ALL">All Countries ({counts.total})</option>
              {countryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name} ({c.count})
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full sm:w-72">
            <span className="material-symbols-outlined text-[16px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Name, ID Account, Partner ID, Mobile, Email..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>
      </section>

      {/* Accounts List */}
      {filteredAccounts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2 shadow-sm">
          <span className="material-symbols-outlined text-3xl text-slate-400">person_search</span>
          <div className="text-sm font-extrabold text-slate-900">No Matching Accounts</div>
          <p className="text-xs text-slate-500">
            Try clearing the search query or switching filters.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAccounts
            .slice(
              (Math.min(accountPage, Math.max(1, Math.ceil(filteredAccounts.length / 20))) - 1) * 20,
              Math.min(accountPage, Math.max(1, Math.ceil(filteredAccounts.length / 20))) * 20
            )
            .map((card) => {
            const entityId = getEntityId(card);
            const isPartner = card.role === 'partner';
            const docsExpanded = Boolean(expandedDocsKeys[card.uid]);
            const isRejecting = rejectingKey === card.uid;
            const isConfirmingDelete = confirmDeleteKey === card.uid;
            const fallbackAvatar = getServiceDefaultFallbackPhoto(
              isPartner ? card.serviceId : 'customer',
              'profile_photo'
            );
            const resolvedAvatar =
              !card.photoUrl || isDummyOrMissingPhotoUrl(card.photoUrl)
                ? fallbackAvatar
                : normalizeDocPhotoUrl(card.photoUrl, card.serviceId);

            const statusBadgeCls =
              card.status === 'approved'
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                : card.status === 'pending'
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-rose-100 text-rose-800 border-rose-300';

            const statusLabel =
              card.status === 'approved'
                ? 'Accepted'
                : card.status === 'pending'
                  ? 'Pending'
                  : card.status === 'blocked'
                    ? 'Blocked'
                    : 'Rejected';

            return (
              <article
                key={card.uid}
                className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3"
              >
                {/* Top Row: User Info (Name, Mobile Number, Email) + 3 Action Buttons (Accept, Reject, Delete) */}
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <ResilientImage
                      src={resolvedAvatar}
                      alt={card.name}
                      fallbackImageSrc={fallbackAvatar}
                      className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                            isPartner
                              ? 'bg-orange-100 text-orange-900 border-orange-300'
                              : 'bg-blue-100 text-blue-900 border-blue-300'
                          }`}
                        >
                          {isPartner ? `Partner · ${card.serviceLabel}` : 'Customer'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${statusBadgeCls}`}
                        >
                          {statusLabel}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-extrabold text-slate-800">
                          <CountryFlagBadge
                            code={card.countryCode}
                            flag={card.countryFlag}
                            name={card.countryName}
                            size={14}
                          />
                          <span>
                            {card.countryCode} ({card.dialCode}) · {card.countryCurrency}
                          </span>
                          {card.city !== '—' && (
                            <span className="text-slate-500 font-semibold">· {card.city}</span>
                          )}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-black text-emerald-900 tabular-nums">
                          {card.walletOrEarningSummary}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1 text-xs pt-0.5">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Name
                          </span>
                          <span className="font-extrabold text-slate-950 break-words">
                            {card.name}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Mobile Number
                          </span>
                          <span className="font-bold text-slate-800 break-all">
                            {card.mobile}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Email
                          </span>
                          <span className="font-bold text-slate-800 break-all">
                            {card.email}
                          </span>
                        </div>
                      </div>

                      {isPartner && card.idAccountNumber && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 font-mono font-black">
                            ID Account: {card.idAccountNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-mono font-bold">
                            Partner ID: {card.partnerId || entityId}
                          </span>
                          {card.idNumber && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-mono font-bold">
                              ID Card: {card.idNumber}
                            </span>
                          )}
                        </div>
                      )}

                      {card.rejectReason && (card.status === 'rejected' || card.status === 'blocked') && (
                        <div className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1 inline-block">
                          Reason: {card.rejectReason}
                        </div>
                      )}

                      {isPartner && card.rawProvider?.registrationProfile && (() => {
                        const rp = card.rawProvider.registrationProfile;
                        const bank = rp.bankDetails;
                        const saved = Array.isArray(rp.savedPayoutAccounts) ? rp.savedPayoutAccounts : [];
                        const hasPrimary = Boolean(bank?.bankName || bank?.accountNumber || bank?.iban);
                        const hasMobile = Boolean(rp.mobilePaymentMethod || rp.mobilePaymentNumber);
                        if (!hasPrimary && !hasMobile && saved.length === 0) return null;
                        return (
                          <div className="mt-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200 px-2.5 py-1.5 text-[11px] text-slate-800 space-y-1">
                            <div className="font-extrabold text-emerald-900 flex items-center gap-1">
                              <span className="material-symbols-outlined text-[14px]">account_balance</span>
                              <span>Withdrawal Bank &amp; Payout Details</span>
                            </div>
                            {hasPrimary && (
                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                                <span><strong>Bank:</strong> {bank?.bankName || '—'}</span>
                                <span><strong>Holder:</strong> {bank?.accountHolderName || '—'}</span>
                                <span className="font-mono"><strong>A/C / IBAN:</strong> {bank?.iban || bank?.accountNumber || '—'}</span>
                              </div>
                            )}
                            {hasMobile && (
                              <div className="text-[11px]">
                                <strong>Mobile Pay:</strong> {rp.mobilePaymentMethod || 'Wallet'} · <span className="font-mono">{rp.mobilePaymentNumber || '—'}</span>
                              </div>
                            )}
                            {saved.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {saved.map((sa) => (
                                  <span
                                    key={sa.id}
                                    className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-[10px] font-semibold text-slate-800"
                                  >
                                    {sa.type}{sa.bankName ? ` (${sa.bankName})` : ''}: {sa.holderName} · {sa.accountNumber || sa.mobileNumber}{sa.isDefault ? ' [Default]' : ''}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* 3 Required Action Buttons: Accept, Reject, Delete + Partner Documents Toggle */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAccept(card)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-xs inline-flex items-center gap-1 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[15px]">check_circle</span>
                      <span>Accept</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteKey(null);
                        setRejectReasonInput(card.rejectReason || '');
                        setRejectingKey((prev) => (prev === card.uid ? null : card.uid));
                      }}
                      className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer shadow-xs inline-flex items-center gap-1 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[15px]">cancel</span>
                      <span>Reject</span>
                    </button>

                    {!isConfirmingDelete ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingKey(null);
                          setConfirmDeleteKey(card.uid);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer shadow-xs inline-flex items-center gap-1 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[15px]">delete</span>
                        <span>Delete</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-xl px-2 py-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteConfirm(card)}
                          className="px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {(isPartner || card.inlinePhotos.length > 0) && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedDocsKeys((prev) => ({
                            ...prev,
                            [card.uid]: !prev[card.uid],
                          }))
                        }
                        className={`px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer inline-flex items-center gap-1 transition-colors ${
                          docsExpanded
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-indigo-300'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]">photo_library</span>
                        <span>
                          {docsExpanded
                            ? 'Hide Documents'
                            : isPartner
                              ? `All Documents & Photos${card.inlinePhotos.length > 0 ? ` (${card.inlinePhotos.length})` : ''}`
                              : `KYC Photos (${card.inlinePhotos.length})`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Reject Reason Bar */}
                {isRejecting && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={rejectReasonInput}
                      onChange={(e) => setRejectReasonInput(e.target.value)}
                      placeholder="Optional rejection reason (default: Rejected by Admin)..."
                      className="flex-1 min-w-[200px] bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleRejectConfirm(card)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Confirm Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingKey(null);
                        setRejectReasonInput('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {/* Partner Inline Photo Strip (Always Visible on Partner Card for Quick Inspection) */}
                {isPartner && card.inlinePhotos.length > 0 && !docsExpanded && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-slate-800 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px] text-orange-600">
                          badge
                        </span>
                        <span>
                          Partner Uploaded Document Photos ({card.inlinePhotos.length}) — Click Photo to Zoom
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedDocsKeys((prev) => ({
                            ...prev,
                            [card.uid]: true,
                          }))
                        }
                        className="text-[11px] font-extrabold text-indigo-700 hover:underline cursor-pointer"
                      >
                        Open Full Document Panel →
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(expandedInlinePhotosKeys[card.uid]
                        ? card.inlinePhotos
                        : card.inlinePhotos.slice(0, 6)
                      ).map((ph) => (
                        <button
                          key={ph.key}
                          type="button"
                          onClick={() =>
                            setZoomPhoto({
                              title: `${card.name} · ${ph.label}`,
                              subtitle: `${card.serviceLabel} · ${card.mobile} · ${card.email}`,
                              src: ph.src,
                            })
                          }
                          className="group relative w-24 rounded-lg bg-white border border-slate-300 hover:border-orange-500 overflow-hidden cursor-zoom-in text-left shadow-xs"
                        >
                          <img
                            src={ph.src}
                            alt={ph.label}
                            loading="lazy"
                            decoding="async"
                            className="w-24 h-16 object-cover bg-slate-100"
                          />
                          <div className="px-1.5 py-1 text-[9px] font-bold text-slate-800 truncate">
                            {ph.label}
                          </div>
                        </button>
                      ))}
                      {card.inlinePhotos.length > 6 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedInlinePhotosKeys((prev) => ({
                              ...prev,
                              [card.uid]: !prev[card.uid],
                            }))
                          }
                          className="w-24 h-[84px] rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 text-indigo-800 text-[10px] font-extrabold cursor-pointer flex items-center justify-center px-2 text-center"
                        >
                          {expandedInlinePhotosKeys[card.uid]
                            ? 'Show Less'
                            : `+${card.inlinePhotos.length - 6} More`}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Full Partner / Customer Documents & Photos Panel */}
                {docsExpanded && (
                  <div className="pt-1">
                    {isPartner && card.rawProvider ? (
                      <PartnerDocumentsSection
                        partnerId={card.rawProvider.id}
                        partnerName={card.name}
                        serviceId={card.rawProvider.originalServiceId || card.rawProvider.serviceId}
                        registrationProfile={card.rawProvider.registrationProfile}
                        providerDocuments={card.rawProvider.documents}
                        fallbackPhotoUrl={card.photoUrl}
                        canVerify={canVerify}
                        onNotify={onNotify}
                      />
                    ) : (
                      <PartnerDocumentsSection
                        partnerId={entityId}
                        partnerName={card.name}
                        serviceId="customer"
                        registrationProfile={
                          card.rawCustomer
                            ? {
                                email: card.rawCustomer.email || '',
                                countryCode: card.countryCode,
                                countryName: card.countryName,
                                city: card.city,
                                area: '',
                                mapPin: { lat: 0, lng: 0 },
                                otpVerified: true,
                                idNumber: card.rawCustomer.idNumber || '',
                                idExpiryDate: card.rawCustomer.idExpiryDate || '',
                                profilePhoto: card.rawCustomer.profilePhoto,
                                idFrontPhoto: card.rawCustomer.idFrontPhoto || { url: '', filePath: '' },
                                idBackPhoto: card.rawCustomer.idBackPhoto || { url: '', filePath: '' },
                                passportPhoto: card.rawCustomer.passportPhoto,
                                drivingLicenseOrVisaPhoto: card.rawCustomer.drivingLicenseOrVisaPhoto,
                                selfiePhoto: card.rawCustomer.selfiePhoto,
                                bankDetails: {
                                  bankName: '',
                                  accountHolderName: card.name,
                                  accountNumber: '',
                                  iban: '',
                                },
                              }
                            : undefined
                        }
                        fallbackPhotoUrl={card.photoUrl}
                        canVerify={canVerify}
                        onNotify={onNotify}
                      />
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      <AdminPaginationBar
        page={Math.min(accountPage, Math.max(1, Math.ceil(filteredAccounts.length / 20)))}
        totalItems={filteredAccounts.length}
        pageSize={20}
        itemLabel="accounts"
        onPageChange={setAccountPage}
      />

      {/* Quick Zoom Modal for Inline Photo Strip */}
      {zoomPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomPhoto(null)}
          className="fixed inset-0 z-[130] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-extrabold truncate">{zoomPhoto.title}</div>
                {zoomPhoto.subtitle && (
                  <div className="text-[11px] text-slate-300 truncate">{zoomPhoto.subtitle}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex-1 overflow-auto flex items-center justify-center">
              <img
                src={zoomPhoto.src}
                alt={zoomPhoto.title}
                loading="lazy"
                decoding="async"
                className="max-h-[72vh] max-w-full object-contain rounded-lg shadow-md"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
