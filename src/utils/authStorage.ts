import { ALL_COUNTRIES, CountryItem, findCountryByCode, findCountryByQuery } from '../data/countriesData';
import { auth, markFirebaseUserPresence } from '../firebase';
import {
  COUNTRY_PHONE_MISMATCH_ERROR,
  normalizePartnerServiceKey,
  validatePhoneMatchesCountry,
} from './countryMatching';
import { buildPartnerIdAccountNumber } from './partnerIdAccount';
import type { LanguageCode } from '../types';

export type CustomerApprovalStatus = 'pending' | 'approved' | 'rejected' | 'blocked';

export interface CustomerAccount {
  id: string;
  name: string;
  email?: string;
  mobile: string;
  mobileKey: string;
  countryCode: string;
  dialCode: string;
  customerCountry?: string;
  customerCountryCode?: string;
  currency: string;
  passwordHash: string;
  photoUrl?: string;
  preferredLanguage?: LanguageCode;
  approvalStatus?: CustomerApprovalStatus;
  autoVerified?: boolean;
  autoVerifyCheckedAt?: string;
  idNumber?: string;
  idExpiryDate?: string;
  profilePhoto?: UploadedMediaAsset;
  idFrontPhoto?: UploadedMediaAsset;
  idBackPhoto?: UploadedMediaAsset;
  passportPhoto?: UploadedMediaAsset;
  drivingLicenseOrVisaPhoto?: UploadedMediaAsset;
  selfiePhoto?: UploadedMediaAsset;
  documents?: Record<string, string>;
  otpVerified?: boolean;
  source?: string;
  city?: string;
  walletBalance?: number;
  bonusBalance?: number;
  ordersCount?: number;
  totalSpent?: number;
  cancelCount?: number;
  referralCode?: string;
  rejectReason?: string;
  approvedAt?: string;
  createdAt: string;
}

export interface UploadedMediaAsset {
  url: string;
  filePath: string;
  firebaseUrl?: string;
  storagePath?: string;
  firebaseLinked?: boolean;
  uploadError?: string;
  originalBytes?: number;
  compressedBytes?: number;
  sizeSummary?: string;
  width?: number;
  height?: number;
  blurScore?: number;
}

export type PartnerPayoutMethodType = 'bank' | 'mobile' | 'apple_pay' | 'wallet';

export interface PartnerBankDetails {
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
  iban: string;
  branchName?: string;
  swiftCode?: string;
}

export interface PartnerStaffItem {
  id: string;
  name: string;
  photo: UploadedMediaAsset;
  service: string;
  timing: string;
}

export interface PartnerMenuProductItem {
  id: string;
  name: string;
  photo: UploadedMediaAsset;
  price: number;
  stock?: number;
}

export type PartnerApprovalStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'blocked'
  | 'suspended'
  | 'more_docs_requested';

export interface PartnerNotificationItem {
  id: string;
  partnerId: string;
  channel: 'sms' | 'email' | 'system' | 'whatsapp';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface CustomerNotificationItem {
  id: string;
  customerId: string;
  channel: 'whatsapp' | 'system' | 'sms' | 'email';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface PartnerRegistrationProfile {
  businessName?: string;
  shopAddress?: string;
  fullAddress?: string;
  shopProfileUpdatedAt?: string;
  nationality?: string;
  profilePhoto?: UploadedMediaAsset;
  selfiePhoto?: UploadedMediaAsset;
  passportPhoto?: UploadedMediaAsset;
  drivingLicenseOrVisaPhoto?: UploadedMediaAsset;
  email: string;
  whatsappNumber?: string;
  emailOtpVerified?: boolean;
  countryCode: string;
  countryName: string;
  district?: string;
  city: string;
  area: string;
  mapPin: { lat: number; lng: number };
  liveLocation?: { lat: number; lng: number; capturedAt: string } | null;
  otpVerified: boolean;
  idNumber: string;
  idExpiryDate: string;
  idFrontPhoto: UploadedMediaAsset;
  idBackPhoto: UploadedMediaAsset;
  tradeLicenseNumber?: string;
  tradeLicenseExpiryDate?: string;
  tradeLicensePhoto?: UploadedMediaAsset;
  workingHours?: {
    openTime: string;
    closeTime: string;
  };
  workingDays?: string[];
  mobilePaymentMethod?: string;
  mobilePaymentNumber?: string;
  applePayAccount?: string;
  defaultPayoutMethod?: PartnerPayoutMethodType;
  hasBankAccount?: boolean;
  bankDetails: PartnerBankDetails;
  savedPayoutAccounts?: Array<{
    id: string;
    type: 'Bank Account' | 'Mobile Pay';
    bankName: string;
    holderName: string;
    accountNumber: string;
    mobileNumber: string;
    isDefault: boolean;
    createdAt: string;
  }>;
  spaDetails?: {
    spaName: string;
    photos: UploadedMediaAsset[];
    insidePhotos?: UploadedMediaAsset[];
    outsidePhotos?: UploadedMediaAsset[];
    staffIdCardNumber?: string;
    staffIdCardPhoto?: UploadedMediaAsset;
    experienceCertificatePhoto?: UploadedMediaAsset;
    tradeLicenseNumber: string;
    tradeLicenseExpiryDate: string;
    tradeLicensePhoto: UploadedMediaAsset;
    address: string;
    openTime: string;
    closeTime: string;
    servicesOffered: string[];
    customServices: string[];
    servicePriceList?: Array<{ id: string; name: string; price: number }>;
    staffList: PartnerStaffItem[];
    genderType: 'Ladies Only' | 'Gents Only' | 'Both';
  };
  homeServiceDetails?: {
    skills: string[];
    otherSkill?: string;
    experienceYears: string;
    experienceText?: string;
    noCertificateSkilled?: boolean;
    personalPhoto?: UploadedMediaAsset;
    workPhotos: UploadedMediaAsset[];
    toolsPhoto: UploadedMediaAsset;
    skillCertificatePhoto?: UploadedMediaAsset;
    workingAreas: Array<{ name: string; lat: number; lng: number }>;
    serviceAreaCity?: string;
    servicePriceList?: Array<{ id: string; serviceName: string; price: number }>;
    visitCharge: number;
    perHourCharge: number;
  };
  eatsDetails?: {
    restaurantName: string;
    logo: UploadedMediaAsset;
    frontPhoto?: UploadedMediaAsset;
    kitchenPhoto?: UploadedMediaAsset;
    shopOutsidePhotos?: UploadedMediaAsset[];
    shopInsidePhotos?: UploadedMediaAsset[];
    photos: UploadedMediaAsset[];
    tradeLicenseNumber: string;
    tradeLicenseExpiryDate: string;
    tradeLicensePhoto: UploadedMediaAsset;
    riderLicensePhoto?: UploadedMediaAsset;
    bikePapersPhoto?: UploadedMediaAsset;
    foodSafetyHasCertificate?: boolean;
    foodSafetyOtherReason?: string;
    foodLicensePhoto?: UploadedMediaAsset;
    menuList: PartnerMenuProductItem[];
    openTime: string;
    closeTime: string;
    deliveryAvailable?: 'Yes' | 'No';
    preparationTime?: string;
    deliveryRadiusKm: number;
    address: string;
  };
  martDetails?: {
    storeName: string;
    logo: UploadedMediaAsset;
    storeFrontPhoto?: UploadedMediaAsset;
    storeInsidePhoto?: UploadedMediaAsset;
    photos: UploadedMediaAsset[];
    tradeLicenseNumber: string;
    tradeLicenseExpiryDate: string;
    tradeLicensePhoto: UploadedMediaAsset;
    riderLicensePhoto?: UploadedMediaAsset;
    bikePapersPhoto?: UploadedMediaAsset;
    foodSafetyHasCertificate?: boolean;
    foodSafetyOtherReason?: string;
    foodLicensePhoto?: UploadedMediaAsset;
    address: string;
    openTime: string;
    closeTime: string;
    categories: string[];
    minOrderAmount?: number;
    deliveryTime?: string;
    deliveryType: 'Delivery Available' | 'Pickup Only';
  };
  driveDetails?: {
    selfiePhotos: UploadedMediaAsset[];
    drivingLicenseNumber: string;
    drivingLicenseExpiryDate: string;
    drivingLicenseFrontPhoto: UploadedMediaAsset;
    drivingLicenseBackPhoto: UploadedMediaAsset;
    vehicleType: string;
    otherVehicleType?: string;
    vehiclePhotos: {
      front: UploadedMediaAsset;
      back: UploadedMediaAsset;
      left?: UploadedMediaAsset;
      right?: UploadedMediaAsset;
      inside: UploadedMediaAsset;
    };
    carCompany?: string;
    carModel: string;
    carColor: string;
    plateNumber: string;
    carYear: string;
    mulkiyaFrontPhoto: UploadedMediaAsset;
    mulkiyaBackPhoto: UploadedMediaAsset;
    selfieWithCarPhoto: UploadedMediaAsset;
    drivingCityArea: string;
    vehicleCategory: 'Economy' | 'Comfort' | 'Luxury' | 'XL' | 'Family';
  };
  taxiDetails?: {
    drivingLicenseNumber: string;
    drivingLicenseExpiryDate: string;
    drivingLicenseFrontPhoto: UploadedMediaAsset;
    drivingLicenseBackPhoto: UploadedMediaAsset;
    mulkiyaAddedLater?: boolean;
    mulkiyaFrontPhoto?: UploadedMediaAsset;
    mulkiyaBackPhoto?: UploadedMediaAsset;
    carCompany?: string;
    carModel: string;
    carYear: string;
    carColor: string;
    plateNumber: string;
    vehiclePhotos: {
      front: UploadedMediaAsset;
      back: UploadedMediaAsset;
      left: UploadedMediaAsset;
      right: UploadedMediaAsset;
      inside: UploadedMediaAsset;
    };
    taxiMeterDetails: {
      meterNumber: string;
      meterType: string;
      calibrated: boolean;
      notes?: string;
    };
  };
  marketplaceDetails?: {
    shopName: string;
    logo: UploadedMediaAsset;
    photos: UploadedMediaAsset[];
    tradeLicenseNumber?: string;
    tradeLicenseExpiryDate?: string;
    tradeLicensePhoto?: UploadedMediaAsset;
    categories: string[];
    otherCategory?: string;
    shopAddress: string;
    homeAddress: string;
    returnAccepted: boolean;
    returnDays: number;
    initialProducts: PartnerMenuProductItem[];
  };
  deliveryDetails?: {
    vehicleType: string;
    plateNumber?: string;
    drivingLicenseNumber?: string;
    drivingLicenseExpiryDate?: string;
    drivingLicenseFrontPhoto?: UploadedMediaAsset;
    bikePapersPhoto?: UploadedMediaAsset;
    deliveryCityArea?: string;
  };
  referralCode?: string;
  documentStatuses?: Record<
    string,
    {
      status: 'pending' | 'approved' | 'rejected';
      rejectReason?: string;
      reviewedAt?: string;
      downloadUrl?: string;
      storagePath?: string;
    }
  >;
}

export interface PartnerVehicleDetails {
  vehicleType: string;
  vehicleNumberPlate: string;
  vehiclePhotoUrl: string;
  idNumber: string;
}

export interface PartnerAccount {
  id: string;
  idAccountNumber?: string;
  serviceId: string;
  name: string;
  email?: string;
  whatsappNumber?: string;
  mobile: string;
  mobileKey: string;
  countryCode: string;
  dialCode: string;
  partnerCountry?: string;
  partnerCountryCode?: string;
  partnerCity?: string;
  currency: string;
  passwordHash: string;
  photoUrl?: string;
  photoFilePath?: string;
  approvalStatus?: PartnerApprovalStatus;
  autoVerified?: boolean;
  autoVerifyCheckedAt?: string;
  rejectReason?: string;
  moreDocsRequestNote?: string;
  requestedDocs?: string[];
  termsAcceptedAt?: string;
  vehicleDetails?: PartnerVehicleDetails;
  registrationProfile?: PartnerRegistrationProfile;
  createdAt: string;
  approvedAt?: string;
  featuredUntil?: string;
  isOnline?: boolean;
  currentLat?: number;
  currentLng?: number;
  partnerUid?: string;
  aliases?: string[];
}

export interface ActiveCustomerSession {
  id: string;
  name: string;
  mobile: string;
  email?: string;
  city?: string;
  idNumber?: string;
  countryCode: string;
  dialCode: string;
  customerCountry?: string;
  customerCountryCode?: string;
  currency: string;
  photoUrl?: string;
  preferredLanguage?: LanguageCode;
}

export interface ActivePartnerSession {
  id: string;
  idAccountNumber?: string;
  serviceId: string;
  name: string;
  email?: string;
  whatsappNumber?: string;
  mobile: string;
  countryCode: string;
  dialCode: string;
  partnerCountry?: string;
  partnerCountryCode?: string;
  partnerCity?: string;
  currency: string;
  photoUrl?: string;
  vehicleDetails?: PartnerVehicleDetails;
}

export interface AuthSession {
  activeRole: 'customer' | 'partner' | null;
  customer: ActiveCustomerSession | null;
  partnersByService: Record<string, ActivePartnerSession>;
}

const CUSTOMERS_STORAGE_KEY = 'sc_customer_accounts_v1';
const PARTNERS_STORAGE_KEY = 'sc_partner_accounts_v1';
const PARTNER_NOTIFICATIONS_STORAGE_KEY = 'sc_partner_notifications_v1';
const CUSTOMER_NOTIFICATIONS_STORAGE_KEY = 'sc_customer_notifications_v1';
const SESSION_STORAGE_KEY = 'sc_auth_session_v1';
const APP_COUNTRY_STORAGE_KEY = 'sc_app_country_code_v1';
const LAST_CUSTOMER_COUNTRY_KEY = 'sc_last_customer_country_v1';
const LAST_PARTNER_COUNTRY_KEY = 'sc_last_partner_country_v1';
const SAVED_PARTNER_SERVICE_KEY = 'partnerService';
const SAVED_PARTNER_ID_KEY = 'partnerId';
const SAVED_PARTNER_META_KEY = 'sc_saved_partner_meta_v1';
const PARTNER_EXPLICIT_SIGNOUT_KEY = 'sc_partner_explicit_signout_v1';
const ACTIVE_SERVICE_STORAGE_KEY = 'sc_active_service_id_v1';
const CUSTOMER_LANGUAGES_STORAGE_KEY = 'sc_customer_languages_v1';

const EMPTY_SESSION: AuthSession = {
  activeRole: null,
  customer: null,
  partnersByService: {},
};

const authJsonCache = new Map<string, { raw: string; parsed: unknown }>();
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (!ev.key) {
      authJsonCache.clear();
    } else {
      authJsonCache.delete(ev.key);
    }
  });
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      authJsonCache.delete(key);
      return fallback;
    }
    const cached = authJsonCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.parsed as T;
    }
    const parsed = JSON.parse(raw) as T;
    authJsonCache.set(key, { raw, parsed });
    return parsed;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    const json = JSON.stringify(value);
    authJsonCache.set(key, { raw: json, parsed: value });
    window.localStorage.setItem(key, json);
  } catch {
    // Ignore storage quota/privacy mode failures gracefully
  }
}

function readCustomerLanguageMap(): Record<string, LanguageCode> {
  return safeReadJson<Record<string, LanguageCode>>(CUSTOMER_LANGUAGES_STORAGE_KEY, {});
}

export function getSavedLanguageForCustomer(
  account?: Partial<CustomerAccount> | null
): LanguageCode | undefined {
  if (!account) return undefined;
  if (account.preferredLanguage) return account.preferredLanguage;
  const map = readCustomerLanguageMap();
  if (account.id && map[account.id]) return map[account.id];
  if (account.mobileKey && map[`mob:${account.mobileKey}`]) return map[`mob:${account.mobileKey}`];
  if (account.email && map[`email:${account.email.trim().toLowerCase()}`]) {
    return map[`email:${account.email.trim().toLowerCase()}`];
  }
  return undefined;
}

export function getCurrentGlobalLanguageFromStorage(): LanguageCode {
  try {
    const cand =
      window.localStorage.getItem('app_language') ||
      window.localStorage.getItem('sc_app_language_v1') ||
      window.localStorage.getItem('smartdrive_lang') ||
      window.localStorage.getItem('smartChoiceLanguageCode');
    if (cand) return cand as LanguageCode;
  } catch {
    // ignore
  }
  return 'en';
}

export function saveCustomerPreferredLanguage(lang: LanguageCode, explicitCustomer?: ActiveCustomerSession | CustomerAccount | null): void {
  const session = getAuthSession();
  const target = explicitCustomer || (session.activeRole === 'customer' ? session.customer : null);
  if (!target) return;

  const map = readCustomerLanguageMap();
  const nextMap: Record<string, LanguageCode> = { ...map };
  if (target.id) nextMap[target.id] = lang;
  const mKey = 'mobileKey' in target && target.mobileKey
    ? target.mobileKey
    : target.mobile
      ? `${(target.countryCode || '').toUpperCase()}:${target.mobile.replace(/\D/g, '')}`
      : '';
  if (mKey) nextMap[`mob:${mKey}`] = lang;
  if (target.email) nextMap[`email:${target.email.trim().toLowerCase()}`] = lang;
  safeWriteJson(CUSTOMER_LANGUAGES_STORAGE_KEY, nextMap);

  const accounts = getCustomerAccounts();
  let updatedAny = false;
  const nextAccounts = accounts.map((acc) => {
    if (
      acc.id === target.id ||
      (target.email && acc.email && acc.email.trim().toLowerCase() === target.email.trim().toLowerCase())
    ) {
      updatedAny = true;
      return { ...acc, preferredLanguage: lang };
    }
    return acc;
  });
  if (updatedAny) {
    safeWriteJson(CUSTOMERS_STORAGE_KEY, nextAccounts);
  }

  if (session.activeRole === 'customer' && session.customer && session.customer.id === target.id) {
    if (session.customer.preferredLanguage !== lang) {
      saveAuthSession({
        ...session,
        customer: {
          ...session.customer,
          preferredLanguage: lang,
        },
      });
    }
  }
}

export interface SavedPartnerBinding {
  partnerService: string;
  partnerId: string;
  partnerName?: string;
  countryCode?: string;
  updatedAt?: string;
}

export const LOCKED_COUNTRY_MESSAGE = 'Country is linked to your account and cannot be changed';

