import {
  ALL_COUNTRIES,
  DEFAULT_COUNTRY,
  findCountryByCode,
  findCountryByQuery,
  getCurrencyMeta,
} from '../data/countriesData';
import { getCitiesForCountry, type CityOption } from '../data/countryCityAreasData';
import type { LanguageCode } from '../types';
import { translateCountryBanner } from './uiPhraseDictionary';

function getCurrentUiLanguage(explicitLang?: LanguageCode): LanguageCode {
  if (explicitLang) return explicitLang;
  if (typeof window !== 'undefined') {
    try {
      const saved =
        window.localStorage.getItem('app_language') ||
        window.localStorage.getItem('sc_app_language_v1') ||
        window.localStorage.getItem('smartdrive_lang') ||
        window.localStorage.getItem('smartChoiceLanguageCode');
      if (saved) return saved as LanguageCode;
    } catch {
      // ignore
    }
  }
  if (typeof document !== 'undefined') {
    const docLang = document.documentElement?.lang?.trim();
    if (docLang) return docLang as LanguageCode;
  }
  return 'en';
}

const DIAL_CODE_COUNTRIES = [...ALL_COUNTRIES]
  .map((c) => ({
    code: c.code.toUpperCase(),
    dialDigits: c.dialCode.replace(/\D/g, ''),
  }))
  .filter((x) => x.dialDigits.length > 0)
  .sort((a, b) => b.dialDigits.length - a.dialDigits.length);

const KNOWN_CITY_TO_COUNTRY_ISO: Record<string, string> = {
  dubai: 'AE',
  'abu dhabi': 'AE',
  abudhabi: 'AE',
  sharjah: 'AE',
  ajman: 'AE',
  'al ain': 'AE',
  alain: 'AE',
  'ras al khaimah': 'AE',
  fujairah: 'AE',
  'umm al quwain': 'AE',
  karachi: 'PK',
  lahore: 'PK',
  islamabad: 'PK',
  rawalpindi: 'PK',
  faisalabad: 'PK',
  multan: 'PK',
  hyderabad: 'PK',
  peshawar: 'PK',
  quetta: 'PK',
  sialkot: 'PK',
  gujranwala: 'PK',
  riyadh: 'SA',
  jeddah: 'SA',
  dammam: 'SA',
  makkah: 'SA',
  madinah: 'SA',
  doha: 'QA',
  muscat: 'OM',
  manama: 'BH',
  kuwait: 'KW',
  mumbai: 'IN',
  delhi: 'IN',
  bengaluru: 'IN',
  london: 'GB',
  manchester: 'GB',
  'new york': 'US',
  toronto: 'CA',
  sydney: 'AU',
  melbourne: 'AU',
  'kuala lumpur': 'MY',
};

const COUNTRY_NAME_ALIASES: Record<string, string> = {
  ae: 'AE',
  are: 'AE',
  uae: 'AE',
  'u.a.e': 'AE',
  'u.a.e.': 'AE',
  'united arab emirates': 'AE',
  emirates: 'AE',
  '+971': 'AE',
  '971': 'AE',
  pk: 'PK',
  pak: 'PK',
  pakistan: 'PK',
  '+92': 'PK',
  '92': 'PK',
  sa: 'SA',
  ksa: 'SA',
  'saudi arabia': 'SA',
  '+966': 'SA',
  in: 'IN',
  ind: 'IN',
  india: 'IN',
  '+91': 'IN',
  gb: 'GB',
  uk: 'GB',
  'united kingdom': 'GB',
  '+44': 'GB',
  us: 'US',
  usa: 'US',
  'united states': 'US',
  qa: 'QA',
  qatar: 'QA',
  '+974': 'QA',
  om: 'OM',
  oman: 'OM',
  '+968': 'OM',
  bh: 'BH',
  bahrain: 'BH',
  '+973': 'BH',
  kw: 'KW',
  kuwait: 'KW',
  '+965': 'KW',
};

export function normalizeCountryIso(input?: string | null, fallback?: string): string {
  const raw = String(input || '').trim();
  if (!raw) return fallback ? normalizeCountryIso(fallback) : '';
  const lower = raw.toLowerCase();
  if (COUNTRY_NAME_ALIASES[lower]) {
    return COUNTRY_NAME_ALIASES[lower];
  }
  const byCode = findCountryByCode(raw.toUpperCase());
  if (byCode) return byCode.code.toUpperCase();

  const byQuery = findCountryByQuery(raw);
  if (byQuery) return byQuery.code.toUpperCase();

  if (raw.startsWith('+') || /^\d{1,4}$/.test(raw)) {
    const digits = raw.replace(/\D/g, '');
    const matchedDial = DIAL_CODE_COUNTRIES.find((d) => d.dialDigits === digits);
    if (matchedDial) return matchedDial.code;
  }

  return fallback ? normalizeCountryIso(fallback) : '';
}

export function getCountryDisplayName(input?: string | null): string {
  const iso = normalizeCountryIso(input);
  if (iso) {
    const item = findCountryByCode(iso);
    if (item?.name) return item.name;
  }
  const raw = String(input || '').trim();
  return raw || 'Your Country';
}

export function getCountryDialCode(input?: string | null): string {
  const iso = normalizeCountryIso(input);
  if (iso) {
    const item = findCountryByCode(iso);
    if (item?.dialCode) return item.dialCode;
  }
  const raw = String(input || '').trim();
  if (raw.startsWith('+')) return raw;
  return '';
}

export function getCountryCurrencyCode(input?: string | null): string {
  const iso = normalizeCountryIso(input);
  if (iso) {
    const item = findCountryByCode(iso);
    if (item?.currency) return item.currency;
  }
  return 'AED';
}

