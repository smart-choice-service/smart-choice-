import { useMemo, useState } from 'react';
import { HsResilientImage } from './HsResilientImage';
import { COVERAGE_MAP_IMAGE } from './initialData';
import type {
  CountryItem,
  PartnerZoneAssignment,
  ZoneArea,
} from './types';

interface CountriesScreenProps {
  countries: CountryItem[];
  areas: ZoneArea[];
  partnerZones: PartnerZoneAssignment[];
  onChangeCountryStatus: (
    countryId: string,
    status: CountryItem['status'],
  ) => void;
  onAddCountry: (country: Omit<CountryItem, 'id'>) => void;
  onCycleAreaKm: (areaId: string) => void;
  onToggleAreaActive: (areaId: string) => void;
  onAddArea: (area: Omit<ZoneArea, 'id'>) => void;
  onUpdatePartnerZone: (
    partnerZoneId: string,
    patch: Partial<PartnerZoneAssignment>,
  ) => void;
  onSyncFxRates: () => void;
}

export function CountriesScreen({
  countries,
  areas,
  partnerZones,
  onChangeCountryStatus,
  onAddCountry,
  onCycleAreaKm,
  onToggleAreaActive,
  onAddArea,
  onUpdatePartnerZone,
  onSyncFxRates,
}: CountriesScreenProps) {
  const [selectedCountryFilter, setSelectedCountryFilter] = useState('AE');
  const [selectedCityFilter, setSelectedCityFilter] = useState('all');
  const [radiusScope, setRadiusScope] = useState('area');
  const [strictAreaOnly, setStrictAreaOnly] = useState(true);
  const [allowCrossArea, setAllowCrossArea] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [fxSyncNote, setFxSyncNote] = useState<string | null>(null);

  const [showAddAreaModal, setShowAddAreaModal] = useState(false);
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaCity, setNewAreaCity] = useState('Sharjah');
  const [newAreaKm, setNewAreaKm] = useState('15');
  const [newAreaPartners, setNewAreaPartners] = useState('4');

  const [showAddCountryModal, setShowAddCountryModal] = useState(false);
  const [cName, setCName] = useState('');
  const [cFlag, setCFlag] = useState('🇯🇴');
  const [cIso2, setCIso2] = useState('');
  const [cIso3, setCIso3] = useState('');
  const [cDial, setCDial] = useState('+962');
  const [cCurrency, setCCurrency] = useState('');
  const [cCurrencyName, setCCurrencyName] = useState('');
  const [cFx, setCFx] = useState('0.709');
  const [cComm, setCComm] = useState('15');

  const [editingZonePartnerId, setEditingZonePartnerId] = useState<
    string | null
  >(null);
  const [draftZoneName, setDraftZoneName] = useState('Al Majaz');
  const [draftZoneKm, setDraftZoneKm] = useState('10');

  const liveCountriesDelta = useMemo(() => {
    return 142 + (countries.filter((c) => c.status === 'Live').length - 9);
  }, [countries]);

  const filteredAreas = useMemo(() => {
    return areas.filter((a) => {
      if (
        selectedCountryFilter !== 'ALL' &&
        a.countryIso !== selectedCountryFilter
      ) {
        return false;
      }
      if (selectedCityFilter !== 'all' && a.city !== selectedCityFilter) {
        return false;
      }
      return true;
    });
  }, [areas, selectedCountryFilter, selectedCityFilter]);

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.isoCode.toLowerCase().includes(q) ||
        c.iso3.toLowerCase().includes(q) ||
        c.currency.toLowerCase().includes(q) ||
        c.phoneCode.toLowerCase().includes(q),
    );
  }, [countries, countrySearch]);

  const handleTriggerFxSync = () => {
    onSyncFxRates();
    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    setFxSyncNote(`Live FX rates synced vs USD at ${nowLabel}`);
  };

  const handleCreateArea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAreaName.trim()) return;
    onAddArea({
      countryIso: selectedCountryFilter === 'ALL' ? 'AE' : selectedCountryFilter,
      area: newAreaName.trim(),
      city: newAreaCity,
      km: Math.max(1, Number(newAreaKm) || 10),
      partners: Math.max(0, Number(newAreaPartners) || 0),
      active: true,
    });
    setNewAreaName('');
    setNewAreaKm('15');
    setNewAreaPartners('4');
    setShowAddAreaModal(false);
  };

  const handleCreateCountry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cIso2.trim() || !cCurrency.trim()) return;
    const upperIso2 = cIso2.trim().toUpperCase().slice(0, 2);
    const upperIso3 = (cIso3.trim() || `${upperIso2}X`)
      .toUpperCase()
      .slice(0, 3);
    const upperCurr = cCurrency.trim().toUpperCase().slice(0, 3);
    onAddCountry({
      flag: cFlag.trim() || '🏳️',
      name: cName.trim(),
      phoneCode: cDial.trim() || '+000',
      isoCode: upperIso2,
      iso3: upperIso3,
      currency: upperCurr,
      currencySymbol: upperCurr,
      currencyName: cCurrencyName.trim() || `${cName.trim()} Currency`,
      fxRatePerUsd: Math.max(0.01, Number(cFx) || 1),
      language: 'English',
      timezone: 'UTC+03:00',
      vatPercent: 5,
      activeCities: 1,
      activePartners: 0,
      pendingPartners: 0,
      rejectedPartners: 0,
      customersTotal: 0,
      customersOnline: 0,
      bookingsActive: 0,
      bookingsCompleted: 0,
      bookingsCancelled: 0,
      revenueLabel: `${upperCurr} 0`,
      commissionPercent: Math.max(0, Number(cComm) || 15),
      status: 'Live',
    });
    setCName('');
    setCIso2('');
    setCIso3('');
    setCCurrency('');
    setCCurrencyName('');
    setShowAddCountryModal(false);
  };

  const openPartnerZoneEditor = (p: PartnerZoneAssignment) => {
    setEditingZonePartnerId(p.id);
    setDraftZoneName(p.zone);
    setDraftZoneKm(String(p.km));
  };

  const savePartnerZone = (id: string) => {
    onUpdatePartnerZone(id, {
      zone: draftZoneName,
      km: Math.max(1, Number(draftZoneKm) || 10),
      assigned: true,
    });
    setEditingZonePartnerId(null);
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[24px] sm:text-[28px] leading-[32px] sm:leading-[36px] tracking-[-0.25px] font-bold text-on-surface">
            Global Countries, Areas &amp; Radius Control
          </h1>
          <p className="font-body text-[14px] leading-[20px] text-on-surface-variant">
            Manage 195 countries, ISO 4217 currencies, area-level KM radius
            limits, and partner zone assignments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowAddAreaModal(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent text-white px-4 py-2.5 font-label text-[13px] font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add_location_alt
            </span>
            <span>Add Service Area</span>
          </button>

          <button
            type="button"
            onClick={handleTriggerFxSync}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary text-on-primary px-4 py-2.5 font-label text-[13px] font-semibold hover:bg-on-primary-container transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              currency_exchange
            </span>
            <span>Sync FX Rates</span>
          </button>
        </div>
      </header>

      {fxSyncNote && (
        <div className="rounded-md bg-success-container text-on-success-container px-4 py-2.5 flex items-center justify-between gap-3 font-label text-[12px] font-semibold">
          <span className="inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              check_circle
            </span>
            <span>{fxSyncNote}</span>
          </span>
          <button
            type="button"
            onClick={() => setFxSyncNote(null)}
            className="text-on-success-container hover:opacity-75 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <section
        aria-label="Global Coverage Summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-outline">
              Total Countries
            </span>
            <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
              public
            </span>
          </div>
          <span className="font-headline text-[24px] font-bold text-on-surface tabular-nums">
            195
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            ISO 3166-1 Registry
          </span>
        </div>

        <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-outline">
              Active Markets
            </span>
            <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
              check_circle
            </span>
          </div>
          <span className="font-headline text-[24px] font-bold text-primary tabular-nums">
            {liveCountriesDelta}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            Live Operations
          </span>
        </div>

        <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-outline">
              Configured Zones
            </span>
            <span className="material-symbols-outlined text-[18px] text-accent" aria-hidden="true">
              radar
            </span>
          </div>
          <span className="font-headline text-[24px] font-bold text-on-surface tabular-nums">
            {48 + Math.max(0, areas.length - 5)} Areas
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            {areas.filter((a) => a.active).length} Active in Selected Market
          </span>
        </div>

        <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-outline">
              Default Area Limit
            </span>
            <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
              distance
            </span>
          </div>
          <span className="font-headline text-[24px] font-bold text-on-surface tabular-nums">
            5 – 25 KM
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            {strictAreaOnly ? 'Strict Area Match Active' : 'Cross-Area Allowed'}
          </span>
        </div>
      </section>

      <section className="rounded-lg bg-surface-container-low border border-outline-variant p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-outline uppercase tracking-[0.25px]">
              Country
            </span>
            <select
              value={selectedCountryFilter}
              onChange={(e) => {
                setSelectedCountryFilter(e.target.value);
                setSelectedCityFilter('all');
              }}
              className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="AE">United Arab Emirates (AE)</option>
              <option value="SA">Saudi Arabia (SA)</option>
              <option value="PK">Pakistan (PK)</option>
              <option value="IN">India (IN)</option>
              <option value="GB">United Kingdom (GB)</option>
              <option value="ALL">All Markets</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-outline uppercase tracking-[0.25px]">
              City
            </span>
            <select
              value={selectedCityFilter}
              onChange={(e) => setSelectedCityFilter(e.target.value)}
              className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="all">All Cities (Sharjah, Ajman, Dubai)</option>
              <option value="Sharjah">Sharjah</option>
              <option value="Ajman">Ajman</option>
              <option value="Dubai">Dubai</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-outline uppercase tracking-[0.25px]">
              Radius Scope
            </span>
            <select
              value={radiusScope}
              onChange={(e) => setRadiusScope(e.target.value)}
              className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="area">Per Area (5-25 KM)</option>
              <option value="country">Per Country</option>
              <option value="city">Per City</option>
              <option value="category">Per Category</option>
              <option value="partner">Per Partner</option>
            </select>
          </label>

          <div className="flex flex-col gap-2 pt-1">
            <label className="inline-flex items-center gap-2 font-label text-[12px] font-semibold text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={strictAreaOnly}
                onChange={(e) => setStrictAreaOnly(e.target.checked)}
                className="w-4 h-4 accent-primary rounded cursor-pointer"
              />
              <span>Strict Area-Only Match</span>
            </label>
            <label className="inline-flex items-center gap-2 font-label text-[12px] font-semibold text-on-surface-variant cursor-pointer">
              <input
                type="checkbox"
                checked={allowCrossArea}
                onChange={(e) => setAllowCrossArea(e.target.checked)}
                className="w-4 h-4 accent-primary rounded cursor-pointer"
              />
              <span>Allow Cross-Area (Admin Only)</span>
            </label>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 flex flex-col gap-6">
          <section className="rounded-lg bg-surface-container-low border border-outline-variant overflow-hidden">
            <div className="p-4 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-[16px] font-bold text-on-surface">
                  Service Areas, Zones &amp; Kilometre Radius
                </h2>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Scope:{' '}
                  <span className="font-semibold text-primary capitalize">
                    {radiusScope}
                  </span>{' '}
                  · Click KM pill to cycle radius [5 / 10 / 15 / 25 / 35 KM]
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddAreaModal(true)}
                className="rounded-md bg-primary-container text-on-primary-container px-3 py-1.5 font-label text-[12px] font-semibold hover:opacity-90 whitespace-nowrap cursor-pointer"
              >
                + Add Area
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface">
                    <th className="py-2.5 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant">
                      Area / Zone
                    </th>
                    <th className="py-2.5 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant">
                      City
                    </th>
                    <th className="py-2.5 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant">
                      KM Limit
                    </th>
                    <th className="py-2.5 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant text-right">
                      Partners
                    </th>
                    <th className="py-2.5 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant text-right">
                      Status &amp; Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filteredAreas.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-6 px-4 text-center font-body text-[13px] text-on-surface-variant"
                      >
                        No zones configured for this city filter yet. Click
                        &ldquo;+ Add Area&rdquo; to add one.
                      </td>
                    </tr>
                  ) : (
                    filteredAreas.map((area) => (
                      <tr key={area.id} className="hover:bg-surface/70">
                        <td className="py-3 px-4 font-title text-[13px] font-semibold text-on-surface">
                          {area.area}
                        </td>
                        <td className="py-3 px-4 font-body text-[13px] text-on-surface-variant">
                          {area.city}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => onCycleAreaKm(area.id)}
                            title="Click to cycle KM limit"
                            className="inline-flex items-center gap-1 rounded-md bg-primary-container text-on-primary-container px-2.5 py-1 font-mono text-[12px] font-semibold tabular-nums hover:opacity-90 cursor-pointer"
                          >
                            <span>{area.km} KM</span>
                            <span
                              className="material-symbols-outlined text-[14px]"
                              aria-hidden="true"
                            >
                              tune
                            </span>
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[13px] tabular-nums">
                          {area.partners === 0 ? (
                            <span className="text-error font-semibold">
                              0 Partners
                            </span>
                          ) : (
                            <span className="text-on-surface">
                              {area.partners} Partners
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-label text-[11px] font-semibold ${
                                area.active
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-error-container text-on-error-container'
                              }`}
                            >
                              {area.active ? 'Active' : 'Disabled'}
                            </span>
                            <button
                              type="button"
                              onClick={() => onToggleAreaActive(area.id)}
                              className="rounded-md border border-outline-variant bg-surface-container-low px-2.5 py-1 font-label text-[11px] font-semibold text-on-surface hover:bg-surface-container cursor-pointer whitespace-nowrap"
                            >
                              {area.active ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[16px] font-bold text-on-surface">
                Partner Zone Assignment &amp; Transfer
              </h2>
              <span className="font-label text-[11px] font-semibold text-outline">
                Admin Dispatch Override
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {partnerZones.map((pz) => {
                const isEditing = editingZonePartnerId === pz.id;
                return (
                  <div
                    key={pz.id}
                    className="rounded-md bg-surface border border-outline-variant p-3 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`w-9 h-9 rounded-full flex items-center justify-center font-label text-[12px] font-bold shrink-0 ${
                          pz.assigned
                            ? 'bg-primary text-on-primary'
                            : 'bg-accent text-white'
                        }`}
                      >
                        {pz.initials}
                      </span>
                      <div className="min-w-0">
                        <p className="font-title text-[13px] font-semibold text-on-surface truncate">
                          {pz.name}
                        </p>
                        <p className="font-body text-[11px] text-on-surface-variant truncate">
                          {pz.trade}
                        </p>
                        {pz.assigned ? (
                          <p className="font-mono text-[11px] text-primary font-semibold mt-1 tabular-nums">
                            {pz.zone} · {pz.km} KM {pz.busy ? '(Busy)' : ''}
                          </p>
                        ) : (
                          <p className="font-label text-[11px] font-semibold text-accent mt-1">
                            Unassigned · Pending Zone
                          </p>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant">
                        <select
                          value={draftZoneName}
                          onChange={(e) => setDraftZoneName(e.target.value)}
                          className="rounded bg-surface-container-low border border-outline-variant px-2 py-1 font-body text-[12px] text-on-surface"
                        >
                          {areas.map((a) => (
                            <option key={a.id} value={a.area}>
                              {a.area} ({a.city})
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={draftZoneKm}
                            onChange={(e) => setDraftZoneKm(e.target.value)}
                            className="w-16 rounded bg-surface-container-low border border-outline-variant px-2 py-1 font-mono text-[12px] tabular-nums"
                          />
                          <span className="font-label text-[11px] text-outline">
                            KM
                          </span>
                          <button
                            type="button"
                            onClick={() => savePartnerZone(pz.id)}
                            className="ml-auto rounded bg-primary text-on-primary px-2.5 py-1 font-label text-[11px] font-semibold cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openPartnerZoneEditor(pz)}
                        className={`w-full rounded-md px-3 py-1.5 font-label text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          pz.assigned
                            ? 'bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container'
                            : 'bg-accent text-white hover:opacity-95'
                        }`}
                      >
                        {!pz.assigned
                          ? 'Assign Zone'
                          : pz.busy
                            ? 'Edit Partner KM'
                            : 'Transfer Zone'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <section className="lg:col-span-5 rounded-lg bg-surface-container-low border border-outline-variant overflow-hidden flex flex-col">
          <div className="p-4 border-b border-outline-variant flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-[16px] font-bold text-on-surface">
                Interactive Coverage Map
              </h2>
              <p className="font-body text-[12px] text-on-surface-variant">
                Live Sharjah &amp; Ajman KM zone visualization
              </p>
            </div>
            <span className="rounded-full bg-primary-container text-on-primary-container px-2.5 py-0.5 font-mono text-[11px] font-semibold">
              Live Zones
            </span>
          </div>

          <div className="relative h-72 sm:h-80 w-full bg-surface-container overflow-hidden">
            <HsResilientImage
              src={COVERAGE_MAP_IMAGE}
              alt="Sharjah and Ajman service area coverage map"
              className="w-full h-full object-cover"
              fallbackIcon="map"
            />
            <div className="absolute inset-0 bg-primary/10 pointer-events-none" />

            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-52 h-52 rounded-full border-2 border-dashed border-primary/70 bg-primary/10 flex items-start justify-center pt-2 pointer-events-none">
              <span className="rounded bg-surface-container-low/95 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary border border-outline-variant">
                15 KM · Muwaileh
              </span>
            </div>

            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 border-accent bg-accent/15 flex items-center justify-center pointer-events-none">
              <span className="rounded bg-accent text-white px-2 py-0.5 font-mono text-[10px] font-semibold">
                5 KM · Al Majaz
              </span>
            </div>

            <div className="absolute top-3 left-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-surface-container-low/95 border border-outline-variant px-2.5 py-1 font-label text-[11px] font-semibold text-success shadow-xs">
                12 Available
              </span>
              <span className="rounded-full bg-surface-container-low/95 border border-outline-variant px-2.5 py-1 font-label text-[11px] font-semibold text-warning shadow-xs">
                4 Busy
              </span>
            </div>

            <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-md bg-error-container text-on-error-container px-2.5 py-1 font-label text-[11px] font-semibold">
                0 Partners: Al Hamriyah
              </span>
              <span className="rounded-md bg-surface-container-low/95 border border-outline-variant px-2.5 py-1 font-mono text-[11px] text-on-surface tabular-nums">
                25.3463° N, 55.4209° E
              </span>
            </div>
          </div>

          <div className="p-4 bg-surface flex flex-col gap-2">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-label font-semibold text-on-surface">
                Active Geofence Mode
              </span>
              <span className="font-mono font-semibold text-primary">
                {strictAreaOnly
                  ? 'Strict Area Boundary'
                  : 'Expanded Cross-Area'}
              </span>
            </div>
            <p className="font-body text-[12px] text-on-surface-variant leading-[18px]">
              Customers booking within Al Majaz (5 KM) or Al Nahda (10 KM) are
              matched exclusively with zone-assigned Smart Partners unless
              cross-area dispatch is enabled.
            </p>
          </div>
        </section>
      </div>

      <section className="rounded-lg bg-surface-container-low border border-outline-variant overflow-hidden">
        <div className="p-4 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[16px] font-bold text-on-surface">
              195 Countries Database (ISO 3166 &amp; ISO 4217)
            </h2>
            <p className="font-body text-[12px] text-on-surface-variant">
              Search markets, inspect FX rates against USD, and toggle live
              launch status.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <span
                className="material-symbols-outlined text-[18px] text-outline absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="Search country, ISO, currency..."
                className="rounded-md bg-surface border border-outline-variant pl-9 pr-3 py-1.5 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary w-64"
              />
            </div>

            <span className="rounded-md bg-surface-container px-3 py-1.5 font-mono text-[12px] font-semibold text-on-surface whitespace-nowrap">
              Base Currency: USD
            </span>

            <button
              type="button"
              onClick={() => setShowAddCountryModal(true)}
              className="rounded-md bg-primary text-on-primary px-3 py-1.5 font-label text-[12px] font-semibold hover:bg-on-primary-container whitespace-nowrap cursor-pointer"
            >
              + Add Country
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant bg-surface">
                <th className="py-3 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant">
                  Country
                </th>
                <th className="py-3 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant">
                  ISO Code
                </th>
                <th className="py-3 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant">
                  Calling
                </th>
                <th className="py-3 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant">
                  Currency (ISO 4217)
                </th>
                <th className="py-3 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant text-right">
                  FX Rate
                </th>
                <th className="py-3 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant text-right">
                  Commission
                </th>
                <th className="py-3 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant">
                  Status
                </th>
                <th className="py-3 px-4 font-label text-[11px] font-semibold uppercase tracking-[0.25px] text-on-surface-variant text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filteredCountries.map((c) => {
                const isLive = c.status === 'Live';
                return (
                  <tr key={c.id} className="hover:bg-surface/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center justify-center w-8 h-6 rounded-sm bg-surface-container text-[15px]">
                          {c.flag}
                        </span>
                        <span className="font-title text-[13px] font-semibold text-on-surface whitespace-nowrap">
                          {c.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] text-on-surface-variant tabular-nums whitespace-nowrap">
                      {c.isoCode} / {c.iso3}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] text-on-surface tabular-nums">
                      {c.phoneCode}
                    </td>
                    <td className="py-3 px-4 font-body text-[13px] text-on-surface whitespace-nowrap">
                      <span className="font-mono font-semibold text-primary">
                        {c.currency}
                      </span>{' '}
                      <span className="text-on-surface-variant">
                        ({c.currencyName})
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[12px] text-on-surface tabular-nums whitespace-nowrap">
                      1 USD ={' '}
                      {c.fxRatePerUsd.toFixed(c.fxRatePerUsd >= 10 ? 2 : 4)}{' '}
                      {c.currency}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[12px] font-semibold text-primary tabular-nums">
                      {c.commissionPercent}%
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-label text-[11px] font-semibold whitespace-nowrap ${
                          c.status === 'Live'
                            ? 'bg-success-container text-on-success-container'
                            : c.status === 'Paused'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCountryStatus(c.id, isLive ? 'Paused' : 'Live')
                        }
                        className={`rounded-md px-3 py-1 font-label text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          isLive
                            ? 'border border-outline-variant bg-surface text-on-surface hover:bg-surface-container'
                            : 'bg-primary text-on-primary hover:bg-on-primary-container'
                        }`}
                      >
                        {isLive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {showAddAreaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50">
          <div className="w-full max-w-md rounded-lg bg-surface-container-low border border-outline-variant p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[18px] font-bold text-on-surface">
                Add Service Area &amp; KM Radius
              </h3>
              <button
                type="button"
                onClick={() => setShowAddAreaModal(false)}
                className="p-1 rounded-md text-outline hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <form onSubmit={handleCreateArea} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Area / Zone Name *
                </span>
                <input
                  type="text"
                  required
                  value={newAreaName}
                  onChange={(e) => setNewAreaName(e.target.value)}
                  placeholder="e.g. Al Khan"
                  className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface focus:outline-none focus:border-primary"
                />
              </label>

              <div className="grid grid-cols-3 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    City
                  </span>
                  <select
                    value={newAreaCity}
                    onChange={(e) => setNewAreaCity(e.target.value)}
                    className="rounded-md bg-surface border border-outline-variant px-2.5 py-2 font-body text-[13px] text-on-surface"
                  >
                    <option value="Sharjah">Sharjah</option>
                    <option value="Ajman">Ajman</option>
                    <option value="Dubai">Dubai</option>
                    <option value="Abu Dhabi">Abu Dhabi</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    KM Limit
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={newAreaKm}
                    onChange={(e) => setNewAreaKm(e.target.value)}
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Partners
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={newAreaPartners}
                    onChange={(e) => setNewAreaPartners(e.target.value)}
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] tabular-nums"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddAreaModal(false)}
                  className="rounded-md border border-outline-variant px-4 py-2 font-label text-[13px] font-semibold text-on-surface cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-accent text-white px-4 py-2 font-label text-[13px] font-semibold cursor-pointer"
                >
                  Save Zone
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddCountryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50">
          <div className="w-full max-w-md rounded-lg bg-surface-container-low border border-outline-variant p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[18px] font-bold text-on-surface">
                Add Expansion Country
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCountryModal(false)}
                className="p-1 rounded-md text-outline hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <form onSubmit={handleCreateCountry} className="flex flex-col gap-3">
              <div className="grid grid-cols-4 gap-2.5">
                <label className="col-span-3 flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Country Name *
                  </span>
                  <input
                    type="text"
                    required
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    placeholder="Jordan"
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Flag
                  </span>
                  <input
                    type="text"
                    value={cFlag}
                    onChange={(e) => setCFlag(e.target.value)}
                    className="rounded-md bg-surface border border-outline-variant px-2 py-2 text-center"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    ISO2 *
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={2}
                    value={cIso2}
                    onChange={(e) => setCIso2(e.target.value)}
                    placeholder="JO"
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] uppercase"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    ISO3
                  </span>
                  <input
                    type="text"
                    maxLength={3}
                    value={cIso3}
                    onChange={(e) => setCIso3(e.target.value)}
                    placeholder="JOR"
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] uppercase"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Calling *
                  </span>
                  <input
                    type="text"
                    required
                    value={cDial}
                    onChange={(e) => setCDial(e.target.value)}
                    placeholder="+962"
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Currency *
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={3}
                    value={cCurrency}
                    onChange={(e) => setCCurrency(e.target.value)}
                    placeholder="JOD"
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] uppercase"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    FX / USD
                  </span>
                  <input
                    type="number"
                    step="0.0001"
                    value={cFx}
                    onChange={(e) => setCFx(e.target.value)}
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Comm %
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={cComm}
                    onChange={(e) => setCComm(e.target.value)}
                    className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-mono text-[13px] tabular-nums"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Currency Name
                </span>
                <input
                  type="text"
                  value={cCurrencyName}
                  onChange={(e) => setCCurrencyName(e.target.value)}
                  placeholder="Jordanian Dinar"
                  className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-body text-[13px]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCountryModal(false)}
                  className="rounded-md border border-outline-variant px-4 py-2 font-label text-[13px] font-semibold text-on-surface cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-primary text-on-primary px-4 py-2 font-label text-[13px] font-semibold cursor-pointer"
                >
                  Add Country
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
