import React, { useEffect } from 'react';
import { getPartnerAccounts } from '../utils/authStorage';
import {
  hydrateDeliveryStateFromServer,
  useDeliveryBoyStore,
  type DeliveryDispatchOrderStage,
} from '../utils/deliveryBoyStore';
import type { ServiceFinanceOrderRecord } from '../utils/serviceFinanceStore';

export interface CustomerAssignedRiderCardProps {
  orderId: string;
  serviceOrder?: Partial<ServiceFinanceOrderRecord> | null;
  fulfillmentType?: 'delivery' | 'pickup';
  bookingStatus?: string;
  customerLat?: number;
  customerLng?: number;
  onOpenGroupChat?: (orderId: string) => void;
  compact?: boolean;
  dark?: boolean;
}

function calcKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Math.round(R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))) * 10) / 10;
}

function getLiveStageMeta(stage: DeliveryDispatchOrderStage, hasRider: boolean): {
  stepIndex: number;
  title: string;
  badgeText: string;
  subText: string;
  toneClass: string;
} {
  if (stage === 'cancelled') {
    return {
      stepIndex: 0,
      title: 'Delivery Cancelled',
      badgeText: 'Cancelled',
      subText: 'This delivery order has been cancelled.',
      toneClass: 'bg-red-500/15 text-red-600 border-red-400/30',
    };
  }
  if (stage === 'delivered') {
    return {
      stepIndex: 4,
      title: 'Delivered Successfully',
      badgeText: 'Delivered',
      subText: 'Order delivered safely to customer.',
      toneClass: 'bg-emerald-500/15 text-emerald-600 border-emerald-400/30',
    };
  }
  if (stage === 'out_for_delivery') {
    return {
      stepIndex: 3,
      title: 'Out for Delivery',
      badgeText: 'On the Way · Live',
      subText: 'Rider has left the store and is heading to your address.',
      toneClass: 'bg-amber-500/15 text-amber-600 border-amber-400/30',
    };
  }
  if (stage === 'picked_up') {
    return {
      stepIndex: 2,
      title: 'Order Picked Up',
      badgeText: 'Picked Up',
      subText: 'Delivery Boy collected your order from store.',
      toneClass: 'bg-indigo-500/15 text-indigo-600 border-indigo-400/30',
    };
  }
  if (stage === 'assigned' && hasRider) {
    return {
      stepIndex: 1,
      title: 'Delivery Boy Assigned',
      badgeText: 'Rider Assigned',
      subText: 'Rider accepted your order and is heading to pickup.',
      toneClass: 'bg-sky-500/15 text-sky-600 border-sky-400/30',
    };
  }
  return {
    stepIndex: 0,
    title: 'Waiting for Delivery Boy',
    badgeText: 'Searching Rider',
    subText: 'Matching the nearest available Delivery Boy for your order.',
    toneClass: 'bg-slate-500/15 text-slate-600 border-slate-400/30',
  };
}

function renderVehicleIcon(vehicleType?: string) {
  const v = String(vehicleType || '').toLowerCase();
  if (v.includes('car') || v.includes('sedan') || v.includes('van')) {
    return <span className="material-symbols-outlined text-[14px] text-sky-500">directions_car</span>;
  }
  if (v.includes('truck') || v.includes('pickup')) {
    return <span className="material-symbols-outlined text-[14px] text-sky-500">local_shipping</span>;
  }
  return <span className="material-symbols-outlined text-[14px] text-sky-500">two_wheeler</span>;
}

