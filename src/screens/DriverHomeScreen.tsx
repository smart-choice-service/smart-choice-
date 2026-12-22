import React, { useEffect, useState } from 'react';
import {
  type BookingStatusFilter,
  BookingStatusFilterBar,
} from '../components/CustomerBookingsStatusSection';
import { LiveRouteMap } from '../components/GoogleMapsWidgets';
import { HeaderMediaBackground, isLightHeaderOverlay } from '../components/HeaderMediaBackground';
import { LiveOrderTrackingBar } from '../components/LiveOrderTrackingBar';
import { MainMenuButton } from '../components/MainMenuDrawer';
import {
  PartnerPaymentCollectionModal,
  type PaymentCollectionModalOrder,
} from '../components/PartnerPaymentCollectionModal';
import { ReferralQrScannerPanel } from '../components/ReferralQrScannerPanel';
import { BottomNav, CompanyContactCard, RefundRequestModal, SmartImage } from '../components/SharedWidgets';
import { ServiceInvoiceModal } from '../components/ServiceInvoiceModal';
import { useSmartDrive } from '../context/SmartDriveContext';
import { IMAGES } from '../data/smartDriveData';
import type { OrderRecord } from '../types';
import type { ServiceBillData } from '../utils/pdfGenerator';
import { useAdminReferralAmounts, useBalanceVisibilityControl } from '../utils/adminPanelStore';
import { useAppTranslations } from '../utils/appTranslations';
import { getPartnerAccounts } from '../utils/authStorage';
import {
  formatDuration,
  getResolvedVehicleSpec,
  isRtlLanguage,
  normalizeVehicleTypeId,
  tr,
} from '../utils/i18nAndCurrency';
import { notifyPartnerServiceCompleted, playIphoneBellSound } from '../utils/notificationSound';
import {
  extractPartnerVehicleType,
  getShowingOrdersForCountryBanner,
  isOrderWithinKmRange,
  isSameCountry,
  vehiclesStrictlyMatch,
} from '../utils/countryMatching';
import { getPartnerCoordinatesForKmCheck } from '../utils/realtimeOrderSync';
import { getServiceRadiusKm } from '../utils/zoneControlStore';
import {
  type CollectedPaymentType,
  findActiveIncompleteRideOrder,
  SINGLE_ACTIVE_ORDER_LOCK_ERROR,
  UNIFIED_LIVE_TRACKING_STEPS,
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  getPartnerAverageRating,
  useServiceFinance,
} from '../utils/serviceFinanceStore';

