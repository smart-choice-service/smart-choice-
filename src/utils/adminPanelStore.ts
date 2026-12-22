import { useEffect, useState } from 'react';
import { fetchSharedBootstrapData } from './sharedBootstrapClient';
import {
  getCustomerAccounts,
  getPartnerAccounts,
  PartnerAccount,
  PartnerRegistrationProfile,
  updateCustomerAccountFromAdmin,
  updatePartnerAccountApproval,
  updatePartnerAccountFromAdmin,
} from './authStorage';
import { sortWithSevenDayTop } from './newBusinessPromo';
import { buildPartnerIdAccountNumber } from './partnerIdAccount';
import {
  AdminStoredServiceOrder,
  getAdminServiceOrders,
  getManagedAdSlides,
  getManagedOffers,
  getManagedServices,
  saveManagedOffers,
  saveManagedService,
  saveMultipleManagedServicesEnabled,
} from './adminServicesStore';
import {
  ALL_COUNTRIES,
  findCountryByCode,
  findCountryByQuery,
  getCurrencyMeta,
} from '../data/countriesData';
import { getCitiesForCountry } from '../data/countryCityAreasData';
import { inferCountryIso } from './countryMatching';

export type AdminRole =
  | 'super_admin'
  | 'manager'
  | 'clerk'
  | 'supervisor'
  | 'bike_admin'
  | 'pickup_admin'
  | 'recovery_admin'
  | 'spa_admin'
  | 'eats_admin'
  | 'mart_admin'
  | 'marketplace_admin'
  | 'homeservices_admin'
  | 'sub_admin'
  | 'support_admin'
  | 'account_admin';

export const ADMIN_ROLE_OPTIONS: Array<{ value: AdminRole; label: string }> = [
  { value: 'manager', label: 'Manager' },
  { value: 'clerk', label: 'Clerk' },
  { value: 'supervisor', label: 'Supervisor' },
  { value: 'sub_admin', label: 'Sub Admin' },
  { value: 'support_admin', label: 'Support Admin' },
  { value: 'account_admin', label: 'Account Admin' },
  { value: 'spa_admin', label: 'SPA Admin' },
  { value: 'eats_admin', label: 'Eats Admin' },
  { value: 'mart_admin', label: 'Mart Admin' },
  { value: 'marketplace_admin', label: 'Marketplace Admin' },
  { value: 'homeservices_admin', label: 'Home Service Admin' },
  { value: 'bike_admin', label: 'Bike Admin' },
  { value: 'pickup_admin', label: 'Pickup Admin' },
  { value: 'recovery_admin', label: 'Recovery Admin' },
  { value: 'super_admin', label: 'Super Admin' },
];

export interface AdminAccessItem {
  id: string;
  label: string;
  group: '8 Services' | 'Core & Operations';
}

export const ADMIN_SERVICE_ACCESS_ITEMS: AdminAccessItem[] = [
  { id: 'services-hub', label: '05a. All 8 Services Hub & Controls', group: '8 Services' },
  { id: 'km-range', label: '05b. Kilometer Range (8 Services)', group: '8 Services' },
  { id: 'spa', label: '05. SPA Center', group: '8 Services' },
  { id: 'drive', label: '06. Smart Drive', group: '8 Services' },
  { id: 'eats', label: '07. Smart Eats', group: '8 Services' },
  { id: 'marketplace', label: '08. Marketplace', group: '8 Services' },
  { id: 'homeservices', label: '09. Home Service', group: '8 Services' },
  { id: 'mart', label: '10. MART', group: '8 Services' },
  { id: 'taxi', label: '10b. Taxi Service', group: '8 Services' },
  { id: 'delivery-boys', label: '10c. Delivery Boy (Riders & Rates)', group: '8 Services' },
  { id: 'owner-live', label: '00. Owner Live Dashboard', group: 'Core & Operations' },
  { id: 'managers', label: '01a. Company Managers', group: 'Core & Operations' },
  { id: 'dashboard', label: '02. Main Dashboard', group: 'Core & Operations' },
  { id: 'live-orders', label: '02a. Live Orders (All 8)', group: 'Core & Operations' },
  { id: 'delivery-cash', label: 'Delivery > Cash Collection', group: 'Core & Operations' },
  { id: 'delivery-emergency', label: 'Emergency (SOS Alerts)', group: 'Core & Operations' },
  { id: 'delivery-accidents', label: 'Delivery > Accident Reports', group: 'Core & Operations' },
  { id: 'my-commission', label: 'MY COMMISSION EARNING', group: 'Core & Operations' },
  { id: 'settlement-48h', label: '48h Partner Payment Control', group: 'Core & Operations' },
  { id: 'partner-warning', label: 'Partner Warning / Announcement Control', group: 'Core & Operations' },
  { id: 'credit-udhar', label: 'Credit / Udhar (1 Month Due)', group: 'Core & Operations' },
  { id: 'company-accounts', label: 'Company Bank Accounts', group: 'Core & Operations' },
  { id: 'payment-proofs', label: 'Customer Payment Photos', group: 'Core & Operations' },
  { id: 'customer-partner-accounts', label: 'Customer & Partner Accounts', group: 'Core & Operations' },
  { id: 'referral-tracking', label: 'Referrals (Send & Join)', group: 'Core & Operations' },
  { id: 'users-partners', label: 'Users Management - Customer & Partner', group: 'Core & Operations' },
  { id: 'partner-management', label: 'Partner Management (All 8)', group: 'Core & Operations' },
  { id: 'users', label: '03. User Management', group: 'Core & Operations' },
  { id: 'providers', label: '04. Provider & Docs', group: 'Core & Operations' },
  { id: 'manage-services', label: '04b. Add & Edit Services', group: 'Core & Operations' },
  { id: 'payments', label: '11. Payment & Commission', group: 'Core & Operations' },
  { id: 'payment-settings', label: 'Payment Settings', group: 'Core & Operations' },
  { id: 'payouts', label: '12. Service Payouts (8 Services)', group: 'Core & Operations' },
  { id: 'promos', label: '13. Promo & Coupons', group: 'Core & Operations' },
  { id: 'notifications', label: '14. Push & Banners', group: 'Core & Operations' },
  { id: 'support', label: '15. Support & Chat', group: 'Core & Operations' },
  { id: 'reviews', label: '16. Ratings & Reviews', group: 'Core & Operations' },
  { id: 'city-settings', label: '17. Map, Zone & Settings', group: 'Core & Operations' },
  { id: 'reports', label: '18. Reports (CSV/PDF)', group: 'Core & Operations' },
  { id: 'roles', label: '01. Roles & Sub-Admin', group: 'Core & Operations' },
];

export const ALL_ADMIN_SECTION_IDS: string[] = ADMIN_SERVICE_ACCESS_ITEMS.map((i) => i.id);
export const CORE_EIGHT_SERVICE_IDS: string[] = ADMIN_SERVICE_ACCESS_ITEMS.filter(
  (i) => i.group === '8 Services'
).map((i) => i.id);
export const CORE_SIX_SERVICE_IDS: string[] = CORE_EIGHT_SERVICE_IDS;

export function getDefaultAllowedSectionsForRole(role: AdminRole | string): string[] {
  switch (role) {
    case 'super_admin':
      return [...ALL_ADMIN_SECTION_IDS];
    case 'manager':
      return ['dashboard', 'live-orders', 'settlement-48h', 'partner-warning', 'partner-management', 'users-partners'];
    case 'clerk':
      return ['dashboard', 'live-orders', 'eats', 'mart', 'delivery-boys', 'delivery-emergency', 'support'];
    case 'supervisor':
      return ['dashboard', 'live-orders', 'km-range', 'settlement-48h', 'partner-warning', 'partner-management', 'delivery-boys', 'delivery-emergency', 'delivery-accidents', 'providers', 'support', 'reviews', 'referral-tracking'];
    case 'support_admin':
      return ['support', 'delivery-emergency', 'delivery-accidents', 'referral-tracking'];
    case 'account_admin':
      return ['live-orders', 'settlement-48h', 'partner-warning', 'partner-management', 'delivery-cash', 'delivery-accidents', 'my-commission', 'credit-udhar', 'company-accounts', 'payment-proofs', 'payments', 'payment-settings', 'payouts', 'taxi', 'reports', 'referral-tracking'];
    case 'bike_admin':
    case 'pickup_admin':
    case 'recovery_admin':
      return ['dashboard', 'live-orders', 'km-range', 'drive', 'taxi', 'delivery-boys', 'delivery-emergency', 'delivery-accidents', 'providers', 'support', 'city-settings'];
    case 'spa_admin':
      return ['dashboard', 'live-orders', 'km-range', 'spa', 'providers', 'support', 'reviews'];
    case 'eats_admin':
      return ['dashboard', 'live-orders', 'km-range', 'eats', 'delivery-boys', 'delivery-emergency', 'providers', 'support', 'reviews'];
    case 'mart_admin':
      return ['dashboard', 'live-orders', 'km-range', 'mart', 'delivery-boys', 'delivery-emergency', 'providers', 'support', 'reviews'];
    case 'marketplace_admin':
      return ['dashboard', 'live-orders', 'km-range', 'marketplace', 'delivery-boys', 'delivery-emergency', 'providers', 'support', 'reviews'];
    case 'homeservices_admin':
      return ['dashboard', 'live-orders', 'km-range', 'homeservices', 'providers', 'support', 'reviews'];
    case 'sub_admin':
      return ALL_ADMIN_SECTION_IDS.filter((id) => id !== 'roles');
    default:
      return ['dashboard', 'live-orders'];
  }
}

export function formatAdminRoleLabel(role: AdminRole | string, designation?: string): string {
  const custom = (designation || '').trim();
  if (role === 'manager') {
    if (custom && /manager/i.test(custom)) return custom;
    return custom ? `Manager (${custom})` : 'Manager';
  }
  const found = ADMIN_ROLE_OPTIONS.find((r) => r.value === role);
  const base = found ? found.label : String(role || 'Admin').replace(/_/g, ' ');
  return custom ? `${base} (${custom})` : base;
}

export interface SubAdminPermissions {
  canEditSubProfiles: boolean;
  canManagePhotos: boolean;
  canEditContacts: boolean;
  canManageAreaMap: boolean;
  canEditItemCommission: boolean;
  canBlockUnblock: boolean;
  canVerifyDocuments: boolean;
  canEditPrices: boolean;
  canEditOrderStatus: boolean;
}

export interface AdminStaffAccount {
  id: string;
  name: string;
  email: string;
  idNumber: string;
  mobileNumber: string;
  password: string;
  pinCode: string; // 4-8 digit PIN code
  designation?: string;
  allowedSections?: string[];
  photoUrl?: string;
  faceDescriptor?: number[];
  faceIdEnabled: boolean;
  lastLoginAt?: string;
  role: AdminRole;
  status?: 'ACTIVE' | 'INACTIVE';
  active: boolean;
  permissions: SubAdminPermissions;
  createdAt: string;
}

export type VerificationStatus = 'pending' | 'approved' | 'rejected';

export interface ProviderDocument {
  id: string;
  type:
    | 'ID'
    | 'ID / CNIC'
    | 'Emirates ID'
    | 'Emirates ID / CNIC'
    | 'Trade License'
    | 'Trade / Shop License'
    | 'Driving License'
    | 'Car Photo'
    | 'Salon License'
    | 'Spa / Salon Trade License'
    | 'Spa Inside Photos (1 & 2)'
    | 'Spa Inside Photos (3 & 4)'
    | 'Spa Outside Photos (1 & 2)'
    | 'Staff ID Card'
    | 'Passport'
    | 'Food / Municipality License'
    | 'Shop License'
    | 'Shop Outside Photos (1 & 2)'
    | 'Shop Inside Photos (1 & 2)'
    | 'Shop Outside & Inside Photos'
    | 'Food Safety Certificate'
    | 'Car Registration (Mulkiya)'
    | 'Vehicle Registration (Mulkiya)'
    | 'Driver Selfie'
    | 'Live Selfie Photo'
    | 'Technician Selfie'
    | 'Selfie With Car'
    | 'Vehicle Photos (Front/Back/Inside)'
    | 'Vehicle Photos (Front & Back)'
    | 'Vehicle Inside Photo'
    | 'Work Photos'
    | 'Tools Photo'
    | 'Skill Certificate'
    | 'Skill Declaration'
    | 'Mason Trade Certificate'
    | 'Selfie Photo'
    | 'Business Photos'
    | 'Passport Size Photo'
    | 'Kitchen & Front Photo'
    | 'Taxi Meter Details'
    | 'Bank Account / IBAN';
  docNumber: string;
  expiryDate: string;
  status: VerificationStatus;
  rejectReason?: string;
  imageUrl?: string;
  frontImageUrl?: string;
  backImageUrl?: string;
  frontFilePath?: string;
  backFilePath?: string;
}

export interface AdminProviderRecord {
  id: string;
  idAccountNumber?: string;
  serviceId: 'spa' | 'drive' | 'eats' | 'marketplace' | 'homeservices' | 'mart' | 'delivery';
  originalServiceId?: string;
  roleLabel: string; // Salon Owner, Driver, Taxi Captain, Restaurant Owner, Seller, Technician, Store Owner
  name: string;
  email: string;
  contactNumber: string;
  photoUrl: string;
  photoFilePath?: string;
  city: string;
  area: string;
  countryCode?: string;
  lat: number;
  lng: number;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'blocked' | 'suspended' | 'more_docs_requested';
  rejectReason?: string;
  moreDocsRequestNote?: string;
  requestedDocs?: string[];
  rating: number;
  totalJobs: number;
  totalEarning: number;
  pendingPayout: number;
  originalPendingPayout?: number;
  payoutPaidTotal?: number;
  payoutHistory?: Array<{
    id: string;
    date: string;
    originalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    note?: string;
  }>;
  payoutHeld: boolean;
  cancelRatePct: number;
  online: boolean;
  onActiveJob?: boolean;
  skill?: string; // Plumber, Electrician, AC Technician, Carpenter, Painter, Cleaner
  vehicleModel?: string;
  vehicleColor?: string;
  plateNumber?: string;
  carPhotoUrl?: string;
  licenseNumber?: string;
  timing?: string;
  deliveryRadiusKm?: number;
  documents: ProviderDocument[];
  registrationProfile?: PartnerRegistrationProfile;
  commissionPct?: number;
  commissionFixedAmount?: number;
  commissionHistory?: PartnerCommissionHistoryEntry[];
  autoVerified?: boolean;
  autoVerifyCheckedAt?: string;
  createdAt?: string;
  approvedAt?: string;
  featuredUntil?: string;
}

export interface PartnerCommissionHistoryEntry {
  id: string;
  partnerId: string;
  commissionPct: number;
  commissionFixedAmount: number;
  previousPct: number;
  previousFixedAmount: number;
  note?: string;
  updatedBy: string;
  updatedAt: string;
  updatedAtIso: string;
}

export interface PartnerCommissionConfig {
  partnerId: string;
  commissionPct: number;
  commissionFixedAmount: number;
  updatedAt: string;
  updatedAtIso: string;
  updatedBy: string;
  note?: string;
  history: PartnerCommissionHistoryEntry[];
}

export interface AdminUserOverride {
  userId: string;
  email: string;
  city: string;
  countryCode?: string;
  photoUrl: string;
  contactOverride?: string;
  blocked: boolean;
  accountStatus?: 'active' | 'blocked' | 'pending' | 'rejected' | 'more_docs';
  rejectReason?: string;
  autoVerified?: boolean;
  autoVerifyCheckedAt?: string;
  bankDetails?: {
    bankName?: string;
    accountTitle?: string;
    accountNumber?: string;
    iban?: string;
  };
  mobilePaymentDetails?: {
    jazzcash?: string;
    easypaisa?: string;
    paypal?: string;
    bankTransfer?: string;
  };
  walletBalance: number;
  ordersCount: number;
  totalSpent: number;
  cancelCount: number;
  promoHistory: string[];
}

export interface ServiceItemOverride {
  itemId: string;
  commissionPct: number;
  priceAmount?: number;
  price?: number;
  photoUrl?: string;
  available?: boolean;
  countryCode?: string;
  durationLabel?: string; // e.g. '30 min' | '60 min' | '90 min'
  stock?: number;
  expiryDate?: string;
  oldPrice?: number;
  size?: string;
  color?: string;
  galleryPhotos?: string[];
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  fakeReported?: boolean;
  flagged?: boolean;
  visitCharge?: number;
  perHourCharge?: number;
}

export interface SpaStaffMember {
  id: string;
  salonName: string;
  name: string;
  photoUrl: string;
  contactNumber: string;
  countryCode?: string;
  serviceName: string;
  timing: string;
  dayOff: string;
}

export interface SpaSlotConfig {
  openTime: string;
  closeTime: string;
  slotMinutes: number;
  genderFilter: 'Ladies Only' | 'Gents Only' | 'Both';
}

export interface DriveCategoryPhotoSlot {
  key: 'front' | 'back' | 'loadArea';
  label: string;
  url: string;
}

export interface SmartDriveCategoryConfig {
  id: string;
  name: string;
  vehicleModels: string[];
  loadCapacity?: string;
  recoveryTypes?: string[];
  photoSlots: DriveCategoryPhotoSlot[];
  baseFare: number;
  perKm: number;
  perMin: number;
  minFare: number;
  nightCharge: number;
  commissionPct: number;
  surgeEnabled: boolean;
  countryCode?: string;
  city: string;
  area: string;
  mapLat?: number;
  mapLng?: number;
  active: boolean;
}

export interface SmartDriveRideRecord {
  id: string;
  userName: string;
  driverName: string;
  category: string;
  pickup: string;
  drop: string;
  countryCode?: string;
  distanceKm: number;
  fare: number;
  originalFare?: number;
  workerShareOverride?: number;
  paidAmount?: number;
  remainingAmount?: number;
  paymentHistory?: Array<{
    id: string;
    date: string;
    originalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    note?: string;
  }>;
  paymentMethod: 'Card' | 'Cash' | 'Wallet' | 'Apple Pay';
  status: 'Live' | 'Completed' | 'Cancelled';
  cancelBy?: 'Driver' | 'User';
  cancelReason?: string;
  penaltyAmount?: number;
}

export interface EatsRiderRecord {
  id: string;
  riderCode?: string;
  name: string;
  restaurantName?: string;
  photoUrl?: string;
  contactNumber: string;
  city: string;
  area: string;
  countryCode?: string;
  vehicleInfo?: string;
  approved: boolean;
  status?: 'Approved' | 'Pending' | 'Rejected' | 'Blocked';
  rejectReason?: string;
  notificationMessage?: string;
  online: boolean;
  activeOrderId?: string;
}

export interface HomeServiceJobRecord {
  id: string;
  serviceName: string;
  customerName: string;
  technicianName: string;
  countryCode?: string;
  status: 'New Job' | 'Scheduled' | 'Assigned' | 'On The Way' | 'Working' | 'Completed' | 'Cancelled';
  beforePhotoUrl: string;
  afterPhotoUrl: string;
  materialCharge: number;
  emergency: boolean;
  emergencyFee: number;
  totalAmount: number;
}

export interface MarketplaceReturnRecord {
  id: string;
  orderId: string;
  productName: string;
  customerName: string;
  countryCode?: string;
  reason: string;
  refundAmount: number;
  courierName: string;
  courierContact: string;
  trackingId: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

export interface PaymentTransaction {
  id: string;
  userOrProvider: string;
  serviceId: string;
  countryCode?: string;
  method: 'Card' | 'Cash' | 'Wallet' | 'Apple Pay';
  type: 'Payment' | 'Payout' | 'Refund';
  amount: number;
  originalAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  paymentHistory?: Array<{
    id: string;
    date: string;
    originalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    note?: string;
  }>;
  commissionAmount: number;
  status: 'Paid' | 'Partially Paid' | 'Pending' | 'Held' | 'Refunded';
  date: string;
}

export interface SupportTicket {
  id: string;
  fromRole: 'User' | 'Provider';
  personName: string;
  personId: string;
  serviceId: string;
  countryCode?: string;
  category: 'Payment Issue' | 'Bad Service' | 'Late Delivery' | 'Behaviour';
  status: 'Open' | 'In Progress' | 'Solved';
  messages: Array<{ sender: 'Admin' | 'User' | 'Provider'; text: string; time: string }>;
}

export interface ReviewRecord {
  id: string;
  serviceId: string;
  providerId: string;
  providerName: string;
  userName: string;
  countryCode?: string;
  rating: number;
  comment: string;
  date: string;
  warned?: boolean;
}

export interface CityAreaRecord {
  id: string;
  city: string;
  areaName: string;
  countryCode?: string;
  lat: number;
  lng: number;
  enabledServices: Record<string, boolean>;
}

export interface CouponRule {
  id: string;
  code: string;
  title: string;
  countryCode?: string;
  discountPct: number;
  maxDiscount: number;
  minOrder: number;
  startDate: string;
  endDate: string;
  services: string[];
  cities: string[];
  firstOrderOnly: boolean;
  festivalName?: string;
}

export interface PushCampaign {
  id: string;
  title: string;
  message: string;
  countryCode?: string;
  targetType: 'All' | 'Service' | 'CityArea';
  targetValue: string;
  sentAt: string;
}

export interface AdminMasterCountryOption {
  code: string;
  name: string;
  flag: string;
  currency?: string;
  dialCode?: string;
}

export const DEFAULT_MASTER_COUNTRIES: AdminMasterCountryOption[] = ALL_COUNTRIES.map((c) => ({
  code: c.code,
  name: c.name,
  flag: c.flag,
  currency: c.currency,
  dialCode: c.dialCode,
}));

export interface CompanyPaymentAccountConfig {
  companyName: string;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  iban: string;
  swiftCode: string;
  mobilePayProvider: string;
  mobilePayNumber: string;
  mobilePayNote: string;
  showBankOnAllServices: boolean;
  showMobileOnAllServices: boolean;
}

export interface CompanyBankAccountRecord {
  id: string;
  accountType?: 'COUNTRY' | 'GLOBAL';
  isGlobal?: boolean;
  isGlobalMobile?: boolean;
  accountName?: string;
  acceptedCurrencies?: string[];
  countryCode: string; // 'GLOBAL' for Global Account, or ISO-2 for Country Account
  countryName: string; // 'ALL 195 COUNTRIES' for Global Account
  countryFlag: string; // '🌍' or '📱' for Global Account
  currencyCode: string; // 'MULTI CURRENCY' for Global Account
  companyName: string;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  iban: string;
  branch: string;
  swiftCode?: string;
  mobileName?: string;
  contactNumber?: string;
  paymentNumber?: string;
  mobilePayProvider?: string;
  mobilePayNumber?: string;
  mobilePayNote?: string;
  paymentRuleNote?: string;
  status: 'Active' | 'Inactive';
  showBankOnAllServices?: boolean;
  showMobileOnAllServices?: boolean;
  createdAt: string;
  updatedAt: string;
}

export const GLOBAL_ACCEPTED_CURRENCIES = ['AED', 'PKR', 'USD', 'EUR', 'IRR'] as const;

export function isGlobalBankAccount(
  acc?: Pick<CompanyBankAccountRecord, 'isGlobal' | 'accountType' | 'countryCode'> | null
): boolean {
  if (!acc) return false;
  return (
    Boolean(acc.isGlobal) ||
    acc.accountType === 'GLOBAL' ||
    String(acc.countryCode || '').trim().toUpperCase() === 'GLOBAL'
  );
}

export function isGlobalMobileAccount(
  acc?: Pick<
    CompanyBankAccountRecord,
    'id' | 'isGlobal' | 'isGlobalMobile' | 'accountType' | 'accountName' | 'countryCode'
  > | null
): boolean {
  if (!acc || !isGlobalBankAccount(acc)) return false;
  return (
    Boolean(acc.isGlobalMobile) ||
    String(acc.accountName || '').trim().toUpperCase().includes('MOBILE') ||
    String(acc.id || '').includes('global-mobile')
  );
}

export const DEFAULT_COMPANY_PAYMENT_ACCOUNT: CompanyPaymentAccountConfig = {
  companyName: 'Smart Choice International LLC',
  bankName: 'Emirates NBD (ENBD)',
  accountTitle: 'Smart Choice Services LLC',
  accountNumber: '1015849203401',
  iban: 'AE470260001015849203401',
  swiftCode: 'EBILAEAD',
  mobilePayProvider: 'Apple Pay / e& money',
  mobilePayNumber: '+971 50 400 0950',
  mobilePayNote: 'Transfer to UAE Company Bank or e& money & confirm booking.',
  showBankOnAllServices: true,
  showMobileOnAllServices: true,
};

export const DEFAULT_COMPANY_BANK_ACCOUNTS: CompanyBankAccountRecord[] = [
  {
    id: 'bank-global-1',
    accountType: 'GLOBAL',
    isGlobal: true,
    isGlobalMobile: false,
    accountName: 'GLOBAL ACCOUNT',
    acceptedCurrencies: ['AED', 'PKR', 'USD', 'EUR', 'IRR'],
    countryCode: 'GLOBAL',
    countryName: 'ALL 195 COUNTRIES',
    countryFlag: '🌍',
    currencyCode: 'MULTI CURRENCY',
    companyName: 'Smart Choice Global',
    bankName: 'Wise / Global Bank',
    accountTitle: 'Smart Choice Global',
    accountNumber: 'GLOBAL-8800-1950-4421',
    iban: 'GB29WISE04060500001950',
    branch: 'Global International Hub (All 195 Countries)',
    swiftCode: 'TRWIGB2L',
    mobileName: 'Wise / Payoneer / PayPal',
    contactNumber: '+971 50 400 0950',
    paymentNumber: 'globalpay@smartchoice.app',
    mobilePayProvider: 'Wise / Payoneer / PayPal',
    mobilePayNumber: 'globalpay@smartchoice.app',
    mobilePayNote:
      'Accepts MULTI CURRENCY (AED, PKR, USD, EUR, IRR) across ALL 195 COUNTRIES for Customer Payment & Partner Payout.',
    paymentRuleNote: 'Customer Payment + Partner / Rider / Worker Payout (All 195 Countries)',
    status: 'Active',
    showBankOnAllServices: true,
    showMobileOnAllServices: true,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'bank-global-mobile-1',
    accountType: 'GLOBAL',
    isGlobal: true,
    isGlobalMobile: true,
    accountName: 'GLOBAL MOBILE PAYMENT',
    acceptedCurrencies: ['AED', 'PKR', 'USD', 'EUR', 'IRR'],
    countryCode: 'GLOBAL',
    countryName: 'ALL 195 COUNTRIES',
    countryFlag: '📱',
    currencyCode: 'MULTI CURRENCY',
    companyName: 'Smart Choice Global Mobile Pay',
    bankName: 'Wise / PayPal / Apple Pay / JazzCash',
    accountTitle: 'Smart Choice Global Mobile',
    accountNumber: '+971 50 400 0950',
    iban: 'globalpay@smartchoice.app',
    branch: 'Global Mobile Payment (All 195 Countries)',
    swiftCode: '',
    mobileName: 'Wise / PayPal / Apple Pay / JazzCash',
    contactNumber: '+971 50 400 0950',
    paymentNumber: 'globalpay@smartchoice.app',
    mobilePayProvider: 'Wise / PayPal / Apple Pay / JazzCash',
    mobilePayNumber: 'globalpay@smartchoice.app',
    mobilePayNote:
      'Accepts MULTI CURRENCY (AED, PKR, USD, EUR, IRR) Mobile Payment across ALL 195 COUNTRIES.',
    paymentRuleNote: 'Customer Mobile Payment + Partner / Rider / Worker Payout (All 195 Countries)',
    status: 'Active',
    showBankOnAllServices: false,
    showMobileOnAllServices: true,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'bank-ae-1',
    accountType: 'COUNTRY',
    isGlobal: false,
    countryCode: 'AE',
    countryName: 'UAE',
    countryFlag: '🇦🇪',
    currencyCode: 'AED',
    companyName: 'Smart Choice International LLC',
    bankName: 'Emirates NBD (ENBD)',
    accountTitle: 'Smart Choice Services LLC',
    accountNumber: '1015849203401',
    iban: 'AE470260001015849203401',
    branch: 'Dubai Marina Branch',
    swiftCode: 'EBILAEAD',
    mobilePayProvider: 'Apple Pay / e& money',
    mobilePayNumber: '+971 50 400 0950',
    mobilePayNote: 'Transfer to UAE Company Bank or e& money & confirm booking.',
    status: 'Active',
    showBankOnAllServices: true,
    showMobileOnAllServices: true,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'bank-pk-1',
    accountType: 'COUNTRY',
    isGlobal: false,
    countryCode: 'PK',
    countryName: 'Pakistan',
    countryFlag: '🇵🇰',
    currencyCode: 'PKR',
    companyName: 'Smart Choice Pakistan (Pvt) Ltd',
    bankName: 'Meezan Bank',
    accountTitle: 'EATS Pakistan (Pvt) Ltd',
    accountNumber: '02140100458921',
    iban: 'PK36MEZN0002140100458921',
    branch: 'DHA Phase 5 Lahore',
    swiftCode: 'MEZNPKKA',
    mobilePayProvider: 'JazzCash / Easypaisa',
    mobilePayNumber: '+92 300 4000950',
    mobilePayNote: 'Transfer to Pakistan Meezan Bank or JazzCash / Easypaisa & confirm.',
    status: 'Active',
    showBankOnAllServices: true,
    showMobileOnAllServices: true,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'bank-ir-1',
    accountType: 'COUNTRY',
    isGlobal: false,
    countryCode: 'IR',
    countryName: 'Iran',
    countryFlag: '🇮🇷',
    currencyCode: 'IRR',
    companyName: 'Smart Choice Iran Co',
    bankName: 'Bank Melli Iran',
    accountTitle: 'EATS Iran Trading LLC',
    accountNumber: '0100324234001',
    iban: 'IR060170000000100324234001',
    branch: 'Tehran Valiasr Central',
    swiftCode: 'MELIIRTH',
    mobilePayProvider: 'Shaparak / Saman Pay',
    mobilePayNumber: '+98 912 400 0950',
    mobilePayNote: 'Transfer to Iran Bank Melli Iran Sheba / Card & confirm booking.',
    status: 'Active',
    showBankOnAllServices: true,
    showMobileOnAllServices: true,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'bank-us-1',
    accountType: 'COUNTRY',
    isGlobal: false,
    countryCode: 'US',
    countryName: 'USA',
    countryFlag: '🇺🇸',
    currencyCode: 'USD',
    companyName: 'Smart Choice USA Inc',
    bankName: 'Chase Bank USA',
    accountTitle: 'EATS USA Services Inc',
    accountNumber: '9012345678',
    iban: 'US-ABA-021000021-9012345678',
    branch: 'New York Midtown',
    swiftCode: 'CHASUS33',
    mobilePayProvider: 'Zelle / Apple Pay US',
    mobilePayNumber: '+1 415 555 0199',
    mobilePayNote: 'Transfer via Chase Wire / ACH or Zelle & confirm booking.',
    status: 'Active',
    showBankOnAllServices: true,
    showMobileOnAllServices: true,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
];

export type UdharServiceCategory =
  | 'eats'
  | 'spa'
  | 'mart'
  | 'marketplace'
  | 'homeservices'
  | 'drive';

export const UDHAR_SIX_CATEGORIES: Array<{ id: UdharServiceCategory; label: string }> = [
  { id: 'eats', label: 'EATS' },
  { id: 'spa', label: 'SPA CENTER' },
  { id: 'mart', label: 'MART' },
  { id: 'marketplace', label: 'MARKETPLACE' },
  { id: 'homeservices', label: 'HOME SERVICES' },
  { id: 'drive', label: 'SMART DRIVE' },
];

export interface UdharReminderSettings {
  enabled: boolean;
  reminderHour: number; // default 10 (10 AM)
  reminderMinute: number; // default 0
  lastAutoRunDate?: string; // YYYY-MM-DD
}

export interface UdharReminderHistoryItem {
  id: string;
  udharId: string;
  accountType: 'partner' | 'customer';
  accountId: string;
  recipientName: string;
  mobile: string;
  serviceId: UdharServiceCategory;
  serviceLabel: string;
  countryCode: string;
  reminderType: '5_days_before' | '1_month_overdue';
  amountText: string;
  dueDate: string;
  message: string;
  channels: {
    appNotification: boolean;
    sms: boolean;
    whatsapp: boolean;
  };
  smsStatus?: string;
  whatsappStatus?: string;
  triggerMode: 'auto_10am' | 'manual';
  sentAt: string;
}

export interface CreditUdharEntry {
  id: string;
  accountType: 'partner' | 'customer';
  accountId: string;
  fullName: string;
  mobile: string;
  city: string;
  countryCode: string;
  serviceId?: UdharServiceCategory;
  serviceLabel?: string;
  amount: number;
  paidAmount: number;
  issuedAt: string; // YYYY-MM-DD
  dueDate: string;  // YYYY-MM-DD (default +30 days / 1 month)
  note: string;
  status: 'pending' | 'partial' | 'settled' | 'stopped' | 'cancelled';
  createdAt: string;
  reminder5DaysSent?: boolean;
  reminder5DaysSentAt?: string;
  overdue1MonthSent?: boolean;
  overdue1MonthSentAt?: string;
}

export function resolveUdharCategory(
  entry: Pick<CreditUdharEntry, 'serviceId' | 'serviceLabel'>
): { id: UdharServiceCategory; label: string } {
  const raw = `${entry.serviceId || ''} ${entry.serviceLabel || ''}`.toLowerCase();
  if (raw.includes('eats') || raw.includes('food')) return { id: 'eats', label: 'EATS' };
  if (raw.includes('spa') || raw.includes('salon')) return { id: 'spa', label: 'SPA CENTER' };
  if (raw.includes('marketplace')) return { id: 'marketplace', label: 'MARKETPLACE' };
  if (raw.includes('mart') || raw.includes('grocery')) return { id: 'mart', label: 'MART' };
  if (raw.includes('home') || raw.includes('repair') || raw.includes('service')) {
    return { id: 'homeservices', label: 'HOME SERVICES' };
  }
  if (raw.includes('drive') || raw.includes('ride') || raw.includes('car')) {
    return { id: 'drive', label: 'SMART DRIVE' };
  }
  return { id: 'mart', label: 'MART' };
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const ts = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(ts)) return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  return new Date(ts + days * 86400000).toISOString().slice(0, 10);
}

function daysAgoIsoDate(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);
}