export function isSameCountry(a?: string | null, b?: string | null): boolean {
  const isoA = normalizeCountryIso(a);
  const isoB = normalizeCountryIso(b);
  return Boolean(isoA && isoB && isoA === isoB);
}

export function detectCountryIsoFromPhone(phone?: string | null): string {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (raw.startsWith('+') || raw.startsWith('00')) {
    for (const entry of DIAL_CODE_COUNTRIES) {
      if (digits.startsWith(entry.dialDigits)) {
        return entry.code;
      }
    }
  } else {
    // Only match multi-digit distinctive prefixes (avoid ambiguous '1' without +)
    for (const entry of DIAL_CODE_COUNTRIES) {
      if (entry.dialDigits.length >= 2 && digits.startsWith(entry.dialDigits)) {
        return entry.code;
      }
    }
  }
  return '';
}

export const COUNTRY_PHONE_MISMATCH_ERROR = 'Number Country se match nahi ho raha';

const COUNTRY_LOCAL_MOBILE_RULES: Record<string, RegExp> = {
  AE: /^(?:5\d{8}|[234679]\d{7})$/,
  PK: /^3\d{9}$/,
  SA: /^5\d{8}$/,
  IN: /^[6-9]\d{9}$/,
  GB: /^(?:7\d{9}|[123]\d{8,9})$/,
  US: /^[2-9]\d{9}$/,
  CA: /^[2-9]\d{9}$/,
  QA: /^[3567]\d{7}$/,
  OM: /^[79]\d{7}$/,
  BH: /^[36]\d{7}$/,
  KW: /^[569]\d{7}$/,
  EG: /^1[0125]\d{8}$/,
  BD: /^1[3-9]\d{8}$/,
  TR: /^5\d{9}$/,
  MY: /^1\d{8,9}$/,
  PH: /^9\d{9}$/,
  ID: /^8\d{8,11}$/,
  NG: /^[789]\d{9}$/,
  AU: /^4\d{8}$/,
};

const DISTINCT_FOREIGN_PREFIXES: Array<{ dialDigits: string; minTotalLen: number; maxTotalLen: number; iso: string }> = [
  { dialDigits: '971', minTotalLen: 11, maxTotalLen: 12, iso: 'AE' },
  { dialDigits: '966', minTotalLen: 11, maxTotalLen: 12, iso: 'SA' },
  { dialDigits: '974', minTotalLen: 11, maxTotalLen: 11, iso: 'QA' },
  { dialDigits: '968', minTotalLen: 11, maxTotalLen: 11, iso: 'OM' },
  { dialDigits: '973', minTotalLen: 11, maxTotalLen: 11, iso: 'BH' },
  { dialDigits: '965', minTotalLen: 11, maxTotalLen: 11, iso: 'KW' },
  { dialDigits: '92', minTotalLen: 12, maxTotalLen: 12, iso: 'PK' },
  { dialDigits: '91', minTotalLen: 12, maxTotalLen: 12, iso: 'IN' },
  { dialDigits: '44', minTotalLen: 12, maxTotalLen: 12, iso: 'GB' },
];

export function validatePhoneMatchesCountry(
  rawPhone?: string | null,
  countryCodeOrDial?: string | null
):
  | { ok: true; localDigits: string; expectedIso: string }
  | { ok: false; error: string; detectedIso?: string; expectedIso: string } {
  const expectedIso = normalizeCountryIso(countryCodeOrDial);
  const raw = String(rawPhone || '').trim();
  if (!raw || raw.includes('@') || !expectedIso) {
    return { ok: true, localDigits: '', expectedIso };
  }

  const rawDigits = raw.replace(/\D/g, '');
  if (rawDigits.length < 6) {
    return { ok: true, localDigits: rawDigits, expectedIso };
  }

  const expectedDial = getCountryDialCode(expectedIso).replace(/\D/g, '');
  let localDigits = rawDigits;

  const hasIntlPrefix = raw.startsWith('+') || raw.startsWith('00');
  if (hasIntlPrefix) {
    const intlDigits = rawDigits.startsWith('00') ? rawDigits.slice(2) : rawDigits;
    const matchedDial = DIAL_CODE_COUNTRIES.find((d) => intlDigits.startsWith(d.dialDigits));
    if (matchedDial) {
      if (expectedDial && matchedDial.dialDigits !== expectedDial) {
        return {
          ok: false,
          error: COUNTRY_PHONE_MISMATCH_ERROR,
          detectedIso: matchedDial.code,
          expectedIso,
        };
      }
      localDigits = intlDigits.slice(matchedDial.dialDigits.length);
    } else if (expectedDial && intlDigits.startsWith(expectedDial)) {
      localDigits = intlDigits.slice(expectedDial.length);
    } else {
      return {
        ok: false,
        error: COUNTRY_PHONE_MISMATCH_ERROR,
        expectedIso,
      };
    }
  } else if (
    expectedDial &&
    rawDigits.startsWith(expectedDial) &&
    rawDigits.length - expectedDial.length >= 7
  ) {
    localDigits = rawDigits.slice(expectedDial.length);
  } else {
    const foreignMatch = DISTINCT_FOREIGN_PREFIXES.find(
      (fp) =>
        fp.dialDigits !== expectedDial &&
        rawDigits.startsWith(fp.dialDigits) &&
        rawDigits.length >= fp.minTotalLen &&
        rawDigits.length <= fp.maxTotalLen
    );
    if (foreignMatch) {
      return {
        ok: false,
        error: COUNTRY_PHONE_MISMATCH_ERROR,
        detectedIso: foreignMatch.iso,
        expectedIso,
      };
    }
  }

  // Strip leading trunk zeros (e.g. 0588650512 -> 588650512, 03001234567 -> 3001234567)
  localDigits = localDigits.replace(/^0+/, '');

  const rule = COUNTRY_LOCAL_MOBILE_RULES[expectedIso];
  if (rule) {
    if (!rule.test(localDigits)) {
      return {
        ok: false,
        error: COUNTRY_PHONE_MISMATCH_ERROR,
        expectedIso,
      };
    }
  } else if (localDigits.length < 6 || localDigits.length > 13) {
    return {
      ok: false,
      error: COUNTRY_PHONE_MISMATCH_ERROR,
      expectedIso,
    };
  }

  return { ok: true, localDigits, expectedIso };
}