export const CustomerAssignedRiderCard: React.FC<CustomerAssignedRiderCardProps> = ({
  orderId,
  serviceOrder,
  fulfillmentType,
  bookingStatus,
  customerLat,
  customerLng,
  onOpenGroupChat,
  compact = false,
  dark = false,
}) => {
  const deliveryStore = useDeliveryBoyStore();

  useEffect(() => {
    void hydrateDeliveryStateFromServer();
  }, [orderId]);

  if (fulfillmentType === 'pickup' || serviceOrder?.fulfillmentType === 'pickup') {
    return null;
  }

  const dispatch = orderId ? deliveryStore.dispatchOrders[orderId] : undefined;

  // Determine exact assigned rider ID strictly from active dispatch or confirmed serviceOrder (NEVER fall back to another rider)
  const dispatchStageRaw = (
    dispatch?.stage ||
    (serviceOrder?.deliveryDispatchStatus as DeliveryDispatchOrderStage | undefined) ||
    (bookingStatus === 'completed' || serviceOrder?.bookingStatus === 'completed'
      ? 'delivered'
      : bookingStatus === 'cancelled' || serviceOrder?.bookingStatus === 'cancelled'
        ? 'cancelled'
        : 'awaiting_store')
  ) as DeliveryDispatchOrderStage;

  const isDispatchAssigned =
    Boolean(dispatch?.assignedRiderId) && dispatch?.stage !== 'awaiting_store';
  const isSvcOrderAssigned =
    Boolean(serviceOrder?.assignedRiderId) &&
    serviceOrder?.deliveryDispatchStatus !== 'awaiting_store' &&
    (!dispatch || dispatch.stage !== 'awaiting_store');

  const exactRiderId = isDispatchAssigned
    ? dispatch!.assignedRiderId
    : isSvcOrderAssigned
      ? serviceOrder!.assignedRiderId!
      : '';

  // Strictly match ONLY this exact riderId from store / partner accounts — NEVER pick another rider
  const storeRider = exactRiderId ? deliveryStore.riders[exactRiderId] : undefined;
  const matchedPartnerAcc = exactRiderId
    ? getPartnerAccounts().find((p) => p.id === exactRiderId)
    : undefined;

  const exactRiderName = exactRiderId
    ? (isDispatchAssigned ? dispatch?.assignedRiderName : '') ||
      storeRider?.name ||
      serviceOrder?.assignedRiderName ||
      matchedPartnerAcc?.name ||
      'Assigned Delivery Boy'
    : '';

  const exactRiderMobile = exactRiderId
    ? (isDispatchAssigned ? dispatch?.assignedRiderMobile : '') ||
      storeRider?.mobile ||
      serviceOrder?.assignedRiderMobile ||
      matchedPartnerAcc?.mobile ||
      ''
    : '';

  const exactRiderPhoto = exactRiderId
    ? (isDispatchAssigned ? dispatch?.assignedRiderPhoto : '') ||
      storeRider?.photoUrl ||
      serviceOrder?.assignedRiderPhoto ||
      matchedPartnerAcc?.photoUrl ||
      ''
    : '';

  const exactRiderVehicle = exactRiderId
    ? (isDispatchAssigned ? dispatch?.assignedRiderVehicleType : '') ||
      matchedPartnerAcc?.registrationProfile?.deliveryDetails?.vehicleType ||
      storeRider?.vehicleType ||
      matchedPartnerAcc?.vehicleDetails?.vehicleType ||
      serviceOrder?.assignedRiderVehicleType ||
      ''
    : '';

  const rawPlate = exactRiderId
    ? (isDispatchAssigned ? dispatch?.assignedRiderPlateNumber : '') ||
      matchedPartnerAcc?.registrationProfile?.deliveryDetails?.plateNumber ||
      storeRider?.plateNumber ||
      matchedPartnerAcc?.vehicleDetails?.vehicleNumberPlate ||
      serviceOrder?.assignedRiderPlateNumber ||
      ''
    : '';
  const cleanPlate =
    rawPlate && rawPlate.trim().toUpperCase() !== 'PENDING-PLATE' ? rawPlate.trim() : '';

  const isCycleNoPlate =
    /bicycle|cycle|e-bike|ebike|scooter/i.test(exactRiderVehicle) && !cleanPlate;

  const riderRating = storeRider?.averageRating ? storeRider.averageRating.toFixed(1) : '4.9';
  const targetLat = customerLat ?? dispatch?.customerLat ?? serviceOrder?.customerLat;
  const targetLng = customerLng ?? dispatch?.customerLng ?? serviceOrder?.customerLng;
  const liveKmToCustomer =
    exactRiderId &&
    typeof storeRider?.lat === 'number' &&
    typeof storeRider?.lng === 'number' &&
    typeof targetLat === 'number' &&
    typeof targetLng === 'number'
      ? calcKm(storeRider.lat, storeRider.lng, targetLat, targetLng)
      : dispatch?.distanceKm;

  const effectiveStage: DeliveryDispatchOrderStage =
    !exactRiderId &&
    dispatchStageRaw !== 'cancelled' &&
    dispatchStageRaw !== 'delivered'
      ? 'awaiting_store'
      : dispatchStageRaw;

  const stageMeta = getLiveStageMeta(effectiveStage, Boolean(exactRiderId));
  const steps = ['Assigned', 'Picked Up', 'On Way', 'Delivered'];

  const shellClass = dark
    ? 'bg-slate-900/90 border-slate-700/80 text-slate-100'
    : 'bg-slate-50/95 border-slate-200 text-slate-900';

  const mutedClass = dark ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className={`rounded-2xl border ${compact ? 'p-3' : 'p-3.5'} ${shellClass} space-y-2.5`}>
      {/* Top Live Status Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <span className="text-[11px] font-extrabold uppercase tracking-wider truncate">
            Live Delivery Status
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${stageMeta.toneClass}`}
        >
          {effectiveStage === 'delivered' ? (
            <span className="material-symbols-outlined text-[12px]">check_circle</span>
          ) : effectiveStage === 'out_for_delivery' || effectiveStage === 'picked_up' ? (
            <span className="material-symbols-outlined text-[12px]">navigation</span>
          ) : (
            <span className="material-symbols-outlined text-[12px]">schedule</span>
          )}
          {stageMeta.badgeText}
        </span>
      </div>

      {/* 4-Step Live Progress Bar */}
      {effectiveStage !== 'cancelled' && (
        <div className="grid grid-cols-4 gap-1.5">
          {steps.map((lbl, idx) => {
            const stepNum = idx + 1;
            const active = stageMeta.stepIndex >= stepNum;
            const current = stageMeta.stepIndex === stepNum;
            return (
              <div key={lbl} className="space-y-1">
                <div
                  className={`h-1.5 rounded-full transition-all ${
                    active
                      ? current && effectiveStage !== 'delivered'
                        ? 'bg-amber-500 animate-pulse'
                        : 'bg-emerald-500'
                      : dark
                        ? 'bg-slate-700'
                        : 'bg-slate-200'
                  }`}
                />
                <p
                  className={`text-[9px] font-bold text-center truncate ${
                    active
                      ? dark
                        ? 'text-emerald-300'
                        : 'text-emerald-700'
                      : mutedClass
                  }`}
                >
                  {lbl}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Exact Assigned Rider Card OR Searching State */}
      {exactRiderId ? (
        <div
          className={`rounded-xl border p-2.5 flex items-center justify-between gap-2.5 ${
            dark ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-200/90 shadow-xs'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {exactRiderPhoto ? (
              <img
                src={exactRiderPhoto}
                alt={exactRiderName}
                className="w-11 h-11 rounded-full object-cover border-2 border-emerald-400/50 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                {exactRiderName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-extrabold truncate">{exactRiderName}</p>
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 text-[9px] font-bold">
                  <span className="material-symbols-outlined text-[11px]">verified_user</span>
                  Verified
                </span>
                <span className="text-[10px] font-bold text-amber-500">★ {riderRating}</span>
              </div>

              <div className={`flex items-center gap-1.5 flex-wrap text-[11px] mt-0.5 ${mutedClass}`}>
                <span className="inline-flex items-center gap-1 font-semibold">
                  {renderVehicleIcon(exactRiderVehicle)}
                  {exactRiderVehicle || 'Delivery Vehicle'}
                </span>
                {cleanPlate ? (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                      dark ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {cleanPlate}
                  </span>
                ) : isCycleNoPlate ? (
                  <span className="text-[10px] italic">No Plate Needed</span>
                ) : null}
              </div>

              <div className={`flex items-center gap-2 text-[10px] mt-0.5 ${mutedClass}`}>
                <span>ID: #{exactRiderId.slice(-6).toUpperCase()}</span>
                {typeof liveKmToCustomer === 'number' && liveKmToCustomer > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-sky-600 font-semibold">
                    <span className="material-symbols-outlined text-[11px]">location_on</span>
                    {liveKmToCustomer} km
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {exactRiderMobile && (
              <a
                href={`tel:${exactRiderMobile}`}
                title={`Call ${exactRiderName}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
              >
                <span className="material-symbols-outlined text-[13px]">call</span>
                <span>Call</span>
              </a>
            )}
            {onOpenGroupChat && (
              <button
                type="button"
                onClick={() => onOpenGroupChat(orderId)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold transition-colors"
              >
                <span className="material-symbols-outlined text-[13px]">chat</span>
                <span>Chat</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
            dark ? 'bg-slate-800/60 border-slate-700' : 'bg-white border-dashed border-slate-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[17px]">inventory_2</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{stageMeta.title}</p>
              <p className={`text-[10px] ${mutedClass}`}>{stageMeta.subText}</p>
            </div>
          </div>
          {onOpenGroupChat && (
            <button
              type="button"
              onClick={() => onOpenGroupChat(orderId)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold shrink-0"
            >
              <span className="material-symbols-outlined text-[13px]">chat</span>
              <span>Group Chat</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