export function inferCountryFromPhone(phone?: string, fallbackCode?: string): CountryItem | null {
  const byCode = findCountryByCode(fallbackCode);
  const raw = (phone ?? '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return byCode;

  // Match longest dial code prefix if number starts with + or 00 international prefix
  const hasIntlPrefix = raw.startsWith('+') || raw.startsWith('00');
  const normalized = raw.startsWith('00') && digits.startsWith('00') ? digits.slice(2) : digits;
  const sortedByDialLen = [...ALL_COUNTRIES].sort(
    (a, b) => b.dialCode.replace(/\D/g, '').length - a.dialCode.replace(/\D/g, '').length
  );
  if (hasIntlPrefix) {
    for (const c of sortedByDialLen) {
      const dialDigits = c.dialCode.replace(/\D/g, '');
      if (dialDigits && normalized.startsWith(dialDigits)) {
        return c;
      }
    }
  }
  return byCode;
}

export function getLockedAccountCountry(session?: AuthSession): CountryItem | null {
  const s = session ?? getAuthSession();
  if (s.activeRole === 'customer' && s.customer) {
    return (
      findCountryByCode(s.customer.countryCode) ??
      inferCountryFromPhone(s.customer.mobile, s.customer.countryCode)
    );
  }
  if (s.activeRole === 'partner') {
    const firstPartner = Object.values(s.partnersByService)[0];
    if (firstPartner) {
      return (
        findCountryByCode(firstPartner.countryCode) ??
        inferCountryFromPhone(firstPartner.mobile, firstPartner.countryCode)
      );
    }
  }
  return null;
}

export function normalizeMobile(mobile: string): string {
  return mobile.replace(/[\s\-()]/g, '').trim();
}

function extractCanonicalPhoneParts(
  rawPhone: string,
  fallbackCountry?: CountryItem | string | null
): { dialDigits: string; localDigits: string } {
  const raw = (rawPhone ?? '').trim();
  let digits = raw.replace(/\D/g, '');
  const resolvedFallback =
    typeof fallbackCountry === 'string'
      ? findCountryByCode(fallbackCountry)
      : fallbackCountry ?? null;
  const fallbackDial = resolvedFallback ? resolvedFallback.dialCode.replace(/\D/g, '') : '';

  if (!digits) {
    return { dialDigits: fallbackDial, localDigits: '' };
  }

  let dialDigits = fallbackDial;
  const hasIntlPrefix = raw.startsWith('+') || raw.startsWith('00');
  if (hasIntlPrefix) {
    const inferred = inferCountryFromPhone(raw, resolvedFallback?.code);
    if (inferred) {
      dialDigits = inferred.dialCode.replace(/\D/g, '');
    }
  }

  // Iteratively strip international 00 prefix, dial code (including accidental double prefix), and leading zeros
  for (let pass = 0; pass < 2; pass++) {
    if (digits.startsWith('00')) {
      const afterZeroZero = digits.slice(2);
      const inferredFromAfter = inferCountryFromPhone(`+${afterZeroZero}`, resolvedFallback?.code);
      const afterDial = inferredFromAfter ? inferredFromAfter.dialCode.replace(/\D/g, '') : dialDigits;
      if (afterDial && afterZeroZero.startsWith(afterDial) && afterZeroZero.length - afterDial.length >= 6) {
        dialDigits = afterDial;
        digits = afterZeroZero.slice(afterDial.length);
        continue;
      }
      digits = afterZeroZero;
    }
    if (dialDigits && digits.startsWith(dialDigits) && digits.length - dialDigits.length >= 6) {
      digits = digits.slice(dialDigits.length);
      continue;
    }
    if (digits.startsWith('0')) {
      digits = digits.replace(/^0+/, '');
      continue;
    }
    break;
  }

  const localDigits = digits.replace(/^0+/, '') || digits;
  return { dialDigits, localDigits };
}

export function normalizeLocalDigits(
  localMobile: string,
  fallbackCountry?: CountryItem | string | null
): string {
  return extractCanonicalPhoneParts(localMobile, fallbackCountry).localDigits;
}

export function isPlaceholderMobileValue(rawMobile?: string): boolean {
  const digits = String(rawMobile || '').replace(/\D/g, '');
  if (digits.length < 6) return true;
  if (/^0+$/.test(digits)) return true;
  return digits === '500000000' || digits === '971500000000' || digits.endsWith('500000000');
}

export function buildMobileKey(country: CountryItem, localMobile: string): string {
  if (isPlaceholderMobileValue(localMobile)) return '';
  const dialDigits = country.dialCode.replace(/\D/g, '');
  const localDigits = normalizeLocalDigits(localMobile, country);
  if (!localDigits || localDigits.length < 6) return '';
  return `+${dialDigits}_${localDigits}`;
}

export function formatFullMobile(country: CountryItem, localMobile: string): string {
  if (isPlaceholderMobileValue(localMobile)) return '';
  const localDigits = normalizeLocalDigits(localMobile, country);
  if (!localDigits) return '';
  return `${country.dialCode} ${localDigits}`;
}

export function hashPassword(password: string): string {
  const input = `sc_v1::${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

export function getSavedAppCountry(): CountryItem | null {
  try {
    const code = window.localStorage.getItem(APP_COUNTRY_STORAGE_KEY);
    return findCountryByCode(code);
  } catch {
    return null;
  }
}

export function saveAppCountryCode(countryCode: string): void {
  try {
    window.localStorage.setItem(APP_COUNTRY_STORAGE_KEY, countryCode);
  } catch {
    // Ignore storage errors
  }
}

export function getLastCustomerCountry(): CountryItem | null {
  try {
    const code = window.localStorage.getItem(LAST_CUSTOMER_COUNTRY_KEY);
    return findCountryByCode(code);
  } catch {
    return null;
  }
}

function saveLastCustomerCountry(countryCode: string): void {
  try {
    window.localStorage.setItem(LAST_CUSTOMER_COUNTRY_KEY, countryCode);
  } catch {
    // Ignore storage errors
  }
}

function isRideServiceAliasMatch(accServiceId: string, targetServiceId?: string | null): boolean {
  const a = normalizePartnerServiceKey(accServiceId);
  const b = normalizePartnerServiceKey(targetServiceId);
  if (!b) return true;
  return a === b;
}

export function getLastPartnerCountry(serviceId?: string): CountryItem | null {
  const map = safeReadJson<Record<string, string>>(LAST_PARTNER_COUNTRY_KEY, {});
  const cleanSvc = (serviceId || '').trim().toLowerCase();
  if (cleanSvc && map[cleanSvc]) {
    return findCountryByCode(map[cleanSvc]);
  }
  const anyCode = map.__last;
  return findCountryByCode(anyCode);
}

export function saveLastPartnerCountry(serviceId: string, countryCode: string): void {
  const cleanSvc = (serviceId || '').trim().toLowerCase();
  const cleanCode = (countryCode || '').trim().toUpperCase();
  if (!cleanCode) return;
  const map = safeReadJson<Record<string, string>>(LAST_PARTNER_COUNTRY_KEY, {});
  if (cleanSvc) {
    map[cleanSvc] = cleanCode;
  }
  map.__last = cleanCode;
  safeWriteJson(LAST_PARTNER_COUNTRY_KEY, map);
}

export function findMatchingPartnerAccount(
  serviceId?: string | null,
  identifier?: string | null,
  countryHint?: CountryItem | null
): PartnerAccount | null {
  const accounts = getPartnerAccounts();
  if (accounts.length === 0) return null;
  const cleanSvc = (serviceId || '').trim().toLowerCase();
  const cleanId = (identifier || '').trim();
  const hasUsableId =
    cleanId.includes('@')
      ? isValidEmailAddress(cleanId)
      : normalizeLocalDigits(cleanId).length >= 6;

  if (hasUsableId) {
    const svcMatch = accounts.find(
      (acc) =>
        isRideServiceAliasMatch(acc.serviceId, cleanSvc) &&
        matchesPartnerIdentifier(acc, countryHint ?? null, cleanId)
    );
    if (svcMatch) return svcMatch;
    const anySvcMatch = accounts.find((acc) =>
      matchesPartnerIdentifier(acc, countryHint ?? null, cleanId)
    );
    if (anySvcMatch) return anySvcMatch;
    return null;
  }

  const sorted = [...accounts].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
  if (cleanSvc) {
    const latestForSvc = sorted.find((acc) => isRideServiceAliasMatch(acc.serviceId, cleanSvc));
    if (latestForSvc) return latestForSvc;
  }
  return sorted[0] ?? null;
}

export function resolvePartnerCountryForAuth(params?: {
  serviceId?: string | null;
  identifier?: string | null;
  fallbackCountry?: CountryItem | null;
}): CountryItem | null {
  const cleanSvc = (params?.serviceId || '').trim().toLowerCase();
  const cleanId = (params?.identifier || '').trim();

  if (cleanId) {
    if (!cleanId.includes('@') && (cleanId.startsWith('+') || cleanId.startsWith('00'))) {
      const fromDial = inferCountryFromPhone(cleanId);
      if (fromDial) return fromDial;
    }
    const matchedById = findMatchingPartnerAccount(
      cleanSvc || undefined,
      cleanId,
      params?.fallbackCountry ?? null
    );
    if (matchedById) {
      const fromAcc =
        findCountryByCode(matchedById.countryCode) ??
        inferCountryFromPhone(matchedById.mobile, matchedById.countryCode);
      if (fromAcc) return fromAcc;
    }
  }

  const session = getAuthSession();
  if (session.activeRole === 'partner') {
    const activePartner = cleanSvc
      ? session.partnersByService[cleanSvc]
      : Object.values(session.partnersByService)[0];
    if (activePartner) {
      const fromSess =
        findCountryByCode(activePartner.countryCode) ??
        inferCountryFromPhone(activePartner.mobile, activePartner.countryCode);
      if (fromSess) return fromSess;
    }
  }

  const lastPartner = getLastPartnerCountry(cleanSvc || undefined);
  if (lastPartner) return lastPartner;

  const latestAcc = findMatchingPartnerAccount(cleanSvc || undefined, undefined, null);
  if (latestAcc) {
    const fromLatest =
      findCountryByCode(latestAcc.countryCode) ??
      inferCountryFromPhone(latestAcc.mobile, latestAcc.countryCode);
    if (fromLatest) return fromLatest;
  }

  return getSavedAppCountry() ?? params?.fallbackCountry ?? null;
}

export function getCustomerAccounts(): CustomerAccount[] {
  return safeReadJson<CustomerAccount[]>(CUSTOMERS_STORAGE_KEY, []);
}

export function getPartnerAccounts(): PartnerAccount[] {
  return safeReadJson<PartnerAccount[]>(PARTNERS_STORAGE_KEY, [])
    .filter((acc) => (acc.serviceId || '').trim().toLowerCase() !== 'marketplace')
    .map((acc) => ({
      ...acc,
      idAccountNumber:
        acc.idAccountNumber ||
        buildPartnerIdAccountNumber({
          partnerId: acc.id,
          idNumber: acc.registrationProfile?.idNumber || acc.vehicleDetails?.idNumber,
          serviceId: acc.serviceId,
          countryCode: acc.countryCode,
        }),
    }));
}

export function findPartnerAccountById(partnerId: string): PartnerAccount | undefined {
  const clean = (partnerId || '').trim();
  if (!clean) return undefined;
  return getPartnerAccounts().find((acc) => acc.id === clean);
}

export function getAuthSession(): AuthSession {
  const session = safeReadJson<AuthSession>(SESSION_STORAGE_KEY, EMPTY_SESSION);
  const filteredPartners: Record<string, ActivePartnerSession> = {};
  for (const [sid, p] of Object.entries(session.partnersByService ?? {})) {
    const cleanSid = (p?.serviceId || sid || '').trim().toLowerCase();
    if (cleanSid && cleanSid !== 'marketplace') {
      filteredPartners[sid] = p;
    }
  }
  const activeRole =
    session.activeRole === 'partner' && Object.keys(filteredPartners).length === 0
      ? null
      : session.activeRole ?? null;
  return {
    activeRole,
    customer: session.customer ?? null,
    partnersByService: filteredPartners,
  };
}

export function saveAuthSession(session: AuthSession): AuthSession {
  safeWriteJson(SESSION_STORAGE_KEY, session);
  if (session.activeRole === 'partner') {
    const firstEntry = Object.entries(session.partnersByService).find(
      ([sid]) => Boolean(sid)
    );
    if (firstEntry) {
      const [sid, p] = firstEntry;
      savePartnerBinding({
        partnerService: p.serviceId || sid,
        partnerId: p.id,
        partnerName: p.name,
        countryCode: p.countryCode,
      });
      clearPartnerExplicitSignOut();
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sc-auth-session-updated', { detail: session }));
  }
  return session;
}

export function clearPartnerExplicitSignOut(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PARTNER_EXPLICIT_SIGNOUT_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isPartnerExplicitlySignedOut(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PARTNER_EXPLICIT_SIGNOUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function getSavedActiveServiceId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = (window.localStorage.getItem(ACTIVE_SERVICE_STORAGE_KEY) || '').trim().toLowerCase();
    return val || null;
  } catch {
    return null;
  }
}

export function saveActiveServiceId(serviceId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = (serviceId || '').trim().toLowerCase();
    if (clean) {
      window.localStorage.setItem(ACTIVE_SERVICE_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(ACTIVE_SERVICE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function savePartnerBinding(binding: {
  partnerService: string;
  partnerId?: string;
  partnerName?: string;
  countryCode?: string;
}): SavedPartnerBinding | null {
  if (typeof window === 'undefined') return null;
  const cleanService = (binding.partnerService || '').trim().toLowerCase();
  if (!cleanService) return null;
  const cleanId = (binding.partnerId || '').trim();
  const meta: SavedPartnerBinding = {
    partnerService: cleanService,
    partnerId: cleanId,
    ...(binding.partnerName ? { partnerName: binding.partnerName } : {}),
    ...(binding.countryCode ? { countryCode: binding.countryCode.toUpperCase() } : {}),
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(SAVED_PARTNER_SERVICE_KEY, cleanService);
    if (cleanId) {
      window.localStorage.setItem(SAVED_PARTNER_ID_KEY, cleanId);
    }
    window.localStorage.setItem(SAVED_PARTNER_META_KEY, JSON.stringify(meta));
    window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
  } catch {
    // ignore storage quota errors
  }
  return meta;
}

export function getSavedPartnerBinding(): SavedPartnerBinding | null {
  if (typeof window === 'undefined') return null;
  const current = getAuthSession();
  if (current.activeRole === 'partner' && current.partnersByService) {
    const activeEntry = Object.entries(current.partnersByService).find(
      ([sid, p]) => Boolean(sid) && (p?.serviceId || sid).toLowerCase() !== 'marketplace'
    );
    if (activeEntry) {
      const [sid, p] = activeEntry;
      return {
        partnerService: (p.serviceId || sid).toLowerCase(),
        partnerId: p.id,
        partnerName: p.name,
        countryCode: p.countryCode,
      };
    }
  }
  try {
    const rawSvc = (window.localStorage.getItem(SAVED_PARTNER_SERVICE_KEY) || '').trim().toLowerCase();
    const rawId = (window.localStorage.getItem(SAVED_PARTNER_ID_KEY) || '').trim();
    const metaRaw = window.localStorage.getItem(SAVED_PARTNER_META_KEY);
    if (metaRaw) {
      const parsed = JSON.parse(metaRaw) as Partial<SavedPartnerBinding>;
      const svc = (parsed.partnerService || rawSvc).trim().toLowerCase();
      if (svc === 'marketplace') return null;
      if (svc) {
        return {
          partnerService: svc,
          partnerId: (parsed.partnerId || rawId).trim(),
          partnerName: parsed.partnerName,
          countryCode: parsed.countryCode,
          updatedAt: parsed.updatedAt,
        };
      }
    }
    if (rawSvc === 'marketplace') return null;
    if (rawSvc) {
      return {
        partnerService: rawSvc,
        partnerId: rawId,
      };
    }
  } catch {
    // ignore storage read errors
  }
  return null;
}

export function switchActivePartnerService(_nextServiceId: string): {
  ok: false;
  session?: AuthSession;
  account?: PartnerAccount;
  country?: CountryItem;
  error: string;
} {
  return {
    ok: false,
    error: 'Please Sign Out first and log in to the other service with your credentials.',
  };
}

export function clearAuthSession(): AuthSession {
  const prev = getAuthSession();
  void markFirebaseUserPresence(false);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ACTIVE_SERVICE_STORAGE_KEY);
      if (prev.activeRole === 'partner') {
        window.localStorage.setItem(PARTNER_EXPLICIT_SIGNOUT_KEY, '1');
      }
    } catch {
      // ignore storage errors
    }
  }
  return saveAuthSession({
    activeRole: null,
    customer: null,
    partnersByService: {},
  });
}

export function updateActiveSessionCountry(country: CountryItem): AuthSession {
  const current = getAuthSession();
  // Country is FIXED after Sign Up — active customer/partner accounts cannot change country.
  if (current.activeRole === 'customer' && current.customer) {
    return current;
  }
  if (current.activeRole === 'partner' && Object.keys(current.partnersByService).length > 0) {
    return current;
  }
  void country;
  return current;
}

function splitPhoneCountryAndLocal(
  phone: string,
  fallbackCountryCode?: string
): { dialDigits: string; localDigits: string } {
  return extractCanonicalPhoneParts(phone, fallbackCountryCode);
}

function matchesMobileWithCountry(
  accountMobileKey: string | undefined,
  accountMobile: string,
  country: CountryItem | null,
  localMobile: string,
  accountCountryCode?: string
): boolean {
  if (isPlaceholderMobileValue(accountMobile) || isPlaceholderMobileValue(localMobile)) {
    return false;
  }
  const cleanRawInput = localMobile.trim();
  const inputHasIntlPrefix = cleanRawInput.startsWith('+') || cleanRawInput.startsWith('00');
  const effectiveInputCountry = inputHasIntlPrefix
    ? inferCountryFromPhone(cleanRawInput) ?? country
    : country;

  const parsedInput = extractCanonicalPhoneParts(cleanRawInput, effectiveInputCountry);
  const inputDialDigits = parsedInput.dialDigits;
  const inputLocalDigits = parsedInput.localDigits;

  let accDialDigits = '';
  let accLocalDigits = '';
  if (accountMobileKey && accountMobileKey.startsWith('+') && accountMobileKey.includes('_')) {
    const [kDial, kLocal] = accountMobileKey.split('_');
    const cleanKDial = (kDial || '').replace(/\D/g, '');
    const reNormalized = extractCanonicalPhoneParts(kLocal || '', accountCountryCode);
    accDialDigits = cleanKDial || reNormalized.dialDigits;
    // Also handle any legacy mobileKey that stored 00971/971 inside kLocal
    if (
      accDialDigits &&
      reNormalized.localDigits.startsWith(accDialDigits) &&
      reNormalized.localDigits.length - accDialDigits.length >= 6
    ) {
      accLocalDigits = reNormalized.localDigits.slice(accDialDigits.length).replace(/^0+/, '');
    } else {
      accLocalDigits = reNormalized.localDigits;
    }
  } else {
    const parsedAcc = splitPhoneCountryAndLocal(accountMobile, accountCountryCode);
    accDialDigits = parsedAcc.dialDigits;
    accLocalDigits = parsedAcc.localDigits;
  }

  if (inputDialDigits && accDialDigits) {
    if (inputDialDigits !== accDialDigits) {
      return false;
    }
    return inputLocalDigits.length >= 6 && accLocalDigits === inputLocalDigits;
  }

  if (effectiveInputCountry) {
    const targetKey = buildMobileKey(effectiveInputCountry, localMobile);
    if (accountMobileKey && accountMobileKey === targetKey) {
      return true;
    }
    const cleanRaw = normalizeMobile(localMobile);
    const fullClean = normalizeMobile(formatFullMobile(effectiveInputCountry, localMobile));
    if (accountMobile === cleanRaw || accountMobile === fullClean) {
      return true;
    }
  }

  // Fallback when country is unspecified
  const accDigits = accountMobile.replace(/\D/g, '');
  const fallbackAccLocal = accLocalDigits || accDigits.replace(/^0+/, '');
  if (inputLocalDigits.length >= 6 && fallbackAccLocal.length >= 6) {
    if (fallbackAccLocal === inputLocalDigits) {
      return true;
    }
    if (accDigits.endsWith(inputLocalDigits) || inputLocalDigits.endsWith(fallbackAccLocal)) {
      return true;
    }
    const tail = Math.min(9, fallbackAccLocal.length, inputLocalDigits.length);
    if (tail >= 7 && fallbackAccLocal.slice(-tail) === inputLocalDigits.slice(-tail)) {
      return true;
    }
  }
  return false;
}

function matchesMobileLocalFallback(
  accountMobileKey: string | undefined,
  accountMobile: string,
  country: CountryItem | null,
  rawMobile: string,
  accountCountryCode?: string
): boolean {
  if (isPlaceholderMobileValue(accountMobile) || isPlaceholderMobileValue(rawMobile)) {
    return false;
  }
  const cleanRaw = rawMobile.trim();
  if (!cleanRaw || cleanRaw.startsWith('+') || cleanRaw.startsWith('00')) {
    return false;
  }
  const parsedAcc = splitPhoneCountryAndLocal(accountMobile, accountCountryCode);
  let accLocal = parsedAcc.localDigits;
  if (!accLocal && accountMobileKey && accountMobileKey.includes('_')) {
    accLocal = extractCanonicalPhoneParts(accountMobileKey.split('_')[1] || '', accountCountryCode).localDigits;
  }
  if (accLocal.length < 6) return false;
  const rawLocal = extractCanonicalPhoneParts(cleanRaw, null).localDigits;
  const defaultDialLocal = extractCanonicalPhoneParts(cleanRaw, country).localDigits;
  const bareDigits = cleanRaw.replace(/\D/g, '');
  return (
    (rawLocal.length >= 6 && accLocal === rawLocal) ||
    (defaultDialLocal.length >= 6 && accLocal === defaultDialLocal) ||
    Boolean(parsedAcc.dialDigits && bareDigits === `${parsedAcc.dialDigits}${accLocal}`)
  );
}

export function getCustomerApprovalSnapshot(customerId: string): {
  status: CustomerApprovalStatus;
  rejectReason?: string;
} | null {
  const account = getCustomerAccounts().find((a) => a.id === customerId);
  let overrideStatus: CustomerApprovalStatus | undefined;
  let overrideReason: string | undefined;
  try {
    const raw = window.localStorage.getItem('sc_super_admin_panel_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as {
        userOverrides?: Record<
          string,
          {
            blocked?: boolean;
            accountStatus?: 'active' | 'blocked' | 'pending' | 'rejected';
            rejectReason?: string;
          }
        >;
      };
      const ov = parsed.userOverrides?.[customerId];
      if (ov) {
        if (ov.blocked || ov.accountStatus === 'blocked') {
          overrideStatus = 'blocked';
        } else if (ov.accountStatus === 'rejected') {
          overrideStatus = 'rejected';
        } else if (ov.accountStatus === 'pending') {
          overrideStatus = 'pending';
        } else if (ov.accountStatus === 'active') {
          overrideStatus = 'approved';
        }
        overrideReason = ov.rejectReason;
      }
    }
  } catch {
    // ignore storage read error
  }

  if (overrideStatus) {
    if (overrideStatus === 'pending' && account?.approvalStatus === 'approved') {
      return {
        status: 'approved',
        rejectReason: account.rejectReason,
      };
    }
    return {
      status: overrideStatus,
      rejectReason: overrideReason ?? account?.rejectReason,
    };
  }
  if (!account) return null;
  return {
    // Legacy customer records without an explicit approvalStatus remain usable unless updated by Admin
    status: account.approvalStatus ?? 'approved',
    rejectReason: account.rejectReason,
  };
}

export function updateCustomerAccountFromAdmin(
  customerId: string,
  patch: {
    approvalStatus?: CustomerApprovalStatus;
    autoVerified?: boolean;
    autoVerifyCheckedAt?: string;
    idNumber?: string;
    idExpiryDate?: string;
    profilePhoto?: UploadedMediaAsset;
    idFrontPhoto?: UploadedMediaAsset;
    idBackPhoto?: UploadedMediaAsset;
    passportPhoto?: UploadedMediaAsset;
    drivingLicenseOrVisaPhoto?: UploadedMediaAsset;
    selfiePhoto?: UploadedMediaAsset;
    documents?: Record<string, string>;
    rejectReason?: string;
    approvedAt?: string;
    name?: string;
    mobile?: string;
    email?: string;
    photoUrl?: string;
  }
): void {
  const accounts = getCustomerAccounts();
  const idx = accounts.findIndex((a) => a.id === customerId);
  const nowIso = new Date().toISOString();
  if (idx !== -1) {
    const prev = accounts[idx];
    const becomingApproved = patch.approvalStatus === 'approved' && prev.approvalStatus !== 'approved';
    const nextAutoVerified =
      patch.autoVerified !== undefined
        ? patch.autoVerified
        : patch.approvalStatus !== undefined
          ? false
          : prev.autoVerified;
    const nextAcc: CustomerAccount = {
      ...prev,
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.mobile !== undefined ? { mobile: patch.mobile } : {}),
      ...(patch.email !== undefined ? { email: patch.email } : {}),
      ...(patch.photoUrl !== undefined ? { photoUrl: patch.photoUrl } : {}),
      ...(patch.approvalStatus !== undefined ? { approvalStatus: patch.approvalStatus } : {}),
      ...(nextAutoVerified !== undefined ? { autoVerified: nextAutoVerified } : {}),
      ...(patch.autoVerifyCheckedAt !== undefined
        ? { autoVerifyCheckedAt: patch.autoVerifyCheckedAt }
        : {}),
      ...(patch.idNumber !== undefined ? { idNumber: patch.idNumber } : {}),
      ...(patch.idExpiryDate !== undefined ? { idExpiryDate: patch.idExpiryDate } : {}),
      ...(patch.profilePhoto !== undefined ? { profilePhoto: patch.profilePhoto } : {}),
      ...(patch.idFrontPhoto !== undefined ? { idFrontPhoto: patch.idFrontPhoto } : {}),
      ...(patch.idBackPhoto !== undefined ? { idBackPhoto: patch.idBackPhoto } : {}),
      ...(patch.passportPhoto !== undefined ? { passportPhoto: patch.passportPhoto } : {}),
      ...(patch.drivingLicenseOrVisaPhoto !== undefined
        ? { drivingLicenseOrVisaPhoto: patch.drivingLicenseOrVisaPhoto }
        : {}),
      ...(patch.selfiePhoto !== undefined ? { selfiePhoto: patch.selfiePhoto } : {}),
      ...(patch.documents !== undefined ? { documents: patch.documents } : {}),
      ...(patch.rejectReason !== undefined ? { rejectReason: patch.rejectReason } : {}),
      ...(patch.approvedAt !== undefined
        ? { approvedAt: patch.approvedAt }
        : becomingApproved
          ? { approvedAt: nowIso }
          : {}),
    };
    const updated = [...accounts];
    updated[idx] = nextAcc;
    safeWriteJson(CUSTOMERS_STORAGE_KEY, updated);
  }

  const session = getAuthSession();
  if (session.activeRole === 'customer' && session.customer?.id === customerId) {
    const shouldRevoke =
      patch.approvalStatus === 'pending' ||
      patch.approvalStatus === 'rejected' ||
      patch.approvalStatus === 'blocked';
    if (shouldRevoke) {
      clearAuthSession();
    } else if (
      patch.name !== undefined ||
      patch.mobile !== undefined ||
      patch.email !== undefined ||
      patch.photoUrl !== undefined
    ) {
      saveAuthSession({
        ...session,
        customer: {
          ...session.customer,
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.mobile !== undefined ? { mobile: patch.mobile } : {}),
          ...(patch.email !== undefined ? { email: patch.email } : {}),
          ...(patch.photoUrl !== undefined ? { photoUrl: patch.photoUrl } : {}),
        },
      });
    }
  }
  window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));
}

export function upsertCustomerAccountsBatchFromServer(
  remotes: Array<Partial<CustomerAccount> & { id: string; name: string }>
): CustomerAccount[] {
  if (!Array.isArray(remotes) || remotes.length === 0) return [];
  let accounts = [...getCustomerAccounts()];
  const byId = new Map<string, number>();
  accounts.forEach((a, i) => byId.set(a.id, i));
  const nowIso = new Date().toISOString();

  let anyCustomerChanged = false;
  const results: CustomerAccount[] = [];

  for (const remote of remotes) {
    if (!remote?.id || !remote?.name) continue;
    const idx = byId.get(remote.id) ?? -1;
    const rawMobile = String(remote.mobile || (remote as { phone?: string }).phone || '').trim();
    const inferredPhoneIso = rawMobile ? inferCountryFromPhone(rawMobile)?.code : undefined;
    const countryCode = (
      remote.countryCode ||
      (remote.customerCountry ? findCountryByQuery(remote.customerCountry)?.code : undefined) ||
      inferredPhoneIso ||
      (idx !== -1 ? accounts[idx].countryCode : undefined) ||
      'AE'
    ).toUpperCase();
    const country = findCountryByCode(countryCode) ?? findCountryByCode('AE')!;

    let resultAcc: CustomerAccount;
    if (idx !== -1) {
      const prev = accounts[idx];
      const lockedIso = prev.countryCode || countryCode;
      const lockedCountry = findCountryByCode(lockedIso) ?? country;
      const resolvedApproval =
        remote.approvalStatus || prev.approvalStatus || 'approved';
      const resolvedEmail = (remote.email && remote.email.trim()) || prev.email;
      resultAcc = {
        ...prev,
        name: remote.name || prev.name,
        ...(resolvedEmail ? { email: resolvedEmail } : {}),
        ...(rawMobile ? { mobile: rawMobile } : {}),
        countryCode: lockedCountry.code,
        dialCode: prev.dialCode || remote.dialCode || lockedCountry.dialCode,
        customerCountry: prev.customerCountry || remote.customerCountry || lockedCountry.name,
        customerCountryCode:
          prev.customerCountryCode || remote.customerCountryCode || lockedCountry.dialCode,
        currency: prev.currency || remote.currency || lockedCountry.currency,
        ...(remote.photoUrl !== undefined && remote.photoUrl ? { photoUrl: remote.photoUrl } : {}),
        ...(remote.city !== undefined && remote.city ? { city: remote.city } : {}),
        ...(remote.walletBalance !== undefined ? { walletBalance: Number(remote.walletBalance) } : {}),
        ...(remote.bonusBalance !== undefined ? { bonusBalance: Number(remote.bonusBalance) } : {}),
        ...(remote.ordersCount !== undefined ? { ordersCount: Number(remote.ordersCount) } : {}),
        ...(remote.totalSpent !== undefined ? { totalSpent: Number(remote.totalSpent) } : {}),
        ...(remote.cancelCount !== undefined ? { cancelCount: Number(remote.cancelCount) } : {}),
        ...(remote.referralCode ? { referralCode: remote.referralCode } : {}),
        ...(resolvedApproval ? { approvalStatus: resolvedApproval } : {}),
        ...(remote.autoVerified !== undefined ? { autoVerified: Boolean(remote.autoVerified) } : {}),
        ...(remote.autoVerifyCheckedAt !== undefined
          ? { autoVerifyCheckedAt: remote.autoVerifyCheckedAt }
          : {}),
        ...(remote.otpVerified !== undefined ? { otpVerified: Boolean(remote.otpVerified) } : {}),
        ...(remote.source ? { source: remote.source } : {}),
        ...(remote.idNumber !== undefined ? { idNumber: remote.idNumber } : {}),
        ...(remote.idExpiryDate !== undefined ? { idExpiryDate: remote.idExpiryDate } : {}),
        ...(remote.profilePhoto !== undefined && remote.profilePhoto ? { profilePhoto: remote.profilePhoto } : {}),
        ...(remote.idFrontPhoto !== undefined && remote.idFrontPhoto ? { idFrontPhoto: remote.idFrontPhoto } : {}),
        ...(remote.idBackPhoto !== undefined && remote.idBackPhoto ? { idBackPhoto: remote.idBackPhoto } : {}),
        ...(remote.passportPhoto !== undefined && remote.passportPhoto ? { passportPhoto: remote.passportPhoto } : {}),
        ...(remote.drivingLicenseOrVisaPhoto !== undefined && remote.drivingLicenseOrVisaPhoto
          ? { drivingLicenseOrVisaPhoto: remote.drivingLicenseOrVisaPhoto }
          : {}),
        ...(remote.selfiePhoto !== undefined && remote.selfiePhoto ? { selfiePhoto: remote.selfiePhoto } : {}),
        ...(remote.documents !== undefined ? { documents: remote.documents } : {}),
        ...(remote.rejectReason !== undefined ? { rejectReason: remote.rejectReason } : {}),
        ...(remote.approvedAt !== undefined ? { approvedAt: remote.approvedAt } : {}),
      };
      if (JSON.stringify(prev) !== JSON.stringify(resultAcc)) {
        anyCustomerChanged = true;
        accounts[idx] = resultAcc;
      }
    } else {
      anyCustomerChanged = true;
      resultAcc = {
        id: remote.id,
        name: remote.name,
        ...(remote.email && remote.email.trim() ? { email: remote.email.trim() } : {}),
        mobile: isPlaceholderMobileValue(rawMobile) ? '' : rawMobile,
        mobileKey: isPlaceholderMobileValue(rawMobile) ? '' : rawMobile.replace(/\D/g, '') || remote.id,
        countryCode,
        dialCode: remote.dialCode || country.dialCode,
        customerCountry: remote.customerCountry || country.name,
        customerCountryCode: remote.customerCountryCode || remote.dialCode || country.dialCode,
        currency: remote.currency || country.currency,
        passwordHash: remote.passwordHash || '',
        ...(remote.photoUrl ? { photoUrl: remote.photoUrl } : {}),
        ...(remote.city ? { city: remote.city } : {}),
        ...(remote.walletBalance !== undefined ? { walletBalance: Number(remote.walletBalance) } : {}),
        ...(remote.bonusBalance !== undefined ? { bonusBalance: Number(remote.bonusBalance) } : {}),
        ...(remote.ordersCount !== undefined ? { ordersCount: Number(remote.ordersCount) } : {}),
        ...(remote.totalSpent !== undefined ? { totalSpent: Number(remote.totalSpent) } : {}),
        ...(remote.cancelCount !== undefined ? { cancelCount: Number(remote.cancelCount) } : {}),
        ...(remote.referralCode ? { referralCode: remote.referralCode } : {}),
        approvalStatus: remote.approvalStatus || 'approved',
        ...(remote.autoVerified !== undefined
          ? { autoVerified: Boolean(remote.autoVerified) }
          : { autoVerified: (remote.approvalStatus || 'approved') === 'approved' }),
        ...(remote.autoVerifyCheckedAt ? { autoVerifyCheckedAt: remote.autoVerifyCheckedAt } : {}),
        ...(remote.otpVerified !== undefined ? { otpVerified: Boolean(remote.otpVerified) } : {}),
        ...(remote.source ? { source: remote.source } : {}),
        ...(remote.idNumber ? { idNumber: remote.idNumber } : {}),
        ...(remote.idExpiryDate ? { idExpiryDate: remote.idExpiryDate } : {}),
        ...(remote.profilePhoto ? { profilePhoto: remote.profilePhoto } : {}),
        ...(remote.idFrontPhoto ? { idFrontPhoto: remote.idFrontPhoto } : {}),
        ...(remote.idBackPhoto ? { idBackPhoto: remote.idBackPhoto } : {}),
        ...(remote.passportPhoto ? { passportPhoto: remote.passportPhoto } : {}),
        ...(remote.drivingLicenseOrVisaPhoto
          ? { drivingLicenseOrVisaPhoto: remote.drivingLicenseOrVisaPhoto }
          : {}),
        ...(remote.selfiePhoto ? { selfiePhoto: remote.selfiePhoto } : {}),
        ...(remote.documents ? { documents: remote.documents } : {}),
        ...(remote.rejectReason ? { rejectReason: remote.rejectReason } : {}),
        ...(remote.approvedAt ? { approvedAt: remote.approvedAt } : {}),
        createdAt: remote.createdAt || nowIso,
      };
      accounts = [resultAcc, ...accounts];
      byId.clear();
      accounts.forEach((a, i) => byId.set(a.id, i));
    }
    results.push(resultAcc);
  }

  if (anyCustomerChanged) {
    safeWriteJson(CUSTOMERS_STORAGE_KEY, accounts);
  }

  // Batch-sync Admin panel userOverrides once across all remote customers
  try {
    const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
    if (rawPanel && results.length > 0) {
      const parsed = JSON.parse(rawPanel) as {
        userOverrides?: Record<string, Record<string, unknown>>;
      };
      const nextOverrides: Record<string, Record<string, unknown>> = {
        ...(parsed.userOverrides || {}),
      };
      let overridesChanged = false;
      for (const resultAcc of results) {
        const remote = remotes.find((r) => r.id === resultAcc.id);
        const existingOv = nextOverrides[resultAcc.id] as
          | {
              userId: string;
              email?: string;
              city?: string;
              countryCode?: string;
              photoUrl?: string;
              contactOverride?: string;
              blocked?: boolean;
              accountStatus?: string;
              autoVerified?: boolean;
              autoVerifyCheckedAt?: string;
              rejectReason?: string;
              walletBalance?: number;
              ordersCount?: number;
              totalSpent?: number;
              cancelCount?: number;
              promoHistory?: string[];
            }
          | undefined;
        const effectiveAppStatus = remote?.approvalStatus || resultAcc.approvalStatus || 'approved';
        const mappedAdminStatus =
          effectiveAppStatus === 'approved' ? 'active' : effectiveAppStatus;
        const serverWalletTotal =
          Number(resultAcc.walletBalance ?? 0) + Number(resultAcc.bonusBalance ?? 0);
        const nextWalletBalance =
          existingOv && typeof existingOv.walletBalance === 'number' && existingOv.walletBalance > 0
            ? Math.max(existingOv.walletBalance, serverWalletTotal)
            : serverWalletTotal;
        const nextOrdersCount = Math.max(
          Number(existingOv?.ordersCount ?? 0),
          Number(resultAcc.ordersCount ?? 0)
        );
        const nextTotalSpent = Math.max(
          Number(existingOv?.totalSpent ?? 0),
          Number(resultAcc.totalSpent ?? 0)
        );
        const nextCancelCount = Math.max(
          Number(existingOv?.cancelCount ?? 0),
          Number(resultAcc.cancelCount ?? 0)
        );
        const nextOv = {
          userId: resultAcc.id,
          countryCode: resultAcc.countryCode,
          promoHistory: existingOv?.promoHistory ?? [],
          ...existingOv,
          city:
            (remote?.city && remote.city.trim()) ||
            existingOv?.city ||
            resultAcc.city ||
            resultAcc.customerCountry ||
            resultAcc.countryCode,
          email: resultAcc.email || existingOv?.email || '',
          photoUrl: resultAcc.photoUrl || existingOv?.photoUrl || '',
          contactOverride: resultAcc.mobile || existingOv?.contactOverride || '',
          walletBalance: nextWalletBalance,
          ordersCount: nextOrdersCount,
          totalSpent: nextTotalSpent,
          cancelCount: nextCancelCount,
          blocked: effectiveAppStatus === 'blocked' || effectiveAppStatus === 'rejected',
          accountStatus: mappedAdminStatus,
          ...(remote?.autoVerified !== undefined ? { autoVerified: Boolean(remote.autoVerified) } : {}),
          ...(remote?.autoVerifyCheckedAt !== undefined
            ? { autoVerifyCheckedAt: remote.autoVerifyCheckedAt }
            : {}),
          rejectReason:
            remote?.rejectReason !== undefined
              ? remote.rejectReason
              : effectiveAppStatus === 'approved'
                ? ''
                : existingOv?.rejectReason || '',
        };
        if (JSON.stringify(existingOv ?? null) !== JSON.stringify(nextOv)) {
          overridesChanged = true;
          nextOverrides[resultAcc.id] = nextOv;
        }
      }
      if (overridesChanged) {
        window.localStorage.setItem(
          'sc_super_admin_panel_v1',
          JSON.stringify({
            ...parsed,
            userOverrides: nextOverrides,
          })
        );
        window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
      }
    }
  } catch {
    // ignore storage read error
  }

  const session = getAuthSession();
  if (session.activeRole === 'customer' && session.customer?.id) {
    const matched = results.find((r) => r.id === session.customer?.id);
    if (matched && (matched.approvalStatus === 'rejected' || matched.approvalStatus === 'blocked')) {
      clearAuthSession();
    }
  }
  if (anyCustomerChanged) {
    window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));
  }
  return results;
}

export function upsertCustomerAccountFromServer(
  remote: Partial<CustomerAccount> & { id: string; name: string }
): CustomerAccount {
  return upsertCustomerAccountsBatchFromServer([remote])[0];
}

export const ALREADY_REGISTERED_ERROR = 'Already Registered';

export function findDuplicateAccountConflict(params: {
  country: CountryItem | null;
  mobile?: string;
  email?: string;
  excludeId?: string;
  ignoreSameCustomerId?: string;
  ignoreSamePartnerId?: string;
}): {
  conflict: boolean;
  role?: 'customer' | 'partner';
  serviceId?: string;
  matchedBy?: 'mobile' | 'email';
  error?: string;
} {
  const cleanEmail = (params.email || '').trim().toLowerCase();
  const rawMobile = (params.mobile || '').trim();
  const hasRealInputPhone = !isPlaceholderMobileValue(rawMobile);
  const localDigits = hasRealInputPhone
    ? normalizeLocalDigits(rawMobile, params.country || undefined)
    : '';
  const mobileToMatch =
    rawMobile.startsWith('+') || rawMobile.startsWith('00') ? rawMobile : localDigits;

  const customers = getCustomerAccounts();
  for (const acc of customers) {
    if (params.excludeId && acc.id === params.excludeId) continue;
    if (params.ignoreSameCustomerId && acc.id === params.ignoreSameCustomerId) continue;
    const accEmail = (acc.email || '').trim().toLowerCase();
    if (cleanEmail && accEmail && accEmail === cleanEmail) {
      return {
        conflict: true,
        role: 'customer',
        matchedBy: 'email',
        error: 'Already Registered — This email is already registered as a Customer account. Please log in instead.',
      };
    }
    if (
      hasRealInputPhone &&
      localDigits.length >= 6 &&
      matchesMobileWithCountry(acc.mobileKey, acc.mobile, params.country, mobileToMatch, acc.countryCode)
    ) {
      return {
        conflict: true,
        role: 'customer',
        matchedBy: 'mobile',
        error: 'Already Registered — This mobile number is already registered as a Customer account. Please log in instead.',
      };
    }
  }

  const partners = getPartnerAccounts();
  for (const acc of partners) {
    if (params.excludeId && acc.id === params.excludeId) continue;
    if (params.ignoreSamePartnerId && acc.id === params.ignoreSamePartnerId) continue;
    const accEmail = (acc.email || acc.registrationProfile?.email || '').trim().toLowerCase();
    const svcLabel = (acc.serviceId || 'Partner').toUpperCase();
    if (cleanEmail && accEmail && accEmail === cleanEmail) {
      return {
        conflict: true,
        role: 'partner',
        serviceId: acc.serviceId,
        matchedBy: 'email',
        error: `Already Registered — This email is already used by an existing ${svcLabel} Partner account. Please log in there or use another email.`,
      };
    }
    if (
      hasRealInputPhone &&
      localDigits.length >= 6 &&
      matchesMobileWithCountry(acc.mobileKey, acc.mobile, params.country, mobileToMatch, acc.countryCode)
    ) {
      return {
        conflict: true,
        role: 'partner',
        serviceId: acc.serviceId,
        matchedBy: 'mobile',
        error: `Already Registered — This mobile number is already used by an existing ${svcLabel} Partner account.`,
      };
    }
  }

  return { conflict: false };
}

export function registerCustomer(
  country: CountryItem | null,
  name: string,
  localMobile: string,
  password: string,
  photoUrl?: string,
  firebaseUid?: string,
  email?: string,
  customerDocs?: {
    city?: string;
    idNumber?: string;
    idExpiryDate?: string;
    profilePhoto?: UploadedMediaAsset;
    idFrontPhoto?: UploadedMediaAsset;
    idBackPhoto?: UploadedMediaAsset;
    passportPhoto?: UploadedMediaAsset;
    drivingLicenseOrVisaPhoto?: UploadedMediaAsset;
    selfiePhoto?: UploadedMediaAsset;
    documents?: Record<string, string>;
    otpVerified?: boolean;
    source?: string;
  }
):
  | {
      ok: true;
      pendingApproval: false;
      account: CustomerAccount;
      country: CountryItem;
      session: AuthSession;
    }
  | { ok: false; error: string } {
  if (!country) {
    return { ok: false, error: 'Please select your Country first.' };
  }
  const cleanName = name.trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  const hasMobileInput = localMobile.trim().length > 0;
  const localDigits = hasMobileInput ? normalizeLocalDigits(localMobile, country) : '';
  if (!cleanName) return { ok: false, error: 'Please enter your full name.' };
  if (cleanEmail && !isValidEmailAddress(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (!cleanEmail && localDigits.length < 6) {
    return { ok: false, error: 'Please enter a valid Gmail or mobile number.' };
  }
  if (hasMobileInput && localDigits.length < 6) {
    return { ok: false, error: 'Please enter a valid mobile number or leave it blank.' };
  }
  if (password.length < 4) return { ok: false, error: 'Password must be at least 4 characters.' };

  const duplicateConflict = findDuplicateAccountConflict({
    country,
    mobile: localDigits.length >= 6 ? localMobile : '',
    email: cleanEmail,
  });
  if (duplicateConflict.conflict) {
    return {
      ok: false,
      error: duplicateConflict.error || ALREADY_REGISTERED_ERROR,
    };
  }

  const mobileKey = localDigits.length >= 6 ? buildMobileKey(country, localMobile) : '';
  const fullMobile = localDigits.length >= 6 ? formatFullMobile(country, localMobile) : '';

  const accounts = getCustomerAccounts();
  const currentLang = getCurrentGlobalLanguageFromStorage();
  const nowIso = new Date().toISOString();
  const cleanCity = customerDocs?.city?.trim() || '';
  const newAccount: CustomerAccount = {
    id: firebaseUid?.trim() || `cust_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    ...(cleanEmail ? { email: cleanEmail } : {}),
    mobile: fullMobile,
    mobileKey,
    countryCode: country.code,
    dialCode: country.dialCode,
    customerCountry: country.name,
    customerCountryCode: country.dialCode,
    currency: country.currency,
    passwordHash: hashPassword(password),
    ...(photoUrl ? { photoUrl } : {}),
    ...(cleanCity ? { city: cleanCity } : {}),
    ...(customerDocs?.idNumber ? { idNumber: customerDocs.idNumber } : {}),
    ...(customerDocs?.idExpiryDate ? { idExpiryDate: customerDocs.idExpiryDate } : {}),
    ...(customerDocs?.profilePhoto ? { profilePhoto: customerDocs.profilePhoto } : {}),
    ...(customerDocs?.idFrontPhoto ? { idFrontPhoto: customerDocs.idFrontPhoto } : {}),
    ...(customerDocs?.idBackPhoto ? { idBackPhoto: customerDocs.idBackPhoto } : {}),
    ...(customerDocs?.passportPhoto ? { passportPhoto: customerDocs.passportPhoto } : {}),
    ...(customerDocs?.drivingLicenseOrVisaPhoto
      ? { drivingLicenseOrVisaPhoto: customerDocs.drivingLicenseOrVisaPhoto }
      : {}),
    ...(customerDocs?.selfiePhoto ? { selfiePhoto: customerDocs.selfiePhoto } : {}),
    ...(customerDocs?.documents ? { documents: customerDocs.documents } : {}),
    ...(customerDocs?.otpVerified !== undefined ? { otpVerified: customerDocs.otpVerified } : {}),
    ...(customerDocs?.source ? { source: customerDocs.source } : {}),
    preferredLanguage: currentLang,
    approvalStatus: 'approved',
    autoVerified: true,
    autoVerifyCheckedAt: nowIso,
    approvedAt: nowIso,
    createdAt: nowIso,
  };

  safeWriteJson(CUSTOMERS_STORAGE_KEY, [...accounts, newAccount]);
  saveCustomerPreferredLanguage(currentLang, newAccount);
  saveLastCustomerCountry(country.code);
  saveAppCountryCode(country.code);

  const session = saveAuthSession({
    activeRole: 'customer',
    customer: {
      id: newAccount.id,
      name: newAccount.name,
      mobile: newAccount.mobile,
      ...(newAccount.email ? { email: newAccount.email } : {}),
      ...(cleanCity ? { city: cleanCity } : {}),
      ...(newAccount.idNumber ? { idNumber: newAccount.idNumber } : {}),
      countryCode: country.code,
      dialCode: country.dialCode,
      customerCountry: newAccount.customerCountry || country.name,
      customerCountryCode: newAccount.customerCountryCode || country.dialCode,
      currency: country.currency,
      ...(newAccount.photoUrl ? { photoUrl: newAccount.photoUrl } : {}),
      preferredLanguage: currentLang,
    },
    partnersByService: {},
  });

  window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));

  return { ok: true, pendingApproval: false, account: newAccount, country, session };
}