export function detectCountryIsoFromText(text?: string | null): string {
  const lower = String(text || '').trim().toLowerCase();
  if (!lower) return '';
  for (const [alias, iso] of Object.entries(COUNTRY_NAME_ALIASES)) {
    if (alias.length >= 3 && lower.includes(alias)) return iso;
  }
  for (const [cityKey, iso] of Object.entries(KNOWN_CITY_TO_COUNTRY_ISO)) {
    if (lower.includes(cityKey)) return iso;
  }
  return '';
}

export function inferCountryIso(params: {
  country?: string | null;
  countryCode?: string | null;
  phone?: string | null;
  city?: string | null;
  address?: string | null;
  fallback?: string;
}): string {
  const fromExplicit =
    normalizeCountryIso(params.countryCode) || normalizeCountryIso(params.country);
  if (fromExplicit) return fromExplicit;
  const fromPhone = detectCountryIsoFromPhone(params.phone);
  if (fromPhone) return fromPhone;
  const fromCity = detectCountryIsoFromText(params.city);
  if (fromCity) return fromCity;
  const fromAddress = detectCountryIsoFromText(params.address);
  if (fromAddress) return fromAddress;
  return normalizeCountryIso(params.fallback) || '';
}

export function normalizeCityName(city?: string | null): string {
  return String(city || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function citiesMatch(a?: string | null, b?: string | null): boolean {
  const ca = normalizeCityName(a);
  const cb = normalizeCityName(b);
  if (!ca || !cb) return false;
  if (ca === cb) return true;
  if (ca.length >= 4 && cb.includes(ca)) return true;
  if (cb.length >= 4 && ca.includes(cb)) return true;
  return false;
}

export function extractCityFromText(
  text?: string | null,
  countryIso?: string | null
): string {
  const raw = String(text || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  const iso = normalizeCountryIso(countryIso);
  const cities: CityOption[] = iso ? getCitiesForCountry(iso) : [];

  for (const city of cities) {
    if (lower.includes(city.name.toLowerCase())) {
      return city.name;
    }
    for (const area of city.areas || []) {
      if (lower.includes(area.name.toLowerCase())) {
        return city.name;
      }
    }
  }

  // Fallback city match across known major cities ONLY if country matches
  for (const [cityKey, cityIso] of Object.entries(KNOWN_CITY_TO_COUNTRY_ISO)) {
    if (iso && cityIso !== iso) continue;
    if (lower.includes(cityKey)) {
      return cityKey.replace(/\b\w/g, (ch) => ch.toUpperCase());
    }
  }
  return '';
}

export function resolveCityCoordinates(
  countryIso?: string | null,
  cityOrText?: string | null
): { lat: number; lng: number } | null {
  const iso = normalizeCountryIso(countryIso);
  if (!iso) return null;
  const cities = getCitiesForCountry(iso);
  if (cities.length === 0) return null;
  const lower = String(cityOrText || '').trim().toLowerCase();
  if (lower) {
    for (const city of cities) {
      if (
        lower === city.name.toLowerCase() ||
        lower.includes(city.name.toLowerCase()) ||
        city.name.toLowerCase().includes(lower)
      ) {
        return { lat: city.lat, lng: city.lng };
      }
      for (const area of city.areas || []) {
        if (lower.includes(area.name.toLowerCase())) {
          return { lat: area.lat, lng: area.lng };
        }
      }
    }
  }
  return { lat: cities[0].lat, lng: cities[0].lng };
}

export function getDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  return getDistanceKm(lat1, lng1, lat2, lng2);
}

export function coerceCoordsToCountry(
  countryIso?: string | null,
  lat?: number,
  lng?: number,
  cityOrText?: string | null
): { lat: number; lng: number } | null {
  const iso = normalizeCountryIso(countryIso);
  const fallbackCoords = iso ? resolveCityCoordinates(iso, cityOrText) : null;
  if (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)
  ) {
    if (fallbackCoords && haversineKm(lat, lng, fallbackCoords.lat, fallbackCoords.lng) > 1800) {
      return fallbackCoords;
    }
    return { lat, lng };
  }
  return fallbackCoords;
}

export function getNoPartnerAvailableMessage(
  country?: string | null,
  lang?: LanguageCode
): string {
  const name = getCountryDisplayName(country);
  return translateCountryBanner('no_partner', name, getCurrentUiLanguage(lang));
}

export function getShowingOrdersForCountryBanner(
  country?: string | null,
  lang?: LanguageCode
): string {
  const name = getCountryDisplayName(country);
  return translateCountryBanner('showing_orders', name, getCurrentUiLanguage(lang));
}

export function getCustomerOrdersCountryBanner(
  country?: string | null,
  lang?: LanguageCode
): string {
  const name = getCountryDisplayName(country);
  return translateCountryBanner('going_to_partners', name, getCurrentUiLanguage(lang));
}

export function normalizePartnerServiceKey(raw?: string | null): string {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'smart_drive' || s === 'smart-drive') return 'drive';
  if (s === 'taxi_service' || s === 'taxi-service') return 'taxi';
  if (s === 'home_service' || s === 'home-services' || s === 'home_services') return 'homeservices';
  if (s === 'spa_center' || s === 'spa-center') return 'spa';
  if (s === 'delivery_boy' || s === 'delivery-boy' || s === 'deliveryboy' || s === 'rider') return 'delivery';
  return s;
}