export function getCreditUdharRemaining(entry: CreditUdharEntry): number {
  return Math.max(0, Number(((entry.amount || 0) - (entry.paidAmount || 0)).toFixed(2)));
}

export function isCreditUdharInactive(entry: CreditUdharEntry): boolean {
  return (
    entry.status === 'settled' ||
    entry.status === 'stopped' ||
    entry.status === 'cancelled' ||
    getCreditUdharRemaining(entry) <= 0
  );
}

export function getCreditUdharAgeDays(entry: CreditUdharEntry, nowMs: number = Date.now()): number {
  const startMs = Date.parse(`${entry.issuedAt}T00:00:00`);
  if (!Number.isFinite(startMs)) return 0;
  return Math.max(0, Math.floor((nowMs - startMs) / 86400000));
}

export function getCreditUdharDaysUntilDue(entry: CreditUdharEntry, nowMs: number = Date.now()): number {
  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  const todayMidMs = Date.parse(`${todayIso}T00:00:00Z`);
  const dueMidMs = Date.parse(`${entry.dueDate}T00:00:00Z`);
  if (!Number.isFinite(todayMidMs) || !Number.isFinite(dueMidMs)) return 30;
  return Math.round((dueMidMs - todayMidMs) / 86400000);
}

export function isCreditUdharOneMonthDue(entry: CreditUdharEntry, nowMs: number = Date.now()): boolean {
  if (isCreditUdharInactive(entry)) return false;
  const ageDays = getCreditUdharAgeDays(entry, nowMs);
  if (ageDays >= 30) return true;
  const dueMs = Date.parse(`${entry.dueDate}T00:00:00`);
  return Number.isFinite(dueMs) && nowMs >= dueMs;
}

export function isCreditUdharFiveDaysDue(entry: CreditUdharEntry, nowMs: number = Date.now()): boolean {
  if (isCreditUdharInactive(entry)) return false;
  if (isCreditUdharOneMonthDue(entry, nowMs)) return false;
  const daysLeft = getCreditUdharDaysUntilDue(entry, nowMs);
  return daysLeft >= 1 && daysLeft <= 5;
}

export function formatUdharReminderAmount(entry: CreditUdharEntry): string {
  const rem = getCreditUdharRemaining(entry);
  const currency = getCountryCurrencyCode(entry.countryCode);
  return `${currency} ${rem.toLocaleString()}`;
}

export function formatUdharReminderMessage(
  entry: CreditUdharEntry,
  type: '5_days_before' | '1_month_overdue'
): string {
  const amountText = formatUdharReminderAmount(entry);
  if (type === '5_days_before') {
    return `Assalam o Alaikum ${entry.fullName}, aapka Credit / Udhar ${amountText} ka 5 din baad due hai. Due Date: ${entry.dueDate}. Please time par pay kar dein. - Smart Choice`;
  }
  return `Assalam o Alaikum ${entry.fullName}, aapka Credit / Udhar ${amountText} ka 1 Month poora ho gaya hai. Due Date: ${entry.dueDate} thi. Please foran pay kar dein, warna aapka Credit / Udhar STOP ho jayega. - Smart Choice`;
}

export function sortCreditUdharPriority(
  entries: CreditUdharEntry[],
  nowMs: number = Date.now()
): CreditUdharEntry[] {
  return [...entries].sort((a, b) => {
    const aDue = isCreditUdharOneMonthDue(a, nowMs);
    const bDue = isCreditUdharOneMonthDue(b, nowMs);
    if (aDue !== bDue) return aDue ? -1 : 1;
    const a5d = isCreditUdharFiveDaysDue(a, nowMs);
    const b5d = isCreditUdharFiveDaysDue(b, nowMs);
    if (a5d !== b5d) return a5d ? -1 : 1;
    const aInactive = isCreditUdharInactive(a);
    const bInactive = isCreditUdharInactive(b);
    if (aInactive !== bInactive) return aInactive ? 1 : -1;
    return getCreditUdharAgeDays(b, nowMs) - getCreditUdharAgeDays(a, nowMs);
  });
}

export interface SuperAdminPanelState {
  staff: AdminStaffAccount[];
  globalPayoutHold: boolean;
  selectedMasterCountry: string;
  adminCountryFilterMode: 'automatic' | 'manual';
  masterCountries: AdminMasterCountryOption[];
  countryServiceOverrides: Record<string, Record<string, boolean>>;
  countryPayoutHold: Record<string, boolean>;
  bankYesNoToggleByService?: Record<string, boolean>;
  bankYesNoAllServicesVersion?: number;
  serviceControlModes?: Record<EightServiceKey, ServiceControlModes>;
  companyPaymentAccount: CompanyPaymentAccountConfig;
  companyBankAccounts: CompanyBankAccountRecord[];
  globalBankEnabled?: boolean;
  globalMobileEnabled?: boolean;
  bankAccountsVersion?: number;
  globalBankSeedVersion?: number;
  globalMobileSeedVersion?: number;
  providers: AdminProviderRecord[];
  partnerCommissions?: Record<string, PartnerCommissionConfig>;
  userOverrides: Record<string, AdminUserOverride>;
  itemOverrides: Record<string, ServiceItemOverride>;
  spaStaff: SpaStaffMember[];
  spaSlots: SpaSlotConfig;
  driveCategories: SmartDriveCategoryConfig[];
  driveCategoriesVersion?: number;
  driveIncentive: { targetRides: number; bonusAmount: number };
  driveRides: SmartDriveRideRecord[];
  eatsRiders: EatsRiderRecord[];
  eatsDelivery: { freeKm: number; extraPerKm: number; targetMinutes: number; lateAlertEnabled: boolean; riderSharePct: number };
  marketplaceCategories: string[];
  marketplaceCategoryCommissions: Record<string, number>;
  serviceCategoryCommissions: Record<string, Record<string, number>>;
  marketplaceReturns: MarketplaceReturnRecord[];
  homeJobs: HomeServiceJobRecord[];
  homeEmergencyCharge: number;
  martAreaDeliveryFee: Record<string, number>;
  martAreaDeliveryFeesByCountry: Record<string, Record<string, number>>;
  regionalSeedsVersion?: number;
  plasterSeedVersion?: number;
  transactions: PaymentTransaction[];
  gateways: { stripe: boolean; payTabs: boolean; network: boolean };
  coupons: CouponRule[];
  referAndEarn: {
    referrerBonus: number;
    refereeBonus: number;
    customerReferralAmount?: number;
    partnerReferralAmount?: number;
  };
  referralEvents?: ReferralActivityRecord[];
  notifications: PushCampaign[];
  smsTemplate: string;
  whatsappTemplate: string;
  tickets: SupportTicket[];
  reviews: ReviewRecord[];
  reviewsSeedVersion?: number;
  areas: CityAreaRecord[];
  creditUdharLedger: CreditUdharEntry[];
  udharReminderSettings: UdharReminderSettings;
  udharReminderHistory: UdharReminderHistoryItem[];
  settings: {
    appVersion: string;
    forceUpdate: boolean;
    defaultCurrency: string;
    defaultLanguage: 'English' | 'Arabic' | 'Urdu';
    termsText: string;
    privacyText: string;
    companyWhatsApp?: string;
    autoVerifyDocuments?: boolean;
    autoApproveDocs6Hours?: boolean;
    autoApproveHours?: number;
  };
}

export const COUNTRY_DEFAULT_MART_AREAS: Record<string, Record<string, number>> = {
  AE: {
    'Dubai Marina': 5,
    'Downtown Dubai': 5,
    'Dubai Silicon Oasis': 6,
    'Al Majaz Sharjah': 8,
    'Ajman Central': 7,
    'Abu Dhabi - Corniche': 10,
    'Al Ain': 12,
  },
  PK: {
    'Lahore - DHA': 200,
    'Lahore - Gulberg': 180,
    'Karachi - Clifton': 220,
    'Karachi - DHA': 220,
    'Islamabad - F-10': 250,
    'Rawalpindi - Saddar': 200,
    'Faisalabad - Peoples Colony': 180,
  },
  IN: {
    'Mumbai - Andheri': 40,
    'Delhi - Karol Bagh': 45,
    'Bangalore - Koramangala': 50,
  },
  SA: {
    'Riyadh - Olaya': 12,
    'Jeddah - Al Hamra': 15,
    'Dammam - Al Faisaliah': 14,
  },
};

export const INITIAL_REGIONAL_PROVIDERS: AdminProviderRecord[] = [
  {
    id: 'prov-mart-pk-1',
    serviceId: 'mart',
    roleLabel: 'Store Owner',
    name: 'Al-Fatah Hypermarket Lahore',
    email: 'lahore@alfatah-mart.pk',
    contactNumber: '+92 300 842 1190',
    photoUrl: '/assets/services/svc_mart.jpg',
    countryCode: 'PK',
    city: 'Lahore',
    area: 'Lahore - DHA',
    lat: 31.4718,
    lng: 74.4085,
    status: 'approved',
    rating: 4.8,
    totalJobs: 310,
    totalEarning: 425000,
    pendingPayout: 32000,
    payoutHeld: false,
    cancelRatePct: 1.4,
    online: true,
    timing: '08:00 AM - 12:00 AM',
    documents: [
      { id: 'doc-pk-mart-1', type: 'Trade License', docNumber: 'LHR-MART-44210', expiryDate: '2028-04-01', status: 'approved', frontImageUrl: '/assets/services/svc_mart.jpg' },
    ],
  },
  {
    id: 'prov-mart-pk-2',
    serviceId: 'mart',
    roleLabel: 'Store Owner',
    name: 'Imtiaz Super Market Clifton',
    email: 'clifton@imtiazmart.pk',
    contactNumber: '+92 321 290 4412',
    photoUrl: '/assets/services/svc_mart.jpg',
    countryCode: 'PK',
    city: 'Karachi',
    area: 'Karachi - Clifton',
    lat: 24.8138,
    lng: 67.0299,
    status: 'approved',
    rating: 4.7,
    totalJobs: 280,
    totalEarning: 380000,
    pendingPayout: 24500,
    payoutHeld: false,
    cancelRatePct: 1.8,
    online: true,
    timing: '08:00 AM - 11:30 PM',
    documents: [
      { id: 'doc-pk-mart-2', type: 'Trade License', docNumber: 'KHI-MART-88910', expiryDate: '2028-06-15', status: 'approved', frontImageUrl: '/assets/services/ad_mart.jpg' },
    ],
  },
  {
    id: 'prov-eats-pk-1',
    serviceId: 'eats',
    roleLabel: 'Restaurant Owner',
    name: 'Bundu Khan Heritage Grill',
    email: 'orders@bundukhan.pk',
    contactNumber: '+92 301 445 8899',
    photoUrl: '/assets/services/svc_eats.jpg',
    countryCode: 'PK',
    city: 'Lahore',
    area: 'Lahore - Gulberg',
    lat: 31.5102,
    lng: 74.3441,
    status: 'approved',
    rating: 4.8,
    totalJobs: 420,
    totalEarning: 615000,
    pendingPayout: 48000,
    payoutHeld: false,
    cancelRatePct: 2.0,
    online: true,
    timing: '12:00 PM - 02:00 AM',
    deliveryRadiusKm: 8,
    documents: [
      { id: 'doc-pk-eats-1', type: 'Food / Municipality License', docNumber: 'PFA-LHR-77312', expiryDate: '2028-02-20', status: 'approved', frontImageUrl: '/assets/services/svc_eats.jpg' },
    ],
  },
  {
    id: 'prov-drive-pk-1',
    serviceId: 'drive',
    roleLabel: 'Driver',
    name: 'Zeeshan Tariq',
    email: 'zeeshan.drive@smartchoice.pk',
    contactNumber: '+92 333 512 9044',
    photoUrl: '/assets/aistudio/Car_fb9ee617.jpg',
    countryCode: 'PK',
    city: 'Islamabad',
    area: 'Islamabad - F-10',
    lat: 33.6941,
    lng: 73.0114,
    status: 'approved',
    rating: 4.9,
    totalJobs: 265,
    totalEarning: 295000,
    pendingPayout: 18500,
    payoutHeld: false,
    cancelRatePct: 1.2,
    online: true,
    vehicleModel: 'Toyota Corolla Altis 2024',
    vehicleColor: 'Attitude Black',
    plateNumber: 'ICT-AZ-412',
    carPhotoUrl: '/assets/aistudio/Car_fb9ee617.jpg',
    licenseNumber: 'ITP-DL-994021',
    documents: [
      { id: 'doc-pk-drv-1', type: 'Driving License', docNumber: 'ITP-DL-994021', expiryDate: '2028-11-10', status: 'approved', frontImageUrl: '/assets/aistudio/Car_fb9ee617.jpg' },
    ],
  },
  {
    id: 'prov-spa-pk-1',
    serviceId: 'spa',
    roleLabel: 'Salon Owner',
    name: 'Toni & Guy Gulberg Lounge',
    email: 'lahore@toniguy.pk',
    contactNumber: '+92 345 400 7781',
    photoUrl: '/assets/services/svc_spa.jpg',
    countryCode: 'PK',
    city: 'Lahore',
    area: 'Lahore - Gulberg',
    lat: 31.512,
    lng: 74.346,
    status: 'approved',
    rating: 4.8,
    totalJobs: 190,
    totalEarning: 410000,
    pendingPayout: 29000,
    payoutHeld: false,
    cancelRatePct: 1.7,
    online: true,
    timing: '10:00 AM - 10:00 PM',
    documents: [
      { id: 'doc-pk-spa-1', type: 'Salon License', docNumber: 'LHR-SPA-33102', expiryDate: '2028-09-01', status: 'approved', frontImageUrl: '/assets/services/svc_spa.jpg' },
    ],
  },
  {
    id: 'prov-home-pk-1',
    serviceId: 'homeservices',
    roleLabel: 'Technician',
    name: 'Usman AC & Solar Tech',
    email: 'usman.hvac@smartchoice.pk',
    contactNumber: '+92 312 558 3319',
    photoUrl: '/assets/services/svc_homeservices.jpg',
    countryCode: 'PK',
    city: 'Rawalpindi',
    area: 'Rawalpindi - Saddar',
    lat: 33.5973,
    lng: 73.0519,
    status: 'approved',
    rating: 4.7,
    totalJobs: 155,
    totalEarning: 195000,
    pendingPayout: 14000,
    payoutHeld: false,
    cancelRatePct: 2.1,
    online: true,
    skill: 'AC Technician',
    documents: [
      { id: 'doc-pk-home-1', type: 'ID', docNumber: '37405-8821904-1', expiryDate: '2028-10-01', status: 'approved', frontImageUrl: '/assets/services/svc_homeservices.jpg' },
    ],
  },
  {
    id: 'prov-mart-in-1',
    serviceId: 'mart',
    roleLabel: 'Store Owner',
    name: 'Nature Fresh Supermart Andheri',
    email: 'mumbai@naturefresh.in',
    contactNumber: '+91 98201 44510',
    photoUrl: '/assets/services/svc_mart.jpg',
    countryCode: 'IN',
    city: 'Mumbai',
    area: 'Mumbai - Andheri',
    lat: 19.1136,
    lng: 72.8697,
    status: 'approved',
    rating: 4.7,
    totalJobs: 210,
    totalEarning: 185000,
    pendingPayout: 12500,
    payoutHeld: false,
    cancelRatePct: 2.0,
    online: true,
    timing: '07:00 AM - 11:00 PM',
    documents: [
      { id: 'doc-in-mart-1', type: 'Trade License', docNumber: 'MH-FSSAI-90122', expiryDate: '2028-05-01', status: 'approved', frontImageUrl: '/assets/services/svc_mart.jpg' },
    ],
  },
  {
    id: 'prov-mart-sa-1',
    serviceId: 'mart',
    roleLabel: 'Store Owner',
    name: 'Tamimi Markets Olaya',
    email: 'olaya@tamimimart.sa',
    contactNumber: '+966 50 442 1900',
    photoUrl: '/assets/services/svc_mart.jpg',
    countryCode: 'SA',
    city: 'Riyadh',
    area: 'Riyadh - Olaya',
    lat: 24.6993,
    lng: 46.6837,
    status: 'approved',
    rating: 4.9,
    totalJobs: 260,
    totalEarning: 48500,
    pendingPayout: 3800,
    payoutHeld: false,
    cancelRatePct: 1.3,
    online: true,
    timing: '06:00 AM - 01:00 AM',
    documents: [
      { id: 'doc-sa-mart-1', type: 'Trade License', docNumber: 'CR-1010449201', expiryDate: '2028-08-20', status: 'approved', frontImageUrl: '/assets/services/ad_mart.jpg' },
    ],
  },
];

export const INITIAL_REGIONAL_EATS_RIDERS: EatsRiderRecord[] = [
  {
    id: 'rider-pk-1',
    riderCode: 'EATS-PK-801',
    name: 'Bilal Delivery',
    restaurantName: 'Bundu Khan Heritage Grill',
    photoUrl: '',
    contactNumber: '+92 302 441 9088',
    countryCode: 'PK',
    city: 'Lahore',
    area: 'Lahore - DHA',
    vehicleInfo: 'Bike - Honda CG 125 - LHR 9021',
    approved: true,
    status: 'Approved',
    online: true,
    activeOrderId: 'EATS-PK-801',
  },
  {
    id: 'rider-pk-2',
    riderCode: 'EATS-PK-802',
    name: 'Hamza Quick Rider',
    restaurantName: 'Bundu Khan Heritage Grill',
    photoUrl: '',
    contactNumber: '+92 334 221 7740',
    countryCode: 'PK',
    city: 'Karachi',
    area: 'Karachi - Clifton',
    vehicleInfo: 'Bike - Honda CD 70 - KHI 4418',
    approved: true,
    status: 'Approved',
    online: true,
  },
  {
    id: 'rider-in-1',
    riderCode: 'EATS-IN-301',
    name: 'Vikram Singh',
    restaurantName: 'Mumbai Spice Kitchen',
    photoUrl: '',
    contactNumber: '+91 98112 33409',
    countryCode: 'IN',
    city: 'Mumbai',
    area: 'Mumbai - Andheri',
    vehicleInfo: 'Bike - Hero Splendor - MH02 4491',
    approved: true,
    status: 'Approved',
    online: true,
  },
  {
    id: 'rider-sa-1',
    riderCode: 'EATS-SA-501',
    name: 'Fahad Al-Qahtani',
    restaurantName: 'Riyadh Najd Kitchen',
    photoUrl: '',
    contactNumber: '+966 55 812 3301',
    countryCode: 'SA',
    city: 'Riyadh',
    area: 'Riyadh - Olaya',
    vehicleInfo: 'Bike - Yamaha YBR - RUH 7721',
    approved: true,
    status: 'Approved',
    online: true,
  },
];

export const INITIAL_REGIONAL_AREAS: CityAreaRecord[] = [
  {
    id: 'area-pk-1',
    countryCode: 'PK',
    city: 'Lahore',
    areaName: 'Lahore - DHA',
    lat: 31.4718,
    lng: 74.4085,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-pk-2',
    countryCode: 'PK',
    city: 'Lahore',
    areaName: 'Lahore - Gulberg',
    lat: 31.5102,
    lng: 74.3441,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-pk-3',
    countryCode: 'PK',
    city: 'Karachi',
    areaName: 'Karachi - Clifton',
    lat: 24.8138,
    lng: 67.0299,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-pk-4',
    countryCode: 'PK',
    city: 'Karachi',
    areaName: 'Karachi - DHA',
    lat: 24.8048,
    lng: 67.0642,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-pk-5',
    countryCode: 'PK',
    city: 'Islamabad',
    areaName: 'Islamabad - F-10',
    lat: 33.6941,
    lng: 73.0114,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-pk-6',
    countryCode: 'PK',
    city: 'Rawalpindi',
    areaName: 'Rawalpindi - Saddar',
    lat: 33.5973,
    lng: 73.0519,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-pk-7',
    countryCode: 'PK',
    city: 'Faisalabad',
    areaName: 'Faisalabad - Peoples Colony',
    lat: 31.4111,
    lng: 73.1128,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-in-1',
    countryCode: 'IN',
    city: 'Mumbai',
    areaName: 'Mumbai - Andheri',
    lat: 19.1136,
    lng: 72.8697,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-in-2',
    countryCode: 'IN',
    city: 'Delhi',
    areaName: 'Delhi - Karol Bagh',
    lat: 28.6519,
    lng: 77.1909,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-in-3',
    countryCode: 'IN',
    city: 'Bangalore',
    areaName: 'Bangalore - Koramangala',
    lat: 12.9352,
    lng: 77.6245,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-sa-1',
    countryCode: 'SA',
    city: 'Riyadh',
    areaName: 'Riyadh - Olaya',
    lat: 24.6993,
    lng: 46.6837,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-sa-2',
    countryCode: 'SA',
    city: 'Jeddah',
    areaName: 'Jeddah - Al Hamra',
    lat: 21.5169,
    lng: 39.1665,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
  {
    id: 'area-sa-3',
    countryCode: 'SA',
    city: 'Dammam',
    areaName: 'Dammam - Al Faisaliah',
    lat: 26.3921,
    lng: 50.0442,
    enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
  },
];

export const FULL_SUB_ADMIN_PERMISSIONS: SubAdminPermissions = {
  canEditSubProfiles: true,
  canManagePhotos: true,
  canEditContacts: true,
  canManageAreaMap: true,
  canEditItemCommission: true,
  canBlockUnblock: true,
  canVerifyDocuments: true,
  canEditPrices: true,
  canEditOrderStatus: true,
};

export type EightServiceKey =
  | 'eats'
  | 'mart'
  | 'spa'
  | 'marketplace'
  | 'taxi'
  | 'delivery'
  | 'homeservices'
  | 'drive';

export type AutoManualMode = 'auto' | 'manual';

export type ServiceControlField =
  | 'commissionMode'
  | 'approvalDocsMode'
  | 'kmRangeMode'
  | 'paymentMode';

export interface ServiceControlModes {
  commissionMode: AutoManualMode;
  approvalDocsMode: AutoManualMode;
  kmRangeMode: AutoManualMode;
  paymentMode: AutoManualMode;
}

export const EIGHT_SERVICES_CATALOG: Array<{
  id: EightServiceKey;
  number: number;
  label: string;
  shortLabel: string;
  icon: string;
  adminTabId: string;
}> = [
  { id: 'eats', number: 1, label: 'Eats', shortLabel: 'Eats', icon: 'restaurant', adminTabId: 'eats' },
  { id: 'mart', number: 2, label: 'Mart', shortLabel: 'Mart', icon: 'shopping_cart', adminTabId: 'mart' },
  { id: 'spa', number: 3, label: 'Spa Center', shortLabel: 'Spa Center', icon: 'spa', adminTabId: 'spa' },
  { id: 'marketplace', number: 4, label: 'Marketplace', shortLabel: 'Marketplace', icon: 'storefront', adminTabId: 'marketplace' },
  { id: 'taxi', number: 5, label: 'Taxi Service', shortLabel: 'Taxi Service', icon: 'local_taxi', adminTabId: 'taxi' },
  { id: 'delivery', number: 6, label: 'Delivery Boy', shortLabel: 'Delivery Boy', icon: 'delivery_dining', adminTabId: 'delivery-boys' },
  { id: 'homeservices', number: 7, label: 'Home Service', shortLabel: 'Home Service', icon: 'home_repair_service', adminTabId: 'homeservices' },
  { id: 'drive', number: 8, label: 'Smart Drive', shortLabel: 'Smart Drive', icon: 'directions_car', adminTabId: 'drive' },
];

export function normalizeEightServiceKey(raw?: string | null): EightServiceKey {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'mart') return 'mart';
  if (s === 'spa' || s === 'spa_center' || s === 'spa-center') return 'spa';
  if (s === 'marketplace') return 'marketplace';
  if (s === 'taxi' || s === 'taxi_service' || s === 'taxi-service') return 'taxi';
  if (s === 'delivery' || s === 'delivery-boys' || s === 'delivery_boy' || s === 'delivery-boy' || s === 'rider') return 'delivery';
  if (s === 'homeservices' || s === 'home_service' || s === 'home-services' || s === 'home_services') return 'homeservices';
  if (s === 'drive' || s === 'smart_drive' || s === 'smart-drive') return 'drive';
  return 'eats';
}

function buildHydratedServiceControlModes(
  storedModes?: Partial<Record<EightServiceKey, Partial<ServiceControlModes>>> | null,
  globalAutoDocs = false
): Record<EightServiceKey, ServiceControlModes> {
  const defaultDocMode: AutoManualMode = globalAutoDocs ? 'auto' : 'manual';
  const result = {} as Record<EightServiceKey, ServiceControlModes>;
  for (const svc of EIGHT_SERVICES_CATALOG) {
    const s = storedModes?.[svc.id];
    result[svc.id] = {
      commissionMode: s?.commissionMode === 'manual' ? 'manual' : 'auto',
      approvalDocsMode:
        s?.approvalDocsMode === 'auto' || s?.approvalDocsMode === 'manual'
          ? s.approvalDocsMode
          : defaultDocMode,
      kmRangeMode: s?.kmRangeMode === 'manual' ? 'manual' : 'auto',
      paymentMode: s?.paymentMode === 'manual' ? 'manual' : 'auto',
    };
  }
  return result;
}

const PANEL_STORAGE_KEY = 'sc_super_admin_panel_v1';
const ACTIVE_STAFF_SESSION_KEY = 'sc_admin_active_staff_v1';
const PANEL_UPDATE_EVENT = 'sc-super-admin-panel-updated';