export function loginCustomer(
  country: CountryItem | null,
  localMobile: string,
  password: string
):
  | { ok: true; session: AuthSession; country: CountryItem; account: CustomerAccount }
  | {
      ok: false;
      error: string;
      pendingApproval?: boolean;
      approvalStatus?: CustomerApprovalStatus;
      rejectReason?: string;
      account?: CustomerAccount;
    } {
  const cleanIdentifier = localMobile.trim();
  const isEmailInput = cleanIdentifier.includes('@');
  const localDigits = isEmailInput ? '' : normalizeLocalDigits(cleanIdentifier);
  if (!isEmailInput && localDigits.length < 6) {
    return { ok: false, error: 'Please enter a valid mobile number or email.' };
  }
  if (!isEmailInput && country?.code) {
    const phoneCheck = validatePhoneMatchesCountry(cleanIdentifier, country.code);
    if (!phoneCheck.ok) {
      return { ok: false, error: COUNTRY_PHONE_MISMATCH_ERROR };
    }
  }
  if (!password) return { ok: false, error: 'Please enter your password.' };

  const accounts = getCustomerAccounts();
  let matchedCandidates = accounts.filter((acc) =>
    isEmailInput
      ? Boolean(acc.email && acc.email.trim().toLowerCase() === cleanIdentifier.toLowerCase())
      : matchesMobileWithCountry(acc.mobileKey, acc.mobile, country, cleanIdentifier, acc.countryCode)
  );
  if (
    !isEmailInput &&
    matchedCandidates.length === 0 &&
    !cleanIdentifier.startsWith('+') &&
    !cleanIdentifier.startsWith('00')
  ) {
    matchedCandidates = accounts.filter((acc) =>
      matchesMobileLocalFallback(acc.mobileKey, acc.mobile, country, cleanIdentifier, acc.countryCode)
    );
  }
  const hashedInput = hashPassword(password);
  const account =
    matchedCandidates.find((acc) => acc.passwordHash === hashedInput) ?? matchedCandidates[0];
  if (!account) {
    return {
      ok: false,
      error: isEmailInput
        ? 'No customer account found with this email. Please Sign Up first.'
        : 'No customer account found with this mobile. Please Sign Up first.',
    };
  }

  if (account.passwordHash !== hashedInput) {
    return { ok: false, error: 'Incorrect password. Please try again.' };
  }
  if (account.countryCode && account.mobile && !isPlaceholderMobileValue(account.mobile)) {
    const storedCheck = validatePhoneMatchesCountry(account.mobile, account.countryCode);
    if (!storedCheck.ok) {
      return { ok: false, error: COUNTRY_PHONE_MISMATCH_ERROR };
    }
  }

  const snapshot = getCustomerApprovalSnapshot(account.id);
  const effectiveStatus: CustomerApprovalStatus = snapshot?.status ?? account.approvalStatus ?? 'approved';
  const effectiveReason = snapshot?.rejectReason ?? account.rejectReason;

  if (effectiveStatus === 'rejected') {
    return {
      ok: false,
      approvalStatus: 'rejected',
      rejectReason: effectiveReason,
      account,
      error: `Your customer account was Rejected by Admin.${effectiveReason ? ` Reason: ${effectiveReason}` : ''}`,
    };
  }
  if (effectiveStatus === 'blocked') {
    return {
      ok: false,
      approvalStatus: 'blocked',
      rejectReason: effectiveReason,
      account,
      error: `Your customer account is currently Blocked by Admin.${effectiveReason ? ` Reason: ${effectiveReason}` : ''}`,
    };
  }

  const resolvedCountry =
    findCountryByCode(account.countryCode) ??
    inferCountryFromPhone(account.mobile, account.countryCode) ??
    country;
  if (!resolvedCountry) {
    return { ok: false, error: 'Could not determine your account country.' };
  }
  saveLastCustomerCountry(resolvedCountry.code);
  saveAppCountryCode(resolvedCountry.code);

  const savedLang = getSavedLanguageForCustomer(account);
  const session = saveAuthSession({
    activeRole: 'customer',
    customer: {
      id: account.id,
      name: account.name,
      mobile: account.mobile,
      ...(account.email ? { email: account.email } : {}),
      countryCode: resolvedCountry.code,
      dialCode: resolvedCountry.dialCode,
      customerCountry: account.customerCountry || resolvedCountry.name,
      customerCountryCode: account.customerCountryCode || resolvedCountry.dialCode,
      currency: resolvedCountry.currency,
      ...(account.photoUrl ? { photoUrl: account.photoUrl } : {}),
      ...(savedLang ? { preferredLanguage: savedLang } : {}),
    },
    partnersByService: {},
  });

  return { ok: true, session, country: resolvedCountry, account };
}

export function signInOrLinkCustomerFromFirebase(params: {
  uid: string;
  name: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  city?: string;
  customerDocs?: {
    idNumber?: string;
    idExpiryDate?: string;
    profilePhoto?: UploadedMediaAsset;
    idFrontPhoto?: UploadedMediaAsset;
    idBackPhoto?: UploadedMediaAsset;
    passportPhoto?: UploadedMediaAsset;
    drivingLicenseOrVisaPhoto?: UploadedMediaAsset;
    selfiePhoto?: UploadedMediaAsset;
    documents?: Record<string, string>;
  };
  country: CountryItem;
}):
  | {
      ok: true;
      pendingApproval: boolean;
      session?: AuthSession;
      account: CustomerAccount;
      country: CountryItem;
    }
  | {
      ok: false;
      pendingApproval?: boolean;
      approvalStatus?: CustomerApprovalStatus;
      rejectReason?: string;
      account?: CustomerAccount;
      error: string;
    } {
  const cleanUid = params.uid.trim();
  const cleanEmail = (params.email || '').trim();
  const cleanName =
    params.name.trim() ||
    (cleanEmail ? cleanEmail.split('@')[0] : '') ||
    'Smart Choice Customer';
  const rawPhone =
    params.phone && !isPlaceholderMobileValue(params.phone) ? params.phone.trim() : '';
  const accounts = getCustomerAccounts();
  const existingIdx = accounts.findIndex(
    (a) =>
      a.id === cleanUid ||
      (cleanEmail && a.email && a.email.trim().toLowerCase() === cleanEmail.toLowerCase()) ||
      (rawPhone && matchesMobileWithCountry(a.mobileKey, a.mobile, params.country, rawPhone, a.countryCode))
  );
  const existingAcc = existingIdx >= 0 ? accounts[existingIdx] : undefined;

  const partnerConflict = findDuplicateAccountConflict({
    country: params.country,
    mobile: rawPhone || undefined,
    email: cleanEmail,
    ignoreSameCustomerId: existingAcc?.id || cleanUid,
  });
  if (partnerConflict.conflict) {
    return {
      ok: false,
      error: partnerConflict.error || ALREADY_REGISTERED_ERROR,
    };
  }

  const baseCountry =
    (existingAcc ? findCountryByCode(existingAcc.countryCode) : null) ?? params.country;
  const nowIso = new Date().toISOString();

  const existingSnapshot = existingAcc ? getCustomerApprovalSnapshot(existingAcc.id) : null;
  const rawExistingStatus = existingSnapshot?.status ?? existingAcc?.approvalStatus;
  const resolvedApprovalStatus: CustomerApprovalStatus =
    rawExistingStatus === 'blocked' || rawExistingStatus === 'rejected'
      ? rawExistingStatus
      : 'approved';

  const cleanCity = params.city?.trim() || existingAcc?.city;
  const existingRealMobile =
    existingAcc?.mobile && !isPlaceholderMobileValue(existingAcc.mobile) ? existingAcc.mobile : '';
  const resolvedMobile = existingRealMobile || rawPhone;
  const updatedAccount: CustomerAccount = {
    ...(existingAcc ?? {}),
    id: existingAcc?.id || cleanUid,
    name: cleanName,
    ...(cleanEmail ? { email: cleanEmail } : existingAcc?.email ? { email: existingAcc.email } : {}),
    mobile: resolvedMobile,
    mobileKey:
      existingRealMobile && existingAcc?.mobileKey
        ? existingAcc.mobileKey
        : buildMobileKey(baseCountry, resolvedMobile),
    countryCode: baseCountry.code,
    dialCode: baseCountry.dialCode,
    customerCountry: existingAcc?.customerCountry || baseCountry.name,
    customerCountryCode: existingAcc?.customerCountryCode || baseCountry.dialCode,
    currency: baseCountry.currency,
    passwordHash: existingAcc?.passwordHash || hashPassword(cleanUid),
    ...(params.photoUrl
      ? { photoUrl: params.photoUrl }
      : existingAcc?.photoUrl
        ? { photoUrl: existingAcc.photoUrl }
        : {}),
    ...(cleanCity ? { city: cleanCity } : {}),
    ...(params.customerDocs?.idNumber ? { idNumber: params.customerDocs.idNumber } : {}),
    ...(params.customerDocs?.idExpiryDate ? { idExpiryDate: params.customerDocs.idExpiryDate } : {}),
    ...(params.customerDocs?.profilePhoto ? { profilePhoto: params.customerDocs.profilePhoto } : {}),
    ...(params.customerDocs?.idFrontPhoto ? { idFrontPhoto: params.customerDocs.idFrontPhoto } : {}),
    ...(params.customerDocs?.idBackPhoto ? { idBackPhoto: params.customerDocs.idBackPhoto } : {}),
    ...(params.customerDocs?.passportPhoto ? { passportPhoto: params.customerDocs.passportPhoto } : {}),
    ...(params.customerDocs?.drivingLicenseOrVisaPhoto
      ? { drivingLicenseOrVisaPhoto: params.customerDocs.drivingLicenseOrVisaPhoto }
      : {}),
    ...(params.customerDocs?.selfiePhoto ? { selfiePhoto: params.customerDocs.selfiePhoto } : {}),
    ...(params.customerDocs?.documents
      ? { documents: { ...(existingAcc?.documents || {}), ...params.customerDocs.documents } }
      : {}),
    approvalStatus: resolvedApprovalStatus,
    ...(resolvedApprovalStatus === 'approved'
      ? {
          autoVerified: existingAcc?.autoVerified ?? true,
          autoVerifyCheckedAt: existingAcc?.autoVerifyCheckedAt || nowIso,
          approvedAt: existingAcc?.approvedAt || nowIso,
        }
      : {}),
    ...(existingAcc?.rejectReason ? { rejectReason: existingAcc.rejectReason } : {}),
    createdAt: existingAcc?.createdAt || nowIso,
  };

  const nextAccounts =
    existingIdx >= 0
      ? accounts.map((a, i) => (i === existingIdx ? updatedAccount : a))
      : [...accounts, updatedAccount];
  safeWriteJson(CUSTOMERS_STORAGE_KEY, nextAccounts);
  saveLastCustomerCountry(baseCountry.code);
  saveAppCountryCode(baseCountry.code);
  window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));

  if (resolvedApprovalStatus === 'rejected') {
    return {
      ok: false,
      approvalStatus: 'rejected',
      rejectReason: existingSnapshot?.rejectReason ?? updatedAccount.rejectReason,
      account: updatedAccount,
      error: `Your customer account was Rejected by Admin.${updatedAccount.rejectReason ? ` Reason: ${updatedAccount.rejectReason}` : ''}`,
    };
  }
  if (resolvedApprovalStatus === 'blocked') {
    return {
      ok: false,
      approvalStatus: 'blocked',
      rejectReason: existingSnapshot?.rejectReason ?? updatedAccount.rejectReason,
      account: updatedAccount,
      error: 'Your customer account is currently Blocked by Admin.',
    };
  }

  const savedLang = getSavedLanguageForCustomer(updatedAccount) || getCurrentGlobalLanguageFromStorage();
  const session = saveAuthSession({
    activeRole: 'customer',
    customer: {
      id: updatedAccount.id,
      name: updatedAccount.name,
      mobile: updatedAccount.mobile,
      ...(updatedAccount.email ? { email: updatedAccount.email } : {}),
      countryCode: baseCountry.code,
      dialCode: baseCountry.dialCode,
      customerCountry: updatedAccount.customerCountry || baseCountry.name,
      customerCountryCode: updatedAccount.customerCountryCode || baseCountry.dialCode,
      currency: baseCountry.currency,
      ...(updatedAccount.photoUrl ? { photoUrl: updatedAccount.photoUrl } : {}),
      preferredLanguage: savedLang,
    },
    partnersByService: {},
  });

  return { ok: true, pendingApproval: false, session, account: updatedAccount, country: baseCountry };
}

export interface PartnerDocStatusSummary {
  id: string;
  type: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectReason?: string;
}

export interface PartnerExpiredDocumentInfo {
  field: 'idExpiryDate' | 'tradeLicenseExpiryDate' | 'drivingLicenseExpiryDate';
  label: string;
  expiryDate: string;
}

export function getPartnerNotifications(partnerId: string): PartnerNotificationItem[] {
  if (!partnerId) return [];
  const all = safeReadJson<PartnerNotificationItem[]>(PARTNER_NOTIFICATIONS_STORAGE_KEY, []);
  return all.filter((n) => n.partnerId === partnerId);
}

export function pushPartnerNotification(
  partnerId: string,
  item: Omit<PartnerNotificationItem, 'id' | 'partnerId' | 'createdAt' | 'read'>
): PartnerNotificationItem {
  const all = safeReadJson<PartnerNotificationItem[]>(PARTNER_NOTIFICATIONS_STORAGE_KEY, []);
  const entry: PartnerNotificationItem = {
    id: `pnotif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    partnerId,
    channel: item.channel,
    title: item.title,
    message: item.message,
    createdAt: new Date().toISOString(),
    read: false,
  };
  safeWriteJson(PARTNER_NOTIFICATIONS_STORAGE_KEY, [entry, ...all].slice(0, 200));
  window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
  return entry;
}

export function markPartnerNotificationsRead(partnerId: string): void {
  const all = safeReadJson<PartnerNotificationItem[]>(PARTNER_NOTIFICATIONS_STORAGE_KEY, []);
  const next = all.map((n) => (n.partnerId === partnerId ? { ...n, read: true } : n));
  safeWriteJson(PARTNER_NOTIFICATIONS_STORAGE_KEY, next);
  window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
}

export function getCustomerNotifications(customerId: string): CustomerNotificationItem[] {
  if (!customerId) return [];
  const all = safeReadJson<CustomerNotificationItem[]>(CUSTOMER_NOTIFICATIONS_STORAGE_KEY, []);
  return all.filter((n) => n.customerId === customerId);
}

export function pushCustomerNotification(
  customerId: string,
  item: Omit<CustomerNotificationItem, 'id' | 'customerId' | 'createdAt' | 'read'>
): CustomerNotificationItem {
  const all = safeReadJson<CustomerNotificationItem[]>(CUSTOMER_NOTIFICATIONS_STORAGE_KEY, []);
  const entry: CustomerNotificationItem = {
    id: `cnotif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    customerId,
    channel: item.channel,
    title: item.title,
    message: item.message,
    createdAt: new Date().toISOString(),
    read: false,
  };
  safeWriteJson(CUSTOMER_NOTIFICATIONS_STORAGE_KEY, [entry, ...all].slice(0, 200));
  window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));
  return entry;
}

export function markCustomerNotificationsRead(customerId: string): void {
  const all = safeReadJson<CustomerNotificationItem[]>(CUSTOMER_NOTIFICATIONS_STORAGE_KEY, []);
  const next = all.map((n) => (n.customerId === customerId ? { ...n, read: true } : n));
  safeWriteJson(CUSTOMER_NOTIFICATIONS_STORAGE_KEY, next);
  window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));
}

export async function fetchServerNotificationsForAccount(userId: string): Promise<
  Array<{
    id: string;
    userId: string;
    role: string;
    type: string;
    title: string;
    message: string;
    createdAt: string;
  }>
> {
  if (!userId) return [];
  try {
    const res = await fetchAuthWithTimeout(
      `/api/app/notifications?userId=${encodeURIComponent(userId)}`,
      {},
      4500
    );
    if (!res.ok) return [];
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      notifications?: Array<{
        id: string;
        userId: string;
        role: string;
        type: string;
        title: string;
        message: string;
        createdAt: string;
      }>;
    } | null;
    return Array.isArray(data?.notifications) ? data.notifications : [];
  } catch {
    return [];
  }
}

export function dispatchPartnerApprovalNotifications(
  partnerId: string,
  partnerName: string,
  mobile?: string,
  email?: string
): void {
  const smsTarget = mobile ? ` (${mobile})` : '';
  const emailTarget = email ? ` (${email})` : '';
  pushPartnerNotification(partnerId, {
    channel: 'sms',
    title: 'SMS Sent: Your Account Is Active',
    message: `SMS delivered${smsTarget}: Congratulations ${partnerName}! Your Account Is Active. You can now log in, accept terms, and go Online.`,
  });
  pushPartnerNotification(partnerId, {
    channel: 'email',
    title: 'Email Sent: Your Account Is Active',
    message: `Email delivered${emailTarget}: Welcome ${partnerName}! Your Smart Choice Partner Account Is Active and approved by Admin.`,
  });
}

export function getPartnerExpiredDocuments(
  account?: PartnerAccount | null
): PartnerExpiredDocumentInfo[] {
  if (!account?.registrationProfile) return [];
  const rp = account.registrationProfile;
  const today = new Date().toISOString().slice(0, 10);
  const expired: PartnerExpiredDocumentInfo[] = [];

  if (rp.idExpiryDate && rp.idExpiryDate.trim() && rp.idExpiryDate.trim() < today) {
    expired.push({
      field: 'idExpiryDate',
      label: 'National / ID',
      expiryDate: rp.idExpiryDate,
    });
  }

  const tradeExp =
    rp.tradeLicenseExpiryDate ||
    rp.spaDetails?.tradeLicenseExpiryDate ||
    rp.eatsDetails?.tradeLicenseExpiryDate ||
    rp.martDetails?.tradeLicenseExpiryDate ||
    rp.marketplaceDetails?.tradeLicenseExpiryDate;
  if (tradeExp && tradeExp.trim() && tradeExp.trim() < today) {
    expired.push({
      field: 'tradeLicenseExpiryDate',
      label: 'Trade License',
      expiryDate: tradeExp,
    });
  }

  const dlExp =
    rp.driveDetails?.drivingLicenseExpiryDate || rp.taxiDetails?.drivingLicenseExpiryDate;
  if (dlExp && dlExp.trim() && dlExp.trim() < today) {
    expired.push({
      field: 'drivingLicenseExpiryDate',
      label: 'Driving License',
      expiryDate: dlExp,
    });
  }

  return expired;
}