export type CanonicalVehicleCategory =
  | 'taxi'
  | 'bike'
  | 'car'
  | 'recovery'
  | 'pickup1ton'
  | 'pickup15ton'
  | 'pickup3ton'
  | '';

export function normalizeCanonicalVehicleType(raw?: string | null): CanonicalVehicleCategory {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'any' || s === 'all' || s === 'standard') return '';
  if (
    s === 'bike' ||
    s === 'bike-taxi' ||
    s === 'e-bike' ||
    s === 'eats_bike' ||
    s === 'mart_bike' ||
    s.includes('bike') ||
    s.includes('e-bike') ||
    s.includes('motorbike') ||
    s.includes('scooter') ||
    s.includes('motorcycle') ||
    s.includes('bicycle')
  ) {
    return 'bike';
  }
  if (
    s === 'recovery' ||
    s.includes('recovery') ||
    s.includes('tow') ||
    s.includes('flatbed') ||
    s.includes('breakdown')
  ) {
    return 'recovery';
  }
  if (
    s === 'pickup15ton' ||
    s === 'pickup1_5ton' ||
    s.includes('1.5') ||
    s.includes('15ton') ||
    s.includes('2 ton')
  ) {
    return 'pickup15ton';
  }
  if (
    s === 'pickup3ton' ||
    s.includes('3 ton') ||
    s.includes('3ton') ||
    s.includes('heavy')
  ) {
    return 'pickup3ton';
  }
  if (
    s === 'pickup1ton' ||
    s.includes('1 ton') ||
    s.includes('1ton') ||
    s.includes('pickup') ||
    s.includes('mini truck')
  ) {
    return 'pickup1ton';
  }
  if (
    s === 'taxi' ||
    s === 'cab' ||
    s === 'comfort' ||
    s === 'vip' ||
    s === 'economy' ||
    s === 'executive' ||
    s.includes('taxi') ||
    s.includes('cab')
  ) {
    return 'taxi';
  }
  if (
    s === 'car' ||
    s === 'sedan' ||
    s === 'suv' ||
    s === 'hatchback' ||
    s.includes('car') ||
    s.includes('sedan') ||
    s.includes('suv') ||
    s.includes('van')
  ) {
    return 'car';
  }
  return '';
}

export function extractPartnerVehicleType(partner?: {
  vehicleType?: string | null;
  vehicleModel?: string | null;
  specialty?: string | null;
  vehicleDetails?: { vehicleType?: string | null } | null;
  registrationProfile?: {
    driveDetails?: { vehicleType?: string | null } | null;
    taxiDetails?: { carModel?: string | null } | null;
    deliveryDetails?: { vehicleType?: string | null } | null;
  } | null;
} | null): string {
  if (!partner) return '';
  return String(
    partner.vehicleType ||
      partner.vehicleDetails?.vehicleType ||
      partner.registrationProfile?.taxiDetails?.carModel ||
      partner.registrationProfile?.driveDetails?.vehicleType ||
      partner.registrationProfile?.deliveryDetails?.vehicleType ||
      partner.vehicleModel ||
      partner.specialty ||
      ''
  ).trim();
}

export function isPlaceholderPreferredPartnerId(pid?: string | null): boolean {
  const clean = String(pid || '').trim();
  if (!clean) return true;
  const lower = clean.toLowerCase();
  if (lower === 'ahmed123456789' || lower === 'open-dispatch') return true;
  // Reject display names (whitespace), emails (@), and phone numbers
  if (/\s/.test(clean) || clean.includes('@') || /^\+?\d[\d\s\-()]{5,}$/.test(clean)) {
    return true;
  }
  return (
    lower.startsWith('partner-') ||
    lower.startsWith('prov-') ||
    lower.startsWith('no-partner-') ||
    lower.startsWith('sp-') ||
    lower.startsWith('u_drv_') ||
    lower.startsWith('taxi-captain-') ||
    lower.startsWith('rest-') ||
    lower.startsWith('store-') ||
    lower.startsWith('shop-') ||
    lower.startsWith('mart-') ||
    lower.startsWith('eats-') ||
    lower.startsWith('spa-') ||
    lower.startsWith('hs-') ||
    lower.startsWith('tech-') ||
    /^drv\d+$/i.test(clean)
  );
}

const HOME_SERVICE_TRADE_GROUPS: Array<{ trade: string; keywords: string[] }> = [
  { trade: 'plumbing', keywords: ['plumb', 'pipe', 'leak', 'tap', 'drain', 'toilet', 'bathroom', 'water heater', 'sink'] },
  { trade: 'electrical', keywords: ['electr', 'wiring', 'circuit', 'switch', 'breaker', 'light', 'socket', 'panel'] },
  { trade: 'ac_hvac', keywords: ['ac repair', 'ac service', 'air condition', 'hvac', 'cooling', 'chiller', 'duct', 'a/c'] },
  { trade: 'cleaning', keywords: ['clean', 'maid', 'deep clean', 'sanitize', 'sofa', 'carpet', 'housekeeping'] },
  { trade: 'painting', keywords: ['paint', 'wall', 'decor'] },
  { trade: 'carpentry', keywords: ['carpent', 'wood', 'furniture', 'door', 'cabinet', 'locksmith'] },
  { trade: 'pest_control', keywords: ['pest', 'termite', 'cockroach', 'fumigat', 'bed bug'] },
  { trade: 'appliance', keywords: ['appliance', 'fridge', 'refrigerator', 'washing machine', 'washer', 'oven', 'dryer', 'dishwasher', 'microwave'] },
  { trade: 'handyman', keywords: ['handyman', 'mounting', 'drill', 'curtain', 'tv mount', 'shelf'] },
];

