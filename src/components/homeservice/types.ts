export type ScreenId =
  | 'overview'
  | 'bookings'
  | 'applications'
  | 'partners'
  | 'payouts'
  | 'ads'
  | 'countries'
  | 'manage-home-services'
  | 'hs-commission'
  | 'others-requests';

export type BookingStatus =
  | 'Pending'
  | 'Scheduled'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

export type PartnerAvailability = 'Online' | 'Busy' | 'Offline' | 'Suspended';

export type PreferredPayMethod =
  | 'visa'
  | 'apple'
  | 'cash'
  | 'wallet'
  | 'company_bank'
  | 'company_mobile'
  | 'company_global';

export type AppTab = 'home' | 'bookings' | 'messages' | 'profile';

export type MobileHomeTab =
  | 'home'
  | 'requests'
  | 'messages'
  | 'saved'
  | 'profile'
  | 'grab-order'
  | 'order-list'
  | 'bonus';

export type MobileViewMode = 'app' | 'book' | 'countries' | 'join-pro';

export interface TeamMember {
  id: string;
  name: string;
  phone: string;
  trade: string;
}

export interface PartnerApplication {
  id: number;
  fullName: string;
  initials: string;
  avatarUrl?: string;
  phone: string;
  category: string;
  experienceYears: number;
  emiratesId: string;
  emiratesIdDocUrl?: string;
  certificateDocUrl?: string;
  workPhotoUrl?: string;
  equipment?: string[];
  serviceArea?: string;
  isCompany?: boolean;
  companyName?: string;
  companyPhone?: string;
  companyAddress?: string;
  tradeLicenseNumber?: string;
  teamMembers?: TeamMember[];
  bankName: string;
  ibanMask: string;
  mobileMoney?: string;
  internationalPayment?: string;
  preferredPaymentMethod?: string;
  city: string;
  country: string;
  status: 'Pending Review' | 'Approved · Login Active' | 'Rejected';
  rejectionReason?: string;
}

export interface AppealItem {
  id: string;
  flag: string;
  partnerName: string;
  trade: string;
  city: string;
  summary: string;
  status: string;
}

export interface CustomerRecord {
  id: string;
  initials: string;
  avatarColor: 'primary' | 'accent' | 'neutral' | string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  residencyType?: string;
  flag: string;
  countryPhoneCode: string;
  city: string;
  area: string;
  online: boolean;
  lastActiveLabel: string;
  registeredAt: string;
  bookingsCount: number;
  totalPaidLabel: string;
  disputesCount: number;
  photosCount: number;
  status: string;
}

export interface ActivityLogItem {
  id: string;
  flag: string;
  actor: string;
  description: string;
  timestampLabel: string;
  tone: 'primary' | 'muted' | 'success' | 'warning' | 'danger';
}

export interface SmartPartner {
  id: string;
  name: string;
  trade: string;
  countryIso?: string;
  city: string;
  serviceArea?: string;
  avatarUrl?: string;
  workPhotoUrl?: string;
  emiratesIdDocUrl?: string;
  certificateDocUrl?: string;
  rating: number;
  completedJobs: number;
  walletBalanceAed: number;
  availability: PartnerAvailability;
  phone: string;
  email?: string;
  address?: string;
  skills?: string[];
  equipment?: string[];
  experienceYears?: number;
  joinedDate?: string;
  isCompany?: boolean;
  companyName?: string;
  companyPhone?: string;
  companyAddress?: string;
  tradeLicenseNumber?: string;
  teamMembers?: TeamMember[];
  createdAt?: string;
  approvedAt?: string;
  featuredUntil?: string;
}

export interface BookingItem {
  id: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerPhoto?: string;
  area: string;
  customerLat?: number;
  customerLng?: number;
  hasUserPinnedLocation?: boolean;
  service: string;
  subService?: string;
  description?: string;
  issuePhotoUrl?: string;
  scheduledDate: string;
  scheduledTime: string;
  bookingType?: 'instant' | 'schedule' | string;
  partnerId?: string | null;
  partnerName: string | null;
  companyName?: string | null;
  partnerPhone?: string | null;
  partnerPhoto?: string | null;
  countryIso?: string;
  paymentMethod?: string;
  cashPaid?: boolean;
  amountAed: number;
  promoCode: string | null;
  status: BookingStatus;
  urgent?: boolean;
  deliveryOtp?: string;
  refundedToWallet?: boolean;
  rejectedPartnerIds?: string[];
  acceptDeadlineIso?: string;
  lastDispatchedAtIso?: string;
}

export interface AdBanner {
  id: number;
  title: string;
  offerCode: string;
  service: string;
  startDate: string;
  endDate: string;
  imageUrl: string;
  active: boolean;
}

