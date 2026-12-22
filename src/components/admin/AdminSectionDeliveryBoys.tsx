import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import { findCountryByCode } from '../../data/countriesData';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  getCountryDisplayName,
  isSameCountry,
  resolveCityCoordinates,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { useSuperAdminPanel } from '../../utils/adminPanelStore';
import {
  adminManualAssignDeliveryRider,
  approveRiderDepositReceipt,
  assignBatchOrdersToRider,
  autoBatchSameAreaOrders,
  buildEmergencyTelHref,
  computeSmartRouteForRider,
  DEFAULT_DELIVERY_SETTINGS,
  dispatchOrderToNearestDeliveryBoy,
  getAllDeliveryRidersMerged,
  getRiderDutyHistory,
  getRiderWalletTotalBalance,
  getStoreCoordsForOrder,
  hydrateDeliveryStateFromServer,
  markRiderCashReceivedAtOffice,
  rejectRiderDepositReceipt,
  resolveSosAlert,
  sanitizeEmergencyPhone,
  setDeliveryRiderAdminApproval,
  toggleDeliveryRiderOnline,
  updateAccidentReportAdmin,
  updateDeliveryAdminSettings,
  useDeliveryBoyStore,
  type DeliveryAccidentReport,
  type DeliveryAdminSettings,
  type DeliveryCommissionMode,
  type DeliveryDepositReceipt,
  type DeliverySmartRoutePlan,
} from '../../utils/deliveryBoyStore';
import { useServiceFinance } from '../../utils/serviceFinanceStore';
import { CountryFlagBadge } from '../CountryFlagBadge';
import {
  MultiPinServiceMapCard,
  useGoogleMapsClientConfig,
  type ServiceMapPinItem,
} from '../GoogleMapsWidgets';
import { findPartnerAccountById } from '../../utils/authStorage';
import {
  getServiceDefaultFallbackPhoto,
  isDummyOrMissingPhotoUrl,
} from '../../utils/partnerDocumentsFirebase';
import { ResilientImage } from '../ResilientImage';
import { ActionButton } from '../ui/ActionButton';
import { AdminSectionErrorBoundary } from './AdminSectionErrorBoundary';
import { PartnerDocumentsSection } from './PartnerDocumentsSection';
import { resolvePartnerIdAccountInfo } from '../../utils/partnerIdAccount';

export type DeliveryAdminSectionTab =
  | 'delivery-boys'
  | 'delivery-cash'
  | 'delivery-emergency'
  | 'delivery-accidents';

export interface AdminSectionDeliveryBoysProps {
  section: DeliveryAdminSectionTab;
  adminName?: string;
  onNotify: (msg: string) => void;
  onJumpToTab?: (tab: DeliveryAdminSectionTab) => void;
}

function buildDeliverySettingsDraftSignature(s: DeliveryAdminSettings): string {
  return JSON.stringify([
    s.baseFare,
    s.perKmRate,
    s.minCharge,
    s.maxCharge,
    s.commissionType,
    s.commissionValue,
    s.cashLimit,
    s.emergencyPhone,
    s.geofenceRadiusMeters,
    s.rejectOrderFine,
    s.cancelAcceptedOrderFine,
    s.lateDeliveryFine,
    s.lateThresholdMinutes,
    s.dailyTargetOrders,
    s.dailyTargetBonus,
    s.weeklyTargetOrders,
    s.weeklyTargetBonus,
    s.nightRainBonusPerOrder,
    s.rainModeActive,
    s.weekendBonusPerOrder,
    s.lowRatingThreshold,
    s.batchEnabled,
    s.maxBatchOrders,
    s.maxBatchDistanceKm,
  ]);
}

