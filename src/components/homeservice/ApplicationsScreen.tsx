import { useState } from 'react';
import { HsResilientImage } from './HsResilientImage';
import type {
  ActivityLogItem,
  AppealItem,
  BookingItem,
  CustomerRecord,
  PartnerApplication,
} from './types';

interface ApplicationsScreenProps {
  applications: PartnerApplication[];
  appeals: AppealItem[];
  customers: CustomerRecord[];
  bookings: BookingItem[];
  activityEvents: ActivityLogItem[];
  activePartnersCount: number;
  onApprovePartner: (appId: number) => void;
  onRejectPartner: (appId: number, reason: string) => void;
  onUpdateAppeal: (appealId: string, status: string) => void;
}

export function ApplicationsScreen({
  applications,
  appeals,
  customers,
  bookings,
  activityEvents,
  activePartnersCount,
  onApprovePartner,
  onRejectPartner,
  onUpdateAppeal,
}: ApplicationsScreenProps) {
  const [activeTab, setActiveTab] = useState<
    'partners' | 'customers' | 'activity'
  >('partners');
  const [searchQuery, setSearchQuery] = useState('');
  const [mandatoryReason, setMandatoryReason] = useState('');
  const [activityPeriod, setActivityPeriod] = useState('Report: Daily');
  const [expandedCustomerId, setExpandedCustomerId] = useState<string | null>(
    null,
  );
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    url?: string;
  } | null>(null);

  const pendingCount = applications.filter(
    (a) => a.status === 'Pending Review',
  ).length;
  const approvedTodayCount =
    11 +
    applications.filter((a) => a.status === 'Approved · Login Active').length;
  const openAppealsCount = appeals.filter((a) => a.status === 'Open').length;

  const q = searchQuery.trim().toLowerCase();

  const filteredApplications = applications.filter((app) => {
    if (!q) return true;
    return (
      app.fullName.toLowerCase().includes(q) ||
      app.phone.toLowerCase().includes(q) ||
      app.category.toLowerCase().includes(q) ||
      app.emiratesId.toLowerCase().includes(q) ||
      app.bankName.toLowerCase().includes(q) ||
      app.city.toLowerCase().includes(q) ||
      app.country.toLowerCase().includes(q)
    );
  });

  const filteredCustomers = customers.filter((c) => {
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      (c.email ?? '').toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q) ||
      c.countryPhoneCode.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[36px] tracking-[-0.25px] font-bold text-on-surface">
            Customers, Partners &amp; Verification
          </h1>
          <p className="font-body text-[14px] leading-[20px] text-on-surface-variant">
            Verify Smart Professionals, inspect customer &amp; partner
            documents, manage appeals, and audit live activity timestamps across
            195 countries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, ID, mobile, email, country..."
            className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[12px] text-on-surface w-64 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
          />
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent-container text-on-accent-container font-label text-[12px] font-semibold">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              call
            </span>
            <span>24h Verification</span>
          </span>
        </div>
      </header>

      <section
        aria-label="Verification metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Pending Review
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-warning tabular-nums">
            {pendingCount}
          </p>
        </article>
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Approved Today
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-success tabular-nums">
            {approvedTodayCount}
          </p>
        </article>
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Active Partners
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-primary tabular-nums">
            {278 + activePartnersCount}
          </p>
        </article>
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Pending Appeals
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-accent tabular-nums">
            {openAppealsCount}
          </p>
        </article>
      </section>

      <div
        role="tablist"
        aria-label="Verification and monitoring tabs"
        className="flex flex-wrap items-center gap-2 border-b border-outline-variant pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'partners'}
          onClick={() => setActiveTab('partners')}
          className={`px-4 py-2 rounded-md font-label text-[12px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'partners'
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
          }`}
        >
          Smart Professionals &amp; Appeals
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'customers'}
          onClick={() => setActiveTab('customers')}
          className={`px-4 py-2 rounded-md font-label text-[12px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'customers'
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
          }`}
        >
          Customers &amp; Service Photos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'activity'}
          onClick={() => setActiveTab('activity')}
          className={`px-4 py-2 rounded-md font-label text-[12px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'activity'
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
          }`}
        >
          Activity &amp; Timing History
        </button>
      </div>

      {activeTab === 'partners' && (
        <section
          aria-label="New Smart Professionals Queue"
          className="flex flex-col gap-4"
        >
          <div className="w-full overflow-x-auto rounded-lg bg-surface-container-low border border-outline-variant">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container border-b border-outline-variant">
                <tr>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Partner
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Category
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    ID
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Bank / IBAN
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Status
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredApplications.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center">
                      <p className="font-title text-[15px] font-semibold text-on-surface">
                        No professionals match &ldquo;{searchQuery}&rdquo;
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredApplications.map((app) => (
                    <tr
                      key={app.id}
                      className="hover:bg-surface transition-colors"
                    >
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-2.5">
                          {app.avatarUrl ? (
                            <HsResilientImage
                              src={app.avatarUrl}
                              alt={app.fullName}
                              className="w-10 h-10 rounded-full object-cover shrink-0"
                              fallbackIcon="person"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-[12px] font-semibold shrink-0">
                              {app.initials}
                            </div>
                          )}
                          <div className="flex flex-col">
                            <span className="font-title text-[16px] leading-[22px] font-semibold text-on-surface">
                              {app.isCompany && app.companyName
                                ? `${app.companyName} (${app.fullName})`
                                : app.fullName}
                            </span>
                            <span className="font-body text-[12px] text-on-surface-variant tabular-nums">
                              {app.phone}
                              {app.isCompany && app.teamMembers?.length
                                ? ` · ${app.teamMembers.length} Staff`
                                : ''}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex flex-col">
                          <span className="font-label text-[12px] font-semibold text-on-surface">
                            {app.category}
                          </span>
                          <span className="font-body text-[12px] text-on-surface-variant tabular-nums">
                            {app.experienceYears} Years Exp.
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex flex-col gap-1.5">
                          <span className="font-mono text-[13px] text-on-surface tabular-nums">
                            {app.emiratesId}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: `${app.fullName} — National ID`,
                                  url: app.emiratesIdDocUrl,
                                })
                              }
                              className="cursor-pointer rounded-sm overflow-hidden border border-outline-variant hover:border-primary"
                              title="Inspect National ID"
                            >
                              <HsResilientImage
                                src={app.emiratesIdDocUrl}
                                alt={`${app.fullName} National ID`}
                                className="w-10 h-6 object-cover"
                                fallbackIcon="badge"
                              />
                            </button>
                            {app.workPhotoUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    title: `${app.fullName} — Work Photo`,
                                    url: app.workPhotoUrl,
                                  })
                                }
                                className="cursor-pointer rounded-sm overflow-hidden border border-outline-variant hover:border-primary"
                                title="Inspect Work Photo"
                              >
                                <HsResilientImage
                                  src={app.workPhotoUrl}
                                  alt={`${app.fullName} Work Photo`}
                                  className="w-10 h-6 object-cover"
                                  fallbackIcon="photo_camera"
                                />
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex flex-col">
                          <span className="font-label text-[12px] font-semibold text-on-surface">
                            {app.bankName}
                          </span>
                          <span className="font-mono text-[13px] text-on-surface-variant tabular-nums">
                            {app.ibanMask}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        {app.status === 'Pending Review' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-[11px] font-semibold whitespace-nowrap">
                            Pending Review
                          </span>
                        )}
                        {app.status === 'Approved · Login Active' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-[11px] font-semibold whitespace-nowrap">
                            Approved · Login Active
                          </span>
                        )}
                        {app.status === 'Rejected' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label text-[11px] font-semibold">
                            Rejected: {app.rejectionReason}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        {app.status === 'Pending Review' ? (
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => onApprovePartner(app.id)}
                              className="rounded-md bg-success text-on-success px-3 py-1.5 font-label text-[12px] font-semibold hover:opacity-90 cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const reason =
                                  mandatoryReason.trim() ||
                                  'Incomplete ID / Certificate';
                                onRejectPartner(app.id, reason);
                              }}
                              className="rounded-md bg-error-container text-on-error-container px-3 py-1.5 font-label text-[12px] font-semibold hover:bg-error hover:text-on-error cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        ) : app.status === 'Approved · Login Active' ? (
                          <span className="font-label text-[11px] font-semibold text-success inline-flex items-center gap-1 whitespace-nowrap">
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              verified
                            </span>
                            Can Get Jobs
                          </span>
                        ) : (
                          <span className="font-label text-[11px] font-semibold text-error">
                            Declined (Notified)
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-[18px] font-bold text-on-surface">
                  Appeals, Corrections &amp; Account Controls
                </h2>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Mandatory rejection reason required. Partners can appeal with
                  updated ID, Passport, Licence, or Business documents.
                </p>
              </div>
              <input
                type="text"
                value={mandatoryReason}
                onChange={(e) => setMandatoryReason(e.target.value)}
                placeholder="Mandatory rejection / correction reason..."
                className="rounded-md bg-surface border border-outline-variant px-3 py-1.5 font-body text-[12px] text-on-surface w-64 focus:outline-none focus:border-primary"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {appeals.map((appeal) => (
                <article
                  key={appeal.id}
                  className="rounded-md bg-surface p-3 border border-outline-variant flex items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-label text-[12px] font-semibold text-on-surface">
                      {appeal.flag} {appeal.partnerName} · {appeal.trade} ·{' '}
                      {appeal.city}
                    </span>
                    <span className="font-body text-[12px] text-on-surface-variant">
                      {appeal.summary}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {appeal.status === 'Open' ? (
                      appeal.id === 'AP-104' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onUpdateAppeal(appeal.id, 'Approved')}
                            className="rounded bg-success text-on-success px-2.5 py-1 font-label text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Approve Appeal
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateAppeal(appeal.id, 'Rejected')}
                            className="rounded bg-error-container text-on-error-container px-2.5 py-1 font-label text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAppeal(appeal.id, 'Docs Requested')
                            }
                            className="rounded bg-primary-container text-on-primary-container px-2.5 py-1 font-label text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Request Docs
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAppeal(appeal.id, 'Suspended')
                            }
                            className="rounded bg-surface-container text-on-surface px-2.5 py-1 font-label text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Suspend
                          </button>
                        </>
                      )
                    ) : (
                      <span
                        className={`rounded-full px-2.5 py-1 font-label text-[11px] font-semibold ${
                          appeal.status === 'Approved'
                            ? 'bg-success-container text-on-success-container'
                            : appeal.status === 'Rejected'
                              ? 'bg-error-container text-on-error-container'
                              : appeal.status === 'Docs Requested'
                                ? 'bg-primary-container text-on-primary-container'
                                : 'bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        {appeal.status}
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'customers' && (
        <section className="flex flex-col gap-4">
          <div className="w-full overflow-x-auto rounded-lg bg-surface-container-low border border-outline-variant">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container border-b border-outline-variant">
                <tr>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Customer &amp; Contact
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Country, City &amp; Area
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Online &amp; Last Active
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Bookings, Payments &amp; Photos
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredCustomers.map((c) => {
                  const custBookings = bookings.filter((b) =>
                    b.customerName
                      .toLowerCase()
                      .includes(c.name.split(' ')[0].toLowerCase()),
                  );
                  const isExpanded = expandedCustomerId === c.id;
                  return (
                    <tr key={c.id} className="hover:bg-surface align-top">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-label text-[11px] font-semibold shrink-0 ${
                              c.avatarColor === 'primary'
                                ? 'bg-primary text-on-primary'
                                : 'bg-accent text-on-accent'
                            }`}
                          >
                            {c.initials}
                          </div>
                          <div className="flex flex-col">
                            <span className="font-label text-[12px] font-semibold text-on-surface">
                              {c.name} · {c.id}
                            </span>
                            <span className="font-body text-[12px] text-on-surface-variant tabular-nums">
                              {c.phone} · {c.email}
                            </span>
                            {c.address && (
                              <span className="font-body text-[11px] text-outline">
                                {c.address}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-body text-[12px] text-on-surface">
                        <div>
                          {c.flag} {c.countryPhoneCode} · {c.city} · {c.area}
                        </div>
                        <span className="font-label text-[11px] text-primary font-semibold">
                          {c.residencyType || 'Local Resident'}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full font-label text-[11px] font-semibold ${
                            c.online
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-surface-container-high text-on-surface-variant'
                          }`}
                        >
                          {c.lastActiveLabel}
                        </span>
                        <p className="font-body text-[12px] text-on-surface-variant mt-0.5 tabular-nums">
                          {c.registeredAt}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-body text-[12px] text-on-surface-variant tabular-nums">
                        <div className="flex flex-col gap-1.5">
                          <span>
                            {c.bookingsCount} Bookings · {c.totalPaidLabel} ·{' '}
                            {c.disputesCount} Disputes · {c.photosCount} Photos
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCustomerId(isExpanded ? null : c.id)
                            }
                            className="self-start rounded bg-primary-container text-primary px-2 py-0.5 font-label text-[11px] font-semibold cursor-pointer"
                          >
                            {isExpanded
                              ? 'Hide Booking History'
                              : `View Booking History (${custBookings.length})`}
                          </button>
                          {isExpanded && (
                            <div className="mt-1 rounded bg-surface border border-outline-variant p-2 flex flex-col gap-1">
                              {custBookings.length === 0 ? (
                                <span className="text-[11px] text-outline">
                                  No live bookings matched yet.
                                </span>
                              ) : (
                                custBookings.map((b) => (
                                  <div
                                    key={b.id}
                                    className="flex justify-between gap-2 text-[11px] text-on-surface"
                                  >
                                    <span>
                                      {b.id} · {b.service} ({b.status})
                                    </span>
                                    <span className="font-mono font-semibold">
                                      AED {b.amountAed}
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[11px] font-semibold">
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
      )}

      {activeTab === 'activity' && (
        <section className="flex flex-col gap-4">
          <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-[18px] font-bold text-on-surface">
                  Live Activity &amp; Timing History (Local Timezones)
                </h2>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Tracks Registration, Login/Logout, Online/Offline, Booking
                  Received/Accepted/Started/Arrived/Completed, Payment,
                  Cancellation &amp; Approval timestamps.
                </p>
              </div>
              <select
                aria-label="Activity Report Period"
                value={activityPeriod}
                onChange={(e) => setActivityPeriod(e.target.value)}
                className="rounded-md bg-surface border border-outline-variant px-3 py-1.5 font-label text-[11px] font-semibold text-on-surface"
              >
                <option>Report: Daily</option>
                <option>Report: Weekly</option>
                <option>Report: Monthly</option>
              </select>
            </div>

            <div className="divide-y divide-outline-variant rounded-md bg-surface border border-outline-variant px-4">
              {activityEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    {ev.flag} {ev.actor} · {ev.description}
                  </span>
                  <span
                    className={`font-mono text-[13px] tabular-nums ${
                      ev.tone === 'primary'
                        ? 'text-primary'
                        : ev.tone === 'success'
                          ? 'text-success'
                          : 'text-on-surface-variant'
                    }`}
                  >
                    {ev.timestampLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.title}
          className="fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="rounded-lg bg-surface-container-low border border-outline-variant max-w-lg w-full p-4 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-headline text-[16px] font-bold text-on-surface">
                {previewDoc.title}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Close preview"
                className="p-1.5 rounded-md hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <HsResilientImage
              src={previewDoc.url}
              alt={previewDoc.title}
              className="w-full max-h-[65vh] object-contain rounded-md border border-outline-variant bg-surface"
              fallbackIcon="description"
            />
          </div>
        </div>
      )}
    </div>
  );
}
