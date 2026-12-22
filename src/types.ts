export type ScreenId =
  | 'customer-home'
  | 'driver-home'
  | 'map'
  | 'orders'
  | 'chat'
  | 'wallet'
  | 'admin';

export type UserRole = 'customer' | 'driver' | 'admin';

export type VehicleTypeId = 'bike' | 'car' | 'pickup1ton' | 'pickup3ton' | 'recovery' | 'pickup15ton';

export type PaymentMethodType = 'cash' | 'card' | 'online' | 'apple' | 'wallet' | 'mobile_account' | 'company_bank' | 'company_mobile' | 'company_global';

export type LanguageCode =
  | 'en'
  | 'ar'
  | 'ur'
  | 'ur_roman'
  | 'hi'
  | 'bn'
  | 'tl'
  | 'ml'
  | 'ta'
  | 'fa'
  | 'tr'
  | 'fr'
  | 'es'
  | 'ru'
  | 'zh';

export type DriverApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface VehiclePricingOverride {
  baseFareAed: number;
  perKmAed: number;
  active: boolean;
  name?: string;
  shortName?: string;
  eta?: string;
  photo?: string;
}

export type OtpMode = 'test' | 'live';
export type AdminLiveOtpChannel = 'whatsapp' | 'sms';

export interface OtpGatewayStatus {
  isPreviewEnv: boolean;
  effectiveMode: OtpMode;
  whatsappConfigured: boolean;
  whatsappBusinessNumber?: string;
  smsConfigured: boolean;
  firebaseConfigured?: boolean;
}

export interface FirebaseWebConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
}

export type HeaderMediaMode = 'video' | 'photo' | 'solid';

export interface HeaderMediaConfig {
  mode: HeaderMediaMode;
  videoUrl: string;
  posterUrl: string;
  autoplay: boolean;
  loop: boolean;
  muted: boolean;
  playbackRate: number;
  overlayOpacity: number;
  overlayTint: string;
  blurPx: number;
  showOnCustomer: boolean;
  showOnDriver: boolean;
  showOnLogin: boolean;
  showOnAdmin: boolean;
  lightWhiteOverlayMigrated?: boolean;
}

export interface AppMasterConfig {
  appName: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  vatPct: number;
  welcomeBonusAed: number;
  referralBonusAed?: number;
  customerReferralBonusAed?: number;
  partnerReferralBonusAed?: number;
  targetTrips: number;
  targetBonusAed: number;
  otpMode: OtpMode;
  adminLiveOtpChannel: AdminLiveOtpChannel;
  whatsappBusinessNumber?: string;
  whatsappPhoneNumberId?: string;
  whatsappAccessToken?: string;
  whatsappTemplateName?: string;
  firebaseApiKey?: string;
  showAdsBox: boolean;
  ads: AdSlide[];
  showSendBox: boolean;
  whatYouCanSend: string[];
  showFeaturesBox: boolean;
  customFeatures: CustomFeature[];
  vehiclePricing: Record<VehicleTypeId, VehiclePricingOverride>;
  vehicleCommissions?: Record<VehicleTypeId, number>;
  driverSearchRadiusKm?: number;
  autoPaymentRoutingEnabled?: boolean;
  autoVerifyDocuments?: boolean;
  autoApproveDocs6Hours?: boolean;
  autoApproveHours?: number;
  headerMedia?: HeaderMediaConfig;
  balanceVisibility?: {
    showPartnerBalance: boolean;
    showCustomerBalance: boolean;
    showCompanyBalance?: boolean;
    updatedAt?: string;
  };
}

export interface SavedCard {
  id: string;
  bank: string;
  type: string;
  network: 'VISA' | 'MASTERCARD' | 'APPLE_PAY' | 'GOOGLE_PAY' | 'IBAN' | 'MOBILE_ACCOUNT';
  last4: string;
  cardHolder: string;
  exp: string;
  isDefault: boolean;
  logoBg: string;
  logoText: string;
  accountNumber?: string;
  countryCode?: string;
  ownerUserId?: string;
  ownerRole?: 'customer' | 'driver';
}

