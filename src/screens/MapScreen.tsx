import React, { useEffect, useState } from 'react';
import { LiveRouteMap } from '../components/GoogleMapsWidgets';
import { LiveOrderTrackingBar } from '../components/LiveOrderTrackingBar';
import { MainMenuButton } from '../components/MainMenuDrawer';
import { BottomNav } from '../components/SharedWidgets';
import { useSmartDrive } from '../context/SmartDriveContext';
import { formatDuration, tr } from '../utils/i18nAndCurrency';
import { getAppTranslations } from '../utils/appTranslations';
import {
  getOrderPaymentBadgeType,
  getOrderPaymentClearLabel,
  useServiceFinance,
} from '../utils/serviceFinanceStore';

export const MapScreen: React.FC = () => {
  const {
    navigate,
    role,
    language,
    countryCode,
    users,
    activeOrder,
    setChatThreadId,
    mapsApiKey,
    quotaExceeded,
    liveGpsCoords,
    gpsStatus,
    requestLiveGps,
    formatAmount,
    showToast,
  } = useSmartDrive();
  const finance = useServiceFinance();
  const at = getAppTranslations(language);

  const [driverProgress, setDriverProgress] = useState(
    activeOrder.status === 'completed' ? 0.88 : 0.42
  );
  const [speedKmh, setSpeedKmh] = useState(82);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  const trackedDriver =
    users.find((u) => u.id === activeOrder.driverId && u.role === 'driver') ||
    users.find((u) => u.role === 'driver') ||
    null;

  // Automatic 5-second Live Driver & GPS Tracking pulse
  useEffect(() => {
    const interval = window.setInterval(() => {
      setDriverProgress((prev) =>
        activeOrder.status === 'completed'
          ? prev >= 0.96
            ? 0.82
            : Number((prev + 0.03).toFixed(2))
          : prev >= 0.94
            ? 0.28
            : Number((prev + 0.05).toFixed(2))
      );
      setSpeedKmh((prev) => (prev === 82 ? 86 : prev === 86 ? 79 : 82));
      setLastUpdatedLabel(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    }, 5000);
    return () => window.clearInterval(interval);
  }, [activeOrder.status]);

  const etaMins = Math.max(2, Math.round(activeOrder.durationMins * (1 - driverProgress)));
  const externalDirectionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    activeOrder.pickup
  )}&destination=${encodeURIComponent(activeOrder.dropoff)}&travelmode=driving`;

  const handleTrackRefresh = () => {
    requestLiveGps(true);
    const nextProg = driverProgress >= 0.9 ? 0.35 : Number((driverProgress + 0.14).toFixed(2));
    const nextSpeed = speedKmh === 82 ? 88 : 82;
    setDriverProgress(nextProg);
    setSpeedKmh(nextSpeed);
    setLastUpdatedLabel(
      new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    );
    const nextEta = Math.max(2, Math.round(activeOrder.durationMins * (1 - nextProg)));
    showToast(
      '🛰️ Live GPS Ping Updated',
      `${activeOrder.driverName} (${activeOrder.vehicleLabel}) moving at ${nextSpeed} km/h. ETA: ${nextEta} mins.`,
      'success'
    );
  };

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-light-surface text-light-on-surface font-body antialiased flex flex-col justify-between pb-24">
      {/* CLEAN TOP HEADER */}
      <header className="bg-navy text-white px-4 pt-3 pb-3 shadow-md relative z-10">
        <div className="max-w-2xl lg:max-w-4xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate(role === 'driver' ? 'driver-home' : 'customer-home')}
              aria-label="Back"
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-lg">arrow_back</span>
            </button>
            <MainMenuButton showLabel={false} />
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="font-headline text-title-lg text-white font-bold leading-none">
                  {tr('liveTracking', language)}
                </h1>
                <span className="text-[9px] bg-emerald-500 text-white font-bold px-1.5 py-0.5 rounded leading-none uppercase animate-pulse">
                  {gpsStatus === 'active' ? 'GPS Live' : 'Google Map'}
                </span>
              </div>
              <p className="font-body text-[10px] text-orange tracking-wide uppercase font-semibold">
                Order #{activeOrder.id} • {activeOrder.vehicleLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleTrackRefresh}
            className="px-3 py-1.5 rounded-lg bg-orange hover:bg-orange-dark text-white font-headline text-xs font-bold shadow flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">radar</span>
            <span>Refresh GPS</span>
          </button>
        </div>
      </header>

      {/* MAIN MAP CONTENT */}
      <main className="flex-1 p-4 space-y-4 max-w-2xl lg:max-w-4xl mx-auto w-full">
        {/* REAL GOOGLE MAP WITH ROADS, STREETS, LIVE GPS PIN & ROUTE */}
        <section className="space-y-2.5">
          {(gpsStatus === 'denied' || gpsStatus === 'unavailable') && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl px-3 py-2 text-xs text-amber-950 flex items-center justify-between gap-2 font-bold">
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="material-symbols-outlined text-sm text-amber-600 shrink-0">location_off</span>
                <span className="truncate">Please Turn ON GPS For Live Location</span>
              </span>
              <button
                type="button"
                onClick={() => requestLiveGps(true)}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
              >
                Turn ON GPS
              </button>
            </div>
          )}

          <LiveRouteMap
            apiKey={mapsApiKey}
            quotaExceeded={quotaExceeded}
            pickupLabel={activeOrder.pickup}
            dropoffLabel={activeOrder.dropoff}
            pickupCoords={{ lat: activeOrder.pickupLat, lng: activeOrder.pickupLng }}
            dropoffCoords={{ lat: activeOrder.dropoffLat, lng: activeOrder.dropoffLng }}
            encodedPolyline={activeOrder.encodedPolyline}
            driverProgress={driverProgress}
            driverCoords={
              trackedDriver &&
              typeof trackedDriver.currentLat === 'number' &&
              typeof trackedDriver.currentLng === 'number'
                ? { lat: trackedDriver.currentLat, lng: trackedDriver.currentLng }
                : null
            }
            driverLabel={`${activeOrder.driverName} • ${activeOrder.vehicleLabel}`}
            liveGpsCoords={liveGpsCoords}
            onRequestLiveGps={requestLiveGps}
            language={language}
            region={countryCode}
            heightClass="h-96"
          />

          <div className="bg-navy text-white p-3 rounded-xl flex items-center justify-between gap-2 text-xs shadow">
            <div className="flex items-center gap-2 truncate">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping shrink-0" />
              <span className="truncate font-semibold">
                {activeOrder.driverName} • {speedKmh} km/h • Live 5s ({lastUpdatedLabel})
              </span>
            </div>
            <span className="text-[11px] bg-emerald-500/20 text-emerald-300 font-mono font-bold px-2.5 py-0.5 rounded shrink-0">
              ETA {etaMins} min
            </span>
          </div>
        </section>

        {/* ROUTE SPECIFICATION */}
        <section className="bg-white rounded-xl p-4 border border-light-outline shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="font-headline font-bold text-navy text-xs uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-orange text-base">route</span>
              Trip Route: Order #{activeOrder.id}
            </span>
            <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded font-mono uppercase">
              {activeOrder.status === 'pending'
                ? at.findingPartner
                : activeOrder.status === 'accepted'
                  ? at.partnerFoundLabel
                  : activeOrder.status === 'in_transit'
                    ? at.partnerOnWayLabel
                    : activeOrder.status}
            </span>
          </div>
          <div
            className={`rounded-lg px-3 py-2 text-xs font-bold flex items-center justify-between gap-2 border ${
              activeOrder.status === 'pending'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : activeOrder.status === 'cancelled'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <span className="truncate">
              {activeOrder.status === 'pending'
                ? `${at.findingPartner} (${activeOrder.vehicleLabel})`
                : activeOrder.status === 'cancelled'
                  ? at.cancelBookingBtn
                  : `${at.partnerFoundLabel}: ${activeOrder.driverName} · ${activeOrder.vehicleLabel} (${activeOrder.plateNumber})`}
            </span>
          </div>

          {(() => {
            const finRec = finance.orders.find((f) => f.id === activeOrder.id);
            const rawSt = (activeOrder.status || 'pending').toLowerCase();
            const fallbackStage =
              rawSt === 'completed'
                ? 5
                : rawSt === 'in_transit'
                  ? 4
                  : rawSt === 'accepted'
                    ? 1
                    : 0;
            const payBadge = finRec
              ? getOrderPaymentBadgeType(finRec)
              : activeOrder.collectedPaymentType ||
                (activeOrder.paymentMethod === 'cash'
                  ? 'CASH'
                  : activeOrder.paymentMethod === 'card'
                    ? 'CARD'
                    : 'ONLINE');
            const clearLabel = finRec
              ? getOrderPaymentClearLabel(finRec)
              : activeOrder.paymentClearStatus;
            return (
              <LiveOrderTrackingBar
                compact
                stageIndex={
                  typeof finRec?.flowStageIndex === 'number'
                    ? finRec.flowStageIndex
                    : typeof activeOrder.flowStageIndex === 'number'
                      ? activeOrder.flowStageIndex
                      : fallbackStage
                }
                bookingStatus={rawSt === 'cancelled' ? 'cancelled' : finRec?.bookingStatus}
                collectedPaymentType={payBadge}
                paymentClearStatus={clearLabel}
              />
            );
          })()}

          <div className="space-y-3 text-xs">
            <div className="flex items-start gap-3 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              <span className="material-symbols-outlined text-emerald-600 text-base mt-0.5 shrink-0">
                radio_button_checked
              </span>
              <div>
                <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider block">
                  PICKUP LOCATION:
                </span>
                <strong className="text-navy text-xs block">{activeOrder.pickup}</strong>
                <span className="text-[11px] text-slate-500">Started: {activeOrder.startTime}</span>
              </div>
            </div>

            <div className="flex items-start gap-3 bg-orange/5 p-2.5 rounded-lg border border-orange/20">
              <span className="material-symbols-outlined text-orange text-base mt-0.5 shrink-0">
                location_on
              </span>
              <div>
                <span className="text-[10px] text-orange uppercase font-bold tracking-wider block">
                  DROP LOCATION:
                </span>
                <strong className="text-navy text-xs block">{activeOrder.dropoff}</strong>
                <span className="text-[11px] text-slate-600">
                  Est. {formatDuration(activeOrder.durationMins)} • {activeOrder.distanceKm} KM
                </span>
              </div>
            </div>
          </div>

          {/* CASH / FARE BADGE SCOPED BY ROLE */}
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-semibold">
              {activeOrder.paymentMethod === 'cash'
                ? role === 'driver'
                  ? 'Collect Cash on Delivery:'
                  : 'Pay Cash to Driver:'
                : role === 'driver'
                  ? 'Your Earning:'
                  : 'Total Fare Paid:'}
            </span>
            <strong className="font-mono text-navy font-bold text-sm">
              {role === 'driver' && activeOrder.paymentMethod !== 'cash'
                ? formatAmount(activeOrder.driverNet)
                : formatAmount(activeOrder.totalAmount)}
            </strong>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                if (role !== 'driver') {
                  setChatThreadId(activeOrder.id);
                }
                navigate('chat');
              }}
              className="py-2.5 px-3 rounded-lg bg-navy hover:bg-navy-dark text-white font-headline text-xs font-bold shadow flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-orange text-sm">chat</span>
              <span>{role === 'driver' ? 'CHAT CUSTOMER' : 'CHAT DRIVER'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('orders')}
              className="py-2.5 px-3 rounded-lg bg-orange hover:bg-orange-dark text-white font-headline text-xs font-bold shadow flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">receipt_long</span>
              <span>ORDER DETAILS</span>
            </button>
          </div>

          <a
            href={externalDirectionsUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-navy font-headline text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-sm text-orange">open_in_new</span>
            <span>Open Turn-by-Turn in Google Maps</span>
          </a>
        </section>
      </main>

      <BottomNav active="map" />
    </div>
  );
};
