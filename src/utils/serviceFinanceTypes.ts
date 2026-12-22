export type AppServiceId =
  | 'eats'
  | 'mart'
  | 'marketplace'
  | 'drive'
  | 'homeservices'
  | 'spa';

export type PaymentMethodOption =
  | 'Card'
  | 'Apple Pay'
  | 'Wallet'
  | 'COD'
  | 'Cash'
  | 'Bank Transfer'
  | 'Raast'
  | 'Mobile Pay'
  | 'JazzCash'
  | 'Easypaisa'
  | 'Online'
  | 'Global Bank';

export type PayoutRuleType =
  | 'weekly_monday_bank'
  | 'weekly_bank'
  | 'escrow_hold_3_days_bank'
  | 'daily_wallet_withdraw_bank'
  | 'on_completion_wallet';

export type PaymentTimingRule =
  | 'full_checkout'
  | 'online_only_no_cod'
  | 'driver_collect_or_online'
  | 'split_50_advance_50_completion'
  | 'advance_100_online';

export type OrderPayoutStatus =
  | 'Pending Escrow'
  | '3-Day Return Hold'
  | 'Hold Pending Release'
  | 'In Partner Wallet'
  | 'Cash Udhaar Recorded'
  | 'Scheduled Weekly Bank'
  | 'Partially Paid'
  | 'Paid to Bank'
  | 'Refunded';

export interface PayoutPaymentHistoryEntry {
  id: string;
  date: string;
  dateIso: string;
  originalAmount: number;
  paidAmount: number;
  cumulativePaidAmount: number;
  remainingAmount: number;
  note?: string;
  overLimitConfirmed?: boolean;
}

export const UDHAAR_BLOCK_THRESHOLD = 500;

export type CommissionServiceKey =
  | 'eats'
  | 'mart'
  | 'spa'
  | 'marketplace'
  | 'taxi'
  | 'delivery'
  | 'homeservices'
  | 'drive';

export type CommissionTypeOption = 'percentage' | 'fixed';

export interface ServiceCommissionSetting {
  serviceKey: CommissionServiceKey;
  serviceName: string;
  commissionType: CommissionTypeOption;
  commissionValue: number;
  minCommission: number;
  vatPct?: number;
  active: boolean;
  updatedAtIso?: string;
}

export interface ServiceRuleConfig {
  serviceId: AppServiceId;
  serviceTitle: string;
  partnerRoleLabel: string;
  flowSteps: string[];
  platformCommissionPct: number;
  partnerSharePct: number;
  commissionType?: CommissionTypeOption;
  commissionValue?: number;
  minCommission?: number;
  commissionActive?: boolean;
  vatPct?: number;
  codAllowed: boolean;
  allowedMethods: PaymentMethodOption[];
  paymentTimingRule: PaymentTimingRule;
  advancePct: number;
  remainingPct: number;
  payoutRuleType: PayoutRuleType;
  holdDays: number;
  payoutScheduleLabel: string;
  paymentRuleDescription: string;
  escrowCollectionNote: string;
}

export type BookingDecisionStatus =
  | 'pending'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'expired';

export interface CustomerBookingStatusInfo {
  status: BookingDecisionStatus;
  label: string;
  shortLabel: string;
  subLabel: string;
  tone: 'amber' | 'emerald' | 'blue' | 'slate' | 'red';
  isAccepted: boolean;
  isCancelled: boolean;
  isPending: boolean;
  isCompleted: boolean;
  cancelledBy?: 'customer' | 'partner' | 'admin';
  cancelReason?: string;
  acceptedAt?: string;
  cancelledAt?: string;
}

export interface ServiceOrderItemPhoto {
  name?: string;
  photoUrl: string;
  qty?: number;
}

export type CollectedPaymentType = 'CASH' | 'CARD' | 'ONLINE';

export type PaymentClearStatus =
  | 'Clear'
  | 'Pending Cash Settlement'
  | 'On Hold'
  | 'Pending'
  | 'Refunded';