export interface CompanyContact {
  phone: string;
  email: string;
  whatsapp: string;
  address: string;
}

export interface AdSlide {
  id: string;
  type: 'photo' | 'video';
  duration: number;
  tag: string;
  tagColor: string;
  title: string;
  text: string;
  mediaUrl: string;
  btnText: string;
  country: string;
  active: boolean;
}

export interface CustomFeature {
  id: string;
  name: string;
  photo: string;
  price: string;
  audience: string;
  active: boolean;
  createdAt?: string;
  featuredUntil?: string;
}

export interface WithdrawHistoryItem {
  id: string;
  userId?: string;
  roleScope: 'customer' | 'driver';
  txType:
    | 'Withdraw'
    | 'Bonus'
    | 'Trip Earning'
    | 'Cash Payment'
    | 'Refund'
    | 'Mobile Transfer'
    | 'Payment Sent To Provider'
    | 'External Payment';
  title: string;
  subtitle: string;
  amountAed: number;
  amountText: string;
  status: string;
  bank?: string;
  iban?: string;
  orderId?: string;
  iconName: string;
  isPositive?: boolean;
  createdAt?: string;
  fromCountryCode?: string;
  toCountryCode?: string;
}

export interface AppNotificationRecord {
  id: string;
  userId: string;
  role: 'customer' | 'driver';
  title: string;
  message: string;
  kind: 'rejection' | 'approval' | 'refund' | 'info';
  whatsappSent: boolean;
  whatsappMessageId?: string;
  createdAt: string;
  readAt?: string | null;
}

export type RefundRequestStatus =
  | 'pending'
  | 'approved_cash'
  | 'approved_bank'
  | 'approved_mobile'
  | 'approved_wallet'
  | 'rejected';

export interface RefundRequestRecord {
  id: string;
  orderId: string;
  requesterId: string;
  requesterRole: 'customer' | 'driver';
  requesterName: string;
  requesterPhone: string;
  requesterPhoto: string;
  amountAed: number;
  reason: string;
  status: RefundRequestStatus;
  refundMethod?: 'cash' | 'bank' | 'mobile' | 'wallet' | null;
  bankName?: string | null;
  accountNumber?: string | null;
  adminNote?: string | null;
  whatsappSent: boolean;
  resolvedAt?: string | null;
  createdAt: string;
}

export interface GlobalAutoTransactionRecord {
  id: string;
  orderId: string;
  payerId: string;
  payerName: string;
  payerPhoto: string;
  driverId: string;
  driverName: string;
  countryCode: string;
  countryName: string;
  countryFlag: string;
  currencyCode: string;
  currencySymbol: string;
  exchangeRate: number;
  paymentMethod: PaymentMethodType;
  totalAed: number;
  adminCommissionPct: number;
  adminShareAed: number;
  driverShareAed: number;
  localAmount: number;
  localAdminShare: number;
  localDriverShare: number;
  status: 'Success' | 'Pending';
  settledAt?: string | null;
  createdAt: string;
}

export interface GlobalAccountSummary {
  totalGlobalBalanceAed: number;
  todayInAed: number;
  todayOutAed: number;
  pendingAutoPayoutsAed: number;
  pendingAutoPayoutsCount: number;
  totalCommissionAed: number;
  totalSuccessCount: number;
}