const INITIAL_STATE: SuperAdminPanelState = {
  globalPayoutHold: false,
  selectedMasterCountry: 'ALL',
  adminCountryFilterMode: 'automatic',
  masterCountries: DEFAULT_MASTER_COUNTRIES,
  countryServiceOverrides: {},
  countryPayoutHold: {},
  bankYesNoToggleByService: {
    taxi: true,
    drive: true,
    eats: true,
    mart: true,
    spa: true,
    homeservices: true,
    marketplace: true,
    delivery: true,
  },
  bankYesNoAllServicesVersion: 3,
  serviceControlModes: {
    eats: { commissionMode: 'auto', approvalDocsMode: 'manual', kmRangeMode: 'auto', paymentMode: 'auto' },
    mart: { commissionMode: 'auto', approvalDocsMode: 'manual', kmRangeMode: 'auto', paymentMode: 'auto' },
    spa: { commissionMode: 'auto', approvalDocsMode: 'manual', kmRangeMode: 'auto', paymentMode: 'auto' },
    marketplace: { commissionMode: 'auto', approvalDocsMode: 'manual', kmRangeMode: 'auto', paymentMode: 'auto' },
    taxi: { commissionMode: 'auto', approvalDocsMode: 'manual', kmRangeMode: 'auto', paymentMode: 'auto' },
    delivery: { commissionMode: 'auto', approvalDocsMode: 'manual', kmRangeMode: 'auto', paymentMode: 'auto' },
    homeservices: { commissionMode: 'auto', approvalDocsMode: 'manual', kmRangeMode: 'auto', paymentMode: 'auto' },
    drive: { commissionMode: 'auto', approvalDocsMode: 'manual', kmRangeMode: 'auto', paymentMode: 'auto' },
  },
  companyPaymentAccount: DEFAULT_COMPANY_PAYMENT_ACCOUNT,
  companyBankAccounts: DEFAULT_COMPANY_BANK_ACCOUNTS,
  globalBankEnabled: true,
  globalMobileEnabled: true,
  bankAccountsVersion: 1,
  globalBankSeedVersion: 1,
  globalMobileSeedVersion: 1,
  staff: [
    {
      id: 'staff-faisal-super',
      name: 'Faisal',
      email: 'muhammadfaisalshahzad4@gmail.com',
      idNumber: '3840105092523',
      mobileNumber: '03404000950',
      password: '',
      pinCode: '12345678',
      faceIdEnabled: false,
      role: 'super_admin',
      status: 'ACTIVE',
      active: true,
      permissions: { ...FULL_SUB_ADMIN_PERMISSIONS },
      createdAt: '2026-01-01',
    },
    {
      id: 'staff-super-1',
      name: 'Chief Super Admin',
      email: 'super@smartchoice.ae',
      idNumber: 'ADM-SUP-001',
      mobileNumber: '+971501110001',
      password: '',
      pinCode: '12345678',
      faceIdEnabled: false,
      role: 'super_admin',
      status: 'ACTIVE',
      active: true,
      permissions: { ...FULL_SUB_ADMIN_PERMISSIONS },
      createdAt: '2026-01-01',
    },
    {
      id: 'staff-sub-1',
      name: 'Ayesha Khan (Dubai Ops)',
      email: 'sub@smartchoice.ae',
      idNumber: 'ADM-SUB-002',
      mobileNumber: '+971501110002',
      password: 'sub123',
      pinCode: '23456789',
      faceIdEnabled: true,
      role: 'sub_admin',
      active: true,
      permissions: { ...FULL_SUB_ADMIN_PERMISSIONS },
      createdAt: '2026-03-10',
    },
    {
      id: 'staff-support-1',
      name: 'Bilal Ahmed (Support Desk)',
      email: 'support@smartchoice.ae',
      idNumber: 'ADM-SPT-003',
      mobileNumber: '+971501110003',
      password: 'sup123',
      pinCode: '34567890',
      faceIdEnabled: true,
      role: 'support_admin',
      active: true,
      permissions: {
        canEditSubProfiles: false,
        canManagePhotos: false,
        canEditContacts: false,
        canManageAreaMap: false,
        canEditItemCommission: false,
        canBlockUnblock: false,
        canVerifyDocuments: false,
        canEditPrices: false,
        canEditOrderStatus: false,
      },
      createdAt: '2026-04-12',
    },
    {
      id: 'staff-account-1',
      name: 'Zainab Tariq (Finance)',
      email: 'accounts@smartchoice.ae',
      idNumber: 'ADM-ACC-004',
      mobileNumber: '+971501110004',
      password: 'acc123',
      pinCode: '45678901',
      faceIdEnabled: true,
      role: 'account_admin',
      active: true,
      permissions: {
        canEditSubProfiles: false,
        canManagePhotos: false,
        canEditContacts: false,
        canManageAreaMap: false,
        canEditItemCommission: false,
        canBlockUnblock: false,
        canVerifyDocuments: false,
        canEditPrices: false,
        canEditOrderStatus: false,
      },
      createdAt: '2026-05-01',
    },
  ],
  providers: [
    {
      id: 'prov-spa-1',
      serviceId: 'spa',
      roleLabel: 'Salon Owner',
      name: 'Royal Rose Spa & Salon',
      email: 'booking@royalrosespa.ae',
      contactNumber: '+971 50 442 1890',
      photoUrl: '/assets/services/svc_spa.jpg',
      city: 'Dubai',
      area: 'Jumeirah 1',
      lat: 25.232,
      lng: 55.263,
      status: 'approved',
      rating: 4.8,
      totalJobs: 184,
      totalEarning: 28450,
      pendingPayout: 3200,
      payoutHeld: false,
      cancelRatePct: 2.1,
      online: true,
      timing: '09:00 AM - 11:00 PM',
      documents: [
        { id: 'doc-1', type: 'ID', docNumber: '784-1992-443211-1', expiryDate: '2027-06-15', status: 'approved', frontImageUrl: '/assets/services/svc_spa.jpg' },
        { id: 'doc-2', type: 'Trade License', docNumber: 'DED-SPA-902145', expiryDate: '2026-12-10', status: 'pending', frontImageUrl: '/assets/services/ad_spa.jpg' },
      ],
    },
    {
      id: 'prov-drive-1',
      serviceId: 'drive',
      roleLabel: 'Driver',
      name: 'Kamran Al Mansoori',
      email: 'kamran.mansoori@smartdrive.ae',
      contactNumber: '+971 55 918 7732',
      photoUrl: '/assets/aistudio/Car_fb9ee617.jpg',
      city: 'Dubai',
      area: 'Downtown Dubai',
      lat: 25.197,
      lng: 55.274,
      status: 'approved',
      rating: 4.9,
      totalJobs: 312,
      totalEarning: 19600,
      pendingPayout: 1450,
      payoutHeld: false,
      cancelRatePct: 1.5,
      online: true,
      onActiveJob: true,
      vehicleModel: 'Toyota Camry Hybrid 2025',
      vehicleColor: 'Pearl White',
      plateNumber: 'DXB K-48219',
      carPhotoUrl: '/assets/aistudio/Car_fb9ee617.jpg',
      licenseNumber: 'RTA-DL-882910',
      documents: [
        { id: 'doc-3', type: 'ID', docNumber: '784-1988-902112-4', expiryDate: '2027-09-22', status: 'approved', frontImageUrl: '/assets/services/svc_drive.jpg' },
        { id: 'doc-4', type: 'Driving License', docNumber: 'RTA-DL-442910-DXB', expiryDate: '2026-12-02', status: 'approved', frontImageUrl: '/assets/services/ad_drive.jpg' },
        { id: 'doc-4b', type: 'Trade License', docNumber: 'RTA-LIMO-229841', expiryDate: '2027-08-19', status: 'approved', frontImageUrl: '/assets/services/svc_drive_logo.jpg' },
        { id: 'doc-5', type: 'Car Photo', docNumber: 'DXB K-48219', expiryDate: '2027-05-01', status: 'approved', frontImageUrl: '/assets/aistudio/Car_fb9ee617.jpg' },
      ],
    },
    {
      id: 'prov-eats-1',
      serviceId: 'eats',
      roleLabel: 'Restaurant Owner',
      name: 'Al Baik Express Kitchen',
      email: 'kitchen@albaikexpress.ae',
      contactNumber: '+971 52 773 4100',
      photoUrl: '/assets/services/svc_eats.jpg',
      city: 'Sharjah',
      area: 'Al Majaz',
      lat: 25.329,
      lng: 55.388,
      status: 'pending',
      rating: 4.6,
      totalJobs: 94,
      totalEarning: 14800,
      pendingPayout: 2100,
      payoutHeld: false,
      cancelRatePct: 3.8,
      online: true,
      timing: '10:00 AM - 02:00 AM',
      deliveryRadiusKm: 8,
      documents: [
        { id: 'doc-6', type: 'Trade License', docNumber: 'SHJ-FD-3382091', expiryDate: '2027-03-19', status: 'pending', frontImageUrl: '/assets/services/ad_eats.jpg' },
        { id: 'doc-7', type: 'ID', docNumber: '784-1990-771239-2', expiryDate: '2027-11-11', status: 'pending', frontImageUrl: '/assets/services/svc_eats.jpg' },
      ],
    },
    {
      id: 'prov-home-1',
      serviceId: 'homeservices',
      roleLabel: 'Technician',
      name: 'Tariq HVAC & Electricals',
      email: 'tariq.hvac@maintenance.ae',
      contactNumber: '+971 58 612 3340',
      photoUrl: '/assets/services/svc_homeservices.jpg',
      city: 'Abu Dhabi',
      area: 'Al Khalidiyah',
      lat: 24.467,
      lng: 54.349,
      status: 'approved',
      rating: 4.7,
      totalJobs: 205,
      totalEarning: 23900,
      pendingPayout: 1850,
      payoutHeld: false,
      cancelRatePct: 1.9,
      online: true,
      onActiveJob: false,
      skill: 'AC Technician',
      documents: [
        { id: 'doc-9', type: 'ID', docNumber: '784-1994-118899-5', expiryDate: '2028-01-14', status: 'approved', frontImageUrl: '/assets/services/svc_homeservices.jpg' },
        { id: 'doc-9b', type: 'Trade License', docNumber: 'ADM-CONST-77412', expiryDate: '2027-10-08', status: 'approved', frontImageUrl: '/assets/services/ad_homeservices.jpg' },
        { id: 'doc-10', type: 'Passport', docNumber: 'PK-7721904', expiryDate: '2028-08-20', status: 'approved', frontImageUrl: '/assets/services/svc_homeservices.jpg' },
      ],
    },
    {
      id: 'prov-mart-1',
      serviceId: 'mart',
      roleLabel: 'Store Owner',
      name: 'Fresh Basket Supermarket',
      email: 'ops@freshbasketmart.ae',
      contactNumber: '+971 54 210 8892',
      photoUrl: '/assets/services/svc_mart.jpg',
      city: 'Ajman',
      area: 'Al Nuaimiya',
      lat: 25.399,
      lng: 55.448,
      status: 'pending',
      rating: 4.5,
      totalJobs: 120,
      totalEarning: 16400,
      pendingPayout: 1920,
      payoutHeld: false,
      cancelRatePct: 2.5,
      online: true,
      timing: '07:00 AM - 12:00 AM',
      documents: [
        { id: 'doc-11a', type: 'ID', docNumber: '784-1991-664210-3', expiryDate: '2027-05-12', status: 'pending', frontImageUrl: '/assets/services/svc_mart.jpg' },
        { id: 'doc-11', type: 'Trade License', docNumber: 'AJM-GR-112988', expiryDate: '2027-04-01', status: 'pending', frontImageUrl: '/assets/services/ad_mart.jpg' },
      ],
    },
    {
      id: 'prov-eats-low-1',
      serviceId: 'eats',
      roleLabel: 'Restaurant Owner',
      name: 'Spice Route Grill Kitchen',
      email: 'support@spiceroutegrill.ae',
      contactNumber: '+971 52 814 3390',
      photoUrl: '/assets/services/svc_eats.jpg',
      countryCode: 'AE',
      city: 'Dubai',
      area: 'Karama',
      lat: 25.244,
      lng: 55.304,
      status: 'approved',
      rating: 3.6,
      totalJobs: 64,
      totalEarning: 8900,
      pendingPayout: 1120,
      payoutHeld: false,
      cancelRatePct: 7.2,
      online: true,
      timing: '11:00 AM - 01:00 AM',
      deliveryRadiusKm: 7,
      documents: [
        { id: 'doc-eats-low-1', type: 'Trade License', docNumber: 'DED-EATS-441920', expiryDate: '2027-05-18', status: 'approved', frontImageUrl: '/assets/services/svc_eats.jpg' },
      ],
    },
    {
      id: 'prov-spa-low-1',
      serviceId: 'spa',
      roleLabel: 'Salon Owner',
      name: 'Velvet Touch Spa Center',
      email: 'desk@velvettouchspa.ae',
      contactNumber: '+971 50 771 9204',
      photoUrl: '/assets/services/svc_spa.jpg',
      countryCode: 'AE',
      city: 'Sharjah',
      area: 'Al Nahda',
      lat: 25.304,
      lng: 55.374,
      status: 'approved',
      rating: 3.7,
      totalJobs: 52,
      totalEarning: 9400,
      pendingPayout: 890,
      payoutHeld: false,
      cancelRatePct: 5.9,
      online: true,
      timing: '10:00 AM - 10:00 PM',
      documents: [
        { id: 'doc-spa-low-1', type: 'Trade License', docNumber: 'SHJ-SPA-221840', expiryDate: '2027-04-22', status: 'approved', frontImageUrl: '/assets/services/svc_spa.jpg' },
      ],
    },
    {
      id: 'prov-mart-low-1',
      serviceId: 'mart',
      roleLabel: 'Store Owner',
      name: 'City Quick Mart & Grocery',
      email: 'orders@cityquickmart.ae',
      contactNumber: '+971 54 662 1180',
      photoUrl: '/assets/services/svc_mart.jpg',
      countryCode: 'AE',
      city: 'Dubai',
      area: 'Al Rigga',
      lat: 25.264,
      lng: 55.326,
      status: 'approved',
      rating: 3.8,
      totalJobs: 78,
      totalEarning: 11200,
      pendingPayout: 1340,
      payoutHeld: false,
      cancelRatePct: 6.1,
      online: true,
      timing: '07:00 AM - 12:00 AM',
      documents: [
        { id: 'doc-mart-low-1', type: 'Trade License', docNumber: 'DED-MART-558210', expiryDate: '2027-07-11', status: 'approved', frontImageUrl: '/assets/services/svc_mart.jpg' },
      ],
    },
    {
      id: 'prov-home-low-1',
      serviceId: 'homeservices',
      roleLabel: 'Technician',
      name: 'Rapid Fix Plumbing & AC',
      email: 'service@rapidfixtech.ae',
      contactNumber: '+971 58 419 7721',
      photoUrl: '/assets/services/svc_homeservices.jpg',
      countryCode: 'AE',
      city: 'Abu Dhabi',
      area: 'Mussafah',
      lat: 24.371,
      lng: 54.513,
      status: 'approved',
      rating: 3.5,
      totalJobs: 49,
      totalEarning: 7600,
      pendingPayout: 950,
      payoutHeld: false,
      cancelRatePct: 8.4,
      online: true,
      skill: 'Plumbing & AC',
      documents: [
        { id: 'doc-home-low-1', type: 'ID', docNumber: '784-1991-883421-9', expiryDate: '2027-09-14', status: 'approved', frontImageUrl: '/assets/services/svc_homeservices.jpg' },
      ],
    },
    {
      id: 'prov-home-plaster-1',
      serviceId: 'homeservices',
      roleLabel: 'Plaster Mason',
      name: 'Imran Qureshi — Wall Plastering & Putty',
      email: 'imran.plaster@smartchoice.ae',
      contactNumber: '+971 50 489 2210',
      photoUrl: '/assets/services/svc_homeservices.jpg',
      countryCode: 'AE',
      city: 'Dubai',
      area: 'Al Quoz',
      lat: 25.134,
      lng: 55.228,
      status: 'approved',
      rating: 4.9,
      totalJobs: 312,
      totalEarning: 28400,
      pendingPayout: 1450,
      payoutHeld: false,
      cancelRatePct: 1.2,
      online: true,
      skill: 'Wall Plastering / Plaster Work · Per Sq Ft / Per Room · 8 yrs exp · Trowel (Karandi) & Spirit Level',
      documents: [
        { id: 'doc-home-plaster-1', type: 'ID', docNumber: '784-1990-774120-3', expiryDate: '2028-04-19', status: 'approved', frontImageUrl: '/assets/services/svc_homeservices.jpg' },
        { id: 'doc-home-plaster-2', type: 'Mason Trade Certificate', docNumber: 'DXB-MAS-44109', expiryDate: '2028-11-30', status: 'approved', frontImageUrl: '/assets/services/ad_homeservices.jpg' },
      ],
    },
    {
      id: 'prov-drive-low-1',
      serviceId: 'drive',
      roleLabel: 'Driver',
      name: 'Bilal Rashid (Smart Drive)',
      email: 'bilal.rashid@smartdrive.ae',
      contactNumber: '+971 55 304 8819',
      photoUrl: '/assets/aistudio/Car_fb9ee617.jpg',
      countryCode: 'AE',
      city: 'Dubai',
      area: 'Business Bay',
      lat: 25.185,
      lng: 55.266,
      status: 'approved',
      rating: 3.9,
      totalJobs: 87,
      totalEarning: 10300,
      pendingPayout: 780,
      payoutHeld: false,
      cancelRatePct: 5.2,
      online: true,
      vehicleModel: 'Nissan Altima 2024',
      vehicleColor: 'Silver',
      plateNumber: 'DXB M-19402',
      documents: [
        { id: 'doc-drive-low-1', type: 'Driving License', docNumber: 'RTA-DL-662019-DXB', expiryDate: '2027-08-30', status: 'approved', frontImageUrl: '/assets/aistudio/Car_fb9ee617.jpg' },
      ],
    },
    ...INITIAL_REGIONAL_PROVIDERS,
  ],
  userOverrides: {
    'demo-user-1': {
      userId: 'demo-user-1',
      email: 'fatima.zahra@example.com',
      city: 'Dubai',
      countryCode: 'AE',
      photoUrl: '/assets/aistudio/spa_3d_logo_pink_gold_6a706087.png',
      contactOverride: '+971 50 881 2045',
      blocked: false,
      accountStatus: 'active',
      bankDetails: {
        bankName: 'Emirates NBD',
        accountTitle: 'Fatima Zahra',
        accountNumber: 'AE4102600010144589201',
      },
      mobilePaymentDetails: {
        paypal: 'fatima.zahra@example.com',
        bankTransfer: 'AE4102600010144589201',
      },
      walletBalance: 450,
      ordersCount: 14,
      totalSpent: 2890,
      cancelCount: 1,
      promoHistory: ['SMART20 (-45 AED)', 'SPAVIP (-60 AED)'],
    },
    'demo-user-pk': {
      userId: 'demo-user-pk',
      email: 'ali.raza@example.pk',
      city: 'Lahore',
      countryCode: 'PK',
      photoUrl: '/assets/services/svc_mart.jpg',
      contactOverride: '+92 300 842 9901',
      blocked: false,
      accountStatus: 'active',
      bankDetails: {
        bankName: 'Meezan Bank',
        accountTitle: 'Ali Raza',
        accountNumber: 'PK82MEZN0002140105582910',
      },
      mobilePaymentDetails: {
        jazzcash: '0300-8429901',
        easypaisa: '0345-8429901',
      },
      walletBalance: 2500,
      ordersCount: 9,
      totalSpent: 18400,
      cancelCount: 0,
      promoHistory: ['PKWELCOME (-500 PKR)'],
    },
  },
  itemOverrides: {
    'spa-1': { itemId: 'spa-1', commissionPct: 15, durationLabel: '60 min', available: true },
    'spa-2': { itemId: 'spa-2', commissionPct: 10, durationLabel: '30 min', available: true },
    'eats-1': { itemId: 'eats-1', commissionPct: 12, available: true },
    'eats-3': { itemId: 'eats-3', commissionPct: 14, available: true },
    'mkt-1': {
      itemId: 'mkt-1',
      commissionPct: 10,
      oldPrice: 499,
      stock: 18,
      size: 'Standard',
      color: 'Titanium',
      approvalStatus: 'approved',
      galleryPhotos: ['/assets/services/svc_marketplace.jpg'],
    },
    'mart-1': { itemId: 'mart-1', commissionPct: 8, stock: 65, expiryDate: '2026-12-05', available: true },
    'hs-1': { itemId: 'hs-1', commissionPct: 15, visitCharge: 50, perHourCharge: 90, available: true },
  },
  spaStaff: [
    {
      id: 'spastaff-1',
      salonName: 'Royal Rose Spa & Salon',
      name: 'Nadia Al Hashimi',
      photoUrl: '/assets/services/svc_spa.jpg',
      contactNumber: '+971 50 311 4520',
      serviceName: 'Facial & Deep Tissue Massage',
      timing: '10:00 AM - 08:00 PM',
      dayOff: 'Monday',
    },
    {
      id: 'spastaff-2',
      salonName: 'Royal Rose Spa & Salon',
      name: 'Imran Stylist',
      photoUrl: '/assets/services/svc_spa.jpg',
      contactNumber: '+971 55 712 9088',
      serviceName: 'Haircut & Beard Grooming',
      timing: '11:00 AM - 10:00 PM',
      dayOff: 'Tuesday',
    },
  ],
  spaSlots: {
    openTime: '09:00',
    closeTime: '23:00',
    slotMinutes: 30,
    genderFilter: 'Both',
  },
  driveCategoriesVersion: 2,
  driveCategories: [
    {
      id: 'bike',
      name: 'Bike',
      vehicleModels: ['Honda CD 70', 'Honda CG 125', 'Yamaha YBR', 'Suzuki GS 150', 'Electric Bike'],
      photoSlots: [
        { key: 'front', label: 'Bike Front Photo', url: '/assets/aistudio/Bike_eca3edff.jpg' },
        { key: 'back', label: 'Bike Back Photo', url: '/assets/aistudio/Bike_eca3edff.jpg' },
      ],
      baseFare: 8,
      perKm: 1.5,
      perMin: 0.3,
      minFare: 10,
      nightCharge: 3,
      commissionPct: 15,
      surgeEnabled: false,
      city: 'Dubai',
      area: 'Downtown Dubai',
      mapLat: 25.1972,
      mapLng: 55.2744,
      active: true,
    },
    {
      id: 'pickup-1-ton',
      name: 'Pickup 1 Ton',
      vehicleModels: ['Suzuki Ravi', 'Hyundai H100', 'Kia K2700'],
      loadCapacity: '1 Ton',
      photoSlots: [
        { key: 'front', label: 'Front Photo', url: '/assets/aistudio/Pickup-1_Ton_515fa8d2.jpg' },
        { key: 'back', label: 'Back Photo', url: '/assets/aistudio/339d26f8-aad9-4e59-a922-78f23193858e_2dfcf88b.jpeg' },
        { key: 'loadArea', label: 'Inside / Load Area Photo', url: '/assets/aistudio/Pickup-1_Ton_515fa8d2.jpg' },
      ],
      baseFare: 45,
      perKm: 4.5,
      perMin: 0.8,
      minFare: 60,
      nightCharge: 15,
      commissionPct: 18,
      surgeEnabled: false,
      city: 'Dubai',
      area: 'Al Quoz Industrial',
      mapLat: 25.1462,
      mapLng: 55.2248,
      active: true,
    },
    {
      id: 'pickup-1-5-ton',
      name: 'Pickup 1.5 Ton',
      vehicleModels: ['Isuzu D-Max', 'Toyota Hilux Single Cabin', 'Mitsubishi L200'],
      loadCapacity: '1.5 Ton',
      photoSlots: [
        { key: 'front', label: 'Front Photo', url: '/assets/aistudio/6919e00e-55b9-4101-a341-baae22f2d1ea_25f4b6fe.jpeg' },
        { key: 'back', label: 'Back Photo', url: '/assets/aistudio/6919e00e-55b9-4101-a341-baae22f2d1ea_25f4b6fe.jpeg' },
        { key: 'loadArea', label: 'Load Area Photo', url: '/assets/aistudio/Pickup-1_Ton_515fa8d2.jpg' },
      ],
      baseFare: 60,
      perKm: 5.5,
      perMin: 1.0,
      minFare: 80,
      nightCharge: 20,
      commissionPct: 18,
      surgeEnabled: false,
      city: 'Dubai',
      area: 'Deira & Port Saeed',
      mapLat: 25.2697,
      mapLng: 55.3095,
      active: true,
    },
    {
      id: 'pickup-2-ton',
      name: 'Pickup 2 Ton',
      vehicleModels: ['Isuzu NPR', 'Mitsubishi Canter', 'Hino 300'],
      loadCapacity: '2 Ton',
      photoSlots: [
        { key: 'front', label: 'Front Photo', url: '/assets/aistudio/Pickup_3Ton_2a4a78fb.jpg' },
        { key: 'back', label: 'Back Photo', url: '/assets/aistudio/Pickup_3Ton_2a4a78fb.jpg' },
        { key: 'loadArea', label: 'Load Area Photo', url: '/assets/aistudio/Pickup-1_Ton_515fa8d2.jpg' },
      ],
      baseFare: 85,
      perKm: 7.0,
      perMin: 1.2,
      minFare: 110,
      nightCharge: 25,
      commissionPct: 20,
      surgeEnabled: false,
      city: 'Sharjah',
      area: 'Industrial Area',
      mapLat: 25.3112,
      mapLng: 55.4152,
      active: true,
    },
    {
      id: 'pickup-3-ton',
      name: 'Pickup 3 Ton',
      vehicleModels: ['Isuzu FRR', 'Hino 500', 'Mitsubishi Fuso'],
      loadCapacity: '3 Ton',
      photoSlots: [
        { key: 'front', label: 'Front Photo', url: '/assets/aistudio/Pickup_3Ton_2a4a78fb.jpg' },
        { key: 'back', label: 'Back Photo', url: '/assets/aistudio/Pickup_3Ton_2a4a78fb.jpg' },
        { key: 'loadArea', label: 'Load Area Photo', url: '/assets/aistudio/Pickup_3Ton_2a4a78fb.jpg' },
      ],
      baseFare: 120,
      perKm: 9.0,
      perMin: 1.5,
      minFare: 150,
      nightCharge: 35,
      commissionPct: 20,
      surgeEnabled: false,
      city: 'Dubai',
      area: 'Jebel Ali Industrial',
      mapLat: 24.9857,
      mapLng: 55.0846,
      active: true,
    },
    {
      id: 'recovery',
      name: 'Recovery',
      vehicleModels: ['Recovery Truck', 'Flatbed Truck', 'Tow Truck'],
      recoveryTypes: ['Car Recovery', 'Bike Recovery', 'Accident Recovery'],
      photoSlots: [
        { key: 'front', label: 'Front Photo', url: '/assets/aistudio/d2fe4ffc-3066-4a23-9239-15c60d77c748_e9ebe8d2.jpeg' },
        { key: 'back', label: 'Back Photo', url: '/assets/aistudio/IMG-20261118-WA0064_1__a6f87992.jpg' },
        { key: 'loadArea', label: 'Flatbed Photo', url: '/assets/aistudio/d2fe4ffc-3066-4a23-9239-15c60d77c748_e9ebe8d2.jpeg' },
      ],
      baseFare: 95,
      perKm: 6.5,
      perMin: 1.2,
      minFare: 120,
      nightCharge: 30,
      commissionPct: 20,
      surgeEnabled: true,
      city: 'Dubai',
      area: 'Sheikh Zayed Road',
      mapLat: 25.2048,
      mapLng: 55.2708,
      active: true,
    },
  ],
  driveIncentive: { targetRides: 20, bonusAmount: 250 },
  driveRides: [
    {
      id: 'RIDE-9041',
      userName: 'Omar Farooq',
      driverName: 'Kamran Al Mansoori',
      category: 'Comfort',
      pickup: 'Dubai Mall Entrance',
      drop: 'JBR Walk Gate 2',
      distanceKm: 21.4,
      fare: 88,
      paymentMethod: 'Apple Pay',
      status: 'Live',
    },
    {
      id: 'RIDE-9038',
      userName: 'Sara Malik',
      driverName: 'Kamran Al Mansoori',
      category: 'Economy',
      pickup: 'Deira Metro',
      drop: 'Business Bay',
      distanceKm: 13.0,
      fare: 42,
      paymentMethod: 'Card',
      status: 'Completed',
    },
    {
      id: 'RIDE-9032',
      userName: 'Hassan Ali',
      driverName: 'Kamran Al Mansoori',
      category: 'Economy',
      pickup: 'Al Nahda Sharjah',
      drop: 'DXB Terminal 3',
      distanceKm: 9.2,
      fare: 30,
      paymentMethod: 'Cash',
      status: 'Cancelled',
      cancelBy: 'User',
      cancelReason: 'Wait time exceeded 10 mins',
      penaltyAmount: 10,
    },
  ],
  eatsRiders: [
    {
      id: 'rider-1',
      riderCode: 'EATS-7012',
      name: 'Salman Delivery',
      restaurantName: 'Al Baik Express Kitchen',
      photoUrl: '',
      contactNumber: '+971 52 990 1201',
      city: 'Dubai',
      area: 'Marina',
      vehicleInfo: 'Bike - Honda CB150 - DXB 44210',
      approved: true,
      status: 'Approved',
      online: true,
      activeOrderId: 'EATS-7012',
    },
    {
      id: 'rider-2',
      riderCode: 'EATS-7085',
      name: 'Usman Express',
      restaurantName: 'Al Baik Express Kitchen',
      photoUrl: '',
      contactNumber: '+971 56 441 7822',
      city: 'Sharjah',
      area: 'Al Majaz',
      vehicleInfo: 'Bike - Yamaha YBR - SHJ 18902',
      approved: false,
      status: 'Pending',
      online: false,
    },
    ...INITIAL_REGIONAL_EATS_RIDERS,
  ],
  eatsDelivery: { freeKm: 3, extraPerKm: 2.5, targetMinutes: 35, lateAlertEnabled: true, riderSharePct: 10 },
  marketplaceCategories: ['Mobile', 'Fashion', 'Home', 'Beauty', 'Electronics'],
  marketplaceCategoryCommissions: { Mobile: 8, Fashion: 14, Home: 12, Beauty: 15, Electronics: 9 },
  serviceCategoryCommissions: {
    spa: { 'Massage & Relaxation': 15, 'Facial & Skin Care': 15, 'Hair & Styling': 15, 'Nails & Waxing': 15 },
    eats: { 'Burgers & Grill': 12, 'Biryani & Desi': 12, 'Pizza & Italian': 12, 'Arabic & Shawarma': 12, 'Desserts & Drinks': 10 },
    mart: { 'Fresh Groceries': 8, 'Dairy & Bakery': 8, 'Beverages & Snacks': 10, 'Household & Care': 10 },
    homeservices: { 'AC & Cooling': 15, Plumbing: 15, Electrical: 15, Cleaning: 15, Handyman: 15, Plaster: 15 },
    marketplace: { Mobile: 8, Fashion: 14, Home: 12, Beauty: 15, Electronics: 9 },
  },
  marketplaceReturns: [
    {
      id: 'RET-401',
      orderId: 'MKT-3109',
      productName: 'Smart Watch Pro Series',
      customerName: 'Fatima Zahra',
      reason: 'Wrong strap size delivered',
      refundAmount: 299,
      courierName: 'Aramex UAE',
      courierContact: '+971 600 544000',
      trackingId: 'ARX-9940128',
      status: 'Pending',
    },
  ],
  homeJobs: [
    {
      id: 'HS-2011',
      serviceName: 'AC Repair & Gas Refill',
      customerName: 'Khalid Al Nahyan',
      technicianName: 'Tariq HVAC & Electricals',
      status: 'Working',
      beforePhotoUrl: '/assets/services/svc_homeservices.jpg',
      afterPhotoUrl: '',
      materialCharge: 85,
      emergency: true,
      emergencyFee: 40,
      totalAmount: 265,
    },
    {
      id: 'HS-2012',
      serviceName: 'Plaster — Wall Plaster (Per Sq Ft / Per Room)',
      customerName: 'Nadia Al Suwaidi',
      technicianName: 'Imran Qureshi — Wall Plastering & Putty',
      status: 'Scheduled',
      beforePhotoUrl: '/assets/services/svc_homeservices.jpg',
      afterPhotoUrl: '',
      materialCharge: 60,
      emergency: false,
      emergencyFee: 0,
      totalAmount: 360,
    },
  ],
  homeEmergencyCharge: 40,
  martAreaDeliveryFee: { ...COUNTRY_DEFAULT_MART_AREAS.AE },
  martAreaDeliveryFeesByCountry: {
    AE: { ...COUNTRY_DEFAULT_MART_AREAS.AE },
    PK: { ...COUNTRY_DEFAULT_MART_AREAS.PK },
    IN: { ...COUNTRY_DEFAULT_MART_AREAS.IN },
    SA: { ...COUNTRY_DEFAULT_MART_AREAS.SA },
  },
  regionalSeedsVersion: 1,
  plasterSeedVersion: 1,
  transactions: [
    { id: 'TXN-501', userOrProvider: 'Omar Farooq (Apple Pay)', serviceId: 'drive', method: 'Apple Pay', type: 'Payment', amount: 88, commissionAmount: 17.6, status: 'Paid', date: 'Today 11:20 AM' },
    { id: 'TXN-502', userOrProvider: 'Royal Rose Spa & Salon', serviceId: 'spa', method: 'Card', type: 'Payout', amount: 3200, commissionAmount: 480, status: 'Pending', date: 'Weekly Payout' },
    { id: 'TXN-503', userOrProvider: 'Fatima Zahra (Return)', serviceId: 'marketplace', method: 'Wallet', type: 'Refund', amount: 299, commissionAmount: 0, status: 'Pending', date: 'Today 09:45 AM' },
  ],
  gateways: { stripe: true, payTabs: true, network: true },
  coupons: [
    {
      id: 'cp-1',
      code: 'SMART20',
      title: '20% Off Welcome Offer',
      discountPct: 20,
      maxDiscount: 50,
      minOrder: 60,
      startDate: '2026-11-01',
      endDate: '2026-12-31',
      services: ['eats', 'spa', 'mart'],
      cities: ['Dubai', 'Sharjah'],
      firstOrderOnly: true,
      festivalName: 'UAE National Day',
    },
  ],
  referAndEarn: {
    referrerBonus: 25,
    refereeBonus: 20,
    customerReferralAmount: 25,
    partnerReferralAmount: 60,
  },
  notifications: [
    { id: 'push-1', title: 'Weekend Flash Deals', message: 'Flat 20% off on SPA Center & Smart Eats today!', targetType: 'All', targetValue: 'All Users', sentAt: 'Today 10:00 AM' },
  ],
  smsTemplate: 'Smart Choice: Your {{service}} order #{{orderId}} is {{status}}. Track live in app.',
  whatsappTemplate: 'Hello {{name}}, your Smart Choice booking #{{orderId}} is confirmed! Need help? Reply here.',
  tickets: [
    {
      id: 'TKT-104',
      fromRole: 'User',
      personName: 'Hassan Ali',
      personId: 'demo-user-1',
      serviceId: 'eats',
      category: 'Late Delivery',
      status: 'Open',
      messages: [
        { sender: 'User', text: 'Order was 25 minutes late and food arrived cold.', time: '12:15 PM' },
        { sender: 'Provider', text: 'Rider got delayed in Sheikh Zayed traffic.', time: '12:19 PM' },
      ],
    },
  ],
  reviews: [
    {
      id: 'REV-301',
      serviceId: 'marketplace',
      providerId: 'prov-mkt-1',
      providerName: 'Emirates Tech & Mobile Hub',
      userName: 'Adnan S.',
      countryCode: 'AE',
      rating: 3.5,
      comment: 'Packaging was slightly dented, delivery took 2 days.',
      date: 'Yesterday',
      warned: false,
    },
    {
      id: 'REV-302',
      serviceId: 'eats',
      providerId: 'prov-eats-1',
      providerName: 'Al Baik Express Kitchen',
      userName: 'Hassan Ali',
      countryCode: 'AE',
      rating: 4.7,
      comment: 'Crispy broast arrived hot and well packed.',
      date: 'Today',
      warned: false,
    },
    {
      id: 'REV-303',
      serviceId: 'spa',
      providerId: 'prov-spa-1',
      providerName: 'Royal Rose Spa & Salon',
      userName: 'Sara Khan',
      countryCode: 'AE',
      rating: 4.9,
      comment: 'Very relaxing head massage and clean therapy room.',
      date: 'Today',
      warned: false,
    },
    {
      id: 'REV-304',
      serviceId: 'mart',
      providerId: 'prov-mart-1',
      providerName: 'Fresh Basket Supermarket',
      userName: 'Omar Farooq',
      countryCode: 'AE',
      rating: 4.6,
      comment: 'Fresh fruits and dairy delivered within 25 minutes.',
      date: 'Yesterday',
      warned: false,
    },
    {
      id: 'REV-305',
      serviceId: 'homeservices',
      providerId: 'prov-home-1',
      providerName: 'Tariq HVAC & Electricals',
      userName: 'Nadia Mansoor',
      countryCode: 'AE',
      rating: 4.8,
      comment: 'AC gas refill and cleaning finished neatly on time.',
      date: 'Yesterday',
      warned: false,
    },
    {
      id: 'REV-306',
      serviceId: 'drive',
      providerId: 'prov-drive-1',
      providerName: 'Kamran Al Mansoori',
      userName: 'Zaid Ahmed',
      countryCode: 'AE',
      rating: 4.9,
      comment: 'Smooth ride, polite driver, and very clean car.',
      date: '2 days ago',
      warned: false,
    },
    {
      id: 'REV-307',
      serviceId: 'eats',
      providerId: 'prov-eats-low-1',
      providerName: 'Spice Route Grill Kitchen',
      userName: 'Bilal M.',
      countryCode: 'AE',
      rating: 3.4,
      comment: 'Order arrived 30 minutes late and missing garlic sauce.',
      date: '2 days ago',
      warned: false,
    },
    {
      id: 'REV-308',
      serviceId: 'spa',
      providerId: 'prov-spa-low-1',
      providerName: 'Velvet Touch Spa Center',
      userName: 'Amina R.',
      countryCode: 'AE',
      rating: 3.6,
      comment: 'Wait time was longer than the booked appointment slot.',
      date: '3 days ago',
      warned: false,
    },
    {
      id: 'REV-309',
      serviceId: 'mart',
      providerId: 'prov-mart-low-1',
      providerName: 'City Quick Mart & Grocery',
      userName: 'Salman K.',
      countryCode: 'AE',
      rating: 3.7,
      comment: 'Two grocery items were substituted without asking first.',
      date: '3 days ago',
      warned: false,
    },
    {
      id: 'REV-310',
      serviceId: 'homeservices',
      providerId: 'prov-home-low-1',
      providerName: 'Rapid Fix Plumbing & AC',
      userName: 'Faisal N.',
      countryCode: 'AE',
      rating: 3.5,
      comment: 'Technician arrived late for the scheduled plumbing inspection.',
      date: '4 days ago',
      warned: false,
    },
    {
      id: 'REV-311',
      serviceId: 'drive',
      providerId: 'prov-drive-low-1',
      providerName: 'Bilal Rashid (Smart Drive)',
      userName: 'Usman T.',
      countryCode: 'AE',
      rating: 3.8,
      comment: 'Driver took a longer route than shown on GPS navigation.',
      date: '4 days ago',
      warned: false,
    },
  ],
  reviewsSeedVersion: 1,
  areas: [
    {
      id: 'area-1',
      city: 'Dubai',
      areaName: 'Downtown & Marina',
      lat: 25.197,
      lng: 55.274,
      enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
    },
    {
      id: 'area-2',
      city: 'Sharjah',
      areaName: 'Al Majaz & Al Nahda',
      lat: 25.329,
      lng: 55.388,
      enabledServices: { spa: false, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
    },
    {
      id: 'area-3',
      city: 'Ajman',
      areaName: 'Al Nuaimiya',
      lat: 25.399,
      lng: 55.448,
      enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: false, mart: true, taxi: true },
    },
    {
      id: 'area-4',
      countryCode: 'AE',
      city: 'Abu Dhabi',
      areaName: 'Al Khalidiyah & Corniche',
      lat: 24.467,
      lng: 54.349,
      enabledServices: { spa: true, drive: true, eats: true, marketplace: true, homeservices: true, mart: true, taxi: true },
    },
    ...INITIAL_REGIONAL_AREAS,
  ],
  creditUdharLedger: [
    {
      id: 'udhar-seed-pk-partner-1',
      accountType: 'partner',
      accountId: 'prov-mart-pk-1',
      fullName: 'Lahore Fresh Mart Partner',
      mobile: '+92 300 412 8890',
      city: 'Lahore',
      countryCode: 'PK',
      serviceId: 'mart',
      serviceLabel: 'MART',
      amount: 18500,
      paidAmount: 0,
      issuedAt: daysAgoIsoDate(36),
      dueDate: addDaysToIsoDate(daysAgoIsoDate(36), 30),
      note: '1 Month Grocery Stock Credit (Udhar)',
      status: 'pending',
      createdAt: daysAgoIsoDate(36),
      reminder5DaysSent: false,
      overdue1MonthSent: false,
    },
    {
      id: 'udhar-seed-ae-cust-1',
      accountType: 'customer',
      accountId: 'demo-user-1',
      fullName: 'Fatima Zahra',
      mobile: '+971 50 881 2045',
      city: 'Dubai',
      countryCode: 'AE',
      serviceId: 'spa',
      serviceLabel: 'SPA CENTER',
      amount: 650,
      paidAmount: 150,
      issuedAt: daysAgoIsoDate(33),
      dueDate: addDaysToIsoDate(daysAgoIsoDate(33), 30),
      note: 'Monthly Pay Later Service Credit',
      status: 'partial',
      createdAt: daysAgoIsoDate(33),
      reminder5DaysSent: false,
      overdue1MonthSent: false,
    },
    {
      id: 'udhar-seed-ae-drive-5d',
      accountType: 'partner',
      accountId: 'prov-drive-1',
      fullName: 'Kamran Al Mansoori',
      mobile: '+971 52 770 3311',
      city: 'Dubai',
      countryCode: 'AE',
      serviceId: 'drive',
      serviceLabel: 'SMART DRIVE',
      amount: 950,
      paidAmount: 0,
      issuedAt: daysAgoIsoDate(25),
      dueDate: addDaysToIsoDate(daysAgoIsoDate(25), 30),
      note: 'Smart Drive Fuel & Fleet Advance (5 Days Due)',
      status: 'pending',
      createdAt: daysAgoIsoDate(25),
      reminder5DaysSent: false,
      overdue1MonthSent: false,
    },
    {
      id: 'udhar-seed-pk-cust-1',
      accountType: 'customer',
      accountId: 'demo-user-pk',
      fullName: 'Ali Raza',
      mobile: '+92 300 842 9901',
      city: 'Lahore',
      countryCode: 'PK',
      serviceId: 'homeservices',
      serviceLabel: 'HOME SERVICES',
      amount: 4500,
      paidAmount: 0,
      issuedAt: daysAgoIsoDate(14),
      dueDate: addDaysToIsoDate(daysAgoIsoDate(14), 30),
      note: 'Order Credit Balance',
      status: 'pending',
      createdAt: daysAgoIsoDate(14),
      reminder5DaysSent: false,
      overdue1MonthSent: false,
    },
    {
      id: 'udhar-seed-ae-partner-1',
      accountType: 'partner',
      accountId: 'prov-eats-1',
      fullName: 'Al Baik Express Kitchen',
      mobile: '+971 55 440 1200',
      city: 'Dubai',
      countryCode: 'AE',
      serviceId: 'eats',
      serviceLabel: 'EATS',
      amount: 1200,
      paidAmount: 0,
      issuedAt: daysAgoIsoDate(7),
      dueDate: addDaysToIsoDate(daysAgoIsoDate(7), 30),
      note: 'Weekly Settlement Advance Credit',
      status: 'pending',
      createdAt: daysAgoIsoDate(7),
      reminder5DaysSent: false,
      overdue1MonthSent: false,
    },
  ],
  udharReminderSettings: {
    enabled: true,
    reminderHour: 10,
    reminderMinute: 0,
  },
  udharReminderHistory: [],
  partnerCommissions: {},
  settings: {
    appVersion: '3.8.0',
    forceUpdate: false,
    defaultCurrency: 'AED',
    defaultLanguage: 'English',
    termsText: 'Smart Choice Super App Terms & Conditions apply across UAE & Global regions.',
    privacyText: 'Customer and Partner data is encrypted and protected under UAE privacy standards.',
    companyWhatsApp: '+971 50 123 4567',
    autoVerifyDocuments: false,
    autoApproveDocs6Hours: true,
    autoApproveHours: 6,
  },
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const COUNTRY_SERVICE_OVERRIDES_KEY = 'sc_country_service_overrides_v1';
let inMemoryPanelState: SuperAdminPanelState | null = null;
let lastPanelWriteFailed = false;
let cachedNormalizedPanel: {
  panelRaw: string | null;
  overridesRaw: string | null;
  state: SuperAdminPanelState;
} | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (!ev.key || ev.key === PANEL_STORAGE_KEY || ev.key === COUNTRY_SERVICE_OVERRIDES_KEY) {
      cachedNormalizedPanel = null;
    }
  });
}