export function getPartnerApprovalSnapshot(partnerId: string): {
  status: PartnerApprovalStatus;
  rejectReason?: string;
  moreDocsRequestNote?: string;
  requestedDocs?: string[];
  documents: PartnerDocStatusSummary[];
} | null {
  const account = getPartnerAccounts().find((a) => a.id === partnerId);
  let riderApprovalStatus: PartnerApprovalStatus | undefined;
  try {
    const rawDelivery = window.localStorage.getItem('sc_delivery_boy_store_v1');
    if (rawDelivery) {
      const parsedDelivery = JSON.parse(rawDelivery) as {
        riders?: Record<string, { approvalStatus?: PartnerApprovalStatus }>;
      };
      riderApprovalStatus = parsedDelivery?.riders?.[partnerId]?.approvalStatus;
    }
  } catch {
    // ignore delivery store read error
  }
  try {
    const raw = window.localStorage.getItem('sc_super_admin_panel_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as {
        providers?: Array<{
          id: string;
          status?: PartnerApprovalStatus;
          rejectReason?: string;
          moreDocsRequestNote?: string;
          requestedDocs?: string[];
          documents?: PartnerDocStatusSummary[];
        }>;
      };
      const matched = parsed.providers?.find((p) => p.id === partnerId);
      if (matched) {
        const matchedStatus = matched.status ?? 'pending';
        // Never allow a stale local 'pending' record to lock out a server/admin-approved partner account
        const resolvedStatus: PartnerApprovalStatus =
          matchedStatus === 'pending' &&
          (account?.approvalStatus === 'approved' || riderApprovalStatus === 'approved')
            ? 'approved'
            : matchedStatus;
        return {
          status: resolvedStatus,
          rejectReason: matched.rejectReason ?? account?.rejectReason,
          moreDocsRequestNote: matched.moreDocsRequestNote ?? account?.moreDocsRequestNote,
          requestedDocs: matched.requestedDocs ?? account?.requestedDocs,
          documents: Array.isArray(matched.documents) ? matched.documents : [],
        };
      }
    }
  } catch {
    // ignore storage read error
  }
  if (!account) {
    if (riderApprovalStatus) {
      return {
        status: riderApprovalStatus,
        documents: [],
      };
    }
    return null;
  }
  return {
    status:
      account.approvalStatus === 'pending' && riderApprovalStatus === 'approved'
        ? 'approved'
        : account.approvalStatus ?? riderApprovalStatus ?? 'approved',
    rejectReason: account.rejectReason,
    moreDocsRequestNote: account.moreDocsRequestNote,
    requestedDocs: account.requestedDocs,
    documents: [],
  };
}

function syncDeliveryStoreRiderApprovalIfPresent(
  partnerId: string,
  status: PartnerApprovalStatus
): void {
  if (typeof window === 'undefined' || !partnerId) return;
  try {
    const raw = window.localStorage.getItem('sc_delivery_boy_store_v1');
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      riders?: Record<string, { approvalStatus?: string; isOnline?: boolean; updatedAtIso?: string }>;
    };
    const existing = parsed?.riders?.[partnerId];
    if (!existing) return;
    const mapped =
      status === 'approved'
        ? 'approved'
        : status === 'rejected'
          ? 'rejected'
          : status === 'blocked' || status === 'suspended' || status === 'cancelled'
            ? 'blocked'
            : 'pending';
    parsed.riders![partnerId] = {
      ...existing,
      approvalStatus: mapped,
      ...(mapped !== 'approved' ? { isOnline: false } : {}),
      updatedAtIso: new Date().toISOString(),
    };
    window.localStorage.setItem('sc_delivery_boy_store_v1', JSON.stringify(parsed));
    window.dispatchEvent(new CustomEvent('sc-delivery-boy-store-updated'));
  } catch {
    // ignore storage errors
  }
}

export function updatePartnerAccountApproval(
  partnerId: string,
  status: PartnerApprovalStatus,
  rejectReason?: string,
  moreDocsRequestNote?: string,
  requestedDocs?: string[]
): void {
  const accounts = getPartnerAccounts();
  const idx = accounts.findIndex((a) => a.id === partnerId);
  if (idx === -1) return;
  const updated = [...accounts];
  const prev = updated[idx];
  const nowIso = new Date().toISOString();
  const sevenDayIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const becomingApproved = status === 'approved' && prev.approvalStatus !== 'approved';
  const promoFields =
    status === 'approved'
      ? {
          approvedAt: becomingApproved ? nowIso : prev.approvedAt || nowIso,
          featuredUntil: becomingApproved ? sevenDayIso : prev.featuredUntil || sevenDayIso,
        }
      : {};
  updated[idx] = {
    ...prev,
    approvalStatus: status,
    rejectReason: rejectReason !== undefined ? rejectReason : prev.rejectReason,
    ...(moreDocsRequestNote !== undefined ? { moreDocsRequestNote } : {}),
    ...(requestedDocs !== undefined ? { requestedDocs } : {}),
    ...promoFields,
  };
  safeWriteJson(PARTNERS_STORAGE_KEY, updated);
  syncDeliveryStoreRiderApprovalIfPresent(partnerId, status);

  if (becomingApproved) {
    dispatchPartnerApprovalNotifications(
      prev.id,
      prev.name,
      prev.mobile,
      prev.email || prev.registrationProfile?.email
    );
  } else if (
    status === 'more_docs_requested' &&
    moreDocsRequestNote &&
    moreDocsRequestNote !== prev.moreDocsRequestNote
  ) {
    pushPartnerNotification(prev.id, {
      channel: 'system',
      title: 'Admin Requested Additional Documents',
      message: moreDocsRequestNote,
    });
  }
}

export function updatePartnerAccountFromAdmin(
  partnerId: string,
  patch: {
    name?: string;
    email?: string;
    mobile?: string;
    whatsappNumber?: string;
    partnerCity?: string;
    countryCode?: string;
    partnerCountry?: string;
    partnerCountryCode?: string;
    dialCode?: string;
    currency?: string;
    photoUrl?: string;
    photoFilePath?: string;
    approvalStatus?: PartnerApprovalStatus;
    autoVerified?: boolean;
    autoVerifyCheckedAt?: string;
    rejectReason?: string;
    moreDocsRequestNote?: string;
    requestedDocs?: string[];
    approvedAt?: string;
    featuredUntil?: string;
    vehicleDetails?: PartnerVehicleDetails;
    registrationProfilePatch?: Partial<PartnerRegistrationProfile>;
  }
): void {
  const accounts = getPartnerAccounts();
  const idx = accounts.findIndex((a) => a.id === partnerId);
  if (idx !== -1) {
    const updated = [...accounts];
    const prev = updated[idx];
    const nowIso = new Date().toISOString();
    const sevenDayIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const becomingApproved =
      patch.approvalStatus === 'approved' && prev.approvalStatus !== 'approved';
    const autoPromoFields =
      patch.approvalStatus === 'approved' && !patch.approvedAt && !patch.featuredUntil
        ? {
            approvedAt: becomingApproved ? nowIso : prev.approvedAt || nowIso,
            featuredUntil: becomingApproved ? sevenDayIso : prev.featuredUntil || sevenDayIso,
          }
        : {};

    const rpPatch = patch.registrationProfilePatch;
    const prevRp = prev.registrationProfile ?? ({} as PartnerRegistrationProfile);
    const mergedRegistrationProfile: PartnerRegistrationProfile | undefined = rpPatch
      ? {
          ...prevRp,
          ...rpPatch,
          bankDetails:
            rpPatch.bankDetails || prevRp.bankDetails
              ? {
                  ...(prevRp.bankDetails ?? {
                    bankName: '',
                    accountHolderName: '',
                    accountNumber: '',
                    iban: '',
                  }),
                  ...(rpPatch.bankDetails ?? {}),
                }
              : prevRp.bankDetails,
          spaDetails:
            rpPatch.spaDetails || prevRp.spaDetails
              ? {
                  ...(prevRp.spaDetails ?? ({} as NonNullable<PartnerRegistrationProfile['spaDetails']>)),
                  ...(rpPatch.spaDetails ?? {}),
                }
              : undefined,
          eatsDetails:
            rpPatch.eatsDetails || prevRp.eatsDetails
              ? {
                  ...(prevRp.eatsDetails ?? ({} as NonNullable<PartnerRegistrationProfile['eatsDetails']>)),
                  ...(rpPatch.eatsDetails ?? {}),
                }
              : undefined,
          martDetails:
            rpPatch.martDetails || prevRp.martDetails
              ? {
                  ...(prevRp.martDetails ?? ({} as NonNullable<PartnerRegistrationProfile['martDetails']>)),
                  ...(rpPatch.martDetails ?? {}),
                }
              : undefined,
          marketplaceDetails:
            rpPatch.marketplaceDetails || prevRp.marketplaceDetails
              ? {
                  ...(prevRp.marketplaceDetails ??
                    ({} as NonNullable<PartnerRegistrationProfile['marketplaceDetails']>)),
                  ...(rpPatch.marketplaceDetails ?? {}),
                }
              : undefined,
          homeServiceDetails:
            rpPatch.homeServiceDetails || prevRp.homeServiceDetails
              ? {
                  ...(prevRp.homeServiceDetails ??
                    ({} as NonNullable<PartnerRegistrationProfile['homeServiceDetails']>)),
                  ...(rpPatch.homeServiceDetails ?? {}),
                }
              : undefined,
          driveDetails:
            rpPatch.driveDetails || prevRp.driveDetails
              ? {
                  ...(prevRp.driveDetails ??
                    ({} as NonNullable<PartnerRegistrationProfile['driveDetails']>)),
                  ...(rpPatch.driveDetails ?? {}),
                }
              : undefined,
          taxiDetails:
            rpPatch.taxiDetails || prevRp.taxiDetails
              ? {
                  ...(prevRp.taxiDetails ?? ({} as NonNullable<PartnerRegistrationProfile['taxiDetails']>)),
                  ...(rpPatch.taxiDetails ?? {}),
                }
              : undefined,
        }
      : prev.registrationProfile;

    updated[idx] = {
      ...prev,
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.email !== undefined ? { email: patch.email } : {}),
      ...(patch.mobile !== undefined
        ? {
            mobile: patch.mobile,
            mobileKey: normalizeMobile(patch.mobile).replace(/\D/g, '') || prev.mobileKey,
          }
        : {}),
      ...(patch.whatsappNumber !== undefined ? { whatsappNumber: patch.whatsappNumber } : {}),
      ...(patch.partnerCity !== undefined ? { partnerCity: patch.partnerCity } : {}),
      ...(patch.countryCode !== undefined ? { countryCode: patch.countryCode } : {}),
      ...(patch.partnerCountry !== undefined ? { partnerCountry: patch.partnerCountry } : {}),
      ...(patch.partnerCountryCode !== undefined
        ? { partnerCountryCode: patch.partnerCountryCode }
        : {}),
      ...(patch.dialCode !== undefined ? { dialCode: patch.dialCode } : {}),
      ...(patch.currency !== undefined ? { currency: patch.currency } : {}),
      ...(patch.photoUrl !== undefined ? { photoUrl: patch.photoUrl } : {}),
      ...(patch.photoFilePath !== undefined ? { photoFilePath: patch.photoFilePath } : {}),
      ...(patch.approvalStatus !== undefined ? { approvalStatus: patch.approvalStatus } : {}),
      ...(patch.autoVerified !== undefined ? { autoVerified: patch.autoVerified } : {}),
      ...(patch.autoVerifyCheckedAt !== undefined
        ? { autoVerifyCheckedAt: patch.autoVerifyCheckedAt }
        : {}),
      ...(patch.rejectReason !== undefined ? { rejectReason: patch.rejectReason } : {}),
      ...(patch.moreDocsRequestNote !== undefined
        ? { moreDocsRequestNote: patch.moreDocsRequestNote }
        : {}),
      ...(patch.requestedDocs !== undefined ? { requestedDocs: patch.requestedDocs } : {}),
      ...(patch.approvedAt !== undefined ? { approvedAt: patch.approvedAt } : {}),
      ...(patch.featuredUntil !== undefined ? { featuredUntil: patch.featuredUntil } : {}),
      ...(patch.vehicleDetails !== undefined ? { vehicleDetails: patch.vehicleDetails } : {}),
      ...(mergedRegistrationProfile ? { registrationProfile: mergedRegistrationProfile } : {}),
      ...autoPromoFields,
    };
    safeWriteJson(PARTNERS_STORAGE_KEY, updated);

    if (becomingApproved) {
      dispatchPartnerApprovalNotifications(
        prev.id,
        patch.name ?? prev.name,
        patch.mobile ?? prev.mobile,
        patch.email ?? prev.email ?? prev.registrationProfile?.email
      );
    }
  }

  const session = getAuthSession();
  if (session.activeRole === 'partner') {
    let sessionChanged = false;
    const nextPartners = { ...session.partnersByService };
    const shouldRevokeSession =
      patch.approvalStatus === 'pending' ||
      patch.approvalStatus === 'rejected' ||
      patch.approvalStatus === 'cancelled' ||
      patch.approvalStatus === 'more_docs_requested';
    for (const [svcKey, partnerSess] of Object.entries(nextPartners)) {
      if (partnerSess.id === partnerId) {
        sessionChanged = true;
        if (shouldRevokeSession) {
          delete nextPartners[svcKey];
        } else {
          nextPartners[svcKey] = {
            ...partnerSess,
            ...(patch.name !== undefined ? { name: patch.name } : {}),
            ...(patch.email !== undefined ? { email: patch.email } : {}),
            ...(patch.mobile !== undefined ? { mobile: patch.mobile } : {}),
            ...(patch.whatsappNumber !== undefined ? { whatsappNumber: patch.whatsappNumber } : {}),
            ...(patch.partnerCity !== undefined ? { partnerCity: patch.partnerCity } : {}),
            ...(patch.countryCode !== undefined ? { countryCode: patch.countryCode } : {}),
            ...(patch.partnerCountry !== undefined ? { partnerCountry: patch.partnerCountry } : {}),
            ...(patch.photoUrl !== undefined ? { photoUrl: patch.photoUrl } : {}),
            ...(patch.vehicleDetails !== undefined ? { vehicleDetails: patch.vehicleDetails } : {}),
          };
        }
      }
    }
    if (sessionChanged) {
      const hasRemaining = Object.keys(nextPartners).length > 0;
      saveAuthSession(
        hasRemaining
          ? { ...session, partnersByService: nextPartners }
          : { activeRole: null, customer: null, partnersByService: {} }
      );
    }
  }
  if (patch.approvalStatus !== undefined) {
    syncDeliveryStoreRiderApprovalIfPresent(partnerId, patch.approvalStatus);
  }
  window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
}

export function handleRemotePartnerDeleted(partnerId: string): void {
  if (typeof window === 'undefined' || !partnerId) return;
  const accounts = getPartnerAccounts();
  const nextAccounts = accounts.filter((a) => a.id !== partnerId);
  if (nextAccounts.length !== accounts.length) {
    safeWriteJson(PARTNERS_STORAGE_KEY, nextAccounts);
  }

  try {
    const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
    if (rawPanel) {
      const parsed = JSON.parse(rawPanel) as {
        providers?: Array<{ id?: string }>;
        [k: string]: unknown;
      };
      if (Array.isArray(parsed.providers)) {
        const nextProviders = parsed.providers.filter((p) => p?.id !== partnerId);
        if (nextProviders.length !== parsed.providers.length) {
          window.localStorage.setItem(
            'sc_super_admin_panel_v1',
            JSON.stringify({ ...parsed, providers: nextProviders })
          );
          window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
        }
      }
    }
  } catch {
    // ignore storage read error
  }

  try {
    const rawDel = window.localStorage.getItem('sc_delivery_boy_store_v1');
    if (rawDel) {
      const parsedDel = JSON.parse(rawDel) as {
        riders?: Record<string, unknown>;
        [k: string]: unknown;
      };
      if (parsedDel.riders && partnerId in parsedDel.riders) {
        const nextRiders = { ...parsedDel.riders };
        delete nextRiders[partnerId];
        window.localStorage.setItem(
          'sc_delivery_boy_store_v1',
          JSON.stringify({ ...parsedDel, riders: nextRiders })
        );
        window.dispatchEvent(new CustomEvent('sc-delivery-boy-store-updated'));
      }
    }
  } catch {
    // ignore storage read error
  }

  const sess = getAuthSession();
  if (sess.activeRole === 'partner') {
    let changed = false;
    const nextPartners = { ...sess.partnersByService };
    for (const [svcKey, partnerSess] of Object.entries(nextPartners)) {
      if (partnerSess.id === partnerId) {
        delete nextPartners[svcKey];
        changed = true;
      }
    }
    if (changed) {
      const hasRemaining = Object.keys(nextPartners).length > 0;
      saveAuthSession(
        hasRemaining
          ? { ...sess, partnersByService: nextPartners }
          : { activeRole: null, customer: null, partnersByService: {} }
      );
    }
  }
  window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
}

export function updatePartnerWhatsAppNumber(
  partnerId: string,
  whatsappNumber: string
): void {
  const clean = whatsappNumber.trim().slice(0, 32);
  updatePartnerAccountFromAdmin(partnerId, {
    whatsappNumber: clean,
    registrationProfilePatch: { whatsappNumber: clean },
  });
}

export function updatePartnerDocumentStatusInLocalStorage(
  partnerId: string,
  docKey: string,
  status: 'pending' | 'approved' | 'rejected',
  rejectReason?: string,
  extra?: { downloadUrl?: string; storagePath?: string }
): void {
  const nowIso = new Date().toISOString();
  const accounts = getPartnerAccounts();
  const idx = accounts.findIndex((a) => a.id === partnerId);
  if (idx !== -1) {
    const prev = accounts[idx];
    const prevRp = prev.registrationProfile ?? ({} as PartnerRegistrationProfile);
    const prevStatuses = prevRp.documentStatuses ?? {};
    const nextDocEntry = {
      ...(prevStatuses[docKey] || {}),
      status,
      ...(rejectReason !== undefined ? { rejectReason } : {}),
      reviewedAt: nowIso,
      ...(extra?.downloadUrl ? { downloadUrl: extra.downloadUrl } : {}),
      ...(extra?.storagePath ? { storagePath: extra.storagePath } : {}),
    };
    const nextRp: PartnerRegistrationProfile = {
      ...prevRp,
      documentStatuses: {
        ...prevStatuses,
        [docKey]: nextDocEntry,
      },
    };
    const updated = [...accounts];
    updated[idx] = { ...prev, registrationProfile: nextRp };
    safeWriteJson(PARTNERS_STORAGE_KEY, updated);
  }

  try {
    const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
    if (rawPanel) {
      const parsed = JSON.parse(rawPanel) as {
        providers?: Array<Record<string, unknown>>;
      };
      if (Array.isArray(parsed.providers)) {
        const nextProviders = parsed.providers.map((p) => {
          if (p.id !== partnerId) return p;
          const prevRp = (p.registrationProfile as PartnerRegistrationProfile | undefined) ??
            ({} as PartnerRegistrationProfile);
          const prevStatuses = prevRp.documentStatuses ?? {};
          return {
            ...p,
            registrationProfile: {
              ...prevRp,
              documentStatuses: {
                ...prevStatuses,
                [docKey]: {
                  ...(prevStatuses[docKey] || {}),
                  status,
                  ...(rejectReason !== undefined ? { rejectReason } : {}),
                  reviewedAt: nowIso,
                  ...(extra?.downloadUrl ? { downloadUrl: extra.downloadUrl } : {}),
                  ...(extra?.storagePath ? { storagePath: extra.storagePath } : {}),
                },
              },
            },
          };
        });
        window.localStorage.setItem(
          'sc_super_admin_panel_v1',
          JSON.stringify({ ...parsed, providers: nextProviders })
        );
      }
    }
  } catch {
    // ignore storage quota errors
  }

  window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
}

