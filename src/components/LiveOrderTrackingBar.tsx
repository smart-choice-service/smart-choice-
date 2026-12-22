import React from 'react';
import {
  type CollectedPaymentType,
  getLiveTrackingStepsForService,
  HOME_SERVICE_LIVE_TRACKING_STEPS,
  isHomeServiceId,
  isSpaServiceId,
  isTaxiServiceId,
  type PaymentClearStatus,
  SPA_LIVE_TRACKING_STEPS,
  TAXI_LIVE_TRACKING_STEPS,
  UNIFIED_LIVE_TRACKING_STEPS,
} from '../utils/serviceFinanceStore';

export interface LiveOrderTrackingBarProps {
  stageIndex: number;
  serviceId?: string;
  bookingStatus?: string;
  collectedPaymentType?: CollectedPaymentType;
  paymentClearStatus?: PaymentClearStatus;
  compact?: boolean;
  dark?: boolean;
  steps?: readonly string[];
  showPaymentSummary?: boolean;
}

const STEP_SHORT_LABELS: readonly string[] = [
  'Placed',
  'Assigned',
  'On Way',
  'Picked Up',
  'On Delivery',
  'Delivered',
];

const SPA_STEP_SHORT_LABELS: readonly string[] = [
  'Order Placed',
  'Partner Assigned',
  'On The Way',
  'Arrived',
  'Service Started',
  'Completed',
];

const TAXI_STEP_SHORT_LABELS: readonly string[] = [
  'Placed',
  'Assigned',
  'On Way',
  'Picked Up',
  'On Trip',
  'Dropped Off',
];

const HOME_SERVICE_STEP_SHORT_LABELS: readonly string[] = [
  'Order Placed',
  'Partner Assigned',
  'Partner On The Way',
  'Arrived',
  'Service Started',
  'Completed',
];

const TAXI_STEP_COLORS: ReadonlyArray<{
  dot: string;
  bar: string;
  activeLight: string;
  activeDark: string;
  pulse?: boolean;
}> = [
  {
    dot: 'bg-slate-500',
    bar: 'bg-slate-500',
    activeLight: 'bg-slate-100 border-slate-400 text-slate-900 shadow-xs',
    activeDark: 'bg-slate-700/60 border-slate-400 text-slate-100',
  },
  {
    dot: 'bg-orange-500',
    bar: 'bg-orange-500',
    activeLight: 'bg-orange-50 border-orange-400 text-orange-900 shadow-xs',
    activeDark: 'bg-orange-500/20 border-orange-400 text-orange-200',
  },
  {
    dot: 'bg-blue-500',
    bar: 'bg-blue-500',
    activeLight: 'bg-blue-50 border-blue-400 text-blue-900 shadow-xs',
    activeDark: 'bg-blue-500/20 border-blue-400 text-blue-200',
  },
  {
    dot: 'bg-purple-500',
    bar: 'bg-purple-500',
    activeLight: 'bg-purple-50 border-purple-400 text-purple-900 shadow-xs',
    activeDark: 'bg-purple-500/20 border-purple-400 text-purple-200',
  },
  {
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-500',
    activeLight: 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-xs',
    activeDark: 'bg-emerald-500/20 border-emerald-400 text-emerald-200',
    pulse: true,
  },
  {
    dot: 'bg-green-800',
    bar: 'bg-green-800',
    activeLight: 'bg-green-800 border-green-900 text-white shadow-xs',
    activeDark: 'bg-green-700 border-green-500 text-white',
  },
];

const STEP_ICONS: readonly string[] = [
  'receipt_long',
  'person_check',
  'directions_run',
  'inventory_2',
  'local_shipping',
  'verified',
];

const SPA_STEP_ICONS: readonly string[] = [
  'receipt_long',
  'person_check',
  'directions_run',
  'location_on',
  'play_circle',
  'verified',
];

const TAXI_STEP_ICONS: readonly string[] = [
  'receipt_long',
  'person_check',
  'local_taxi',
  'hail',
  'directions_car',
  'verified',
];

const HOME_SERVICE_STEP_ICONS: readonly string[] = [
  'receipt_long',
  'person_check',
  'directions_run',
  'location_on',
  'play_circle',
  'verified',
];

export function resolvePaymentBadgeClass(
  paymentType?: CollectedPaymentType,
  dark = false
): string {
  if (paymentType === 'CASH') {
    return dark
      ? 'bg-rose-500/20 text-rose-300 border-rose-400/50'
      : 'bg-rose-100 text-rose-800 border-rose-300';
  }
  if (paymentType === 'CARD') {
    return dark
      ? 'bg-blue-500/20 text-blue-300 border-blue-400/50'
      : 'bg-blue-100 text-blue-800 border-blue-300';
  }
  return dark
    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
    : 'bg-emerald-100 text-emerald-800 border-emerald-300';
}

