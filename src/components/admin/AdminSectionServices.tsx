import { useEffect, useRef, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import type { ServiceCatalogItem, ServiceItem } from '../../data/servicesData';
import {
  AdminStoredServiceOrder,
  deleteServiceCatalogItem,
  ManagedServiceItem,
  saveManagedService,
  saveServiceCatalogItem,
  toggleManagedServiceBanner,
  updateAdminServiceOrderAmounts,
  updateAdminServiceOrderStatus,
  useServiceAppBanner,
} from '../../utils/adminServicesStore';
import {
  type AdminProviderRecord,
  AdminStaffAccount,
  buildProviderRecordFromPartnerAccount,
  clearServiceCountryOverrides,
  getEffectiveAdminCountryFilter,
  getMartAreaFeesForCountry,
  hasAdminPermission,
  isServiceEnabledForCountry,
  matchesAdminCountryFilter,
  saveMartAreaFeeForCountry,
  setAdminCountryFilterMode,
  setServiceCountryVisibility,
  SuperAdminPanelState,
  updateSuperAdminState,
} from '../../utils/adminPanelStore';
import {
  acceptFinanceOrder,
  adminEditFinanceOrderAmount,
  advanceFinanceOrderFlow,
  AppServiceId,
  calculateCommissionSplit,
  cancelFinanceOrder,
  getOrderPayoutProgress,
  getServiceRule,
  isCashPaymentMethod,
  payServiceOrderPartialOrFull,
  type ServiceFinanceOrderRecord,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import {
  deletePartnerCatalogItem,
  togglePartnerCatalogAvailability,
  usePartnerPortal,
} from '../../utils/partnerPortalStore';
import { getPartnerAccounts, type PartnerAccount, updatePartnerAccountFromAdmin } from '../../utils/authStorage';
import { patchPartnerApprovalOnServer } from '../../utils/realtimeOrderSync';
import { createSevenDayWindow } from '../../utils/newBusinessPromo';
import {
  getServiceDefaultFallbackPhoto,
  isDummyOrMissingPhotoUrl,
} from '../../utils/partnerDocumentsFirebase';
import { ResilientImage } from '../ResilientImage';
import {
  AdminMultiPhotoUploadBox,
  AdminPhotoUploadBox,
  FullScreenPhotoZoomModal,
  compressPhotoFile,
  triggerHaptic,
} from '../ui/AdminPhotoUploadBox';
import { AdminSingleServiceFinanceCard } from './AdminSectionFinance';
import { AdminHomeServiceCommissionAndOthers } from './AdminHomeServiceCommissionAndOthers';
import { AdminSmartDriveCategories } from './AdminSmartDriveCategories';
import { AdminServiceBannersPanel } from './AdminServiceBannersPanel';
import {
  InlineEditableAmount,
  PartialPayModalTarget,
  PayoutPartialPayModal,
  PayoutProgressAndHistoryBlock,
} from './AdminPayoutPartialControls';
import { ServiceCountryVisibilityModal } from './ServiceCountryVisibilityModal';
import { PartnerProfileWithDocumentsModal } from './PartnerDocumentsSection';
import { CountryFlagBadge } from '../CountryFlagBadge';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { matchesAdminDateFilter, useAdminDateFilter } from '../../utils/adminDateFilter';

export type ServiceSubTab =
  | 'overview-card'
  | 'service-banner'
  | 'catalog-pricing'
  | 'partners-approvals'
  | 'operations'
  | 'orders-bookings'
  | 'commission-payout'
  | 'hs-commission'
  | 'hs-others';

interface AdminSectionServicesProps {
  service: ManagedServiceItem;
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  orders: AdminStoredServiceOrder[];
  initialSubTab?: ServiceSubTab;
  onBackToServicesHub?: () => void;
  onNotify: (msg: string) => void;
  onOpenService?: (service: ServiceItem) => void;
  onJumpToTab: (tab: string) => void;
}

export function AdminSectionServices({
  service,
  panel,
  activeStaff,
  orders,
  initialSubTab,
  onBackToServicesHub,
  onNotify,
  onOpenService,
  onJumpToTab,
}: AdminSectionServicesProps) {
  const { selectedCountry, formatPrice } = useGlobalCurrency();
  const activeCurrencyCode = selectedCountry.currency || 'AED';

  const canEditCommission = activeStaff.role !== 'support_admin';
  const canEditPrices = activeStaff.role !== 'support_admin';
  const canManagePhotos = hasAdminPermission(activeStaff, 'canManagePhotos');
  const canEditContacts = hasAdminPermission(activeStaff, 'canEditContacts');
  const canBlock = hasAdminPermission(activeStaff, 'canBlockUnblock');
  const canVerify = hasAdminPermission(activeStaff, 'canVerifyDocuments');
  const canEditOrders = hasAdminPermission(activeStaff, 'canEditOrderStatus');
  const canManageVisibility = activeStaff.role !== 'support_admin';
  const isSuperAdmin = activeStaff.role === 'super_admin';
  const currentCountryServiceVisible = isServiceEnabledForCountry(
    service,
    selectedCountry.code,
    panel
  );

  const [subTab, setSubTab] = useState<ServiceSubTab>(initialSubTab || 'catalog-pricing');
  const [selectedPartnerProfileId, setSelectedPartnerProfileId] = useState<string | null>(null);
  const [partnerMoreDocsId, setPartnerMoreDocsId] = useState<string | null>(null);
  const [partnerMoreDocsNote, setPartnerMoreDocsNote] = useState('');
  const [showCountryVisibilityModal, setShowCountryVisibilityModal] = useState(false);
  const serviceBanner = useServiceAppBanner(service.id);
  const portal = usePartnerPortal();
  const finance = useServiceFinance();
  const { dateRange } = useAdminDateFilter();
  const allPartnerAccounts = getPartnerAccounts();

  // Card draft
  const [title, setTitle] = useState(service.title);
  const [subtitle, setSubtitle] = useState(service.subtitle);
  const [eta, setEta] = useState(service.eta);
  const [commissionPct, setCommissionPct] = useState(String(service.commissionPct));
  const [imageUrl, setImageUrl] = useState(service.imageUrl);
  const [description, setDescription] = useState(service.description);

  // Add/Edit item state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCat, setItemCat] = useState(service.highlights[0] ?? 'General');
  const [itemPrice, setItemPrice] = useState('');
  const [itemOldPrice, setItemOldPrice] = useState('');
  const [itemComm, setItemComm] = useState(String(service.commissionPct));
  const [itemPhoto, setItemPhoto] = useState('');
  const [itemGalleryPhotos, setItemGalleryPhotos] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [itemDuration, setItemDuration] = useState('60 min');
  const [itemStock, setItemStock] = useState('25');
  const [itemExpiry, setItemExpiry] = useState('2026-12-31');
  const [itemSize, setItemSize] = useState('Standard');
  const [itemColor, setItemColor] = useState('Default');
  const [itemVisitFee, setItemVisitFee] = useState('50');
  const [itemHourlyFee, setItemHourlyFee] = useState('90');
  const [itemDesc, setItemDesc] = useState('');
  const [commError, setCommError] = useState<string | null>(null);
  const [inlineCommDrafts, setInlineCommDrafts] = useState<Record<string, string>>({});
  const [riderCommDraft, setRiderCommDraft] = useState<string | null>(null);
  const [mktCatCommDrafts, setMktCatCommDrafts] = useState<Record<string, string>>({});
  const [itemCommFocused, setItemCommFocused] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const itemCommInputRef = useRef<HTMLInputElement | null>(null);

  // Full screen zoom & Edit Photo modal state
  const [zoomModal, setZoomModal] = useState<{
    url: string;
    title: string;
    subtitle?: string;
  } | null>(null);
  const [editingPhotoItem, setEditingPhotoItem] = useState<{
    id: string;
    name: string;
    photoUrl: string;
    galleryPhotos: string[];
  } | null>(null);

  // Reject + Reason & Block Confirm Modals for Providers & Eats Riders
  const [rejectTarget, setRejectTarget] = useState<{
    kind: 'rider' | 'provider';
    id: string;
    name: string;
  } | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [blockConfirmTarget, setBlockConfirmTarget] = useState<{
    kind: 'rider' | 'provider';
    id: string;
    name: string;
    currentlyBlocked: boolean;
  } | null>(null);

  // SPA staff form
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffService, setStaffService] = useState('Facial & Massage');
  const [staffTiming, setStaffTiming] = useState('10:00 AM - 08:00 PM');
  const [staffDayOff, setStaffDayOff] = useState('Monday');
  const [staffPhoto, setStaffPhoto] = useState('/assets/services/svc_spa.jpg');

  // Marketplace new category
  const [newMktCategory, setNewMktCategory] = useState('');
  const [newMktCatComm, setNewMktCatComm] = useState('12');

  // Mart area add charge
  const [newMartAreaName, setNewMartAreaName] = useState('');
  const [newMartAreaFee, setNewMartAreaFee] = useState('10');

  // Country filter mode (Automatic / Manual)
  const [manualSvcCountry, setManualSvcCountry] = useState<string>(
    panel.selectedMasterCountry || 'ALL'
  );
  const effectiveCountryFilter = getEffectiveAdminCountryFilter(panel, manualSvcCountry);
  const targetSingleCountry = effectiveCountryFilter === 'ALL' ? 'AE' : effectiveCountryFilter;

  // Booking status tracking map for demo/live bookings
  const [bookingStages, setBookingStages] = useState<Record<string, string>>({});
  const [partialPayRef, setPartialPayRef] = useState<
    | { kind: 'drive'; id: string }
    | { kind: 'service_order'; id: string }
    | null
  >(null);

  useEffect(() => {
    setTitle(service.title);
    setSubtitle(service.subtitle);
    setEta(service.eta);
    setCommissionPct(String(service.commissionPct));
    setImageUrl(service.imageUrl);
    setDescription(service.description);
    setEditingItemId(null);
    setItemName('');
    setItemCat(service.highlights[0] ?? 'General');
    setItemPrice('');
    setItemPhoto('');
    setItemGalleryPhotos([]);
    setPhotoError(null);
    setCommError(null);
    setInlineCommDrafts({});
    setRiderCommDraft(null);
    setMktCatCommDrafts({});
    setEditingPhotoItem(null);
    setItemComm(String(service.commissionPct));
    if (initialSubTab) {
      setSubTab(initialSubTab);
    } else if (service.id !== 'homeservices' && (subTab === 'hs-commission' || subTab === 'hs-others')) {
      setSubTab('catalog-pricing');
    }
    // Only reset editor state when switching to a different service tab (e.g. eats -> mart),
    // NOT when catalog items or overrides inside the same service are edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service.id, initialSubTab]);

  const serviceProviders = (() => {
    const existingIds = new Set(panel.providers.map((p) => p.id));
    const extras: AdminProviderRecord[] = getPartnerAccounts()
      .filter((pt) => !existingIds.has(pt.id))
      .map((pt) => buildProviderRecordFromPartnerAccount(pt));
    const combined = [...panel.providers, ...extras];
    return combined
      .filter((p) => {
        const isTaxi = p.originalServiceId === 'taxi' || Boolean(p.registrationProfile?.taxiDetails);
        const matchesService =
          service.id === 'drive'
            ? p.serviceId === 'drive' && !isTaxi
            : p.serviceId === service.id || p.originalServiceId === service.id;
        return matchesService && matchesAdminCountryFilter(p, effectiveCountryFilter);
      })
      .sort((a, b) => {
        const rank = (s: AdminProviderRecord['status']) =>
          s === 'pending' ? 0 : s === 'more_docs_requested' ? 1 : s === 'rejected' ? 2 : 3;
        return rank(a.status) - rank(b.status);
      });
  })();
  const pendingServiceProvidersCount = serviceProviders.filter(
    (p) => p.status === 'pending' || p.status === 'more_docs_requested'
  ).length;

  const updateServiceProviderStatus = (
    prov: AdminProviderRecord,
    nextStatus: AdminProviderRecord['status'],
    reason?: string,
    moreDocsNote?: string
  ) => {
    const promoWindow = createSevenDayWindow();
    const shouldStampPromo =
      nextStatus === 'approved' &&
      (prov.status !== 'approved' || !prov.approvedAt || !prov.featuredUntil);
    const patch: Partial<AdminProviderRecord> = {
      status: nextStatus,
      rejectReason: nextStatus === 'rejected' ? reason || 'Rejected by Admin' : undefined,
      moreDocsRequestNote:
        nextStatus === 'more_docs_requested' ? moreDocsNote || '' : undefined,
      requestedDocs:
        nextStatus === 'more_docs_requested' && moreDocsNote ? [moreDocsNote] : undefined,
      online:
        nextStatus === 'approved'
          ? prov.status === 'approved'
            ? prov.online !== false
            : true
          : false,
      ...(shouldStampPromo
        ? {
            createdAt: prov.createdAt || promoWindow.createdAt,
            approvedAt: promoWindow.approvedAt,
            featuredUntil: promoWindow.featuredUntil,
          }
        : {}),
    };
    updateSuperAdminState((prev) => {
      const exists = prev.providers.some((p) => p.id === prov.id);
      const nextList = exists
        ? prev.providers.map((p) => (p.id === prov.id ? { ...p, ...patch } : p))
        : [...prev.providers, { ...prov, ...patch }];
      return { ...prev, providers: nextList };
    });
    updatePartnerAccountFromAdmin(prov.id, {
      approvalStatus: nextStatus,
      rejectReason: nextStatus === 'rejected' ? reason || 'Rejected by Admin' : '',
      ...(nextStatus === 'more_docs_requested' && moreDocsNote
        ? { moreDocsRequestNote: moreDocsNote, requestedDocs: [moreDocsNote] }
        : nextStatus === 'approved'
          ? { moreDocsRequestNote: '', requestedDocs: [] }
          : {}),
      ...(shouldStampPromo
        ? { approvedAt: promoWindow.approvedAt, featuredUntil: promoWindow.featuredUntil }
        : {}),
    });
    void patchPartnerApprovalOnServer({
      partnerId: prov.id,
      approvalStatus: nextStatus,
      rejectReason: nextStatus === 'rejected' ? reason || 'Rejected by Admin' : undefined,
      moreDocsRequestNote:
        nextStatus === 'more_docs_requested' ? moreDocsNote || '' : undefined,
      requestedDocs:
        nextStatus === 'more_docs_requested' && moreDocsNote ? [moreDocsNote] : undefined,
    });
  };
  const eatsRestaurants = panel.providers.filter(
    (p) => p.serviceId === 'eats' && matchesAdminCountryFilter(p, effectiveCountryFilter)
  );
  const countryEatsRiders = panel.eatsRiders.filter((r) =>
    matchesAdminCountryFilter(r, effectiveCountryFilter)
  );
  const countrySpaStaff = panel.spaStaff.filter((st) =>
    matchesAdminCountryFilter(st, effectiveCountryFilter)
  );
  const countryDriveRides = panel.driveRides.filter(
    (rd) =>
      matchesAdminCountryFilter(
        { countryCode: rd.countryCode, city: `${rd.pickup} ${rd.drop}` },
        effectiveCountryFilter
      ) && (!dateRange.active || matchesAdminDateFilter(rd, dateRange))
  );
  const countryMarketplaceReturns = panel.marketplaceReturns.filter(
    (ret) =>
      matchesAdminCountryFilter(ret, effectiveCountryFilter) &&
      (!dateRange.active || matchesAdminDateFilter(ret, dateRange))
  );
  const countryHomeJobs = panel.homeJobs.filter(
    (j) =>
      matchesAdminCountryFilter(j, effectiveCountryFilter) &&
      (!dateRange.active || matchesAdminDateFilter(j, dateRange))
  );
  const visibleCatalogItems = service.catalog.filter((item) => {
    const ov = panel.itemOverrides[item.id];
    const itemCountry = ov?.countryCode || item.countryCode;
    if (!itemCountry || effectiveCountryFilter === 'ALL') return true;
    return itemCountry.trim().toUpperCase() === effectiveCountryFilter.trim().toUpperCase();
  });
  const partnerCatalogItems = (portal.catalogByService[service.id as AppServiceId] || []).filter(
    (item) => {
      if (!item.countryCode || effectiveCountryFilter === 'ALL') return true;
      return item.countryCode.trim().toUpperCase() === effectiveCountryFilter.trim().toUpperCase();
    }
  );
  const resolvePartnerAccountForOrder = (
    partnerId?: string,
    partnerName?: string
  ): PartnerAccount | undefined => {
    if (partnerId) {
      const byId = allPartnerAccounts.find((p) => p.id === partnerId);
      if (byId) return byId;
    }
    const cleanName = (partnerName || '').trim().toLowerCase();
    if (!cleanName) return undefined;
    return (
      allPartnerAccounts.find((p) => {
        if (p.serviceId !== service.id) return false;
        const bizName =
          p.registrationProfile?.spaDetails?.spaName ||
          p.registrationProfile?.eatsDetails?.restaurantName ||
          p.registrationProfile?.martDetails?.storeName ||
          p.registrationProfile?.marketplaceDetails?.shopName ||
          p.registrationProfile?.businessName ||
          p.name;
        return (
          p.name.trim().toLowerCase() === cleanName ||
          bizName.trim().toLowerCase() === cleanName
        );
      }) ||
      allPartnerAccounts.find(
        (p) => p.serviceId === service.id && cleanName.includes(p.name.trim().toLowerCase())
      )
    );
  };
  const describePartnerPayout = (partner?: PartnerAccount, scheduleLabel?: string) => {
    const rp = partner?.registrationProfile;
    const pref = rp?.defaultPayoutMethod;
    const bankName = rp?.bankDetails?.bankName?.trim();
    const bankAcct = (rp?.bankDetails?.iban || rp?.bankDetails?.accountNumber || '').trim();
    const mobMethod = rp?.mobilePaymentMethod?.trim();
    const mobNum = rp?.mobilePaymentNumber?.trim();
    const appleAcct = rp?.applePayAccount?.trim();

    if (pref === 'mobile' && (mobMethod || mobNum)) {
      return {
        methodLabel: `Mobile Pay (${mobMethod || 'Mobile Wallet'})`,
        detailText: mobNum || 'Mobile number on file',
      };
    }
    if (pref === 'apple_pay' && appleAcct) {
      return {
        methodLabel: 'Apple Pay',
        detailText: appleAcct,
      };
    }
    if (pref === 'wallet') {
      return {
        methodLabel: 'Partner Wallet',
        detailText: 'Credits instantly to Partner Wallet (Withdraw to Bank/Mobile anytime)',
      };
    }
    if (bankName || bankAcct) {
      return {
        methodLabel: `Bank Transfer (${bankName || 'Bank on file'})`,
        detailText: bankAcct || 'IBAN / Account saved',
      };
    }
    if (mobMethod || mobNum) {
      return {
        methodLabel: `Mobile Pay (${mobMethod || 'Mobile Wallet'})`,
        detailText: mobNum || 'Mobile number on file',
      };
    }
    if (appleAcct) {
      return {
        methodLabel: 'Apple Pay',
        detailText: appleAcct,
      };
    }
    return {
      methodLabel: 'Partner Wallet / Weekly Bank',
      detailText: scheduleLabel || 'Settles per service payout rule',
    };
  };
  const serviceOrders = orders.filter(
    (o) =>
      o.serviceId === service.id && (!dateRange.active || matchesAdminDateFilter(o, dateRange))
  );
  const serviceFinanceOrders = finance.orders.filter(
    (o) =>
      o.serviceId === service.id &&
      matchesAdminCountryFilter(o, effectiveCountryFilter) &&
      (!dateRange.active || matchesAdminDateFilter(o, dateRange))
  );
  const unifiedServiceOrders = (() => {
    const byId = new Map<
      string,
      {
        id: string;
        storedOrder?: AdminStoredServiceOrder;
        finOrder?: ServiceFinanceOrderRecord;
      }
    >();
    for (const stored of serviceOrders) {
      const finMatch = finance.orders.find((f) => f.id === stored.id);
      if (finMatch && !matchesAdminCountryFilter(finMatch, effectiveCountryFilter)) {
        continue;
      }
      byId.set(stored.id, { id: stored.id, storedOrder: stored, finOrder: finMatch });
    }
    for (const fin of serviceFinanceOrders) {
      const prev = byId.get(fin.id);
      byId.set(fin.id, {
        id: fin.id,
        storedOrder: prev?.storedOrder,
        finOrder: fin,
      });
    }
    return Array.from(byId.values());
  })();

  const parseCommStrict = (
    raw: string,
  ): { ok: true; value: number } | { ok: false; error: string } => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      return { ok: false, error: 'Please Enter Commission % or 0' };
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      return { ok: false, error: '0 to 100 Only' };
    }
    return { ok: true, value: Math.round(parsed * 100) / 100 };
  };

  const handleSaveCard = () => {
    const commRes = parseCommStrict(commissionPct);
    if (!commRes.ok) {
      triggerHaptic([35, 25, 35]);
      onNotify(commRes.error);
      return;
    }
    saveManagedService(service.id, {
      title: title.trim() || service.title,
      subtitle: subtitle.trim() || service.subtitle,
      eta: eta.trim() || service.eta,
      commissionPct: commRes.value,
      imageUrl: imageUrl.trim() || service.imageUrl,
      description: description.trim() || service.description,
    });
    onNotify(
      commRes.value === 0
        ? `${title.trim() || service.title} saved with 0% commission!`
        : `${title.trim() || service.title} card & settings saved!`,
    );
  };

  const handleSaveCatalogItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditPrices && !canEditCommission) {
      onNotify('Permission required to edit catalog prices or commissions.');
      return;
    }
    const cleanName = itemName.trim();
    const priceNum = Number(itemPrice);
    if (!cleanName || !Number.isFinite(priceNum) || priceNum < 0 || itemPrice.trim() === '') {
      triggerHaptic([40, 30, 40]);
      onNotify('Enter valid item name and price.');
      return;
    }

    const uploadedGallery = itemGalleryPhotos.filter((u) => Boolean(u && u.trim()));
    const primaryPhoto =
      service.id === 'marketplace'
        ? (uploadedGallery[0] ?? itemPhoto).trim()
        : itemPhoto.trim();

    if (!primaryPhoto) {
      setPhotoError('Please Upload Photo First');
      triggerHaptic([40, 30, 40]);
      onNotify('Please Upload Photo First');
      return;
    }
    setPhotoError(null);

    const commRes = parseCommStrict(itemComm);
    if (!commRes.ok) {
      setCommError(commRes.error);
      triggerHaptic([40, 30, 40]);
      onNotify(commRes.error);
      window.setTimeout(() => itemCommInputRef.current?.focus(), 0);
      return;
    }
    setCommError(null);

    const itemId = editingItemId ?? `${service.id}-${Date.now()}`;
    const existingOv = editingItemId ? panel.itemOverrides[editingItemId] : undefined;
    const existingItem = editingItemId
      ? service.catalog.find((c) => c.id === editingItemId)
      : undefined;
    const promoWindow = createSevenDayWindow();
    const itemCountryCode = existingOv?.countryCode || targetSingleCountry;
    const newItem: ServiceCatalogItem = {
      id: itemId,
      countryCode: itemCountryCode,
      name: cleanName,
      category: itemCat.trim() || service.highlights[0] || 'Featured',
      priceAmount: priceNum,
      eta: service.id === 'spa' ? itemDuration : '25 mins',
      rating: '4.8',
      description: itemDesc.trim() || `${cleanName} · Managed by Admin`,
      iconName: service.iconName,
      createdAt: existingItem?.createdAt || promoWindow.createdAt,
      featuredUntil: existingItem?.featuredUntil || promoWindow.featuredUntil,
    };
    saveServiceCatalogItem(service.id, newItem);

    updateSuperAdminState((prev) => ({
      ...prev,
      itemOverrides: {
        ...prev.itemOverrides,
        [itemId]: {
          itemId,
          countryCode: itemCountryCode,
          commissionPct: commRes.value,
          priceAmount: priceNum,
          photoUrl: primaryPhoto,
          available: true,
          durationLabel: itemDuration,
          stock: Number(itemStock) || 20,
          expiryDate: itemExpiry,
          oldPrice: Number(itemOldPrice) || undefined,
          size: itemSize,
          color: itemColor,
          galleryPhotos:
            service.id === 'marketplace' && uploadedGallery.length > 0
              ? uploadedGallery
              : [primaryPhoto],
          approvalStatus: 'approved',
          visitCharge: Number(itemVisitFee) || 50,
          perHourCharge: Number(itemHourlyFee) || 90,
        },
      },
    }));

    setInlineCommDrafts((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    triggerHaptic(35);
    setEditingItemId(null);
    setItemName('');
    setItemPrice('');
    setItemOldPrice('');
    setItemPhoto('');
    setItemGalleryPhotos([]);
    setItemDesc('');
    setItemComm(String(service.commissionPct));
    onNotify(
      commRes.value === 0
        ? `Saved "${cleanName}" · Commission 0% (No Commission On This Item).`
        : `Saved "${cleanName}" with ${commRes.value}% item commission.`,
    );
  };

  const updateItemOverride = (itemId: string, patch: Partial<SuperAdminPanelState['itemOverrides'][string]>) => {
    updateSuperAdminState((prev) => {
      const existing = prev.itemOverrides[itemId];
      return {
        ...prev,
        itemOverrides: {
          ...prev.itemOverrides,
          [itemId]: {
            ...existing,
            itemId,
            commissionPct: patch.commissionPct ?? existing?.commissionPct ?? service.commissionPct,
            ...patch,
          },
        },
      };
    });
  };

  const serviceBadgeMap: Record<string, string> = {
    spa: '5. SPA Center Admin (Salons, Staff, Slots, Gender Filter, Per-Service Commission)',
    drive: '6. Smart Drive Admin (Drivers, Categories, Surge/Fare, Live Map, Rides, Incentives)',
    eats: '7. Smart Eats Admin (Restaurants, Menu, Riders, Delivery Radius & Late Alert)',
    marketplace: '8. Marketplace Admin (Sellers, Categories, 4-5 Photo Products, Fake Reports, Returns)',
    homeservices: '9. Home Service Admin (Technicians, Skills, Visit/Hourly Fee, Before/After Proof, Emergency)',
    mart: '10. MART Admin (Stores, Expiry Stock, Area Delivery Charges, Daily Deals)',
  };

  return (
    <div className="space-y-4">
      {/* Header Summary */}
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToServicesHub && (
            <button
              type="button"
              onClick={onBackToServicesHub}
              className="px-2.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              title="Back to All Services"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span className="hidden sm:inline">All Services</span>
            </button>
          )}
          <div className="w-14 h-11 rounded-lg overflow-hidden bg-white shrink-0 border border-slate-300 shadow-xs">
            <ResilientImage
              src={imageUrl || service.imageUrl}
              alt={service.id === 'mart' ? 'MART' : service.title}
              className="w-full h-full object-contain block"
              fallbackGradient={service.fallbackGradient}
              fallbackIcon={service.id === 'mart' ? 'shopping_cart' : service.iconName}
            />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-slate-950 truncate flex items-center gap-1.5">
              {service.id === 'mart' && (
                <span className="material-symbols-outlined text-[18px] text-orange-600 shrink-0">
                  shopping_cart
                </span>
              )}
              <span>{service.id === 'mart' ? '10. MART' : service.title}</span>
            </h3>
            <p className="text-xs font-semibold text-slate-600 truncate">{serviceBadgeMap[service.id] ?? service.subtitle}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 border border-slate-300 p-0.5 text-[11px] font-extrabold">
            <button
              type="button"
              onClick={() => {
                setAdminCountryFilterMode('automatic');
                onNotify('Automatic Country Filter ON');
              }}
              className={`px-2 py-1 rounded cursor-pointer ${
                panel.adminCountryFilterMode !== 'manual' ? 'bg-emerald-600 text-white' : 'text-slate-700'
              }`}
            >
              Auto ({effectiveCountryFilter})
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminCountryFilterMode('manual');
                onNotify('Manual Country Filter ON');
              }}
              className={`px-2 py-1 rounded cursor-pointer ${
                panel.adminCountryFilterMode === 'manual' ? 'bg-blue-600 text-white' : 'text-slate-700'
              }`}
            >
              Manual
            </button>
          </div>
          {panel.adminCountryFilterMode === 'manual' && (
            <select
              value={effectiveCountryFilter}
              onChange={(e) => setManualSvcCountry(e.target.value)}
              className="bg-blue-50 border border-blue-300 rounded-lg px-2 py-1 text-xs font-bold text-blue-900"
            >
              <option value="ALL">ALL Countries</option>
              {panel.masterCountries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={!canManagePhotos}
            onClick={() => {
              const nextEnabled = !serviceBanner.enabled;
              toggleManagedServiceBanner(service.id, nextEnabled);
              onNotify(
                `${service.title} banner ${nextEnabled ? 'turned ON (Live)' : 'STOPPED (OFF)'}.`
              );
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border-2 cursor-pointer disabled:opacity-40 shadow-xs ${
              serviceBanner.enabled
                ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                : 'bg-rose-50 border-rose-400 text-rose-700'
            }`}
          >
            {serviceBanner.enabled ? 'Banner ON · Live' : 'Banner STOPPED'}
          </button>
          {(() => {
            const targetCountry =
              selectedCountry.code !== 'ALL'
                ? selectedCountry
                : window.__SMART_CHOICE_GLOBAL_CURRENCY__?.country ?? selectedCountry;
            const targetVisible = isServiceEnabledForCountry(
              service,
              targetCountry.code,
              panel
            );
            return (
              <button
                type="button"
                disabled={!canManageVisibility}
                onClick={() => {
                  const next = !targetVisible;
                  setServiceCountryVisibility(service.id, targetCountry.code, next);
                  onNotify(
                    `${service.title} ${next ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} in ${targetCountry.code === 'ALL' ? 'All Countries' : `${targetCountry.name} (${targetCountry.code})`}.`
                  );
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border-2 cursor-pointer disabled:opacity-40 shadow-xs inline-flex items-center gap-1 ${
                  targetVisible
                    ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-rose-600 hover:border-rose-700'
                    : 'bg-rose-600 border-rose-700 text-white hover:bg-emerald-600 hover:border-emerald-700'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">
                  {targetVisible ? 'visibility' : 'visibility_off'}
                </span>
                <span>
                  {targetCountry.flag}{' '}
                  {targetCountry.code === 'ALL' ? 'All' : targetCountry.code}:{' '}
                  {targetVisible ? 'Shown (Hide)' : 'Hidden (Show)'}
                </span>
              </button>
            );
          })()}
          <button
            type="button"
            disabled={!canManageVisibility}
            onClick={() => setShowCountryVisibilityModal(true)}
            className="px-3 py-1.5 rounded-lg text-xs font-extrabold border-2 border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 cursor-pointer disabled:opacity-40 shadow-xs inline-flex items-center gap-1"
            title="Show/Hide this service across all 195 countries"
          >
            <span className="material-symbols-outlined text-[15px]">public</span>
            <span>195 Countries</span>
          </button>
          <button
            type="button"
            disabled={!canManageVisibility}
            onClick={() => {
              const nextEnabled = !service.enabled;
              saveManagedService(service.id, { enabled: nextEnabled });
              clearServiceCountryOverrides(service.id);
              onNotify(`${service.title} ${nextEnabled ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} for all countries.`);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border-2 cursor-pointer disabled:opacity-40 shadow-xs inline-flex items-center gap-1 ${
              service.enabled
                ? 'bg-emerald-50 border-emerald-400 text-emerald-700 hover:bg-rose-50 hover:border-rose-400 hover:text-rose-700'
                : 'bg-red-600 border-red-700 text-white hover:bg-emerald-600 hover:border-emerald-700'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">
              {service.enabled ? 'visibility' : 'visibility_off'}
            </span>
            <span>{service.enabled ? 'All: SHOWN (Hide)' : 'All: HIDDEN (Show)'}</span>
          </button>
          {onOpenService && (
            <button
              type="button"
              onClick={() => onOpenService(service)}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              Open Live Screen
            </button>
          )}
        </div>
      </section>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 p-1.5 rounded-xl bg-slate-100 border border-slate-200">
        <button
          type="button"
          onClick={() => setSubTab('catalog-pricing')}
          className={`py-2 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
            subTab === 'catalog-pricing'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'bg-white text-slate-800 hover:bg-slate-200 border border-slate-200'
          }`}
        >
          {service.id === 'drive' ? 'Vehicle Categories' : 'Items, Price & Commission'}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('partners-approvals')}
          className={`py-2 px-2 rounded-lg text-xs font-extrabold cursor-pointer transition-colors flex items-center justify-center gap-1 ${
            subTab === 'partners-approvals'
              ? 'bg-blue-600 text-white shadow-xs'
              : pendingServiceProvidersCount > 0
                ? 'bg-amber-50 text-amber-950 hover:bg-amber-100 border border-amber-300'
                : 'bg-white text-slate-800 hover:bg-slate-200 border border-slate-200'
          }`}
        >
          <span>Partners ({serviceProviders.length})</span>
          {pendingServiceProvidersCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-none">
              {pendingServiceProvidersCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('service-banner')}
          className={`py-2 px-2 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
            subTab === 'service-banner'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'bg-purple-50 text-purple-900 hover:bg-purple-100 border border-purple-300'
          }`}
        >
          Banner (Photo / Video)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('commission-payout')}
          className={`py-2 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
            subTab === 'commission-payout'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100 border border-emerald-300'
          }`}
        >
          Commission &amp; Payout Rule
        </button>
        <button
          type="button"
          onClick={() => setSubTab('operations')}
          className={`py-2 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
            subTab === 'operations'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'bg-white text-slate-800 hover:bg-slate-200 border border-slate-200'
          }`}
        >
          {service.id === 'spa'
            ? 'Salons, Staff & Slots'
            : service.id === 'drive'
              ? 'Drivers & Incentives'
              : service.id === 'eats'
                ? 'Restaurants, Riders & Delivery'
                : service.id === 'marketplace'
                  ? 'Categories, Shops & Returns'
                  : service.id === 'homeservices'
                    ? 'Technicians, Proof & Emergency'
                    : 'Stores, Area Fees & Deals'}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('orders-bookings')}
          className={`py-2 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
            subTab === 'orders-bookings'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'bg-white text-slate-800 hover:bg-slate-200 border border-slate-200'
          }`}
        >
          {service.id === 'drive' ? 'Rides & Penalties' : 'Orders & Bookings'}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('overview-card')}
          className={`py-2 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
            subTab === 'overview-card'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'bg-white text-slate-800 hover:bg-slate-200 border border-slate-200'
          }`}
        >
          Card &amp; Photo Settings
        </button>
      </div>

      {subTab === 'partners-approvals' && (
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
            <div>
              <h4 className="text-sm font-extrabold text-slate-950">
                {service.title} — Partners, Accounts &amp; Approvals ({serviceProviders.length})
              </h4>
              <p className="text-xs text-slate-600">
                Approve, reject with reason, request more documents, or block/unblock partners registered under {service.title}.
              </p>
            </div>
            {pendingServiceProvidersCount > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold">
                {pendingServiceProvidersCount} Pending Approval
              </span>
            )}
          </div>

          {serviceProviders.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs text-slate-600">
              No {service.title} partners found for {effectiveCountryFilter}.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {serviceProviders.map((prov) => {
                const isPending = prov.status === 'pending' || prov.status === 'more_docs_requested';
                const isBlocked = prov.status === 'blocked' || prov.status === 'suspended';
                const badgeCls =
                  prov.status === 'approved'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : prov.status === 'rejected' || prov.status === 'cancelled'
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : isBlocked
                        ? 'bg-red-100 text-red-800 border-red-300'
                        : 'bg-amber-100 text-amber-900 border-amber-300';
                return (
                  <article
                    key={prov.id}
                    onClick={() => setSelectedPartnerProfileId(prov.id)}
                    className={`rounded-xl border p-3.5 space-y-2.5 cursor-pointer hover:shadow-md hover:border-orange-400 transition-all ${
                      isPending ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200 bg-slate-50/50'
                    }`}
                    title="Click to open Partner Profile & Uploaded Documents - Photos"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-300 bg-white shrink-0">
                        <ResilientImage
                          src={prov.photoFilePath || prov.photoUrl}
                          alt={prov.name}
                          className="w-full h-full object-cover"
                          fallbackIcon="storefront"
                          fallbackGradient="from-orange-500 to-slate-700"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <h5 className="text-xs font-extrabold text-slate-950 truncate">{prov.name}</h5>
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-black uppercase ${badgeCls}`}>
                            {prov.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-700 truncate">
                          {prov.roleLabel} · {prov.contactNumber}
                        </div>
                        <div className="text-[11px] text-slate-600 truncate">
                          {prov.email} · {prov.city}{prov.area ? `, ${prov.area}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-orange-600">
                          badge
                        </span>
                        <span>Uploaded Documents - Photos</span>
                      </span>
                      <span className="text-[10px] font-extrabold text-blue-700">
                        Click Profile to Inspect →
                      </span>
                    </div>

                    {prov.rejectReason && (prov.status === 'rejected' || isBlocked) && (
                      <div className="text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1">
                        Reject Reason: {prov.rejectReason}
                      </div>
                    )}
                    {prov.moreDocsRequestNote && prov.status === 'more_docs_requested' && (
                      <div className="text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                        Requested Docs: {prov.moreDocsRequestNote}
                      </div>
                    )}

                    {partnerMoreDocsId === prov.id && (
                      <div
                        className="rounded-lg bg-white border border-amber-300 p-2.5 space-y-2 text-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={partnerMoreDocsNote}
                          onChange={(e) => setPartnerMoreDocsNote(e.target.value)}
                          placeholder="Enter missing document note (e.g. Upload License back photo)..."
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPartnerMoreDocsId(null);
                              setPartnerMoreDocsNote('');
                            }}
                            className="px-2.5 py-1 rounded bg-slate-100 text-slate-700 font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const note = partnerMoreDocsNote.trim() || 'Please upload clearer documents.';
                              updateServiceProviderStatus(prov, 'more_docs_requested', undefined, note);
                              setPartnerMoreDocsId(null);
                              setPartnerMoreDocsNote('');
                              onNotify(`Requested more documents from ${prov.name}.`);
                            }}
                            className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-extrabold cursor-pointer"
                          >
                            Send Request
                          </button>
                        </div>
                      </div>
                    )}

                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200 text-[11px]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={!canVerify || prov.status === 'approved'}
                        onClick={() => {
                          updateServiceProviderStatus(prov, 'approved');
                          onNotify(`${prov.name} Approved & Active!`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        Approve / Accept
                      </button>
                      <button
                        type="button"
                        disabled={!canVerify}
                        onClick={() => {
                          setPartnerMoreDocsId((prev) => (prev === prov.id ? null : prov.id));
                          setPartnerMoreDocsNote(prov.moreDocsRequestNote || '');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        Ask Docs
                      </button>
                      <button
                        type="button"
                        disabled={!canVerify}
                        onClick={() => {
                          setRejectError(null);
                          setRejectReasonInput(prov.rejectReason || '');
                          setRejectTarget({ kind: 'provider', id: prov.id, name: prov.name });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        Reject + Reason
                      </button>
                      <button
                        type="button"
                        disabled={!canBlock}
                        onClick={() =>
                          setBlockConfirmTarget({
                            kind: 'provider',
                            id: prov.id,
                            name: prov.name,
                            currentlyBlocked: isBlocked,
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer disabled:opacity-40 ${
                          isBlocked
                            ? 'bg-emerald-600 text-white'
                            : 'bg-red-50 border border-red-300 text-red-700 hover:bg-red-100'
                        }`}
                      >
                        {isBlocked ? 'Unblock' : 'Block'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedPartnerProfileId(prov.id)}
                        className="ml-auto px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer"
                      >
                        View Profile &amp; Docs
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {(() => {
            const activeProv = selectedPartnerProfileId
              ? serviceProviders.find((item) => item.id === selectedPartnerProfileId) || null
              : null;
            if (!activeProv) return null;
            const activeBlocked = activeProv.status === 'blocked' || activeProv.status === 'suspended';
            return (
              <PartnerProfileWithDocumentsModal
                partner={{
                  id: activeProv.id,
                  name: activeProv.name,
                  serviceId: activeProv.originalServiceId || activeProv.serviceId || service.id,
                  status: activeProv.status,
                  contactNumber: activeProv.contactNumber,
                  email: activeProv.email,
                  city: activeProv.city,
                  area: activeProv.area,
                  photoUrl: activeProv.photoFilePath || activeProv.photoUrl,
                  roleLabel: activeProv.roleLabel,
                  vehicleModel: activeProv.vehicleModel,
                  plateNumber: activeProv.plateNumber,
                  rejectReason: activeProv.rejectReason,
                  moreDocsRequestNote: activeProv.moreDocsRequestNote,
                  registrationProfile: activeProv.registrationProfile,
                  providerDocuments: activeProv.documents,
                }}
                onClose={() => setSelectedPartnerProfileId(null)}
                canVerify={canVerify}
                onNotify={onNotify}
                footerActions={
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!canVerify || activeProv.status === 'approved'}
                        onClick={() => {
                          updateServiceProviderStatus(activeProv, 'approved');
                          onNotify(`${activeProv.name} Approved & Active!`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        Approve Partner
                      </button>
                      <button
                        type="button"
                        disabled={!canVerify}
                        onClick={() => {
                          setRejectError(null);
                          setRejectReasonInput(activeProv.rejectReason || '');
                          setRejectTarget({ kind: 'provider', id: activeProv.id, name: activeProv.name });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        Reject + Reason
                      </button>
                      <button
                        type="button"
                        disabled={!canBlock}
                        onClick={() =>
                          setBlockConfirmTarget({
                            kind: 'provider',
                            id: activeProv.id,
                            name: activeProv.name,
                            currentlyBlocked: activeBlocked,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        {activeBlocked ? 'Unblock' : 'Block'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPartnerProfileId(null)}
                      className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Close
                    </button>
                  </>
                }
              />
            );
          })()}
        </section>
      )}

      {subTab === 'service-banner' && (
        <AdminServiceBannersPanel
          focusServiceId={service.id}
          canEdit={canManagePhotos}
          onNotify={onNotify}
        />
      )}

      {/* Home Service Quick Action Tabs: HOME SERVICE COMMISSION - ONLY ADMIN & OTHERS REQUEST */}
      {service.id === 'homeservices' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2 rounded-xl bg-blue-50 border-2 border-blue-200">
          <button
            type="button"
            onClick={() => setSubTab('hs-commission')}
            className={`py-2.5 px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
              subTab === 'hs-commission'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'bg-white text-blue-900 hover:bg-blue-100 border border-blue-300'
            }`}
          >
            HOME SERVICE COMMISSION - ONLY ADMIN (20 + Others)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('hs-others')}
            className={`py-2.5 px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
              subTab === 'hs-others'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'bg-white text-teal-900 hover:bg-teal-100 border border-teal-300'
            }`}
          >
            OTHERS REQUEST (Set Price + Assign Worker / Approve / Reject)
          </button>
        </div>
      )}

      {service.id === 'homeservices' && subTab === 'hs-commission' && (
        <AdminHomeServiceCommissionAndOthers mode="commission" onNotify={onNotify} />
      )}

      {service.id === 'homeservices' && subTab === 'hs-others' && (
        <AdminHomeServiceCommissionAndOthers mode="others" onNotify={onNotify} />
      )}

      {/* TAB: DEDICATED COMMISSION, PAYMENT & PAYOUT RULE */}
      {subTab === 'commission-payout' && (
        <AdminSingleServiceFinanceCard
          serviceId={service.id as AppServiceId}
          onNotify={onNotify}
          onOpenPayoutsTab={() => onJumpToTab('payouts')}
        />
      )}

      {/* TAB 1: CATALOG, PRICING & PER-ITEM COMMISSION */}
      {subTab === 'catalog-pricing' && (
        <div className="space-y-4">
          {service.id === 'homeservices' && (
            <AdminHomeServiceCommissionAndOthers mode="both" onNotify={onNotify} />
          )}
          {service.id === 'drive' ? (
            <AdminSmartDriveCategories
              panel={panel}
              canEditPrices={canEditPrices}
              canEditCommission={canEditCommission}
              canManagePhotos={canManagePhotos}
              onNotify={onNotify}
            />
          ) : (
            <>
              {/* Add / Edit Item with Real 200x200 Photo Upload Box, Per-Item Commission & Ordered Fields */}
              <form
                ref={formRef}
                onSubmit={handleSaveCatalogItem}
                className={`rounded-xl bg-white shadow-sm p-4 space-y-4 border-2 transition-colors ${
                  editingItemId ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-950">
                    {editingItemId
                      ? `Edit ${service.id === 'mart' ? 'MART' : service.title} Item — Price & Commission %`
                      : `+ Add New ${service.id === 'mart' ? 'MART' : service.title} Item`}
                  </h4>
                  {editingItemId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItemId(null);
                        setItemName('');
                        setItemPrice('');
                        setItemPhoto('');
                        setItemGalleryPhotos([]);
                        setPhotoError(null);
                      }}
                      className="text-xs font-bold text-[#EF4444] hover:underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {/* Step 1-3: 1. Service Name, 2. Category, 3. Price (+ Commission %) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-700 block">
                      1. {service.id === 'spa' ? 'Service Name *' : 'Item Name *'}
                    </span>
                    <input
                      type="text"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder={
                        service.id === 'spa'
                          ? 'Service (e.g. Gold Facial, Massage) *'
                          : service.id === 'homeservices'
                            ? 'Work Name (e.g. AC Repair, Pipe Leak) *'
                            : 'Item / Product Name *'
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-700 block">2. Category</span>
                    <input
                      type="text"
                      value={itemCat}
                      onChange={(e) => setItemCat(e.target.value)}
                      placeholder="Category"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-700 block">3. Price *</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={itemPrice}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setItemPrice(e.target.value)}
                      placeholder="Price *"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 tabular-nums focus:border-[#22C55E] focus:outline-none"
                    />
                  </label>

                  <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-orange-700 block">
                        Item Commission % (0% Allowed)
                      </span>
                      <input
                        ref={itemCommInputRef}
                        type="text"
                        inputMode="decimal"
                        pattern="[0-9]*\.?[0-9]*"
                        aria-label="Item Commission Percentage"
                        value={itemComm}
                        onFocus={(e) => {
                          setItemCommFocused(true);
                          e.currentTarget.select();
                        }}
                        onClick={(e) => e.currentTarget.select()}
                        onBlur={() => setItemCommFocused(false)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
                            setItemComm(raw);
                            if (raw.trim() === '') {
                              setCommError(null);
                            } else {
                              const num = Number(raw);
                              if (!Number.isFinite(num) || num < 0 || num > 100) {
                                setCommError('0 to 100 Only');
                              } else {
                                setCommError(null);
                              }
                            }
                          }
                        }}
                        placeholder="0 - 100"
                        className={`w-full border-2 rounded-lg px-3 py-2 placeholder-orange-400 font-extrabold tabular-nums focus:outline-none transition-colors ${
                          itemCommFocused
                            ? 'bg-emerald-50 border-[#22C55E] ring-2 ring-[#22C55E]/30 text-emerald-950'
                            : 'bg-orange-50 border-orange-300 text-orange-900 focus:border-[#22C55E]'
                        }`}
                      />
                    </label>

                    {/* 3 Quick Buttons below Commission % */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setItemComm('0');
                          setCommError(null);
                          triggerHaptic(25);
                          onNotify('Commission Set To 0%');
                        }}
                        className="px-2 py-1 rounded-md bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-[10px] font-extrabold cursor-pointer shadow-xs transition-all"
                      >
                        0% - No Commission
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setItemComm('');
                          setCommError(null);
                          triggerHaptic(20);
                          window.setTimeout(() => itemCommInputRef.current?.focus(), 0);
                        }}
                        className="px-2 py-1 rounded-md bg-slate-500 hover:bg-slate-600 active:scale-95 text-white text-[10px] font-bold cursor-pointer shadow-xs transition-all"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setItemComm('25');
                          setCommError(null);
                          triggerHaptic(20);
                          onNotify('Commission Set To 25%');
                        }}
                        className="px-2 py-1 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-95 text-white text-[10px] font-extrabold cursor-pointer shadow-xs transition-all"
                      >
                        Reset 25%
                      </button>
                    </div>

                    {/* Validation Error OR Live 0% / Commission Split Preview */}
                    {commError ? (
                      <div className="text-[11px] font-extrabold text-[#EF4444]">
                        ⚠️ {commError}
                      </div>
                    ) : (() => {
                      const trimmed = itemComm.trim();
                      if (trimmed === '') {
                        return (
                          <div className="text-[10px] font-bold text-slate-500">
                            Enter 0 - 100 (e.g. 0 for No Commission)
                          </div>
                        );
                      }
                      const pctVal = Number(trimmed);
                      if (!Number.isFinite(pctVal) || pctVal < 0 || pctVal > 100) {
                        return (
                          <div className="text-[11px] font-extrabold text-[#EF4444]">
                            ⚠️ 0 to 100 Only
                          </div>
                        );
                      }
                      const samplePrice = Number(itemPrice) > 0 ? Number(itemPrice) : 50;
                      const split = calculateCommissionSplit(samplePrice, pctVal);
                      return (
                        <div className="space-y-1">
                          {pctVal === 0 && (
                            <div className="rounded-md bg-emerald-50 border border-emerald-300 px-2 py-1 text-[11px] font-extrabold text-[#16A34A]">
                              Commission 0% - No Commission On This Item
                            </div>
                          )}
                          <div className="rounded-md bg-blue-50 border border-blue-200 px-2 py-1 text-[11px] font-bold text-slate-800">
                            On {samplePrice} {activeCurrencyCode}:{' '}
                            <span className="text-orange-700">
                              EATS: {split.eatsCommissionAmount} {activeCurrencyCode}
                            </span>
                            ,{' '}
                            <span className="text-emerald-700">
                              Partner: {split.partnerEarningAmount} {activeCurrencyCode}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Step 4: PHOTO UPLOAD BOX (200x200) — NO URL TEXT FIELD */}
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5 space-y-2">
                  <div className="text-xs font-extrabold text-slate-900">
                    4. Photo Upload Box *
                  </div>
                  {service.id === 'marketplace' ? (
                    <AdminMultiPhotoUploadBox
                      photos={itemGalleryPhotos}
                      maxPhotos={4}
                      disabled={!canManagePhotos}
                      errorMsg={photoError}
                      onChange={(nextPhotos) => {
                        setItemGalleryPhotos(nextPhotos);
                        setItemPhoto(nextPhotos[0] ?? '');
                        if (nextPhotos.length > 0) setPhotoError(null);
                      }}
                      onUploaded={() => onNotify('Photo Uploaded ✅')}
                      onZoom={(url) =>
                        setZoomModal({
                          url,
                          title: itemName.trim() || `${service.title} Photo Preview`,
                        })
                      }
                    />
                  ) : (
                    <AdminPhotoUploadBox
                      value={itemPhoto}
                      disabled={!canManagePhotos}
                      emptyText="📷 Tap To Upload Photo"
                      errorMsg={photoError}
                      onChange={(nextUrl) => {
                        setItemPhoto(nextUrl);
                        if (nextUrl) setPhotoError(null);
                      }}
                      onUploaded={() => onNotify('Photo Uploaded ✅')}
                      onZoom={(url) =>
                        setZoomModal({
                          url,
                          title: itemName.trim() || `${service.title} Photo Preview`,
                        })
                      }
                    />
                  )}
                </div>

                {/* Step 5: Time / Service-specific fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  {service.id === 'spa' && (
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-700 block">5. Time</span>
                      <select
                        value={itemDuration}
                        onChange={(e) => setItemDuration(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-blue-500 focus:outline-none"
                      >
                        <option value="30 min">30 min</option>
                        <option value="60 min">60 min</option>
                        <option value="90 min">90 min</option>
                      </select>
                    </label>
                  )}
                  {(service.id === 'marketplace' || service.id === 'mart') && (
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-700 block">Stock Qty</span>
                      <input
                        type="number"
                        value={itemStock}
                        onChange={(e) => setItemStock(e.target.value)}
                        placeholder="Stock Qty"
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                  )}
                  {service.id === 'mart' && (
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-700 block">Expiry Date</span>
                      <input
                        type="date"
                        value={itemExpiry}
                        onChange={(e) => setItemExpiry(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                  )}
                  {service.id === 'marketplace' && (
                    <>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-700 block">Old Price</span>
                        <input
                          type="number"
                          value={itemOldPrice}
                          onChange={(e) => setItemOldPrice(e.target.value)}
                          placeholder="Old Price"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-700 block">Size</span>
                        <input
                          type="text"
                          value={`${itemSize}`}
                          onChange={(e) => setItemSize(e.target.value)}
                          placeholder="Size (S/M/L)"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-700 block">Color</span>
                        <input
                          type="text"
                          value={`${itemColor}`}
                          onChange={(e) => setItemColor(e.target.value)}
                          placeholder="Color"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                        />
                      </label>
                    </>
                  )}
                  {service.id === 'homeservices' && (
                    <>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-700 block">Visit Charge</span>
                        <input
                          type="number"
                          value={itemVisitFee}
                          onChange={(e) => setItemVisitFee(e.target.value)}
                          placeholder="Visit Charge"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-700 block">Per Hour Charge</span>
                        <input
                          type="number"
                          value={itemHourlyFee}
                          onChange={(e) => setItemHourlyFee(e.target.value)}
                          placeholder="Per Hour Charge"
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                        />
                      </label>
                    </>
                  )}
                </div>

                {/* Step 6: Description */}
                <label className="block space-y-1 text-xs">
                  <span className="text-[11px] font-bold text-slate-700 block">6. Description</span>
                  <textarea
                    rows={2}
                    value={itemDesc}
                    onChange={(e) => setItemDesc(e.target.value)}
                    placeholder="Description..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </label>

                {photoError && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border-2 border-[#EF4444] text-[#DC2626] text-xs font-extrabold flex items-center gap-2">
                    <span>⚠️</span>
                    <span>{photoError}</span>
                  </div>
                )}

                {/* Step 7: + Add Item / Save Button (GREEN #22C55E) */}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="submit"
                    className="rounded-xl bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 active:bg-[#15803D] text-white text-xs sm:text-sm font-extrabold px-6 py-2.5 cursor-pointer shadow-sm transition-all"
                  >
                    {editingItemId ? 'Save' : '+ Add Item'}
                  </button>
                </div>
              </form>

              {/* Partner-Added Services & Photos (Live Sync from Partner Portal & Partner Profile) */}
              {(service.id === 'spa' || partnerCatalogItems.length > 0) && (
                <section className="rounded-xl bg-teal-50/70 border-2 border-teal-300 shadow-sm p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-950">
                        Partner-Added Services &amp; Photos ({partnerCatalogItems.length})
                      </h4>
                      <p className="text-[11px] font-semibold text-teal-800">
                        {service.id === 'spa'
                          ? 'Har SPA Partner ne jo apni service + photo lagayi hai woh yahan aur Customer app me live dikhti hai.'
                          : 'Services & products uploaded directly by partners with photos.'}
                      </p>
                    </div>
                  </div>
                  {partnerCatalogItems.length === 0 ? (
                    <div className="rounded-xl bg-white border border-teal-200 px-3.5 py-3 text-xs font-semibold text-slate-600">
                      Abhi kisi partner ne apni custom photo service add nahi ki — Partner Portal me box se add hote hi yahan dikhegi.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {partnerCatalogItems.map((pItem) => {
                        const pPhoto = pItem.photos?.[0] || service.imageUrl;
                        const matchedItemPartner = resolvePartnerAccountForOrder(
                          pItem.sellerCustomerId,
                          pItem.sellerName
                        );
                        const itemMeta = resolveCountryMeta({
                          countryCode: pItem.countryCode || matchedItemPartner?.countryCode,
                          city:
                            matchedItemPartner?.partnerCity ||
                            matchedItemPartner?.registrationProfile?.city,
                          phone: matchedItemPartner?.mobile,
                        });
                        return (
                          <div
                            key={pItem.id}
                            className="rounded-xl bg-white border border-teal-200 p-3 flex items-start gap-3 shadow-xs"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setZoomModal({
                                  url: pPhoto,
                                  title: pItem.name,
                                  subtitle: `Partner: ${pItem.sellerName || 'Partner'} · ${formatAmountForCountry(pItem.price, itemMeta.currency)}`,
                                })
                              }
                              className="w-20 h-20 rounded-xl overflow-hidden bg-slate-100 border border-slate-300 shrink-0 cursor-zoom-in relative"
                              title="Click to Zoom Full Screen"
                            >
                              <ResilientImage
                                src={pPhoto}
                                alt={pItem.name}
                                className="w-full h-full object-cover block"
                                fallbackIcon={service.iconName}
                              />
                              <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-slate-950/75 text-white text-[9px] font-bold">
                                🔍
                              </span>
                            </button>
                            <div className="min-w-0 flex-1 space-y-1 text-xs">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-extrabold text-slate-950 text-sm">
                                  {pItem.name}
                                </span>
                                {pItem.wing && (
                                  <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 text-[10px] font-extrabold">
                                    {pItem.wing === 'Gents' ? 'Spa Man (Men)' : pItem.wing}
                                  </span>
                                )}
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                    pItem.available
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {pItem.available ? 'Live' : 'Paused'}
                                </span>
                              </div>
                              <div className="text-[11px] font-bold text-teal-800 flex flex-wrap items-center gap-1.5">
                                <span>Partner: {pItem.sellerName || 'Verified Partner'}</span>
                                <span className="inline-flex items-center gap-1">
                                  <CountryFlagBadge
                                    code={itemMeta.code}
                                    flag={itemMeta.flag}
                                    name={itemMeta.name}
                                    size={12}
                                  />
                                  <span>
                                    {itemMeta.code} ({itemMeta.dialCode}) · {itemMeta.currency}
                                  </span>
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600">
                                {pItem.category || service.title}
                                {pItem.durationLabel ? ` · ${pItem.durationLabel}` : ''}
                                {pItem.visitModes && pItem.visitModes.length > 0
                                  ? ` · ${pItem.visitModes
                                      .map((m) => (m === 'at-home' ? 'At-Home' : 'In-Center'))
                                      .join(' & ')}`
                                  : ''}
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <span className="text-xs font-black text-blue-700 tabular-nums">
                                  {formatAmountForCountry(pItem.price, itemMeta.currency)}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      togglePartnerCatalogAvailability(
                                        service.id as AppServiceId,
                                        pItem.id
                                      );
                                      onNotify(
                                        `${pItem.name}: ${pItem.available ? 'Paused' : 'Live'}`
                                      );
                                    }}
                                    className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-extrabold cursor-pointer"
                                  >
                                    {pItem.available ? 'Pause' : 'Activate'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deletePartnerCatalogItem(
                                        service.id as AppServiceId,
                                        pItem.id
                                      );
                                      onNotify(`Deleted partner service "${pItem.name}".`);
                                    }}
                                    className="px-2 py-1 rounded bg-[#EF4444] hover:bg-[#DC2626] text-white text-[10px] font-extrabold cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Catalog Items Grid with 80x80 Zoomable Photos, Inline Price, Edit Photo & Per-Item Commission */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleCatalogItems.map((item) => {
                  const ov = panel.itemOverrides[item.id];
                  const itemCommVal = ov?.commissionPct ?? service.commissionPct;
                  const isAvailable = ov?.available ?? true;
                  const itemPhotoVal = ov?.photoUrl || service.imageUrl;
                  const itemGallery =
                    ov?.galleryPhotos && ov.galleryPhotos.length > 0
                      ? ov.galleryPhotos
                      : [itemPhotoVal];

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl bg-white border border-slate-200 shadow-sm p-3.5 space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setZoomModal({
                              url: itemPhotoVal,
                              title: item.name,
                              subtitle: `${formatPrice(item.priceAmount)} · ${ov?.durationLabel ?? item.eta}`,
                            })
                          }
                          title="Click to Zoom Full Screen"
                          className="relative w-20 h-20 rounded-xl overflow-hidden bg-slate-100 border border-slate-300 shrink-0 cursor-zoom-in group shadow-xs"
                        >
                          <ResilientImage
                            src={itemPhotoVal}
                            alt={item.name}
                            className="w-full h-full object-cover block"
                            fallbackIcon={item.iconName}
                            fallbackGradient="from-slate-100 to-slate-200"
                          />
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[9px] font-bold">
                            🔍
                          </span>
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-semibold text-slate-600">
                            {item.category} · {ov?.durationLabel ?? item.eta}
                            {ov?.stock !== undefined && ` · Stock: ${ov.stock}`}
                            {ov?.expiryDate && ` · Exp: ${ov.expiryDate}`}
                          </div>
                          <div className="text-sm font-bold text-slate-950 break-words whitespace-normal">
                            {item.name}
                          </div>
                          <div className="text-xs text-blue-700 font-extrabold tabular-nums mt-0.5">
                            {formatPrice(item.priceAmount)}
                            {ov?.oldPrice && (
                              <span className="text-slate-400 line-through ml-2 font-normal">
                                {formatPrice(ov.oldPrice)}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setZoomModal({
                                url: itemPhotoVal,
                                title: item.name,
                                subtitle: `${formatPrice(item.priceAmount)} · ${ov?.durationLabel ?? item.eta}`,
                              })
                            }
                            className="mt-1 text-[10px] font-bold text-[#7C3AED] hover:underline cursor-pointer"
                          >
                            Click to Zoom Full Screen
                          </button>
                        </div>
                      </div>

                      {/* Inline Quick Controls: Per-Item Commission % + Edit Price + Availability */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs">
                        <div className="space-y-1">
                          <span className="text-[10px] text-orange-700 font-bold block">
                            Item Commission (%)
                          </span>
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              pattern="[0-9]*\.?[0-9]*"
                              value={
                                inlineCommDrafts[item.id] !== undefined
                                  ? inlineCommDrafts[item.id]
                                  : String(itemCommVal)
                              }
                              onFocus={(e) => e.currentTarget.select()}
                              onClick={(e) => e.currentTarget.select()}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw !== '' && !/^\d*\.?\d*$/.test(raw)) return;
                                setInlineCommDrafts((prev) => ({ ...prev, [item.id]: raw }));
                                if (raw.trim() === '') return;
                                const num = Number(raw);
                                if (Number.isFinite(num) && num >= 0 && num <= 100) {
                                  updateItemOverride(item.id, {
                                    commissionPct: Math.round(num * 100) / 100,
                                  });
                                }
                              }}
                              onBlur={() => {
                                const draft = inlineCommDrafts[item.id];
                                if (draft !== undefined && draft.trim() === '') {
                                  onNotify('Please Enter Commission % or 0');
                                }
                              }}
                              className="w-full bg-orange-50 border-2 border-orange-300 rounded px-2 py-1 text-orange-800 font-bold tabular-nums focus:border-[#22C55E] focus:ring-2 focus:ring-[#22C55E]/30 focus:bg-emerald-50/40 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setInlineCommDrafts((prev) => ({ ...prev, [item.id]: '0' }));
                                updateItemOverride(item.id, { commissionPct: 0 });
                                triggerHaptic(25);
                                onNotify(`Commission Set To 0%`);
                              }}
                              className="px-1.5 py-1 rounded bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-[10px] font-extrabold cursor-pointer shrink-0"
                              title="Set 0% - No Commission"
                            >
                              0%
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setInlineCommDrafts((prev) => ({ ...prev, [item.id]: '25' }));
                                updateItemOverride(item.id, { commissionPct: 25 });
                                triggerHaptic(20);
                                onNotify(`Commission Set To 25%`);
                              }}
                              className="px-1.5 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-95 text-white text-[10px] font-extrabold cursor-pointer shrink-0"
                              title="Reset 25%"
                            >
                              25%
                            </button>
                          </div>
                          {inlineCommDrafts[item.id] !== undefined &&
                          inlineCommDrafts[item.id].trim() === '' ? (
                            <div className="text-[10px] font-bold text-[#EF4444]">
                              Please Enter Commission % or 0
                            </div>
                          ) : itemCommVal === 0 ? (
                            <div className="text-[10px] font-extrabold text-[#16A34A]">
                              Commission 0% - No Commission On This Item
                            </div>
                          ) : (() => {
                            const cardSplit = calculateCommissionSplit(item.priceAmount, itemCommVal);
                            return (
                              <div className="text-[10px] font-bold text-slate-700">
                                EATS: {cardSplit.eatsCommissionAmount} · Partner: {cardSplit.partnerEarningAmount} {activeCurrencyCode}
                              </div>
                            );
                          })()}
                        </div>

                        <label className="space-y-0.5">
                          <span className="text-[10px] font-bold text-slate-700 block">Edit Price</span>
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={item.priceAmount}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              saveServiceCatalogItem(service.id, { ...item, priceAmount: val });
                            }}
                            className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-slate-900 font-semibold tabular-nums focus:border-[#22C55E] focus:outline-none"
                          />
                        </label>

                        <div className="flex flex-col justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              updateItemOverride(item.id, { available: !isAvailable });
                              onNotify(`${item.name}: ${!isAvailable ? 'Available' : 'Out of Stock'}`);
                            }}
                            className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                              isAvailable
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-red-100 text-red-800 border border-red-300'
                            }`}
                          >
                            {isAvailable ? 'In Stock' : 'Out of Stock'}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        {service.id === 'marketplace' && (
                          <button
                            type="button"
                            onClick={() => {
                              updateItemOverride(item.id, {
                                fakeReported: !ov?.fakeReported,
                                approvalStatus: ov?.fakeReported ? 'approved' : 'rejected',
                              });
                              onNotify(
                                ov?.fakeReported
                                  ? `Cleared fake report on ${item.name}.`
                                  : `Flagged ${item.name} as Fake Product & removed from storefront.`
                              );
                            }}
                            className="text-[11px] font-bold text-amber-700 hover:underline cursor-pointer"
                          >
                            {ov?.fakeReported ? 'Fake Flagged (Restore)' : 'Flag Fake Product'}
                          </button>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            disabled={!canManagePhotos}
                            onClick={() => {
                              triggerHaptic(25);
                              setEditingPhotoItem({
                                id: item.id,
                                name: item.name,
                                photoUrl: itemPhotoVal,
                                galleryPhotos: itemGallery,
                              });
                            }}
                            className="px-2.5 py-1 rounded bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-95 text-white text-[11px] font-bold cursor-pointer transition-all disabled:opacity-45"
                          >
                            Edit Photo
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItemId(item.id);
                              setItemName(item.name);
                              setItemCat(item.category);
                              setItemPrice(String(item.priceAmount));
                              setItemComm(String(itemCommVal));
                              setCommError(null);
                              setItemPhoto(itemPhotoVal);
                              setItemGalleryPhotos(itemGallery);
                              setPhotoError(null);
                              setItemDesc(item.description);
                              if (ov?.oldPrice) setItemOldPrice(String(ov.oldPrice));
                              if (ov?.stock !== undefined) setItemStock(String(ov.stock));
                              if (ov?.expiryDate) setItemExpiry(ov.expiryDate);
                              if (ov?.durationLabel) setItemDuration(ov.durationLabel);
                              window.setTimeout(() => {
                                formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                itemCommInputRef.current?.focus();
                              }, 50);
                            }}
                            className="px-3 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-95 text-white text-[11px] font-extrabold cursor-pointer transition-all"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic(30);
                              deleteServiceCatalogItem(service.id, item.id);
                              onNotify(`Deleted "${item.name}".`);
                            }}
                            className="px-2.5 py-1 rounded bg-[#EF4444] hover:bg-[#DC2626] active:scale-95 text-white text-[11px] font-bold cursor-pointer transition-all"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: SERVICE-SPECIFIC OPERATIONS (SPA Staff/Slots, Drive Drivers/Incentives, Eats Riders, Marketplace Cats/Returns, Home Tech/Proof/Emergency, Mart Stores/Fees) */}
      {subTab === 'operations' && (
        <div className="space-y-4">
          {/* Common Provider Full Card List for this Service (Photo + Restaurant/Role + Call/WhatsApp + Approve/Reject+Reason/Block) */}
          <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-slate-950">
                  {service.id === 'eats'
                    ? `Eats Restaurants & Partners (${serviceProviders.length})`
                    : service.id === 'mart'
                      ? `MART Providers (${serviceProviders.length})`
                      : `${service.title} Providers (${serviceProviders.length})`}
                </h4>
                <p className="text-[11px] text-slate-600">
                  Full detail cards · Photo, Mobile Call/WhatsApp, Status &amp; Approve / Reject + Reason / Block
                </p>
              </div>
              <button
                type="button"
                onClick={() => onJumpToTab('providers')}
                className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
              >
                Full Document Verification →
              </button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {serviceProviders.map((prov) => {
                const telHref = `tel:${prov.contactNumber.replace(/[^\d+]/g, '')}`;
                const waDigits = prov.contactNumber.replace(/\D/g, '');
                const waHref = `https://wa.me/${waDigits}`;
                const statusBadgeClass =
                  prov.status === 'approved'
                    ? 'bg-[#22C55E] text-white'
                    : prov.status === 'pending'
                      ? 'bg-amber-400 text-slate-950'
                      : prov.status === 'rejected'
                        ? 'bg-[#EF4444] text-white'
                        : 'bg-slate-950 text-white';
                const statusLabel =
                  prov.status === 'approved'
                    ? 'Approved'
                    : prov.status === 'pending'
                      ? 'Pending'
                      : prov.status === 'rejected'
                        ? 'Rejected'
                        : 'Blocked';

                return (
                  <div
                    key={prov.id}
                    className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5 space-y-3 shadow-xs"
                  >
                    <div className="flex items-start gap-3">
                      {/* LEFT: 90x90 Circular Clickable Photo + Add/Change Photo */}
                      <div className="flex flex-col items-center gap-1.5 shrink-0">
                        {(() => {
                          const resolvedProvPhoto =
                            prov.photoUrl && !isDummyOrMissingPhotoUrl(prov.photoUrl)
                              ? prov.photoUrl
                              : getServiceDefaultFallbackPhoto(prov.serviceId, 'profile_photo');
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                setZoomModal({
                                  url: resolvedProvPhoto,
                                  title: prov.name,
                                  subtitle: `${prov.roleLabel} · ${prov.city} (${prov.area})`,
                                })
                              }
                              title="Click to zoom photo"
                              className="relative w-[90px] h-[90px] rounded-full overflow-hidden border-2 border-slate-300 hover:border-blue-500 bg-white cursor-zoom-in shadow-xs"
                            >
                              <img
                                src={resolvedProvPhoto}
                                alt={prov.name}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  const fallback = getServiceDefaultFallbackPhoto(prov.serviceId, 'profile_photo');
                                  if (e.currentTarget.src !== fallback && !e.currentTarget.src.endsWith(fallback)) {
                                    e.currentTarget.src = fallback;
                                  }
                                }}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })()}
                        {canManagePhotos && (
                          <label className="px-2 py-0.5 rounded bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold cursor-pointer">
                            {prov.photoUrl ? 'Change Photo' : 'Add Photo'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                try {
                                  const dataUrl = await compressPhotoFile(file);
                                  updateSuperAdminState((prev) => ({
                                    ...prev,
                                    providers: prev.providers.map((p) =>
                                      p.id === prov.id ? { ...p, photoUrl: dataUrl } : p,
                                    ),
                                  }));
                                  triggerHaptic(35);
                                  onNotify(`${prov.name}: Photo Updated ✅`);
                                } catch {
                                  onNotify('Could not upload photo.');
                                }
                              }}
                            />
                          </label>
                        )}
                      </div>

                      {/* RIGHT: Full Details */}
                      <div className="min-w-0 flex-1 space-y-1 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-sm font-extrabold text-slate-950 truncate">
                            {prov.name}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${statusBadgeClass}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <div className="text-xs font-extrabold text-teal-700">
                          {prov.roleLabel}: {prov.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="font-mono font-bold text-slate-800">{prov.contactNumber}</span>
                          <a
                            href={telHref}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#22C55E] hover:bg-[#16A34A] text-white text-[10px] font-extrabold"
                          >
                            Call
                          </a>
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#16A34A] hover:bg-[#15803D] text-white text-[10px] font-extrabold"
                          >
                            WhatsApp
                          </a>
                        </div>
                        <div className="text-[11px] text-slate-700 flex items-center gap-1.5">
                          <span
                            className={`inline-block w-2 h-2 rounded-full ${
                              prov.online ? 'bg-[#22C55E]' : 'bg-slate-400'
                            }`}
                          />
                          <span>
                            {prov.city} ({prov.area}) · {prov.online ? 'Live' : 'Offline'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          ID: <span className="font-mono font-bold text-slate-800">{prov.id.toUpperCase()}</span>
                          {prov.timing ? ` · Timing: ${prov.timing}` : ''}
                          {prov.deliveryRadiusKm ? ` · Radius: ${prov.deliveryRadiusKm} km` : ''}
                          {prov.vehicleModel ? ` · ${prov.vehicleModel} (${prov.plateNumber})` : ''}
                          {prov.skill ? ` · Skill: ${prov.skill}` : ''}
                        </div>
                        {prov.rejectReason && prov.status === 'rejected' && (
                          <div className="rounded bg-red-50 border border-red-200 px-2 py-1 text-[11px] font-bold text-[#EF4444]">
                            Reason: {prov.rejectReason}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* BOTTOM: 3 Action Buttons: APPROVE (GREEN), REJECT + REASON (ORANGE), BLOCK (RED) */}
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        disabled={!canVerify}
                        onClick={() => {
                          const promoWindow = createSevenDayWindow();
                          const shouldStamp =
                            prov.status !== 'approved' || !prov.approvedAt || !prov.featuredUntil;
                          updateSuperAdminState((prev) => ({
                            ...prev,
                            providers: prev.providers.map((p) =>
                              p.id === prov.id
                                ? {
                                    ...p,
                                    status: 'approved',
                                    rejectReason: undefined,
                                    ...(shouldStamp
                                      ? {
                                          createdAt: p.createdAt || promoWindow.createdAt,
                                          approvedAt: promoWindow.approvedAt,
                                          featuredUntil: promoWindow.featuredUntil,
                                        }
                                      : {}),
                                  }
                                : p,
                            ),
                          }));
                          updatePartnerAccountFromAdmin(prov.id, {
                            approvalStatus: 'approved',
                            rejectReason: '',
                            ...(shouldStamp
                              ? {
                                  approvedAt: promoWindow.approvedAt,
                                  featuredUntil: promoWindow.featuredUntil,
                                }
                              : {}),
                          });
                          triggerHaptic(30);
                          onNotify(`${prov.name} approved · Notification: You Are Approved`);
                        }}
                        className="py-1.5 px-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-[11px] font-extrabold cursor-pointer transition-all disabled:opacity-40"
                      >
                        APPROVE
                      </button>
                      <button
                        type="button"
                        disabled={!canVerify}
                        onClick={() => {
                          setRejectTarget({ kind: 'provider', id: prov.id, name: prov.name });
                          setRejectReasonInput(prov.rejectReason || '');
                          setRejectError(null);
                        }}
                        className="py-1.5 px-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] active:scale-95 text-white text-[11px] font-extrabold cursor-pointer transition-all disabled:opacity-40"
                      >
                        REJECT + REASON
                      </button>
                      <button
                        type="button"
                        disabled={!canBlock}
                        onClick={() =>
                          setBlockConfirmTarget({
                            kind: 'provider',
                            id: prov.id,
                            name: prov.name,
                            currentlyBlocked: prov.status === 'blocked',
                          })
                        }
                        className="py-1.5 px-2 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] active:scale-95 text-white text-[11px] font-extrabold cursor-pointer transition-all disabled:opacity-40"
                      >
                        {prov.status === 'blocked' ? 'UNBLOCK' : 'BLOCK'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* SPA SPECIFIC */}
          {service.id === 'spa' && (
            <>
              <section className="rounded-xl bg-emerald-50 border-2 border-emerald-400 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-950">SPA Slot Timing &amp; Gender Filter</h4>
                  <button
                    type="button"
                    onClick={() => onJumpToTab('promos')}
                    className="text-xs font-bold text-orange-700 hover:underline cursor-pointer"
                  >
                    Create SPA Promo Coupon →
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-900 block">Salon Open Time</span>
                    <input
                      type="time"
                      value={panel.spaSlots.openTime}
                      onChange={(e) =>
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          spaSlots: { ...prev.spaSlots, openTime: e.target.value },
                        }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-900 block">Salon Close Time</span>
                    <input
                      type="time"
                      value={panel.spaSlots.closeTime}
                      onChange={(e) =>
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          spaSlots: { ...prev.spaSlots, closeTime: e.target.value },
                        }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-900 block">Slot Interval (mins)</span>
                    <select
                      value={panel.spaSlots.slotMinutes}
                      onChange={(e) =>
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          spaSlots: { ...prev.spaSlots, slotMinutes: Number(e.target.value) },
                        }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    >
                      <option value={30}>30 Minutes</option>
                      <option value={45}>45 Minutes</option>
                      <option value={60}>60 Minutes</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-900 block">Gender Filter</span>
                    <select
                      value={panel.spaSlots.genderFilter}
                      onChange={(e) =>
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          spaSlots: {
                            ...prev.spaSlots,
                            genderFilter: e.target.value as 'Ladies Only' | 'Gents Only' | 'Both',
                          },
                        }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    >
                      <option value="Ladies Only">Ladies Only</option>
                      <option value="Gents Only">Gents Only</option>
                      <option value="Both">Both (Ladies &amp; Gents)</option>
                    </select>
                  </label>
                </div>
              </section>

              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
                <h4 className="text-sm font-bold text-slate-950">
                  SPA Staff Management ({countrySpaStaff.length}) · {effectiveCountryFilter}
                </h4>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!staffName.trim()) return;
                    updateSuperAdminState((prev) => ({
                      ...prev,
                      spaStaff: [
                        ...prev.spaStaff,
                        {
                          id: `spastaff-${Date.now()}`,
                          countryCode: targetSingleCountry,
                          salonName: serviceProviders[0]?.name ?? 'Royal Rose Spa',
                          name: staffName.trim(),
                          photoUrl: staffPhoto,
                          contactNumber: staffPhone.trim() || '+971 50 000 0000',
                          serviceName: staffService,
                          timing: staffTiming,
                          dayOff: staffDayOff,
                        },
                      ],
                    }));
                    setStaffName('');
                    setStaffPhone('');
                    onNotify(`SPA Staff member added for ${targetSingleCountry} Only.`);
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs"
                >
                  <input
                    type="text"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="Staff Name *"
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 placeholder-slate-400"
                  />
                  <input
                    type="text"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    placeholder="Contact Number"
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 placeholder-slate-400"
                  />
                  <input
                    type="text"
                    value={staffService}
                    onChange={(e) => setStaffService(e.target.value)}
                    placeholder="Specialty Service"
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 placeholder-slate-400"
                  />
                  <input
                    type="text"
                    value={staffTiming}
                    onChange={(e) => setStaffTiming(e.target.value)}
                    placeholder="Shift Timing"
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 placeholder-slate-400"
                  />
                  <input
                    type="text"
                    value={staffDayOff}
                    onChange={(e) => setStaffDayOff(e.target.value)}
                    placeholder="Weekly Day Off"
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 placeholder-slate-400"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-2 cursor-pointer"
                  >
                    + Add Staff
                  </button>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {countrySpaStaff.map((st) => (
                    <div
                      key={st.id}
                      className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-950">{st.name}</div>
                        <div className="text-[11px] text-slate-600">
                          {st.serviceName} · {st.contactNumber} · {st.timing} · Off: {st.dayOff}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateSuperAdminState((prev) => ({
                            ...prev,
                            spaStaff: prev.spaStaff.filter((s) => s.id !== st.id),
                          }))
                        }
                        className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-xs text-white font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* SMART DRIVE SPECIFIC: Driver Incentives */}
          {service.id === 'drive' && (
            <section className="rounded-xl bg-purple-50 border-2 border-purple-400 p-4 space-y-3">
              <h4 className="text-sm font-bold text-slate-950">Driver Incentive Bonus Rules</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
                <label className="space-y-1">
                  <span className="font-bold text-slate-900 block">Target Completed Rides</span>
                  <input
                    type="number"
                    value={panel.driveIncentive.targetRides}
                    onChange={(e) =>
                      updateSuperAdminState((prev) => ({
                        ...prev,
                        driveIncentive: {
                          ...prev.driveIncentive,
                          targetRides: Number(e.target.value) || 20,
                        },
                      }))
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-900 block">Bonus Payout Amount</span>
                  <input
                    type="number"
                    value={panel.driveIncentive.bonusAmount}
                    onChange={(e) =>
                      updateSuperAdminState((prev) => ({
                        ...prev,
                        driveIncentive: {
                          ...prev.driveIncentive,
                          bonusAmount: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 tabular-nums"
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onNotify(
                      `Driver Incentive active: Complete ${panel.driveIncentive.targetRides} rides -> ${formatPrice(panel.driveIncentive.bonusAmount)} bonus!`
                    )
                  }
                  className="rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 font-bold px-4 py-2 cursor-pointer shadow-xs"
                >
                  Save Incentive Rule
                </button>
              </div>
            </section>
          )}

          {/* SMART EATS SPECIFIC: Riders & Delivery Rules */}
          {service.id === 'eats' && (
            <div className="space-y-4">
              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
                <h4 className="text-sm font-bold text-slate-950">
                  Smart Eats Delivery Rules &amp; Rider Share
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-900 block">Free Delivery Up To (KM)</span>
                    <input
                      type="number"
                      value={panel.eatsDelivery.freeKm}
                      onChange={(e) =>
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          eatsDelivery: { ...prev.eatsDelivery, freeKm: Number(e.target.value) || 0 },
                        }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-900 block">Charge After Free KM</span>
                    <input
                      type="number"
                      step="0.5"
                      value={panel.eatsDelivery.extraPerKm}
                      onChange={(e) =>
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          eatsDelivery: {
                            ...prev.eatsDelivery,
                            extraPerKm: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-900 block">Target Delivery (mins)</span>
                    <input
                      type="number"
                      value={panel.eatsDelivery.targetMinutes}
                      onChange={(e) =>
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          eatsDelivery: {
                            ...prev.eatsDelivery,
                            targetMinutes: Number(e.target.value) || 35,
                          },
                        }))
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-900 block">Rider Commission (%)</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={
                          riderCommDraft !== null
                            ? riderCommDraft
                            : String(panel.eatsDelivery.riderSharePct)
                        }
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw !== '' && !/^\d*\.?\d*$/.test(raw)) return;
                          setRiderCommDraft(raw);
                          if (raw.trim() === '') return;
                          const val = Number(raw);
                          if (Number.isFinite(val) && val >= 0 && val <= 100) {
                            updateSuperAdminState((prev) => ({
                              ...prev,
                              eatsDelivery: {
                                ...prev.eatsDelivery,
                                riderSharePct: Math.round(val * 100) / 100,
                              },
                            }));
                          }
                        }}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setRiderCommDraft('0');
                          updateSuperAdminState((prev) => ({
                            ...prev,
                            eatsDelivery: { ...prev.eatsDelivery, riderSharePct: 0 },
                          }));
                          onNotify('Rider Commission Set To 0%');
                        }}
                        className="px-2 py-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-[10px] font-extrabold cursor-pointer shrink-0"
                      >
                        0%
                      </button>
                    </div>
                  </label>
                  <label className="flex items-center gap-2 pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={panel.eatsDelivery.lateAlertEnabled}
                      onChange={() =>
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          eatsDelivery: {
                            ...prev.eatsDelivery,
                            lateAlertEnabled: !prev.eatsDelivery.lateAlertEnabled,
                          },
                        }))
                      }
                      className="accent-orange-500"
                    />
                    <span className="text-slate-950 font-bold">Late Alert ON</span>
                  </label>
                </div>
              </section>

              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-extrabold text-slate-950">
                      Eats Riders ({countryEatsRiders.length}) · {effectiveCountryFilter}
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      1 Card = 1 Rider · Photo, Restaurant Name, Call/WhatsApp, Rider ID, Vehicle &amp; Approve / Reject + Reason / Block
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {countryEatsRiders.map((rider) => {
                    const riderStatus: 'Approved' | 'Pending' | 'Rejected' | 'Blocked' =
                      rider.status || (rider.approved ? 'Approved' : 'Pending');
                    const statusBadgeClass =
                      riderStatus === 'Approved'
                        ? 'bg-[#22C55E] text-white'
                        : riderStatus === 'Pending'
                          ? 'bg-amber-400 text-slate-950'
                          : riderStatus === 'Rejected'
                            ? 'bg-[#EF4444] text-white'
                            : 'bg-slate-950 text-white';
                    const telHref = `tel:${rider.contactNumber.replace(/[^\d+]/g, '')}`;
                    const waDigits = rider.contactNumber.replace(/\D/g, '');
                    const waHref = `https://wa.me/${waDigits}`;
                    const riderCode =
                      rider.riderCode || `EATS-70${rider.id.replace(/\D+/g, '') || '12'}`;
                    const restaurantLabel =
                      rider.restaurantName || eatsRestaurants[0]?.name || 'Al Baik Express Kitchen';

                    return (
                      <div
                        key={rider.id}
                        className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5 space-y-3 shadow-xs"
                      >
                        <div className="flex items-start gap-3">
                          {/* LEFT: 90x90 Circular Clickable Photo + Add/Change Photo */}
                          <div className="flex flex-col items-center gap-1.5 shrink-0">
                            {(() => {
                              const resolvedRiderPhoto =
                                rider.photoUrl && !isDummyOrMissingPhotoUrl(rider.photoUrl)
                                  ? rider.photoUrl
                                  : getServiceDefaultFallbackPhoto('delivery', 'profile_photo');
                              return (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setZoomModal({
                                      url: resolvedRiderPhoto,
                                      title: rider.name,
                                      subtitle: `Restaurant: ${restaurantLabel} · ${riderCode}`,
                                    })
                                  }
                                  title="Click to zoom rider photo"
                                  className="relative w-[90px] h-[90px] rounded-full overflow-hidden border-2 border-slate-300 hover:border-blue-500 bg-white cursor-zoom-in shadow-xs"
                                >
                                  <img
                                    src={resolvedRiderPhoto}
                                    alt={rider.name}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      const fallback = getServiceDefaultFallbackPhoto('delivery', 'profile_photo');
                                      if (e.currentTarget.src !== fallback && !e.currentTarget.src.endsWith(fallback)) {
                                        e.currentTarget.src = fallback;
                                      }
                                    }}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              );
                            })()}
                            {canManagePhotos && (
                              <label className="px-2 py-0.5 rounded bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold cursor-pointer">
                                {rider.photoUrl ? 'Change Photo' : 'Add Photo'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!file) return;
                                    try {
                                      const dataUrl = await compressPhotoFile(file);
                                      updateSuperAdminState((prev) => ({
                                        ...prev,
                                        eatsRiders: prev.eatsRiders.map((r) =>
                                          r.id === rider.id ? { ...r, photoUrl: dataUrl } : r,
                                        ),
                                      }));
                                      triggerHaptic(35);
                                      onNotify(`${rider.name}: Rider Photo Updated ✅`);
                                    } catch {
                                      onNotify('Could not upload rider photo.');
                                    }
                                  }}
                                />
                              </label>
                            )}
                          </div>

                          {/* RIGHT: Full Rider Details */}
                          <div className="min-w-0 flex-1 space-y-1 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-sm font-extrabold text-slate-950 truncate">
                                {rider.name}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${statusBadgeClass}`}
                              >
                                {riderStatus}
                              </span>
                            </div>

                            {/* Restaurant Name in TEAL BOLD (Mandatory on every card) */}
                            <div className="text-xs font-extrabold text-teal-700">
                              Restaurant: {restaurantLabel}
                            </div>

                            {/* Mobile Number + GREEN Call + GREEN WhatsApp */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <span className="font-mono font-bold text-slate-800">
                                {rider.contactNumber}
                              </span>
                              <a
                                href={telHref}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#22C55E] hover:bg-[#16A34A] text-white text-[10px] font-extrabold"
                              >
                                Call
                              </a>
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#16A34A] hover:bg-[#15803D] text-white text-[10px] font-extrabold"
                              >
                                WhatsApp
                              </a>
                            </div>

                            {/* Area + Live / Offline Dot */}
                            <div className="text-[11px] text-slate-700 flex items-center gap-1.5">
                              <span
                                className={`inline-block w-2 h-2 rounded-full ${
                                  rider.online ? 'bg-[#22C55E]' : 'bg-slate-400'
                                }`}
                              />
                              <span>
                                {rider.city} ({rider.area}) · {rider.online ? 'Live' : 'Offline'}
                                {rider.activeOrderId ? ` · Active: #${rider.activeOrderId}` : ''}
                              </span>
                            </div>

                            {/* Rider ID & Vehicle */}
                            <div className="text-[11px] text-slate-600 space-y-0.5">
                              <div>
                                Rider ID:{' '}
                                <span className="font-mono font-bold text-slate-900">
                                  {riderCode}
                                </span>
                              </div>
                              <div>
                                Vehicle:{' '}
                                <span className="font-semibold text-slate-800">
                                  {rider.vehicleInfo || 'Bike - Honda CB150 - DXB 44210'}
                                </span>
                              </div>
                            </div>

                            {/* Restaurant Selector so Admin can reassign rider's linked restaurant */}
                            {eatsRestaurants.length > 0 && (
                              <div className="pt-0.5">
                                <select
                                  aria-label={`Assign restaurant for ${rider.name}`}
                                  value={restaurantLabel}
                                  onChange={(e) => {
                                    const nextRest = e.target.value;
                                    updateSuperAdminState((prev) => ({
                                      ...prev,
                                      eatsRiders: prev.eatsRiders.map((r) =>
                                        r.id === rider.id ? { ...r, restaurantName: nextRest } : r,
                                      ),
                                    }));
                                    onNotify(`${rider.name} linked to ${nextRest}`);
                                  }}
                                  className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-[11px] font-semibold text-teal-800"
                                >
                                  {!eatsRestaurants.some((rest) => rest.name === restaurantLabel) && (
                                    <option value={restaurantLabel}>{restaurantLabel}</option>
                                  )}
                                  {eatsRestaurants.map((rest) => (
                                    <option key={rest.id} value={rest.name}>
                                      Restaurant: {rest.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {rider.rejectReason && riderStatus === 'Rejected' && (
                              <div className="rounded bg-red-50 border border-red-200 px-2 py-1 text-[11px] font-bold text-[#EF4444]">
                                Rejected - Reason: {rider.rejectReason}
                              </div>
                            )}
                            {rider.notificationMessage && riderStatus !== 'Rejected' && (
                              <div className="text-[10px] font-bold text-emerald-700">
                                Last Notice: {rider.notificationMessage}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* BOTTOM 3 ACTION BUTTONS: APPROVE (GREEN), REJECT + REASON (ORANGE), BLOCK (RED) */}
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200">
                          <button
                            type="button"
                            onClick={() => {
                              updateSuperAdminState((prev) => ({
                                ...prev,
                                eatsRiders: prev.eatsRiders.map((r) =>
                                  r.id === rider.id
                                    ? {
                                        ...r,
                                        approved: true,
                                        status: 'Approved',
                                        rejectReason: undefined,
                                        notificationMessage: 'You Are Approved',
                                      }
                                    : r,
                                ),
                              }));
                              triggerHaptic(30);
                              onNotify(`${rider.name}: Approved · Notification Sent ("You Are Approved")`);
                            }}
                            className="py-1.5 px-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-[11px] font-extrabold cursor-pointer transition-all"
                          >
                            APPROVE
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTarget({ kind: 'rider', id: rider.id, name: rider.name });
                              setRejectReasonInput(rider.rejectReason || '');
                              setRejectError(null);
                            }}
                            className="py-1.5 px-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] active:scale-95 text-white text-[11px] font-extrabold cursor-pointer transition-all"
                          >
                            REJECT + REASON
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setBlockConfirmTarget({
                                kind: 'rider',
                                id: rider.id,
                                name: rider.name,
                                currentlyBlocked: riderStatus === 'Blocked',
                              })
                            }
                            className="py-1.5 px-2 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] active:scale-95 text-white text-[11px] font-extrabold cursor-pointer transition-all"
                          >
                            {riderStatus === 'Blocked' ? 'UNBLOCK' : 'BLOCK'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* MARKETPLACE SPECIFIC: Categories, Category Commissions & Return/Refund */}
          {service.id === 'marketplace' && (
            <div className="space-y-4">
              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
                <h4 className="text-sm font-bold text-slate-950">
                  Marketplace Categories &amp; Category Commission %
                </h4>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newMktCategory}
                    onChange={(e) => setNewMktCategory(e.target.value)}
                    placeholder="New Category (e.g. Watches)"
                    className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newMktCatComm}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '' || /^\d*\.?\d*$/.test(raw)) setNewMktCatComm(raw);
                    }}
                    placeholder="Comm %"
                    className="w-24 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setNewMktCatComm('0')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer"
                  >
                    0%
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newMktCategory.trim()) return;
                      const commRes = parseCommStrict(newMktCatComm);
                      if (!commRes.ok) {
                        onNotify(commRes.error);
                        return;
                      }
                      const cat = newMktCategory.trim();
                      updateSuperAdminState((prev) => ({
                        ...prev,
                        marketplaceCategories: [...prev.marketplaceCategories, cat],
                        marketplaceCategoryCommissions: {
                          ...prev.marketplaceCategoryCommissions,
                          [cat]: commRes.value,
                        },
                      }));
                      setNewMktCategory('');
                      onNotify(`Added Marketplace category: ${cat} (${commRes.value}% comm)`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    + Add Category
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {panel.marketplaceCategories.map((cat) => {
                    const catCommVal = panel.marketplaceCategoryCommissions[cat] ?? 10;
                    const catDraft = mktCatCommDrafts[cat];
                    return (
                      <div
                        key={cat}
                        className="rounded-lg bg-blue-50 border border-blue-200 p-2.5 space-y-1"
                      >
                        <div className="text-xs font-bold text-slate-950">{cat}</div>
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                          <span>Comm %</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            pattern="[0-9]*\.?[0-9]*"
                            value={catDraft !== undefined ? catDraft : String(catCommVal)}
                            onFocus={(e) => e.currentTarget.select()}
                            onClick={(e) => e.currentTarget.select()}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw !== '' && !/^\d*\.?\d*$/.test(raw)) return;
                              setMktCatCommDrafts((prev) => ({ ...prev, [cat]: raw }));
                              if (raw.trim() === '') return;
                              const val = Number(raw);
                              if (Number.isFinite(val) && val >= 0 && val <= 100) {
                                updateSuperAdminState((prev) => ({
                                  ...prev,
                                  marketplaceCategoryCommissions: {
                                    ...prev.marketplaceCategoryCommissions,
                                    [cat]: Math.round(val * 100) / 100,
                                  },
                                }));
                              }
                            }}
                            className="w-14 bg-white border-2 border-orange-300 rounded px-1.5 py-0.5 text-orange-700 font-bold tabular-nums focus:border-[#22C55E] focus:ring-2 focus:ring-[#22C55E]/30 focus:bg-emerald-50/40 focus:outline-none"
                          />
                        </div>
                        {catCommVal === 0 && (
                          <div className="text-[10px] font-bold text-[#16A34A]">0% - No Comm</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
                <h4 className="text-sm font-bold text-slate-950">
                  Returns, Refunds &amp; Courier Tracking ({countryMarketplaceReturns.length}) · {effectiveCountryFilter}
                </h4>
                {countryMarketplaceReturns.map((ret) => {
                  const retMeta = resolveCountryMeta({
                    countryCode: ret.countryCode,
                    phone: ret.courierContact,
                  });
                  return (
                  <div
                    key={ret.id}
                    className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="text-xs space-y-0.5">
                      <div className="font-bold text-slate-950 flex flex-wrap items-center gap-1.5">
                        <CountryFlagBadge
                          code={retMeta.code}
                          flag={retMeta.flag}
                          name={retMeta.name}
                          size={13}
                        />
                        <span>
                          #{ret.orderId} · {ret.productName} ({ret.status})
                        </span>
                      </div>
                      <div className="text-slate-600">
                        Customer: {ret.customerName} · Reason: {ret.reason} · Refund:{' '}
                        <strong className="text-slate-950">
                          {formatAmountForCountry(ret.refundAmount, retMeta.currency)}
                        </strong>
                      </div>
                      <div className="text-blue-700 font-semibold">
                        Courier: {ret.courierName} (
                        {formatPhoneWithCountryCode(ret.courierContact, retMeta.code)}) · Tracking:{' '}
                        {ret.trackingId}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          updateSuperAdminState((prev) => ({
                            ...prev,
                            marketplaceReturns: prev.marketplaceReturns.map((r) =>
                              r.id === ret.id ? { ...r, status: 'Approved' } : r
                            ),
                          }));
                          onNotify(`Return #${ret.id} approved for refund.`);
                        }}
                        className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Approve Refund
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateSuperAdminState((prev) => ({
                            ...prev,
                            marketplaceReturns: prev.marketplaceReturns.map((r) =>
                              r.id === ret.id ? { ...r, status: 'Rejected' } : r
                            ),
                          }));
                          onNotify(`Return #${ret.id} rejected.`);
                        }}
                        className="px-3 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                  );
                })}
              </section>
            </div>
          )}

          {/* HOME SERVICES SPECIFIC: Before/After Proof, Material Bill & Emergency Fee */}
          {service.id === 'homeservices' && (
            <section className="rounded-xl bg-teal-50 border-2 border-teal-400 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-teal-200 pb-2.5">
                <h4 className="text-sm font-bold text-slate-950">
                  Home Service Jobs, Before/After Proof &amp; Emergency Fee
                </h4>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <span>Emergency Surcharge:</span>
                  <input
                    type="number"
                    value={panel.homeEmergencyCharge}
                    onChange={(e) =>
                      updateSuperAdminState((prev) => ({
                        ...prev,
                        homeEmergencyCharge: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-20 bg-white border border-slate-300 rounded px-2 py-1 text-orange-700 font-bold tabular-nums"
                  />
                </label>
              </div>

              {countryHomeJobs.map((job) => {
                const jobMeta = resolveCountryMeta({ countryCode: job.countryCode });
                return (
                <div
                  key={job.id}
                  className="rounded-xl bg-white border border-teal-200 shadow-xs p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="font-bold text-slate-950 inline-flex items-center gap-1.5">
                        <CountryFlagBadge
                          code={jobMeta.code}
                          flag={jobMeta.flag}
                          name={jobMeta.name}
                          size={13}
                        />
                        <span>#{job.id} · {job.serviceName}</span>
                      </span>
                      {job.emergency && (
                        <span className="ml-2 text-red-600 font-extrabold">· EMERGENCY BOOKING</span>
                      )}
                      <div className="text-slate-600">
                        Customer: {job.customerName} · Tech: {job.technicianName} · Total:{' '}
                        {formatAmountForCountry(job.totalAmount, jobMeta.currency)} (Material:{' '}
                        {formatAmountForCountry(job.materialCharge, jobMeta.currency)})
                      </div>
                    </div>
                    <select
                      value={job.status}
                      onChange={(e) =>
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          homeJobs: prev.homeJobs.map((j) =>
                            j.id === job.id
                              ? {
                                  ...j,
                                  status: e.target.value as typeof job.status,
                                }
                              : j
                          ),
                        }))
                      }
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-900"
                    >
                      <option value="New Job">New Job</option>
                      <option value="Scheduled">Scheduled</option>
                      <option value="Assigned">Assigned</option>
                      <option value="On The Way">On The Way</option>
                      <option value="Working">Working</option>
                      <option value="Completed">Completed</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-800 block">Material Bill Charge</span>
                      <input
                        type="number"
                        value={job.materialCharge}
                        onChange={(e) => {
                          const mat = Number(e.target.value) || 0;
                          updateSuperAdminState((prev) => ({
                            ...prev,
                            homeJobs: prev.homeJobs.map((j) =>
                              j.id === job.id ? { ...j, materialCharge: mat } : j
                            ),
                          }));
                        }}
                        className="w-full bg-white border border-slate-300 rounded px-2.5 py-1 text-slate-900"
                      />
                    </label>
                    <div>
                      <AdminPhotoUploadBox
                        label="Before Work Photo"
                        variant="compact"
                        value={job.beforePhotoUrl}
                        disabled={!canManagePhotos}
                        onChange={(nextUrl) =>
                          updateSuperAdminState((prev) => ({
                            ...prev,
                            homeJobs: prev.homeJobs.map((j) =>
                              j.id === job.id ? { ...j, beforePhotoUrl: nextUrl } : j
                            ),
                          }))
                        }
                        onUploaded={() => onNotify('Photo Uploaded ✅')}
                        onZoom={(url) =>
                          setZoomModal({
                            url,
                            title: `#${job.id} · ${job.serviceName} — Before Work`,
                          })
                        }
                      />
                    </div>
                    <div>
                      <AdminPhotoUploadBox
                        label="After Work Proof Photo"
                        variant="compact"
                        value={job.afterPhotoUrl}
                        disabled={!canManagePhotos}
                        onChange={(nextUrl) =>
                          updateSuperAdminState((prev) => ({
                            ...prev,
                            homeJobs: prev.homeJobs.map((j) =>
                              j.id === job.id ? { ...j, afterPhotoUrl: nextUrl } : j
                            ),
                          }))
                        }
                        onUploaded={() => onNotify('Photo Uploaded ✅')}
                        onZoom={(url) =>
                          setZoomModal({
                            url,
                            title: `#${job.id} · ${job.serviceName} — After Work Proof`,
                          })
                        }
                      />
                    </div>
                  </div>
                </div>
                );
              })}
            </section>
          )}

          {/* MART SPECIFIC: Area Delivery Charge */}
          {service.id === 'mart' && (
            <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-950">
                  MART Area Delivery Charges ({targetSingleCountry}) &amp; Daily Deals
                </h4>
                <button
                  type="button"
                  onClick={() => onJumpToTab('promos')}
                  className="text-xs font-bold text-orange-700 hover:underline cursor-pointer"
                >
                  Create Combo / Daily Deal →
                </button>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <input
                  type="text"
                  value={newMartAreaName}
                  onChange={(e) => setNewMartAreaName(e.target.value)}
                  placeholder={`New Area in ${targetSingleCountry}...`}
                  className="flex-1 min-w-[160px] bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900"
                />
                <input
                  type="number"
                  value={newMartAreaFee}
                  onChange={(e) => setNewMartAreaFee(e.target.value)}
                  placeholder="Fee"
                  className="w-24 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newMartAreaName.trim()) return;
                    saveMartAreaFeeForCountry(
                      targetSingleCountry,
                      newMartAreaName.trim(),
                      Number(newMartAreaFee) || 0
                    );
                    onNotify(`Saved ${newMartAreaName.trim()} delivery charge for ${targetSingleCountry} Only!`);
                    setNewMartAreaName('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold cursor-pointer"
                >
                  + Add Area Charge
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                {Object.entries(getMartAreaFeesForCountry(panel, targetSingleCountry)).map(([areaName, fee]) => (
                  <label
                    key={areaName}
                    className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-2.5 space-y-1 block"
                  >
                    <span className="font-bold text-slate-800 block truncate">{areaName}</span>
                    <input
                      type="number"
                      value={fee}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        saveMartAreaFeeForCountry(targetSingleCountry, areaName, val);
                      }}
                      className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-slate-900 font-semibold tabular-nums"
                    />
                  </label>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: ORDERS / BOOKINGS / RIDES MANAGEMENT */}
      {subTab === 'orders-bookings' && (
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          {service.id === 'drive' ? (
            <>
              <h4 className="text-sm font-bold text-slate-950">
                Smart Drive Rides, Cancel Reasons &amp; Penalties ({countryDriveRides.length}) · {effectiveCountryFilter}
              </h4>
              <div className="space-y-2.5">
                {countryDriveRides.map((ride) => {
                  const drvRule = getServiceRule('drive');
                  const rideSplit = calculateCommissionSplit(ride.fare, drvRule.platformCommissionPct);
                  const origFare = ride.originalFare ?? ride.fare;
                  const driverShareTotal = ride.workerShareOverride ?? rideSplit.partnerEarningAmount;
                  const origDriverShare =
                    ride.workerShareOverride ??
                    calculateCommissionSplit(origFare, drvRule.platformCommissionPct).partnerEarningAmount;
                  const paidAmt = Math.max(0, ride.paidAmount ?? 0);
                  const remAmt =
                    ride.remainingAmount !== undefined
                      ? Math.max(0, ride.remainingAmount)
                      : Math.max(0, Math.round((driverShareTotal - paidAmt) * 100) / 100);
                  const isFullyPaid = paidAmt > 0 && remAmt <= 0;
                  const isPartiallyPaid = paidAmt > 0 && remAmt > 0;
                  const rideMeta = resolveCountryMeta({ countryCode: ride.countryCode });

                  return (
                    <div
                      key={ride.id}
                      className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="text-xs min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <CountryFlagBadge
                              code={rideMeta.code}
                              flag={rideMeta.flag}
                              name={rideMeta.name}
                              size={13}
                            />
                            <span className="font-bold text-slate-950">
                              #{ride.id} · {ride.category} ({ride.paymentMethod}) · {rideMeta.code} ({rideMeta.currency})
                            </span>
                            {isFullyPaid ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-900 text-[10px] font-black uppercase">
                                Fully Paid ✓
                              </span>
                            ) : isPartiallyPaid ? (
                              <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-black uppercase">
                                Partially Paid
                              </span>
                            ) : null}
                          </div>
                          <div className="text-slate-600 mt-0.5">
                            {ride.pickup} → {ride.drop} ({ride.distanceKm} km) · User: {ride.userName}{' '}
                            · Driver: {ride.driverName}
                          </div>
                          <div className="text-[11px] font-bold mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="inline-flex items-center gap-1 text-black">
                              <span>Total Fare:</span>
                              <InlineEditableAmount
                                value={ride.fare}
                                countryCode={rideMeta.code}
                                currencyCode={rideMeta.currency}
                                valueClassName="font-black text-black"
                                onSave={(nextFare) => {
                                  const nextSplit = calculateCommissionSplit(
                                    nextFare,
                                    drvRule.platformCommissionPct
                                  );
                                  const nextDriverShare =
                                    ride.workerShareOverride ?? nextSplit.partnerEarningAmount;
                                  const nextRem = Math.max(
                                    0,
                                    Math.round((nextDriverShare - paidAmt) * 100) / 100
                                  );
                                  updateSuperAdminState((prev) => ({
                                    ...prev,
                                    driveRides: prev.driveRides.map((r) =>
                                      r.id === ride.id
                                        ? {
                                            ...r,
                                            originalFare: r.originalFare ?? r.fare,
                                            fare: nextFare,
                                            remainingAmount: nextRem,
                                          }
                                        : r
                                    ),
                                  }));
                                  onNotify(`Updated Ride #${ride.id} Total Fare to ${formatAmountForCountry(nextFare, rideMeta.currency)}.`);
                                }}
                              />
                            </span>
                            <span className="text-orange-700">
                              EATS ({rideSplit.commissionPct}%): {formatAmountForCountry(rideSplit.eatsCommissionAmount, rideMeta.currency)}
                            </span>
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <span>Driver ({rideSplit.partnerPct}%):</span>
                              <InlineEditableAmount
                                value={driverShareTotal}
                                countryCode={rideMeta.code}
                                currencyCode={rideMeta.currency}
                                valueClassName="font-black text-emerald-700"
                                onSave={(nextShare) => {
                                  const nextRem = Math.max(
                                    0,
                                    Math.round((nextShare - paidAmt) * 100) / 100
                                  );
                                  updateSuperAdminState((prev) => ({
                                    ...prev,
                                    driveRides: prev.driveRides.map((r) =>
                                      r.id === ride.id
                                        ? {
                                            ...r,
                                            originalFare: r.originalFare ?? r.fare,
                                            workerShareOverride: nextShare,
                                            remainingAmount: nextRem,
                                          }
                                        : r
                                    ),
                                  }));
                                  onNotify(
                                    `Updated Ride #${ride.id} Driver Share to ${formatAmountForCountry(nextShare, rideMeta.currency)}.`
                                  );
                                }}
                              />
                            </span>
                            <span className={remAmt > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                              Remaining: <strong>{formatAmountForCountry(remAmt, rideMeta.currency)}</strong>
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPartialPayRef({ kind: 'drive', id: ride.id })}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer shadow-xs"
                          >
                            {remAmt > 0 ? 'Edit & Partial Pay' : 'Pay / History'}
                          </button>
                          <span className="text-sm font-extrabold text-orange-700 tabular-nums">
                            {formatAmountForCountry(ride.fare, rideMeta.currency)}
                          </span>
                        </div>
                      </div>

                      <PayoutProgressAndHistoryBlock
                        originalAmount={origDriverShare}
                        currentTotal={driverShareTotal}
                        paidAmount={paidAmt}
                        remainingAmount={remAmt}
                        isFullyPaid={isFullyPaid}
                        isPartiallyPaid={isPartiallyPaid}
                        history={ride.paymentHistory ?? []}
                        countryCode={rideMeta.code}
                        currencyCode={rideMeta.currency}
                        compact
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
                        <select
                          disabled={!canEditOrders}
                          value={ride.status}
                          onChange={(e) =>
                            updateSuperAdminState((prev) => ({
                              ...prev,
                              driveRides: prev.driveRides.map((r) =>
                                r.id === ride.id
                                  ? { ...r, status: e.target.value as typeof ride.status }
                                  : r
                              ),
                            }))
                          }
                          className="bg-white border border-slate-300 rounded px-2.5 py-1 text-slate-900 font-semibold"
                        >
                          <option value="Live">Live</option>
                          <option value="Completed">Completed</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>

                        {ride.status === 'Cancelled' && (
                          <div className="flex items-center gap-2 text-[11px] font-semibold text-red-700">
                            <span>
                              By {ride.cancelBy ?? 'User'}: {ride.cancelReason ?? 'Cancelled'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                updateSuperAdminState((prev) => ({
                                  ...prev,
                                  driveRides: prev.driveRides.map((r) =>
                                    r.id === ride.id
                                      ? { ...r, penaltyAmount: (r.penaltyAmount ?? 0) + 15 }
                                      : r
                                  ),
                                }));
                                onNotify(`Applied cancellation penalty on ride #${ride.id}.`);
                              }}
                              className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
                            >
                              Apply Penalty ({formatAmountForCountry(ride.penaltyAmount ?? 0, rideMeta.currency)})
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <h4 className="text-sm font-bold text-slate-950">
                {service.id === 'mart' ? 'MART' : service.title} Orders &amp; Bookings ({unifiedServiceOrders.length})
              </h4>
              {unifiedServiceOrders.length === 0 ? (
                <p className="text-xs text-slate-600 py-6 text-center">
                  No live customer orders placed in {service.id === 'mart' ? 'MART' : service.title} yet. Place a booking on the service screen or manage global orders in Reports.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {unifiedServiceOrders.map(({ id: orderId, storedOrder: ord, finOrder: finOrd }) => {
                    const fallbackStatus =
                      finOrd?.bookingStatus === 'cancelled'
                        ? 'Cancelled'
                        : finOrd?.bookingStatus === 'completed'
                          ? 'Completed'
                          : finOrd?.bookingStatus === 'in_progress'
                            ? 'In Progress'
                            : finOrd?.bookingStatus === 'accepted'
                              ? 'Confirmed'
                              : 'Pending';
                    const currentStage =
                      bookingStages[orderId] ?? ord?.status ?? fallbackStatus;
                    const stageOptions =
                      service.id === 'spa'
                        ? ['Pending', 'Confirmed', 'Completed', 'Cancelled']
                        : service.id === 'eats'
                          ? ['Pending', 'Confirmed', 'On The Way', 'Completed', 'Cancelled']
                          : service.id === 'marketplace'
                            ? ['Pending', 'Confirmed', 'In Progress', 'Completed', 'Cancelled']
                            : service.id === 'mart'
                              ? ['Pending', 'Confirmed', 'Packing', 'On The Way', 'Completed', 'Cancelled']
                              : ['Pending', 'Confirmed', 'In Progress', 'Completed', 'Cancelled'];

                    const svcRule = getServiceRule(service.id);
                    const totalAmt = ord?.total ?? finOrd?.amount ?? 0;
                    const itemsSummary = ord?.itemsSummary || finOrd?.summary || 'Service Booking';
                    const addressText =
                      ord?.address || finOrd?.customerAddress || finOrd?.countryCode || 'Address on file';
                    const ordSplit = calculateCommissionSplit(totalAmt, svcRule.platformCommissionPct);
                    const finProg = finOrd ? getOrderPayoutProgress(finOrd) : null;
                    const origTotal = ord?.originalTotal ?? finOrd?.originalAmount ?? totalAmt;
                    const workerShareTotal =
                      ord?.workerShare ?? finProg?.workerShareTotal ?? ordSplit.partnerEarningAmount;
                    const origWorkerShare =
                      ord?.workerShare ??
                      finProg?.originalWorkerShare ??
                      calculateCommissionSplit(origTotal, svcRule.platformCommissionPct)
                        .partnerEarningAmount;
                    const paidAmt = Math.max(0, ord?.paidAmount ?? finProg?.paidAmount ?? 0);
                    const remAmt =
                      ord?.remainingAmount !== undefined
                        ? Math.max(0, ord.remainingAmount)
                        : finProg
                          ? finProg.remainingAmount
                          : Math.max(0, Math.round((workerShareTotal - paidAmt) * 100) / 100);
                    const isFullyPaid = paidAmt > 0 && remAmt <= 0;
                    const isPartiallyPaid = paidAmt > 0 && remAmt > 0;
                    const isCancelledStage = currentStage === 'Cancelled';
                    const isPendingStage = currentStage === 'Pending';

                    const partnerDisplayName =
                      finOrd?.partnerName || svcRule.partnerRoleLabel;
                    const customerPaidVia = finOrd?.paymentMethod || 'Online / Card';
                    const isCashPaid = isCashPaymentMethod(customerPaidVia);
                    const matchedPartner = resolvePartnerAccountForOrder(
                      finOrd?.partnerId,
                      finOrd?.partnerName
                    );
                    const partnerPayoutInfo = describePartnerPayout(
                      matchedPartner,
                      svcRule.payoutScheduleLabel
                    );
                    const itemThumbUrl =
                      finOrd?.itemPhotos?.[0]?.photoUrl || finOrd?.orderPhoto || '';
                    const mergedHistory = ord?.paymentHistory ?? finProg?.history ?? [];
                    const ordMeta = resolveCountryMeta({
                      countryCode: finOrd?.countryCode || matchedPartner?.countryCode,
                      city:
                        ord?.address ||
                        finOrd?.customerAddress ||
                        matchedPartner?.partnerCity ||
                        matchedPartner?.registrationProfile?.city,
                      phone: finOrd?.customerPhone || matchedPartner?.mobile,
                    });

                    return (
                      <div
                        key={orderId}
                        className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-2"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="text-xs min-w-0 flex-1">
                            <div className="flex items-start gap-2.5">
                              {itemThumbUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setZoomModal({
                                      url: itemThumbUrl,
                                      title: itemsSummary,
                                      subtitle: `Booking #${orderId} · ${partnerDisplayName}`,
                                    })
                                  }
                                  className="w-12 h-12 rounded-lg overflow-hidden border border-slate-300 bg-white shrink-0 cursor-zoom-in"
                                  title="Zoom Service Photo"
                                >
                                  <ResilientImage
                                    src={itemThumbUrl}
                                    alt={itemsSummary}
                                    className="w-full h-full object-cover"
                                    fallbackIcon={service.iconName}
                                  />
                                </button>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 font-bold text-slate-950">
                                  <CountryFlagBadge
                                    code={ordMeta.code}
                                    flag={ordMeta.flag}
                                    name={ordMeta.name}
                                    size={13}
                                  />
                                  <span>#{orderId}</span>
                                  <span className="text-[10px] font-extrabold text-slate-600">
                                    {ordMeta.code} ({ordMeta.currency})
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${
                                      isCancelledStage
                                        ? 'bg-rose-100 border-rose-300 text-rose-800'
                                        : isPendingStage
                                          ? 'bg-amber-100 border-amber-300 text-amber-800'
                                          : 'bg-emerald-100 border-emerald-300 text-emerald-800'
                                    }`}
                                  >
                                    {isCancelledStage
                                      ? 'Cancelled'
                                      : isPendingStage
                                        ? 'Pending Acceptance'
                                        : currentStage === 'Confirmed'
                                          ? 'Accepted'
                                          : currentStage}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <span>Total:</span>
                                    <InlineEditableAmount
                                      value={totalAmt}
                                      countryCode={ordMeta.code}
                                      currencyCode={ordMeta.currency}
                                      valueClassName="font-black text-slate-950"
                                      onSave={(nextTotal) => {
                                        const nextSplit = calculateCommissionSplit(
                                          nextTotal,
                                          svcRule.platformCommissionPct
                                        );
                                        const nextWorkerShare =
                                          ord?.workerShare ?? nextSplit.partnerEarningAmount;
                                        const nextRem = Math.max(
                                          0,
                                          Math.round((nextWorkerShare - paidAmt) * 100) / 100
                                        );
                                        if (ord) {
                                          updateAdminServiceOrderAmounts(orderId, {
                                            originalTotal: ord.originalTotal ?? ord.total,
                                            total: nextTotal,
                                            remainingAmount: nextRem,
                                          });
                                        }
                                        if (finOrd) {
                                          adminEditFinanceOrderAmount({
                                            orderId,
                                            newTotalAmount: nextTotal,
                                          });
                                        }
                                        onNotify(
                                          `Updated Order #${orderId} Total to ${formatAmountForCountry(nextTotal, ordMeta.currency)}.`
                                        );
                                      }}
                                    />
                                  </span>
                                  {isFullyPaid ? (
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-900 text-[10px] font-black uppercase">
                                      Fully Paid ✓
                                    </span>
                                  ) : isPartiallyPaid ? (
                                    <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-black uppercase">
                                      Partially Paid
                                    </span>
                                  ) : null}
                                </div>
                                <div className="text-slate-900 font-bold mt-0.5 break-words">
                                  Booked Service: {itemsSummary}
                                </div>
                                <div className="text-slate-500 truncate">
                                  {finOrd?.customerName ? `${finOrd.customerName} · ` : ''}
                                  {finOrd?.customerPhone
                                    ? `${formatPhoneWithCountryCode(finOrd.customerPhone, ordMeta.code)} · `
                                    : ''}
                                  {addressText}
                                </div>
                              </div>
                            </div>

                            {/* Partner Payment & Settlement Visibility */}
                            <div className="mt-2 rounded-lg bg-white border border-slate-200 p-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                              <div>
                                <div className="text-[10px] font-bold text-slate-500 uppercase">
                                  Customer Paid Via
                                </div>
                                <div
                                  className={`font-extrabold ${
                                    isCashPaid ? 'text-rose-700' : 'text-blue-700'
                                  }`}
                                >
                                  {customerPaidVia}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] font-bold text-slate-500 uppercase">
                                  Partner Receives Via ({partnerDisplayName})
                                </div>
                                <div className="font-extrabold text-teal-800">
                                  {partnerPayoutInfo.methodLabel}
                                </div>
                                <div className="text-[10px] text-slate-600 truncate">
                                  {partnerPayoutInfo.detailText}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] font-bold text-slate-500 uppercase">
                                  Payout Status &amp; Rule
                                </div>
                                <div className="font-extrabold text-emerald-800">
                                  {isFullyPaid
                                    ? 'Paid to Partner ✓'
                                    : finOrd?.payoutStatus || svcRule.payoutScheduleLabel}
                                </div>
                                <div className="text-[10px] text-slate-600 truncate">
                                  {svcRule.payoutScheduleLabel}
                                </div>
                              </div>
                            </div>

                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold">
                              <span className="text-orange-700">
                                EATS Commission ({ordSplit.commissionPct}%):{' '}
                                {formatAmountForCountry(ordSplit.eatsCommissionAmount, ordMeta.currency)}
                              </span>
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <span>
                                  {svcRule.partnerRoleLabel} Earning ({ordSplit.partnerPct}%):
                                </span>
                                <InlineEditableAmount
                                  value={workerShareTotal}
                                  countryCode={ordMeta.code}
                                  currencyCode={ordMeta.currency}
                                  valueClassName="font-black text-emerald-700"
                                  onSave={(nextShare) => {
                                    const nextRem = Math.max(
                                      0,
                                      Math.round((nextShare - paidAmt) * 100) / 100
                                    );
                                    if (ord) {
                                      updateAdminServiceOrderAmounts(orderId, {
                                        originalTotal: ord.originalTotal ?? ord.total,
                                        workerShare: nextShare,
                                        remainingAmount: nextRem,
                                      });
                                    }
                                    if (finOrd) {
                                      adminEditFinanceOrderAmount({
                                        orderId,
                                        newWorkerShare: nextShare,
                                      });
                                    }
                                    onNotify(
                                      `Updated Order #${orderId} ${svcRule.partnerRoleLabel} Share to ${formatAmountForCountry(nextShare, ordMeta.currency)}.`
                                    );
                                  }}
                                />
                              </span>
                              <span className={remAmt > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                                Remaining: <strong>{formatAmountForCountry(remAmt, ordMeta.currency)}</strong>
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPartialPayRef({ kind: 'service_order', id: orderId })}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer shadow-xs"
                            >
                              {remAmt > 0 ? 'Edit & Partial Pay' : 'Pay / History'}
                            </button>
                            <select
                              disabled={!canEditOrders}
                              value={currentStage}
                              onChange={(e) => {
                                const nextVal = e.target.value;
                                setBookingStages((prev) => ({ ...prev, [orderId]: nextVal }));
                                if (nextVal === 'Cancelled') {
                                  if (ord) {
                                    updateAdminServiceOrderStatus(orderId, 'Cancelled', {
                                      cancelledBy: 'admin',
                                      cancelReason: 'Cancelled by Admin',
                                    });
                                  }
                                  cancelFinanceOrder({
                                    orderId,
                                    cancelledBy: 'admin',
                                    reason: 'Cancelled by Admin',
                                  });
                                } else if (nextVal === 'Completed') {
                                  if (ord) updateAdminServiceOrderStatus(orderId, 'Completed');
                                  advanceFinanceOrderFlow(orderId, { forceComplete: true });
                                } else if (nextVal === 'Confirmed') {
                                  if (ord) updateAdminServiceOrderStatus(orderId, 'Confirmed');
                                  acceptFinanceOrder(orderId);
                                } else if (nextVal === 'Pending') {
                                  if (ord) updateAdminServiceOrderStatus(orderId, 'Pending');
                                } else {
                                  if (ord) updateAdminServiceOrderStatus(orderId, 'In Progress');
                                  advanceFinanceOrderFlow(orderId);
                                }
                                onNotify(`Order #${orderId} moved to ${nextVal}.`);
                              }}
                              className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900"
                            >
                              {stageOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt === 'Confirmed' ? 'Accepted (Confirmed)' : opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <PayoutProgressAndHistoryBlock
                          originalAmount={origWorkerShare}
                          currentTotal={workerShareTotal}
                          paidAmount={paidAmt}
                          remainingAmount={remAmt}
                          isFullyPaid={isFullyPaid}
                          isPartiallyPaid={isPartiallyPaid}
                          history={mergedHistory}
                          compact
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* TAB 4: CARD & PHOTO SETTINGS */}
      {subTab === 'overview-card' && (
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
          <h4 className="text-sm font-bold text-slate-950">
            Edit {service.id === 'mart' ? 'MART' : service.title} Card Title, Photo &amp; Commission
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Card Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">Card Subtitle</span>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">ETA</span>
              <input
                type="text"
                value={eta}
                onChange={(e) => setEta(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </label>
            <div className="space-y-1">
              <span className="font-bold text-slate-900 block">Default Commission (%) — 0% Allowed</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*\.?[0-9]*"
                  value={commissionPct}
                  onFocus={(e) => e.currentTarget.select()}
                  onClick={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '' || /^\d*\.?\d*$/.test(raw)) setCommissionPct(raw);
                  }}
                  className="w-full bg-orange-50 border-2 border-orange-300 rounded-lg px-3 py-2 text-orange-800 font-bold focus:border-[#22C55E] focus:ring-2 focus:ring-[#22C55E]/30 focus:bg-emerald-50/40 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCommissionPct('0');
                    onNotify('Commission Set To 0%');
                  }}
                  className="px-2.5 py-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  0%
                </button>
                <button
                  type="button"
                  onClick={() => setCommissionPct('')}
                  className="px-2.5 py-2 rounded-lg bg-slate-500 hover:bg-slate-600 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCommissionPct('25');
                    onNotify('Commission Set To 25%');
                  }}
                  className="px-2.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  25%
                </button>
              </div>
            </div>
            <div className="sm:col-span-2 space-y-1">
              <AdminPhotoUploadBox
                label="Card Photo"
                value={imageUrl}
                disabled={!canManagePhotos}
                onChange={(nextUrl) => setImageUrl(nextUrl)}
                onUploaded={() => onNotify('Photo Uploaded ✅')}
                onZoom={(url) =>
                  setZoomModal({
                    url,
                    title: `${service.title} Card Photo`,
                  })
                }
              />
            </div>
            <label className="sm:col-span-2 space-y-1">
              <span className="font-bold text-slate-900 block">Description</span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveCard}
              className="px-5 py-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-xs font-extrabold cursor-pointer shadow-xs transition-all"
            >
              Save Card Changes
            </button>
          </div>
          <AdminServiceBannersPanel
            focusServiceId={service.id}
            canEdit={canManagePhotos}
            onNotify={onNotify}
          />
        </section>
      )}

      {/* Edit Photo Modal (for any catalog item via Purple "Edit Photo" button) */}
      {editingPhotoItem && (
        <div
          className="fixed inset-0 z-[180] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingPhotoItem(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-4 sm:p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-slate-950 truncate">
                  Edit Photo — {editingPhotoItem.name}
                </h4>
                <p className="text-[11px] font-semibold text-slate-600">
                  Gallery Se Lo ya Camera Se Lo · Click photo to zoom
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPhotoItem(null)}
                className="w-8 h-8 rounded-full bg-[#EF4444] hover:bg-[#DC2626] active:scale-95 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {service.id === 'marketplace' ? (
              <AdminMultiPhotoUploadBox
                photos={editingPhotoItem.galleryPhotos}
                maxPhotos={4}
                onChange={(nextPhotos) =>
                  setEditingPhotoItem((prev) =>
                    prev
                      ? {
                          ...prev,
                          galleryPhotos: nextPhotos,
                          photoUrl: nextPhotos[0] ?? '',
                        }
                      : prev
                  )
                }
                onUploaded={() => onNotify('Photo Uploaded ✅')}
                onZoom={(url) =>
                  setZoomModal({
                    url,
                    title: editingPhotoItem.name,
                  })
                }
              />
            ) : (
              <div className="flex justify-center">
                <AdminPhotoUploadBox
                  value={editingPhotoItem.photoUrl}
                  onChange={(nextUrl) =>
                    setEditingPhotoItem((prev) =>
                      prev
                        ? {
                            ...prev,
                            photoUrl: nextUrl,
                            galleryPhotos: nextUrl ? [nextUrl] : [],
                          }
                        : prev
                    )
                  }
                  onUploaded={() => onNotify('Photo Uploaded ✅')}
                  onZoom={(url) =>
                    setZoomModal({
                      url,
                      title: editingPhotoItem.name,
                    })
                  }
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingPhotoItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen =
                    service.id === 'marketplace'
                      ? (editingPhotoItem.galleryPhotos[0] ?? editingPhotoItem.photoUrl).trim()
                      : editingPhotoItem.photoUrl.trim();
                  if (!chosen) {
                    triggerHaptic([40, 30, 40]);
                    onNotify('Please Upload Photo First');
                    return;
                  }
                  updateItemOverride(editingPhotoItem.id, {
                    photoUrl: chosen,
                    galleryPhotos:
                      service.id === 'marketplace' && editingPhotoItem.galleryPhotos.length > 0
                        ? editingPhotoItem.galleryPhotos
                        : [chosen],
                  });
                  triggerHaptic(35);
                  setEditingPhotoItem(null);
                  onNotify('Photo Uploaded ✅');
                }}
                className="px-5 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-xs font-extrabold shadow-xs cursor-pointer transition-all"
              >
                Save Photo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject + Reason Modal (ORANGE) for Eats Riders & Service Providers */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-[190] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRejectTarget(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const cleanReason = rejectReasonInput.trim();
              if (!cleanReason) {
                setRejectError('Reason likhna zaroori hai (Cannot Reject without Reason).');
                triggerHaptic([35, 25, 35]);
                return;
              }
              if (rejectTarget.kind === 'rider') {
                updateSuperAdminState((prev) => ({
                  ...prev,
                  eatsRiders: prev.eatsRiders.map((r) =>
                    r.id === rejectTarget.id
                      ? {
                          ...r,
                          approved: false,
                          online: false,
                          status: 'Rejected',
                          rejectReason: cleanReason,
                          notificationMessage: `Rejected - Reason: ${cleanReason}`,
                        }
                      : r,
                  ),
                }));
              } else {
                const prov = serviceProviders.find((p) => p.id === rejectTarget.id);
                if (prov) {
                  updateServiceProviderStatus(prov, 'rejected', cleanReason);
                } else {
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    providers: prev.providers.map((p) =>
                      p.id === rejectTarget.id
                        ? { ...p, status: 'rejected', online: false, rejectReason: cleanReason }
                        : p,
                    ),
                  }));
                  updatePartnerAccountFromAdmin(rejectTarget.id, {
                    approvalStatus: 'rejected',
                    rejectReason: cleanReason,
                  });
                  void patchPartnerApprovalOnServer({
                    partnerId: rejectTarget.id,
                    approvalStatus: 'rejected',
                    rejectReason: cleanReason,
                  });
                }
              }
              triggerHaptic(35);
              onNotify(`${rejectTarget.name}: Rejected - Reason: ${cleanReason}`);
              setRejectTarget(null);
              setRejectReasonInput('');
              setRejectError(null);
            }}
            className="w-full max-w-md rounded-2xl bg-white border-2 border-[#F97316] shadow-2xl p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-extrabold text-slate-950">
                Reject + Reason — {rejectTarget.name}
              </h4>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-2.5 py-1 rounded bg-slate-100 font-bold text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-slate-700 block">Quick Reason Chips:</span>
              <div className="flex flex-wrap gap-1.5">
                {['Document Saaf NAHI hai', 'Photo Blur hai', 'License Expired hai'].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setRejectReasonInput(chip);
                      setRejectError(null);
                    }}
                    className="px-2.5 py-1 rounded-full bg-orange-50 border border-orange-300 text-orange-800 font-bold text-[11px] hover:bg-orange-100 cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="font-bold text-slate-800 block">Rejection Reason *</span>
              <textarea
                rows={3}
                value={rejectReasonInput}
                onChange={(e) => {
                  setRejectReasonInput(e.target.value);
                  if (e.target.value.trim()) setRejectError(null);
                }}
                placeholder="e.g. Document Saaf NAHI hai / Photo Blur hai / License Expired hai"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:border-[#F97316] focus:outline-none"
              />
            </label>

            {rejectError && (
              <div className="text-xs font-extrabold text-[#EF4444]">⚠️ {rejectError}</div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] active:scale-95 text-white font-extrabold cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Block / Unblock Confirmation Modal (RED) */}
      {blockConfirmTarget && (
        <div
          className="fixed inset-0 z-[190] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setBlockConfirmTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white border-2 border-[#EF4444] shadow-2xl p-5 space-y-4 text-xs"
          >
            <div className="space-y-1">
              <h4 className="text-sm font-extrabold text-[#EF4444]">
                {blockConfirmTarget.currentlyBlocked
                  ? `Unblock ${blockConfirmTarget.name}?`
                  : blockConfirmTarget.kind === 'rider'
                    ? 'Are You Sure You Want To Block This Rider?'
                    : `Are You Sure You Want To Block ${blockConfirmTarget.name}?`}
              </h4>
              <p className="text-slate-600">
                {blockConfirmTarget.currentlyBlocked
                  ? 'Account will be restored and marked Approved.'
                  : 'Blocked account will immediately lose access to new orders until unblocked by Admin.'}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBlockConfirmTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const unblocking = blockConfirmTarget.currentlyBlocked;
                  if (blockConfirmTarget.kind === 'rider') {
                    updateSuperAdminState((prev) => ({
                      ...prev,
                      eatsRiders: prev.eatsRiders.map((r) =>
                        r.id === blockConfirmTarget.id
                          ? {
                              ...r,
                              approved: unblocking,
                              online: false,
                              status: unblocking ? 'Approved' : 'Blocked',
                              notificationMessage: unblocking
                                ? 'You Are Approved'
                                : 'Account Blocked by Admin',
                            }
                          : r,
                      ),
                    }));
                  } else {
                    const nextStatus = unblocking ? 'approved' : 'blocked';
                    const prov = serviceProviders.find((p) => p.id === blockConfirmTarget.id);
                    if (prov) {
                      updateServiceProviderStatus(prov, nextStatus);
                    } else {
                      updateSuperAdminState((prev) => ({
                        ...prev,
                        providers: prev.providers.map((p) =>
                          p.id === blockConfirmTarget.id
                            ? { ...p, status: nextStatus, online: false }
                            : p,
                        ),
                      }));
                      updatePartnerAccountFromAdmin(blockConfirmTarget.id, {
                        approvalStatus: nextStatus,
                      });
                      void patchPartnerApprovalOnServer({
                        partnerId: blockConfirmTarget.id,
                        approvalStatus: nextStatus,
                      });
                    }
                  }
                  triggerHaptic(35);
                  onNotify(
                    `${blockConfirmTarget.name} ${unblocking ? 'Unblocked (Approved)' : 'Blocked'}.`,
                  );
                  setBlockConfirmTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] active:scale-95 text-white font-extrabold cursor-pointer"
              >
                {blockConfirmTarget.currentlyBlocked ? 'Yes, Unblock' : 'Yes, Block'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Screen Photo Zoom Lightbox */}
      <FullScreenPhotoZoomModal
        photoUrl={zoomModal?.url ?? null}
        title={zoomModal?.title}
        subtitle={zoomModal?.subtitle}
        onClose={() => setZoomModal(null)}
      />

      {/* Partial Pay / Edit Modal for Drive Rides & Service Orders */}
      <PayoutPartialPayModal
        target={(() => {
          if (!partialPayRef) return null;
          if (partialPayRef.kind === 'drive') {
            const ride = panel.driveRides.find((r) => r.id === partialPayRef.id);
            if (!ride) return null;
            const rideMeta = resolveCountryMeta({ countryCode: ride.countryCode });
            const drvRule = getServiceRule('drive');
            const split = calculateCommissionSplit(ride.fare, drvRule.platformCommissionPct);
            const origFare = ride.originalFare ?? ride.fare;
            const driverShareTotal = ride.workerShareOverride ?? split.partnerEarningAmount;
            const origDriverShare =
              ride.workerShareOverride ??
              calculateCommissionSplit(origFare, drvRule.platformCommissionPct).partnerEarningAmount;
            const paidAmt = Math.max(0, ride.paidAmount ?? 0);
            const remAmt =
              ride.remainingAmount !== undefined
                ? Math.max(0, ride.remainingAmount)
                : Math.max(0, Math.round((driverShareTotal - paidAmt) * 100) / 100);
            return {
              title: `Edit & Partial Pay — Smart Drive #${ride.id}`,
              subtitle: `${ride.driverName} · ${ride.category} · Total Fare ${formatAmountForCountry(ride.fare, rideMeta.currency)}`,
              countryCode: rideMeta.code,
              currencyCode: rideMeta.currency,
              amountLabel: 'Driver Share',
              originalAmount: origDriverShare,
              totalAmount: driverShareTotal,
              paidAmount: paidAmt,
              remainingAmount: remAmt,
              history: ride.paymentHistory ?? [],
              onEditTotal: (nextShare) => {
                const nextRem = Math.max(0, Math.round((nextShare - paidAmt) * 100) / 100);
                updateSuperAdminState((prev) => ({
                  ...prev,
                  driveRides: prev.driveRides.map((r) =>
                    r.id === ride.id
                      ? {
                          ...r,
                          originalFare: r.originalFare ?? r.fare,
                          workerShareOverride: nextShare,
                          remainingAmount: nextRem,
                        }
                      : r
                  ),
                }));
                onNotify(`Updated Ride #${ride.id} Driver Share to ${formatAmountForCountry(nextShare, rideMeta.currency)}.`);
              },
              onSubmitPay: (payAmount, allowExceedTotal, note) => {
                const limitAmt = remAmt > 0 ? remAmt : driverShareTotal;
                if (!allowExceedTotal && payAmount > limitAmt) {
                  return {
                    ok: false,
                    requiresWarning: true,
                    warningMessage: 'Pay amount exceeds Driver Share Remaining.',
                  };
                }
                const nextPaid = Math.round((paidAmt + payAmount) * 100) / 100;
                const nextRem = Math.max(0, Math.round((driverShareTotal - nextPaid) * 100) / 100);
                const nowDate = new Date().toLocaleString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                const entry = {
                  id: `drv-pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  date: nowDate,
                  originalAmount: origDriverShare,
                  paidAmount: payAmount,
                  remainingAmount: nextRem,
                  note: note || (nextRem <= 0 ? 'Fully Paid to Driver' : 'Partial Payment to Driver'),
                };
                updateSuperAdminState((prev) => ({
                  ...prev,
                  driveRides: prev.driveRides.map((r) =>
                    r.id === ride.id
                      ? {
                          ...r,
                          originalFare: r.originalFare ?? r.fare,
                          paidAmount: nextPaid,
                          remainingAmount: nextRem,
                          paymentHistory: [entry, ...(r.paymentHistory ?? [])],
                        }
                      : r
                  ),
                }));
                onNotify(
                  nextRem <= 0
                    ? `Ride #${ride.id} Fully Paid (${formatAmountForCountry(payAmount, rideMeta.currency)})!`
                    : `Paid ${formatAmountForCountry(payAmount, rideMeta.currency)} for Ride #${ride.id} · Remaining ${formatAmountForCountry(nextRem, rideMeta.currency)}.`
                );
                return { ok: true };
              },
            } satisfies PartialPayModalTarget;
          }

          const ord = orders.find((o) => o.id === partialPayRef.id);
          const finOrd = finance.orders.find((f) => f.id === partialPayRef.id);
          if (!ord && !finOrd) return null;
          const modalPartner = resolvePartnerAccountForOrder(finOrd?.partnerId, finOrd?.partnerName);
          const modalMeta = resolveCountryMeta({
            countryCode: finOrd?.countryCode || modalPartner?.countryCode,
            city:
              ord?.address ||
              finOrd?.customerAddress ||
              modalPartner?.partnerCity ||
              modalPartner?.registrationProfile?.city,
            phone: finOrd?.customerPhone || modalPartner?.mobile,
          });
          const targetId = partialPayRef.id;
          const svcRule = getServiceRule(service.id);
          const totalOrderAmt = ord?.total ?? finOrd?.amount ?? 0;
          const summaryText = ord?.itemsSummary || finOrd?.summary || 'Service Booking';
          const finProg = finOrd ? getOrderPayoutProgress(finOrd) : null;
          const split = calculateCommissionSplit(totalOrderAmt, svcRule.platformCommissionPct);
          const origTotal = ord?.originalTotal ?? finOrd?.originalAmount ?? totalOrderAmt;
          const workerShareTotal =
            ord?.workerShare ?? finProg?.workerShareTotal ?? split.partnerEarningAmount;
          const origWorkerShare =
            ord?.workerShare ??
            finProg?.originalWorkerShare ??
            calculateCommissionSplit(origTotal, svcRule.platformCommissionPct).partnerEarningAmount;
          const paidAmt = Math.max(0, ord?.paidAmount ?? finProg?.paidAmount ?? 0);
          const remAmt =
            ord?.remainingAmount !== undefined
              ? Math.max(0, ord.remainingAmount)
              : finProg
                ? finProg.remainingAmount
                : Math.max(0, Math.round((workerShareTotal - paidAmt) * 100) / 100);

          return {
            title: `Edit & Partial Pay — ${service.id.toUpperCase()} #${targetId}`,
            subtitle: `${summaryText} · Order Total ${formatAmountForCountry(totalOrderAmt, modalMeta.currency)}`,
            countryCode: modalMeta.code,
            currencyCode: modalMeta.currency,
            amountLabel: `${svcRule.partnerRoleLabel} Share`,
            originalAmount: origWorkerShare,
            totalAmount: workerShareTotal,
            paidAmount: paidAmt,
            remainingAmount: remAmt,
            history: ord?.paymentHistory ?? finProg?.history ?? [],
            onEditTotal: (nextShare) => {
              const nextRem = Math.max(0, Math.round((nextShare - paidAmt) * 100) / 100);
              if (ord) {
                updateAdminServiceOrderAmounts(targetId, {
                  originalTotal: ord.originalTotal ?? ord.total,
                  workerShare: nextShare,
                  remainingAmount: nextRem,
                });
              }
              if (finOrd) {
                adminEditFinanceOrderAmount({
                  orderId: targetId,
                  newWorkerShare: nextShare,
                });
              }
              onNotify(
                `Updated #${targetId} ${svcRule.partnerRoleLabel} Share to ${formatAmountForCountry(nextShare, modalMeta.currency)}.`
              );
            },
            onSubmitPay: (payAmount, allowExceedTotal, note) => {
              const limitAmt = remAmt > 0 ? remAmt : workerShareTotal;
              if (!allowExceedTotal && payAmount > limitAmt) {
                return {
                  ok: false,
                  requiresWarning: true,
                  warningMessage: 'Pay amount exceeds Remaining Share.',
                };
              }
              const nextPaid = Math.round((paidAmt + payAmount) * 100) / 100;
              const nextRem = Math.max(0, Math.round((workerShareTotal - nextPaid) * 100) / 100);
              const nowDate = new Date().toLocaleString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
              const entry = {
                id: `ord-pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                date: nowDate,
                originalAmount: origWorkerShare,
                paidAmount: payAmount,
                remainingAmount: nextRem,
                note: note || (nextRem <= 0 ? 'Fully Paid' : 'Partial Payment'),
              };
              if (ord) {
                updateAdminServiceOrderAmounts(targetId, {
                  originalTotal: ord.originalTotal ?? ord.total,
                  workerShare: workerShareTotal,
                  paidAmount: nextPaid,
                  remainingAmount: nextRem,
                  paymentHistory: [entry, ...(ord.paymentHistory ?? [])],
                });
              }
              if (finOrd) {
                payServiceOrderPartialOrFull({
                  orderId: targetId,
                  payAmount,
                  allowExceedTotal,
                  note,
                });
              }
              onNotify(
                nextRem <= 0
                  ? `Order #${targetId} Fully Paid (${formatAmountForCountry(payAmount, modalMeta.currency)})!`
                  : `Paid ${formatAmountForCountry(payAmount, modalMeta.currency)} on #${targetId} · Remaining ${formatAmountForCountry(nextRem, modalMeta.currency)}.`
              );
              return { ok: true };
            },
          } satisfies PartialPayModalTarget;
        })()}
        onClose={() => setPartialPayRef(null)}
      />

      {showCountryVisibilityModal && (
        <ServiceCountryVisibilityModal
          service={service}
          panel={panel}
          onClose={() => setShowCountryVisibilityModal(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
