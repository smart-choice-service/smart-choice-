import { useState } from 'react';
import {
  SERVICE_CATEGORIES,
  type BookingItem,
  type BookingStatus,
  type SmartPartner,
} from './types';

const STATUS_FILTERS: Array<'All' | BookingStatus> = [
  'All',
  'Pending',
  'Scheduled',
  'In Progress',
  'Completed',
  'Cancelled',
];

interface BookingsScreenProps {
  bookings: BookingItem[];
  partners: SmartPartner[];
  initialServiceFilter?: string;
  onAssignPartner: (bookingId: string, partnerName: string) => void;
  onUpdateStatus: (bookingId: string, status: BookingStatus, otpCode?: string) => void | boolean;
  onCreateBooking: (
    booking: Omit<BookingItem, 'id'>,
  ) => void;
}

export function BookingsScreen({
  bookings,
  partners,
  initialServiceFilter = 'All',
  onAssignPartner,
  onUpdateStatus,
  onCreateBooking,
}: BookingsScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | BookingStatus>('All');
  const [serviceFilter, setServiceFilter] = useState(initialServiceFilter);
  const [showNewForm, setShowNewForm] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('+971 50 ');
  const [area, setArea] = useState('');
  const [service, setService] = useState('Cleaning');
  const [scheduledDate, setScheduledDate] = useState('2026-11-20');
  const [scheduledTime, setScheduledTime] = useState('15:00');
  const [amountAed, setAmountAed] = useState('180');
  const [promoCode, setPromoCode] = useState('');

  const filteredBookings = bookings.filter((b) => {
    const matchesStatus = statusFilter === 'All' || b.status === statusFilter;
    const matchesService =
      serviceFilter === 'All' || b.service === serviceFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.id.toLowerCase().includes(q) ||
      b.customerName.toLowerCase().includes(q) ||
      b.area.toLowerCase().includes(q) ||
      (b.partnerName ?? '').toLowerCase().includes(q);
    return matchesStatus && matchesService && matchesSearch;
  });

  const activePartners = partners.filter(
    (p) => p.availability !== 'Suspended',
  );

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !area.trim()) return;
    onCreateBooking({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      area: area.trim(),
      service,
      scheduledDate,
      scheduledTime,
      partnerName: null,
      amountAed: Math.max(0, Number(amountAed) || 0),
      promoCode: promoCode.trim().toUpperCase() || null,
      status: 'Pending',
    });
    setCustomerName('');
    setArea('');
    setPromoCode('');
    setShowNewForm(false);
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[36px] tracking-[-0.25px] font-bold text-on-surface">
            Bookings Dispatch
          </h1>
          <p className="font-body text-[14px] leading-[20px] text-on-surface-variant">
            Assign Smart Professionals, track active home service visits, and
            manage schedule status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewForm((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-primary text-on-primary px-4 py-2.5 font-label text-[14px] font-semibold hover:bg-on-primary-container transition-colors whitespace-nowrap cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {showNewForm ? 'close' : 'add_task'}
          </span>
          <span>{showNewForm ? 'Close Form' : 'New Manual Booking'}</span>
        </button>
      </header>

      {showNewForm && (
        <section className="rounded-lg bg-surface-container-low border border-outline-variant p-5">
          <h2 className="font-headline text-[18px] font-bold text-on-surface mb-4">
            Create Dispatch Booking
          </h2>
          <form
            onSubmit={handleCreateSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Customer Name *
              </span>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Tariq Al-Qasimi"
                className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Phone *
              </span>
              <input
                type="text"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-mono text-[13px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Area / Address *
              </span>
              <input
                type="text"
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. Palm Jumeirah, Villa 12"
                className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Service *
              </span>
              <select
                value={service}
                onChange={(e) => setService(e.target.value)}
                className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface focus:outline-none focus:border-primary"
              >
                {SERVICE_CATEGORIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Date *
              </span>
              <input
                type="date"
                required
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Time Slot *
              </span>
              <input
                type="time"
                required
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Amount (AED) *
              </span>
              <input
                type="number"
                min={0}
                required
                value={amountAed}
                onChange={(e) => setAmountAed(e.target.value)}
                className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-mono text-[13px] text-on-surface tabular-nums focus:outline-none focus:border-primary"
              />
            </label>
            <div className="flex items-end gap-2">
              <label className="flex-1 flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Offer Code
                </span>
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="SMART50"
                  className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-mono text-[13px] text-on-surface focus:outline-none focus:border-primary"
                />
              </label>
              <button
                type="submit"
                className="rounded-md bg-primary text-on-primary px-4 py-2 font-label text-[13px] font-semibold hover:bg-on-primary-container whitespace-nowrap cursor-pointer"
              >
                Create
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-container rounded-md">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-sm font-label text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-surface-container-low text-on-surface shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 flex-1 justify-end">
          <select
            aria-label="Filter by service"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
          >
            <option value="All">All Services</option>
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
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search booking, customer, area..."
              className="w-full rounded-md bg-surface-container-low border border-outline-variant pl-9 pr-3 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        </div>
      </div>

      <section className="rounded-lg bg-surface-container-low border border-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant bg-surface">
                <th className="py-3 px-4 font-label text-[12px] font-semibold text-on-surface-variant">
                  Booking
                </th>
                <th className="py-3 px-4 font-label text-[12px] font-semibold text-on-surface-variant">
                  Customer &amp; Location
                </th>
                <th className="py-3 px-4 font-label text-[12px] font-semibold text-on-surface-variant">
                  Service &amp; Slot
                </th>
                <th className="py-3 px-4 font-label text-[12px] font-semibold text-on-surface-variant">
                  Assigned Partner
                </th>
                <th className="py-3 px-4 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                  Total
                </th>
                <th className="py-3 px-4 font-label text-[12px] font-semibold text-on-surface-variant">
                  Status
                </th>
                <th className="py-3 px-4 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center">
                    <p className="font-title text-[15px] font-semibold text-on-surface">
                      No bookings match these filters
                    </p>
                    <p className="font-body text-[13px] text-on-surface-variant mt-1">
                      Adjust the status tabs, service dropdown, or search query.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredBookings.map((booking) => (
                  <tr key={booking.id} className="hover:bg-surface/70">
                    <td className="py-3 px-4 align-top">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-[13px] font-medium text-icon-blue tabular-nums">
                          {booking.id}
                        </span>
                        {booking.paymentMethod && (
                          <span className="font-mono text-[10px] uppercase text-on-surface-variant">
                            {booking.paymentMethod}
                          </span>
                        )}
                        {booking.promoCode && (
                          <span className="font-mono text-[11px] text-accent">
                            {booking.promoCode}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-title text-[14px] font-semibold text-on-surface">
                          {booking.customerName}
                        </span>
                        <span className="font-mono text-[11px] text-primary">
                          {booking.customerPhone}
                        </span>
                        <span className="font-body text-[12px] text-on-surface-variant">
                          {booking.area}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-label text-[13px] font-semibold text-on-surface">
                          {booking.service}
                          {booking.subService ? ` · ${booking.subService}` : ''}
                        </span>
                        <span className="font-body text-[12px] text-on-surface-variant tabular-nums">
                          {booking.scheduledDate} · {booking.scheduledTime}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      {booking.status === 'Cancelled' ||
                      booking.status === 'Completed' ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-body text-[13px] text-on-surface-variant">
                            {booking.partnerName || 'Unassigned'}
                          </span>
                          {booking.partnerPhone && (
                            <span className="font-mono text-[11px] text-primary">
                              {booking.partnerPhone}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <select
                            aria-label={`Assign partner for ${booking.id}`}
                            value={booking.partnerName ?? ''}
                            onChange={(e) =>
                              onAssignPartner(booking.id, e.target.value)
                            }
                            className="rounded-md bg-surface-container-low border border-outline-variant px-2.5 py-1.5 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
                          >
                            <option value="">Assign Partner...</option>
                            {activePartners.map((p) => (
                              <option key={p.id} value={p.name}>
                                {p.name} ({p.trade})
                              </option>
                            ))}
                          </select>
                          {booking.partnerPhone && (
                            <span className="font-mono text-[10px] text-primary">
                              {booking.partnerPhone}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-right font-mono text-[13px] font-medium text-on-surface tabular-nums whitespace-nowrap">
                      {booking.amountAed} AED
                    </td>
                    <td className="py-3 px-4 align-top">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-[11px] font-semibold whitespace-nowrap ${
                          booking.status === 'Completed'
                            ? 'bg-success-container text-on-success-container'
                            : booking.status === 'In Progress'
                              ? 'bg-primary-container text-on-primary-container'
                              : booking.status === 'Cancelled'
                                ? 'bg-error-container text-on-error-container'
                                : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {booking.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 align-top text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {booking.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStatus(booking.id, 'Scheduled')
                            }
                            className="rounded-md bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition-transform text-white px-2.5 py-1 font-label text-[12px] font-semibold whitespace-nowrap cursor-pointer"
                          >
                            Accept &amp; Schedule
                          </button>
                        )}
                        {booking.status === 'Scheduled' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStatus(booking.id, 'In Progress')
                            }
                            className="rounded-md bg-blue-600 hover:bg-blue-700 active:scale-95 transition-transform text-white px-2.5 py-1 font-label text-[12px] font-semibold whitespace-nowrap cursor-pointer"
                          >
                            Start
                          </button>
                        )}
                        {booking.status === 'In Progress' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStatus(booking.id, 'Completed', booking.deliveryOtp || '4820')
                            }
                            className="rounded-md bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition-transform text-white px-2.5 py-1 font-label text-[12px] font-semibold whitespace-nowrap cursor-pointer"
                          >
                            Complete
                          </button>
                        )}
                        {(booking.status === 'Pending' ||
                          booking.status === 'Scheduled' ||
                          booking.status === 'In Progress') && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStatus(booking.id, 'Cancelled')
                            }
                            className="rounded-md bg-error-container text-on-error-container px-2.5 py-1 font-label text-[12px] font-semibold hover:bg-error hover:text-on-error whitespace-nowrap cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