export const UNIFIED_LIVE_TRACKING_STEPS = [
  'Order Placed',
  'Partner Assigned',
  'Partner On The Way',
  'Picked Up',
  'On Delivery',
  'Delivered / Completed',
] as const;

export const SPA_LIVE_TRACKING_STEPS = [
  'Order Placed',
  'Partner Assigned',
  'On The Way',
  'Arrived',
  'Service Started',
  'Completed',
] as const;

export const TAXI_LIVE_TRACKING_STEPS = [
  'Placed',
  'Assigned',
  'On Way',
  'Picked Up',
  'On Trip',
  'Dropped Off / Completed',
] as const;

export const HOME_SERVICE_LIVE_TRACKING_STEPS = [
  'Order Placed',
  'Partner Assigned',
  'Partner On The Way',
  'Arrived',
  'Service Started',
  'Completed',
] as const;

export function isSpaServiceId(serviceId?: string | null): boolean {
  const raw = String(serviceId || '').trim().toLowerCase();
  return raw === 'spa' || raw === 'spa center' || raw.startsWith('spa ');
}

export function isTaxiServiceId(serviceId?: string | null): boolean {
  const raw = String(serviceId || '').trim().toLowerCase();
  return raw === 'taxi' || raw.startsWith('taxi ') || raw.startsWith('taxi_');
}