function safeWrite<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function getSuperAdminState(): SuperAdminPanelState {
  if (lastPanelWriteFailed && inMemoryPanelState) {
    return inMemoryPanelState;
  }
  let panelRaw: string | null = null;
  let overridesRaw: string | null = null;
  try {
    panelRaw = window.localStorage.getItem(PANEL_STORAGE_KEY);
    overridesRaw = window.localStorage.getItem(COUNTRY_SERVICE_OVERRIDES_KEY);
    if (
      cachedNormalizedPanel &&
      cachedNormalizedPanel.panelRaw === panelRaw &&
      cachedNormalizedPanel.overridesRaw === overridesRaw
    ) {
      return cachedNormalizedPanel.state;
    }
  } catch {
    // ignore storage read failure
  }
  const stored: Partial<SuperAdminPanelState> = (() => {
    try {
      return panelRaw ? (JSON.parse(panelRaw) as Partial<SuperAdminPanelState>) : {};
    } catch {
      return {};
    }
  })();
  const dedicatedOverrides: Record<string, Record<string, boolean>> | null = (() => {
    try {
      return overridesRaw
        ? (JSON.parse(overridesRaw) as Record<string, Record<string, boolean>>)
        : null;
    } catch {
      return null;
    }
  })();
  const starterById = new Map(INITIAL_STATE.providers.map((p) => [p.id, p]));
  const rawProviders = (Array.isArray(stored.providers) ? stored.providers : INITIAL_STATE.providers).filter(
    (prov) => (prov?.serviceId || '').trim().toLowerCase() !== 'marketplace'
  );
  const normalizedProviders: AdminProviderRecord[] = rawProviders.map((prov) => {
    const fallback = starterById.get(prov.id);
    const docs = Array.isArray(prov.documents)
      ? prov.documents.map((d) => {
          if (!fallback) return d;
          const matchedStarter = fallback.documents.find((f) => f.id === d.id || f.type === d.type);
          if (matchedStarter && !d.frontImageUrl && matchedStarter.frontImageUrl) {
            return {
              ...d,
              frontImageUrl: matchedStarter.frontImageUrl,
              ...(matchedStarter.backImageUrl && !d.backImageUrl
                ? { backImageUrl: matchedStarter.backImageUrl }
                : {}),
            };
          }
          return d;
        })
      : [];
    if (fallback) {
      fallback.documents.forEach((fDoc) => {
        if (!docs.some((d) => d.type === fDoc.type)) {
          docs.push(fDoc);
        }
      });
    }
    const cleanPhotoUrl =
      prov.photoUrl && prov.photoUrl.includes('/src/assets/images/')
        ? fallback?.photoUrl || '/assets/services/svc_homeservices.jpg'
        : prov.photoUrl || fallback?.photoUrl || '';
    return {
      ...(fallback ?? ({} as AdminProviderRecord)),
      ...prov,
      photoUrl: cleanPhotoUrl,
      email:
        prov.email ||
        fallback?.email ||
        `${String(prov.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || prov.id}@smartchoice.ae`,
      documents: docs,
    };
  });

  const rawStaff = Array.isArray(stored.staff) && stored.staff.length > 0 ? stored.staff : INITIAL_STATE.staff;
  const starterStaffMap = new Map(INITIAL_STATE.staff.map((s) => [s.id, s]));
  const normalizedStaff: AdminStaffAccount[] = rawStaff.map((s, idx) => {
    const starter = starterStaffMap.get(s.id);
    const pinDigits = String(s.pinCode || starter?.pinCode || '12345678').replace(/\D/g, '');
    const isFaisal =
      s.id === 'staff-faisal-super' ||
      s.email?.trim().toLowerCase() === 'muhammadfaisalshahzad4@gmail.com';
    const isActive = isFaisal ? true : s.active !== undefined ? Boolean(s.active) : true;
    const isServiceOrSubAdmin =
      s.role === 'super_admin' ||
      s.role === 'sub_admin' ||
      s.role === 'spa_admin' ||
      s.role === 'eats_admin' ||
      s.role === 'mart_admin' ||
      s.role === 'bike_admin' ||
      s.role === 'pickup_admin' ||
      s.role === 'recovery_admin';
    const perms: SubAdminPermissions = {
      ...FULL_SUB_ADMIN_PERMISSIONS,
      ...(s.permissions ?? {}),
    };
    if (!isServiceOrSubAdmin && s.permissions) {
      Object.assign(perms, s.permissions);
    }
    return {
      ...s,
      idNumber: s.idNumber || starter?.idNumber || `ADM-ID-00${idx + 1}`,
      mobileNumber: s.mobileNumber || starter?.mobileNumber || `+97150000000${idx + 1}`,
      pinCode: pinDigits.length >= 4 && pinDigits.length <= 8 ? pinDigits : (starter?.pinCode ?? '12345678'),
      faceIdEnabled: false,
      active: isActive,
      status: isActive ? 'ACTIVE' : 'INACTIVE',
      permissions: isServiceOrSubAdmin
        ? {
            ...FULL_SUB_ADMIN_PERMISSIONS,
            ...perms,
            canEditItemCommission: true,
            canEditPrices: true,
          }
        : perms,
    };
  });

  // Always auto-ensure Faisal Super Admin is present and ACTIVE
  const faisalSeed = INITIAL_STATE.staff[0];
  if (
    faisalSeed &&
    !normalizedStaff.some(
      (s) =>
        s.id === faisalSeed.id ||
        s.email.trim().toLowerCase() === faisalSeed.email.trim().toLowerCase()
    )
  ) {
    normalizedStaff.unshift(faisalSeed);
  }

  const defaultCodeSet = new Set(DEFAULT_MASTER_COUNTRIES.map((c) => c.code.toUpperCase()));
  const customCountries: AdminMasterCountryOption[] = Array.isArray(stored.masterCountries)
    ? stored.masterCountries
        .filter(
          (c) =>
            c &&
            c.code &&
            !defaultCodeSet.has(c.code.toUpperCase()) &&
            c.code.toUpperCase() !== 'ALL'
        )
        .map((c) => ({
          code: c.code.toUpperCase(),
          name: c.name,
          flag: c.flag || '🏳️',
          currency: c.currency || 'USD',
          dialCode: c.dialCode || '',
        }))
    : [];

  const normalizedMasterCountries: AdminMasterCountryOption[] = [
    ...DEFAULT_MASTER_COUNTRIES,
    ...customCountries,
  ];

  const resolvedMasterCountry = stored.selectedMasterCountry || 'ALL';
  const resolvedFilterMode: 'automatic' | 'manual' =
    stored.adminCountryFilterMode === 'manual' ? 'manual' : 'automatic';
  const matchedMasterCountry =
    resolvedMasterCountry !== 'ALL'
      ? normalizedMasterCountries.find((c) => c.code.toUpperCase() === resolvedMasterCountry.toUpperCase()) ??
        findCountryByCode(resolvedMasterCountry)
      : null;

  // Non-destructive Company Bank Accounts migration & country-wise + global normalization
  const resolveBankAccountCountry = (
    raw: Partial<CompanyBankAccountRecord> & Partial<CompanyPaymentAccountConfig>
  ): string => {
    if (
      raw.isGlobal ||
      raw.accountType === 'GLOBAL' ||
      String(raw.countryCode || '').trim().toUpperCase() === 'GLOBAL'
    ) {
      return 'GLOBAL';
    }
    if (raw.countryCode && raw.countryCode.toUpperCase() !== 'ALL') {
      const c = findCountryByCode(raw.countryCode) ?? findCountryByQuery(raw.countryCode);
      if (c) return c.code.toUpperCase();
      return raw.countryCode.trim().toUpperCase();
    }
    const text = `${raw.iban || ''} ${raw.bankName || ''} ${raw.accountTitle || ''} ${raw.mobilePayNumber || ''} ${raw.branch || ''}`.toLowerCase();
    if (/^pk|\bpk\d|meezan|hbl|jazzcash|easypaisa|pakistan|\+92|lahore|karachi|islamabad/.test(text)) return 'PK';
    if (/^ir|\bir\d|melli|mellat|shaparak|saman|iran|\+98|tehran/.test(text)) return 'IR';
    if (/chase|bank of america|zelle|\+1\s|usa|united states|new york/.test(text)) return 'US';
    if (/^sa|\bsa\d|rajhi|snb|stc pay|saudi|\+966|riyadh/.test(text)) return 'SA';
    if (/hdfc|icici|sbi|upi|paytm|india|\+91|mumbai|delhi/.test(text)) return 'IN';
    return 'AE';
  };

  const normalizeBankRecord = (
    raw: Partial<CompanyBankAccountRecord>,
    idx = 0
  ): CompanyBankAccountRecord => {
    const cc = resolveBankAccountCountry(raw);
    const accountNum = (raw.accountNumber || raw.iban || '').trim();
    const ibanVal = (raw.iban || raw.accountNumber || '').trim();
    if (cc === 'GLOBAL') {
      const isMobileGlobal =
        Boolean(raw.isGlobalMobile) ||
        String(raw.accountName || '').trim().toUpperCase().includes('MOBILE') ||
        String(raw.id || '').includes('global-mobile');
      const resolvedMobileName = (
        raw.mobileName ||
        raw.mobilePayProvider ||
        (isMobileGlobal ? raw.bankName : '') ||
        ''
      ).trim();
      const resolvedContactNum = (
        raw.contactNumber ||
        (isMobileGlobal ? raw.accountNumber : '') ||
        ''
      ).trim();
      const resolvedPaymentNum = (
        raw.paymentNumber ||
        raw.mobilePayNumber ||
        (isMobileGlobal ? raw.iban || raw.accountNumber : '') ||
        ''
      ).trim();

      if (isMobileGlobal) {
        return {
          id: raw.id || `bank-global-mobile-${idx + 1}`,
          accountType: 'GLOBAL',
          isGlobal: true,
          isGlobalMobile: true,
          accountName: 'GLOBAL MOBILE PAYMENT',
          acceptedCurrencies:
            Array.isArray(raw.acceptedCurrencies) && raw.acceptedCurrencies.length > 0
              ? raw.acceptedCurrencies
              : [...GLOBAL_ACCEPTED_CURRENCIES],
          countryCode: 'GLOBAL',
          countryName: 'ALL 195 COUNTRIES',
          countryFlag: '📱',
          currencyCode: 'MULTI CURRENCY',
          companyName: raw.companyName || raw.accountTitle || 'Smart Choice Global Mobile Pay',
          bankName: resolvedMobileName || raw.bankName || 'Global Mobile Payment',
          accountTitle: raw.accountTitle || raw.companyName || 'Smart Choice Global Mobile',
          accountNumber: resolvedContactNum || resolvedPaymentNum || accountNum,
          iban: resolvedPaymentNum || resolvedContactNum || ibanVal,
          branch: raw.branch || 'Global Mobile Payment (All 195 Countries)',
          swiftCode: raw.swiftCode || '',
          mobileName: resolvedMobileName || 'Global Mobile Payment',
          contactNumber: resolvedContactNum,
          paymentNumber: resolvedPaymentNum || resolvedContactNum,
          mobilePayProvider: resolvedMobileName || 'Global Mobile Payment',
          mobilePayNumber: resolvedPaymentNum || resolvedContactNum,
          mobilePayNote:
            raw.mobilePayNote ||
            'Accepts MULTI CURRENCY (AED, PKR, USD, EUR, IRR) Mobile Payment across ALL 195 COUNTRIES.',
          paymentRuleNote:
            raw.paymentRuleNote ||
            'Customer Mobile Payment + Partner / Rider / Worker Payout (All 195 Countries)',
          status: raw.status === 'Inactive' ? 'Inactive' : 'Active',
          showBankOnAllServices: raw.showBankOnAllServices === true,
          showMobileOnAllServices: raw.showMobileOnAllServices !== false,
          createdAt: raw.createdAt || '2026-01-01',
          updatedAt: raw.updatedAt || '2026-01-01',
        };
      }

      return {
        id: raw.id || `bank-global-${idx + 1}`,
        accountType: 'GLOBAL',
        isGlobal: true,
        isGlobalMobile: false,
        accountName: raw.accountName || 'GLOBAL ACCOUNT',
        acceptedCurrencies:
          Array.isArray(raw.acceptedCurrencies) && raw.acceptedCurrencies.length > 0
            ? raw.acceptedCurrencies
            : [...GLOBAL_ACCEPTED_CURRENCIES],
        countryCode: 'GLOBAL',
        countryName: 'ALL 195 COUNTRIES',
        countryFlag: '🌍',
        currencyCode: 'MULTI CURRENCY',
        companyName: raw.companyName || raw.accountTitle || 'Smart Choice Global',
        bankName: raw.bankName || 'Wise / Global Bank',
        accountTitle: raw.accountTitle || raw.companyName || 'Smart Choice Global',
        accountNumber: accountNum,
        iban: ibanVal,
        branch: raw.branch || 'Global International Hub (All 195 Countries)',
        swiftCode: raw.swiftCode || '',
        mobileName: resolvedMobileName,
        contactNumber: (raw.contactNumber || '').trim(),
        paymentNumber: (raw.paymentNumber || raw.mobilePayNumber || '').trim(),
        mobilePayProvider: raw.mobilePayProvider || '',
        mobilePayNumber: raw.mobilePayNumber || '',
        mobilePayNote:
          raw.mobilePayNote ||
          'Accepts MULTI CURRENCY (AED, PKR, USD, EUR, IRR) across ALL 195 COUNTRIES.',
        paymentRuleNote:
          raw.paymentRuleNote ||
          'Customer Payment + Partner / Rider / Worker Payout (All 195 Countries)',
        status: raw.status === 'Inactive' ? 'Inactive' : 'Active',
        showBankOnAllServices: raw.showBankOnAllServices !== false,
        showMobileOnAllServices: Boolean(raw.mobilePayNumber || raw.showMobileOnAllServices),
        createdAt: raw.createdAt || '2026-01-01',
        updatedAt: raw.updatedAt || '2026-01-01',
      };
    }
    const countryMeta =
      normalizedMasterCountries.find((c) => c.code.toUpperCase() === cc) ??
      findCountryByCode(cc);
    const currencyCode = (countryMeta?.currency || raw.currencyCode || 'USD').toUpperCase();
    return {
      id: raw.id || `bank-${cc.toLowerCase()}-${idx + 1}`,
      accountType: 'COUNTRY',
      isGlobal: false,
      countryCode: cc,
      countryName: countryMeta?.name || raw.countryName || cc,
      countryFlag: countryMeta?.flag || raw.countryFlag || '🏳️',
      currencyCode,
      companyName: raw.companyName || raw.accountTitle || 'Smart Choice Services',
      bankName: raw.bankName || `${countryMeta?.name || cc} Bank`,
      accountTitle: raw.accountTitle || raw.companyName || 'Smart Choice Services',
      accountNumber: accountNum,
      iban: ibanVal,
      branch: raw.branch || `${countryMeta?.name || cc} Main Branch`,
      swiftCode: raw.swiftCode || '',
      mobilePayProvider: raw.mobilePayProvider || '',
      mobilePayNumber: raw.mobilePayNumber || '',
      mobilePayNote:
        raw.mobilePayNote ||
        `Transfer to ${countryMeta?.name || cc} Company Account (${currencyCode}) & confirm.`,
      status: raw.status === 'Inactive' ? 'Inactive' : 'Active',
      showBankOnAllServices: raw.showBankOnAllServices !== false,
      showMobileOnAllServices: Boolean(raw.mobilePayNumber || raw.showMobileOnAllServices),
      createdAt: raw.createdAt || '2026-01-01',
      updatedAt: raw.updatedAt || '2026-01-01',
    };
  };

  const normalizedBankAccounts: CompanyBankAccountRecord[] = (() => {
    if (
      Array.isArray(stored.companyBankAccounts) &&
      (stored.companyBankAccounts.length > 0 || (stored.bankAccountsVersion ?? 0) >= 1)
    ) {
      let nextList = stored.companyBankAccounts.map((acc, idx) => normalizeBankRecord(acc, idx));
      if (
        (stored.globalMobileSeedVersion ?? 0) < 1 &&
        !nextList.some((a) => isGlobalMobileAccount(a))
      ) {
        const globalMobileSeed = DEFAULT_COMPANY_BANK_ACCOUNTS.find((a) => isGlobalMobileAccount(a));
        if (globalMobileSeed) {
          nextList = [globalMobileSeed, ...nextList];
        }
      }
      if (
        (stored.globalBankSeedVersion ?? 0) < 1 &&
        !nextList.some((a) => isGlobalBankAccount(a) && !isGlobalMobileAccount(a))
      ) {
        const globalSeed = DEFAULT_COMPANY_BANK_ACCOUNTS.find(
          (a) => isGlobalBankAccount(a) && !isGlobalMobileAccount(a)
        );
        if (globalSeed) {
          nextList = [globalSeed, ...nextList];
        }
      }
      return nextList;
    }
    // Migrate legacy single companyPaymentAccount into its matching country without deleting anything
    const migratedList: CompanyBankAccountRecord[] = [];
    if (stored.companyPaymentAccount && (stored.companyPaymentAccount.bankName || stored.companyPaymentAccount.accountNumber || stored.companyPaymentAccount.iban)) {
      const legacyCc = resolveBankAccountCountry(stored.companyPaymentAccount);
      const legacyCountry = findCountryByCode(legacyCc);
      const legacyMatchingDefault = DEFAULT_COMPANY_BANK_ACCOUNTS.find((d) => d.countryCode === legacyCc);
      migratedList.push(
        normalizeBankRecord(
          {
            id: `bank-legacy-${legacyCc.toLowerCase()}`,
            countryCode: legacyCc,
            countryName: legacyCountry?.name || legacyCc,
            countryFlag: legacyCountry?.flag || '🏳️',
            currencyCode: (legacyCountry?.currency || 'AED').toUpperCase(),
            companyName: stored.companyPaymentAccount.companyName,
            bankName: stored.companyPaymentAccount.bankName,
            accountTitle: stored.companyPaymentAccount.accountTitle,
            accountNumber: stored.companyPaymentAccount.accountNumber,
            iban: stored.companyPaymentAccount.iban,
            branch: legacyMatchingDefault?.branch || `${legacyCountry?.name || legacyCc} Main Branch`,
            swiftCode: stored.companyPaymentAccount.swiftCode,
            mobilePayProvider: stored.companyPaymentAccount.mobilePayProvider,
            mobilePayNumber: stored.companyPaymentAccount.mobilePayNumber,
            mobilePayNote: stored.companyPaymentAccount.mobilePayNote,
            status:
              stored.companyPaymentAccount.showBankOnAllServices === false &&
              stored.companyPaymentAccount.showMobileOnAllServices === false
                ? 'Inactive'
                : 'Active',
            showBankOnAllServices: stored.companyPaymentAccount.showBankOnAllServices,
            showMobileOnAllServices: stored.companyPaymentAccount.showMobileOnAllServices,
          },
          0
        )
      );
    }
    DEFAULT_COMPANY_BANK_ACCOUNTS.forEach((seed) => {
      if (
        !migratedList.some(
          (m) => m.id === seed.id || (!isGlobalBankAccount(seed) && m.countryCode === seed.countryCode)
        )
      ) {
        migratedList.push(seed);
      }
    });
    return migratedList;
  })();

  const activeSyncCountry =
    resolvedMasterCountry !== 'ALL' ? resolveAdminCountryKey(resolvedMasterCountry, normalizedMasterCountries) : 'AE';
  const primaryActiveForCountry =
    normalizedBankAccounts.find(
      (b) => b.countryCode.toUpperCase() === activeSyncCountry && b.status === 'Active'
    ) ?? null;

  const resolvedLegacyCompanyPayment: CompanyPaymentAccountConfig = primaryActiveForCountry
    ? {
        companyName: primaryActiveForCountry.companyName,
        bankName: primaryActiveForCountry.bankName,
        accountTitle: primaryActiveForCountry.accountTitle,
        accountNumber: primaryActiveForCountry.accountNumber,
        iban: primaryActiveForCountry.iban,
        swiftCode: primaryActiveForCountry.swiftCode || '',
        mobilePayProvider: primaryActiveForCountry.mobilePayProvider || '',
        mobilePayNumber: primaryActiveForCountry.mobilePayNumber || '',
        mobilePayNote: primaryActiveForCountry.mobilePayNote || '',
        showBankOnAllServices: primaryActiveForCountry.showBankOnAllServices !== false,
        showMobileOnAllServices: primaryActiveForCountry.showMobileOnAllServices !== false,
      }
    : resolvedMasterCountry === 'ALL'
      ? {
          ...DEFAULT_COMPANY_PAYMENT_ACCOUNT,
          ...(stored.companyPaymentAccount ?? {}),
        }
      : {
          companyName: '',
          bankName: '',
          accountTitle: '',
          accountNumber: '',
          iban: '',
          swiftCode: '',
          mobilePayProvider: '',
          mobilePayNumber: '',
          mobilePayNote: '',
          showBankOnAllServices: false,
          showMobileOnAllServices: false,
        };

  const normalizedState: SuperAdminPanelState = {
    ...INITIAL_STATE,
    ...stored,
    selectedMasterCountry: resolvedMasterCountry,
    adminCountryFilterMode: resolvedFilterMode,
    masterCountries: normalizedMasterCountries,
    countryServiceOverrides: dedicatedOverrides ?? stored.countryServiceOverrides ?? {},
    countryPayoutHold: stored.countryPayoutHold ?? {},
    bankYesNoAllServicesVersion: 3,
    bankYesNoToggleByService:
      (stored.bankYesNoAllServicesVersion ?? 0) >= 2
        ? {
            taxi: true,
            drive: true,
            eats: true,
            mart: true,
            spa: true,
            homeservices: true,
            marketplace: true,
            delivery: true,
            ...(stored.bankYesNoToggleByService ?? {}),
            ...(stored.bankYesNoAllServicesVersion === 2 &&
            typeof stored.bankYesNoToggleByService?.delivery !== 'boolean'
              ? { delivery: true }
              : {}),
          }
        : {
            taxi: true,
            drive: true,
            eats: true,
            mart: true,
            spa: true,
            homeservices: true,
            marketplace: true,
            delivery: true,
          },
    serviceControlModes: buildHydratedServiceControlModes(
      stored.serviceControlModes,
      Boolean(stored.settings?.autoVerifyDocuments ?? INITIAL_STATE.settings.autoVerifyDocuments)
    ),
    companyPaymentAccount: resolvedLegacyCompanyPayment,
    companyBankAccounts: normalizedBankAccounts,
    globalBankEnabled: stored.globalBankEnabled !== false,
    globalMobileEnabled: stored.globalMobileEnabled !== false,
    bankAccountsVersion: 1,
    globalBankSeedVersion: 1,
    globalMobileSeedVersion: 1,
    staff: normalizedStaff,
    partnerCommissions: stored.partnerCommissions ?? {},
    userOverrides: stored.userOverrides ?? INITIAL_STATE.userOverrides,
    itemOverrides: { ...INITIAL_STATE.itemOverrides, ...(stored.itemOverrides ?? {}) },
    spaStaff: (Array.isArray(stored.spaStaff) ? stored.spaStaff : INITIAL_STATE.spaStaff).map((st) => ({
      ...st,
      countryCode: st.countryCode || resolveRecordCountryCode({ countryCode: st.countryCode, contactNumber: st.contactNumber, city: st.salonName }),
    })),
    spaSlots: { ...INITIAL_STATE.spaSlots, ...(stored.spaSlots ?? {}) },
    driveCategoriesVersion: 2,
    driveCategories:
      stored.driveCategoriesVersion === 2 && Array.isArray(stored.driveCategories)
        ? stored.driveCategories.map((cat) => ({
            ...cat,
            countryCode: cat.countryCode || resolveRecordCountryCode({ countryCode: cat.countryCode, city: cat.city, area: cat.area }),
            vehicleModels: Array.isArray(cat.vehicleModels) ? cat.vehicleModels : [],
            photoSlots: Array.isArray(cat.photoSlots) ? cat.photoSlots : [],
            city: cat.city ?? 'Dubai',
            area: cat.area ?? 'Downtown Dubai',
            active: cat.active !== undefined ? Boolean(cat.active) : true,
          }))
        : INITIAL_STATE.driveCategories.map((cat) => ({
            ...cat,
            countryCode: cat.countryCode || resolveRecordCountryCode({ city: cat.city, area: cat.area }),
          })),
    driveIncentive: { ...INITIAL_STATE.driveIncentive, ...(stored.driveIncentive ?? {}) },
    driveRides: (Array.isArray(stored.driveRides) ? stored.driveRides : INITIAL_STATE.driveRides).map((ride) => ({
      ...ride,
      countryCode: ride.countryCode || resolveRecordCountryCode({ city: `${ride.pickup} ${ride.drop}` }),
    })),
    eatsRiders: (() => {
      const baseRiders = Array.isArray(stored.eatsRiders)
        ? stored.eatsRiders.map((r, idx) => {
            const fallback = INITIAL_STATE.eatsRiders[idx];
            const resolvedStatus =
              r.status ?? (r.approved ? 'Approved' : r.rejectReason ? 'Rejected' : 'Pending');
            return {
              ...r,
              countryCode: r.countryCode || resolveRecordCountryCode(r),
              riderCode: r.riderCode || fallback?.riderCode || `EATS-${7010 + idx}`,
              restaurantName: r.restaurantName || fallback?.restaurantName || 'Al Baik Express Kitchen',
              photoUrl: r.photoUrl ?? fallback?.photoUrl ?? '',
              vehicleInfo: r.vehicleInfo || fallback?.vehicleInfo || 'Bike - Honda',
              status: resolvedStatus,
            };
          })
        : INITIAL_STATE.eatsRiders;
      if ((stored.regionalSeedsVersion ?? 0) < 1) {
        const ids = new Set(baseRiders.map((r) => r.id));
        return [
          ...baseRiders,
          ...INITIAL_REGIONAL_EATS_RIDERS.filter((r) => !ids.has(r.id)),
        ];
      }
      return baseRiders;
    })(),
    eatsDelivery: { ...INITIAL_STATE.eatsDelivery, ...(stored.eatsDelivery ?? {}) },
    marketplaceCategories: Array.isArray(stored.marketplaceCategories) ? stored.marketplaceCategories : INITIAL_STATE.marketplaceCategories,
    marketplaceCategoryCommissions: { ...INITIAL_STATE.marketplaceCategoryCommissions, ...(stored.marketplaceCategoryCommissions ?? {}) },
    serviceCategoryCommissions: {
      ...(stored.serviceCategoryCommissions ?? {}),
      spa: { ...INITIAL_STATE.serviceCategoryCommissions.spa, ...(stored.serviceCategoryCommissions?.spa ?? {}) },
      eats: { ...INITIAL_STATE.serviceCategoryCommissions.eats, ...(stored.serviceCategoryCommissions?.eats ?? {}) },
      mart: { ...INITIAL_STATE.serviceCategoryCommissions.mart, ...(stored.serviceCategoryCommissions?.mart ?? {}) },
      homeservices: { ...INITIAL_STATE.serviceCategoryCommissions.homeservices, ...(stored.serviceCategoryCommissions?.homeservices ?? {}) },
      marketplace: {
        ...INITIAL_STATE.marketplaceCategoryCommissions,
        ...(stored.marketplaceCategoryCommissions ?? {}),
        ...(stored.serviceCategoryCommissions?.marketplace ?? {}),
      },
    },
    marketplaceReturns: (Array.isArray(stored.marketplaceReturns) ? stored.marketplaceReturns : INITIAL_STATE.marketplaceReturns).map((ret) => ({
      ...ret,
      countryCode: ret.countryCode || resolveRecordCountryCode({ contactNumber: ret.courierContact, city: ret.courierName }),
    })),
    homeJobs: (() => {
      const baseJobs = (Array.isArray(stored.homeJobs) ? stored.homeJobs : INITIAL_STATE.homeJobs).map((job) => ({
        ...job,
        countryCode: job.countryCode || 'AE',
      }));
      if ((stored.plasterSeedVersion ?? 0) < 1) {
        const ids = new Set(baseJobs.map((j) => j.id));
        const missing = INITIAL_STATE.homeJobs.filter((j) => !ids.has(j.id));
        if (missing.length > 0) return [...baseJobs, ...missing];
      }
      return baseJobs;
    })(),
    martAreaDeliveryFee: { ...INITIAL_STATE.martAreaDeliveryFee, ...(stored.martAreaDeliveryFee ?? {}) },
    martAreaDeliveryFeesByCountry: {
      AE: {
        ...COUNTRY_DEFAULT_MART_AREAS.AE,
        ...(stored.martAreaDeliveryFee ?? {}),
        ...(stored.martAreaDeliveryFeesByCountry?.AE ?? {}),
      },
      PK: {
        ...COUNTRY_DEFAULT_MART_AREAS.PK,
        ...(stored.martAreaDeliveryFeesByCountry?.PK ?? {}),
      },
      IN: {
        ...COUNTRY_DEFAULT_MART_AREAS.IN,
        ...(stored.martAreaDeliveryFeesByCountry?.IN ?? {}),
      },
      SA: {
        ...COUNTRY_DEFAULT_MART_AREAS.SA,
        ...(stored.martAreaDeliveryFeesByCountry?.SA ?? {}),
      },
      ...(stored.martAreaDeliveryFeesByCountry ?? {}),
    },
    regionalSeedsVersion: 1,
    transactions: (Array.isArray(stored.transactions) ? stored.transactions : INITIAL_STATE.transactions).map((tx) => ({
      ...tx,
      countryCode: tx.countryCode || 'AE',
    })),
    gateways: { ...INITIAL_STATE.gateways, ...(stored.gateways ?? {}) },
    coupons: (Array.isArray(stored.coupons) ? stored.coupons : INITIAL_STATE.coupons).map((cp) => ({
      ...cp,
      countryCode: cp.countryCode || resolveRecordCountryCode({ city: (cp.cities || []).join(' ') }),
    })),
    referAndEarn: {
      ...INITIAL_STATE.referAndEarn,
      ...(stored.referAndEarn ?? {}),
      customerReferralAmount:
        stored.referAndEarn?.customerReferralAmount ??
        stored.referAndEarn?.referrerBonus ??
        INITIAL_STATE.referAndEarn.customerReferralAmount,
      partnerReferralAmount:
        stored.referAndEarn?.partnerReferralAmount ??
        INITIAL_STATE.referAndEarn.partnerReferralAmount,
    },
    notifications: (Array.isArray(stored.notifications) ? stored.notifications : INITIAL_STATE.notifications).map((n) => ({
      ...n,
      countryCode: n.countryCode || resolveRecordCountryCode({ city: n.targetValue }),
    })),
    tickets: (Array.isArray(stored.tickets) ? stored.tickets : INITIAL_STATE.tickets).map((t) => ({
      ...t,
      countryCode: t.countryCode || 'AE',
    })),
    reviews: (() => {
      const baseReviews = (Array.isArray(stored.reviews) ? stored.reviews : INITIAL_STATE.reviews).map((r) => ({
        ...r,
        countryCode: r.countryCode || 'AE',
      }));
      if ((stored.reviewsSeedVersion ?? 0) < 1) {
        const existingIds = new Set(baseReviews.map((r) => r.id));
        return [
          ...baseReviews,
          ...INITIAL_STATE.reviews.filter((r) => !existingIds.has(r.id)),
        ];
      }
      return baseReviews;
    })(),
    reviewsSeedVersion: 1,
    areas: (() => {
      const baseAreas = Array.isArray(stored.areas) ? stored.areas : INITIAL_STATE.areas;
      if ((stored.regionalSeedsVersion ?? 0) < 1) {
        const ids = new Set(baseAreas.map((a) => a.id));
        return [
          ...baseAreas.map((a) => ({ ...a, countryCode: a.countryCode || resolveRecordCountryCode(a) })),
          ...INITIAL_REGIONAL_AREAS.filter((a) => !ids.has(a.id)),
        ];
      }
      return baseAreas.map((a) => ({ ...a, countryCode: a.countryCode || resolveRecordCountryCode(a) }));
    })(),
    creditUdharLedger: (Array.isArray(stored.creditUdharLedger)
      ? stored.creditUdharLedger
      : INITIAL_STATE.creditUdharLedger
    ).map((entry) => {
      const cat = resolveUdharCategory(entry);
      return {
        ...entry,
        serviceId: entry.serviceId || cat.id,
        serviceLabel: entry.serviceLabel || cat.label,
        reminder5DaysSent: Boolean(entry.reminder5DaysSent),
        overdue1MonthSent: Boolean(entry.overdue1MonthSent),
      };
    }),
    udharReminderSettings: {
      ...INITIAL_STATE.udharReminderSettings,
      ...(stored.udharReminderSettings ?? {}),
    },
    udharReminderHistory: Array.isArray(stored.udharReminderHistory)
      ? stored.udharReminderHistory
      : INITIAL_STATE.udharReminderHistory,
    settings: {
      ...INITIAL_STATE.settings,
      ...(stored.settings ?? {}),
      companyWhatsApp:
        (stored.settings?.companyWhatsApp || INITIAL_STATE.settings.companyWhatsApp || '+971 50 123 4567').trim(),
      autoVerifyDocuments: Boolean(
        stored.settings?.autoVerifyDocuments ?? INITIAL_STATE.settings.autoVerifyDocuments
      ),
      autoApproveDocs6Hours:
        typeof stored.settings?.autoApproveDocs6Hours === 'boolean'
          ? stored.settings.autoApproveDocs6Hours
          : INITIAL_STATE.settings.autoApproveDocs6Hours ?? true,
      autoApproveHours:
        typeof stored.settings?.autoApproveHours === 'number' && stored.settings.autoApproveHours > 0
          ? stored.settings.autoApproveHours
          : INITIAL_STATE.settings.autoApproveHours ?? 6,
      defaultCurrency: matchedMasterCountry?.currency
        ? matchedMasterCountry.currency.toUpperCase()
        : (stored.settings?.defaultCurrency || INITIAL_STATE.settings.defaultCurrency),
    },
    providers: (() => {
      let base: AdminProviderRecord[] = normalizedProviders.map((p) => ({
        ...p,
        countryCode: p.countryCode || resolveRecordCountryCode(p),
      }));
      if ((stored.regionalSeedsVersion ?? 0) < 1) {
        const ids = new Set(base.map((p) => p.id));
        base = [
          ...base,
          ...INITIAL_REGIONAL_PROVIDERS.filter((p) => !ids.has(p.id)),
        ];
      }
      if ((stored.reviewsSeedVersion ?? 0) < 1 || (stored.plasterSeedVersion ?? 0) < 1) {
        const ids = new Set(base.map((p) => p.id));
        const multiCatSeedProviders = INITIAL_STATE.providers.filter((p) => !ids.has(p.id));
        if (multiCatSeedProviders.length > 0) {
          base = [...base, ...multiCatSeedProviders];
        }
      }
      return base;
    })(),
    plasterSeedVersion: 1,
  };
  cachedNormalizedPanel = {
    panelRaw,
    overridesRaw,
    state: normalizedState,
  };
  return normalizedState;
}