export function upsertPartnerAccountsBatchFromServer(
  remotes: Array<
    Partial<PartnerAccount> & {
      id: string;
      serviceId: string;
      originalServiceId?: string;
      name: string;
    }
  >
): PartnerAccount[] {
  if (!Array.isArray(remotes) || remotes.length === 0) return [];
  let accounts = [...getPartnerAccounts()];
  const byId = new Map<string, number>();
  accounts.forEach((a, i) => {
    byId.set(a.id, i);
    if (a.partnerUid) byId.set(a.partnerUid, i);
    if (Array.isArray(a.aliases)) {
      for (const al of a.aliases) {
        const cleanAl = String(al || '').trim();
        if (cleanAl && !byId.has(cleanAl)) byId.set(cleanAl, i);
      }
    }
  });
  const nowIso = new Date().toISOString();

  let anyPartnerChanged = false;
  const touchedAccounts: PartnerAccount[] = [];
  const results: PartnerAccount[] = [];

  for (const remote of remotes) {
    if (!remote?.id || !remote?.name) continue;
    const remoteAny = remote as { aliases?: unknown[]; partnerUid?: string; phone?: string; city?: string };
    let idx = byId.get(remote.id) ?? -1;
    if (idx === -1 && remoteAny.partnerUid) {
      idx = byId.get(String(remoteAny.partnerUid).trim()) ?? -1;
    }
    if (idx === -1 && Array.isArray(remoteAny.aliases)) {
      for (const al of remoteAny.aliases) {
        const foundIdx = byId.get(String(al || '').trim());
        if (foundIdx !== undefined) {
          idx = foundIdx;
          break;
        }
      }
    }
    if (idx === -1) {
      const remEmail = (remote.email || '').trim().toLowerCase();
      const remDigits = String(remote.mobile || remoteAny.phone || '').replace(/\D/g, '').slice(-8);
      idx = accounts.findIndex((a) => {
        if (a.serviceId !== normalizePartnerServiceKey(remote.originalServiceId || remote.serviceId)) {
          return false;
        }
        const aEmail = (a.email || '').trim().toLowerCase();
        const aDigits = (a.mobile || '').replace(/\D/g, '').slice(-8);
        return Boolean((remEmail && aEmail === remEmail) || (remDigits.length >= 7 && aDigits === remDigits));
      });
    }
    const prev = idx !== -1 ? accounts[idx] : undefined;
    const canonicalAccountId =
      prev && !prev.id.startsWith('part_') && !prev.id.startsWith('u_drv_') && (remote.id.startsWith('part_') || remote.id.startsWith('u_drv_'))
        ? prev.id
        : remote.id;
    const mergedAliases = Array.from(
      new Set(
        [
          ...(Array.isArray(prev?.aliases) ? prev.aliases : []),
          ...(Array.isArray(remoteAny.aliases) ? remoteAny.aliases : []),
          prev?.id,
          prev?.partnerUid,
          remote.id,
          remoteAny.partnerUid,
        ]
          .map((x) => String(x || '').trim())
          .filter(Boolean)
      )
    );
    const mergedPartnerUid = String(remoteAny.partnerUid || prev?.partnerUid || '').trim();
    const rawMobile = String(remote.mobile || (remote as { phone?: string }).phone || '').trim();
    const inferredFromPhone = rawMobile ? inferCountryFromPhone(rawMobile)?.code : undefined;
    const countryCode = (
      remote.countryCode ||
      remote.registrationProfile?.countryCode ||
      inferredFromPhone ||
      prev?.countryCode ||
      'AE'
    ).toUpperCase();
    const country = findCountryByCode(countryCode) ?? findCountryByCode('AE')!;
    const rawSvcCandidate =
      remote.originalServiceId === 'taxi' || prev?.serviceId === 'taxi'
        ? remote.originalServiceId || prev?.serviceId || remote.serviceId
        : remote.serviceId || prev?.serviceId || 'drive';
    const resolvedServiceId = normalizePartnerServiceKey(rawSvcCandidate) || 'drive';

    const resolvedCity = String(
      remote.partnerCity ||
        (remote as { city?: string }).city ||
        remote.registrationProfile?.city ||
        prev?.partnerCity ||
        prev?.registrationProfile?.city ||
        ''
    ).trim();

    if (idx !== -1 && prev) {
      const lockedIso = prev.countryCode || country.code;
      const lockedCountry = findCountryByCode(lockedIso) ?? country;
      const resolvedApproval =
        prev.approvalStatus === 'approved' && remote.approvalStatus === 'pending'
          ? 'approved'
          : remote.approvalStatus || prev.approvalStatus;
      const prevShopTs = Date.parse(String(prev.registrationProfile?.shopProfileUpdatedAt || '')) || 0;
      const remoteShopTs = Date.parse(String(remote.registrationProfile?.shopProfileUpdatedAt || '')) || 0;
      const keepLocalShopProfile = prevShopTs > 0 && prevShopTs > remoteShopTs;

      const prevRp = prev.registrationProfile;
      const remRp = remote.registrationProfile;
      const mergedRemoteRp =
        remRp || prevRp
          ? ({
              ...(prevRp || {}),
              ...(remRp || {}),
              bankDetails:
                remRp?.hasBankAccount === false
                  ? remRp.bankDetails
                  : {
                      ...(prevRp?.bankDetails || {}),
                      ...(remRp?.bankDetails || {}),
                    },
              ...(Array.isArray(remRp?.savedPayoutAccounts)
                ? { savedPayoutAccounts: remRp.savedPayoutAccounts }
                : prevRp?.savedPayoutAccounts
                  ? { savedPayoutAccounts: prevRp.savedPayoutAccounts }
                  : {}),
              ...(remRp?.eatsDetails || prevRp?.eatsDetails
                ? {
                    eatsDetails: {
                      ...(prevRp?.eatsDetails || {}),
                      ...(remRp?.eatsDetails || {}),
                      ...(keepLocalShopProfile && prevRp?.eatsDetails
                        ? {
                            restaurantName: prevRp.eatsDetails.restaurantName,
                            address: prevRp.eatsDetails.address,
                            openTime: prevRp.eatsDetails.openTime,
                            closeTime: prevRp.eatsDetails.closeTime,
                          }
                        : {}),
                    },
                  }
                : {}),
              ...(remRp?.martDetails || prevRp?.martDetails
                ? {
                    martDetails: {
                      ...(prevRp?.martDetails || {}),
                      ...(remRp?.martDetails || {}),
                      ...(keepLocalShopProfile && prevRp?.martDetails
                        ? {
                            storeName: prevRp.martDetails.storeName,
                            address: prevRp.martDetails.address,
                            openTime: prevRp.martDetails.openTime,
                            closeTime: prevRp.martDetails.closeTime,
                          }
                        : {}),
                    },
                  }
                : {}),
              ...(remRp?.spaDetails || prevRp?.spaDetails
                ? {
                    spaDetails: {
                      ...(prevRp?.spaDetails || {}),
                      ...(remRp?.spaDetails || {}),
                      ...(keepLocalShopProfile && prevRp?.spaDetails
                        ? {
                            spaName: prevRp.spaDetails.spaName,
                            address: prevRp.spaDetails.address,
                            openTime: prevRp.spaDetails.openTime,
                            closeTime: prevRp.spaDetails.closeTime,
                          }
                        : {}),
                    },
                  }
                : {}),
              ...(remRp?.marketplaceDetails || prevRp?.marketplaceDetails
                ? {
                    marketplaceDetails: {
                      ...(prevRp?.marketplaceDetails || {}),
                      ...(remRp?.marketplaceDetails || {}),
                      ...(keepLocalShopProfile && prevRp?.marketplaceDetails
                        ? {
                            shopName: prevRp.marketplaceDetails.shopName,
                            shopAddress: prevRp.marketplaceDetails.shopAddress,
                          }
                        : {}),
                    },
                  }
                : {}),
              ...(keepLocalShopProfile && prevRp
                ? {
                    businessName: prevRp.businessName,
                    fullAddress: prevRp.fullAddress,
                    shopAddress: prevRp.shopAddress,
                    city: prevRp.city,
                    area: prevRp.area,
                    workingHours: prevRp.workingHours,
                    shopProfileUpdatedAt: prevRp.shopProfileUpdatedAt,
                  }
                : {}),
            } as PartnerRegistrationProfile)
          : undefined;
      const nextAcc: PartnerAccount = {
        ...prev,
        id: canonicalAccountId,
        idAccountNumber:
          remote.idAccountNumber ||
          prev.idAccountNumber ||
          buildPartnerIdAccountNumber({
            partnerId: canonicalAccountId,
            idNumber:
              mergedRemoteRp?.idNumber ||
              remote.vehicleDetails?.idNumber ||
              prev.vehicleDetails?.idNumber,
            serviceId: resolvedServiceId,
            countryCode: lockedCountry.code,
          }),
        serviceId: resolvedServiceId,
        name: keepLocalShopProfile ? prev.name : remote.name || prev.name,
        ...(remote.email || prev.email ? { email: remote.email || prev.email } : {}),
        ...(remote.whatsappNumber || remote.registrationProfile?.whatsappNumber || prev.whatsappNumber
          ? {
              whatsappNumber:
                remote.whatsappNumber ||
                remote.registrationProfile?.whatsappNumber ||
                prev.whatsappNumber,
            }
          : {}),
        ...(rawMobile ? { mobile: rawMobile } : {}),
        countryCode: lockedCountry.code,
        dialCode: prev.dialCode || remote.dialCode || lockedCountry.dialCode,
        partnerCountry: prev.partnerCountry || remote.partnerCountry || lockedCountry.name,
        partnerCountryCode:
          prev.partnerCountryCode || remote.partnerCountryCode || lockedCountry.dialCode,
        ...(resolvedCity ? { partnerCity: resolvedCity } : {}),
        currency: prev.currency || remote.currency || lockedCountry.currency,
        ...(remote.photoUrl !== undefined && remote.photoUrl ? { photoUrl: remote.photoUrl } : {}),
        ...(remote.photoFilePath !== undefined && remote.photoFilePath
          ? { photoFilePath: remote.photoFilePath }
          : {}),
        ...(resolvedApproval ? { approvalStatus: resolvedApproval } : {}),
        ...(remote.autoVerified !== undefined ? { autoVerified: Boolean(remote.autoVerified) } : {}),
        ...(remote.autoVerifyCheckedAt !== undefined
          ? { autoVerifyCheckedAt: remote.autoVerifyCheckedAt }
          : {}),
        ...(remote.rejectReason !== undefined ? { rejectReason: remote.rejectReason } : {}),
        ...(remote.moreDocsRequestNote !== undefined
          ? { moreDocsRequestNote: remote.moreDocsRequestNote }
          : {}),
        ...(remote.requestedDocs !== undefined ? { requestedDocs: remote.requestedDocs } : {}),
        ...(remote.approvedAt !== undefined ? { approvedAt: remote.approvedAt } : {}),
        ...(remote.featuredUntil !== undefined ? { featuredUntil: remote.featuredUntil } : {}),
        ...(typeof remote.isOnline === 'boolean' ? { isOnline: remote.isOnline } : {}),
        ...(typeof remote.currentLat === 'number' && Number.isFinite(remote.currentLat)
          ? { currentLat: remote.currentLat }
          : {}),
        ...(typeof remote.currentLng === 'number' && Number.isFinite(remote.currentLng)
          ? { currentLng: remote.currentLng }
          : {}),
        ...(remote.vehicleDetails ||
        prev.vehicleDetails ||
        mergedRemoteRp?.taxiDetails?.carModel ||
        mergedRemoteRp?.driveDetails?.vehicleType ||
        mergedRemoteRp?.deliveryDetails?.vehicleType
          ? {
              vehicleDetails: {
                ...(prev.vehicleDetails || {}),
                ...(remote.vehicleDetails || {}),
                vehicleType:
                  remote.vehicleDetails?.vehicleType ||
                  prev.vehicleDetails?.vehicleType ||
                  mergedRemoteRp?.taxiDetails?.carModel ||
                  mergedRemoteRp?.driveDetails?.vehicleType ||
                  mergedRemoteRp?.deliveryDetails?.vehicleType ||
                  '',
                vehicleNumberPlate:
                  remote.vehicleDetails?.vehicleNumberPlate ||
                  prev.vehicleDetails?.vehicleNumberPlate ||
                  mergedRemoteRp?.taxiDetails?.plateNumber ||
                  mergedRemoteRp?.driveDetails?.plateNumber ||
                  mergedRemoteRp?.deliveryDetails?.plateNumber ||
                  '',
                vehiclePhotoUrl:
                  remote.vehicleDetails?.vehiclePhotoUrl || prev.vehicleDetails?.vehiclePhotoUrl || '',
                idNumber: remote.vehicleDetails?.idNumber || prev.vehicleDetails?.idNumber || '',
              },
            }
          : {}),
        ...(mergedPartnerUid ? { partnerUid: mergedPartnerUid } : {}),
        ...(mergedAliases.length > 0 ? { aliases: mergedAliases } : {}),
        ...(mergedRemoteRp ? { registrationProfile: mergedRemoteRp } : {}),
      };
      if (JSON.stringify(prev) !== JSON.stringify(nextAcc)) {
        anyPartnerChanged = true;
        accounts[idx] = nextAcc;
        byId.set(nextAcc.id, idx);
        for (const al of mergedAliases) byId.set(al, idx);
        touchedAccounts.push(nextAcc);
      }
      results.push(nextAcc);
      continue;
    }

    anyPartnerChanged = true;
    const derivedCreateVeh =
      remote.vehicleDetails?.vehicleType ||
      remote.registrationProfile?.taxiDetails?.carModel ||
      remote.registrationProfile?.driveDetails?.vehicleType ||
      remote.registrationProfile?.deliveryDetails?.vehicleType ||
      '';
    const derivedCreatePlate =
      remote.vehicleDetails?.vehicleNumberPlate ||
      remote.registrationProfile?.taxiDetails?.plateNumber ||
      remote.registrationProfile?.driveDetails?.plateNumber ||
      remote.registrationProfile?.deliveryDetails?.plateNumber ||
      '';
    const createdVehicleDetails =
      remote.vehicleDetails || derivedCreateVeh
        ? {
            ...(remote.vehicleDetails || {}),
            vehicleType: derivedCreateVeh,
            vehicleNumberPlate: derivedCreatePlate,
            vehiclePhotoUrl: remote.vehicleDetails?.vehiclePhotoUrl || '',
            idNumber: remote.vehicleDetails?.idNumber || remote.registrationProfile?.idNumber || '',
          }
        : undefined;

    const createdAcc: PartnerAccount = {
      id: remote.id,
      idAccountNumber:
        remote.idAccountNumber ||
        buildPartnerIdAccountNumber({
          partnerId: remote.id,
          idNumber: remote.registrationProfile?.idNumber || createdVehicleDetails?.idNumber,
          serviceId: resolvedServiceId,
          countryCode: country.code,
        }),
      serviceId: resolvedServiceId,
      name: remote.name,
      ...(remote.email ? { email: remote.email } : {}),
      ...(remote.whatsappNumber || remote.registrationProfile?.whatsappNumber
        ? { whatsappNumber: remote.whatsappNumber || remote.registrationProfile?.whatsappNumber }
        : {}),
      mobile: rawMobile || `${country.dialCode} 50 000 0000`,
      mobileKey: rawMobile.replace(/\D/g, '') || remote.id,
      countryCode: country.code,
      dialCode: remote.dialCode || country.dialCode,
      partnerCountry: remote.partnerCountry || country.name,
      partnerCountryCode: remote.partnerCountryCode || remote.dialCode || country.dialCode,
      ...(resolvedCity ? { partnerCity: resolvedCity } : {}),
      currency: remote.currency || country.currency,
      passwordHash: remote.passwordHash || '',
      ...(remote.photoUrl ? { photoUrl: remote.photoUrl } : {}),
      ...(remote.photoFilePath ? { photoFilePath: remote.photoFilePath } : {}),
      approvalStatus:
        remote.approvalStatus && remote.approvalStatus !== 'pending'
          ? remote.approvalStatus
          : 'approved',
      ...(remote.autoVerified !== undefined ? { autoVerified: Boolean(remote.autoVerified) } : {}),
      ...(remote.autoVerifyCheckedAt ? { autoVerifyCheckedAt: remote.autoVerifyCheckedAt } : {}),
      ...(remote.rejectReason ? { rejectReason: remote.rejectReason } : {}),
      ...(remote.moreDocsRequestNote ? { moreDocsRequestNote: remote.moreDocsRequestNote } : {}),
      ...(remote.requestedDocs ? { requestedDocs: remote.requestedDocs } : {}),
      ...(remote.approvedAt ? { approvedAt: remote.approvedAt } : {}),
      ...(remote.featuredUntil ? { featuredUntil: remote.featuredUntil } : {}),
      ...(typeof remote.isOnline === 'boolean' ? { isOnline: remote.isOnline } : {}),
      ...(typeof remote.currentLat === 'number' && Number.isFinite(remote.currentLat)
        ? { currentLat: remote.currentLat }
        : {}),
      ...(typeof remote.currentLng === 'number' && Number.isFinite(remote.currentLng)
        ? { currentLng: remote.currentLng }
        : {}),
      ...(createdVehicleDetails ? { vehicleDetails: createdVehicleDetails } : {}),
      ...(mergedPartnerUid ? { partnerUid: mergedPartnerUid } : {}),
      ...(mergedAliases.length > 0 ? { aliases: mergedAliases } : {}),
      ...(remote.registrationProfile ? { registrationProfile: remote.registrationProfile } : {}),
      createdAt: remote.createdAt || nowIso,
    };
    accounts = [createdAcc, ...accounts];
    byId.clear();
    accounts.forEach((a, i) => {
      byId.set(a.id, i);
      if (a.partnerUid) byId.set(a.partnerUid, i);
      if (Array.isArray(a.aliases)) {
        for (const al of a.aliases) {
          const cleanAl = String(al || '').trim();
          if (cleanAl && !byId.has(cleanAl)) byId.set(cleanAl, i);
        }
      }
    });
    touchedAccounts.push(createdAcc);
    results.push(createdAcc);
  }

  if (anyPartnerChanged) {
    safeWriteJson(PARTNERS_STORAGE_KEY, accounts);
    if (typeof window !== 'undefined' && touchedAccounts.length > 0) {
      try {
        const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
        if (rawPanel) {
          const parsed = JSON.parse(rawPanel) as {
            providers?: Array<Record<string, unknown>>;
          };
          if (Array.isArray(parsed.providers)) {
            const touchedMap = new Map(touchedAccounts.map((a) => [a.id, a]));
            let panelChanged = false;
            const nextProviders = parsed.providers.map((p) => {
              const acc = touchedMap.get(String(p.id || ''));
              if (!acc || !acc.approvalStatus) return p;
              const prevRp = (p.registrationProfile as PartnerRegistrationProfile | undefined) || undefined;
              const incomingRp = acc.registrationProfile;
              const bankDiff =
                incomingRp &&
                JSON.stringify({
                  hasBankAccount: incomingRp.hasBankAccount,
                  defaultPayoutMethod: incomingRp.defaultPayoutMethod,
                  bankDetails: incomingRp.bankDetails,
                  savedPayoutAccounts: incomingRp.savedPayoutAccounts,
                  mobilePaymentMethod: incomingRp.mobilePaymentMethod,
                  mobilePaymentNumber: incomingRp.mobilePaymentNumber,
                  applePayAccount: incomingRp.applePayAccount,
                }) !==
                  JSON.stringify({
                    hasBankAccount: prevRp?.hasBankAccount,
                    defaultPayoutMethod: prevRp?.defaultPayoutMethod,
                    bankDetails: prevRp?.bankDetails,
                    savedPayoutAccounts: prevRp?.savedPayoutAccounts,
                    mobilePaymentMethod: prevRp?.mobilePaymentMethod,
                    mobilePaymentNumber: prevRp?.mobilePaymentNumber,
                    applePayAccount: prevRp?.applePayAccount,
                  });
              if (
                p.status === acc.approvalStatus &&
                p.rejectReason === acc.rejectReason &&
                p.autoVerified === acc.autoVerified &&
                !bankDiff
              ) {
                return p;
              }
              panelChanged = true;
              const mergedRp =
                incomingRp || prevRp
                  ? {
                      ...(prevRp || {}),
                      ...(incomingRp || {}),
                      bankDetails: {
                        ...(prevRp?.bankDetails || {}),
                        ...(incomingRp?.bankDetails || {}),
                      },
                      documentStatuses: {
                        ...(prevRp?.documentStatuses || {}),
                        ...(incomingRp?.documentStatuses || {}),
                      },
                    }
                  : undefined;
              return {
                ...p,
                status: acc.approvalStatus,
                ...(acc.autoVerified !== undefined ? { autoVerified: acc.autoVerified } : {}),
                ...(acc.autoVerifyCheckedAt !== undefined
                  ? { autoVerifyCheckedAt: acc.autoVerifyCheckedAt }
                  : {}),
                ...(acc.rejectReason !== undefined ? { rejectReason: acc.rejectReason } : {}),
                ...(acc.moreDocsRequestNote !== undefined
                  ? { moreDocsRequestNote: acc.moreDocsRequestNote }
                  : {}),
                ...(acc.requestedDocs !== undefined ? { requestedDocs: acc.requestedDocs } : {}),
                ...(mergedRp ? { registrationProfile: mergedRp } : {}),
              };
            });
            if (panelChanged) {
              window.localStorage.setItem(
                'sc_super_admin_panel_v1',
                JSON.stringify({ ...parsed, providers: nextProviders })
              );
              window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
            }
          }
        }
      } catch {
        // ignore admin panel storage sync errors
      }
    }
    window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
  }

  return results;
}

export function upsertPartnerAccountFromServer(
  remote: Partial<PartnerAccount> & {
    id: string;
    serviceId: string;
    originalServiceId?: string;
    name: string;
  }
): PartnerAccount {
  return upsertPartnerAccountsBatchFromServer([remote])[0];
}

export function acceptPartnerTerms(partnerId: string): PartnerAccount | null {
  const accounts = getPartnerAccounts();
  const idx = accounts.findIndex((a) => a.id === partnerId);
  if (idx === -1) return null;
  const nowIso = new Date().toISOString();
  const next = [...accounts];
  next[idx] = { ...next[idx], termsAcceptedAt: nowIso };
  safeWriteJson(PARTNERS_STORAGE_KEY, next);
  window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
  return next[idx];
}

export function updatePartnerProfileAndDocs(
  partnerId: string,
  profilePatch: Partial<PartnerRegistrationProfile>,
  options?: {
    name?: string;
    photoUrl?: string;
    resubmitPending?: boolean;
  }
): PartnerAccount | null {
  const accounts = getPartnerAccounts();
  const idx = accounts.findIndex((a) => a.id === partnerId);
  if (idx === -1) return null;
  const prev = accounts[idx];
  const prevRp = prev.registrationProfile ?? ({} as PartnerRegistrationProfile);
  const nextRp: PartnerRegistrationProfile = {
    ...prevRp,
    ...profilePatch,
    spaDetails:
      profilePatch.spaDetails || prevRp.spaDetails
        ? { ...(prevRp.spaDetails ?? ({} as NonNullable<PartnerRegistrationProfile['spaDetails']>)), ...(profilePatch.spaDetails ?? {}) }
        : undefined,
    eatsDetails:
      profilePatch.eatsDetails || prevRp.eatsDetails
        ? { ...(prevRp.eatsDetails ?? ({} as NonNullable<PartnerRegistrationProfile['eatsDetails']>)), ...(profilePatch.eatsDetails ?? {}) }
        : undefined,
    martDetails:
      profilePatch.martDetails || prevRp.martDetails
        ? { ...(prevRp.martDetails ?? ({} as NonNullable<PartnerRegistrationProfile['martDetails']>)), ...(profilePatch.martDetails ?? {}) }
        : undefined,
    marketplaceDetails:
      profilePatch.marketplaceDetails || prevRp.marketplaceDetails
        ? { ...(prevRp.marketplaceDetails ?? ({} as NonNullable<PartnerRegistrationProfile['marketplaceDetails']>)), ...(profilePatch.marketplaceDetails ?? {}) }
        : undefined,
    homeServiceDetails:
      profilePatch.homeServiceDetails || prevRp.homeServiceDetails
        ? { ...(prevRp.homeServiceDetails ?? ({} as NonNullable<PartnerRegistrationProfile['homeServiceDetails']>)), ...(profilePatch.homeServiceDetails ?? {}) }
        : undefined,
    driveDetails:
      profilePatch.driveDetails || prevRp.driveDetails
        ? { ...(prevRp.driveDetails ?? ({} as NonNullable<PartnerRegistrationProfile['driveDetails']>)), ...(profilePatch.driveDetails ?? {}) }
        : undefined,
    taxiDetails:
      profilePatch.taxiDetails || prevRp.taxiDetails
        ? { ...(prevRp.taxiDetails ?? ({} as NonNullable<PartnerRegistrationProfile['taxiDetails']>)), ...(profilePatch.taxiDetails ?? {}) }
        : undefined,
  };

  const nextAccount: PartnerAccount = {
    ...prev,
    ...(options?.name ? { name: options.name.trim() } : {}),
    ...(options?.photoUrl ? { photoUrl: options.photoUrl } : {}),
    ...(options?.resubmitPending
      ? {
          approvalStatus: 'pending' as PartnerApprovalStatus,
          autoVerified: false,
          moreDocsRequestNote: undefined,
          rejectReason: undefined,
        }
      : {}),
    registrationProfile: nextRp,
  };
  const nextList = [...accounts];
  nextList[idx] = nextAccount;
  safeWriteJson(PARTNERS_STORAGE_KEY, nextList);

  try {
    const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
    if (rawPanel) {
      const parsed = JSON.parse(rawPanel) as {
        providers?: Array<Record<string, unknown>>;
      };
      if (Array.isArray(parsed.providers)) {
        const nextProviders = parsed.providers.map((p) => {
          if (p.id !== partnerId) return p;
          return {
            ...p,
            ...(options?.name ? { name: options.name.trim() } : {}),
            ...(options?.photoUrl ? { photoUrl: options.photoUrl } : {}),
            ...(options?.resubmitPending
              ? { status: 'pending', autoVerified: false, moreDocsRequestNote: '', rejectReason: '' }
              : {}),
            registrationProfile: nextRp,
          };
        });
        window.localStorage.setItem(
          'sc_super_admin_panel_v1',
          JSON.stringify({ ...parsed, providers: nextProviders })
        );
      }
    }
  } catch {
    // ignore storage errors
  }

  if (options?.name) {
    const cleanName = options.name.trim();
    const current = getAuthSession();
    if (current.activeRole === 'partner' && cleanName) {
      const updatedPartners: Record<string, ActivePartnerSession> = {
        ...current.partnersByService,
      };
      let sessChanged = false;
      for (const [key, entry] of Object.entries(updatedPartners)) {
        if (
          entry.id === partnerId ||
          entry.serviceId === nextAccount.serviceId ||
          isRideServiceAliasMatch(key, nextAccount.serviceId)
        ) {
          updatedPartners[key] = { ...entry, name: cleanName };
          sessChanged = true;
        }
      }
      if (sessChanged) {
        saveAuthSession({
          ...current,
          partnersByService: updatedPartners,
        });
      }
    }
  }

  window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
  window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
  return nextAccount;
}

export function updatePartnerShopProfile(
  partnerId: string,
  serviceId: string,
  patch: {
    businessName: string;
    fullAddress?: string;
    city?: string;
    area?: string;
    openTime?: string;
    closeTime?: string;
  }
): PartnerAccount | null {
  const cleanName = patch.businessName.trim();
  const cleanAddr = patch.fullAddress !== undefined ? patch.fullAddress.trim() : undefined;
  const cleanCity = patch.city !== undefined ? patch.city.trim() : undefined;
  const cleanArea = patch.area !== undefined ? patch.area.trim() : undefined;
  const nowIso = new Date().toISOString();
  const cleanPartnerId = String(partnerId || '').trim();
  const accounts = getPartnerAccounts();
  let existing =
    accounts.find(
      (a) =>
        a.id === cleanPartnerId ||
        a.partnerUid === cleanPartnerId ||
        (Array.isArray(a.aliases) && a.aliases.includes(cleanPartnerId))
    ) ??
    accounts.find((a) => isRideServiceAliasMatch(a.serviceId, serviceId));

  // Ensure a local PartnerAccount exists even for fresh/unhydrated sessions so edits always persist
  if (!existing && cleanPartnerId) {
    const sess = getAuthSession();
    const pSess =
      sess.partnersByService[serviceId] ||
      Object.values(sess.partnersByService).find((p) => p?.id === cleanPartnerId);
    const ccUpper = (pSess?.countryCode || 'AE').toUpperCase();
    const country = findCountryByCode(ccUpper) ?? findCountryByCode('AE')!;
    const rawMobile = pSess?.mobile || '';
    const created: PartnerAccount = {
      id: pSess?.id || cleanPartnerId,
      idAccountNumber: buildPartnerIdAccountNumber({
        partnerId: pSess?.id || cleanPartnerId,
        serviceId,
        countryCode: country.code,
      }),
      serviceId: normalizePartnerServiceKey(serviceId) || serviceId,
      name: cleanName || pSess?.name || 'Partner',
      mobile: rawMobile,
      mobileKey: rawMobile.replace(/\D/g, '') || cleanPartnerId,
      countryCode: country.code,
      dialCode: country.dialCode,
      partnerCountry: country.name,
      partnerCountryCode: country.dialCode,
      ...(cleanCity ? { partnerCity: cleanCity } : {}),
      currency: country.currency,
      passwordHash: '',
      approvalStatus: 'approved',
      isOnline: true,
      registrationProfile: {
        email: '',
        city: cleanCity || '',
        area: cleanArea || '',
        businessName: cleanName,
        ...(cleanAddr !== undefined ? { fullAddress: cleanAddr, shopAddress: cleanAddr } : {}),
        shopProfileUpdatedAt: nowIso,
      } as PartnerRegistrationProfile,
      createdAt: nowIso,
    };
    safeWriteJson(PARTNERS_STORAGE_KEY, [created, ...accounts]);
    existing = created;
  }

  let updatedAccount: PartnerAccount | null = null;
  if (existing) {
    const rp = existing.registrationProfile;
    const profilePatch: Partial<PartnerRegistrationProfile> = {
      businessName: cleanName || rp?.businessName || existing.name,
      ...(cleanAddr !== undefined ? { fullAddress: cleanAddr, shopAddress: cleanAddr } : {}),
      ...(cleanCity !== undefined ? { city: cleanCity } : {}),
      ...(cleanArea !== undefined ? { area: cleanArea } : {}),
      ...(patch.openTime && patch.closeTime
        ? { workingHours: { openTime: patch.openTime, closeTime: patch.closeTime } }
        : {}),
      shopProfileUpdatedAt: nowIso,
    };

    if (rp?.eatsDetails || serviceId === 'eats') {
      profilePatch.eatsDetails = {
        ...(rp?.eatsDetails ?? ({} as NonNullable<PartnerRegistrationProfile['eatsDetails']>)),
        restaurantName: cleanName || rp?.eatsDetails?.restaurantName || existing.name,
        ...(cleanAddr !== undefined ? { address: cleanAddr } : {}),
        ...(patch.openTime ? { openTime: patch.openTime } : {}),
        ...(patch.closeTime ? { closeTime: patch.closeTime } : {}),
      };
    }
    if (rp?.martDetails || serviceId === 'mart') {
      profilePatch.martDetails = {
        ...(rp?.martDetails ?? ({} as NonNullable<PartnerRegistrationProfile['martDetails']>)),
        storeName: cleanName || rp?.martDetails?.storeName || existing.name,
        ...(cleanAddr !== undefined ? { address: cleanAddr } : {}),
        ...(patch.openTime ? { openTime: patch.openTime } : {}),
        ...(patch.closeTime ? { closeTime: patch.closeTime } : {}),
      };
    }
    if (rp?.spaDetails || serviceId === 'spa') {
      profilePatch.spaDetails = {
        ...(rp?.spaDetails ?? ({} as NonNullable<PartnerRegistrationProfile['spaDetails']>)),
        spaName: cleanName || rp?.spaDetails?.spaName || existing.name,
        ...(cleanAddr !== undefined ? { address: cleanAddr } : {}),
        ...(patch.openTime ? { openTime: patch.openTime } : {}),
        ...(patch.closeTime ? { closeTime: patch.closeTime } : {}),
      };
    }
    if (rp?.marketplaceDetails || serviceId === 'marketplace') {
      profilePatch.marketplaceDetails = {
        ...(rp?.marketplaceDetails ??
          ({} as NonNullable<PartnerRegistrationProfile['marketplaceDetails']>)),
        shopName: cleanName || rp?.marketplaceDetails?.shopName || existing.name,
        ...(cleanAddr !== undefined ? { shopAddress: cleanAddr } : {}),
      };
    }

    updatedAccount = updatePartnerProfileAndDocs(existing.id, profilePatch, {
      name: cleanName || existing.name,
    });
  }

  if (cleanName) {
    const current = getAuthSession();
    if (current.activeRole === 'partner') {
      const updatedPartners: Record<string, ActivePartnerSession> = {
        ...current.partnersByService,
      };
      let changed = false;
      for (const [key, entry] of Object.entries(updatedPartners)) {
        if (
          key === serviceId ||
          entry.id === cleanPartnerId ||
          (updatedAccount && entry.id === updatedAccount.id) ||
          isRideServiceAliasMatch(entry.serviceId, serviceId)
        ) {
          updatedPartners[key] = { ...entry, name: cleanName };
          changed = true;
        }
      }
      if (changed) {
        saveAuthSession({
          ...current,
          partnersByService: updatedPartners,
        });
      }
    }
  }

  return updatedAccount;
}

export function updateActivePartnerPhoto(
  partnerId: string,
  serviceId: string,
  photoUrl: string
): void {
  if (!photoUrl) return;
  updatePartnerProfileAndDocs(partnerId, {}, { photoUrl });
  const current = getAuthSession();
  if (current.activeRole === 'partner') {
    const updatedPartners: Record<string, ActivePartnerSession> = {
      ...current.partnersByService,
    };
    let changed = false;
    for (const [key, entry] of Object.entries(updatedPartners)) {
      if (key === serviceId || entry.id === partnerId || entry.serviceId === serviceId) {
        updatedPartners[key] = { ...entry, photoUrl };
        changed = true;
      }
    }
    if (changed) {
      saveAuthSession({
        ...current,
        partnersByService: updatedPartners,
      });
    }
  }
}

export function updateActiveCustomerPhoto(photoUrl: string): void {
  if (!photoUrl) return;
  const current = getAuthSession();
  if (current.customer) {
    const custId = current.customer.id;
    const accounts = getCustomerAccounts();
    const updatedAccounts = accounts.map((acc) =>
      acc.id === custId || acc.mobileKey === current.customer!.mobile.replace(/\D/g, '')
        ? { ...acc, photoUrl }
        : acc
    );
    safeWriteJson(CUSTOMERS_STORAGE_KEY, updatedAccounts);
    saveAuthSession({
      ...current,
      customer: {
        ...current.customer,
        photoUrl,
      },
    });
    try {
      const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
      if (rawPanel) {
        const parsed = JSON.parse(rawPanel) as {
          userOverrides?: Record<string, Record<string, unknown>>;
        };
        if (parsed.userOverrides?.[custId]) {
          window.localStorage.setItem(
            'sc_super_admin_panel_v1',
            JSON.stringify({
              ...parsed,
              userOverrides: {
                ...parsed.userOverrides,
                [custId]: {
                  ...parsed.userOverrides[custId],
                  photoUrl,
                },
              },
            })
          );
          window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
        }
      }
    } catch {
      // ignore storage update errors
    }
    if (typeof window !== 'undefined') {
      fetch('/api/customers/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: custId,
          name: current.customer.name,
          mobile: current.customer.mobile,
          email: current.customer.email,
          countryCode: current.customer.countryCode,
          photoUrl,
        }),
      }).catch(() => {});
    }
    window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));
  }
}

