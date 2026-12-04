import React, { useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../types';
import { getLockedAccountCountry, LOCKED_COUNTRY_MESSAGE } from '../utils/authStorage';
import {
  ALL_COUNTRIES,
  getCountryByCode,
  LANGUAGE_OPTIONS,
  tr,
} from '../utils/i18nAndCurrency';

interface SearchableCountrySelectorProps {
  value: string;
  onChange?: (countryCode: string) => void;
  onLockedCountry?: (message: string) => void;
  variant?: 'light' | 'dark';
  label?: string;
  showDialCode?: boolean;
  compact?: boolean;
}

export const SearchableCountrySelector: React.FC<SearchableCountrySelectorProps> = ({
  value,
  onLockedCountry,
  variant = 'light',
  label,
  showDialCode = true,
  compact = false,
}) => {
  const selected = getCountryByCode(value);
  const isDark = variant === 'dark';

  const handleLockedClick = () => {
    window.dispatchEvent(new CustomEvent('sc-country-locked', { detail: LOCKED_COUNTRY_MESSAGE }));
    onLockedCountry?.(LOCKED_COUNTRY_MESSAGE);
  };

  return (
    <div className="relative w-full">
      {label && (
        <label
          className={`text-[10px] font-bold uppercase flex items-center gap-1 mb-1 ${
            isDark ? 'text-slate-300' : 'text-slate-500'
          }`}
        >
          <span className="material-symbols-outlined text-xs text-orange">lock</span>
          <span className="truncate">{label}</span>
        </label>
      )}

      <button
        type="button"
        onClick={handleLockedClick}
        title={LOCKED_COUNTRY_MESSAGE}
        className={`w-full rounded-xl ${compact ? 'px-2.5 py-2' : 'px-3 py-2.5'} border flex items-center justify-between gap-1.5 text-left cursor-default select-none ${
          isDark
            ? 'bg-navy-dark/90 border-slate-700 text-white'
            : 'bg-slate-50 border-slate-300 text-navy shadow-xs'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0 flex-1">
          <span className={`${compact ? 'text-lg' : 'text-xl'} leading-none shrink-0`} role="img" aria-label={selected.name}>
            {selected.flag}
          </span>
          <span className={`font-bold text-xs ${compact ? 'truncate' : 'whitespace-nowrap'}`}>
            {selected.name} ({selected.code})
          </span>
          {showDialCode && (
            <span
              className={`text-[11px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                isDark ? 'bg-white/10 text-orange' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {selected.dialCode}
            </span>
          )}
        </span>
        <span className="material-symbols-outlined text-sm shrink-0 text-slate-400">lock</span>
      </button>
    </div>
  );
};

interface TopCornerLocalePillsProps {
  countryCode: string;
  onCountryChange?: (countryCode: string) => void;
  onLockedCountry?: (message: string) => void;
  language: LanguageCode;
  onLanguageChange: (language: LanguageCode) => void;
}

export const TopCornerLocalePills: React.FC<TopCornerLocalePillsProps> = ({
  countryCode,
  onCountryChange,
  onLockedCountry,
  language,
  onLanguageChange,
}) => {
  const [openMenu, setOpenMenu] = useState<'country' | 'language' | null>(null);
  const [isLocked, setIsLocked] = useState<boolean>(() => Boolean(getLockedAccountCountry()));
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const selectedCountry = getCountryByCode(countryCode);
  const selectedLang = LANGUAGE_OPTIONS.find((l) => l.code === language) || LANGUAGE_OPTIONS[0];

  useEffect(() => {
    const syncLock = () => {
      const locked = Boolean(getLockedAccountCountry());
      setIsLocked(locked);
      if (locked) {
        setOpenMenu((curr) => (curr === 'country' ? null : curr));
      }
    };
    window.addEventListener('sc-auth-session-updated', syncLock);
    window.addEventListener('storage', syncLock);
    return () => {
      window.removeEventListener('sc-auth-session-updated', syncLock);
      window.removeEventListener('storage', syncLock);
    };
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenu]);

  return (
    <div dir="ltr" ref={wrapperRef} className="bg-light-surface px-3 py-1 flex items-center justify-end relative z-50">
      <div className="relative flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (isLocked) {
              window.dispatchEvent(new CustomEvent('sc-country-locked', { detail: LOCKED_COUNTRY_MESSAGE }));
              onLockedCountry?.(LOCKED_COUNTRY_MESSAGE);
            } else {
              setOpenMenu((m) => (m === 'country' ? null : 'country'));
            }
          }}
          title={
            isLocked
              ? `${selectedCountry.name} (${selectedCountry.code}) — ${LOCKED_COUNTRY_MESSAGE}`
              : `${selectedCountry.name} (${selectedCountry.code}) — Change Country`
          }
          aria-label={
            isLocked
              ? `${selectedCountry.name} (${LOCKED_COUNTRY_MESSAGE})`
              : `Change Country (${selectedCountry.name})`
          }
          className={`h-8 px-2 rounded-full bg-white border flex items-center justify-center gap-1 shadow-xs select-none ${
            isLocked
              ? 'border-slate-300 cursor-default'
              : 'border-slate-300 hover:border-orange cursor-pointer'
          }`}
        >
          <span className="text-base leading-none" role="img" aria-label={selectedCountry.name}>
            {selectedCountry.flag}
          </span>
          <span className="text-[10px] font-bold text-navy">{selectedCountry.code}</span>
          <span className="material-symbols-outlined text-[12px] text-slate-400 leading-none">
            {isLocked ? 'lock' : 'expand_more'}
          </span>
        </button>

        {openMenu === 'country' && !isLocked && (
          <div className="absolute top-full right-0 mt-1.5 w-60 z-50 bg-white text-navy rounded-2xl border-2 border-navy shadow-2xl overflow-hidden text-left">
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase">
              <span>Select Country</span>
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                className="text-navy hover:text-orange font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {ALL_COUNTRIES.map((c) => {
                const isActive = c.countryCode.toLowerCase() === selectedCountry.countryCode.toLowerCase();
                return (
                  <button
                    key={c.countryCode}
                    type="button"
                    onClick={() => {
                      onCountryChange?.(c.countryCode);
                      setOpenMenu(null);
                    }}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      isActive ? 'bg-orange/15 text-navy' : 'hover:bg-slate-50 text-navy'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-base leading-none shrink-0">{c.flag}</span>
                      <span className="text-xs font-bold truncate">{c.name}</span>
                    </span>
                    <span className="text-[10px] font-extrabold text-orange shrink-0">
                      {c.code}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'language' ? null : 'language'))}
          title={`${tr('appLanguage', language)}: ${selectedLang.nativeName}`}
          aria-label={`${tr('appLanguage', language)}: ${selectedLang.nativeName}`}
          className={`w-8 h-8 rounded-full bg-white border flex items-center justify-center text-navy shadow-xs transition-all cursor-pointer active:scale-95 ${
            openMenu === 'language'
              ? 'border-orange text-orange ring-2 ring-orange/25'
              : 'border-slate-300 hover:border-orange hover:text-orange'
          }`}
        >
          <span className="material-symbols-outlined text-[16px] leading-none">translate</span>
        </button>

        {openMenu === 'language' && (
          <div className="absolute top-full right-0 mt-1.5 w-56 z-50 bg-white text-navy rounded-2xl border-2 border-navy shadow-2xl overflow-hidden text-left">
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase">
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-xs text-orange">translate</span>
                <span>{tr('appLanguage', language)}</span>
              </span>
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                className="text-navy hover:text-orange font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {LANGUAGE_OPTIONS.map((opt) => {
                const isActive = opt.code === language;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      onLanguageChange(opt.code);
                      setOpenMenu(null);
                    }}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      isActive ? 'bg-orange/15 text-navy' : 'hover:bg-slate-50 text-navy'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-base leading-none shrink-0">{opt.flag}</span>
                      <span className="text-xs font-bold truncate">{opt.nativeName}</span>
                    </span>
                    {isActive && (
                      <span className="material-symbols-outlined text-sm text-emerald-600 shrink-0">
                        check_circle
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