export function updateSuperAdminState(
  updater: (prev: SuperAdminPanelState) => SuperAdminPanelState
): SuperAdminPanelState {
  const prev = getSuperAdminState();
  const next = updater(prev);
  inMemoryPanelState = next;
  const overridesJson = JSON.stringify(next.countryServiceOverrides ?? {});
  const panelJson = JSON.stringify(next);
  let ok = false;
  try {
    window.localStorage.setItem(COUNTRY_SERVICE_OVERRIDES_KEY, overridesJson);
  } catch {
    // ignore overrides write error
  }
  try {
    window.localStorage.setItem(PANEL_STORAGE_KEY, panelJson);
    ok = true;
    cachedNormalizedPanel = {
      panelRaw: panelJson,
      overridesRaw: overridesJson,
      state: next,
    };
  } catch {
    ok = false;
    cachedNormalizedPanel = null;
  }
  lastPanelWriteFailed = !ok;
  const prevProvidersById = new Map(prev.providers.map((p) => [p.id, p]));
  next.providers.forEach((p) => {
    const oldP = prevProvidersById.get(p.id);
    if (
      !oldP ||
      oldP.status !== p.status ||
      oldP.rejectReason !== p.rejectReason ||
      oldP.moreDocsRequestNote !== p.moreDocsRequestNote ||
      oldP.requestedDocs !== p.requestedDocs
    ) {
      updatePartnerAccountApproval(
        p.id,
        p.status,
        p.rejectReason,
        p.moreDocsRequestNote,
        p.requestedDocs
      );
    }
  });
  window.dispatchEvent(new CustomEvent(PANEL_UPDATE_EVENT));
  return next;
}

export function setServiceCountryVisibility(
  serviceId: string,
  countryCode: string,
  visible: boolean
): SuperAdminPanelState {
  const safeCode = resolveAdminCountryKey(countryCode);
  if (safeCode === 'ALL') {
    saveManagedService(serviceId, { enabled: visible });
    return clearServiceCountryOverrides(serviceId);
  }
  return updateSuperAdminState((prev) => ({
    ...prev,
    countryServiceOverrides: {
      ...(prev.countryServiceOverrides ?? {}),
      [safeCode]: {
        ...(prev.countryServiceOverrides?.[safeCode] ?? {}),
        [serviceId]: visible,
      },
    },
  }));
}

export function clearServiceCountryOverrides(serviceId: string): SuperAdminPanelState {
  return updateSuperAdminState((prev) => {
    const nextOverrides: Record<string, Record<string, boolean>> = {};
    Object.entries(prev.countryServiceOverrides || {}).forEach(([cKey, map]) => {
      const rest = { ...map };
      delete rest[serviceId];
      if (Object.keys(rest).length > 0) nextOverrides[cKey] = rest;
    });
    return { ...prev, countryServiceOverrides: nextOverrides };
  });
}

export function setAllServicesVisibilityForScope(
  serviceIds: string[],
  countryCode: string,
  visible: boolean
): SuperAdminPanelState {
  const safeCode = resolveAdminCountryKey(countryCode);
  if (safeCode === 'ALL') {
    saveMultipleManagedServicesEnabled(serviceIds, visible);
    const idSet = new Set(serviceIds);
    return updateSuperAdminState((prev) => {
      const nextOverrides: Record<string, Record<string, boolean>> = {};
      Object.entries(prev.countryServiceOverrides || {}).forEach(([cKey, map]) => {
        const rest: Record<string, boolean> = {};
        Object.entries(map).forEach(([k, v]) => {
          if (!idSet.has(k)) rest[k] = v;
        });
        if (Object.keys(rest).length > 0) nextOverrides[cKey] = rest;
      });
      return { ...prev, countryServiceOverrides: nextOverrides };
    });
  }
  return updateSuperAdminState((prev) => {
    const curMap = { ...(prev.countryServiceOverrides?.[safeCode] ?? {}) };
    serviceIds.forEach((id) => {
      curMap[id] = visible;
    });
    return {
      ...prev,
      countryServiceOverrides: {
        ...(prev.countryServiceOverrides ?? {}),
        [safeCode]: curMap,
      },
    };
  });
}

export function buildProviderRecordFromPartnerAccount(pt: PartnerAccount): AdminProviderRecord {
  const isTaxiPartner = pt.serviceId === 'taxi';
  const svcId: AdminProviderRecord['serviceId'] = isTaxiPartner
    ? 'drive'
    : (pt.serviceId as AdminProviderRecord['serviceId']) || 'eats';
  const rp = pt.registrationProfile;
  const cleanHandle =
    pt.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '') || pt.id;

  const docs: ProviderDocument[] = [
    {
      id: `doc-${pt.id}-id`,
      type: 'ID / CNIC',
      docNumber: rp?.idNumber || pt.vehicleDetails?.idNumber || 'PENDING-ID',
      expiryDate: rp?.idExpiryDate || '2027-06-01',
      status: 'pending',
      frontImageUrl: rp?.idFrontPhoto?.url,
      backImageUrl: rp?.idBackPhoto?.url,
      frontFilePath: rp?.idFrontPhoto?.filePath,
      backFilePath: rp?.idBackPhoto?.filePath,
    },
  ];

  if (rp?.selfiePhoto?.url || rp?.passportPhoto?.url || pt.photoUrl) {
    docs.push({
      id: `doc-${pt.id}-selfie`,
      type: 'Live Selfie Photo',
      docNumber: rp?.nationality ? `Nationality: ${rp.nationality}` : 'Verified Live Selfie',
      expiryDate: rp?.idExpiryDate || '2029-12-31',
      status: 'pending',
      frontImageUrl: rp?.selfiePhoto?.url || rp?.passportPhoto?.url || pt.photoUrl,
      frontFilePath: rp?.selfiePhoto?.filePath || rp?.passportPhoto?.filePath || pt.photoFilePath,
    });
  }

  if (rp?.hasBankAccount === false) {
    docs.push({
      id: `doc-${pt.id}-bank`,
      type: 'Bank Account / IBAN',
      docNumber: 'No Bank Account (Cash Payment)',
      expiryDate: '2030-12-31',
      status: 'approved',
    });
  } else if (rp?.bankDetails?.iban || rp?.bankDetails?.accountNumber || rp?.bankDetails?.accountHolderName) {
    docs.push({
      id: `doc-${pt.id}-bank`,
      type: 'Bank Account / IBAN',
      docNumber: `${rp.bankDetails.accountHolderName || pt.name} · ${rp.bankDetails.iban || rp.bankDetails.accountNumber}`,
      expiryDate: '2030-12-31',
      status: 'pending',
    });
  }

  const commonTradeNum = rp?.tradeLicenseNumber;
  const commonTradeExp = rp?.tradeLicenseExpiryDate;
  const commonTradePhoto = rp?.tradeLicensePhoto;

  if (commonTradePhoto?.url && svcId !== 'spa' && svcId !== 'eats' && svcId !== 'mart' && svcId !== 'marketplace') {
    docs.push({
      id: `doc-${pt.id}-trade-common`,
      type: 'Trade License',
      docNumber: commonTradeNum || `TL-${pt.id.slice(-5).toUpperCase()}`,
      expiryDate: commonTradeExp || '2028-12-31',
      status: 'pending',
      frontImageUrl: commonTradePhoto.url,
      frontFilePath: commonTradePhoto.filePath,
    });
  }

  if (svcId === 'spa' && rp?.spaDetails) {
    docs.push({
      id: `doc-${pt.id}-trade`,
      type: 'Spa / Salon Trade License',
      docNumber: rp.spaDetails.tradeLicenseNumber || commonTradeNum || 'TL-SPA',
      expiryDate: rp.spaDetails.tradeLicenseExpiryDate || commonTradeExp || '2028-12-31',
      status: 'pending',
      frontImageUrl: rp.spaDetails.tradeLicensePhoto?.url || commonTradePhoto?.url,
      frontFilePath: rp.spaDetails.tradeLicensePhoto?.filePath || commonTradePhoto?.filePath,
    });
    const spaIn = rp.spaDetails.insidePhotos?.filter((x) => x.url) || rp.spaDetails.photos.filter((x) => x.url);
    const spaOut = rp.spaDetails.outsidePhotos?.filter((x) => x.url) || [];
    if (spaIn.length > 0) {
      docs.push({
        id: `doc-${pt.id}-spa-inside-1`,
        type: 'Spa Inside Photos (1 & 2)',
        docNumber: `${spaIn.length} Inside Photos`,
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: spaIn[0]?.url,
        backImageUrl: spaIn[1]?.url,
        frontFilePath: spaIn[0]?.filePath,
        backFilePath: spaIn[1]?.filePath,
      });
    }
    if (spaIn.length > 2) {
      docs.push({
        id: `doc-${pt.id}-spa-inside-2`,
        type: 'Spa Inside Photos (3 & 4)',
        docNumber: `${spaIn.length} Inside Photos`,
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: spaIn[2]?.url,
        backImageUrl: spaIn[3]?.url,
        frontFilePath: spaIn[2]?.filePath,
        backFilePath: spaIn[3]?.filePath,
      });
    }
    if (spaOut.length > 0) {
      docs.push({
        id: `doc-${pt.id}-spa-outside`,
        type: 'Spa Outside Photos (1 & 2)',
        docNumber: `${spaOut.length} Outside Photos`,
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: spaOut[0]?.url,
        backImageUrl: spaOut[1]?.url,
        frontFilePath: spaOut[0]?.filePath,
        backFilePath: spaOut[1]?.filePath,
      });
    }
  } else if (svcId === 'homeservices' && rp?.homeServiceDetails) {
    if (rp.homeServiceDetails.personalPhoto?.url) {
      docs.push({
        id: `doc-${pt.id}-hs-selfie`,
        type: 'Technician Selfie',
        docNumber: rp.homeServiceDetails.skills.join(', ') || 'Home Service',
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: rp.homeServiceDetails.personalPhoto.url,
        frontFilePath: rp.homeServiceDetails.personalPhoto.filePath,
      });
    }
    if (rp.homeServiceDetails.toolsPhoto?.url) {
      docs.push({
        id: `doc-${pt.id}-tools`,
        type: 'Tools Photo',
        docNumber: 'Technician Tools Kit',
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: rp.homeServiceDetails.toolsPhoto.url,
        frontFilePath: rp.homeServiceDetails.toolsPhoto.filePath,
      });
    }
    if (rp.homeServiceDetails.workPhotos.length > 0) {
      docs.push({
        id: `doc-${pt.id}-work`,
        type: 'Work Photos',
        docNumber: `${rp.homeServiceDetails.workPhotos.length} Previous Work Photos`,
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: rp.homeServiceDetails.workPhotos[0].url,
        frontFilePath: rp.homeServiceDetails.workPhotos.map((x) => x.filePath).join(', '),
      });
    }
  } else if (svcId === 'eats' && rp?.eatsDetails) {
    docs.push({
      id: `doc-${pt.id}-trade`,
      type: 'Shop License',
      docNumber: rp.eatsDetails.tradeLicenseNumber || commonTradeNum || 'TL-EATS',
      expiryDate: rp.eatsDetails.tradeLicenseExpiryDate || commonTradeExp || '2028-12-31',
      status: 'pending',
      frontImageUrl: rp.eatsDetails.tradeLicensePhoto?.url || commonTradePhoto?.url,
      frontFilePath: rp.eatsDetails.tradeLicensePhoto?.filePath || commonTradePhoto?.filePath,
    });
    const eatsOut = rp.eatsDetails.shopOutsidePhotos?.filter((x) => x.url) || [];
    const eatsIn = rp.eatsDetails.shopInsidePhotos?.filter((x) => x.url) || [];
    if (eatsOut.length > 0 || rp.eatsDetails.frontPhoto?.url) {
      docs.push({
        id: `doc-${pt.id}-eats-outside`,
        type: 'Shop Outside Photos (1 & 2)',
        docNumber: `${rp.eatsDetails.restaurantName} Outside`,
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: eatsOut[0]?.url || rp.eatsDetails.frontPhoto?.url,
        backImageUrl: eatsOut[1]?.url,
        frontFilePath: eatsOut[0]?.filePath || rp.eatsDetails.frontPhoto?.filePath,
        backFilePath: eatsOut[1]?.filePath,
      });
    }
    if (eatsIn.length > 0 || rp.eatsDetails.kitchenPhoto?.url) {
      docs.push({
        id: `doc-${pt.id}-eats-inside`,
        type: 'Shop Inside Photos (1 & 2)',
        docNumber: `${rp.eatsDetails.restaurantName} Inside`,
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: eatsIn[0]?.url || rp.eatsDetails.kitchenPhoto?.url,
        backImageUrl: eatsIn[1]?.url,
        frontFilePath: eatsIn[0]?.filePath || rp.eatsDetails.kitchenPhoto?.filePath,
        backFilePath: eatsIn[1]?.filePath,
      });
    }
    if (rp.eatsDetails.foodLicensePhoto?.url || rp.eatsDetails.foodSafetyOtherReason) {
      docs.push({
        id: `doc-${pt.id}-food`,
        type: 'Food Safety Certificate',
        docNumber: rp.eatsDetails.foodLicensePhoto?.url
          ? `FOOD-${rp.eatsDetails.tradeLicenseNumber || commonTradeNum || 'EATS'}`
          : `Other: ${rp.eatsDetails.foodSafetyOtherReason || 'Optional'}`,
        expiryDate: rp.eatsDetails.tradeLicenseExpiryDate || commonTradeExp || '2028-12-31',
        status: 'pending',
        frontImageUrl: rp.eatsDetails.foodLicensePhoto?.url,
        frontFilePath: rp.eatsDetails.foodLicensePhoto?.filePath,
      });
    }
  } else if (svcId === 'mart' && rp?.martDetails) {
    docs.push({
      id: `doc-${pt.id}-trade`,
      type: 'Trade / Shop License',
      docNumber: rp.martDetails.tradeLicenseNumber || commonTradeNum || 'TL-MART',
      expiryDate: rp.martDetails.tradeLicenseExpiryDate || commonTradeExp || '2028-12-31',
      status: 'pending',
      frontImageUrl: rp.martDetails.tradeLicensePhoto?.url || commonTradePhoto?.url,
      frontFilePath: rp.martDetails.tradeLicensePhoto?.filePath || commonTradePhoto?.filePath,
    });
    if (rp.martDetails.storeFrontPhoto?.url || rp.martDetails.storeInsidePhoto?.url) {
      docs.push({
        id: `doc-${pt.id}-mart-photos`,
        type: 'Shop Outside & Inside Photos',
        docNumber: `${rp.martDetails.storeName} Outside + Inside`,
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: rp.martDetails.storeFrontPhoto?.url || rp.martDetails.photos[0]?.url,
        backImageUrl: rp.martDetails.storeInsidePhoto?.url || rp.martDetails.photos[1]?.url,
        frontFilePath: rp.martDetails.storeFrontPhoto?.filePath,
        backFilePath: rp.martDetails.storeInsidePhoto?.filePath,
      });
    }
  } else if (isTaxiPartner && rp?.taxiDetails) {
    docs.push({
      id: `doc-${pt.id}-dl`,
      type: 'Driving License',
      docNumber: rp.taxiDetails.drivingLicenseNumber || 'DL-TAXI',
      expiryDate: rp.taxiDetails.drivingLicenseExpiryDate || '2028-12-31',
      status: 'pending',
      frontImageUrl: rp.taxiDetails.drivingLicenseFrontPhoto.url,
      backImageUrl: rp.taxiDetails.drivingLicenseBackPhoto.url,
      frontFilePath: rp.taxiDetails.drivingLicenseFrontPhoto.filePath,
      backFilePath: rp.taxiDetails.drivingLicenseBackPhoto.filePath,
    });
    if (rp.taxiDetails.mulkiyaFrontPhoto?.url) {
      docs.push({
        id: `doc-${pt.id}-mulkiya`,
        type: 'Vehicle Registration (Mulkiya)',
        docNumber: rp.taxiDetails.plateNumber,
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: rp.taxiDetails.mulkiyaFrontPhoto.url,
        backImageUrl: rp.taxiDetails.mulkiyaBackPhoto?.url,
        frontFilePath: rp.taxiDetails.mulkiyaFrontPhoto.filePath,
        backFilePath: rp.taxiDetails.mulkiyaBackPhoto?.filePath,
      });
    }
    docs.push({
      id: `doc-${pt.id}-car`,
      type: 'Vehicle Photos (Front & Back)',
      docNumber: `${rp.taxiDetails.carCompany || ''} ${rp.taxiDetails.carModel} (${rp.taxiDetails.plateNumber})`.trim(),
      expiryDate: '2028-12-31',
      status: 'pending',
      frontImageUrl: rp.taxiDetails.vehiclePhotos.front.url,
      backImageUrl: rp.taxiDetails.vehiclePhotos.back.url,
      frontFilePath: rp.taxiDetails.vehiclePhotos.front.filePath,
      backFilePath: rp.taxiDetails.vehiclePhotos.back.filePath,
    });
    if (rp.taxiDetails.vehiclePhotos.inside?.url) {
      docs.push({
        id: `doc-${pt.id}-car-inside`,
        type: 'Vehicle Inside Photo',
        docNumber: rp.taxiDetails.plateNumber,
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: rp.taxiDetails.vehiclePhotos.inside.url,
        frontFilePath: rp.taxiDetails.vehiclePhotos.inside.filePath,
      });
    }
  } else if (svcId === 'drive' && rp?.driveDetails) {
    docs.push({
      id: `doc-${pt.id}-dl`,
      type: 'Driving License',
      docNumber: rp.driveDetails.drivingLicenseNumber || 'DL-DRIVE',
      expiryDate: rp.driveDetails.drivingLicenseExpiryDate,
      status: 'pending',
      frontImageUrl: rp.driveDetails.drivingLicenseFrontPhoto.url,
      backImageUrl: rp.driveDetails.drivingLicenseBackPhoto.url,
      frontFilePath: rp.driveDetails.drivingLicenseFrontPhoto.filePath,
      backFilePath: rp.driveDetails.drivingLicenseBackPhoto.filePath,
    });
    docs.push({
      id: `doc-${pt.id}-mulkiya`,
      type: 'Vehicle Registration (Mulkiya)',
      docNumber: rp.driveDetails.plateNumber || rp.driveDetails.vehicleType,
      expiryDate: '2027-12-31',
      status: 'pending',
      frontImageUrl: rp.driveDetails.mulkiyaFrontPhoto.url,
      backImageUrl: rp.driveDetails.mulkiyaBackPhoto.url,
      frontFilePath: rp.driveDetails.mulkiyaFrontPhoto.filePath,
      backFilePath: rp.driveDetails.mulkiyaBackPhoto.filePath,
    });
    docs.push({
      id: `doc-${pt.id}-car`,
      type: 'Vehicle Photos (Front & Back)',
      docNumber: `${rp.driveDetails.vehicleType} (${rp.driveDetails.plateNumber || 'Selected Vehicle'})`.trim(),
      expiryDate: '2027-12-31',
      status: 'pending',
      frontImageUrl: rp.driveDetails.vehiclePhotos.front.url,
      backImageUrl: rp.driveDetails.vehiclePhotos.back.url,
      frontFilePath: rp.driveDetails.vehiclePhotos.front.filePath,
      backFilePath: rp.driveDetails.vehiclePhotos.back.filePath,
    });
    if (rp.driveDetails.vehiclePhotos.inside?.url) {
      docs.push({
        id: `doc-${pt.id}-car-inside`,
        type: 'Vehicle Inside Photo',
        docNumber: rp.driveDetails.vehicleType,
        expiryDate: '2027-12-31',
        status: 'pending',
        frontImageUrl: rp.driveDetails.vehiclePhotos.inside.url,
        frontFilePath: rp.driveDetails.vehiclePhotos.inside.filePath,
      });
    }
  } else if (svcId === 'marketplace' && rp?.marketplaceDetails) {
    if (rp.marketplaceDetails.tradeLicensePhoto?.url || commonTradePhoto?.url) {
      docs.push({
        id: `doc-${pt.id}-trade`,
        type: 'Trade License',
        docNumber:
          rp.marketplaceDetails.tradeLicenseNumber ||
          commonTradeNum ||
          `MKT-TL-${pt.id.slice(-5).toUpperCase()}`,
        expiryDate:
          rp.marketplaceDetails.tradeLicenseExpiryDate || commonTradeExp || '2028-12-31',
        status: 'pending',
        frontImageUrl: rp.marketplaceDetails.tradeLicensePhoto?.url || commonTradePhoto?.url,
        frontFilePath:
          rp.marketplaceDetails.tradeLicensePhoto?.filePath || commonTradePhoto?.filePath,
      });
    }
    if (rp.marketplaceDetails.photos.length > 0) {
      docs.push({
        id: `doc-${pt.id}-shop`,
        type: 'Business Photos',
        docNumber: `${rp.marketplaceDetails.photos.length} Shop / Warehouse Photos`,
        expiryDate: '2028-12-31',
        status: 'pending',
        frontImageUrl: rp.marketplaceDetails.photos[0].url,
        frontFilePath: rp.marketplaceDetails.photos.map((x) => x.filePath).join(', '),
      });
    }
  } else {
    docs.push({
      id: `doc-${pt.id}-trade`,
      type: 'Trade License',
      docNumber: commonTradeNum || `DED-${svcId.toUpperCase()}-${pt.id.slice(-5).toUpperCase()}`,
      expiryDate: commonTradeExp || '2027-09-15',
      status: 'pending',
      frontImageUrl: commonTradePhoto?.url,
    });
  }

  return {
    id: pt.id,
    idAccountNumber:
      pt.idAccountNumber ||
      buildPartnerIdAccountNumber({
        partnerId: pt.id,
        idNumber: rp?.idNumber || pt.vehicleDetails?.idNumber,
        serviceId: pt.serviceId || svcId,
        countryCode: pt.countryCode,
      }),
    serviceId: svcId,
    originalServiceId: pt.serviceId,
    roleLabel:
      svcId === 'delivery'
        ? 'Delivery Boy'
        : svcId === 'spa'
          ? 'Salon Owner'
          : svcId === 'drive'
            ? isTaxiPartner
              ? 'Taxi Captain'
              : 'Driver'
            : svcId === 'eats'
              ? 'Restaurant Owner'
              : svcId === 'marketplace'
                ? 'Seller'
                : svcId === 'homeservices'
                  ? 'Technician'
                  : 'Store Owner',
    name: pt.name,
    email: rp?.email || pt.email || `${cleanHandle}@smartchoice.ae`,
    contactNumber: pt.mobile,
    photoUrl: pt.photoUrl || (svcId === 'delivery' ? '/assets/services/svc_eats.jpg' : `/assets/services/svc_${svcId}.jpg`),
    photoFilePath: pt.photoFilePath || pt.photoUrl || (svcId === 'delivery' ? '/assets/services/svc_eats.jpg' : `/assets/services/svc_${svcId}.jpg`),
    city: rp?.city || pt.countryCode,
    area: rp?.area || 'Main City Zone',
    countryCode: resolveRecordCountryCode({
      countryCode: pt.countryCode || rp?.countryCode,
      city: rp?.city,
      area: rp?.area,
      contactNumber: pt.mobile,
    }),
    lat: rp?.mapPin?.lat ?? 25.204,
    lng: rp?.mapPin?.lng ?? 55.27,
    status: pt.approvalStatus ?? 'pending',
    rejectReason: pt.rejectReason,
    moreDocsRequestNote: pt.moreDocsRequestNote,
    requestedDocs: pt.requestedDocs,
    rating: 5.0,
    totalJobs: 0,
    totalEarning: 0,
    pendingPayout: 0,
    payoutHeld: false,
    cancelRatePct: 0,
    online:
      typeof (pt as { isOnline?: boolean }).isOnline === 'boolean'
        ? Boolean((pt as { isOnline?: boolean }).isOnline)
        : pt.approvalStatus === 'approved',
    skill: rp?.homeServiceDetails?.skills?.join(', '),
    vehicleModel:
      rp?.deliveryDetails?.vehicleType || rp?.taxiDetails?.carModel || rp?.driveDetails?.carModel || pt.vehicleDetails?.vehicleType,
    vehicleColor: rp?.taxiDetails?.carColor || rp?.driveDetails?.carColor,
    plateNumber:
      rp?.deliveryDetails?.plateNumber ||
      rp?.taxiDetails?.plateNumber ||
      rp?.driveDetails?.plateNumber ||
      pt.vehicleDetails?.vehicleNumberPlate,
    carPhotoUrl:
      rp?.deliveryDetails?.bikePapersPhoto?.url ||
      rp?.taxiDetails?.vehiclePhotos?.front?.url ||
      rp?.driveDetails?.vehiclePhotos?.front?.url ||
      pt.vehicleDetails?.vehiclePhotoUrl,
    licenseNumber:
      rp?.deliveryDetails?.drivingLicenseNumber ||
      rp?.taxiDetails?.drivingLicenseNumber ||
      rp?.driveDetails?.drivingLicenseNumber ||
      pt.vehicleDetails?.idNumber,
    timing: rp?.workingHours
      ? `${rp.workingHours.openTime} - ${rp.workingHours.closeTime}`
      : rp?.spaDetails
        ? `${rp.spaDetails.openTime} - ${rp.spaDetails.closeTime}`
        : rp?.eatsDetails
          ? `${rp.eatsDetails.openTime} - ${rp.eatsDetails.closeTime}`
          : rp?.martDetails
            ? `${rp.martDetails.openTime} - ${rp.martDetails.closeTime}`
            : undefined,
    deliveryRadiusKm: rp?.eatsDetails?.deliveryRadiusKm,
    documents: docs,
    registrationProfile: rp,
    createdAt: pt.createdAt,
    approvedAt: pt.approvedAt,
    featuredUntil: pt.featuredUntil,
  };
}

export function syncRegisteredPartnerToAdminPanel(account: PartnerAccount): void {
  const providerRecord = buildProviderRecordFromPartnerAccount(account);
  updateSuperAdminState((prev) => {
    const existing = prev.providers.find((p) => p.id === providerRecord.id);
    const nextProviders = existing
      ? prev.providers.map((p) =>
          p.id === providerRecord.id
            ? {
                ...providerRecord,
                createdAt: providerRecord.createdAt || p.createdAt,
                approvedAt: providerRecord.approvedAt || p.approvedAt,
                featuredUntil: providerRecord.featuredUntil || p.featuredUntil,
              }
            : p
        )
      : [providerRecord, ...prev.providers];
    return {
      ...prev,
      providers: nextProviders,
    };
  });
}

let adminPortalBearerTokenMemory = '';

export function setAdminPortalBearerToken(token: string): void {
  adminPortalBearerTokenMemory = token || '';
}

export function getAdminPortalBearerToken(): string {
  return adminPortalBearerTokenMemory;
}

export function getAdminPortalHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'SmartChoiceAdmin',
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (adminPortalBearerTokenMemory) {
    headers.Authorization = `Bearer ${adminPortalBearerTokenMemory}`;
  }
  return headers;
}

let activeStaffSessionMemory: AdminStaffAccount | null = null;

if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem(ACTIVE_STAFF_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export function upsertAdminStaffInStore(staff: AdminStaffAccount): void {
  const normalized: AdminStaffAccount = {
    ...staff,
    password: '',
    designation: staff.designation || '',
    allowedSections: Array.isArray(staff.allowedSections)
      ? staff.allowedSections
      : getDefaultAllowedSectionsForRole(staff.role),
    photoUrl: staff.photoUrl || '',
    faceIdEnabled: false,
    active: staff.status ? staff.status === 'ACTIVE' : Boolean(staff.active),
    status: (staff.status ? staff.status === 'ACTIVE' : Boolean(staff.active)) ? 'ACTIVE' : 'INACTIVE',
  };
  updateSuperAdminState((prev) => {
    const exists = prev.staff.some(
      (s) =>
        s.id === normalized.id ||
        s.email.trim().toLowerCase() === normalized.email.trim().toLowerCase()
    );
    const nextStaff = exists
      ? prev.staff.map((s) =>
          s.id === normalized.id || s.email.trim().toLowerCase() === normalized.email.trim().toLowerCase()
            ? { ...s, ...normalized }
            : s
        )
      : [normalized, ...prev.staff];
    return { ...prev, staff: nextStaff };
  });
  const currentActive = getActiveAdminStaffSession();
  if (currentActive && currentActive.id === normalized.id) {
    saveActiveAdminStaffSession(normalized);
  }
}

export function syncAdminStaffListToStore(staffList: AdminStaffAccount[]): void {
  if (!Array.isArray(staffList) || staffList.length === 0) return;
  const normalized = staffList.map((s) => ({
    ...s,
    password: '',
    designation: s.designation || '',
    allowedSections: Array.isArray(s.allowedSections)
      ? s.allowedSections
      : getDefaultAllowedSectionsForRole(s.role),
    photoUrl: s.photoUrl || '',
    faceIdEnabled: false,
    active: s.status ? s.status === 'ACTIVE' : Boolean(s.active),
    status: (s.status ? s.status === 'ACTIVE' : Boolean(s.active)) ? ('ACTIVE' as const) : ('INACTIVE' as const),
  }));
  updateSuperAdminState((prev) => ({
    ...prev,
    staff: normalized,
  }));
  const currentActive = getActiveAdminStaffSession();
  if (currentActive) {
    const freshActive = normalized.find((s) => s.id === currentActive.id);
    if (freshActive) {
      saveActiveAdminStaffSession(freshActive);
    }
  }
}

export function getActiveAdminStaffSession(): AdminStaffAccount | null {
  return activeStaffSessionMemory;
}

export function saveActiveAdminStaffSession(staff: AdminStaffAccount | null): void {
  if (!staff) {
    activeStaffSessionMemory = null;
    adminPortalBearerTokenMemory = '';
    try {
      window.localStorage.removeItem(ACTIVE_STAFF_SESSION_KEY);
    } catch {
      // ignore
    }
  } else {
    activeStaffSessionMemory = { ...staff, password: '' };
  }
  window.dispatchEvent(new CustomEvent(PANEL_UPDATE_EVENT));
}

function normalizeDigitsOnly(val?: string): string {
  return (val ?? '').replace(/\D/g, '');
}

export function formatAdminPhoneToE164(raw: string): string {
  const trimmed = (raw || '').trim();
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  if (trimmed.startsWith('+')) return `+${digits}`;
  if (digits.startsWith('00')) return `+${digits.slice(2)}`;
  if (digits.startsWith('923') && digits.length === 12) return `+${digits}`;
  if (digits.startsWith('03') && digits.length === 11) return `+92${digits.slice(1)}`;
  if (digits.startsWith('3') && digits.length === 10) return `+92${digits}`;
  if (digits.startsWith('971') && digits.length >= 11) return `+${digits}`;
  if (digits.startsWith('05') && digits.length === 10) return `+971${digits.slice(1)}`;
  if (digits.startsWith('5') && digits.length === 9) return `+971${digits}`;
  digits = digits.replace(/^0+/, '');
  return `+${digits}`;
}

export function isFaceDescriptorMatch(saved: number[] | undefined, incoming: number[]): boolean {
  if (!saved || saved.length === 0 || incoming.length === 0 || saved.length !== incoming.length) {
    return false;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  let sqDiff = 0;
  for (let i = 0; i < saved.length; i++) {
    const a = saved[i];
    const b = incoming[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
    sqDiff += (a - b) * (a - b);
  }
  const cos = dot / ((Math.sqrt(normA) || 1) * (Math.sqrt(normB) || 1));
  const rms = Math.sqrt(sqDiff / saved.length);
  return cos >= 0.72 || rms <= 0.75;
}

export function verifyOrEnrollAdminFace(
  staffId: string,
  incomingDescriptor: number[]
): { ok: boolean; enrolledNow?: boolean; error?: string } {
  const state = getSuperAdminState();
  const target = state.staff.find((s) => s.id === staffId);
  if (!target) {
    return { ok: false, error: 'Admin account not found.' };
  }
  if (!target.faceDescriptor || target.faceDescriptor.length === 0) {
    updateSuperAdminState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === staffId ? { ...s, faceDescriptor: incomingDescriptor, faceIdEnabled: true } : s
      ),
    }));
    return { ok: true, enrolledNow: true };
  }
  if (!isFaceDescriptorMatch(target.faceDescriptor, incomingDescriptor)) {
    return { ok: false, error: 'Face ID did not match this Admin account.' };
  }
  return { ok: true };
}

