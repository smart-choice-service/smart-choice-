import React, { useMemo, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import { ALL_COUNTRIES, findCountryByCode } from '../../data/countriesData';
import {
  clearServiceCountryOverrides,
  isServiceEnabledForCountry,
  setServiceCountryVisibility,
  type SuperAdminPanelState,
} from '../../utils/adminPanelStore';
import { saveManagedService, type ManagedServiceItem } from '../../utils/adminServicesStore';
import { CountryFlagBadge } from '../CountryFlagBadge';

interface ServiceCountryVisibilityModalProps {
  service: ManagedServiceItem;
  panel: SuperAdminPanelState;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const FEATURED_COUNTRIES: Array<{
  code: 'AE' | 'PK' | 'IR' | 'US';
  name: string;
  flag: string;
  currency: string;
}> = [
  { code: 'AE', name: 'UAE', flag: '🇦🇪', currency: 'AED' },
  { code: 'PK', name: 'Pakistan', flag: '🇵🇰', currency: 'PKR' },
  { code: 'IR', name: 'Iran', flag: '🇮🇷', currency: 'IRR' },
  { code: 'US', name: 'USA', flag: '🇺🇸', currency: 'USD' },
];

export const ServiceCountryVisibilityModal: React.FC<ServiceCountryVisibilityModalProps> = ({
  service,
  panel,
  onClose,
  onNotify,
}) => {
  const { selectedCountry } = useGlobalCurrency();
  const [countrySearch, setCountrySearch] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');

  const mergedCountries = useMemo(() => {
    const byCode = new Map<
      string,
      { code: string; name: string; flag: string; currency: string; aliases?: string }
    >();
    for (const c of ALL_COUNTRIES) {
      byCode.set(c.code.toUpperCase(), {
        code: c.code.toUpperCase(),
        name: c.name,
        flag: c.flag,
        currency: c.currency,
        aliases: c.aliases,
      });
    }
    for (const mc of panel.masterCountries || []) {
      const upper = mc.code.trim().toUpperCase();
      if (!upper || upper === 'ALL' || byCode.has(upper)) continue;
      const iso = findCountryByCode(upper);
      byCode.set(upper, {
        code: upper,
        name: mc.name || iso?.name || upper,
        flag: mc.flag || iso?.flag || '🌍',
        currency: mc.currency || iso?.currency || 'USD',
        aliases: iso?.aliases,
      });
    }
    return Array.from(byCode.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [panel.masterCountries]);

  const visibleCount = useMemo(
    () =>
      mergedCountries.filter((c) => isServiceEnabledForCountry(service, c.code, panel)).length,
    [mergedCountries, service, panel]
  );
  const hiddenCount = mergedCountries.length - visibleCount;

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    return mergedCountries.filter((c) => {
      const isVisible = isServiceEnabledForCountry(service, c.code, panel);
      if (visibilityFilter === 'visible' && !isVisible) return false;
      if (visibilityFilter === 'hidden' && isVisible) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.currency.toLowerCase().includes(q) ||
        (c.aliases && c.aliases.toLowerCase().includes(q))
      );
    });
  }, [mergedCountries, service, panel, visibilityFilter, countrySearch]);

  const targetCountry =
    selectedCountry.code !== 'ALL'
      ? selectedCountry
      : window.__SMART_CHOICE_GLOBAL_CURRENCY__?.country ?? selectedCountry;
  const currentAppVisible = isServiceEnabledForCountry(service, targetCountry.code, panel);

  const handleToggleCountry = (code: string, label: string, currentVisible: boolean) => {
    const nextVisible = !currentVisible;
    setServiceCountryVisibility(service.id, code, nextVisible);
    onNotify(
      `${service.title} card ${nextVisible ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} in ${code === 'ALL' ? 'ALL Countries' : `${label} (${code})`}.`
    );
  };

  const handleSetAllCountries = (nextGlobal: boolean) => {
    saveManagedService(service.id, { enabled: nextGlobal });
    clearServiceCountryOverrides(service.id);
    onNotify(
      `${service.title} card ${nextGlobal ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} across ALL ${mergedCountries.length} Countries.`
    );
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl border-2 border-slate-300 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]">
                {service.iconName || 'category'}
              </span>
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-950 truncate">
                {service.title} — Show / Hide Across {mergedCountries.length} Countries
              </h3>
              <p className="text-xs text-slate-600">
                Showing in <strong className="text-emerald-700">{visibleCount}</strong> · Hidden in{' '}
                <strong className="text-rose-700">{hiddenCount}</strong> countries
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleToggleCountry(targetCountry.code, targetCountry.name, currentAppVisible)
              }
              className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold border-2 cursor-pointer flex items-center gap-1 ${
                currentAppVisible
                  ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-rose-600 hover:border-rose-700'
                  : 'bg-rose-600 border-rose-700 text-white hover:bg-emerald-600 hover:border-emerald-700'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">
                {currentAppVisible ? 'visibility' : 'visibility_off'}
              </span>
              <span>
                {targetCountry.flag} {targetCountry.code === 'ALL' ? 'All' : targetCountry.code}:{' '}
                {currentAppVisible ? 'SHOWN' : 'HIDDEN'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="Close country visibility modal"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          {/* Global Bulk Actions + 4 Quick Countries */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-700">
              Global &amp; Quick Country Controls:
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSetAllCountries(true)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold border-2 cursor-pointer flex items-center gap-1.5 ${
                  service.enabled && hiddenCount === 0
                    ? 'bg-emerald-600 border-emerald-700 text-white'
                    : 'bg-emerald-50 border-emerald-400 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">visibility</span>
                <span>Show All {mergedCountries.length}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetAllCountries(false)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold border-2 cursor-pointer flex items-center gap-1.5 ${
                  !service.enabled && visibleCount === 0
                    ? 'bg-rose-600 border-rose-700 text-white'
                    : 'bg-rose-50 border-rose-400 text-rose-800 hover:bg-rose-100'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">visibility_off</span>
                <span>Hide All {mergedCountries.length}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {FEATURED_COUNTRIES.map((country) => {
              const isVisible = isServiceEnabledForCountry(service, country.code, panel);
              return (
                <div
                  key={country.code}
                  className={`rounded-xl border-2 p-2.5 flex items-center justify-between gap-2 ${
                    isVisible
                      ? 'bg-emerald-50/70 border-emerald-300'
                      : 'bg-rose-50/70 border-rose-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg leading-none shrink-0">{country.flag}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-950 truncate">
                        {country.name}
                      </div>
                      <div className="text-[10px] font-bold text-slate-600">
                        {country.code} · {country.currency}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleCountry(country.code, country.name, isVisible)}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold cursor-pointer shrink-0 ${
                      isVisible
                        ? 'bg-emerald-600 text-white hover:bg-rose-600'
                        : 'bg-rose-600 text-white hover:bg-emerald-600'
                    }`}
                  >
                    {isVisible ? 'SHOW' : 'HIDE'}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Search & Visibility Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200">
            <div className="relative flex-1">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-500">
                search
              </span>
              <input
                type="search"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder={`Search all ${mergedCountries.length} countries by name, code, or currency...`}
                className="w-full min-h-[38px] rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs font-semibold text-slate-900 placeholder-slate-500 focus:outline-none focus:border-orange-500 focus:bg-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {(
                [
                  { id: 'all', label: `All (${mergedCountries.length})` },
                  { id: 'visible', label: `Showing (${visibleCount})` },
                  { id: 'hidden', label: `Hidden (${hiddenCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setVisibilityFilter(f.id)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                    visibilityFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* 195 Countries Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredCountries.length === 0 ? (
              <div className="col-span-full py-8 text-center text-xs font-bold text-slate-500">
                No country matched &ldquo;{countrySearch}&rdquo;.
              </div>
            ) : (
              filteredCountries.map((country) => {
                const isVisible = isServiceEnabledForCountry(service, country.code, panel);
                const hasCustomOverride =
                  typeof panel.countryServiceOverrides?.[country.code]?.[service.id] ===
                  'boolean';

                return (
                  <div
                    key={country.code}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                      isVisible
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-rose-50/60 border-rose-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <CountryFlagBadge
                        code={country.code}
                        flag={country.flag}
                        name={country.name}
                        size={26}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-slate-950 truncate">
                          {country.name}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-600 flex items-center gap-1.5">
                          <span>
                            {country.code} · {country.currency}
                          </span>
                          {hasCustomOverride && (
                            <span className="px-1 rounded bg-blue-100 text-blue-800 font-bold">
                              Custom
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleCountry(country.code, country.name, isVisible)}
                      className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold cursor-pointer shrink-0 flex items-center gap-1 ${
                        isVisible
                          ? 'bg-emerald-600 text-white hover:bg-rose-600'
                          : 'bg-rose-600 text-white hover:bg-emerald-600'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        {isVisible ? 'visibility' : 'visibility_off'}
                      </span>
                      <span>{isVisible ? 'Show' : 'Hide'}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
