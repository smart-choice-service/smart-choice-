import { useState } from 'react';
import { getPartnerAccounts } from '../../utils/authStorage';
import { getNewBusinessPromoStatus, sortWithSevenDayTop } from '../../utils/newBusinessPromo';
import {
  type PartnerProfileModalData,
  PartnerProfileWithDocumentsModal,
} from '../admin/PartnerDocumentsSection';
import { HsResilientImage } from './HsResilientImage';
import { PARTNER_AVATARS, TRADE_DEFAULT_PHOTOS } from './initialData';
import {
  SERVICE_CATEGORIES,
  type BookingItem,
  type PartnerAvailability,
  type SmartPartner,
} from './types';

interface PartnersScreenProps {
  partners: SmartPartner[];
  bookings: BookingItem[];
  onChangeAvailability: (partnerId: string, next: PartnerAvailability) => void;
}

export function PartnersScreen({
  partners,
  bookings,
  onChangeAvailability,
}: PartnersScreenProps) {
  const [search, setSearch] = useState('');
  const [tradeFilter, setTradeFilter] = useState('All');
  const [availabilityFilter, setAvailabilityFilter] = useState('All');
  const [expandedPartnerId, setExpandedPartnerId] = useState<string | null>(
    null,
  );
  const [selectedPartnerModal, setSelectedPartnerModal] =
    useState<PartnerProfileModalData | null>(null);

  const openPartnerProfile = (partner: SmartPartner) => {
    const matchedAccount = getPartnerAccounts().find(
      (pt) =>
        pt.id === partner.id ||
        (partner.phone && pt.mobile === partner.phone) ||
        (partner.email && pt.email?.toLowerCase() === partner.email.toLowerCase()),
    );
    const fallbackDocs = [
      ...(partner.emiratesIdDocUrl
        ? [{ id: `${partner.id}-eid`, type: 'ID', frontImageUrl: partner.emiratesIdDocUrl }]
        : []),
      ...(partner.workPhotoUrl
        ? [{ id: `${partner.id}-work`, type: 'Work Photos', frontImageUrl: partner.workPhotoUrl }]
        : []),
    ];
    setSelectedPartnerModal({
      id: matchedAccount?.id || partner.id,
      name: partner.name,
      serviceId: 'homeservices',
      status: partner.availability === 'Suspended' ? 'blocked' : 'approved',
      contactNumber: partner.phone,
      email: partner.email || matchedAccount?.email,
      city: partner.city,
      area: partner.serviceArea,
      photoUrl: partner.avatarUrl,
      roleLabel: `${partner.trade} Partner`,
      registrationProfile: matchedAccount?.registrationProfile,
      providerDocuments: fallbackDocs,
    });
  };

  const filtered = sortWithSevenDayTop(
    partners.filter((p) => {
      const matchesTrade = tradeFilter === 'All' || p.trade === tradeFilter;
      const matchesAvailability =
        availabilityFilter === 'All' || p.availability === availabilityFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.trade.toLowerCase().includes(q);
      return matchesTrade && matchesAvailability && matchesSearch;
    }),
    (p) => p
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[36px] tracking-[-0.25px] font-bold text-on-surface">
            Smart Partners
          </h1>
          <p className="font-body text-[14px] leading-[20px] text-on-surface-variant">
            Verified home-service professionals available for dispatch across
            active cities.
          </p>
        </div>

        <div className="flex items-center gap-3 font-label text-[13px] font-semibold text-on-surface-variant tabular-nums">
          <span>
            {partners.filter((p) => p.availability === 'Online').length} Online
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {partners.filter((p) => p.availability === 'Busy').length} On Job
          </span>
          <span aria-hidden="true">·</span>
          <span>{partners.length} Total</span>
        </div>
      </header>

      <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-container rounded-md">
          {['All', 'Online', 'Busy', 'Suspended'].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setAvailabilityFilter(status)}
              className={`px-3 py-1.5 rounded-sm font-label text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                availabilityFilter === status
                  ? 'bg-surface-container-low text-on-surface shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 flex-1 justify-end">
          <select
            aria-label="Filter by trade"
            value={tradeFilter}
            onChange={(e) => setTradeFilter(e.target.value)}
            className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="All">All Trades</option>
            {SERVICE_CATEGORIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="relative min-w-[220px]">
            <span
              className="material-symbols-outlined text-[18px] text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search partner, city, ID..."
              className="w-full rounded-md bg-surface-container-low border border-outline-variant pl-9 pr-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg bg-surface-container-low border border-outline-variant p-8 text-center">
          <p className="font-title text-[16px] font-semibold text-on-surface">
            No Smart Partners match your filter
          </p>
          <p className="font-body text-[13px] text-on-surface-variant mt-1">
            Try clearing the trade filter or search input.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((partner) => {
            const partnerBookings = bookings.filter((b) =>
              b.partnerName
                ?.toLowerCase()
                .includes(partner.name.split(' ')[0].toLowerCase()),
            );
            const isOpen = expandedPartnerId === partner.id;
            const promo = getNewBusinessPromoStatus(partner);

            return (
              <article
                key={partner.id}
                onClick={() => openPartnerProfile(partner)}
                className={`rounded-lg border p-4 flex flex-col justify-between gap-4 cursor-pointer transition-colors hover:border-primary ${
                  promo.isFeatured
                    ? 'bg-emerald-50/50 border-emerald-400'
                    : 'bg-surface-container-low border-outline-variant'
                }`}
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[12px] font-medium text-icon-blue tabular-nums">
                        {partner.id}
                      </span>
                      {promo.isFeatured && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-extrabold uppercase tracking-wider">
                          {promo.badgeLabel}
                        </span>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-[11px] font-semibold ${
                        partner.availability === 'Online'
                          ? 'bg-success-container text-on-success-container'
                          : partner.availability === 'Busy'
                            ? 'bg-primary-container text-on-primary-container'
                            : 'bg-error-container text-on-error-container'
                      }`}
                    >
                      {partner.availability}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <HsResilientImage
                      src={partner.avatarUrl || PARTNER_AVATARS.tariq}
                      alt={partner.name}
                      className="w-12 h-12 rounded-full object-cover border border-outline-variant shrink-0"
                      fallbackIcon="person"
                    />
                    <div className="min-w-0 flex-1">
                      <h2 className="font-title text-[16px] font-semibold text-on-surface truncate">
                        {partner.name}
                      </h2>
                      <p className="font-body text-[13px] text-on-surface-variant truncate">
                        {partner.trade} · {partner.city}
                      </p>
                      {(partner.email || partner.address) && (
                        <p className="font-body text-[11px] text-outline truncate">
                          {partner.email} · {partner.address}
                        </p>
                      )}
                    </div>
                    {(partner.workPhotoUrl ||
                      TRADE_DEFAULT_PHOTOS[partner.trade]) && (
                      <HsResilientImage
                        src={
                          partner.workPhotoUrl ||
                          TRADE_DEFAULT_PHOTOS[partner.trade]
                        }
                        alt={`${partner.trade} work sample`}
                        className="w-16 h-12 rounded-md object-cover border border-outline-variant shrink-0"
                        fallbackIcon="photo_camera"
                      />
                    )}
                  </div>

                  {(partner.experienceYears || (partner.skills && partner.skills.length > 0) || (partner.equipment && partner.equipment.length > 0)) && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {typeof partner.experienceYears === 'number' && partner.experienceYears > 0 && (
                        <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 font-label text-[10px] font-bold">
                          Exp: {partner.experienceYears} yrs
                        </span>
                      )}
                      {partner.skills?.slice(0, 3).map((sk) => (
                        <span
                          key={sk}
                          className="rounded-full bg-primary-container/60 text-primary px-2 py-0.5 font-label text-[10px] font-semibold"
                        >
                          {sk}
                        </span>
                      ))}
                      {partner.equipment?.slice(0, 3).map((eq) => (
                        <span
                          key={eq}
                          className="rounded-full bg-surface border border-outline-variant text-on-surface-variant px-2 py-0.5 font-label text-[10px] font-medium"
                        >
                          Tool: {eq}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-outline-variant">
                    <div className="flex flex-col">
                      <span className="font-body text-[11px] text-outline">
                        Rating
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-on-surface tabular-nums">
                        {partner.rating.toFixed(1)} / 5
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-body text-[11px] text-outline">
                        Jobs Done
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-on-surface tabular-nums">
                        {partner.completedJobs}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-body text-[11px] text-outline">
                        Wallet
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-on-surface tabular-nums">
                        {partner.walletBalanceAed} AED
                      </span>
                    </div>
                  </div>

                  <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPartnerId(isOpen ? null : partner.id)
                      }
                      className="font-label text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      {isOpen
                        ? 'Hide Booking History'
                        : `Booking History (${partnerBookings.length})`}
                    </button>
                    {isOpen && (
                      <div className="mt-1.5 rounded bg-surface border border-outline-variant p-2 flex flex-col gap-1">
                        {partnerBookings.length === 0 ? (
                          <span className="text-[11px] text-outline">
                            No active assigned bookings yet.
                          </span>
                        ) : (
                          partnerBookings.map((b) => (
                            <div
                              key={b.id}
                              className="flex justify-between gap-2 text-[11px] text-on-surface"
                            >
                              <span>
                                {b.id} · {b.customerName} ({b.status})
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
                </div>

                <footer
                  onClick={(e) => e.stopPropagation()}
                  className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant"
                >
                  <span className="font-mono text-[12px] text-outline tabular-nums">
                    {partner.phone}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openPartnerProfile(partner)}
                      className="rounded-md bg-primary/10 hover:bg-primary/20 border border-primary/30 px-2.5 py-1 font-label text-[11px] font-bold text-primary cursor-pointer"
                    >
                      Profile & Docs
                    </button>
                    <select
                      aria-label={`Change availability for ${partner.name}`}
                      value={partner.availability}
                      onChange={(e) =>
                        onChangeAvailability(
                          partner.id,
                          e.target.value as PartnerAvailability,
                        )
                      }
                      className="rounded-md bg-surface-container border border-outline-variant px-2.5 py-1 font-label text-[12px] font-semibold text-on-surface focus:outline-none focus:border-primary cursor-pointer"
                    >
                      <option value="Online">Online</option>
                      <option value="Busy">Busy</option>
                      <option value="Suspended">Suspended</option>
                    </select>
                  </div>
                </footer>
              </article>
            );
          })}
        </div>
      )}

      <PartnerProfileWithDocumentsModal
        partner={selectedPartnerModal}
        onClose={() => setSelectedPartnerModal(null)}
        canVerify={true}
      />
    </div>
  );
}