function extractTradeSet(raw?: string | string[] | null): Set<string> {
  const items = Array.isArray(raw) ? raw : [raw];
  const joined = items.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean).join(' , ');
  const trades = new Set<string>();
  if (!joined) return trades;
  for (const grp of HOME_SERVICE_TRADE_GROUPS) {
    if (grp.keywords.some((kw) => joined.includes(kw))) {
      trades.add(grp.trade);
    }
  }
  if (!trades.has('ac_hvac') && /\bac\b/i.test(joined)) {
    trades.add('ac_hvac');
  }
  return trades;
}

export function homeServiceSkillsMatch(
  partnerSpecialtyOrSkills?: string | string[] | null,
  requestedHint?: string | null
): boolean {
  const requestedTrades = extractTradeSet(requestedHint);
  if (requestedTrades.size === 0) return true;
  const partnerTrades = extractTradeSet(partnerSpecialtyOrSkills);
  if (partnerTrades.size === 0) return true;
  for (const t of requestedTrades) {
    if (partnerTrades.has(t)) return true;
  }
  return false;
}

export function vehiclesStrictlyMatch(
  requestedRaw?: string | null,
  partnerRaw?: string | null,
  serviceIdRaw?: string | null,
  partnerServiceIdRaw?: string | null
): boolean {
  const reqVeh = normalizeCanonicalVehicleType(requestedRaw);
  if (!reqVeh) return true;
  const partnerVeh = normalizeCanonicalVehicleType(partnerRaw);
  const svc = normalizePartnerServiceKey(serviceIdRaw);
  const partnerSvc = normalizePartnerServiceKey(partnerServiceIdRaw);
  const rawPartnerTrim = String(partnerRaw || '').trim();

  // Bike orders MUST strictly match ONLY Bike partners (never Car/Taxi/Cargo/Empty)
  if (reqVeh === 'bike') {
    return partnerVeh === 'bike';
  }

  // Within TAXI service, Car/Taxi classes never match Bike or Cargo trucks,
  // and match 'taxi', 'car', passenger car model names (e.g. 'Toyota Camry', 'Standard'),
  // or empty vehicle fields on explicitly registered Taxi partner accounts.
  if (svc === 'taxi' && (reqVeh === 'taxi' || reqVeh === 'car')) {
    if (
      partnerVeh === 'bike' ||
      partnerVeh === 'recovery' ||
      partnerVeh === 'pickup1ton' ||
      partnerVeh === 'pickup15ton' ||
      partnerVeh === 'pickup3ton'
    ) {
      return false;
    }
    if (partnerVeh === 'taxi' || partnerVeh === 'car') return true;
    if (rawPartnerTrim) return true;
    return partnerSvc === 'taxi';
  }

  if (!partnerVeh) {
    return false;
  }

  return reqVeh === partnerVeh;
}

export function servicesAreCompatible(
  candidateServiceId?: string | null,
  requestedServiceId?: string | null
): boolean {
  const req = normalizePartnerServiceKey(requestedServiceId);
  const cand = normalizePartnerServiceKey(candidateServiceId);
  if (!req || !cand) return true;
  return cand === req;
}

export interface CountryMatchCandidate {
  id: string;
  partnerUid?: string;
  name: string;
  businessName?: string;
  serviceId?: string;
  countryCode: string;
  city?: string;
  area?: string;
  specialty?: string;
  vehicleType?: string;
  plateNumber?: string;
  isOnline: boolean;
  approvalStatus: string;
  lat?: number;
  lng?: number;
  rating?: number;
  featuredUntil?: string;
  source?: 'firestore' | 'local_account' | 'admin_provider' | 'server_user';
}

export interface AdminZoneRule {
  id: string;
  name: string;
  countryCode: string;
  lat: number;
  lng: number;
  radiusKm: number;
  enabled: boolean;
  enabledServices?: Record<string, boolean>;
}

export interface RankAndMatchParams {
  serviceId: string;
  orderCountryCode?: string | null;
  orderCity?: string | null;
  orderAddress?: string | null;
  orderLat?: number;
  orderLng?: number;
  preferredPartnerId?: string | null;
  preferredPartnerName?: string | null;
  specialtyHint?: string | null;
  vehicleType?: string | null;
  excludedPartnerIds?: string[];
  candidates: CountryMatchCandidate[];
  adminZones?: AdminZoneRule[];
  maxRadiusKm?: number;
}

export interface RankAndMatchResult {
  matched: boolean;
  noPartnerAvailable: boolean;
  blockedByAdminZone?: boolean;
  blockedByRadius?: boolean;
  distanceKm?: number;
  nearestPartnerKm?: number;
  maxRadiusKm?: number;
  error?: string;
  orderCountryIso: string;
  orderCountryName: string;
  orderCity: string;
  partnerId: string;
  partnerName: string;
  partnerCity?: string;
  matchTier?: 'preferred_same_city' | 'same_city' | 'nearby_city' | 'preferred_same_country';
  candidate?: CountryMatchCandidate;
}

