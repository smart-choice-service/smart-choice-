import { useMemo, useState } from 'react';
import { COUNTRY_PRIMARY_CITY } from './countries195';
import type { CountryItem } from './types';

interface CountrySelectorScreenProps {
  countries: CountryItem[];
  selectedCountryId: string;
  onConfirmCountry: (countryId: string) => void;
  onBack: () => void;
}

export function CountrySelectorScreen({
  countries,
  selectedCountryId,
  onConfirmCountry,
  onBack,
}: CountrySelectorScreenProps) {
  const [search, setSearch] = useState('');
  const [draftId, setDraftId] = useState(selectedCountryId);

  const detectedCountry = countries.find((c) => c.id === draftId) ?? countries[0];

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.isoCode.toLowerCase().includes(q) ||
        c.iso3.toLowerCase().includes(q) ||
        c.currency.toLowerCase().includes(q) ||
        c.currencyName.toLowerCase().includes(q) ||
        c.phoneCode.toLowerCase().includes(q) ||
        c.language.toLowerCase().includes(q),
    );
  }, [countries, search]);

  return (
    <div className="w-full md:max-w-[430px] mx-auto bg-surface min-h-[100dvh] md:min-h-[760px] md:max-h-[calc(100dvh-5rem)] md:rounded-[26px] md:border md:border-outline-variant md:shadow-sm overflow-hidden flex flex-col">
      <header className="sticky top-0 z-30 bg-surface-container-low border-b border-outline-variant px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="p-1.5 rounded-full bg-surface-container text-on-surface hover:bg-surface-container-high cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            arrow_back
          </span>
        </button>
        <div className="min-w-0">
          <h1 className="font-headline text-[17px] leading-[22px] font-bold text-on-surface truncate">
            Select Country &amp; Currency
          </h1>
          <p className="font-label text-[11px] text-primary font-semibold">
            {countries.length} Countries · Local Services &amp; Auto Currency
          </p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 pb-24 flex flex-col gap-4">
        <section className="rounded-xl bg-primary text-on-primary p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="font-label text-[10px] font-bold uppercase tracking-[0.5px] text-white/75">
              SELECTED COUNTRY PROFILE
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold">
              {detectedCountry.isoCode} · {detectedCountry.timezone}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[28px] leading-none">{detectedCountry.flag}</span>
            <div className="min-w-0">
              <h2 className="font-headline text-[18px] font-bold truncate">
                {detectedCountry.name}
              </h2>
              <p className="font-body text-[12px] text-white/80 truncate">
                {COUNTRY_PRIMARY_CITY[detectedCountry.isoCode] || detectedCountry.name} ·{' '}
                {detectedCountry.currencyName}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15 text-[11px]">
            <div>
              <span className="block text-white/65 font-label">Calling Code</span>
              <span className="font-mono font-bold">{detectedCountry.phoneCode}</span>
            </div>
            <div>
              <span className="block text-white/65 font-label">Currency</span>
              <span className="font-mono font-bold">
                {detectedCountry.currency} ({detectedCountry.currencySymbol})
              </span>
            </div>
            <div>
              <span className="block text-white/65 font-label">Language</span>
              <span className="font-semibold truncate block">{detectedCountry.language}</span>
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-1.5">
          <div className="relative">
            <span
              className="material-symbols-outlined text-[18px] text-outline absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search country, ISO (AE/PK/IN), currency or language..."
              className="w-full rounded-lg bg-surface-container-low border border-outline-variant pl-9 pr-3 py-2.5 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <span className="font-label text-[11px] font-semibold text-on-surface-variant">
            Showing {filteredCountries.length} of {countries.length} countries
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {filteredCountries.length === 0 ? (
            <div className="rounded-lg bg-surface-container-low border border-outline-variant p-6 text-center">
              <p className="font-body text-[13px] text-on-surface-variant">
                No country matched “{search}”. Try name, ISO (PK, AE, IN), or currency (PKR, USD).
              </p>
            </div>
          ) : (
            filteredCountries.map((c) => {
              const isSelected = c.id === draftId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setDraftId(c.id)}
                  className={`rounded-lg border p-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-primary bg-primary-container/35'
                      : 'border-outline-variant bg-surface-container-low hover:bg-surface-container'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[22px] shrink-0">{c.flag}</span>
                    <div className="min-w-0">
                      <p className="font-title text-[14px] font-semibold text-on-surface truncate">
                        {c.name}
                      </p>
                      <p className="font-mono text-[11px] text-on-surface-variant truncate">
                        {c.isoCode} · {c.phoneCode} · {c.currency} ({c.currencySymbol}) ·{' '}
                        {c.language}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`rounded-full px-2 py-0.5 font-label text-[10px] font-semibold ${
                        c.status === 'Live'
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {c.status}
                    </span>
                    <span
                      className={`material-symbols-outlined text-[20px] ${
                        isSelected ? 'text-primary' : 'text-outline'
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected ? 'radio_button_checked' : 'radio_button_unchecked'}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="sticky bottom-0 z-30 bg-surface-container-low border-t border-outline-variant p-4">
        <button
          type="button"
          onClick={() => onConfirmCountry(draftId)}
          className="w-full rounded-xl bg-primary text-on-primary py-3 font-label text-[14px] font-bold hover:bg-on-primary-container transition-colors cursor-pointer"
        >
          Confirm {detectedCountry.name} ({detectedCountry.currency})
        </button>
      </div>
    </div>
  );
}