export function updateActiveCustomerProfileDocs(patch: {
  name?: string;
  email?: string;
  city?: string;
  photoUrl?: string;
  idNumber?: string;
  idExpiryDate?: string;
  profilePhoto?: UploadedMediaAsset;
  idFrontPhoto?: UploadedMediaAsset;
  idBackPhoto?: UploadedMediaAsset;
  passportPhoto?: UploadedMediaAsset;
  drivingLicenseOrVisaPhoto?: UploadedMediaAsset;
  selfiePhoto?: UploadedMediaAsset;
  documents?: Record<string, string>;
}): CustomerAccount | null {
  const current = getAuthSession();
  if (!current.customer) return null;
  const custId = current.customer.id;
  const accounts = getCustomerAccounts();
  let updatedAccount: CustomerAccount | null = null;
  const existing = accounts.find(
    (acc) => acc.id === custId || acc.mobileKey === current.customer!.mobile.replace(/\D/g, '')
  );

  const nextDocsMap = {
    ...(existing?.documents || {}),
    ...(patch.documents || {}),
  };

  if (existing) {
    updatedAccount = {
      ...existing,
      ...(patch.name?.trim() ? { name: patch.name.trim() } : {}),
      ...(patch.email?.trim() ? { email: patch.email.trim() } : {}),
      ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
      ...(patch.photoUrl ? { photoUrl: patch.photoUrl } : {}),
      ...(patch.idNumber !== undefined ? { idNumber: patch.idNumber.trim() } : {}),
      ...(patch.idExpiryDate !== undefined ? { idExpiryDate: patch.idExpiryDate.trim() } : {}),
      ...(patch.profilePhoto ? { profilePhoto: patch.profilePhoto } : {}),
      ...(patch.idFrontPhoto ? { idFrontPhoto: patch.idFrontPhoto } : {}),
      ...(patch.idBackPhoto ? { idBackPhoto: patch.idBackPhoto } : {}),
      ...(patch.passportPhoto ? { passportPhoto: patch.passportPhoto } : {}),
      ...(patch.drivingLicenseOrVisaPhoto
        ? { drivingLicenseOrVisaPhoto: patch.drivingLicenseOrVisaPhoto }
        : {}),
      ...(patch.selfiePhoto ? { selfiePhoto: patch.selfiePhoto } : {}),
      ...(Object.keys(nextDocsMap).length > 0 ? { documents: nextDocsMap } : {}),
    };
    const updatedList = accounts.map((acc) => (acc.id === existing.id ? updatedAccount! : acc));
    safeWriteJson(CUSTOMERS_STORAGE_KEY, updatedList);
  } else {
    updatedAccount = {
      id: custId,
      name: patch.name?.trim() || current.customer.name,
      ...(patch.email?.trim() || current.customer.email
        ? { email: patch.email?.trim() || current.customer.email }
        : {}),
      mobile: current.customer.mobile,
      mobileKey: current.customer.mobile.replace(/\D/g, '') || custId,
      countryCode: current.customer.countryCode,
      dialCode: current.customer.dialCode,
      customerCountry: current.customer.customerCountry,
      customerCountryCode: current.customer.customerCountryCode,
      currency: current.customer.currency,
      passwordHash: '',
      ...(patch.photoUrl || current.customer.photoUrl
        ? { photoUrl: patch.photoUrl || current.customer.photoUrl }
        : {}),
      ...(patch.city?.trim() ? { city: patch.city.trim() } : {}),
      ...(patch.idNumber?.trim() ? { idNumber: patch.idNumber.trim() } : {}),
      ...(patch.idExpiryDate?.trim() ? { idExpiryDate: patch.idExpiryDate.trim() } : {}),
      ...(patch.profilePhoto ? { profilePhoto: patch.profilePhoto } : {}),
      ...(patch.idFrontPhoto ? { idFrontPhoto: patch.idFrontPhoto } : {}),
      ...(patch.idBackPhoto ? { idBackPhoto: patch.idBackPhoto } : {}),
      ...(patch.passportPhoto ? { passportPhoto: patch.passportPhoto } : {}),
      ...(patch.drivingLicenseOrVisaPhoto
        ? { drivingLicenseOrVisaPhoto: patch.drivingLicenseOrVisaPhoto }
        : {}),
      ...(patch.selfiePhoto ? { selfiePhoto: patch.selfiePhoto } : {}),
      ...(Object.keys(nextDocsMap).length > 0 ? { documents: nextDocsMap } : {}),
      approvalStatus: 'approved',
      autoVerified: true,
      createdAt: new Date().toISOString(),
    };
    safeWriteJson(CUSTOMERS_STORAGE_KEY, [updatedAccount, ...accounts]);
  }

  saveAuthSession({
    ...current,
    customer: {
      ...current.customer,
      ...(patch.name?.trim() ? { name: patch.name.trim() } : {}),
      ...(patch.email?.trim() ? { email: patch.email.trim() } : {}),
      ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
      ...(patch.idNumber !== undefined ? { idNumber: patch.idNumber.trim() } : {}),
      ...(patch.photoUrl ? { photoUrl: patch.photoUrl } : {}),
    },
  });

  try {
    const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
    if (rawPanel) {
      const parsed = JSON.parse(rawPanel) as {
        userOverrides?: Record<string, Record<string, unknown>>;
      };
      const existingOv = parsed.userOverrides?.[custId] || {
        userId: custId,
        countryCode: current.customer.countryCode,
        contactOverride: current.customer.mobile,
      };
      window.localStorage.setItem(
        'sc_super_admin_panel_v1',
        JSON.stringify({
          ...parsed,
          userOverrides: {
            ...(parsed.userOverrides || {}),
            [custId]: {
              ...existingOv,
              ...(patch.email?.trim() ? { email: patch.email.trim() } : {}),
              ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
              ...(patch.photoUrl ? { photoUrl: patch.photoUrl } : {}),
            },
          },
        })
      );
      window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
    }
  } catch {
    // ignore storage update errors
  }

  if (typeof window !== 'undefined') {
    fetch('/api/customers/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: custId,
        name: updatedAccount.name,
        mobile: updatedAccount.mobile,
        email: updatedAccount.email,
        city: updatedAccount.city,
        countryCode: updatedAccount.countryCode,
        photoUrl: updatedAccount.photoUrl,
        ...(updatedAccount.idNumber ? { idNumber: updatedAccount.idNumber } : {}),
        ...(updatedAccount.idExpiryDate ? { idExpiryDate: updatedAccount.idExpiryDate } : {}),
        ...(updatedAccount.profilePhoto ? { profilePhoto: updatedAccount.profilePhoto } : {}),
        ...(updatedAccount.idFrontPhoto ? { idFrontPhoto: updatedAccount.idFrontPhoto } : {}),
        ...(updatedAccount.idBackPhoto ? { idBackPhoto: updatedAccount.idBackPhoto } : {}),
        ...(updatedAccount.passportPhoto ? { passportPhoto: updatedAccount.passportPhoto } : {}),
        ...(updatedAccount.drivingLicenseOrVisaPhoto
          ? { drivingLicenseOrVisaPhoto: updatedAccount.drivingLicenseOrVisaPhoto }
          : {}),
        ...(updatedAccount.selfiePhoto ? { selfiePhoto: updatedAccount.selfiePhoto } : {}),
        ...(Object.keys(nextDocsMap).length > 0 ? { documents: nextDocsMap } : {}),
      }),
    }).catch(() => {});

    const docEntries: Array<{ key: string; label: string; asset?: UploadedMediaAsset; url?: string }> = [
      { key: 'profile_photo', label: 'Profile Photo', asset: patch.profilePhoto, url: patch.photoUrl },
      { key: 'emirates_id_front', label: 'ID Front Photo', asset: patch.idFrontPhoto },
      { key: 'emirates_id_back', label: 'ID Back Photo', asset: patch.idBackPhoto },
      { key: 'passport_photo', label: 'Passport Photo', asset: patch.passportPhoto },
      { key: 'driving_license_or_visa', label: 'Driving License / Visa Photo', asset: patch.drivingLicenseOrVisaPhoto },
      { key: 'live_selfie', label: 'Selfie with ID', asset: patch.selfiePhoto },
    ];
    const docRecords = docEntries
      .map((item) => {
        const finalUrl = (item.asset?.firebaseUrl || item.asset?.url || item.url || '').trim();
        if (!finalUrl) return null;
        return {
          docKey: item.key,
          documentName: `${item.key}.jpg`,
          label: item.label,
          serviceId: 'customer',
          storagePath: item.asset?.storagePath || `users/${custId}/customer/${item.key}.jpg`,
          downloadUrl: finalUrl,
          firebaseLinked:
            finalUrl.startsWith('https://') ||
            finalUrl.startsWith('/uploads/') ||
            finalUrl.includes('/uploads/'),
          status: 'approved',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (docRecords.length > 0) {
      fetch(`/api/users/${encodeURIComponent(custId)}/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documents: docRecords }),
      }).catch(() => {});
    }
  }

  window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));
  return updatedAccount;
}

export function resizeProfilePhotoFile(file: File, maxDim = 960): Promise<string> {
  if (file.size > 8 * 1024 * 1024) {
    return Promise.reject(new Error('Photo exceeds 8MB (8MP) maximum limit. Please select a photo between 50KB and 8MB.'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) {
        reject(new Error('Empty image'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const naturalW = img.naturalWidth || img.width || 1;
          const naturalH = img.naturalHeight || img.height || 1;
          const mpScale = naturalW * naturalH > 8_000_000 ? Math.sqrt(8_000_000 / (naturalW * naturalH)) : 1;
          const dimScale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
          const scale = Math.min(mpScale, dimScale);
          const width = Math.max(1, Math.round(naturalW * scale));
          const height = Math.max(1, Math.round(naturalH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(raw);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        } catch {
          resolve(raw);
        }
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

export function updatePartnerPaymentSettings(
  partnerId: string,
  patch: {
    hasBankAccount?: boolean;
    bankDetails?: Partial<PartnerBankDetails>;
    mobilePaymentMethod?: string;
    mobilePaymentNumber?: string;
    applePayAccount?: string;
    defaultPayoutMethod?: PartnerPayoutMethodType;
    savedPayoutAccounts?: PartnerRegistrationProfile['savedPayoutAccounts'];
  }
): PartnerAccount | null {
  const accounts = getPartnerAccounts();
  const idx = accounts.findIndex((a) => a.id === partnerId);
  let updatedAccount: PartnerAccount | null = null;

  const clearedBankDetails: PartnerBankDetails = {
    bankName: '',
    accountHolderName: '',
    accountNumber: '',
    iban: '',
    swiftCode: '',
    branchName: '',
  };

  if (idx !== -1) {
    const existing = accounts[idx];
    const prevRp = existing.registrationProfile;
    const prevBank = prevRp?.bankDetails ?? {
      bankName: '',
      accountHolderName: existing.name,
      accountNumber: '',
      iban: '',
      swiftCode: '',
    };
    const nextBankDetails: PartnerBankDetails =
      patch.hasBankAccount === false
        ? clearedBankDetails
        : {
            ...prevBank,
            ...(patch.bankDetails ?? {}),
          };
    const nextRp: PartnerRegistrationProfile = {
      ...(prevRp ?? {
        email: existing.email ?? '',
        countryCode: existing.countryCode,
        countryName: existing.countryCode,
        city: '',
        area: '',
        mapPin: { lat: 25.2048, lng: 55.2708 },
        otpVerified: true,
        idNumber: '',
        idExpiryDate: '',
        idFrontPhoto: { url: '', filePath: '' },
        idBackPhoto: { url: '', filePath: '' },
        mobilePaymentMethod: patch.mobilePaymentMethod ?? '',
        mobilePaymentNumber: patch.mobilePaymentNumber ?? '',
        bankDetails: prevBank,
      }),
      ...(patch.hasBankAccount !== undefined ? { hasBankAccount: patch.hasBankAccount } : {}),
      ...(patch.mobilePaymentMethod !== undefined
        ? { mobilePaymentMethod: patch.mobilePaymentMethod }
        : {}),
      ...(patch.mobilePaymentNumber !== undefined
        ? { mobilePaymentNumber: patch.mobilePaymentNumber }
        : {}),
      ...(patch.applePayAccount !== undefined ? { applePayAccount: patch.applePayAccount } : {}),
      ...(patch.defaultPayoutMethod !== undefined
        ? { defaultPayoutMethod: patch.defaultPayoutMethod }
        : {}),
      ...(patch.savedPayoutAccounts !== undefined
        ? { savedPayoutAccounts: patch.savedPayoutAccounts }
        : {}),
      bankDetails: nextBankDetails,
    };
    updatedAccount = {
      ...existing,
      registrationProfile: nextRp,
    };
    const nextList = [...accounts];
    nextList[idx] = updatedAccount;
    safeWriteJson(PARTNERS_STORAGE_KEY, nextList);
  }

  // Also keep sc_super_admin_panel_v1 provider entry synced if present
  try {
    const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
    if (rawPanel) {
      const parsed = JSON.parse(rawPanel) as {
        providers?: Array<{ id: string; registrationProfile?: PartnerRegistrationProfile }>;
      };
      if (Array.isArray(parsed.providers)) {
        let changed = false;
        const nextProviders = parsed.providers.map((p) => {
          if (p.id !== partnerId) return p;
          changed = true;
          const prevRp = p.registrationProfile ?? updatedAccount?.registrationProfile;
          const prevBank = prevRp?.bankDetails ?? {
            bankName: '',
            accountHolderName: '',
            accountNumber: '',
            iban: '',
            swiftCode: '',
          };
          const nextBankDetails: PartnerBankDetails =
            patch.hasBankAccount === false
              ? clearedBankDetails
              : {
                  ...prevBank,
                  ...(patch.bankDetails ?? {}),
                };
          return {
            ...p,
            registrationProfile: {
              ...(prevRp ?? ({} as PartnerRegistrationProfile)),
              ...(patch.hasBankAccount !== undefined
                ? { hasBankAccount: patch.hasBankAccount }
                : {}),
              ...(patch.mobilePaymentMethod !== undefined
                ? { mobilePaymentMethod: patch.mobilePaymentMethod }
                : {}),
              ...(patch.mobilePaymentNumber !== undefined
                ? { mobilePaymentNumber: patch.mobilePaymentNumber }
                : {}),
              ...(patch.applePayAccount !== undefined
                ? { applePayAccount: patch.applePayAccount }
                : {}),
              ...(patch.defaultPayoutMethod !== undefined
                ? { defaultPayoutMethod: patch.defaultPayoutMethod }
                : {}),
              ...(patch.savedPayoutAccounts !== undefined
                ? { savedPayoutAccounts: patch.savedPayoutAccounts }
                : {}),
              bankDetails: nextBankDetails,
            },
          };
        });
        if (changed) {
          window.localStorage.setItem(
            'sc_super_admin_panel_v1',
            JSON.stringify({ ...parsed, providers: nextProviders })
          );
          window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
  return updatedAccount;
}

function isValidEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function matchesPartnerIdentifier(
  acc: PartnerAccount,
  country: CountryItem | null,
  identifier: string,
  allowCrossCountryLocalFallback = false
): boolean {
  const clean = identifier.trim();
  if (!clean) return false;
  if (clean.includes('@')) {
    const cleanLower = clean.toLowerCase();
    const accEmail = (acc.email || acc.registrationProfile?.email || '').trim().toLowerCase();
    return Boolean(accEmail && accEmail === cleanLower);
  }
  if (matchesMobileWithCountry(acc.mobileKey, acc.mobile, country, clean, acc.countryCode)) {
    return true;
  }
  if (allowCrossCountryLocalFallback) {
    return matchesMobileLocalFallback(acc.mobileKey, acc.mobile, country, clean, acc.countryCode);
  }
  return false;
}

export function createPartnerSession(
  account: PartnerAccount,
  resolvedCountry: CountryItem
): AuthSession {
  saveLastPartnerCountry(account.serviceId, resolvedCountry.code);
  saveAppCountryCode(resolvedCountry.code);
  saveActiveServiceId(account.serviceId);
  savePartnerBinding({
    partnerService: account.serviceId,
    partnerId: account.id,
    partnerName: account.name,
    countryCode: resolvedCountry.code,
  });
  clearPartnerExplicitSignOut();
  const partnerCity =
    account.partnerCity ||
    account.registrationProfile?.city ||
    account.registrationProfile?.driveDetails?.drivingCityArea ||
    account.registrationProfile?.homeServiceDetails?.serviceAreaCity ||
    '';
  const derivedSessionVehicleType = (
    account.vehicleDetails?.vehicleType ||
    account.registrationProfile?.taxiDetails?.carModel ||
    account.registrationProfile?.driveDetails?.vehicleType ||
    account.registrationProfile?.deliveryDetails?.vehicleType ||
    ''
  ).trim();
  const derivedSessionPlate = (
    account.vehicleDetails?.vehicleNumberPlate ||
    account.registrationProfile?.taxiDetails?.plateNumber ||
    account.registrationProfile?.driveDetails?.plateNumber ||
    account.registrationProfile?.deliveryDetails?.plateNumber ||
    ''
  ).trim();
  const sessionVehicleDetails =
    account.vehicleDetails || derivedSessionVehicleType
      ? {
          ...(account.vehicleDetails || {}),
          vehicleType: derivedSessionVehicleType,
          vehicleNumberPlate: derivedSessionPlate,
          vehiclePhotoUrl: account.vehicleDetails?.vehiclePhotoUrl || '',
          idNumber:
            account.vehicleDetails?.idNumber || account.registrationProfile?.idNumber || '',
        }
      : undefined;
  return saveAuthSession({
    activeRole: 'partner',
    customer: null,
    partnersByService: {
      [account.serviceId]: {
        id: account.id,
        idAccountNumber:
          account.idAccountNumber ||
          buildPartnerIdAccountNumber({
            partnerId: account.id,
            idNumber: account.registrationProfile?.idNumber || account.vehicleDetails?.idNumber,
            serviceId: account.serviceId,
            countryCode: resolvedCountry.code,
          }),
        serviceId: account.serviceId,
        name: account.name,
        ...(account.email ? { email: account.email } : {}),
        ...(account.whatsappNumber || account.registrationProfile?.whatsappNumber
          ? { whatsappNumber: account.whatsappNumber || account.registrationProfile?.whatsappNumber }
          : {}),
        mobile: account.mobile,
        countryCode: resolvedCountry.code,
        dialCode: resolvedCountry.dialCode,
        partnerCountry: account.partnerCountry || resolvedCountry.name,
        partnerCountryCode: account.partnerCountryCode || resolvedCountry.dialCode,
        ...(partnerCity ? { partnerCity } : {}),
        currency: resolvedCountry.currency,
        ...(account.photoUrl ? { photoUrl: account.photoUrl } : {}),
        ...(sessionVehicleDetails ? { vehicleDetails: sessionVehicleDetails } : {}),
      },
    },
  });
}

export function registerPartner(
  serviceId: string,
  country: CountryItem | null,
  name: string,
  localMobile: string,
  password: string,
  photoUrl?: string,
  vehicleDetails?: Partial<PartnerVehicleDetails>,
  registrationProfile?: PartnerRegistrationProfile,
  photoFilePath?: string,
  firebaseUid?: string
):
  | {
      ok: true;
      pendingApproval: false;
      account: PartnerAccount;
      country: CountryItem;
      session: AuthSession;
    }
  | { ok: false; error: string } {
  if (!country) {
    return { ok: false, error: 'Please select your Country first.' };
  }
  const cleanServiceId = normalizePartnerServiceKey(serviceId);
  if (!cleanServiceId) return { ok: false, error: 'Please select a service first.' };
  if (cleanServiceId === 'marketplace') {
    return { ok: false, error: 'Partner accounts are not available for Marketplace.' };
  }
  const cleanEmailRaw = (registrationProfile?.email || '').trim();
  const cleanEmail = cleanEmailRaw.toLowerCase();
  const cleanName =
    name.trim() ||
    (cleanEmail ? cleanEmail.split('@')[0] : '') ||
    `${cleanServiceId.toUpperCase()} Partner`;
  const localDigits = normalizeLocalDigits(localMobile, country);
  if (localDigits.length < 6) {
    return { ok: false, error: 'Please enter a valid mobile number.' };
  }
  if (!cleanEmail || !isValidEmailAddress(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 4) return { ok: false, error: 'Password must be at least 4 characters.' };

  let normalizedVehicleDetails: PartnerVehicleDetails | undefined;
  if (cleanServiceId === 'drive' || cleanServiceId === 'taxi') {
    const driveD = registrationProfile?.driveDetails;
    const taxiD = registrationProfile?.taxiDetails;
    const vType = (
      taxiD?.carModel ||
      driveD?.vehicleType ||
      vehicleDetails?.vehicleType ||
      ''
    ).trim();
    const vPlate = (
      taxiD?.plateNumber ||
      driveD?.plateNumber ||
      vehicleDetails?.vehicleNumberPlate ||
      ''
    ).trim();
    const vPhoto = (
      taxiD?.vehiclePhotos?.front?.url ||
      driveD?.vehiclePhotos?.front?.url ||
      vehicleDetails?.vehiclePhotoUrl ||
      ''
    ).trim();
    const vId = (registrationProfile?.idNumber || vehicleDetails?.idNumber || '').trim();
    if (vType || vPlate || vPhoto || vId) {
      normalizedVehicleDetails = {
        vehicleType: vType || 'Car',
        vehicleNumberPlate: vPlate || 'PENDING-PLATE',
        vehiclePhotoUrl: vPhoto,
        idNumber: vId,
      };
    }
  } else if (cleanServiceId === 'delivery' && registrationProfile?.deliveryDetails) {
    const delD = registrationProfile.deliveryDetails;
    normalizedVehicleDetails = {
      vehicleType: (delD.vehicleType || 'Bike').trim(),
      vehicleNumberPlate: (delD.plateNumber || '').trim(),
      vehiclePhotoUrl: delD.bikePapersPhoto?.url || '',
      idNumber: (registrationProfile.idNumber || '').trim(),
    };
  }

  const mobileKey = buildMobileKey(country, localDigits);
  const fullMobile = formatFullMobile(country, localDigits);

  const accounts = getPartnerAccounts();
  const duplicateConflict = findDuplicateAccountConflict({
    country,
    mobile: localMobile,
    email: cleanEmail,
  });
  if (duplicateConflict.conflict) {
    return {
      ok: false,
      error: ALREADY_REGISTERED_ERROR,
    };
  }

  const nowIso = new Date().toISOString();
  const partnerCity =
    (
      registrationProfile?.city ||
      registrationProfile?.driveDetails?.drivingCityArea ||
      registrationProfile?.homeServiceDetails?.serviceAreaCity ||
      ''
    ).trim();
  const canonicalUid = (firebaseUid || auth.currentUser?.uid || '').trim();
  const rawWa = (registrationProfile?.whatsappNumber || '').trim();
  const resolvedWhatsappNumber = rawWa
    ? rawWa.startsWith('+')
      ? rawWa
      : formatFullMobile(country, normalizeLocalDigits(rawWa, country))
    : fullMobile;
  const resolvedRegistrationProfile: PartnerRegistrationProfile | undefined = registrationProfile
    ? {
        ...registrationProfile,
        whatsappNumber: resolvedWhatsappNumber,
      }
    : undefined;
  const generatedPartnerId =
    canonicalUid ||
    `part_${cleanServiceId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const newAccount: PartnerAccount = {
    id: generatedPartnerId,
    idAccountNumber: buildPartnerIdAccountNumber({
      partnerId: generatedPartnerId,
      idNumber: resolvedRegistrationProfile?.idNumber || normalizedVehicleDetails?.idNumber,
      serviceId: cleanServiceId,
      countryCode: country.code,
    }),
    serviceId: cleanServiceId,
    name: cleanName,
    email: cleanEmailRaw,
    whatsappNumber: resolvedWhatsappNumber,
    mobile: fullMobile,
    mobileKey,
    countryCode: country.code,
    dialCode: country.dialCode,
    partnerCountry: country.name,
    partnerCountryCode: country.dialCode,
    ...(partnerCity ? { partnerCity } : {}),
    currency: country.currency,
    passwordHash: hashPassword(password),
    ...(photoUrl ? { photoUrl } : {}),
    ...(photoFilePath ? { photoFilePath } : {}),
    approvalStatus: 'approved',
    autoVerified: true,
    autoVerifyCheckedAt: nowIso,
    approvedAt: nowIso,
    isOnline: true,
    termsAcceptedAt: nowIso,
    ...(normalizedVehicleDetails ? { vehicleDetails: normalizedVehicleDetails } : {}),
    ...(resolvedRegistrationProfile ? { registrationProfile: resolvedRegistrationProfile } : {}),
    createdAt: nowIso,
  };

  safeWriteJson(PARTNERS_STORAGE_KEY, [...accounts, newAccount]);
  saveLastPartnerCountry(cleanServiceId, country.code);
  saveAppCountryCode(country.code);
  savePartnerBinding({
    partnerService: cleanServiceId,
    partnerId: newAccount.id,
    partnerName: newAccount.name,
    countryCode: country.code,
  });
  clearPartnerExplicitSignOut();
  pushPartnerNotification(newAccount.id, {
    channel: 'system',
    title: 'Partner Account Active',
    message: `Welcome ${cleanName}! Your ${cleanServiceId.toUpperCase()} Partner account is active and ready immediately.`,
  });
  const session = createPartnerSession(newAccount, country);
  window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));

  return { ok: true, pendingApproval: false, account: newAccount, country, session };
}

export function signInOrLinkPartnerFromFirebase(params: {
  uid: string;
  serviceId: string;
  name: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  country: CountryItem;
  vehicleDetails?: Partial<PartnerVehicleDetails>;
}):
  | {
      ok: true;
      pendingApproval: boolean;
      session?: AuthSession;
      account: PartnerAccount;
      country: CountryItem;
    }
  | {
      ok: false;
      error: string;
      approvalStatus?: PartnerApprovalStatus;
      rejectReason?: string;
      account?: PartnerAccount;
    } {
  const cleanUid = params.uid.trim();
  const sid = (params.serviceId || '').trim().toLowerCase();
  if (!sid) {
    return { ok: false, error: 'Please select a service first.' };
  }
  if (sid === 'marketplace') {
    return { ok: false, error: 'Partner accounts are not available for Marketplace.' };
  }
  const cleanEmail = (params.email || '').trim();
  const cleanName =
    params.name.trim() ||
    (cleanEmail ? cleanEmail.split('@')[0] : '') ||
    `${sid.toUpperCase()} Partner`;
  const rawPhone =
    params.phone && !isPlaceholderMobileValue(params.phone) ? params.phone.trim() : '';

  const accounts = getPartnerAccounts();
  const matchedSamePartner = accounts.find((acc) => {
    if (!isRideServiceAliasMatch(acc.serviceId, sid)) return false;
    const accEmail = (acc.email || acc.registrationProfile?.email || '').trim().toLowerCase();
    return (
      acc.id === cleanUid ||
      (Array.isArray(acc.aliases) && acc.aliases.includes(cleanUid)) ||
      (cleanEmail && accEmail === cleanEmail.toLowerCase()) ||
      (rawPhone && matchesMobileWithCountry(acc.mobileKey, acc.mobile, params.country, rawPhone, acc.countryCode))
    );
  });
  const customerConflict = findDuplicateAccountConflict({
    country: params.country,
    mobile: rawPhone || undefined,
    email: cleanEmail,
    ignoreSamePartnerId: matchedSamePartner?.id || cleanUid,
  });
  if (
    customerConflict.conflict &&
    (customerConflict.role === 'customer' || !matchedSamePartner)
  ) {
    return {
      ok: false,
      error: customerConflict.error || ALREADY_REGISTERED_ERROR,
    };
  }

  const matchedOtherService = accounts.find((acc) => {
    if (isRideServiceAliasMatch(acc.serviceId, sid)) return false;
    const accEmail = (acc.email || acc.registrationProfile?.email || '').trim().toLowerCase();
    return (
      acc.id === cleanUid ||
      (Array.isArray(acc.aliases) && acc.aliases.includes(cleanUid)) ||
      (cleanEmail && accEmail === cleanEmail.toLowerCase()) ||
      (rawPhone && matchesMobileWithCountry(acc.mobileKey, acc.mobile, params.country, rawPhone, acc.countryCode))
    );
  });
  if (matchedOtherService) {
    return {
      ok: false,
      error: `Already Registered — This email/mobile is already registered as a ${(matchedOtherService.serviceId || 'Partner').toUpperCase()} Partner account.`,
    };
  }

  const existingIdx = matchedSamePartner ? accounts.findIndex((a) => a.id === matchedSamePartner.id) : -1;

  const prevAcc = existingIdx >= 0 ? accounts[existingIdx] : undefined;
  const resolvedCountry =
    (prevAcc ? findCountryByCode(prevAcc.countryCode) : null) ?? params.country;
  const nowIso = new Date().toISOString();

  const snapshot = prevAcc ? getPartnerApprovalSnapshot(prevAcc.id) : null;
  const rawPrevStatus = prevAcc ? snapshot?.status ?? prevAcc.approvalStatus : undefined;
  const effectiveStatus: PartnerApprovalStatus =
    rawPrevStatus === 'rejected' ||
    rawPrevStatus === 'cancelled' ||
    rawPrevStatus === 'blocked' ||
    rawPrevStatus === 'suspended'
      ? rawPrevStatus
      : 'approved';

  const canonicalPartnerId = prevAcc?.id || cleanUid;
  const prevRealMobile =
    prevAcc?.mobile && !isPlaceholderMobileValue(prevAcc.mobile) ? prevAcc.mobile : '';
  const resolvedMobile = prevRealMobile || rawPhone;
  const updatedAccount: PartnerAccount = {
    ...(prevAcc ?? {}),
    id: canonicalPartnerId,
    aliases: Array.from(
      new Set([...(prevAcc?.aliases || []), canonicalPartnerId, cleanUid].filter(Boolean))
    ),
    serviceId: prevAcc?.serviceId || sid,
    name: cleanName || prevAcc?.name || `${sid.toUpperCase()} Partner`,
    ...(cleanEmail ? { email: cleanEmail } : prevAcc?.email ? { email: prevAcc.email } : {}),
    mobile: resolvedMobile,
    mobileKey:
      prevRealMobile && prevAcc?.mobileKey
        ? prevAcc.mobileKey
        : buildMobileKey(resolvedCountry, resolvedMobile),
    countryCode: resolvedCountry.code,
    dialCode: resolvedCountry.dialCode,
    partnerCountry: prevAcc?.partnerCountry || resolvedCountry.name,
    partnerCountryCode: prevAcc?.partnerCountryCode || resolvedCountry.dialCode,
    ...(prevAcc?.partnerCity ? { partnerCity: prevAcc.partnerCity } : {}),
    currency: resolvedCountry.currency,
    passwordHash: prevAcc?.passwordHash || hashPassword(canonicalPartnerId),
    ...(params.photoUrl
      ? { photoUrl: params.photoUrl }
      : prevAcc?.photoUrl
        ? { photoUrl: prevAcc.photoUrl }
        : {}),
    approvalStatus: effectiveStatus,
    ...(prevAcc?.approvedAt ? { approvedAt: prevAcc.approvedAt } : {}),
    ...(prevAcc?.featuredUntil ? { featuredUntil: prevAcc.featuredUntil } : {}),
    termsAcceptedAt: prevAcc?.termsAcceptedAt || nowIso,
    ...(params.vehicleDetails
      ? {
          vehicleDetails: {
            vehicleType: params.vehicleDetails.vehicleType || prevAcc?.vehicleDetails?.vehicleType || 'Car',
            vehicleNumberPlate:
              params.vehicleDetails.vehicleNumberPlate ||
              prevAcc?.vehicleDetails?.vehicleNumberPlate ||
              'PLATE-001',
            vehiclePhotoUrl:
              params.vehicleDetails.vehiclePhotoUrl ||
              prevAcc?.vehicleDetails?.vehiclePhotoUrl ||
              '',
            idNumber: params.vehicleDetails.idNumber || prevAcc?.vehicleDetails?.idNumber || '',
          },
        }
      : prevAcc?.vehicleDetails
        ? { vehicleDetails: prevAcc.vehicleDetails }
        : {}),
    createdAt: prevAcc?.createdAt || nowIso,
  };

  const nextList =
    existingIdx >= 0
      ? accounts.map((acc, i) => (i === existingIdx ? updatedAccount : acc))
      : [updatedAccount, ...accounts];
  safeWriteJson(PARTNERS_STORAGE_KEY, nextList);
  saveLastPartnerCountry(sid, resolvedCountry.code);
  saveAppCountryCode(resolvedCountry.code);
  savePartnerBinding({
    partnerService: sid,
    partnerId: updatedAccount.id,
    partnerName: updatedAccount.name,
    countryCode: resolvedCountry.code,
  });
  clearPartnerExplicitSignOut();
  window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));

  if (effectiveStatus === 'rejected' || effectiveStatus === 'cancelled') {
    return {
      ok: false,
      approvalStatus: effectiveStatus,
      rejectReason: snapshot?.rejectReason ?? updatedAccount.rejectReason,
      account: updatedAccount,
      error: `Your partner profile was ${effectiveStatus} by Admin.`,
    };
  }
  if (effectiveStatus === 'blocked' || effectiveStatus === 'suspended') {
    return {
      ok: false,
      approvalStatus: effectiveStatus,
      rejectReason: snapshot?.rejectReason ?? updatedAccount.rejectReason,
      account: updatedAccount,
      error: `Your partner account is currently ${effectiveStatus}. Contact Admin support.`,
    };
  }
  const session = createPartnerSession(updatedAccount, resolvedCountry);
  return { ok: true, pendingApproval: false, session, account: updatedAccount, country: resolvedCountry };
}

export function loginPartner(
  serviceId: string,
  serviceTitle: string,
  country: CountryItem | null,
  identifier: string,
  password: string,
  getServiceTitleById: (id: string) => string
):
  | { ok: true; session: AuthSession; country: CountryItem; account: PartnerAccount }
  | {
      ok: false;
      error: string;
      approvalStatus?: PartnerApprovalStatus;
      rejectReason?: string;
      moreDocsRequestNote?: string;
      requestedDocs?: string[];
      account?: PartnerAccount;
      country?: CountryItem;
      docStatuses?: PartnerDocStatusSummary[];
    } {
  const cleanServiceId = normalizePartnerServiceKey(serviceId);
  const cleanIdentifier = identifier.trim();
  const isEmail = cleanIdentifier.includes('@');
  const localDigits = normalizeLocalDigits(cleanIdentifier, country);
  if (!cleanServiceId) return { ok: false, error: 'Please select a service first.' };
  if (isEmail) {
    if (!isValidEmailAddress(cleanIdentifier)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
  } else if (localDigits.length < 6) {
    return { ok: false, error: 'Please enter a valid mobile number or email address.' };
  } else if (country?.code) {
    const phoneCheck = validatePhoneMatchesCountry(cleanIdentifier, country.code);
    if (!phoneCheck.ok) {
      return { ok: false, error: COUNTRY_PHONE_MISMATCH_ERROR };
    }
  }
  if (!password) return { ok: false, error: 'Please enter your password.' };

  const accounts = getPartnerAccounts();
  let matchingServicePartners = accounts.filter(
    (acc) =>
      isRideServiceAliasMatch(acc.serviceId, cleanServiceId) &&
      matchesPartnerIdentifier(acc, country, cleanIdentifier)
  );
  if (
    !isEmail &&
    matchingServicePartners.length === 0 &&
    !cleanIdentifier.startsWith('+') &&
    !cleanIdentifier.startsWith('00')
  ) {
    matchingServicePartners = accounts.filter(
      (acc) =>
        isRideServiceAliasMatch(acc.serviceId, cleanServiceId) &&
        matchesPartnerIdentifier(acc, country, cleanIdentifier, true)
    );
  }
  const hashedInput = hashPassword(password);
  const account =
    matchingServicePartners.find((acc) => acc.passwordHash === hashedInput) ??
    matchingServicePartners[0];

  if (!account) {
    let otherServiceAccounts = accounts.filter(
      (acc) =>
        !isRideServiceAliasMatch(acc.serviceId, cleanServiceId) &&
        matchesPartnerIdentifier(acc, country, cleanIdentifier)
    );
    if (
      !isEmail &&
      otherServiceAccounts.length === 0 &&
      !cleanIdentifier.startsWith('+') &&
      !cleanIdentifier.startsWith('00')
    ) {
      otherServiceAccounts = accounts.filter(
        (acc) =>
          !isRideServiceAliasMatch(acc.serviceId, cleanServiceId) &&
          matchesPartnerIdentifier(acc, country, cleanIdentifier, true)
      );
    }
    if (otherServiceAccounts.length > 0) {
      const otherNames = otherServiceAccounts
        .map((acc) => getServiceTitleById(acc.serviceId))
        .join(', ');
      return {
        ok: false,
        error: `No ${serviceTitle} partner account found. You already hold a ${otherNames} partner account (one service account at a time).`,
      };
    }

    return {
      ok: false,
      error: `No ${serviceTitle} partner account found for this ${isEmail ? 'email' : 'mobile number'}. Please create a new ${serviceTitle} partner account.`,
    };
  }

  if (account.countryCode && account.mobile && !isPlaceholderMobileValue(account.mobile)) {
    const storedCheck = validatePhoneMatchesCountry(account.mobile, account.countryCode);
    if (!storedCheck.ok) {
      return { ok: false, error: COUNTRY_PHONE_MISMATCH_ERROR };
    }
  }

  const accountCountry =
    findCountryByCode(account.countryCode) ??
    inferCountryFromPhone(account.mobile, account.countryCode) ??
    country ??
    undefined;

  if (accountCountry) {
    saveLastPartnerCountry(account.serviceId, accountCountry.code);
    saveAppCountryCode(accountCountry.code);
  }

  if (account.passwordHash !== hashedInput) {
    return {
      ok: false,
      account,
      country: accountCountry,
      error: 'Incorrect password for this partner account.',
    };
  }

  const snapshot = getPartnerApprovalSnapshot(account.id);
  const effectiveStatus: PartnerApprovalStatus =
    snapshot?.status ?? account.approvalStatus ?? 'pending';
  const effectiveReason = snapshot?.rejectReason ?? account.rejectReason;
  const effectiveMoreDocsNote =
    snapshot?.moreDocsRequestNote ?? account.moreDocsRequestNote;

  if (effectiveStatus === 'cancelled') {
    return {
      ok: false,
      approvalStatus: 'cancelled',
      rejectReason: effectiveReason,
      account,
      country: accountCountry,
      docStatuses: snapshot?.documents ?? [],
      error: `Your partner account registration was Cancelled by Admin.${effectiveReason ? ` Reason: ${effectiveReason}` : ''}`,
    };
  }
  if (effectiveStatus === 'more_docs_requested') {
    return {
      ok: false,
      approvalStatus: 'more_docs_requested',
      moreDocsRequestNote: effectiveMoreDocsNote,
      requestedDocs: snapshot?.requestedDocs ?? account.requestedDocs,
      account,
      country: accountCountry,
      docStatuses: snapshot?.documents ?? [],
      error: `Admin requested additional documents.${effectiveMoreDocsNote ? ` Note: ${effectiveMoreDocsNote}` : ''}`,
    };
  }
  if (effectiveStatus === 'rejected') {
    return {
      ok: false,
      approvalStatus: 'rejected',
      rejectReason: effectiveReason,
      account,
      country: accountCountry,
      docStatuses: snapshot?.documents ?? [],
      error: `Your partner profile was Rejected.${effectiveReason ? ` Reason: ${effectiveReason}` : ''}`,
    };
  }
  if (effectiveStatus === 'blocked' || effectiveStatus === 'suspended') {
    return {
      ok: false,
      approvalStatus: effectiveStatus,
      rejectReason: effectiveReason,
      account,
      country: accountCountry,
      docStatuses: snapshot?.documents ?? [],
      error: `Your partner account is currently ${effectiveStatus}. Contact Admin support.`,
    };
  }

  const resolvedCountry = accountCountry;
  if (!resolvedCountry) {
    return { ok: false, error: 'Could not determine your account country.' };
  }

  const session = createPartnerSession(account, resolvedCountry);
  return { ok: true, session, country: resolvedCountry, account };
}

export function verifyCustomerMobileForReset(
  country: CountryItem | null,
  localMobile: string
): { ok: true; cleanMobile: string; resolvedCountry: CountryItem } | { ok: false; error: string } {
  const localDigits = normalizeLocalDigits(localMobile);
  if (localDigits.length < 6) {
    return { ok: false, error: 'Please enter a valid mobile number.' };
  }
  const accounts = getCustomerAccounts();
  let matched = accounts.find((acc) =>
    matchesMobileWithCountry(acc.mobileKey, acc.mobile, country, localMobile, acc.countryCode)
  );
  if (!matched && !localMobile.trim().startsWith('+') && !localMobile.trim().startsWith('00')) {
    matched = accounts.find((acc) =>
      matchesMobileLocalFallback(acc.mobileKey, acc.mobile, country, localMobile, acc.countryCode)
    );
  }
  if (!matched) {
    return {
      ok: false,
      error: 'No customer account found with this mobile number.',
    };
  }
  const resolvedCountry =
    findCountryByCode(matched.countryCode) ??
    inferCountryFromPhone(matched.mobile, matched.countryCode) ??
    country;
  if (!resolvedCountry) {
    return { ok: false, error: 'Account country not found.' };
  }
  return { ok: true, cleanMobile: localMobile, resolvedCountry };
}

export function resetCustomerPassword(
  country: CountryItem | null,
  localMobile: string,
  newPassword: string
): { ok: true } | { ok: false; error: string } {
  if (newPassword.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }
  const accounts = getCustomerAccounts();
  let index = accounts.findIndex((acc) =>
    matchesMobileWithCountry(acc.mobileKey, acc.mobile, country, localMobile, acc.countryCode)
  );
  if (index === -1 && !localMobile.trim().startsWith('+') && !localMobile.trim().startsWith('00')) {
    index = accounts.findIndex((acc) =>
      matchesMobileLocalFallback(acc.mobileKey, acc.mobile, country, localMobile, acc.countryCode)
    );
  }
  if (index === -1) {
    return { ok: false, error: 'Customer account not found.' };
  }
  const updated = [...accounts];
  updated[index] = {
    ...updated[index],
    passwordHash: hashPassword(newPassword),
  };
  safeWriteJson(CUSTOMERS_STORAGE_KEY, updated);
  return { ok: true };
}

export function verifyPartnerMobileForReset(
  serviceId: string,
  serviceTitle: string,
  country: CountryItem | null,
  identifier: string,
  getServiceTitleById: (id: string) => string
): { ok: true; cleanMobile: string; resolvedCountry: CountryItem } | { ok: false; error: string } {
  const cleanServiceId = normalizePartnerServiceKey(serviceId);
  const cleanIdentifier = identifier.trim();
  const isEmail = cleanIdentifier.includes('@');
  const localDigits = normalizeLocalDigits(cleanIdentifier, country);
  if (isEmail) {
    if (!isValidEmailAddress(cleanIdentifier)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
  } else if (localDigits.length < 6) {
    return { ok: false, error: 'Please enter a valid mobile number or email address.' };
  }
  const accounts = getPartnerAccounts();
  let matched = accounts.find(
    (acc) =>
      isRideServiceAliasMatch(acc.serviceId, cleanServiceId) &&
      matchesPartnerIdentifier(acc, country, cleanIdentifier)
  );
  if (
    !matched &&
    !isEmail &&
    !cleanIdentifier.startsWith('+') &&
    !cleanIdentifier.startsWith('00')
  ) {
    matched = accounts.find(
      (acc) =>
        isRideServiceAliasMatch(acc.serviceId, cleanServiceId) &&
        matchesPartnerIdentifier(acc, country, cleanIdentifier, true)
    );
  }
  if (!matched) {
    let otherServiceAccounts = accounts.filter(
      (acc) =>
        !isRideServiceAliasMatch(acc.serviceId, cleanServiceId) &&
        matchesPartnerIdentifier(acc, country, cleanIdentifier)
    );
    if (
      otherServiceAccounts.length === 0 &&
      !isEmail &&
      !cleanIdentifier.startsWith('+') &&
      !cleanIdentifier.startsWith('00')
    ) {
      otherServiceAccounts = accounts.filter(
        (acc) =>
          !isRideServiceAliasMatch(acc.serviceId, cleanServiceId) &&
          matchesPartnerIdentifier(acc, country, cleanIdentifier, true)
      );
    }
    if (otherServiceAccounts.length > 0) {
      const otherNames = otherServiceAccounts
        .map((acc) => getServiceTitleById(acc.serviceId))
        .join(', ');
      return {
        ok: false,
        error: `No ${serviceTitle} partner account found. Your ${otherNames} partner account is separate and cannot be reset here.`,
      };
    }
    return {
      ok: false,
      error: `No ${serviceTitle} partner account found with this ${isEmail ? 'email address' : 'mobile number'}.`,
    };
  }
  const resolvedCountry =
    findCountryByCode(matched.countryCode) ??
    inferCountryFromPhone(matched.mobile, matched.countryCode) ??
    country;
  if (!resolvedCountry) {
    return { ok: false, error: 'Account country not found.' };
  }
  return { ok: true, cleanMobile: cleanIdentifier, resolvedCountry };
}

export function resetPartnerPassword(
  serviceId: string,
  country: CountryItem | null,
  identifier: string,
  newPassword: string
): { ok: true } | { ok: false; error: string } {
  if (newPassword.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }
  const cleanServiceId = normalizePartnerServiceKey(serviceId);
  const cleanIdentifier = identifier.trim();
  const accounts = getPartnerAccounts();
  let index = accounts.findIndex(
    (acc) =>
      isRideServiceAliasMatch(acc.serviceId, cleanServiceId) &&
      matchesPartnerIdentifier(acc, country, cleanIdentifier)
  );
  if (
    index === -1 &&
    !cleanIdentifier.includes('@') &&
    !cleanIdentifier.startsWith('+') &&
    !cleanIdentifier.startsWith('00')
  ) {
    index = accounts.findIndex(
      (acc) =>
        isRideServiceAliasMatch(acc.serviceId, cleanServiceId) &&
        matchesPartnerIdentifier(acc, country, cleanIdentifier, true)
    );
  }
  if (index === -1) {
    return { ok: false, error: 'Partner account not found for this service.' };
  }
  const updated = [...accounts];
  updated[index] = {
    ...updated[index],
    passwordHash: hashPassword(newPassword),
  };
  safeWriteJson(PARTNERS_STORAGE_KEY, updated);
  return { ok: true };
}

export function canAccessService(session: AuthSession, serviceId: string): boolean {
  if (serviceId === 'delivery') {
    if (session.activeRole !== 'partner') return false;
    const partnerSess = session.partnersByService.delivery;
    if (!partnerSess) return false;
    const snap = getPartnerApprovalSnapshot(partnerSess.id);
    if (snap && snap.status !== 'approved') {
      return false;
    }
    return true;
  }
  if (session.activeRole === 'customer' && session.customer) {
    const snap = getCustomerApprovalSnapshot(session.customer.id);
    if (snap && snap.status !== 'approved') {
      return false;
    }
    return true;
  }
  if (session.activeRole === 'partner') {
    const partnerSess = session.partnersByService[serviceId];
    if (!partnerSess) {
      return false;
    }
    const snap = getPartnerApprovalSnapshot(partnerSess.id);
    if (snap && snap.status !== 'approved') {
      return false;
    }
    return true;
  }
  return false;
}

// ============================================================
// Server-backed Auth Sync Helpers (Customer & All Partner Services)
// ============================================================

const AUTH_FETCH_TIMEOUT_MS = 8000;

async function fetchAuthWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = AUTH_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    typeof window !== 'undefined' && controller
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : undefined;
  try {
    return await fetch(url, {
      ...init,
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timeoutId !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(timeoutId);
    }
  }
}

export function rollbackLocalCustomerAccount(customerId: string): void {
  if (!customerId || typeof window === 'undefined') return;
  try {
    const accounts = getCustomerAccounts();
    const filtered = accounts.filter((acc) => acc.id !== customerId);
    if (filtered.length !== accounts.length) {
      safeWriteJson(CUSTOMERS_STORAGE_KEY, filtered);
      window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));
    }
  } catch {
    // ignore storage rollback errors
  }
}

export function rollbackLocalPartnerAccount(partnerId: string): void {
  if (!partnerId || typeof window === 'undefined') return;
  try {
    const accounts = getPartnerAccounts();
    const filtered = accounts.filter((acc) => acc.id !== partnerId);
    if (filtered.length !== accounts.length) {
      safeWriteJson(PARTNERS_STORAGE_KEY, filtered);
    }
    try {
      const savedId = (window.localStorage.getItem(SAVED_PARTNER_ID_KEY) || '').trim();
      if (savedId === partnerId) {
        window.localStorage.removeItem(SAVED_PARTNER_SERVICE_KEY);
        window.localStorage.removeItem(SAVED_PARTNER_ID_KEY);
        window.localStorage.removeItem(SAVED_PARTNER_META_KEY);
      }
    } catch {
      // ignore binding cleanup errors
    }
    try {
      const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
      if (rawPanel) {
        const parsed = JSON.parse(rawPanel) as { providers?: Array<{ id?: string }> };
        if (Array.isArray(parsed.providers)) {
          const nextProviders = parsed.providers.filter((p) => p.id !== partnerId);
          if (nextProviders.length !== parsed.providers.length) {
            window.localStorage.setItem(
              'sc_super_admin_panel_v1',
              JSON.stringify({ ...parsed, providers: nextProviders })
            );
          }
        }
      }
    } catch {
      // ignore panel rollback errors
    }
    window.dispatchEvent(new CustomEvent('sc-partner-account-updated'));
  } catch {
    // ignore storage rollback errors
  }
}

export async function checkAccountAvailabilityViaServer(params: {
  mobile?: string;
  email?: string;
  countryCode?: string;
  dialCode?: string;
  excludeId?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetchAuthWithTimeout('/api/auth/check-availability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: params.mobile,
        email: params.email,
        countryCode: params.countryCode,
        dialCode: params.dialCode,
        excludeId: params.excludeId,
      }),
    });
    if (res.status === 409) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, error: data?.error || ALREADY_REGISTERED_ERROR };
    }
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