export function findAdminStaffByIdentity(params: {
  email?: string;
  mobileNumber?: string;
}): AdminStaffAccount | null {
  const cleanEmail = (params.email || '').trim().toLowerCase();
  const cleanMobDigits = normalizeDigitsOnly(params.mobileNumber);
  const state = getSuperAdminState();
  return (
    state.staff.find((s) => {
      if (cleanEmail && s.email.trim().toLowerCase() === cleanEmail) return true;
      if (cleanMobDigits.length >= 7) {
        const staffMobDigits = normalizeDigitsOnly(s.mobileNumber);
        return (
          staffMobDigits.endsWith(cleanMobDigits.slice(-9)) ||
          cleanMobDigits.endsWith(staffMobDigits.slice(-9))
        );
      }
      return false;
    }) ?? null
  );
}

export function authenticateAdminAccountFull(params: {
  email: string;
  password: string;
}): { ok: true; staff: AdminStaffAccount } | { ok: false; error: string } {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanPass = params.password.trim();

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid Email address.' };
  }
  if (!cleanPass) return { ok: false, error: 'Please enter Password.' };

  const state = getSuperAdminState();
  const matched = state.staff.find((s) => s.email.trim().toLowerCase() === cleanEmail);
  if (!matched) {
    return {
      ok: false,
      error: 'No Admin account found with this Email. Please click Create Admin Account / Register Admin first.',
    };
  }
  if (!matched.active || matched.status === 'INACTIVE') {
    return {
      ok: false,
      error: 'Your account is Inactive, Contact Super Admin',
    };
  }
  if (matched.password && matched.password !== cleanPass) {
    return { ok: false, error: 'Password is incorrect.' };
  }

  const loginTimestamp = new Date().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const updatedStaff: AdminStaffAccount = {
    ...matched,
    lastLoginAt: loginTimestamp,
    faceIdEnabled: false,
  };

  updateSuperAdminState((prev) => ({
    ...prev,
    staff: prev.staff.map((s) => (s.id === matched.id ? updatedStaff : s)),
  }));

  return { ok: true, staff: updatedStaff };
}

export function registerAdminAccountFull(params: {
  name: string;
  email: string;
  idNumber: string;
  mobileNumber: string;
  password: string;
  pinCode?: string;
  role: AdminRole;
}): { ok: true; staff: AdminStaffAccount } | { ok: false; error: string } {
  const cleanName = params.name.trim();
  const cleanIdNum = params.idNumber.trim();
  const cleanMob = params.mobileNumber.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanPass = params.password.trim();
  const cleanPin = (params.pinCode || '12345678').replace(/\D/g, '') || '12345678';

  if (!cleanName) return { ok: false, error: 'Admin Name is required.' };
  if (!cleanIdNum) return { ok: false, error: 'ID Number is required.' };
  if (normalizeDigitsOnly(cleanMob).length < 7) {
    return { ok: false, error: 'Valid Mobile Number is required.' };
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Valid Email address is required.' };
  }
  if (cleanPass.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }

  const state = getSuperAdminState();
  const duplicate = state.staff.some(
    (s) => s.email.trim().toLowerCase() === cleanEmail
  );
  if (duplicate) {
    return { ok: false, error: 'An Admin account with this Email already exists.' };
  }

  const created: AdminStaffAccount = {
    id: `staff-${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    idNumber: cleanIdNum,
    mobileNumber: cleanMob,
    password: '',
    pinCode: cleanPin,
    faceIdEnabled: false,
    role: params.role,
    status: 'ACTIVE',
    active: true,
    permissions:
      params.role === 'super_admin' || params.role === 'sub_admin'
        ? { ...FULL_SUB_ADMIN_PERMISSIONS }
        : {
            canEditSubProfiles: false,
            canManagePhotos: true,
            canEditContacts: false,
            canManageAreaMap: ['bike_admin', 'pickup_admin', 'recovery_admin'].includes(params.role),
            canEditItemCommission: params.role !== 'support_admin',
            canBlockUnblock: false,
            canVerifyDocuments: params.role !== 'support_admin',
            canEditPrices: params.role !== 'support_admin',
            canEditOrderStatus: params.role !== 'account_admin',
          },
    createdAt: new Date().toISOString().slice(0, 10),
  };

  updateSuperAdminState((prev) => ({
    ...prev,
    staff: [...prev.staff, created],
  }));

  return { ok: true, staff: created };
}

export function resetAdminAccountCredentials(params: {
  staffId: string;
  newPassword: string;
  newPinCode?: string;
}): { ok: true; staff: AdminStaffAccount } | { ok: false; error: string } {
  const cleanPass = params.newPassword.trim();
  const cleanPin = params.newPinCode ? params.newPinCode.replace(/\D/g, '') : '';
  if (cleanPass.length < 4) {
    return { ok: false, error: 'New Password must be at least 4 characters.' };
  }

  let updatedStaff: AdminStaffAccount | null = null;
  updateSuperAdminState((prev) => ({
    ...prev,
    staff: prev.staff.map((s) => {
      if (s.id !== params.staffId) return s;
      updatedStaff = {
        ...s,
        password: '',
        pinCode: cleanPin.length === 8 ? cleanPin : s.pinCode,
      };
      return updatedStaff;
    }),
  }));

  if (!updatedStaff) {
    return { ok: false, error: 'Admin account not found.' };
  }
  const active = getActiveAdminStaffSession();
  if (active && active.id === params.staffId) {
    saveActiveAdminStaffSession(updatedStaff);
  }
  return { ok: true, staff: updatedStaff };
}

export function authenticateAdminStaff(identifier: string, password: string): AdminStaffAccount | null {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPass = password.trim();
  const state = getSuperAdminState();
  const matched = state.staff.find(
    (s) =>
      s.active &&
      (s.email.toLowerCase() === cleanId || s.name.toLowerCase() === cleanId) &&
      s.password === cleanPass
  );
  if (matched) return matched;
  return null;
}

export function hasAdminPermission(
  staff: AdminStaffAccount | null,
  perm: keyof SubAdminPermissions
): boolean {
  if (!staff) return false;
  if (staff.role === 'super_admin') return true;
  if (
    staff.role === 'sub_admin' ||
    staff.role === 'spa_admin' ||
    staff.role === 'eats_admin' ||
    staff.role === 'mart_admin' ||
    staff.role === 'bike_admin' ||
    staff.role === 'pickup_admin' ||
    staff.role === 'recovery_admin'
  ) {
    if (perm === 'canEditItemCommission' || perm === 'canEditPrices') {
      return true;
    }
    return staff.permissions?.[perm] ?? true;
  }
  return Boolean(staff.permissions?.[perm]);
}

export function syncCouponToOffers(coupon: CouponRule): void {
  const existing = getManagedOffers();
  const couponCountry =
    coupon.countryCode && coupon.countryCode.toUpperCase() !== 'ALL'
      ? coupon.countryCode.toUpperCase()
      : resolveRecordCountryCode({ city: (coupon.cities || []).join(' ') });
  const currencyCode = getCountryCurrencyCode(couponCountry);
  const nextOffer = {
    id: `offer-${coupon.id}`,
    title: coupon.title,
    category: coupon.services.map((s) => s.toUpperCase()).join(' · ') || 'ALL',
    discount: `${coupon.discountPct}% OFF`,
    code: coupon.code.toUpperCase(),
    description: `Up to ${coupon.maxDiscount} ${currencyCode} off · Min order ${coupon.minOrder} ${currencyCode} (${coupon.cities.join(', ')})`,
    validUntil: `Valid ${coupon.startDate} to ${coupon.endDate}`,
    countryCode: couponCountry,
  };
  const filtered = existing.filter((o) => o.code.toUpperCase() !== coupon.code.toUpperCase());
  saveManagedOffers([nextOffer, ...filtered]);
}

export function downloadCsvReport(filename: string, rows: Array<Record<string, string | number>>): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`)
        .join(',')
    ),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function resolveAdminCountryKey(
  countryCodeOrName?: string | null,
  masterCountries: AdminMasterCountryOption[] = DEFAULT_MASTER_COUNTRIES
): string {
  const raw = (countryCodeOrName || '').trim();
  if (!raw || raw.toUpperCase() === 'ALL') return 'ALL';
  const upper = raw.toUpperCase();
  const direct = masterCountries.find(
    (c) => c.code.toUpperCase() === upper || c.name.trim().toUpperCase() === upper
  );
  if (direct) return direct.code.toUpperCase();
  const matched = findCountryByQuery(raw);
  if (matched) return matched.code.toUpperCase();
  return upper;
}

export interface AdminActiveCurrencyInfo {
  countryCode: string;
  countryName: string;
  countryFlag: string;
  dialCode: string;
  currencyCode: string;
  currencySymbol: string;
  currencyName: string;
  ratePerUsd: number;
  ratePerAed: number;
  isGlobal: boolean;
}

export function getAdminActiveCurrencyInfo(panel: SuperAdminPanelState): AdminActiveCurrencyInfo {
  const key = resolveAdminCountryKey(panel.selectedMasterCountry, panel.masterCountries);
  if (key === 'ALL') {
    const code = (panel.settings?.defaultCurrency || 'AED').trim().toUpperCase() || 'AED';
    const meta = getCurrencyMeta(code);
    return {
      countryCode: 'ALL',
      countryName: 'ALL COUNTRIES (Sab Country)',
      countryFlag: '🌐',
      dialCode: 'Global',
      currencyCode: meta.code,
      currencySymbol: meta.symbol,
      currencyName: meta.name,
      ratePerUsd: meta.ratePerUsd,
      ratePerAed: meta.ratePerAed,
      isGlobal: true,
    };
  }

  const fromPanel = panel.masterCountries.find((c) => c.code.toUpperCase() === key);
  const fromIso = findCountryByCode(key) ?? findCountryByQuery(key);
  const currencyCode = (
    fromPanel?.currency ||
    fromIso?.currency ||
    panel.settings?.defaultCurrency ||
    'USD'
  ).toUpperCase();
  const meta = getCurrencyMeta(currencyCode);

  return {
    countryCode: fromPanel?.code || fromIso?.code || key,
    countryName: fromPanel?.name || fromIso?.name || key,
    countryFlag: fromPanel?.flag || fromIso?.flag || '🏳️',
    dialCode: fromPanel?.dialCode || fromIso?.dialCode || '',
    currencyCode: meta.code,
    currencySymbol: meta.symbol,
    currencyName: meta.name,
    ratePerUsd: meta.ratePerUsd,
    ratePerAed: meta.ratePerAed,
    isGlobal: false,
  };
}

export function setAdminMasterCountryAndCurrency(countryCode: string): SuperAdminPanelState {
  const nextKey = resolveAdminCountryKey(countryCode);
  return updateSuperAdminState((prev) => {
    if (nextKey === 'ALL') {
      return {
        ...prev,
        selectedMasterCountry: 'ALL',
      };
    }
    const fromPanel = prev.masterCountries.find((c) => c.code.toUpperCase() === nextKey);
    const fromIso = findCountryByCode(nextKey) ?? findCountryByQuery(nextKey);
    const nextCurrency = (
      fromPanel?.currency ||
      fromIso?.currency ||
      prev.settings?.defaultCurrency ||
      'USD'
    ).toUpperCase();

    return {
      ...prev,
      selectedMasterCountry: nextKey,
      settings: {
        ...prev.settings,
        defaultCurrency: nextCurrency,
      },
    };
  });
}

export function resolveRecordCountryCode(record: {
  countryCode?: string;
  country?: string;
  city?: string;
  area?: string;
  areaName?: string;
  address?: string;
  contactNumber?: string;
  mobile?: string;
  phone?: string;
}): string {
  const rawCountry = String(record.countryCode || '').trim().toUpperCase();
  const explicit = rawCountry && rawCountry !== 'ALL' ? rawCountry : undefined;
  const resolved = inferCountryIso({
    countryCode: explicit,
    country: record.country,
    phone: record.contactNumber || record.mobile || record.phone,
    city: record.city,
    address: [record.area, record.areaName, record.address].filter(Boolean).join(' '),
    fallback: 'AE',
  });
  return (resolved || 'AE').toUpperCase();
}

export function matchesAdminCountryFilter(
  record: { countryCode?: string; city?: string; area?: string; areaName?: string; contactNumber?: string; mobile?: string },
  selectedMasterCountry?: string
): boolean {
  const key = (selectedMasterCountry || 'ALL').trim().toUpperCase();
  if (!key || key === 'ALL') return true;
  return resolveRecordCountryCode(record) === key;
}

export function getApprovedProvidersForService(
  providers: AdminProviderRecord[],
  serviceId: AdminProviderRecord['serviceId'],
  countryCode?: string
): AdminProviderRecord[] {
  const matched = providers.filter(
    (p) =>
      p.serviceId === serviceId &&
      p.status === 'approved' &&
      (!countryCode || matchesAdminCountryFilter(p, countryCode))
  );
  return sortWithSevenDayTop(matched, (p) => p);
}

export function getCountryCurrencyCode(countryCode?: string | null): string {
  const upper = resolveAdminCountryKey(countryCode);
  if (upper === 'ALL') return 'AED';
  const fromIso = findCountryByCode(upper) ?? findCountryByQuery(upper);
  return (fromIso?.currency || 'USD').toUpperCase();
}

export function setAdminCountryFilterMode(
  mode: 'automatic' | 'manual'
): SuperAdminPanelState {
  return updateSuperAdminState((prev) => ({
    ...prev,
    adminCountryFilterMode: mode,
  }));
}

export function getEffectiveAdminCountryFilter(
  panel: SuperAdminPanelState,
  manualCountry?: string | null
): string {
  if (panel.adminCountryFilterMode === 'manual') {
    return resolveAdminCountryKey(manualCountry || panel.selectedMasterCountry, panel.masterCountries);
  }
  return resolveAdminCountryKey(panel.selectedMasterCountry, panel.masterCountries);
}

export function getMartAreaFeesForCountry(
  panel: SuperAdminPanelState,
  countryCode: string
): Record<string, number> {
  const upper = (countryCode || 'AE').trim().toUpperCase();
  if (upper === 'ALL') {
    return panel.martAreaDeliveryFeesByCountry?.AE ?? panel.martAreaDeliveryFee ?? COUNTRY_DEFAULT_MART_AREAS.AE;
  }
  const existing = panel.martAreaDeliveryFeesByCountry?.[upper];
  if (existing && Object.keys(existing).length > 0) {
    return existing;
  }
  if (COUNTRY_DEFAULT_MART_AREAS[upper]) {
    return COUNTRY_DEFAULT_MART_AREAS[upper];
  }
  // Auto-generate local area list for any other selected country
  const countryInfo = findCountryByCode(upper);
  const cities = getCitiesForCountry(upper, countryInfo?.name);
  const generated: Record<string, number> = {};
  const meta = getCurrencyMeta(countryInfo?.currency || 'USD');
  const baseDefault = meta.code === 'USD' ? 4 : Math.max(5, Math.round(5 * meta.ratePerAed));
  cities.slice(0, 4).forEach((c) => {
    const firstArea = c.areas?.[0]?.name || 'Central';
    generated[`${c.name} - ${firstArea}`] = baseDefault;
  });
  return Object.keys(generated).length > 0 ? generated : { [`${countryInfo?.name || upper} Central`]: baseDefault };
}

export function saveMartAreaFeeForCountry(
  countryCode: string,
  areaName: string,
  fee: number
): void {
  const upper = (countryCode || 'AE').trim().toUpperCase();
  const cleanArea = areaName.trim();
  if (!cleanArea) return;
  const safeFee = Math.max(0, Number(fee) || 0);
  updateSuperAdminState((prev) => {
    const currentCountryMap = {
      ...getMartAreaFeesForCountry(prev, upper),
      [cleanArea]: safeFee,
    };
    return {
      ...prev,
      martAreaDeliveryFee:
        upper === 'AE' ? currentCountryMap : prev.martAreaDeliveryFee,
      martAreaDeliveryFeesByCountry: {
        ...(prev.martAreaDeliveryFeesByCountry ?? {}),
        [upper]: currentCountryMap,
      },
    };
  });
}

export function isServiceEnabledForCountry(
  service: { id: string; enabled: boolean },
  countryCodeOrName?: string | null,
  panelState?: SuperAdminPanelState
): boolean {
  const state = panelState ?? getSuperAdminState();
  const key = resolveAdminCountryKey(countryCodeOrName, state.masterCountries);
  if (key !== 'ALL') {
    const countryMap = state.countryServiceOverrides?.[key];
    if (countryMap && typeof countryMap[service.id] === 'boolean') {
      return countryMap[service.id];
    }
  }
  return Boolean(service.enabled);
}

export const DEFAULT_BANK_YES_NO_BY_SERVICE: Record<string, boolean> = {
  eats: true,
  mart: true,
  spa: true,
  marketplace: true,
  taxi: true,
  delivery: true,
  homeservices: true,
  drive: true,
};

export const BANK_YES_NO_SERVICE_ITEMS: Array<{ id: string; label: string; defaultEnabled: boolean }> = [
  { id: 'eats', label: 'EATS', defaultEnabled: true },
  { id: 'mart', label: 'MART', defaultEnabled: true },
  { id: 'spa', label: 'SPA CENTER', defaultEnabled: true },
  { id: 'marketplace', label: 'MARKETPLACE', defaultEnabled: true },
  { id: 'taxi', label: 'TAXI SERVICE', defaultEnabled: true },
  { id: 'delivery', label: 'DELIVERY BOY', defaultEnabled: true },
  { id: 'homeservices', label: 'HOME SERVICE', defaultEnabled: true },
  { id: 'drive', label: 'SMART DRIVE', defaultEnabled: true },
];

export function isBankYesNoEnabledForService(
  panelState: SuperAdminPanelState | undefined | null,
  serviceId: string
): boolean {
  const cleanId = (serviceId || '').trim().toLowerCase();
  const state = panelState ?? getSuperAdminState();
  const map = state.bankYesNoToggleByService;
  if (map && typeof map[cleanId] === 'boolean') {
    return map[cleanId];
  }
  return Boolean(DEFAULT_BANK_YES_NO_BY_SERVICE[cleanId]);
}

export function setBankYesNoForService(
  serviceId: string,
  enabled: boolean
): SuperAdminPanelState {
  const cleanId = (serviceId || '').trim().toLowerCase();
  return updateSuperAdminState((prev) => ({
    ...prev,
    bankYesNoToggleByService: {
      ...DEFAULT_BANK_YES_NO_BY_SERVICE,
      ...(prev.bankYesNoToggleByService ?? {}),
      [cleanId]: enabled,
    },
  }));
}

export function isPayoutHeldForCountry(
  countryCodeOrName?: string | null,
  panelState?: SuperAdminPanelState
): boolean {
  const state = panelState ?? getSuperAdminState();
  const key = resolveAdminCountryKey(countryCodeOrName, state.masterCountries);
  if (key !== 'ALL' && typeof state.countryPayoutHold?.[key] === 'boolean') {
    return state.countryPayoutHold[key];
  }
  return Boolean(state.globalPayoutHold);
}

export function isGlobalBankFeatureEnabled(panel?: SuperAdminPanelState): boolean {
  const state = panel ?? getSuperAdminState();
  const all = Array.isArray(state.companyBankAccounts) ? state.companyBankAccounts : [];
  return all.some(
    (acc) => acc.status === 'Active' && isGlobalBankAccount(acc) && !isGlobalMobileAccount(acc)
  );
}

export function isGlobalMobileFeatureEnabled(panel?: SuperAdminPanelState): boolean {
  const state = panel ?? getSuperAdminState();
  const all = Array.isArray(state.companyBankAccounts) ? state.companyBankAccounts : [];
  return all.some((acc) => acc.status === 'Active' && isGlobalMobileAccount(acc));
}

export function getActiveCompanyBankAccountsForCountry(
  panel: SuperAdminPanelState,
  countryCode?: string | null
): CompanyBankAccountRecord[] {
  const key = resolveAdminCountryKey(countryCode, panel.masterCountries);
  const all = Array.isArray(panel.companyBankAccounts) ? panel.companyBankAccounts : [];
  const activeGlobal = all.filter((acc) => acc.status === 'Active' && isGlobalBankAccount(acc));
  if (key === 'ALL') {
    const activeCountry = all.filter((acc) => acc.status === 'Active' && !isGlobalBankAccount(acc));
    return [...activeCountry, ...activeGlobal];
  }
  const activeMatchingCountry = all.filter(
    (acc) =>
      acc.status === 'Active' &&
      !isGlobalBankAccount(acc) &&
      acc.countryCode.trim().toUpperCase() === key
  );
  return [...activeMatchingCountry, ...activeGlobal];
}

export function getAllCompanyBankAccountsForAdmin(
  panel: SuperAdminPanelState,
  filterCountryCode?: string | null
): CompanyBankAccountRecord[] {
  const key = resolveAdminCountryKey(filterCountryCode, panel.masterCountries);
  const all = Array.isArray(panel.companyBankAccounts) ? panel.companyBankAccounts : [];
  const globals = all.filter((acc) => isGlobalBankAccount(acc));
  if (key === 'ALL') {
    const countryAccounts = all.filter((acc) => !isGlobalBankAccount(acc));
    return [...globals, ...countryAccounts];
  }
  const matchingCountry = all.filter(
    (acc) => !isGlobalBankAccount(acc) && acc.countryCode.trim().toUpperCase() === key
  );
  return [...globals, ...matchingCountry];
}

export function recordToLegacyCompanyPaymentConfig(
  rec?: CompanyBankAccountRecord | null
): CompanyPaymentAccountConfig {
  if (!rec) {
    return {
      companyName: '',
      bankName: '',
      accountTitle: '',
      accountNumber: '',
      iban: '',
      swiftCode: '',
      mobilePayProvider: '',
      mobilePayNumber: '',
      mobilePayNote: '',
      showBankOnAllServices: false,
      showMobileOnAllServices: false,
    };
  }
  return {
    companyName: rec.companyName,
    bankName: rec.bankName,
    accountTitle: rec.accountTitle,
    accountNumber: rec.accountNumber,
    iban: rec.iban,
    swiftCode: rec.swiftCode || '',
    mobilePayProvider: rec.mobilePayProvider || '',
    mobilePayNumber: rec.mobilePayNumber || '',
    mobilePayNote: rec.mobilePayNote || '',
    showBankOnAllServices: rec.status === 'Active' && rec.showBankOnAllServices !== false,
    showMobileOnAllServices:
      rec.status === 'Active' && Boolean(rec.mobilePayNumber) && rec.showMobileOnAllServices !== false,
  };
}

