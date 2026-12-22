import { createContext, useContext, useEffect, useState } from 'react';
import {
  CountryItem,
  DEFAULT_COUNTRY,
  findCountryByCode,
  findCountryByQuery,
} from '../data/countriesData';
import {
  LOCKED_COUNTRY_MESSAGE,
  type AuthSession,
  getAuthSession,
  getLastCustomerCountry,
  getLastPartnerCountry,
  getLockedAccountCountry,
  getSavedAppCountry,
  getSavedLanguageForCustomer,
  saveAppCountryCode,
  saveCustomerPreferredLanguage,
} from '../utils/authStorage';
import type { LanguageCode } from '../types';
import { isRtlLanguage, VALID_LANGUAGE_CODES } from '../utils/i18nAndCurrency';

export interface SetGlobalCountryOptions {
  fromAuth?: boolean;
  onBlocked?: (message: string) => void;
}

export interface GlobalCurrencyValue {
  selectedCountry: CountryItem;
  selectedCurrency: string;
  selectedSymbol: string;
  selectedFlag: string;
  isCountryLocked: boolean;
  lockedMessage: string;
  setGlobalCountry: (country: CountryItem, options?: SetGlobalCountryOptions) => boolean;
  notifyLockedCountry: (onNotify?: (message: string) => void) => void;
  formatPrice: (amount: number) => string;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
}

export const APP_LANGUAGE_STORAGE_KEY = 'app_language';
const GLOBAL_CURRENCY_STORAGE_KEY = 'sc_global_currency_v1';
const LEGACY_LANGUAGE_STORAGE_KEY = 'sc_app_language_v1';

function readStoredGlobalLanguage(): LanguageCode | null {
  try {
    const candidates = [
      window.localStorage.getItem(APP_LANGUAGE_STORAGE_KEY),
      window.localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY),
      window.localStorage.getItem('smartdrive_lang'),
      window.localStorage.getItem('smartChoiceLanguageCode'),
    ];
    for (const candidate of candidates) {
      if (candidate && VALID_LANGUAGE_CODES.includes(candidate as LanguageCode)) {
        return candidate as LanguageCode;
      }
    }
  } catch {
    // Ignore storage read issues
  }
  return null;
}

function resolveInitialLanguage(): LanguageCode {
  try {
    // 1. Primary authoritative global language key always wins across Main Home & all 8 sub-apps
    const globalLang = readStoredGlobalLanguage();
    if (globalLang) {
      return globalLang;
    }
    // 2. Fallback to signed-in customer preference only when no global app_language is saved yet
    const session = getAuthSession();
    if (session.activeRole === 'customer' && session.customer) {
      const custLang = getSavedLanguageForCustomer(session.customer);
      if (custLang && VALID_LANGUAGE_CODES.includes(custLang)) {
        return custLang;
      }
    }
  } catch {
    // Ignore storage read issues
  }
  return 'en';
}

function persistGlobalLanguage(lang: LanguageCode) {
  try {
    window.localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, lang);
    window.localStorage.setItem(LEGACY_LANGUAGE_STORAGE_KEY, lang);
    window.localStorage.setItem('smartdrive_lang', lang);
    window.localStorage.setItem('smartChoiceLanguageCode', lang);
  } catch {
    // Ignore storage quota/privacy failures
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
  }
  window.dispatchEvent(new CustomEvent('sc-language-change', { detail: lang }));
  window.dispatchEvent(new CustomEvent('sc-sync-translation'));
}

declare global {
  interface Window {
    __SMART_CHOICE_GLOBAL_CURRENCY__?: {
      selectedCountry: string;
      selectedCountryCode: string;
      selectedCurrency: string;
      selectedSymbol: string;
      selectedFlag: string;
      country: CountryItem;
    };
  }
}

export function formatDynamicCurrency(amount: number, currencyCode: string): string {
  const cur = (currencyCode || DEFAULT_COUNTRY.currency).toUpperCase();
  return `${cur} ${amount.toFixed(2)}`;
}

function resolveCountryFromSharedStorage(): CountryItem | null {
  try {
    const code = window.localStorage.getItem('selectedCountryCode');
    const byCode = findCountryByCode(code);
    if (byCode) return byCode;

    const name = window.localStorage.getItem('selectedCountry');
    const byName = findCountryByQuery(name);
    if (byName) return byName;

    const currency = window.localStorage.getItem('selectedCurrency');
    const byCurrency = findCountryByQuery(currency);
    if (byCurrency) return byCurrency;
  } catch {
    // Ignore storage read issues
  }
  return null;
}

