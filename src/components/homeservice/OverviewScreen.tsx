import { useState } from 'react';
import { BannerCarouselPreview } from './BannerCarouselPreview';
import type {
  AdBanner,
  AppealItem,
  BookingItem,
  CountryItem,
  PartnerApplication,
  ScreenId,
  SmartPartner,
} from './types';

const REGION_METRICS: Record<
  string,
  { bookings: string; partners: string; volume: string; commission: string }
> = {
  UAE: {
    bookings: '4,820',
    partners: '284',
    volume: 'AED 612K',
    commission: 'AED 91.8K',
  },
  KSA: {
    bookings: '3,110',
    partners: '186',
    volume: 'SAR 420K',
    commission: 'SAR 63.0K',
  },
  UK: {
    bookings: '1,290',
    partners: '94',
    volume: 'GBP 184K',
    commission: 'GBP 27.6K',
  },
  US: {
    bookings: '2,450',
    partners: '162',
    volume: 'USD 318K',
    commission: 'USD 47.7K',
  },
};

const SERVICE_COMMISSIONS = [
  {
    name: '01 · Cleaning Services (20)',
    pricing: 'Hourly · AED 35/hr',
    commission: '15%',
    status: 'Active',
  },
  {
    name: '02 · AC Services (10)',
    pricing: 'Fixed · From AED 99',
    commission: '18%',
    status: 'Active',
  },
  {
    name: '03 · Plumbing Services (15)',
    pricing: 'Per Visit + Quote',
    commission: '15%',
    status: 'Active',
  },
  {
    name: '04 · Electrical Services (12)',
    pricing: 'Inspection + Quote',
    commission: '15%',
    status: 'Active',
  },
  {
    name: '05 · Painting & Decor (12)',
    pricing: 'Custom Quotation',
    commission: '12%',
    status: 'Active',
  },
  {
    name: '06 · Carpentry & Renovation',
    pricing: 'Fixed + Material',
    commission: '15%',
    status: 'Active',
  },
  {
    name: '07 · Plaster & Wall Work',
    pricing: 'Per Sq Ft / Per Room',
    commission: '15%',
    status: 'Active',
  },
];

interface OverviewScreenProps {
  ads: AdBanner[];
  bookings: BookingItem[];
  applications: PartnerApplication[];
  appeals: AppealItem[];
  partners: SmartPartner[];
  countries: CountryItem[];
  onNavigate: (section: ScreenId) => void;
  onJumpToServiceBookings: (service: string) => void;
  onManualAssignQueue: () => void;
}

