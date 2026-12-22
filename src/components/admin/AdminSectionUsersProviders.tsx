import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_COUNTRIES, findCountryByCode } from '../../data/countriesData';
import { CountryFlagBadge } from '../CountryFlagBadge';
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
import {
  removeCustomerAccountById,
  removePartnerAccountById,
  saveManagedService,
} from '../../utils/adminServicesStore';
import {
  AdminProviderRecord,
  AdminStaffAccount,
  AdminUserOverride,
  buildProviderRecordFromPartnerAccount,
  EIGHT_SERVICES_CATALOG,
  getEffectiveAdminCountryFilter,
  getServiceControlModes,
  hasAdminPermission,
  matchesAdminCountryFilter,
  resolveRecordCountryCode,
  runSixHourAutoApproveSweepNow,
  setAdminCountryFilterMode,
  setAllServicesControlMode,
  setAutoApproveDocs6HoursEnabled,
  setServiceControlMode,
  SuperAdminPanelState,
  updateSuperAdminState,
  useAutoApproveDocs6Hours,
} from '../../utils/adminPanelStore';
import {
  addPartnerCatalogItem,
  deletePartnerCatalogItem,
  getPartnerKey,
  PartnerCatalogItem,
  togglePartnerCatalogAvailability,
  updatePartnerCatalogItem,
  upsertPartnerDriveVehicle,
  usePartnerPortal,
} from '../../utils/partnerPortalStore';
import { resolvePartnerIdAccountInfo } from '../../utils/partnerIdAccount';
import {
  AppServiceId,
  getServiceRule,
  updateServiceRuleConfig,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import { createSevenDayWindow } from '../../utils/newBusinessPromo';
import {
  getServiceDefaultFallbackPhoto,
  isDummyOrMissingPhotoUrl,
  normalizeDocPhotoUrl,
} from '../../utils/partnerDocumentsFirebase';
import { ResilientImage } from '../ResilientImage';
import {
  AdminMultiPhotoUploadBox,
  AdminPhotoUploadBox,
  FullScreenPhotoZoomModal,
  triggerHaptic,
} from '../ui/AdminPhotoUploadBox';
import {
  InlineEditableAmount,
  PartialPayModalTarget,
  PayoutPartialPayModal,
  PayoutProgressAndHistoryBlock,
} from './AdminPayoutPartialControls';
import { AdminPaginationBar } from './AdminPaginationBar';
import { PartnerDocumentsSection } from './PartnerDocumentsSection';
import {
  LocationPinCard,
  resolveEntityCoords,
  useGoogleMapsClientConfig,
} from '../GoogleMapsWidgets';

const SERVICE_TYPE_LABELS: Record<AdminProviderRecord['serviceId'], string> = {
  spa: 'SPA Center',
  drive: 'Driver / Rider (Smart Drive)',
  eats: 'Restaurant (Smart Eats)',
  marketplace: 'Marketplace Seller',
  homeservices: 'Technician / Construction & Maintenance',
  mart: 'MART (Store / Shop)',
  delivery: 'Delivery Boy (Smart Choice Rider)',
};

interface AdminSectionUsersProvidersProps {
  mode: 'users' | 'providers';
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  customers: CustomerAccount[];
  partners: PartnerAccount[];
  onNotify: (msg: string) => void;
  onJumpToServiceCommission: (serviceId: string) => void;
}

interface MergedUserView {
  id: string;
  name: string;
  mobile: string;
  email: string;
  city: string;
  countryCode: string;
  joinDate: string;
  photoUrl: string;
  blocked: boolean;
  approvalStatus: 'active' | 'pending' | 'rejected' | 'blocked';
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
  walletBalance: number;
  ordersCount: number;
  totalSpent: number;
  cancelCount: number;
  promoHistory: string[];
  isRealAccount: boolean;
}

export function AdminSectionUsersProviders({
  mode,
  panel,
  activeStaff,
  customers,
  partners,
  onNotify,
  onJumpToServiceCommission,
}: AdminSectionUsersProvidersProps) {
  const mapsConfig = useGoogleMapsClientConfig();
  const finance = useServiceFinance();
  const auto6hEnabled = useAutoApproveDocs6Hours();

  const canBlock = hasAdminPermission(activeStaff, 'canBlockUnblock');
  const canEditContact = hasAdminPermission(activeStaff, 'canEditContacts');
  const canVerifyDocs = hasAdminPermission(activeStaff, 'canVerifyDocuments');
  const canManagePhotos = hasAdminPermission(activeStaff, 'canManagePhotos');
  const isSuperAdmin = activeStaff.role === 'super_admin';

  // COUNTRY FILTER MODE (Automatic = top Admin Country, Manual = admin filter)
  const [manualCountryFilter, setManualCountryFilter] = useState<string>(
    panel.selectedMasterCountry || 'ALL'
  );
  const effectiveCountryFilter = getEffectiveAdminCountryFilter(panel, manualCountryFilter);

  const allAdminCountries = useMemo(() => {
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
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [panel.masterCountries]);

  // USER STATE
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'pending' | 'active' | 'rejected' | 'blocked'>('all');
  const [usersPage, setUsersPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [walletDelta, setWalletDelta] = useState('50');
  const [editUserPhone, setEditUserPhone] = useState('');
  const [editUserPhoto, setEditUserPhoto] = useState('');
  const [userRejectReason, setUserRejectReason] = useState('');
  const [showUserRejectBox, setShowUserRejectBox] = useState(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // PROVIDER STATE
  const portal = usePartnerPortal();
  const detailTopRef = useRef<HTMLElement | null>(null);
  const rejectInputRef = useRef<HTMLInputElement | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [provSearch, setProvSearch] = useState<string>('');
  const [provServiceFilter, setProvServiceFilter] = useState<string>('all');
  const [provStatusFilter, setProvStatusFilter] = useState<string>('all');
  const [providersPage, setProvidersPage] = useState(1);
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(
    panel.providers[0]?.id ?? null
  );

  useEffect(() => {
    setUsersPage(1);
  }, [userSearch, userStatusFilter, effectiveCountryFilter]);

  useEffect(() => {
    setProvidersPage(1);
  }, [provSearch, provServiceFilter, provStatusFilter, effectiveCountryFilter]);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [inlineRejectError, setInlineRejectError] = useState<string | null>(null);
  const [moreDocsNoteInput, setMoreDocsNoteInput] = useState('');
  const [inlineMoreDocsError, setInlineMoreDocsError] = useState<string | null>(null);
  const [editProvPhone, setEditProvPhone] = useState('');
  const [editProvPhoto, setEditProvPhoto] = useState('');
  const [confirmDeleteProvider, setConfirmDeleteProvider] = useState<AdminProviderRecord | null>(
    null
  );
  const [commissionPopupOpen, setCommissionPopupOpen] = useState(false);
  const [commissionPctDraft, setCommissionPctDraft] = useState('20');
  const [providerPartialPayOpen, setProviderPartialPayOpen] = useState(false);

  // SECTION 2: Service / Menu / Product / Vehicle Detail states
  const [serviceItemDetailModal, setServiceItemDetailModal] = useState<PartnerCatalogItem | null>(
    null
  );
  const [showAddCatalogForm, setShowAddCatalogForm] = useState(false);
  const [editingCatalogItemId, setEditingCatalogItemId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catPrice, setCatPrice] = useState('95');
  const [catStock, setCatStock] = useState('20');
  const [catDuration, setCatDuration] = useState('45 mins');
  const [catCategory, setCatCategory] = useState('General');
  const [catVegType, setCatVegType] = useState<'Veg' | 'Non-Veg'>('Non-Veg');
  const [catPhoto, setCatPhoto] = useState('');
  const [catPhotos, setCatPhotos] = useState<string[]>([]);
  const [catPhotoError, setCatPhotoError] = useState<string | null>(null);
  const [editingProviderPhotoItem, setEditingProviderPhotoItem] = useState<{
    item: PartnerCatalogItem;
    photos: string[];
  } | null>(null);

  // Drive vehicle edit state in Section 2
  const [driveCarName, setDriveCarName] = useState('');
  const [driveModel, setDriveModel] = useState('');
  const [drivePlate, setDrivePlate] = useState('');
  const [driveColor, setDriveColor] = useState('');
  const [drivePhoto, setDrivePhoto] = useState('');

  const [zoomPreview, setZoomPreview] = useState<{
    title: string;
    subtitle?: string;
    src: string;
    filePath: string;
    docNumber?: string;
    expiryDate?: string;
  } | null>(null);
  const [zoomScale, setZoomScale] = useState<1 | 1.5 | 2>(1);
  const [hydratedRpByProviderId, setHydratedRpByProviderId] = useState<
    Record<string, PartnerRegistrationProfile>
  >({});
  const [userPhotoZoom, setUserPhotoZoom] = useState<{
    url: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  useEffect(() => {
    if (!zoomPreview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomPreview(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomPreview]);

  const mergedUsers = useMemo<MergedUserView[]>(() => {
    const map = new Map<string, MergedUserView>();

    const normalizeStatus = (
      ov?: AdminUserOverride,
      custApproval?: CustomerApprovalStatus
    ): 'active' | 'pending' | 'rejected' | 'blocked' => {
      if (ov?.accountStatus === 'pending' || ov?.accountStatus === 'rejected' || ov?.accountStatus === 'blocked' || ov?.accountStatus === 'active') {
        return ov.accountStatus;
      }
      if (ov?.blocked) return 'blocked';
      if (custApproval === 'pending') return 'pending';
      if (custApproval === 'rejected') return 'rejected';
      if (custApproval === 'blocked') return 'blocked';
      return 'active';
    };

    customers.forEach((c) => {
      const ov = panel.userOverrides[c.id];
      const cc = resolveRecordCountryCode({
        countryCode: ov?.countryCode ?? c.countryCode,
        city: c.city ?? ov?.city ?? c.countryCode,
        mobile: ov?.contactOverride ?? c.mobile,
      });
      const resolvedStatus = normalizeStatus(ov, c.approvalStatus);
      const custPhoneDigits = String(ov?.contactOverride ?? c.mobile ?? '').replace(/\D/g, '');
      const custNameLower = c.name.trim().toLowerCase();
      let liveOrdCount = 0;
      let liveSpent = 0;
      let liveCancels = 0;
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
          if (ord.bookingStatus === 'cancelled') {
            liveCancels += 1;
          } else {
            liveSpent += Number(ord.amount || 0);
          }
        }
      }
      const serverWalletTotal =
        Number(c.walletBalance ?? 0) + Number(c.bonusBalance ?? 0);
      const resolvedWallet =
        ov && typeof ov.walletBalance === 'number' && ov.walletBalance > 0
          ? ov.walletBalance
          : serverWalletTotal;

      map.set(c.id, {
        id: c.id,
        name: c.name,
        mobile: ov?.contactOverride ?? c.mobile,
        email: (ov?.email && ov.email.trim()) || (c.email && c.email.trim()) || '—',
        city: (c.city && c.city.trim()) || (ov?.city && ov.city.trim()) || c.customerCountry || c.countryCode,
        countryCode: cc,
        joinDate: c.createdAt.slice(0, 10),
        photoUrl: ov?.photoUrl ?? c.photoUrl ?? '',
        blocked: resolvedStatus === 'blocked' || resolvedStatus === 'rejected',
        approvalStatus: resolvedStatus,
        autoVerified:
          resolvedStatus === 'active' ? Boolean(ov?.autoVerified ?? c.autoVerified) : false,
        rejectReason: ov?.rejectReason ?? c.rejectReason,
        idNumber: c.idNumber,
        idExpiryDate: c.idExpiryDate,
        profilePhoto: c.documents?.profile_photo || c.profilePhoto?.url || ov?.photoUrl || c.photoUrl,
        idFrontPhoto: c.documents?.emirates_id_front || c.idFrontPhoto?.url,
        idBackPhoto: c.documents?.emirates_id_back || c.idBackPhoto?.url,
        passportPhoto: c.documents?.passport_photo || c.passportPhoto?.url,
        drivingLicenseOrVisaPhoto: c.documents?.driving_license_or_visa || c.drivingLicenseOrVisaPhoto?.url,
        selfiePhoto: c.documents?.live_selfie || c.selfiePhoto?.url,
        documents: c.documents,
        otpVerified: c.otpVerified,
        source: c.source,
        walletBalance: resolvedWallet,
        ordersCount: Math.max(Number(ov?.ordersCount ?? 0), Number(c.ordersCount ?? 0), liveOrdCount),
        totalSpent: Math.max(
          Number(ov?.totalSpent ?? 0),
          Number(c.totalSpent ?? 0),
          Number(liveSpent.toFixed(2))
        ),
        cancelCount: Math.max(Number(ov?.cancelCount ?? 0), Number(c.cancelCount ?? 0), liveCancels),
        promoHistory: ov?.promoHistory ?? [],
        isRealAccount: true,
      });
    });

    Object.values(panel.userOverrides).forEach((ov) => {
      if (!map.has(ov.userId)) {
        const cc = resolveRecordCountryCode({
          countryCode: ov.countryCode,
          city: ov.city,
          mobile: ov.contactOverride,
        });
        const resolvedStatus = normalizeStatus(ov);
        const fallbackName =
          ov.bankDetails?.accountTitle ||
          (ov.userId === 'demo-user-pk'
            ? 'Ali Raza'
            : ov.userId === 'demo-user-1'
              ? 'Fatima Zahra'
              : ov.email?.split('@')[0] || ov.userId);
        map.set(ov.userId, {
          id: ov.userId,
          name: fallbackName,
          mobile: ov.contactOverride || (ov.userId.startsWith('demo-user') ? '+971 50 881 2045' : '—'),
          email: ov.email || '—',
          city: ov.city || cc,
          countryCode: cc,
          joinDate: '2026-10-14',
          photoUrl: ov.photoUrl || '',
          blocked: resolvedStatus === 'blocked' || resolvedStatus === 'rejected',
          approvalStatus: resolvedStatus,
          rejectReason: ov.rejectReason,
          walletBalance: Number(ov.walletBalance ?? 0),
          ordersCount: Number(ov.ordersCount ?? 0),
          totalSpent: Number(ov.totalSpent ?? 0),
          cancelCount: Number(ov.cancelCount ?? 0),
          promoHistory: ov.promoHistory ?? [],
          isRealAccount: !ov.userId.startsWith('demo-user'),
        });
      }
    });

    return Array.from(map.values());
  }, [customers, panel.userOverrides, finance.orders]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return mergedUsers
      .filter((u) => {
        if (!matchesAdminCountryFilter({ countryCode: u.countryCode, city: u.city, mobile: u.mobile }, effectiveCountryFilter)) {
          return false;
        }
        if (userStatusFilter !== 'all' && u.approvalStatus !== userStatusFilter) {
          return false;
        }
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.mobile.toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rank = (s: MergedUserView['approvalStatus']) =>
          s === 'pending' ? 0 : s === 'rejected' ? 1 : s === 'blocked' ? 2 : 3;
        return rank(a.approvalStatus) - rank(b.approvalStatus);
      });
  }, [mergedUsers, userSearch, userStatusFilter, effectiveCountryFilter]);

  const activeUser = useMemo(
    () =>
      filteredUsers.find((u) => u.id === selectedUserId) ?? filteredUsers[0] ?? null,
    [selectedUserId, filteredUsers]
  );
  const activeUserMeta = useMemo(
    () =>
      activeUser
        ? resolveCountryMeta({
            countryCode: activeUser.countryCode,
            city: activeUser.city,
            mobile: activeUser.mobile,
          })
        : null,
    [activeUser]
  );
  const fmtUserAmt = (amt: number) =>
    formatAmountForCountry(amt, activeUserMeta?.currency || activeUser?.countryCode || 'AED');

  // Merge registered partner accounts into provider directory if not already listed
  const mergedProviders = useMemo<AdminProviderRecord[]>(() => {
    const partnerById = new Map(partners.map((pt) => [pt.id, pt]));
    const existingIds = new Set(panel.providers.map((p) => p.id));
    const extras: AdminProviderRecord[] = partners
      .filter((pt) => !existingIds.has(pt.id))
      .map((pt) => buildProviderRecordFromPartnerAccount(pt));
    const updatedPanelProviders = panel.providers.map((prov) => {
      const acc = partnerById.get(prov.id);
      if (!acc) return prov;
      const mergedRp =
        acc.registrationProfile || prov.registrationProfile
          ? {
              ...(prov.registrationProfile || {}),
              ...(acc.registrationProfile || {}),
              bankDetails:
                acc.registrationProfile?.hasBankAccount === false
                  ? acc.registrationProfile.bankDetails
                  : {
                      ...(prov.registrationProfile?.bankDetails || {}),
                      ...(acc.registrationProfile?.bankDetails || {}),
                    },
              documentStatuses: {
                ...(prov.registrationProfile?.documentStatuses || {}),
                ...(acc.registrationProfile?.documentStatuses || {}),
              },
            }
          : undefined;
      return {
        ...prov,
        ...(acc.idAccountNumber && !prov.idAccountNumber ? { idAccountNumber: acc.idAccountNumber } : {}),
        ...(typeof acc.autoVerified === 'boolean' ? { autoVerified: acc.autoVerified } : {}),
        ...(mergedRp ? { registrationProfile: mergedRp as AdminProviderRecord['registrationProfile'] } : {}),
      };
    });
    return [...updatedPanelProviders, ...extras];
  }, [panel.providers, partners]);

  const filteredProviders = useMemo(() => {
    const q = provSearch.trim().toLowerCase();
    return mergedProviders.filter((p) => {
      if (!matchesAdminCountryFilter(p, effectiveCountryFilter)) return false;
      if (provServiceFilter !== 'all') {
        const isTaxi = p.originalServiceId === 'taxi' || Boolean(p.registrationProfile?.taxiDetails);
        const isDelivery =
          p.originalServiceId === 'delivery' ||
          p.serviceId === 'delivery' ||
          Boolean(p.registrationProfile?.deliveryDetails);
        if (provServiceFilter === 'taxi') {
          if (!isTaxi) return false;
        } else if (provServiceFilter === 'delivery') {
          if (!isDelivery) return false;
        } else if (provServiceFilter === 'drive') {
          if (p.serviceId !== 'drive' || isTaxi || isDelivery) return false;
        } else if (p.serviceId !== provServiceFilter || isTaxi || isDelivery) {
          return false;
        }
      }
      if (provStatusFilter !== 'all' && p.status !== provStatusFilter) return false;
      if (!q) return true;
      const cc = resolveRecordCountryCode({
        countryCode: p.countryCode || p.registrationProfile?.countryCode,
        city: p.city || p.registrationProfile?.city,
        area: p.area,
        contactNumber: p.contactNumber,
      });
      const idAcct = resolvePartnerIdAccountInfo({
        partnerId: p.id,
        idAccountNumber: p.idAccountNumber,
        idNumber: p.registrationProfile?.idNumber,
        serviceId: p.originalServiceId || p.serviceId,
        countryCode: cc,
      });
      const hay = [
        p.name,
        p.id,
        idAcct.idAccountNumber,
        p.contactNumber,
        p.email,
        p.city,
        p.registrationProfile?.idNumber,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [mergedProviders, provSearch, provServiceFilter, provStatusFilter, effectiveCountryFilter]);

  const activeProvider = useMemo(
    () =>
      filteredProviders.find((p) => p.id === selectedProviderId) ?? filteredProviders[0] ?? null,
    [selectedProviderId, filteredProviders]
  );
  const activeProvMeta = useMemo(
    () =>
      activeProvider
        ? resolveCountryMeta({
            countryCode: activeProvider.countryCode || activeProvider.registrationProfile?.countryCode,
            city: activeProvider.city || activeProvider.registrationProfile?.city,
            area: activeProvider.area || activeProvider.registrationProfile?.area,
            contactNumber: activeProvider.contactNumber,
          })
        : null,
    [activeProvider]
  );
  const fmtProvAmt = (amt: number) =>
    formatAmountForCountry(amt, activeProvMeta?.currency || activeProvider?.countryCode || 'AED');

  // Sync controlled profile inputs whenever activeProvider changes
  useEffect(() => {
    if (!activeProvider) {
      setEditProvPhone('');
      setEditProvPhoto('');
      return;
    }
    setEditProvPhone(activeProvider.contactNumber || '');
    setEditProvPhoto(activeProvider.photoFilePath || activeProvider.photoUrl || '');
    setInlineRejectError(null);
    setInlineMoreDocsError(null);
    setMoreDocsNoteInput(activeProvider.moreDocsRequestNote || '');
    setShowAddCatalogForm(false);
    setEditingCatalogItemId(null);
    setCatName('');
    setCatPhoto('');
  }, [
    activeProvider?.id,
    activeProvider?.contactNumber,
    activeProvider?.photoUrl,
    activeProvider?.photoFilePath,
  ]);

  // Sync Smart Drive vehicle fields in Section 2
  useEffect(() => {
    if (!activeProvider || activeProvider.serviceId !== 'drive') return;
    const vKey = getPartnerKey('drive', activeProvider.id);
    const savedV = portal.driveVehicleByKey[vKey];
    setDriveCarName(
      savedV?.vehicleName ||
        activeProvider.registrationProfile?.driveDetails?.carModel ||
        activeProvider.vehicleModel ||
        'Toyota Camry Hybrid'
    );
    setDriveModel(
      savedV?.model ||
        activeProvider.vehicleModel ||
        activeProvider.registrationProfile?.driveDetails?.vehicleCategory ||
        '2025 Sedan · Comfort'
    );
    setDrivePlate(
      savedV?.plateNumber ||
        activeProvider.plateNumber ||
        activeProvider.registrationProfile?.driveDetails?.plateNumber ||
        'DXB K-48219'
    );
    setDriveColor(
      activeProvider.vehicleColor ||
        activeProvider.registrationProfile?.driveDetails?.carColor ||
        'Pearl White'
    );
    setDrivePhoto(
      savedV?.vehiclePhoto ||
        activeProvider.carPhotoUrl ||
        '/assets/aistudio/Car_fb9ee617.jpg'
    );
  }, [activeProvider, portal.driveVehicleByKey]);

  const upsertProviderRecord = (
    provider: AdminProviderRecord,
    patch: Partial<AdminProviderRecord>
  ) => {
    const promoWindow = createSevenDayWindow();
    const shouldStampPromo =
      patch.status === 'approved' &&
      (provider.status !== 'approved' || !provider.approvedAt || !provider.featuredUntil);
    const manualStatusReset =
      patch.status !== undefined && patch.autoVerified === undefined
        ? { autoVerified: false }
        : {};
    const enrichedPatch: Partial<AdminProviderRecord> = shouldStampPromo
      ? {
          ...patch,
          ...manualStatusReset,
          createdAt: provider.createdAt || promoWindow.createdAt,
          approvedAt: promoWindow.approvedAt,
          featuredUntil: promoWindow.featuredUntil,
        }
      : { ...patch, ...manualStatusReset };

    updateSuperAdminState((prev) => {
      const exists = prev.providers.some((p) => p.id === provider.id);
      const nextList = exists
        ? prev.providers.map((p) => (p.id === provider.id ? { ...p, ...enrichedPatch } : p))
        : [...prev.providers, { ...provider, ...enrichedPatch }];
      return { ...prev, providers: nextList };
    });

    const partnerPatch: Parameters<typeof updatePartnerAccountFromAdmin>[1] = {};
    if (enrichedPatch.contactNumber !== undefined) partnerPatch.mobile = enrichedPatch.contactNumber;
    if (enrichedPatch.photoUrl !== undefined) partnerPatch.photoUrl = enrichedPatch.photoUrl;
    if (enrichedPatch.photoFilePath !== undefined) partnerPatch.photoFilePath = enrichedPatch.photoFilePath;
    if (enrichedPatch.status !== undefined) partnerPatch.approvalStatus = enrichedPatch.status;
    if (enrichedPatch.autoVerified !== undefined) partnerPatch.autoVerified = enrichedPatch.autoVerified;
    if (enrichedPatch.rejectReason !== undefined) partnerPatch.rejectReason = enrichedPatch.rejectReason;
    if (enrichedPatch.moreDocsRequestNote !== undefined)
      partnerPatch.moreDocsRequestNote = enrichedPatch.moreDocsRequestNote;
    if (enrichedPatch.requestedDocs !== undefined)
      partnerPatch.requestedDocs = enrichedPatch.requestedDocs;
    if (enrichedPatch.approvedAt !== undefined) partnerPatch.approvedAt = enrichedPatch.approvedAt;
    if (enrichedPatch.featuredUntil !== undefined) partnerPatch.featuredUntil = enrichedPatch.featuredUntil;
    if (Object.keys(partnerPatch).length > 0) {
      updatePartnerAccountFromAdmin(provider.id, partnerPatch);
    }
    if (enrichedPatch.status !== undefined) {
      void patchPartnerApprovalOnServer({
        partnerId: provider.id,
        approvalStatus: enrichedPatch.status,
        rejectReason: enrichedPatch.rejectReason,
        moreDocsRequestNote: enrichedPatch.moreDocsRequestNote,
        requestedDocs: enrichedPatch.requestedDocs,
      });
    }
  };

  const upsertUserOverride = (user: MergedUserView, patch: Partial<AdminUserOverride>) => {
    updateSuperAdminState((prev) => {
      const existing: AdminUserOverride = prev.userOverrides[user.id] ?? {
        userId: user.id,
        email: user.email,
        city: user.city,
        countryCode: user.countryCode,
        photoUrl: user.photoUrl,
        contactOverride: user.mobile,
        blocked: user.blocked,
        walletBalance: user.walletBalance,
        ordersCount: user.ordersCount,
        totalSpent: user.totalSpent,
        cancelCount: user.cancelCount,
        promoHistory: user.promoHistory,
      };
      return {
        ...prev,
        userOverrides: {
          ...prev.userOverrides,
          [user.id]: { ...existing, ...patch },
        },
      };
    });
  };

  const isDocExpiringSoon = (expiry: string) => {
    const expTime = new Date(expiry).getTime();
    if (!Number.isFinite(expTime)) return false;
    const diffDays = (expTime - Date.now()) / (1000 * 60 * 60 * 24);
    return diffDays <= 35;
  };

  if (mode === 'users') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left List */}
        <section className="lg:col-span-5 rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950">
              All Users ({filteredUsers.length}) · {effectiveCountryFilter}
            </h3>
            <div className="inline-flex rounded-lg bg-slate-100 border border-slate-300 p-0.5 text-[10px] font-extrabold">
              <button
                type="button"
                onClick={() => {
                  setAdminCountryFilterMode('automatic');
                  onNotify('Automatic Country Filter ON');
                }}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  panel.adminCountryFilterMode !== 'manual' ? 'bg-emerald-600 text-white' : 'text-slate-700'
                }`}
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminCountryFilterMode('manual');
                  onNotify('Manual Country Filter ON');
                }}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  panel.adminCountryFilterMode === 'manual' ? 'bg-blue-600 text-white' : 'text-slate-700'
                }`}
              >
                Manual
              </button>
            </div>
          </div>
          {panel.adminCountryFilterMode === 'manual' && (
            <div className="space-y-1.5">
              <select
                aria-label="Filter Users by Country"
                value={effectiveCountryFilter}
                onChange={(e) => setManualCountryFilter(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 cursor-pointer"
              >
                <option value="ALL">🌍 All Countries ({allAdminCountries.length})</option>
                {allAdminCountries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name} ({c.code})
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-1">
                {[
                  { code: 'ALL', label: 'ALL' },
                  { code: 'AE', label: '🇦🇪 UAE' },
                  { code: 'PK', label: '🇵🇰 PK' },
                  { code: 'IR', label: '🇮🇷 IR' },
                  { code: 'US', label: '🇺🇸 US' },
                ].map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setManualCountryFilter(c.code)}
                    className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                      effectiveCountryFilter === c.code
                        ? 'bg-blue-600 text-white border-blue-700'
                        : 'bg-slate-50 text-slate-800 border-slate-300'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <input
            type="text"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Search by Mobile / Name / Email / ID..."
            className="w-full bg-white border border-slate-300 focus:border-blue-500 focus:outline-none rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400"
          />

          <div className="flex flex-wrap gap-1.5 text-[10px] font-extrabold">
            {(
              [
                { id: 'all', label: `All (${mergedUsers.length})` },
                {
                  id: 'pending',
                  label: `Pending (${mergedUsers.filter((u) => u.approvalStatus === 'pending').length})`,
                },
                {
                  id: 'active',
                  label: `Active (${mergedUsers.filter((u) => u.approvalStatus === 'active').length})`,
                },
                {
                  id: 'rejected',
                  label: `Rejected (${mergedUsers.filter((u) => u.approvalStatus === 'rejected').length})`,
                },
                {
                  id: 'blocked',
                  label: `Blocked (${mergedUsers.filter((u) => u.approvalStatus === 'blocked').length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setUserStatusFilter(f.id)}
                className={`px-2 py-1 rounded border cursor-pointer ${
                  userStatusFilter === f.id
                    ? f.id === 'pending'
                      ? 'bg-amber-500 text-slate-950 border-amber-600'
                      : 'bg-blue-600 text-white border-blue-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {filteredUsers.length === 0 ? (
              <p className="text-xs text-slate-600 py-4 text-center">No matching users.</p>
            ) : (
              filteredUsers
                .slice(
                  (Math.min(usersPage, Math.max(1, Math.ceil(filteredUsers.length / 20))) - 1) * 20,
                  Math.min(usersPage, Math.max(1, Math.ceil(filteredUsers.length / 20))) * 20
                )
                .map((u) => {
                  const uMeta = resolveCountryMeta({
                    countryCode: u.countryCode,
                    city: u.city,
                    mobile: u.mobile,
                  });
                  return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setSelectedUserId(u.id);
                    setEditUserPhone(u.mobile);
                    setEditUserPhoto(u.photoUrl);
                    setShowUserRejectBox(false);
                    setConfirmDeleteUserId(null);
                    setUserRejectReason(u.rejectReason || '');
                  }}
                  className={`w-full rounded-lg p-3 border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                    activeUser?.id === u.id
                      ? 'bg-orange-50 border-orange-400 shadow-xs'
                      : u.approvalStatus === 'pending'
                        ? 'bg-amber-50/70 border-amber-300 hover:border-amber-400'
                        : 'bg-[#F5F7FA] border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                    <ResilientImage
                      src={
                        u.photoUrl && !isDummyOrMissingPhotoUrl(u.photoUrl)
                          ? u.photoUrl
                          : getServiceDefaultFallbackPhoto('customer', 'profile_photo')
                      }
                      alt={u.name}
                      className="w-full h-full object-cover block"
                      fallbackIcon="person"
                      fallbackGradient="from-blue-100 to-indigo-100"
                      fallbackImageSrc={getServiceDefaultFallbackPhoto('customer', 'profile_photo')}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-950 truncate">{u.name}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold uppercase ${
                          u.approvalStatus === 'pending'
                            ? 'bg-amber-200 text-amber-950'
                            : u.approvalStatus === 'rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : u.approvalStatus === 'blocked'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {u.approvalStatus === 'pending'
                          ? 'Pending Approval'
                          : u.approvalStatus === 'rejected'
                            ? 'Rejected'
                            : u.approvalStatus === 'blocked'
                              ? 'Blocked'
                              : u.autoVerified
                                ? 'Auto Verified'
                                : 'Active'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 truncate flex items-center gap-1.5 mt-0.5">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-800 shrink-0">
                        <CountryFlagBadge code={uMeta.code} flag={uMeta.flag} name={uMeta.name} size={11} />
                        <span>{uMeta.code} · {uMeta.currency}</span>
                      </span>
                      <span className="truncate font-mono">
                        {formatPhoneWithCountryCode(u.mobile, uMeta.code)} · {u.city}
                      </span>
                    </div>
                  </div>
                </button>
                  );
                })
            )}
          </div>
          <AdminPaginationBar
            page={Math.min(usersPage, Math.max(1, Math.ceil(filteredUsers.length / 20)))}
            totalItems={filteredUsers.length}
            pageSize={20}
            itemLabel="users"
            onPageChange={setUsersPage}
          />
        </section>

        {/* Right Detail */}
        <section className="lg:col-span-7 rounded-xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
          {!activeUser ? (
            <p className="text-xs text-slate-600 py-10 text-center">
              Select a user from the list to inspect details, wallet, and promo history.
            </p>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const resolved =
                        activeUser.photoUrl && !isDummyOrMissingPhotoUrl(activeUser.photoUrl)
                          ? activeUser.photoUrl
                          : getServiceDefaultFallbackPhoto('customer', 'profile_photo');
                      setUserPhotoZoom({
                        url: resolved,
                        title: activeUser.name,
                        subtitle: `Customer Profile Photo · ${formatPhoneWithCountryCode(activeUser.mobile, activeUserMeta?.code)}`,
                      });
                    }}
                    title="Open Customer Profile Photo"
                    className="relative w-14 h-14 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 hover:border-blue-500 shrink-0 cursor-zoom-in"
                  >
                    <ResilientImage
                      src={
                        activeUser.photoUrl && !isDummyOrMissingPhotoUrl(activeUser.photoUrl)
                          ? activeUser.photoUrl
                          : getServiceDefaultFallbackPhoto('customer', 'profile_photo')
                      }
                      alt={activeUser.name}
                      className="w-full h-full object-cover block"
                      fallbackIcon="person"
                      fallbackGradient="from-blue-100 to-indigo-100"
                      fallbackImageSrc={getServiceDefaultFallbackPhoto('customer', 'profile_photo')}
                    />
                  </button>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-950">{activeUser.name}</h3>
                      {activeUserMeta && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-800">
                          <CountryFlagBadge
                            code={activeUserMeta.code}
                            flag={activeUserMeta.flag}
                            name={activeUserMeta.name}
                            size={12}
                          />
                          <span>
                            {activeUserMeta.code} ({activeUserMeta.dialCode}) · {activeUserMeta.currency}
                          </span>
                        </span>
                      )}
                      {activeUser.approvalStatus === 'active' && activeUser.autoVerified && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-0.5">
                          <span className="material-symbols-outlined text-[12px]">verified</span>
                          <span>Auto Verified</span>
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600">
                      ID: {activeUser.id} · {activeUser.email}
                    </div>
                    <div className="text-xs text-blue-700 font-semibold mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="font-mono">
                        {formatPhoneWithCountryCode(activeUser.mobile, activeUserMeta?.code)}
                        {activeUser.email && activeUser.email !== '—' ? ` · ${activeUser.email}` : ''}
                        {` · ${activeUser.city}`}
                      </span>
                      {activeUser.otpVerified && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold">
                          OTP Verified ✓
                        </span>
                      )}
                      {activeUser.source && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-extrabold uppercase">
                          {activeUser.source}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!canVerifyDocs || activeUser.approvalStatus === 'active'}
                    onClick={() => {
                      upsertUserOverride(activeUser, {
                        blocked: false,
                        accountStatus: 'active',
                        autoVerified: false,
                        rejectReason: '',
                      });
                      updateCustomerAccountFromAdmin(activeUser.id, {
                        approvalStatus: 'approved',
                        autoVerified: false,
                        rejectReason: '',
                      });
                      void patchCustomerApprovalOnServer({
                        customerId: activeUser.id,
                        approvalStatus: 'approved',
                      });
                      setShowUserRejectBox(false);
                      onNotify(`${activeUser.name} Approved & Active.`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-40 shadow-xs"
                  >
                    Approve / Accept
                  </button>
                  <button
                    type="button"
                    disabled={!canVerifyDocs}
                    onClick={() => {
                      setUserRejectReason(activeUser.rejectReason || '');
                      setShowUserRejectBox((prev) => !prev);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-40 shadow-xs"
                  >
                    Reject + Reason
                  </button>
                  <button
                    type="button"
                    disabled={!canBlock}
                    onClick={() => {
                      const nextBlocked = activeUser.approvalStatus !== 'blocked';
                      const nextStatus: CustomerApprovalStatus = nextBlocked ? 'blocked' : 'approved';
                      upsertUserOverride(activeUser, {
                        blocked: nextBlocked,
                        accountStatus: nextBlocked ? 'blocked' : 'active',
                        autoVerified: false,
                        rejectReason: nextBlocked ? activeUser.rejectReason || 'Blocked by Admin' : '',
                      });
                      updateCustomerAccountFromAdmin(activeUser.id, {
                        approvalStatus: nextStatus,
                        autoVerified: false,
                        rejectReason: nextBlocked ? activeUser.rejectReason || 'Blocked by Admin' : '',
                      });
                      void patchCustomerApprovalOnServer({
                        customerId: activeUser.id,
                        approvalStatus: nextStatus,
                        rejectionReason: nextBlocked ? activeUser.rejectReason || 'Blocked by Admin' : undefined,
                      });
                      if (nextBlocked) {
                        const sess = getAuthSession();
                        if (sess.activeRole === 'customer' && sess.customer?.id === activeUser.id) {
                          clearAuthSession();
                        }
                      }
                      onNotify(
                        `${activeUser.name} ${nextBlocked ? 'blocked' : 'unblocked'}.`
                      );
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40 shadow-xs ${
                      activeUser.approvalStatus === 'blocked'
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-red-50 border border-red-300 text-red-700 hover:bg-red-100'
                    }`}
                  >
                    {activeUser.approvalStatus === 'blocked' ? 'Unblock User' : 'Block User'}
                  </button>
                  {confirmDeleteUserId === activeUser.id ? (
                    <>
                      <button
                        type="button"
                        disabled={!canBlock}
                        onClick={() => {
                          removeCustomerAccountById(activeUser.id);
                          updateSuperAdminState((prev) => {
                            const copy = { ...prev.userOverrides };
                            delete copy[activeUser.id];
                            return { ...prev, userOverrides: copy };
                          });
                          const sess = getAuthSession();
                          if (sess.activeRole === 'customer' && sess.customer?.id === activeUser.id) {
                            clearAuthSession();
                          }
                          void deleteCustomerAccountOnServer(activeUser.id);
                          setConfirmDeleteUserId(null);
                          setSelectedUserId(null);
                          onNotify(`Deleted user ${activeUser.name}.`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-40 shadow-xs"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUserId(null)}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-bold cursor-pointer shadow-xs"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={!canBlock}
                      onClick={() => setConfirmDeleteUserId(activeUser.id)}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-40 shadow-xs"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {activeUser.rejectReason && (activeUser.approvalStatus === 'rejected' || activeUser.approvalStatus === 'blocked') && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                  Rejection / Block Reason: {activeUser.rejectReason}
                </div>
              )}

              {showUserRejectBox && (
                <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 space-y-2 text-xs">
                  <div className="font-extrabold text-amber-950">
                    Write Rejection Reason for {activeUser.name}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {['Incomplete / Fake Info', 'Duplicate Account', 'Verification Required'].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setUserRejectReason(chip)}
                        className="px-2 py-0.5 rounded-full bg-white border border-amber-300 text-amber-900 font-bold text-[10px] cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={userRejectReason}
                      onChange={(e) => setUserRejectReason(e.target.value)}
                      placeholder="Enter reason (required)..."
                      className="flex-1 bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const reason = userRejectReason.trim() || 'Rejected by Admin';
                        upsertUserOverride(activeUser, {
                          blocked: true,
                          accountStatus: 'rejected',
                          autoVerified: false,
                          rejectReason: reason,
                        });
                        updateCustomerAccountFromAdmin(activeUser.id, {
                          approvalStatus: 'rejected',
                          autoVerified: false,
                          rejectReason: reason,
                        });
                        void patchCustomerApprovalOnServer({
                          customerId: activeUser.id,
                          approvalStatus: 'rejected',
                          rejectionReason: reason,
                        });
                        setShowUserRejectBox(false);
                        onNotify(`${activeUser.name} rejected (${reason}).`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
                    >
                      Confirm Reject
                    </button>
                  </div>
                </div>
              )}

              {/* Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg bg-blue-50 p-3 border border-blue-200">
                  <div className="text-[11px] font-semibold text-blue-800">Orders Done</div>
                  <div className="text-lg font-extrabold text-slate-950 tabular-nums">
                    {activeUser.ordersCount}
                  </div>
                </div>
                <div className="rounded-lg bg-orange-50 p-3 border border-orange-200">
                  <div className="text-[11px] font-semibold text-orange-800">Total Spent</div>
                  <div className="text-lg font-extrabold text-slate-950 tabular-nums">
                    {fmtUserAmt(activeUser.totalSpent)}
                  </div>
                </div>
                <div className="rounded-lg bg-red-50 p-3 border border-red-200">
                  <div className="text-[11px] font-semibold text-red-800">Cancellations</div>
                  <div className="text-lg font-extrabold text-red-700 tabular-nums">
                    {activeUser.cancelCount}
                  </div>
                </div>
                <div className="rounded-lg bg-emerald-50 p-3 border border-emerald-200">
                  <div className="text-[11px] font-semibold text-emerald-800">Wallet Balance</div>
                  <div className="text-lg font-extrabold text-emerald-700 tabular-nums">
                    {fmtUserAmt(activeUser.walletBalance)}
                  </div>
                </div>
              </div>

              {/* Wallet Control */}
              <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-slate-900">User Wallet Balance Control</div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    value={walletDelta}
                    onChange={(e) => setWalletDelta(e.target.value)}
                    className="w-28 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const amt = Math.max(0, Number(walletDelta) || 0);
                      upsertUserOverride(activeUser, {
                        walletBalance: activeUser.walletBalance + amt,
                      });
                      onNotify(`Added ${fmtUserAmt(amt)} to ${activeUser.name}'s wallet.`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    + Add Balance
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const amt = Math.max(0, Number(walletDelta) || 0);
                      upsertUserOverride(activeUser, {
                        walletBalance: Math.max(0, activeUser.walletBalance - amt),
                      });
                      onNotify(`Deducted ${fmtUserAmt(amt)} from ${activeUser.name}'s wallet.`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                  >
                    - Deduct Balance
                  </button>
                </div>
              </div>

              {/* Contact Number & Photo Edit */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3.5 space-y-2">
                  <div className="text-xs font-bold text-slate-900">Edit Contact Number</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editUserPhone || activeUser.mobile}
                      disabled={!canEditContact}
                      onChange={(e) => setEditUserPhone(e.target.value)}
                      className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 disabled:bg-slate-100 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      disabled={!canEditContact}
                      onClick={() => {
                        upsertUserOverride(activeUser, {
                          contactOverride: (editUserPhone || activeUser.mobile).trim(),
                        });
                        onNotify('User contact number updated.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-40"
                    >
                      Save
                    </button>
                  </div>
                </div>

                <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3.5 space-y-2">
                  <div className="text-xs font-bold text-slate-900">User Photo URL</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editUserPhoto || activeUser.photoUrl}
                      disabled={!canManagePhotos}
                      onChange={(e) => setEditUserPhoto(e.target.value)}
                      placeholder="https://... or /assets/..."
                      className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 disabled:bg-slate-100 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      disabled={!canManagePhotos}
                      onClick={() => {
                        upsertUserOverride(activeUser, {
                          photoUrl: editUserPhoto.trim(),
                        });
                        onNotify('User photo updated.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-40"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>

              {/* Uploaded Customer 6 KYC Documents */}
              {(activeUser.idNumber || activeUser.idExpiryDate) && (
                <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  {activeUser.idNumber && (
                    <span className="font-mono font-bold text-slate-700">
                      ID: {activeUser.idNumber}
                    </span>
                  )}
                  {activeUser.idExpiryDate && (
                    <span className="text-slate-600">
                      Expiry Date: <strong>{activeUser.idExpiryDate}</strong>
                    </span>
                  )}
                </div>
              )}
              <PartnerDocumentsSection
                partnerId={activeUser.id}
                partnerName={activeUser.name}
                serviceId="customer"
                registrationProfile={{
                  role: 'customer',
                  serviceId: 'customer',
                  fullName: activeUser.name,
                  mobile: activeUser.mobile,
                  email: activeUser.email,
                  countryCode: activeUser.countryCode,
                  countryName: activeUser.countryCode,
                  city: activeUser.city,
                  area: '',
                  businessName: activeUser.name,
                  idNumber: activeUser.idNumber || '',
                  idExpiryDate: activeUser.idExpiryDate || '',
                  profilePhoto: activeUser.profilePhoto
                    ? { url: activeUser.profilePhoto, fileName: 'profile.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: activeUser.profilePhoto }
                    : undefined,
                  idFrontPhoto: activeUser.idFrontPhoto
                    ? { url: activeUser.idFrontPhoto, fileName: 'id_front.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: activeUser.idFrontPhoto }
                    : undefined,
                  idBackPhoto: activeUser.idBackPhoto
                    ? { url: activeUser.idBackPhoto, fileName: 'id_back.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: activeUser.idBackPhoto }
                    : undefined,
                  passportPhoto: activeUser.passportPhoto
                    ? { url: activeUser.passportPhoto, fileName: 'passport.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: activeUser.passportPhoto }
                    : undefined,
                  drivingLicenseOrVisaPhoto: activeUser.drivingLicenseOrVisaPhoto
                    ? { url: activeUser.drivingLicenseOrVisaPhoto, fileName: 'visa_or_license.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: activeUser.drivingLicenseOrVisaPhoto }
                    : undefined,
                  selfiePhoto: activeUser.selfiePhoto
                    ? { url: activeUser.selfiePhoto, fileName: 'selfie.jpg', mimeType: 'image/jpeg', sizeBytes: 1, firebaseUrl: activeUser.selfiePhoto }
                    : undefined,
                } as unknown as PartnerRegistrationProfile}
                fallbackPhotoUrl={activeUser.profilePhoto || activeUser.photoUrl}
                canVerify={canVerifyDocs}
                onNotify={onNotify}
              />

              {/* Promo History */}
              <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3.5 space-y-2">
                <div className="text-xs font-bold text-slate-900">User Promo History</div>
                {activeUser.promoHistory.length === 0 ? (
                  <p className="text-xs text-slate-600">No promos redeemed yet.</p>
                ) : (
                  <div className="text-xs text-slate-700 space-y-1">
                    {activeUser.promoHistory.map((pr, idx) => (
                      <div key={idx}>• {pr}</div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        <FullScreenPhotoZoomModal
          photoUrl={userPhotoZoom?.url ?? null}
          title={userPhotoZoom?.title}
          subtitle={userPhotoZoom?.subtitle}
          onClose={() => setUserPhotoZoom(null)}
        />
      </div>
    );
  }

  const openZoom = (payload: {
    title: string;
    subtitle?: string;
    src: string;
    filePath: string;
    docNumber?: string;
    expiryDate?: string;
  }) => {
    const normalized = normalizeDocPhotoUrl(payload.src, activeProvider?.serviceId);
    const safeSrc =
      normalized && !isDummyOrMissingPhotoUrl(normalized)
        ? normalized
        : getServiceDefaultFallbackPhoto(activeProvider?.serviceId || 'drive', 'profile_photo');
    setZoomScale(1);
    setZoomPreview({ ...payload, src: safeSrc });
  };

  const handleUploadImageFile = (
    e: ChangeEvent<HTMLInputElement>,
    onLoaded: (dataUrl: string, fileName: string) => void
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Please choose a valid image file (JPG, PNG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      onNotify('Could not read the selected photo. Try another image.');
    };
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) {
        onNotify('Empty image file.');
        return;
      }
      // Compress large camera/phone photos via Canvas so localStorage never overflows or lags
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 720;
          const w = img.width || 720;
          const h = img.height || 720;
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            onLoaded(raw, file.name);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.78);
          onLoaded(compressed, file.name);
        } catch {
          onLoaded(raw, file.name);
        }
      };
      img.onerror = () => {
        onLoaded(raw, file.name);
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  };

  // MODE: PROVIDERS
  const activeServiceLabel = activeProvider
    ? activeProvider.originalServiceId === 'taxi' || activeProvider.registrationProfile?.taxiDetails
      ? 'Taxi Service Partner'
      : SERVICE_TYPE_LABELS[activeProvider.serviceId] || activeProvider.roleLabel
    : '';

  const currentServiceRule = activeProvider
    ? getServiceRule(activeProvider.serviceId)
    : getServiceRule('eats');
  const activeServiceCatalogItems = activeProvider
    ? portal.catalogByService[activeProvider.serviceId as AppServiceId] || []
    : [];
  const canDeleteProvider = isSuperAdmin || canVerifyDocs || canBlock;

  const triggerRejectValidationError = () => {
    setInlineRejectError('Write Rejection Reason First!');
    onNotify('Write Rejection Reason First!');
    rejectInputRef.current?.focus();
    rejectInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="space-y-4">
      {/* Approval Documents Auto / Manual Control — All 8 Services Separately */}
      <section className="rounded-xl bg-white border-2 border-emerald-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-950 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-emerald-600">
                verified_user
              </span>
              <span>Approval Documents Control — All 8 Services (Auto / Manual)</span>
            </h3>
            <p className="text-[11px] text-slate-600">
              Select Auto or Manual document approval separately for each service. Click a service card to filter partners below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !auto6hEnabled;
                setAutoApproveDocs6HoursEnabled(next);
                onNotify(
                  next
                    ? '6-Hour Auto-Approve Docs ON — Pending Customer & Partner documents auto-approve after 6 hours.'
                    : '6-Hour Auto-Approve Docs OFF — Manual approval required.'
                );
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer border ${
                auto6hEnabled
                  ? 'bg-emerald-700 hover:bg-emerald-800 border-emerald-800 text-white'
                  : 'bg-slate-200 hover:bg-slate-300 border-slate-300 text-slate-900'
              }`}
            >
              ⏱️ 6h Auto-Approve: {auto6hEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await runSixHourAutoApproveSweepNow({ forceIncludeRecent: true });
                onNotify(
                  res.totalApproved > 0
                    ? `Auto-approved ${res.totalApproved} pending account(s) & documents ✅`
                    : 'Checked pending Customer & Partner docs (0 pending remaining).'
                );
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-amber-300 text-[11px] font-extrabold cursor-pointer"
            >
              Auto-Approve Docs Now
            </button>
            <button
              type="button"
              onClick={() => {
                setAllServicesControlMode('approvalDocsMode', 'auto');
                onNotify('All 8 Services Approval Documents switched to AUTO.');
              }}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer"
            >
              All 8 Auto
            </button>
            <button
              type="button"
              onClick={() => {
                setAllServicesControlMode('approvalDocsMode', 'manual');
                onNotify('All 8 Services Approval Documents switched to MANUAL.');
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-extrabold cursor-pointer"
            >
              All 8 Manual
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {EIGHT_SERVICES_CATALOG.map((svc, idx) => {
            const docMode = getServiceControlModes(panel, svc.id).approvalDocsMode;
            const svcCount = mergedProviders.filter((p) => {
              const isT = p.originalServiceId === 'taxi' || Boolean(p.registrationProfile?.taxiDetails);
              const isD =
                p.originalServiceId === 'delivery' ||
                p.serviceId === 'delivery' ||
                Boolean(p.registrationProfile?.deliveryDetails);
              if (svc.id === 'taxi') return isT;
              if (svc.id === 'delivery') return isD;
              return p.serviceId === svc.id && !isT && !isD;
            }).length;
            return (
              <div
                key={`prov-docs-${svc.id}`}
                className={`rounded-xl border p-2.5 space-y-2 ${
                  provServiceFilter === svc.id
                    ? 'bg-orange-50 border-orange-400'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setProvServiceFilter((prev) => (prev === svc.id ? 'all' : svc.id))
                  }
                  className="w-full flex items-center justify-between gap-1 text-left cursor-pointer"
                >
                  <span className="text-[11px] font-extrabold text-slate-950 truncate">
                    {idx + 1}. {svc.label}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-700 shrink-0">
                    {svcCount}
                  </span>
                </button>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setServiceControlMode(svc.id, 'approvalDocsMode', 'auto');
                      onNotify(`${svc.label} Approval Documents: AUTO`);
                    }}
                    className={`py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                      docMode === 'auto'
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServiceControlMode(svc.id, 'approvalDocsMode', 'manual');
                      onNotify(`${svc.label} Approval Documents: MANUAL`);
                    }}
                    className={`py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                      docMode === 'manual'
                        ? 'bg-amber-500 border-amber-600 text-slate-950'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-amber-50'
                    }`}
                  >
                    Manual
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <AdminPaginationBar
          page={Math.min(providersPage, Math.max(1, Math.ceil(filteredProviders.length / 20)))}
          totalItems={filteredProviders.length}
          pageSize={20}
          itemLabel="providers"
          onPageChange={setProvidersPage}
        />
      </section>

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 relative">
      {/* Left List (Hidden on < lg when mobileShowDetail is true) */}
      <section
        className={`${
          mobileShowDetail ? 'hidden lg:block' : 'block'
        } lg:col-span-4 xl:col-span-4 rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-950">
            All Providers ({filteredProviders.length}) · {effectiveCountryFilter}
          </h3>
          <div className="inline-flex rounded-lg bg-slate-100 border border-slate-300 p-0.5 text-[10px] font-extrabold">
            <button
              type="button"
              onClick={() => {
                setAdminCountryFilterMode('automatic');
                onNotify('Automatic Country Filter ON');
              }}
              className={`px-2 py-0.5 rounded cursor-pointer ${
                panel.adminCountryFilterMode !== 'manual' ? 'bg-emerald-600 text-white' : 'text-slate-700'
              }`}
            >
              Auto
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminCountryFilterMode('manual');
                onNotify('Manual Country Filter ON');
              }}
              className={`px-2 py-0.5 rounded cursor-pointer ${
                panel.adminCountryFilterMode === 'manual' ? 'bg-blue-600 text-white' : 'text-slate-700'
              }`}
            >
              Manual
            </button>
          </div>
        </div>
        {panel.adminCountryFilterMode === 'manual' && (
          <div className="space-y-1.5">
            <select
              aria-label="Filter Providers by Country"
              value={effectiveCountryFilter}
              onChange={(e) => setManualCountryFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 cursor-pointer"
            >
              <option value="ALL">🌍 All Countries ({allAdminCountries.length})</option>
              {allAdminCountries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name} ({c.code})
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1">
              {[
                { code: 'ALL', label: 'ALL' },
                { code: 'AE', label: '🇦🇪 UAE' },
                { code: 'PK', label: '🇵🇰 PK' },
                { code: 'IR', label: '🇮🇷 IR' },
                { code: 'US', label: '🇺🇸 US' },
              ].map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setManualCountryFilter(c.code)}
                  className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                    effectiveCountryFilter === c.code
                      ? 'bg-blue-600 text-white border-blue-700'
                      : 'bg-slate-50 text-slate-800 border-slate-300'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <input
          type="search"
          value={provSearch}
          onChange={(e) => setProvSearch(e.target.value)}
          placeholder="Search Name, ID Account, Partner ID, Mobile..."
          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
        />
        <div className="grid grid-cols-2 gap-2">
          <select
            value={provServiceFilter}
            onChange={(e) => setProvServiceFilter(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 font-medium cursor-pointer touch-manipulation"
          >
            <option value="all">All 8 Services</option>
            <option value="eats">1. Smart Eats</option>
            <option value="mart">2. MART</option>
            <option value="spa">3. SPA Center</option>
            <option value="marketplace">4. Marketplace</option>
            <option value="taxi">5. Taxi Service</option>
            <option value="delivery">6. Delivery Boy</option>
            <option value="homeservices">7. Home Service</option>
            <option value="drive">8. Smart Drive</option>
          </select>
          <select
            value={provStatusFilter}
            onChange={(e) => setProvStatusFilter(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 font-medium cursor-pointer touch-manipulation"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Approval</option>
            <option value="more_docs_requested">More Docs Requested</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="blocked">Blocked</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        <div className="space-y-2 max-h-[72vh] overflow-y-auto">
          {filteredProviders
            .slice(
              (Math.min(providersPage, Math.max(1, Math.ceil(filteredProviders.length / 20))) - 1) * 20,
              Math.min(providersPage, Math.max(1, Math.ceil(filteredProviders.length / 20))) * 20
            )
            .map((prov) => {
            const hasExpiringDoc = prov.documents.some((d) => isDocExpiringSoon(d.expiryDate));
            const pMeta = resolveCountryMeta({
              countryCode: prov.countryCode || prov.registrationProfile?.countryCode,
              city: prov.city || prov.registrationProfile?.city,
              area: prov.area || prov.registrationProfile?.area,
              contactNumber: prov.contactNumber,
            });
            const displayTitle =
              prov.serviceId === 'drive' && prov.vehicleModel
                ? `${prov.name} — ${prov.vehicleModel}`
                : prov.name;
            return (
              <button
                key={prov.id}
                type="button"
                onClick={() => {
                  setSelectedProviderId(prov.id);
                  setEditProvPhone(prov.contactNumber || '');
                  setEditProvPhoto(prov.photoFilePath || prov.photoUrl || '');
                  setInlineRejectError(null);
                  setMobileShowDetail(true);
                  window.setTimeout(() => {
                    detailTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 40);
                }}
                className={`relative z-10 pointer-events-auto cursor-pointer touch-manipulation w-full rounded-lg p-3 border text-left flex items-center gap-3 active:scale-[0.99] transition-colors ${
                  activeProvider?.id === prov.id
                    ? 'bg-orange-50 border-orange-400 shadow-xs'
                    : 'bg-[#F5F7FA] border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                  <ResilientImage
                    src={
                      prov.photoUrl && !isDummyOrMissingPhotoUrl(prov.photoUrl)
                        ? prov.photoUrl
                        : getServiceDefaultFallbackPhoto(prov.serviceId, 'profile_photo')
                    }
                    alt={prov.name}
                    className="w-full h-full object-cover block"
                    fallbackIcon="store"
                    fallbackGradient="from-orange-100 to-amber-100"
                    fallbackImageSrc={getServiceDefaultFallbackPhoto(prov.serviceId, 'profile_photo')}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-950 break-words whitespace-normal">
                      {displayTitle}
                    </span>
                    <span
                      className={`text-[11px] font-bold capitalize shrink-0 ${
                        prov.status === 'approved'
                          ? 'text-emerald-700'
                          : prov.status === 'pending'
                            ? 'text-amber-700'
                            : prov.status === 'more_docs_requested'
                              ? 'text-blue-700'
                              : 'text-red-700'
                      }`}
                    >
                      {prov.status === 'more_docs_requested'
                        ? 'More Docs'
                        : prov.status === 'approved' && prov.autoVerified
                          ? 'Auto Verified'
                          : prov.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 break-words whitespace-normal flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-800">
                      <CountryFlagBadge code={pMeta.code} flag={pMeta.flag} name={pMeta.name} size={11} />
                      <span>{pMeta.code} · {pMeta.currency}</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 font-mono text-[10px] font-black">
                      {
                        resolvePartnerIdAccountInfo({
                          partnerId: prov.id,
                          idAccountNumber: prov.idAccountNumber,
                          idNumber: prov.registrationProfile?.idNumber,
                          serviceId: prov.originalServiceId || prov.serviceId,
                          countryCode: pMeta.code,
                        }).idAccountNumber
                      }
                    </span>
                    <span>
                      {prov.originalServiceId === 'taxi' || prov.registrationProfile?.taxiDetails
                        ? 'Taxi Service Partner'
                        : SERVICE_TYPE_LABELS[prov.serviceId]}{' '}
                      · {prov.city} · <span className="font-mono">{formatPhoneWithCountryCode(prov.contactNumber, pMeta.code)}</span>
                    </span>
                  </div>
                  {hasExpiringDoc && (
                    <div className="text-[10px] text-amber-700 font-bold mt-0.5">
                      Document expiry alert
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Right Provider Detail & Full Document Verification */}
      <section
        ref={detailTopRef}
        className={`${
          mobileShowDetail ? 'block' : 'hidden lg:block'
        } lg:col-span-8 xl:col-span-8 rounded-xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-5`}
      >
        {/* Mobile Back to List Button */}
        <div className="lg:hidden flex items-center justify-between pb-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setMobileShowDetail(false)}
            className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold shadow-xs"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            <span>Back to All Providers ({filteredProviders.length})</span>
          </button>
          {activeProvider && (
            <span className="text-[11px] font-bold uppercase text-orange-600">
              {SERVICE_TYPE_LABELS[activeProvider.serviceId]}
            </span>
          )}
        </div>

        {!activeProvider ? (
          <p className="text-xs text-slate-600 py-10 text-center">
            Select a provider to review full profile, services, ID documents, licenses, and account actions.
          </p>
        ) : (
          <>
            {/* Top Account Action Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
                  Provider Verification & Full Documents View
                </div>
                <h3 className="text-lg font-bold text-slate-950 break-words whitespace-normal">
                  {activeProvider.serviceId === 'drive' && activeProvider.vehicleModel
                    ? `${activeProvider.name} — ${activeProvider.vehicleModel}`
                    : activeProvider.name}
                </h3>
                {(() => {
                  const idAcct = resolvePartnerIdAccountInfo({
                    partnerId: activeProvider.id,
                    idAccountNumber: activeProvider.idAccountNumber,
                    idNumber: activeProvider.registrationProfile?.idNumber,
                    serviceId: activeProvider.originalServiceId || activeProvider.serviceId,
                    countryCode: activeProvMeta?.code || activeProvider.countryCode || 'AE',
                  });
                  return (
                    <div className="flex flex-wrap items-center gap-1.5 my-1 text-[11px] font-mono">
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 font-black">
                        ID Account: {idAcct.idAccountNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-bold">
                        Partner ID: {activeProvider.id}
                      </span>
                      {activeProvider.registrationProfile?.idNumber && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-bold">
                          ID Card: {activeProvider.registrationProfile.idNumber}
                        </span>
                      )}
                    </div>
                  );
                })()}
                <div className="text-xs text-slate-600 break-words whitespace-normal">
                  Provider Status:{' '}
                  <span
                    className={`font-bold uppercase ${
                      activeProvider.status === 'approved'
                        ? 'text-emerald-700'
                        : activeProvider.status === 'pending'
                          ? 'text-amber-700'
                          : activeProvider.status === 'more_docs_requested'
                            ? 'text-blue-700'
                            : 'text-red-700'
                    }`}
                  >
                    {activeProvider.status === 'more_docs_requested'
                      ? 'MORE DOCS REQUESTED'
                      : activeProvider.status}
                  </span>
                  {activeProvider.status === 'approved' && activeProvider.autoVerified && (
                    <span className="ml-2 inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold align-middle">
                      <span className="material-symbols-outlined text-[12px]">verified</span>
                      <span>Auto Verified</span>
                    </span>
                  )}{' '}
                  · ★ {activeProvider.rating} · Cancel {activeProvider.cancelRatePct}%
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!canVerifyDocs) {
                      onNotify('Permission required to approve providers.');
                      return;
                    }
                    upsertProviderRecord(activeProvider, {
                      status: 'approved',
                      rejectReason: '',
                      moreDocsRequestNote: '',
                      requestedDocs: [],
                    });
                    setInlineRejectError(null);
                    setInlineMoreDocsError(null);
                    onNotify(
                      `Provider Approved! SMS & Email sent: "Your Account Is Active" (${activeProvider.name})`
                    );
                  }}
                  className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold shadow-xs"
                >
                  Approve Provider
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!canBlock) {
                      onNotify('Permission required to block or activate providers.');
                      return;
                    }
                    const nextStatus =
                      activeProvider.status === 'blocked' ? 'approved' : 'blocked';
                    upsertProviderRecord(activeProvider, { status: nextStatus });
                    onNotify(
                      nextStatus === 'blocked'
                        ? `Provider Blocked! (${activeProvider.name})`
                        : `Provider Activated! (${activeProvider.name})`
                    );
                  }}
                  className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 active:scale-95 text-white text-xs font-bold shadow-xs"
                >
                  {activeProvider.status === 'blocked' ? 'Activate' : 'Block'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!canBlock) {
                      onNotify('Permission required to suspend providers.');
                      return;
                    }
                    upsertProviderRecord(activeProvider, { status: 'suspended' });
                    onNotify(`Provider Suspended! (${activeProvider.name})`);
                  }}
                  className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 active:scale-95 text-slate-950 text-xs font-bold shadow-xs"
                >
                  Suspend
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!canDeleteProvider) {
                      onNotify('Super Admin or Verification permission required to delete.');
                      return;
                    }
                    setConfirmDeleteProvider(activeProvider);
                  }}
                  className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 active:scale-95 text-white text-xs font-bold shadow-xs"
                >
                  Delete
                </button>
              </div>
            </div>

            {/* 1. PROVIDER PROFILE SECTION */}
            <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                <h4 className="text-sm font-bold text-slate-950 uppercase tracking-wide">
                  1. Provider Profile Section
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setCommissionPctDraft(String(currentServiceRule.platformCommissionPct));
                    setCommissionPopupOpen(true);
                  }}
                  className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-bold text-blue-700"
                >
                  Edit Per-Item Commission ({currentServiceRule.platformCommissionPct}%) →
                </button>
              </div>

              <div className="flex flex-col md:flex-row gap-4 items-start">
                {/* Clean 200x200 Provider Photo Box + Upload Button */}
                <div className="w-full md:w-[200px] shrink-0 space-y-2">
                  {(() => {
                    const resolvedProviderAvatar =
                      activeProvider.photoUrl && !isDummyOrMissingPhotoUrl(activeProvider.photoUrl)
                        ? activeProvider.photoUrl
                        : getServiceDefaultFallbackPhoto(activeProvider.serviceId, 'profile_photo');
                    return (
                      <div
                        onClick={() => {
                          openZoom({
                            title: `${activeProvider.name} — Provider Profile Photo`,
                            subtitle: activeServiceLabel,
                            src: resolvedProviderAvatar,
                            filePath:
                              activeProvider.photoFilePath ||
                              resolvedProviderAvatar ||
                              'Uploaded profile image',
                          });
                        }}
                        className="relative w-[200px] h-[200px] mx-auto md:mx-0 rounded-xl overflow-hidden border border-slate-300 flex items-center justify-center shadow-xs bg-white cursor-zoom-in"
                      >
                        <ResilientImage
                          src={resolvedProviderAvatar}
                          alt={activeProvider.name}
                          className="w-full h-full object-cover block"
                          fallbackIcon="person"
                          fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId, 'profile_photo')}
                          fallbackGradient="from-slate-200 to-slate-300"
                        />
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-white/95 text-[10px] font-bold text-slate-900 border border-slate-300 shadow-xs">
                          Zoom
                        </span>
                      </div>
                    );
                  })()}

                  <label className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation block w-[200px] mx-auto md:mx-0 text-center px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white shadow-xs">
                    Upload New Profile Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleUploadImageFile(e, (dataUrl, fileName) => {
                          const nextPath = `admin-uploads/${activeProvider.id}/${fileName}`;
                          setEditProvPhoto(nextPath);
                          upsertProviderRecord(activeProvider, {
                            photoUrl: dataUrl,
                            photoFilePath: nextPath,
                          });
                          onNotify('Provider profile photo uploaded!');
                        })
                      }
                    />
                  </label>
                </div>

                {/* Full Unwrapped Provider Details */}
                <div className="flex-1 min-w-0 w-full space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">Name</div>
                      <div className="text-sm font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                        {activeProvider.name}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">
                        Contact Number ({activeProvMeta?.dialCode || '+971'})
                      </div>
                      <div className="text-sm font-bold text-slate-950 break-all whitespace-normal mt-0.5 tabular-nums font-mono">
                        {formatPhoneWithCountryCode(
                          activeProvider.contactNumber,
                          activeProvMeta?.code
                        )}
                        {activeProvider.registrationProfile?.otpVerified && (
                          <span className="ml-2 inline-block px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-[10px] font-bold font-sans text-emerald-800">
                            OTP Verified
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">Email &amp; Nationality</div>
                      <div className="text-sm font-semibold text-slate-900 break-all whitespace-normal mt-0.5">
                        {activeProvider.email}
                        {activeProvider.registrationProfile?.emailOtpVerified && (
                          <span className="ml-2 inline-block px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-[10px] font-bold text-emerald-800">
                            Email OTP Verified
                          </span>
                        )}
                        {activeProvider.registrationProfile?.nationality && (
                          <div className="text-xs text-slate-700 mt-1">
                            Nationality:{' '}
                            <span className="font-bold text-slate-950">
                              {activeProvider.registrationProfile.nationality}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">
                        Country / Currency / City &amp; Area
                      </div>
                      <div className="text-sm font-semibold text-slate-900 break-words whitespace-normal mt-1 space-y-1">
                        {activeProvMeta && (
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-extrabold text-slate-900">
                            <CountryFlagBadge
                              code={activeProvMeta.code}
                              flag={activeProvMeta.flag}
                              name={activeProvMeta.name}
                              size={14}
                            />
                            <span>
                              {activeProvMeta.name} ({activeProvMeta.code} · {activeProvMeta.dialCode}) · {activeProvMeta.currency}
                            </span>
                          </div>
                        )}
                        <div>
                          {activeProvider.area}, {activeProvider.city} ({activeProvider.lat.toFixed(4)},{' '}
                          {activeProvider.lng.toFixed(4)})
                        </div>
                      </div>
                      {(activeProvider.registrationProfile?.fullAddress ||
                        activeProvider.registrationProfile?.shopAddress) && (
                        <div className="text-xs text-slate-700 mt-1">
                          {activeProvider.registrationProfile.fullAddress ||
                            activeProvider.registrationProfile.shopAddress}
                        </div>
                      )}
                    </div>
                    {(activeProvider.registrationProfile?.businessName ||
                      activeProvider.registrationProfile?.tradeLicenseNumber ||
                      activeProvider.registrationProfile?.workingHours ||
                      activeProvider.registrationProfile?.workingDays) && (
                      <div className="sm:col-span-2 rounded-lg bg-slate-50 border border-slate-200 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <div>
                          <div className="text-[10px] font-bold text-slate-500 uppercase">Business / Center Name</div>
                          <div className="font-bold text-slate-950">
                            {activeProvider.registrationProfile?.businessName || activeProvider.name}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-500 uppercase">Trade License No.</div>
                          <div className="font-mono font-bold text-slate-950">
                            {activeProvider.registrationProfile?.tradeLicenseNumber || '—'}
                            {activeProvider.registrationProfile?.tradeLicenseExpiryDate
                              ? ` (Exp: ${activeProvider.registrationProfile.tradeLicenseExpiryDate})`
                              : ''}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-500 uppercase">Working Hours &amp; Days</div>
                          <div className="font-semibold text-slate-900">
                            {activeProvider.registrationProfile?.workingHours
                              ? `${activeProvider.registrationProfile.workingHours.openTime} - ${activeProvider.registrationProfile.workingHours.closeTime}`
                              : 'Flexible'}
                            {activeProvider.registrationProfile?.workingDays?.length
                              ? ` · ${activeProvider.registrationProfile.workingDays.join(', ')}`
                              : ''}
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="sm:col-span-2 rounded-lg bg-blue-50 border border-blue-200 p-3">
                      <div className="text-[11px] font-bold text-blue-700 uppercase">
                        Service Type
                      </div>
                      <div className="text-sm font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                        {activeServiceLabel} — Role: {activeProvider.roleLabel}
                        {activeProvider.skill ? ` · Skill: ${activeProvider.skill}` : ''}
                        {activeProvider.serviceId === 'drive' && activeProvider.vehicleModel
                          ? ` · Vehicle: ${activeProvider.vehicleModel}`
                          : ''}
                      </div>
                    </div>
                  </div>

                  {/* 4 Partner Payout Methods + Live GPS */}
                  {activeProvider.registrationProfile && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
                        <span className="font-bold text-emerald-950">
                          4 Partner Payout Channels &amp; Live Location
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold uppercase text-[10px]">
                          Default:{' '}
                          {activeProvider.registrationProfile.defaultPayoutMethod === 'mobile'
                            ? `Mobile (${activeProvider.registrationProfile.mobilePaymentMethod || 'Mobile Pay'})`
                            : activeProvider.registrationProfile.defaultPayoutMethod === 'apple_pay'
                              ? 'Apple Pay'
                              : activeProvider.registrationProfile.defaultPayoutMethod === 'wallet'
                                ? 'In-App Wallet'
                                : 'Bank Account'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-lg bg-white border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center justify-between gap-2">
                            <span>1. Bank Account (Main)</span>
                            {activeProvider.registrationProfile.hasBankAccount === false && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold normal-case">
                                Cash Payment (No Bank)
                              </span>
                            )}
                          </div>
                          {activeProvider.registrationProfile.hasBankAccount === false ? (
                            <div className="mt-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-2 text-xs font-semibold text-amber-900">
                              hasBankAccount: false · Partner selected Cash Payment (No Bank Account).
                            </div>
                          ) : (
                            <div className="text-xs text-slate-700 break-all whitespace-normal mt-1 space-y-0.5">
                              <div>
                                Bank:{' '}
                                <span className="font-bold text-slate-950">
                                  {activeProvider.registrationProfile.bankDetails.bankName || '—'}
                                </span>{' '}
                                · Holder:{' '}
                                <span className="font-bold text-slate-950">
                                  {activeProvider.registrationProfile.bankDetails.accountHolderName || '—'}
                                </span>
                              </div>
                              <div>
                                Acc No:{' '}
                                <span className="font-mono text-slate-900 font-semibold">
                                  {activeProvider.registrationProfile.bankDetails.accountNumber || '—'}
                                </span>
                              </div>
                              <div>
                                IBAN:{' '}
                                <span className="font-mono text-blue-700 font-semibold">
                                  {activeProvider.registrationProfile.bankDetails.iban || '—'}
                                </span>
                              </div>
                              {activeProvider.registrationProfile.bankDetails.branchName && (
                                <div>
                                  Branch:{' '}
                                  <span className="font-semibold text-slate-900">
                                    {activeProvider.registrationProfile.bankDetails.branchName}
                                  </span>
                                </div>
                              )}
                              <div>
                                SWIFT:{' '}
                                <span className="font-mono text-emerald-700 font-bold">
                                  {activeProvider.registrationProfile.bankDetails.swiftCode || '—'}
                                </span>
                              </div>
                              {Array.isArray(activeProvider.registrationProfile.savedPayoutAccounts) &&
                                activeProvider.registrationProfile.savedPayoutAccounts.length > 0 && (
                                  <div className="pt-1.5 mt-1.5 border-t border-slate-200 space-y-1">
                                    <div className="text-[10px] font-extrabold uppercase text-slate-600">
                                      Saved Withdraw Accounts ({activeProvider.registrationProfile.savedPayoutAccounts.length})
                                    </div>
                                    {activeProvider.registrationProfile.savedPayoutAccounts.map((sa) => (
                                      <div
                                        key={sa.id}
                                        className="rounded bg-slate-50 border border-slate-200 px-2 py-1 text-[11px]"
                                      >
                                        <strong className="text-slate-900">{sa.bankName}</strong> ({sa.holderName}) ·{' '}
                                        <span className="font-mono text-blue-700">
                                          {sa.accountNumber || sa.mobileNumber || '—'}
                                        </span>
                                        {sa.isDefault ? ' [Default]' : ''}
                                      </div>
                                    ))}
                                  </div>
                                )}
                            </div>
                          )}
                        </div>

                        <div className="rounded-lg bg-white border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-500 uppercase">
                            2. Mobile Pay · 3. Apple Pay · 4. Wallet
                          </div>
                          <div className="text-xs text-slate-700 break-words whitespace-normal mt-1 space-y-1">
                            <div>
                              Mobile Pay:{' '}
                              <span className="font-bold text-slate-950">
                                {activeProvider.registrationProfile.mobilePaymentMethod || '—'}
                              </span>{' '}
                              ·{' '}
                              <span className="font-mono font-bold text-blue-700 break-all">
                                {activeProvider.registrationProfile.mobilePaymentNumber || '—'}
                              </span>
                            </div>
                            <div>
                              Apple Pay:{' '}
                              <span className="font-mono font-bold text-slate-950 break-all">
                                {activeProvider.registrationProfile.applePayAccount || 'Not linked'}
                              </span>
                            </div>
                            <div>
                              App Wallet:{' '}
                              <span className="font-bold text-emerald-700">
                                Earned {fmtProvAmt(activeProvider.totalEarning)} · Pending{' '}
                                {fmtProvAmt(activeProvider.pendingPayout)}
                              </span>
                            </div>
                            <div>
                              Live GPS:{' '}
                              {activeProvider.registrationProfile.liveLocation ? (
                                <span className="font-mono text-emerald-700 font-semibold">
                                  {activeProvider.registrationProfile.liveLocation.lat.toFixed(5)},{' '}
                                  {activeProvider.registrationProfile.liveLocation.lng.toFixed(5)} (
                                  {activeProvider.registrationProfile.liveLocation.capturedAt.slice(0, 10)})
                                </span>
                              ) : (
                                <span className="text-slate-600">Map Pin Used</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                      {(() => {
                        const rp = activeProvider.registrationProfile;
                        const coords = resolveEntityCoords({
                          lat: activeProvider.lat,
                          lng: activeProvider.lng,
                          liveLocation: rp?.liveLocation,
                          mapPin: rp?.mapPin,
                          countryCode: activeProvider.countryCode || rp?.countryCode,
                          countryName: rp?.countryName,
                          city: activeProvider.city || rp?.city,
                          area: activeProvider.area || rp?.area,
                        });
                        return (
                          <div className="mt-3">
                            <LocationPinCard
                              apiKey={mapsConfig.apiKey}
                              quotaExceeded={mapsConfig.quotaExceeded}
                              lat={coords.lat}
                              lng={coords.lng}
                              title={activeProvider.name}
                              address={
                                [activeProvider.area, activeProvider.city, rp?.countryName]
                                  .filter(Boolean)
                                  .join(', ') || activeProvider.city
                              }
                              region={activeProvider.countryCode || 'AE'}
                              heightClass="h-44"
                            />
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Clean Photo Status / Path */}
                  <div className="w-full rounded-lg bg-white border border-slate-200 p-3">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">
                      Profile Photo Source
                    </div>
                    <div className="text-xs font-mono text-slate-700 break-all whitespace-normal mt-1 leading-relaxed select-all">
                      {activeProvider.photoUrl && !isDummyOrMissingPhotoUrl(activeProvider.photoUrl)
                        ? activeProvider.photoFilePath ||
                          (activeProvider.photoUrl.startsWith('data:')
                            ? 'Uploaded custom profile photo (Saved)'
                            : activeProvider.photoUrl)
                        : getServiceDefaultFallbackPhoto(activeProvider.serviceId, 'profile_photo')}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Edit Contact & Photo Upload / Delete */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-2">
                  <div className="text-xs font-bold text-slate-900">Edit Contact Number</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editProvPhone}
                      onChange={(e) => setEditProvPhone(e.target.value)}
                      placeholder="+971 50 ..."
                      className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!canEditContact) {
                          onNotify('Permission required to edit contact numbers.');
                          return;
                        }
                        const clean = editProvPhone.trim();
                        if (!clean) {
                          onNotify('Please enter a valid contact number.');
                          return;
                        }
                        upsertProviderRecord(activeProvider, { contactNumber: clean });
                        onNotify('Contact Number Updated!');
                      }}
                      className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold"
                    >
                      Save
                    </button>
                  </div>
                </div>

                <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      Update / Delete Profile Photo
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!canManagePhotos) {
                          onNotify('Permission required to manage photos.');
                          return;
                        }
                        setEditProvPhoto('');
                        upsertProviderRecord(activeProvider, { photoUrl: '', photoFilePath: '' });
                        onNotify('Profile photo deleted.');
                      }}
                      className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold"
                    >
                      Delete Photo
                    </button>
                  </div>

                  {/* Direct Upload Photo Box */}
                  <label className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation flex items-center justify-center gap-2 w-full rounded-lg border-2 border-dashed border-blue-400 bg-blue-50 hover:bg-blue-100 px-3 py-2 text-xs font-bold text-blue-800">
                    <span className="material-symbols-outlined text-[16px]">upload_file</span>
                    <span>Choose Photo File to Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleUploadImageFile(e, (dataUrl, fileName) => {
                          const nextPath = `admin-uploads/${activeProvider.id}/${fileName}`;
                          setEditProvPhoto(nextPath);
                          upsertProviderRecord(activeProvider, {
                            photoUrl: dataUrl,
                            photoFilePath: nextPath,
                          });
                          onNotify('Profile photo uploaded & saved!');
                        })
                      }
                    />
                  </label>

                  {/* Optional Direct Image URL / Path Save */}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={editProvPhoto}
                      onChange={(e) => setEditProvPhoto(e.target.value)}
                      placeholder="/assets/... or https://..."
                      className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!canManagePhotos) {
                          onNotify('Permission required to save photo URL.');
                          return;
                        }
                        const clean = editProvPhoto.trim();
                        if (!clean) {
                          onNotify('Upload a photo above or enter an image URL.');
                          return;
                        }
                        upsertProviderRecord(activeProvider, {
                          photoUrl: clean,
                          photoFilePath: clean,
                        });
                        onNotify('Provider photo URL saved!');
                      }}
                      className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditProvPhoto('');
                        upsertProviderRecord(activeProvider, { photoUrl: '', photoFilePath: '' });
                        onNotify('Provider photo cleared.');
                      }}
                      className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                    >
                      Del
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. SERVICE / MENU / PRODUCT DETAIL - FULL VIEW (ALL 6 SERVICES) */}
            <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                <div>
                  <h4 className="text-sm font-bold text-slate-950 uppercase tracking-wide">
                    2. Service / Menu / Product Detail - Full View
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    {activeProvider.serviceId === 'drive'
                      ? 'Smart Drive — Vehicle Detail, Plate & Photo (Full Editable View)'
                      : activeProvider.serviceId === 'spa'
                        ? 'SPA Center — Full Services List (Hair Cut, Moroccan Bath, HydraFacial) · Click any item for Full Detail'
                        : activeProvider.serviceId === 'homeservices'
                          ? 'Home Service — Plumber / Electrician / AC Services · Click any service for Full Detail'
                          : activeProvider.serviceId === 'marketplace'
                            ? 'Marketplace Seller — Products Catalog & Stock · Click any product for Full Detail'
                            : activeProvider.serviceId === 'eats'
                              ? 'Smart Eats — Restaurant Menu Items & Pricing · Click any dish for Full Detail'
                              : 'MART — Store Products & Stock · Click any item for Full Detail'}
                  </p>
                </div>

                {activeProvider.serviceId !== 'drive' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatalogItemId(null);
                      setCatName('');
                      setCatPrice('95');
                      setCatStock('20');
                      setCatDuration('45 mins');
                      setCatCategory('General');
                      setCatVegType('Non-Veg');
                      setCatPhoto('');
                      setCatPhotos([]);
                      setCatPhotoError(null);
                      setShowAddCatalogForm((v) => !v);
                    }}
                    className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-xs font-bold shadow-xs transition-all"
                  >
                    {showAddCatalogForm ? 'Close Form' : '+ Add New Service / Item'}
                  </button>
                )}
              </div>

              {activeProvider.serviceId === 'drive' ? (
                /* SMART DRIVE VEHICLE FULL VIEW + EDIT */
                <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    <div className="w-full sm:w-56 shrink-0 space-y-2">
                      <AdminPhotoUploadBox
                        label="Vehicle Photo"
                        value={drivePhoto}
                        emptyText="📷 Tap To Upload Photo"
                        fallbackIcon="directions_car"
                        onChange={(dataUrl) => {
                          setDrivePhoto(dataUrl);
                          const vKey = getPartnerKey('drive', activeProvider.id);
                          upsertPartnerDriveVehicle(vKey, {
                            vehicleName: driveCarName || 'Toyota Camry Hybrid',
                            model: driveModel || '2025 Sedan · Comfort',
                            plateNumber: drivePlate || 'DXB K-48219',
                            vehiclePhoto: dataUrl,
                            liveLat: activeProvider.lat,
                            liveLng: activeProvider.lng,
                            shareLiveLocation: true,
                          });
                          upsertProviderRecord(activeProvider, { carPhotoUrl: dataUrl });
                        }}
                        onUploaded={() => onNotify('Photo Uploaded ✅')}
                        onZoom={(url) =>
                          openZoom({
                            title: `${driveCarName || activeProvider.vehicleModel} — Vehicle Photo`,
                            subtitle: `Driver: ${activeProvider.name} · Plate: ${drivePlate}`,
                            src: url,
                            filePath: '',
                          })
                        }
                      />
                    </div>

                    <div className="flex-1 min-w-0 w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Car Name
                        </label>
                        <input
                          type="text"
                          value={driveCarName}
                          onChange={(e) => setDriveCarName(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-slate-950"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Model / Category
                        </label>
                        <input
                          type="text"
                          value={driveModel}
                          onChange={(e) => setDriveModel(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-slate-950"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Number Plate
                        </label>
                        <input
                          type="text"
                          value={drivePlate}
                          onChange={(e) => setDrivePlate(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono font-bold text-slate-950"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                          Color
                        </label>
                        <input
                          type="text"
                          value={driveColor}
                          onChange={(e) => setDriveColor(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-slate-950"
                        />
                      </div>
                      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] font-semibold text-slate-600">
                          Driver: <strong className="text-slate-950">{activeProvider.name}</strong> · Pin:{' '}
                          {activeProvider.lat.toFixed(4)}, {activeProvider.lng.toFixed(4)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const vKey = getPartnerKey('drive', activeProvider.id);
                            const cleanName = driveCarName.trim() || 'Toyota Camry Hybrid';
                            const cleanModel = driveModel.trim() || '2025 Sedan';
                            const cleanPlate = drivePlate.trim() || 'DXB K-48219';
                            const cleanPhoto = drivePhoto || '/assets/aistudio/Car_fb9ee617.jpg';
                            upsertPartnerDriveVehicle(vKey, {
                              vehicleName: cleanName,
                              model: cleanModel,
                              plateNumber: cleanPlate,
                              vehiclePhoto: cleanPhoto,
                              liveLat: activeProvider.lat,
                              liveLng: activeProvider.lng,
                              shareLiveLocation: true,
                            });
                            upsertProviderRecord(activeProvider, {
                              vehicleModel: cleanName,
                              vehicleColor: driveColor.trim() || 'Pearl White',
                              plateNumber: cleanPlate,
                              carPhotoUrl: cleanPhoto,
                            });
                            onNotify('Vehicle details saved!');
                          }}
                          className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                        >
                          Save Vehicle Details
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* SPA / EATS / MART / MARKETPLACE / HOME SERVICE FULL CATALOG VIEW */
                <div className="space-y-3">
                  {showAddCatalogForm && (
                    <div className="rounded-xl bg-orange-50 border border-orange-200 p-4 space-y-3 text-xs">
                      <div className="font-bold text-slate-950 text-sm">
                        {editingCatalogItemId ? 'Edit Service / Item' : '+ Add New Service / Item'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={catName}
                          onChange={(e) => setCatName(e.target.value)}
                          placeholder="Name (e.g. Gold Facial, Biryani, AC Service) *"
                          className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-slate-900"
                        />
                        <input
                          type="text"
                          value={catCategory}
                          onChange={(e) => setCatCategory(e.target.value)}
                          placeholder="Category"
                          className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-slate-900"
                        />
                        <input
                          type="number"
                          min={1}
                          value={catPrice}
                          onChange={(e) => setCatPrice(e.target.value)}
                          placeholder="Price *"
                          className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-slate-900"
                        />
                      </div>

                      {/* Real 200x200 Photo Upload Box (Marketplace supports up to 4 photos) */}
                      <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-2">
                        {activeProvider.serviceId === 'marketplace' ? (
                          <AdminMultiPhotoUploadBox
                            photos={catPhotos}
                            maxPhotos={4}
                            errorMsg={catPhotoError}
                            onChange={(nextPhotos) => {
                              setCatPhotos(nextPhotos);
                              setCatPhoto(nextPhotos[0] ?? '');
                              if (nextPhotos.length > 0) setCatPhotoError(null);
                            }}
                            onUploaded={() => onNotify('Photo Uploaded ✅')}
                            onZoom={(url) =>
                              openZoom({
                                title: catName.trim() || 'Item Photo Preview',
                                src: url,
                                filePath: '',
                              })
                            }
                          />
                        ) : (
                          <AdminPhotoUploadBox
                            label="Item Photo *"
                            value={catPhoto}
                            emptyText="📷 Tap To Upload Photo"
                            errorMsg={catPhotoError}
                            onChange={(url) => {
                              setCatPhoto(url);
                              setCatPhotos(url ? [url] : []);
                              if (url) setCatPhotoError(null);
                            }}
                            onUploaded={() => onNotify('Photo Uploaded ✅')}
                            onZoom={(url) =>
                              openZoom({
                                title: catName.trim() || 'Item Photo Preview',
                                src: url,
                                filePath: '',
                              })
                            }
                          />
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {(activeProvider.serviceId === 'spa' ||
                          activeProvider.serviceId === 'homeservices') && (
                          <input
                            type="text"
                            value={catDuration}
                            onChange={(e) => setCatDuration(e.target.value)}
                            placeholder="Time (e.g. 60 min)"
                            className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-slate-900"
                          />
                        )}
                        {(activeProvider.serviceId === 'mart' ||
                          activeProvider.serviceId === 'marketplace' ||
                          activeProvider.serviceId === 'eats') && (
                          <input
                            type="number"
                            min={0}
                            value={catStock}
                            onChange={(e) => setCatStock(e.target.value)}
                            placeholder="Stock Qty"
                            className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-slate-900"
                          />
                        )}
                        {activeProvider.serviceId === 'eats' && (
                          <select
                            value={catVegType}
                            onChange={(e) => setCatVegType(e.target.value as 'Veg' | 'Non-Veg')}
                            className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-slate-900"
                          >
                            <option value="Non-Veg">Non-Veg</option>
                            <option value="Veg">Veg</option>
                          </select>
                        )}
                      </div>

                      {catPhotoError && (
                        <div className="px-3 py-2 rounded-lg bg-red-50 border border-[#EF4444] text-[#DC2626] text-xs font-extrabold">
                          ⚠️ {catPhotoError}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddCatalogForm(false);
                            setEditingCatalogItemId(null);
                            setCatPhotoError(null);
                          }}
                          className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const priceNum = Number(catPrice);
                            if (!catName.trim() || !Number.isFinite(priceNum) || priceNum <= 0) {
                              triggerHaptic([40, 30, 40]);
                              onNotify('Enter a valid item name and price.');
                              return;
                            }
                            const sid = activeProvider.serviceId as AppServiceId;
                            const uploadedList =
                              sid === 'marketplace'
                                ? catPhotos.filter((u) => Boolean(u && u.trim()))
                                : catPhoto.trim()
                                  ? [catPhoto.trim()]
                                  : [];
                            if (uploadedList.length === 0) {
                              setCatPhotoError('Please Upload Photo First');
                              triggerHaptic([40, 30, 40]);
                              onNotify('Please Upload Photo First');
                              return;
                            }
                            setCatPhotoError(null);
                            const patch: Omit<PartnerCatalogItem, 'id'> = {
                              serviceId: sid,
                              name: catName.trim(),
                              price: priceNum,
                              stock:
                                sid === 'mart' || sid === 'marketplace' || sid === 'eats'
                                  ? Math.max(0, Number(catStock) || 0)
                                  : undefined,
                              durationLabel:
                                sid === 'spa' || sid === 'homeservices'
                                  ? catDuration.trim() || '60 min'
                                  : undefined,
                              vegType: sid === 'eats' ? catVegType : undefined,
                              category: catCategory.trim() || 'General',
                              photos: uploadedList,
                              available: true,
                            };
                            if (editingCatalogItemId) {
                              updatePartnerCatalogItem(sid, editingCatalogItemId, patch);
                              onNotify(`Updated "${patch.name}"!`);
                            } else {
                              addPartnerCatalogItem(patch);
                              onNotify(`Added "${patch.name}"!`);
                            }
                            triggerHaptic(35);
                            setShowAddCatalogForm(false);
                            setEditingCatalogItemId(null);
                            setCatName('');
                            setCatPhoto('');
                            setCatPhotos([]);
                          }}
                          className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-5 py-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white font-extrabold shadow-xs transition-all"
                        >
                          {editingCatalogItemId ? 'Save Changes' : '+ Add Item'}
                        </button>
                      </div>
                    </div>
                  )}

                  {activeServiceCatalogItems.length === 0 ? (
                    <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-6 text-center text-xs text-slate-600">
                      No service items listed yet. Click "+ Add New Service / Item" above to add one.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {activeServiceCatalogItems.map((item) => {
                        const imgSrc =
                          item.photos?.[0] || `/assets/services/svc_${activeProvider.serviceId}.jpg`;
                        return (
                          <div
                            key={item.id}
                            className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 flex flex-col justify-between gap-2.5"
                          >
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                title="Click to Zoom Full Screen"
                                onClick={() =>
                                  openZoom({
                                    title: item.name,
                                    subtitle: `${fmtProvAmt(item.price)}${item.durationLabel ? ` · ${item.durationLabel}` : ''}`,
                                    src: imgSrc,
                                    filePath: '',
                                  })
                                }
                                className="relative z-10 pointer-events-auto cursor-zoom-in touch-manipulation w-20 h-20 rounded-xl bg-white border border-slate-300 overflow-hidden shrink-0"
                              >
                                <ResilientImage
                                  src={imgSrc}
                                  alt={item.name}
                                  className="w-full h-full object-cover block"
                                  fallbackIcon="inventory_2"
                                />
                                <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-slate-950/75 text-white text-[9px] font-bold">
                                  🔍
                                </span>
                              </button>
                              <div className="min-w-0 flex-1 space-y-1">
                                <button
                                  type="button"
                                  onClick={() => setServiceItemDetailModal(item)}
                                  className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation text-left text-xs font-bold text-slate-950 hover:text-orange-600 break-words whitespace-normal"
                                >
                                  {item.name}
                                </button>
                                <div className="text-xs font-extrabold text-orange-600 tabular-nums">
                                  {fmtProvAmt(item.price)}
                                  {item.durationLabel && (
                                    <span className="text-slate-700 font-semibold">
                                      {' '}
                                      · Time: {item.durationLabel}
                                    </span>
                                  )}
                                  {item.stock !== undefined && (
                                    <span className="text-slate-700 font-semibold">
                                      {' '}
                                      · Stock: {item.stock}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-600 flex flex-wrap gap-1.5">
                                  {item.category && <span>{item.category}</span>}
                                  {item.vegType && <span>· {item.vegType}</span>}
                                  <span
                                    className={`font-bold ${
                                      item.available ? 'text-emerald-700' : 'text-red-700'
                                    }`}
                                  >
                                    · {item.available ? 'Available' : 'Hidden'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200">
                              <button
                                type="button"
                                onClick={() => setServiceItemDetailModal(item)}
                                className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-2.5 py-1 rounded bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-900"
                              >
                                Full Detail
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  triggerHaptic(25);
                                  setEditingProviderPhotoItem({
                                    item,
                                    photos:
                                      item.photos && item.photos.length > 0
                                        ? item.photos
                                        : [imgSrc],
                                  });
                                }}
                                className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-2.5 py-1 rounded bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-95 text-white text-[11px] font-bold transition-all"
                              >
                                Edit Photo
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatalogItemId(item.id);
                                  setCatName(item.name);
                                  setCatPrice(String(item.price));
                                  setCatStock(String(item.stock ?? 20));
                                  setCatDuration(item.durationLabel || '60 min');
                                  setCatCategory(item.category || 'General');
                                  setCatVegType(item.vegType || 'Non-Veg');
                                  setCatPhoto(item.photos?.[0] || '');
                                  setCatPhotos(item.photos ?? []);
                                  setCatPhotoError(null);
                                  setShowAddCatalogForm(true);
                                }}
                                className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  togglePartnerCatalogAvailability(
                                    activeProvider.serviceId as AppServiceId,
                                    item.id
                                  );
                                  onNotify(`Updated availability for ${item.name}.`);
                                }}
                                className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold"
                              >
                                {item.available ? 'Hide' : 'Show'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  triggerHaptic(30);
                                  deletePartnerCatalogItem(
                                    activeProvider.serviceId as AppServiceId,
                                    item.id
                                  );
                                  onNotify(`Deleted "${item.name}".`);
                                }}
                                className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation ml-auto px-2.5 py-1 rounded bg-[#EF4444] hover:bg-[#DC2626] active:scale-95 text-white text-[11px] font-bold transition-all"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Edit Photo Modal for Provider Catalog Item */}
                  {editingProviderPhotoItem && (
                    <div
                      className="fixed inset-0 z-[180] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
                      onClick={() => setEditingProviderPhotoItem(null)}
                    >
                      <div
                        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-4 space-y-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2">
                          <h4 className="text-sm font-extrabold text-slate-950 truncate">
                            Edit Photo — {editingProviderPhotoItem.item.name}
                          </h4>
                          <button
                            type="button"
                            onClick={() => setEditingProviderPhotoItem(null)}
                            className="w-8 h-8 rounded-full bg-[#EF4444] hover:bg-[#DC2626] text-white flex items-center justify-center cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                          </button>
                        </div>

                        {activeProvider.serviceId === 'marketplace' ? (
                          <AdminMultiPhotoUploadBox
                            photos={editingProviderPhotoItem.photos}
                            maxPhotos={4}
                            onChange={(nextPhotos) =>
                              setEditingProviderPhotoItem((prev) =>
                                prev ? { ...prev, photos: nextPhotos } : prev
                              )
                            }
                            onUploaded={() => onNotify('Photo Uploaded ✅')}
                            onZoom={(url) =>
                              openZoom({
                                title: editingProviderPhotoItem.item.name,
                                src: url,
                                filePath: '',
                              })
                            }
                          />
                        ) : (
                          <div className="flex justify-center">
                            <AdminPhotoUploadBox
                              value={editingProviderPhotoItem.photos[0] ?? ''}
                              onChange={(url) =>
                                setEditingProviderPhotoItem((prev) =>
                                  prev ? { ...prev, photos: url ? [url] : [] } : prev
                                )
                              }
                              onUploaded={() => onNotify('Photo Uploaded ✅')}
                              onZoom={(url) =>
                                openZoom({
                                  title: editingProviderPhotoItem.item.name,
                                  src: url,
                                  filePath: '',
                                })
                              }
                            />
                          </div>
                        )}

                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                          <button
                            type="button"
                            onClick={() => setEditingProviderPhotoItem(null)}
                            className="px-4 py-2 rounded-xl bg-slate-200 text-slate-900 text-xs font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const validPhotos = editingProviderPhotoItem.photos.filter((u) =>
                                Boolean(u && u.trim())
                              );
                              if (validPhotos.length === 0) {
                                triggerHaptic([40, 30, 40]);
                                onNotify('Please Upload Photo First');
                                return;
                              }
                              updatePartnerCatalogItem(
                                activeProvider.serviceId as AppServiceId,
                                editingProviderPhotoItem.item.id,
                                { photos: validPhotos }
                              );
                              triggerHaptic(35);
                              setEditingProviderPhotoItem(null);
                              onNotify('Photo Uploaded ✅');
                            }}
                            className="px-5 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-xs font-extrabold cursor-pointer transition-all"
                          >
                            Save Photo
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Mandatory Rejection Reason Input & Ask For More Document Controls */}
            <div className="space-y-3">
              <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-950">
                    1. Reject With Mandatory Reason
                  </span>
                  {activeProvider.rejectReason && (
                    <span className="text-xs text-red-700 font-semibold break-words whitespace-normal">
                      Last Rejection Reason: {activeProvider.rejectReason}
                    </span>
                  )}
                </div>
                {inlineRejectError && (
                  <div className="rounded-lg bg-red-600 text-white px-3 py-1.5 text-xs font-bold">
                    {inlineRejectError}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    ref={rejectInputRef}
                    type="text"
                    value={rejectReasonInput}
                    onChange={(e) => {
                      setRejectReasonInput(e.target.value);
                      if (inlineRejectError) setInlineRejectError(null);
                    }}
                    placeholder="Write exact rejection reason here (e.g. Blurry ID Back, Expired Trade License)..."
                    className="flex-1 min-w-0 bg-white border border-red-300 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!canVerifyDocs) {
                        onNotify('Permission required to reject providers.');
                        return;
                      }
                      if (!rejectReasonInput.trim()) {
                        triggerRejectValidationError();
                        return;
                      }
                      upsertProviderRecord(activeProvider, {
                        status: 'rejected',
                        rejectReason: rejectReasonInput.trim(),
                      });
                      setRejectReasonInput('');
                      setInlineRejectError(null);
                      onNotify(`${activeProvider.name} rejected with reason.`);
                    }}
                    className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0"
                  >
                    Reject Whole Provider
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-950">
                    2. Ask For More Document (Notify Partner &amp; Request Upload)
                  </span>
                  {activeProvider.moreDocsRequestNote && (
                    <span className="text-xs text-blue-800 font-semibold break-words whitespace-normal">
                      Current Request: {activeProvider.moreDocsRequestNote}
                    </span>
                  )}
                </div>
                {inlineMoreDocsError && (
                  <div className="rounded-lg bg-blue-700 text-white px-3 py-1.5 text-xs font-bold">
                    {inlineMoreDocsError}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={moreDocsNoteInput}
                    onChange={(e) => {
                      setMoreDocsNoteInput(e.target.value);
                      if (inlineMoreDocsError) setInlineMoreDocsError(null);
                    }}
                    placeholder="Specify which document is needed (e.g. Clearer Trade License photo, Mulkiya Back, Spa Inside Photos)..."
                    className="flex-1 min-w-0 bg-white border border-blue-300 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!canVerifyDocs) {
                        onNotify('Permission required to request documents.');
                        return;
                      }
                      const note = moreDocsNoteInput.trim();
                      if (!note) {
                        setInlineMoreDocsError('Please write which additional document is required.');
                        return;
                      }
                      upsertProviderRecord(activeProvider, {
                        status: 'more_docs_requested',
                        moreDocsRequestNote: note,
                        requestedDocs: [note],
                      });
                      setInlineMoreDocsError(null);
                      onNotify(`Requested additional document from ${activeProvider.name}.`);
                    }}
                    className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
                  >
                    Ask For More Document
                  </button>
                </div>
              </div>
            </div>

            {/* 3. UNIFIED UPLOADED DOCUMENTS - PHOTOS (ALL 7 PARTNER TYPES) */}
            <PartnerDocumentsSection
              partnerId={activeProvider.id}
              partnerName={activeProvider.name}
              serviceId={activeProvider.originalServiceId || activeProvider.serviceId}
              registrationProfile={
                hydratedRpByProviderId[activeProvider.id] ?? activeProvider.registrationProfile
              }
              providerDocuments={activeProvider.documents}
              fallbackPhotoUrl={activeProvider.photoFilePath || activeProvider.photoUrl}
              canVerify={canVerifyDocs}
              onNotify={onNotify}
              onRegistrationProfileHydrated={(fullRp) => {
                setHydratedRpByProviderId((prev) => ({ ...prev, [activeProvider.id]: fullRp }));
              }}
            />

            {/* 5. SERVICE-SPECIFIC SUBMITTED PROFILE & MULTI-PHOTO GALLERIES */}
            {(hydratedRpByProviderId[activeProvider.id] ?? activeProvider.registrationProfile) && (() => {
              const rp =
                hydratedRpByProviderId[activeProvider.id] ?? activeProvider.registrationProfile!;
              return (
                <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
                  <div className="border-b border-slate-200 pb-2.5">
                    <h4 className="text-sm font-bold text-slate-950 uppercase tracking-wide">
                      5. Service-Specific Submitted Details &amp; All Photos ({activeServiceLabel})
                    </h4>
                  </div>

                  {/* SPA CENTER PARTNER */}
                  {rp.spaDetails && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">SPA Center Name</div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                            {rp.spaDetails.spaName}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Timing & Gender Type</div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                            {rp.spaDetails.openTime} - {rp.spaDetails.closeTime} · {rp.spaDetails.genderType}
                          </div>
                        </div>
                        <div className="sm:col-span-2 rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">SPA Center Address</div>
                          <div className="text-slate-900 font-medium break-words whitespace-normal mt-0.5">
                            {rp.spaDetails.address}
                          </div>
                        </div>
                        <div className="sm:col-span-2 rounded-lg bg-emerald-50 border border-emerald-200 p-3 space-y-1.5">
                          <div className="text-[11px] font-bold text-emerald-800 uppercase">Services Offered</div>
                          <div className="text-emerald-950 font-bold break-words whitespace-normal">
                            {[...rp.spaDetails.servicesOffered, ...rp.spaDetails.customServices].join(', ') || 'Can be added in Partner Studio'}
                          </div>
                          {rp.spaDetails.servicePriceList && rp.spaDetails.servicePriceList.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {rp.spaDetails.servicePriceList.map((sp) => (
                                <span
                                  key={sp.id}
                                  className="px-2 py-0.5 rounded bg-white border border-emerald-300 text-[11px] font-semibold text-emerald-950 tabular-nums"
                                >
                                  {sp.name}: {sp.price}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {rp.spaDetails.photos.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-bold text-slate-900">
                            SPA Center Photos ({rp.spaDetails.photos.length})
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {rp.spaDetails.photos.map((ph, idx) => (
                              <div key={idx} className="space-y-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openZoom({
                                      title: `${rp.spaDetails!.spaName} — Photo ${idx + 1}`,
                                      subtitle: 'SPA Center Gallery',
                                      src: ph.url,
                                      filePath: ph.filePath,
                                    })
                                  }
                                  className="relative w-full h-36 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                                >
                                  <ResilientImage
                                    src={
                                      ph.url && !isDummyOrMissingPhotoUrl(ph.url)
                                        ? ph.url
                                        : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                    }
                                    alt={`SPA ${idx + 1}`}
                                    className="w-full h-full object-contain block"
                                    fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                                  />
                                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-white/95 text-[10px] font-bold text-slate-900 border border-slate-300 shadow-xs">
                                    Zoom
                                  </span>
                                </button>
                                <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                                  {ph.filePath}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {rp.spaDetails.staffList.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-bold text-slate-900">
                            Submitted Staff List ({rp.spaDetails.staffList.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {rp.spaDetails.staffList.map((st) => (
                              <div
                                key={st.id}
                                className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-2.5 flex items-start gap-3"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    openZoom({
                                      title: `${st.name} — Staff Photo`,
                                      subtitle: `${st.service} · ${st.timing}`,
                                      src: st.photo.url,
                                      filePath: st.photo.filePath,
                                    })
                                  }
                                  className="w-16 h-16 rounded-lg bg-white border border-slate-300 overflow-hidden shrink-0 cursor-zoom-in p-0.5"
                                >
                                  <ResilientImage
                                    src={
                                      st.photo.url && !isDummyOrMissingPhotoUrl(st.photo.url)
                                        ? st.photo.url
                                        : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                    }
                                    alt={st.name}
                                    className="w-full h-full object-contain block"
                                    fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                                  />
                                </button>
                                <div className="min-w-0 flex-1 text-xs space-y-0.5">
                                  <div className="font-bold text-slate-950 break-words whitespace-normal">
                                    {st.name}
                                  </div>
                                  <div className="text-orange-700 font-semibold break-words whitespace-normal">
                                    {st.service} · {st.timing}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                                    {st.photo.filePath}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* HOME SERVICE TECHNICIAN */}
                  {rp.homeServiceDetails && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Skills / Category</div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                            {rp.homeServiceDetails.skills.join(', ')}
                            {rp.homeServiceDetails.otherSkill ? ` (${rp.homeServiceDetails.otherSkill})` : ''}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Experience & Charges</div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5 tabular-nums">
                            {rp.homeServiceDetails.experienceYears} yrs · Visit: {rp.homeServiceDetails.visitCharge} · Per Hr:{' '}
                            {rp.homeServiceDetails.perHourCharge}
                          </div>
                        </div>
                        <div className="sm:col-span-2 rounded-lg bg-teal-50 border border-teal-200 p-3 space-y-1.5">
                          <div className="text-[11px] font-bold text-teal-800 uppercase">
                            Service Area / City Covered &amp; Service Price List
                          </div>
                          <div className="text-teal-950 font-semibold break-words whitespace-normal">
                            {rp.homeServiceDetails.serviceAreaCity || rp.city}
                            {rp.homeServiceDetails.workingAreas.length > 0
                              ? ` · ${rp.homeServiceDetails.workingAreas.map((a) => a.name).join(', ')}`
                              : ''}
                          </div>
                          {rp.homeServiceDetails.servicePriceList &&
                            rp.homeServiceDetails.servicePriceList.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {rp.homeServiceDetails.servicePriceList.map((item) => (
                                  <span
                                    key={item.id}
                                    className="px-2 py-0.5 rounded bg-white border border-teal-300 text-[11px] font-semibold text-teal-950 tabular-nums"
                                  >
                                    {item.serviceName}: {item.price}
                                  </span>
                                ))}
                              </div>
                            )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {rp.homeServiceDetails.workPhotos.map((ph, idx) => (
                          <div key={idx} className="space-y-1">
                            <div className="text-[11px] font-bold text-slate-900">
                              Previous Work #{idx + 1}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                openZoom({
                                  title: `${activeProvider.name} — Previous Work Photo ${idx + 1}`,
                                  subtitle: 'Home Service Technician',
                                  src: ph.url,
                                  filePath: ph.filePath,
                                })
                              }
                              className="relative w-full h-36 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                            >
                              <ResilientImage
                                src={
                                  ph.url && !isDummyOrMissingPhotoUrl(ph.url)
                                    ? ph.url
                                    : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                }
                                alt={`Work ${idx + 1}`}
                                className="w-full h-full object-contain block"
                                fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                              />
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-white/95 text-[10px] font-bold text-slate-900 border border-slate-300 shadow-xs">
                                Zoom
                              </span>
                            </button>
                            <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                              {ph.filePath}
                            </div>
                          </div>
                        ))}
                        {rp.homeServiceDetails.toolsPhoto.url && (
                          <div className="space-y-1">
                            <div className="text-[11px] font-bold text-slate-900">Tools Photo</div>
                            <button
                              type="button"
                              onClick={() =>
                                openZoom({
                                  title: `${activeProvider.name} — Tools Photo`,
                                  subtitle: 'Home Service Technician',
                                  src: rp.homeServiceDetails!.toolsPhoto.url,
                                  filePath: rp.homeServiceDetails!.toolsPhoto.filePath,
                                })
                              }
                              className="relative w-full h-36 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                            >
                              <ResilientImage
                                src={
                                  rp.homeServiceDetails.toolsPhoto.url &&
                                  !isDummyOrMissingPhotoUrl(rp.homeServiceDetails.toolsPhoto.url)
                                    ? rp.homeServiceDetails.toolsPhoto.url
                                    : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                }
                                alt="Tools"
                                className="w-full h-full object-contain block"
                                fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                              />
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-white/95 text-[10px] font-bold text-slate-900 border border-slate-300 shadow-xs">
                                Zoom
                              </span>
                            </button>
                            <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                              {rp.homeServiceDetails.toolsPhoto.filePath}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* EATS RESTAURANT PARTNER */}
                  {rp.eatsDetails && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Restaurant Name</div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                            {rp.eatsDetails.restaurantName}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">
                            Timing, Delivery &amp; Prep Time
                          </div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5 tabular-nums">
                            {rp.eatsDetails.openTime} - {rp.eatsDetails.closeTime} · Delivery:{' '}
                            {rp.eatsDetails.deliveryAvailable || 'Yes'} · Prep:{' '}
                            {rp.eatsDetails.preparationTime || '25 mins'}
                          </div>
                        </div>
                        <div className="sm:col-span-2 rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Restaurant Address</div>
                          <div className="text-slate-900 font-medium break-words whitespace-normal mt-0.5">
                            {rp.eatsDetails.address}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold text-slate-900">
                          Restaurant Logo & Photos ({rp.eatsDetails.photos.length})
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {rp.eatsDetails.logo.url && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-bold text-orange-700">Logo</div>
                              <button
                                type="button"
                                onClick={() =>
                                  openZoom({
                                    title: `${rp.eatsDetails!.restaurantName} — Logo`,
                                    src: rp.eatsDetails!.logo.url,
                                    filePath: rp.eatsDetails!.logo.filePath,
                                  })
                                }
                                className="relative w-full h-32 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                              >
                                <ResilientImage
                                  src={
                                    rp.eatsDetails.logo.url &&
                                    !isDummyOrMissingPhotoUrl(rp.eatsDetails.logo.url)
                                      ? rp.eatsDetails.logo.url
                                      : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                  }
                                  alt="Logo"
                                  className="w-full h-full object-contain block"
                                  fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                                />
                              </button>
                              <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                                {rp.eatsDetails.logo.filePath}
                              </div>
                            </div>
                          )}
                          {rp.eatsDetails.photos.map((ph, idx) => (
                            <div key={idx} className="space-y-1">
                              <div className="text-[11px] font-bold text-slate-900">Photo #{idx + 1}</div>
                              <button
                                type="button"
                                onClick={() =>
                                  openZoom({
                                    title: `${rp.eatsDetails!.restaurantName} — Photo ${idx + 1}`,
                                    src: ph.url,
                                    filePath: ph.filePath,
                                  })
                                }
                                className="relative w-full h-32 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                              >
                                <ResilientImage
                                  src={
                                    ph.url && !isDummyOrMissingPhotoUrl(ph.url)
                                      ? ph.url
                                      : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                  }
                                  alt={`Restaurant ${idx + 1}`}
                                  className="w-full h-full object-contain block"
                                  fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                                />
                              </button>
                              <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                                {ph.filePath}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {rp.eatsDetails.menuList.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-bold text-slate-900">
                            Submitted Menu List ({rp.eatsDetails.menuList.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {rp.eatsDetails.menuList.map((item) => (
                              <div
                                key={item.id}
                                className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-2.5 flex items-start gap-3"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    openZoom({
                                      title: `${item.name} — Menu Item`,
                                      subtitle: `Price: ${item.price}`,
                                      src: item.photo.url,
                                      filePath: item.photo.filePath,
                                    })
                                  }
                                  className="w-16 h-16 rounded-lg bg-white border border-slate-300 overflow-hidden shrink-0 cursor-zoom-in p-0.5"
                                >
                                  <ResilientImage
                                    src={
                                      item.photo.url && !isDummyOrMissingPhotoUrl(item.photo.url)
                                        ? item.photo.url
                                        : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                    }
                                    alt={item.name}
                                    className="w-full h-full object-contain block"
                                    fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                                  />
                                </button>
                                <div className="min-w-0 flex-1 text-xs space-y-0.5">
                                  <div className="font-bold text-slate-950 break-words whitespace-normal">{item.name}</div>
                                  <div className="text-emerald-700 font-bold tabular-nums">Price: {item.price}</div>
                                  <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                                    {item.photo.filePath}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* MART STORE OWNER */}
                  {rp.martDetails && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Store Name & Delivery Type</div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                            {rp.martDetails.storeName} · {rp.martDetails.deliveryType}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">
                            Store Timing, Min Order &amp; Delivery Time
                          </div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5 tabular-nums">
                            {rp.martDetails.openTime} - {rp.martDetails.closeTime}
                            {rp.martDetails.minOrderAmount !== undefined
                              ? ` · Min Order: ${rp.martDetails.minOrderAmount}`
                              : ''}
                            {rp.martDetails.deliveryTime
                              ? ` · Delivery: ${rp.martDetails.deliveryTime}`
                              : ''}
                          </div>
                        </div>
                        <div className="sm:col-span-2 rounded-lg bg-orange-50 border border-orange-200 p-3">
                          <div className="text-[11px] font-bold text-orange-800 uppercase">Categories to Sell</div>
                          <div className="text-orange-950 font-bold break-words whitespace-normal mt-0.5">
                            {rp.martDetails.categories.join(', ')}
                          </div>
                        </div>
                        <div className="sm:col-span-2 rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Store Address</div>
                          <div className="text-slate-900 font-medium break-words whitespace-normal mt-0.5">
                            {rp.martDetails.address}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {rp.martDetails.logo.url && (
                          <div className="space-y-1">
                            <div className="text-[11px] font-bold text-orange-700">Store Logo</div>
                            <button
                              type="button"
                              onClick={() =>
                                openZoom({
                                  title: `${rp.martDetails!.storeName} — Logo`,
                                  src: rp.martDetails!.logo.url,
                                  filePath: rp.martDetails!.logo.filePath,
                                })
                              }
                              className="relative w-full h-32 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                            >
                              <ResilientImage
                                src={
                                  rp.martDetails.logo.url &&
                                  !isDummyOrMissingPhotoUrl(rp.martDetails.logo.url)
                                    ? rp.martDetails.logo.url
                                    : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                }
                                alt="Store Logo"
                                className="w-full h-full object-contain block"
                                fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                              />
                            </button>
                            <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                              {rp.martDetails.logo.filePath}
                            </div>
                          </div>
                        )}
                        {rp.martDetails.photos.map((ph, idx) => (
                          <div key={idx} className="space-y-1">
                            <div className="text-[11px] font-bold text-slate-900">Store Photo #{idx + 1}</div>
                            <button
                              type="button"
                              onClick={() =>
                                openZoom({
                                  title: `${rp.martDetails!.storeName} — Photo ${idx + 1}`,
                                  src: ph.url,
                                  filePath: ph.filePath,
                                })
                              }
                              className="relative w-full h-32 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                            >
                              <ResilientImage
                                src={
                                  ph.url && !isDummyOrMissingPhotoUrl(ph.url)
                                    ? ph.url
                                    : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                }
                                alt={`Store ${idx + 1}`}
                                className="w-full h-full object-contain block"
                                fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                              />
                            </button>
                            <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                              {ph.filePath}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* SMART DRIVE DRIVER */}
                  {rp.driveDetails && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="rounded-lg bg-purple-50 border border-purple-200 p-3">
                          <div className="text-[11px] font-bold text-purple-800 uppercase">Vehicle Type & Category</div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                            {rp.driveDetails.vehicleType}
                            {rp.driveDetails.otherVehicleType ? ` (${rp.driveDetails.otherVehicleType})` : ''} ·{' '}
                            {rp.driveDetails.vehicleCategory}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Car Model / Color / Year</div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                            {rp.driveDetails.carModel} · {rp.driveDetails.carColor} ({rp.driveDetails.carYear})
                          </div>
                        </div>
                        <div className="rounded-lg bg-blue-50 border border-blue-200 p-3">
                          <div className="text-[11px] font-bold text-blue-800 uppercase">Plate & Driving Area</div>
                          <div className="font-bold text-blue-950 break-words whitespace-normal mt-0.5">
                            {rp.driveDetails.plateNumber} · {rp.driveDetails.drivingCityArea}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold text-slate-900">
                          Driver Selfies ({rp.driveDetails.selfiePhotos.length}) & Selfie With Car
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {rp.driveDetails.selfiePhotos.map((ph, idx) => (
                            <div key={idx} className="space-y-1">
                              <div className="text-[11px] font-semibold text-slate-700">Selfie #{idx + 1}</div>
                              <button
                                type="button"
                                onClick={() =>
                                  openZoom({
                                    title: `${activeProvider.name} — Driver Selfie #${idx + 1}`,
                                    src: ph.url,
                                    filePath: ph.filePath,
                                  })
                                }
                                className="relative w-full h-32 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                              >
                                <ResilientImage
                                  src={
                                    ph.url && !isDummyOrMissingPhotoUrl(ph.url)
                                      ? ph.url
                                      : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                  }
                                  alt={`Selfie ${idx + 1}`}
                                  className="w-full h-full object-contain block"
                                  fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                                />
                              </button>
                              <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                                {ph.filePath}
                              </div>
                            </div>
                          ))}
                          {rp.driveDetails.selfieWithCarPhoto.url && (
                            <div className="space-y-1">
                              <div className="text-[11px] text-orange-700 font-bold">Selfie With Car</div>
                              <button
                                type="button"
                                onClick={() =>
                                  openZoom({
                                    title: `${activeProvider.name} — Selfie With Car`,
                                    src: rp.driveDetails!.selfieWithCarPhoto.url,
                                    filePath: rp.driveDetails!.selfieWithCarPhoto.filePath,
                                  })
                                }
                                className="relative w-full h-32 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                              >
                                <ResilientImage
                                  src={
                                    rp.driveDetails.selfieWithCarPhoto.url &&
                                    !isDummyOrMissingPhotoUrl(rp.driveDetails.selfieWithCarPhoto.url)
                                      ? rp.driveDetails.selfieWithCarPhoto.url
                                      : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                  }
                                  alt="Selfie With Car"
                                  className="w-full h-full object-contain block"
                                  fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                                />
                              </button>
                              <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                                {rp.driveDetails.selfieWithCarPhoto.filePath}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                        <div className="space-y-2">
                        <div className="text-xs font-bold text-slate-900">
                          5 Vehicle Photos (Front, Back, Left, Right, Inside) &amp; Mulkiya (Front, Back)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {(
                            [
                              ['Vehicle Front', rp.driveDetails.vehiclePhotos.front],
                              ['Vehicle Back', rp.driveDetails.vehiclePhotos.back],
                              ...(rp.driveDetails.vehiclePhotos.left?.url
                                ? ([['Vehicle Left', rp.driveDetails.vehiclePhotos.left]] as const)
                                : []),
                              ...(rp.driveDetails.vehiclePhotos.right?.url
                                ? ([['Vehicle Right', rp.driveDetails.vehiclePhotos.right]] as const)
                                : []),
                              ['Vehicle Inside', rp.driveDetails.vehiclePhotos.inside],
                              ['Mulkiya Front', rp.driveDetails.mulkiyaFrontPhoto],
                              ['Mulkiya Back', rp.driveDetails.mulkiyaBackPhoto],
                            ] as Array<readonly [string, { url: string; filePath: string }]>
                          ).map(([label, asset]) => (
                            <div key={label} className="space-y-1">
                              <div className="text-[11px] font-semibold text-slate-700">{label}</div>
                              <button
                                type="button"
                                onClick={() =>
                                  openZoom({
                                    title: `${activeProvider.name} — ${label}`,
                                    subtitle: `${rp.driveDetails!.carCompany || ''} ${rp.driveDetails!.carModel} · ${rp.driveDetails!.plateNumber}`,
                                    src: asset.url,
                                    filePath: asset.filePath,
                                  })
                                }
                                className="relative w-full h-32 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                              >
                                <ResilientImage
                                  src={
                                    asset.url && !isDummyOrMissingPhotoUrl(asset.url)
                                      ? asset.url
                                      : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                  }
                                  alt={label}
                                  className="w-full h-full object-contain block"
                                  fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                                />
                              </button>
                              <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                                {asset.filePath}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAXI SERVICE PARTNER */}
                  {rp.taxiDetails && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
                          <div className="text-[11px] font-bold text-amber-800 uppercase">
                            Taxi Car Model / Year / Color
                          </div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                            {rp.taxiDetails.carCompany ? `${rp.taxiDetails.carCompany} ` : ''}
                            {rp.taxiDetails.carModel} · {rp.taxiDetails.carColor} ({rp.taxiDetails.carYear})
                          </div>
                        </div>
                        <div className="rounded-lg bg-blue-50 border border-blue-200 p-3">
                          <div className="text-[11px] font-bold text-blue-800 uppercase">
                            Plate Number &amp; Mulkiya Status
                          </div>
                          <div className="font-bold text-blue-950 break-words whitespace-normal mt-0.5">
                            {rp.taxiDetails.plateNumber} ·{' '}
                            {rp.taxiDetails.mulkiyaAddedLater && !rp.taxiDetails.mulkiyaFrontPhoto?.url
                              ? 'Mulkiya deferred (Add Later)'
                              : 'Mulkiya Uploaded'}
                          </div>
                        </div>
                        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                          <div className="text-[11px] font-bold text-emerald-800 uppercase">
                            Taxi Meter Details
                          </div>
                          <div className="font-bold text-emerald-950 break-words whitespace-normal mt-0.5">
                            No: {rp.taxiDetails.taxiMeterDetails.meterNumber} ·{' '}
                            {rp.taxiDetails.taxiMeterDetails.meterType} ·{' '}
                            {rp.taxiDetails.taxiMeterDetails.calibrated ? 'Calibrated' : 'Pending Calibration'}
                          </div>
                          {rp.taxiDetails.taxiMeterDetails.notes && (
                            <div className="text-[11px] text-emerald-900 mt-0.5">
                              {rp.taxiDetails.taxiMeterDetails.notes}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold text-slate-900">
                          Taxi 5 Car Photos &amp; Mulkiya
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {(
                            [
                              ['Taxi Front', rp.taxiDetails.vehiclePhotos.front],
                              ['Taxi Back', rp.taxiDetails.vehiclePhotos.back],
                              ['Taxi Left', rp.taxiDetails.vehiclePhotos.left],
                              ['Taxi Right', rp.taxiDetails.vehiclePhotos.right],
                              ['Taxi Inside', rp.taxiDetails.vehiclePhotos.inside],
                              ...(rp.taxiDetails.mulkiyaFrontPhoto?.url
                                ? ([['Mulkiya Front', rp.taxiDetails.mulkiyaFrontPhoto]] as const)
                                : []),
                              ...(rp.taxiDetails.mulkiyaBackPhoto?.url
                                ? ([['Mulkiya Back', rp.taxiDetails.mulkiyaBackPhoto]] as const)
                                : []),
                            ] as Array<readonly [string, { url: string; filePath: string }]>
                          ).map(([label, asset]) => (
                            <div key={label} className="space-y-1">
                              <div className="text-[11px] font-semibold text-slate-700">{label}</div>
                              <button
                                type="button"
                                onClick={() =>
                                  openZoom({
                                    title: `${activeProvider.name} — ${label}`,
                                    subtitle: `${rp.taxiDetails!.carModel} · ${rp.taxiDetails!.plateNumber}`,
                                    src: asset.url,
                                    filePath: asset.filePath,
                                  })
                                }
                                className="relative w-full h-32 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                              >
                                <ResilientImage
                                  src={
                                    asset.url && !isDummyOrMissingPhotoUrl(asset.url)
                                      ? asset.url
                                      : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                  }
                                  alt={label}
                                  className="w-full h-full object-contain block"
                                  fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                                />
                              </button>
                              <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                                {asset.filePath}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* MARKETPLACE SELLER */}
                  {rp.marketplaceDetails && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Shop Name</div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                            {rp.marketplaceDetails.shopName}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Return Policy</div>
                          <div className="font-bold text-slate-950 break-words whitespace-normal mt-0.5">
                            {rp.marketplaceDetails.returnAccepted
                              ? `Return Accepted (${rp.marketplaceDetails.returnDays} Days)`
                              : 'No Returns Accepted'}
                          </div>
                        </div>
                        <div className="sm:col-span-2 rounded-lg bg-blue-50 border border-blue-200 p-3">
                          <div className="text-[11px] font-bold text-blue-800 uppercase">Categories</div>
                          <div className="text-blue-950 font-bold break-words whitespace-normal mt-0.5">
                            {rp.marketplaceDetails.categories.join(', ')}
                            {rp.marketplaceDetails.otherCategory
                              ? ` (${rp.marketplaceDetails.otherCategory})`
                              : ''}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Shop Address</div>
                          <div className="text-slate-900 font-medium break-words whitespace-normal mt-0.5">
                            {rp.marketplaceDetails.shopAddress}
                          </div>
                        </div>
                        <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3">
                          <div className="text-[11px] font-bold text-slate-600 uppercase">Home Address</div>
                          <div className="text-slate-900 font-medium break-words whitespace-normal mt-0.5">
                            {rp.marketplaceDetails.homeAddress}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {rp.marketplaceDetails.logo.url && (
                          <div className="space-y-1">
                            <div className="text-[11px] font-bold text-orange-700">Shop Logo</div>
                            <button
                              type="button"
                              onClick={() =>
                                openZoom({
                                  title: `${rp.marketplaceDetails!.shopName} — Logo`,
                                  src: rp.marketplaceDetails!.logo.url,
                                  filePath: rp.marketplaceDetails!.logo.filePath,
                                })
                              }
                              className="relative w-full h-32 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                            >
                              <ResilientImage
                                src={
                                  rp.marketplaceDetails.logo.url &&
                                  !isDummyOrMissingPhotoUrl(rp.marketplaceDetails.logo.url)
                                    ? rp.marketplaceDetails.logo.url
                                    : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                }
                                alt="Shop Logo"
                                className="w-full h-full object-contain block"
                                fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                              />
                            </button>
                            <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                              {rp.marketplaceDetails.logo.filePath}
                            </div>
                          </div>
                        )}
                        {rp.marketplaceDetails.photos.map((ph, idx) => (
                          <div key={idx} className="space-y-1">
                            <div className="text-[11px] font-bold text-slate-900">Shop Photo #{idx + 1}</div>
                            <button
                              type="button"
                              onClick={() =>
                                openZoom({
                                  title: `${rp.marketplaceDetails!.shopName} — Photo ${idx + 1}`,
                                  src: ph.url,
                                  filePath: ph.filePath,
                                })
                              }
                              className="relative w-full h-32 rounded-lg bg-white border border-slate-300 overflow-hidden flex items-center justify-center p-1 cursor-zoom-in"
                            >
                              <ResilientImage
                                src={
                                  ph.url && !isDummyOrMissingPhotoUrl(ph.url)
                                    ? ph.url
                                    : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                }
                                alt={`Shop ${idx + 1}`}
                                className="w-full h-full object-contain block"
                                fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                              />
                            </button>
                            <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                              {ph.filePath}
                            </div>
                          </div>
                        ))}
                      </div>

                      {rp.marketplaceDetails.initialProducts.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-bold text-slate-900">
                            Initial Submitted Products ({rp.marketplaceDetails.initialProducts.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {rp.marketplaceDetails.initialProducts.map((prod) => (
                              <div
                                key={prod.id}
                                className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-2.5 flex items-start gap-3"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    openZoom({
                                      title: `${prod.name} — Product Photo`,
                                      subtitle: `Price: ${prod.price} · Stock: ${prod.stock ?? 0}`,
                                      src: prod.photo.url,
                                      filePath: prod.photo.filePath,
                                    })
                                  }
                                  className="w-16 h-16 rounded-lg bg-white border border-slate-300 overflow-hidden shrink-0 cursor-zoom-in p-0.5"
                                >
                                  <ResilientImage
                                    src={
                                      prod.photo.url && !isDummyOrMissingPhotoUrl(prod.photo.url)
                                        ? prod.photo.url
                                        : getServiceDefaultFallbackPhoto(activeProvider.serviceId)
                                    }
                                    alt={prod.name}
                                    className="w-full h-full object-contain block"
                                    fallbackImageSrc={getServiceDefaultFallbackPhoto(activeProvider.serviceId)}
                                  />
                                </button>
                                <div className="min-w-0 flex-1 text-xs space-y-0.5">
                                  <div className="font-bold text-slate-950 break-words whitespace-normal">
                                    {prod.name}
                                  </div>
                                  <div className="text-emerald-700 font-bold tabular-nums">
                                    Price: {prod.price} · Stock: {prod.stock ?? 0}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-600 break-all whitespace-normal">
                                    {prod.photo.filePath}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Earnings & Payout Controls */}
            {(() => {
              const paidAmt = Math.max(0, activeProvider.payoutPaidTotal ?? 0);
              const remAmt = Math.max(0, activeProvider.pendingPayout);
              const totalPayable = Math.round((paidAmt + remAmt) * 100) / 100;
              const origAmt = activeProvider.originalPendingPayout ?? totalPayable;
              const isFullyPaid = paidAmt > 0 && remAmt <= 0;
              const isPartiallyPaid = paidAmt > 0 && remAmt > 0;
              return (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-lg bg-blue-50 p-3 border border-blue-200">
                      <div className="text-[11px] font-bold text-blue-800">Total Jobs</div>
                      <div className="text-lg font-extrabold text-slate-950 tabular-nums">
                        {activeProvider.totalJobs}
                      </div>
                    </div>
                    <div className="rounded-lg bg-orange-50 p-3 border border-orange-200">
                      <div className="text-[11px] font-bold text-orange-800">Total Earning</div>
                      <div className="text-lg font-extrabold text-orange-700 tabular-nums">
                        {fmtProvAmt(activeProvider.totalEarning)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-emerald-50 p-3 border border-emerald-200 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold text-emerald-800">
                          Pending Payout
                        </span>
                        {isFullyPaid ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-950 text-[9px] font-black uppercase">
                            Fully Paid ✓
                          </span>
                        ) : isPartiallyPaid ? (
                          <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 text-[9px] font-black uppercase">
                            Partial
                          </span>
                        ) : null}
                      </div>
                      <InlineEditableAmount
                        value={activeProvider.pendingPayout}
                        countryCode={activeProvMeta?.code}
                        currencyCode={activeProvMeta?.currency}
                        valueClassName="text-lg font-extrabold text-emerald-700"
                        onSave={(nextPending) => {
                          upsertProviderRecord(activeProvider, {
                            originalPendingPayout:
                              activeProvider.originalPendingPayout ?? totalPayable,
                            pendingPayout: nextPending,
                          });
                          onNotify(
                            `Updated ${activeProvider.name} Pending Payout to ${fmtProvAmt(nextPending)}.`
                          );
                        }}
                      />
                      <button
                        type="button"
                        disabled={!isSuperAdmin && activeStaff.role !== 'account_admin'}
                        onClick={() => setProviderPartialPayOpen(true)}
                        className="w-full mt-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-40 shadow-xs"
                      >
                        {remAmt > 0 ? 'Edit & Partial Pay' : 'Pay / History'}
                      </button>
                    </div>
                    <div className="rounded-lg bg-red-50 p-3 border border-red-200 flex flex-col justify-between">
                      <div className="text-[11px] font-bold text-red-800">Payout Control</div>
                      <button
                        type="button"
                        disabled={!isSuperAdmin && activeStaff.role !== 'account_admin'}
                        onClick={() => {
                          upsertProviderRecord(activeProvider, {
                            payoutHeld: !activeProvider.payoutHeld,
                          });
                          onNotify(
                            activeProvider.payoutHeld
                              ? `Payout released for ${activeProvider.name}.`
                              : `Payout held for ${activeProvider.name}.`
                          );
                        }}
                        className={`mt-1 px-2 py-1 rounded text-[11px] font-bold cursor-pointer disabled:opacity-40 shadow-xs ${
                          activeProvider.payoutHeld
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-red-600 hover:bg-red-700 text-white'
                        }`}
                      >
                        {activeProvider.payoutHeld ? 'Payout Held (Release)' : 'Hold Payout'}
                      </button>
                    </div>
                  </div>

                  <PayoutProgressAndHistoryBlock
                    originalAmount={origAmt}
                    currentTotal={totalPayable}
                    paidAmount={paidAmt}
                    remainingAmount={remAmt}
                    isFullyPaid={isFullyPaid}
                    isPartiallyPaid={isPartiallyPaid}
                    countryCode={activeProvMeta?.code}
                    currencyCode={activeProvMeta?.currency}
                    history={activeProvider.payoutHistory ?? []}
                  />
                </div>
              );
            })()}
          </>
        )}
      </section>

      {/* Commission Edit Popup Modal */}
      {commissionPopupOpen && activeProvider && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[110] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCommissionPopupOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h4 className="text-sm font-bold text-slate-950">
                  Edit Commission — {SERVICE_TYPE_LABELS[activeProvider.serviceId]}
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Provider: {activeProvider.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCommissionPopupOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-bold text-slate-900">
                EATS Platform Commission (%)
              </label>
              <input
                type="number"
                min={0}
                max={95}
                value={commissionPctDraft}
                onChange={(e) => setCommissionPctDraft(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold text-slate-950"
              />
              <div className="rounded-lg bg-blue-50 border border-blue-200 p-2.5 flex items-center justify-between font-bold">
                <span className="text-orange-700">
                  EATS Split: {Math.min(95, Math.max(0, Number(commissionPctDraft) || 0))}%
                </span>
                <span className="text-emerald-700">
                  Partner Share: {100 - Math.min(95, Math.max(0, Number(commissionPctDraft) || 0))}%
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setCommissionPopupOpen(false);
                  onJumpToServiceCommission(activeProvider.serviceId);
                }}
                className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation text-xs font-bold text-blue-600 hover:underline"
              >
                Open Full Service Tab →
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCommissionPopupOpen(false)}
                  className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const pct = Math.min(95, Math.max(0, Number(commissionPctDraft) || 0));
                    updateServiceRuleConfig(activeProvider.serviceId as AppServiceId, {
                      platformCommissionPct: pct,
                    });
                    saveManagedService(activeProvider.serviceId, { commissionPct: pct });
                    setCommissionPopupOpen(false);
                    onNotify(`Commission updated to ${pct}% EATS / ${100 - pct}% Partner!`);
                  }}
                  className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  Save Commission
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Service / Menu / Product Full Detail Modal */}
      {serviceItemDetailModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[110] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setServiceItemDetailModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-orange-500 to-amber-500 text-white">
              <h4 className="text-sm font-bold break-words pr-2">{serviceItemDetailModal.name}</h4>
              <button
                type="button"
                onClick={() => setServiceItemDetailModal(null)}
                className="w-7 h-7 rounded-full bg-white text-slate-900 font-bold text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <button
                type="button"
                onClick={() =>
                  openZoom({
                    title: serviceItemDetailModal.name,
                    subtitle: fmtProvAmt(serviceItemDetailModal.price),
                    src:
                      serviceItemDetailModal.photos?.[0] ||
                      `/assets/services/svc_${serviceItemDetailModal.serviceId}.jpg`,
                    filePath:
                      serviceItemDetailModal.photos?.[0] ||
                      `/assets/services/svc_${serviceItemDetailModal.serviceId}.jpg`,
                  })
                }
                className="relative w-full h-56 rounded-xl bg-[#F5F7FA] border border-slate-200 overflow-hidden flex items-center justify-center p-2 cursor-zoom-in"
              >
                <ResilientImage
                  src={
                    serviceItemDetailModal.photos?.[0] ||
                    `/assets/services/svc_${serviceItemDetailModal.serviceId}.jpg`
                  }
                  alt={serviceItemDetailModal.name}
                  className="w-full h-full object-contain block"
                />
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-white/95 text-[10px] font-bold text-slate-900 border border-slate-300 shadow-xs">
                  Zoom Full Screen
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-2.5">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Price</div>
                  <div className="text-sm font-extrabold text-orange-600">
                    {fmtProvAmt(serviceItemDetailModal.price)}
                  </div>
                </div>
                <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-2.5">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">
                    {serviceItemDetailModal.durationLabel ? 'Time / Duration' : 'Stock / Status'}
                  </div>
                  <div className="text-sm font-bold text-slate-950">
                    {serviceItemDetailModal.durationLabel ||
                      (serviceItemDetailModal.stock !== undefined
                        ? `${serviceItemDetailModal.stock} in stock`
                        : serviceItemDetailModal.available
                          ? 'Available'
                          : 'Hidden')}
                  </div>
                </div>
                {serviceItemDetailModal.category && (
                  <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-2.5">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Category</div>
                    <div className="font-bold text-slate-900">{serviceItemDetailModal.category}</div>
                  </div>
                )}
                <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-2.5">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Status</div>
                  <div
                    className={`font-bold ${
                      serviceItemDetailModal.available ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {serviceItemDetailModal.available ? 'Available & Live' : 'Hidden'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom React Delete Confirmation Modal (No window.confirm) */}
      {confirmDeleteProvider && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[115] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteProvider(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">warning</span>
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-950">Are you sure?</h4>
                <p className="text-xs text-slate-600 mt-1">
                  Delete provider <strong>{confirmDeleteProvider.name}</strong> from the directory? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProvider(null)}
                className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmDeleteProvider;
                  removePartnerAccountById(target.id);
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    providers: prev.providers.filter((p) => p.id !== target.id),
                  }));
                  setConfirmDeleteProvider(null);
                  setSelectedProviderId(null);
                  setMobileShowDetail(false);
                  onNotify(`Provider Deleted! (${target.name})`);
                }}
                className="relative z-10 pointer-events-auto cursor-pointer touch-manipulation px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
              >
                Yes, Delete Provider
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Screen Image Zoom Modal */}
      {zoomPreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[120] bg-slate-900/55 backdrop-blur-sm flex flex-col p-3 sm:p-6"
          onClick={() => setZoomPreview(null)}
        >
          <div
            className="flex-1 flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-gradient-to-r from-orange-500 to-amber-500 border-b border-orange-600 shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold text-white break-words whitespace-normal">
                  {zoomPreview.title}
                </div>
                {zoomPreview.subtitle && (
                  <div className="text-xs text-orange-50 font-medium break-words whitespace-normal">
                    {zoomPreview.subtitle}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {([1, 1.5, 2] as const).map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => setZoomScale(scale)}
                    className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                      zoomScale === scale
                        ? 'bg-blue-600 border-blue-700 text-white shadow-xs'
                        : 'bg-white border-slate-300 text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {scale * 100}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setZoomPreview(null)}
                  className="px-3.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  Close (Esc)
                </button>
              </div>
            </div>

            {/* Zoomable Full Image Viewport */}
            <div className="flex-1 overflow-auto flex items-start sm:items-center justify-center p-4 sm:p-8 bg-[#F5F7FA]">
              <img
                src={
                  zoomPreview.src && !isDummyOrMissingPhotoUrl(zoomPreview.src)
                    ? normalizeDocPhotoUrl(zoomPreview.src, activeProvider?.serviceId)
                    : getServiceDefaultFallbackPhoto(activeProvider?.serviceId || 'drive', 'profile_photo')
                }
                alt={zoomPreview.title}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const fallback = getServiceDefaultFallbackPhoto(
                    activeProvider?.serviceId || 'drive',
                    'profile_photo'
                  );
                  if (e.currentTarget.src !== fallback && !e.currentTarget.src.endsWith(fallback)) {
                    e.currentTarget.src = fallback;
                  }
                }}
                style={
                  zoomScale === 1
                    ? undefined
                    : {
                        width: `${zoomScale * 72}vw`,
                        maxWidth: 'none',
                        height: 'auto',
                      }
                }
                className={`${
                  zoomScale === 1 ? 'max-h-[75vh] max-w-full' : ''
                } object-contain rounded-lg bg-white p-2 border border-slate-200 shadow-sm transition-all duration-150 select-none m-auto`}
              />
            </div>

            {/* Full Unwrapped Document Details Footer */}
            <div className="px-4 py-3 bg-white border-t border-slate-200 space-y-1 shrink-0">
              {(zoomPreview.docNumber || zoomPreview.expiryDate) && (
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-700">
                  {zoomPreview.docNumber && (
                    <span className="break-all whitespace-normal">
                      Document No: <strong className="font-mono text-slate-950">{zoomPreview.docNumber}</strong>
                    </span>
                  )}
                  {zoomPreview.expiryDate && (
                    <span className="break-words whitespace-normal">
                      Expiry Date: <strong className="font-mono text-slate-950">{zoomPreview.expiryDate}</strong>
                    </span>
                  )}
                </div>
              )}
              <div className="text-[11px] font-mono text-slate-600 break-all whitespace-normal">
                File Path: {zoomPreview.filePath}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Provider Pending Payout Partial / Full Pay Modal */}
      <PayoutPartialPayModal
        target={(() => {
          if (!providerPartialPayOpen || !activeProvider) return null;
          const paidAmt = Math.max(0, activeProvider.payoutPaidTotal ?? 0);
          const remAmt = Math.max(0, activeProvider.pendingPayout);
          const totalPayable = Math.round((paidAmt + remAmt) * 100) / 100;
          const origAmt = activeProvider.originalPendingPayout ?? totalPayable;
          return {
            title: `Edit & Partial Pay — ${activeProvider.name}`,
            subtitle: `${SERVICE_TYPE_LABELS[activeProvider.serviceId]} · ${activeProvider.city}`,
            amountLabel: 'Total Payout',
            countryCode: activeProvMeta?.code,
            currencyCode: activeProvMeta?.currency,
            originalAmount: origAmt,
            totalAmount: totalPayable,
            paidAmount: paidAmt,
            remainingAmount: remAmt,
            history: activeProvider.payoutHistory ?? [],
            onEditTotal: (nextTotal) => {
              const nextRem = Math.max(0, Math.round((nextTotal - paidAmt) * 100) / 100);
              upsertProviderRecord(activeProvider, {
                originalPendingPayout: activeProvider.originalPendingPayout ?? totalPayable,
                pendingPayout: nextRem,
              });
              onNotify(
                `Updated ${activeProvider.name} Total Payout to ${fmtProvAmt(nextTotal)} (Remaining: ${fmtProvAmt(nextRem)}).`
              );
            },
            onSubmitPay: (payAmount, allowExceedTotal, note) => {
              const limitAmt = remAmt > 0 ? remAmt : totalPayable;
              if (!allowExceedTotal && payAmount > limitAmt) {
                return {
                  ok: false,
                  requiresWarning: true,
                  warningMessage: 'Pay amount exceeds Remaining Payout Amount.',
                };
              }
              const nextPaid = Math.round((paidAmt + payAmount) * 100) / 100;
              const nextRem = Math.max(0, Math.round((remAmt - payAmount) * 100) / 100);
              const nowDate = new Date().toLocaleString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
              const entry = {
                id: `prv-pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                date: nowDate,
                originalAmount: origAmt,
                paidAmount: payAmount,
                remainingAmount: nextRem,
                note: note || (nextRem <= 0 ? 'Fully Paid to Provider' : 'Partial Payout to Provider'),
              };
              upsertProviderRecord(activeProvider, {
                originalPendingPayout: origAmt,
                pendingPayout: nextRem,
                payoutPaidTotal: nextPaid,
                payoutHistory: [entry, ...(activeProvider.payoutHistory ?? [])],
              });
              onNotify(
                nextRem <= 0
                  ? `${activeProvider.name} Payout Fully Paid (${fmtProvAmt(payAmount)})!`
                  : `Paid ${fmtProvAmt(payAmount)} to ${activeProvider.name} · Remaining ${fmtProvAmt(nextRem)}.`
              );
              return { ok: true };
            },
          } satisfies PartialPayModalTarget;
        })()}
        onClose={() => setProviderPartialPayOpen(false)}
      />
    </div>
    </div>
  );
}