export async function registerCustomerViaServer(params: {
  id?: string;
  name: string;
  phone: string;
  email?: string;
  password: string;
  countryCode: string;
  customerCountry?: string;
  customerCountryCode?: string;
  photoUrl?: string;
  idNumber?: string;
  idExpiryDate?: string;
  profilePhoto?: UploadedMediaAsset;
  idFrontPhoto?: UploadedMediaAsset;
  idBackPhoto?: UploadedMediaAsset;
  passportPhoto?: UploadedMediaAsset;
  drivingLicenseOrVisaPhoto?: UploadedMediaAsset;
  selfiePhoto?: UploadedMediaAsset;
  documents?: Record<string, string>;
  city?: string;
  otpVerified?: boolean;
  source?: string;
}): Promise<{ ok: true; customer?: Partial<CustomerAccount> } | { ok: false; error: string }> {
  try {
    const res = await fetchAuthWithTimeout('/api/auth/customer-register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      customer?: Partial<CustomerAccount> & { id: string; name: string };
    } | null;
    if (!res.ok) {
      return { ok: false, error: data?.error || 'Could not register customer account on server.' };
    }
    if (data?.customer?.id) {
      upsertCustomerAccountFromServer(data.customer);
    }
    return { ok: true, customer: data?.customer };
  } catch {
    // Network unreachable or timed out -> local registration already persisted
    return { ok: true };
  }
}

export async function syncCustomerFirebaseLoginToServer(params: {
  firebaseIdToken: string;
  countryCode?: string;
  name?: string;
  phone?: string;
  city?: string;
  photoUrl?: string;
  verifiedPassword?: string;
}): Promise<
  | { ok: true; customer?: Partial<CustomerAccount> }
  | { ok: false; error: string; approvalStatus?: CustomerApprovalStatus; rejectReason?: string }
> {
  try {
    const res = await fetchAuthWithTimeout('/api/auth/customer-firebase-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      approvalStatus?: CustomerApprovalStatus;
      rejectReason?: string;
      customer?: Partial<CustomerAccount> & { id: string; name: string };
    } | null;
    if (data?.customer?.id) {
      upsertCustomerAccountFromServer({
        ...data.customer,
        ...(params.verifiedPassword ? { passwordHash: hashPassword(params.verifiedPassword) } : {}),
      });
    }
    if (!res.ok) {
      if (res.status >= 500) return { ok: true };
      return {
        ok: false,
        approvalStatus: data?.approvalStatus,
        rejectReason: data?.rejectReason,
        error: data?.error || 'Could not sync Firebase login with server.',
      };
    }
    return { ok: true, customer: data?.customer };
  } catch {
    return { ok: true };
  }
}

export async function syncPartnerFirebaseLoginToServer(params: {
  firebaseIdToken: string;
  serviceId?: string;
  countryCode?: string;
  name?: string;
  phone?: string;
  photoUrl?: string;
  city?: string;
  verifiedPassword?: string;
  createIfMissing?: boolean;
}): Promise<
  | { ok: true; existing?: boolean; partner?: Partial<PartnerAccount> }
  | {
      ok: false;
      error: string;
      approvalStatus?: PartnerApprovalStatus;
      rejectReason?: string;
      partner?: Partial<PartnerAccount>;
    }
> {
  try {
    const res = await fetchAuthWithTimeout('/api/auth/partner-firebase-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      existing?: boolean;
      error?: string;
      approvalStatus?: PartnerApprovalStatus;
      rejectReason?: string;
      partner?: Partial<PartnerAccount> & { id: string; serviceId?: string; name: string };
    } | null;
    if (data?.partner?.id) {
      upsertPartnerAccountFromServer({
        ...data.partner,
        serviceId: data.partner.serviceId || params.serviceId || 'drive',
        ...(params.verifiedPassword ? { passwordHash: hashPassword(params.verifiedPassword) } : {}),
      });
    }
    if (!res.ok) {
      if (res.status >= 500) return { ok: true };
      return {
        ok: false,
        approvalStatus: data?.approvalStatus,
        rejectReason: data?.rejectReason,
        partner: data?.partner,
        error: data?.error || 'Could not sync partner Firebase login with server.',
      };
    }
    return { ok: true, existing: data?.existing, partner: data?.partner };
  } catch {
    return { ok: true };
  }
}

export async function authenticateCustomerViaServer(params: {
  country: CountryItem | null;
  identifier: string;
  password: string;
}): Promise<
  | { ok: true; session: AuthSession; country: CountryItem; account: CustomerAccount }
  | {
      ok: false;
      error: string;
      missingCredential?: boolean;
      pendingApproval?: boolean;
      approvalStatus?: CustomerApprovalStatus;
      rejectReason?: string;
      account?: CustomerAccount;
    }
> {
  const cleanId = params.identifier.trim();
  const isEmail = cleanId.includes('@');
  if (!cleanId) {
    return { ok: false, error: 'Please enter your mobile number or email.' };
  }
  if (!params.password) {
    return { ok: false, error: 'Please enter your password.' };
  }
  if (!isEmail && params.country?.code) {
    const phoneCheck = validatePhoneMatchesCountry(cleanId, params.country.code);
    if (!phoneCheck.ok) {
      return { ok: false, error: COUNTRY_PHONE_MISMATCH_ERROR };
    }
  }
  const hasIntlPrefix = !isEmail && (cleanId.startsWith('+') || cleanId.startsWith('00'));
  const effectiveLookupCountry =
    params.country ?? (hasIntlPrefix ? inferCountryFromPhone(cleanId) : null);
  const fullOrRawIdentifier =
    !isEmail && effectiveLookupCountry && !hasIntlPrefix
      ? formatFullMobile(effectiveLookupCountry, cleanId)
      : cleanId;

  // Check local first if offline or fallback needed, but ALWAYS prefer authoritative server status
  try {
    const res = await fetchAuthWithTimeout('/api/auth/customer-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: fullOrRawIdentifier,
        rawIdentifier: cleanId,
        countryCode: effectiveLookupCountry?.code,
        dialCode: effectiveLookupCountry?.dialCode,
        password: params.password,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      missingCredential?: boolean;
      approvalStatus?: CustomerApprovalStatus;
      rejectReason?: string;
      customer?: Partial<CustomerAccount> & { id: string; name: string };
    } | null;

    if (data?.customer?.id) {
      const syncedAcc = upsertCustomerAccountFromServer({
        ...data.customer,
        passwordHash: res.ok ? hashPassword(params.password) : data.customer.passwordHash,
      });

      if (res.ok && data.ok) {
        if (syncedAcc.countryCode && syncedAcc.mobile && !isPlaceholderMobileValue(syncedAcc.mobile)) {
          const storedCheck = validatePhoneMatchesCountry(syncedAcc.mobile, syncedAcc.countryCode);
          if (!storedCheck.ok) {
            return { ok: false, error: COUNTRY_PHONE_MISMATCH_ERROR };
          }
        }
        const resolvedCountry =
          findCountryByCode(syncedAcc.countryCode) ??
          inferCountryFromPhone(syncedAcc.mobile, syncedAcc.countryCode) ??
          params.country ??
          findCountryByCode('AE')!;
        saveLastCustomerCountry(resolvedCountry.code);
        saveAppCountryCode(resolvedCountry.code);
        const savedLang = getSavedLanguageForCustomer(syncedAcc);
        const session = saveAuthSession({
          activeRole: 'customer',
          customer: {
            id: syncedAcc.id,
            name: syncedAcc.name,
            mobile: syncedAcc.mobile,
            ...(syncedAcc.email ? { email: syncedAcc.email } : {}),
            countryCode: resolvedCountry.code,
            dialCode: resolvedCountry.dialCode,
            customerCountry: syncedAcc.customerCountry || resolvedCountry.name,
            customerCountryCode: syncedAcc.customerCountryCode || resolvedCountry.dialCode,
            currency: resolvedCountry.currency,
            ...(syncedAcc.photoUrl ? { photoUrl: syncedAcc.photoUrl } : {}),
            ...(savedLang ? { preferredLanguage: savedLang } : {}),
          },
          partnersByService: {},
        });
        return { ok: true, session, country: resolvedCountry, account: syncedAcc };
      }

      if (res.status === 403) {
        return {
          ok: false,
          pendingApproval: data.approvalStatus === 'pending',
          approvalStatus: data.approvalStatus || syncedAcc.approvalStatus,
          rejectReason: data.rejectReason ?? syncedAcc.rejectReason,
          account: syncedAcc,
          error: data.error || 'Account not approved yet.',
        };
      }
    }

    if (res.status === 400 || res.status === 401 || res.status === 403) {
      return {
        ok: false,
        missingCredential: Boolean(data?.missingCredential),
        approvalStatus: data?.approvalStatus,
        rejectReason: data?.rejectReason,
        pendingApproval: data?.approvalStatus === 'pending',
        error: data?.error || 'Invalid login credentials.',
      };
    }

    // If 404 on server (legacy local-only customer), fallback to local loginCustomer
    if (!isEmail) {
      const localRes = loginCustomer(params.country, cleanId, params.password);
      if (localRes.ok) {
        // Backfill to server so future cross-device login & Admin approvals work
        void registerCustomerViaServer({
          id: localRes.account.id,
          name: localRes.account.name,
          phone: localRes.account.mobile,
          email: localRes.account.email,
          password: params.password,
          countryCode: localRes.account.countryCode,
          photoUrl: localRes.account.photoUrl,
        });
      }
      return localRes;
    }

    return {
      ok: false,
      error: data?.error || 'No customer account found with this email or mobile number.',
    };
  } catch {
    if (!isEmail) {
      return loginCustomer(params.country, cleanId, params.password);
    }
    const localAcc = getCustomerAccounts().find(
      (a) => a.email && a.email.trim().toLowerCase() === cleanId.toLowerCase()
    );
    if (localAcc) {
      return loginCustomer(params.country, localAcc.mobile, params.password);
    }
    return { ok: false, error: 'Unable to reach server. Please try with your mobile number.' };
  }
}

