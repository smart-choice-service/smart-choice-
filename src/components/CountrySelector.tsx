import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_COUNTRIES, CountryItem, DEFAULT_COUNTRY, findCountryByCode } from '../data/countriesData';
import { CountryFlagBadge } from './CountryFlagBadge';

export const FEATURED_COUNTRY_CODES = ['PK', 'AE', 'IN', 'BD', 'SA'] as const;

interface CountrySelectorProps {
  selectedCountry: CountryItem | null;
  onSelect: (country: CountryItem) => void;
  variant?: 'customer' | 'partner';
  compact?: boolean;
  showCountryName?: boolean;
  showDialCode?: boolean;
  compactTone?: 'light' | 'dark';
  label?: string;
  theme?: 'light' | 'dark';
  renderTrigger?: (args: { open: () => void; country: CountryItem }) => ReactNode;
}

export function CountrySelector({
  selectedCountry,
  onSelect,
  compact = false,
  showCountryName = false,
  showDialCode = false,
  compactTone = 'light',
  label = 'Country',
  theme = 'dark',
  renderTrigger,
}: CountrySelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    const timer = setTimeout(() => searchInputRef.current?.focus(), 40);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen]);

  const featuredCountries = useMemo(() => {
    return FEATURED_COUNTRY_CODES.map((code) => findCountryByCode(code)).filter(
      (c): c is CountryItem => Boolean(c)
    );
  }, []);

  const otherCountries = useMemo(() => {
    const featSet = new Set<string>(FEATURED_COUNTRY_CODES);
    return ALL_COUNTRIES.filter((c) => !featSet.has(c.code));
  }, []);

  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const cleanNum = q.replace(/^\+/, '');
    return ALL_COUNTRIES.filter((c) => {
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.dialCode.toLowerCase().includes(q) ||
        (cleanNum.length > 0 && c.dialCode.replace(/\D/g, '').includes(cleanNum)) ||
        c.currency.toLowerCase().includes(q) ||
        (c.aliases && c.aliases.toLowerCase().includes(q))
      );
    });
  }, [searchQuery]);

  const isLight = theme === 'light';
  const activeCountry = selectedCountry ?? DEFAULT_COUNTRY;

  const renderCountryRow = (country: CountryItem, keyPrefix = '') => {
    const isSelected = selectedCountry?.code === country.code;
    return (
      <button
        key={`${keyPrefix}${country.code}`}
        type="button"
        onClick={() => {
          onSelect(country);
          setIsOpen(false);
        }}
        className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
          isSelected
            ? 'bg-amber-100 border border-amber-400 text-black'
            : 'bg-white hover:bg-slate-100 text-black border border-transparent'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <CountryFlagBadge
            code={country.code}
            flag={country.flag}
            name={country.name}
            size={32}
          />
          <span className="text-sm font-bold text-black whitespace-normal break-words leading-snug">
            {country.code === 'AE' ? 'UAE (United Arab Emirates)' : country.name}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-bold text-slate-800">{country.dialCode}</span>
          <span className="px-2 py-0.5 rounded border text-xs font-extrabold min-w-[42px] text-center bg-slate-100 border-slate-300 text-black">
            {country.currency}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div className={renderTrigger ? 'inline-flex shrink-0' : compact ? 'inline-block' : 'space-y-1'}>
      {renderTrigger ? (
        renderTrigger({ open: () => setIsOpen(true), country: activeCountry })
      ) : (
        <>
          {!compact && (
            <label
              className={`block text-xs font-semibold ${
                isLight ? 'text-[#333333]' : 'text-tertiary font-medium'
              }`}
            >
              {label}
            </label>
          )}
          {compact ? (
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              aria-label="Change Country & Currency"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                compactTone === 'dark'
                  ? 'bg-surface-container-high hover:bg-surface-container-highest border-primary-container/40 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
              }`}
            >
              <span>{activeCountry.flag}</span>
              {showCountryName && (
                <span className="truncate max-w-[58px] sm:max-w-[110px]">{activeCountry.name}</span>
              )}
              {showDialCode && (
                <span className="font-mono font-bold">{activeCountry.dialCode}</span>
              )}
              <span
                className={
                  compactTone === 'dark'
                    ? 'text-secondary font-extrabold'
                    : 'text-[#ea580c] font-extrabold'
                }
              >
                {activeCountry.currency}
              </span>
              <span
                className={`material-symbols-outlined text-[14px] leading-none ${
                  compactTone === 'dark' ? 'text-tertiary' : 'text-slate-500'
                }`}
              >
                expand_more
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="w-full border-2 border-slate-300 hover:border-slate-500 rounded-xl px-3.5 py-2.5 text-sm flex items-center justify-between gap-2.5 transition-colors cursor-pointer bg-white text-black"
            >
              {selectedCountry ? (
                <span className="flex items-center gap-3 min-w-0 flex-1 text-left">
                  <CountryFlagBadge
                    code={selectedCountry.code}
                    flag={selectedCountry.flag}
                    name={selectedCountry.name}
                    size={32}
                  />
                  <span className="font-bold text-black whitespace-normal break-words leading-snug">
                    {selectedCountry.code === 'AE'
                      ? 'UAE (United Arab Emirates)'
                      : selectedCountry.name}
                  </span>
                  <span className="text-slate-700 text-xs font-semibold shrink-0">
                    {selectedCountry.dialCode}
                  </span>
                  <span className="px-2 py-0.5 rounded text-xs font-extrabold shrink-0 bg-amber-100 text-black border border-amber-300">
                    {selectedCountry.currency}
                  </span>
                </span>
              ) : (
                <span className="flex items-center gap-2 min-w-0 text-left">
                  <span className="material-symbols-outlined text-[20px] shrink-0 text-slate-600">
                    public
                  </span>
                  <span className="font-semibold text-slate-700 whitespace-normal break-words">
                    Select Country (Required First)
                  </span>
                </span>
              )}
              <span className="material-symbols-outlined text-[20px] shrink-0 text-black">
                expand_more
              </span>
            </button>
          )}
        </>
      )}

      {isOpen && (
        <div
          data-sc-country-modal="true"
          className="fixed inset-0 bg-black/70 z-[110] flex items-center justify-center p-2 sm:p-4 pointer-events-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Select Country"
        >
          <div className="rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl overflow-hidden border-2 border-slate-300 bg-white text-black">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 shrink-0 bg-white">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[22px] text-[#ff6b35]">
                  public
                </span>
                <h4
                  className="text-sm sm:text-base font-extrabold text-black"
                  style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                >
                  Select Country ({ALL_COUNTRIES.length} Countries)
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Country List"
                className="w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer bg-slate-100 hover:bg-slate-200 text-black"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Search box on top */}
            <div className="p-3 border-b border-slate-200 shrink-0 bg-white">
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[19px] text-black">
                  search
                </span>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search country by name, dial code (+92), or currency..."
                  className="w-full border-2 border-slate-300 focus:border-blue-600 rounded-xl pl-10 pr-3 py-2.5 text-sm font-semibold focus:outline-none bg-white text-black placeholder-slate-500"
                />
              </div>
            </div>

            {/* Country List: Featured Countries at top, then All Countries A-Z */}
            <div className="flex-1 overflow-y-auto sc-touch-scroll p-2 space-y-1 bg-white">
              {filteredCountries ? (
                filteredCountries.length === 0 ? (
                  <div className="py-8 text-center text-sm font-semibold text-black bg-white">
                    No country found for &ldquo;{searchQuery}&rdquo;
                  </div>
                ) : (
                  filteredCountries.map((country) => renderCountryRow(country, 'search-'))
                )
              ) : (
                <>
                  <div className="px-3 pt-1 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Featured Countries
                  </div>
                  {featuredCountries.map((country) => renderCountryRow(country, 'feat-'))}
                  <div className="px-3 pt-2.5 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 border-t border-slate-200 mt-2">
                    All Countries (A–Z)
                  </div>
                  {otherCountries.map((country) => renderCountryRow(country, 'all-'))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