export function resolvePaymentClearClass(
  clearStatus?: PaymentClearStatus,
  dark = false
): string {
  if (clearStatus === 'Clear') {
    return dark
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
      : 'bg-emerald-100 text-emerald-800 border-emerald-300';
  }
  if (clearStatus === 'Pending Cash Settlement') {
    return dark
      ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
      : 'bg-amber-100 text-amber-900 border-amber-300';
  }
  if (clearStatus === 'On Hold') {
    return dark
      ? 'bg-orange-500/20 text-orange-300 border-orange-400/50'
      : 'bg-orange-100 text-orange-900 border-orange-300';
  }
  if (clearStatus === 'Refunded') {
    return dark
      ? 'bg-rose-500/20 text-rose-300 border-rose-400/50'
      : 'bg-rose-100 text-rose-800 border-rose-300';
  }
  return dark
    ? 'bg-slate-700/60 text-slate-300 border-slate-600'
    : 'bg-slate-100 text-slate-700 border-slate-300';
}

export const LiveOrderTrackingBar: React.FC<LiveOrderTrackingBarProps> = ({
  stageIndex,
  serviceId,
  bookingStatus,
  collectedPaymentType,
  paymentClearStatus,
  compact = false,
  dark = false,
  steps,
  showPaymentSummary = true,
}) => {
  const isCancelled = (bookingStatus || '').toLowerCase() === 'cancelled';
  const useSpaSteps =
    isSpaServiceId(serviceId) ||
    steps === SPA_LIVE_TRACKING_STEPS ||
    (Array.isArray(steps) && steps[3] === 'Arrived' && steps[4] === 'Service Started');
  const useTaxiSteps =
    !useSpaSteps &&
    (isTaxiServiceId(serviceId) ||
      steps === TAXI_LIVE_TRACKING_STEPS ||
      (Array.isArray(steps) && steps[4] === 'On Trip'));
  const useHomeServiceSteps =
    !useSpaSteps &&
    !useTaxiSteps &&
    (isHomeServiceId(serviceId) ||
      steps === HOME_SERVICE_LIVE_TRACKING_STEPS ||
      (Array.isArray(steps) &&
        steps[2] === 'Partner On The Way' &&
        steps[3] === 'Arrived' &&
        steps[4] === 'Service Started'));
  const resolvedSteps = steps || getLiveTrackingStepsForService(serviceId);
  const totalSteps = resolvedSteps.length || 6;
  const clampedStage = Math.max(0, Math.min(totalSteps - 1, Math.round(stageIndex || 0)));
  const currentStepLabel =
    resolvedSteps[clampedStage] ||
    (useSpaSteps
      ? SPA_LIVE_TRACKING_STEPS[clampedStage]
      : useTaxiSteps
        ? TAXI_LIVE_TRACKING_STEPS[clampedStage]
        : useHomeServiceSteps
          ? HOME_SERVICE_LIVE_TRACKING_STEPS[clampedStage]
          : UNIFIED_LIVE_TRACKING_STEPS[clampedStage]) ||
    'Order Placed';
  const progressPct = isCancelled
    ? 0
    : Math.round((clampedStage / Math.max(1, totalSteps - 1)) * 100);

  if (isCancelled) {
    return (
      <div
        className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
          dark
            ? 'bg-rose-950/40 border-rose-500/40 text-rose-200'
            : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}
      >
        <div className="flex items-center gap-1.5 font-extrabold">
          <span className="material-symbols-outlined text-[16px]">cancel</span>
          <span>Live Tracking Stopped · Order Cancelled</span>
        </div>
        {showPaymentSummary && paymentClearStatus && (
          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-black uppercase ${resolvePaymentClearClass(
              paymentClearStatus,
              dark
            )}`}
          >
            {paymentClearStatus}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border ${compact ? 'p-2.5 space-y-2' : 'p-3 space-y-2.5'} ${
        dark
          ? 'bg-slate-900/70 border-slate-700/80 text-white'
          : 'bg-slate-50/90 border-slate-200 text-slate-900'
      }`}
    >
      {/* Top Status + Payment Badges */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              useTaxiSteps
                ? `${TAXI_STEP_COLORS[clampedStage]?.dot || 'bg-slate-500'} ${
                    clampedStage < totalSteps - 1 ? 'animate-pulse' : ''
                  }`
                : clampedStage >= totalSteps - 1
                  ? 'bg-emerald-500'
                  : 'bg-orange-500 animate-pulse'
            }`}
          />
          <span
            className={`font-extrabold truncate ${
              compact ? 'text-[11px]' : 'text-xs'
            } ${dark ? 'text-white' : 'text-slate-900'}`}
          >
            Live: {useTaxiSteps ? TAXI_STEP_SHORT_LABELS[clampedStage] || currentStepLabel : currentStepLabel}
          </span>
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
              dark ? 'bg-slate-800 text-slate-300' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {clampedStage + 1}/{totalSteps}
          </span>
          {useTaxiSteps && clampedStage < totalSteps - 1 && (
            <span className={`text-[10px] font-semibold truncate ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
              Next: {TAXI_STEP_SHORT_LABELS[clampedStage + 1]}
            </span>
          )}
        </div>

        {showPaymentSummary && (collectedPaymentType || paymentClearStatus) && (
          <div className="flex flex-wrap items-center gap-1 shrink-0">
            {collectedPaymentType && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-black uppercase ${resolvePaymentBadgeClass(
                  collectedPaymentType,
                  dark
                )}`}
              >
                {collectedPaymentType}
              </span>
            )}
            {paymentClearStatus && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${resolvePaymentClearClass(
                  paymentClearStatus,
                  dark
                )}`}
              >
                {paymentClearStatus === 'Clear' ? 'Clear ✓' : paymentClearStatus}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Progress Track */}
      <div
        className={`w-full h-1.5 rounded-full overflow-hidden ${
          dark ? 'bg-slate-800' : 'bg-slate-200'
        }`}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            useTaxiSteps
              ? `${TAXI_STEP_COLORS[clampedStage]?.bar || 'bg-slate-500'} ${
                  TAXI_STEP_COLORS[clampedStage]?.pulse ? 'animate-pulse' : ''
                }`
              : clampedStage >= totalSteps - 1
                ? 'bg-emerald-500'
                : 'bg-gradient-to-r from-orange-500 to-emerald-500'
          }`}
          style={{ width: `${Math.max(8, progressPct)}%` }}
        />
      </div>

      {/* 6 Unified Steps Grid */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
        {resolvedSteps.map((fullLabel, idx) => {
          const isDone = idx < clampedStage || (clampedStage === totalSteps - 1 && idx === totalSteps - 1);
          const isCurrent = idx === clampedStage;
          const shortLabel = useSpaSteps
            ? SPA_STEP_SHORT_LABELS[idx] || fullLabel
            : useTaxiSteps
              ? TAXI_STEP_SHORT_LABELS[idx] || fullLabel
              : useHomeServiceSteps
                ? HOME_SERVICE_STEP_SHORT_LABELS[idx] || fullLabel
                : steps
                  ? fullLabel
                  : STEP_SHORT_LABELS[idx] || fullLabel;
          const icon = useSpaSteps
            ? SPA_STEP_ICONS[idx] || 'radio_button_checked'
            : useTaxiSteps
              ? TAXI_STEP_ICONS[idx] || 'radio_button_checked'
              : useHomeServiceSteps
                ? HOME_SERVICE_STEP_ICONS[idx] || 'radio_button_checked'
                : STEP_ICONS[idx] || 'radio_button_checked';
          const taxiColor = useTaxiSteps ? TAXI_STEP_COLORS[idx] : undefined;
          const stepCls = useTaxiSteps
            ? isCurrent
              ? dark
                ? taxiColor?.activeDark || 'bg-slate-700 border-slate-400 text-white'
                : taxiColor?.activeLight || 'bg-slate-100 border-slate-400 text-slate-900'
              : isDone
                ? dark
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : dark
                  ? 'bg-slate-800/60 border-slate-700 text-slate-500'
                  : 'bg-slate-50 border-slate-200 text-slate-400'
            : isCurrent && clampedStage < totalSteps - 1
              ? dark
                ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                : 'bg-orange-50 border-orange-400 text-orange-900 shadow-xs'
              : isDone
                ? dark
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : dark
                  ? 'bg-slate-800/60 border-slate-700 text-slate-500'
                  : 'bg-white border-slate-200 text-slate-400';
          return (
            <div
              key={`${idx}-${fullLabel}`}
              title={fullLabel}
              className={`rounded-lg border px-1.5 py-1 flex flex-col items-center text-center gap-0.5 transition-colors ${stepCls} ${
                useTaxiSteps && isCurrent && taxiColor?.pulse ? 'animate-pulse' : ''
              }`}
            >
              <span className="material-symbols-outlined text-[13px] leading-none">
                {isDone && (!isCurrent || clampedStage === totalSteps - 1) ? 'check_circle' : icon}
              </span>
              <span
                className={`leading-tight font-bold ${
                  compact ? 'text-[9px]' : 'text-[9.5px]'
                }`}
              >
                {compact || useTaxiSteps ? shortLabel : fullLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