export function rankAndMatchPartnerCandidates(params: RankAndMatchParams): RankAndMatchResult {
  const orderCountryIso = inferCountryIso({
    countryCode: params.orderCountryCode,
    city: params.orderCity,
    address: params.orderAddress,
  });

  const maxRadiusKm =
    typeof params.maxRadiusKm === 'number' && Number.isFinite(params.maxRadiusKm) && params.maxRadiusKm > 0
      ? params.maxRadiusKm
      : 100;

  if (!orderCountryIso) {
    return {
      matched: false,
      noPartnerAvailable: true,
      maxRadiusKm,
      error: getNoPartnerAvailableMessage('Your Country'),
      orderCountryIso: '',
      orderCountryName: 'Your Country',
      orderCity: String(params.orderCity || '').trim(),
      partnerId: '',
      partnerName: '',
    };
  }

  const orderCountryName = getCountryDisplayName(orderCountryIso);
  const extractedCity =
    String(params.orderCity || '').trim() ||
    extractCityFromText(params.orderAddress, orderCountryIso);
  const hasExplicitCoords =
    typeof params.orderLat === 'number' &&
    Number.isFinite(params.orderLat) &&
    typeof params.orderLng === 'number' &&
    Number.isFinite(params.orderLng);
  const hasExplicitCity = Boolean(extractedCity);
  const orderCoords = coerceCoordsToCountry(
    orderCountryIso,
    params.orderLat,
    params.orderLng,
    extractedCity || params.orderAddress
  );

  const excludedSet = new Set(
    (params.excludedPartnerIds || []).map((id) => String(id).trim()).filter(Boolean)
  );
  const normalizedSvc = normalizePartnerServiceKey(params.serviceId);
  const isVehicleService =
    normalizedSvc === 'drive' || normalizedSvc === 'taxi' || normalizedSvc === 'delivery';
  const requestedVehicle = isVehicleService
    ? normalizeCanonicalVehicleType(params.vehicleType) ||
      normalizeCanonicalVehicleType(params.specialtyHint)
    : '';

  // 100% STRICT SAME-COUNTRY + APPROVED + ONLINE + SAME SERVICE + STRICT VEHICLE / TRADE SKILL FILTER
  // Distance matching relies purely on unified getDistanceKm <= maxRadiusKm (no Admin polygon or city-name blocking).
  const sameCountryPool = params.candidates.filter((c) => {
    const candPrimaryId = String(c.partnerUid || c.id || '').trim();
    if (excludedSet.has(c.id) || (candPrimaryId && excludedSet.has(candPrimaryId))) return false;
    if (!isSameCountry(c.countryCode, orderCountryIso)) return false;
    if (String(c.approvalStatus || '').toLowerCase() !== 'approved') return false;
    if (!c.isOnline) return false;
    if (!servicesAreCompatible(c.serviceId, params.serviceId)) return false;
    if (requestedVehicle) {
      const candVehicle = c.vehicleType || c.specialty;
      if (!vehiclesStrictlyMatch(requestedVehicle, candVehicle, params.serviceId, c.serviceId)) {
        return false;
      }
    }
    if (normalizedSvc === 'homeservices' && params.specialtyHint) {
      if (!homeServiceSkillsMatch(c.specialty, params.specialtyHint)) {
        return false;
      }
    }
    return true;
  });

  if (sameCountryPool.length === 0) {
    return {
      matched: false,
      noPartnerAvailable: true,
      maxRadiusKm,
      error: getNoPartnerAvailableMessage(orderCountryIso),
      orderCountryIso,
      orderCountryName,
      orderCity: extractedCity,
      partnerId: '',
      partnerName: '',
    };
  }

  const nowMs = Date.now();
  const rawPrefId = String(params.preferredPartnerId || '').trim();
  const prefId = isPlaceholderPreferredPartnerId(rawPrefId) ? '' : rawPrefId;
  const rawPrefName = String(params.preferredPartnerName || '').trim().toLowerCase();
  const prefName =
    rawPrefName &&
    !rawPrefName.startsWith('searching') &&
    !rawPrefName.startsWith('smart ') &&
    !rawPrefName.includes('(')
      ? rawPrefName
      : '';
  const hint = String(params.specialtyHint || '').trim().toLowerCase();

  const scoreCandidate = (c: CountryMatchCandidate) => {
    const cCity = normalizeCityName(c.city || extractCityFromText(c.area, orderCountryIso));
    const sameCity = Boolean(extractedCity && cCity && citiesMatch(cCity, extractedCity));
    const cCoords = coerceCoordsToCountry(
      orderCountryIso,
      c.lat,
      c.lng,
      c.area || c.city
    );
    const distanceKm =
      orderCoords && cCoords
        ? getDistanceKm(orderCoords.lat, orderCoords.lng, cCoords.lat, cCoords.lng)
        : 0;
    const isFeatured = Boolean(c.featuredUntil && Date.parse(c.featuredUntil) > nowMs);
    const matchesPrefId = Boolean(prefId && (c.id === prefId || c.partnerUid === prefId));
    const matchesPrefName = Boolean(
      prefName &&
        (c.name.trim().toLowerCase() === prefName ||
          (c.businessName && c.businessName.trim().toLowerCase() === prefName))
    );
    const matchesHint = Boolean(
      hint &&
        ((c.specialty && c.specialty.toLowerCase().includes(hint)) ||
          (c.vehicleType && c.vehicleType.toLowerCase().includes(hint)))
    );
    return {
      candidate: c,
      sameCity,
      distanceKm,
      isFeatured,
      matchesPref: matchesPrefId || matchesPrefName,
      matchesHint,
      rating: Number(c.rating ?? 4.8),
    };
  };

  const scored = sameCountryPool.map(scoreCandidate);
  const validDistances = scored
    .map((item) => item.distanceKm)
    .filter((d) => typeof d === 'number' && Number.isFinite(d) && d < 9000);
  const nearestPartnerKm =
    validDistances.length > 0 ? Math.round(Math.min(...validDistances) * 10) / 10 : undefined;

  const filteredByRadius = scored.filter((item) => item.distanceKm <= maxRadiusKm);
  const effectivePool =
    filteredByRadius.length > 0
      ? filteredByRadius
      : !hasExplicitCoords && !hasExplicitCity
        ? scored
        : [];

  if (effectivePool.length === 0) {
    return {
      matched: false,
      noPartnerAvailable: true,
      blockedByRadius: true,
      nearestPartnerKm,
      maxRadiusKm,
      error: `No partner available within ${maxRadiusKm} KM range in ${orderCountryName}.`,
      orderCountryIso,
      orderCountryName,
      orderCity: extractedCity,
      partnerId: '',
      partnerName: '',
    };
  }

  effectivePool.sort((a, b) => {
    // Tier 0: Customer-selected explicit preferred partner (already passed country + online + vehicle/skill + radius checks)
    if (a.matchesPref !== b.matchesPref) return a.matchesPref ? -1 : 1;
    // Tier 1: Live registered / Firestore partners take priority over seeded admin_provider entries
    const isRealSource = (s?: string) =>
      s === 'firestore' || s === 'local_account' || s === 'server_user';
    const aReal = isRealSource(a.candidate.source) && !isPlaceholderPreferredPartnerId(a.candidate.id);
    const bReal = isRealSource(b.candidate.source) && !isPlaceholderPreferredPartnerId(b.candidate.id);
    if (aReal !== bReal) return aReal ? -1 : 1;
    // Tier 2: Closest distance within country (or same city tie-break)
    if (Math.abs(a.distanceKm - b.distanceKm) > 1) return a.distanceKm - b.distanceKm;
    if (a.sameCity !== b.sameCity) return a.sameCity ? -1 : 1;
    // Specialty / vehicle hint
    if (a.matchesHint !== b.matchesHint) return a.matchesHint ? -1 : 1;
    // Source rank tie-breaker among live sources
    const sourceRank = (s?: string) =>
      s === 'firestore' ? 0 : s === 'local_account' ? 1 : s === 'server_user' ? 2 : 3;
    const srDiff = sourceRank(a.candidate.source) - sourceRank(b.candidate.source);
    if (srDiff !== 0) return srDiff;
    // Featured partner boost
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    return b.rating - a.rating;
  });

  const best = effectivePool[0];
  const partnerId =
    best.candidate.source === 'firestore'
      ? best.candidate.id || best.candidate.partnerUid || ''
      : best.candidate.partnerUid || best.candidate.id;
  const partnerName = best.candidate.businessName || best.candidate.name;
  const matchTier: RankAndMatchResult['matchTier'] = best.sameCity
    ? best.matchesPref
      ? 'preferred_same_city'
      : 'same_city'
    : best.matchesPref
      ? 'preferred_same_country'
      : 'nearby_city';

  return {
    matched: true,
    noPartnerAvailable: false,
    distanceKm:
      typeof best.distanceKm === 'number' && Number.isFinite(best.distanceKm) && best.distanceKm < 9000
        ? Math.round(best.distanceKm * 10) / 10
        : undefined,
    nearestPartnerKm,
    maxRadiusKm,
    orderCountryIso,
    orderCountryName,
    orderCity: extractedCity,
    partnerId,
    partnerName,
    partnerCity: best.candidate.city || '',
    matchTier,
    candidate: best.candidate,
  };
}