export async function resetCustomerPasswordViaServer(params: {
  country: CountryItem | null;
  identifier: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const cleanId = params.identifier.trim();
  const isEmail = cleanId.includes('@');
  const hasIntlPrefix = !isEmail && (cleanId.startsWith('+') || cleanId.startsWith('00'));
  const effectiveLookupCountry =
    (hasIntlPrefix ? inferCountryFromPhone(cleanId) : null) ??
    params.country;
  const fullOrRaw =
    !isEmail && effectiveLookupCountry && !hasIntlPrefix
      ? formatFullMobile(effectiveLookupCountry, cleanId)
      : cleanId;
  const localRes = !isEmail ? resetCustomerPassword(effectiveLookupCountry, cleanId, params.newPassword) : null;
  try {
    const res = await fetchAuthWithTimeout('/api/auth/customer-reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: fullOrRaw,
        rawIdentifier: cleanId,
        countryCode: effectiveLookupCountry?.code,
        dialCode: effectiveLookupCountry?.dialCode,
        newPassword: params.newPassword,
      }),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (res.ok && data?.ok) return { ok: true };
    if (localRes?.ok) return { ok: true };
    return { ok: false, error: data?.error || localRes?.error || 'Could not reset password.' };
  } catch {
    return localRes ?? { ok: false, error: 'Could not reset password.' };
  }
}

export async function registerPartnerViaServer(params: {
  id?: string;
  serviceId: string;
  originalServiceId?: string;
  name: string;
  phone: string;
  whatsappNumber?: string;
  email?: string;
  password: string;
  countryCode: string;
  dialCode?: string;
  partnerCountry?: string;
  partnerCountryCode?: string;
  partnerCity?: string;
  currency?: string;
  photoUrl?: string;
  city?: string;
  area?: string;
  vehicleDetails?: PartnerAccount['vehicleDetails'];
  registrationProfile?: PartnerAccount['registrationProfile'];
}): Promise<{ ok: true; partner?: Partial<PartnerAccount> } | { ok: false; error: string }> {
  const canonicalServiceId = normalizePartnerServiceKey(params.serviceId) || 'drive';
  if (canonicalServiceId === 'marketplace') {
    return { ok: false, error: 'Partner accounts are not available for Marketplace.' };
  }
  const canonicalOrigServiceId =
    normalizePartnerServiceKey(params.originalServiceId || canonicalServiceId) || canonicalServiceId;
  try {
    const res = await fetchAuthWithTimeout(
      '/api/auth/partner-register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...params,
          serviceId: canonicalServiceId,
          originalServiceId: canonicalOrigServiceId,
        }),
      },
      9000
    );
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      partner?: Partial<PartnerAccount> & { id: string; serviceId?: string; name: string };
    } | null;
    if (!res.ok) {
      return { ok: false, error: data?.error || 'Could not register partner account on server.' };
    }
    if (data?.partner?.id) {
      upsertPartnerAccountFromServer({
        ...data.partner,
        serviceId: data.partner.serviceId || canonicalServiceId,
      });
    }
    return { ok: true, partner: data?.partner };
  } catch {
    return {
      ok: false,
      error: 'Unable to save partner account on server. Please check connection and try again.',
    };
  }
}

export async function authenticatePartnerViaServer(params: {
  serviceId: string;
  serviceTitle: string;
  country: CountryItem | null;
  identifier: string;
  password: string;
  getServiceTitleById: (id: string) => string;
}): Promise<
  | { ok: true; session: AuthSession; country: CountryItem; account: PartnerAccount }
  | {
      ok: false;
      error: string;
      missingCredential?: boolean;
      approvalStatus?: PartnerApprovalStatus;
      rejectReason?: string;
      moreDocsRequestNote?: string;
      requestedDocs?: string[];
      account?: PartnerAccount;
      country?: CountryItem;
      docStatuses?: PartnerDocStatusSummary[];
    }
> {
  const canonicalServiceId = normalizePartnerServiceKey(params.serviceId);
  const cleanId = params.identifier.trim();
  const isEmail = cleanId.includes('@');
  if (!cleanId) {
    return { ok: false, error: 'Please enter your mobile number or email.' };
  }
  if (!params.password) {
    return { ok: false, error: 'Please enter your password.' };
  }
  if (!isEmail && params.country?.code) {
    const phoneCheck = validatePhoneMatchesCountry(cleanId, params.country.code);
    if (!phoneCheck.ok) {
      return { ok: false, error: COUNTRY_PHONE_MISMATCH_ERROR };
    }
  }
  const matchedLocal = findMatchingPartnerAccount(canonicalServiceId, cleanId, params.country);
  const hasIntlPrefix = !isEmail && (cleanId.startsWith('+') || cleanId.startsWith('00'));
  const explicitIntlCountry = hasIntlPrefix ? inferCountryFromPhone(cleanId) : null;
  const effectiveLookupCountry =
    (!isEmail && params.country ? params.country : null) ??
    explicitIntlCountry ??
    (matchedLocal
      ? findCountryByCode(matchedLocal.countryCode) ??
        inferCountryFromPhone(matchedLocal.mobile, matchedLocal.countryCode)
      : null) ??
    params.country;

  const fullOrRawIdentifier =
    !isEmail && effectiveLookupCountry && !hasIntlPrefix
      ? formatFullMobile(effectiveLookupCountry, cleanId)
      : cleanId;

  try {
    const res = await fetchAuthWithTimeout('/api/auth/partner-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serviceId: canonicalServiceId,
        identifier: fullOrRawIdentifier,
        rawIdentifier: cleanId,
        countryCode: effectiveLookupCountry?.code,
        dialCode: effectiveLookupCountry?.dialCode,
        password: params.password,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      missingCredential?: boolean;
      approvalStatus?: PartnerApprovalStatus;
      rejectReason?: string;
      rejectionReason?: string;
      moreDocsRequestNote?: string;
      partner?: Partial<PartnerAccount> & {
        id: string;
        serviceId?: string;
        originalServiceId?: string;
        name: string;
      };
    } | null;

    if (data?.partner?.id) {
      const syncedAcc = upsertPartnerAccountFromServer({
        ...data.partner,
        serviceId: data.partner.serviceId || canonicalServiceId,
        passwordHash: res.ok ? hashPassword(params.password) : data.partner.passwordHash,
      });
      const resolvedCountry =
        findCountryByCode(syncedAcc.countryCode) ??
        inferCountryFromPhone(syncedAcc.mobile, syncedAcc.countryCode) ??
        effectiveLookupCountry ??
        findCountryByCode('AE')!;
      saveLastPartnerCountry(syncedAcc.serviceId, resolvedCountry.code);
      saveAppCountryCode(resolvedCountry.code);
      savePartnerBinding({
        partnerService: syncedAcc.serviceId,
        partnerId: syncedAcc.id,
        partnerName: syncedAcc.name,
        countryCode: resolvedCountry.code,
      });

      if (res.ok && data.ok) {
        if (syncedAcc.countryCode && syncedAcc.mobile && !isPlaceholderMobileValue(syncedAcc.mobile)) {
          const storedCheck = validatePhoneMatchesCountry(syncedAcc.mobile, syncedAcc.countryCode);
          if (!storedCheck.ok) {
            return { ok: false, error: COUNTRY_PHONE_MISMATCH_ERROR };
          }
        }
        const session = createPartnerSession(syncedAcc, resolvedCountry);
        return { ok: true, session, country: resolvedCountry, account: syncedAcc };
      }

      if (res.status === 403) {
        const snap = getPartnerApprovalSnapshot(syncedAcc.id);
        return {
          ok: false,
          approvalStatus: data.approvalStatus || syncedAcc.approvalStatus,
          rejectReason: data.rejectReason ?? data.rejectionReason ?? syncedAcc.rejectReason,
          moreDocsRequestNote: data.moreDocsRequestNote ?? syncedAcc.moreDocsRequestNote,
          requestedDocs: syncedAcc.requestedDocs,
          account: syncedAcc,
          country: resolvedCountry,
          docStatuses: snap?.documents ?? [],
          error: data.error || 'Partner account requires Admin review.',
        };
      }
    }

    if (res.status === 400 || res.status === 401 || res.status === 403) {
      return {
        ok: false,
        missingCredential: Boolean(data?.missingCredential),
        approvalStatus: data?.approvalStatus,
        rejectReason: data?.rejectReason ?? data?.rejectionReason,
        moreDocsRequestNote: data?.moreDocsRequestNote,
        country: effectiveLookupCountry ?? undefined,
        error: data?.error || 'Incorrect password or partner credentials.',
      };
    }

    // 404 fallback to local partner store
    return loginPartner(
      canonicalServiceId,
      params.serviceTitle,
      effectiveLookupCountry,
      cleanId,
      params.password,
      params.getServiceTitleById
    );
  } catch {
    return loginPartner(
      canonicalServiceId,
      params.serviceTitle,
      effectiveLookupCountry,
      cleanId,
      params.password,
      params.getServiceTitleById
    );
  }
}

export async function resetPartnerPasswordViaServer(params: {
  serviceId: string;
  country: CountryItem | null;
  identifier: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const canonicalServiceId = normalizePartnerServiceKey(params.serviceId);
  const cleanId = params.identifier.trim();
  const isEmail = cleanId.includes('@');
  const hasIntlPrefix = !isEmail && (cleanId.startsWith('+') || cleanId.startsWith('00'));
  const effectiveLookupCountry =
    (hasIntlPrefix ? inferCountryFromPhone(cleanId) : null) ??
    params.country;
  const fullOrRaw =
    !isEmail && effectiveLookupCountry
      ? formatFullMobile(effectiveLookupCountry, cleanId)
      : cleanId;
  const localRes = resetPartnerPassword(canonicalServiceId, effectiveLookupCountry, cleanId, params.newPassword);
  try {
    const res = await fetchAuthWithTimeout('/api/auth/partner-reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serviceId: canonicalServiceId,
        identifier: fullOrRaw,
        rawIdentifier: cleanId,
        countryCode: effectiveLookupCountry?.code,
        dialCode: effectiveLookupCountry?.dialCode,
        newPassword: params.newPassword,
      }),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; partnerId?: string } | null;
    if (res.ok && data?.ok) {
      if (!localRes.ok && data.partnerId) {
        const accs = getPartnerAccounts();
        const idx = accs.findIndex((a) => a.id === data.partnerId);
        if (idx !== -1) {
          accs[idx] = { ...accs[idx], passwordHash: hashPassword(params.newPassword) };
          safeWriteJson(PARTNERS_STORAGE_KEY, accs);
        }
      }
      return { ok: true };
    }
    if (localRes.ok) return { ok: true };
    return { ok: false, error: data?.error || localRes.error || 'Could not reset password.' };
  } catch {
    return localRes;
  }
}

export interface AutoVerifyDocumentInput {
  docKey: string;
  docType: string;
  required?: boolean;
  expiryDate?: string;
  documentNumber?: string;
  asset?: UploadedMediaAsset | null;
}

export interface AutoVerifyResult {
  ok: boolean;
  skippedManual?: boolean;
  decision: 'auto_verified' | 'rejected' | 'manual_pending';
  autoVerified: boolean;
  approvalStatus: 'approved' | 'rejected' | 'pending';
  rejectReason?: string;
  failedDocKeys?: string[];
  checkedAt?: string;
  whatsappSent?: boolean;
  customer?: Partial<CustomerAccount> & { id: string; name: string };
  partner?: Partial<PartnerAccount> & { id: string; serviceId?: string; name: string };
}

export function buildPartnerAutoVerifyDocs(account: {
  serviceId: string;
  registrationProfile?: PartnerRegistrationProfile;
}): AutoVerifyDocumentInput[] {
  const rp = account.registrationProfile;
  if (!rp) return [];
  const sid = (rp.driveDetails ? 'drive' : rp.taxiDetails ? 'taxi' : account.serviceId || '').toLowerCase();
  const docs: AutoVerifyDocumentInput[] = [
    {
      docKey: 'id_front',
      docType: 'ID / CNIC Front',
      required: true,
      expiryDate: rp.idExpiryDate,
      documentNumber: rp.idNumber,
      asset: rp.idFrontPhoto,
    },
    {
      docKey: 'id_back',
      docType: 'ID / CNIC Back',
      required: Boolean(rp.idBackPhoto?.url),
      expiryDate: rp.idExpiryDate,
      documentNumber: rp.idNumber,
      asset: rp.idBackPhoto,
    },
  ];
  if (rp.selfiePhoto?.url) {
    docs.push({
      docKey: 'selfie',
      docType: 'Selfie Photo',
      required: true,
      asset: rp.selfiePhoto,
    });
  }

  if (sid === 'drive' && rp.driveDetails) {
    docs.push(
      {
        docKey: 'driving_license',
        docType: 'Driving License',
        required: true,
        expiryDate: rp.driveDetails.drivingLicenseExpiryDate,
        documentNumber: rp.driveDetails.drivingLicenseNumber,
        asset: rp.driveDetails.drivingLicenseFrontPhoto || rp.driveDetails.drivingLicenseBackPhoto,
      },
      {
        docKey: 'vehicle_papers',
        docType: 'Vehicle Papers',
        required: true,
        asset: rp.driveDetails.mulkiyaFrontPhoto || rp.driveDetails.vehiclePhotos?.front,
      }
    );
  }
  if (sid === 'taxi' && rp.taxiDetails) {
    docs.push(
      {
        docKey: 'driving_license',
        docType: 'Driving License',
        required: true,
        expiryDate: rp.taxiDetails.drivingLicenseExpiryDate,
        documentNumber: rp.taxiDetails.drivingLicenseNumber,
        asset: rp.taxiDetails.drivingLicenseFrontPhoto || rp.taxiDetails.drivingLicenseBackPhoto,
      },
      {
        docKey: 'vehicle_papers',
        docType: 'Vehicle Papers',
        required: true,
        asset: rp.taxiDetails.mulkiyaFrontPhoto || rp.taxiDetails.vehiclePhotos?.front,
      }
    );
  }
  if (sid === 'eats' && rp.eatsDetails) {
    docs.push(
      {
        docKey: 'shop_photo',
        docType: 'Shop Photo',
        required: true,
        asset: rp.eatsDetails.frontPhoto || rp.eatsDetails.shopOutsidePhotos?.[0] || rp.eatsDetails.logo,
      },
      {
        docKey: 'certificate',
        docType: 'Trade License / Certificate',
        required: true,
        expiryDate: rp.eatsDetails.tradeLicenseExpiryDate,
        documentNumber: rp.eatsDetails.tradeLicenseNumber,
        asset: rp.eatsDetails.tradeLicensePhoto || rp.eatsDetails.foodLicensePhoto,
      }
    );
  }
  if (sid === 'mart' && rp.martDetails) {
    docs.push(
      {
        docKey: 'shop_photo',
        docType: 'Shop Photo',
        required: true,
        asset: rp.martDetails.storeFrontPhoto || rp.martDetails.photos?.[0] || rp.martDetails.logo,
      },
      {
        docKey: 'certificate',
        docType: 'Trade License / Certificate',
        required: true,
        expiryDate: rp.martDetails.tradeLicenseExpiryDate,
        documentNumber: rp.martDetails.tradeLicenseNumber,
        asset: rp.martDetails.tradeLicensePhoto || rp.martDetails.foodLicensePhoto,
      }
    );
  }
  if (sid === 'spa' && rp.spaDetails) {
    docs.push(
      {
        docKey: 'shop_photo',
        docType: 'Shop Photo',
        required: true,
        asset: rp.spaDetails.outsidePhotos?.[0] || rp.spaDetails.insidePhotos?.[0] || rp.spaDetails.photos?.[0],
      },
      {
        docKey: 'certificate',
        docType: 'Trade License / Certificate',
        required: true,
        expiryDate: rp.spaDetails.tradeLicenseExpiryDate,
        documentNumber: rp.spaDetails.tradeLicenseNumber,
        asset: rp.spaDetails.tradeLicensePhoto,
      }
    );
  }
  if (sid === 'marketplace' && rp.marketplaceDetails) {
    docs.push(
      {
        docKey: 'shop_photo',
        docType: 'Shop Photo',
        required: true,
        asset: rp.marketplaceDetails.photos?.[0] || rp.marketplaceDetails.logo,
      },
      {
        docKey: 'certificate',
        docType: 'Trade License / Certificate',
        required: Boolean(rp.marketplaceDetails.tradeLicensePhoto?.url),
        expiryDate: rp.marketplaceDetails.tradeLicenseExpiryDate,
        documentNumber: rp.marketplaceDetails.tradeLicenseNumber,
        asset: rp.marketplaceDetails.tradeLicensePhoto,
      }
    );
  }
  if (sid === 'homeservices' && rp.homeServiceDetails) {
    const optionalWorkAsset = rp.homeServiceDetails.toolsPhoto?.url
      ? rp.homeServiceDetails.toolsPhoto
      : rp.homeServiceDetails.workPhotos?.[0]?.url
        ? rp.homeServiceDetails.workPhotos[0]
        : undefined;
    if (optionalWorkAsset?.url) {
      docs.push({
        docKey: 'certificate',
        docType: 'Skill / Trade Certificate',
        required: false,
        asset: optionalWorkAsset,
      });
    }
  }
  if (sid === 'delivery' && rp.deliveryDetails) {
    if (rp.deliveryDetails.drivingLicenseFrontPhoto?.url) {
      docs.push({
        docKey: 'license',
        docType: 'Rider Driving License',
        required: false,
        expiryDate: rp.deliveryDetails.drivingLicenseExpiryDate,
        documentNumber: rp.deliveryDetails.drivingLicenseNumber,
        asset: rp.deliveryDetails.drivingLicenseFrontPhoto,
      });
    }
    if (rp.deliveryDetails.bikePapersPhoto?.url) {
      docs.push({
        docKey: 'vehicle_papers',
        docType: 'Vehicle Papers',
        required: false,
        asset: rp.deliveryDetails.bikePapersPhoto,
      });
    }
  }
  if (rp.tradeLicensePhoto?.url && !docs.some((d) => d.docKey === 'certificate')) {
    docs.push({
      docKey: 'certificate',
      docType: 'Trade License / Certificate',
      required: false,
      expiryDate: rp.tradeLicenseExpiryDate,
      documentNumber: rp.tradeLicenseNumber,
      asset: rp.tradeLicensePhoto,
    });
  }
  return docs;
}

export async function runAutoVerifyDocumentsOnServer(payload: {
  role: 'customer' | 'partner';
  userId: string;
  serviceId?: string;
  name?: string;
  mobile?: string;
  countryCode?: string;
  documents: AutoVerifyDocumentInput[];
  customerDocs?: {
    idNumber?: string;
    idExpiryDate?: string;
    profilePhoto?: UploadedMediaAsset;
    idFrontPhoto?: UploadedMediaAsset;
    idBackPhoto?: UploadedMediaAsset;
    passportPhoto?: UploadedMediaAsset;
    drivingLicenseOrVisaPhoto?: UploadedMediaAsset;
    selfiePhoto?: UploadedMediaAsset;
    documents?: Record<string, string>;
  };
  registrationProfile?: PartnerRegistrationProfile;
}): Promise<AutoVerifyResult> {
  try {
    const res = await fetchAuthWithTimeout(
      '/api/documents/auto-verify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      25000
    );
    const data = (await res.json().catch(() => null)) as AutoVerifyResult | null;
    if (!res.ok || !data) {
      return {
        ok: false,
        decision: 'manual_pending',
        autoVerified: false,
        approvalStatus: 'pending',
      };
    }

    const nowIso = data.checkedAt || new Date().toISOString();

    if (payload.role === 'customer') {
      if (data.customer?.id) {
        upsertCustomerAccountFromServer(data.customer);
      } else if (data.decision === 'auto_verified') {
        updateCustomerAccountFromAdmin(payload.userId, {
          approvalStatus: 'approved',
          autoVerified: true,
          autoVerifyCheckedAt: nowIso,
          rejectReason: '',
          ...(payload.customerDocs ? payload.customerDocs : {}),
        });
      } else if (data.decision === 'rejected') {
        updateCustomerAccountFromAdmin(payload.userId, {
          approvalStatus: 'rejected',
          autoVerified: false,
          autoVerifyCheckedAt: nowIso,
          rejectReason: data.rejectReason || 'Document verification failed. Please re-upload clear documents.',
          ...(payload.customerDocs ? payload.customerDocs : {}),
        });
      }

      if (data.decision === 'auto_verified') {
        pushCustomerNotification(payload.userId, {
          channel: 'whatsapp',
          title: 'Account Auto Verified',
          message:
            'Your documents have been automatically verified and your customer account is approved.',
        });
      } else if (data.decision === 'rejected' && data.rejectReason) {
        pushCustomerNotification(payload.userId, {
          channel: 'whatsapp',
          title: 'Document Rejected — Re-upload Required',
          message: data.rejectReason,
        });
      }
    } else {
      if (data.partner?.id) {
        upsertPartnerAccountFromServer({
          ...data.partner,
          serviceId: data.partner.serviceId || payload.serviceId || 'drive',
        });
      } else if (data.decision === 'auto_verified') {
        updatePartnerAccountFromAdmin(payload.userId, {
          approvalStatus: 'approved',
          rejectReason: '',
        });
      } else if (data.decision === 'rejected') {
        updatePartnerAccountFromAdmin(payload.userId, {
          approvalStatus: 'rejected',
          rejectReason: data.rejectReason || 'Document verification failed. Please re-upload clear documents.',
        });
      }

      if (Array.isArray(data.failedDocKeys) && data.failedDocKeys.length > 0) {
        for (const docKey of data.failedDocKeys) {
          updatePartnerDocumentStatusInLocalStorage(
            payload.userId,
            docKey,
            'rejected',
            data.rejectReason
          );
        }
      } else if (data.decision === 'auto_verified') {
        for (const doc of payload.documents) {
          updatePartnerDocumentStatusInLocalStorage(payload.userId, doc.docKey, 'approved');
        }
      }

      // Sync autoVerified flag onto local PartnerAccount + sc_super_admin_panel_v1 providers
      const accounts = getPartnerAccounts();
      const pIdx = accounts.findIndex((a) => a.id === payload.userId);
      if (pIdx !== -1 && data.decision !== 'manual_pending') {
        const nextAccounts = [...accounts];
        nextAccounts[pIdx] = {
          ...nextAccounts[pIdx],
          approvalStatus: data.approvalStatus,
          autoVerified: data.decision === 'auto_verified',
          autoVerifyCheckedAt: nowIso,
          rejectReason: data.decision === 'auto_verified' ? undefined : data.rejectReason,
        };
        safeWriteJson(PARTNERS_STORAGE_KEY, nextAccounts);
      }
      try {
        const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
        if (rawPanel && data.decision !== 'manual_pending') {
          const parsed = JSON.parse(rawPanel) as { providers?: Array<Record<string, unknown>> };
          if (Array.isArray(parsed.providers)) {
            const nextProviders = parsed.providers.map((p) => {
              if (p.id !== payload.userId) return p;
              return {
                ...p,
                status: data.approvalStatus,
                autoVerified: data.decision === 'auto_verified',
                autoVerifyCheckedAt: nowIso,
                rejectReason: data.decision === 'auto_verified' ? '' : data.rejectReason || '',
              };
            });
            window.localStorage.setItem(
              'sc_super_admin_panel_v1',
              JSON.stringify({ ...parsed, providers: nextProviders })
            );
            window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
          }
        }
      } catch {
        // ignore storage sync errors
      }

      if (data.decision === 'auto_verified') {
        pushPartnerNotification(payload.userId, {
          channel: 'whatsapp',
          title: 'Account Auto Verified',
          message:
            'Your documents passed automatic verification (Auto Verified). Your Partner account is now approved and active.',
        });
      } else if (data.decision === 'rejected' && data.rejectReason) {
        pushPartnerNotification(payload.userId, {
          channel: 'whatsapp',
          title: 'Document Rejected — Re-upload Required',
          message: data.rejectReason,
        });
      }
    }

    return data;
  } catch {
    return {
      ok: false,
      decision: 'manual_pending',
      autoVerified: false,
      approvalStatus: 'pending',
    };
  }
}

export function upsertCustomerCompleteRecordToAdmin(params: {
  id?: string;
  name: string;
  email?: string;
  mobile: string;
  country: CountryItem;
  otpVerified?: boolean;
  source?: string;
  photoUrl?: string;
  approvalStatus?: CustomerApprovalStatus;
  createdAt?: string;
}): CustomerAccount {
  const cleanName = params.name.trim() || 'Customer';
  const cleanEmail = (params.email || '').trim().toLowerCase();
  const rawMobile = params.mobile.trim();
  const fullMobile =
    rawMobile.startsWith('+') || rawMobile.startsWith('00')
      ? rawMobile
      : formatFullMobile(params.country, rawMobile);
  const mobileKey = buildMobileKey(params.country, rawMobile);
  const nowIso = params.createdAt || new Date().toISOString();

  const accounts = getCustomerAccounts();
  const existingIdx = accounts.findIndex(
    (a) =>
      (params.id && a.id === params.id) ||
      (cleanEmail && a.email && a.email.trim().toLowerCase() === cleanEmail) ||
      matchesMobileWithCountry(a.mobileKey, a.mobile, params.country, rawMobile, a.countryCode)
  );
  const existing = existingIdx >= 0 ? accounts[existingIdx] : undefined;

  const resolvedStatus: CustomerApprovalStatus =
    existing?.approvalStatus === 'blocked' || existing?.approvalStatus === 'rejected'
      ? existing.approvalStatus
      : params.approvalStatus || existing?.approvalStatus || 'approved';

  const account: CustomerAccount = {
    ...(existing ?? {}),
    id:
      existing?.id ||
      params.id?.trim() ||
      `cust_${params.source || 'app'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    ...(cleanEmail ? { email: cleanEmail } : existing?.email ? { email: existing.email } : {}),
    mobile: fullMobile || existing?.mobile || '',
    mobileKey: mobileKey || existing?.mobileKey || cleanEmail || `mkt_${Date.now()}`,
    countryCode: existing?.countryCode || params.country.code,
    dialCode: existing?.dialCode || params.country.dialCode,
    customerCountry: existing?.customerCountry || params.country.name,
    customerCountryCode: existing?.customerCountryCode || params.country.dialCode,
    currency: existing?.currency || params.country.currency,
    passwordHash: existing?.passwordHash || '',
    ...(params.photoUrl
      ? { photoUrl: params.photoUrl }
      : existing?.photoUrl
        ? { photoUrl: existing.photoUrl }
        : {}),
    approvalStatus: resolvedStatus,
    autoVerified: params.otpVerified ?? existing?.autoVerified ?? true,
    otpVerified: params.otpVerified ?? existing?.otpVerified ?? true,
    source: params.source || existing?.source || 'marketplace',
    createdAt: existing?.createdAt || nowIso,
  };

  const nextAccounts =
    existingIdx >= 0
      ? accounts.map((a, i) => (i === existingIdx ? account : a))
      : [account, ...accounts];
  safeWriteJson(CUSTOMERS_STORAGE_KEY, nextAccounts);

  try {
    const rawPanel = window.localStorage.getItem('sc_super_admin_panel_v1');
    const parsed = rawPanel
      ? (JSON.parse(rawPanel) as { userOverrides?: Record<string, Record<string, unknown>> })
      : { userOverrides: {} };
    const existingOv = parsed.userOverrides?.[account.id];
    const mappedAdminStatus =
      resolvedStatus === 'approved' ? 'active' : resolvedStatus;
    const nextOv = {
      walletBalance: 0,
      ordersCount: 0,
      totalSpent: 0,
      cancelCount: 0,
      promoHistory: [],
      ...(existingOv || {}),
      userId: account.id,
      email: account.email || (existingOv?.email as string) || '',
      city: (existingOv?.city as string) || account.customerCountry || params.country.name,
      countryCode: account.countryCode,
      photoUrl: account.photoUrl || (existingOv?.photoUrl as string) || '',
      contactOverride: account.mobile,
      blocked: resolvedStatus === 'blocked' || resolvedStatus === 'rejected',
      accountStatus: mappedAdminStatus,
      autoVerified: Boolean(account.autoVerified),
      rejectReason: resolvedStatus === 'approved' ? '' : ((existingOv?.rejectReason as string) || ''),
    };
    window.localStorage.setItem(
      'sc_super_admin_panel_v1',
      JSON.stringify({
        ...parsed,
        userOverrides: {
          ...(parsed.userOverrides || {}),
          [account.id]: nextOv,
        },
      })
    );
  } catch {
    // ignore panel storage write error
  }

  const session = getAuthSession();
  if (session.activeRole === 'customer' && session.customer && session.customer.id === account.id) {
    saveAuthSession({
      ...session,
      customer: {
        ...session.customer,
        name: account.name,
        mobile: account.mobile,
        ...(account.email ? { email: account.email } : {}),
      },
    });
  }

  window.dispatchEvent(new CustomEvent('sc-customer-account-updated'));
  window.dispatchEvent(new CustomEvent('sc-admin-panel-updated'));
  return account;
}