function resolveInitialCountry(): CountryItem {
  const session = getAuthSession();
  const lockedFromSession = getLockedAccountCountry(session);
  if (lockedFromSession) return lockedFromSession;

  const saved = getSavedAppCountry();
  if (saved) return saved;

  const lastPartner = getLastPartnerCountry();
  if (lastPartner) return lastPartner;

  const fromShared = resolveCountryFromSharedStorage();
  if (fromShared) return fromShared;

  const lastCust = getLastCustomerCountry();
  if (lastCust) return lastCust;

  return DEFAULT_COUNTRY;
}

function persistGlobalCurrencySnapshot(country: CountryItem) {
  const payload = {
    selectedCountry: country.name,
    selectedCountryCode: country.code,
    selectedCurrency: country.currency,
    selectedSymbol: country.currency,
    selectedFlag: country.flag,
    country,
  };
  saveAppCountryCode(country.code);
  try {
    window.localStorage.setItem('selectedCountry', country.name);
    window.localStorage.setItem('selectedCountryCode', country.code);
    window.localStorage.setItem('smartdrive_country', country.code.toLowerCase());
    window.localStorage.setItem('selectedCurrency', country.currency);
    window.localStorage.setItem('selectedSymbol', country.currency);
    window.localStorage.setItem('selectedFlag', country.flag);
    window.localStorage.setItem('selectedDialCode', country.dialCode);
    window.localStorage.setItem(GLOBAL_CURRENCY_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/privacy failures
  }
  window.__SMART_CHOICE_GLOBAL_CURRENCY__ = payload;
  window.dispatchEvent(new CustomEvent('sc-global-currency-change', { detail: payload }));
}

const CurrencyContext = createContext<GlobalCurrencyValue | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [selectedCountry, setSelectedCountry] = useState<CountryItem>(() => resolveInitialCountry());
  const [isCountryLocked, setIsCountryLocked] = useState<boolean>(() =>
    Boolean(getLockedAccountCountry())
  );
  const [language, setLanguageState] = useState<LanguageCode>(() => resolveInitialLanguage());

  useEffect(() => {
    persistGlobalCurrencySnapshot(selectedCountry);
  }, [selectedCountry]);

  useEffect(() => {
    persistGlobalLanguage(language);
  }, [language]);

  useEffect(() => {
    const syncAuthLock = (sessionOverride?: AuthSession) => {
      const locked = getLockedAccountCountry(sessionOverride);
      setIsCountryLocked(Boolean(locked));
      if (locked) {
        setSelectedCountry(locked);
      }
    };

    const handleAuthUpdated = (e: Event) => {
      const detail = (e as CustomEvent<AuthSession | undefined>).detail;
      syncAuthLock(detail);
      // Do NOT let a stale customer preferredLanguage override an already-set global app_language
      if (!readStoredGlobalLanguage()) {
        const activeSession = detail ?? getAuthSession();
        if (activeSession.activeRole === 'customer' && activeSession.customer) {
          const custLang = getSavedLanguageForCustomer(activeSession.customer);
          if (custLang && VALID_LANGUAGE_CODES.includes(custLang)) {
            setLanguageState((prev) => (prev === custLang ? prev : custLang));
          }
        }
      }
    };

    const handleLangEvent = (e: Event) => {
      const raw = (e as CustomEvent<LanguageCode | { language?: LanguageCode } | undefined>).detail;
      const next = typeof raw === 'string' ? raw : raw?.language;
      if (next && VALID_LANGUAGE_CODES.includes(next)) {
        setLanguageState((prev) => (prev === next ? prev : next));
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (
        (e.key === APP_LANGUAGE_STORAGE_KEY ||
          e.key === LEGACY_LANGUAGE_STORAGE_KEY ||
          e.key === 'smartdrive_lang' ||
          e.key === 'smartChoiceLanguageCode') &&
        e.newValue &&
        VALID_LANGUAGE_CODES.includes(e.newValue as LanguageCode)
      ) {
        setLanguageState(e.newValue as LanguageCode);
        return;
      }
      if (e.key === 'sc_auth_session_v1') {
        syncAuthLock();
        if (!readStoredGlobalLanguage()) {
          const session = getAuthSession();
          if (session.activeRole === 'customer' && session.customer) {
            const custLang = getSavedLanguageForCustomer(session.customer);
            if (custLang && VALID_LANGUAGE_CODES.includes(custLang)) {
              setLanguageState(custLang);
            }
          }
        }
        return;
      }
      // If an account session is active, always keep account's locked country authoritative
      const locked = getLockedAccountCountry();
      setIsCountryLocked(Boolean(locked));
      if (locked) {
        setSelectedCountry(locked);
        return;
      }
      if (
        (e.key === 'sc_app_country_code_v1' ||
          e.key === 'selectedCountryCode' ||
          e.key === 'smartdrive_country' ||
          e.key === 'selectedCountry' ||
          e.key === 'selectedCurrency') &&
        e.newValue
      ) {
        const next = findCountryByQuery(e.newValue);
        if (next) setSelectedCountry(next);
      }
    };

    window.addEventListener('sc-auth-session-updated', handleAuthUpdated);
    window.addEventListener('sc-language-change', handleLangEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('sc-auth-session-updated', handleAuthUpdated);
      window.removeEventListener('sc-language-change', handleLangEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const notifyLockedCountry = (onNotify?: (message: string) => void) => {
    window.dispatchEvent(
      new CustomEvent('sc-country-locked', { detail: LOCKED_COUNTRY_MESSAGE })
    );
    onNotify?.(LOCKED_COUNTRY_MESSAGE);
  };

  const setGlobalCountry = (
    country: CountryItem,
    options?: SetGlobalCountryOptions
  ): boolean => {
    const locked = getLockedAccountCountry();
    // Lock country only while an account is signed in; unlock when logged out
    if (locked && !options?.fromAuth) {
      setIsCountryLocked(true);
      setSelectedCountry(locked);
      notifyLockedCountry(options?.onBlocked);
      return false;
    }

    setIsCountryLocked(Boolean(locked));
    setSelectedCountry(country);
    persistGlobalCurrencySnapshot(country);
    return true;
  };

  const setLanguage = (lang: LanguageCode) => {
    if (!VALID_LANGUAGE_CODES.includes(lang)) return;
    setLanguageState(lang);
    persistGlobalLanguage(lang);
    saveCustomerPreferredLanguage(lang);
  };

  const value: GlobalCurrencyValue = {
    selectedCountry,
    selectedCurrency: selectedCountry.currency,
    selectedSymbol: selectedCountry.currency,
    selectedFlag: selectedCountry.flag,
    isCountryLocked,
    lockedMessage: LOCKED_COUNTRY_MESSAGE,
    setGlobalCountry,
    notifyLockedCountry,
    formatPrice: (amount: number) => formatDynamicCurrency(amount, selectedCountry.currency),
    language,
    setLanguage,
  };

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function AdminCurrencyProvider({
  countryCode,
  currencyCode,
  children,
}: {
  countryCode: string;
  currencyCode: string;
  children: React.ReactNode;
}) {
  const parent = useContext(CurrencyContext);
  const normalizedCurrency =
    (currencyCode || parent?.selectedCurrency || 'AED').trim().toUpperCase() || 'AED';
  const matchedCountry =
    countryCode && countryCode.toUpperCase() !== 'ALL'
      ? findCountryByCode(countryCode) ?? findCountryByQuery(countryCode)
      : null;

  const adminCountry: CountryItem = matchedCountry
    ? { ...matchedCountry, currency: normalizedCurrency }
    : {
        code: 'ALL',
        name: 'ALL COUNTRIES (Sab Country)',
        flag: '🌐',
        dialCode: '',
        currency: normalizedCurrency,
      };

  const value: GlobalCurrencyValue = {
    selectedCountry: adminCountry,
    selectedCurrency: normalizedCurrency,
    selectedSymbol: normalizedCurrency,
    selectedFlag: adminCountry.flag,
    isCountryLocked: parent?.isCountryLocked ?? false,
    lockedMessage: parent?.lockedMessage ?? LOCKED_COUNTRY_MESSAGE,
    setGlobalCountry: parent?.setGlobalCountry ?? (() => false),
    notifyLockedCountry: parent?.notifyLockedCountry ?? (() => {}),
    formatPrice: (amount: number) => formatDynamicCurrency(amount, normalizedCurrency),
    language: parent?.language ?? 'en',
    setLanguage: parent?.setLanguage ?? (() => {}),
  };

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useGlobalCurrency(): GlobalCurrencyValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error('useGlobalCurrency must be used within a CurrencyProvider');
  }
  return ctx;
}