export function isOrderWithinKmRange(params: {
  maxRadiusKm: number;
  orderCountryCode?: string | null;
  orderCity?: string | null;
  orderAddress?: string | null;
  orderLat?: number;
  orderLng?: number;
  hasExplicitLocation?: boolean;
  orderDistanceKm?: number;
  partnerLat?: number;
  partnerLng?: number;
  partnerCity?: string | null;
  partnerArea?: string | null;
}): { allowed: boolean; distanceKm?: number } {
  const maxKm = Number(params.maxRadiusKm);
  if (!Number.isFinite(maxKm) || maxKm <= 0) {
    return { allowed: true };
  }
  if (
    typeof params.orderDistanceKm === 'number' &&
    Number.isFinite(params.orderDistanceKm) &&
    params.orderDistanceKm > maxKm
  ) {
    return {
      allowed: false,
      distanceKm: Math.round(params.orderDistanceKm * 10) / 10,
    };
  }
  const iso = inferCountryIso({
    countryCode: params.orderCountryCode,
    city: params.orderCity,
    address: params.orderAddress,
  });
  const hasRealOrderLatLng =
    typeof params.orderLat === 'number' &&
    Number.isFinite(params.orderLat) &&
    typeof params.orderLng === 'number' &&
    Number.isFinite(params.orderLng) &&
    params.hasExplicitLocation !== false;
  const recognizedOrderCity =
    String(params.orderCity || '').trim() ||
    extractCityFromText(params.orderAddress, iso);
  if (!hasRealOrderLatLng && !recognizedOrderCity) {
    return { allowed: true };
  }
  const orderCoords = coerceCoordsToCountry(
    iso,
    params.orderLat,
    params.orderLng,
    params.orderCity || params.orderAddress
  );
  const partnerCoords = coerceCoordsToCountry(
    iso,
    params.partnerLat,
    params.partnerLng,
    params.partnerArea || params.partnerCity
  );

  if (orderCoords && partnerCoords) {
    const dist = Math.round(haversineKm(orderCoords.lat, orderCoords.lng, partnerCoords.lat, partnerCoords.lng) * 10) / 10;
    if (dist > maxKm) {
      return { allowed: false, distanceKm: dist };
    }
    return { allowed: true, distanceKm: dist };
  }
  return { allowed: true };
}