export const DriverHomeScreen: React.FC = () => {
  const {
    navigate,
    setRole,
    users,
    activeDriver,
    setActiveDriverId,
    updateProfile,
    orders,
    setActiveOrderId,
    updateOrder,
    formatAmount,
    driverSoundEnabled,
    toggleDriverSound,
    triggerIncomingOrderAlert,
    dismissIncomingOrderAlert,
    stopOrderRingSound,
    browserNotifPermission,
    requestBrowserNotifications,
    mapsApiKey,
    quotaExceeded,
    liveGpsCoords,
    requestLiveGps,
    activeOrder,
    showToast,
    logoutPartner,
    setAdminModalOpen,
    language,
    setLanguage,
    countryCode,
    masterConfig,
    appNotifications,
    markNotificationRead,
  } = useSmartDrive();
  const { t: at } = useAppTranslations();
  const { partnerAmount: partnerReferralAmount } = useAdminReferralAmounts();
  const balanceVisibility = useBalanceVisibilityControl();

  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [driverOrderFilter, setDriverOrderFilter] = useState<BookingStatusFilter>('all');
  const [paymentModalState, setPaymentModalState] = useState<{
    ord: OrderRecord;
    deliveryPhoto?: string;
  } | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);

  const driveFinance = useServiceFinance();

  const driverList = users.filter((u) => u.role === 'driver');
  const matchedPartnerAccount =
    getPartnerAccounts().find(
      (a) => a.id === activeDriver.id || a.serviceId === 'drive'
    ) ?? null;
  const activeVehicleType = normalizeVehicleTypeId(
    extractPartnerVehicleType(matchedPartnerAccount) ||
      activeDriver.vehicleType ||
      activeDriver.vehicleLabel,
    'pickup1ton'
  );
  const activeVehicleSpec = getResolvedVehicleSpec(
    activeVehicleType,
    masterConfig.vehiclePricing
  );
  const activeVehicleBannerPhoto =
    matchedPartnerAccount?.registrationProfile?.driveDetails?.vehiclePhotos?.front?.firebaseUrl ||
    matchedPartnerAccount?.registrationProfile?.driveDetails?.vehiclePhotos?.front?.url ||
    activeVehicleSpec.photo;

  // Sync live GPS coordinates for online Driver every 5 seconds
  useEffect(() => {
    if (!activeDriver.isOnline || !liveGpsCoords) return;
    const syncOnce = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void updateProfile(activeDriver.id, {
        currentLat: liveGpsCoords.lat,
        currentLng: liveGpsCoords.lng,
      });
    };
    const timer = window.setInterval(syncOnce, 5000);
    return () => window.clearInterval(timer);
  }, [activeDriver.isOnline, activeDriver.id, liveGpsCoords, updateProfile]);

  // Strictly filter incoming/active orders matching this driver's country, registered vehicle type & Admin KM range
  const driverCountryIso = (activeDriver.countryCode || countryCode || 'AE').toUpperCase();
  const driveMaxKm = getServiceRadiusKm('drive');
  const driverCoords = getPartnerCoordinatesForKmCheck(
    matchedPartnerAccount ?? {
      countryCode: driverCountryIso,
      partnerCity: activeDriver.city,
      currentLat: activeDriver.currentLat,
      currentLng: activeDriver.currentLng,
    },
    driverCountryIso
  );
  const matchingOrders = orders.filter((o) => {
    if (!isSameCountry(o.regionCode, driverCountryIso)) return false;
    const orderRawVeh = o.vehicleType || o.vehicleLabel;
    if (!orderRawVeh || !vehiclesStrictlyMatch(orderRawVeh, activeVehicleType, 'drive')) {
      return false;
    }
    const isActiveStatus =
      o.status === 'pending' || o.status === 'accepted' || o.status === 'in_transit';
    if (!isActiveStatus) return false;
    if (o.status === 'pending' && (!o.driverId || o.driverId === activeDriver.id)) {
      const withinKm = isOrderWithinKmRange({
        maxRadiusKm: driveMaxKm,
        orderCountryCode: o.regionCode || driverCountryIso,
        orderAddress: o.pickup,
        orderLat: o.pickupLat,
        orderLng: o.pickupLng,
        orderDistanceKm: o.distanceKm,
        partnerLat: liveGpsCoords?.lat ?? driverCoords?.lat,
        partnerLng: liveGpsCoords?.lng ?? driverCoords?.lng,
        partnerCity: driverCoords?.city || activeDriver.city,
      });
      if (!withinKm.allowed) return false;
    }
    return o.driverId === activeDriver.id || !o.driverId;
  });
  const activeIncompleteOrder =
    matchingOrders.find((o) => o.status === 'accepted' || o.status === 'in_transit') ||
    orders.find(
      (o) =>
        isSameCountry(o.regionCode, driverCountryIso) &&
        Boolean(o.vehicleType || o.vehicleLabel) &&
        vehiclesStrictlyMatch(o.vehicleType || o.vehicleLabel, activeVehicleType, 'drive') &&
        o.driverId === activeDriver.id &&
        (o.status === 'accepted' || o.status === 'in_transit')
    ) ||
    null;
  const activeFinanceLock = findActiveIncompleteRideOrder(
    driveFinance.orders,
    'drive',
    activeDriver.id,
    activeDriver.name
  );
  const hasActiveRideLock = Boolean(activeIncompleteOrder || activeFinanceLock);
  const incomingOrder =
    activeIncompleteOrder ||
    matchingOrders.find((o) => o.status === 'pending') ||
    matchingOrders[0] ||
    orders.find(
      (o) =>
        isSameCountry(o.regionCode, driverCountryIso) &&
        Boolean(o.vehicleType || o.vehicleLabel) &&
        vehiclesStrictlyMatch(o.vehicleType || o.vehicleLabel, activeVehicleType, 'drive') &&
        o.driverId === activeDriver.id
    ) ||
    null;

  const triggerRingingAlert = () => {
    if (!incomingOrder) return;
    triggerIncomingOrderAlert(incomingOrder);
  };

  const handleAcceptOrder = async () => {
    if (!incomingOrder) return;
    if (hasActiveRideLock && (activeIncompleteOrder?.id || activeFinanceLock?.id) !== incomingOrder.id) {
      showToast(
        'Active Order Chal Raha Hai',
        `${SINGLE_ACTIVE_ORDER_LOCK_ERROR} (Active #${activeIncompleteOrder?.id || activeFinanceLock?.id})`,
        'error'
      );
      return;
    }
    stopOrderRingSound();
    dismissIncomingOrderAlert(incomingOrder.id);
    const res = await updateOrder(incomingOrder.id, { status: 'accepted' });
    if (res?.error) {
      return;
    }
    setActiveOrderId(incomingOrder.id);
    showToast(
      `Order Accepted #${incomingOrder.id}`,
      `You Received ${formatAmount(incomingOrder.driverNet)} for this Order`,
      'success'
    );
    navigate('map');
  };

  const handleDeclineOrder = async () => {
    if (!incomingOrder) return;
    stopOrderRingSound();
    dismissIncomingOrderAlert(incomingOrder.id);
    const res = await updateOrder(incomingOrder.id, {
      action: 'driver_decline',
      driverId: activeDriver.id,
    });
    if (res.reassigned && res.order) {
      showToast(
        'Order Reassigned Automatically',
        `Order #${incomingOrder.id} forwarded to next driver (${res.order.driverName}, ${res.order.matchedRadiusKm ?? 25} KM radius).`,
        'info'
      );
    } else {
      showToast('Request Declined', `Order #${incomingOrder.id} released back to dispatch queue.`, 'info');
    }
  };

  const handleUploadProofPhoto = (field: 'pickupPhoto' | 'deliveryPhoto', file?: File) => {
    if (!file || !incomingOrder) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      if (field === 'deliveryPhoto') {
        setPaymentModalState({ ord: incomingOrder, deliveryPhoto: reader.result });
        return;
      }
      await updateOrder(incomingOrder.id, {
        pickupPhoto: reader.result,
        status: 'in_transit',
        flowStageIndex: 3,
        collectedByPartnerName: activeDriver.name,
      });
      showToast(
        'Pickup Photo Saved ✓',
        'Trip marked Picked Up. Drive safely!',
        'success'
      );
    };
    reader.readAsDataURL(file);
  };

  const handleSetIncomingStage = async (nextStageIdx: number) => {
    if (!incomingOrder) return;
    if (nextStageIdx >= 5) {
      setPaymentModalState({ ord: incomingOrder });
      return;
    }
    await updateOrder(incomingOrder.id, {
      status: nextStageIdx === 1 ? 'accepted' : 'in_transit',
      flowStageIndex: nextStageIdx,
      flowStageLabel: UNIFIED_LIVE_TRACKING_STEPS[nextStageIdx],
      collectedByPartnerName: activeDriver.name,
    });
    showToast(
      'Live Stage Updated',
      `Order #${incomingOrder.id}: ${UNIFIED_LIVE_TRACKING_STEPS[nextStageIdx]}`,
      'info'
    );
  };

  const handleMarkDelivered = () => {
    if (!incomingOrder) return;
    setPaymentModalState({ ord: incomingOrder });
  };

  const handleConfirmDriverPayment = async (paymentType: CollectedPaymentType) => {
    if (!paymentModalState) return;
    const { ord, deliveryPhoto } = paymentModalState;
    const paymentMethod =
      paymentType === 'CASH' ? 'cash' : paymentType === 'CARD' ? 'card' : 'wallet';
    const paymentLabel =
      paymentType === 'CASH'
        ? 'Cash Collected'
        : paymentType === 'CARD'
          ? 'Card Collected'
          : 'Online Paid';
    const res = await updateOrder(ord.id, {
      status: 'completed',
      paymentMethod,
      paymentLabel,
      collectedPaymentType: paymentType,
      collectedByPartnerName: activeDriver.name,
      flowStageIndex: 5,
      flowStageLabel: UNIFIED_LIVE_TRACKING_STEPS[5],
      ...(deliveryPhoto ? { deliveryPhoto } : {}),
    });
    notifyPartnerServiceCompleted({
      orderId: ord.id,
      customerName: ord.customerName,
      serviceName: 'Smart Drive',
      earningText: formatAmount(ord.driverNet),
      soundEnabled: driverSoundEnabled,
    });
    setPaymentModalState(null);
    if (res.bonusUnlocked) {
      showToast(
        `🎉 ${masterConfig.targetTrips}-Trip Target Bonus Unlocked!`,
        `+${formatAmount(masterConfig.targetBonusAed)} Bonus automatically added! (${paymentType})`,
        'success'
      );
    } else {
      showToast(
        `Order Completed (${paymentType}) ✓`,
        `You Received ${formatAmount(ord.driverNet)} for this Order`,
        'success'
      );
    }
  };

  const isLockedByAdmin = activeDriver.approvalStatus !== 'approved';
  const driverFeatures = masterConfig.showFeaturesBox
    ? (masterConfig.customFeatures || []).filter(
        (f) => f.active && (f.audience === 'both' || f.audience === 'driver')
      )
    : [];

  const lightHeader = isLightHeaderOverlay(masterConfig.headerMedia, 'driver');

  return (
    <div
      dir={isRtlLanguage(language) ? 'rtl' : 'ltr'}
      className="min-h-[100dvh] w-full overflow-x-clip bg-light-surface text-light-on-surface font-body antialiased flex flex-col justify-between pb-24"
    >
      {/* TOP HEADER WITH CENTERED LOGO, NAME & PERMANENT "I AM DRIVER" BANNER */}
      <header
        className={`px-4 pt-3.5 pb-3 shadow-md relative z-30 overflow-hidden border-b ${
          lightHeader ? 'text-navy border-slate-200' : 'text-white border-transparent'
        }`}
      >
        <HeaderMediaBackground target="driver" />

        <div className="max-w-2xl lg:max-w-4xl mx-auto relative z-10">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <MainMenuButton lightHeader={lightHeader} />
              <button
                type="button"
                onClick={() => {
                  setRole('customer');
                  navigate('customer-home');
                }}
                className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0 ${
                  lightHeader
                    ? 'bg-white/90 hover:bg-white text-navy border border-navy/20 shadow-xs'
                    : 'bg-slate-900/50 hover:bg-slate-900/75 text-white border border-white/15'
                }`}
                title="Customer Home"
              >
                <span className="material-symbols-outlined text-base">arrow_back</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  toggleDriverSound();
                  showToast(
                    !driverSoundEnabled ? 'Driver Ringtone ON' : 'Driver Ringtone OFF',
                    !driverSoundEnabled ? 'Incoming order chimes active.' : 'Ringtone muted.',
                    'info'
                  );
                }}
                className={`px-2 py-1 rounded-full font-bold text-[10px] flex items-center gap-1 border cursor-pointer transition-all ${
                  driverSoundEnabled
                    ? lightHeader
                      ? 'bg-white/90 text-orange-dark border-orange/40 shadow-xs'
                      : 'bg-orange/25 text-orange border-orange/50 backdrop-blur-xs'
                    : 'bg-slate-800/80 text-slate-300 border-slate-600'
                }`}
              >
                <span className="material-symbols-outlined text-xs">
                  {driverSoundEnabled ? 'volume_up' : 'volume_off'}
                </span>
                <span>{driverSoundEnabled ? 'ON' : 'OFF'}</span>
              </button>

              {!isLockedByAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !activeDriver.isOnline;
                    updateProfile(activeDriver.id, { isOnline: next });
                    if (next && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
                      navigator.geolocation.getCurrentPosition(
                        (pos) => {
                          void updateProfile(activeDriver.id, {
                            currentLat: pos.coords.latitude,
                            currentLng: pos.coords.longitude,
                          });
                        },
                        () => {},
                        { timeout: 4000, maximumAge: 60000 }
                      );
                    }
                    showToast(
                      next ? 'Driver Online' : 'Driver Offline',
                      next ? 'Ready for matching vehicle orders.' : 'Paused incoming ride alerts.',
                      next ? 'success' : 'warning'
                    );
                  }}
                  className={`px-2.5 py-1 rounded-full text-white font-headline text-[10px] font-bold shadow flex items-center gap-1 cursor-pointer transition-all ${
                    activeDriver.isOnline ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-slate-600 hover:bg-slate-700'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full bg-white ${activeDriver.isOnline ? 'animate-pulse' : ''}`} />
                  <span>{activeDriver.isOnline ? 'ONLINE' : 'OFFLINE'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center text-center mt-1 mb-1">
            <div className="w-24 h-24 rounded-2xl bg-white p-1 shadow-lg flex items-center justify-center overflow-hidden border-2 border-orange">
              <SmartImage
                src={masterConfig.logoUrl || IMAGES.logo}
                fallbackSrc={IMAGES.logo}
                alt={(masterConfig.appName || 'SMART DRIVE').toUpperCase()}
                className="w-full h-full object-contain rounded-xl"
                fallbackText="SD"
              />
            </div>
            <div className="flex items-center justify-center gap-1.5 mt-2">
              <h1
                className={`font-headline text-xl font-extrabold leading-none tracking-wide uppercase ${
                  lightHeader ? 'text-navy drop-shadow-[0_1px_2px_rgba(255,255,255,0.95)]' : 'text-white drop-shadow-sm'
                }`}
              >
                {(masterConfig.appName || 'SMART DRIVE').toUpperCase()}
              </h1>
              <span className="text-[9px] bg-orange text-white font-bold px-1.5 py-0.5 rounded leading-none uppercase shadow-xs">
                {tr('driverPortal', language)}
              </span>
            </div>
            <p
              className={`font-body text-[10px] tracking-wide uppercase font-bold mt-1 ${
                lightHeader
                  ? 'text-orange-dark bg-white/85 px-2.5 py-0.5 rounded-full border border-orange/25 shadow-2xs'
                  : 'text-orange drop-shadow-sm'
              }`}
            >
              {activeDriver.vehicleLabel || 'Pickup 1 Ton'} • {activeDriver.plateNumber || '48210 AD'}
            </p>
            <p
              className={`font-mono text-[10px] font-bold mt-0.5 truncate max-w-full ${
                lightHeader ? 'text-slate-800 bg-white/85 px-2 py-0.5 rounded' : 'text-amber-200'
              }`}
            >
              My Partner ID: {activeDriver.id} · My Service: drive
            </p>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <div className="flex-1 py-1.5 px-3 rounded-lg border-2 border-orange bg-orange text-white font-headline text-xs font-bold flex items-center justify-center gap-1.5 shadow">
              <span className="material-symbols-outlined text-base">drive_eta</span>
              <span>{tr('iAmDriver', language)}</span>
            </div>
            {driverList.length > 1 && (
              <select
                value={activeDriver.id}
                onChange={(e) => setActiveDriverId(e.target.value)}
                className="bg-navy-dark text-white border border-white/20 rounded-lg px-2 py-1.5 text-[10px] font-bold outline-none cursor-pointer max-w-[115px]"
                title="Switch Active Driver Account"
              >
                {driverList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name.split(' ')[0]} ({d.approvalStatus === 'approved' ? '✓' : '⏳'})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 p-4 space-y-3.5 max-w-2xl lg:max-w-4xl mx-auto w-full">
        {/* ADMIN VERIFICATION LOCK SCREEN WHEN NOT APPROVED */}
        {isLockedByAdmin ? (
          <section className="bg-white rounded-2xl p-5 border-2 border-amber-400 shadow-lg space-y-4 text-center">
            <div className="w-16 h-16 rounded-full mx-auto bg-amber-100 text-amber-600 flex items-center justify-center border-2 border-amber-300">
              <span className="material-symbols-outlined text-3xl">
                {activeDriver.approvalStatus === 'rejected' ? 'gpp_bad' : 'pending_actions'}
              </span>
            </div>

            <div className="space-y-1">
              <span
                className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase font-mono ${
                  activeDriver.approvalStatus === 'rejected'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {activeDriver.approvalStatus === 'rejected' ? 'Application Rejected' : tr('pendingAdminApproval', language)}
              </span>
              <h2 className="font-headline font-bold text-navy text-base">
                {activeDriver.approvalStatus === 'rejected'
                  ? 'Documents Rejected — Re-upload Required'
                  : 'Your Documents Are Under Review'}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {activeDriver.approvalStatus === 'rejected'
                  ? activeDriver.rejectionReason
                    ? 'Super Admin sent the following rejection reason to your App & WhatsApp:'
                    : 'Admin requested clearer photos of your ID, Driving License, or Vehicle Mulkiya.'
                  : 'Your documents are under review, you will be notified once Super Admin approves your Driver account. Accepting rides is locked until approval.'}
              </p>
              {activeDriver.approvalStatus === 'rejected' && activeDriver.rejectionReason && (
                <div className="p-3 rounded-xl bg-red-50 border-2 border-red-300 text-left text-xs text-red-950 space-y-1">
                  <strong className="text-[10px] font-headline uppercase text-red-700 flex items-center gap-1">
                    <span className="material-symbols-outlined text-sm">report</span>
                    <span>Admin Message (Rejection Reason):</span>
                  </strong>
                  <p className="font-semibold leading-snug">{activeDriver.rejectionReason}</p>
                </div>
              )}
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Driver Name:</span>
                <strong className="text-navy">{activeDriver.name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Selected Vehicle:</span>
                <strong className="text-orange">{activeDriver.vehicleLabel || activeDriver.vehicleType || 'Pickup 1 Ton'}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Plate Number:</span>
                <strong className="font-mono text-navy">{activeDriver.plateNumber || 'PENDING'}</strong>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
                <div className="p-2 rounded bg-white border border-slate-200 flex items-center justify-between">
                  <span>ID (F/B)</span>
                  <strong className="text-emerald-600">{activeDriver.emiratesIdFront ? 'Uploaded ✓' : 'Pending'}</strong>
                </div>
                <div className="p-2 rounded bg-white border border-slate-200 flex items-center justify-between">
                  <span>Driving License</span>
                  <strong className="text-emerald-600">{activeDriver.licensePhoto ? 'Uploaded ✓' : 'Pending'}</strong>
                </div>
                <div className="p-2 rounded bg-white border border-slate-200 flex items-center justify-between">
                  <span>Plate Photo</span>
                  <strong className="text-emerald-600">{activeDriver.platePhoto ? 'Uploaded ✓' : 'Pending'}</strong>
                </div>
                <div className="p-2 rounded bg-white border border-slate-200 flex items-center justify-between">
                  <span>Vehicle Photo</span>
                  <strong className="text-emerald-600">{activeDriver.vehiclePhoto ? 'Uploaded ✓' : 'Pending'}</strong>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="py-2.5 rounded-xl bg-navy text-white font-headline text-xs font-bold cursor-pointer"
              >
                Admin Review Gateway
              </button>
              <button
                type="button"
                onClick={() => {
                  const approved = driverList.find((d) => d.approvalStatus === 'approved');
                  if (approved) {
                    setActiveDriverId(approved.id);
                    showToast('Switched Driver', `Viewing approved driver ${approved.name}.`, 'info');
                  } else {
                    showToast('No Approved Driver', 'Please ask Admin to approve a driver profile.', 'warning');
                  }
                }}
                className="py-2.5 rounded-xl bg-orange text-white font-headline text-xs font-bold cursor-pointer"
              >
                Switch Approved Driver
              </button>
            </div>
          </section>
        ) : (
          <>
            {browserNotifPermission === 'default' && (
              <section className="rounded-xl p-3 border border-amber-300 bg-amber-50 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <strong className="font-headline font-bold text-navy block">
                    Enable Order Bell &amp; Push Notifications
                  </strong>
                  <span className="text-[10px] text-amber-900">
                    Plays the iPhone bell notification tone on every booking &amp; push alert.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playIphoneBellSound({ bypassDebounce: true });
                    void requestBrowserNotifications();
                    showToast('Push Alerts Active ✓', 'iPhone bell notification sound is enabled.', 'success');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-orange text-white font-headline font-bold text-[10px] shrink-0 cursor-pointer"
                >
                  ENABLE 🔔
                </button>
              </section>
            )}
            {appNotifications
              .filter((n) => n.userId === activeDriver.id && !n.readAt)
              .slice(0, 1)
              .map((notif) => (
                <section
                  key={notif.id}
                  className={`rounded-xl p-3 border-2 shadow-sm flex items-start justify-between gap-2 text-xs ${
                    notif.kind === 'rejection'
                      ? 'bg-red-50 border-red-300 text-red-950'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  }`}
                >
                  <div className="space-y-0.5">
                    <strong className="font-headline font-bold block">{notif.title}</strong>
                    <p className="text-[11px] leading-snug">{notif.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => markNotificationRead(notif.id)}
                    className="text-[10px] font-bold px-2 py-1 rounded bg-white border border-slate-200 shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </section>
              ))}
            {/* STRICT SAME-COUNTRY PARTNER FILTER BANNER */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-emerald-900 font-bold">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-emerald-700">public</span>
                <span>{getShowingOrdersForCountryBanner(driverCountryIso)}</span>
              </div>
              <span className="text-[10px] font-mono bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200">
                100% Country Match
              </span>
            </div>

            {/* 1. DRIVER PROFILE CARD */}
            <section className="bg-white rounded-xl p-3.5 border border-light-outline shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => navigate('wallet')}
                  className="relative group block cursor-pointer shrink-0"
                >
                  <div className="w-12 h-12 rounded-full border-2 border-orange overflow-hidden bg-slate-100 shadow flex items-center justify-center">
                    <SmartImage
                      src={activeDriver.photo}
                      alt={activeDriver.name}
                      className="w-full h-full object-cover"
                      fallbackText={activeDriver.name.slice(0, 2).toUpperCase()}
                    />
                  </div>
                  <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="font-headline font-bold text-navy text-sm truncate">{activeDriver.name}</h2>
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded font-mono">
                      Approved ✓
                    </span>
                  </div>
                  {(() => {
                    const driverRatingSummary = getPartnerAverageRating(driveFinance.orders, {
                      partnerId: activeDriver.id,
                      partnerName: activeDriver.name,
                      serviceId: 'drive',
                      rawServiceId: 'drive',
                    });
                    const ratingText =
                      driverRatingSummary.averageRating !== null
                        ? `${driverRatingSummary.formattedRating} ★ (${driverRatingSummary.reviewCount} reviews)`
                        : `${activeDriver.rating.toFixed(1)} ★`;
                    return (
                      <p className="text-[11px] text-slate-500 font-medium">
                        <span className="font-bold text-amber-600">{ratingText}</span> •{' '}
                        {activeDriver.completedTrips} Completed Trips
                      </p>
                    );
                  })()}
                  <span className="text-[11px] text-orange font-bold flex items-center gap-1 mt-0.5 truncate">
                    <span className="material-symbols-outlined text-xs">local_shipping</span>
                    <span>
                      {activeDriver.vehicleLabel || 'Pickup 1 Ton'} • Plate {activeDriver.plateNumber || '48210 AD'}
                    </span>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void logoutPartner();
                }}
                className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold flex flex-col items-center justify-center cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-base">logout</span>
                <span className="text-[9px]">{at.logoutBtn}</span>
              </button>
            </section>

            {/* 1B. DRIVER LOCKED ACTIVE VEHICLE BOX */}
            <section className="bg-white rounded-xl border border-light-outline shadow-sm text-xs overflow-hidden">
              <div className="w-full h-[180px] bg-slate-100 border-b border-slate-200 overflow-hidden">
                <SmartImage
                  src={activeVehicleBannerPhoto}
                  alt={activeVehicleSpec.shortName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">
                    Registered Vehicle
                  </span>
                  <strong className="font-headline text-navy text-xs block truncate">
                    Active Vehicle: {activeVehicleSpec.shortName} -{' '}
                    <span className="text-orange font-mono">{formatAmount(activeVehicleSpec.perKmAed)}/km</span>
                  </strong>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 font-headline font-bold text-[10px] shrink-0">
                  Locked
                </span>
              </div>
            </section>

            {/* 2. DRIVER WALLET & CASH IN HAND QUICK CARD */}
            <section className="bg-gradient-to-r from-navy to-navy-dark text-white rounded-xl p-4 shadow-md space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-[11px] font-headline font-bold text-orange uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-orange text-base">account_balance_wallet</span>
                  {tr('driverWallet', language)}
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-mono font-bold px-2 py-0.5 rounded">
                  Bonus: {activeDriver.tripBonusProgress}/{masterConfig.targetTrips}
                </span>
              </div>

              {balanceVisibility.showPartnerBalance && (
                <div className="bg-white/10 p-3 rounded-lg border border-white/10 text-center">
                  <span className="font-headline font-extrabold text-orange text-lg font-mono">
                    Your Balance: {formatAmount(Math.max(0, activeDriver.walletBalance + activeDriver.bonusBalance))}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('wallet')}
                  className="py-2 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-headline text-[11px] font-bold shadow flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">account_balance</span>
                  <span className="truncate">{tr('withdrawToBank', language)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRefundModalOpen(true)}
                  className="py-2 px-2 rounded-lg bg-white text-navy hover:bg-slate-100 font-headline text-[11px] font-bold shadow flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm text-orange">currency_exchange</span>
                  <span className="truncate">Refund Request</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('wallet')}
                  className="py-2 px-2 rounded-lg bg-orange hover:bg-orange-dark text-white font-headline text-[11px] font-bold shadow flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">card_giftcard</span>
                  <span className="truncate">BONUS</span>
                </button>
              </div>
            </section>

            {/* ADMIN CUSTOM DRIVER ANNOUNCEMENTS / FEATURES */}
            {driverFeatures.length > 0 && (
              <section className="bg-white rounded-xl p-3.5 border border-light-outline shadow-sm space-y-2">
                <h3 className="font-headline text-xs text-navy font-bold uppercase tracking-wider">
                  Active Fleet Services
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {driverFeatures.map((feat) => (
                    <div key={feat.id} className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <strong className="text-navy block truncate">{feat.name}</strong>
                      <span className="text-orange font-mono font-bold">
                        Rate {formatAmount(Number(feat.price) || 15, 0)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 3. MATCHING VEHICLE INCOMING / ACTIVE ORDER */}
            {incomingOrder ? (
              <section className="bg-orange/5 border-2 border-orange rounded-xl p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-headline font-bold text-orange uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange animate-ping" />
                    <span>
                      {incomingOrder.status === 'pending'
                        ? `New ${incomingOrder.vehicleLabel} Order`
                        : `Active Order #${incomingOrder.id}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={triggerRingingAlert}
                    className="text-[10px] bg-red-600 hover:bg-red-700 text-white font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-sm cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-xs">notifications_active</span>
                    <span>ALERT 🔔</span>
                  </button>
                </div>

                {/* PARTNER AMOUNT RECEIVED */}
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-900">Amount Received:</span>
                  <strong className="font-mono text-emerald-700 text-sm">
                    {formatAmount(incomingOrder.driverNet)}
                  </strong>
                </div>

                <div className="bg-white p-3 rounded-lg border border-orange/20 space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="material-symbols-outlined text-emerald-600 text-sm mt-0.5">
                      radio_button_checked
                    </span>
                    <div>
                      <strong className="text-navy block">Pickup: {incomingOrder.pickup}</strong>
                      <span className="text-[11px] text-slate-500">
                        Order #{incomingOrder.id} • {incomingOrder.vehicleLabel}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="material-symbols-outlined text-orange text-sm mt-0.5">location_on</span>
                    <div>
                      <strong className="text-navy block">Drop: {incomingOrder.dropoff}</strong>
                      <span className="text-[11px] text-slate-500">
                        {incomingOrder.distanceKm} KM • {formatDuration(incomingOrder.durationMins)}
                      </span>
                    </div>
                  </div>
                  {typeof incomingOrder.driverDistanceKm === 'number' && (
                    <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-slate-600 flex items-center gap-1">
                        <span className="material-symbols-outlined text-xs text-orange">radar</span>
                        <span>Pickup Distance: {incomingOrder.driverDistanceKm} KM</span>
                      </span>
                      <span
                        className={`font-bold px-2 py-0.5 rounded-full font-mono ${
                          (incomingOrder.matchedRadiusKm ?? 20) > (incomingOrder.searchRadiusKm ?? 20)
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {(incomingOrder.matchedRadiusKm ?? 20) > (incomingOrder.searchRadiusKm ?? 20)
                          ? `Auto-Expanded ${incomingOrder.matchedRadiusKm} KM`
                          : `Within ${incomingOrder.matchedRadiusKm ?? 20} KM Radius`}
                      </span>
                    </div>
                  )}
                </div>

                {(() => {
                  const incFin = driveFinance.orders.find((f) => f.id === incomingOrder.id);
                  const incStage =
                    incFin?.flowStageIndex ??
                    incomingOrder.flowStageIndex ??
                    (incomingOrder.status === 'completed'
                      ? 5
                      : incomingOrder.status === 'in_transit'
                        ? 3
                        : incomingOrder.status === 'accepted'
                          ? 1
                          : 0);
                  const incPayBadge = incFin
                    ? getOrderPaymentBadgeType(incFin)
                    : incomingOrder.collectedPaymentType ||
                      (incomingOrder.paymentMethod === 'cash'
                        ? 'CASH'
                        : incomingOrder.paymentMethod === 'wallet'
                          ? 'ONLINE'
                          : 'CARD');
                  const incClearBadge = incFin
                    ? getOrderPaymentClearLabel(incFin)
                    : incomingOrder.paymentClearStatus ||
                      (incomingOrder.status === 'completed'
                        ? incPayBadge === 'CASH'
                          ? 'Pending Cash Settlement'
                          : 'Clear'
                        : 'Pending');
                  return (
                    <LiveOrderTrackingBar
                      compact
                      stageIndex={incStage}
                      bookingStatus={
                        incomingOrder.status === 'in_transit' ? 'in_progress' : incomingOrder.status
                      }
                      collectedPaymentType={incPayBadge}
                      paymentClearStatus={incClearBadge}
                    />
                  );
                })()}

                {/* DRIVER ACTIONS BY STATUS */}
                {incomingOrder.status === 'pending' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleDeclineOrder}
                      className="py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 active:scale-95 transition-transform text-slate-700 font-headline text-xs font-bold cursor-pointer"
                    >
                      {tr('declineOrder', language)}
                    </button>
                    <button
                      type="button"
                      onClick={handleAcceptOrder}
                      className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition-transform text-white font-headline text-xs font-bold shadow flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">check_circle</span>
                      <span>{tr('acceptOrder', language)}</span>
                    </button>
                  </div>
                )}

                {(incomingOrder.status === 'accepted' || incomingOrder.status === 'in_transit') && (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleSetIncomingStage(2)}
                        className="py-1.5 px-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-headline text-[10px] font-bold cursor-pointer"
                      >
                        On The Way
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSetIncomingStage(3)}
                        className="py-1.5 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-headline text-[10px] font-bold cursor-pointer"
                      >
                        Picked Up
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSetIncomingStage(4)}
                        className="py-1.5 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-headline text-[10px] font-bold cursor-pointer"
                      >
                        On Delivery
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="py-2 px-2 rounded-xl bg-navy text-white font-headline text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                        <span className="material-symbols-outlined text-sm text-orange">photo_camera</span>
                        <span>Upload Pickup Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleUploadProofPhoto('pickupPhoto', e.target.files?.[0])}
                        />
                      </label>
                      <label className="py-2 px-2 rounded-xl bg-emerald-600 text-white font-headline text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                        <span className="material-symbols-outlined text-sm">task_alt</span>
                        <span>Upload Delivery Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleUploadProofPhoto('deliveryPhoto', e.target.files?.[0])}
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={handleMarkDelivered}
                      className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-headline text-xs font-bold shadow cursor-pointer"
                    >
                      {tr('markDelivered', language)}
                    </button>
                  </div>
                )}

                {incomingOrder.status === 'completed' && (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveOrderId(incomingOrder.id);
                        navigate('orders');
                      }}
                      className="py-2 rounded-xl bg-navy text-white font-headline text-xs font-bold cursor-pointer"
                    >
                      {tr('orderDetails', language)}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setInvoiceBill({
                          orderId: incomingOrder.id,
                          serviceId: 'drive',
                          customerName: incomingOrder.customerName || 'Customer',
                          customerAddress: `${incomingOrder.pickup} → ${incomingOrder.dropoff}`,
                          partnerName: activeDriver.name,
                          vehicleInfo: `${incomingOrder.vehicleLabel}${activeDriver.plateNumber ? ` · ${activeDriver.plateNumber}` : ''}`,
                          createdAt: incomingOrder.startTime || incomingOrder.createdAt || 'Recent',
                          status: 'COMPLETED',
                          countryCode: incomingOrder.regionCode || driverCountryIso,
                          paymentMethod: incomingOrder.paymentLabel,
                          distanceKm: incomingOrder.distanceKm,
                          summary: `${incomingOrder.vehicleLabel}: ${incomingOrder.pickup} → ${incomingOrder.dropoff}`,
                          totalAmount: incomingOrder.totalAmount,
                          partnerEarningAmount: incomingOrder.driverNet,
                          adminCommissionAmount: incomingOrder.adminCommission,
                          viewerRole: 'partner',
                        })
                      }
                      className="py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-headline text-xs font-extrabold cursor-pointer"
                    >
                      Bill / Print
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveOrderId(incomingOrder.id);
                        navigate('chat');
                      }}
                      className="py-2 rounded-xl bg-orange text-white font-headline text-xs font-bold cursor-pointer"
                    >
                      Chat Customer
                    </button>
                  </div>
                )}
              </section>
            ) : (
              <section className="bg-white rounded-xl p-4 border border-slate-200 text-center text-xs text-slate-500">
                Waiting for orders matching your vehicle ({activeDriver.vehicleLabel})...
              </section>
            )}

            {/* 3B. DRIVER'S SMART DRIVE BOOKINGS & LIVE STATUS (5 FILTERS) */}
            {(() => {
              const driverAllOrders = orders.filter((o) => {
                if (!isSameCountry(o.regionCode, driverCountryIso)) return false;
                const orderVeh = normalizeVehicleTypeId(o.vehicleType || o.vehicleLabel);
                if (orderVeh !== activeVehicleType) return false;
                if (!o.driverId && o.status === 'pending') {
                  const withinKm = isOrderWithinKmRange({
                    maxRadiusKm: driveMaxKm,
                    orderCountryCode: o.regionCode || driverCountryIso,
                    orderAddress: o.pickup,
                    orderLat: o.pickupLat,
                    orderLng: o.pickupLng,
                    orderDistanceKm: o.distanceKm,
                    partnerLat: liveGpsCoords?.lat ?? driverCoords?.lat,
                    partnerLng: liveGpsCoords?.lng ?? driverCoords?.lng,
                    partnerCity: driverCoords?.city || activeDriver.city,
                  });
                  if (!withinKm.allowed) return false;
                  return true;
                }
                return o.driverId === activeDriver.id;
              });
              const driverCounts = {
                total: driverAllOrders.length,
                accepted: driverAllOrders.filter((o) => {
                  const s = (o.status || 'pending').toLowerCase();
                  return s !== 'pending' && s !== 'cancelled';
                }).length,
                pending: driverAllOrders.filter((o) => (o.status || 'pending').toLowerCase() === 'pending').length,
                cancelled: driverAllOrders.filter((o) => (o.status || 'pending').toLowerCase() === 'cancelled').length,
                inProgress: driverAllOrders.filter((o) => (o.status || 'pending').toLowerCase() === 'in_transit').length,
              };
              const filteredDriverOrders = driverAllOrders.filter((o) => {
                const s = (o.status || 'pending').toLowerCase();
                if (driverOrderFilter === 'all') return true;
                if (driverOrderFilter === 'pending') return s === 'pending';
                if (driverOrderFilter === 'cancelled') return s === 'cancelled';
                if (driverOrderFilter === 'in_progress') return s === 'in_transit';
                return s !== 'pending' && s !== 'cancelled';
              });
              return (
                <section className="bg-white rounded-xl p-4 border border-light-outline shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 gap-2">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-orange">local_shipping</span>
                      <h3 className="font-headline text-title-md text-navy font-bold">
                        Smart Drive Bookings &amp; Live Status
                      </h3>
                    </div>
                    <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-bold">
                      {driverAllOrders.length} Rides
                    </span>
                  </div>

                  <BookingStatusFilterBar
                    filter={driverOrderFilter}
                    onChange={setDriverOrderFilter}
                    counts={driverCounts}
                    theme="light"
                  />

                  <div className="space-y-2">
                    {filteredDriverOrders.length === 0 ? (
                      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                        {driverAllOrders.length === 0
                          ? `No Smart Drive bookings for ${activeDriver.vehicleLabel} yet.`
                          : `No ${driverOrderFilter.replace('_', ' ')} Smart Drive bookings yet.`}
                      </div>
                    ) : (
                      filteredDriverOrders.slice(0, 10).map((ord) => {
                        const st = (ord.status || 'pending').toLowerCase();
                        const finOrd = driveFinance.orders.find((f) => f.id === ord.id);
                        const cardStage =
                          finOrd?.flowStageIndex ??
                          ord.flowStageIndex ??
                          (st === 'completed' ? 5 : st === 'in_transit' ? 3 : st === 'accepted' ? 1 : 0);
                        const cardPayBadge = finOrd
                          ? getOrderPaymentBadgeType(finOrd)
                          : ord.collectedPaymentType ||
                            (ord.paymentMethod === 'cash'
                              ? 'CASH'
                              : ord.paymentMethod === 'wallet'
                                ? 'ONLINE'
                                : 'CARD');
                        const cardClearBadge = finOrd
                          ? getOrderPaymentClearLabel(finOrd)
                          : ord.paymentClearStatus ||
                            (st === 'cancelled'
                              ? 'Refunded'
                              : st === 'completed'
                                ? cardPayBadge === 'CASH'
                                  ? 'Pending Cash Settlement'
                                  : 'Clear'
                                : 'Pending');
                        return (
                          <div
                            key={ord.id}
                            className="p-3 rounded-lg border border-slate-200 bg-slate-50/80 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-headline font-bold text-navy">
                                #{ord.id} · {ord.vehicleLabel}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${
                                  st === 'cancelled'
                                    ? 'bg-rose-100 text-rose-800 border-rose-200'
                                    : st === 'pending'
                                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                                      : st === 'in_transit'
                                        ? 'bg-blue-100 text-blue-800 border-blue-200'
                                        : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                }`}
                              >
                                {st === 'pending'
                                  ? 'Pending'
                                  : st === 'in_transit'
                                    ? 'In Progress'
                                    : st}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-700 truncate">
                              {ord.pickup.split(',')[0]} → {ord.dropoff.split(',')[0]}
                            </p>
                            <LiveOrderTrackingBar
                              compact
                              stageIndex={cardStage}
                              bookingStatus={st === 'in_transit' ? 'in_progress' : st}
                              collectedPaymentType={cardPayBadge}
                              paymentClearStatus={cardClearBadge}
                            />
                            {(() => {
                              const cardRating =
                                finOrd?.customerRating ??
                                (ord.ratedAtIso || ord.reviewText ? ord.rating : 0);
                              const cardReview = finOrd?.customerReview || ord.reviewText;
                              if (!cardRating || cardRating <= 0) return null;
                              return (
                                <div className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-950 space-y-0.5">
                                  <div className="font-extrabold text-amber-700">
                                    {'★'.repeat(cardRating)} ({cardRating}/5 Customer Rating)
                                  </div>
                                  {cardReview && (
                                    <p className="italic text-slate-700">&ldquo;{cardReview}&rdquo;</p>
                                  )}
                                </div>
                              );
                            })()}
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                              <span className="text-[11px] font-bold text-emerald-700">
                                You Received {formatAmount(ord.driverNet)} for this Order
                              </span>
                              <div className="flex items-center gap-1.5">
                                {st === 'pending' && (
                                  <button
                                    type="button"
                                    disabled={hasActiveRideLock}
                                    onClick={() => {
                                      if (hasActiveRideLock) {
                                        showToast(
                                          'Active Order Chal Raha Hai',
                                          SINGLE_ACTIVE_ORDER_LOCK_ERROR,
                                          'error'
                                        );
                                        return;
                                      }
                                      void updateOrder(ord.id, { status: 'accepted' }).then((res) => {
                                        if (!res?.error) setActiveOrderId(ord.id);
                                      });
                                    }}
                                    className={`px-2.5 py-1 rounded text-[10px] font-bold ${
                                      hasActiveRideLock
                                        ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                                        : 'bg-emerald-600 text-white cursor-pointer'
                                    }`}
                                  >
                                    {hasActiveRideLock ? 'Active Order First' : 'Accept'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInvoiceBill({
                                      orderId: ord.id,
                                      serviceId: 'drive',
                                      customerName: ord.customerName || 'Customer',
                                      customerAddress: `${ord.pickup} → ${ord.dropoff}`,
                                      partnerName: ord.driverName || activeDriver.name,
                                      vehicleInfo: `${ord.vehicleLabel}${activeDriver.plateNumber ? ` · ${activeDriver.plateNumber}` : ''}`,
                                      createdAt: ord.startTime || ord.createdAt || 'Recent',
                                      status: st.toUpperCase(),
                                      countryCode: ord.regionCode || driverCountryIso,
                                      paymentMethod: ord.paymentLabel,
                                      distanceKm: ord.distanceKm,
                                      summary: `${ord.vehicleLabel}: ${ord.pickup} → ${ord.dropoff}`,
                                      totalAmount: ord.totalAmount,
                                      partnerEarningAmount: ord.driverNet,
                                      adminCommissionAmount: ord.adminCommission,
                                      viewerRole: 'partner',
                                    })
                                  }
                                  className="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-extrabold cursor-pointer inline-flex items-center gap-0.5"
                                >
                                  <span className="material-symbols-outlined text-[12px]">
                                    receipt_long
                                  </span>
                                  <span>Bill</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveOrderId(ord.id);
                                    navigate('orders');
                                  }}
                                  className="px-2.5 py-1 rounded bg-navy text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Details
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              );
            })()}

            {/* 4. LIVE REAL GOOGLE GPS DELIVERY RADAR */}
            {(() => {
              const mapOrder = incomingOrder || activeOrder;
              return (
                <section className="bg-white rounded-xl p-4 border border-light-outline shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <h3 className="font-headline text-title-md text-navy font-bold flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-navy">radar</span>
                      Live GPS Map • Roads &amp; Streets
                    </h3>
                    <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded font-mono">
                      {mapOrder.distanceKm} KM
                    </span>
                  </div>

                  <LiveRouteMap
                    apiKey={mapsApiKey}
                    quotaExceeded={quotaExceeded}
                    pickupLabel={mapOrder.pickup}
                    dropoffLabel={mapOrder.dropoff}
                    pickupCoords={{ lat: mapOrder.pickupLat, lng: mapOrder.pickupLng }}
                    dropoffCoords={{ lat: mapOrder.dropoffLat, lng: mapOrder.dropoffLng }}
                    encodedPolyline={mapOrder.encodedPolyline}
                    driverProgress={mapOrder.status === 'completed' ? 0.92 : 0.45}
                    driverLabel={activeDriver.name}
                    liveGpsCoords={liveGpsCoords}
                    onRequestLiveGps={requestLiveGps}
                    language={language}
                    region={countryCode}
                    heightClass="h-60"
                  />

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveOrderId(mapOrder.id);
                        navigate('map');
                      }}
                      className="py-2 rounded-lg bg-navy text-white font-headline font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm text-orange">navigation</span>
                      <span>OPEN GPS MAP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveOrderId(mapOrder.id);
                        navigate('chat');
                      }}
                      className="py-2 rounded-lg bg-slate-100 text-navy font-headline font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm text-orange">chat</span>
                      <span>CHAT CUSTOMER</span>
                    </button>
                  </div>
                </section>
              );
            })()}
          </>
        )}

        <ReferralQrScannerPanel
          accountId={activeDriver.id}
          accountRole="partner"
          accountName={activeDriver.name}
          referralCode={activeDriver.referralCode}
          rewardAmountLabel={formatAmount(
            masterConfig.partnerReferralBonusAed ??
              partnerReferralAmount ??
              masterConfig.referralBonusAed ??
              60
          )}
          onScannedResult={(parsed) =>
            showToast(
              'QR Verified ✓',
              `Scanned code ${parsed.code}${parsed.uid ? ` (ID: ${parsed.uid})` : ''}`,
              'success'
            )
          }
          onNotify={(msg) => showToast('Referral QR', msg, 'info')}
        />

        <CompanyContactCard title="Driver Support & HQ" />
      </main>

      <RefundRequestModal
        open={refundModalOpen}
        onClose={() => setRefundModalOpen(false)}
        requesterRole="driver"
        initialOrderId={incomingOrder?.id}
      />

      <PartnerPaymentCollectionModal
        isOpen={Boolean(paymentModalState)}
        onClose={() => setPaymentModalState(null)}
        order={
          paymentModalState
            ? ({
                id: paymentModalState.ord.id,
                customerName: paymentModalState.ord.customerName,
                summary: `${paymentModalState.ord.vehicleLabel}: ${paymentModalState.ord.pickup} → ${paymentModalState.ord.dropoff}`,
                amount: paymentModalState.ord.driverNet,
                countryCode: paymentModalState.ord.regionCode,
                currentPaymentMethod: paymentModalState.ord.paymentLabel,
                serviceLabel: 'Smart Drive',
              } satisfies PaymentCollectionModalOrder)
            : null
        }
        onConfirm={handleConfirmDriverPayment}
      />

      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
        onNotify={(msg) => showToast('Invoice', msg, 'info')}
      />

      <BottomNav active="driver-home" />
    </div>
  );
};
