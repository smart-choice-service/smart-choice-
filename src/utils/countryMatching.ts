import { ALL_COUNTRIES, findCountryByCode, findCountryByQuery } from '../data/countriesData';
import { getCitiesForCountry, type CityOption } from '../data/countryCityAreasData';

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

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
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

export function getNoPartnerAvailableMessage(country?: string | null): string {
  const name = getCountryDisplayName(country);
  return `No Partner Available in ${name} Right Now, Please Try Again`;
}

export function getShowingOrdersForCountryBanner(country?: string | null): string {
  const name = getCountryDisplayName(country);
  return `Showing Orders for: ${name} Only`;
}

export function getCustomerOrdersCountryBanner(country?: string | null): string {
  const name = getCountryDisplayName(country);
  return `Your Orders will go to ${name} Partners Only`;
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

function mapServiceIdToZoneKey(serviceId: string): string {
  const norm = normalizePartnerServiceKey(serviceId);
  if (norm === 'homeservices') return 'homeservices';
  if (norm === 'taxi' || norm === 'drive') return 'drive';
  if (norm === 'spa') return 'spa';
  if (norm === 'mart') return 'mart';
  if (norm === 'eats') return 'eats';
  if (norm === 'marketplace') return 'marketplace';
  return norm || 'drive';
}

export function rankAndMatchPartnerCandidates(params: RankAndMatchParams): RankAndMatchResult {
  const orderCountryIso = inferCountryIso({
    countryCode: params.orderCountryCode,
    city: params.orderCity,
    address: params.orderAddress,
  });

  if (!orderCountryIso) {
    return {
      matched: false,
      noPartnerAvailable: true,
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
  const orderCoords = coerceCoordsToCountry(
    orderCountryIso,
    params.orderLat,
    params.orderLng,
    extractedCity
  );

  const zoneSvcKey = mapServiceIdToZoneKey(params.serviceId);
  const adminZonesInCountry = (params.adminZones || []).filter((z) =>
    isSameCountry(z.countryCode, orderCountryIso)
  );
  const enabledZonesInCountry = adminZonesInCountry.filter(
    (z) => z.enabled && (z.enabledServices ? z.enabledServices[zoneSvcKey] !== false : true)
  );

  // If Admin explicitly manages zones in this country and ALL zones for this service are turned off -> reject
  if (adminZonesInCountry.length > 0 && enabledZonesInCountry.length === 0) {
    return {
      matched: false,
      noPartnerAvailable: true,
      blockedByAdminZone: true,
      error: getNoPartnerAvailableMessage(orderCountryIso),
      orderCountryIso,
      orderCountryName,
      orderCity: extractedCity,
      partnerId: '',
      partnerName: '',
    };
  }

  // If order coordinates fall inside a disabled Admin zone and NOT inside any enabled Admin zone -> reject
  if (adminZonesInCountry.length > 0 && orderCoords) {
    const insideEnabled = enabledZonesInCountry.some(
      (z) => haversineKm(orderCoords.lat, orderCoords.lng, z.lat, z.lng) <= z.radiusKm
    );
    const insideDisabled = adminZonesInCountry
      .filter((z) => !z.enabled || (z.enabledServices && z.enabledServices[zoneSvcKey] === false))
      .some((z) => haversineKm(orderCoords.lat, orderCoords.lng, z.lat, z.lng) <= z.radiusKm);
    if (insideDisabled && !insideEnabled) {
      return {
        matched: false,
        noPartnerAvailable: true,
        blockedByAdminZone: true,
        error: getNoPartnerAvailableMessage(orderCountryIso),
        orderCountryIso,
        orderCountryName,
        orderCity: extractedCity,
        partnerId: '',
        partnerName: '',
      };
    }
  }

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
  let sameCountryPool = params.candidates.filter((c) => {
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

  // Respect Admin-enabled zones for candidate partners when zone restrictions exist in country
  if (adminZonesInCountry.length > 0 && sameCountryPool.length > 0) {
    const allowedByZones = sameCountryPool.filter((c) => {
      const cCoords = coerceCoordsToCountry(
        orderCountryIso,
        c.lat,
        c.lng,
        c.area || c.city
      );
      if (!cCoords) return true;
      const inDisabled = adminZonesInCountry
        .filter((z) => !z.enabled || (z.enabledServices && z.enabledServices[zoneSvcKey] === false))
        .some((z) => haversineKm(cCoords.lat, cCoords.lng, z.lat, z.lng) <= z.radiusKm);
      const inEnabled = enabledZonesInCountry.some(
        (z) => haversineKm(cCoords.lat, cCoords.lng, z.lat, z.lng) <= z.radiusKm
      );
      if (inDisabled && !inEnabled) return false;
      return true;
    });
    if (allowedByZones.length > 0) {
      sameCountryPool = allowedByZones;
    } else if (enabledZonesInCountry.length > 0) {
      // Check if any candidate is explicitly outside all disabled zones (all were inside disabled zones -> none allowed)
      sameCountryPool = allowedByZones;
    }
  }

  if (sameCountryPool.length === 0) {
    return {
      matched: false,
      noPartnerAvailable: true,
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
        ? haversineKm(orderCoords.lat, orderCoords.lng, cCoords.lat, cCoords.lng)
        : 9999;
    const isFeatured = Boolean(c.featuredUntil && Date.parse(c.featuredUntil) > nowMs);
    const inEnabledZone =
      enabledZonesInCountry.length > 0 && cCoords
        ? enabledZonesInCountry.some(
            (z) => haversineKm(cCoords.lat, cCoords.lng, z.lat, z.lng) <= z.radiusKm
          )
        : false;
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
      inEnabledZone,
      matchesPref: matchesPrefId || matchesPrefName,
      matchesHint,
      rating: Number(c.rating ?? 4.8),
    };
  };

  const scored = sameCountryPool.map(scoreCandidate);
  const maxRadiusKm =
    typeof params.maxRadiusKm === 'number' && Number.isFinite(params.maxRadiusKm) && params.maxRadiusKm > 0
      ? params.maxRadiusKm
      : 0;
  const filteredByRadius =
    maxRadiusKm > 0 ? scored.filter((item) => item.distanceKm <= maxRadiusKm) : scored;

  if (filteredByRadius.length === 0) {
    return {
      matched: false,
      noPartnerAvailable: true,
      blockedByRadius: true,
      error: `No partner available within ${maxRadiusKm} KM range in ${orderCountryName}.`,
      orderCountryIso,
      orderCountryName,
      orderCity: extractedCity,
      partnerId: '',
      partnerName: '',
    };
  }

  filteredByRadius.sort((a, b) => {
    // Tier 0: Customer-selected explicit preferred partner (already passed country + online + vehicle/skill + radius checks)
    if (a.matchesPref !== b.matchesPref) return a.matchesPref ? -1 : 1;
    // Tier 1: Same City always beats Nearby City
    if (a.sameCity !== b.sameCity) return a.sameCity ? -1 : 1;
    // Admin enabled zone priority
    if (a.inEnabledZone !== b.inEnabledZone) return a.inEnabledZone ? -1 : 1;
    // Specialty / vehicle hint
    if (a.matchesHint !== b.matchesHint) return a.matchesHint ? -1 : 1;
    // Distance within same country (nearest city / nearest partner)
    if (Math.abs(a.distanceKm - b.distanceKm) > 1) return a.distanceKm - b.distanceKm;
    // Live Firestore/Account partner priority over seeded directory
    const sourceRank = (s?: string) =>
      s === 'firestore' ? 0 : s === 'local_account' ? 1 : s === 'server_user' ? 2 : 3;
    const srDiff = sourceRank(a.candidate.source) - sourceRank(b.candidate.source);
    if (srDiff !== 0) return srDiff;
    // Featured partner boost
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    return b.rating - a.rating;
  });

  const best = filteredByRadius[0];
  const partnerId = best.candidate.partnerUid || best.candidate.id;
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