export function isHomeServiceId(serviceId?: string | null): boolean {
  const raw = String(serviceId || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return (
    raw === 'homeservices' ||
    raw === 'homeservice' ||
    raw === 'home_service' ||
    raw === 'home_services' ||
    raw.startsWith('home_service')
  );
}

export function getLiveTrackingStepsForService(
  serviceId?: string | null
): readonly string[] {
  if (isSpaServiceId(serviceId)) return SPA_LIVE_TRACKING_STEPS;
  if (isTaxiServiceId(serviceId)) return TAXI_LIVE_TRACKING_STEPS;
  if (isHomeServiceId(serviceId)) return HOME_SERVICE_LIVE_TRACKING_STEPS;
  return UNIFIED_LIVE_TRACKING_STEPS;
}

export function getLiveTrackingStepLabel(
  serviceId: string | undefined | null,
  stageIndex: number,
  fallback = 'Order Placed'
): string {
  const steps = getLiveTrackingStepsForService(serviceId);
  const idx = Math.max(0, Math.min(steps.length - 1, Math.round(stageIndex || 0)));
  return steps[idx] || fallback;
}

export interface ServiceFinanceOrderRecord {
  id: string;
  serviceId: AppServiceId;
  rawServiceId?: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  customerPhoto?: string;
  orderPhoto?: string;
  itemPhotos?: ServiceOrderItemPhoto[];
  acceptDeadlineIso?: string;
  partnerId: string;
  partnerName: string;
  partnerAliases?: string[];
  providerId?: string;
  providerName?: string;
  sellerCustomerId?: string;
  category?: string;
  summary: string;
  amount: number;
  originalAmount?: number;
  paymentMethod: PaymentMethodOption;
  collectedPaymentType?: CollectedPaymentType;
  paymentClearStatus?: PaymentClearStatus;
  paymentCollectedAtIso?: string;
  collectedByPartnerName?: string;
  stageTimestamps?: Record<number, string>;
  advancePaidAmount: number;
  remainingDueAmount: number;
  platformCollectedByEats: boolean;
  commissionPct: number;
  eatsCommissionAmount: number;
  partnerEarningAmount: number;
  originalPartnerShare?: number;
  partnerPaidAmount?: number;
  partnerRemainingAmount?: number;
  payoutPaymentHistory?: PayoutPaymentHistoryEntry[];
  flowStageIndex: number;
  flowStageLabel: string;
  bookingStatus?: BookingDecisionStatus;
  acceptedAt?: string;
  acceptedBy?: string;
  cancelledAt?: string;
  cancelledBy?: 'customer' | 'partner' | 'admin';
  cancelReason?: string;
  deliveryOtp?: string;
  otpVerified?: boolean;
  deliveredAt?: string;
  holdDaysRemaining?: number;
  holdReleaseAt?: string;
  hasComplaint?: boolean;
  complaintNote?: string;
  collectionMode?: 'online_to_eats' | 'cash_in_hand';
  udhaarAddedAmount?: number;
  udhaarDeductedAmount?: number;
  netPartnerCreditedAmount?: number;
  payoutStatus: OrderPayoutStatus;
  countryCode: string;
  orderCountry?: string;
  orderCity?: string;
  companyCommissionPaid?: boolean;
  companyCommissionPaidAt?: string;
  companyCommissionPaidBy?: string;
  createdAt: string;
  createdAtIso?: string;
  therapistName?: string;
  therapistGender?: 'Female' | 'Male' | 'Shemale / Other';
  therapistRole?: string;
  therapistPhoto?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  serviceStartedAtIso?: string;
  serviceTimeCompletedAtIso?: string;
  serviceCompletedAtIso?: string;
  serviceElapsedSeconds?: number;
  baseDurationMinutes?: number;
  timerEarningAmount?: number;
  customerRating?: number;
  customerReview?: string;
  ratedAtIso?: string;
  vehicleType?: string;
  vehicleLabel?: string;
  plateNumber?: string;
  customerLat?: number;
  customerLng?: number;
  hasExplicitLocation?: boolean;
  rejectedPartnerIds?: string[];
  lastDispatchedAtIso?: string;
  fulfillmentType?: 'delivery' | 'pickup';
  deliveryCharge?: number;
  distanceKm?: number;
  assignedRiderId?: string;
  assignedRiderName?: string;
  assignedRiderMobile?: string;
  assignedRiderPhoto?: string;
  assignedRiderVehicleType?: string;
  assignedRiderPlateNumber?: string;
  deliveryDispatchStatus?: string;
}

export interface PartnerWithdrawalRequest {
  id: string;
  serviceId: AppServiceId;
  rawServiceId?: string;
  partnerId: string;
  partnerIdAccountNumber?: string;
  partnerName: string;
  partnerMobile?: string;
  partnerEmail?: string;
  partnerIdNumber?: string;
  countryCode: string;
  amount: number;
  originalAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  paymentHistory?: PayoutPaymentHistoryEntry[];
  destinationType: 'Bank' | 'Mobile Pay';
  providerName: string;
  accountDetail: string;
  status: 'Pending' | 'Partially Paid' | 'Paid to Bank';
  createdAt: string;
  createdAtIso?: string;
  paidAt?: string;
}

export interface UdhaarLedgerEntry {
  id: string;
  type: 'cash_commission_debit' | 'direct_payment' | 'online_job_offset' | 'admin_adjustment';
  orderId?: string;
  amount: number;
  paymentMethod?: string;
  note: string;
  createdAt: string;
  createdAtIso: string;
}

export interface PartnerUdhaarAccount {
  partnerKey: string;
  partnerId: string;
  partnerName: string;
  serviceId: AppServiceId;
  udhaarBalance: number;
  totalCommissionEarnedByEats: number;
  totalUdhaarIncurred: number;
  totalUdhaarRepaid: number;
  totalPartnerNetEarned: number;
  isBlocked: boolean;
  updatedAtIso: string;
  entries: UdhaarLedgerEntry[];
}

export interface ServiceFinanceState {
  schemaVersion?: number;
  rules: Record<AppServiceId, ServiceRuleConfig>;
  commissionConfigs?: Record<CommissionServiceKey, ServiceCommissionSetting>;
  orders: ServiceFinanceOrderRecord[];
  withdrawals: PartnerWithdrawalRequest[];
  udhaarAccounts?: Record<string, PartnerUdhaarAccount>;
  companyCommissionSettlements?: Record<
    string,
    { paid: boolean; paidAt?: string; paidBy?: string }
  >;
}