export interface UserProfile {
  id: string;
  role: 'customer' | 'driver';
  name: string;
  phone: string;
  email: string;
  photo: string;
  countryCode: string;
  city?: string;
  language: LanguageCode;
  vehicleType?: VehicleTypeId;
  vehicleLabel?: string;
  plateNumber?: string;
  platePhoto?: string;
  emiratesIdFront?: string;
  emiratesIdBack?: string;
  licensePhoto?: string;
  vehicleRegPhoto?: string;
  vehiclePhoto?: string;
  approvalStatus: DriverApprovalStatus;
  rejectionReason?: string;
  rejectedAt?: string;
  isOnline: boolean;
  walletBalance: number;
  bonusBalance: number;
  todayEarning: number;
  weekEarning: number;
  completedTrips: number;
  tripBonusProgress: number;
  cashInHand: number;
  companyDue?: number;
  totalCompanyDeducted?: number;
  cardTotal: number;
  cashTotal: number;
  walletTotal: number;
  rating: number;
  currentLat?: number;
  currentLng?: number;
  referralCode?: string;
  referredBy?: string;
  referralCount?: number;
  referralBonusAed?: number;
}

export interface OrderRecord {
  id: string;
  invoiceNo: string;
  customerId: string;
  customerName: string;
  driverId: string;
  driverName: string;
  vehicleType: VehicleTypeId;
  vehicleLabel: string;
  plateNumber: string;
  pickup: string;
  dropoff: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  distanceKm: number;
  durationMins: number;
  encodedPolyline?: string;
  regionCode?: string;
  autoSettled?: boolean;
  baseFare: number;
  distanceCharge: number;
  vatPct?: number;
  vatAmount: number;
  totalAmount: number;
  adminCommissionPct: number;
  adminCommission: number;
  driverNet: number;
  paymentMethod: PaymentMethodType;
  paymentLabel: string;
  status: 'pending' | 'accepted' | 'in_transit' | 'completed' | 'cancelled';
  pickupPhoto: string;
  deliveryPhoto: string;
  customerPhoto?: string;
  customerSignature: string;
  rating: number;
  reviewText?: string;
  ratedAtIso?: string;
  startTime: string;
  endTime: string;
  createdAt: string;
  searchRadiusKm?: number;
  matchedRadiusKm?: number;
  driverDistanceKm?: number;
  rejectedDriverIds?: string[];
  flowStageIndex?: number;
  flowStageLabel?: string;
  collectedPaymentType?: 'CASH' | 'CARD' | 'ONLINE';
  paymentClearStatus?: 'Pending' | 'Pending Cash Settlement' | 'On Hold' | 'Clear' | 'Refunded';
  collectedByPartnerName?: string;
  paymentCollectedAtIso?: string;
  lastDispatchedAt?: string;
  acceptDeadlineIso?: string;
}

export interface ChatMessageRecord {
  id: string;
  orderId: string;
  senderRole: 'customer' | 'driver' | 'admin';
  senderName: string;
  msgType: 'text' | 'image' | 'voice' | 'location';
  text: string;
  mediaData?: string;
  durationSec?: number;
  lat?: number;
  lng?: number;
  address?: string;
  time: string;
  createdAt: string;
}

export type ManagerPermissionKey = 'orders' | 'payments' | 'drivers' | 'customers' | 'chat';

export interface AdminManagerPermissions {
  orders: boolean;
  payments: boolean;
  drivers: boolean;
  customers: boolean;
  chat: boolean;
}

export interface AdminManagerAccount {
  id: string;
  name: string;
  mobile: string;
  pin?: string;
  permissions: AdminManagerPermissions;
  active: boolean;
  createdAt: string;
  lastLogin?: string;
}

export interface AdminSessionInfo {
  type: 'super_admin' | 'manager';
  managerId?: string;
  name: string;
  mobile: string;
  permissions: AdminManagerPermissions;
}

export interface MasterAdminAccount {
  name: string;
  mobile: string;
  gmail: string;
  pin?: string;
  createdAt: string;
  isSetupComplete: boolean;
  faceRegistered: boolean;
  faceLockEnabled?: boolean;
  faceLockoutUntil: number;
  failedFaceAttempts: number;
}

export interface ToastMessage {
  id: string;
  title: string;
  body: string;
  variant?: 'info' | 'success' | 'warning' | 'error';
}