export interface TransactionRecord {
  id: string;
  moduleAndMethod: string;
  currency: string;
  customerPaid: number;
  commissionAmount: number;
  commissionLabel: string;
  partnerPayout: number;
  status:
    | 'Payout Successful'
    | 'Payout Pending'
    | 'Commission Calculated'
    | 'Refund Processing'
    | string;
  controlLabel?: string;
}

export interface CountryManager {
  id: string;
  name: string;
  role: string;
  assignedRegions: string;
  permissionsSummary: string;
  commissionAccess: boolean;
}

export interface ZoneArea {
  id: string;
  countryIso?: string;
  area: string;
  city: string;
  km: number;
  partners: number;
  active: boolean;
}

export interface PartnerZoneAssignment {
  id: string;
  initials: string;
  name: string;
  trade: string;
  zone: string;
  km: number;
  busy?: boolean;
  assigned: boolean;
}

export interface CountryItem {
  id: string;
  flag: string;
  name: string;
  phoneCode: string;
  isoCode: string;
  iso3: string;
  currency: string;
  currencySymbol: string;
  currencyName: string;
  fxRatePerUsd: number;
  language: string;
  timezone: string;
  vatPercent: number;
  activeCities: number;
  activePartners: number;
  pendingPartners: number;
  rejectedPartners: number;
  customersTotal: number;
  customersOnline: number;
  bookingsActive: number;
  bookingsCompleted: number;
  bookingsCancelled: number;
  revenueLabel: string;
  commissionPercent: number;
  status: 'Live' | 'Paused' | 'Pending Approval' | 'Disabled';
}

export interface MapZoneItem {
  id: string;
  label: string;
  city: string;
  addressExample: string;
  lat: number;
  lng: number;
  mapX: number;
  mapY: number;
}

export interface PartnerLiveLocation {
  id: string;
  name: string;
  trade: string;
  zoneLabel: string;
  lat: number;
  lng: number;
  etaMins: number;
  distanceKm: number;
  status: 'Online' | 'Busy' | 'Offline';
  avatarUrl: string;
  phone: string;
}

export interface HomeServiceCard {
  id: string;
  title: string;
  subtitle?: string;
  iconKey?: string;
  priceUnitLabel?: string;
  imageUrl: string;
  bookingKey: string;
  serviceCategory: string;
  priceAed?: number;
  isOthersCard?: boolean;
  isCustomAdded?: boolean;
}

export interface HomeSliderBanner {
  id: string;
  title: string;
  badgeText: string;
  service: string;
  imageUrl: string;
}

export interface BookingServiceOption {
  key: string;
  label: string;
  subtitle?: string;
  priceUnitLabel?: string;
  serviceCategory: string;
  icon: string;
  defaultImage: string;
  baseFeeAed: number;
  roomBaseFeeAed?: number;
  subServices: string[];
}

export interface ChatMessage {
  id: string;
  sender: 'peer' | 'user';
  type: 'text' | 'image' | 'voice' | 'location';
  text?: string;
  imageUrl?: string;
  voiceDurationSec?: number;
  voiceDataUrl?: string;
  audioDurationSec?: number;
  audioDataUrl?: string;
  locationLabel?: string;
  lat?: number;
  lng?: number;
  timestamp: string;
}

export interface ChatThread {
  id: string;
  name: string;
  roleLabel: string;
  initials: string;
  avatarUrl?: string;
  online: boolean;
  bookingServiceKey: string;
  messages: ChatMessage[];
}

export interface UserProfile {
  role: 'Customer' | 'Partner';
  residencyType?: 'Local Resident' | 'Foreigner / Visitor' | string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  photoUrl: string;
  verified: boolean;
  trade: string;
  serviceArea?: string;
  experienceYears?: number;
  idNumber?: string;
  skills?: string[];
  workPhotoUrl?: string;
  idDocUrl?: string;
  certificateDocUrl?: string;
  availability?: PartnerAvailability;
  bankName: string;
  iban: string;
  walletBalanceAed?: number;
  mobilePaymentNumber?: string;
  companyName?: string;
}

export const SERVICE_CATEGORIES = [
  'CCTV Camera',
  'Plumbing',
  'Electrical',
  'Cleaning',
  'Furniture',
  'By The Hour',
  'Repair',
  'Moving & Loading',
  'Loading / Unloading',
  'Mobile Car Detailing',
  'AC Service',
  'Painting',
  'Plaster',
  'Appliance Repair',
  'Salon at Home - Ladies',
  'Salon at Home - Gents',
  'Healthcare at Home',
  'Laundry & Dry Cleaning',
  'Pest Control',
  'Pet Grooming + Nanny',
];