export function upsertCompanyBankAccount(input: {
  id?: string;
  accountType?: 'COUNTRY' | 'GLOBAL';
  isGlobal?: boolean;
  isGlobalMobile?: boolean;
  accountName?: string;
  acceptedCurrencies?: string[];
  countryCode: string;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  iban?: string;
  branch: string;
  companyName?: string;
  swiftCode?: string;
  mobileName?: string;
  contactNumber?: string;
  paymentNumber?: string;
  mobilePayProvider?: string;
  mobilePayNumber?: string;
  mobilePayNote?: string;
  paymentRuleNote?: string;
  status?: 'Active' | 'Inactive';
  showBankOnAllServices?: boolean;
  showMobileOnAllServices?: boolean;
}): CompanyBankAccountRecord {
  const state = getSuperAdminState();
  const isGlobal =
    Boolean(input.isGlobal) ||
    Boolean(input.isGlobalMobile) ||
    input.accountType === 'GLOBAL' ||
    String(input.countryCode || '').trim().toUpperCase() === 'GLOBAL';
  const isGlobalMobile =
    isGlobal &&
    (Boolean(input.isGlobalMobile) ||
      String(input.accountName || '').trim().toUpperCase().includes('MOBILE'));
  const normalizedCountry = isGlobal
    ? 'GLOBAL'
    : resolveAdminCountryKey(input.countryCode, state.masterCountries);
  const safeCode = isGlobal ? 'GLOBAL' : normalizedCountry === 'ALL' ? 'AE' : normalizedCountry;
  const masterMeta = isGlobal
    ? null
    : state.masterCountries.find((c) => c.code.toUpperCase() === safeCode) ??
      findCountryByCode(safeCode);
  const currencyCode = isGlobal
    ? 'MULTI CURRENCY'
    : (masterMeta?.currency || getCountryCurrencyCode(safeCode)).toUpperCase();
  const countryName = isGlobal ? 'ALL 195 COUNTRIES' : masterMeta?.name || safeCode;
  const countryFlag = isGlobal ? (isGlobalMobile ? '📱' : '🌍') : masterMeta?.flag || '🏳️';
  const nowIso = new Date().toISOString().slice(0, 10);
  const cleanMobileName = (
    input.mobileName ||
    input.mobilePayProvider ||
    (isGlobalMobile ? input.bankName : '') ||
    ''
  ).trim();
  const cleanContactNum = (input.contactNumber || '').trim();
  const cleanPaymentNum = (input.paymentNumber || input.mobilePayNumber || '').trim();
  const cleanAccountNum = (
    isGlobalMobile ? cleanContactNum || cleanPaymentNum || input.accountNumber : input.accountNumber
  ).trim();
  const cleanIban = (
    isGlobalMobile
      ? cleanPaymentNum || cleanContactNum || input.iban || cleanAccountNum
      : input.iban || cleanAccountNum
  ).trim();

  let savedRecord!: CompanyBankAccountRecord;
  updateSuperAdminState((prev) => {
    const existing = input.id
      ? prev.companyBankAccounts.find((a) => a.id === input.id)
      : undefined;

    savedRecord = {
      id:
        existing?.id ||
        input.id ||
        `bank-${isGlobalMobile ? 'global-mobile' : isGlobal ? 'global' : safeCode.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      accountType: isGlobal ? 'GLOBAL' : 'COUNTRY',
      isGlobal,
      isGlobalMobile,
      accountName: isGlobal
        ? isGlobalMobile
          ? 'GLOBAL MOBILE PAYMENT'
          : 'GLOBAL ACCOUNT'
        : undefined,
      acceptedCurrencies: isGlobal
        ? Array.isArray(input.acceptedCurrencies) && input.acceptedCurrencies.length > 0
          ? input.acceptedCurrencies
          : [...GLOBAL_ACCEPTED_CURRENCIES]
        : undefined,
      countryCode: safeCode,
      countryName,
      countryFlag,
      currencyCode,
      companyName: (
        input.companyName ||
        input.accountTitle ||
        existing?.companyName ||
        (isGlobalMobile
          ? 'Smart Choice Global Mobile Pay'
          : isGlobal
            ? 'Smart Choice Global'
            : countryName)
      ).trim(),
      bankName: (isGlobalMobile ? cleanMobileName || input.bankName : input.bankName).trim(),
      accountTitle: (
        input.accountTitle ||
        (isGlobalMobile ? 'Smart Choice Global Mobile' : 'Smart Choice Global')
      ).trim(),
      accountNumber: cleanAccountNum,
      iban: cleanIban,
      branch:
        input.branch.trim() ||
        (isGlobalMobile
          ? 'Global Mobile Payment (All 195 Countries)'
          : isGlobal
            ? 'Global International Hub (All 195 Countries)'
            : `${countryName} Main Branch`),
      swiftCode: (input.swiftCode ?? existing?.swiftCode ?? '').trim(),
      mobileName:
        input.mobileName !== undefined ? cleanMobileName : (existing?.mobileName ?? ''),
      contactNumber:
        input.contactNumber !== undefined ? cleanContactNum : (existing?.contactNumber ?? ''),
      paymentNumber:
        input.paymentNumber !== undefined ? cleanPaymentNum : (existing?.paymentNumber ?? ''),
      mobilePayProvider: (
        cleanMobileName ||
        input.mobilePayProvider ||
        existing?.mobilePayProvider ||
        ''
      ).trim(),
      mobilePayNumber: (
        cleanPaymentNum ||
        input.mobilePayNumber ||
        cleanContactNum ||
        existing?.mobilePayNumber ||
        ''
      ).trim(),
      mobilePayNote:
        (input.mobilePayNote ?? existing?.mobilePayNote ?? '').trim() ||
        (isGlobalMobile
          ? 'Accepts MULTI CURRENCY (AED, PKR, USD, EUR, IRR) Mobile Payment across ALL 195 COUNTRIES.'
          : isGlobal
            ? 'Accepts MULTI CURRENCY (AED, PKR, USD, EUR, IRR) across ALL 195 COUNTRIES for Customer Payment & Partner Payout.'
            : `Transfer to ${countryName} (${currencyCode}) Company Account & confirm booking.`),
      paymentRuleNote: isGlobal
        ? (input.paymentRuleNote ?? existing?.paymentRuleNote ?? '').trim() ||
          (isGlobalMobile
            ? 'Customer Mobile Payment + Partner / Rider / Worker Payout (All 195 Countries)'
            : 'Customer Payment + Partner / Rider / Worker Payout (All 195 Countries)')
        : input.paymentRuleNote ?? existing?.paymentRuleNote,
      status: input.status ?? existing?.status ?? 'Active',
      showBankOnAllServices: isGlobalMobile
        ? input.showBankOnAllServices === true
        : input.showBankOnAllServices ?? existing?.showBankOnAllServices ?? true,
      showMobileOnAllServices: isGlobalMobile
        ? input.showMobileOnAllServices ?? true
        : input.showMobileOnAllServices ??
          existing?.showMobileOnAllServices ??
          Boolean((cleanPaymentNum || input.mobilePayNumber || existing?.mobilePayNumber || '').trim()),
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const nextAccounts = existing
      ? prev.companyBankAccounts.map((a) => (a.id === savedRecord.id ? savedRecord : a))
      : [savedRecord, ...prev.companyBankAccounts];

    const matchesSelected =
      !isGlobal &&
      resolveAdminCountryKey(prev.selectedMasterCountry, prev.masterCountries) === safeCode;

    const nextGlobalBankEnabled =
      isGlobal && !isGlobalMobile
        ? nextAccounts.some(
            (a) => a.status === 'Active' && isGlobalBankAccount(a) && !isGlobalMobileAccount(a)
          )
        : prev.globalBankEnabled;
    const nextGlobalMobileEnabled = isGlobalMobile
      ? nextAccounts.some((a) => a.status === 'Active' && isGlobalMobileAccount(a))
      : prev.globalMobileEnabled;

    return {
      ...prev,
      globalBankSeedVersion: 1,
      globalMobileSeedVersion: 1,
      globalBankEnabled: nextGlobalBankEnabled,
      globalMobileEnabled: nextGlobalMobileEnabled,
      companyBankAccounts: nextAccounts,
      companyPaymentAccount:
        matchesSelected && savedRecord.status === 'Active'
          ? recordToLegacyCompanyPaymentConfig(savedRecord)
          : prev.companyPaymentAccount,
    };
  });

  return savedRecord;
}

export function deleteCompanyBankAccount(id: string): void {
  updateSuperAdminState((prev) => ({
    ...prev,
    companyBankAccounts: prev.companyBankAccounts.filter((a) => a.id !== id),
  }));
}

export function toggleCompanyBankAccountStatus(id: string): CompanyBankAccountRecord | null {
  let updated: CompanyBankAccountRecord | null = null;
  updateSuperAdminState((prev) => {
    const nextAccounts = prev.companyBankAccounts.map((a) => {
      if (a.id !== id) return a;
      updated = {
        ...a,
        status: a.status === 'Active' ? 'Inactive' : 'Active',
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      return updated;
    });
    const nextGlobalBankEnabled =
      updated && isGlobalBankAccount(updated) && !isGlobalMobileAccount(updated)
        ? nextAccounts.some(
            (a) => a.status === 'Active' && isGlobalBankAccount(a) && !isGlobalMobileAccount(a)
          )
        : prev.globalBankEnabled;
    const nextGlobalMobileEnabled =
      updated && isGlobalMobileAccount(updated)
        ? nextAccounts.some((a) => a.status === 'Active' && isGlobalMobileAccount(a))
        : prev.globalMobileEnabled;
    return {
      ...prev,
      globalBankEnabled: nextGlobalBankEnabled,
      globalMobileEnabled: nextGlobalMobileEnabled,
      companyBankAccounts: nextAccounts,
    };
  });
  return updated;
}

export function setGlobalBankAccountsEnabled(enabled: boolean): void {
  const nowIso = new Date().toISOString().slice(0, 10);
  updateSuperAdminState((prev) => {
    let nextAccounts = prev.companyBankAccounts.map((acc) =>
      isGlobalBankAccount(acc) && !isGlobalMobileAccount(acc)
        ? {
            ...acc,
            status: (enabled ? 'Active' : 'Inactive') as 'Active' | 'Inactive',
            showBankOnAllServices: enabled,
            updatedAt: nowIso,
          }
        : acc
    );
    if (
      enabled &&
      !nextAccounts.some((a) => isGlobalBankAccount(a) && !isGlobalMobileAccount(a))
    ) {
      const seed = DEFAULT_COMPANY_BANK_ACCOUNTS.find(
        (a) => isGlobalBankAccount(a) && !isGlobalMobileAccount(a)
      );
      if (seed) nextAccounts = [{ ...seed, status: 'Active' }, ...nextAccounts];
    }
    return {
      ...prev,
      globalBankEnabled: enabled,
      globalBankSeedVersion: 1,
      companyBankAccounts: nextAccounts,
    };
  });
}

export function setGlobalMobileAccountsEnabled(enabled: boolean): void {
  const nowIso = new Date().toISOString().slice(0, 10);
  updateSuperAdminState((prev) => {
    let nextAccounts = prev.companyBankAccounts.map((acc) =>
      isGlobalMobileAccount(acc)
        ? {
            ...acc,
            status: (enabled ? 'Active' : 'Inactive') as 'Active' | 'Inactive',
            showMobileOnAllServices: enabled,
            updatedAt: nowIso,
          }
        : acc
    );
    if (enabled && !nextAccounts.some((a) => isGlobalMobileAccount(a))) {
      const seed = DEFAULT_COMPANY_BANK_ACCOUNTS.find((a) => isGlobalMobileAccount(a));
      if (seed) nextAccounts = [{ ...seed, status: 'Active' }, ...nextAccounts];
    }
    return {
      ...prev,
      globalMobileEnabled: enabled,
      globalMobileSeedVersion: 1,
      companyBankAccounts: nextAccounts,
    };
  });
}

export function useGlobalAccountVisibility(): {
  globalBankEnabled: boolean;
  globalMobileEnabled: boolean;
} {
  const readFlags = () => {
    const s = getSuperAdminState();
    return {
      globalBankEnabled: isGlobalBankFeatureEnabled(s),
      globalMobileEnabled: isGlobalMobileFeatureEnabled(s),
    };
  };
  const [flags, setFlags] = useState(readFlags);

  useEffect(() => {
    const refresh = () => setFlags(readFlags());
    refresh();
    window.addEventListener(PANEL_UPDATE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PANEL_UPDATE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return flags;
}

export const DEFAULT_COMPANY_WHATSAPP = '+971 50 123 4567';
export const COMPANY_WHATSAPP_UPDATED_EVENT = 'sc-company-whatsapp-updated';

export function getCompanyWhatsAppNumber(): string {
  const s = getSuperAdminState();
  const num = s.settings?.companyWhatsApp?.trim();
  return num || DEFAULT_COMPANY_WHATSAPP;
}

export function updateCompanyWhatsAppNumber(
  nextNumber: string,
  options?: { syncServer?: boolean }
): string {
  const cleaned = nextNumber.trim() || DEFAULT_COMPANY_WHATSAPP;
  updateSuperAdminState((prev) => ({
    ...prev,
    settings: {
      ...prev.settings,
      companyWhatsApp: cleaned,
    },
  }));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(COMPANY_WHATSAPP_UPDATED_EVENT, { detail: cleaned }));
  }
  if (options?.syncServer !== false && typeof fetch !== 'undefined') {
    void fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyWhatsApp: cleaned }),
    }).catch(() => {
      // keep local value if offline
    });
  }
  return cleaned;
}

export async function hydrateCompanyWhatsAppFromServer(): Promise<string> {
  try {
    const data = (await fetchSharedBootstrapData()) as {
      companyContact?: { whatsapp?: string };
    } | null;
    if (!data) return getCompanyWhatsAppNumber();
    const serverWa = data.companyContact?.whatsapp?.trim();
    if (serverWa && serverWa !== getCompanyWhatsAppNumber()) {
      return updateCompanyWhatsAppNumber(serverWa, { syncServer: false });
    }
  } catch {
    // ignore offline errors
  }
  return getCompanyWhatsAppNumber();
}

export function useCompanyWhatsApp(): string {
  const [whatsappNumber, setWhatsappNumber] = useState<string>(() => getCompanyWhatsAppNumber());

  useEffect(() => {
    const refresh = () => setWhatsappNumber(getCompanyWhatsAppNumber());
    refresh();
    window.addEventListener(PANEL_UPDATE_EVENT, refresh);
    window.addEventListener(COMPANY_WHATSAPP_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PANEL_UPDATE_EVENT, refresh);
      window.removeEventListener(COMPANY_WHATSAPP_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return whatsappNumber;
}

export const AUTO_VERIFY_UPDATED_EVENT = 'sc-auto-verify-documents-updated';

export function getAutoVerifyDocumentsEnabled(): boolean {
  const s = getSuperAdminState();
  return Boolean(s.settings?.autoVerifyDocuments);
}

export function setAutoVerifyDocumentsEnabled(
  enabled: boolean,
  options?: { syncServer?: boolean }
): boolean {
  const nextVal = Boolean(enabled);
  const nextDocMode: AutoManualMode = nextVal ? 'auto' : 'manual';
  updateSuperAdminState((prev) => {
    const baseModes = buildHydratedServiceControlModes(prev.serviceControlModes, nextVal);
    const updatedModes = { ...baseModes };
    for (const svc of EIGHT_SERVICES_CATALOG) {
      updatedModes[svc.id] = {
        ...updatedModes[svc.id],
        approvalDocsMode: nextDocMode,
      };
    }
    return {
      ...prev,
      serviceControlModes: updatedModes,
      settings: {
        ...prev.settings,
        autoVerifyDocuments: nextVal,
      },
    };
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTO_VERIFY_UPDATED_EVENT, { detail: nextVal }));
  }
  if (options?.syncServer !== false && typeof fetch !== 'undefined') {
    void fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ masterConfig: { autoVerifyDocuments: nextVal } }),
    }).catch(() => {
      // keep local value if offline
    });
  }
  return nextVal;
}

export const REFERRAL_AMOUNTS_UPDATED_EVENT = 'sc-referral-amounts-updated';

export interface AdminReferralAmounts {
  customerAmount: number;
  partnerAmount: number;
  customerWelcomeAmount: number;
}

export function getAdminReferralAmounts(state?: SuperAdminPanelState): AdminReferralAmounts {
  const s = state ?? getSuperAdminState();
  const r = s.referAndEarn ?? INITIAL_STATE.referAndEarn;
  const customerRaw = Number(r.customerReferralAmount ?? r.referrerBonus ?? 25);
  const partnerRaw = Number(r.partnerReferralAmount ?? 60);
  const welcomeRaw = Number(r.refereeBonus ?? customerRaw ?? 20);
  return {
    customerAmount: Number.isFinite(customerRaw) ? Math.max(0, Math.round(customerRaw * 100) / 100) : 25,
    partnerAmount: Number.isFinite(partnerRaw) ? Math.max(0, Math.round(partnerRaw * 100) / 100) : 60,
    customerWelcomeAmount: Number.isFinite(welcomeRaw) ? Math.max(0, Math.round(welcomeRaw * 100) / 100) : 20,
  };
}

export function updateAdminReferralAmounts(
  params: {
    customerAmount?: number;
    partnerAmount?: number;
    customerWelcomeAmount?: number;
  },
  options?: { syncServer?: boolean }
): AdminReferralAmounts {
  const current = getAdminReferralAmounts();
  const nextCustomer =
    params.customerAmount !== undefined && Number.isFinite(Number(params.customerAmount))
      ? Math.max(0, Math.round(Number(params.customerAmount) * 100) / 100)
      : current.customerAmount;
  const nextPartner =
    params.partnerAmount !== undefined && Number.isFinite(Number(params.partnerAmount))
      ? Math.max(0, Math.round(Number(params.partnerAmount) * 100) / 100)
      : current.partnerAmount;
  const nextWelcome =
    params.customerWelcomeAmount !== undefined && Number.isFinite(Number(params.customerWelcomeAmount))
      ? Math.max(0, Math.round(Number(params.customerWelcomeAmount) * 100) / 100)
      : current.customerWelcomeAmount;

  updateSuperAdminState((prev) => ({
    ...prev,
    referAndEarn: {
      ...prev.referAndEarn,
      referrerBonus: nextCustomer,
      refereeBonus: nextWelcome,
      customerReferralAmount: nextCustomer,
      partnerReferralAmount: nextPartner,
    },
  }));

  // Keep Taxi referral store synced with Customer referral settings
  try {
    const rawTaxi = window.localStorage.getItem('sc_taxi_referrals_v1');
    if (rawTaxi) {
      const parsed = JSON.parse(rawTaxi) as Record<string, unknown>;
      window.localStorage.setItem(
        'sc_taxi_referrals_v1',
        JSON.stringify({
          ...parsed,
          rewardPerInviteAed: nextCustomer,
          inviteeWelcomeBonusAed: nextWelcome,
        })
      );
      window.dispatchEvent(new CustomEvent('sc-taxi-store-updated', { detail: 'referrals' }));
    }
  } catch {
    // ignore storage errors
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(REFERRAL_AMOUNTS_UPDATED_EVENT, {
        detail: {
          customerAmount: nextCustomer,
          partnerAmount: nextPartner,
          customerWelcomeAmount: nextWelcome,
        },
      })
    );
  }

  if (options?.syncServer !== false && typeof fetch !== 'undefined') {
    void fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        masterConfig: {
          customerReferralBonusAed: nextCustomer,
          partnerReferralBonusAed: nextPartner,
          referralBonusAed: nextCustomer,
        },
      }),
    }).catch(() => {
      // keep local value if offline
    });
  }

  return {
    customerAmount: nextCustomer,
    partnerAmount: nextPartner,
    customerWelcomeAmount: nextWelcome,
  };
}

export async function hydrateAdminReferralAmountsFromServer(): Promise<AdminReferralAmounts> {
  try {
    const data = (await fetchSharedBootstrapData()) as {
      masterConfig?: {
        customerReferralBonusAed?: number;
        partnerReferralBonusAed?: number;
      };
    } | null;
    if (!data) return getAdminReferralAmounts();
    const srvCust = data.masterConfig?.customerReferralBonusAed;
    const srvPart = data.masterConfig?.partnerReferralBonusAed;
    if (typeof srvCust === 'number' || typeof srvPart === 'number') {
      const current = getAdminReferralAmounts();
      const nextCust = typeof srvCust === 'number' ? srvCust : current.customerAmount;
      const nextPart = typeof srvPart === 'number' ? srvPart : current.partnerAmount;
      if (nextCust !== current.customerAmount || nextPart !== current.partnerAmount) {
        return updateAdminReferralAmounts(
          {
            customerAmount: typeof srvCust === 'number' ? srvCust : undefined,
            partnerAmount: typeof srvPart === 'number' ? srvPart : undefined,
          },
          { syncServer: false }
        );
      }
      return current;
    }
  } catch {
    // ignore offline errors
  }
  return getAdminReferralAmounts();
}

export function useAdminReferralAmounts(): AdminReferralAmounts {
  const [amounts, setAmounts] = useState<AdminReferralAmounts>(() => getAdminReferralAmounts());

  useEffect(() => {
    const refresh = () => setAmounts(getAdminReferralAmounts());
    refresh();
    window.addEventListener(PANEL_UPDATE_EVENT, refresh);
    window.addEventListener(REFERRAL_AMOUNTS_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PANEL_UPDATE_EVENT, refresh);
      window.removeEventListener(REFERRAL_AMOUNTS_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return amounts;
}

export type ReferralActivityAction = 'SEND' | 'JOIN';
export type ReferralParticipantRole = 'customer' | 'partner';

export interface ReferralActivityRecord {
  id: string;
  action: ReferralActivityAction;
  senderId?: string;
  senderRole: ReferralParticipantRole;
  senderName: string;
  senderPhone?: string;
  senderEmail?: string;
  senderCountryCode?: string;
  senderReferralCode: string;
  referralLink?: string;
  channel: string;
  joinerId?: string;
  joinerRole?: ReferralParticipantRole;
  joinerName?: string;
  joinerPhone?: string;
  joinerEmail?: string;
  joinerCountryCode?: string;
  senderRewardAmount?: number;
  joinerRewardAmount?: number;
  currencyCode?: string;
  status: 'Sent / Pending Join' | 'Joined' | 'Joined & Rewarded';
  createdAtIso: string;
}

export const REFERRAL_TRACKING_KEY = 'sc_referral_tracking_v1';
export const REFERRAL_TRACKING_UPDATED_EVENT = 'sc-referral-tracking-updated';

function readReferralTrackingStorage(): ReferralActivityRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REFERRAL_TRACKING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ReferralActivityRecord[]) : [];
  } catch {
    return [];
  }
}

function writeReferralTrackingStorage(records: ReferralActivityRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REFERRAL_TRACKING_KEY, JSON.stringify(records.slice(0, 500)));
  } catch {
    // ignore storage quota errors
  }
}

export function getReferralActivityLogs(): ReferralActivityRecord[] {
  const fromStorage = readReferralTrackingStorage();
  const fromPanel = getSuperAdminState().referralEvents ?? [];
  const mergedMap = new Map<string, ReferralActivityRecord>();
  for (const r of [...fromStorage, ...fromPanel]) {
    if (r && r.id && !mergedMap.has(r.id)) {
      mergedMap.set(r.id, r);
    }
  }
  return Array.from(mergedMap.values()).sort(
    (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
  );
}

function resolveSenderMetadataByCodeOrId(
  code?: string,
  senderId?: string
): Partial<ReferralActivityRecord> | null {
  const cleanCode = String(code || '').trim().toUpperCase();
  const cleanId = String(senderId || '').trim();
  const partners = getPartnerAccounts();
  const customers = getCustomerAccounts();

  const matchedPartner = partners.find(
    (p) =>
      (cleanId && p.id === cleanId) ||
      (cleanCode &&
        (p.id.toUpperCase() === cleanCode ||
          `SC-PARTNER-${p.id.slice(-6)}`.toUpperCase() === cleanCode))
  );
  if (matchedPartner) {
    return {
      senderId: matchedPartner.id,
      senderRole: 'partner',
      senderName: matchedPartner.name,
      senderPhone: matchedPartner.mobile,
      senderEmail: matchedPartner.email,
      senderCountryCode: matchedPartner.countryCode,
    };
  }

  const matchedCustomer = customers.find(
    (c) =>
      (cleanId && c.id === cleanId) ||
      (cleanCode &&
        ((c.referralCode || '').toUpperCase() === cleanCode ||
          c.id.toUpperCase() === cleanCode))
  );
  if (matchedCustomer) {
    return {
      senderId: matchedCustomer.id,
      senderRole: 'customer',
      senderName: matchedCustomer.name,
      senderPhone: matchedCustomer.mobile,
      senderEmail: matchedCustomer.email,
      senderCountryCode: matchedCustomer.countryCode,
    };
  }

  if (typeof window !== 'undefined') {
    try {
      const rawTaxi = window.localStorage.getItem('sc_taxi_referrals_v1');
      if (rawTaxi) {
        const parsed = JSON.parse(rawTaxi) as {
          profiles?: Array<{
            userKey?: string;
            userName?: string;
            userPhone?: string;
            referralCode?: string;
          }>;
        };
        const prof = (parsed.profiles || []).find(
          (p) =>
            (cleanCode && String(p.referralCode || '').toUpperCase() === cleanCode) ||
            (cleanId && p.userKey === cleanId)
        );
        if (prof) {
          const isPart = String(prof.userKey || '').toLowerCase().includes('partner');
          return {
            senderId: prof.userKey,
            senderRole: isPart ? 'partner' : 'customer',
            senderName: prof.userName || 'Smart Choice Member',
            senderPhone: prof.userPhone,
          };
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return null;
}

export function recordReferralActivityEvent(
  input: Omit<
    ReferralActivityRecord,
    'id' | 'createdAtIso' | 'status' | 'senderRole' | 'senderName'
  > & {
    id?: string;
    senderRole?: ReferralParticipantRole;
    senderName?: string;
    createdAtIso?: string;
    status?: ReferralActivityRecord['status'];
    syncServer?: boolean;
  }
): ReferralActivityRecord {
  const nowIso = input.createdAtIso || new Date().toISOString();
  const cleanCode = String(input.senderReferralCode || '').trim().toUpperCase();
  const resolvedSender = resolveSenderMetadataByCodeOrId(cleanCode, input.senderId);
  const amounts = getAdminReferralAmounts();
  const resolvedSenderRole: ReferralParticipantRole =
    input.senderRole || resolvedSender?.senderRole || 'customer';
  const defaultSenderReward =
    resolvedSenderRole === 'partner' ? amounts.partnerAmount : amounts.customerAmount;

  const entry: ReferralActivityRecord = {
    id: input.id || `ref-${input.action.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: input.action,
    senderId: input.senderId || resolvedSender?.senderId,
    senderRole: resolvedSenderRole,
    senderName:
      input.senderName && input.senderName !== 'Referrer'
        ? input.senderName
        : resolvedSender?.senderName || (cleanCode ? `Code ${cleanCode}` : 'Smart Choice Member'),
    senderPhone: input.senderPhone || resolvedSender?.senderPhone,
    senderEmail: input.senderEmail || resolvedSender?.senderEmail,
    senderCountryCode: input.senderCountryCode || resolvedSender?.senderCountryCode,
    senderReferralCode: cleanCode || 'SC-REF',
    referralLink: input.referralLink,
    channel: input.channel || (input.action === 'SEND' ? 'Link Share' : 'Referral Join'),
    joinerId: input.joinerId,
    joinerRole: input.joinerRole,
    joinerName: input.joinerName,
    joinerPhone: input.joinerPhone,
    joinerEmail: input.joinerEmail,
    joinerCountryCode: input.joinerCountryCode,
    senderRewardAmount:
      input.senderRewardAmount !== undefined
        ? input.senderRewardAmount
        : input.action === 'JOIN'
          ? defaultSenderReward
          : 0,
    joinerRewardAmount: input.joinerRewardAmount,
    currencyCode: input.currencyCode,
    status:
      input.status ||
      (input.action === 'SEND'
        ? 'Sent / Pending Join'
        : (input.senderRewardAmount ?? defaultSenderReward) > 0
          ? 'Joined & Rewarded'
          : 'Joined'),
    createdAtIso: nowIso,
  };

  const existing = getReferralActivityLogs();
  const nowMs = Date.parse(nowIso);
  // Deduplicate rapid duplicate SEND or identical JOIN records
  const duplicate = existing.find((item) => {
    if (item.action !== entry.action) return false;
    if (entry.action === 'SEND') {
      return (
        item.senderReferralCode === entry.senderReferralCode &&
        item.channel === entry.channel &&
        Math.abs(nowMs - Date.parse(item.createdAtIso || '')) < 4000
      );
    }
    return (
      item.senderReferralCode === entry.senderReferralCode &&
      ((entry.joinerId && item.joinerId === entry.joinerId) ||
        (entry.joinerPhone && item.joinerPhone === entry.joinerPhone) ||
        (entry.joinerEmail && item.joinerEmail === entry.joinerEmail))
    );
  });
  if (duplicate) return duplicate;

  const updated = [entry, ...existing].slice(0, 500);
  writeReferralTrackingStorage(updated);
  updateSuperAdminState((prev) => ({
    ...prev,
    referralEvents: updated.slice(0, 200),
  }));

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REFERRAL_TRACKING_UPDATED_EVENT, { detail: entry }));
  }

  if (input.syncServer !== false && typeof fetch !== 'undefined') {
    void fetch('/api/referrals/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    }).catch(() => {
      // keep local tracking if offline
    });
  }

  return entry;
}

export async function hydrateReferralActivityFromServer(): Promise<ReferralActivityRecord[]> {
  if (typeof fetch === 'undefined') return getReferralActivityLogs();
  try {
    const res = await fetch('/api/referrals/events', { credentials: 'include' });
    if (!res.ok) return getReferralActivityLogs();
    const data = (await res.json()) as { ok?: boolean; events?: ReferralActivityRecord[] };
    if (Array.isArray(data.events) && data.events.length > 0) {
      const local = getReferralActivityLogs();
      const map = new Map<string, ReferralActivityRecord>();
      for (const item of [...data.events, ...local]) {
        if (item && item.id && !map.has(item.id)) {
          map.set(item.id, item);
        }
      }
      const merged = Array.from(map.values())
        .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''))
        .slice(0, 500);
      writeReferralTrackingStorage(merged);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(REFERRAL_TRACKING_UPDATED_EVENT));
      }
      return merged;
    }
  } catch {
    // ignore offline error
  }
  return getReferralActivityLogs();
}

export function useReferralActivityLogs(): ReferralActivityRecord[] {
  const [logs, setLogs] = useState<ReferralActivityRecord[]>(() => getReferralActivityLogs());

  useEffect(() => {
    const refresh = () => setLogs(getReferralActivityLogs());
    refresh();
    void hydrateReferralActivityFromServer();
    window.addEventListener(REFERRAL_TRACKING_UPDATED_EVENT, refresh);
    window.addEventListener(PANEL_UPDATE_EVENT, refresh);
    window.addEventListener('sc-taxi-store-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(REFERRAL_TRACKING_UPDATED_EVENT, refresh);
      window.removeEventListener(PANEL_UPDATE_EVENT, refresh);
      window.removeEventListener('sc-taxi-store-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return logs;
}

export const AUTO_APPROVE_6H_UPDATED_EVENT = 'sc-auto-approve-6h-updated';
export const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

export function getAutoApproveDocs6HoursEnabled(): boolean {
  const s = getSuperAdminState();
  return s.settings?.autoApproveDocs6Hours !== false;
}

export function setAutoApproveDocs6HoursEnabled(
  enabled: boolean,
  options?: { syncServer?: boolean }
): boolean {
  const nextVal = Boolean(enabled);
  updateSuperAdminState((prev) => ({
    ...prev,
    settings: {
      ...prev.settings,
      autoApproveDocs6Hours: nextVal,
      autoApproveHours: prev.settings?.autoApproveHours ?? 6,
    },
  }));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTO_APPROVE_6H_UPDATED_EVENT, { detail: nextVal }));
  }
  if (options?.syncServer !== false && typeof fetch !== 'undefined') {
    void fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        masterConfig: { autoApproveDocs6Hours: nextVal, autoApproveHours: 6 },
      }),
    }).catch(() => {
      // keep local value if offline
    });
  }
  return nextVal;
}