export interface ResolvedCountryMeta {
  code: string;
  name: string;
  flag: string;
  dialCode: string;
  currency: string;
  currencySymbol: string;
}

const CURRENCY_TO_PRIMARY_COUNTRY: Record<string, string> = {
  AED: 'AE',
  PKR: 'PK',
  USD: 'US',
  SAR: 'SA',
  INR: 'IN',
  GBP: 'GB',
  EUR: 'DE',
  QAR: 'QA',
  OMR: 'OM',
  BHD: 'BH',
  KWD: 'KW',
  AFN: 'AF',
  IRR: 'IR',
  CAD: 'CA',
  AUD: 'AU',
  MYR: 'MY',
  BDT: 'BD',
  EGP: 'EG',
  TRY: 'TR',
  CNY: 'CN',
  JPY: 'JP',
};

export function resolveCountryMeta(record: {
  countryCode?: string | null;
  country?: string | null;
  currency?: string | null;
  mobile?: string | null;
  contactNumber?: string | null;
  phone?: string | null;
  city?: string | null;
  area?: string | null;
  areaName?: string | null;
  address?: string | null;
  fallback?: string;
}): ResolvedCountryMeta {
  const rawCode = String(record.countryCode || '').trim().toUpperCase();
  const explicitIso =
    rawCode && rawCode !== 'ALL'
      ? normalizeCountryIso(rawCode)
      : normalizeCountryIso(record.country);

  const phoneRaw = record.contactNumber || record.mobile || record.phone || '';
  const cityRaw = record.city || '';
  const areaRaw = [record.area, record.areaName, record.address].filter(Boolean).join(' ');

  let iso =
    explicitIso ||
    inferCountryIso({
      countryCode: rawCode === 'ALL' ? '' : record.countryCode,
      country: record.country,
      phone: phoneRaw,
      city: cityRaw,
      address: areaRaw,
    });

  if (!iso && record.currency) {
    const cur = String(record.currency).trim().toUpperCase();
    iso = CURRENCY_TO_PRIMARY_COUNTRY[cur] || '';
  }

  if (!iso) {
    iso = normalizeCountryIso(record.fallback) || 'AE';
  }

  const countryItem = findCountryByCode(iso) ?? DEFAULT_COUNTRY;
  const currency = (
    (record.currency && record.currency.trim().toUpperCase()) ||
    countryItem.currency ||
    'AED'
  ).toUpperCase();
  const currencyMeta = getCurrencyMeta(currency);

  return {
    code: countryItem.code.toUpperCase(),
    name: countryItem.name,
    flag: countryItem.flag || '🏳️',
    dialCode: countryItem.dialCode || '+971',
    currency: currencyMeta.code,
    currencySymbol: currencyMeta.symbol || currencyMeta.code,
  };
}

export function formatAmountForCountry(
  amount: number,
  countryOrCurrencyCode?: string | null
): string {
  const safeNum = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const raw = String(countryOrCurrencyCode || '').trim().toUpperCase();
  let cur = 'AED';
  if (raw && raw !== 'ALL') {
    const byCountry = findCountryByCode(raw) ?? findCountryByQuery(raw);
    if (byCountry?.currency && raw.length !== 3) {
      cur = byCountry.currency.toUpperCase();
    } else if (raw.length === 3 && raw !== 'USA' && raw !== 'UAE' && raw !== 'PAK' && raw !== 'ARE') {
      // Could be explicit 3-letter currency code like PKR, AED, USD, SAR, EUR, GBP
      cur = raw;
    } else if (byCountry?.currency) {
      cur = byCountry.currency.toUpperCase();
    } else {
      const iso = normalizeCountryIso(raw);
      cur = (iso && findCountryByCode(iso)?.currency) || raw;
    }
  }
  return `${cur} ${safeNum.toFixed(2)}`;
}

export function formatPhoneWithCountryCode(
  phone?: string | null,
  countryCode?: string | null
): string {
  const raw = String(phone || '').trim();
  if (!raw || raw === '—' || raw === '-') return '—';

  const iso =
    normalizeCountryIso(countryCode) || detectCountryIsoFromPhone(raw) || '';
  const countryItem = iso ? findCountryByCode(iso) : undefined;
  const dialCode = countryItem?.dialCode || '';
  const dialDigits = dialCode.replace(/\D/g, '');

  if (!dialCode || !dialDigits) {
    return raw;
  }

  let working = raw;
  if (working.startsWith('00')) {
    working = `+${working.slice(2)}`;
  }

  const digits = working.replace(/\D/g, '');
  if (!digits) return raw;

  if (working.startsWith('+')) {
    if (digits.startsWith(dialDigits)) {
      const rest = digits.slice(dialDigits.length);
      return rest ? `${dialCode} ${rest}` : dialCode;
    }
    // If phone was stored with a different dial code while account country is known,
    // keep cleanly formatted +phone if it's clearly another valid intl number,
    // otherwise normalize local tail with account dialCode
    return working;
  }

  if (digits.startsWith(dialDigits) && digits.length > dialDigits.length + 5) {
    const rest = digits.slice(dialDigits.length).replace(/^0+/, '');
    return rest ? `${dialCode} ${rest}` : dialCode;
  }

  // Strip a single leading trunk '0' for local formats (e.g. 0300... -> 300..., 050... -> 50...)
  const localDigits = digits.startsWith('0') ? digits.replace(/^0+/, '') : digits;
  return `${dialCode} ${localDigits}`;
}