export function OverviewScreen({
  ads,
  bookings,
  applications,
  appeals,
  partners,
  countries,
  onNavigate,
  onJumpToServiceBookings,
  onManualAssignQueue,
}: OverviewScreenProps) {
  const [reportPeriod, setReportPeriod] = useState('Daily');
  const [region, setRegion] = useState('UAE');
  const [countrySearch, setCountrySearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('All 195 Countries');
  const [autoAssign, setAutoAssign] = useState(true);
  const [ajmanAssigned, setAjmanAssigned] = useState(false);

  const pendingCount = applications.filter(
    (a) => a.status === 'Pending Review',
  ).length;
  const openAppealsCount = appeals.filter((a) => a.status === 'Open').length;
  const urgentCount = bookings.filter(
    (b) => b.urgent && b.status !== 'Completed' && b.status !== 'Cancelled',
  ).length;
  const metrics = REGION_METRICS[region];

  const filteredCountries = countries.filter((c) => {
    const q = countrySearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.currency.toLowerCase().includes(q) ||
      c.phoneCode.includes(q);
    const matchesStatus =
      countryFilter === 'All 195 Countries'
        ? true
        : countryFilter === 'Active Services Only'
          ? c.status === 'Live'
          : c.status !== 'Live';
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[36px] tracking-[-0.25px] font-bold text-on-surface">
            Global Admin Dashboard
          </h1>
          <p className="font-body text-[14px] leading-[20px] text-on-surface-variant">
            Centralized control for Smart Choice Home services, pricing,
            commissions, emergency dispatch, and multi-country operations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Report Period"
            value={reportPeriod}
            onChange={(e) => setReportPeriod(e.target.value)}
            className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-label text-[12px] font-semibold text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="Daily">Report: Daily</option>
            <option value="Weekly">Report: Weekly</option>
            <option value="Monthly">Report: Monthly</option>
          </select>

          <select
            aria-label="Country and Currency"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-label text-[12px] font-semibold text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="UAE">🇦🇪 UAE · AED · EN/AR</option>
            <option value="KSA">🇸🇦 Saudi Arabia · SAR · AR/EN</option>
            <option value="UK">🇬🇧 United Kingdom · GBP · EN</option>
            <option value="US">🇺🇸 United States · USD · EN/ES</option>
          </select>

          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-accent text-on-accent px-4 py-2.5 font-label text-[14px] font-semibold hover:bg-accent-container hover:text-on-accent-container transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              emergency
            </span>
            <span className="tabular-nums">
              Emergency Dispatch ({Math.max(urgentCount, 4)})
            </span>
          </button>
        </div>
      </header>

      <section
        aria-label="Platform metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Total Bookings ({reportPeriod})
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-primary tabular-nums">
            {metrics.bookings}
          </p>
        </article>
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Active Smart Partners
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-on-surface tabular-nums">
            {region === 'UAE'
              ? 284 + Math.max(0, partners.length - 6)
              : metrics.partners}
          </p>
        </article>
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Gross Volume
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-primary tabular-nums">
            {metrics.volume}
          </p>
        </article>
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Platform Commission
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-accent tabular-nums">
            {metrics.commission}
          </p>
        </article>
      </section>

      <section
        aria-label="Live online and offline monitoring"
        className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-headline text-[18px] font-bold text-on-surface">
            Live Online &amp; Offline Monitoring
          </h2>
          <span className="font-label text-[11px] font-semibold text-primary">
            Real-Time Sync · Centralized DB
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="rounded-md bg-surface p-2.5 border border-outline-variant">
            <span className="font-body text-[12px] text-on-surface-variant">
              Customers Online
            </span>
            <p className="font-headline text-[18px] font-bold text-success tabular-nums">
              1,420
            </p>
          </div>
          <div className="rounded-md bg-surface p-2.5 border border-outline-variant">
            <span className="font-body text-[12px] text-on-surface-variant">
              Customers Offline
            </span>
            <p className="font-headline text-[18px] font-bold text-on-surface-variant tabular-nums">
              8,910
            </p>
          </div>
          <div className="rounded-md bg-surface p-2.5 border border-outline-variant">
            <span className="font-body text-[12px] text-on-surface-variant">
              Partners Online
            </span>
            <p className="font-headline text-[18px] font-bold text-primary tabular-nums">
              {284 + Math.max(0, partners.length - 6)}
            </p>
          </div>
          <div className="rounded-md bg-surface p-2.5 border border-outline-variant">
            <span className="font-body text-[12px] text-on-surface-variant">
              Working / Travelling
            </span>
            <p className="font-headline text-[18px] font-bold text-accent tabular-nums">
              54 / 26
            </p>
          </div>
          <div className="rounded-md bg-surface p-2.5 border border-outline-variant">
            <span className="font-body text-[12px] text-on-surface-variant">
              Partners Offline
            </span>
            <p className="font-headline text-[18px] font-bold text-on-surface-variant tabular-nums">
              118
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('applications')}
            className="rounded-md bg-surface p-2.5 border border-outline-variant text-left hover:border-primary transition-colors cursor-pointer"
          >
            <span className="font-body text-[12px] text-on-surface-variant">
              Pending / Appeals
            </span>
            <p className="font-headline text-[18px] font-bold text-warning tabular-nums">
              {pendingCount} / {openAppealsCount}
            </p>
          </button>
        </div>
      </section>

      <section
        aria-label="Global Country Monitoring"
        className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[18px] font-bold text-on-surface">
              Global Country Monitoring
            </h2>
            <p className="font-body text-[12px] text-on-surface-variant">
              All 195 countries · Live customers, Smart Partners, bookings,
              revenue &amp; commissions by country flag.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={countrySearch}
              onChange={(e) => setCountrySearch(e.target.value)}
              placeholder="Search name, ID, mobile, email, country..."
              className="rounded-md bg-surface border border-outline-variant px-3 py-1.5 font-body text-[12px] text-on-surface w-64 focus:outline-none focus:border-primary"
            />
            <select
              aria-label="Filter by status"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="rounded-md bg-surface border border-outline-variant px-2.5 py-1.5 font-label text-[11px] font-semibold text-on-surface focus:outline-none focus:border-primary"
            >
              <option>All 195 Countries</option>
              <option>Active Services Only</option>
              <option>Uncovered Areas Alert</option>
            </select>
          </div>
        </div>

        <div className="w-full overflow-x-auto rounded-lg bg-surface border border-outline-variant">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container border-b border-outline-variant">
              <tr>
                <th className="px-3 py-2.5 font-label text-[12px] font-semibold text-on-surface-variant">
                  Country &amp; Flag
                </th>
                <th className="px-3 py-2.5 font-label text-[12px] font-semibold text-on-surface-variant">
                  Customers (On/Off)
                </th>
                <th className="px-3 py-2.5 font-label text-[12px] font-semibold text-on-surface-variant">
                  Partners (Appr/Pend/Rej)
                </th>
                <th className="px-3 py-2.5 font-label text-[12px] font-semibold text-on-surface-variant">
                  Bookings (Act/Comp/Canc)
                </th>
                <th className="px-3 py-2.5 font-label text-[12px] font-semibold text-on-surface-variant">
                  Revenue &amp; Comm
                </th>
                <th className="px-3 py-2.5 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filteredCountries.map((c) => {
                const offlineCount = Math.max(
                  0,
                  c.customersTotal - c.customersOnline,
                );
                return (
                  <tr
                    key={c.id}
                    onClick={() => onNavigate('countries')}
                    className="hover:bg-surface-container-low cursor-pointer transition-colors"
                  >
                    <td className="px-3 py-2.5">
                      <span className="font-label text-[12px] font-semibold text-on-surface whitespace-nowrap">
                        {c.flag} {c.name} ({c.phoneCode}) · {c.currency}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[13px] tabular-nums text-on-surface whitespace-nowrap">
                      {c.customersTotal.toLocaleString()} (
                      <span className="text-success">{c.customersOnline}</span> /{' '}
                      {offlineCount.toLocaleString()})
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[13px] tabular-nums text-on-surface whitespace-nowrap">
                      {c.activePartners} / {c.pendingPartners} /{' '}
                      {c.rejectedPartners}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[13px] tabular-nums text-on-surface whitespace-nowrap">
                      {c.bookingsActive} / {c.bookingsCompleted.toLocaleString()}{' '}
                      / {c.bookingsCancelled}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[13px] tabular-nums text-primary whitespace-nowrap">
                      {c.revenueLabel} · {c.commissionPercent}%
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-[11px] font-semibold ${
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
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Service category and commission control"
          className="lg:col-span-7 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[18px] font-bold text-on-surface">
              Categories, Pricing &amp; Commissions
            </h2>
            <span className="font-label text-[11px] font-semibold text-primary">
              12 Core + 20 Specialized
            </span>
          </div>

          <div className="w-full overflow-x-auto rounded-lg bg-surface-container-low border border-outline-variant">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container border-b border-outline-variant">
                <tr>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Category
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Pricing Model
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Commission
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {SERVICE_COMMISSIONS.map((cat) => (
                  <tr key={cat.name} className="hover:bg-surface">
                    <td className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface">
                      {cat.name}
                    </td>
                    <td className="px-3 py-3 font-body text-[12px] text-on-surface-variant">
                      {cat.pricing}
                    </td>
                    <td className="px-3 py-3 font-mono text-[13px] font-medium text-primary tabular-nums">
                      {cat.commission}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <span className="inline-flex px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[11px] font-semibold">
                        {cat.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <BannerCarouselPreview
            ads={ads}
            onSelectService={onJumpToServiceBookings}
          />
        </section>

        <section
          aria-label="Live bookings and packages"
          className="lg:col-span-5 flex flex-col gap-4"
        >
          <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-[18px] font-bold text-on-surface">
                Live Booking Queue
              </h2>
              <button
                type="button"
                onClick={() => setAutoAssign((prev) => !prev)}
                className="px-2.5 py-1 rounded-full bg-accent-container text-on-accent-container font-label text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                {autoAssign ? 'Auto-Assign: ON' : 'Auto-Assign: OFF'}
              </button>
            </div>
            <p className="font-body text-[12px] text-on-surface-variant">
              Strict Country, City, Area &amp; KM Radius matching active.
              Outside-area partners blocked unless enabled by Main Admin.
            </p>

            <div className="flex flex-col gap-2.5">
              <article className="rounded-md bg-surface p-3 border border-outline-variant flex items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Water Leakage · Sharjah · Al Majaz (5 KM)
                  </span>
                  <span className="font-body text-[12px] text-on-surface-variant">
                    4 Eligible Partners in Zone · GPS Verified
                  </span>
                </div>
                <span className="inline-flex px-2 py-0.5 rounded-full bg-accent-container text-on-accent-container font-label text-[11px] font-semibold shrink-0">
                  Urgent
                </span>
              </article>

              <article className="rounded-md bg-surface p-3 border border-outline-variant flex items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    AC Cleaning · Ajman · Al Jurf (25 KM)
                  </span>
                  <span className="font-body text-[12px] text-on-surface-variant">
                    Tariq Al-Mansoor · Cash (AED 99)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAjmanAssigned(true);
                    onManualAssignQueue();
                  }}
                  className={`inline-flex px-2.5 py-1 rounded-md font-label text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    ajmanAssigned
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-primary text-on-primary hover:bg-on-primary-container'
                  }`}
                >
                  {ajmanAssigned ? 'Assigned' : 'Manual Assign'}
                </button>
              </article>

              <article className="rounded-md bg-surface p-3 border border-outline-variant flex items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    Deep Cleaning · Sharjah · Al Nahda (10 KM)
                  </span>
                  <span className="font-body text-[12px] text-on-surface-variant">
                    Amina Hassan · 20% Commission · Card
                  </span>
                </div>
                <span className="inline-flex px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[11px] font-semibold shrink-0">
                  Matched
                </span>
              </article>
            </div>
          </div>

          <div className="rounded-lg bg-primary text-on-primary p-4 flex flex-col gap-2">
            <span className="font-label text-[11px] font-semibold tracking-[0.25px] text-primary-container">
              MULTI-PAYMENT GATEWAY
            </span>
            <h3 className="font-headline text-[18px] font-bold text-on-primary">
              Cash, Cards, Bank &amp; Mobile Money
            </h3>
            <p className="font-body text-[12px] text-primary-container">
              Commissions calculate automatically per category and partner tier
              across UAE, KSA, UK, and US.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('payouts')}
                className="rounded-md bg-white text-primary px-3 py-1.5 font-label text-[12px] font-semibold hover:bg-primary-container transition-colors cursor-pointer"
              >
                Open Financial Controls
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