export function useAutoApproveDocs6Hours(): boolean {
  const [enabled, setEnabled] = useState<boolean>(() => getAutoApproveDocs6HoursEnabled());

  useEffect(() => {
    const refresh = () => setEnabled(getAutoApproveDocs6HoursEnabled());
    refresh();
    window.addEventListener(PANEL_UPDATE_EVENT, refresh);
    window.addEventListener(AUTO_APPROVE_6H_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PANEL_UPDATE_EVENT, refresh);
      window.removeEventListener(AUTO_APPROVE_6H_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return enabled;
}

export async function runSixHourAutoApproveSweepNow(options?: {
  forceIncludeRecent?: boolean;
  syncServer?: boolean;
}): Promise<{ approvedPartners: number; approvedCustomers: number; totalApproved: number }> {
  const enabled = getAutoApproveDocs6HoursEnabled();
  const forceAllPending = Boolean(options?.forceIncludeRecent);
  if (!enabled && !forceAllPending) {
    return { approvedPartners: 0, approvedCustomers: 0, totalApproved: 0 };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const hours = Math.max(1, getSuperAdminState().settings?.autoApproveHours ?? 6);
  const cutoffMs = hours * 60 * 60 * 1000;

  let approvedPartners = 0;
  let approvedCustomers = 0;
  const approvedPartnerIds = new Set<string>();

  const partners = getPartnerAccounts();
  for (const p of partners) {
    if (p.approvalStatus !== 'pending' && p.approvalStatus !== 'more_docs_requested') continue;
    const createdTs = Date.parse(p.createdAt || '');
    const elapsedMs = Number.isFinite(createdTs) ? nowMs - createdTs : cutoffMs + 1;
    if (forceAllPending || elapsedMs >= cutoffMs) {
      updatePartnerAccountFromAdmin(p.id, {
        approvalStatus: 'approved',
        autoVerified: true,
        autoVerifyCheckedAt: nowIso,
        approvedAt: nowIso,
        rejectReason: '',
        moreDocsRequestNote: '',
        requestedDocs: [],
      });
      approvedPartnerIds.add(p.id);
      approvedPartners += 1;
    }
  }

  const customers = getCustomerAccounts();
  for (const c of customers) {
    if (c.approvalStatus !== 'pending') continue;
    const createdTs = Date.parse(c.createdAt || '');
    const elapsedMs = Number.isFinite(createdTs) ? nowMs - createdTs : cutoffMs + 1;
    if (forceAllPending || elapsedMs >= cutoffMs) {
      updateCustomerAccountFromAdmin(c.id, {
        approvalStatus: 'approved',
        autoVerified: true,
        autoVerifyCheckedAt: nowIso,
        approvedAt: nowIso,
        rejectReason: '',
      });
      approvedCustomers += 1;
    }
  }

  // Also approve any pending providers / customer overrides in panel state when elapsed >= 6h (or forced)
  const panelNow = getSuperAdminState();
  const needsPanelSweep =
    panelNow.providers.some(
      (p) =>
        (p.status === 'pending' || p.status === 'more_docs_requested') &&
        (approvedPartnerIds.has(p.id) ||
          forceAllPending ||
          (p.createdAt ? nowMs - Date.parse(p.createdAt) >= cutoffMs : false))
    ) ||
    Object.values(panelNow.userOverrides).some(
      (ov) => ov.accountStatus === 'pending' && forceAllPending
    );

  if (needsPanelSweep) {
    updateSuperAdminState((prev) => {
      const nextProviders = prev.providers.map((p) => {
        const isPending = p.status === 'pending' || p.status === 'more_docs_requested';
        if (!isPending) return p;
        const createdTs = p.createdAt ? Date.parse(p.createdAt) : NaN;
        const isDue =
          approvedPartnerIds.has(p.id) ||
          forceAllPending ||
          (Number.isFinite(createdTs) && nowMs - createdTs >= cutoffMs);
        if (!isDue) return p;
        if (!approvedPartnerIds.has(p.id)) {
          approvedPartners += 1;
        }
        return {
          ...p,
          status: 'approved' as const,
          autoVerified: true,
          autoVerifyCheckedAt: nowIso,
          approvedAt: p.approvedAt || nowIso,
          rejectReason: undefined,
          moreDocsRequestNote: undefined,
          requestedDocs: undefined,
          documents: (p.documents || []).map((d) =>
            d.status === 'pending' ? { ...d, status: 'approved' as const } : d
          ),
        };
      });

      const nextOverrides = { ...prev.userOverrides };
      for (const [uid, ov] of Object.entries(nextOverrides)) {
        if (ov.accountStatus === 'pending' && forceAllPending) {
          nextOverrides[uid] = {
            ...ov,
            accountStatus: 'active',
            blocked: false,
            rejectReason: undefined,
          };
          approvedCustomers += 1;
        }
      }

      return {
        ...prev,
        providers: nextProviders,
        userOverrides: nextOverrides,
      };
    });
  }

  if (options?.syncServer !== false && typeof fetch !== 'undefined') {
    try {
      const res = await fetch('/api/admin/auto-approve-6h-docs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceIncludeRecent: forceAllPending }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          approvedPartners?: number;
          approvedCustomers?: number;
        };
        if (typeof data.approvedPartners === 'number') {
          approvedPartners = Math.max(approvedPartners, data.approvedPartners);
        }
        if (typeof data.approvedCustomers === 'number') {
          approvedCustomers = Math.max(approvedCustomers, data.approvedCustomers);
        }
      }
    } catch {
      // ignore offline backend sweep
    }
  }

  return {
    approvedPartners,
    approvedCustomers,
    totalApproved: approvedPartners + approvedCustomers,
  };
}

export async function hydrateAutoVerifyDocumentsFromServer(): Promise<boolean> {
  try {
    const data = (await fetchSharedBootstrapData()) as {
      masterConfig?: { autoVerifyDocuments?: boolean; autoApproveDocs6Hours?: boolean };
    } | null;
    if (!data) return getAutoVerifyDocumentsEnabled();
    if (typeof data.masterConfig?.autoApproveDocs6Hours === 'boolean') {
      const server6h = data.masterConfig.autoApproveDocs6Hours;
      if (server6h !== getAutoApproveDocs6HoursEnabled()) {
        setAutoApproveDocs6HoursEnabled(server6h, { syncServer: false });
      }
    }
    if (typeof data.masterConfig?.autoVerifyDocuments === 'boolean') {
      const serverVal = data.masterConfig.autoVerifyDocuments;
      if (serverVal !== getAutoVerifyDocumentsEnabled()) {
        return setAutoVerifyDocumentsEnabled(serverVal, { syncServer: false });
      }
      return serverVal;
    }
  } catch {
    // ignore offline errors
  }
  return getAutoVerifyDocumentsEnabled();
}

export function useAutoVerifyDocuments(): boolean {
  const [enabled, setEnabled] = useState<boolean>(() => getAutoVerifyDocumentsEnabled());

  useEffect(() => {
    const refresh = () => setEnabled(getAutoVerifyDocumentsEnabled());
    refresh();
    window.addEventListener(PANEL_UPDATE_EVENT, refresh);
    window.addEventListener(AUTO_VERIFY_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PANEL_UPDATE_EVENT, refresh);
      window.removeEventListener(AUTO_VERIFY_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return enabled;
}

export function getServiceControlModes(
  panelState: SuperAdminPanelState | null | undefined,
  serviceId: string
): ServiceControlModes {
  const state = panelState ?? getSuperAdminState();
  const key = normalizeEightServiceKey(serviceId);
  const globalAuto = Boolean(state.settings?.autoVerifyDocuments);
  const all = buildHydratedServiceControlModes(state.serviceControlModes, globalAuto);
  return all[key];
}

export function setServiceControlMode(
  serviceId: string,
  field: ServiceControlField,
  mode: AutoManualMode
): SuperAdminPanelState {
  const key = normalizeEightServiceKey(serviceId);
  return updateSuperAdminState((prev) => {
    const currentModes = buildHydratedServiceControlModes(
      prev.serviceControlModes,
      Boolean(prev.settings?.autoVerifyDocuments)
    );
    return {
      ...prev,
      serviceControlModes: {
        ...currentModes,
        [key]: {
          ...currentModes[key],
          [field]: mode,
        },
      },
    };
  });
}

export function setAllServicesControlMode(
  field: ServiceControlField,
  mode: AutoManualMode
): SuperAdminPanelState {
  const nextState = updateSuperAdminState((prev) => {
    const currentModes = buildHydratedServiceControlModes(
      prev.serviceControlModes,
      Boolean(prev.settings?.autoVerifyDocuments)
    );
    const updated = { ...currentModes };
    for (const svc of EIGHT_SERVICES_CATALOG) {
      updated[svc.id] = {
        ...updated[svc.id],
        [field]: mode,
      };
    }
    return {
      ...prev,
      serviceControlModes: updated,
      ...(field === 'approvalDocsMode'
        ? {
            settings: {
              ...prev.settings,
              autoVerifyDocuments: mode === 'auto',
            },
          }
        : {}),
    };
  });
  if (field === 'approvalDocsMode' && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTO_VERIFY_UPDATED_EVENT, { detail: mode === 'auto' }));
  }
  return nextState;
}

export function isAutoVerifyEnabledForService(
  panelState: SuperAdminPanelState | null | undefined,
  serviceId?: string | null
): boolean {
  const state = panelState ?? getSuperAdminState();
  if (serviceId) {
    const modes = getServiceControlModes(state, serviceId);
    return modes.approvalDocsMode === 'auto';
  }
  return Boolean(state.settings?.autoVerifyDocuments);
}

export function useAutoVerifyDocumentsForService(serviceId?: string | null): boolean {
  const [enabled, setEnabled] = useState<boolean>(() =>
    isAutoVerifyEnabledForService(null, serviceId)
  );

  useEffect(() => {
    const refresh = () => setEnabled(isAutoVerifyEnabledForService(null, serviceId));
    refresh();
    window.addEventListener(PANEL_UPDATE_EVENT, refresh);
    window.addEventListener(AUTO_VERIFY_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PANEL_UPDATE_EVENT, refresh);
      window.removeEventListener(AUTO_VERIFY_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [serviceId]);

  return enabled;
}

export function useCompanyBankAccounts(countryCode?: string | null): CompanyBankAccountRecord[] {
  const [accounts, setAccounts] = useState<CompanyBankAccountRecord[]>(() =>
    getActiveCompanyBankAccountsForCountry(getSuperAdminState(), countryCode)
  );

  useEffect(() => {
    const refresh = () => {
      setAccounts(getActiveCompanyBankAccountsForCountry(getSuperAdminState(), countryCode));
    };
    refresh();
    window.addEventListener(PANEL_UPDATE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PANEL_UPDATE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [countryCode]);

  return accounts;
}

export function useCompanyPaymentAccount(countryCode?: string | null): CompanyPaymentAccountConfig {
  const resolveAccount = (): CompanyPaymentAccountConfig => {
    const panel = getSuperAdminState();
    if (countryCode && countryCode.toUpperCase() !== 'ALL') {
      const list = getActiveCompanyBankAccountsForCountry(panel, countryCode);
      return recordToLegacyCompanyPaymentConfig(list[0] ?? null);
    }
    return panel.companyPaymentAccount;
  };

  const [account, setAccount] = useState<CompanyPaymentAccountConfig>(() => resolveAccount());

  useEffect(() => {
    const refresh = () => setAccount(resolveAccount());
    refresh();
    window.addEventListener(PANEL_UPDATE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PANEL_UPDATE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [countryCode]);

  return account;
}

export function useSuperAdminPanel() {
  const [panel, setPanel] = useState<SuperAdminPanelState>(() => getSuperAdminState());
  const [activeStaff, setActiveStaff] = useState<AdminStaffAccount | null>(() =>
    getActiveAdminStaffSession()
  );
  const [customers, setCustomers] = useState(() => getCustomerAccounts());
  const [partners, setPartners] = useState(() => getPartnerAccounts());
  const [orders, setOrders] = useState<AdminStoredServiceOrder[]>(() => getAdminServiceOrders());
  const [services, setServices] = useState(() => getManagedServices());
  const [offers, setOffers] = useState(() => getManagedOffers());
  const [adSlides, setAdSlides] = useState(() => getManagedAdSlides());

  useEffect(() => {
    const refresh = () => {
      setPanel(getSuperAdminState());
      setActiveStaff(getActiveAdminStaffSession());
      setCustomers(getCustomerAccounts());
      setPartners(getPartnerAccounts());
      setOrders(getAdminServiceOrders());
      setServices(getManagedServices());
      setOffers(getManagedOffers());
      setAdSlides(getManagedAdSlides());
    };
    window.addEventListener(PANEL_UPDATE_EVENT, refresh);
    window.addEventListener('sc-admin-config-updated', refresh);
    window.addEventListener('sc-customer-account-updated', refresh);
    window.addEventListener('sc-partner-account-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PANEL_UPDATE_EVENT, refresh);
      window.removeEventListener('sc-admin-config-updated', refresh);
      window.removeEventListener('sc-customer-account-updated', refresh);
      window.removeEventListener('sc-partner-account-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return {
    panel,
    activeStaff,
    customers,
    partners,
    orders,
    services,
    offers,
    adSlides,
  };
}

let udharDispatchInFlight = false;

export async function syncUdharStateToServer(state?: SuperAdminPanelState): Promise<void> {
  const s = state ?? getSuperAdminState();
  const token = getAdminPortalBearerToken();
  if (!token) return;
  try {
    await fetch('/api/admin/udhar-reminders/sync', {
      method: 'POST',
      credentials: 'include',
      headers: {
        ...getAdminPortalHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        settings: s.udharReminderSettings,
        ledger: s.creditUdharLedger,
      }),
    });
  } catch {
    // non-fatal background sync
  }
}

export async function hydrateUdharRemindersFromServer(): Promise<void> {
  const token = getAdminPortalBearerToken();
  if (!token) return;
  try {
    const res = await fetch('/api/admin/udhar-reminders/state', {
      credentials: 'include',
      headers: getAdminPortalHeaders(),
    });
    if (!res.ok) return;
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      history?: UdharReminderHistoryItem[];
      serverLedgerFlags?: Array<{
        id: string;
        reminder5DaysSent?: boolean;
        reminder5DaysSentAt?: string;
        overdue1MonthSent?: boolean;
        overdue1MonthSentAt?: string;
      }>;
    } | null;
    if (!data?.ok) return;

    const historyRows = Array.isArray(data.history) ? data.history : [];
    const flagMap = new Map((data.serverLedgerFlags || []).map((f) => [f.id, f]));
    if (historyRows.length === 0 && flagMap.size === 0) return;

    updateSuperAdminState((prev) => {
      const existingIds = new Set((prev.udharReminderHistory || []).map((h) => h.id));
      const newHistory = historyRows.filter((h) => !existingIds.has(h.id));
      const mergedLedger = (prev.creditUdharLedger || []).map((entry) => {
        const srv = flagMap.get(entry.id);
        if (!srv) return entry;
        return {
          ...entry,
          reminder5DaysSent: Boolean(entry.reminder5DaysSent || srv.reminder5DaysSent),
          reminder5DaysSentAt: entry.reminder5DaysSentAt || srv.reminder5DaysSentAt,
          overdue1MonthSent: Boolean(entry.overdue1MonthSent || srv.overdue1MonthSent),
          overdue1MonthSentAt: entry.overdue1MonthSentAt || srv.overdue1MonthSentAt,
        };
      });
      return {
        ...prev,
        creditUdharLedger: mergedLedger,
        udharReminderHistory: [...newHistory, ...(prev.udharReminderHistory || [])].slice(0, 500),
      };
    });
  } catch {
    // ignore offline errors
  }
}

export async function runUdharReminderDispatchCycle(options?: {
  forceManual?: boolean;
  targetEntryId?: string;
  targetType?: '5_days_before' | '1_month_overdue';
}): Promise<{ sentCount: number; skippedReason?: string }> {
  if (udharDispatchInFlight) return { sentCount: 0, skippedReason: 'busy' };
  udharDispatchInFlight = true;
  try {
    const state = getSuperAdminState();
    const settings = state.udharReminderSettings || { enabled: true, reminderHour: 10, reminderMinute: 0 };
    const forceManual = Boolean(options?.forceManual);

    if (!forceManual && !settings.enabled) {
      return { sentCount: 0, skippedReason: 'disabled' };
    }

    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const targetMinutes = (settings.reminderHour ?? 10) * 60 + (settings.reminderMinute ?? 0);
    if (!forceManual && nowMinutes < targetMinutes) {
      return { sentCount: 0, skippedReason: 'before_schedule_time' };
    }

    const nowMs = now.getTime();
    const todayLocalIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const tasks: Array<{
      entry: CreditUdharEntry;
      reminderType: '5_days_before' | '1_month_overdue';
      message: string;
      amountText: string;
      cat: { id: UdharServiceCategory; label: string };
    }> = [];

    for (const entry of state.creditUdharLedger || []) {
      if (options?.targetEntryId && entry.id !== options.targetEntryId) continue;
      // Never send reminders after Mark Paid, Stop, Cancel, or 0 remaining
      if (isCreditUdharInactive(entry)) continue;

      const cat = resolveUdharCategory(entry);
      const is1m = isCreditUdharOneMonthDue(entry, nowMs);
      const is5d = isCreditUdharFiveDaysDue(entry, nowMs);

      if (options?.targetEntryId && options?.targetType) {
        if (options.targetType === '5_days_before' && !entry.reminder5DaysSent) {
          tasks.push({
            entry,
            reminderType: '5_days_before',
            message: formatUdharReminderMessage(entry, '5_days_before'),
            amountText: formatUdharReminderAmount(entry),
            cat,
          });
        } else if (options.targetType === '1_month_overdue' && !entry.overdue1MonthSent) {
          tasks.push({
            entry,
            reminderType: '1_month_overdue',
            message: formatUdharReminderMessage(entry, '1_month_overdue'),
            amountText: formatUdharReminderAmount(entry),
            cat,
          });
        }
        continue;
      }

      if (is5d && !entry.reminder5DaysSent) {
        tasks.push({
          entry,
          reminderType: '5_days_before',
          message: formatUdharReminderMessage(entry, '5_days_before'),
          amountText: formatUdharReminderAmount(entry),
          cat,
        });
      }
      if (is1m && !entry.overdue1MonthSent) {
        tasks.push({
          entry,
          reminderType: '1_month_overdue',
          message: formatUdharReminderMessage(entry, '1_month_overdue'),
          amountText: formatUdharReminderAmount(entry),
          cat,
        });
      }
    }

    if (tasks.length === 0) {
      if (!forceManual && settings.lastAutoRunDate !== todayLocalIso) {
        updateSuperAdminState((prev) => ({
          ...prev,
          udharReminderSettings: { ...prev.udharReminderSettings, lastAutoRunDate: todayLocalIso },
        }));
      }
      return { sentCount: 0 };
    }

    // Attempt backend delivery (App Notification DB + Twilio SMS + WhatsApp Cloud API if configured)
    let serverResults: Record<
      string,
      { smsSent?: boolean; whatsappSent?: boolean; smsStatus?: string; whatsappStatus?: string }
    > = {};
    const token = getAdminPortalBearerToken();
    if (token) {
      try {
        const res = await fetch('/api/admin/udhar-reminders/send', {
          method: 'POST',
          credentials: 'include',
          headers: {
            ...getAdminPortalHeaders(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            triggerMode: forceManual ? 'manual' : 'auto_10am',
            items: tasks.map((t) => ({
              udharId: t.entry.id,
              accountType: t.entry.accountType,
              accountId: t.entry.accountId,
              recipientName: t.entry.fullName,
              mobile: t.entry.mobile,
              serviceId: t.cat.id,
              serviceLabel: t.cat.label,
              countryCode: t.entry.countryCode,
              reminderType: t.reminderType,
              amountText: t.amountText,
              dueDate: t.entry.dueDate,
              message: t.message,
            })),
          }),
        });
        if (res.ok) {
          const data = (await res.json().catch(() => null)) as {
            results?: Array<{
              udharId: string;
              reminderType: string;
              smsSent?: boolean;
              whatsappSent?: boolean;
              smsStatus?: string;
              whatsappStatus?: string;
            }>;
          } | null;
          if (Array.isArray(data?.results)) {
            data.results.forEach((r) => {
              serverResults[`${r.udharId}:${r.reminderType}`] = r;
            });
          }
        }
      } catch {
        // Offline / local fallback continues below
      }
    }

    const sentAtIso = new Date().toISOString();
    const sentDisplayTime = new Date().toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    const historyToAdd: UdharReminderHistoryItem[] = tasks.map((t, idx) => {
      const srv = serverResults[`${t.entry.id}:${t.reminderType}`];
      return {
        id: `udhar-rem-${Date.now()}-${idx}-${t.entry.id.slice(-4)}`,
        udharId: t.entry.id,
        accountType: t.entry.accountType,
        accountId: t.entry.accountId,
        recipientName: t.entry.fullName,
        mobile: t.entry.mobile,
        serviceId: t.cat.id,
        serviceLabel: t.cat.label,
        countryCode: t.entry.countryCode,
        reminderType: t.reminderType,
        amountText: t.amountText,
        dueDate: t.entry.dueDate,
        message: t.message,
        channels: {
          appNotification: true,
          sms: Boolean(srv?.smsSent),
          whatsapp: Boolean(srv?.whatsappSent),
        },
        smsStatus: srv?.smsStatus || (srv?.smsSent ? 'Sent via SMS' : 'App Notif Sent (SMS Gateway Not Configured)'),
        whatsappStatus:
          srv?.whatsappStatus || (srv?.whatsappSent ? 'Sent via WhatsApp' : 'App Notif Sent (WhatsApp Not Configured)'),
        triggerMode: forceManual ? 'manual' : 'auto_10am',
        sentAt: sentAtIso,
      };
    });

    const pushCampaignsToAdd: PushCampaign[] = tasks.map((t, idx) => ({
      id: `push-udhar-${Date.now()}-${idx}`,
      countryCode: t.entry.countryCode,
      title:
        t.reminderType === '5_days_before'
          ? `Credit / Udhar Reminder (5 Days Left) — ${t.entry.fullName}`
          : `1 Month Udhar Overdue Alert — ${t.entry.fullName}`,
      message: t.message,
      targetType: 'Service',
      targetValue: `${t.entry.accountType === 'partner' ? 'Partner' : 'Customer'} · ${t.cat.label}`,
      sentAt: sentDisplayTime,
    }));

    const sent5dIds = new Set(tasks.filter((t) => t.reminderType === '5_days_before').map((t) => t.entry.id));
    const sent1mIds = new Set(tasks.filter((t) => t.reminderType === '1_month_overdue').map((t) => t.entry.id));

    const updatedState = updateSuperAdminState((prev) => ({
      ...prev,
      creditUdharLedger: (prev.creditUdharLedger || []).map((entry) => {
        if (!sent5dIds.has(entry.id) && !sent1mIds.has(entry.id)) return entry;
        return {
          ...entry,
          ...(sent5dIds.has(entry.id) ? { reminder5DaysSent: true, reminder5DaysSentAt: sentAtIso } : {}),
          ...(sent1mIds.has(entry.id) ? { overdue1MonthSent: true, overdue1MonthSentAt: sentAtIso } : {}),
        };
      }),
      udharReminderSettings: {
        ...prev.udharReminderSettings,
        ...(!forceManual ? { lastAutoRunDate: todayLocalIso } : {}),
      },
      udharReminderHistory: [...historyToAdd, ...(prev.udharReminderHistory || [])].slice(0, 500),
      notifications: [...pushCampaignsToAdd, ...(prev.notifications || [])].slice(0, 200),
    }));

    void syncUdharStateToServer(updatedState);
    return { sentCount: tasks.length };
  } finally {
    udharDispatchInFlight = false;
  }
}

export function getPartnerCommissionConfig(
  partnerId: string,
  panel?: SuperAdminPanelState
): PartnerCommissionConfig | null {
  const s = panel ?? getSuperAdminState();
  const cfg = s.partnerCommissions?.[partnerId];
  if (cfg) return cfg;
  const prov = s.providers.find((p) => p.id === partnerId);
  if (
    prov &&
    (typeof prov.commissionPct === 'number' ||
      typeof prov.commissionFixedAmount === 'number' ||
      (prov.commissionHistory && prov.commissionHistory.length > 0))
  ) {
    return {
      partnerId,
      commissionPct: Number(prov.commissionPct ?? 0),
      commissionFixedAmount: Number(prov.commissionFixedAmount ?? 0),
      updatedAt: prov.commissionHistory?.[0]?.updatedAt || '',
      updatedAtIso: prov.commissionHistory?.[0]?.updatedAtIso || '',
      updatedBy: prov.commissionHistory?.[0]?.updatedBy || 'Admin',
      note: prov.commissionHistory?.[0]?.note,
      history: prov.commissionHistory || [],
    };
  }
  return null;
}

export function savePartnerCommissionFromAdmin(params: {
  partnerId: string;
  commissionPct: number;
  commissionFixedAmount: number;
  note?: string;
  updatedBy?: string;
  baseProvider?: AdminProviderRecord;
}): SuperAdminPanelState {
  const cleanPct = Number(
    Math.min(100, Math.max(0, Number.isFinite(params.commissionPct) ? params.commissionPct : 0)).toFixed(2)
  );
  const cleanFixed = Number(
    Math.max(0, Number.isFinite(params.commissionFixedAmount) ? params.commissionFixedAmount : 0).toFixed(2)
  );
  const nowIso = new Date().toISOString();
  const nowDisplay = new Date().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const actor = (params.updatedBy || '').trim() || 'Super Admin';
  const cleanNote = (params.note || '').trim();

  return updateSuperAdminState((prev) => {
    const existingCfg = prev.partnerCommissions?.[params.partnerId];
    const existingProv = prev.providers.find((p) => p.id === params.partnerId);
    const prevPct = Number(existingCfg?.commissionPct ?? existingProv?.commissionPct ?? 0);
    const prevFixed = Number(
      existingCfg?.commissionFixedAmount ?? existingProv?.commissionFixedAmount ?? 0
    );
    const prevHistory =
      existingCfg?.history || existingProv?.commissionHistory || [];

    const entry: PartnerCommissionHistoryEntry = {
      id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      partnerId: params.partnerId,
      commissionPct: cleanPct,
      commissionFixedAmount: cleanFixed,
      previousPct: prevPct,
      previousFixedAmount: prevFixed,
      ...(cleanNote ? { note: cleanNote } : {}),
      updatedBy: actor,
      updatedAt: nowDisplay,
      updatedAtIso: nowIso,
    };

    const nextHistory = [entry, ...prevHistory].slice(0, 100);
    const nextCfg: PartnerCommissionConfig = {
      partnerId: params.partnerId,
      commissionPct: cleanPct,
      commissionFixedAmount: cleanFixed,
      updatedAt: nowDisplay,
      updatedAtIso: nowIso,
      updatedBy: actor,
      ...(cleanNote ? { note: cleanNote } : {}),
      history: nextHistory,
    };

    const provExists = prev.providers.some((p) => p.id === params.partnerId);
    const nextProviders = provExists
      ? prev.providers.map((p) =>
          p.id === params.partnerId
            ? {
                ...p,
                commissionPct: cleanPct,
                commissionFixedAmount: cleanFixed,
                commissionHistory: nextHistory,
              }
            : p
        )
      : params.baseProvider
        ? [
            ...prev.providers,
            {
              ...params.baseProvider,
              commissionPct: cleanPct,
              commissionFixedAmount: cleanFixed,
              commissionHistory: nextHistory,
            },
          ]
        : prev.providers;

    return {
      ...prev,
      providers: nextProviders,
      partnerCommissions: {
        ...(prev.partnerCommissions || {}),
        [params.partnerId]: nextCfg,
      },
    };
  });
}

export type AdminPaymentPrepMode = 'TEST' | 'LIVE';
export type AdminPayoutPrepSchedule = 'manual' | 'daily' | 'weekly';
export type PaymentBusinessCountryCode = 'AE' | 'PK';

export type PaymentGatewayProviderId =
  | 'stripe_ae'
  | 'paytabs_ae'
  | 'network_ae'
  | 'paymob_pk'
  | 'safepay_pk';

export type CountryPayoutRailId =
  | 'UAE_IBAN'
  | 'STRIPE_CONNECT_AE'
  | 'PAYMOB_SPLIT_PK'
  | 'PK_IBAN_RAAST'
  | 'JAZZCASH_EASYPAISA_BULK'
  | 'PAYONEER_CROSS_BORDER';

export interface CountryPaymentPrepProfile {
  countryCode: PaymentBusinessCountryCode;
  countryName: string;
  countryFlag: string;
  businessEntityName: string;
  registrationTypeLabel: string;
  primaryCurrency: 'AED' | 'PKR';
  supportedCurrencies: string[];
  selectedProvider: PaymentGatewayProviderId;
  secondaryProvider?: PaymentGatewayProviderId;
  gatewayStatus: 'Not Connected';
  paymentMode: AdminPaymentPrepMode;
  onlinePaymentEnabled: boolean;
  cashOnDeliveryActive: true;
  internationalCardsEnabled: boolean;
  enabledCustomerMethods: {
    cod: true;
    cards: boolean;
    jazzcash: boolean;
    easypaisa: boolean;
    raastBank: boolean;
    applePay: boolean;
  };
  commissionPct: number;
  payoutSchedule: AdminPayoutPrepSchedule;
  minPayoutAmount: number;
  payoutHoldHours: number;
  payoutRail: CountryPayoutRailId;
  autoDeductCashCommission: boolean;
  updatedAt?: string;
}

export interface AdminPaymentPrepSettings {
  selectedCountryCode: PaymentBusinessCountryCode;
  paymentMode: AdminPaymentPrepMode;
  stripeStatus: 'Not Connected';
  onlinePaymentEnabled: boolean;
  commissionPct: number;
  payoutSchedule: AdminPayoutPrepSchedule;
  minPayoutAmount: number;
  payoutHoldHours: number;
  autoDeductCashCommission: boolean;
  countries: Record<PaymentBusinessCountryCode, CountryPaymentPrepProfile>;
  updatedAt?: string;
}

const ADMIN_PAYMENT_PREP_STORAGE_KEY = 'sc_admin_payment_settings_prep_v1';
const ADMIN_PAYMENT_PREP_EVENT = 'sc-payment-settings-prep-updated';

export const DEFAULT_UAE_PAYMENT_PROFILE: CountryPaymentPrepProfile = {
  countryCode: 'AE',
  countryName: 'UAE',
  countryFlag: '🇦🇪',
  businessEntityName: 'Smart Choice International LLC (UAE)',
  registrationTypeLabel: 'UAE Trade License / Corporate AED Bank',
  primaryCurrency: 'AED',
  supportedCurrencies: ['AED', 'USD', 'EUR', 'GBP'],
  selectedProvider: 'stripe_ae',
  secondaryProvider: 'paytabs_ae',
  gatewayStatus: 'Not Connected',
  paymentMode: 'TEST',
  onlinePaymentEnabled: false,
  cashOnDeliveryActive: true,
  internationalCardsEnabled: true,
  enabledCustomerMethods: {
    cod: true,
    cards: true,
    jazzcash: false,
    easypaisa: false,
    raastBank: false,
    applePay: true,
  },
  commissionPct: 15,
  payoutSchedule: 'weekly',
  minPayoutAmount: 100,
  payoutHoldHours: 24,
  payoutRail: 'UAE_IBAN',
  autoDeductCashCommission: true,
};

export const DEFAULT_PAKISTAN_PAYMENT_PROFILE: CountryPaymentPrepProfile = {
  countryCode: 'PK',
  countryName: 'Pakistan',
  countryFlag: '🇵🇰',
  businessEntityName: 'Smart Choice Services Pakistan',
  registrationTypeLabel: 'Registered PK Business (NTN / SECP) + PKR Bank',
  primaryCurrency: 'PKR',
  supportedCurrencies: ['PKR', 'USD', 'GBP', 'EUR'],
  selectedProvider: 'paymob_pk',
  secondaryProvider: 'safepay_pk',
  gatewayStatus: 'Not Connected',
  paymentMode: 'TEST',
  onlinePaymentEnabled: false,
  cashOnDeliveryActive: true,
  internationalCardsEnabled: true,
  enabledCustomerMethods: {
    cod: true,
    cards: true,
    jazzcash: true,
    easypaisa: true,
    raastBank: true,
    applePay: false,
  },
  commissionPct: 15,
  payoutSchedule: 'weekly',
  minPayoutAmount: 1000,
  payoutHoldHours: 24,
  payoutRail: 'PAYMOB_SPLIT_PK',
  autoDeductCashCommission: true,
};

export const DEFAULT_ADMIN_PAYMENT_PREP_SETTINGS: AdminPaymentPrepSettings = {
  selectedCountryCode: 'PK',
  paymentMode: 'TEST',
  stripeStatus: 'Not Connected',
  onlinePaymentEnabled: false,
  commissionPct: 15,
  payoutSchedule: 'weekly',
  minPayoutAmount: 1000,
  payoutHoldHours: 24,
  autoDeductCashCommission: true,
  countries: {
    AE: { ...DEFAULT_UAE_PAYMENT_PROFILE },
    PK: { ...DEFAULT_PAKISTAN_PAYMENT_PROFILE },
  },
};

function normalizeCountryProfile(
  code: PaymentBusinessCountryCode,
  raw?: Partial<CountryPaymentPrepProfile> | null
): CountryPaymentPrepProfile {
  const base =
    code === 'PK' ? DEFAULT_PAKISTAN_PAYMENT_PROFILE : DEFAULT_UAE_PAYMENT_PROFILE;
  const mode: AdminPaymentPrepMode = raw?.paymentMode === 'LIVE' ? 'LIVE' : 'TEST';
  const parsedCommission = Number(raw?.commissionPct);
  const commissionPct = Number.isFinite(parsedCommission)
    ? Math.min(100, Math.max(0, Number(parsedCommission.toFixed(2))))
    : base.commissionPct;
  const parsedMinPayout = Number(raw?.minPayoutAmount);
  const minPayoutAmount = Number.isFinite(parsedMinPayout)
    ? Math.max(0, Number(parsedMinPayout.toFixed(2)))
    : base.minPayoutAmount;
  const parsedHoldHours = Number(raw?.payoutHoldHours);
  const payoutHoldHours = Number.isFinite(parsedHoldHours)
    ? Math.max(0, Math.round(parsedHoldHours))
    : base.payoutHoldHours;
  const schedule: AdminPayoutPrepSchedule =
    raw?.payoutSchedule === 'manual' ||
    raw?.payoutSchedule === 'daily' ||
    raw?.payoutSchedule === 'weekly'
      ? raw.payoutSchedule
      : base.payoutSchedule;

  const validProvidersForCountry: PaymentGatewayProviderId[] =
    code === 'PK'
      ? ['paymob_pk', 'safepay_pk']
      : ['stripe_ae', 'paytabs_ae', 'network_ae'];
  const selectedProvider = validProvidersForCountry.includes(
    raw?.selectedProvider as PaymentGatewayProviderId
  )
    ? (raw?.selectedProvider as PaymentGatewayProviderId)
    : base.selectedProvider;

  const validRailsForCountry: CountryPayoutRailId[] =
    code === 'PK'
      ? [
          'PAYMOB_SPLIT_PK',
          'PK_IBAN_RAAST',
          'JAZZCASH_EASYPAISA_BULK',
          'PAYONEER_CROSS_BORDER',
        ]
      : ['UAE_IBAN', 'STRIPE_CONNECT_AE'];
  const payoutRail = validRailsForCountry.includes(raw?.payoutRail as CountryPayoutRailId)
    ? (raw?.payoutRail as CountryPayoutRailId)
    : base.payoutRail;

  const rawCurrencies = Array.isArray(raw?.supportedCurrencies)
    ? raw.supportedCurrencies.map((c) => String(c).trim().toUpperCase()).filter(Boolean)
    : base.supportedCurrencies;
  const supportedCurrencies = Array.from(new Set([base.primaryCurrency, ...rawCurrencies]));

  const rawMethods = raw?.enabledCustomerMethods;

  return {
    countryCode: code,
    countryName: base.countryName,
    countryFlag: base.countryFlag,
    businessEntityName:
      typeof raw?.businessEntityName === 'string' && raw.businessEntityName.trim()
        ? raw.businessEntityName.trim().slice(0, 120)
        : base.businessEntityName,
    registrationTypeLabel:
      typeof raw?.registrationTypeLabel === 'string' && raw.registrationTypeLabel.trim()
        ? raw.registrationTypeLabel.trim().slice(0, 120)
        : base.registrationTypeLabel,
    primaryCurrency: base.primaryCurrency,
    supportedCurrencies,
    selectedProvider,
    secondaryProvider:
      code === 'PK'
        ? selectedProvider === 'paymob_pk'
          ? 'safepay_pk'
          : 'paymob_pk'
        : 'paytabs_ae',
    gatewayStatus: 'Not Connected',
    paymentMode: mode,
    onlinePaymentEnabled: Boolean(raw?.onlinePaymentEnabled ?? false),
    cashOnDeliveryActive: true,
    internationalCardsEnabled:
      typeof raw?.internationalCardsEnabled === 'boolean'
        ? raw.internationalCardsEnabled
        : base.internationalCardsEnabled,
    enabledCustomerMethods: {
      cod: true,
      cards:
        typeof rawMethods?.cards === 'boolean'
          ? rawMethods.cards
          : base.enabledCustomerMethods.cards,
      jazzcash:
        code === 'PK'
          ? typeof rawMethods?.jazzcash === 'boolean'
            ? rawMethods.jazzcash
            : base.enabledCustomerMethods.jazzcash
          : false,
      easypaisa:
        code === 'PK'
          ? typeof rawMethods?.easypaisa === 'boolean'
            ? rawMethods.easypaisa
            : base.enabledCustomerMethods.easypaisa
          : false,
      raastBank:
        code === 'PK'
          ? typeof rawMethods?.raastBank === 'boolean'
            ? rawMethods.raastBank
            : base.enabledCustomerMethods.raastBank
          : false,
      applePay:
        code === 'AE'
          ? typeof rawMethods?.applePay === 'boolean'
            ? rawMethods.applePay
            : base.enabledCustomerMethods.applePay
          : false,
    },
    commissionPct,
    payoutSchedule: schedule,
    minPayoutAmount,
    payoutHoldHours,
    payoutRail,
    autoDeductCashCommission:
      typeof raw?.autoDeductCashCommission === 'boolean'
        ? raw.autoDeductCashCommission
        : base.autoDeductCashCommission,
    ...(raw?.updatedAt ? { updatedAt: String(raw.updatedAt) } : {}),
  };
}

function normalizeAdminPaymentPrepSettings(
  raw?: Partial<AdminPaymentPrepSettings> | null
): AdminPaymentPrepSettings {
  const selectedCountryCode: PaymentBusinessCountryCode =
    raw?.selectedCountryCode === 'AE' ? 'AE' : 'PK';

  const aeProfile = normalizeCountryProfile('AE', raw?.countries?.AE);
  const pkProfile = normalizeCountryProfile('PK', raw?.countries?.PK);
  const activeProfile = selectedCountryCode === 'AE' ? aeProfile : pkProfile;

  return {
    selectedCountryCode,
    paymentMode: activeProfile.paymentMode,
    stripeStatus: 'Not Connected',
    onlinePaymentEnabled: activeProfile.onlinePaymentEnabled,
    commissionPct: activeProfile.commissionPct,
    payoutSchedule: activeProfile.payoutSchedule,
    minPayoutAmount: activeProfile.minPayoutAmount,
    payoutHoldHours: activeProfile.payoutHoldHours,
    autoDeductCashCommission: activeProfile.autoDeductCashCommission,
    countries: {
      AE: aeProfile,
      PK: pkProfile,
    },
    ...(raw?.updatedAt ? { updatedAt: String(raw.updatedAt) } : {}),
  };
}

export function getAdminPaymentPrepSettings(): AdminPaymentPrepSettings {
  try {
    const raw = localStorage.getItem(ADMIN_PAYMENT_PREP_STORAGE_KEY);
    if (!raw) return normalizeAdminPaymentPrepSettings(DEFAULT_ADMIN_PAYMENT_PREP_SETTINGS);
    const parsed = JSON.parse(raw) as Partial<AdminPaymentPrepSettings>;
    return normalizeAdminPaymentPrepSettings(parsed);
  } catch {
    return normalizeAdminPaymentPrepSettings(DEFAULT_ADMIN_PAYMENT_PREP_SETTINGS);
  }
}

export function saveAdminPaymentPrepSettings(
  next: Partial<AdminPaymentPrepSettings>
): AdminPaymentPrepSettings {
  const current = getAdminPaymentPrepSettings();
  const stamp = new Date().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const merged = normalizeAdminPaymentPrepSettings({
    ...current,
    ...next,
    stripeStatus: 'Not Connected',
    countries: {
      AE: {
        ...current.countries.AE,
        ...(next.countries?.AE || {}),
      },
      PK: {
        ...current.countries.PK,
        ...(next.countries?.PK || {}),
      },
    },
    updatedAt: stamp,
  });
  try {
    localStorage.setItem(ADMIN_PAYMENT_PREP_STORAGE_KEY, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent(ADMIN_PAYMENT_PREP_EVENT));
  } catch {
    // ignore storage errors
  }
  return merged;
}

export function saveCountryPaymentPrepProfile(
  countryCode: PaymentBusinessCountryCode,
  patch: Partial<CountryPaymentPrepProfile>
): AdminPaymentPrepSettings {
  const current = getAdminPaymentPrepSettings();
  const stamp = new Date().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  return saveAdminPaymentPrepSettings({
    selectedCountryCode: countryCode,
    countries: {
      ...current.countries,
      [countryCode]: {
        ...current.countries[countryCode],
        ...patch,
        cashOnDeliveryActive: true,
        gatewayStatus: 'Not Connected',
        updatedAt: stamp,
      },
    },
  });
}

export function resetAdminPaymentPrepSettings(): AdminPaymentPrepSettings {
  const fresh = normalizeAdminPaymentPrepSettings({
    ...DEFAULT_ADMIN_PAYMENT_PREP_SETTINGS,
  });
  try {
    localStorage.setItem(ADMIN_PAYMENT_PREP_STORAGE_KEY, JSON.stringify(fresh));
    window.dispatchEvent(new CustomEvent(ADMIN_PAYMENT_PREP_EVENT));
  } catch {
    // ignore
  }
  return fresh;
}

export function useAdminPaymentPrepSettings(): [
  AdminPaymentPrepSettings,
  (patch: Partial<AdminPaymentPrepSettings>) => AdminPaymentPrepSettings,
  (
    countryCode: PaymentBusinessCountryCode,
    patch: Partial<CountryPaymentPrepProfile>
  ) => AdminPaymentPrepSettings,
  () => AdminPaymentPrepSettings,
] {
  const [settings, setSettings] = useState<AdminPaymentPrepSettings>(() =>
    getAdminPaymentPrepSettings()
  );

  useEffect(() => {
    const sync = () => setSettings(getAdminPaymentPrepSettings());
    window.addEventListener(ADMIN_PAYMENT_PREP_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(ADMIN_PAYMENT_PREP_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const update = (patch: Partial<AdminPaymentPrepSettings>) => {
    const saved = saveAdminPaymentPrepSettings(patch);
    setSettings(saved);
    return saved;
  };

  const updateCountry = (
    countryCode: PaymentBusinessCountryCode,
    patch: Partial<CountryPaymentPrepProfile>
  ) => {
    const saved = saveCountryPaymentPrepProfile(countryCode, patch);
    setSettings(saved);
    return saved;
  };

  const reset = () => {
    const fresh = resetAdminPaymentPrepSettings();
    setSettings(fresh);
    return fresh;
  };

  return [settings, update, updateCountry, reset];
}

export interface BalanceVisibilityControl {
  showPartnerBalance: boolean;
  showCustomerBalance: boolean;
  showCompanyBalance: boolean;
  updatedAt?: string;
}

export const BALANCE_VISIBILITY_STORAGE_KEY = 'sc_admin_balance_visibility_v1';
export const BALANCE_VISIBILITY_EVENT = 'sc-balance-visibility-updated';

const DEFAULT_BALANCE_VISIBILITY_CONTROL: BalanceVisibilityControl = {
  showPartnerBalance: true,
  showCustomerBalance: true,
  showCompanyBalance: true,
};

export function getBalanceVisibilityControl(): BalanceVisibilityControl {
  try {
    if (typeof window === 'undefined') return DEFAULT_BALANCE_VISIBILITY_CONTROL;
    const raw = window.localStorage.getItem(BALANCE_VISIBILITY_STORAGE_KEY);
    if (!raw) return DEFAULT_BALANCE_VISIBILITY_CONTROL;
    const parsed = JSON.parse(raw) as Partial<BalanceVisibilityControl>;
    return {
      showPartnerBalance:
        typeof parsed.showPartnerBalance === 'boolean' ? parsed.showPartnerBalance : true,
      showCustomerBalance:
        typeof parsed.showCustomerBalance === 'boolean' ? parsed.showCustomerBalance : true,
      showCompanyBalance:
        typeof parsed.showCompanyBalance === 'boolean' ? parsed.showCompanyBalance : true,
      ...(parsed.updatedAt ? { updatedAt: String(parsed.updatedAt) } : {}),
    };
  } catch {
    return DEFAULT_BALANCE_VISIBILITY_CONTROL;
  }
}

export function setBalanceVisibilityControl(
  patch: Partial<BalanceVisibilityControl>,
  options?: { syncServer?: boolean }
): BalanceVisibilityControl {
  const current = getBalanceVisibilityControl();
  const next: BalanceVisibilityControl = {
    showPartnerBalance:
      typeof patch.showPartnerBalance === 'boolean'
        ? patch.showPartnerBalance
        : current.showPartnerBalance,
    showCustomerBalance:
      typeof patch.showCustomerBalance === 'boolean'
        ? patch.showCustomerBalance
        : current.showCustomerBalance,
    showCompanyBalance:
      typeof patch.showCompanyBalance === 'boolean'
        ? patch.showCompanyBalance
        : current.showCompanyBalance,
    updatedAt:
      patch.updatedAt ||
      new Date().toLocaleString([], {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
  };
  try {
    window.localStorage.setItem(BALANCE_VISIBILITY_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(BALANCE_VISIBILITY_EVENT, { detail: next }));
  } catch {
    // ignore storage errors
  }

  if (options?.syncServer !== false && typeof fetch !== 'undefined') {
    void fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        masterConfig: {
          balanceVisibility: next,
        },
      }),
    }).catch(() => {
      // keep local value if offline
    });
  }

  return next;
}

export async function hydrateBalanceVisibilityFromServer(): Promise<BalanceVisibilityControl> {
  try {
    const data = (await fetchSharedBootstrapData()) as {
      masterConfig?: {
        balanceVisibility?: Partial<BalanceVisibilityControl>;
      };
    } | null;
    const srv = data?.masterConfig?.balanceVisibility;
    if (srv && typeof srv === 'object') {
      return setBalanceVisibilityControl(
        {
          ...(typeof srv.showPartnerBalance === 'boolean'
            ? { showPartnerBalance: srv.showPartnerBalance }
            : {}),
          ...(typeof srv.showCustomerBalance === 'boolean'
            ? { showCustomerBalance: srv.showCustomerBalance }
            : {}),
          ...(typeof srv.showCompanyBalance === 'boolean'
            ? { showCompanyBalance: srv.showCompanyBalance }
            : {}),
          ...(srv.updatedAt ? { updatedAt: String(srv.updatedAt) } : {}),
        },
        { syncServer: false }
      );
    }
  } catch {
    // ignore offline errors
  }
  return getBalanceVisibilityControl();
}

export function useBalanceVisibilityControl(): BalanceVisibilityControl {
  const [control, setControl] = useState<BalanceVisibilityControl>(() =>
    getBalanceVisibilityControl()
  );

  useEffect(() => {
    const sync = () => setControl(getBalanceVisibilityControl());
    window.addEventListener(BALANCE_VISIBILITY_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BALANCE_VISIBILITY_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return control;
}