export const AdminSectionDeliveryBoys: React.FC<AdminSectionDeliveryBoysProps> = ({
  section,
  adminName = 'Super Admin',
  onNotify,
  onJumpToTab,
}) => {
  const { formatPrice, selectedCurrency: currencyCode, selectedCountry } = useGlobalCurrency();
  const { panel } = useSuperAdminPanel();
  const deliveryStore = useDeliveryBoyStore();
  const finance = useServiceFinance();
  const mapsConfig = useGoogleMapsClientConfig();

  const masterCountry = (panel.selectedMasterCountry || 'ALL').trim().toUpperCase();
  const effectiveCountryFilter =
    panel.adminCountryFilterMode === 'manual'
      ? masterCountry
      : selectedCountry?.code || masterCountry || 'ALL';

  // Settings draft state
  const [baseFare, setBaseFare] = useState(String(deliveryStore.settings.baseFare));
  const [perKmRate, setPerKmRate] = useState(String(deliveryStore.settings.perKmRate));
  const [minCharge, setMinCharge] = useState(String(deliveryStore.settings.minCharge));
  const [maxCharge, setMaxCharge] = useState(String(deliveryStore.settings.maxCharge));
  const [commissionType, setCommissionType] = useState<DeliveryCommissionMode>(
    deliveryStore.settings.commissionType
  );
  const [commissionValue, setCommissionValue] = useState(
    String(deliveryStore.settings.commissionValue)
  );
  const [cashLimit, setCashLimit] = useState(String(deliveryStore.settings.cashLimit));

  // Advanced Settings (Incentive, Penalties, Geofence, Rating, Emergency)
  const [emergencyPhone, setEmergencyPhone] = useState(deliveryStore.settings.emergencyPhone);
  const [geofenceRadiusMeters, setGeofenceRadiusMeters] = useState(
    String(deliveryStore.settings.geofenceRadiusMeters)
  );
  const [rejectOrderFine, setRejectOrderFine] = useState(
    String(deliveryStore.settings.rejectOrderFine)
  );
  const [cancelAcceptedOrderFine, setCancelAcceptedOrderFine] = useState(
    String(deliveryStore.settings.cancelAcceptedOrderFine)
  );
  const [lateDeliveryFine, setLateDeliveryFine] = useState(
    String(deliveryStore.settings.lateDeliveryFine)
  );
  const [lateThresholdMinutes, setLateThresholdMinutes] = useState(
    String(deliveryStore.settings.lateThresholdMinutes)
  );
  const [dailyTargetOrders, setDailyTargetOrders] = useState(
    String(deliveryStore.settings.dailyTargetOrders)
  );
  const [dailyTargetBonus, setDailyTargetBonus] = useState(
    String(deliveryStore.settings.dailyTargetBonus)
  );
  const [weeklyTargetOrders, setWeeklyTargetOrders] = useState(
    String(deliveryStore.settings.weeklyTargetOrders)
  );
  const [weeklyTargetBonus, setWeeklyTargetBonus] = useState(
    String(deliveryStore.settings.weeklyTargetBonus)
  );
  const [nightRainBonusPerOrder, setNightRainBonusPerOrder] = useState(
    String(deliveryStore.settings.nightRainBonusPerOrder)
  );
  const [rainModeActive, setRainModeActive] = useState(deliveryStore.settings.rainModeActive);
  const [weekendBonusPerOrder, setWeekendBonusPerOrder] = useState(
    String(deliveryStore.settings.weekendBonusPerOrder)
  );
  const [lowRatingThreshold, setLowRatingThreshold] = useState(
    String(deliveryStore.settings.lowRatingThreshold)
  );
  const [batchEnabled, setBatchEnabled] = useState(deliveryStore.settings.batchEnabled);
  const [maxBatchOrders, setMaxBatchOrders] = useState(
    String(deliveryStore.settings.maxBatchOrders)
  );
  const [maxBatchDistanceKm, setMaxBatchDistanceKm] = useState(
    String(deliveryStore.settings.maxBatchDistanceKm)
  );

  const settingsDirtyRef = useRef<boolean>(false);
  const lastSyncedSettingsSigRef = useRef<string>(
    buildDeliverySettingsDraftSignature(deliveryStore.settings)
  );

  const applySettingsToDrafts = (s: DeliveryAdminSettings) => {
    setBaseFare(String(s.baseFare));
    setPerKmRate(String(s.perKmRate));
    setMinCharge(String(s.minCharge));
    setMaxCharge(String(s.maxCharge));
    setCommissionType(s.commissionType);
    setCommissionValue(String(s.commissionValue));
    setCashLimit(String(s.cashLimit));
    setEmergencyPhone(s.emergencyPhone);
    setGeofenceRadiusMeters(String(s.geofenceRadiusMeters));
    setRejectOrderFine(String(s.rejectOrderFine));
    setCancelAcceptedOrderFine(String(s.cancelAcceptedOrderFine));
    setLateDeliveryFine(String(s.lateDeliveryFine));
    setLateThresholdMinutes(String(s.lateThresholdMinutes));
    setDailyTargetOrders(String(s.dailyTargetOrders));
    setDailyTargetBonus(String(s.dailyTargetBonus));
    setWeeklyTargetOrders(String(s.weeklyTargetOrders));
    setWeeklyTargetBonus(String(s.weeklyTargetBonus));
    setNightRainBonusPerOrder(String(s.nightRainBonusPerOrder));
    setRainModeActive(s.rainModeActive);
    setWeekendBonusPerOrder(String(s.weekendBonusPerOrder));
    setLowRatingThreshold(String(s.lowRatingThreshold));
    setBatchEnabled(s.batchEnabled);
    setMaxBatchOrders(String(s.maxBatchOrders));
    setMaxBatchDistanceKm(String(s.maxBatchDistanceKm));
  };

  const [emergencyPhoneError, setEmergencyPhoneError] = useState<string>('');
  const [emergencyPhoneSavedMsg, setEmergencyPhoneSavedMsg] = useState<string>('');

  useEffect(() => {
    const incomingSig = buildDeliverySettingsDraftSignature(deliveryStore.settings);
    if (!settingsDirtyRef.current && incomingSig !== lastSyncedSettingsSigRef.current) {
      lastSyncedSettingsSigRef.current = incomingSig;
      applySettingsToDrafts(deliveryStore.settings);
    }
  }, [deliveryStore.settings]);

  const handleManualRefreshDeliverySettings = () => {
    settingsDirtyRef.current = false;
    setEmergencyPhoneError('');
    setEmergencyPhoneSavedMsg('');
    lastSyncedSettingsSigRef.current = buildDeliverySettingsDraftSignature(deliveryStore.settings);
    applySettingsToDrafts(deliveryStore.settings);
    onNotify('Delivery Settings refreshed.');
  };

  const handleSaveEmergencyPhoneOnly = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeEmergencyPhone(emergencyPhone);
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length < 5) {
      setEmergencyPhoneSavedMsg('');
      setEmergencyPhoneError('Please enter a valid phone number (at least 5 digits).');
      return;
    }
    setEmergencyPhoneError('');
    const updated = updateDeliveryAdminSettings({ emergencyPhone: cleaned });
    settingsDirtyRef.current = false;
    lastSyncedSettingsSigRef.current = buildDeliverySettingsDraftSignature(updated);
    setEmergencyPhone(updated.emergencyPhone);
    setEmergencyPhoneSavedMsg(`Saved: ${updated.emergencyPhone} — live for all Delivery Boys.`);
    onNotify(`Emergency Contact Number updated to ${updated.emergencyPhone}`);
  };

  const [riderSearch, setRiderSearch] = useState('');
  const [riderFilter, setRiderFilter] = useState<'all' | 'online' | 'pending' | 'blocked' | 'low_rated'>('all');
  const [receiptFilter, setReceiptFilter] = useState<'all' | 'Pending' | 'Approved' | 'Rejected'>(
    'Pending'
  );
  const [showLiveMap, setShowLiveMap] = useState(false);
  const [selectedMapPinId, setSelectedMapPinId] = useState<string>('');
  const [selectedRouteRiderId, setSelectedRouteRiderId] = useState<string>('');
  const [selectedBatchOrderIds, setSelectedBatchOrderIds] = useState<string[]>([]);
  const [selectedBatchRiderId, setSelectedBatchRiderId] = useState<string>('');
  const [manualAssignRiderMap, setManualAssignRiderMap] = useState<Record<string, string>>({});
  const [inspectRiderId, setInspectRiderId] = useState<string | null>(null);
  const [sosStatusFilter, setSosStatusFilter] = useState<'all' | 'Pending' | 'Resolved'>('all');
  const [accidentDrafts, setAccidentDrafts] = useState<
    Record<string, { status: DeliveryAccidentReport['status']; amount: string; notes: string }>
  >({});
  const [lightboxReceipt, setLightboxReceipt] = useState<{
    photoUrl: string;
    title: string;
    subtitle: string;
  } | null>(null);
  const [rejectReceiptTarget, setRejectReceiptTarget] = useState<DeliveryDepositReceipt | null>(null);
  const [rejectReceiptReason, setRejectReceiptReason] = useState('');

  // Pagination state (prevents rendering all records at once — 20 items per page)
  const RIDERS_PAGE_SIZE = 20;
  const ORDERS_PAGE_SIZE = 20;
  const RECEIPTS_PAGE_SIZE = 20;
  const CASH_RIDERS_PAGE_SIZE = 20;
  const LEDGER_PAGE_SIZE = 20;
  const [ridersPage, setRidersPage] = useState(1);
  const [ordersPage, setOrdersPage] = useState(1);
  const [receiptsPage, setReceiptsPage] = useState(1);
  const [cashRidersPage, setCashRidersPage] = useState(1);
  const [ledgerPage, setLedgerPage] = useState(1);
  const [isRefreshingDelivery, setIsRefreshingDelivery] = useState(false);

  const handleManualRefreshDeliveryData = async () => {
    if (isRefreshingDelivery) return;
    setIsRefreshingDelivery(true);
    try {
      await hydrateDeliveryStateFromServer();
      onNotify('Delivery Boys & Orders refreshed.');
    } finally {
      setIsRefreshingDelivery(false);
    }
  };

  useEffect(() => {
    setRidersPage(1);
  }, [riderSearch, riderFilter, effectiveCountryFilter]);

  useEffect(() => {
    setOrdersPage(1);
    setCashRidersPage(1);
    setLedgerPage(1);
  }, [effectiveCountryFilter]);

  useEffect(() => {
    setReceiptsPage(1);
  }, [receiptFilter, effectiveCountryFilter]);

  const allRiders = useMemo(() => {
    const merged = getAllDeliveryRidersMerged(
      effectiveCountryFilter === 'ALL' ? undefined : effectiveCountryFilter
    );
    return merged.sort((a, b) => {
      if (a.approvalStatus === 'pending' && b.approvalStatus !== 'pending') return -1;
      if (a.approvalStatus !== 'pending' && b.approvalStatus === 'pending') return 1;
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [deliveryStore.riders, deliveryStore.wallets, deliveryStore.settings, effectiveCountryFilter]);

  const lowThreshold = deliveryStore.settings.lowRatingThreshold || 3.5;

  const filteredRiders = useMemo(() => {
    const q = riderSearch.trim().toLowerCase();
    return allRiders.filter((r) => {
      const wallet = deliveryStore.wallets[r.id];
      const isAutoBlocked =
        r.isAutoBlocked ||
        Boolean(wallet?.isBlocked) ||
        (deliveryStore.settings.cashLimit > 0 &&
          (wallet?.companyDue ?? 0) >= deliveryStore.settings.cashLimit);
      const isLow = (r.ratingCount ?? 0) > 0 && (r.averageRating ?? 5) < lowThreshold;

      if (riderFilter === 'online' && (!r.isOnline || isAutoBlocked || r.approvalStatus !== 'approved'))
        return false;
      if (riderFilter === 'pending' && r.approvalStatus !== 'pending') return false;
      if (riderFilter === 'blocked' && !isAutoBlocked && r.approvalStatus !== 'blocked') return false;
      if (riderFilter === 'low_rated' && !isLow) return false;
      if (!q) return true;
      const riderIdAcct = resolvePartnerIdAccountInfo({
        partnerId: r.id,
        idAccountNumber: r.idAccountNumber,
        idNumber: r.idNumber,
        serviceId: 'delivery',
        countryCode: r.countryCode || 'AE',
      }).idAccountNumber;
      return `${r.name} ${r.id} ${riderIdAcct} ${r.idNumber} ${r.mobile} ${r.email || ''} ${r.city} ${r.area} ${r.vehicleType} ${r.plateNumber || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [allRiders, riderSearch, riderFilter, deliveryStore.wallets, deliveryStore.settings.cashLimit, lowThreshold]);

  const filteredSosAlerts = useMemo(() => {
    return deliveryStore.sosAlerts.filter(
      (a) => effectiveCountryFilter === 'ALL' || isSameCountry(a.countryCode, effectiveCountryFilter)
    );
  }, [deliveryStore.sosAlerts, effectiveCountryFilter]);

  const pendingSosAlerts = useMemo(
    () => filteredSosAlerts.filter((a) => a.status === 'Pending'),
    [filteredSosAlerts]
  );

  const filteredAccidents = useMemo(() => {
    return deliveryStore.accidentReports.filter(
      (rep) => effectiveCountryFilter === 'ALL' || isSameCountry(rep.countryCode, effectiveCountryFilter)
    );
  }, [deliveryStore.accidentReports, effectiveCountryFilter]);

  const pendingAccidentsCount = useMemo(
    () => filteredAccidents.filter((rep) => rep.status === 'Pending').length,
    [filteredAccidents]
  );

  const filteredFraudAlerts = useMemo(() => {
    return deliveryStore.fraudAlerts.filter(
      (f) => effectiveCountryFilter === 'ALL' || isSameCountry(f.countryCode, effectiveCountryFilter)
    );
  }, [deliveryStore.fraudAlerts, effectiveCountryFilter]);

  const totalBonusGiven = useMemo(() => {
    let sum = 0;
    for (const rider of allRiders) {
      sum += Number(deliveryStore.wallets[rider.id]?.totalBonus || 0);
    }
    return Math.round(sum * 100) / 100;
  }, [allRiders, deliveryStore.wallets]);

  const lowRatedRidersCount = useMemo(
    () => allRiders.filter((r) => (r.ratingCount ?? 0) > 0 && (r.averageRating ?? 5) < lowThreshold).length,
    [allRiders, lowThreshold]
  );

  const onlineRiderPins = useMemo<ServiceMapPinItem[]>(() => {
    const emergencyRiderIds = new Set(pendingSosAlerts.map((a) => a.riderId));
    const pins: ServiceMapPinItem[] = pendingSosAlerts.map((a) => ({
      id: `sos-${a.id}`,
      label: `🚨 SOS: ${a.riderName} (${a.reason})`,
      subtitle: `${a.riderMobile || a.riderIdNumber} · ${a.address}`,
      lat: a.lat,
      lng: a.lng,
      isOnline: true,
      isLive: true,
      isEmergency: true,
    }));

    allRiders
      .filter(
        (r) =>
          r.isOnline &&
          r.approvalStatus === 'approved' &&
          !r.isAutoBlocked &&
          !emergencyRiderIds.has(r.id)
      )
      .forEach((r) => {
        const due = deliveryStore.wallets[r.id]?.companyDue ?? 0;
        const pinMeta = resolveCountryMeta({
          countryCode: r.countryCode,
          city: r.city,
          phone: r.mobile,
        });
        pins.push({
          id: r.id,
          label: `${r.name} (★${(r.averageRating ?? 5).toFixed(1)})`,
          subtitle: `${r.vehicleType} · ${r.city} · Due: ${formatAmountForCountry(due, pinMeta.currency)}`,
          lat: r.lat,
          lng: r.lng,
          isOnline: true,
          isLive: true,
        });
      });
    return pins;
  }, [allRiders, pendingSosAlerts, deliveryStore.wallets]);

  const mapCenter = useMemo(() => {
    if (onlineRiderPins.length > 0) {
      return { lat: onlineRiderPins[0].lat, lng: onlineRiderPins[0].lng };
    }
    const cc = effectiveCountryFilter === 'ALL' ? 'AE' : effectiveCountryFilter;
    return resolveCityCoordinates(cc) || { lat: 25.2048, lng: 55.2708 };
  }, [onlineRiderPins, effectiveCountryFilter]);

  const activeRiderRoutes = useMemo<DeliverySmartRoutePlan[]>(() => {
    const routes: DeliverySmartRoutePlan[] = [];
    for (const rider of allRiders) {
      const plan = computeSmartRouteForRider(rider.id);
      if (plan && plan.remainingStops.length > 0) {
        routes.push(plan);
      }
    }
    return routes;
  }, [allRiders, deliveryStore.dispatchOrders, deliveryStore.batches]);

  const selectedSmartRoute = useMemo(() => {
    if (activeRiderRoutes.length === 0) return null;
    if (selectedRouteRiderId) {
      const match = activeRiderRoutes.find((r) => r.riderId === selectedRouteRiderId);
      if (match) return match;
    }
    if (selectedMapPinId) {
      const matchPin = activeRiderRoutes.find((r) => r.riderId === selectedMapPinId);
      if (matchPin) return matchPin;
    }
    return activeRiderRoutes[0];
  }, [activeRiderRoutes, selectedRouteRiderId, selectedMapPinId]);

  const liveMapPinsWithRoute = useMemo<ServiceMapPinItem[]>(() => {
    if (!selectedSmartRoute) return onlineRiderPins;
    const stopPins: ServiceMapPinItem[] = selectedSmartRoute.remainingStops.map((stop, idx) => ({
      id: `route-stop-${stop.id}`,
      label: `${stop.shortCode}: ${stop.label}`,
      subtitle: `${selectedSmartRoute.riderName} · ${stop.kind === 'pickup' ? 'Pickup' : 'Drop'} (${stop.distanceFromPrevKm} KM)`,
      lat: stop.lat,
      lng: stop.lng,
      isOnline: true,
      pinColor: idx === 0 ? '#ea580c' : stop.kind === 'pickup' ? '#0284c7' : '#16a34a',
      pinVariant: 'pin',
    }));
    return [...onlineRiderPins, ...stopPins];
  }, [onlineRiderPins, selectedSmartRoute]);

  const eligibleBatchRiders = useMemo(
    () =>
      allRiders.filter((r) => {
        if (r.approvalStatus !== 'approved' || r.isAutoBlocked) return false;
        const w = deliveryStore.wallets[r.id];
        return !(
          deliveryStore.settings.cashLimit > 0 &&
          (w?.companyDue ?? 0) >= deliveryStore.settings.cashLimit
        );
      }),
    [allRiders, deliveryStore.wallets, deliveryStore.settings.cashLimit]
  );

  useEffect(() => {
    if (eligibleBatchRiders.length > 0 && !selectedBatchRiderId) {
      const onlineFirst = eligibleBatchRiders.find((r) => r.isOnline) || eligibleBatchRiders[0];
      setSelectedBatchRiderId(onlineFirst.id);
    }
  }, [eligibleBatchRiders, selectedBatchRiderId]);

  // Delivery Orders across EATS, MART, MARKETPLACE
  const deliveryOrders = useMemo(() => {
    const combined = new Map<
      string,
      {
        id: string;
        sourceServiceId: 'eats' | 'mart' | 'marketplace';
        customerName: string;
        customerPhone?: string;
        customerAddress: string;
        storePartnerId: string;
        storeName: string;
        countryCode: string;
        summary: string;
        amount: number;
        deliveryCharge: number;
        distanceKm: number;
        paymentMethod: string;
        assignedRiderId?: string;
        assignedRiderName?: string;
        assignedRiderMobile?: string;
        dispatchStage: string;
        offeredRiderId?: string;
        needsAdminManualAssign?: boolean;
        batchId?: string;
        batchSequence?: number;
        flowStageLabel?: string;
        createdAt: string;
        createdAtIso?: string;
      }
    >();

    for (const dOrd of Object.values(deliveryStore.dispatchOrders)) {
      if (
        effectiveCountryFilter !== 'ALL' &&
        !isSameCountry(dOrd.countryCode, effectiveCountryFilter)
      ) {
        continue;
      }
      combined.set(dOrd.id, {
        id: dOrd.id,
        sourceServiceId: dOrd.sourceServiceId,
        customerName: dOrd.customerName,
        customerPhone: dOrd.customerPhone,
        customerAddress: dOrd.customerAddress,
        storePartnerId: dOrd.storePartnerId,
        storeName: dOrd.storeName,
        countryCode: dOrd.countryCode,
        summary: dOrd.summary,
        amount: dOrd.orderTotal,
        deliveryCharge: dOrd.deliveryCharge,
        distanceKm: dOrd.distanceKm,
        paymentMethod: dOrd.paymentMethod,
        assignedRiderId: dOrd.assignedRiderId,
        assignedRiderName: dOrd.assignedRiderName,
        assignedRiderMobile: dOrd.assignedRiderMobile,
        dispatchStage: dOrd.stage,
        offeredRiderId: dOrd.offeredRiderId,
        needsAdminManualAssign: dOrd.needsAdminManualAssign,
        batchId: dOrd.batchId,
        batchSequence: dOrd.batchSequence,
        createdAt: dOrd.createdAt,
        createdAtIso: dOrd.createdAtIso,
      });
    }

    for (const ord of finance.orders) {
      if (
        ord.serviceId !== 'eats' &&
        ord.serviceId !== 'mart' &&
        ord.serviceId !== 'marketplace'
      ) {
        continue;
      }
      if (ord.fulfillmentType === 'pickup') continue;
      if (
        effectiveCountryFilter !== 'ALL' &&
        !isSameCountry(ord.countryCode, effectiveCountryFilter)
      ) {
        continue;
      }
      const existing = combined.get(ord.id);
      if (!existing) {
        combined.set(ord.id, {
          id: ord.id,
          sourceServiceId: ord.serviceId,
          customerName: ord.customerName,
          customerPhone: ord.customerPhone,
          customerAddress: ord.customerAddress || ord.orderCity || '',
          storePartnerId: ord.partnerId,
          storeName: ord.partnerName,
          countryCode: ord.countryCode,
          summary: ord.summary,
          amount: ord.amount,
          deliveryCharge: ord.deliveryCharge ?? 12,
          distanceKm: ord.distanceKm ?? 4,
          paymentMethod: ord.paymentMethod,
          assignedRiderId: ord.assignedRiderId,
          assignedRiderName: ord.assignedRiderName,
          assignedRiderMobile: ord.assignedRiderMobile,
          dispatchStage: ord.deliveryDispatchStatus || (ord.assignedRiderId ? 'assigned' : 'awaiting_store'),
          needsAdminManualAssign: !ord.assignedRiderId && ord.bookingStatus !== 'completed' && ord.bookingStatus !== 'cancelled',
          flowStageLabel: ord.flowStageLabel,
          createdAt: ord.createdAt,
          createdAtIso: ord.createdAtIso,
        });
      }
    }

    return Array.from(combined.values()).sort((a, b) => {
      const ta = Date.parse(a.createdAtIso || '') || 0;
      const tb = Date.parse(b.createdAtIso || '') || 0;
      return tb - ta;
    });
  }, [deliveryStore.dispatchOrders, finance.orders, effectiveCountryFilter]);

  // Cash collection stats
  const cashMetrics = useMemo(() => {
    const receipts = deliveryStore.depositReceipts.filter(
      (r) =>
        effectiveCountryFilter === 'ALL' ||
        isSameCountry(r.countryCode, effectiveCountryFilter)
    );
    const pendingReceipts = receipts.filter((r) => r.status === 'Pending');
    let totalDue = 0;
    let totalCollected = 0;
    let totalReceived = 0;
    let blockedCount = 0;
    const dueByCurrency = new Map<string, number>();
    const collectedByCurrency = new Map<string, number>();
    const receivedByCurrency = new Map<string, number>();

    for (const rider of allRiders) {
      const w = deliveryStore.wallets[rider.id];
      if (!w) continue;
      const rCurrency = resolveCountryMeta({
        countryCode: rider.countryCode,
        city: rider.city,
        phone: rider.mobile,
      }).currency;
      const d = Number(w.companyDue || 0);
      const c = Number(w.totalCashCollected || 0);
      const rec = Number(w.totalPaidToCompany || 0) + Number(w.totalAdjustedFromCard || 0);
      totalDue += d;
      totalCollected += c;
      totalReceived += rec;
      if (d > 0) dueByCurrency.set(rCurrency, (dueByCurrency.get(rCurrency) ?? 0) + d);
      if (c > 0) collectedByCurrency.set(rCurrency, (collectedByCurrency.get(rCurrency) ?? 0) + c);
      if (rec > 0) receivedByCurrency.set(rCurrency, (receivedByCurrency.get(rCurrency) ?? 0) + rec);
      if (
        rider.isAutoBlocked ||
        w.isBlocked ||
        (deliveryStore.settings.cashLimit > 0 && w.companyDue >= deliveryStore.settings.cashLimit)
      ) {
        blockedCount += 1;
      }
    }

    const formatBuckets = (buckets: Map<string, number>, fallbackVal: number) => {
      const entries = Array.from(buckets.entries());
      if (entries.length === 0) {
        return effectiveCountryFilter !== 'ALL'
          ? formatAmountForCountry(fallbackVal, resolveCountryMeta({ countryCode: effectiveCountryFilter }).currency)
          : formatPrice(fallbackVal);
      }
      return entries.map(([cur, amt]) => formatAmountForCountry(amt, cur)).join(' · ');
    };

    return {
      receipts,
      pendingReceiptsCount: pendingReceipts.length,
      totalDue,
      totalCollected,
      totalReceived,
      dueSummary: formatBuckets(dueByCurrency, totalDue),
      collectedSummary: formatBuckets(collectedByCurrency, totalCollected),
      receivedSummary: formatBuckets(receivedByCurrency, totalReceived),
      blockedCount,
    };
  }, [allRiders, deliveryStore.depositReceipts, deliveryStore.wallets, deliveryStore.settings.cashLimit, effectiveCountryFilter, formatPrice]);

  const filteredReceipts = useMemo(() => {
    return cashMetrics.receipts.filter(
      (r) => receiptFilter === 'all' || r.status === receiptFilter
    );
  }, [cashMetrics.receipts, receiptFilter]);

  const filteredLedger = useMemo(() => {
    return deliveryStore.ledger.filter(
      (entry) =>
        effectiveCountryFilter === 'ALL' ||
        isSameCountry(entry.countryCode, effectiveCountryFilter)
    );
  }, [deliveryStore.ledger, effectiveCountryFilter]);

  const handleSaveDeliverySettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedEmergency = sanitizeEmergencyPhone(emergencyPhone);
    const resolvedEmergency =
      cleanedEmergency.replace(/\D/g, '').length >= 5
        ? cleanedEmergency
        : deliveryStore.settings.emergencyPhone || DEFAULT_DELIVERY_SETTINGS.emergencyPhone;
    const updated = updateDeliveryAdminSettings({
      baseFare: Number(baseFare) || 0,
      perKmRate: Number(perKmRate) || 0,
      minCharge: Number(minCharge) || 0,
      maxCharge: Number(maxCharge) || 0,
      commissionType,
      commissionValue: Number(commissionValue) || 0,
      cashLimit: Number(cashLimit) || 0,
      emergencyPhone: resolvedEmergency,
      geofenceRadiusMeters: Number(geofenceRadiusMeters) || 20000,
      rejectOrderFine: Number(rejectOrderFine) || 0,
      cancelAcceptedOrderFine: Number(cancelAcceptedOrderFine) || 0,
      lateDeliveryFine: Number(lateDeliveryFine) || 0,
      lateThresholdMinutes: Number(lateThresholdMinutes) || 30,
      dailyTargetOrders: Number(dailyTargetOrders) || 1,
      dailyTargetBonus: Number(dailyTargetBonus) || 0,
      weeklyTargetOrders: Number(weeklyTargetOrders) || 1,
      weeklyTargetBonus: Number(weeklyTargetBonus) || 0,
      nightRainBonusPerOrder: Number(nightRainBonusPerOrder) || 0,
      rainModeActive,
      weekendBonusPerOrder: Number(weekendBonusPerOrder) || 0,
      lowRatingThreshold: Number(lowRatingThreshold) || 3.5,
      batchEnabled,
      maxBatchOrders: Number(maxBatchOrders) || 3,
      maxBatchDistanceKm: Number(maxBatchDistanceKm) || 5,
    });
    settingsDirtyRef.current = false;
    lastSyncedSettingsSigRef.current = buildDeliverySettingsDraftSignature(updated);
    applySettingsToDrafts(updated);
    onNotify(
      `Delivery Settings Saved — Base ${formatPrice(updated.baseFare)}, Batch ${
        updated.batchEnabled
          ? `ON (Max ${updated.maxBatchOrders} orders / ${updated.maxBatchDistanceKm} KM)`
          : 'OFF'
      }`
    );
  };

  const handleManualDispatchOrder = (ord: (typeof deliveryOrders)[number]) => {
    const storeCoords = getStoreCoordsForOrder(
      ord.sourceServiceId,
      ord.storePartnerId,
      ord.storeName,
      ord.countryCode
    );
    const res = dispatchOrderToNearestDeliveryBoy({
      orderId: ord.id,
      sourceServiceId: ord.sourceServiceId,
      storePartnerId: ord.storePartnerId,
      storeName: ord.storeName,
      storeLat: storeCoords.lat,
      storeLng: storeCoords.lng,
      customerName: ord.customerName,
      customerPhone: ord.customerPhone,
      customerAddress: ord.customerAddress,
      countryCode: ord.countryCode,
      summary: ord.summary,
      orderTotal: ord.amount,
      deliveryCharge: ord.deliveryCharge,
      distanceKm: ord.distanceKm,
      paymentMethod: ord.paymentMethod,
    });
    if (!res.dispatched) {
      onNotify(res.error || 'No eligible online Delivery Boy found in this country.');
      return;
    }
    onNotify(
      `Order #${ord.id} offer sent to Rider: ${res.offeredRider?.name || res.assignedRider?.name}`
    );
  };

  const inspectedRider = useMemo(
    () => (inspectRiderId ? allRiders.find((r) => r.id === inspectRiderId) : undefined),
    [allRiders, inspectRiderId]
  );

  const inspectedDutyHistory = useMemo(
    () => (inspectRiderId ? getRiderDutyHistory(inspectRiderId) : []),
    [inspectRiderId, deliveryStore.shiftLogs, deliveryStore.riders]
  );

  return (
    <section className="space-y-4">
      {/* Header + Sub-Section Switcher */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-sm ${
              section === 'delivery-emergency'
                ? 'bg-gradient-to-br from-rose-600 to-red-700'
                : section === 'delivery-accidents'
                  ? 'bg-gradient-to-br from-amber-600 to-orange-700'
                  : 'bg-gradient-to-br from-orange-500 to-amber-500'
            }`}
          >
            <span className="material-symbols-outlined text-[26px]">
              {section === 'delivery-emergency'
                ? 'emergency'
                : section === 'delivery-accidents'
                  ? 'personal_injury'
                  : section === 'delivery-cash'
                    ? 'payments'
                    : 'two_wheeler'}
            </span>
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-950 truncate">
              {section === 'delivery-boys'
                ? 'Delivery Boys, Incentives, Shift Duty, Geofence & Map'
                : section === 'delivery-cash'
                  ? 'Delivery Cash Collection & Rider Settlement'
                  : section === 'delivery-emergency'
                    ? 'Emergency (SOS Alerts) & Live Rider Rescue Map'
                    : 'Delivery > Accident & Insurance Reports'}
            </h3>
            <p className="text-xs text-slate-600">
              {effectiveCountryFilter === 'ALL'
                ? 'Showing All Countries · Unified dispatch for EATS, MART & Marketplace'
                : `Filtered Country: ${getCountryDisplayName(effectiveCountryFilter)} · Unified EATS, MART & Marketplace Riders`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onJumpToTab?.('delivery-boys')}
            className={`px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
              section === 'delivery-boys'
                ? 'bg-orange-500 text-white border-orange-600 shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
            }`}
          >
            Delivery Boys ({allRiders.length})
          </button>
          <button
            type="button"
            onClick={() => onJumpToTab?.('delivery-cash')}
            className={`px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
              section === 'delivery-cash'
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
            }`}
          >
            <span>Cash Collection</span>
            {cashMetrics.pendingReceiptsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                {cashMetrics.pendingReceiptsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onJumpToTab?.('delivery-emergency')}
            className={`px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
              section === 'delivery-emergency'
                ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                : pendingSosAlerts.length > 0
                  ? 'bg-rose-100 hover:bg-rose-200 text-rose-900 border-rose-400'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
            }`}
          >
            <span>Emergency (SOS)</span>
            {pendingSosAlerts.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                {pendingSosAlerts.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onJumpToTab?.('delivery-accidents')}
            className={`px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
              section === 'delivery-accidents'
                ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
            }`}
          >
            <span>Accident Reports</span>
            {pendingAccidentsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black">
                {pendingAccidentsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              void handleManualRefreshDeliveryData();
            }}
            disabled={isRefreshingDelivery}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1"
          >
            <span className={`material-symbols-outlined text-[15px] text-orange-600 ${isRefreshingDelivery ? 'animate-spin' : ''}`}>
              refresh
            </span>
            <span>{isRefreshingDelivery ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* SECTION A: DELIVERY BOYS, SETTINGS, INCENTIVES, PENALTIES, GEOFENCE, LIVE MAP & ORDERS */}
      {section === 'delivery-boys' && (
        <div className="space-y-4">
          {/* 0. Advanced Delivery KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5">
              <div className="text-[11px] font-extrabold uppercase text-emerald-800">
                Total Bonus Given
              </div>
              <div className="text-xl sm:text-2xl font-black text-emerald-900 mt-0.5">
                {formatPrice(totalBonusGiven)}
              </div>
              <div className="text-[10px] font-semibold text-emerald-700">
                Daily, Weekly, Night/Rain &amp; Weekend
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
              <div className="text-[11px] font-extrabold uppercase text-slate-600">
                Online Riders Now
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-950 mt-0.5">
                {onlineRiderPins.length}
              </div>
              <div className="text-[10px] font-semibold text-slate-500">
                Out of {allRiders.length} registered
              </div>
            </div>
            <div
              className={`rounded-2xl border p-3.5 ${
                lowRatedRidersCount > 0
                  ? 'bg-rose-50 border-rose-300'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="text-[11px] font-extrabold uppercase text-rose-800">
                Low Rated Rider Alerts
              </div>
              <div className="text-xl sm:text-2xl font-black text-rose-700 mt-0.5">
                {lowRatedRidersCount}
              </div>
              <div className="text-[10px] font-semibold text-rose-700">
                Below {lowThreshold.toFixed(1)} ★ Threshold
              </div>
            </div>
            <div
              className={`rounded-2xl border p-3.5 ${
                filteredFraudAlerts.length > 0
                  ? 'bg-amber-50 border-amber-300'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="text-[11px] font-extrabold uppercase text-amber-900">
                GPS / Fraud Alerts
              </div>
              <div className="text-xl sm:text-2xl font-black text-amber-900 mt-0.5">
                {filteredFraudAlerts.length}
              </div>
              <div className="text-[10px] font-semibold text-amber-800">
                Geofence Limit: {deliveryStore.settings.geofenceRadiusMeters}m
              </div>
            </div>
          </div>

          {/* 1. Admin Delivery Settings: Fares, Incentives, Penalties, Geofence & SOS */}
          <form
            onSubmit={handleSaveDeliverySettings}
            className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm sm:text-base font-extrabold text-slate-950 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-orange-600">tune</span>
                  <span>
                    Delivery Settings — Charges, Incentive Bonuses, Penalties, Geofence &amp; SOS
                  </span>
                </h4>
                <p className="text-xs text-slate-600">
                  Formula: <span className="font-bold text-slate-800">Base Fare + (Distance KM × Per KM Rate)</span>{' '}
                  · Commission &amp; KM breakdown stay hidden from Riders and Customers.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleManualRefreshDeliverySettings}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-xs font-extrabold cursor-pointer inline-flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px] text-orange-600">refresh</span>
                  <span>Refresh Settings</span>
                </button>
                <ActionButton type="submit" variant="save" size="sm">
                  Save All Settings
                </ActionButton>
              </div>
            </div>

            {/* Row 1: Fares, Hidden Commission & Auto-Block Limit */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Base Fare ({currencyCode})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={baseFare}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setBaseFare(e.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-extrabold text-slate-900 bg-slate-50 focus:bg-white focus:border-orange-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Per KM Rate ({currencyCode})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={perKmRate}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setPerKmRate(e.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-extrabold text-slate-900 bg-slate-50 focus:bg-white focus:border-orange-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Min Charge ({currencyCode})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={minCharge}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setMinCharge(e.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-extrabold text-slate-900 bg-slate-50 focus:bg-white focus:border-orange-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Max Charge ({currencyCode})
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={maxCharge}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setMaxCharge(e.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-extrabold text-slate-900 bg-slate-50 focus:bg-white focus:border-orange-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Commission Type
                </label>
                <select
                  value={commissionType}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setCommissionType(e.target.value as DeliveryCommissionMode);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-extrabold text-slate-900 bg-amber-50 focus:bg-white focus:border-orange-500 outline-none"
                >
                  <option value="percentage">% Percentage</option>
                  <option value="fixed">Fixed ({currencyCode})</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {commissionType === 'percentage' ? 'Commission (%)' : `Fixed (${currencyCode})`}
                </label>
                <input
                  type="number"
                  min={0}
                  max={commissionType === 'percentage' ? 95 : undefined}
                  step="0.5"
                  value={commissionValue}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setCommissionValue(e.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-extrabold text-slate-900 bg-amber-50 focus:bg-white focus:border-orange-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-rose-700 mb-1">
                  Auto-Block Limit ({currencyCode})
                </label>
                <input
                  type="number"
                  min={0}
                  step="10"
                  value={cashLimit}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setCashLimit(e.target.value);
                  }}
                  className="w-full rounded-xl border-2 border-rose-300 px-3 py-2 text-xs font-black text-rose-900 bg-rose-50 focus:bg-white focus:border-rose-500 outline-none"
                />
              </div>
            </div>

            {/* Row 2: Incentive Settings */}
            <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-amber-600">
                    emoji_events
                  </span>
                  <span>Delivery &gt; Incentive / Bonus Settings</span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-indigo-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rainModeActive}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setRainModeActive(e.target.checked);
                    }}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>Rain Mode Bonus Active (+{nightRainBonusPerOrder} {currencyCode}/order)</span>
                </label>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Daily Orders Target
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={dailyTargetOrders}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setDailyTargetOrders(e.target.value);
                    }}
                    className="w-full rounded-lg border border-amber-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Daily Bonus ({currencyCode})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={dailyTargetBonus}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setDailyTargetBonus(e.target.value);
                    }}
                    className="w-full rounded-lg border border-amber-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Weekly Orders Target
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={weeklyTargetOrders}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setWeeklyTargetOrders(e.target.value);
                    }}
                    className="w-full rounded-lg border border-amber-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Weekly Bonus ({currencyCode})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={weeklyTargetBonus}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setWeeklyTargetBonus(e.target.value);
                    }}
                    className="w-full rounded-lg border border-amber-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Rain / Night 10PM–2AM ({currencyCode})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={nightRainBonusPerOrder}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setNightRainBonusPerOrder(e.target.value);
                    }}
                    className="w-full rounded-lg border border-amber-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Weekend Bonus Sat–Sun ({currencyCode})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={weekendBonusPerOrder}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setWeekendBonusPerOrder(e.target.value);
                    }}
                    className="w-full rounded-lg border border-amber-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Row 3: Penalties, Geofence Fraud Protection & SOS Hotline */}
            <div className="rounded-xl bg-rose-50/60 border border-rose-200 p-3 space-y-2.5">
              <div className="text-xs font-black text-rose-950 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-rose-600">
                  gavel
                </span>
                <span>Penalties, Fraud Geofence Limit, Rating Alert &amp; Emergency SOS Number</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Reject Order Fine ({currencyCode})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={rejectOrderFine}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setRejectOrderFine(e.target.value);
                    }}
                    className="w-full rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Cancel Accepted Fine ({currencyCode})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={cancelAcceptedOrderFine}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setCancelAcceptedOrderFine(e.target.value);
                    }}
                    className="w-full rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Late Delivery Fine ({currencyCode})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={lateDeliveryFine}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setLateDeliveryFine(e.target.value);
                    }}
                    className="w-full rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Late After (Mins)
                  </label>
                  <input
                    type="number"
                    min={5}
                    value={lateThresholdMinutes}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setLateThresholdMinutes(e.target.value);
                    }}
                    className="w-full rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Geofence Limit (Meters)
                  </label>
                  <input
                    type="number"
                    min={25}
                    step="25"
                    value={geofenceRadiusMeters}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setGeofenceRadiusMeters(e.target.value);
                    }}
                    className="w-full rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Low Rating Alert (&lt; ★)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={4.9}
                    step="0.1"
                    value={lowRatingThreshold}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setLowRatingThreshold(e.target.value);
                    }}
                    className="w-full rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Emergency Contact Number
                  </label>
                  <input
                    type="tel"
                    placeholder="+971 50 999 0000"
                    value={emergencyPhone}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setEmergencyPhoneError('');
                      setEmergencyPhoneSavedMsg('');
                      setEmergencyPhone(e.target.value);
                    }}
                    className="w-full rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
              </div>
            </div>
            {/* Row 4: Delivery > Batch Settings (Ek Rider, Ek Saath 2-3 Orders) */}
            <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-black text-indigo-950 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-indigo-600">
                    layers
                  </span>
                  <span>Delivery &gt; Batch Settings (Batch Delivery + Smart Route)</span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer px-3 py-1 rounded-lg bg-white border border-indigo-300">
                  <input
                    type="checkbox"
                    checked={batchEnabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setBatchEnabled(next);
                      updateDeliveryAdminSettings({ batchEnabled: next });
                      onNotify(
                        next
                          ? `Batch Delivery turned ON (Max ${maxBatchOrders || 3} orders within ${maxBatchDistanceKm || 5} KM).`
                          : 'Batch Delivery turned OFF (Riders now receive 1 order at a time).'
                      );
                    }}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span className={batchEnabled ? 'text-emerald-700' : 'text-rose-700'}>
                    Batch Delivery: {batchEnabled ? 'ON (2–4 Orders)' : 'OFF (1 Order at a time)'}
                  </span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Max Orders in 1 Batch
                  </label>
                  <select
                    value={maxBatchOrders}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMaxBatchOrders(val);
                      updateDeliveryAdminSettings({ maxBatchOrders: Number(val) || 3 });
                      onNotify(`Max Orders in 1 Batch updated to ${val}.`);
                    }}
                    className="w-full rounded-lg border border-indigo-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  >
                    <option value="2">2 Orders</option>
                    <option value="3">3 Orders (Default)</option>
                    <option value="4">4 Orders</option>
                    <option value="5">5 Orders</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Max Batch Distance (KM)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    step="0.5"
                    value={maxBatchDistanceKm}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setMaxBatchDistanceKm(e.target.value);
                    }}
                    onBlur={() => {
                      const dist = Math.max(0.5, Number(maxBatchDistanceKm) || 5);
                      updateDeliveryAdminSettings({ maxBatchDistanceKm: dist });
                    }}
                    className="w-full rounded-lg border border-indigo-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  />
                </div>
                <div className="rounded-lg bg-white/80 border border-indigo-200 px-3 py-1.5 text-[11px] font-semibold text-indigo-950 flex items-center">
                  {batchEnabled
                    ? `Same-area orders within ${maxBatchDistanceKm || 5} KM auto-batch up to ${maxBatchOrders || 3} orders per Rider.`
                    : 'Batch is OFF: each Rider gets strictly 1 order at a time.'}
                </div>
              </div>
            </div>
          </form>

          {/* 2. Live Map of All Online Riders + Blinking Red SOS Pins + Admin Smart Route */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    pendingSosAlerts.length > 0 ? 'bg-rose-600' : 'bg-emerald-500'
                  }`}
                />
                <h4 className="text-sm font-extrabold text-slate-950">
                  Live Map of Online Delivery Boys ({onlineRiderPins.length} Pins
                  {pendingSosAlerts.length > 0 ? ` · ${pendingSosAlerts.length} SOS BLINKING` : ''}
                  {selectedSmartRoute ? ` · Smart Route Active` : ''})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowLiveMap((v) => !v)}
                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-800 cursor-pointer"
              >
                {showLiveMap ? 'Hide Map' : 'Show Live Map'}
              </button>
            </div>

            {showLiveMap && (
              <>
                <AdminSectionErrorBoundary sectionTitle="Live Rider Map">
                  <MultiPinServiceMapCard
                    apiKey={mapsConfig.apiKey}
                    quotaExceeded={mapsConfig.quotaExceeded}
                    title={
                      selectedSmartRoute
                        ? `Live Riders & ${selectedSmartRoute.riderName}'s ${selectedSmartRoute.summaryLabel}`
                        : `Online Riders & SOS Markers (${onlineRiderPins.length})`
                    }
                    pins={liveMapPinsWithRoute}
                    centerCoords={mapCenter}
                    heightClass="h-72"
                    selectedPinId={selectedMapPinId}
                    polylines={
                      selectedSmartRoute && selectedSmartRoute.polyline.length >= 2
                        ? [
                            {
                              path: selectedSmartRoute.polyline,
                              color: '#2563eb',
                              weight: 5,
                              opacity: 0.9,
                            },
                          ]
                        : undefined
                    }
                    fitBoundsPoints={
                      selectedSmartRoute && selectedSmartRoute.polyline.length >= 2
                        ? selectedSmartRoute.polyline
                        : null
                    }
                    directionsUrl={selectedSmartRoute?.googleMapsUrl}
                    directionsLabel={selectedSmartRoute ? 'Start Navigation' : 'Open in Google Maps'}
                    onSelectPin={(pin) => {
                      setSelectedMapPinId(pin.id);
                      if (activeRiderRoutes.some((r) => r.riderId === pin.id)) {
                        setSelectedRouteRiderId(pin.id);
                      }
                    }}
                  />
                </AdminSectionErrorBoundary>

                {activeRiderRoutes.length > 0 && selectedSmartRoute && (
                  <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-black text-sky-950">Rider Smart Route:</span>
                        {activeRiderRoutes.map((r) => (
                          <button
                            key={`route-rider-${r.riderId}`}
                            type="button"
                            onClick={() => {
                              setSelectedRouteRiderId(r.riderId);
                              setSelectedMapPinId(r.riderId);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                              selectedSmartRoute.riderId === r.riderId
                                ? 'bg-sky-600 border-sky-700 text-white'
                                : 'bg-white border-sky-300 text-sky-900 hover:bg-sky-100'
                            }`}
                          >
                            🛵 {r.riderName} ({r.totalDistanceKm} KM · {r.estimatedMinutes}m)
                          </button>
                        ))}
                      </div>
                      <a
                        href={selectedSmartRoute.googleMapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-black inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[14px]">navigation</span>
                        <span>Open Smart Route in Maps</span>
                      </a>
                    </div>
                    <div className="font-extrabold text-slate-900">
                      {selectedSmartRoute.summaryLabel}
                      {selectedSmartRoute.nextStop
                        ? ` · Next Stop: ${selectedSmartRoute.nextStop.label} - ${selectedSmartRoute.nextStop.distanceFromPrevKm} KM away`
                        : ''}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {selectedSmartRoute.remainingStops.map((stop, idx) => (
                        <React.Fragment key={`adm-stop-${stop.id}`}>
                          <span
                            className={`px-2 py-0.5 rounded font-bold border ${
                              idx === 0
                                ? 'bg-orange-100 border-orange-400 text-orange-950'
                                : stop.kind === 'pickup'
                                  ? 'bg-white border-sky-300 text-sky-900'
                                  : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            }`}
                          >
                            {stop.shortCode}: {stop.kind === 'pickup' ? 'Pickup' : 'Drop'} {stop.label} (
                            {stop.distanceFromPrevKm} KM)
                          </span>
                          {idx < selectedSmartRoute.remainingStops.length - 1 && (
                            <span className="text-slate-400 font-black">→</span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* 3. All Delivery Boys List */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="text-sm sm:text-base font-extrabold text-slate-950">
                Registered Delivery Boys ({filteredRiders.length})
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={riderSearch}
                  onChange={(e) => setRiderSearch(e.target.value)}
                  placeholder="Search rider name, ID, mobile, city..."
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-900 w-56 focus:border-orange-500 outline-none"
                />
                {(['all', 'online', 'pending', 'low_rated', 'blocked'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setRiderFilter(f)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold capitalize cursor-pointer border ${
                      riderFilter === f
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {f === 'low_rated' ? `Low Rated (${lowRatedRidersCount})` : f}
                  </button>
                ))}
              </div>
            </div>

            {filteredRiders.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs font-semibold text-slate-500">
                No Delivery Boys match this filter yet.
              </div>
            ) : (
              <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredRiders
                  .slice(
                    (ridersPage - 1) * RIDERS_PAGE_SIZE,
                    ridersPage * RIDERS_PAGE_SIZE
                  )
                  .map((rider) => {
                  const wallet = deliveryStore.wallets[rider.id];
                  const due = wallet?.companyDue ?? 0;
                  const earning = wallet?.myEarning ?? 0;
                  const avgRating = rider.averageRating ?? 5;
                  const ratingCount = rider.ratingCount ?? 0;
                  const isLowRated = ratingCount > 0 && avgRating < lowThreshold;
                  const isAutoBlocked =
                    rider.isAutoBlocked ||
                    rider.approvalStatus === 'blocked' ||
                    Boolean(wallet?.isBlocked) ||
                    (deliveryStore.settings.cashLimit > 0 &&
                      due >= deliveryStore.settings.cashLimit);

                  const rMeta = resolveCountryMeta({
                    countryCode: rider.countryCode,
                    city: rider.city,
                    area: rider.area,
                    mobile: rider.mobile,
                  });
                  const formattedRiderPhone = formatPhoneWithCountryCode(rider.mobile, rMeta.code);

                  return (
                    <div
                      key={rider.id}
                      className={`rounded-xl border p-3.5 space-y-2.5 ${
                        isAutoBlocked
                          ? 'bg-rose-50/70 border-rose-300'
                          : isLowRated
                            ? 'bg-amber-50/70 border-amber-300'
                            : 'bg-slate-50/60 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <ResilientImage
                            src={rider.photoUrl}
                            alt={rider.name}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-300 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-extrabold text-slate-950 truncate">
                                {rider.name}
                              </span>
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-800 shrink-0">
                                <CountryFlagBadge
                                  code={rMeta.code}
                                  flag={rMeta.flag}
                                  name={rMeta.name}
                                  size={14}
                                />
                                <span>{rMeta.code} ({rMeta.dialCode}) · {rMeta.currency}</span>
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                                  isLowRated
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                ★ {avgRating.toFixed(1)} ({ratingCount})
                              </span>
                              {isLowRated && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 border border-rose-400 text-rose-800 text-[10px] font-black uppercase">
                                  Low Rated Rider
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                              <span className="px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 font-mono text-[10px] font-black">
                                {
                                  resolvePartnerIdAccountInfo({
                                    partnerId: rider.id,
                                    idAccountNumber: rider.idAccountNumber,
                                    idNumber: rider.idNumber,
                                    serviceId: 'delivery',
                                    countryCode: rMeta.code,
                                  }).idAccountNumber
                                }
                              </span>
                              <span>Partner ID: <span className="font-mono">{rider.id}</span></span>
                              <span>· ID Card: <span className="font-mono">{rider.idNumber || '—'}</span></span>
                              <span>· <span className="font-mono">{formattedRiderPhone}</span></span>
                            </div>
                            <div className="text-[11px] font-semibold text-slate-500 truncate">
                              {rMeta.name} · {rider.city}
                              {rider.area ? `, ${rider.area}` : ''} · {rider.vehicleType}
                              {rider.plateNumber ? ` (${rider.plateNumber})` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              rider.approvalStatus === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : rider.approvalStatus === 'pending'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {rider.approvalStatus}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              isAutoBlocked
                                ? 'bg-rose-600 text-white'
                                : rider.isOnline
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-300 text-slate-800'
                            }`}
                          >
                            {rider.approvalStatus === 'blocked'
                              ? 'BLOCKED (ADMIN)'
                              : isAutoBlocked
                                ? 'AUTO-BLOCKED (DUE)'
                                : rider.isOnline
                                  ? 'ONLINE'
                                  : 'OFFLINE'}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-[11px] bg-white rounded-lg border border-slate-200 p-2">
                        <div>
                          <div className="text-slate-500 font-semibold">Cash in Hand</div>
                          <div className="font-black text-slate-900">
                            {formatAmountForCountry(wallet?.cashInHand ?? 0, rMeta.currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500 font-semibold">Earning</div>
                          <div className="font-black text-emerald-700">
                            {formatAmountForCountry(earning, rMeta.currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500 font-semibold">Bonus</div>
                          <div className="font-black text-amber-700">
                            {formatAmountForCountry(wallet?.totalBonus ?? 0, rMeta.currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500 font-semibold">Due</div>
                          <div className={`font-black ${due > 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                            {formatAmountForCountry(due, rMeta.currency)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectRiderId(rider.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#050d25] hover:bg-slate-800 text-white text-[11px] font-extrabold cursor-pointer"
                          >
                            Duty &amp; Profile
                          </button>
                          {rider.approvalStatus !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeliveryRiderAdminApproval(rider.id, 'approved');
                                onNotify(`${rider.name} approved / unblocked as Delivery Boy`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer"
                            >
                              {rider.approvalStatus === 'blocked' ? 'Unblock Rider' : 'Approve'}
                            </button>
                          )}
                          {rider.approvalStatus !== 'blocked' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeliveryRiderAdminApproval(rider.id, 'blocked');
                                onNotify(`${rider.name} blocked by Admin`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer"
                            >
                              Block Rider
                            </button>
                          )}
                          {rider.approvalStatus === 'approved' && !isAutoBlocked && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = toggleDeliveryRiderOnline(rider.id, !rider.isOnline);
                                if (!res.ok && res.error) {
                                  onNotify(res.error);
                                } else {
                                  onNotify(
                                    `${rider.name} switched ${!rider.isOnline ? 'ONLINE' : 'OFFLINE'}`
                                  );
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-extrabold cursor-pointer"
                            >
                              {rider.isOnline ? 'Set Offline' : 'Set Online'}
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onJumpToTab?.('delivery-cash')}
                          className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-900 text-[11px] font-bold cursor-pointer"
                        >
                          Cash Settlement →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {filteredRiders.length > RIDERS_PAGE_SIZE && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="font-semibold text-slate-600">
                    Showing {(ridersPage - 1) * RIDERS_PAGE_SIZE + 1}–
                    {Math.min(ridersPage * RIDERS_PAGE_SIZE, filteredRiders.length)} of{' '}
                    {filteredRiders.length} riders
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={ridersPage <= 1}
                      onClick={() => setRidersPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
                    >
                      Prev
                    </button>
                    <span className="px-2 font-extrabold text-slate-800">
                      Page {ridersPage} / {Math.ceil(filteredRiders.length / RIDERS_PAGE_SIZE)}
                    </span>
                    <button
                      type="button"
                      disabled={ridersPage * RIDERS_PAGE_SIZE >= filteredRiders.length}
                      onClick={() =>
                        setRidersPage((p) =>
                          Math.min(Math.ceil(filteredRiders.length / RIDERS_PAGE_SIZE), p + 1)
                        )
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
              </>
            )}
          </div>

          {/* 3b. Fraud / Fake GPS & Geofence Alerts Panel */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-rose-600 text-[18px]">
                    wrong_location
                  </span>
                  <span>Fake GPS &amp; Geofence Fraud Protection Alerts ({filteredFraudAlerts.length})</span>
                </h4>
                <p className="text-xs text-slate-600">
                  Automatic alerts when a Rider tries fake GPS or attempts Pickup/Delivery outside{' '}
                  {deliveryStore.settings.geofenceRadiusMeters}m.
                </p>
              </div>
            </div>
            {filteredFraudAlerts.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-500">
                No fake GPS or geofence violation attempts detected.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto text-xs">
                {filteredFraudAlerts.slice(0, 30).map((f) => (
                  <div key={f.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-black uppercase mr-2">
                        {f.type.replace('_', ' ')}
                      </span>
                      <span className="font-extrabold text-slate-950">{f.riderName}</span> ·{' '}
                      <span className="text-rose-700 font-semibold">{f.message}</span>
                    </div>
                    <span className="text-[11px] text-slate-500">{f.createdAt}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. All Delivery Orders (EATS + MART + MARKETPLACE) with Assigned Rider & Batching */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm sm:text-base font-extrabold text-slate-950">
                  All Delivery Orders — EATS, MART &amp; Marketplace ({deliveryOrders.length})
                </h4>
                <p className="text-xs text-slate-600">
                  Orders auto-batch when Batch Delivery is ON, or select 2–{deliveryStore.settings.maxBatchOrders} orders below to batch to 1 Rider.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const res = autoBatchSameAreaOrders(effectiveCountryFilter);
                    if (!res.ok) {
                      onNotify(res.error || 'Could not auto-batch orders.');
                      return;
                    }
                    onNotify(
                      `Auto-Batched ${res.batch?.orderIds.length} orders to ${res.batch?.riderName} (${res.batch?.totalDistanceKm} KM)`
                    );
                  }}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  Auto-Batch Same Area
                </button>
              </div>
            </div>

            {/* Active Batches Summary Strip */}
            {Object.values(deliveryStore.batches).some(
              (b) =>
                b.status === 'active' &&
                (effectiveCountryFilter === 'ALL' || isSameCountry(b.countryCode, effectiveCountryFilter))
            ) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {Object.values(deliveryStore.batches)
                  .filter(
                    (b) =>
                      b.status === 'active' &&
                      (effectiveCountryFilter === 'ALL' ||
                        isSameCountry(b.countryCode, effectiveCountryFilter))
                  )
                  .map((b) => {
                    const bOrders = b.orderIds
                      .map((oid) => deliveryStore.dispatchOrders[oid])
                      .filter(Boolean);
                    const pickedCount = bOrders.filter(
                      (o) =>
                        o.stage === 'picked_up' ||
                        o.stage === 'out_for_delivery' ||
                        o.stage === 'delivered'
                    ).length;
                    const doneCount = bOrders.filter((o) => o.stage === 'delivered').length;
                    return (
                      <div
                        key={`adm-batch-${b.id}`}
                        className="rounded-xl bg-indigo-50/80 border border-indigo-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-black text-indigo-950 truncate">
                            Batch #{b.id.slice(-4)} · 🛵 {b.riderName} ({b.orderIds.length} Orders)
                          </div>
                          <div className="text-[11px] font-semibold text-indigo-800">
                            Picked Up {pickedCount}/{b.orderIds.length} · Delivered {doneCount}/{b.orderIds.length} · {b.totalDistanceKm} KM ({b.estimatedMinutes} Mins)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRouteRiderId(b.riderId);
                            setSelectedMapPinId(b.riderId);
                            setShowLiveMap(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                        >
                          View Smart Route
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}

            {selectedBatchOrderIds.length > 0 && (
              <div className="rounded-xl bg-indigo-50 border border-indigo-300 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-extrabold text-indigo-950">
                  Selected {selectedBatchOrderIds.length} order(s) for Batch Assignment
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedBatchRiderId}
                    onChange={(e) => setSelectedBatchRiderId(e.target.value)}
                    className="rounded-lg border border-indigo-300 px-2.5 py-1.5 text-xs font-extrabold bg-white"
                  >
                    {eligibleBatchRiders.map((r) => (
                      <option key={`br-${r.id}`} value={r.id}>
                        {r.name} ({r.isOnline ? 'Online' : 'Offline'} · {r.city})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={selectedBatchOrderIds.length < 2 || !selectedBatchRiderId}
                    onClick={() => {
                      const res = assignBatchOrdersToRider({
                        orderIds: selectedBatchOrderIds,
                        riderId: selectedBatchRiderId,
                      });
                      if (!res.ok) {
                        onNotify(res.error || 'Batch assignment failed.');
                        return;
                      }
                      setSelectedBatchOrderIds([]);
                      onNotify(
                        `Batch #${res.batch?.id} assigned (${res.batch?.orderIds.length} orders) · ${res.routePlan?.summaryLabel}`
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Assign as Batch ({selectedBatchOrderIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedBatchOrderIds([])}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Pending / Unassigned Delivery Orders — Admin Manual Assignment */}
            {deliveryOrders.some(
              (o) => o.dispatchStage === 'awaiting_store' && !o.assignedRiderId
            ) && (
              <div className="rounded-xl bg-rose-50 border-2 border-rose-300 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black text-rose-950">
                    <span className="material-symbols-outlined text-rose-600 text-[18px]">
                      pending_actions
                    </span>
                    <span>
                      Pending Orders — Waiting / Manual Rider Assign (
                      {
                        deliveryOrders.filter(
                          (o) => o.dispatchStage === 'awaiting_store' && !o.assignedRiderId
                        ).length
                      }
                      )
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-rose-700">
                    Assign directly to any approved Rider if rejected or no Rider accepted
                  </span>
                </div>
                <div className="space-y-2">
                  {deliveryOrders
                    .filter((o) => o.dispatchStage === 'awaiting_store' && !o.assignedRiderId)
                    .map((ord) => {
                      const chosenRiderId =
                        manualAssignRiderMap[ord.id] || eligibleBatchRiders[0]?.id || '';
                      const oMeta = resolveCountryMeta({
                        countryCode: ord.countryCode,
                        phone: ord.customerPhone,
                        address: ord.customerAddress,
                      });
                      return (
                        <div
                          key={`pend-adm-${ord.id}`}
                          className="rounded-xl bg-white border border-rose-200 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-black text-slate-950">#{ord.id}</span>
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-800">
                                <CountryFlagBadge code={oMeta.code} flag={oMeta.flag} name={oMeta.name} size={12} />
                                <span>{oMeta.code} · {oMeta.currency}</span>
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-black uppercase">
                                {ord.sourceServiceId}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-black">
                                {ord.needsAdminManualAssign
                                  ? 'No Rider Accepted — Admin Assign'
                                  : ord.offeredRiderId
                                    ? '30s Offer Active'
                                    : 'Pending Rider'}
                              </span>
                            </div>
                            <div className="font-bold text-slate-900 truncate">
                              {ord.storeName} → {ord.customerName} ({ord.customerAddress})
                            </div>
                            <div className="text-[11px] text-slate-600">
                              Total: <strong>{formatAmountForCountry(ord.amount, oMeta.currency)}</strong> · {ord.distanceKm} KM · {ord.paymentMethod}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <select
                              value={chosenRiderId}
                              onChange={(e) =>
                                setManualAssignRiderMap((prev) => ({
                                  ...prev,
                                  [ord.id]: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-extrabold text-slate-900"
                            >
                              {eligibleBatchRiders.length === 0 ? (
                                <option value="">No approved Rider</option>
                              ) : (
                                eligibleBatchRiders.map((r) => (
                                  <option key={`ma-${ord.id}-${r.id}`} value={r.id}>
                                    {r.name} ({r.isOnline ? 'ONLINE' : 'Offline'} · {r.countryCode})
                                  </option>
                                ))
                              )}
                            </select>
                            <button
                              type="button"
                              disabled={!chosenRiderId}
                              onClick={() => {
                                const res = adminManualAssignDeliveryRider(ord.id, chosenRiderId);
                                if (!res.ok) {
                                  onNotify(res.error || 'Could not assign Rider.');
                                  return;
                                }
                                onNotify(`Order #${ord.id} manually assigned to ${res.rider?.name}!`);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-black cursor-pointer"
                            >
                              Assign to Rider
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {deliveryOrders.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs font-semibold text-slate-500">
                No EATS, MART, or Marketplace delivery orders recorded yet.
              </div>
            ) : (
              <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                      <th className="py-2 pr-2">Batch</th>
                      <th className="py-2 pr-3">Order &amp; Service</th>
                      <th className="py-2 pr-3">Store → Customer</th>
                      <th className="py-2 pr-3">Total / Fee</th>
                      <th className="py-2 pr-3">Payment</th>
                      <th className="py-2 pr-3">Assigned Rider</th>
                      <th className="py-2 text-right">Dispatch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {deliveryOrders
                      .slice(
                        (ordersPage - 1) * ORDERS_PAGE_SIZE,
                        ordersPage * ORDERS_PAGE_SIZE
                      )
                      .map((ord) => {
                      const canSelectBatch =
                        ord.dispatchStage !== 'delivered' && ord.dispatchStage !== 'cancelled';
                      const isChecked = selectedBatchOrderIds.includes(ord.id);
                      const oMeta = resolveCountryMeta({
                        countryCode: ord.countryCode,
                        phone: ord.customerPhone,
                        address: ord.customerAddress,
                      });
                      return (
                        <tr key={ord.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-2">
                            {canSelectBatch ? (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() =>
                                  setSelectedBatchOrderIds((prev) =>
                                    prev.includes(ord.id)
                                      ? prev.filter((id) => id !== ord.id)
                                      : prev.length < (deliveryStore.settings.maxBatchOrders || 3)
                                        ? [...prev, ord.id]
                                        : prev
                                  )
                                }
                                className="w-4 h-4 accent-indigo-600 cursor-pointer"
                                title="Select order for Batch Delivery"
                              />
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-extrabold text-slate-950 flex items-center gap-1.5">
                              <span>#{ord.id}</span>
                              <span className="inline-flex items-center gap-1 px-1 py-0.5 rounded bg-slate-100 border border-slate-200 text-[9.5px] font-black text-slate-800">
                                <CountryFlagBadge code={oMeta.code} flag={oMeta.flag} name={oMeta.name} size={11} />
                                <span>{oMeta.code} · {oMeta.currency}</span>
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1 mt-0.5">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                                  ord.sourceServiceId === 'eats'
                                    ? 'bg-orange-100 text-orange-800'
                                    : ord.sourceServiceId === 'mart'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-indigo-100 text-indigo-800'
                                }`}
                              >
                                {ord.sourceServiceId}
                              </span>
                              {ord.batchId && (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 text-[10px] font-black">
                                  Batch #{ord.batchId.slice(-4)}
                                  {ord.batchSequence ? ` · #${ord.batchSequence}` : ''}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 max-w-[240px]">
                            <div className="font-bold text-slate-900 truncate">{ord.storeName}</div>
                            <div className="text-[11px] text-slate-600 truncate">
                              → {ord.customerName} ({ord.customerAddress})
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <div className="font-extrabold text-slate-950">
                              {formatAmountForCountry(ord.amount, oMeta.currency)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Delivery: {formatAmountForCountry(ord.deliveryCharge, oMeta.currency)} ({ord.distanceKm} km)
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[11px]">
                              {ord.paymentMethod}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3">
                            {ord.assignedRiderId ? (
                              <div>
                                <div className="font-extrabold text-emerald-800">
                                  🛵 {ord.assignedRiderName}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {ord.dispatchStage.replace(/_/g, ' ')}
                                </div>
                              </div>
                            ) : (
                              <div>
                                <div className="text-[11px] font-bold text-rose-700">
                                  {ord.assignedRiderName || 'Pending Rider'}
                                </div>
                                <div className="text-[10px] text-amber-700 font-semibold">
                                  {ord.needsAdminManualAssign ? 'Needs Manual Assign' : 'Offering / Waiting'}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 text-right">
                            {ord.dispatchStage !== 'delivered' && ord.dispatchStage !== 'cancelled' && (
                              <div className="inline-flex items-center gap-1.5">
                                {eligibleBatchRiders.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const targetId =
                                        manualAssignRiderMap[ord.id] || eligibleBatchRiders[0]?.id;
                                      if (!targetId) return;
                                      const res = adminManualAssignDeliveryRider(ord.id, targetId);
                                      if (res.ok) {
                                        onNotify(`#${ord.id} assigned to ${res.rider?.name}`);
                                      } else if (res.error) {
                                        onNotify(res.error);
                                      }
                                    }}
                                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                                  >
                                    Manual Assign
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleManualDispatchOrder(ord)}
                                  className="px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                                >
                                  {ord.assignedRiderId ? 'Re-Dispatch' : 'Send Offer'}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {deliveryOrders.length > ORDERS_PAGE_SIZE && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="font-semibold text-slate-600">
                    Showing {(ordersPage - 1) * ORDERS_PAGE_SIZE + 1}–
                    {Math.min(ordersPage * ORDERS_PAGE_SIZE, deliveryOrders.length)} of{' '}
                    {deliveryOrders.length} orders
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={ordersPage <= 1}
                      onClick={() => setOrdersPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
                    >
                      Prev
                    </button>
                    <span className="px-2 font-extrabold text-slate-800">
                      Page {ordersPage} / {Math.ceil(deliveryOrders.length / ORDERS_PAGE_SIZE)}
                    </span>
                    <button
                      type="button"
                      disabled={ordersPage * ORDERS_PAGE_SIZE >= deliveryOrders.length}
                      onClick={() =>
                        setOrdersPage((p) =>
                          Math.min(Math.ceil(deliveryOrders.length / ORDERS_PAGE_SIZE), p + 1)
                        )
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
              </>
            )}
          </div>
        </div>
      )}

      {/* SECTION B: CASH COLLECTION & SETTLEMENT */}
      {section === 'delivery-cash' && (
        <div className="space-y-4">
          {/* 1. Cash KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4">
              <div className="text-[11px] font-extrabold uppercase text-amber-800">
                Pending Receipts to Approve
              </div>
              <div className="text-2xl font-black text-amber-950 mt-1">
                {cashMetrics.pendingReceiptsCount}
              </div>
            </div>
            <div className="rounded-2xl bg-rose-50 border border-rose-300 p-4">
              <div className="text-[11px] font-extrabold uppercase text-rose-800">
                Total Due from All Riders
              </div>
              <div className="text-lg sm:text-xl font-black text-rose-700 mt-1">
                {cashMetrics.dueSummary}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-4">
              <div className="text-[11px] font-extrabold uppercase text-slate-600">
                Total Cash Collected
              </div>
              <div className="text-lg sm:text-xl font-black text-slate-950 mt-1">
                {cashMetrics.collectedSummary}
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-50 border border-emerald-300 p-4">
              <div className="text-[11px] font-extrabold uppercase text-emerald-800">
                Total Received by Company
              </div>
              <div className="text-lg sm:text-xl font-black text-emerald-800 mt-1">
                {cashMetrics.receivedSummary}
              </div>
            </div>
          </div>

          {/* 2. Pending Deposit Receipts Approval Queue */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm sm:text-base font-extrabold text-slate-950">
                  Rider Deposit Receipts Approval ({filteredReceipts.length})
                </h4>
                <p className="text-xs text-slate-600">
                  Approve Bank Transfer or Cash Deposit receipts to clear Rider Due and auto-unblock Riders.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['Pending', 'Approved', 'Rejected', 'all'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setReceiptFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                      receiptFilter === st
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                  >
                    {st === 'all' ? 'All' : st}
                  </button>
                ))}
              </div>
            </div>

            {filteredReceipts.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs font-semibold text-slate-500">
                No {receiptFilter === 'all' ? '' : receiptFilter.toLowerCase()} rider deposit receipts right now.
              </div>
            ) : (
              <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredReceipts
                  .slice(
                    (receiptsPage - 1) * RECEIPTS_PAGE_SIZE,
                    receiptsPage * RECEIPTS_PAGE_SIZE
                  )
                  .map((rec) => {
                  const recRider = allRiders.find((r) => r.id === rec.riderId);
                  const recMeta = resolveCountryMeta({
                    countryCode: recRider?.countryCode,
                    city: recRider?.city,
                    mobile: recRider?.mobile,
                  });
                  return (
                  <div
                    key={rec.id}
                    className={`rounded-xl border p-3.5 flex gap-3 ${
                      rec.status === 'Pending'
                        ? 'bg-amber-50/70 border-amber-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxReceipt({
                          photoUrl: rec.receiptPhotoUrl,
                          title: `${rec.riderName} — ${formatAmountForCountry(rec.amount, recMeta.currency)}`,
                          subtitle: `${recMeta.code} (${recMeta.currency}) · ${rec.paymentMethod} · ${rec.bankAccountLabel || 'Company Account'} · ${rec.createdAt}`,
                        })
                      }
                      className="w-20 h-20 rounded-xl overflow-hidden border border-slate-300 shrink-0 cursor-pointer bg-white"
                      title="Click to zoom receipt"
                    >
                      <ResilientImage
                        src={rec.receiptPhotoUrl}
                        alt={`Receipt ${rec.id}`}
                        className="w-full h-full object-cover"
                      />
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-extrabold text-slate-950 truncate">
                            {rec.riderName}
                          </span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-800 shrink-0">
                            <CountryFlagBadge code={recMeta.code} flag={recMeta.flag} name={recMeta.name} size={11} />
                            <span>{recMeta.code} · {recMeta.currency}</span>
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            rec.status === 'Pending'
                              ? 'bg-amber-200 text-amber-950'
                              : rec.status === 'Approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </div>
                      <div className="text-sm font-black text-emerald-700">
                        {formatAmountForCountry(rec.amount, recMeta.currency)}{' '}
                        <span className="text-[11px] font-bold text-slate-600">
                          · {rec.paymentMethod}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        {rec.bankAccountLabel || 'Company Bank'} · {rec.createdAt}
                      </div>
                      {rec.note && (
                        <div className="text-[11px] text-slate-500 truncate">{rec.note}</div>
                      )}
                      {rec.status === 'Pending' && (
                        <div className="flex flex-wrap gap-2 pt-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const res = approveRiderDepositReceipt(rec.id, adminName);
                              if (!res.ok) {
                                onNotify(res.error || 'Could not approve receipt');
                                return;
                              }
                              onNotify(
                                `Approved ${formatAmountForCountry(rec.amount, recMeta.currency)} receipt for ${rec.riderName} — Due updated`
                              );
                            }}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer"
                          >
                            Approve Receipt
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectReceiptTarget(rec);
                              setRejectReceiptReason('');
                            }}
                            className="px-3 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[11px] font-extrabold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
              {filteredReceipts.length > RECEIPTS_PAGE_SIZE && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="font-semibold text-slate-600">
                    Showing {(receiptsPage - 1) * RECEIPTS_PAGE_SIZE + 1}–
                    {Math.min(receiptsPage * RECEIPTS_PAGE_SIZE, filteredReceipts.length)} of{' '}
                    {filteredReceipts.length} receipts
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={receiptsPage <= 1}
                      onClick={() => setReceiptsPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
                    >
                      Prev
                    </button>
                    <span className="px-2 font-extrabold text-slate-800">
                      Page {receiptsPage} / {Math.ceil(filteredReceipts.length / RECEIPTS_PAGE_SIZE)}
                    </span>
                    <button
                      type="button"
                      disabled={receiptsPage * RECEIPTS_PAGE_SIZE >= filteredReceipts.length}
                      onClick={() =>
                        setReceiptsPage((p) =>
                          Math.min(Math.ceil(filteredReceipts.length / RECEIPTS_PAGE_SIZE), p + 1)
                        )
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
              </>
            )}
          </div>

          {/* 3. Per-Rider Cash Summary & Manual Office "Cash Received" Button */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
            <h4 className="text-sm sm:text-base font-extrabold text-slate-950">
              Rider Cash Summary &amp; Office Cash Drop ({allRiders.length} Riders)
            </h4>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                    <th className="py-2 pr-3">Rider</th>
                    <th className="py-2 pr-3">Total Cash Collected</th>
                    <th className="py-2 pr-3">Rider Earning</th>
                    <th className="py-2 pr-3">Total Paid / Adj.</th>
                    <th className="py-2 pr-3">Total Due</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Office Cash Drop</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allRiders
                    .slice(
                      (cashRidersPage - 1) * CASH_RIDERS_PAGE_SIZE,
                      cashRidersPage * CASH_RIDERS_PAGE_SIZE
                    )
                    .map((rider) => {
                    const w = deliveryStore.wallets[rider.id];
                    const due = w?.companyDue ?? 0;
                    const collected = w?.totalCashCollected ?? 0;
                    const paidAndAdj =
                      (w?.totalPaidToCompany ?? 0) + (w?.totalAdjustedFromCard ?? 0);
                    const blocked =
                      rider.isAutoBlocked ||
                      Boolean(w?.isBlocked) ||
                      (deliveryStore.settings.cashLimit > 0 &&
                        due >= deliveryStore.settings.cashLimit);
                    const rMeta = resolveCountryMeta({
                      countryCode: rider.countryCode,
                      city: rider.city,
                      area: rider.area,
                      mobile: rider.mobile,
                    });
                    const formattedPhone = formatPhoneWithCountryCode(rider.mobile, rMeta.code);

                    return (
                      <tr key={rider.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5">
                            <ResilientImage
                              src={rider.photoUrl}
                              alt={rider.name}
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                            <div>
                              <div className="font-extrabold text-slate-950 flex items-center gap-1.5">
                                <span>{rider.name}</span>
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-800">
                                  <CountryFlagBadge code={rMeta.code} flag={rMeta.flag} name={rMeta.name} size={12} />
                                  <span>{rMeta.code} · {rMeta.currency}</span>
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                ID: {rider.idNumber || rider.id} · <span className="font-mono">{formattedPhone}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-slate-900">
                          {formatAmountForCountry(collected, rMeta.currency)}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-emerald-700">
                          {formatAmountForCountry(w?.myEarning ?? 0, rMeta.currency)}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-slate-700">
                          {formatAmountForCountry(paidAndAdj, rMeta.currency)}
                        </td>
                        <td
                          className={`py-2.5 pr-3 font-black ${
                            due > 0 ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {formatAmountForCountry(due, rMeta.currency)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              blocked
                                ? 'bg-rose-600 text-white'
                                : rider.isOnline
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {blocked
                              ? 'Blocked — Due Limit'
                              : rider.isOnline
                                ? 'Online'
                                : 'Offline'}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            disabled={due <= 0}
                            onClick={() => {
                              const res = markRiderCashReceivedAtOffice({
                                riderId: rider.id,
                                adminName,
                              });
                              onNotify(
                                `Cash Received (${formatAmountForCountry(res.clearedAmount, rMeta.currency)}) from ${rider.name} — Due is now 0`
                              );
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold ${
                              due > 0
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            Cash Received
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {allRiders.length > CASH_RIDERS_PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                <span className="font-semibold text-slate-600">
                  Showing {(cashRidersPage - 1) * CASH_RIDERS_PAGE_SIZE + 1}–
                  {Math.min(cashRidersPage * CASH_RIDERS_PAGE_SIZE, allRiders.length)} of{' '}
                  {allRiders.length} riders
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={cashRidersPage <= 1}
                    onClick={() => setCashRidersPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
                  >
                    Prev
                  </button>
                  <span className="px-2 font-extrabold text-slate-800">
                    Page {cashRidersPage} / {Math.ceil(allRiders.length / CASH_RIDERS_PAGE_SIZE)}
                  </span>
                  <button
                    type="button"
                    disabled={cashRidersPage * CASH_RIDERS_PAGE_SIZE >= allRiders.length}
                    onClick={() =>
                      setCashRidersPage((p) =>
                        Math.min(Math.ceil(allRiders.length / CASH_RIDERS_PAGE_SIZE), p + 1)
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 4. Full Cash & Settlement History */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
            <h4 className="text-sm sm:text-base font-extrabold text-slate-950">
              Full Cash &amp; Settlement History ({filteredLedger.length})
            </h4>

            {filteredLedger.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs font-semibold text-slate-500">
                No cash collection or settlement transactions recorded yet.
              </div>
            ) : (
              <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Order ID</th>
                      <th className="py-2 pr-3">Rider</th>
                      <th className="py-2 pr-3">Cash / Amount</th>
                      <th className="py-2 pr-3">Due Change</th>
                      <th className="py-2 pr-3">Payment Method</th>
                      <th className="py-2 pr-3">Receipt Photo</th>
                      <th className="py-2">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLedger
                      .slice(
                        (ledgerPage - 1) * LEDGER_PAGE_SIZE,
                        ledgerPage * LEDGER_PAGE_SIZE
                      )
                      .map((entry) => {
                        const lRider = allRiders.find((r) => r.id === entry.riderId);
                        const lMeta = resolveCountryMeta({
                          countryCode: lRider?.countryCode,
                          city: lRider?.city,
                          mobile: lRider?.mobile,
                        });
                        return (
                      <tr key={entry.id} className="hover:bg-slate-50">
                        <td className="py-2 pr-3 whitespace-nowrap text-slate-600">
                          {entry.createdAt}
                        </td>
                        <td className="py-2 pr-3 font-bold text-slate-900 whitespace-nowrap">
                          {entry.orderId ? `#${entry.orderId}` : '—'}
                        </td>
                        <td className="py-2 pr-3 font-bold text-slate-900">
                          <span>{entry.riderName}</span>
                          <span className="ml-1.5 inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-slate-100 border border-slate-200 text-[9.5px] font-black text-slate-700">
                            <CountryFlagBadge code={lMeta.code} flag={lMeta.flag} name={lMeta.name} size={10} />
                            <span>{lMeta.code}</span>
                          </span>
                        </td>
                        <td
                          className={`py-2 pr-3 font-extrabold whitespace-nowrap ${
                            entry.type === 'penalty_fine'
                              ? 'text-rose-700'
                              : entry.type === 'bonus_earned'
                                ? 'text-amber-700'
                                : 'text-slate-950'
                          }`}
                        >
                          {entry.type === 'penalty_fine' ? '-' : ''}
                          {formatAmountForCountry(entry.cashAmount || entry.riderEarning, lMeta.currency)}
                        </td>
                        <td
                          className={`py-2 pr-3 font-black whitespace-nowrap ${
                            entry.companyDueDelta > 0
                              ? 'text-rose-600'
                              : entry.companyDueDelta < 0
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {entry.companyDueDelta > 0
                            ? `+${formatAmountForCountry(entry.companyDueDelta, lMeta.currency)}`
                            : entry.companyDueDelta < 0
                              ? formatAmountForCountry(entry.companyDueDelta, lMeta.currency)
                              : '0'}
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                              entry.type === 'bonus_earned'
                                ? 'bg-amber-100 text-amber-900'
                                : entry.type === 'penalty_fine'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {entry.paymentMethod}
                          </span>
                        </td>
                        <td className="py-2 pr-3">
                          {entry.receiptPhotoUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxReceipt({
                                  photoUrl: entry.receiptPhotoUrl || '',
                                  title: `${entry.riderName} — ${formatAmountForCountry(entry.cashAmount, lMeta.currency)}`,
                                  subtitle: `${lMeta.code} (${lMeta.currency}) · ${entry.paymentMethod} · ${entry.createdAt}`,
                                })
                              }
                              className="w-10 h-10 rounded-lg overflow-hidden border border-slate-300 cursor-pointer"
                            >
                              <ResilientImage
                                src={entry.receiptPhotoUrl}
                                alt="Deposit receipt"
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2 text-slate-600 max-w-[260px] truncate">{entry.note}</td>
                      </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              {filteredLedger.length > LEDGER_PAGE_SIZE && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="font-semibold text-slate-600">
                    Showing {(ledgerPage - 1) * LEDGER_PAGE_SIZE + 1}–
                    {Math.min(ledgerPage * LEDGER_PAGE_SIZE, filteredLedger.length)} of{' '}
                    {filteredLedger.length} entries
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={ledgerPage <= 1}
                      onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
                    >
                      Prev
                    </button>
                    <span className="px-2 font-extrabold text-slate-800">
                      Page {ledgerPage} / {Math.ceil(filteredLedger.length / LEDGER_PAGE_SIZE)}
                    </span>
                    <button
                      type="button"
                      disabled={ledgerPage * LEDGER_PAGE_SIZE >= filteredLedger.length}
                      onClick={() =>
                        setLedgerPage((p) =>
                          Math.min(Math.ceil(filteredLedger.length / LEDGER_PAGE_SIZE), p + 1)
                        )
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
              </>
            )}
          </div>
        </div>
      )}

      {/* SECTION C: EMERGENCY (SOS ALERTS) */}
      {section === 'delivery-emergency' && (
        <div className="space-y-4">
          {/* Admin Emergency Contact Number Control */}
          <form
            onSubmit={handleSaveEmergencyPhoneOnly}
            className="rounded-2xl bg-white border-2 border-rose-300 shadow-sm p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">phone_in_talk</span>
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-extrabold text-rose-950">
                    Emergency Contact Number (Delivery Boy App)
                  </h4>
                  <p className="text-xs text-slate-600">
                    Saved in database and updated live for all Delivery Boys. Riders can only view and tap to call this number.
                  </p>
                </div>
              </div>
              <div className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-xs font-extrabold text-rose-800">
                Current: <span className="tabular-nums">{deliveryStore.settings.emergencyPhone}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div className="flex-1 min-w-0">
                <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                  Emergency Helpline Number (with country code)
                </label>
                <input
                  type="tel"
                  value={emergencyPhone}
                  onChange={(e) => {
                    settingsDirtyRef.current = true;
                    setEmergencyPhoneError('');
                    setEmergencyPhoneSavedMsg('');
                    setEmergencyPhone(e.target.value);
                  }}
                  placeholder="+971 50 999 0000"
                  className="w-full rounded-xl border-2 border-rose-200 focus:border-rose-500 px-3 py-2 text-sm font-black text-slate-950 bg-white outline-none tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
              >
                <span className="material-symbols-outlined text-[16px]">save</span>
                <span>Save Emergency Number</span>
              </button>
              <a
                href={buildEmergencyTelHref(deliveryStore.settings.emergencyPhone)}
                className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">call</span>
                <span>Test Call</span>
              </a>
            </div>

            {emergencyPhoneError && (
              <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                {emergencyPhoneError}
              </div>
            )}
            {emergencyPhoneSavedMsg && (
              <div className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px]">check_circle</span>
                <span>{emergencyPhoneSavedMsg}</span>
              </div>
            )}
          </form>

          <div className="rounded-2xl bg-white border border-rose-200 shadow-sm p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-rose-600" />
                <h4 className="text-sm sm:text-base font-extrabold text-rose-950">
                  Live SOS &amp; Rider Rescue Map ({pendingSosAlerts.length} Active Emergencies)
                </h4>
              </div>
              <a
                href={buildEmergencyTelHref(deliveryStore.settings.emergencyPhone)}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[15px]">call</span>
                <span>Emergency Line: {deliveryStore.settings.emergencyPhone}</span>
              </a>
            </div>
            <AdminSectionErrorBoundary sectionTitle="Emergency SOS Map">
              <MultiPinServiceMapCard
                apiKey={mapsConfig.apiKey}
                quotaExceeded={mapsConfig.quotaExceeded}
                title={`Emergency SOS Markers (${pendingSosAlerts.length} Pending)`}
                pins={onlineRiderPins}
                centerCoords={mapCenter}
                heightClass="h-64"
                selectedPinId={selectedMapPinId}
                onSelectPin={(pin) => setSelectedMapPinId(pin.id)}
              />
            </AdminSectionErrorBoundary>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm sm:text-base font-extrabold text-slate-950">
                All SOS Emergency Alerts ({filteredSosAlerts.length})
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'Pending', 'Resolved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSosStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                      sosStatusFilter === st
                        ? 'bg-rose-600 text-white border-rose-700'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                  >
                    {st === 'all' ? 'All' : st}
                  </button>
                ))}
              </div>
            </div>

            {filteredSosAlerts.filter((a) => sosStatusFilter === 'all' || a.status === sosStatusFilter)
              .length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs font-semibold text-slate-500">
                No SOS emergency alerts in this view.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredSosAlerts
                  .filter((a) => sosStatusFilter === 'all' || a.status === sosStatusFilter)
                  .map((a) => (
                    <div
                      key={a.id}
                      className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
                        a.status === 'Pending'
                          ? 'bg-rose-50 border-rose-400 shadow-xs'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              a.status === 'Pending'
                                ? 'bg-rose-600 text-white'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {a.status}
                          </span>
                          <span className="font-black text-slate-950">{a.riderName}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-black">
                            {a.reason}
                          </span>
                          <span className="text-[11px] text-slate-500">{a.createdAt}</span>
                        </div>
                        <div className="text-slate-700 font-semibold">
                          ID: {a.riderIdNumber} · Mobile: {a.riderMobile || 'N/A'} · Location:{' '}
                          {a.address}
                        </div>
                        {a.note && <div className="text-rose-800 font-bold">Note: {a.note}</div>}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <a
                          href={`https://maps.google.com/?q=${a.lat},${a.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold"
                        >
                          Open GPS
                        </a>
                        {a.riderMobile && (
                          <a
                            href={`tel:${a.riderMobile.replace(/[^+\d]/g, '')}`}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                          >
                            Call Rider
                          </a>
                        )}
                        {a.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => {
                              resolveSosAlert(a.id, adminName);
                              onNotify(`SOS Alert #${a.id} marked Resolved.`);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer"
                          >
                            Resolved
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION D: ACCIDENT & INSURANCE REPORTS */}
      {section === 'delivery-accidents' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-950">
                Delivery &gt; Accident Reports &amp; Insurance Claims ({filteredAccidents.length})
              </h4>
              <p className="text-xs text-slate-600">
                Review rider accident photos (up to 4), live GPS location, update status, and set
                Insurance Claim Amount.
              </p>
            </div>

            {filteredAccidents.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs font-semibold text-slate-500">
                No rider accident reports submitted yet.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAccidents.map((rep) => {
                  const draft = accidentDrafts[rep.id] || {
                    status: rep.status,
                    amount: String(rep.insuranceClaimAmount ?? 0),
                    notes: rep.adminNotes || '',
                  };
                  return (
                    <div
                      key={rep.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-black text-slate-950 text-sm">
                              {rep.riderName}
                            </span>
                            <span className="text-[11px] font-bold text-slate-500">
                              #{rep.id} · {rep.createdAt}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                rep.status === 'Insurance Claimed'
                                  ? 'bg-emerald-600 text-white'
                                  : rep.status === 'Helped'
                                    ? 'bg-sky-600 text-white'
                                    : 'bg-amber-200 text-amber-950'
                              }`}
                            >
                              {rep.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            Mobile: {rep.riderMobile || 'N/A'} · Location: {rep.locationText}
                          </div>
                        </div>
                        <a
                          href={`https://maps.google.com/?q=${rep.lat},${rep.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-800 font-bold"
                        >
                          View GPS Pin
                        </a>
                      </div>

                      <div className="rounded-lg bg-white border border-slate-200 p-2.5 text-slate-800 font-medium">
                        {rep.description}
                      </div>

                      {rep.photos.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {rep.photos.map((photo, idx) => (
                            <button
                              key={`${rep.id}-p-${idx}`}
                              type="button"
                              onClick={() =>
                                setLightboxReceipt({
                                  photoUrl: photo,
                                  title: `Accident Photo ${idx + 1} — ${rep.riderName}`,
                                  subtitle: `${rep.createdAt} · ${rep.locationText}`,
                                })
                              }
                              className="h-24 rounded-xl overflow-hidden border border-slate-300 bg-white cursor-pointer"
                            >
                              <ResilientImage
                                src={photo}
                                alt={`Accident ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end pt-1">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-1">
                            Status
                          </label>
                          <select
                            value={draft.status}
                            onChange={(e) =>
                              setAccidentDrafts((prev) => ({
                                ...prev,
                                [rep.id]: {
                                  ...draft,
                                  status: e.target.value as DeliveryAccidentReport['status'],
                                },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold bg-white"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Helped">Helped</option>
                            <option value="Insurance Claimed">Insurance Claimed</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-1">
                            Insurance Claim Amount ({currencyCode})
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="10"
                            value={draft.amount}
                            onChange={(e) =>
                              setAccidentDrafts((prev) => ({
                                ...prev,
                                [rep.id]: { ...draft, amount: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-extrabold bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-1">
                            Admin Note
                          </label>
                          <input
                            type="text"
                            value={draft.notes}
                            onChange={(e) =>
                              setAccidentDrafts((prev) => ({
                                ...prev,
                                [rep.id]: { ...draft, notes: e.target.value },
                              }))
                            }
                            placeholder="Hospital / garage / claim ref"
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            updateAccidentReportAdmin({
                              reportId: rep.id,
                              status: draft.status,
                              insuranceClaimAmount: Number(draft.amount) || 0,
                              adminNotes: draft.notes,
                            });
                            onNotify(
                              `Updated Accident Report #${rep.id} (${draft.status}, Claim ${formatPrice(
                                Number(draft.amount) || 0
                              )})`
                            );
                          }}
                          className="py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                        >
                          Save Claim / Status
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Rider Detail & Date-Wise Shift / Duty History Modal */}
      {inspectedRider && (
        <div
          className="fixed inset-0 z-[120] bg-black/65 flex items-center justify-center p-4"
          onClick={() => setInspectRiderId(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#050d25] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxReceipt({
                      photoUrl:
                        inspectedRider.photoUrl && !isDummyOrMissingPhotoUrl(inspectedRider.photoUrl)
                          ? inspectedRider.photoUrl
                          : getServiceDefaultFallbackPhoto('delivery', 'profile_photo'),
                      title: `${inspectedRider.name} — Profile Photo`,
                      subtitle: `Delivery Rider · ${inspectedRider.mobile}`,
                    })
                  }
                  title="Open Profile Photo"
                  className="w-10 h-10 rounded-full overflow-hidden border border-amber-400 cursor-zoom-in shrink-0"
                >
                  <ResilientImage
                    src={
                      inspectedRider.photoUrl && !isDummyOrMissingPhotoUrl(inspectedRider.photoUrl)
                        ? inspectedRider.photoUrl
                        : getServiceDefaultFallbackPhoto('delivery', 'profile_photo')
                    }
                    alt={inspectedRider.name}
                    className="w-full h-full object-cover"
                  />
                </button>
                <div>
                  <div className="text-sm font-black flex items-center gap-2">
                    <span>
                      {inspectedRider.name} · ★ {(inspectedRider.averageRating ?? 5).toFixed(1)} (
                      {inspectedRider.ratingCount ?? 0} reviews)
                    </span>
                    {(() => {
                      const iMeta = resolveCountryMeta({
                        countryCode: inspectedRider.countryCode,
                        city: inspectedRider.city,
                        mobile: inspectedRider.mobile,
                      });
                      return (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-black text-white">
                          <CountryFlagBadge code={iMeta.code} flag={iMeta.flag} name={iMeta.name} size={12} />
                          <span>{iMeta.code} · {iMeta.currency}</span>
                        </span>
                      );
                    })()}
                  </div>
                  <div className="text-[11px] text-slate-300 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[10px] font-black">
                        ID Account:{' '}
                        {
                          resolvePartnerIdAccountInfo({
                            partnerId: inspectedRider.id,
                            idAccountNumber: inspectedRider.idAccountNumber,
                            idNumber: inspectedRider.idNumber,
                            serviceId: 'delivery',
                            countryCode: inspectedRider.countryCode || 'AE',
                          }).idAccountNumber
                        }
                      </span>
                      <span className="font-mono">Partner ID: {inspectedRider.id}</span>
                    </div>
                    <div>
                      ID Card: {inspectedRider.idNumber || '—'} ·{' '}
                      {formatPhoneWithCountryCode(
                        inspectedRider.mobile,
                        resolveCountryMeta({
                          countryCode: inspectedRider.countryCode,
                          city: inspectedRider.city,
                          mobile: inspectedRider.mobile,
                        }).code
                      )}{' '}
                      · {inspectedRider.city}
                    </div>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectRiderId(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto text-xs">
              {(() => {
                const rw = deliveryStore.wallets[inspectedRider.id];
                const netBal = rw ? getRiderWalletTotalBalance(rw) : 0;
                const iMeta = resolveCountryMeta({
                  countryCode: inspectedRider.countryCode,
                  city: inspectedRider.city,
                  mobile: inspectedRider.mobile,
                });
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
                      <div className="text-[10px] font-bold text-emerald-800">Order Earnings</div>
                      <div className="text-sm font-black text-emerald-950">
                        +{formatAmountForCountry(rw?.myEarning ?? 0, iMeta.currency)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5">
                      <div className="text-[10px] font-bold text-amber-800">Bonus</div>
                      <div className="text-sm font-black text-amber-950">
                        +{formatAmountForCountry(rw?.totalBonus ?? 0, iMeta.currency)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5">
                      <div className="text-[10px] font-bold text-rose-800">Penalty / Fine</div>
                      <div className="text-sm font-black text-rose-700">
                        -{formatAmountForCountry(rw?.totalPenalties ?? 0, iMeta.currency)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5">
                      <div className="text-[10px] font-bold text-rose-800">Cash Due</div>
                      <div className="text-sm font-black text-rose-700">
                        -{formatAmountForCountry(rw?.companyDue ?? 0, iMeta.currency)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-900 text-white p-2.5">
                      <div className="text-[10px] font-bold text-slate-300">Total Balance</div>
                      <div className="text-sm font-black text-amber-300">
                        {formatAmountForCountry(netBal, iMeta.currency)}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Date-wise Duty History */}
              <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                <div className="font-black text-slate-950 uppercase text-[11px]">
                  Duty History Date-wise ({inspectedDutyHistory.length} Days)
                </div>
                {inspectedDutyHistory.length === 0 ? (
                  <div className="text-slate-500">No shift duty logs recorded yet.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500">
                          <th className="py-1.5 pr-3">Date</th>
                          <th className="py-1.5 pr-3">Online Time</th>
                          <th className="py-1.5 pr-3">Offline Time</th>
                          <th className="py-1.5 pr-3">Total Hours</th>
                          <th className="py-1.5 pr-3">Total KM</th>
                          <th className="py-1.5">Total Orders</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {inspectedDutyHistory.map((d) => (
                          <tr key={d.id}>
                            <td className="py-1.5 pr-3 font-bold text-slate-900">{d.dateKey}</td>
                            <td className="py-1.5 pr-3 text-slate-600">
                              {d.onlineTimeIso
                                ? new Date(d.onlineTimeIso).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '—'}
                            </td>
                            <td className="py-1.5 pr-3 text-slate-600">
                              {d.offlineTimeIso
                                ? new Date(d.offlineTimeIso).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : 'Active'}
                            </td>
                            <td className="py-1.5 pr-3 font-extrabold text-indigo-700">
                              {(Math.round((d.totalDutySeconds / 3600) * 10) / 10).toFixed(1)} hrs
                            </td>
                            <td className="py-1.5 pr-3 font-bold">{d.totalKm} KM</td>
                            <td className="py-1.5 font-black text-emerald-700">{d.totalOrders}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Customer Ratings & Comments */}
              <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                <div className="font-black text-slate-950 uppercase text-[11px]">
                  Recent Customer Ratings ({inspectedRider.reviews?.length || 0})
                </div>
                {!inspectedRider.reviews || inspectedRider.reviews.length === 0 ? (
                  <div className="text-slate-500">
                    Average Rating {(inspectedRider.averageRating ?? 5).toFixed(1)} ★ (
                    {inspectedRider.ratingCount ?? 0} total ratings)
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {inspectedRider.reviews.map((rv) => (
                      <div
                        key={rv.id}
                        className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-bold text-slate-900">{rv.customerName}</span> ·{' '}
                          <span className="text-slate-600">{rv.comment || 'No comment'}</span>
                        </div>
                        <span className="font-black text-amber-600 shrink-0">{rv.stars} ★</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {/* Rider Bank & Withdrawal Payout Accounts */}
              {(() => {
                const fullAccount = findPartnerAccountById(inspectedRider.id);
                const rp = fullAccount?.registrationProfile;
                const bank = rp?.bankDetails;
                const savedAccounts = Array.isArray(rp?.savedPayoutAccounts)
                  ? rp.savedPayoutAccounts
                  : [];
                return (
                  <>
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-black text-emerald-950 uppercase text-[11px] flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[15px] text-emerald-700">
                            account_balance
                          </span>
                          <span>Withdrawal Bank &amp; Payout Details</span>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black">
                          For Partner Withdrawal
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-slate-500 font-semibold">Bank Name:</span>{' '}
                          <span className="font-bold text-slate-950">
                            {rp?.hasBankAccount === false
                              ? 'Cash Payment (No Bank)'
                              : bank?.bankName || '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-semibold">Account Title:</span>{' '}
                          <span className="font-bold text-slate-900">
                            {bank?.accountHolderName || '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-semibold">Account No / IBAN:</span>{' '}
                          <span className="font-mono font-bold text-blue-800 break-all">
                            {bank?.iban || bank?.accountNumber || '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-semibold">Mobile Pay:</span>{' '}
                          <span className="font-mono font-bold text-slate-900">
                            {rp?.mobilePaymentMethod || '—'}{' '}
                            {rp?.mobilePaymentNumber ? `(${rp.mobilePaymentNumber})` : ''}
                          </span>
                        </div>
                      </div>
                      {savedAccounts.length > 0 && (
                        <div className="pt-2 border-t border-emerald-200/80 space-y-1.5">
                          <div className="text-[10px] font-extrabold uppercase text-emerald-900">
                            Saved Withdraw Accounts ({savedAccounts.length})
                          </div>
                          {savedAccounts.map((sa) => (
                            <div
                              key={sa.id}
                              className="rounded-lg bg-white border border-emerald-200 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div>
                                <span className="font-extrabold text-slate-950">{sa.bankName}</span>{' '}
                                · <span className="text-slate-700">{sa.holderName}</span> ·{' '}
                                <span className="font-mono text-blue-800">
                                  {sa.accountNumber || sa.mobileNumber || '—'}
                                </span>
                              </div>
                              {sa.isDefault && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black uppercase">
                                  Default
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <PartnerDocumentsSection
                      partnerId={inspectedRider.id}
                      partnerName={inspectedRider.name}
                      serviceId="delivery"
                      registrationProfile={rp}
                      fallbackPhotoUrl={inspectedRider.photoUrl}
                      canVerify={true}
                      onNotify={onNotify}
                    />
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Reject Receipt Modal */}
      {rejectReceiptTarget && (
        <div className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-3">
            <h4 className="text-sm font-extrabold text-slate-950">
              Reject Receipt from {rejectReceiptTarget.riderName}
            </h4>
            <textarea
              rows={3}
              value={rejectReceiptReason}
              onChange={(e) => setRejectReceiptReason(e.target.value)}
              placeholder="Enter reason (e.g., blurry receipt or payment not received)..."
              className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 outline-none focus:border-rose-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectReceiptTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  rejectRiderDepositReceipt(
                    rejectReceiptTarget.id,
                    adminName,
                    rejectReceiptReason.trim() || 'Receipt rejected by Admin'
                  );
                  onNotify(`Rejected receipt from ${rejectReceiptTarget.riderName}`);
                  setRejectReceiptTarget(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 text-xs font-extrabold text-white cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Photo Zoom Lightbox */}
      {lightboxReceipt && (
        <div
          className="fixed inset-0 z-[125] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxReceipt(null)}
        >
          <div
            className="max-w-lg w-full rounded-2xl bg-white overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-sm font-extrabold text-slate-950">{lightboxReceipt.title}</div>
                <div className="text-[11px] text-slate-600">{lightboxReceipt.subtitle}</div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxReceipt(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-3 bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={
                  lightboxReceipt.photoUrl && !isDummyOrMissingPhotoUrl(lightboxReceipt.photoUrl)
                    ? lightboxReceipt.photoUrl
                    : getServiceDefaultFallbackPhoto('delivery', 'profile_photo')
                }
                alt={lightboxReceipt.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const fallback = getServiceDefaultFallbackPhoto('delivery', 'profile_photo');
                  if (e.currentTarget.src !== fallback && !e.currentTarget.src.endsWith(fallback)) {
                    e.currentTarget.src = fallback;
                  }
                }}
                className="max-h-[68vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
